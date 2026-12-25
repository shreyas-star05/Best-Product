/* Section B · Daily: everyday items as Amazon/Flipkart-style ranked lists, refreshed monthly. */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};

  const LISTS = [['top', 'Top rated'], ['value', 'Best value'], ['clean', 'Cleanest'], ['you', 'For you']];
  const NOTE = {
    top: 'Most loved: rating weighted by number of ratings, plus quality.',
    value: 'Most quality per rupee, compared per unit.',
    clean: 'Simplest, cleanest ingredients first.',
    you: 'Matched to your profile.',
  };

  function ready(aisle) {
    return aisle.cats.filter((c) => J.dailyRaw(c.id)).length;
  }

  J.views.daily = function () {
    const d = J.state.daily;
    if (J.state.food.view) return J.views.food();
    if (d.cat) return J.views.dailyCat(J.cat(d.cat));
    if (d.aisle) return J.views.dailyAisle(J.AISLES.find((a) => a.id === d.aisle));
    const tile = (a) => `<button class="tile glass${a.tall ? ' tall' : ''}" data-act="aisle" data-id="${a.id}">
        <span class="ico ${a.color}">${J.icon(a.icon, 18)}</span>
        <span class="tname">${E(a.name)}</span>
        <span class="tdesc">${E(a.desc)}</span>
        ${a.tall ? `<span class="chips mt8">${a.cats.slice(2, 7).map((c) => `<span class="chip">${E(c.name)}</span>`).join('')}</span>` : ''}
        <span class="tiny muted" style="margin-top:auto">${ready(a)} of ${a.cats.length} ready</span>
      </button>`;
    const A = J.AISLES;
    return `<div class="stack fade-in">
      <div style="margin:2px 4px 4px"><h2 class="h1">Daily</h2><span class="small muted">Everyday lists, refreshed monthly</span></div>
      <button class="tile glass wide foodtile" data-act="foodStart"><span class="ico green">${J.icon('barcode', 20)}</span><span class="grow stack" style="gap:2px"><span class="tname">Food score</span><span class="tdesc">Scan a pack to see how good it is, and why</span></span>${J.icon('right', 18)}</button>
      <div class="bento">
        ${tile(A[0])}${tile(A[1])}${tile(A[2])}
        <button class="tile glass wide" data-act="openBetterOffer">
          <span class="ico violet">${J.icon('tag', 18)}</span>
          <span class="grow stack" style="gap:2px"><span class="tname">Deals now</span><span class="tdesc">Live card offers in Better Offer</span></span>
          ${J.icon('external', 18)}
        </button>
        ${tile(A[3])}${tile(A[4])}
      </div>
    </div>`;
  };

  J.views.dailyAisle = function (a) {
    return `<div class="stack fade-in">
      <div>${J.ui.back('Daily', 'dailyHome')}</div>
      <div style="margin:0 4px"><h2 class="h1">${E(a.name)}</h2><span class="small muted">Tap a list to open it. Each one refreshes once a month.</span></div>
      <div class="stack" style="gap:8px">${a.cats.map((c) => {
        const raw = J.dailyRaw(c.id);
        const status = raw ? `${raw.sample ? 'Sample · ' : ''}Refreshed ${J.ago(raw.at)} · ${raw.products.length} products` : 'Not loaded yet';
        return `<button class="lrow" data-act="dcat" data-id="${c.id}"><span class="ico ${a.color}" style="width:34px;height:34px;border-radius:11px;display:flex;align-items:center;justify-content:center">${J.icon(a.icon, 17)}</span>
          <span class="grow stack" style="gap:2px"><span class="h3">${E(c.name)}</span><span class="small muted">${E(status)}</span></span>${J.icon('right', 18)}</button>`;
      }).join('')}</div>
    </div>`;
  };

  J.views.dailyCat = function (c) {
    const d = J.state.daily;
    const aisle = J.AISLES.find((a) => a.id === c.aisle);
    const raw = J.dailyRaw(c.id);
    const head = `<div>${J.ui.back(aisle.name, 'dailyAisleBack')}</div>
      <div style="margin:0 4px"><h2 class="h1">${E(c.name)}</h2><span class="small muted">Compared ${E(J.score.unitLabel(c.unit) || 'per piece')}</span></div>`;
    if (d.running === c.id) {
      return `<div class="stack fade-in">${head}<div class="card glass stack">${J.ui.steps(['Searching', 'Reading and rating', 'Scoring'], Math.max(0, d.step - 1), d.stepDetail)}<span class="small muted">About 30 seconds.</span></div></div>`;
    }
    if (!raw) {
      const keys = J.ai.hasKeys();
      return `<div class="stack fade-in">${head}
        ${d.error ? `<div class="note err">${E(d.error)}</div>` : ''}
        <div class="card glass stack">
          <span class="h2">Find the best ${E(c.name.toLowerCase())}</span>
          <span class="small muted">Best Product searches reviews, Reddit and store ratings, then ranks what it finds. Uses about 3 of your 1,000 free monthly searches.</span>
          ${keys.both ? `<button class="btn primary" data-act="loadDaily">${J.icon('search', 18)} Load the lists</button>` : `<button class="btn primary" data-act="openSettings">${J.icon('key', 18)} Add your free keys first</button>`}
          ${!keys.both && J.SAMPLE.daily[c.id] ? '<button class="btn" data-act="sampleLists">See a sample</button>' : ''}
        </div></div>`;
    }
    const scored = J.dailyScored(c.id);
    const lists = J.score.dailyLists(scored, d.tag);
    const showClean = ['food', 'personal_care', 'household'].indexOf(c.kind) >= 0 && lists.clean.length > 0;
    const tabs = LISTS.filter(([k]) => k !== 'clean' || showClean);
    const listKey = tabs.some(([k]) => k === d.list) ? d.list : 'top';
    const items = lists[listKey] || [];
    const tags = c.tags || [];
    return `<div class="stack fade-in">${head}
      <div class="row between" style="margin:0 4px"><span class="small muted">${raw.sample ? J.ui.sampleTag() + ' ' : ''}Refreshed ${E(J.ago(raw.at))} · ${raw.products.length} products</span>
        ${raw.sample ? '' : `<button class="link" data-act="loadDaily">${J.icon('refresh', 15)} Refresh</button>`}</div>
      ${d.error ? `<div class="note err">${E(d.error)}</div>` : ''}
      ${tags.length ? `<div class="chips"><button class="chip${!d.tag ? ' on' : ''}" data-act="dtag" data-t="">All</button>${tags.map((t) => `<button class="chip${d.tag === t ? ' on' : ''}" data-act="dtag" data-t="${E(t)}">${E(t)}</button>`).join('')}</div>` : ''}
      <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === listKey}" class="${k === listKey ? 'on' : ''}" data-act="dlist" data-l="${k}">${l}</button>`).join('')}</div>
      <span class="small muted" style="margin:0 4px">${E(NOTE[listKey])}</span>
      <div class="stack" style="gap:8px">${items.length ? items.map((p, i) => {
        const chips = listKey === 'clean' && p._s.clean != null ? `<span class="chip good">Clean ${Math.round(p._s.clean * 10)}/10</span>` :
          (p.suitableFor || []).slice(0, 2).map((t) => `<span class="chip">${E(t)}</span>`).join('');
        return J.ui.row(p, { key: listKey, rank: i + 1, ctx: 'daily', kind: c.kind, open: J.state.open[p.id], chips, note: p.why, sample: raw.sample });
      }).join('') : '<div class="empty">Nothing matches this filter yet.</div>'}</div>
      ${J.ui.leftOut(lists.out)}
      <div class="actions"><button class="btn sm" data-act="claudeDaily">${J.icon('sparkle', 16)} Deep dive in Claude</button></div>
      <div class="card glass" style="padding:12px 14px">${J.ui.sources(raw.sources, 'Pages read')}</div>
    </div>`;
  };
})();
