/* Food score: scan a pack (or photograph its label) and see how good it is, with the reasons.
   Sits inside Daily. The scoring is the Barcode app's engine (js/food/engine). */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};
  J.state0Food = () => ({ view: null, busy: '', product: null, id: '', alts: null, picks: null, pickName: '', draft: null, note: '', typed: '' });

  const NUTS = [['energyKcal', 'Energy', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['sugars', 'Sugar', 'g'], ['addedSugars', 'Added sugar', 'g'], ['fat', 'Fat', 'g'],
    ['satFat', 'Saturated fat', 'g'], ['transFat', 'Trans fat', 'g'], ['fibre', 'Fibre', 'g'], ['sodiumMg', 'Sodium', 'mg']];
  const SHOTS = [['nutrition', 'Nutrition table', 'Needed', 'list'], ['ingredients', 'Ingredients', 'Better score with it', 'basket'], ['front', 'Front of pack', 'Checks its claims', 'phone']];
  const RISK = { high: ['High risk', 'bad'], moderate: ['Some risk', 'ok'], low: ['Low risk', ''], none: ['No risk', 'good'], unknown: ['Not rated', ''] };
  const NOVA = { 1: 'Barely processed', 2: 'A cooking ingredient', 3: 'Processed', 4: 'Ultra-processed' };
  const num = (v, d) => (J.isNum(v) ? String(Math.round(v * Math.pow(10, d == null ? 1 : d)) / Math.pow(10, d == null ? 1 : d)) : '–');
  const st = () => J.state.food;

  /* ---------- Saved scans ---------- */
  const hist = () => J.store.get('foodscans', []);
  const idOf = (p) => (p.barcode ? 'b' + p.barcode : p.fid || 'l' + Date.now());
  function save(p) {
    const a = J.food.score(p);
    const id = idOf(p);
    p.fid = id;
    let h = hist().filter((x) => x.id !== id);
    h.unshift({ id, product: p, score: a.status === 'ok' ? a.score : null, verdict: a.status === 'ok' ? a.verdict : '', at: Date.now() });
    h = h.slice(0, 40);
    while (!J.store.set('foodscans', h) && h.length > 1) h.pop();
    return id;
  }
  function show(p) {
    const id = save(p);
    Object.assign(st(), { view: 'result', busy: '', product: p, id, alts: null, note: '' });
    const a = J.food.score(p);
    J.native.log(`FOOD scored id=${id} status=${a.status} score=${a.status === 'ok' ? a.score : '-'} name=${String(p.name).slice(0, 40)}`);
    J.native.haptic('confirm');
    J.render();
  }
  function busy(msg) { Object.assign(st(), { view: 'busy', busy: msg }); J.render(); }
  function home(note) { Object.assign(st(), J.state0Food(), { view: 'home', note: note || '' }); J.render(); }
  function label(p, note) {
    Object.assign(st(), { view: 'label', busy: '', note: note || '', draft: { product: JSON.parse(JSON.stringify(p || { n: {}, unit: 'g' })), shots: {}, got: {} } });
    if (!st().draft.product.n) st().draft.product.n = {};
    J.render();
  }

  J.foodLookup = async function (code) {
    code = J.food.cleanBarcode(code);
    if (!J.food.validBarcode(code)) { J.toast("That number doesn't look like a food barcode. Check the digits."); if (st().view === 'busy') home(); return; }
    busy('Looking it up…');
    const r = await J.food.lookup(code);
    J.native.log(`FOOD lookup code=${code} status=${r.status}`);
    if (st().view !== 'busy') return;
    if (r.status === 'found') { r.product.source = 'off'; show(r.product); return; }
    if (r.status === 'offline') { home("Couldn't reach Open Food Facts. Check the internet, or use a photo of the label: that works offline."); return; }
    label(r.product || { barcode: code, n: {}, unit: 'g' }, r.status === 'partial' ? 'This pack is listed, but without enough numbers. Take a photo of the nutrition table.' : 'This pack isn\'t listed yet. Take photos of the label and you still get a score.');
  };

  async function scan() {
    const r = await J.native.request('food.scan', {}, 600000);
    if (r.ok && r.code) { J.state.tab = 'daily'; J.foodLookup(r.code); return; }
    if (r.error === 'cancelled') return;
    J.toast(r.error === 'no-scanner' ? 'The scanner is still downloading from Google Play. Type the number under the bars instead.' : 'The scanner closed. Try again, or type the number.', 4200);
  }

  async function shoot(slot, source) {
    J.state.sheet = null;
    J.render();
    const r = await J.native.request('food.label', { source }, 600000);
    const d = st().draft;
    if (!d) return;
    if (!r.ok) { if (r.error !== 'cancelled') J.toast(r.error === 'no text' ? 'No text found in that photo. Move closer and avoid glare.' : "Couldn't read that photo. Try again."); return; }
    J.foodUsePhoto(slot, r);
  }
  J.foodUsePhoto = function (slot, r) {
    const d = st().draft;
    const got = J.food.readPhoto(r.ocr || { text: '', blocks: [] });
    d.shots[slot] = r.preview || '';
    let msg = '';
    if (slot === 'nutrition') {
      Object.keys(got.n).forEach((k) => { d.product.n[k] = Math.round(got.n[k] * 100) / 100; });
      if (got.unit) d.product.unit = got.unit;
      if (got.serving && !d.product.serving) d.product.serving = got.serving;
      msg = got.count ? `${got.count} numbers read` : 'No table found';
    } else if (slot === 'ingredients') {
      if (got.ingredients) d.product.ingredientsText = got.ingredients;
      msg = got.ingredients ? 'List read' : 'No list found';
    } else {
      d.product.claims = J.uniq((d.product.claims || []).concat(got.claims));
      msg = got.claims.length ? `${got.claims.length} claim${got.claims.length > 1 ? 's' : ''} found` : 'No claims found';
    }
    d.got[slot] = msg;
    J.native.log(`FOOD photo slot=${slot} values=${got.count} ingredients=${got.ingredients ? got.ingredients.length : 0}`);
    J.render();
  };

  async function alts() {
    const s = st();
    s.alts = { loading: true };
    J.render();
    const p = s.product;
    const a = J.food.score(p);
    const r = await J.food.alternatives(p, a.score);
    if (st().product !== p) return;
    s.alts = r;
    J.render();
  }

  async function find(p) {
    const name = [p.brand && String(p.name).toLowerCase().indexOf(String(p.brand).toLowerCase()) < 0 ? p.brand : '', p.name].join(' ').trim();
    Object.assign(st(), { pickName: name });
    busy('Finding this pack…');
    const r = await J.food.searchByName(name);
    if (st().view !== 'busy') return;
    if (!r.ok) { home("Couldn't reach Open Food Facts. Check the internet and try again."); return; }
    if (!r.items.length) { home(`"${J.trim(name, 60)}" isn't listed by name. Scan its barcode, or photograph the label.`); return; }
    Object.assign(st(), { view: 'pick', busy: '', picks: r.items });
    J.render();
  }

  /* ---------- Actions ---------- */
  Object.assign((J.foodActions = {}), {
    foodHome() { home(); },
    foodClose() { J.state.food = J.state0Food(); J.render(); },
    foodScan() { scan(); },
    foodLabel() { label(null, ''); },
    foodGo() { const i = J.$('#foodCode'); J.foodLookup((i && i.value) || st().typed); },
    foodOpen(el) { const h = hist().find((x) => x.id === el.dataset.id); if (h) { Object.assign(st(), { view: 'result', product: h.product, id: h.id, alts: null }); J.render(); } },
    foodPick(el) { const p = (st().picks || [])[Number(el.dataset.i)]; if (p) { p.source = 'off'; show(p); } },
    foodAlt(el) { const x = st().alts && st().alts.items[Number(el.dataset.i)]; if (x) { x.product.source = 'off'; show(x.product); J.$('#main').scrollTop = 0; } },
    foodAlts() { alts(); },
    foodFind(el) { const p = J.findProduct(el.dataset.ctx, el.dataset.id); if (p) { J.state.tab = 'daily'; find(p); } },
    foodShot(el) { st().slot = el.dataset.s; J.openSheet('foodshot'); },
    foodCam() { shoot(st().slot, 'camera'); },
    foodGal() { shoot(st().slot, 'gallery'); },
    foodScore() {
      const p = st().draft.product;
      const a = J.food.score(p);
      if (a.status !== 'ok') { J.toast('Add at least energy, sugar, fat and sodium to get a score.', 3500); return; }
      if (!p.name) p.name = 'My scanned pack';
      p.source = p.source === 'off' && !Object.keys(st().draft.got).length && !st().draft.typed ? 'off' : 'label';
      p.confirmed = true;
      show(p);
    },
    foodFix() { label(st().product, 'Change any number that looks wrong, or add photos.'); },
    foodDelete() { J.store.set('foodscans', hist().filter((x) => x.id !== st().id)); J.toast('Removed.'); home(); },
    foodAsk() {
      const p = st().product;
      J.state.food = J.state0Food();
      J.state.tab = 'ask';
      J.state.ask.result = null;
      J.state.ask.draft = `${[p.brand, p.name].filter(Boolean).join(' ')}: price, reviews and healthier options`;
      J.render();
      J.toast('Tap the arrow to search.', 2600);
    },
    foodOffers() { const p = st().product; J.sendToOffers({ name: [p.brand, p.name].filter(Boolean).join(' '), brand: '', priceINR: null }); },
    foodClaude() { J.shareToClaude(claudeText(st().product, J.food.score(st().product))); },
    pfGoal(el) { const c = J.settings().profile.goals || []; const v = el.dataset.v; J.saveProfile({ goals: c.indexOf(v) >= 0 ? c.filter((x) => x !== v) : c.concat([v]) }); J.render(); },
    pfAllergy(el) { const c = J.settings().profile.allergies || []; const v = el.dataset.v; J.saveProfile({ allergies: c.indexOf(v) >= 0 ? c.filter((x) => x !== v) : c.concat([v]) }); J.render(); },
  });
  J.foodChange = {
    foodNum(el) { const d = st().draft; const v = el.value === '' ? null : Number(el.value); if (J.isNum(v) && v >= 0) d.product.n[el.dataset.k] = v; else delete d.product.n[el.dataset.k]; d.typed = true; },
    foodText(el) { const d = st().draft; d.product[el.dataset.k] = el.value.trim(); if (el.dataset.k !== 'name') d.typed = true; },
    foodUnit(el) { st().draft.product.unit = el.value; },
  };

  function claudeText(p, a) {
    const L = ['I checked this packaged food in India with my Best Product app. Please give me a deeper, evidence-based review.', ''];
    L.push(`Product: ${[p.brand, p.name].filter(Boolean).join(' ')}${p.quantity ? ' (' + p.quantity + ')' : ''}${p.barcode ? ', barcode ' + p.barcode : ''}`);
    L.push(`Per ${a.per}: ` + NUTS.filter(([k]) => J.isNum(a.n[k])).map(([k, l, u]) => `${l} ${num(a.n[k])} ${u}`).join(', '));
    if (p.ingredientsText) L.push('Ingredients: ' + p.ingredientsText.replace(/\s+/g, ' ').slice(0, 1500));
    if (a.status === 'ok') L.push('', `My app's score: ${a.score}/100 (${a.verdict}). Main concerns: ${a.top.bad.map((r) => r.text).join('; ') || 'none'}.`);
    L.push('', 'Is the score fair? How often is it OK to eat, and how much? Which healthier options sold in India should I look for?');
    return L.join('\n');
  }

  /* ---------- Screens ---------- */
  const photo = (src, size) => `<span class="foodpic" style="width:${size}px;height:${size}px">${/^https:\/\/(images|static)\.openfoodfacts\.org\/|^data:image\//.test(src || '') ? `<img src="${E(src)}" alt="">` : J.icon('basket', Math.round(size * 0.42))}</span>`;
  const packRow = (p, act, i, right) => `<button class="lrow" data-act="${act}" ${i}>${photo(p.image, 46)}<span class="grow stack" style="gap:2px"><span class="h3">${E(p.name || 'Pack without a name')}</span><span class="small muted">${E([p.brand, p.quantity].filter(Boolean).join(' · '))}</span></span>${right}</button>`;

  J.views.food = function () {
    const s = st();
    return { home: vHome, busy: vBusy, pick: vPick, label: vLabel, result: vResult }[s.view]();
  };
  function vHome() {
    const s = st();
    const h = hist();
    return `<div class="stack fade-in"><div>${J.ui.back('Daily', 'foodClose')}</div>
      <div style="margin:0 4px"><h2 class="h1">Food score</h2><span class="small muted">Scan any pack and see how good it is out of 100, and why.</span></div>
      ${s.note ? `<div class="note warn">${E(s.note)}</div>` : ''}
      <div class="card glass stack">
        <button class="btn primary block" data-act="foodScan">${J.icon('barcode', 20)} Scan the barcode</button>
        <button class="btn block" data-act="foodLabel">${J.icon('camera', 18)} Photo of the label</button>
        <div class="row"><label class="vh" for="foodCode">Barcode number</label><input class="input grow" id="foodCode" inputmode="numeric" autocomplete="off" placeholder="Or type the number under the bars" value="${E(s.typed)}"><button class="btn sm" data-act="foodGo">Check</button></div>
      </div>
      ${h.length ? `<div class="section-title"><span class="flabel">Checked before</span></div><div class="stack" style="gap:8px">${h.slice(0, 20).map((x) => packRow(x.product, 'foodOpen', `data-id="${E(x.id)}"`, J.ui.spill(x.score))).join('')}</div>` : ''}
      <span class="tiny muted" style="margin:0 4px">No keys needed. Product details come from Open Food Facts; label photos are read on this phone and not kept.</span></div>`;
  }
  const vBusy = () => `<div class="stack fade-in"><div>${J.ui.back('Food score', 'foodHome')}</div><div class="card glass row"><span class="spin"></span><span>${E(st().busy)}</span></div></div>`;
  function vPick() {
    const s = st();
    return `<div class="stack fade-in"><div>${J.ui.back('Daily list', 'foodClose')}</div>
      <div style="margin:0 4px"><h2 class="h1">Which pack?</h2><span class="small muted">Closest matches for ${E(J.trim(s.pickName, 70))}</span></div>
      <div class="stack" style="gap:8px">${s.picks.map((p, i) => packRow(p, 'foodPick', `data-i="${i}"`, J.icon('right', 18))).join('')}</div>
      <button class="btn" data-act="foodScan">${J.icon('barcode', 18)} None of these: scan it</button></div>`;
  }
  function vLabel() {
    const d = st().draft;
    const p = d.product;
    const issues = Object.keys(p.n).length > 2 ? J.food.sanityChecks(p).slice(0, 3) : [];
    return `<div class="stack fade-in"><div>${J.ui.back('Food score', 'foodHome')}</div>
      <div style="margin:0 4px"><h2 class="h1">Read the label</h2></div>
      ${st().note ? `<div class="note info">${E(st().note)}</div>` : ''}
      <div class="shots">${SHOTS.map(([k, t, hint, ic]) => `<button class="glass shot${d.got[k] ? ' done' : ''}" data-act="foodShot" data-s="${k}">${d.shots[k] ? `<img src="${E(d.shots[k])}" alt="">` : J.icon(ic, 24)}<b>${t}</b><span class="tiny muted">${E(d.got[k] || hint)}</span></button>`).join('')}</div>
      <div class="card glass stack">
        <div class="field"><label for="fdName">Name</label><input class="input" id="fdName" data-change="foodText" data-k="name" value="${E(p.name || '')}" placeholder="e.g. Oats biscuits"></div>
        <div class="row between"><span class="flabel">Numbers for every 100</span><select class="input" style="width:auto;min-height:40px" data-change="foodUnit" aria-label="grams or millilitres"><option value="g"${p.unit !== 'ml' ? ' selected' : ''}>g</option><option value="ml"${p.unit === 'ml' ? ' selected' : ''}>ml</option></select></div>
        <div class="nutgrid">${NUTS.map(([k, l, u]) => `<label for="fd-${k}">${l} <span class="muted">${u}</span></label><input class="input" id="fd-${k}" type="number" inputmode="decimal" step="any" min="0" data-change="foodNum" data-k="${k}" value="${J.isNum(p.n[k]) ? p.n[k] : ''}">`).join('')}</div>
        ${issues.length ? `<div class="note warn small">${issues.map((x) => E(x.text)).join('<br>')}</div>` : ''}
        <div class="field"><label for="fdIng">Ingredients</label><textarea class="input" id="fdIng" rows="4" data-change="foodText" data-k="ingredientsText" placeholder="Optional, but the score is better with it">${E(p.ingredientsText || '')}</textarea></div>
        <button class="btn primary block" data-act="foodScore">${J.icon('check', 18)} Score it</button>
      </div></div>`;
  }
  J.sheets = J.sheets || {};
  J.sheets.foodshot = () => `<div class="sheet-head"><span class="h2">${E((SHOTS.find((x) => x[0] === st().slot) || SHOTS[0])[1])}</span><button class="icon-btn plain" data-act="closeSheet" aria-label="Close">${J.icon('x', 20)}</button></div>
    <div class="stack"><button class="btn primary block" data-act="foodCam">${J.icon('camera', 18)} Take a photo</button><button class="btn block" data-act="foodGal">Choose from gallery</button><span class="small muted">Fill the frame with it, hold the phone flat and avoid glare.</span></div>`;

  function reasons(list) {
    return list.map((r) => { const pts = Math.round(r.impact); return `<div class="reason"><span class="dot ${r.type === 'bad' ? 'bad' : r.type === 'good' ? 'good' : ''}"></span><span class="grow"><span class="h3">${E(r.text)}</span>${r.detail ? `<span class="small muted">${E(r.detail)}</span>` : ''}</span>${pts ? `<b class="${pts < 0 ? 'neg' : 'pos'}">${pts > 0 ? '+' : ''}${pts}</b>` : ''}</div>`; }).join('');
  }
  const fold = (t, sub, body) => `<details class="glass foldsec"><summary><span class="h3">${E(t)}</span><span class="small muted grow">${E(sub || '')}</span>${J.icon('down', 18)}</summary><div class="stack" style="gap:10px;padding-top:10px">${body}</div></details>`;
  function vResult() {
    const p = st().product;
    const a = J.food.score(p);
    const head = `<div>${J.ui.back('Food score', 'foodHome')}</div>
      <div class="card glass row" style="align-items:flex-start">${photo(p.image, 72)}<div class="grow stack" style="gap:4px"><h2 class="h2">${E(p.name || 'Pack without a name')}</h2><span class="small muted">${E([p.brand, p.quantity, p.barcode].filter(Boolean).join(' · '))}</span>
        <div class="chips"><span class="chip">${p.source === 'label' ? 'From the label' : 'Open Food Facts'}</span>${a.status === 'ok' && a.confidence.level !== 'high' ? `<span class="chip ok">${a.confidence.level === 'low' ? 'Rough score' : 'Medium confidence'}</span>` : ''}</div></div></div>`;
    if (a.status !== 'ok') return `<div class="stack fade-in">${head}<div class="note warn">${E(a.message)}</div><button class="btn primary" data-act="foodFix">${J.icon('camera', 18)} Photo of the label</button></div>`;
    const P = a.parts;
    const adds = P.ingredients.additiveList || [];
    const bar = (l, v, extra) => `<span class="muted">${l}${extra ? ` <b>${E(extra)}</b>` : ''}</span><div class="bar"><i class="${J.score.tone(v)}" style="width:${Math.max(2, Math.round(v))}%"></i></div><b>${Math.round(v)}</b>`;
    const alt = st().alts;
    const flat = a.parsed ? a.parsed.flat.filter((i) => !i.statement) : [];
    return `<div class="stack fade-in">${head}
      <div class="card glass stack" id="foodScoreCard">
        <div class="row" style="gap:16px">${J.ui.ring(a.score, 96)}<div class="grow stack" style="gap:4px"><span class="h1">${E(a.verdict)}</span><span class="small muted">Scored for every ${E(a.per)}</span>${a.capApplied && a.capApplied.text ? `<span class="small">Held at ${a.capApplied.max}: ${E(a.capApplied.text)}</span>` : ''}</div></div>
        ${a.warnings.length ? `<div class="chips">${a.warnings.map((w) => `<span class="chip bad">${J.icon('alert', 13)} ${E(w.label)}: ${num(w.value, w.unit === 'mg' ? 0 : 1)} ${E(w.unit)}</span>`).join('')}</div><span class="tiny muted">Over FSSAI's proposed front-of-pack limits.</span>` : ''}
        <div class="bars">${bar('Nutrition', P.nutrition.points, P.nutrition.grade)}${bar('Ingredients', P.ingredients.points)}${bar('Processing', P.processing.points, P.processing.nova ? 'NOVA ' + P.processing.nova : '')}</div>
      </div>
      ${a.personal.length ? `<div class="card glass stack"><h3 class="h2">For you</h3>${a.personal.map((f) => `<div class="note ${f.level === 'red' ? 'err' : f.level === 'green' ? 'good' : 'warn'}"><b>${E(f.title)}</b><br>${E(f.detail || '')}</div>`).join('')}</div>` : ''}
      <div class="card glass stack"><h3 class="h2">Why this score</h3>
        ${a.top.bad.length ? `<span class="flabel">Pulling it down</span>${reasons(a.top.bad)}` : ''}
        ${a.top.good.length ? `<span class="flabel">In its favour</span>${reasons(a.top.good)}` : ''}</div>
      ${p.category ? (alt ? `<div class="card glass stack"><h3 class="h2">Healthier options</h3>${alt.loading ? '<div class="row"><span class="spin"></span><span class="small">Comparing packs of the same kind…</span></div>' : !alt.ok ? '<span class="small muted">Couldn\'t reach Open Food Facts.</span>' : alt.items.length ? `<div class="stack" style="gap:8px">${alt.items.map((x, i) => packRow(x.product, 'foodAlt', `data-i="${i}"`, J.ui.spill(x.score))).join('')}</div>` : '<span class="small muted">Nothing scored higher. This is already one of the better ones.</span>'}</div>` : `<button class="btn primary" data-act="foodAlts">${J.icon('sparkle', 18)} Healthier options</button>`) : ''}
      <div class="actions"><button class="btn sm" data-act="foodAsk">${J.icon('search', 16)} Prices and reviews</button><button class="btn sm" data-act="foodOffers">${J.icon('tag', 16)} Check offers</button><button class="btn sm" data-act="foodClaude">${J.icon('sparkle', 16)} Deep dive in Claude</button></div>
      ${fold('Nutrition', 'for every ' + a.per, `<dl class="kv">${NUTS.filter(([k]) => J.isNum(a.n[k])).map(([k, l, u]) => `<dt>${l}</dt><dd>${num(a.n[k], k === 'transFat' ? 2 : 1)} ${u}</dd>`).join('')}</dl>`)}
      ${flat.length ? fold('Ingredients', String(a.parsed.count), `<span class="small muted">Heaviest first. Percentages with ~ are worked out from the order.</span><div class="chips">${flat.slice(0, 40).map((i) => `<span class="chip${(i.codes && i.codes.length) || i.cls ? ' ok' : ''}">${E(i.name)} ${i.shareKnown ? num(i.share) : '~' + Math.max(1, Math.round(i.share))}%</span>`).join('')}</div>`) : ''}
      ${flat.length ? fold('Additives', adds.length ? String(adds.length) : 'none found', adds.map((x) => `<div class="stack" style="gap:2px"><span class="row wrap" style="gap:6px"><span class="h3">${E(x.name)}</span><span class="chip ${(RISK[x.risk] || RISK.unknown)[1]}">${(RISK[x.risk] || RISK.unknown)[0]}</span></span><span class="small muted">${E(x.why || '')}</span></div>`).join('') || '<span class="small muted">Good: nothing on the additive list.</span>') : ''}
      ${P.processing.nova ? fold('Processing', NOVA[P.processing.nova], `<span class="small">${P.processing.markers.length ? 'Signs: ' + E(P.processing.markers.join(', ')) : 'No industrial ingredients found.'}</span>`) : ''}
      ${a.claims.length ? fold('Claims on the pack', a.claims.some((c) => c.status === 'fail') ? 'one looks misleading' : '', a.claims.map((c) => `<div class="stack" style="gap:2px"><span class="row wrap" style="gap:6px"><span class="h3">${E(c.claim)}</span><span class="chip ${{ ok: 'good', fail: 'bad', check: 'ok' }[c.status] || ''}">${{ ok: 'Holds up', fail: 'Misleading', check: 'Doubtful', info: 'Note' }[c.status]}</span></span><span class="small muted">${E(c.text)}</span></div>`).join('')) : ''}
      <div class="row between"><button class="link" data-act="foodFix">Fix the numbers</button><button class="link" style="color:var(--bad-text)" data-act="foodDelete">Remove</button></div>
      <span class="tiny muted" style="margin:0 4px">${p.source === 'label' ? '' : 'Product data: Open Food Facts contributors. '}Not medical advice.</span></div>`;
  }

  /** Android back inside the food screens. */
  J.foodBack = function () {
    const s = st();
    if (!s.view) return false;
    if (s.view === 'home' || s.view === 'pick') J.state.food = J.state0Food();
    else Object.assign(s, J.state0Food(), { view: 'home' });
    J.render();
    return true;
  };
})();
