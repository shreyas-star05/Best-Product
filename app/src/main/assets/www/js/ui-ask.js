/* Section A · Ask: say what you need, get Best buy, Value buy and Recommended lists with scores. */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};

  const STEPS = ['Working out what matters', 'Searching reviews, Reddit, Amazon, Flipkart and YouTube', 'Reading pages and rating products', 'Scoring'];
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
        <span class="small muted">Takes about 30 to 60 seconds. You can switch tabs; it keeps going.</span>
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
