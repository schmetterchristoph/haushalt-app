// Quittung: aus dem erkannten Text Zeilen und Preise machen und sie den gekauften Artikeln zuordnen. Reine Logik ohne Oberfläche.
import { fold, stem, slips, keyOf } from './waren.js';

/** Textstücke vom Handy [Text, x1, y1, x2, y2, Höhe] (linke und rechte Mitte) zu Zeilen verbinden. Name und Preis stehen weit auseinander, das Foto ist oft schief. */
export function toRows(parts) {
  const l = parts.map(([t, x1, y1, x2, y2, h]) => ({ t: String(t).trim(), x1, y1, x2, y2, h, w: Math.hypot(x2 - x1, y2 - y1) })).filter(p => p.t && p.h > 0); if (!l.length) return [];
  const long = [...l].sort((a, b) => b.w - a.w).slice(0, Math.max(3, l.length >> 1)), sin = long.reduce((s, p) => s + (p.y2 - p.y1), 0), cos = long.reduce((s, p) => s + (p.x2 - p.x1), 0), a = Math.atan2(sin, cos), c = Math.cos(-a), s = Math.sin(-a);
  for (const p of l) { const x = (p.x1 + p.x2) / 2, y = (p.y1 + p.y2) / 2; p.x = x * c - y * s; p.y = x * s + y * c; p.l = p.x - p.w / 2; p.r = p.x + p.w / 2; }
  const hs = l.map(p => p.h).sort((p, q) => p - q), h = hs[hs.length >> 1], rows = [];
  for (const p of l.sort((p, q) => p.l - q.l)) {
    let best = null, d = h * .6;
    for (const r of rows) { const e = r[r.length - 1]; if (p.l < e.r - h * .5) continue; const n = Math.abs(p.y - e.y); if (n < d) { d = n; best = r; } }
    best ? best.push(p) : rows.push([p]);
  }
  return rows.sort((p, q) => p[0].y - q[0].y).map(r => r.map(p => p.t).join(' ').replace(/\s+/g, ' '));
}

const DIG = '[\\dOoIl]', PRICE = new RegExp(`(?:^|\\s)(-\\s?)?(${DIG}{1,4})\\s?[.,]\\s?(${DIG}{2})\\s?(-)?\\s?(?:€|EUR)?\\s?(?:[A-Za-z0-9*]{1,2})?\\s?\\*?$`), digits = s => +s.replace(/[Oo]/g, '0').replace(/[Il]/g, '1');
const END = /\b(su[mn]+e|gesamt(betrag|summe)?|zu zahlen|total|betrag)\b|k-?u-?n-?d-?e-?n-?b|kartenzahlung|girocard|lastschrift|mwst|r(ü|ue|u)ckgeld|^bar\b/i, SUB = /zwischensumme|^eur$|^preis/i, OFF = /rabatt|nachlass|coupon|aktion|vorteil|ersparnis|gutschein/i, DEPOSIT = /pfand|leergut/i;
const STORE_IS = [['aldi', /\baldi\b/i], ['rossmann', /ross?mann/i], ['netto', /\bnetto\b(?!\s*(betrag|umsatz|[\d:€]))/i], ['edeka', /\bedeka\b/i]];
/** Zeilen → Markt, Posten (gleiche zusammengezählt, Preise in Cent) und Summe, falls sie auf dem Foto ist. */
export function parse(rows) {
  let st = '', sum = 0, hint = null, over = false; const l = [];
  for (const row of rows) {
    if (!st && !l.length) st = STORE_IS.find(e => e[1].test(row))?.[0] || '';
    const m = PRICE.exec(row), c = m ? (digits(m[2]) * 100 + digits(m[3])) * (m[1] || m[4] ? -1 : 1) : 0;
    if (SUB.test(row)) continue;
    if (END.test(row) && (l.length || m)) { if (c > 0 && /su[mn]+e|gesamt|zu zahlen|total/i.test(row) && !sum) sum = c; if (l.length) over = true; continue; }
    if (over) continue;
    const q = /^(\d+)\s*(?:st(?:k|ck|ück)?\.?)?\s*[x×*]\s*(\d+)[.,](\d{2})\b/i.exec(row);
    if (q) { // „2 x 1,29“ steht je nach Markt über oder unter dem Artikel
      const n = +q[1], t = n * (+q[2] * 100 + +q[3]), e = l[l.length - 1]; if (e && e.c === t && e.n === 1) e.n = n; else hint = { n, t }; continue;
    }
    if (!m) continue;
    const name = row.slice(0, m.index).replace(/^\s*\d{4,}\s+/, '').replace(/^[^A-Za-zÄÖÜäöü\d]+/, '').trim(); if ((name.match(/[A-Za-zÄÖÜäöüß]/g) || []).length < 3 || /^\d+[.,]\d+\s*kg/i.test(name)) continue;
    if (c < 0) { const e = l[l.length - 1]; if (OFF.test(name) && e && e.c + c > 0) e.c += c; continue; }
    if (!c || DEPOSIT.test(name)) continue;
    l.push({ name, c, n: hint?.t === c ? hint.n : 1 }); hint = null;
  }
  const g = new Map(); for (const e of l) { const k = nameKey(e.name), o = g.get(k); if (o) { o.c += e.c; o.n += e.n; } else g.set(k, { ...e, k }); }
  return { st, sum, l: [...g.values()] };
}
/** So merkt sich die App einen Namen von der Quittung. */
export const nameKey = n => fold(n).replace(/[^a-z0-9]/g, '');

// Marken und Kürzel, die auf Quittungen für einen Artikel stehen
const MEANS = Object.entries({
  Toilettenpapier: 'topa,toipa,kokett,alouette,hakle,charmin,klopapier', Küchenrolle: 'zewa,kuetue,kuechentuecher,haushaltstuecher', Taschentücher: 'tempo,taschentuch', Spülmaschinentabs: 'somat,finish,geschirrspueltabs,spueltabs,spuelmaschinentab',
  Spülmittel: 'fairy,pril,palmolive', Waschmittel: 'persil,ariel,tandil,spee,colorwaschmittel,vollwaschmittel', Weichspüler: 'lenor,kuschelweich', Margarine: 'streichfein,rama,lätta,laetta,sanella', Hafermilch: 'haferdrink,oatly', Haferdrink: 'hafermilch',
  Müsli: 'nougatbits,knuspermuesli,crunchy', Cornflakes: 'flakes', 'Passierte Tomaten': 'passata', Feta: 'schafskaese,hirtenkaese', Hirtenkäse: 'schafskaese,feta', Toast: 'sandwich,toastbrot', Toastbrot: 'sandwich,toast', Brot: 'rustik,krustenbrot,laib,bauernbrot,kornbrot,landbrot',
  Trockenhefe: 'trockenbackhefe', Wurst: 'lyoner,mortadella,fleischwurst,jagdwurst,bierschinken', Aufschnitt: 'lyoner,mortadella,salami,schinken', Käse: 'gouda,emmentaler,edamer,maasdamer,butterkaese,tilsiter,leerdammer', Mineralwasser: 'sprudel,gerolsteiner,quellbrunn,volvic,medium', Wasser: 'mineralwasser,sprudel,gerolsteiner,quellbrunn', Sprudel: 'mineralwasser',
  Windeln: 'pampers,babydream,windel', Zahnpasta: 'zahncreme,prokudent,colgate,elmex,blendamed,odol', Schokolade: 'milka,ritter,moserroth,lindt', Gummibärchen: 'haribo,fruchtgummi', Chips: 'pringles,funnyfrisch', Cola: 'coca,pepsi', Nutella: 'nussnougatcreme', Schokocreme: 'nutella,nussnougatcreme', Möhren: 'karotten', Karotten: 'moehren',
  Porree: 'lauch', Lauch: 'porree', Brötchen: 'broetchen,schrippen', Kartoffeln: 'speisekartoffeln', Hackfleisch: 'gehacktes', Pommes: 'frites', Müllbeutel: 'muellsaecke', Deo: 'deospray,deoroller', Duschgel: 'dusche,duschbad', Kaffee: 'jacobs,dallmayr,tchibo,melitta',
}).map(([n, l]) => [keyOf(n), l.split(',')]);
const meaning = new Map(MEANS);
// Endet gleich, ist aber etwas anderes
const OTHER = { milch: /kokos|butter|hafer|baby|sonnen|koerper|reinig|kondens|mandel|soja/, butter: /erdnuss|koerper|body/, papier: /back|geschenk|butterbrot/, salat: /eier|fleisch|kartoffel|nudel|kraut/, kaes: /leber/, reis: /milch/, zuck: /vanill|puder/, zucker: /vanill|puder/, tomat: /passi|gehackt|stueck|mark|getrock|ketchup/, kartoffel: /suess/, bohn: /kaffee/, brot: /knaecke/, mehl: /panier/, butt: /erdnuss/ };
// Steht so etwas vorn, sagt das nächste Wort nur die Sorte: „Pizza Salami“
const FIRST = /^(pizza|eis|chips|joghurt|muesli|tee|suppe|pudding|tiefkuehlpizza|saft|wraps|brot|toast|feta|quark|skyr)/;
const NOISE = new Set('bio das der die und mit xxl xl kg gr stk st ca hf2 hf3 hf4 nl de g l ml cl'.split(' '));
const tokens = n => fold(n).replace(/\.(?=[a-z])/g, '. ').replace(/(\d+[.,])?\d+\s?(kg|g|ml|cl|l|er|st|stk|lg|blatt|%)?\b/g, ' ').split(/[^a-z0-9.]+/).map(w => w.replace(/^\.+|\.+$/g, m => (m && w.endsWith('.') && !w.startsWith('.') ? '.' : ''))).filter(w => w.length > 1 && !NOISE.has(w.replace('.', '')));
/** Wie gut passt ein Wort von der Quittung zu einem Wort des Artikels? 0 bis 1 */
function near(t, w) {
  const dot = t.endsWith('.'); if (dot) t = t.slice(0, -1); w = w.replace('.', ''); const a = stem(t), b = stem(w); if (a === b || t === w) return 1;
  if (t.length >= 3 && w.startsWith(t) && (dot || t.length >= w.length * .7)) return t.length >= 4 ? .9 : .8; // abgekürzt: „Champ.“, „Hackfl.“
  if (t.length >= 4 && w.startsWith(t)) return .62; // ohne Punkt nur eine Vermutung
  if (dot && t.length >= 5 && w.includes(t)) return .8; // „Hackfl.“ für „Rinderhackfleisch“
  if (w.length >= 4 && (a.endsWith(b) && b.length > 3 || t.endsWith(w))) return OTHER[b]?.test(a) ? 0 : .88; // Sorte davon: „Naturjoghurt“
  if (a.length >= 5 && b.endsWith(a)) return .74; // allgemeiner als gesucht: „Milch“ für „Vollmilch“
  if (a[0] === b[0] && Math.min(a.length, b.length) >= 5 && Math.abs(a.length - b.length) <= 2) { const d = slips(a, b) + Math.max(0, b.length - a.length - 2); if (d <= (b.length >= 10 ? 2 : 1)) return .84 - d * .04; }
  return 0;
}
/** Passt ein Posten zu einem Artikel { key, name, q: gelernte Namen }? */
export function fit(name, art) {
  const nk = nameKey(name); if (art.q?.some(q => q === nk || (nk.length > 7 && q[0] === nk[0] && Math.abs(q.length - nk.length) < 2 && slips(nk, q) <= 1))) return 2;
  const ts = tokens(name); if (!ts.length) return 0; const bare = ts.map(t => t.replace('.', '')), joint = bare.slice(1).map((t, i) => bare[i] + t), ws = tokens(art.name); if (!ws.length) return 0;
  const al = meaning.get(art.key) || []; let s = 0, at = -1;
  ws.forEach(w => { let b = 0; [...ts, ...joint].forEach((t, i) => { const n = near(t, w); if (n > b) { b = n; at = i < ts.length ? i : i - ts.length + 1; } }); s += b; }); s /= ws.length;
  if (s < .97 && al.length) for (const [i, t] of [...bare, ...joint].entries()) if (al.some(x => x === t || stem(x) === stem(t) || (x.length > 4 && (t.startsWith(x) || t.endsWith(x))))) { if (s < .9) { s = .9; at = i < ts.length ? i : i - ts.length + 1; } }
  if (s < .5) return 0;
  const k = stem(ws[ws.length - 1]), rest = ts.filter((_, i) => i !== at).join(' '); if (ws.length === 1 && OTHER[k]?.test(rest)) return 0;
  // „Milch Schokolade“ ist Schokolade: Kommt danach noch ein anderer Artikel, ist der gemeint.
  if (!FIRST.test(ts[0]) && ts.slice(at + 1).some(t => t.length > 3 && !ws.some(w => near(t, w)) && !al.some(x => x === t) && isArticle(t))) return .5;
  return s + Math.min(3, ws.length) * .01;
}
let heads = null;
const isArticle = t => { t = t.replace('.', ''); heads ||= new Set([...'schokolade,kekse,keks,pizza,joghurt,pudding,chips,saft,suppe,salat,kuchen,eis,wurst,lyoner,leberwurst,riegel,tee,creme,drops,bonbons,tortellini,ravioli,pralinen,shampoo,seife,mehl,brot,kaese,quark,sauce,sosse,dressing,gewuerz,reiniger,drink'.split(',')].map(stem)); return heads.has(stem(t)); };
const SURE = .72;
/** Posten den Artikeln zuordnen: erst was sicher passt (arts: Zettel und letzte Einkäufe), dann allgemeine Artikel (all), zuletzt die beste Vermutung. */
export function assign(l, arts, all = []) {
  const got = new Map(), best = new Map(), have = new Set(arts.map(a => a.key));
  const pass = (from, min, weak) => {
    const pairs = []; l.forEach((e, i) => { if (!got.has(i)) from.forEach(a => { const s = fit(e.name, a); if (s >= min) pairs.push({ i, a, s: s + (a.now ? .03 : 0) }); }); });
    for (const p of pairs.sort((p, q) => q.s - p.s)) { if (got.has(p.i)) continue; const b = best.get(p.a.key); if (b && (weak || p.s < b - .05)) continue; if (!b) best.set(p.a.key, p.s); got.set(p.i, { key: p.a.key, name: p.a.name, weak }); }
  };
  pass(arts, SURE, false); pass(all.filter(a => !have.has(a.key)), SURE, false); pass(arts, .5, true); pass(all.filter(a => !have.has(a.key)), .6, true);
  return l.map((e, i) => ({ ...e, key: '', art: '', ...(got.has(i) ? { key: got.get(i).key, art: got.get(i).name, weak: got.get(i).weak } : {}) }));
}
