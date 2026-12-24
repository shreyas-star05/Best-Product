"""Taps through Best Product's screens in headless Chrome, with a stand-in for the Android side
and made-up Gemini and Tavily answers. Run from the repo root: python3 tests/web/run_ui.py
Screenshots go to ci-out/web. Exits with 1 if anything looks wrong."""
import json, re, sys, time, subprocess, os, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
WWW = ROOT / "app/src/main/assets/www"
OUT = ROOT / "ci-out/web"; OUT.mkdir(parents=True, exist_ok=True)
MOCK = (HERE / "mock_bridge.js").read_text()
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
server = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "--bind", "127.0.0.1"], cwd=str(WWW), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
problems = []

def page_with(browser, launch, keys, night=False):
    ctx = browser.new_context(viewport={"width": 384, "height": 832}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.add_init_script(f"window.__launch={json.dumps(launch)};window.__keys={json.dumps(keys)};window.__night={'true' if night else 'false'};" + MOCK)
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
    pg.goto("http://127.0.0.1:8765/index.html")
    pg.wait_for_timeout(600)
    return ctx, pg, errs

def shot(pg, name, full=False):
    pg.wait_for_timeout(250)
    pg.screenshot(path=str(OUT / f"{name}.png"), full_page=full)

def act(pg, sel, i=0):
    pg.locator(sel).nth(i).click()
    pg.wait_for_timeout(200)

def check(cond, msg):
    if not cond:
        problems.append(msg)
        print("PROBLEM:", msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

    # ---------- Part 1: sample data, light ----------
    ctx, pg, errs = page_with(b, {"demo": True}, {})
    shot(pg, "01-ask-light")
    check(pg.locator(".pcard").count() == 5, f"ask best list should show 5 cards, got {pg.locator('.pcard').count()}")
    act(pg, ".pcard .pmain")
    shot(pg, "02-ask-expanded")
    check(pg.locator(".more").count() == 1, "card did not expand")
    act(pg, '[data-act="field"][data-f="value"]'); shot(pg, "03-ask-value")
    act(pg, '[data-act="field"][data-f="rec"]'); shot(pg, "04-ask-rec")
    # capped product shows 49 or less
    scores = pg.evaluate("J.askLists().best.map(p=>[p.name,p._score.best,p._cap])")
    print("best:", scores)
    for n, s, cap in scores:
        if cap: check(s <= 49, f"capped product {n} scored {s}")
    act(pg, '[data-act="tab"][data-t="daily"]'); shot(pg, "05-daily-home")
    act(pg, '[data-act="aisle"][data-id="personal"]'); shot(pg, "06-aisle")
    act(pg, '[data-act="dcat"][data-id="facewash"]'); shot(pg, "07-facewash")
    check(pg.locator('[data-act="toggle"][data-ctx="daily"]').count() >= 5, "facewash list too short")
    act(pg, '[data-act="dlist"][data-l="value"]'); shot(pg, "08-facewash-value")
    vals = pg.evaluate("J.score.dailyLists(J.dailyScored('facewash')).value.map(p=>[p.name, Math.round(p._unitPrice), p._score.value])")
    print("value:", vals)
    act(pg, '[data-act="dtag"][data-t="Oily"]'); shot(pg, "08b-facewash-oily")
    act(pg, '[data-act="tab"][data-t="finder"]'); shot(pg, "09-finder-home")
    act(pg, '[data-act="fcat"][data-id="ac"]'); shot(pg, "10-ac")
    n_all = pg.locator('[data-act="toggle"][data-ctx="finder"]').count()
    pg.fill("#nlInput", "quiet 1.5 ton inverter under 45k")
    act(pg, '[data-act="nlApply"]'); pg.wait_for_timeout(300); shot(pg, "11-ac-nl")
    n_f = pg.locator('[data-act="toggle"][data-ctx="finder"]').count()
    print("finder all", n_all, "after nl", n_f, pg.evaluate("JSON.stringify(J.state.finder.filters)"))
    check(0 < n_f < n_all, "plain-words filter did not narrow the list")
    act(pg, '[data-act="openFilters"]'); shot(pg, "12-filters")
    act(pg, '.sheet-panel [data-act="closeSheet"]', 0)
    act(pg, '[data-act="clearFilters"]')
    for i in range(3):
        pg.locator('[data-act="cmpToggle"]').nth(i).click(); pg.wait_for_timeout(150)
    shot(pg, "13-cmpbar")
    act(pg, '[data-act="openCompare"]'); shot(pg, "14-compare")
    act(pg, '.sheet-panel [data-act="closeSheet"]')
    act(pg, '[data-act="tab"][data-t="offers"]'); shot(pg, "15-offers")
    act(pg, "#profileBtn"); shot(pg, "16-settings")
    pg.locator(".sheet-panel").evaluate("e=>e.scrollTop=900"); shot(pg, "16b-settings-more")
    act(pg, '.sheet-panel [data-act="closeSheet"]')
    act(pg, '[data-act="tab"][data-t="ask"]')
    act(pg, '[data-act="openPriorities"]'); shot(pg, "17-priorities")
    before = pg.evaluate("J.askLists().best.map(p=>p.name)[0]")
    pg.locator("#pr-price").fill("10"); pg.locator("#pr-quality").fill("1"); pg.locator("#pr-tech").fill("0"); pg.wait_for_timeout(400)
    after = pg.evaluate("J.askLists().best.map(p=>p.name)[0]")
    print("priority change top:", before, "->", after)
    check(before != after, "priorities did not re-rank")
    act(pg, '[data-act="resetPriorities"]')
    print("light errors:", errs[:5]); check(not errs, "console errors (light): " + "; ".join(errs[:3]))
    ctx.close()

    # ---------- Part 1b: night theme ----------
    ctx, pg, errs = page_with(b, {"demo": True}, {}, night=True)
    shot(pg, "20-ask-dark")
    check(pg.evaluate("document.documentElement.dataset.theme") == "dark", "night theme not applied")
    act(pg, ".pcard .pmain"); shot(pg, "21-ask-dark-expanded")
    act(pg, '[data-act="tab"][data-t="daily"]'); shot(pg, "22-daily-dark")
    act(pg, '[data-act="aisle"][data-id="personal"]'); act(pg, '[data-act="dcat"][data-id="facewash"]'); shot(pg, "23-facewash-dark")
    act(pg, '[data-act="tab"][data-t="finder"]'); act(pg, '[data-act="fcat"][data-id="ac"]'); shot(pg, "24-ac-dark")
    act(pg, "#profileBtn"); shot(pg, "25-settings-dark")
    check(not errs, "console errors (dark): " + "; ".join(errs[:3]))
    ctx.close()

    # ---------- Part 2: real flow with mocked Gemini and Tavily ----------
    ctx, pg, errs = page_with(b, {}, {"gemini": "AIzaTESTKEY000000000000000", "tavily": "tvly-test"})
    shot(pg, "30-ask-empty")
    pg.fill("#askInput", "65W charger for phone and laptop")
    pg.press("#askInput", "Enter")
    pg.wait_for_timeout(300); shot(pg, "31-ask-running")
    pg.wait_for_selector(".pcard", timeout=15000)
    shot(pg, "32-ask-result")
    names = pg.evaluate("J.state.ask.result.products.map(p=>p.name)")
    print("products:", names)
    check(len(names) == 5, f"dedupe failed: {names}")
    stores = pg.evaluate("J.state.ask.result.products[0].stores")
    print("stores kept:", stores)
    check(stores[0]["url"] == "https://www.amazon.in/dp/TEST1" and stores[1]["url"] == "", "store URL check wrong")
    calls = [c["kind"] for c in pg.evaluate("window.__calls")]
    print("calls:", calls)
    check(calls.count("tavily.search") == 4, "expected 4 searches")
    models = [c["payload"].get("model") for c in pg.evaluate("window.__calls") if c["kind"] == "gemini.generate"]
    print("models used:", models)
    check(models == ["gemini-3.5-flash-lite", "gemini-3.7-flash"], f"model pick wrong: {models}")
    act(pg, ".pcard .pmain"); shot(pg, "33-real-expanded")
    act(pg, '[data-act="offers"]')
    print("opened:", pg.evaluate("window.__opened"), "copied:", pg.evaluate("window.__copied"))
    link = pg.evaluate("window.__opened")[-1]
    check(re.fullmatch(r"https://claude\.ai/artifact/[A-Za-z0-9]+#add-[A-Za-z0-9-]+(-at-\d+)?", link), "Better Offer not opened with the product: " + link)
    check(pg.evaluate("""J.betterOfferLink('https://claude.ai/artifact/x#old', {name: 'Voltas 1.5 Ton 5★ Inverter AC (2026) & Wi-Fi+', price: 41990.4})""") == "https://claude.ai/artifact/x#add-Voltas-1dot5-Ton-5-Inverter-AC-2026-and-Wi-Fi-plus-at-41990", "link spelling")
    check(pg.evaluate("J.betterOfferLink('https://claude.ai/artifact/x', {name: 'माउस'})") == "https://claude.ai/artifact/x", "a name with no Latin letters opens the plain page")
    act(pg, '[data-act="claudeProduct"]')
    sh = pg.evaluate("window.__shared")
    check(sh and sh[-1]["target"] == "claude", "deep dive not shared to Claude")
    print("deep dive prompt:\n", sh[-1]["t"][:600])
    act(pg, '[data-act="youtube"]'); pg.wait_for_timeout(1500); shot(pg, "34-youtube")
    yt = pg.evaluate("JSON.stringify(J.state.ask.result.products.map(p=>p._yt).filter(Boolean))")
    print("youtube:", yt[:300])
    check('Solid charger' in yt, "YouTube summary not shown")
    yt_call = [c for c in pg.evaluate("window.__calls") if c["kind"] == "gemini.generate" and any("fileData" in x for x in c["payload"]["body"]["contents"][0]["parts"])]
    check(len(yt_call) == 1 and yt_call[0]["payload"]["body"]["contents"][0]["parts"][0]["fileData"]["fileUri"].startswith("https://www.youtube.com/watch?v="), "YouTube video not sent to Gemini")
    act(pg, '[data-act="claudeAsk"]'); print("ask prompt:\n", pg.evaluate("window.__shared")[-1]["t"][:900])
    act(pg, '[data-act="clearAsk"]'); shot(pg, "35-ask-recent")
    check(pg.locator('[data-act="openHistory"]').count() == 1, "history not saved")
    # daily load
    act(pg, '[data-act="tab"][data-t="daily"]'); act(pg, '[data-act="aisle"][data-id="personal"]'); act(pg, '[data-act="dcat"][data-id="facewash"]')
    shot(pg, "36-daily-empty")
    act(pg, '[data-act="loadDaily"]'); pg.wait_for_selector('[data-act="dlist"]', timeout=15000); shot(pg, "37-daily-loaded")
    # finder load
    act(pg, '[data-act="tab"][data-t="finder"]'); act(pg, '[data-act="fcat"][data-id="ac"]')
    act(pg, '[data-act="loadFinder"]'); pg.wait_for_selector('#nlInput', timeout=15000); shot(pg, "38-finder-loaded")
    pg.fill("#nlInput", "quiet 1.5 ton inverter under 45k"); act(pg, '[data-act="nlApply"]'); pg.wait_for_timeout(1200)
    print("ai filters:", pg.evaluate("JSON.stringify(J.state.finder.filters)"))
    check(pg.evaluate("J.state.finder.filters.priceMax") == 45000, "AI filters not applied")
    shot(pg, "39-finder-ai-filter")
    # settings: test keys
    act(pg, "#profileBtn"); act(pg, '[data-act="testKeys"]'); pg.wait_for_timeout(1500); shot(pg, "40-testkeys")
    print("keytest:", pg.evaluate("JSON.stringify(J.state.keyTest)"))
    act(pg, '.sheet-panel [data-act="closeSheet"]')
    # error path: Tavily limit
    pg.evaluate("window.__fail={'tavily.search':{ok:false,status:432,body:'{\"detail\":{\"error\":\"limit\"}}'}}")
    act(pg, '[data-act="tab"][data-t="ask"]')
    pg.fill("#askInput", "earbuds"); pg.press("#askInput", "Enter"); pg.wait_for_timeout(2500); shot(pg, "41-error")
    print("error:", pg.evaluate("J.state.ask.error"))
    check("used up" in pg.evaluate("J.state.ask.error"), "Tavily limit error not readable")
    print("usage:", pg.evaluate("JSON.stringify(J.ai.usage())"))
    print("logs:", pg.evaluate("window.__logs"))
    check(not any("JSERROR" in l for l in pg.evaluate("window.__logs")), "JS errors logged")
    check(not errs, "console errors (flow): " + "; ".join(errs[:3]))
    ctx.close()
    # ---------- Part 3: a product shared in, and the back button ----------
    ctx, pg, errs = page_with(b, {"shared": "Check out this product on Amazon: boAt Airdopes 141 https://amzn.in/d/abc123", "sharedSubject": ""}, {})
    draft = pg.evaluate("J.state.ask.draft")
    print("shared draft:", draft)
    check(draft.endswith("boAt Airdopes 141"), f"shared product name not cleaned: {draft}")
    check(pg.input_value("#askInput") == draft, "shared draft not in the search box")
    shot(pg, "50-shared")
    pg.evaluate("window.Best.onNative('open', JSON.stringify({screen:'finder', cat:'ac', sheet:'filters'}))")
    pg.wait_for_timeout(200)
    check(pg.evaluate("J.state.sheet") == "filters", "launch extras did not open the filters sheet")
    seq = [pg.evaluate("window.Best.back()") for _ in range(4)]
    print("back:", seq, pg.evaluate("[J.state.tab, J.state.sheet, J.state.finder.cat]"))
    check(seq == [True, True, True, False], f"back sequence wrong: {seq}")
    pg.evaluate("window.Best.onNative('open', JSON.stringify({sheet:'none'}))")
    check(pg.evaluate("J.state.sheet") is None, "unknown sheet name should close the sheet")
    pg.evaluate("window.Best.onNative('insets', JSON.stringify({top:30, bottom:20, keyboard:false}))")
    pads = pg.evaluate("[getComputedStyle(document.querySelector('.top')).paddingTop, getComputedStyle(document.querySelector('.nav')).bottom]")
    print("insets:", pads)
    check(pads == ["44px", "32px"], f"status/gesture bar room not applied: {pads}")
    pg.evaluate("window.Best.onNative('insets', JSON.stringify({top:30, bottom:0, keyboard:true}))")
    check(pg.evaluate("getComputedStyle(document.querySelector('.nav')).display") == "none", "bottom bar should hide while typing")
    pg.evaluate("window.Best.onNative('insets', JSON.stringify({top:0, bottom:0, keyboard:false}))")
    pg.evaluate("window.Best.onNative('night', JSON.stringify({night:true}))")
    check(pg.evaluate("document.documentElement.dataset.theme") == "dark", "night event not followed")
    check(pg.evaluate("window.__bars") is False, "status bar colour not switched for night")
    check(not errs, "console errors (share/back): " + "; ".join(errs[:3]))
    ctx.close()
    b.close()

server.terminate()
print("\nPROBLEMS:", len(problems))
for x in problems: print(" -", x)
(OUT / "problems.txt").write_text("\n".join(problems) + ("\n" if problems else "none\n"))
sys.exit(1 if problems else 0)
