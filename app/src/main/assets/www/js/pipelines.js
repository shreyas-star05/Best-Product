/* The research steps: plan → search → read and rate → score. Used by Ask, Daily and Finder. */
(function () {
  const J = window.J;
  const pipe = {};
  J.pipe = pipe;

  const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  const SYSTEM = 'You are the research reader inside "Best Product", a shopping app for one shopper in India. ' +
    'Use ONLY the numbered sources you are given. Never invent products, model names, prices, ratings or review counts: ' +
    'leave a field out when no source states it. Prices are Indian rupees. Prefer products sold in India now. ' +
    'Be strict and consistent when rating on 0-10 scales: 5 is ordinary, 8 is excellent, 10 is rare. Reply with JSON only.';

  pipe.profileText = function () {
    const p = J.settings().profile || {};
    const bits = [];
    if (p.devices) bits.push('devices: ' + p.devices);
    if (p.skinType) bits.push('skin type: ' + p.skinType);
    if (p.hair) bits.push('hair: ' + p.hair);
    if (p.food && p.food !== 'Any') bits.push('food: ' + p.food);
    if (p.avoidIngredients) bits.push('avoids ingredients: ' + p.avoidIngredients);
    if (p.avoidBrands) bits.push('avoids brands: ' + p.avoidBrands);
    if (p.stores && p.stores.length) bits.push('prefers buying on: ' + p.stores.join(', '));
    if (p.city) bits.push('city: ' + p.city);
    if (p.sizes) bits.push('sizes: ' + p.sizes);
    if (p.notes) bits.push('other: ' + p.notes);
    return bits.length ? bits.join('; ') : 'not filled in';
  };

  const str = { type: 'string' };
  const num = { type: 'number' };
  const int = { type: 'integer' };
  const strs = { type: 'array', items: str };

  function productSchema(extra, required) {
    const props = Object.assign({
      name: str, brand: str,
      priceINR: num, priceNote: str, packQty: num, packUnit: str,
      rating: num, reviewCount: int, ratingSource: str, mentions: int,
      quality: num, features: num, trust: num, fit: num,
      fitReasons: strs, tags: strs,
      specs: { type: 'array', items: { type: 'object', properties: { k: str, v: str }, required: ['k', 'v'] } },
      pros: strs, cons: strs,
      redFlags: { type: 'array', items: { type: 'object', properties: { text: str, severity: { type: 'string', enum: ['high', 'medium', 'low'] } }, required: ['text', 'severity'] } },
      ingredients: strs, suitableFor: strs, veg: { type: 'boolean' },
      why: str,
      stores: { type: 'array', items: { type: 'object', properties: { name: str, url: str }, required: ['name'] } },
      sources: { type: 'array', items: int },
    }, extra || {});
    return { type: 'object', properties: props, required: required || ['name', 'brand', 'quality', 'features', 'trust', 'fit', 'why', 'sources'] };
  }

  const RATING_RULES = [
    '- rating and reviewCount: the marketplace rating out of 5 and number of ratings (Amazon.in or Flipkart preferred) exactly as a source states; ratingSource names where. Leave out if not stated.',
    '- mentions: how many different sources mention this product.',
    '- priceINR: a current price in rupees seen in the sources, with priceNote saying where (e.g. "Amazon.in"). Leave out if none is stated.',
    '- trust (0-10): brand reputation, warranty and service in India, and the risk of fakes from third-party sellers.',
    '- redFlags: real problems the sources report (heating, early failures, fake-looking reviews, no BIS mark where it is required, a harsh or risky ingredient, misleading claims). Use severity "high" only for safety, fakes or serious reliability problems.',
    '- tags: up to 3 very short spec chips; specs: up to 6 key specs as {k, v}; pros and cons: up to 3 each, short phrases; why: one short line.',
    '- stores: where it is sold in India (Amazon, Flipkart, Croma, Reliance Digital, Nykaa, BigBasket, Blinkit, Zepto...), with a product URL only if it appears in the sources.',
    '- sources: the [S#] numbers that mention the product.',
  ].join('\n');

  /* Store links: real product links from sources where we have them, otherwise a search on that store. */
  const SEARCH = {
    amazon: (q) => 'https://www.amazon.in/s?k=' + encodeURIComponent(q),
    flipkart: (q) => 'https://www.flipkart.com/search?q=' + encodeURIComponent(q),
    nykaa: (q) => 'https://www.nykaa.com/search/result/?q=' + encodeURIComponent(q),
    bigbasket: (q) => 'https://www.bigbasket.com/ps/?q=' + encodeURIComponent(q),
    'reliance digital': (q) => 'https://www.reliancedigital.in/search?q=' + encodeURIComponent(q),
  };
  pipe.storeLinks = function (p, kind) {
    const out = [];
    const seen = {};
    (p.stores || []).forEach((s) => {
      const name = String(s.name || '').trim();
      const url = J.safeUrl(s.url || '');
      if (!name || seen[name.toLowerCase()]) return;
      if (url) { out.push({ name, url, exact: true }); seen[name.toLowerCase()] = 1; }
    });
    const wanted = ['amazon', 'flipkart'];
    if (kind === 'personal_care') wanted.push('nykaa');
    if (kind === 'food' || kind === 'household') wanted.push('bigbasket');
    if (kind === 'electronics' || kind === 'appliance') wanted.push('reliance digital');
    const q = [p.brand && String(p.name).toLowerCase().indexOf(String(p.brand).toLowerCase()) < 0 ? p.brand : '', p.name].join(' ').trim();
    wanted.forEach((k) => {
      if (!Object.keys(seen).some((n) => n.indexOf(k.split(' ')[0]) >= 0)) {
        out.push({ name: k.replace(/\b\w/g, (c) => c.toUpperCase()), url: SEARCH[k](q), exact: false });
      }
    });
    out.push({ name: 'Compare prices on Google', url: 'https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(q), exact: false });
    return out;
  };

  /* Keeps only store URLs that really appeared in the sources, and turns [S#] into links. */
  function tidy(products, results) {
    const urls = results.map((r) => r.url);
    const blob = results.map((r) => r.url + ' ' + r.raw).join(' ');
    return (products || []).filter((p) => p && p.name).map((p) => {
      p.sourceUrls = J.uniq((p.sources || []).map((n) => urls[Number(n) - 1]).filter(Boolean));
      p.stores = (p.stores || []).map((s) => ({ name: s.name, url: s.url && blob.indexOf(s.url) >= 0 ? s.url : '' }));
      ['quality', 'features', 'trust', 'fit', 'clean'].forEach((k) => { if (p[k] != null) p[k] = J.clamp(Number(p[k]) || 0, 0, 10); });
      if (p.rating != null) { const r = J.toNum(p.rating); p.rating = J.isNum(r) && r > 0 && r <= 5 ? r : undefined; }
      if (p.reviewCount != null) { const n = J.toNum(p.reviewCount); p.reviewCount = J.isNum(n) && n >= 0 ? Math.round(n) : undefined; }
      if (p.priceINR != null) { const n = J.toNum(p.priceINR); p.priceINR = J.isNum(n) && n > 0 ? n : undefined; }
      return p;
    });
  }

  function dedupe(products) {
    const seen = {};
    return products.filter((p) => {
      const k = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  /* ---------- Ask ---------- */

  pipe.ask = async function (query, onStep, isCancelled) {
    const step = (i, detail) => onStep && onStep(i, detail);
    const halt = () => { if (isCancelled && isCancelled()) { const e = new Error('Stopped.'); e.cancelled = true; throw e; } };
    const year = J.year();

    step(0, 'Working out what matters');
    const plan = await J.ai.gen('read', {
      system: SYSTEM,
      prompt: `Today is ${today()}. A shopper in India asks:\n"${query}"\n\nShopper profile: ${pipe.profileText()}\n\n` +
        'Plan the research. Return JSON with:\n' +
        '- category: short product category\n- kind: one of ' + J.KINDS.join(', ') + '\n' +
        '- unit: how to compare price fairly: "piece", "kg", "litre", "100 g" or "100 ml"\n' +
        '- need: one sentence restating exactly what the shopper needs, using the profile where it matters\n' +
        '- mustHave: up to 4 must-have specs or properties\n- budgetINR: the budget in rupees if one was given\n' +
        `- product: the plain product words a shop search needs, with size or type but no budget words (e.g. "65W dual USB-C GaN charger")\n` +
        `- queries: exactly 2 web searches for India in ${year}: (1) expert reviews or comparisons, (2) Reddit India opinions`,
      schema: {
        type: 'object',
        properties: {
          category: str, kind: { type: 'string', enum: J.KINDS }, unit: { type: 'string', enum: ['piece', 'kg', 'litre', '100 g', '100 ml'] },
          need: str, mustHave: strs, budgetINR: num, product: str, queries: strs,
        },
        required: ['category', 'kind', 'unit', 'need', 'product', 'queries'],
      },
      maxTokens: 1200,
    });
    halt();
    if (J.KINDS.indexOf(plan.kind) < 0) plan.kind = 'other';
    // half of the searches are for what buyers say: the star ratings on Amazon and Flipkart
    const what = plan.product || plan.category || query;
    const under = J.isNum(plan.budgetINR) && plan.budgetINR > 0 ? ` under ₹${plan.budgetINR}` : '';
    let queries = (plan.queries || []).filter(Boolean).slice(0, 2);
    if (queries.length < 2) queries = [`best ${query} India ${year} review`, `${query} reddit india`];
    const shops = [
      { q: `${what}${under} best seller stars ratings bought in past month`, domains: ['amazon.in'] },
      { q: `${what}${under} ratings and reviews price`, domains: ['flipkart.com'] },
    ];

    step(1, 'Searching Amazon, Flipkart, reviews and Reddit');
    const results = await J.ai.searchAll(shops.concat(queries), { max: 7 }, (d, n, found) => step(1, `Searched ${d} of ${n} · ${found} pages`));
    halt();
    if (!results.length) throw new Error('No useful pages came back. Try saying it another way.');

    step(2, `Reading ${results.length} pages and rating products`);
    const rubric = J.RUBRIC[plan.kind] || J.RUBRIC.other;
    const ext = await J.ai.gen('verdict', {
      system: SYSTEM,
      prompt: `Today is ${today()}.\nNeed: ${plan.need}\nCategory: ${plan.category}\n` +
        (plan.mustHave && plan.mustHave.length ? 'Must have: ' + plan.mustHave.join('; ') + '\n' : '') +
        (plan.budgetINR ? 'Budget: about ₹' + plan.budgetINR + '\n' : '') +
        `Shopper profile: ${pipe.profileText()}\n\n` +
        'From the sources below, list 8 to 12 distinct products that fit this need and are sold in India, including good budget options. For each:\n' +
        `- quality and features (0-10): ${rubric}\n` +
        '- fit (0-10): how well it fits THIS shopper\'s need and profile; fitReasons: 1-3 short reasons.\n' +
        '- meets: "yes" when the sources show it has every must-have, "no" when it clearly misses one, "unknown" otherwise.\n' +
        '- edge: only if a source states a clear advantage over the others on something this shopper asked for, in under 8 words. Leave it out otherwise.\n' +
        'Prefer products with many ratings on Amazon.in or Flipkart, and give their full names as listed there, with the size or model.\n' +
        RATING_RULES + '\n' +
        (plan.kind === 'personal_care' ? '- ingredients: key ingredients named in the sources; suitableFor: skin or hair types it suits (e.g. "Oily", "Dry", "Sensitive", "All").\n' : '') +
        (plan.kind === 'food' ? '- ingredients: key ingredients; veg: false if it is non-vegetarian.\n' : '') +
        'Also give quickTake: two plain sentences with the overall verdict for this shopper.\n\nSources:\n' + J.ai.pack(results, 44000),
      schema: { type: 'object', properties: { quickTake: str, products: { type: 'array', items: productSchema({ meets: { type: 'string', enum: ['yes', 'no', 'unknown'] }, edge: str }) } }, required: ['products'] },
      maxTokens: 12000,
    });
    halt();
    const products = dedupe(tidy(ext.products, results));
    if (!products.length) throw new Error("Couldn't find clear products in what came back. Try being a bit more specific.");
    products.forEach((p, i) => { p.id = 'p' + (i + 1); });

    step(3, 'Checking the ratings of the best ones');
    await pipe.confirm(products, plan, results, (d) => step(3, d));
    halt();

    step(4, 'Scoring');
    const result = {
      id: J.uid(), at: Date.now(), query, plan, kind: plan.kind, unit: plan.unit, category: plan.category,
      quickTake: ext.quickTake || '', products,
      sources: results.map((r) => ({ title: r.title, url: r.url })), model: ext._model,
    };
    await pipe.decide(result, results, (d) => step(4, d));
    halt();
    J.native.log('ASK_DONE products=' + products.length + ' sources=' + results.length + ' check=' + (result.check ? result.check.by : 'none'));
    return result;
  };

  const scoreAll = (products, plan) => J.score.run(products, { kind: plan.kind, unit: plan.unit, priorities: J.settings().priorities, profile: J.settings().profile });

  /* Looks up the leaders by name on Amazon and Flipkart, so the pick rests on their own star ratings and not on a blog's. */
  pipe.confirm = async function (products, plan, results, say) {
    const lead = J.pick.rank(scoreAll(products, plan), plan, null);
    const list = lead.ranked.concat(lead.out.filter((x) => /rating/.test(x.why) && !x.p._cap)).slice(0, 4).map((x) => x.p);
    if (!list.length) return;
    let pages = [];
    try {
      pages = await J.ai.searchAll(list.map((p) => ({ q: `${p.name} rating out of 5 reviews price customers say`, domains: ['amazon.in', 'flipkart.com'] })), { max: 4 },
        (d, n) => say(`Checked ratings of ${d} of ${n}`));
      if (!pages.length) return;
      const out = await J.ai.gen('read', {
        system: SYSTEM,
        prompt: 'For each product below, read what the shop pages say about exactly that product (same model and size, not a similar one). Return JSON: items, a list of ' +
          '{id, rating (out of 5), reviewCount (number of ratings), priceINR, where ("Amazon.in" or "Flipkart"), complaints (up to 3 things several buyers complain about, short)}. ' +
          'Leave a field out when no page states it for that product. When Amazon and Flipkart differ, use the one with more ratings.\n\nProducts:\n' +
          list.map((p) => `${p.id}: ${p.name}${p.brand ? ' (' + p.brand + ')' : ''}`).join('\n') + '\n\nSources:\n' + J.ai.pack(pages, 30000),
        schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { id: str, rating: num, reviewCount: int, priceINR: num, where: str, complaints: strs }, required: ['id'] } } }, required: ['items'] },
        maxTokens: 2500,
      });
      (out.items || []).forEach((x) => {
        const p = list.find((q) => q.id === x.id);
        if (!p) return;
        const r = J.toNum(x.rating); const n = J.toNum(x.reviewCount); const c = J.toNum(x.priceINR);
        if (J.isNum(r) && r > 0 && r <= 5 && J.isNum(n) && n > 0) { p.rating = r; p.reviewCount = Math.round(n); p.ratingSource = x.where || p.ratingSource; p.confirmed = true; }
        if (J.isNum(c) && c > 0) { p.priceINR = c; p.priceNote = x.where || p.priceNote; }
        if (x.complaints && x.complaints.length) p.complaints = x.complaints.map((t) => J.trim(String(t), 90)).slice(0, 3);
      });
    } catch (e) {
      J.native.log('CONFIRM_ERROR ' + (e.message || e));   // the first reading still stands
    }
    pages.forEach((x) => { if (!results.some((r) => r.url === x.url)) results.push(x); });
  };

  /* Makes the pick, then has a second AI try to knock it down. */
  pipe.decide = async function (result, pages, say) {
    const plan = result.plan;
    const scored = scoreAll(result.products, plan);
    const first = J.pick.rank(scored, plan, null);
    const lead = first.ranked[0];
    result.sources = pages.map((r) => ({ title: r.title, url: r.url }));
    let check = null;
    if (lead && first.ranked.length > 1) {
      const brief = J.pick.brief({ sources: result.sources, _pages: pages }, first.ranked);
      const ids = first.ranked.slice(0, 6).map((x) => x.id);
      const ask = {
        system: 'You are the second opinion in a shopping app for India. Another AI chose a product; your job is to find what it got wrong before the shopper pays. ' +
          'Use only the evidence given. Many genuine ratings matter more than a slightly higher score. Reply with JSON only.',
        prompt: `Shopper asked: ${result.query}\nNeed: ${plan.need}${plan.mustHave && plan.mustHave.length ? '\nMust have: ' + plan.mustHave.join('; ') : ''}${plan.budgetINR ? '\nBudget: ₹' + plan.budgetINR : ''}\n` +
          `The other AI picked: ${lead.id} (${lead.p.name})\n\nCandidates:\n\n${brief}\n\n` +
          'Return JSON: {"pick": the id you would buy, "reason": one plain sentence a shopper understands, "problems": [{"id", "problem": under 15 words, "severity": "high" for safety, fakes, or missing a must-have, "medium" for a complaint several buyers make, "low" otherwise, "quote": the exact words from the evidence above that show it}]}. ' +
          'List only problems you can quote. Agree with the pick when it is right.',
        maxTokens: 2200,
      };
      const groq = J.ai.hasKeys().groq;
      try {
        say(groq ? `${J.ai.SECOND_NAME} is checking the pick` : 'A second Gemini model is checking the pick');
        const a = groq ? await J.ai.groq(ask) : await J.ai.gen('read', Object.assign({}, ask, {
          schema: { type: 'object', properties: { pick: str, reason: str, problems: { type: 'array', items: { type: 'object', properties: { id: str, problem: str, severity: { type: 'string', enum: ['high', 'medium', 'low'] }, quote: str }, required: ['id', 'problem', 'severity', 'quote'] } } }, required: ['pick', 'reason'] },
        }));
        check = Object.assign(J.pick.honest(a, brief, ids), { by: groq ? J.ai.SECOND_NAME : 'a second Gemini model', other: groq });
      } catch (e) {
        result.checkError = e.message || String(e);
        J.native.log('CHECK_ERROR ' + result.checkError);
      }
    }
    result.check = check;
    result.pick = J.pick.settle(scored, plan, check, lead && lead.id);
  };

  /* ---------- Daily ---------- */

  pipe.daily = async function (cat, onStep) {
    const step = (i, d) => onStep && onStep(i, d);
    const year = J.year();
    const qs = [
      `best ${cat.q} brands India ${year} review`,
      `${cat.q} recommendations reddit india`,
      `${cat.q} price rating amazon.in flipkart ${cat.kind === 'personal_care' ? 'nykaa' : 'bigbasket blinkit'}`,
    ];
    step(1, 'Searching');
    const results = await J.ai.searchAll(qs, { max: 6 }, (d, n, found) => step(1, `Searched ${d} of ${n} · ${found} pages`));
    if (!results.length) throw new Error('No useful pages came back. Try again later.');
    step(2, `Reading ${results.length} pages`);
    const rubric = J.RUBRIC[cat.kind] || J.RUBRIC.other;
    const tags = cat.tags ? 'suitableFor: which of these it suits: ' + cat.tags.join(', ') + ' (or "All").\n' : '';
    const ext = await J.ai.gen('read', {
      system: SYSTEM,
      prompt: `Today is ${today()}. Everyday item: ${cat.q}, bought in India (online or quick-commerce).\nShopper profile: ${pipe.profileText()}\n\n` +
        'From the sources, list 8 to 12 popular, widely available products (exact product names with pack sizes). For each:\n' +
        `- quality and features (0-10): ${rubric}\n` +
        '- clean (0-10): how clean the ingredients/composition are (10 = simple, no worrying additives). Leave out for non-consumables.\n' +
        '- fit (0-10): fit for this shopper\'s profile.\n' +
        '- packQty and packUnit: the pack size the price is for (e.g. 5 and "kg", 100 and "ml").\n' +
        RATING_RULES + '\n- ingredients: key ingredients if the sources name them.\n' + tags +
        (cat.kind === 'food' ? '- veg: false only if it is non-vegetarian.\n' : '') +
        '\nSources:\n' + J.ai.pack(results, 40000),
      schema: { type: 'object', properties: { products: { type: 'array', items: productSchema({ clean: num }) } }, required: ['products'] },
      maxTokens: 12000,
    });
    const products = dedupe(tidy(ext.products, results));
    if (!products.length) throw new Error("Couldn't read clear products this time. Try refreshing again.");
    J.native.log('DAILY_DONE ' + cat.id + ' products=' + products.length);
    return { at: Date.now(), catId: cat.id, products, sources: results.map((r) => ({ title: r.title, url: r.url })), model: ext._model };
  };

  /* ---------- Finder ---------- */

  pipe.finder = async function (fc, onStep) {
    const step = (i, d) => onStep && onStep(i, d);
    const year = J.year();
    const qs = fc.queries.map((q) => q.replace('{Y}', year));
    step(1, 'Searching');
    const results = await J.ai.searchAll(qs, { max: 7 }, (d, n, found) => step(1, `Searched ${d} of ${n} · ${found} pages`));
    if (!results.length) throw new Error('No useful pages came back. Try again later.');
    step(2, `Reading ${results.length} pages and filling in specs`);
    const extra = {};
    const fieldLines = fc.fields.map((f) => {
      extra[f.k] = f.type === 'bool' ? { type: 'boolean' } : f.type === 'num' ? num : f.type === 'enum' ? { type: 'string', enum: f.options } : str;
      return `- ${f.k}: ${f.hint}`;
    }).join('\n');
    const ext = await J.ai.gen('verdict', {
      system: SYSTEM,
      prompt: `Today is ${today()}. Category: ${fc.need}.\n\n` +
        'From the sources, list 15 to 25 distinct current models with exact model names. Fill in these specs wherever a source states them (leave a field out otherwise):\n' +
        fieldLines + '\n' +
        `- quality and features (0-10): ${J.RUBRIC[fc.kind] || J.RUBRIC.other}\n- fit (0-10): general fit for a typical Indian home or work-from-home buyer.\n` +
        RATING_RULES + '\n\nSources:\n' + J.ai.pack(results, 46000),
      schema: { type: 'object', properties: { products: { type: 'array', items: productSchema(extra) } }, required: ['products'] },
      maxTokens: 16000,
    });
    const products = dedupe(tidy(ext.products, results));
    if (!products.length) throw new Error("Couldn't read clear models this time. Try again.");
    J.native.log('FINDER_DONE ' + fc.id + ' products=' + products.length);
    return { at: Date.now(), catId: fc.id, products, sources: results.map((r) => ({ title: r.title, url: r.url })), model: ext._model };
  };

  /* "Quiet 1.5 ton inverter AC under 40k" → filters. */
  pipe.nlFilter = async function (fc, text) {
    const fields = fc.fields.map((f) => `${f.k} (${f.type}${f.options ? ': ' + f.options.join('/') : ''}${f.unit ? ', ' + f.unit : ''})`).join('; ');
    const musts = fc.musts.map((m) => `${m.id} = ${m.label}`).join('; ');
    const out = await J.ai.gen('read', {
      system: 'You turn a shopper\'s words into filters for a product finder. Reply with JSON only. Only use the fields given.',
      prompt: `Category: ${fc.name}.\nFields: ${fields}.\nMust-have switches: ${musts}.\nShopper says: "${text}"\n\n` +
        'Return JSON: priceMax and priceMin (rupees, if said), enums (field → list of allowed option strings), mins (number field → minimum), maxs (number field → maximum), musts (list of must-have ids), brands (list, if named), sort (one of "score", "value", "priceLow", "rating").',
      schema: {
        type: 'object',
        properties: {
          priceMax: num, priceMin: num,
          enums: { type: 'array', items: { type: 'object', properties: { field: str, values: strs }, required: ['field', 'values'] } },
          mins: { type: 'array', items: { type: 'object', properties: { field: str, value: num }, required: ['field', 'value'] } },
          maxs: { type: 'array', items: { type: 'object', properties: { field: str, value: num }, required: ['field', 'value'] } },
          musts: strs, brands: strs, sort: { type: 'string', enum: ['score', 'value', 'priceLow', 'rating'] },
        },
      },
      maxTokens: 800,
      temperature: 0,
    });
    return out;
  };

  /* Finds a YouTube review of a product and has Gemini watch it. */
  pipe.youtube = async function (p) {
    const results = await J.ai.search(`${p.name} review`, { max: 6, raw: false, domains: ['youtube.com'] });
    const hit = results.find((r) => /youtube\.com\/watch\?v=|youtu\.be\//.test(r.url));
    if (!hit) throw new Error('No YouTube review found for this one.');
    let out;
    try {
      out = await J.ai.gen('read', {
        parts: [
          { fileData: { fileUri: hit.url } },
          { text: `This is a YouTube review of "${p.name}". For a shopper in India, return JSON: verdict (two sentences), pros (up to 4), cons (up to 4), bestFor (one line). Base it only on the video.` },
        ],
        schema: { type: 'object', properties: { verdict: str, pros: strs, cons: strs, bestFor: str }, required: ['verdict'] },
        maxTokens: 1500,
      });
    } catch (e) {
      e.watchUrl = hit.url;
      throw e;
    }
    return Object.assign({ url: hit.url, title: hit.title }, out);
  };

  /* ---------- Prompts for a deep dive in the Claude app ---------- */

  function line(p, key, i) {
    const bits = [`${i + 1}. ${p.name}`];
    if (p._score && p._score[key] != null) bits.push(`score ${p._score[key]}/100`);
    if (J.isNum(J.toNum(p.priceINR))) bits.push(J.inr(p.priceINR));
    if (J.isNum(J.toNum(p.rating))) bits.push(`${p.rating}★${p.reviewCount ? ' (' + J.compact(p.reviewCount) + ' ratings)' : ''}`);
    if (p.why) bits.push(p.why);
    return bits.join(' · ');
  }
  function profileLine() {
    const t = pipe.profileText();
    return t === 'not filled in' ? '' : `About me: ${t}.\n`;
  }
  pipe.claudeAsk = function (res, lists) {
    const L = lists || J.score.askLists(res.products, 5);
    return `I'm deciding what to buy in India and want a careful second opinion.\n\nWhat I need: ${res.query}\n${profileLine()}` +
      `My shopping app, Best Product, compared ${res.products.length} products from ${res.sources.length} web pages. Its shortlist:\n\n` +
      'Best buy:\n' + L.best.slice(0, 3).map((p, i) => line(p, 'best', i)).join('\n') +
      '\n\nValue buy:\n' + L.value.slice(0, 3).map((p, i) => line(p, 'value', i)).join('\n') +
      '\n\nRecommended for me:\n' + L.rec.slice(0, 3).map((p, i) => line(p, 'rec', i)).join('\n') +
      (res.pick && res.pick.id ? '\n\nIts final pick: ' + ((res.products.find((p) => p.id === res.pick.id) || {}).name || '') + ` (${res.pick.tag})` : '') +
      '\n\nPlease check current prices and offers on Amazon.in and Flipkart, look at recent reviews (Reddit, YouTube), point out anything the app may have missed, and tell me your Best buy, Value buy and Recommended for me, with reasons.';
  };
  pipe.claudeProduct = function (p, context) {
    const specs = (p.specs || []).map((s) => `${s.k}: ${s.v}`).join('; ');
    return `Deep dive before I buy, in India: ${p.name}${p.brand && String(p.name).indexOf(p.brand) < 0 ? ' by ' + p.brand : ''}.\n` +
      (context ? `I'm looking for: ${context}\n` : '') + profileLine() +
      (J.isNum(J.toNum(p.priceINR)) ? `Price seen: ${J.inr(p.priceINR)}${p.priceNote ? ' (' + p.priceNote + ')' : ''}.\n` : '') +
      (specs ? `Key specs: ${specs}.\n` : '') +
      (p.pros && p.pros.length ? `Pros so far: ${p.pros.join('; ')}.\n` : '') +
      (p.cons && p.cons.length ? `Cons so far: ${p.cons.join('; ')}.\n` : '') +
      ((p.redFlags || []).length ? `Flags: ${p.redFlags.map((f) => f.text).join('; ')}.\n` : '') +
      '\nPlease check: long-term reliability and common complaints (Reddit, YouTube), whether reviews look genuine, the current best price and bank offers on Amazon.in and Flipkart, and 2 alternatives I should consider. Then give me a clear buy / wait / skip.';
  };
  pipe.claudeList = function (title, products, key) {
    return `My shopping app, Best Product, ranked ${title} for me (India). Top picks:\n\n` +
      products.slice(0, 6).map((p, i) => line(p, key, i)).join('\n') + '\n\n' + profileLine() +
      'Please check these against current reviews and prices on Amazon.in, Flipkart and quick-commerce apps, flag anything wrong, and tell me which one to buy and why.';
  };
})();
