#!/usr/bin/env bash
# Runs on the CI emulator: installs the test build, opens every screen with sample data in the
# light and night looks, checks the back button, sharing a product in, following the phone's
# night mode, and the Android side end to end (bridge, encrypted keys, Gemini and Tavily).
# The emulator draws with a software GPU, so most screenshots use the "lighter glass" look;
# two full-glass screenshots are taken at the very end.
set -uo pipefail
OUT=ci-out
mkdir -p "$OUT/screens"
PKG=com.bestproduct.app.debug
ACT="$PKG/com.bestproduct.app.MainActivity"
status=0

A() { timeout 40 adb "$@"; }
alive() { timeout 10 adb get-state 2>/dev/null | grep -q device; }
problem() { echo "PROBLEM: $*" | tee -a "$OUT/problems.txt"; status=1; }
note() { echo "$*" | tee -a "$OUT/checks.txt"; }
logs() { A logcat -d 2>/dev/null; }
finish() {
  if alive; then logs > "$OUT/logcat-full.txt" || true; fi
  grep -E "BestProduct|BestWeb|BestTest|AndroidRuntime|FATAL|chromium" "$OUT/logcat-full.txt" 2>/dev/null | tail -600 > "$OUT/logcat.txt" || true
  grep -q "FATAL EXCEPTION" "$OUT/logcat-full.txt" 2>/dev/null && problem "the app crashed"
  grep -q "JSERROR" "$OUT/logcat-full.txt" 2>/dev/null && problem "page script errors: $(grep -m3 JSERROR "$OUT/logcat-full.txt" | tr '\n' ' ')"
  grep -E "BestWeb.*ERROR" "$OUT/logcat-full.txt" > "$OUT/console-errors.txt" 2>/dev/null && problem "page console errors (see console-errors.txt)"
  grep -q "page process ended" "$OUT/logcat-full.txt" 2>/dev/null && note "note: the page process was restarted at least once"
  exit $status
}
need() { alive || { problem "emulator stopped responding before: $1"; finish; }; logs > "$OUT/logcat-full.txt" || true; }
shot() { sleep "$2"; A exec-out screencap -p > "$OUT/screens/$1.png"; }
go() { A shell am start -n "$ACT" "$@" > /dev/null 2>&1; }
waitlog() { # waitlog <pattern> <seconds>
  local i
  for i in $(seq 1 "$2"); do
    if logs | grep -q -- "$1"; then return 0; fi
    sleep 1
  done
  return 1
}
front() { A shell dumpsys activity activities 2>/dev/null | grep -E "topResumedActivity|mResumedActivity" | head -3; }

adb wait-for-device
A shell input keyevent KEYCODE_WAKEUP || true
A shell wm dismiss-keyguard || true
A shell settings put system screen_off_timeout 600000 || true
A shell cmd uimode night no || true
A install -r -g apks/BestProductTest.apk > "$OUT/install.txt" 2>&1 || problem "install failed"
A logcat -c || true

# ---- Light look, sample data, every screen ----
go --ez lite true --ez demo true --es theme light --es screen ask; shot 01-ask-best 25
need "first screen"
waitlog "READY tab=" 20 && note "page ready: yes" || problem "the page never said it was ready"
logs | grep -q "INSETS top=[1-9]" && note "page knows the status bar size: $(logs | grep -o 'INSETS top=[0-9]* bottom=[0-9]*' | tail -1)" || problem "the page was not told the status bar size"
go --es field value; shot 02-ask-value 4
go --es field rec --ei expand 0; shot 03-ask-recommended-open 4
go --es field best --ei expand -1 --es screen daily; shot 04-daily 4
go --es screen daily --es cat facewash; shot 05-daily-facewash 4
go --es screen finder; shot 06-finder 4
go --es screen finder --es cat ac; shot 07-finder-ac 4
go --es sheet filters; shot 08-finder-filters 4
go --es sheet compare; shot 09-finder-compare 4
go --es sheet none --es screen offers; shot 10-offers 4
go --es sheet settings; shot 11-settings 4
go --es screen ask --es sheet priorities; shot 12-priorities 4
need "light screens"

# ---- Back button: closes the sheet first, and the app stays open ----
A shell input keyevent KEYCODE_BACK; shot 13-after-back 3
front > "$OUT/front-after-back.txt"
grep -q "$PKG" "$OUT/front-after-back.txt" && note "back closes the sheet and stays in the app: yes" || problem "back left the app instead of closing the sheet"

# ---- Night look ----
go --es theme dark --es sheet none --es screen ask --ei expand 0; shot 14-ask-dark 5
go --es screen daily --es cat facewash; shot 15-facewash-dark 4
go --es screen finder --es cat ac; shot 16-ac-dark 4
go --es sheet settings; shot 17-settings-dark 4
need "night screens"

# ---- Follows the phone's own night mode ----
A logcat -c || true
go --es theme system --es sheet none --es screen ask; sleep 3
A shell cmd uimode night yes; shot 18-phone-night-mode 6
waitlog "THEME dark" 15 && note "follows the phone's night mode: yes" || problem "did not switch to night when the phone did"
A logcat -c || true
A shell cmd uimode night no; sleep 4
waitlog "THEME light" 15 && note "switches back to light: yes" || problem "did not switch back to light"
need "night mode"

# ---- A product shared in from a shopping app ----
A shell "am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Check out boAt Airdopes 141 on Amazon https://amzn.in/d/abc123' -n $ACT" > /dev/null 2>&1
shot 19-shared-product 5
waitlog "SHARED draft=Is this worth buying" 15 && note "shared product lands in Ask: yes" || problem "a shared product did not reach Ask"

# ---- The Android side end to end, with made-up keys ----
A logcat -c || true
go --ez selftest true
waitlog "SELFTEST done" 120 || problem "self test did not finish"
logs | grep "SELFTEST" | sed 's/.*SELFTEST/SELFTEST/' > "$OUT/selftest.txt"
cat "$OUT/selftest.txt" >> "$OUT/checks.txt"
for part in bridge nokey keys badmodel cleared copy; do
  grep -q "SELFTEST $part ok" "$OUT/selftest.txt" || problem "self test: $part"
done
for svc in tavily gemini; do
  st=$(grep -o "SELFTEST $svc status=[0-9]*" "$OUT/selftest.txt" | grep -o "[0-9]*$" | head -1)
  case "${st:-0}" in
    400|401|403) note "$svc reached from the phone, fake key refused as expected (HTTP $st)" ;;
    0) note "warning: $svc could not be reached from the emulator (no internet there?)" ;;
    *) problem "$svc answered HTTP $st to a fake key, expected 400, 401 or 403" ;;
  esac
done
need "self test"

# ---- Last: the full glass look (software GPU, may be slow) ----
go --ez lite false --ez demo true --es theme light --es screen ask --es sheet none --ei expand -1; shot 20-ask-glass 15
go --es theme dark; shot 21-ask-glass-dark 10
need "glass screenshots"
finish
