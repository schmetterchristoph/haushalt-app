// Sammelt gemeldete Regalpreise der letzten zwölf Monate aus Open Prices (Open Food Facts, Lizenz ODbL) als kleine Datei für die App.
import { writeFileSync } from 'node:fs';
const API = 'https://prices.openfoodfacts.org/api/v1/prices', since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
const CHAINS = { aldi: ['Aldi', /s(ü|ue)d/i], edeka: ['Edeka', /edeka|e[- ]center|marktkauf/i], netto: ['Netto', /marken/i], rewe: ['Rewe', /rewe/i], rossmann: ['Rossmann', /rossmann/i], lidl: ['Lidl', /lidl/i], dm: ['dm', /\bdm\b/i] };
// Lose Ware hat keinen Strichcode, nur eine Art.
const LOSE = { tomatoes: 'Tomaten', 'cherry-tomatoes': 'Cherrytomaten', cucumbers: 'Gurke', bananas: 'Bananen', apples: 'Äpfel', potatoes: 'Kartoffeln', carrots: 'Karotten', onions: 'Zwiebeln', lemons: 'Zitronen', oranges: 'Orangen', mandarins: 'Mandarinen', pears: 'Birnen', avocados: 'Avocado', courgettes: 'Zucchini', zucchini: 'Zucchini', broccoli: 'Brokkoli', cauliflowers: 'Blumenkohl', 'bell-peppers': 'Paprika', 'red-bell-peppers': 'Paprika', garlic: 'Knoblauch', ginger: 'Ingwer', leeks: 'Lauch', mushrooms: 'Champignons', kiwis: 'Kiwi', mangoes: 'Mango', grapes: 'Weintrauben', strawberries: 'Erdbeeren', 'sweet-potatoes': 'Süßkartoffeln', eggplants: 'Aubergine', limes: 'Limetten' };
const rows = new Map(), wait = ms => new Promise(r => setTimeout(r, ms));
async function get(q) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(API + '?' + new URLSearchParams(q), { headers: { 'User-Agent': 'haushaltspreise/1.0' } });
    if (r.ok) return r.json();
    if (r.status !== 429 && r.status < 500) throw new Error('Open Prices antwortet mit ' + r.status);
    await wait((+r.headers.get('retry-after') || 10 * (i + 1)) * 1000);
  }
  throw new Error('Open Prices ist nicht erreichbar');
}
for (const [s, [like, is]] of Object.entries(CHAINS)) for (let page = 1, pages = 1; page <= pages && page <= 100; page++) {
  const j = await get({ size: 100, page, order_by: '-date', currency: 'EUR', date__gte: since, location__osm_address_country_code: 'DE', location__osm_name__like: like });
  pages = j.pages;
  for (const i of j.items) {
    if (i.price_is_discounted || !(i.price > 0) || i.duplicate_of || !is.test(`${i.location?.osm_name} ${i.location?.osm_brand}`)) continue;
    const p = i.product, lose = LOSE[(i.category_tag || '').replace(/^en:/, '')], n = lose || p?.product_name?.trim(); if (!n) continue;
    const q = lose ? (i.price_per === 'KILOGRAM' ? '1 kg' : '1 Stück') : p.product_quantity && /^(g|ml)$/.test(p.product_quantity_unit) ? `${p.product_quantity} ${p.product_quantity_unit}` : '';
    const k = s + '|' + (lose ? n + q : p.code), o = rows.get(k) || { s, n: n.slice(0, 80), b: lose ? '' : (p.brands || '').split(',')[0].slice(0, 30), q, l: [], t: '' };
    o.l.push(Math.round(i.price * 100)); if (i.date > o.t) o.t = i.date; rows.set(k, o);
  }
  await wait(1000);
}
const med = l => { l.sort((a, b) => a - b); return l[l.length >> 1]; };
const list = [...rows.values()].map(o => [o.s, o.n, o.b, o.q, med(o.l), o.l.length, o.t]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
if (list.length < 300) throw new Error('Nur ' + list.length + ' Preise, alte Datei bleibt');
const per = {}; for (const r of list) per[r[0]] = (per[r[0]] || 0) + 1; console.log(list.length, per);
writeFileSync(process.argv[2], JSON.stringify({ stand: new Date().toISOString().slice(0, 10), quelle: 'Open Prices, Open Food Facts, ODbL 1.0', liste: list }));
