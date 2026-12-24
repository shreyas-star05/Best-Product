/* What Best Product knows up front: the Daily aisles, the Finder categories and their filters, profile options. */
(function () {
  const J = window.J;

  /* Daily: everyday items, compared per unit (per kg, per litre, per 100 ml...). */
  J.AISLES = [
    {
      id: 'staples', name: 'Staples', icon: 'basket', color: 'amber', desc: 'Atta, rice, dal, oil, ghee', tall: true,
      cats: [
        { id: 'atta', name: 'Atta', unit: 'kg', kind: 'food', q: 'whole wheat atta (chakki atta)' },
        { id: 'rice', name: 'Basmati rice', unit: 'kg', kind: 'food', q: 'basmati rice' },
        { id: 'dal', name: 'Toor dal', unit: 'kg', kind: 'food', q: 'toor dal (arhar dal)' },
        { id: 'oil', name: 'Cooking oil', unit: 'litre', kind: 'food', q: 'cooking oil (sunflower, groundnut, rice bran, mustard)' },
        { id: 'ghee', name: 'Ghee', unit: 'litre', kind: 'food', q: 'cow ghee' },
        { id: 'masala', name: 'Masalas', unit: '100 g', kind: 'food', q: 'garam masala and everyday spice powders' },
        { id: 'salt', name: 'Salt', unit: 'kg', kind: 'food', q: 'iodised salt and rock salt' },
      ],
    },
    {
      id: 'personal', name: 'Personal care', icon: 'drop', color: 'cyan', desc: 'Face wash, shampoo, sunscreen',
      tags: ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive'],
      cats: [
        { id: 'facewash', name: 'Face wash', unit: '100 ml', kind: 'personal_care', q: 'face wash / facial cleanser', tags: ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive', 'Acne-prone'] },
        { id: 'sunscreen', name: 'Sunscreen', unit: '100 g', kind: 'personal_care', q: 'sunscreen SPF 50 PA++++', tags: ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive'] },
        { id: 'moisturiser', name: 'Moisturiser', unit: '100 g', kind: 'personal_care', q: 'face moisturiser', tags: ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive'] },
        { id: 'shampoo', name: 'Shampoo', unit: '100 ml', kind: 'personal_care', q: 'shampoo', tags: ['Oily scalp', 'Dry hair', 'Dandruff', 'Hair fall', 'Curly hair'] },
        { id: 'toothpaste', name: 'Toothpaste', unit: '100 g', kind: 'personal_care', q: 'toothpaste', tags: ['Sensitivity', 'Whitening', 'Gum care'] },
        { id: 'deo', name: 'Deodorant', unit: '100 ml', kind: 'personal_care', q: 'deodorant and antiperspirant for men' },
        { id: 'bodywash', name: 'Body wash and soap', unit: '100 g', kind: 'personal_care', q: 'body wash and bathing soap', tags: ['Dry', 'Oily', 'Sensitive'] },
      ],
    },
    {
      id: 'home', name: 'Home care', icon: 'home', color: 'green', desc: 'Detergent, dishwash, cleaners',
      cats: [
        { id: 'detergent', name: 'Detergent', unit: 'kg', kind: 'household', q: 'washing machine detergent powder and liquid' },
        { id: 'dishwash', name: 'Dishwash', unit: 'litre', kind: 'household', q: 'dishwash liquid and gel' },
        { id: 'floor', name: 'Floor cleaner', unit: 'litre', kind: 'household', q: 'floor cleaner' },
        { id: 'toilet', name: 'Toilet cleaner', unit: 'litre', kind: 'household', q: 'toilet cleaner' },
        { id: 'garbage', name: 'Garbage bags', unit: 'piece', kind: 'household', q: 'garbage bags (medium, biodegradable options)' },
        { id: 'mosquito', name: 'Mosquito repellent', unit: 'piece', kind: 'household', q: 'mosquito repellent (liquid vaporiser refills)' },
      ],
    },
    {
      id: 'breakfast', name: 'Breakfast', icon: 'cup', color: 'orange', desc: 'Tea, coffee, oats',
      cats: [
        { id: 'tea', name: 'Tea', unit: '100 g', kind: 'food', q: 'tea leaves / CTC tea' },
        { id: 'coffee', name: 'Coffee', unit: '100 g', kind: 'food', q: 'instant coffee and filter coffee powder' },
        { id: 'oats', name: 'Oats', unit: 'kg', kind: 'food', q: 'rolled oats' },
        { id: 'peanutbutter', name: 'Peanut butter', unit: 'kg', kind: 'food', q: 'peanut butter (unsweetened and regular)' },
        { id: 'muesli', name: 'Muesli', unit: 'kg', kind: 'food', q: 'muesli and granola' },
      ],
    },
    {
      id: 'snacks', name: 'Snacks', icon: 'cookie', color: 'pink', desc: 'Biscuits, namkeen, dry fruits',
      cats: [
        { id: 'biscuits', name: 'Biscuits', unit: '100 g', kind: 'food', q: 'healthier everyday biscuits (digestive, oats, millet)' },
        { id: 'namkeen', name: 'Namkeen', unit: '100 g', kind: 'food', q: 'namkeen and bhujia' },
        { id: 'almonds', name: 'Almonds', unit: 'kg', kind: 'food', q: 'almonds (badam)' },
        { id: 'cashews', name: 'Cashews', unit: 'kg', kind: 'food', q: 'cashews (kaju)' },
        { id: 'chocolate', name: 'Dark chocolate', unit: '100 g', kind: 'food', q: 'dark chocolate' },
      ],
    },
  ];
  J.cat = (id) => {
    for (const a of J.AISLES) for (const c of a.cats) if (c.id === id) return Object.assign({ aisle: a.id }, c);
    return null;
  };

  /* How quality and features are judged, per kind of product (sent to Gemini with every request). */
  J.RUBRIC = {
    electronics: 'quality = build, safety (BIS registration in India), real-world performance and reliability; features = useful technology for the need (standards, codecs, ports, display, battery tech).',
    appliance: 'quality = energy efficiency, build, reliability and after-sales service in India; features = useful technology (inverter, Wi-Fi, auto modes, filters).',
    personal_care: 'quality = formulation: good actives at sensible levels, gentle on skin/hair, no harsh sulfates, drying alcohol or heavy fragrance where they matter, dermatologist tested; features = extra benefits (SPF, non-comedogenic, pH balanced, fragrance-free).',
    food: 'quality = purity and ingredients (no maida, palm oil, added sugar or artificial colours where relevant), freshness and taste reports, FSSAI compliance; features = fortification, packaging, convenience.',
    household: 'quality = cleaning performance, safer chemicals, value per use; features = convenience (refills, dispensers, low-foam for machines).',
    fashion: 'quality = fabric, stitching, size consistency and durability; features = comfort and design.',
    other: 'quality = build and performance for the need; features = useful extras.',
  };
  J.KINDS = Object.keys(J.RUBRIC);

  /* Finder: Smartprix-style filters. Each field is something Gemini fills in for every model. */
  J.FINDER = [
    {
      id: 'ac', name: 'Air conditioners', icon: 'snow', desc: 'Split ACs: tonnage, star rating, noise, warranty', kind: 'appliance',
      need: 'split air conditioners (1 to 2 ton) sold in India this year',
      queries: [
        'best inverter split AC India {Y} comparison ISEER noise',
        'best 1.5 ton 5 star split AC India {Y} copper condenser compressor warranty',
        'split AC buying advice reddit india {Y}',
        'split AC price list India {Y} Daikin LG Voltas Panasonic Blue Star Lloyd Carrier Hitachi',
      ],
      fields: [
        { k: 'tonnage', label: 'Tonnage', type: 'enum', options: ['1', '1.5', '2'], unit: 'ton', hint: 'cooling capacity in ton as a string: "1", "1.5" or "2"' },
        { k: 'star', label: 'BEE stars', type: 'enum', options: ['3', '4', '5'], unit: '★', hint: 'BEE star rating as a string: "3", "4" or "5"' },
        { k: 'inverter', label: 'Inverter', type: 'bool', hint: 'true if inverter compressor' },
        { k: 'condenser', label: 'Condenser', type: 'enum', options: ['Copper', 'Aluminium'], hint: '"Copper" or "Aluminium"' },
        { k: 'iseer', label: 'ISEER', type: 'num', better: 'high', hint: 'ISEER efficiency number, e.g. 5.2' },
        { k: 'noiseDb', label: 'Indoor noise', type: 'num', unit: 'dB', better: 'low', hint: 'lowest indoor unit noise in dB' },
        { k: 'wifi', label: 'Wi-Fi app', type: 'bool', hint: 'true if it has built-in Wi-Fi app control' },
        { k: 'convertible', label: 'Convertible modes', type: 'bool', hint: 'true if it has convertible/adjustable capacity modes' },
        { k: 'compressorWarrantyYears', label: 'Compressor warranty', type: 'num', unit: 'yr', better: 'high', hint: 'compressor warranty in years' },
        { k: 'productWarrantyYears', label: 'Product warranty', type: 'num', unit: 'yr', better: 'high', hint: 'comprehensive product warranty in years' },
        { k: 'maxAmbientC', label: 'Cools up to', type: 'num', unit: '°C', better: 'high', hint: 'maximum ambient temperature it can cool at, in °C' },
        { k: 'refrigerant', label: 'Refrigerant', type: 'text', hint: 'e.g. R32' },
      ],
      quick: ['tonnage', 'star'],
      cardSpecs: ['tonnage', 'star', 'iseer', 'noiseDb', 'compressorWarrantyYears'],
      musts: [
        { id: 'inverter', label: 'Inverter', test: (p) => p.inverter === true },
        { id: 'copper', label: 'Copper condenser', test: (p) => /copper/i.test(p.condenser || '') },
        { id: 'warranty5', label: 'Compressor warranty 5+ years', test: (p) => (p.compressorWarrantyYears || 0) >= 5 },
        { id: 'wifi', label: 'Wi-Fi app', test: (p) => p.wifi === true },
        { id: 'heat52', label: 'Cools at 52°C or more', test: (p) => (p.maxAmbientC || 0) >= 52 },
      ],
    },
    {
      id: 'desk', name: 'Standing desks', icon: 'desk', desc: 'Electric height-adjustable desks', kind: 'other',
      need: 'electric height-adjustable standing desks sold in India',
      queries: [
        'best electric height adjustable standing desk India {Y}',
        'dual motor standing desk India price load capacity height range',
        'standing desk review reddit india {Y}',
        'height adjustable desk India brands warranty Featherlite Green Soul Intellidesk Flexispot',
      ],
      fields: [
        { k: 'motors', label: 'Motors', type: 'enum', options: ['Single', 'Dual'], hint: '"Single" or "Dual" motor' },
        { k: 'minHeightCm', label: 'Lowest height', type: 'num', unit: 'cm', better: 'low', hint: 'lowest desk height in cm' },
        { k: 'maxHeightCm', label: 'Highest height', type: 'num', unit: 'cm', better: 'high', hint: 'highest desk height in cm' },
        { k: 'loadKg', label: 'Load capacity', type: 'num', unit: 'kg', better: 'high', hint: 'maximum load in kg' },
        { k: 'topWidthCm', label: 'Top width', type: 'num', unit: 'cm', better: 'high', hint: 'table top width in cm (null if frame only)' },
        { k: 'topDepthCm', label: 'Top depth', type: 'num', unit: 'cm', hint: 'table top depth in cm' },
        { k: 'presets', label: 'Memory presets', type: 'num', better: 'high', hint: 'number of height memory presets' },
        { k: 'antiCollision', label: 'Anti-collision', type: 'bool', hint: 'true if it stops when it hits something' },
        { k: 'warrantyYears', label: 'Warranty', type: 'num', unit: 'yr', better: 'high', hint: 'warranty in years (frame/motor, whichever is stated)' },
      ],
      quick: [],
      cardSpecs: ['motors', 'minHeightCm', 'maxHeightCm', 'loadKg', 'warrantyYears'],
      musts: [
        { id: 'dual', label: 'Dual motor', test: (p) => /dual/i.test(p.motors || '') },
        { id: 'collision', label: 'Anti-collision', field: 'antiCollision', test: (p) => p.antiCollision === true },
        { id: 'presets', label: 'Memory presets', test: (p) => (p.presets || 0) >= 2 },
        { id: 'load100', label: 'Holds 100 kg+', test: (p) => (p.loadKg || 0) >= 100 },
        { id: 'warranty3', label: 'Warranty 3+ years', test: (p) => (p.warrantyYears || 0) >= 3 },
      ],
    },
  ];
  J.finderCat = (id) => J.FINDER.find((f) => f.id === id) || null;
  J.FINDER_NEXT = [
    ['phone', 'Phones'], ['headphones', 'Earbuds'], ['plug', 'Chargers and power banks'], ['watch', 'Smartwatches'],
    ['fridge', 'Fridges'], ['washer', 'Washing machines'], ['drop', 'Water purifiers'], ['blender', 'Mixer grinders'],
    ['tv', 'TVs and projectors'], ['monitor', 'Monitors'], ['wifi', 'Routers'], ['chair', 'Office chairs'],
  ];

  /* Profile choices for "Recommended". */
  J.SKIN = ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive'];
  J.FOOD = ['Any', 'Vegetarian', 'Eggetarian', 'Vegan'];
  J.STORES = ['Amazon', 'Flipkart', 'Croma', 'Reliance Digital', 'Vijay Sales', 'Myntra', 'Ajio', 'Nykaa', 'Meesho', 'Tata Cliq', 'Blinkit', 'Zepto', 'Swiggy Instamart', 'BigBasket', 'JioMart'];
  J.EXAMPLES = [
    '65W charger for my phone and laptop',
    'Face wash for oily, acne-prone skin',
    'Wireless earbuds under ₹3,000 for calls',
    'Mixer grinder for idli and dosa batter',
    'Running shoes for daily 5 km on roads',
  ];
  J.BETTER_OFFER_URL = 'https://claude.ai/artifact/2oW9Z2chhX8Yf2ZQjVMhCP';
  /** A link can only carry letters, digits and hyphens into the page: #add-boAt-Nirvana-1dot5-at-1999 */
  J.betterOfferLink = function (base, o) {
    const slug = String(o.name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/(\d)\.(?=\d)/g, '$1dot')
      .replace(/\+/g, ' plus ').replace(/&/g, ' and ').replace(/"/g, ' inch ').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120).replace(/-+$/, '');
    const url = String(base).split('#')[0];
    return slug.length < 2 ? url : url + '#add-' + slug + (o.price > 0 ? '-at-' + Math.round(o.price) : '');
  };
})();
