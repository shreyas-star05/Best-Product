/*
 * The scoring formula. Gemini only reads and rates facts (quality, features, trust, fit on fixed
 * rubrics); the numbers here are plain arithmetic, so the same facts always give the same score.
 *  - Reviews are weighted by how many there are (a Bayesian average): 4.6★ from 200 reviews
 *    does not beat 4.3★ from 50,000.
 *  - Value compares price per unit against the other products found.
 *  - A serious red flag (no BIS mark, fake-review pattern, a risky ingredient) caps the score at 49.
 */
(function () {
  const J = window.J;
  const S = {};
  J.score = S;

  const PRIOR_MEAN = 4.0;
  const PRIOR_N = 250;
  const r01 = (v) => (J.isNum(v) ? J.clamp(v / 10, 0, 1) : null);

  S.defaultPriorities = { price: 4, quality: 8, reviews: 8, brand: 5, tech: 5 };

  S.reviewScore = function (p) {
    const R = J.toNum(p.rating);
    const n = Math.max(0, J.toNum(p.reviewCount) || 0);
    if (!J.isNum(R) || R <= 0) return { v: 0.42, known: false, bayes: null };
    const r = J.clamp(R, 1, 5);
    const bayes = (n / (n + PRIOR_N)) * r + (PRIOR_N / (n + PRIOR_N)) * PRIOR_MEAN;
    const base = J.clamp((bayes - 3.2) / 1.6, 0, 1);
    const mentions = J.clamp((J.toNum(p.mentions) || 1) - 1, 0, 4) / 4;
    return { v: J.clamp(base * 0.88 + mentions * 0.12, 0, 1), known: true, bayes };
  };

  /* Price per kg / litre / 100 g / 100 ml / piece, from the pack size. */
  const UNIT_BASE = { kg: 1000, litre: 1000, '100 g': 100, '100 ml': 100, piece: 1 };
  const UNIT_LABEL = { kg: 'per kg', litre: 'per litre', '100 g': 'per 100 g', '100 ml': 'per 100 ml', piece: '' };
  S.normUnit = function (u) {
    u = String(u || '').toLowerCase();
    if (/100\s*ml/.test(u)) return '100 ml';
    if (/100\s*g/.test(u)) return '100 g';
    if (/^(kg|kilo)/.test(u)) return 'kg';
    if (/^(l|litre|liter|ltr)/.test(u)) return 'litre';
    return 'piece';
  };
  function packBase(qty, unit) {
    qty = J.toNum(qty);
    if (!J.isNum(qty) || qty <= 0) return null;
    const u = String(unit || '').toLowerCase().trim();
    if (/^(kg|kilo)/.test(u)) return qty * 1000;
    if (/^(g|gm|gram)/.test(u)) return qty;
    if (/^(l|litre|liter|ltr)$/.test(u) || u === 'l') return qty * 1000;
    if (/^ml/.test(u)) return qty;
    if (/^(pc|pcs|piece|count|n|nos|bags?|tablets?|units?|refills?|pack)/.test(u)) return qty;
    return null;
  }
  S.unitPrice = function (p, unit) {
    const price = J.toNum(p.priceINR);
    if (!J.isNum(price) || price <= 0) return null;
    const u = S.normUnit(unit);
    if (u === 'piece') {
      const base = packBase(p.packQty, p.packUnit);
      const pieces = /^(pc|pcs|piece|count|n|nos|bags?|tablets?|units?|refills?)/.test(String(p.packUnit || '').toLowerCase()) ? base : null;
      return pieces && pieces > 1 ? price / pieces : price;
    }
    const base = packBase(p.packQty, p.packUnit);
    if (!base) return null;
    return price / (base / UNIT_BASE[u]);
  };
  S.unitLabel = (unit) => UNIT_LABEL[S.normUnit(unit)] || '';

  /* Matches against your profile, worked out on the phone. */
  S.personalFlags = function (p, kind, profile) {
    const flags = [];
    let block = false;
    let bonus = 0;
    profile = profile || {};
    const text = [p.name, p.brand].join(' ').toLowerCase();
    J.words(profile.avoidBrands).forEach((b) => {
      if (b && text.indexOf(b.toLowerCase()) >= 0) { flags.push({ text: 'You avoid ' + b, tone: 'bad' }); block = true; }
    });
    const ingr = [].concat(p.ingredients || [], p.keyIngredients || []).join(' | ').toLowerCase();
    const specText = (p.specs || []).map((s) => (s.k || '') + ' ' + (s.v || '')).join(' ').toLowerCase();
    J.words(profile.avoidIngredients).forEach((w) => {
      const t = w.toLowerCase();
      if (t && (ingr.indexOf(t) >= 0 || specText.indexOf(t) >= 0)) { flags.push({ text: 'Contains ' + w, tone: 'bad' }); block = true; }
    });
    const suits = (p.suitableFor || []).map((x) => String(x).toLowerCase());
    if (kind === 'personal_care' && profile.skinType && suits.length) {
      const st = profile.skinType.toLowerCase();
      if (suits.some((x) => x.indexOf(st) >= 0 || x === 'all' || x.indexOf('all skin') >= 0)) { flags.push({ text: 'Suits ' + profile.skinType.toLowerCase() + ' skin', tone: 'good' }); bonus += 0.03; }
      else if (suits.some((x) => /oily|dry|combination|normal|sensitive/.test(x))) flags.push({ text: 'Not listed for ' + profile.skinType.toLowerCase() + ' skin', tone: 'ok' });
    }
    if (kind === 'food' && profile.food && profile.food !== 'Any') {
      if (p.veg === false && profile.food !== 'Any') { flags.push({ text: 'Not vegetarian', tone: 'bad' }); block = true; }
      if (profile.food === 'Vegan' && p.vegan === false) flags.push({ text: 'Not vegan', tone: 'ok' });
    }
    const pref = (profile.stores || []).map((s) => s.toLowerCase());
    const sold = (p.stores || []).map((s) => String(s.name || '').toLowerCase());
    const hit = pref.find((s) => sold.some((x) => x.indexOf(s.split(' ')[0]) >= 0));
    if (hit) { flags.push({ text: 'On ' + hit.replace(/\b\w/g, (c) => c.toUpperCase()), tone: 'good' }); bonus += 0.02; }
    return { flags, block, bonus: Math.min(bonus, 0.06) };
  };

  S.confidence = function (p) {
    let pts = 0;
    if (J.isNum(J.toNum(p.rating))) pts++;
    const n = J.toNum(p.reviewCount) || 0;
    if (n >= 500) pts++;
    if (n >= 5000) pts++;
    if (J.isNum(J.toNum(p.priceINR))) pts++;
    if ((J.toNum(p.mentions) || 0) >= 2) pts++;
    return pts >= 4 ? 'High' : pts >= 2 ? 'Medium' : 'Low';
  };

  function capFor(p) {
    const flags = p.redFlags || [];
    const high = flags.find((f) => String(f.severity || '').toLowerCase() === 'high');
    const medium = flags.filter((f) => String(f.severity || '').toLowerCase() === 'medium').length;
    return { high: high ? String(high.text || 'Serious issue') : '', medium: Math.min(medium, 2) };
  }

  /**
   * Scores every product. ctx: { kind, unit, priorities, profile }.
   * Adds p._s (parts 0..1), p._score (0..100 per list), p._flags, p._cap, p._conf, p._unitPrice.
   */
  S.run = function (products, ctx) {
    ctx = ctx || {};
    const w = Object.assign({}, S.defaultPriorities, ctx.priorities || {});
    const kind = ctx.kind || 'other';
    const unit = ctx.unit || 'piece';
    const list = (products || []).filter((p) => p && p.name);
    list.forEach((p, i) => {
      p.id = p.id || J.hash(String(p.name) + '|' + i);
      p._unitPrice = S.unitPrice(p, unit);
      p._unitLabel = S.unitLabel(unit);
    });
    const med = J.median(list.map((p) => p._unitPrice));
    const wsum = w.price + w.quality + w.reviews + w.brand + w.tech || 1;
    list.forEach((p) => {
      const q = r01(J.toNum(p.quality));
      const f = r01(J.toNum(p.features));
      const t = r01(J.toNum(p.trust));
      const fit = r01(J.toNum(p.fit));
      const clean = r01(J.toNum(p.clean));
      const rv = S.reviewScore(p);
      let val = 0.35;
      if (J.isNum(p._unitPrice) && J.isNum(med) && med > 0) val = J.clamp(0.5 + 0.5 * Math.log2(med / p._unitPrice), 0, 1);
      const qq = q == null ? 0.5 : q;
      const ff = f == null ? 0.5 : f;
      const tt = t == null ? 0.5 : t;
      const fitv = fit == null ? 0.5 : fit;
      const pf = S.personalFlags(p, kind, ctx.profile);
      const cap = capFor(p);

      const best = (w.quality * qq + w.reviews * rv.v + w.brand * tt + w.tech * ff + w.price * val) / wsum;
      const solid = 0.45 * qq + 0.4 * rv.v + 0.15 * tt;
      let valueBuy = 0.5 * val + 0.5 * solid;
      if (solid < 0.5) valueBuy *= 0.75;
      let rec = 0.55 * best + 0.45 * fitv + pf.bonus;
      const top = 0.6 * rv.v + 0.4 * qq;
      const you = 0.5 * (0.5 * qq + 0.5 * rv.v) + 0.5 * fitv + pf.bonus;

      const finish = (x, personal) => {
        let v = J.clamp(x, 0, 1) * 100;
        v -= cap.medium * 4;
        if (cap.high) v = Math.min(v, 49);
        if (personal && pf.block) v = Math.min(v, 40);
        return Math.round(J.clamp(v, 1, 99));
      };
      p._s = { quality: q, features: f, trust: t, fit, clean, reviews: rv.v, reviewKnown: rv.known, value: val };
      p._score = {
        best: finish(best),
        value: finish(valueBuy),
        rec: finish(rec, true),
        top: finish(top),
        clean: clean == null ? null : finish(0.75 * clean + 0.25 * qq),
        you: finish(you, true),
      };
      p._flags = pf.flags;
      p._cap = cap.high;
      p._conf = S.confidence(p);
    });
    return list;
  };

  const byScore = (key) => (a, b) => (b._score[key] || 0) - (a._score[key] || 0) || (b._s.reviews || 0) - (a._s.reviews || 0);

  /* Ask: three fields, each a ranked list. */
  /* Products with a serious red flag are left out of the lists (and named separately) when at least 3 others remain. */
  S.split = function (list) {
    const ok = list.filter((p) => !p._cap);
    return ok.length >= 3 ? { keep: ok, out: list.filter((p) => p._cap) } : { keep: list, out: [] };
  };
  S.askLists = function (all, n) {
    n = n || 5;
    const sp = S.split(all);
    const list = sp.keep;
    return {
      best: list.slice().sort(byScore('best')).slice(0, n),
      value: list.filter((p) => J.isNum(J.toNum(p.priceINR))).sort(byScore('value')).slice(0, n),
      rec: list.slice().sort(byScore('rec')).slice(0, n),
      out: sp.out,
    };
  };

  /* Daily: four lists per category. */
  S.dailyLists = function (all, tag, n) {
    n = n || 10;
    const sp = S.split(all);
    const list = sp.keep;
    const tagged = tag ? list.filter((p) => (p.suitableFor || []).some((x) => String(x).toLowerCase().indexOf(tag.toLowerCase()) >= 0 || /all/i.test(String(x)))) : list;
    return {
      top: tagged.slice().sort(byScore('top')).slice(0, n),
      value: tagged.filter((p) => J.isNum(p._unitPrice)).sort(byScore('value')).slice(0, n),
      clean: tagged.filter((p) => p._score.clean != null).sort(byScore('clean')).slice(0, n),
      you: tagged.slice().sort(byScore('you')).slice(0, n),
      out: sp.out,
    };
  };

  S.tone = (v) => (!J.isNum(v) ? 'na' : v >= 75 ? 'good' : v >= 55 ? 'ok' : 'bad');

  S.parts = function (p) {
    const s = p._s || {};
    const rows = [
      ['Quality', s.quality],
      ['Reviews', s.reviews],
      ['Value', s.value],
      ['Trust', s.trust],
      ['Features', s.features],
      ['Fit for you', s.fit],
    ];
    if (s.clean != null) rows.splice(1, 0, ['Clean label', s.clean]);
    return rows.filter((r) => r[1] != null);
  };
})();
