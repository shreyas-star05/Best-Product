/* The food score inside Best Product. The scoring engine in ./engine is the same one the Barcode app uses:
   Nutri-Score 2023, ingredients, additives and NOVA, worked out on the phone. Product data comes from Open Food Facts. */
import {
  analyze, fromOff, offUsable, OFF_FIELDS, OFF_SEARCH_FIELDS, readNutrition, readIngredients, readClaims, readServing,
  sanityChecks, GOALS, DIETS, ALLERGENS, ADDITIVES,
} from './engine/index.js';

const J = window.J;
const OFF = 'https://world.openfoodfacts.org';

const cleanBarcode = (s) => String(s || '').replace(/\D/g, '');

/** Checks the last digit, so a typing slip is caught before any lookup. */
function validBarcode(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Open Food Facts is sometimes busy: try again a couple of times. */
async function getJson(url, tries = 3) {
  let r = { ok: false, status: 0 };
  for (let i = 0; i < tries; i++) {
    r = await J.native.request('off.get', { url }, 30000);
    if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
    if (r.ok) {
      try {
        return { ok: true, status: r.status, json: JSON.parse(r.body) };
      } catch (e) {
        r = { ok: false, status: r.status };
      }
    }
    if (i < tries - 1) await J.sleep(1200 * (i + 1));
  }
  return { ok: false, status: r.status || 0 };
}

/** { status: 'found' | 'partial' | 'missing' | 'offline', product } */
async function lookup(code) {
  const r = await getJson(`${OFF}/api/v2/product/${code}.json?fields=${OFF_FIELDS}`);
  if (!r.ok) return { status: r.status === 404 ? 'missing' : 'offline', product: null };
  if (r.json.status !== 1 || !r.json.product) return { status: 'missing', product: null };
  const product = fromOff(r.json.product);
  product.barcode = product.barcode || code;
  return { status: offUsable(product) ? 'found' : 'partial', product };
}

/** Packs sold in India whose name matches, best matches first. Used to go from a Daily list to a food score. */
async function searchByName(name) {
  const words = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/\b\d+(\.\d+)?\s*(kg|g|gm|ml|l|litre|ltr|pcs|pack|x)\b/gi, ' ').replace(/[^\p{L}\p{N}\s&'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!words) return { ok: true, items: [] };
  const ask = async (q) => getJson(`${OFF}/cgi/search.pl?action=process&json=1&search_simple=1&page_size=20&tagtype_0=countries&tag_contains_0=contains&tag_0=india&search_terms=${encodeURIComponent(q)}&fields=${OFF_SEARCH_FIELDS}`, 2);
  const parts = words.split(' ');
  const tries = J.uniq([parts.slice(0, 5).join(' '), parts.slice(0, 3).join(' '), parts.slice(0, 2).join(' ')]);
  for (const q of tries) {
    const r = await ask(q);
    if (!r.ok) return { ok: false, items: [] };
    const want = words.toLowerCase().split(' ');
    const items = (r.json.products || []).map(fromOff).filter((p) => p && p.name && offUsable(p)).map((p) => {
      const have = `${p.brand} ${p.name}`.toLowerCase();
      return { product: p, match: want.filter((w) => w.length > 2 && have.includes(w)).length };
    }).sort((a, b) => b.match - a.match).slice(0, 8);
    if (items.length) return { ok: true, items: items.map((x) => x.product) };
  }
  return { ok: true, items: [] };
}

/** Better-scoring packs in the same Open Food Facts category, sold in India. */
async function alternatives(product, current) {
  if (!product.category) return { ok: false, reason: 'no-category' };
  const r = await getJson(`${OFF}/api/v2/search?categories_tags=${encodeURIComponent(product.category)}&countries_tags=en:india&fields=${OFF_SEARCH_FIELDS}&page_size=50&sort_by=unique_scans_n`);
  if (!r.ok) return { ok: false, reason: 'offline' };
  const items = [];
  for (const p of r.json.products || []) {
    if (!p.code || p.code === product.barcode) continue;
    const prod = fromOff(p);
    if (!prod.name || !offUsable(prod)) continue;
    const a = analyze(prod, null);
    if (a.status === 'ok' && a.score >= (current || 0) + 5) items.push({ product: prod, score: a.score, verdict: a.verdict });
  }
  items.sort((x, y) => y.score - x.score);
  return { ok: true, items: items.slice(0, 6) };
}

/** What one label photo shows: a nutrition table, an ingredient list, or claims on the front. */
function readPhoto(ocr) {
  const nut = readNutrition(ocr);
  const ing = readIngredients(ocr);
  const claims = readClaims(ocr);
  return { n: nut.n, count: Object.keys(nut.n).length, unit: nut.header ? nut.unit : null, serving: nut.serving || readServing(ocr.text || ''), ingredients: ing.found ? ing.text : '', claims: claims.claims };
}

/** The food part of the profile in the engine's words. */
function engineProfile(pf) {
  const diet = { Vegetarian: 'veg', Vegan: 'vegan', Eggetarian: 'veg', Jain: 'jain', Eggless: 'eggless' }[pf.food] || '';
  return { name: 'you', goals: pf.goals || [], allergies: pf.allergies || [], diet };
}

J.food = {
  cleanBarcode, validBarcode, lookup, searchByName, alternatives, readPhoto, sanityChecks, GOALS, DIETS, ALLERGENS, ADDITIVES,
  score: (product) => analyze(product, engineProfile(J.settings().profile)),
};
