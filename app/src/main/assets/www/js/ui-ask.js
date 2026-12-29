/* Section A · Ask: say what you need, get Best buy, Value buy and Recommended lists with scores. */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};

  const STEPS = ['Working out what matters', 'Searching Amazon, Flipkart, reviews and Reddit', 'Reading pages and rating products', 'Checking the ratings of the best ones', 'Picking one, and a second AI checks it'];
  const FIELDS = [['best', 'Best buy'], ['value', 'Value buy'], ['rec', 'Recommended']];

  J.views.ask = function () {
    const a = J.state.ask;
    const parts = [];
    parts.push(`<div class="search" role="search">
      ${J.icon('search', 20)}
      <label class="vh" for="askInput">What do you want to buy?</label>
      <textarea id="askInput" rows="1" enterkeyhint="search" placeholder="What do you need?">${E(a.draft || '')}</textarea>
      <button class="icon-btn" data-act="openPriorities" aria-label="Your priorities">${J.icon('sliders', 20)}</button>
      <button class="icon-btn" style="background:var(--accent);color:var(--on-accent);border-color:transparent" data-act="ask" aria-label="Search">${J.icon('right', 22)}</button>
    </div>`);

    if (a.running) {
      parts.push(`<div class="card glass mt16 stack">
        <div class="row between"><span class="h3">Judging “${E(J.trim(a.runningQuery, 60))}”</span><button class="link" data-act="cancelAsk">Stop</button></div>
        ${J.ui.steps(STEPS, a.step, a.stepDetail)}
        <span class="small muted">Takes about a minute. You can switch tabs; it keeps going.</span>
      </div>`);
    } else if (a.error) {
      parts.push(`<div class="note err mt16">${E(a.error)}</div>
        <div class="row mt8"><button class="btn sm" data-act="ask">${J.icon('refresh', 16)} Try again</button><button class="btn sm" data-act="clearAsk">Clear</button></div>`);
    }

    const res = a.result;
    if (res && !a.running) {
      parts.push(J.views.askResult(res));
    } else if (!a.running) {
      parts.push(J.views.askIdle());
    }
    return parts.join('');
  };

  J.views.askIdle = function () {
    const keys = J.ai.hasKeys();
    const out = [];
    if (!keys.both) {
      out.push(`<div class="card glass mt16 stack">
        <span class="h2">Add your two free keys to start</span>
        <span class="muted small">Best Product uses Google's Gemini to read and score, and Tavily to search the web. Both are free; the keys stay on this phone.</span>
        <div class="row wrap"><button class="btn primary" data-act="openSettings">${J.icon('key', 18)} Add keys</button><button class="btn" data-act="sampleAsk">See a sample</button></div>
      </div>`);
    }
    out.push(`<div class="section-title"><span class="flabel">Try</span></div><div class="chips">${J.EXAMPLES.map((q) =>
      `<button class="chip" data-act="example" data-q="${E(q)}">${E(q)}</button>`).join('')}</div>`);
    const hist = J.history();
    if (hist.length) {
      out.push(`<div class="section-title"><span class="flabel">Recent</span><button class="link" data-act="clearHistory">Clear</button></div><div class="stack" style="gap:8px">` +
        hist.slice(0, 8).map((h) => {
          const top = h.top ? `Best buy: ${h.top}` : '';
          return `<button class="lrow" data-act="openHistory" data-id="${E(h.id)}">${J.icon('history', 18)}<span class="grow stack" style="gap:2px"><span class="h3">${E(J.trim(h.query, 70))}</span><span class="small muted">${E([J.ago(h.at), top].filter(Boolean).join(' · '))}</span></span>${J.icon('right', 18)}</button>`;
        }).join('') + '</div>');
    }
    out.push(`<div class="card glass mt16 stack" style="gap:6px"><span class="h3">${J.icon('bolt', 16)} Tip</span><span class="small muted">Share a product from the Amazon or Flipkart app to Best Product (Share → Best Product) to get its score and better options.</span></div>`);
    return out.join('');
  };

  /* The one to buy, on top of the lists. */
  J.views.finalPick = function (res) {
    const k = res.pick;
    if (!k) return '';
    const why = J.state.ask.whyOut;
    const outList = k.out && k.out.length ? `<button class="link" style="align-self:flex-start" data-act="whyOut" aria-expanded="${why ? 'true' : 'false'}">${why ? 'Hide' : 'Why not the others?'}</button>
      ${why ? `<ul class="plain small">${k.out.map((o) => `<li><b>${E(J.trim(o.name, 60))}</b>: ${E(o.why)}</li>`).join('')}</ul>` : ''}` : '';
    if (k.none) {
      return `<section class="card glass strong stack pick" aria-label="No safe pick"><span class="label rank ok">No safe pick yet</span>
        <span class="small">Nothing here has 4 stars or more and fits what you asked. Try a wider budget or fewer must-haves.</span>${outList}</section>`;
    }
    const p = res.products.find((x) => x.id === k.id);
    if (!p) return '';
    const back = res.products.find((x) => x.id === k.backup);
    const c = res.check;
    const by = c ? c.by.charAt(0).toUpperCase() + c.by.slice(1) : '';
    const said = !c ? (res.checkError ? 'The second AI couldn’t check it this time: ' + res.checkError : '')
      : k.agreed && !k.changedFrom ? `${by} checked it and agrees. ${c.reason}`
        : k.agreed ? `The first choice was ${J.trim(k.changedFrom, 60)}. ${by} changed it to this. ${c.reason}`
          : k.changedFrom ? `The first choice was ${J.trim(k.changedFrom, 60)}, dropped after ${c.by} checked it.`
            : k.other ? `${by} would buy ${J.trim(k.other, 60)} instead: ${c.reason} This one still scores higher.` : `${by} checked it and named no better one.`;
    const watch = J.uniq([].concat(k.watch || [], p.complaints || [], (p.redFlags || []).map((f) => f.text), p.cons || [])).slice(0, 2);
    const buy = J.pipe.storeLinks(p, res.kind).filter((l) => /amazon|flipkart/i.test(l.name)).slice(0, 2);
    return `<section class="card glass strong stack pick" aria-label="The one to buy">
      <div class="row between"><span class="label rank good">The one to buy</span><span class="chip ${k.exception ? 'ok' : 'good'}">${E(k.tag)}</span></div>
      <h2 class="h1" style="margin:0">${E(p.name)}</h2>
      <div class="row wrap" style="gap:8px;align-items:baseline">${J.ui.priceBlock(p)}${J.ui.ratingChip(p)}${p.confirmed ? `<span class="chip good">${J.icon('check', 13)} ${E(p.ratingSource || 'Shop')} rating</span>` : ''}</div>
      ${p.why ? `<span>${E(p.why)}</span>` : ''}
      ${watch.length ? `<div class="note warn small"><b>Watch out:</b> ${E(watch.join('; '))}</div>` : ''}
      ${said ? `<div class="note ${c && (k.agreed || k.changedFrom) ? 'good' : 'info'} small">${E(said)}</div>` : ''}
      <div class="actions">${buy.map((l, i) => `<button class="btn sm${i ? '' : ' primary'}" data-act="open" data-url="${E(l.url)}">${E(l.exact ? 'Open on ' + l.name : 'Find on ' + l.name)} ${J.icon('external', 14)}</button>`).join('')}
        <button class="btn sm" data-act="offers" data-ctx="ask" data-id="${E(p.id)}">${J.icon('tag', 16)} Check offers</button></div>
      ${back ? `<span class="small muted">If it’s out of stock: ${E(back.name)}${J.isNum(J.toNum(back.priceINR)) ? ', ' + J.inr(J.toNum(back.priceINR)) : ''}</span>` : ''}
      ${outList}
      <span class="tiny muted">Prices can be old, so check before you pay. Counts as well reviewed from ${J.compact(k.bar)} ratings.</span>
    </section>`;
  };

  J.views.askResult = function (res) {
    const a = J.state.ask;
    const lists = J.askLists();
    const field = a.field || 'best';
    const label = FIELDS.find((f) => f[0] === field)[1];
    const items = lists[field] || [];
    const meta = [`${res.products.length} products`, `${res.sources.length} sources`, J.ago(res.at)].join(' · ');
    return `<div class="mt16 stack fade-in">
      <div class="row between">
        <div class="stack" style="gap:2px;min-width:0"><span class="h2">${E(res.category || 'Results')}${res.sample ? ' ' + J.ui.sampleTag() : ''}</span><span class="small muted">${E(meta)}</span></div>
        <button class="link" data-act="clearAsk">New search</button>
      </div>
      ${J.views.finalPick(res)}
      ${res.quickTake ? `<div class="card glass strong small" style="padding:12px 14px">${E(res.quickTake)}</div>` : ''}
      <div class="seg" role="tablist" aria-label="Result fields">${FIELDS.map(([k, l]) =>
        `<button role="tab" aria-selected="${k === field}" class="${k === field ? 'on' : ''}" data-act="field" data-f="${k}">${l}</button>`).join('')}</div>
      <span class="small muted" style="margin:0 4px">${E(field === 'best' ? 'Best overall, by your priorities.' : field === 'value' ? 'Most quality per rupee (very weak products left out).' : 'Best match for your profile and need.')}</span>
      ${items.length ? items.map((p, i) => J.ui.card(p, { key: field, rank: i + 1, label, ctx: 'ask', kind: res.kind, open: J.state.open[p.id], sample: res.sample })).join('') :
        '<div class="empty">No products with a known price for this list.</div>'}
      ${J.ui.leftOut(lists.out)}
      <div class="actions">
        <button class="btn sm" data-act="openPriorities">${J.icon('sliders', 16)} Change priorities</button>
        <button class="btn sm" data-act="claudeAsk">${J.icon('sparkle', 16)} Deep dive in Claude</button>
        ${res.sample ? '' : `<button class="btn sm" data-act="reAsk">${J.icon('refresh', 16)} Search again</button>`}
      </div>
      <div class="card glass" style="padding:12px 14px">${J.ui.sources(res.sources, 'Pages read')}</div>
    </div>`;
  };
})();
