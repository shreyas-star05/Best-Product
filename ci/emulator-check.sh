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
for svc in tavily gemini groq; do
  st=$(grep -o "SELFTEST $svc status=[0-9]*" "$OUT/selftest.txt" | grep -o "[0-9]*$" | head -1)
  case "${st:-0}" in
    400|401|403) note "$svc reached from the phone, fake key refused as expected (HTTP $st)" ;;
    0) note "warning: $svc could not be reached from the emulator (no internet there?)" ;;
    *) problem "$svc answered HTTP $st to a fake key, expected 400, 401 or 403" ;;
  esac
done
need "self test"

# ---- Food score: sample screens, a real pack from Open Food Facts, and label photos read on the phone ----
go --es sheet none --es theme light --es food home; shot 30-food-home 4
go --es food sample; shot 31-food-result 4
go --es food label; shot 32-food-label 4
go --es theme dark --es food sample; shot 33-food-result-dark 4
go --es theme light --es food home; sleep 2
need "food screens"
A logcat -c || true
CODE=$(curl -s -m 40 -A "BestProduct-CI/1.0" "https://world.openfoodfacts.org/api/v2/search?countries_tags=en:india&categories_tags=en:biscuits&fields=code,nutriments&page_size=20&sort_by=unique_scans_n" \
  | python3 -c 'import json,sys
for p in json.load(sys.stdin).get("products", []):
    n = p.get("nutriments", {})
    if all(k in n for k in ("energy-kcal_100g","sugars_100g","fat_100g","saturated-fat_100g")) and p.get("code","").isdigit() and len(p["code"]) == 13:
        print(p["code"]); break' 2>/dev/null)
if [ -n "$CODE" ]; then
  go --es foodcode "$CODE"
  if waitlog "FOOD scored id=b$CODE" 60; then note "real pack scored on the phone: $(logs | grep -o "FOOD scored id=b$CODE.*" | head -1 | cut -c1-120)"
  elif logs | grep -q "FOOD lookup code=$CODE status=offline"; then note "warning: Open Food Facts could not be reached from the emulator"
  else problem "real pack $CODE was not scored: $(logs | grep -o 'FOOD lookup.*' | head -1)"; fi
  shot 34-food-real-pack 6
else
  note "warning: Open Food Facts did not answer the CI machine, so no real pack was tried"
fi
for img in biscuit noodles; do
  A logcat -c || true
  A push "tests/labels/$img-label.jpg" "/data/local/tmp/$img-label.jpg" > /dev/null 2>&1
  A shell "run-as $PKG sh -c 'mkdir -p files && cat /data/local/tmp/$img-label.jpg > files/$img-label.jpg'" || problem "could not place the $img test photo"
  go --es ocrfile "$img-label.jpg"
  if waitlog "FOODOCR done" 60; then
    l=$(logs | grep -o "FOODOCR done.*" | head -1); note "label photo '$img' read on the phone: $(echo "$l" | cut -c1-260)"
    echo "$l" | python3 -c 'import sys,re,json
t=sys.stdin.read(); n=json.loads(re.search(r"\{.*?\}", t).group(0)); ing=int(re.search(r"ing=(\d+)", t).group(1))
sys.exit(0 if len(n) >= 6 and n.get("energyKcal", 0) > 300 and ing > 40 else 1)' || problem "label photo '$img' was not read well enough"
  else problem "label photo '$img' was not read: $(logs | grep -o 'FOODOCR.*' | head -1)"; fi
  shot "35-food-photo-$img" 3
done
need "food score"

# ---- Last: the full glass look (software GPU, may be slow) ----
go --ez lite false --ez demo true --es theme light --es screen ask --es sheet none --ei expand -1; shot 20-ask-glass 15
go --es theme dark; shot 21-ask-glass-dark 10
need "glass screenshots"
finish
