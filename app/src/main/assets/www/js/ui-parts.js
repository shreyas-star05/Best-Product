/* Pieces shared by the screens: score rings, product cards, progress, sources. */
(function () {
  const J = window.J;
  const ui = {};
  J.ui = ui;
  const E = J.esc;

  ui.ring = function (score, size) {
    size = size || 60;
    const r = size / 2 - 5;
    const c = 2 * Math.PI * r;
    const tone = J.score.tone(score);
    const color = tone === 'good' ? 'var(--good)' : tone === 'ok' ? 'var(--ok)' : 'var(--bad)';
    const dash = J.isNum(score) ? (c * score) / 100 : 0;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Score ${score} out of 100" style="flex:none">` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="6"></circle>` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>` +
      `<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-family="Space Grotesk, Inter, sans-serif" font-size="${Math.round(size * 0.29)}" font-weight="700" fill="var(--text)">${J.isNum(score) ? score : '–'}</text></svg>`;
  };

  ui.spill = (score) => `<span class="spill ${J.score.tone(score)}" aria-label="Score ${score}">${J.isNum(score) ? score : '–'}</span>`;

  ui.sampleTag = () => '<span class="sample-tag">Sample</span>';

  ui.ratingChip = function (p) {
    const r = J.toNum(p.rating);
    if (!J.isNum(r)) return '<span class="chip">No rating found</span>';
    const n = J.toNum(p.reviewCount);
    return `<span class="chip">${r.toFixed(1)}★${n ? ' · ' + J.compact(n) + ' ratings' : ''}</span>`;
  };

  ui.priceBlock = function (p, small) {
    const price = J.toNum(p.priceINR);
    if (!J.isNum(price)) return '<div class="pprice"><span class="unit">Price not found · check the store</span></div>';
    let unit = '';
    if (J.isNum(p._unitPrice) && p._unitLabel) unit = `<span class="unit">${J.inrUnit(p._unitPrice)} ${E(p._unitLabel)}</span>`;
    return `<div class="pprice"><span class="price${small ? ' sm' : ''}">${J.inr(price)}</span>${unit}</div>`;
  };

  ui.flags = function (p) {
    const bits = [];
    if (p._cap) bits.push(`<span class="chip bad">${J.icon('alert', 13)} ${E(J.trim(p._cap, 60))}</span>`);
    (p._flags || []).forEach((f) => bits.push(`<span class="chip ${f.tone}">${E(f.text)}</span>`));
    if (p._conf && p._conf !== 'High') bits.push(`<span class="chip ${p._conf === 'Low' ? 'ok' : ''}" title="How much data backs this score">${p._conf} confidence</span>`);
    return bits.length ? `<div class="chips">${bits.join('')}</div>` : '';
  };

  ui.bars = function (p) {
    return '<div class="bars">' + J.score.parts(p).map(([k, v]) => {
      const pct = Math.round(v * 100);
      const tone = J.score.tone(pct);
      return `<span class="muted">${E(k)}</span><div class="bar"><i class="${tone}" style="width:${pct}%"></i></div><b>${pct}</b>`;
    }).join('') + '</div>';
  };

  ui.list = (title, items) => (items && items.length ? `<div><div class="flabel">${E(title)}</div><ul class="plain">${items.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>` : '');

  ui.specs = function (p, fc) {
    const rows = [];
    if (fc) {
      fc.fields.forEach((f) => {
        const v = p[f.k];
        if (v == null || v === '') return;
        rows.push([f.label, ui.fmtField(f, v)]);
      });
    }
    (p.specs || []).forEach((s) => rows.push([s.k, s.v]));
    if (p.ingredients && p.ingredients.length) rows.push(['Key ingredients', p.ingredients.join(', ')]);
    if (p.suitableFor && p.suitableFor.length) rows.push(['Suits', p.suitableFor.join(', ')]);
    if (p.priceNote) rows.push(['Price seen', p.priceNote]);
    if (p.ratingSource) rows.push(['Rating from', p.ratingSource]);
    if (!rows.length) return '';
    return `<dl class="kv">${rows.slice(0, 16).map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join('')}</dl>`;
  };

  ui.fmtField = function (f, v) {
    if (f.type === 'bool') return v === true ? 'Yes' : v === false ? 'No' : '–';
    if (f.k === 'tonnage') return v + ' ton';
    if (f.k === 'star') return v + ' star';
    if (f.unit) return v + (f.unit === '°C' ? '' : ' ') + f.unit;
    return String(v);
  };

  ui.stores = function (p, kind) {
    const links = J.pipe.storeLinks(p, kind);
    return `<div><div class="flabel">Where to buy</div><div class="actions mt8">${links.map((l) =>
      `<button class="btn sm" data-act="open" data-url="${E(l.url)}">${E(l.exact ? l.name : l.name.indexOf('Compare') === 0 ? l.name : 'Search ' + l.name)} ${J.icon('external', 14)}</button>`).join('')}</div></div>`;
  };

  ui.sources = function (urls, label) {
    const list = (urls || []).map((u) => (typeof u === 'string' ? { url: u, title: '' } : u)).filter((s) => J.safeUrl(s.url));
    if (!list.length) return '';
    return `<div class="sources"><div class="flabel">${E(label || 'Sources')}</div>${list.slice(0, 12).map((s) =>
      `<a href="#" data-act="open" data-url="${E(s.url)}">${E(s.title ? J.trim(s.title, 70) + ' · ' : '')}${E(J.domain(s.url))}</a>`).join('')}</div>`;
  };

  ui.youtube = function (p) {
    const y = p._yt;
    if (!y) return '';
    if (y.loading) return '<div class="note info row"><span class="spin"></span>Finding and watching a YouTube review…</div>';
    if (y.error) {
      return `<div class="note err">${E(y.error)}${y.url ? ` <button class="link" data-act="open" data-url="${E(y.url)}">Open on YouTube</button>` : ''}</div>`;
    }
    return `<div class="note info stack" style="gap:6px"><b>YouTube review</b><span>${E(y.verdict || '')}</span>` +
      (y.pros && y.pros.length ? `<span>+ ${E(y.pros.join(' · '))}</span>` : '') +
      (y.cons && y.cons.length ? `<span>− ${E(y.cons.join(' · '))}</span>` : '') +
      (y.bestFor ? `<span>Best for: ${E(y.bestFor)}</span>` : '') +
      `<button class="link" style="align-self:flex-start" data-act="open" data-url="${E(y.url)}">Watch: ${E(J.trim(y.title || 'the review', 50))}</button></div>`;
  };

  /** The details shown when a product card is opened. */
  ui.details = function (p, o) {
    const fc = o.fc;
    const ctx = o.ctx;
    return `<div class="more fade-in">
      ${ui.bars(p)}
      ${p.fitReasons && p.fitReasons.length ? ui.list('Why it fits you', p.fitReasons) : ''}
      ${ui.list('Good', p.pros)}
      ${ui.list('Not so good', p.cons)}
      ${(p.redFlags || []).length ? ui.list('Red flags', p.redFlags.map((f) => f.text + (f.severity === 'high' ? ' (serious)' : ''))) : ''}
      ${ui.specs(p, fc)}
      ${ui.youtube(p)}
      ${ui.stores(p, o.kind)}
      <div class="actions">
        ${o.kind === 'food' && !o.sample ? `<button class="btn sm" data-act="foodFind" data-ctx="${ctx}" data-id="${E(p.id)}">${J.icon('barcode', 16)} Food score</button>` : ''}
        <button class="btn primary sm" data-act="offers" data-ctx="${ctx}" data-id="${E(p.id)}">${J.icon('tag', 16)} Check offers</button>
        <button class="btn sm" data-act="claudeProduct" data-ctx="${ctx}" data-id="${E(p.id)}">${J.icon('sparkle', 16)} Deep dive in Claude</button>
        ${o.sample || (p._yt && (p._yt.loading || p._yt.verdict)) ? '' : `<button class="btn sm" data-act="youtube" data-ctx="${ctx}" data-id="${E(p.id)}">${J.icon('play', 16)} YouTube review</button>`}
      </div>
      ${ui.sources(p.sourceUrls, 'Where this came from')}
    </div>`;
  };

  /** A full product card (Ask results). */
  ui.card = function (p, o) {
    const score = p._score[o.key];
    const tone = J.score.tone(score);
    const tags = (p.tags || []).slice(0, 3).map((t) => `<span class="chip">${E(t)}</span>`).join('');
    const open = o.open;
    return `<article class="pcard glass" data-pid="${E(p.id)}">
      <div class="pmain" data-act="toggle" data-ctx="${o.ctx}" data-id="${E(p.id)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}">
        ${ui.ring(score, 60)}
        <div class="pbody">
          <span class="label rank ${tone}">#${o.rank} ${E(o.label)}</span>
          <h3 class="pname">${E(p.name)}</h3>
          ${p.brand && String(p.name).toLowerCase().indexOf(String(p.brand).toLowerCase()) < 0 ? `<span class="small muted">${E(p.brand)}</span>` : ''}
          <div class="chips">${tags}${ui.ratingChip(p)}</div>
          ${ui.priceBlock(p)}
          ${p.why ? `<div class="why">${E(p.why)}</div>` : ''}
          ${ui.flags(p)}
        </div>
        <span class="muted" style="align-self:center">${J.icon(open ? 'up' : 'down', 18)}</span>
      </div>
      ${open ? ui.details(p, o) : ''}
    </article>`;
  };

  /** A compact list row (Daily lists, Finder results) that opens into the same details. */
  ui.row = function (p, o) {
    const score = p._score[o.key];
    const open = o.open;
    const sub = [p.brand && String(p.name).toLowerCase().indexOf(String(p.brand).toLowerCase()) < 0 ? p.brand : '', J.isNum(J.toNum(p.rating)) ? `${J.toNum(p.rating).toFixed(1)}★${p.reviewCount ? ' · ' + J.compact(p.reviewCount) : ''}` : ''].filter(Boolean).join(' · ');
    const price = J.isNum(J.toNum(p.priceINR)) ? `<span class="price sm">${J.inr(p.priceINR)}</span>${J.isNum(p._unitPrice) && p._unitLabel ? ` <span class="unit">${J.inrUnit(p._unitPrice)} ${E(p._unitLabel)}</span>` : ''}` : '<span class="unit">Price not found</span>';
    return `<div class="glass" style="border-radius:20px" data-pid="${E(p.id)}">
      <div class="row" style="padding:12px 14px;align-items:flex-start" data-act="toggle" data-ctx="${o.ctx}" data-id="${E(p.id)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}">
        <span class="num" style="font-family:var(--display);font-weight:700;color:var(--text2);width:18px;padding-top:3px">${o.rank}</span>
        <div class="grow stack" style="gap:4px">
          <span class="h3">${E(p.name)}</span>
          ${sub ? `<span class="small muted">${E(sub)}</span>` : ''}
          ${o.chips ? `<div class="chips">${o.chips}</div>` : ''}
          <div class="pprice">${price}</div>
          ${o.note ? `<span class="small muted">${E(o.note)}</span>` : ''}
          ${ui.flags(p)}
        </div>
        <div class="stack" style="gap:8px;align-items:flex-end">${ui.spill(score)}${o.extra || ''}</div>
      </div>
      ${open ? `<div style="padding:0 14px 14px">${ui.details(p, o)}</div>` : ''}
    </div>`;
  };

  ui.steps = function (labels, current, detail) {
    return `<div class="steps">${labels.map((l, i) => {
      const cls = i < current ? 'done' : i === current ? 'now' : '';
      const mark = i < current ? `<span class="check">${J.icon('check', 12, 'stroke-width="3"')}</span>` : i === current ? '<span class="spin"></span>' : '<span class="wait"></span>';
      return `<div class="step ${cls}">${mark}<span>${E(i === current && detail ? detail : l)}</span></div>`;
    }).join('')}</div>`;
  };

  ui.leftOut = function (out) {
    if (!out || !out.length) return '';
    return `<div class="note warn small">${J.icon('alert', 14)} Left out for serious red flags: ${out.map((p) => `<b>${E(p.name)}</b> (${E(J.trim(p._cap, 50))})`).join('; ')}</div>`;
  };

  ui.back = (label, act) => `<button class="btn sm" data-act="${act}" style="padding-left:8px">${J.icon('left', 18)} ${E(label)}</button>`;
})();
