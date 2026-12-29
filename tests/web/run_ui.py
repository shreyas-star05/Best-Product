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
    check(pg.locator(".pick").count() == 1 and "the one to buy" in pg.inner_text(".pick").lower(), "sample has no final pick")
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
    searches = [c["payload"]["body"] for c in pg.evaluate("window.__calls") if c["kind"] == "tavily.search"]
    print("searches:", [(s["query"][:50], s.get("include_domains")) for s in searches])
    check(sum(1 for s in searches if s.get("include_domains") == ["amazon.in"]) == 1 and sum(1 for s in searches if s.get("include_domains") == ["flipkart.com"]) == 1, "Amazon and Flipkart were not searched on their own")
    check(4 < len(searches) <= 8, f"expected 4 searches plus one for each leader, got {len(searches)}")
    models = [c["payload"].get("model") for c in pg.evaluate("window.__calls") if c["kind"] == "gemini.generate"]
    print("models used:", models)
    check(models == ["gemini-3.5-flash-lite", "gemini-3.7-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"], f"model pick wrong: {models}")
    # the final pick, checked by a second Gemini model because there's no Groq key yet
    pick = pg.evaluate("J.state.ask.result.pick"); top = pg.evaluate("J.state.ask.result.products.find(p => p.id === J.state.ask.result.pick.id)")
    print("pick:", pick, "| check:", pg.evaluate("J.state.ask.result.check"))
    check(top["name"] == "Test Charger A 65W" and top["reviewCount"] == 41250 and top["priceINR"] == 2399, f"the pick or its confirmed rating is wrong: {top['name']} {top.get('reviewCount')}")
    box = pg.inner_text(".pick")
    check("Test Charger A 65W" in box and "Well reviewed" in box and "A second Gemini model checked it and agrees" in box and "Plug is loose" in box, "final pick card wrong: " + box)
    act(pg, '[data-act="whyOut"]'); check("Test Charger D cheap" in pg.inner_text(".pick"), "the ones left out are not explained"); shot(pg, "32b-pick-why")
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
    # ---------- Part 2b: with a Groq key, the second AI is a different company's ----------
    ctx, pg, errs = page_with(b, {}, {"gemini": "AIzaTESTKEY000000000000000", "tavily": "tvly-test"})
    act(pg, "#profileBtn"); pg.fill("#key-groq", "wrong"); act(pg, '[data-act="saveKey"][data-k="groq"]')
    check(not pg.evaluate("J.ai.hasKeys().groq"), "a wrong Groq key was saved")
    pg.fill("#key-groq", "gsk_test000000"); act(pg, '[data-act="saveKey"][data-k="groq"]'); shot(pg, "42-keys-three")
    check(pg.evaluate("J.ai.hasKeys().groq"), "the Groq key was not saved")
    act(pg, '[data-act="testKeys"]'); pg.wait_for_timeout(1500)
    check("Groq works" in pg.evaluate("JSON.stringify(J.state.keyTest)"), "Groq key test missing")
    act(pg, '.sheet-panel [data-act="closeSheet"]')
    pg.evaluate("window.__noFlipkart = true; window.__calls.length = 0")
    pg.fill("#askInput", "65W charger for phone and laptop"); pg.press("#askInput", "Enter"); pg.wait_for_selector(".pick", timeout=15000); shot(pg, "43-pick-groq")
    r = pg.evaluate("J.state.ask.result"); print("groq:", r["check"], r["pick"])
    check(r["check"]["by"] == "GPT-OSS 120B" and r["pick"]["id"] == "p1" and r["check"]["problems"] == [], "a problem the second AI could not quote must not count")
    check("GPT-OSS 120B checked it and agrees" in pg.inner_text(".pick"), "second AI not named")
    check(any(c["kind"] == "tavily.search" and c["payload"]["body"]["query"].endswith("flipkart.com") for c in pg.evaluate("window.__calls")), "an empty store search should fall back to the whole web")
    sent = [c for c in pg.evaluate("window.__calls") if c["kind"] == "groq.chat"][-1]["payload"]["body"]["messages"]
    print("sent to the second AI:", sum(len(m["content"]) for m in sent), "characters")
    check(sum(len(m["content"]) for m in sent) < 16000, "too much for Groq's free plan")
    # it finds a real problem, in words that are on the page: the pick changes and says so
    pg.evaluate("window.__second = { pick: 'p2', reason: 'It runs a laptop at full speed.', problems: [{ id: 'p1', problem: 'Plug is loose in some sockets', severity: 'high', quote: 'Plug is loose in some sockets' }] }")
    act(pg, '[data-act="reAsk"]'); pg.wait_for_timeout(400); pg.wait_for_selector(".pick", timeout=15000); shot(pg, "44-pick-changed")
    box = pg.inner_text(".pick"); print("changed:", box[:300])
    check("Test Charger B 100W" in box and "The first choice was Test Charger A 65W" in box, "the second AI could not change the pick")
    # the second AI is down: the pick still comes
    pg.evaluate("window.__fail = { 'groq.chat': { ok: false, status: 401, body: '{}' } }")
    act(pg, '[data-act="reAsk"]'); pg.wait_for_timeout(400); pg.wait_for_selector(".pick", timeout=15000); shot(pg, "45-pick-no-second")
    check("couldn’t check it this time" in pg.inner_text(".pick") and "Test Charger A 65W" in pg.inner_text(".pick"), "Ask should survive without the second AI")
    # an answer kept from an older version has no pick
    pg.evaluate("delete J.state.ask.result.pick; J.render()"); check(pg.locator(".pick").count() == 0, "old answers should show without a pick")
    check(not errs, "console errors (second AI): " + "; ".join(errs[:3]))
    # ---------- the review rule itself ----------
    rule = pg.evaluate("""() => {
      const mk = (id, stars, n, price, extra) => Object.assign({ id, name: id, rating: stars, reviewCount: n, priceINR: price, quality: 7, redFlags: [], _s: { value: 0.5 } }, extra || {});
      const names = (ps, plan) => { const r = J.pick.rank(ps, plan, null); return { bar: r.bar, ranked: r.ranked.map((x) => x.id + '|' + x.tag), out: r.out.map((x) => x.id + '|' + x.why) }; };
      const big = mk('big', 4.2, 16500, 1000);
      return {
        few: names([big, mk('few', 4.6, 40, 1000)]),
        cheap: names([big, mk('cheap', 4.2, 300, 600)]),
        two: names([big, mk('two', 4.7, 700, 600, { quality: 9, edge: 'real leather' })]),
        one: names([big, mk('one', 4.3, 400, 1000, { quality: 10, edge: 'real leather' })]),
        only: names([mk('only', 4.4, 45, 900), mk('miss', 4.4, 9000, 900, { meets: 'no' })]),
        budget: names([big, mk('dear', 4.6, 20000, 3000)], { budgetINR: 1500 }),
        low: names([big, mk('bad', 3.8, 50000, 500), mk('none', null, null, 500)]),
        close: names([mk('a', 4.3, 2000, 1000), mk('b', 4.3, 9000, 1000)]),
      };
    }""")
    print("rule:", json.dumps(rule, ensure_ascii=False, indent=1))
    first = lambda k: rule[k]["ranked"][0].split("|")[0]
    check(rule["few"]["bar"] == 1000 and first("few") == "big" and any(o.startswith("few|only 40 ratings") for o in rule["few"]["out"]), "4.6 from 40 must not beat 4.2 from 16,500")
    unsure = pg.evaluate("""J.pick.settle([{ id: 'u', name: 'u', rating: 4.4, reviewCount: 9000, priceINR: 900, quality: 7, redFlags: [], meets: 'unknown', _s: { value: 0.5 } }], { mustHave: ['65W'] }, null, 'u')""")
    check("no page confirms" in unsure["watch"][0], "an unconfirmed must-have should be said")
    check(first("cheap") == "big" and rule["cheap"]["ranked"][1] == "cheap|Exception: 40% cheaper", "one advantage is an exception, never first")
    check(first("two") == "two" and "real leather" in rule["two"]["ranked"][0], "two real advantages can lead")
    check(first("one") == "big", "one advantage must not lead even with a better score")
    check(rule["only"]["ranked"] == ["only|Only fit, few reviews"], "the only fit should show, marked")
    check(first("budget") == "big" and "over your budget" in rule["budget"]["out"][0], "over budget should be left out")
    check(len(rule["low"]["ranked"]) == 1 and len(rule["low"]["out"]) == 2, "under 4 stars or unrated should be left out")
    check(first("close") == "b", "when it is close, more ratings wins")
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
    # ---------- Food score: scan, look up, label photo, healthier options ----------
    ctx, pg, errs = page_with(b, {}, {"gemini": "k", "tavily": "k"})
    act(pg, '[data-act="tab"][data-t="daily"]'); shot(pg, "50-daily-with-food")
    act(pg, '[data-act="foodStart"]'); shot(pg, "51-food-home")
    act(pg, '[data-act="foodScan"]'); pg.wait_for_selector("#foodScoreCard", timeout=8000); shot(pg, "52-food-result", full=False)
    glucose = pg.evaluate("J.food.score(J.state.food.product).score")
    check(5 <= glucose <= 45, f"glucose biscuits should score low, got {glucose}")
    txt = pg.inner_text("#main")
    check("Pulling it down" in txt and "sugar" in txt.lower(), "reasons not shown")
    check("FSSAI" in txt, "front-of-pack warnings not shown")
    pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    pg.evaluate("document.querySelector('#main').scrollTop = 620"); shot(pg, "53-food-reasons")
    pg.evaluate("document.querySelector('#main').scrollTop = 99999"); shot(pg, "54-food-details")
    act(pg, '[data-act="foodAlts"]'); pg.wait_for_selector('[data-act="foodAlt"]', timeout=8000)
    check("Oats biscuits" in pg.inner_text('[data-act="foodAlt"]'), "healthier option not listed")
    act(pg, '[data-act="foodAlt"]'); pg.wait_for_timeout(300)
    oats = pg.evaluate("J.food.score(J.state.food.product).score")
    check(oats > glucose + 20, f"oats biscuits should score well above, got {oats}")
    act(pg, '[data-act="foodClaude"]'); check("Oats biscuits" in pg.evaluate("window.__shared[window.__shared.length-1].t"), "deep dive has no product")
    check(pg.evaluate("Best.back()") is True and pg.evaluate("J.state.food.view") == "home", "back should go to the food home")
    check(pg.locator('[data-act="foodOpen"]').count() == 2, "scans not saved")
    # typed numbers: wrong check digit, then a pack that isn't listed
    pg.fill("#foodCode", "8901063142108"); act(pg, '[data-act="foodGo"]'); check(pg.evaluate("J.state.food.view") == "home", "a wrong number should not be looked up")
    pg.fill("#foodCode", "4006381333931"); act(pg, '[data-act="foodGo"]'); pg.wait_for_selector(".shots", timeout=8000); shot(pg, "55-food-not-listed")
    for slot in ("nutrition", "ingredients"):
        act(pg, f'[data-act="foodShot"][data-s="{slot}"]'); act(pg, '[data-act="foodCam"]'); pg.wait_for_timeout(500)
    shot(pg, "56-food-label")
    vals = pg.evaluate("J.state.food.draft.product")
    check(vals["n"].get("energyKcal") == 389 and vals["n"].get("fibre") == 10 and vals["n"].get("sodiumMg") == 2, f"label numbers wrong: {vals['n']}")
    check("Rolled Oats" in vals.get("ingredientsText", ""), "ingredient list not read")
    pg.fill("#fdName", "Plain oats"); pg.dispatch_event("#fdName", "change")
    act(pg, '[data-act="foodScore"]'); pg.wait_for_selector("#foodScoreCard", timeout=5000); shot(pg, "57-food-label-result")
    check(pg.evaluate("J.food.score(J.state.food.product).score") >= 80, "plain oats should score high")
    check("From the label" in pg.inner_text("#main"), "label source not shown")
    # goals and allergies change the flags, not the score
    before = pg.evaluate("J.food.score(J.state.food.product).score")
    pg.evaluate("J.saveProfile({ allergies: ['gluten'], food: 'Vegan' }); J.render()"); shot(pg, "58-food-personal")
    check(pg.evaluate("J.food.score(J.state.food.product).score") == before, "profile must not change the score")
    check("For you" in pg.inner_text("#main"), "allergy flag not shown")
    act(pg, '[data-act="openSettings"]'); check(pg.locator('[data-act="pfAllergy"].on').count() == 1, "allergy chips not in Settings"); act(pg, '[data-act="closeSheet"]', 1)
    # from a Daily list to its food score
    act(pg, '[data-act="tab"][data-t="daily"]')
    pg.evaluate("""J.store.set('daily.biscuits', { at: Date.now(), products: [{ id: 'x1', name: 'Glucose biscuits 100 g', brand: 'Sample', priceINR: 20, rating: 4.2, reviewCount: 900, quality: 6, features: 6, trust: 8, fit: 6, packQty: 100, packUnit: 'g' }], sources: [] }); J.bump(); Object.assign(J.state.daily, { aisle: 'snacks', cat: 'biscuits' }); J.state.open = { x1: true }; J.render()""")
    act(pg, '[data-act="foodFind"]'); pg.wait_for_selector('[data-act="foodPick"]', timeout=8000); shot(pg, "59-food-pick")
    act(pg, '[data-act="foodPick"]'); check(pg.evaluate("J.state.food.view") == "result", "picking a match should show its score")
    act(pg, '[data-act="foodAsk"]'); check(pg.evaluate("J.state.tab") == "ask" and "Glucose biscuits" in pg.evaluate("J.state.ask.draft"), "prices and reviews should open Ask")
    # scanner not ready, and no internet
    pg.evaluate("window.__scan = { ok: false, error: 'no-scanner' }; J.actions.foodStart()"); act(pg, '[data-act="foodScan"]'); pg.wait_for_timeout(300)
    check("still downloading" in pg.inner_text("#toast"), "scanner message missing")
    pg.evaluate("window.__fail = { 'off.get': { ok: false, status: 404 } }")
    ctx.close()
    ctx, pg, e2 = page_with(b, {"food": "sample", "theme": "dark"}, {}, night=True); shot(pg, "60-food-dark"); check(pg.locator("#foodScoreCard").count() == 1, "sample food screen")
    print("food errors:", errs[:4], e2[:4]); check(not errs and not e2, "console errors (food): " + "; ".join((errs + e2)[:3]))
    ctx.close()

    b.close()

server.terminate()
print("\nPROBLEMS:", len(problems))
for x in problems: print(" -", x)
(OUT / "problems.txt").write_text("\n".join(problems) + ("\n" if problems else "none\n"))
sys.exit(1 if problems else 0)
