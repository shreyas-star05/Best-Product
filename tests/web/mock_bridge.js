// Stands in for the Android bridge (window.BestNative) in a desktop browser test.
(function () {
  const launch = window.__launch || {};
  const keys = window.__keys || {};
  window.__logs = [];
  window.__opened = [];
  window.__shared = [];
  window.__copied = [];
  window.__calls = [];
  const send = (id, obj) => setTimeout(() => window.Best.onNative('net', JSON.stringify(Object.assign({ id }, obj))), 60 + Math.random() * 120);
  const gem = (obj) => ({ ok: true, status: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }] }) });
  const P = (name, brand, price, rating, n, q, f, t, fit, extra) => Object.assign({ name, brand, priceINR: price, rating, reviewCount: n, mentions: 2, quality: q, features: f, trust: t, fit, tags: ['tag1', 'tag2'], specs: [{ k: 'Spec', v: 'Value' }], pros: ['Good thing'], cons: ['Bad thing'], redFlags: [], why: 'Because it is good.', stores: [{ name: 'Amazon', url: 'https://www.amazon.in/dp/TEST1' }, { name: 'Flipkart', url: 'https://made.up/not-in-sources' }], sources: [1, 2] }, extra || {});
  window.BestNative = {
    ready() { return JSON.stringify(Object.assign({ inApp: true, version: '1.0.test', sdk: 35, debug: true, night: !!window.__night, claudeApp: true }, launch)); },
    keyState() { return JSON.stringify({ gemini: !!keys.gemini, tavily: !!keys.tavily, geminiHint: keys.gemini ? '••••abcd' : undefined, tavilyHint: keys.tavily ? '••••wxyz' : undefined, groq: !!keys.groq, groqHint: keys.groq ? '••••gsk1' : undefined }); },
    setKey(kind, v) { keys[kind] = v; return true; },
    clearKey(kind) { delete keys[kind]; },
    request(id, kind, payload) {
      const p = JSON.parse(payload);
      window.__calls.push({ kind, payload: p });
      if (window.__fail && window.__fail[kind]) return send(id, window.__fail[kind]);
      if (kind === 'gemini.models') {
        return send(id, { ok: true, status: 200, body: JSON.stringify({ models: [
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.1-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.7-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash-preview', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.5-flash-image', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
        ] }) });
      }
      if (kind === 'groq.chat') {
        const said = window.__second || { pick: 'p1', reason: 'It charges both devices and has by far the most ratings.', problems: [{ id: 'p1', problem: 'Never said on any page', severity: 'high', quote: 'this charger exploded in my hand' }] };
        return send(id, { ok: true, status: 200, body: JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(said) } }] }) });
      }
      if (kind === 'tavily.search') {
        const q = p.body.query;
        if (window.__noFlipkart && (p.body.include_domains || []).join() === 'flipkart.com') return send(id, { ok: true, status: 200, body: JSON.stringify({ results: [] }) });
        if ((p.body.include_domains || []).indexOf('youtube.com') >= 0) {
          return send(id, { ok: true, status: 200, body: JSON.stringify({ results: [{ title: 'Charger review', url: 'https://www.youtube.com/watch?v=abcDEF12345', content: 'Review video' }] }) });
        }
        const res = [1, 2, 3].map((i) => ({ title: 'Result ' + i + ' for ' + q, url: 'https://example' + i + '.in/' + encodeURIComponent(q).slice(0, 30), content: 'Snippet ' + i + ' price ₹2,499 rating 4.4 out of 5', raw_content: '# Heading\nSome text\nPrice: ₹2,499\nRating 4.4/5 from 38,000 ratings\n[link](https://www.amazon.in/dp/TEST1)\n' }));
        return send(id, { ok: true, status: 200, body: JSON.stringify({ results: res }) });
      }
      if (kind === 'gemini.generate') {
        const parts = p.body.contents[0].parts;
        const text = parts.map((x) => x.text || '').join(' ');
        if (parts.some((x) => x.fileData)) return send(id, gem({ verdict: 'Solid charger, stays cool.', pros: ['Cool running'], cons: ['Pricey'], bestFor: 'Phone plus laptop' }));
        if (/Plan the research/.test(text)) return send(id, gem({ category: 'USB-C charger', kind: 'electronics', unit: 'piece', need: 'Charge phone and laptop', mustHave: ['65W'], product: '65W dual USB-C charger', queries: ['q1', 'q2', 'q3', 'q4'] }));
        if (/For each product below, read what the shop pages say/.test(text)) return send(id, gem({ items: [{ id: 'p1', rating: 4.3, reviewCount: 41250, priceINR: 2399, where: 'Amazon.in', complaints: ['Plug is loose in some sockets'] }, { id: 'p9', rating: 5, reviewCount: 1 }] }));
        if (/second opinion in a shopping app/.test(p.body.systemInstruction ? p.body.systemInstruction.parts[0].text : '')) return send(id, gem({ pick: 'p1', reason: 'Most ratings at this price.', problems: [] }));
        if (/fit this need and are sold in India/.test(text)) return send(id, gem({ quickTake: 'Get a 65W GaN charger.', products: [
          P('Test Charger A 65W', 'Alpha', 2499, 4.4, 38000, 8.5, 8, 8, 9),
          P('Test Charger B 100W', 'Beta', 4499, 4.5, 6000, 9, 9.5, 8.5, 7),
          P('Test Charger C 45W', 'Gamma', 1799, 4.2, 9000, 7.5, 6.5, 7.5, 7),
          P('Test Charger D cheap', 'Delta', 699, 3.6, 800, 4, 5, 3, 5, { redFlags: [{ text: 'Overheats', severity: 'high' }] }),
          P('Test Charger A 65W', 'Alpha', 2499, 4.4, 38000, 8.5, 8, 8, 9),
          P('Test Charger E', 'Epsilon', null, null, null, 6, 6, 6, 6),
        ] }));
        if (/popular, widely available products/.test(text)) return send(id, gem({ products: [
          P('Test Wash 100 ml', 'Hm', 349, 4.3, 42000, 8, 7, 8, 8, { packQty: 100, packUnit: 'ml', clean: 8, suitableFor: ['Oily'] }),
          P('Test Wash 150 ml', 'Ij', 199, 4.2, 95000, 7, 6, 8, 7, { packQty: 150, packUnit: 'ml', clean: 6, suitableFor: ['Normal', 'Oily'] }),
          P('Test Wash 200 ml', 'Kl', 650, 4.5, 8000, 8.5, 7.5, 8, 7.5, { packQty: 200, packUnit: 'ml', clean: 8.5, suitableFor: ['All'] }),
        ] }));
        if (/list 15 to 25 distinct current models/.test(text)) return send(id, gem({ products: [
          P('Test AC 1', 'Pq', 46990, 4.3, 9000, 8.5, 8, 9, 8, { tonnage: '1.5', star: '5', inverter: true, condenser: 'Copper', iseer: 5.2, noiseDb: 33, wifi: true, compressorWarrantyYears: 10, maxAmbientC: 52 }),
          P('Test AC 2', 'Rs', 33990, 4.1, 22000, 7, 7, 8, 7, { tonnage: '1.5', star: '3', inverter: true, condenser: 'Copper', iseer: 4.3, noiseDb: 38, wifi: false, compressorWarrantyYears: 5, maxAmbientC: 52 }),
          P('Test AC 3', 'Tu', 28990, 3.8, 2000, 5.5, 5, 6, 5, { tonnage: '1', star: '3', inverter: false, condenser: 'Aluminium', iseer: 3.6, noiseDb: 44, wifi: false, compressorWarrantyYears: 5, maxAmbientC: 48 }),
        ] }));
        if (/turn a shopper/.test(p.body.systemInstruction ? p.body.systemInstruction.parts[0].text : '')) return send(id, gem({ priceMax: 45000, enums: [{ field: 'tonnage', values: ['1.5'] }], maxs: [{ field: 'noiseDb', value: 36 }], musts: ['inverter'], sort: 'score' }));
        return send(id, gem({ products: [] }));
      }
      if (kind === 'off.get') {
        const food = (code, name, n, extra) => Object.assign({ code, product_name: name, brands: 'Sample', quantity: '100 g', categories_tags: ['en:biscuits'], categories_hierarchy: ['en:snacks', 'en:biscuits'], lang: 'en', completeness: 0.9,
          nutriments: { 'energy-kcal_100g': n[0], sugars_100g: n[1], fat_100g: n[2], 'saturated-fat_100g': n[3], sodium_100g: n[4], proteins_100g: n[5], fiber_100g: n[6], carbohydrates_100g: n[7] } }, extra || {});
        const glucose = food('8901063142107', 'Glucose biscuits', [451, 25, 13, 6.4, 0.26, 7, 1, 77], { ingredients_text_en: 'Wheat Flour (68%), Sugar, Palm Oil, Invert Sugar Syrup, Leavening Agents [503(ii), 500(ii)], Milk Solids, Salt, Emulsifiers [322, 471]. Contains Wheat, Milk.' });
        const oats = food('8901063142114', 'Oats biscuits', [420, 4, 12, 1.5, 0.12, 12, 9, 60], { ingredients_text_en: 'Rolled Oats (80%), Sunflower Oil, Jaggery, Salt.' });
        const u = String(p.url);
        if (u.indexOf('/product/8901063142107') > 0) return send(id, { ok: true, status: 200, body: JSON.stringify({ status: 1, product: glucose }) });
        if (u.indexOf('/product/') > 0) return send(id, { ok: false, status: 404, body: '{"status":0}' });
        return send(id, { ok: true, status: 200, body: JSON.stringify({ products: [glucose, oats] }) });
      }
      if (kind === 'food.scan') return send(id, window.__scan || { ok: true, code: '8901063142107' });
      if (kind === 'food.label') {
        const line = (t, y) => ({ text: t, box: [20, y, 620, y + 24], words: t.split(' ').map((w, i) => ({ text: w, box: [20 + i * 120, y, 120 + i * 120, y + 24] })) });
        const L = ['Nutritional Information per 100 g', 'Energy (kcal) 389', 'Protein (g) 13', 'Carbohydrate (g) 66', 'Total Sugars (g) 1', 'Total Fat (g) 7', 'Saturated Fat (g) 1.2', 'Dietary Fibre (g) 10', 'Sodium (mg) 2', 'Ingredients: Rolled Oats (100%).'].map((t, i) => line(t, 20 + i * 34));
        return send(id, { ok: true, w: 640, h: 400, preview: '', ocr: { text: L.map((l) => l.text).join('\n'), blocks: [{ lines: L }] } });
      }
      send(id, { ok: false, status: 0, error: 'unknown' });
    },
    openUrl(u) { window.__opened.push(u); return true; },
    shareText(t, target) { window.__shared.push({ t, target }); return target === 'claude' ? 'claude' : 'chooser'; },
    copy(t) { window.__copied.push(t); return true; },
    setBars(light) { window.__bars = light; },
    haptic() {},
    log(m) { window.__logs.push(m); },
    exitApp() {},
  };
})();
