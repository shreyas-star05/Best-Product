/*
 * One final pick. Reviews decide first, and every step is plain arithmetic:
 *  - The review bar: a fifth of the most-reviewed product's count, between 50 and 1,000 ratings. Four stars or more at the
 *    bar means "well reviewed".
 *  - Stars are lowered for small counts, so 4.6 from 40 people doesn't beat 4.2 from 16,500.
 *  - A product under the bar gets in only when nothing well reviewed fits, or with a real gap: clearly higher stars even
 *    after that, 30% cheaper, or an edge on something you asked for. It needs two of those to be first, and always says so.
 *  - Then a second AI tries to knock the pick down. Only problems it can quote from the pages count.
 */
(function () {
  const J = window.J;
  const K = {};
  J.pick = K;

  const LOW = { high: 2, medium: 5, low: 8 };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9₹.]+/g, ' ').trim();

  /** products must already be scored (J.score.run). check is the second AI's answer, or null. */
  K.rank = function (products, plan, check) {
    plan = plan || {};
    const list = products.map((p) => {
      const n = Math.max(0, J.toNum(p.reviewCount) || 0);
      const stars = J.toNum(p.rating) || 0;
      const low = n ? stars - 1.8 / Math.sqrt(n) : 0;       // the lowest stars it could really have
      let safe = 9;
      (p.redFlags || []).forEach((f) => { safe = Math.min(safe, LOW[String(f.severity || '').toLowerCase()] || 9); });
      const quality = J.isNum(p.quality) ? p.quality : 6;
      const value = (p._s && J.isNum(p._s.value) ? p._s.value : 0.35) * 10;
      const R = J.clamp((low - 3.4) / 0.12, 0, 10);
      return { p, id: p.id, n, stars, low, safe, price: J.toNum(p.priceINR), score: (40 * R + 30 * quality + 20 * value + 10 * safe) / 100, tag: '', why: '' };
    });
    const top = Math.max(0, ...list.map((x) => x.n));
    const bar = Math.min(1000, Math.max(50, Math.round(0.2 * top)));
    const prices = list.filter((x) => x.p.meets !== 'no' && J.isNum(x.price)).map((x) => x.price);
    const cap = J.isNum(plan.budgetINR) && plan.budgetINR > 0 ? plan.budgetINR * 1.05 : (prices.length ? 2.5 * J.median(prices) : Infinity);

    // what the second AI found, if it could point at the words on the page
    const found = {};
    ((check && check.problems) || []).forEach((q) => { (found[q.id] = found[q.id] || []).push(q); });
    list.forEach((x) => {
      (found[x.id] || []).forEach((q) => {
        if (q.severity === 'high') x.out = q.problem;
        else x.score -= q.severity === 'medium' ? 1 : 0.3;
      });
      if (check && check.pick === x.id) x.score += 0.4;
    });

    const inn = []; const out = []; const maybe = [];
    list.forEach((x) => {
      const drop = (why) => { x.why = why; out.push(x); };
      if (x.out) drop(x.out);
      else if (x.p._cap) drop(x.p._cap);
      else if (x.p.meets === 'no') drop('misses something you asked for');
      else if (!x.stars) drop('no rating found');
      else if (x.stars < 4) drop(`only ${x.stars.toFixed(1)}★`);
      else if (J.isNum(x.price) && x.price > cap) drop(`${J.inr(x.price)} is over ${J.isNum(plan.budgetINR) ? 'your budget' : 'what the others cost'}`);
      else maybe.push(x);
    });
    // best score first; among those within 0.3 points of the best left, the one with more ratings goes first
    const sorted = (xs) => {
      const left = xs.slice().sort((a, b) => b.score - a.score); const done = [];
      while (left.length) {
        const near = left.filter((x) => left[0].score - x.score <= 0.3);
        const next = near.reduce((a, b) => (b.n > a.n ? b : a));
        done.push(next); left.splice(left.indexOf(next), 1);
      }
      return done;
    };
    const well = sorted(maybe.filter((x) => x.n >= bar));
    const bench = well[0];
    const lead = []; const rest = [];
    maybe.filter((x) => x.n < bar).forEach((x) => {
      if (!bench) { x.tag = 'Only fit, few reviews'; x.exception = true; rest.push(x); return; }
      const gap = [];
      if (x.low - bench.low >= 0.2) gap.push(`${(x.stars - bench.stars).toFixed(1)} more stars`);
      if (J.isNum(x.price) && J.isNum(bench.price) && x.price <= 0.7 * bench.price) gap.push(`${Math.round((1 - x.price / bench.price) * 100)}% cheaper`);
      if (x.p.edge) gap.push(J.trim(String(x.p.edge), 50));
      if (x.n < 30 || !gap.length) { x.why = `only ${J.compact(x.n) || 'a few'} ratings, and no big enough advantage`; out.push(x); return; }
      x.tag = 'Exception: ' + gap.join(', ');
      x.exception = true;
      (gap.length > 1 && x.score > bench.score ? lead : rest).push(x);
    });
    well.forEach((x) => { x.tag = 'Well reviewed'; });
    return { bar, top, ranked: sorted(lead).concat(well, sorted(rest)), out };
  };

  /** The candidates the second AI argues about: the leaders, plus what the pages say about each. */
  K.brief = function (res, ranked) {
    return ranked.slice(0, 6).map((x) => {
      const p = x.p;
      const bits = [
        `id: ${x.id}`, `name: ${p.name}`,
        `price: ${J.isNum(x.price) ? '₹' + Math.round(x.price) : 'not found'}`,
        `rating: ${x.stars || 'not found'} from ${x.n || 'an unknown number of'} ratings${p.ratingSource ? ' (' + p.ratingSource + ')' : ''}`,
        `specs: ${(p.specs || []).slice(0, 6).map((s) => s.k + ' ' + s.v).join('; ') || 'none found'}`,
        `good: ${(p.pros || []).join('; ') || '-'}`,
        `bad: ${[].concat(p.cons || [], (p.redFlags || []).map((f) => f.text), p.complaints || []).join('; ') || '-'}`,
      ];
      const lines = K.linesAbout(p, res._pages || [], 700);
      if (lines) bits.push('from the pages: ' + lines);
      return bits.join('\n');
    }).join('\n\n');
  };

  /* Sentences on the pages that name this product, for the second AI to quote. */
  K.linesAbout = function (p, pages, max) {
    const words = norm(p.name).split(' ').filter((w) => w.length > 2 && w !== norm(p.brand)).slice(0, 4);
    if (!words.length) return '';
    const got = []; let len = 0;
    for (const pg of pages) {
      const lines = String((pg.raw || '') + '\n' + (pg.content || '')).split(/\n|(?<=[.!?])\s+/);
      for (let i = 0; i < lines.length && len < max; i++) {
        const l = lines[i].replace(/\s+/g, ' ').trim();
        if (l.length < 25 || l.length > 320) continue;
        const nl = norm(l);
        if (words.filter((w) => nl.indexOf(w) >= 0).length >= Math.min(2, words.length)) { got.push(l); len += l.length; }
      }
      if (len >= max) break;
    }
    return J.uniq(got).join(' | ').slice(0, max);
  };

  /* Keeps only the problems whose quoted words are really in what the second AI was given. */
  K.honest = function (answer, brief, ids) {
    const hay = norm(brief);
    const a = answer || {};
    const ok = (id) => ids.indexOf(id) >= 0;
    return {
      pick: ok(a.pick) ? a.pick : '',
      reason: J.trim(String(a.reason || ''), 260),
      problems: (a.problems || []).filter((q) => {
        const quote = norm(q && q.quote);
        return q && ok(q.id) && q.problem && quote.length >= 8 && hay.indexOf(quote) >= 0 && LOW[q.severity];
      }).slice(0, 8).map((q) => ({ id: q.id, problem: J.trim(String(q.problem), 140), severity: q.severity, quote: J.trim(String(q.quote), 160) })),
    };
  };

  /** The answer shown on top. Frozen into the result, so it doesn't change when you come back to it. */
  K.settle = function (products, plan, check, before) {
    const r = K.rank(products, plan, check);
    const x = r.ranked[0];
    if (!x) return { bar: r.bar, none: true, out: r.out.slice(0, 8).map((o) => ({ name: o.p.name, why: o.why })) };
    const name = (id) => { const p = products.find((q) => q.id === id); return p ? p.name : ''; };
    return {
      id: x.id, tag: x.tag, exception: !!x.exception, bar: r.bar,
      backup: r.ranked[1] ? r.ranked[1].id : '',
      out: r.out.slice(0, 8).map((o) => ({ name: o.p.name, why: o.why })),
      changedFrom: before && before !== x.id ? name(before) : '',
      agreed: !!(check && check.pick === x.id),
      other: check && check.pick && check.pick !== x.id ? name(check.pick) : '',
      watch: ((check && check.problems) || []).filter((q) => q.id === x.id).map((q) => q.problem).slice(0, 2)
        .concat(x.p.meets === 'unknown' && plan && (plan.mustHave || []).length ? ['no page confirms every must-have (' + J.trim(plan.mustHave.join(', '), 70) + ')'] : []),
    };
  };
})();
