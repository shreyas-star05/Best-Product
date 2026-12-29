/* Sample data: shown only when you tap "See a sample" (before adding keys) and in the test build. Clearly labelled. */
(function () {
  const J = window.J;
  const src = [{ title: 'Sample source', url: 'https://www.amazon.in/' }, { title: 'Sample source', url: 'https://www.flipkart.com/' }];
  const st = (a) => a.map((n) => ({ name: n, url: '' }));

  J.SAMPLE = {};

  J.SAMPLE.ask = {
    id: 'sample-ask', sample: true, at: Date.now(), query: '65W charger for my phone and laptop',
    kind: 'electronics', unit: 'piece', category: 'USB-C charger',
    plan: { need: 'A fast USB-C charger that can charge a phone and a laptop together.' },
    quickTake: 'A two-port 65W GaN charger with PD and PPS covers a phone and a laptop together. Skip unbranded chargers without a BIS mark.',
    sources: src,
    pick: { id: 'p1', tag: 'Well reviewed', bar: 1000, backup: 'p2', agreed: true, watch: [], out: [{ name: 'Generic 65W fast charger', why: 'Several reviews mention overheating' }, { name: 'Budget 65W dual-port charger', why: 'No BIS mark on the listing' }] },
    check: { by: 'GPT-OSS 120B', pick: 'p1', reason: 'It charges both devices at once and has the most ratings at this price.', problems: [] },
    products: [
      { id: 'p1', name: 'Dual USB-C 65W GaN charger', brand: 'Brand A', priceINR: 2499, rating: 4.4, reviewCount: 38000, mentions: 4, quality: 8.5, features: 8, trust: 8, fit: 9,
        tags: ['65W', 'PD + PPS', 'BIS'], specs: [{ k: 'Ports', v: '2 × USB-C' }, { k: 'Output', v: '65W (45W + 20W when split)' }, { k: 'Standards', v: 'USB PD 3.0, PPS' }, { k: 'Certification', v: 'BIS' }],
        pros: ['Charges phone and laptop together', 'Runs cool', 'Compact GaN size'], cons: ['No USB-A port'], redFlags: [],
        fitReasons: ['Powers a phone and a laptop at once'], why: 'Best balance of speed, size and safety.', stores: st(['Amazon', 'Flipkart']), sources: [1, 2], sourceUrls: [] },
      { id: 'p2', name: '3-port 65W GaN charger', brand: 'Brand B', priceINR: 2999, rating: 4.3, reviewCount: 21000, mentions: 3, quality: 8.5, features: 9, trust: 8, fit: 8.5,
        tags: ['65W', '2C + 1A', 'BIS'], specs: [{ k: 'Ports', v: '2 × USB-C, 1 × USB-A' }, { k: 'Output', v: '65W total' }, { k: 'Standards', v: 'USB PD 3.0, PPS, QC' }],
        pros: ['Extra USB-A port', 'Good build'], cons: ['Slightly bigger'], redFlags: [], why: 'Best if you also charge older gadgets.', stores: st(['Amazon']), sources: [1] },
      { name: 'Compact 45W USB-C charger', brand: 'Brand C', priceINR: 1799, rating: 4.2, reviewCount: 9000, mentions: 2, quality: 7.5, features: 6.5, trust: 7.5, fit: 7,
        tags: ['45W', 'PPS'], specs: [{ k: 'Ports', v: '1 × USB-C' }, { k: 'Output', v: '45W' }], pros: ['Small', 'Fast phone charging'], cons: ['Laptop charges slower', 'One port'], redFlags: [],
        why: 'Pocket-sized, fine for phone plus light laptop use.', stores: st(['Flipkart']), sources: [2] },
      { name: 'Budget 65W dual-port charger', brand: 'Brand D', priceINR: 1299, rating: 4.0, reviewCount: 2500, mentions: 1, quality: 6.5, features: 7, trust: 6, fit: 7.5,
        tags: ['65W', '2 ports'], specs: [{ k: 'Output', v: '65W' }], pros: ['Cheap'], cons: ['Gets warm'], redFlags: [{ text: 'No BIS mark on the listing', severity: 'high' }],
        why: 'Cheapest 65W option, but check the BIS mark.', stores: st(['Amazon']), sources: [1] },
      { name: '100W 4-port GaN desk charger', brand: 'Brand E', priceINR: 4499, rating: 4.5, reviewCount: 6000, mentions: 2, quality: 9, features: 9.5, trust: 8.5, fit: 7,
        tags: ['100W', '4 ports', 'BIS'], specs: [{ k: 'Ports', v: '3 × USB-C, 1 × USB-A' }, { k: 'Output', v: '100W total' }], pros: ['Charges everything at once'], cons: ['More than most people need'], redFlags: [],
        why: 'For a full desk setup.', stores: st(['Amazon', 'Croma']), sources: [1] },
      { name: 'Phone-brand 45W charger', brand: 'Brand F', priceINR: 2299, rating: 4.3, reviewCount: 52000, mentions: 3, quality: 8, features: 6, trust: 9, fit: 6,
        tags: ['45W', 'PPS'], specs: [{ k: 'Ports', v: '1 × USB-C' }], pros: ['Official brand charger'], cons: ['One port'], redFlags: [], why: 'Safe pick for the phone only.', stores: st(['Amazon', 'Flipkart']), sources: [1, 2] },
      { name: 'Generic 65W fast charger', brand: 'Brand G', priceINR: 699, rating: 3.6, reviewCount: 800, mentions: 1, quality: 4, features: 5, trust: 3, fit: 5,
        tags: ['65W claimed'], specs: [], pros: ['Very cheap'], cons: ['Output claims unclear'], redFlags: [{ text: 'Several reviews mention overheating', severity: 'high' }],
        why: 'Not recommended.', stores: st(['Meesho']), sources: [2] },
    ],
  };

  J.SAMPLE.daily = {
    facewash: {
      sample: true, at: Date.now(), catId: 'facewash', sources: src,
      products: [
        { name: 'Gentle foaming cleanser 100 ml', brand: 'Brand H', priceINR: 349, packQty: 100, packUnit: 'ml', rating: 4.3, reviewCount: 42000, mentions: 4, quality: 8, features: 7, trust: 8, fit: 8, clean: 8,
          suitableFor: ['Oily', 'Combination'], ingredients: ['Salicylic acid 1%', 'Niacinamide'], pros: ['Controls oil'], cons: [], redFlags: [], why: 'Daily oil control without stripping.', stores: st(['Nykaa', 'Amazon']), sources: [1] },
        { name: 'Hydrating cream cleanser 125 ml', brand: 'Brand I', priceINR: 499, packQty: 125, packUnit: 'ml', rating: 4.4, reviewCount: 18000, mentions: 3, quality: 8.5, features: 7, trust: 8.5, fit: 6, clean: 9,
          suitableFor: ['Dry', 'Normal', 'Sensitive'], ingredients: ['Ceramides', 'Glycerin'], pros: ['Very gentle'], cons: ['Not for oily skin'], redFlags: [], why: 'Best for dry or sensitive skin.', stores: st(['Nykaa']), sources: [1] },
        { name: 'Neem face wash 150 ml', brand: 'Brand J', priceINR: 199, packQty: 150, packUnit: 'ml', rating: 4.2, reviewCount: 95000, mentions: 3, quality: 7, features: 6, trust: 8, fit: 7, clean: 6,
          suitableFor: ['Oily', 'Normal'], ingredients: ['Neem', 'Turmeric', 'Fragrance'], pros: ['Cheap', 'Easy to find'], cons: ['Has fragrance'], redFlags: [], why: 'Best value everyday pick.', stores: st(['Amazon', 'Blinkit']), sources: [2] },
        { name: 'Acne clearing gel wash 100 ml', brand: 'Brand K', priceINR: 425, packQty: 100, packUnit: 'ml', rating: 4.1, reviewCount: 12000, mentions: 2, quality: 7.5, features: 8, trust: 7.5, fit: 8.5, clean: 7,
          suitableFor: ['Oily', 'Acne-prone'], ingredients: ['Salicylic acid 2%', 'Zinc'], pros: ['Helps breakouts'], cons: ['Can dry skin'], redFlags: [], why: 'For breakout-prone oily skin.', stores: st(['Nykaa', 'Flipkart']), sources: [1] },
        { name: 'Vitamin C brightening wash 100 g', brand: 'Brand L', priceINR: 299, packQty: 100, packUnit: 'g', rating: 4.0, reviewCount: 30000, mentions: 2, quality: 6.5, features: 7, trust: 7, fit: 6, clean: 5,
          suitableFor: ['Normal', 'Combination'], ingredients: ['Vitamin C', 'SLS', 'Fragrance'], pros: ['Pleasant feel'], cons: ['Contains SLS'], redFlags: [{ text: 'Contains SLS, can be harsh', severity: 'medium' }], why: 'Fine, but harsher than it looks.', stores: st(['Amazon']), sources: [2] },
        { name: 'Low-pH gel cleanser 200 ml', brand: 'Brand M', priceINR: 650, packQty: 200, packUnit: 'ml', rating: 4.5, reviewCount: 8000, mentions: 2, quality: 8.5, features: 7.5, trust: 8, fit: 7.5, clean: 8.5,
          suitableFor: ['All'], ingredients: ['Tea tree', 'BHA'], pros: ['Gentle', 'Big bottle'], cons: ['Pricier upfront'], redFlags: [], why: 'Gentle, and cheaper per ml than it looks.', stores: st(['Nykaa', 'Amazon']), sources: [1] },
      ],
    },
  };

  J.SAMPLE.finder = {
    ac: {
      sample: true, at: Date.now(), catId: 'ac', sources: src,
      products: [
        { name: '1.5 ton 5 star inverter split AC (model A)', brand: 'Brand P', priceINR: 46990, rating: 4.3, reviewCount: 9000, mentions: 4, quality: 8.5, features: 8, trust: 9, fit: 8,
          tonnage: '1.5', star: '5', inverter: true, condenser: 'Copper', iseer: 5.2, noiseDb: 33, wifi: true, convertible: true, compressorWarrantyYears: 10, productWarrantyYears: 1, maxAmbientC: 52, refrigerant: 'R32',
          pros: ['Quiet', 'Strong service network'], cons: ['Pricier'], redFlags: [], why: 'Reliable, quiet all-rounder.', stores: st(['Amazon', 'Flipkart', 'Croma']), sources: [1] },
        { name: '1.5 ton 5 star inverter split AC (model B)', brand: 'Brand Q', priceINR: 42490, rating: 4.2, reviewCount: 15000, mentions: 3, quality: 8, features: 8.5, trust: 8.5, fit: 8,
          tonnage: '1.5', star: '5', inverter: true, condenser: 'Copper', iseer: 5.1, noiseDb: 36, wifi: true, convertible: true, compressorWarrantyYears: 10, productWarrantyYears: 1, maxAmbientC: 52, refrigerant: 'R32',
          pros: ['Good value', 'Wi-Fi'], cons: ['Louder at full speed'], redFlags: [], why: 'Best value 5-star.', stores: st(['Amazon', 'Flipkart']), sources: [1, 2] },
        { name: '1.5 ton 3 star inverter split AC (model C)', brand: 'Brand R', priceINR: 33990, rating: 4.1, reviewCount: 22000, mentions: 3, quality: 7, features: 7, trust: 8, fit: 7,
          tonnage: '1.5', star: '3', inverter: true, condenser: 'Copper', iseer: 4.3, noiseDb: 38, wifi: false, convertible: true, compressorWarrantyYears: 5, productWarrantyYears: 1, maxAmbientC: 52, refrigerant: 'R32',
          pros: ['Low price'], cons: ['Higher power use'], redFlags: [], why: 'Budget pick if you have solar.', stores: st(['Flipkart']), sources: [2] },
        { name: '1 ton 5 star inverter split AC (model D)', brand: 'Brand P', priceINR: 38990, rating: 4.4, reviewCount: 5000, mentions: 2, quality: 8.5, features: 7.5, trust: 9, fit: 6.5,
          tonnage: '1', star: '5', inverter: true, condenser: 'Copper', iseer: 5.3, noiseDb: 31, wifi: true, convertible: false, compressorWarrantyYears: 10, productWarrantyYears: 1, maxAmbientC: 50, refrigerant: 'R32',
          pros: ['Very quiet'], cons: ['Only for small rooms'], redFlags: [], why: 'Small rooms up to about 110 sq ft.', stores: st(['Amazon']), sources: [1] },
        { name: '1.5 ton 5 star hot and cold AC (model E)', brand: 'Brand S', priceINR: 52990, rating: 4.3, reviewCount: 3000, mentions: 2, quality: 8.5, features: 9, trust: 8.5, fit: 7,
          tonnage: '1.5', star: '5', inverter: true, condenser: 'Copper', iseer: 5.0, noiseDb: 34, wifi: true, convertible: true, compressorWarrantyYears: 10, productWarrantyYears: 2, maxAmbientC: 55, refrigerant: 'R32',
          pros: ['Heats in winter', 'Cools at 55°C'], cons: ['Expensive'], redFlags: [], why: 'For very hot top floors.', stores: st(['Croma', 'Amazon']), sources: [1] },
        { name: '2 ton 3 star inverter split AC (model F)', brand: 'Brand T', priceINR: 44990, rating: 4.0, reviewCount: 4000, mentions: 1, quality: 7, features: 7, trust: 7.5, fit: 5,
          tonnage: '2', star: '3', inverter: true, condenser: 'Copper', iseer: 4.1, noiseDb: 42, wifi: false, convertible: true, compressorWarrantyYears: 5, productWarrantyYears: 1, maxAmbientC: 52, refrigerant: 'R32',
          pros: ['Big rooms'], cons: ['Loud'], redFlags: [], why: 'For halls over 200 sq ft.', stores: st(['Flipkart']), sources: [2] },
        { name: '1.5 ton 3 star fixed-speed AC (model G)', brand: 'Brand U', priceINR: 28990, rating: 3.8, reviewCount: 2000, mentions: 1, quality: 5.5, features: 5, trust: 6, fit: 5,
          tonnage: '1.5', star: '3', inverter: false, condenser: 'Aluminium', iseer: 3.6, noiseDb: 44, wifi: false, convertible: false, compressorWarrantyYears: 5, productWarrantyYears: 1, maxAmbientC: 48, refrigerant: 'R32',
          pros: ['Cheapest'], cons: ['Aluminium condenser', 'Noisy'], redFlags: [{ text: 'Many reviews mention gas leaks within a year', severity: 'high' }], why: 'Not recommended.', stores: st(['Amazon']), sources: [1] },
      ],
    },
  };
  J.SAMPLE.food = { barcode: '8900000000017', name: 'Masala instant noodles', brand: 'Sample', quantity: '70 g', unit: 'g', source: 'off', category: 'en:instant-noodles',
    n: { energyKcal: 427, protein: 8.6, carbs: 63.5, sugars: 2.6, addedSugars: 1, fat: 15.3, satFat: 7.5, transFat: 0.1, fibre: 2.6, sodiumMg: 1230 }, claims: ['no_msg'],
    ingredientsText: 'Noodles: Refined Wheat Flour (Maida) (60%), Edible Vegetable Oil (Palmolein), Salt, Thickeners (508, 412), Acidity Regulators (501(i), 500(i)). Tastemaker: Mixed Spices (28.2%) [Onion Powder, Coriander, Chilli Powder, Turmeric], Hydrolysed Groundnut Protein, Sugar, Salt, Flavour Enhancer (635), Starch, Colour (150d). CONTAINS WHEAT, NUT.' };
})();
