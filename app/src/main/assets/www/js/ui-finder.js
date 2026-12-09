/* Section C · Finder: Smartprix-style filters, must-haves, sort and side-by-side compare. */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};
  J.sheets = J.sheets || {};

  J.emptyFilters = () => ({ priceMin: null, priceMax: null, minRating: null, brands: [], enums: {}, mins: {}, maxs: {}, bools: {}, musts: [] });

  J.filterCount = function (f) {
    let n = 0;
    if (f.priceMin != null) n++;
    if (f.priceMax != null) n++;
    if (f.minRating != null) n++;
    if (f.brands.length) n++;
    n += Object.keys(f.enums).filter((k) => (f.enums[k] || []).length).length;
    n += Object.keys(f.mins).length + Object.keys(f.maxs).length + Object.keys(f.bools).length + f.musts.length;
    return n;
  };

  J.finderApply = function (products, fc, f, sort) {
    let list = products.filter((p) => {
      const price = J.toNum(p.priceINR);
      if (f.priceMin != null && !(J.isNum(price) && price >= f.priceMin)) return false;
      if (f.priceMax != null && !(J.isNum(price) && price <= f.priceMax)) return false;
      if (f.minRating != null && !((J.toNum(p.rating) || 0) >= f.minRating)) return false;
      if (f.brands.length && f.brands.indexOf(String(p.brand || '')) < 0) return false;
      for (const k of Object.keys(f.enums)) {
        const allowed = f.enums[k] || [];
        if (allowed.length && allowed.map(String).indexOf(String(p[k])) < 0) return false;
      }
      for (const k of Object.keys(f.mins)) if (!((J.toNum(p[k]) || -Infinity) >= f.mins[k])) return false;
      for (const k of Object.keys(f.maxs)) { const v = J.toNum(p[k]); if (!(J.isNum(v) && v <= f.maxs[k])) return false; }
      for (const k of Object.keys(f.bools)) if (p[k] !== true) return false;
      for (const id of f.musts) { const m = fc.musts.find((x) => x.id === id); if (m && !m.test(p)) return false; }
      return true;
    });
    const by = {
      score: (a, b) => b._score.best - a._score.best,
      value: (a, b) => b._score.value - a._score.value,
      priceLow: (a, b) => (J.toNum(a.priceINR) || 1e12) - (J.toNum(b.priceINR) || 1e12),
      rating: (a, b) => (b._s.reviews || 0) - (a._s.reviews || 0),
    };
    list = list.sort(by[sort] || by.score);
    return list;
  };

  function chipsFor(p, fc) {
    return fc.cardSpecs.map((k) => {
      const f = fc.fields.find((x) => x.k === k);
      const v = p[k];
      if (!f || v == null || v === '') return '';
      return `<span class="chip">${E(J.ui.fmtField(f, v))}${f.k === 'iseer' ? ' ISEER' : f.k === 'loadKg' ? ' load' : f.k === 'compressorWarrantyYears' ? ' comp.' : f.k === 'minHeightCm' ? ' low' : f.k === 'maxHeightCm' ? ' high' : ''}</span>`;
    }).join('');
  }

  J.views.finder = function () {
    const st = J.state.finder;
    if (st.cat) return J.views.finderCat(J.finderCat(st.cat));
    return `<div class="stack fade-in">
      <div style="margin:2px 4px 4px"><h2 class="h1">Finder</h2><span class="small muted">Filter by real specs, like Smartprix, then compare up to 4.</span></div>
      ${J.FINDER.map((fc) => {
        const raw = J.finderRaw(fc.id);
        const status = raw ? `${raw.sample ? 'Sample · ' : ''}${raw.products.length} models · refreshed ${J.ago(raw.at)}` : 'Not loaded yet';
        return `<button class="lrow" style="padding:16px" data-act="fcat" data-id="${fc.id}">
          <span class="ico violet" style="width:42px;height:42px;border-radius:14px;display:flex;align-items:center;justify-content:center">${J.icon(fc.icon, 22)}</span>
          <span class="grow stack" style="gap:2px"><span class="h2">${E(fc.name)}</span><span class="small muted">${E(fc.desc)}</span><span class="tiny muted">${E(status)}</span></span>${J.icon('right', 18)}</button>`;
      }).join('')}
      <div class="section-title"><span class="flabel">Coming next</span></div>
      <div class="chips">${J.FINDER_NEXT.map(([ic, n]) => `<span class="chip">${J.icon(ic, 14)} ${E(n)}</span>`).join('')}</div>
    </div>`;
  };

  J.views.finderCat = function (fc) {
    const st = J.state.finder;
    const raw = J.finderRaw(fc.id);
    const head = `<div>${J.ui.back('Finder', 'finderHome')}</div><div style="margin:0 4px"><h2 class="h1">${E(fc.name)}</h2></div>`;
    if (st.running === fc.id) {
      return `<div class="stack fade-in">${head}<div class="card glass stack">${J.ui.steps(['Searching', 'Reading and filling in specs', 'Scoring'], Math.max(0, st.step - 1), st.stepDetail)}<span class="small muted">About a minute: it reads 20+ models.</span></div></div>`;
    }
    if (!raw) {
      const keys = J.ai.hasKeys();
      return `<div class="stack fade-in">${head}
        ${st.error ? `<div class="note err">${E(st.error)}</div>` : ''}
        <div class="card glass stack">
          <span class="h2">Build the ${E(fc.name.toLowerCase())} list</span>
          <span class="small muted">Best Product reads reviews and spec sheets for 15 to 25 current models and fills in every filter. Uses about 4 of your 1,000 free monthly searches. Refresh it once a month.</span>
          ${keys.both ? `<button class="btn primary" data-act="loadFinder">${J.icon('search', 18)} Build the list</button>` : `<button class="btn primary" data-act="openSettings">${J.icon('key', 18)} Add your free keys first</button>`}
          ${!keys.both && J.SAMPLE.finder[fc.id] ? '<button class="btn" data-act="sampleLists">See a sample</button>' : ''}
        </div></div>`;
    }
    const all = J.finderScored(fc.id);
    const f = st.filters;
    const list = J.finderApply(all, fc, f, st.sort);
    const nf = J.filterCount(f);
    const quick = fc.quick.map((k) => {
      const fld = fc.fields.find((x) => x.k === k);
      const on = f.enums[k] || [];
      return fld.options.map((o) => `<button class="chip${on.indexOf(o) >= 0 ? ' on' : ''}" data-act="fenum" data-k="${k}" data-v="${E(o)}">${E(J.ui.fmtField(fld, o))}</button>`).join('');
    }).join('');
    const musts = fc.musts.map((m) => `<button class="chip${f.musts.indexOf(m.id) >= 0 ? ' on' : ''}" data-act="fmust" data-id="${m.id}">${E(m.label)}</button>`).join('');
    const sorts = [['score', 'Score'], ['value', 'Value'], ['priceLow', 'Price'], ['rating', 'Rating']];
    return `<div class="stack fade-in">${head}
      <div class="row between" style="margin:-6px 4px 0"><span class="small muted">${raw.sample ? J.ui.sampleTag() + ' ' : ''}${all.length} models · refreshed ${E(J.ago(raw.at))}</span>
        ${raw.sample ? '' : `<button class="link" data-act="loadFinder">${J.icon('refresh', 15)} Refresh</button>`}</div>
      ${st.error ? `<div class="note err">${E(st.error)}</div>` : ''}
      <div class="search" style="min-height:52px">
        ${J.icon('sparkle', 18)}
        <label class="vh" for="nlInput">Describe what you want</label>
        <input id="nlInput" enterkeyhint="go" placeholder="${E(fc.id === 'ac' ? 'e.g. quiet 1.5 ton inverter under 45k' : 'e.g. dual motor, 120 kg load, under 30k')}" value="${E(st.nl || '')}">
        <button class="btn sm primary" data-act="nlApply"${st.nlBusy ? ' disabled' : ''}>${st.nlBusy ? '<span class="spin" style="width:14px;height:14px"></span>' : 'Apply'}</button>
      </div>
      ${quick ? `<div class="chips scroll" aria-label="Quick filters">${quick}</div>` : ''}
      <div class="chips scroll" aria-label="Must-haves">${musts}</div>
      <div class="row between">
        <button class="btn sm" data-act="openFilters">${J.icon('funnel', 16)} All filters${nf ? ' (' + nf + ')' : ''}</button>
        ${nf ? '<button class="link" data-act="clearFilters">Clear filters</button>' : ''}
      </div>
      <div class="seg">${sorts.map(([k, l]) => `<button class="${st.sort === k ? 'on' : ''}" data-act="fsort" data-s="${k}">${l}</button>`).join('')}</div>
      <span class="small muted" style="margin:0 4px">${list.length} of ${all.length} models match</span>
      <div class="stack" style="gap:8px">${list.length ? list.map((p, i) => {
        const inCmp = st.compare.indexOf(p.id) >= 0;
        const extra = `<button class="icon-btn" style="width:36px;height:36px;${inCmp ? 'background:var(--accent);color:var(--on-accent);border-color:transparent' : ''}" data-act="cmpToggle" data-id="${E(p.id)}" aria-label="${inCmp ? 'Remove from compare' : 'Add to compare'}" aria-pressed="${inCmp}">${J.icon(inCmp ? 'check' : 'plus', 16)}</button>`;
        return J.ui.row(p, { key: st.sort === 'value' ? 'value' : 'best', rank: i + 1, ctx: 'finder', kind: fc.kind, fc, open: J.state.open[p.id], chips: chipsFor(p, fc), note: p.why, extra, sample: raw.sample });
      }).join('') : '<div class="empty">No model matches all of these. Try removing a filter.</div>'}</div>
      <div class="actions"><button class="btn sm" data-act="claudeFinder">${J.icon('sparkle', 16)} Deep dive in Claude</button></div>
      <div class="card glass" style="padding:12px 14px">${J.ui.sources(raw.sources, 'Pages read')}</div>
    </div>`;
  };

  J.views.cmpbar = function () {
    const st = J.state.finder;
    if (J.state.tab !== 'finder' || !st.cat || !st.compare.length || J.state.sheet) return '';
    return `<div class="cmpbar glass" style="background:var(--glass-strong)"><span class="grow small"><b>${st.compare.length}</b> of 4 picked to compare</span>
      <button class="link" data-act="cmpClear">Clear</button><button class="btn sm primary" data-act="openCompare"${st.compare.length < 2 ? ' disabled' : ''}>Compare</button></div>`;
  };

  J.sheets.filters = function () {
    const st = J.state.finder;
    const fc = J.finderCat(st.cat);
    const all = J.finderScored(fc.id);
    const f = st.filters;
    const count = J.finderApply(all, fc, f, st.sort).length;
    const brands = J.uniq(all.map((p) => String(p.brand || '')).filter(Boolean)).sort();
    const rng = (k) => {
      const vals = all.map((p) => J.toNum(p[k])).filter(J.isNum);
      return vals.length ? [Math.min.apply(null, vals), Math.max.apply(null, vals)] : null;
    };
    const fields = fc.fields.map((fld) => {
      if (fld.type === 'enum') {
        const on = f.enums[fld.k] || [];
        return `<div class="field"><span class="flabel">${E(fld.label)}</span><div class="chips">${fld.options.map((o) => `<button class="chip${on.indexOf(o) >= 0 ? ' on' : ''}" data-act="fenum" data-k="${fld.k}" data-v="${E(o)}">${E(J.ui.fmtField(fld, o))}</button>`).join('')}</div></div>`;
      }
      if (fld.type === 'bool') {
        if (fc.musts.some((m) => m.id === fld.k || m.field === fld.k)) return '';
        return `<label class="toggle"><span>${E(fld.label)}</span><input type="checkbox" data-act="fbool" data-k="${fld.k}"${f.bools[fld.k] ? ' checked' : ''}></label>`;
      }
      if (fld.type === 'num' && fld.better) {
        const r = rng(fld.k);
        if (!r) return '';
        const isMin = fld.better === 'high';
        const cur = isMin ? f.mins[fld.k] : f.maxs[fld.k];
        return `<div class="field"><label for="fn-${fld.k}">${E(fld.label)} ${isMin ? 'at least' : 'at most'}${fld.unit ? ' (' + E(fld.unit) + ')' : ''}</label>
          <input class="input" id="fn-${fld.k}" type="number" inputmode="decimal" data-change="fnum" data-k="${fld.k}" data-mode="${isMin ? 'min' : 'max'}" placeholder="Models range ${r[0]} to ${r[1]}" value="${cur == null ? '' : cur}"></div>`;
      }
      return '';
    }).join('');
    return `<div class="sheet-head"><span class="h2">All filters</span><button class="icon-btn plain" data-act="closeSheet" aria-label="Close">${J.icon('x', 20)}</button></div>
      <div class="stack">
        <div class="row"><div class="field grow"><label for="fpMin">Min price (₹)</label><input class="input" id="fpMin" type="number" inputmode="numeric" data-change="fprice" data-mode="min" value="${f.priceMin == null ? '' : f.priceMin}"></div>
        <div class="field grow"><label for="fpMax">Max price (₹)</label><input class="input" id="fpMax" type="number" inputmode="numeric" data-change="fprice" data-mode="max" value="${f.priceMax == null ? '' : f.priceMax}"></div></div>
        <div class="field"><span class="flabel">Rating</span><div class="chips">${[[null, 'Any'], [3.5, '3.5★+'], [4, '4★+'], [4.3, '4.3★+']].map(([v, l]) => `<button class="chip${f.minRating === v ? ' on' : ''}" data-act="frating" data-v="${v == null ? '' : v}">${l}</button>`).join('')}</div></div>
        ${brands.length ? `<div class="field"><span class="flabel">Brand</span><div class="chips">${brands.map((b) => `<button class="chip${f.brands.indexOf(b) >= 0 ? ' on' : ''}" data-act="fbrand" data-v="${E(b)}">${E(b)}</button>`).join('')}</div></div>` : ''}
        <div class="field"><span class="flabel">Must-haves</span><div class="chips">${fc.musts.map((m) => `<button class="chip${f.musts.indexOf(m.id) >= 0 ? ' on' : ''}" data-act="fmust" data-id="${m.id}">${E(m.label)}</button>`).join('')}</div></div>
        ${fields}
      </div>
      <div class="row mt16"><button class="btn" data-act="clearFilters">Reset</button><button class="btn primary grow" data-act="closeSheet">Show ${count} model${count === 1 ? '' : 's'}</button></div>`;
  };

  J.sheets.compare = function () {
    const st = J.state.finder;
    const fc = J.finderCat(st.cat);
    const all = J.finderScored(fc.id);
    const ps = st.compare.map((id) => all.find((p) => p.id === id)).filter(Boolean);
    const best = (vals, dir) => {
      const nums = vals.map(J.toNum);
      const ok = nums.filter(J.isNum);
      if (ok.length < 2) return -1;
      const target = dir === 'low' ? Math.min.apply(null, ok) : Math.max.apply(null, ok);
      if (ok.every((v) => v === target)) return -1;
      return nums.map((v, i) => (v === target ? i : -1)).filter((i) => i >= 0);
    };
    const row = (label, cells, hi) => `<tr><td>${E(label)}</td>${cells.map((c, i) => `<td class="${Array.isArray(hi) && hi.indexOf(i) >= 0 ? 'best' : ''}">${c}</td>`).join('')}</tr>`;
    const rows = [];
    rows.push(row('Score', ps.map((p) => J.ui.spill(p._score.best)), best(ps.map((p) => p._score.best), 'high')));
    rows.push(row('Price', ps.map((p) => E(J.inr(p.priceINR) || '–')), best(ps.map((p) => p.priceINR), 'low')));
    rows.push(row('Rating', ps.map((p) => E(J.isNum(J.toNum(p.rating)) ? `${p.rating}★ (${J.compact(p.reviewCount) || '?'})` : '–')), best(ps.map((p) => p._s.reviews), 'high')));
    fc.fields.forEach((fld) => {
      const vals = ps.map((p) => p[fld.k]);
      if (vals.every((v) => v == null || v === '')) return;
      const hi = fld.type === 'num' && fld.better ? best(vals, fld.better) : -1;
      rows.push(row(fld.label, vals.map((v) => E(v == null || v === '' ? '–' : J.ui.fmtField(fld, v))), hi));
    });
    rows.push(row('Good', ps.map((p) => E((p.pros || []).join('; ') || '–')), -1));
    rows.push(row('Not so good', ps.map((p) => E((p.cons || []).join('; ') || '–')), -1));
    rows.push(row('Red flags', ps.map((p) => E((p.redFlags || []).map((x) => x.text).join('; ') || 'None found')), -1));
    return `<div class="sheet-head"><span class="h2">Compare ${ps.length}</span><button class="icon-btn plain" data-act="closeSheet" aria-label="Close">${J.icon('x', 20)}</button></div>
      <div class="tablewrap"><table class="cmp"><thead><tr><th></th>${ps.map((p) => `<th>${E(p.name)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <span class="small muted mt12" style="display:block">Green marks the best in each row.</span>
      <div class="row mt16"><button class="btn" data-act="claudeCompare">${J.icon('sparkle', 16)} Ask Claude to decide</button></div>`;
  };
})();
