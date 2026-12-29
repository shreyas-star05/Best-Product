/* App state, navigation, actions and start-up. */
(function () {
  const J = window.J;
  const $ = J.$;

  /* ---------- Settings ---------- */
  const DEFAULTS = {
    theme: 'system', glass: 'full', readModel: '', verdictModel: '', modelList: [],
    priorities: J.score.defaultPriorities, betterOfferUrl: J.BETTER_OFFER_URL, profile: { food: 'Any', stores: [] },
  };
  J.settings = function () {
    const s = J.store.get('settings', {});
    return Object.assign({}, DEFAULTS, s, {
      profile: Object.assign({}, DEFAULTS.profile, s.profile || {}),
      priorities: Object.assign({}, DEFAULTS.priorities, s.priorities || {}),
    });
  };
  J.saveSettings = function (patch) {
    J.store.set('settings', Object.assign({}, J.store.get('settings', {}), patch));
    J.bump();
    return J.settings();
  };
  J.saveProfile = (patch) => J.saveSettings({ profile: Object.assign({}, J.settings().profile, patch) });

  /* ---------- State ---------- */
  J.state = {
    tab: 'ask', sheet: null, open: {}, demo: false, night: false, themeOverride: null, keyTest: null,
    ask: { draft: '', running: false, runningQuery: '', step: 0, stepDetail: '', error: '', result: null, field: 'best', token: 0 },
    daily: { aisle: null, cat: null, list: 'top', tag: null, running: null, step: 0, stepDetail: '', error: '' },
    food: J.state0Food(),
    finder: { cat: null, filters: J.emptyFilters(), sort: 'score', compare: [], running: null, step: 0, stepDetail: '', error: '', nl: '', nlBusy: false },
  };

  /* Scores are recalculated when data, priorities or profile change. */
  let ver = 1;
  const memo = {};
  J.bump = () => { ver++; };
  function scored(key, raw, ctx) {
    const k = key + '|' + (raw ? raw.at : 0) + '|' + ver;
    if (memo[key] && memo[key].k === k) return memo[key].v;
    const v = J.score.run(raw ? raw.products : [], ctx);
    memo[key] = { k, v };
    return v;
  }
  const ctxFor = (kind, unit) => ({ kind, unit, priorities: J.settings().priorities, profile: J.settings().profile });

  J.askLists = function () {
    const res = J.state.ask.result;
    if (!res) return { best: [], value: [], rec: [] };
    const list = scored('ask:' + res.id, res, ctxFor(res.kind, res.unit));
    return J.score.askLists(list, 5);
  };
  J.dailyRaw = function (id) {
    const stored = J.store.get('daily.' + id, null);
    if (stored && stored.products) return stored;
    return J.state.demo && J.SAMPLE.daily[id] ? J.SAMPLE.daily[id] : null;
  };
  J.dailyScored = function (id) {
    const c = J.cat(id);
    return scored('daily:' + id, J.dailyRaw(id), ctxFor(c.kind, c.unit));
  };
  J.finderRaw = function (id) {
    const stored = J.store.get('finder.' + id, null);
    if (stored && stored.products) return stored;
    return J.state.demo && J.SAMPLE.finder[id] ? J.SAMPLE.finder[id] : null;
  };
  J.finderScored = function (id) {
    const fc = J.finderCat(id);
    return scored('finder:' + id, J.finderRaw(id), ctxFor(fc.kind, 'piece'));
  };

  /* ---------- History of Ask results ---------- */
  J.history = () => J.store.get('history', []);
  J.saveHistory = function (res) {
    const lists = J.askLists();
    const top = lists.best[0] ? lists.best[0].name : '';
    const clean = JSON.parse(JSON.stringify(res, (k, v) => (k.charAt(0) === '_' ? undefined : v)));
    let h = J.history().filter((x) => x.query.toLowerCase() !== res.query.toLowerCase());
    h.unshift({ id: res.id, query: res.query, at: res.at, top, result: clean });
    h = h.slice(0, 12);
    while (!J.store.set('history', h) && h.length > 1) h.pop();
  };

  /* ---------- Theme ---------- */
  J.applyTheme = function () {
    const s = J.settings();
    const pick = J.state.themeOverride || s.theme;
    let dark;
    if (pick === 'dark') dark = true;
    else if (pick === 'light') dark = false;
    else dark = J.native.inApp ? !!J.state.night : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const t = dark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    if (J.state.appliedTheme !== t) { J.state.appliedTheme = t; J.native.log('THEME ' + t); }
    if (s.glass === 'lite' || J.state.forceLite) document.documentElement.setAttribute('data-lite', '');
    else document.documentElement.removeAttribute('data-lite');
    J.native.setBars(!dark);
  };

  /* ---------- Rendering ---------- */
  const scrolls = {};
  let lastView = '';
  function viewKey() {
    const s = J.state;
    if (s.tab === 'daily' && s.food.view) return 'food:' + s.food.view + (s.food.view === 'result' ? s.food.id : '');
    if (s.tab === 'daily') return 'daily:' + (s.daily.cat || s.daily.aisle || '');
    if (s.tab === 'finder') return 'finder:' + (s.finder.cat || '');
    if (s.tab === 'ask') return 'ask:' + (s.ask.result ? s.ask.result.id : s.ask.running ? 'run' : '');
    return s.tab;
  }
  J.render = function () {
    const main = $('#main');
    const key = viewKey();
    if (lastView) scrolls[lastView] = main.scrollTop;
    const ae = document.activeElement;
    const focusId = ae && ae.id && main.contains(ae) ? ae.id : null;
    const sel = focusId && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
    main.innerHTML = J.views[J.state.tab]();
    main.scrollTop = key === lastView ? scrolls[key] || 0 : scrolls[key] || 0;
    lastView = key;
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ } }
    }
    const ta = $('#askInput');
    if (ta) grow(ta);
    renderNav();
    $('#cmpbar').innerHTML = J.views.cmpbar();
    renderSheet();
  };
  function renderNav() {
    const tabs = [['ask', 'Ask', 'search'], ['daily', 'Daily', 'list'], ['finder', 'Finder', 'funnel'], ['offers', 'Offers', 'tag']];
    $('#nav').innerHTML = tabs.map(([k, l, ic]) => `<button class="${J.state.tab === k ? 'on' : ''}" data-act="tab" data-t="${k}" aria-current="${J.state.tab === k ? 'page' : 'false'}">${J.icon(ic, 20)}<span>${l}</span></button>`).join('');
  }
  function renderSheet() {
    const box = $('#sheet');
    const name = J.state.sheet;
    if (!name || !J.sheets[name]) {
      box.classList.remove('open');
      box.innerHTML = '';
      return;
    }
    const panel = box.querySelector('.sheet-panel');
    const keep = panel && box.getAttribute('data-name') === name ? panel.scrollTop : 0;
    box.setAttribute('data-name', name);
    box.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet-panel${name === 'settings' ? ' full' : ''}"><div class="grab"></div>${J.sheets[name]()}</div>`;
    box.classList.add('open');
    box.querySelector('.sheet-panel').scrollTop = keep;
  }
  J.renderSheet = renderSheet;
  J.openSheet = (name) => { J.state.sheet = name; J.render(); };
  function grow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(120, ta.scrollHeight) + 'px';
  }

  /* ---------- Finding a product from a tap ---------- */
  J.findProduct = function (ctx, id) {
    let list = [];
    if (ctx === 'ask' && J.state.ask.result) list = J.state.ask.result.products;
    if (ctx === 'daily' && J.state.daily.cat) list = J.dailyScored(J.state.daily.cat);
    if (ctx === 'finder' && J.state.finder.cat) list = J.finderScored(J.state.finder.cat);
    return list.find((p) => p.id === id) || null;
  };

  function shareToClaude(text) {
    J.native.copy(text);
    const how = J.native.share(text, 'claude');
    J.toast(how === 'claude' ? 'Opening Claude with a ready-made prompt.' : "Pick Claude in the share menu. The prompt is copied too.", 3200);
  }

  /* ---------- Research runs ---------- */
  function needKeys() {
    if (J.ai.hasKeys().both) return false;
    J.toast('Add your free Gemini and Tavily keys first.', 3000);
    J.openSheet('settings');
    return true;
  }

  J.runAsk = async function (q) {
    q = String(q || '').trim();
    const a = J.state.ask;
    if (!q) { J.toast('Type what you need first.'); return; }
    if (a.running) return;
    if (needKeys()) return;
    const token = ++a.token;
    Object.assign(a, { running: true, runningQuery: q, step: 0, stepDetail: '', error: '', result: null, draft: q, field: 'best' });
    J.state.open = {};
    J.render();
    try {
      const res = await J.pipe.ask(q, (i, d) => {
        if (token !== a.token) return;
        a.step = i;
        a.stepDetail = d || '';
        if (J.state.tab === 'ask') J.render();
      }, () => token !== a.token);
      if (token !== a.token) return;
      a.result = res;
      J.saveHistory(res);
      J.native.haptic('confirm');
    } catch (e) {
      if (token !== a.token || e.cancelled) return;
      a.error = e.message || String(e);
      J.native.log('ASK_ERROR ' + a.error);
    } finally {
      if (token === a.token) { a.running = false; J.render(); }
    }
  };

  async function loadDaily() {
    const d = J.state.daily;
    const c = J.cat(d.cat);
    if (!c || d.running || needKeys()) return;
    Object.assign(d, { running: c.id, step: 1, stepDetail: '', error: '' });
    J.render();
    try {
      const r = await J.pipe.daily(c, (i, det) => { d.step = i; d.stepDetail = det || ''; if (J.state.tab === 'daily') J.render(); });
      if (!J.store.set('daily.' + c.id, r)) throw new Error('Phone storage for Best Product is full. Clear some lists in Settings.');
      J.bump();
    } catch (e) {
      d.error = e.message || String(e);
    } finally {
      d.running = null;
      J.render();
    }
  }

  async function loadFinder() {
    const st = J.state.finder;
    const fc = J.finderCat(st.cat);
    if (!fc || st.running || needKeys()) return;
    Object.assign(st, { running: fc.id, step: 1, stepDetail: '', error: '' });
    J.render();
    try {
      const r = await J.pipe.finder(fc, (i, det) => { st.step = i; st.stepDetail = det || ''; if (J.state.tab === 'finder') J.render(); });
      if (!J.store.set('finder.' + fc.id, r)) throw new Error('Phone storage for Best Product is full. Clear some lists in Settings.');
      st.compare = [];
      J.bump();
    } catch (e) {
      st.error = e.message || String(e);
    } finally {
      st.running = null;
      J.render();
    }
  }

  /* Plain-words filters work offline for the common cases, and use Gemini for the rest. */
  J.localNl = function (fc, text) {
    const t = text.toLowerCase().replace(/,/g, '');
    const f = J.emptyFilters();
    let hits = 0;
    const money = (s) => { const m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand|l|lakh)?/); if (!m) return null; let v = parseFloat(m[1]); if (m[2] === 'k' || m[2] === 'thousand') v *= 1000; if (m[2] === 'l' || m[2] === 'lakh') v *= 100000; return v; };
    let m = t.match(/(?:under|below|less than|within|upto|up to|max|budget(?: of)?|<)\s*(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d+)?\s*(?:k|thousand|l|lakh)?)/);
    if (m) { f.priceMax = money(m[1]); hits++; }
    m = t.match(/(?:above|over|more than|min|>)\s*(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d+)?\s*(?:k|thousand|l|lakh)?)/);
    if (m && !/kg|cm|db|year/.test(t.slice(m.index, m.index + m[0].length + 4))) { f.priceMin = money(m[1]); hits++; }
    fc.fields.forEach((fld) => {
      if (fld.type === 'enum') {
        const vals = fld.options.filter((o) => {
          if (fld.k === 'tonnage') return new RegExp('\\b' + o.replace('.', '\\.') + '\\s*(ton|tr)').test(t);
          if (fld.k === 'star') return new RegExp('\\b' + o + '\\s*(star|★)').test(t);
          return new RegExp('\\b' + o.toLowerCase() + '\\b').test(t);
        });
        if (vals.length) { f.enums[fld.k] = vals; hits++; }
      }
    });
    if (fc.id === 'ac') {
      if (/inverter/.test(t)) { f.musts.push('inverter'); hits++; }
      if (/copper/.test(t)) { f.musts.push('copper'); hits++; }
      if (/wi-?fi|app control|smart/.test(t)) { f.musts.push('wifi'); hits++; }
      if (/quiet|silent|low noise/.test(t)) { f.maxs.noiseDb = 36; hits++; }
      if (/hot|top floor|terrace|heat/.test(t)) { f.musts.push('heat52'); hits++; }
    }
    if (fc.id === 'desk') {
      if (/dual/.test(t)) { f.musts.push('dual'); hits++; }
      if (/collision/.test(t)) { f.musts.push('collision'); hits++; }
      if (/memory|preset/.test(t)) { f.musts.push('presets'); hits++; }
      const lm = t.match(/(\d{2,3})\s*kg/);
      if (lm) { f.mins.loadKg = Number(lm[1]); hits++; }
    }
    return hits ? f : null;
  }

  async function nlApply() {
    const st = J.state.finder;
    const fc = J.finderCat(st.cat);
    const input = $('#nlInput');
    const text = String((input && input.value) || st.nl || '').trim();
    if (!text) { J.toast('Describe what you want first.'); return; }
    st.nl = text;
    let f = null;
    let sort = null;
    if (J.ai.hasKeys().both && !J.state.demo) {
      st.nlBusy = true;
      J.render();
      try {
        const r = await J.pipe.nlFilter(fc, text);
        const all = J.finderScored(fc.id);
        f = J.emptyFilters();
        if (J.isNum(r.priceMax)) f.priceMax = r.priceMax;
        if (J.isNum(r.priceMin)) f.priceMin = r.priceMin;
        (r.enums || []).forEach((e) => {
          const fld = fc.fields.find((x) => x.k === e.field && x.type === 'enum');
          if (!fld) return;
          const vals = (e.values || []).map(String).filter((v) => fld.options.indexOf(v) >= 0);
          if (vals.length) f.enums[fld.k] = vals;
        });
        (r.mins || []).forEach((x) => { if (fc.fields.some((y) => y.k === x.field && y.type === 'num') && J.isNum(x.value)) f.mins[x.field] = x.value; });
        (r.maxs || []).forEach((x) => { if (fc.fields.some((y) => y.k === x.field && y.type === 'num') && J.isNum(x.value)) f.maxs[x.field] = x.value; });
        (r.musts || []).forEach((id) => { if (fc.musts.some((m) => m.id === id) && f.musts.indexOf(id) < 0) f.musts.push(id); });
        const brands = J.uniq(all.map((p) => String(p.brand || '')));
        (r.brands || []).forEach((b) => { const hit = brands.find((x) => x.toLowerCase() === String(b).toLowerCase()); if (hit) f.brands.push(hit); });
        sort = r.sort || null;
      } catch (e) {
        f = J.localNl(fc, text);
        if (!f) J.toast(e.message, 4000);
      } finally {
        st.nlBusy = false;
      }
    } else {
      f = J.localNl(fc, text);
    }
    if (f) {
      st.filters = f;
      if (sort) st.sort = sort;
      J.toast(`${J.filterCount(f)} filter${J.filterCount(f) === 1 ? '' : 's'} applied`);
    } else if (!J.ai.hasKeys().both) {
      J.toast('Add your keys for smarter filters, or use the chips below.', 3500);
    }
    J.render();
  }

  async function testKeys() {
    J.state.keyTest = { busy: true, lines: [] };
    renderSheet();
    const lines = [];
    try {
      const models = await J.ai.listModels();
      const p = J.ai.pickModels(models);
      if (!p.read) throw new Error('Gemini answered, but offered no Flash model for this key.');
      J.saveSettings({ readModel: p.read, verdictModel: p.verdict, modelList: p.all.slice(0, 12) });
      lines.push({ ok: true, text: `Gemini works. Reading with ${p.read}, verdicts with ${p.verdict}.` });
    } catch (e) {
      lines.push({ ok: false, text: 'Gemini: ' + e.message });
    }
    try {
      const r = await J.ai.search('best budget wired earphones India', { max: 1, raw: false });
      lines.push({ ok: true, text: `Tavily works. The test used 1 of your 1,000 free searches this month.` });
    } catch (e) {
      lines.push({ ok: false, text: 'Tavily: ' + e.message });
    }
    if (J.ai.hasKeys().groq) {
      try {
        const g = await J.ai.groq({ system: 'Reply with JSON only.', prompt: 'Return {"ok": true} as JSON.', maxTokens: 300 });
        lines.push({ ok: !!g, text: `Groq works. ${J.ai.SECOND_NAME} will check every pick.` });
      } catch (e) {
        lines.push({ ok: false, text: 'Groq: ' + e.message });
      }
    }
    J.state.keyTest = { busy: false, lines };
    J.native.log('KEYTEST ' + lines.map((l) => (l.ok ? 'ok' : 'fail')).join(','));
    renderSheet();
  }

  async function youtube(ctx, id) {
    const p = J.findProduct(ctx, id);
    if (!p || needKeys()) return;
    p._yt = { loading: true };
    J.render();
    try {
      p._yt = await J.pipe.youtube(p);
    } catch (e) {
      p._yt = { error: e.message || String(e), url: e.watchUrl || '' };
    }
    J.render();
  }

  function sendToOffers(p) {
    const name = [p.brand && String(p.name).toLowerCase().indexOf(String(p.brand).toLowerCase()) < 0 ? p.brand : '', p.name].join(' ').trim();
    const list = J.store.get('offers', []).filter((o) => o.name !== name);
    list.unshift({ name, price: J.toNum(p.priceINR) || null, at: Date.now() });
    J.store.set('offers', list.slice(0, 50));
    openInBetterOffer(list[0]);
  }

  /** Opens Better Offer with the product filled in. The name is copied too, in case the Claude app opens the page without it. */
  function openInBetterOffer(o) {
    J.native.copy(o.name);
    J.native.openUrl(J.betterOfferLink(J.settings().betterOfferUrl || J.BETTER_OFFER_URL, o));
    J.toast('Opening Better Offer with this product. If the box is empty, paste: the name is copied.', 4200);
  }

  function filtersChanged() {
    const st = J.state.finder;
    st.compare = st.compare.filter((id) => J.finderScored(st.cat).some((p) => p.id === id));
    J.render();
  }

  /* ---------- Actions (taps) ---------- */
  const A = {
    tab(el) {
      const t = el.dataset.t;
      if (J.state.tab === t) {
        if (t === 'daily') { J.state.daily.cat = null; J.state.daily.aisle = null; J.state.food = J.state0Food(); }
        if (t === 'finder') J.state.finder.cat = null;
      }
      J.state.tab = t;
      J.state.sheet = null;
      J.render();
    },
    openSettings() { J.state.keyTest = null; J.openSheet('settings'); },
    openPriorities() { J.openSheet('priorities'); },
    openFilters() { J.openSheet('filters'); },
    openCompare() { if (J.state.finder.compare.length >= 2) J.openSheet('compare'); },
    closeSheet() { J.state.sheet = null; J.render(); },

    ask() { const ta = $('#askInput'); J.runAsk(ta ? ta.value : J.state.ask.draft); },
    whyOut() { J.state.ask.whyOut = !J.state.ask.whyOut; J.render(); },
    reAsk() { if (J.state.ask.result) J.runAsk(J.state.ask.result.query); },
    example(el) {
      J.state.ask.draft = el.dataset.q;
      if (J.ai.hasKeys().both) J.runAsk(el.dataset.q);
      else { J.render(); J.toast('Add your free keys to run this. Or tap See a sample.', 3200); }
    },
    cancelAsk() { const a = J.state.ask; a.token++; a.running = false; J.render(); },
    clearAsk() { Object.assign(J.state.ask, { result: null, error: '' }); J.state.open = {}; J.render(); },
    sampleAsk() {
      J.state.ask.result = Object.assign({}, J.SAMPLE.ask, { at: Date.now() });
      J.state.ask.field = 'best';
      J.state.ask.draft = J.SAMPLE.ask.query;
      J.state.open = {};
      J.render();
    },
    field(el) { J.state.ask.field = el.dataset.f; J.render(); },
    toggle(el) { const id = el.dataset.id; J.state.open[id] = !J.state.open[id]; J.render(); },
    openHistory(el) {
      const h = J.history().find((x) => x.id === el.dataset.id);
      if (!h || !h.result) return;
      J.state.ask.result = h.result;
      J.state.ask.field = 'best';
      J.state.ask.draft = h.query;
      J.state.open = {};
      J.render();
    },
    clearHistory() { J.store.del('history'); J.toast('Recent searches cleared.'); J.render(); },

    offers(el) { const p = J.findProduct(el.dataset.ctx, el.dataset.id); if (p) sendToOffers(p); },
    claudeProduct(el) {
      const p = J.findProduct(el.dataset.ctx, el.dataset.id);
      if (!p) return;
      const ctxText = el.dataset.ctx === 'ask' && J.state.ask.result ? J.state.ask.result.query : '';
      shareToClaude(J.pipe.claudeProduct(p, ctxText));
    },
    claudeAsk() { const r = J.state.ask.result; if (r) shareToClaude(J.pipe.claudeAsk(r, J.askLists())); },
    claudeDaily() {
      const c = J.cat(J.state.daily.cat);
      const lists = J.score.dailyLists(J.dailyScored(c.id), J.state.daily.tag);
      const key = J.state.daily.list in lists ? J.state.daily.list : 'top';
      shareToClaude(J.pipe.claudeList(`${c.name} (${key === 'top' ? 'top rated' : key === 'value' ? 'best value' : key === 'clean' ? 'cleanest' : 'for me'})`, lists[key], key));
    },
    claudeFinder() {
      const st = J.state.finder;
      const fc = J.finderCat(st.cat);
      const list = J.finderApply(J.finderScored(fc.id), fc, st.filters, st.sort);
      shareToClaude(J.pipe.claudeList(fc.name.toLowerCase() + (J.filterCount(st.filters) ? ' (after my filters)' : ''), list, 'best'));
    },
    claudeCompare() {
      const st = J.state.finder;
      const fc = J.finderCat(st.cat);
      const ps = st.compare.map((id) => J.findProduct('finder', id)).filter(Boolean);
      shareToClaude(J.pipe.claudeList(`these ${fc.name.toLowerCase()} I'm comparing`, ps, 'best'));
    },
    youtube(el) { youtube(el.dataset.ctx, el.dataset.id); },
    open(el) { J.native.openUrl(el.dataset.url); },
    openBetterOffer() { J.native.openUrl(J.settings().betterOfferUrl || J.BETTER_OFFER_URL); },

    aisle(el) { Object.assign(J.state.daily, { aisle: el.dataset.id, cat: null, error: '' }); J.render(); },
    dailyHome() { Object.assign(J.state.daily, { aisle: null, cat: null, error: '' }); J.render(); },
    dailyAisleBack() { Object.assign(J.state.daily, { cat: null, error: '' }); J.render(); },
    dcat(el) { Object.assign(J.state.daily, { cat: el.dataset.id, list: 'top', tag: null, error: '' }); J.state.open = {}; J.render(); },
    dlist(el) { J.state.daily.list = el.dataset.l; J.render(); },
    dtag(el) { J.state.daily.tag = el.dataset.t || null; J.render(); },
    loadDaily() { loadDaily(); },

    fcat(el) { Object.assign(J.state.finder, { cat: el.dataset.id, filters: J.emptyFilters(), sort: 'score', compare: [], error: '', nl: '' }); J.state.open = {}; J.render(); },
    finderHome() { J.state.finder.cat = null; J.render(); },
    loadFinder() { loadFinder(); },
    fenum(el) {
      const f = J.state.finder.filters;
      const k = el.dataset.k;
      const v = el.dataset.v;
      const cur = f.enums[k] || [];
      f.enums[k] = cur.indexOf(v) >= 0 ? cur.filter((x) => x !== v) : cur.concat([v]);
      if (!f.enums[k].length) delete f.enums[k];
      filtersChanged();
    },
    fmust(el) {
      const f = J.state.finder.filters;
      const id = el.dataset.id;
      f.musts = f.musts.indexOf(id) >= 0 ? f.musts.filter((x) => x !== id) : f.musts.concat([id]);
      filtersChanged();
    },
    fbool(el) {
      const f = J.state.finder.filters;
      if (el.checked) f.bools[el.dataset.k] = true;
      else delete f.bools[el.dataset.k];
      filtersChanged();
    },
    frating(el) { J.state.finder.filters.minRating = el.dataset.v ? Number(el.dataset.v) : null; filtersChanged(); },
    fbrand(el) {
      const f = J.state.finder.filters;
      const b = el.dataset.v;
      f.brands = f.brands.indexOf(b) >= 0 ? f.brands.filter((x) => x !== b) : f.brands.concat([b]);
      filtersChanged();
    },
    fsort(el) { J.state.finder.sort = el.dataset.s; J.render(); },
    clearFilters() { J.state.finder.filters = J.emptyFilters(); J.state.finder.nl = ''; filtersChanged(); },
    cmpToggle(el) {
      const st = J.state.finder;
      const id = el.dataset.id;
      if (st.compare.indexOf(id) >= 0) st.compare = st.compare.filter((x) => x !== id);
      else if (st.compare.length >= 4) { J.toast('You can compare up to 4.'); return; }
      else st.compare = st.compare.concat([id]);
      J.render();
    },
    cmpClear() { J.state.finder.compare = []; J.render(); },
    nlApply() { nlApply(); },

    saveKey(el) {
      const kind = el.dataset.k;
      const input = $('#key-' + kind);
      const v = String((input && input.value) || '').trim();
      if (!v) { J.toast('Paste the key first.'); return; }
      if (kind === 'gemini' && !/^[A-Za-z0-9_\-]{20,}$/.test(v)) { J.toast("That doesn't look like a Gemini key. It usually starts with AIza.", 3500); return; }
      if (kind === 'tavily' && !/^tvly-/.test(v)) { J.toast('Tavily keys start with tvly-. Check you copied all of it.', 3500); return; }
      if (kind === 'groq' && !/^gsk_/.test(v)) { J.toast('Groq keys start with gsk_. Check you copied all of it.', 3500); return; }
      const ok = J.native.setKey(kind, v);
      if (kind === 'gemini') J.saveSettings({ readModel: '', verdictModel: '' });
      J.toast(ok ? 'Key saved on this phone.' : "Couldn't save the key. Try again.");
      J.state.keyTest = null;
      J.render();
    },
    removeKey(el) { J.native.clearKey(el.dataset.k); if (el.dataset.k === 'gemini') J.saveSettings({ readModel: '', verdictModel: '' }); J.toast('Key removed.'); J.render(); },
    testKeys() { testKeys(); },
    pfSkin(el) { const cur = J.settings().profile.skinType; J.saveProfile({ skinType: cur === el.dataset.v ? '' : el.dataset.v }); J.render(); },
    pfFood(el) { J.saveProfile({ food: el.dataset.v }); J.render(); },
    pfStore(el) {
      const cur = J.settings().profile.stores || [];
      const v = el.dataset.v;
      J.saveProfile({ stores: cur.indexOf(v) >= 0 ? cur.filter((x) => x !== v) : cur.concat([v]) });
      J.render();
    },
    setTheme(el) { J.state.themeOverride = null; J.saveSettings({ theme: el.dataset.v }); J.applyTheme(); J.render(); },
    setGlass(el) { J.saveSettings({ glass: el.dataset.v }); J.applyTheme(); J.render(); },
    clearDaily() { J.store.keys('daily.').forEach((k) => J.store.del(k)); J.bump(); J.toast('Daily lists cleared.'); J.render(); },
    clearFinder() { J.store.keys('finder.').forEach((k) => J.store.del(k)); J.state.finder.compare = []; J.bump(); J.toast('Finder lists cleared.'); J.render(); },
    clearOffers() { J.store.del('offers'); J.render(); },
    offerCopy(el) { const o = J.store.get('offers', [])[Number(el.dataset.i)]; if (o) { J.native.copy(o.name); J.toast('Copied.'); } },
    offerOpen(el) { const o = J.store.get('offers', [])[Number(el.dataset.i)]; if (o) openInBetterOffer(o); },
    resetPriorities() { J.saveSettings({ priorities: J.score.defaultPriorities }); J.render(); },
    foodStart() { J.state.tab = 'daily'; J.actions.foodHome(); },
    sampleLists() { J.state.demo = true; J.bump(); J.toast('Showing sample lists.'); J.render(); },
  };
  J.actions = Object.assign(A, J.foodActions);
  J.shareToClaude = shareToClaude;
  J.sendToOffers = sendToOffers;

  const CHANGE = {
    profile(el) { J.saveProfile({ [el.dataset.k]: el.value.trim() }); },
    betterOffer(el) {
      const u = J.safeUrl(el.value);
      if (!u) { J.toast('That link must start with https://'); return; }
      J.saveSettings({ betterOfferUrl: u });
      J.toast('Saved.');
    },
    fprice(el) {
      const v = el.value === '' ? null : Number(el.value);
      J.state.finder.filters[el.dataset.mode === 'min' ? 'priceMin' : 'priceMax'] = J.isNum(v) ? v : null;
      filtersChanged();
    },
    fnum(el) {
      const f = J.state.finder.filters;
      const bucket = el.dataset.mode === 'min' ? f.mins : f.maxs;
      const v = el.value === '' ? null : Number(el.value);
      if (J.isNum(v)) bucket[el.dataset.k] = v;
      else delete bucket[el.dataset.k];
      filtersChanged();
    },
  };

  Object.assign(CHANGE, J.foodChange);

  let prTimer = null;
  const INPUT = {
    priority(el) {
      const pr = Object.assign({}, J.settings().priorities, { [el.dataset.k]: Number(el.value) });
      const lab = document.getElementById('prv-' + el.dataset.k);
      if (lab) lab.textContent = el.value;
      J.store.set('settings', Object.assign({}, J.store.get('settings', {}), { priorities: pr }));
      clearTimeout(prTimer);
      prTimer = setTimeout(() => {
        J.bump();
        const main = $('#main');
        const top = main.scrollTop;
        main.innerHTML = J.views[J.state.tab]();
        main.scrollTop = top;
      }, 120);
    },
  };

  /* ---------- Events ---------- */
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.tagName === 'A') ev.preventDefault();
    const fn = A[el.dataset.act];
    if (!fn) return;
    if (el.disabled) return;
    try { fn(el, ev); } catch (e) { console.error('action failed', el.dataset.act, e); J.toast('Something went wrong: ' + e.message, 4000); }
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-change]');
    if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el);
  });
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.id === 'askInput') { J.state.ask.draft = el.value; grow(el); return; }
    if (el.id === 'nlInput') { J.state.finder.nl = el.value; return; }
    if (el.id === 'foodCode') { J.state.food.typed = el.value; return; }
    const d = el.closest && el.closest('[data-input]');
    if (d && INPUT[d.dataset.input]) INPUT[d.dataset.input](d);
  });
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if (ev.key === 'Enter' && !ev.shiftKey && el.id === 'askInput') { ev.preventDefault(); el.blur(); J.runAsk(el.value); return; }
    if (ev.key === 'Enter' && el.id === 'foodCode') { ev.preventDefault(); el.blur(); J.foodLookup(el.value); return; }
    if (ev.key === 'Enter' && el.id === 'nlInput') { ev.preventDefault(); el.blur(); nlApply(); return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && el.getAttribute && el.getAttribute('role') === 'button' && el.dataset.act) {
      ev.preventDefault();
      el.click();
    }
  });

  /* Android back button: close a sheet, step back a level, then leave. */
  J.back = function () {
    const s = J.state;
    if (s.sheet) { s.sheet = null; J.render(); return true; }
    if (s.tab === 'daily' && s.food.view) return J.foodBack();
    if (s.tab === 'daily' && s.daily.cat) { s.daily.cat = null; J.render(); return true; }
    if (s.tab === 'daily' && s.daily.aisle) { s.daily.aisle = null; J.render(); return true; }
    if (s.tab === 'finder' && s.finder.cat) { s.finder.cat = null; J.render(); return true; }
    if (s.tab === 'ask' && s.ask.result && !s.ask.running) { s.ask.result = null; J.render(); return true; }
    if (s.tab !== 'ask') { s.tab = 'ask'; J.render(); return true; }
    return false;
  };

  /* Shopping apps share text like "Check out this product on Amazon: <name> <link>". Keep just the name. */
  const SHOPS = '(?:amazon(?:\\.in)?|flipkart|myntra|meesho|croma|nykaa|ajio|reliance digital|tata cliq|jiomart|blinkit|zepto)';
  const LEAD = new RegExp('^(?:(?:hey|hi)[!,.]?\\s+)?(?:check (?:this|it) out|check out(?: this)?(?: (?:product|deal|item|offer))?(?: on ' + SHOPS + ')?|have a look(?: at(?: this)?)?|look at this|found this)\\s*[:!\\-–]?\\s*', 'i');
  const TRAIL = new RegExp('\\s*(?:on|at|from|via)\\s+' + SHOPS + '\\s*[!.]?\\s*$', 'i');
  J.sharedTitle = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(TRAIL, '').replace(/[\s:|\-–!]+$/, '').slice(0, 160);

  function handleLaunch(o) {
    if (!o) return;
    if (o.demo) { J.state.demo = true; J.state.ask.result = Object.assign({}, J.SAMPLE.ask, { at: Date.now() }); J.state.ask.draft = J.SAMPLE.ask.query; J.bump(); }
    if (o.lite != null) J.state.forceLite = !!o.lite;
    if (o.theme) J.state.themeOverride = o.theme === 'dark' || o.theme === 'light' ? o.theme : null;
    if (o.screen) {
      J.state.tab = o.screen;
      if (o.screen === 'daily' && o.cat) { const c = J.cat(o.cat); if (c) Object.assign(J.state.daily, { aisle: c.aisle, cat: c.id }); }
      if (o.screen === 'daily' && !o.cat) Object.assign(J.state.daily, { aisle: null, cat: null });
      if (o.screen === 'finder') J.state.finder.cat = o.cat && J.finderCat(o.cat) ? o.cat : null;
    }
    if (o.screen) J.state.food = J.state0Food();
    if (o.food === 'home') { J.state.tab = 'daily'; Object.assign(J.state.food, { view: 'home' }); }
    if (o.food === 'sample' || o.food === 'label') { J.state.tab = 'daily'; const p = JSON.parse(JSON.stringify(J.SAMPLE.food)); Object.assign(J.state.food, o.food === 'sample' ? { view: 'result', product: p, id: 'b' + p.barcode } : { view: 'label', note: 'Sample label', draft: { product: p, shots: {}, got: {} } }); }
    if (o.foodcode) { J.state.tab = 'daily'; setTimeout(() => J.foodLookup(String(o.foodcode)), 50); }
    if (o.foodocr) { J.state.tab = 'daily'; setTimeout(() => foodOcrTest(o.foodocr), 50); }
    if (o.field) J.state.ask.field = o.field;
    if (o.sheet !== undefined) J.state.sheet = o.sheet && J.sheets[o.sheet] ? o.sheet : null;
    if (o.sheet === 'compare' && J.state.finder.cat) {
      J.state.finder.compare = J.finderScored(J.state.finder.cat).slice(0, 3).map((p) => p.id);
    }
    if (o.expand != null) {
      J.state.open = {};
      let list = [];
      if (J.state.tab === 'ask') list = J.askLists()[J.state.ask.field || 'best'];
      if (J.state.tab === 'daily' && J.state.daily.cat) list = J.score.dailyLists(J.dailyScored(J.state.daily.cat)).top;
      if (J.state.tab === 'finder' && J.state.finder.cat) list = J.finderApply(J.finderScored(J.state.finder.cat), J.finderCat(J.state.finder.cat), J.state.finder.filters, J.state.finder.sort);
      const p = list[o.expand];
      if (p) J.state.open[p.id] = true;
    }
    if (o.shared || o.sharedSubject) {
      const text = String(o.shared || '');
      const url = (text.match(/https?:\/\/\S+/) || [''])[0];
      let title = J.sharedTitle(text.replace(url, ''));
      if (title.length < 4) title = J.sharedTitle(o.sharedSubject || '');
      J.state.tab = 'ask';
      J.state.sheet = null;
      J.state.ask.result = null;
      J.state.ask.draft = `Is this worth buying, and what are better options? ${title || url}`.trim();
      J.native.log('SHARED draft=' + J.state.ask.draft.slice(0, 160));
      J.toast('Tap the arrow to check it.', 3000);
    }
    if (o.selftest && J.native.info.debug) selfTest();
    J.applyTheme();
  }

  /* Test build only: a label photo read by the phone goes through the same steps as a real one. */
  function foodOcrTest(r) {
    J.actions.foodLabel();
    if (!r.ok) { J.native.log('FOODOCR failed ' + r.error); return; }
    J.foodUsePhoto('nutrition', r);
    J.foodUsePhoto('ingredients', r);
    J.actions.foodScore();
    const p = J.state.food.product;
    J.native.log('FOODOCR done ' + JSON.stringify(p ? p.n : {}) + ' ing=' + String((p && p.ingredientsText) || '').length);
  }

  /* Test build only: checks the Android side end to end (bridge, encrypted keys, both web services).
     Uses made-up keys, so the services answer "invalid key", which proves the call reached them. */
  async function selfTest() {
    const out = (m) => J.native.log('SELFTEST ' + m);
    try {
      const ks = J.native.keyState();
      out('bridge ' + (ks && typeof ks.gemini === 'boolean' && typeof ks.tavily === 'boolean' ? 'ok' : 'fail ' + JSON.stringify(ks)));
      if (ks.gemini || ks.tavily || ks.groq) { out('skipped: real keys are saved on this phone'); return; }
      const r0 = await J.native.request('gemini.models', {}, 20000);
      out('nokey ' + (r0 && r0.missingKey === 'gemini' ? 'ok' : 'fail ' + JSON.stringify(r0).slice(0, 160)));
      const set = J.native.setKey('tavily', 'tvly-selftest-not-a-real-key-1234') === true &&
        J.native.setKey('gemini', 'AIzaSelfTestNotARealKey00000000001234') === true &&
        J.native.setKey('groq', 'gsk_selftestNotARealKey1234') === true;
      const ks2 = J.native.keyState();
      out('keys ' + (set && ks2.tavily && ks2.gemini && ks2.groq && ks2.tavilyHint === '••••1234' && ks2.geminiHint === '••••1234' ? 'ok' : 'fail ' + JSON.stringify(ks2)));
      const t = await J.native.request('tavily.search', { body: { query: 'best product self test', max_results: 1, search_depth: 'basic' } }, 45000);
      out('tavily status=' + t.status + (t.error ? ' error=' + t.error : ''));
      const g = await J.native.request('gemini.models', {}, 45000);
      out('gemini status=' + g.status + (g.error ? ' error=' + g.error : ''));
      const q = await J.native.request('groq.chat', { body: { model: J.ai.SECOND, messages: [{ role: 'user', content: 'hi' }] } }, 45000);
      out('groq status=' + q.status + (q.error ? ' error=' + q.error : ''));
      const gm = await J.native.request('gemini.generate', { model: '../bad', body: {} }, 20000);
      out('badmodel ' + (gm.status === 0 && /model name/.test(gm.error || '') ? 'ok' : 'fail ' + JSON.stringify(gm).slice(0, 160)));
      J.native.clearKey('tavily');
      J.native.clearKey('gemini');
      J.native.clearKey('groq');
      const ks3 = J.native.keyState();
      out('cleared ' + (!ks3.tavily && !ks3.gemini && !ks3.groq ? 'ok' : 'fail'));
      out('copy ' + (J.native.copy('Best Product self test') === true ? 'ok' : 'fail'));
    } catch (e) {
      out('error ' + (e && e.message));
    } finally {
      out('done');
    }
  }

  window.Best = {
    onNative(type, json) {
      let o = {};
      try { o = JSON.parse(json); } catch (e) { /* ignore */ }
      if (type === 'net') J.native.onNet(o);
      else if (type === 'night') { J.state.night = !!o.night; J.applyTheme(); }
      else if (type === 'insets') J.setInsets(o.top, o.bottom, o.keyboard);
      else if (type === 'open') { handleLaunch(o); J.render(); J.native.log('OPENED ' + JSON.stringify(o).slice(0, 200)); }
      else if (type === 'openfail') J.toast(o.what === 'share' ? "Couldn't open the share menu." : "Couldn't open that link.");
    },
    back() { return J.back(); },
  };

  /* The phone's status bar and gesture bar sit over the page; keep content clear of them.
     With the keyboard open, the bottom bar and compare bar step aside. */
  J.setInsets = function (top, bottom, kb) {
    const st = document.documentElement.style;
    st.setProperty('--it', (Number(top) || 0) + 'px');
    st.setProperty('--ib', (Number(bottom) || 0) + 'px');
    if (kb) document.documentElement.setAttribute('data-kb', '');
    else document.documentElement.removeAttribute('data-kb');
    J.native.log('INSETS top=' + Math.round(Number(top) || 0) + ' bottom=' + Math.round(Number(bottom) || 0) + ' keyboard=' + !!kb);
  };

  /* ---------- Start ---------- */
  function start() {
    const info = J.native.ready();
    J.state.night = !!info.night;
    J.setInsets(info.insetTop, info.insetBottom, info.keyboard);
    $('#profileBtn').innerHTML = J.icon('user', 22);
    handleLaunch(info);
    J.applyTheme();
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', () => { if (!J.native.inApp) J.applyTheme(); });
    }
    J.render();
    J.native.log('READY tab=' + J.state.tab + ' theme=' + document.documentElement.getAttribute('data-theme') + ' demo=' + J.state.demo);
  }
  window.addEventListener('error', (e) => { J.native.log('JSERROR ' + (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', (e) => { J.native.log('JSERROR unhandled ' + ((e.reason && e.reason.message) || e.reason)); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
