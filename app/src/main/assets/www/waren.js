// Einkaufszettel, reine Logik ohne Oberfläche: Eingaben verstehen, aus Einkäufen lernen, Gerichte und Wochenplan zusammenrechnen.
import { hash } from './core.js';

// Märkte in der Reihenfolge auf dem Zettel. Beim Anlegen ist Aldi voreingestellt.
export const STORES = { aldi: 'Aldi', rossmann: 'Rossmann', netto: 'Netto', edeka: 'Edeka' }, STORE = 'aldi';
// Abteilungen in der Reihenfolge, in der man meist durch den Markt geht.
export const AISLES = {
  obst: ['Obst und Gemüse', '🥦'], brot: ['Brot und Backwaren', '🥖'], fleisch: ['Fleisch, Wurst, Fisch', '🥩'], kuehl: ['Milch, Käse, Eier', '🧀'],
  tk: ['Tiefkühl', '🧊'], vorrat: ['Nudeln, Reis, Konserven', '🍝'], back: ['Backen und Gewürze', '🧂'], frueh: ['Frühstück und Kaffee', '☕'],
  snack: ['Süßes und Snacks', '🍫'], trinken: ['Getränke', '🧃'], haushalt: ['Haushalt', '🧽'], drog: ['Drogerie', '🧴'],
  baby: ['Baby und Kind', '🍼'], tier: ['Haustier', '🐾'], sonst: ['Sonstiges', '🛒'],
};

export const CATALOG = {
  obst: 'Äpfel,Apfel,Bananen,Birnen,Trauben,Weintrauben,Orangen,Mandarinen,Clementinen,Zitronen,Limetten,Kiwi,Mango,Ananas,Melone,Erdbeeren,Himbeeren,Heidelbeeren,Avocado,Tomaten,Cherrytomaten,Gurke,Paprika,Zucchini,Aubergine,Karotten,Möhren,Kartoffeln,Süßkartoffeln,Zwiebeln,Rote Zwiebeln,Frühlingszwiebeln,Knoblauch,Ingwer,Lauch,Porree,Sellerie,Brokkoli,Blumenkohl,Rosenkohl,Rotkohl,Weißkohl,Wirsing,Kohlrabi,Spinat,Salat,Eisbergsalat,Feldsalat,Rucola,Champignons,Radieschen,Spargel,Kürbis,Mais,Bohnen,Petersilie,Schnittlauch,Basilikum',
  brot: 'Brot,Toastbrot,Toast,Brötchen,Aufbackbrötchen,Baguette,Vollkornbrot,Croissants,Laugenstangen,Wraps,Burgerbrötchen,Kuchen,Knäckebrot,Zwieback',
  fleisch: 'Hackfleisch,Rinderhackfleisch,Hähnchenbrust,Hähnchenschenkel,Putenbrust,Schnitzel,Kotelett,Gulasch,Steak,Rouladen,Braten,Bratwurst,Würstchen,Wurst,Schinken,Kochschinken,Salami,Leberwurst,Speck,Bacon,Lachs,Fischfilet,Garnelen,Thunfisch,Räucherlachs,Tofu',
  kuehl: 'Milch,H-Milch,Hafermilch,Haferdrink,Butter,Margarine,Eier,Käse,Gouda,Scheibenkäse,Reibekäse,Mozzarella,Feta,Hirtenkäse,Parmesan,Camembert,Frischkäse,Joghurt,Naturjoghurt,Fruchtjoghurt,Skyr,Quark,Sahne,Schmand,Saure Sahne,Crème fraîche,Buttermilch,Pudding,Hefe,Blätterteig,Pizzateig,Kochsahne',
  tk: 'Tiefkühlpizza,Pizza,Fischstäbchen,Pommes,TK-Gemüse,TK-Spinat,Rahmspinat,TK-Beeren,Eis,Kroketten,Rösti,Erbsen,TK-Brötchen',
  vorrat: 'Nudeln,Spaghetti,Penne,Lasagneplatten,Reis,Couscous,Bulgur,Linsen,Kichererbsen,Kidneybohnen,Passierte Tomaten,Gehackte Tomaten,Tomatenmark,Ketchup,Mayonnaise,Senf,Olivenöl,Sonnenblumenöl,Rapsöl,Essig,Balsamico,Sojasoße,Pesto,Kokosmilch,Brühe,Gewürzgurken,Oliven,Kartoffelpüree,Knödel,Spätzle,Gnocchi,Tortellini,Fertigsuppe,Tacos',
  back: 'Mehl,Zucker,Puderzucker,Vanillezucker,Backpulver,Salz,Pfeffer,Paprikapulver,Curry,Oregano,Zimt,Muskat,Speisestärke,Semmelbrösel,Paniermehl,Mandeln,Haselnüsse,Walnüsse,Rosinen,Backpapier,Kakao',
  frueh: 'Kaffee,Kaffeebohnen,Kaffeepads,Kaffeekapseln,Tee,Müsli,Haferflocken,Cornflakes,Marmelade,Honig,Nutella,Schokocreme,Erdnussbutter',
  snack: 'Schokolade,Kekse,Gummibärchen,Chips,Salzstangen,Nüsse,Erdnüsse,Popcorn,Müsliriegel,Bonbons,Kaugummi,Reiswaffeln',
  trinken: 'Mineralwasser,Wasser,Sprudel,Cola,Limonade,Fanta,Apfelsaft,Orangensaft,Saft,Apfelschorle,Eistee,Energydrink,Bier,Radler,Wein,Rotwein,Weißwein,Sekt,Sirup',
  haushalt: 'Toilettenpapier,Küchenrolle,Taschentücher,Spülmittel,Spülmaschinentabs,Spülmaschinensalz,Klarspüler,Waschmittel,Weichspüler,Allzweckreiniger,Badreiniger,WC-Reiniger,Glasreiniger,Entkalker,Müllbeutel,Alufolie,Frischhaltefolie,Gefrierbeutel,Schwämme,Batterien,Kerzen,Servietten',
  drog: 'Zahnpasta,Zahnbürste,Mundspülung,Zahnseide,Shampoo,Spülung,Duschgel,Seife,Flüssigseife,Deo,Handcreme,Bodylotion,Gesichtscreme,Sonnencreme,Rasierer,Rasierklingen,Rasierschaum,Wattepads,Wattestäbchen,Tampons,Binden,Slipeinlagen,Pflaster,Haarspray,Haargel,Abschminktücher',
  baby: 'Windeln,Feuchttücher,Babybrei,Babymilch,Quetschies,Wundcreme', tier: 'Katzenfutter,Hundefutter,Katzenstreu,Leckerlis,Vogelfutter', sonst: 'Blumen,Geschenkpapier',
};

// ---------- Namen vergleichen ----------
export const fold = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const stem = w => (w === 'eier' ? 'ei' : w.length > 4 ? w.replace(/(en|er|n|e|s)$/, '') : w);
const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
export const keyOf = name => words(name).map(stem).join(' ');
const KNOWN = new Map(); for (const [a, l] of Object.entries(CATALOG)) for (const n of l.split(',')) KNOWN.set(keyOf(n), { name: n, aisle: a });
/** Alle allgemeinen Artikel */
export const known = () => [...KNOWN].map(([key, v]) => ({ key, name: v.name }));
/** Schreibweise aus dem Katalog, sonst wie eingetippt: „tomate“ → „Tomaten“ */
export const properName = n => KNOWN.get(keyOf(n))?.name || n;
/** Suche auf dem Zettel: Groß- und Kleinschreibung, Umlaute und Leerzeichen sind egal. */
export const matches = (name, q) => { const f = s => fold(s).replace(/[^a-z0-9]/g, ''), p = s => f(String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')); return f(name).includes(f(q)) || (!/[äöü]/i.test(q) && p(name).includes(p(q))); };
/** Passendes Foto: derselbe Artikel, sonst das längste bekannte Wort am Wortende (Schokodinkelmüsli → Müsli), sonst ein kleiner Tippfehler (Champions → Champignons). */
export function pictureKey(name, keys) {
  const k = keyOf(noNumbers(name)), ws = [...new Set([...k.split(' '), ...words(noNumbers(name))])]; if (!k) return ''; if (keys.includes(k)) return k;
  let best = ''; for (const q of keys) if (q.length > best.length && (q.includes(' ') ? ` ${k} `.includes(` ${q} `) : ws.some(w => w === q || (q.length > 2 && w.endsWith(q))))) best = q;
  if (best) return best;
  let d = 9; for (const q of keys) for (const w of [k, ...ws]) if (w.length > 4 && w[0] === q[0]) { const n = slips(w, q); if (n <= (w.length > 7 ? 2 : 1) && n < d) { d = n; best = q; } }
  return best;
}
/** Abteilung für einen Namen: bekannter Artikel, sonst das längste bekannte Wort am Wortende (Bergkäse → Käse). */
export function aisleOf(name) {
  const k = keyOf(name); if (KNOWN.has(k)) return KNOWN.get(k).aisle;
  let best = '', a = 'sonst';
  for (const w of k.split(' ')) for (const [q, v] of KNOWN) if (q.length > best.length && q.length > 2 && (w === q || (q.length > 3 && w.endsWith(q)))) { best = q; a = v.aisle; }
  return a;
}

// ---------- Mengen ----------
const UNIT = { kg: ['g', 1000], kilo: ['g', 1000], g: ['g', 1], gr: ['g', 1], gramm: ['g', 1], l: ['ml', 1000], liter: ['ml', 1000], ml: ['ml', 1], cl: ['ml', 10], stueck: ['', 1], stk: ['', 1], x: ['', 1], mal: ['', 1] };
const PACK = { packung: 'Packung', packungen: 'Packung', pck: 'Packung', pkg: 'Packung', dose: 'Dose', dosen: 'Dose', bund: 'Bund', flasche: 'Flasche', flaschen: 'Flasche', kiste: 'Kiste', kisten: 'Kiste', kasten: 'Kasten', glas: 'Glas', glaeser: 'Glas', becher: 'Becher', beutel: 'Beutel', tuete: 'Tüte', tueten: 'Tüte', rolle: 'Rolle', rollen: 'Rolle', netz: 'Netz', tafel: 'Tafel', tafeln: 'Tafel', el: 'EL', tl: 'TL', prise: 'Prise', prisen: 'Prise', zehe: 'Zehe', zehen: 'Zehe', scheibe: 'Scheibe', scheiben: 'Scheibe' };
const PLURAL = { Packung: 'Packungen', Dose: 'Dosen', Flasche: 'Flaschen', Kiste: 'Kisten', Kasten: 'Kästen', Glas: 'Gläser', Tüte: 'Tüten', Rolle: 'Rollen', Netz: 'Netze', Tafel: 'Tafeln', Prise: 'Prisen', Zehe: 'Zehen', Scheibe: 'Scheiben' };
const SPOON = new Set(['EL', 'TL', 'Prise', 'Zehe', 'Scheibe']);
const num = s => (/^\d+\/\d+$/.test(s) ? s.split('/')[0] / (+s.split('/')[1] || 1) : s === '½' ? .5 : s === '¼' ? .25 : +s.replace(',', '.'));
const N = '(\\d+\\/\\d+|\\d+(?:[.,]\\d+)?|½|¼)', W = '([A-Za-zÄÖÜäöüß]+)\\.?';
const amount = (n, w) => { const f = fold(w || ''); if (!w) return { v: num(n), u: '' }; if (UNIT[f]) return { v: num(n) * UNIT[f][1], u: UNIT[f][0] }; if (PACK[f]) return { v: num(n), u: PACK[f] }; return null; };
/** Was in der Suche steht, ist immer nur ein Name. Zahlen gehören dazu („Mehl 1050“) und werden nie zur Menge. */
export const cleanName = text => cap(text.replace(/\s+/g, ' ').trim());
/** Nur zum Finden ähnlicher Artikel: „Mehl 1050“ → „Mehl“ */
export const noNumbers = n => n.replace(/(^|\s)\d+([.,]\d+)?\s*(kg|g|ml|l|x)?(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim() || n;
/** Einheiten zur Auswahl von Hand */
export const UNITS = [['', 'Stück'], ['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'Liter'], ['Packung', 'Packung'], ['Dose', 'Dose'], ['Flasche', 'Flasche'], ['Kasten', 'Kasten'], ['Glas', 'Glas'], ['Becher', 'Becher'], ['Beutel', 'Beutel'], ['Bund', 'Bund'], ['Zehe', 'Zehe'], ['EL', 'EL'], ['TL', 'TL'], ['Prise', 'Prise']];
export const toAmt = (v, u) => (u === 'kg' ? { v: v * 1000, u: 'g' } : u === 'l' ? { v: v * 1000, u: 'ml' } : { v, u });
export function parseAmount(text) { const s = text.trim(); if (!s) return []; return s.split('+').map(p => { const m = new RegExp(`^${N}\\s*(?:${W})?$`).exec(p.trim()), a = m && amount(m[1], m[2]); return a && a.v > 0 ? a : null; }).filter(Boolean); }
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export function addAmts(a = [], b = []) {
  const out = a.map(x => ({ ...x })); for (const x of b) { const o = out.find(y => y.u === x.u); o ? o.v += x.v : out.push({ ...x }); } return out;
}
export const scale = (l = [], k) => l.map(a => ({ v: a.v * k, u: a.u }));
const de = v => String(Math.round(v * 100) / 100).replace('.', ',');
export function amtText(l = []) {
  return l.map(({ v, u }) => (u === 'g' || u === 'ml' ? (v >= 1000 ? `${de(v / 1000)} ${u === 'g' ? 'kg' : 'l'}` : `${de(Math.round(v))} ${u}`) : u ? `${de(v)} ${v > 1 ? PLURAL[u] || u : u}` : `${de(v)}${v === Math.round(v) ? ' ×' : ' Stück'}`)).join(' + ');
}

// ---------- Lernen ----------
const DAY = 864e5, dayNo = iso => Math.round(Date.parse(iso + 'T12:00:00Z') / DAY);
const middle = l => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
export const dayBefore = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') - n * DAY).toISOString().slice(0, 10);
export const wareId = key => 'ware-' + hash(key);
export const itemId = key => 'kauf-' + hash(key);
/** Merkt sich einen Einkaufstag (oder nimmt ihn zurück). Höchstens 40 je Artikel. */
export function bought(w, day, yes = true) { const b = (w.b || []).filter(x => x !== day); if (yes) b.push(day); return { ...w, b: b.sort().slice(-40) }; }
/** Rhythmus in Tagen, sobald ein Artikel mindestens zweimal gekauft wurde. */
export function rhythm(w) { const b = (w.b || []).map(dayNo); if (b.length < 2) return null; return Math.max(1, middle(b.slice(1).map((x, i) => x - b[i]).slice(-8))); }
/** Was vermutlich fehlt: nach eurem Rhythmus fällig, oder wird sonst zusammen mit Sachen auf der Liste gekauft. */
export function forecast(wares, onList, today, max = 8) {
  const t = dayNo(today), out = [], days = new Map(wares.map(w => [w.key, new Set(w.b || [])]));
  for (const w of wares) {
    if (onList.has(w.key) || !(w.b || []).length) continue;
    const n = w.b.length, r = rhythm(w), since = t - dayNo(w.b[n - 1]); if (since < 1) continue;
    const due = r ? since / r : 0;
    if (r && due >= .8 && due < 4) { out.push({ w, s: Math.min(due, 1.5) * Math.log2(1 + n), why: r < 2 ? 'fast täglich' : `etwa alle ${Math.round(r)} Tage` }); continue; }
    for (const k of onList) { const d = days.get(k); if (!d || d.size < 3) continue; let c = 0; for (const x of d) if (days.get(w.key).has(x)) c++; if (c >= 3 && c / d.size >= .7 && since >= 2) { out.push({ w, s: c / d.size, why: 'kauft ihr meist mit', mit: k }); break; } }
  }
  return out.sort((a, b) => b.s - a.s || (a.w.key < b.w.key ? -1 : 1)).slice(0, max);
}
// Andere Wörter für dieselbe Sache
const ALIAS = { Klopapier: 'Toilettenpapier', 'WC-Papier': 'Toilettenpapier', Haushaltsrolle: 'Küchenrolle', Küchenpapier: 'Küchenrolle', Zewa: 'Küchenrolle', Tempos: 'Taschentücher', Spüli: 'Spülmittel', Zahncreme: 'Zahnpasta', Pampers: 'Windeln', Gehacktes: 'Hackfleisch', Semmeln: 'Brötchen', Schlagsahne: 'Sahne', Selters: 'Mineralwasser', Müllsäcke: 'Müllbeutel', Maizena: 'Speisestärke', Tabs: 'Spülmaschinentabs' };
/** Tippfehler zwischen q und dem Anfang von w. Vertauschte Nachbarn zählen als einer. */
export function slips(q, w) {
  let pp = null, p = Array.from({ length: w.length + 1 }, (_, i) => i);
  for (let i = 1; i <= q.length; i++) {
    const c = [i]; for (let j = 1; j <= w.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1)); if (pp && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); }
    pp = p; p = c;
  }
  return Math.min(...p.slice(Math.max(0, q.length - 2)));
}
/** Genau ein allgemeiner Vorschlag zum Getippten, sonst ''. Kennt eure Artikel, den Katalog, andere Wörter und Tippfehler. */
export function suggestOne(text, wares) {
  const typed = cleanName(text), bare = noNumbers(typed); if (!keyOf(typed)) return '';
  const flat = s => fold(s).replace(/[^a-z0-9]/g, ''), plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  const find = t => {
    const q = flat(t), q2 = /[äöü]/i.test(t) ? '' : plain(t), k = keyOf(t); let best = null;
    // „kase“ findet auch „Käse“, „toiletten papier“ auch „Toilettenpapier“.
    const hit = (f, q, parts) => (f === q ? 6 : f.startsWith(q) ? 4 : parts.some(w => w.startsWith(q)) ? 3 : q.length > 2 && f.includes(q) ? 2 : 0);
    const see = (word, name, own, extra) => {
      let r = keyOf(word) === k ? 6 : Math.max(hit(flat(word), q, words(word)), q2 ? hit(plain(word), q2, []) : 0);
      if (!r && q.length > 3 && flat(word)[0] === q[0]) { const d = slips(q, flat(word)); if (d <= (q.length > 11 ? 3 : q.length > 6 ? 2 : 1)) r = 1 - d / 10; }
      if (!r) return; const s = r * 10 + extra + Math.min(4, Math.log2(1 + own)) - word.length / 50; if (!best || s > best.s) best = { name, s };
    };
    const own = new Map(wares.map(w => [w.key, w]));
    for (const [key, v] of KNOWN) see(v.name, own.get(key)?.name || v.name, (own.get(key)?.b || []).length, 0);
    for (const [a, n] of Object.entries(ALIAS)) see(a, n, 0, 0);
    // Lange Produktnamen aus früheren Einkäufen sollen den allgemeinen Artikel nicht verdrängen.
    for (const w of wares) if (!KNOWN.has(w.key)) see(w.name, w.name, (w.b || []).length, w.foto ? (w.key.split(' ').some(p => p === k || (k.length > 3 && p.endsWith(k))) ? 50 : 8) : /\d/.test(w.name) || words(w.name).length > 2 ? -9 : 0);
    return best?.name || '';
  };
  if (bare === typed) return find(typed);
  // „Mehl 1050“ bleibt „Mehl 1050“.
  return wares.find(w => w.key === keyOf(typed))?.name || typed;
}
/** Lernt den Weg durch einen Markt aus der Reihenfolge, in der abgehakt wurde. */
export function learnWay(way, aisles) {
  const seq = aisles.filter((a, i) => aisles.indexOf(a) === i); if (seq.length < 3) return way || null;
  const o = { ...way?.o }; seq.forEach((a, i) => { const p = i / (seq.length - 1); o[a] = a in o ? Math.round((o[a] + p) * 500) / 1000 : Math.round(p * 1000) / 1000; });
  return { ...way, o };
}
const ORDER = Object.keys(AISLES);
export const aisleOrder = way => { const p = a => way?.o?.[a] ?? ORDER.indexOf(a) / (ORDER.length - 1); return [...ORDER].sort((a, b) => p(a) - p(b)); };

// ---------- Gerichte ----------
/** Zutaten mehrerer Gerichte zusammenzählen. picks: [{ meal, p }], p = Personen */
export function mergeMeals(picks) {
  const m = new Map();
  for (const { meal, p } of picks) for (const z of meal.z || []) {
    const key = keyOf(z.name), o = m.get(key) || { key, name: z.name, amts: [], from: [] }; o.amts = addAmts(o.amts, scale(z.amts, p / (meal.p || p))); if (!o.from.includes(meal.name)) o.from.push(meal.name); m.set(key, o);
  }
  // Dosen und Stücke kauft man ganz.
  return [...m.values()].map(z => ({ ...z, amts: z.amts.map(a => (a.u === 'g' || a.u === 'ml' || SPOON.has(a.u) ? a : { ...a, v: Math.ceil(a.v - 1e-9) })) }));
}

// ---------- Wochenplan ----------
const iso = n => new Date((n - .5) * DAY).toISOString().slice(0, 10);
/** Die sieben Tage der Woche, Montag zuerst. off: 0 = diese, 1 = nächste */
export function weekOf(today, off = 0) { const n = dayNo(today), mo = n - (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7 + off * 7; return Array.from({ length: 7 }, (_, i) => iso(mo + i)); }
/** Was für die Woche noch einzukaufen ist: ab heute, mit Rezept, noch nicht auf dem Zettel. */
export const toBuy = (plan, days, today) => plan.filter(p => p.g && !p.buy && p.day >= today && days.includes(p.day));
/** Gerichte für die Auswahl: was am längsten nicht dran war, zuerst. */
export function byLast(meals, plan) {
  const last = {}; for (const p of plan) if (p.g && !(last[p.g] > p.day)) last[p.g] = p.day;
  return meals.map(m => ({ m, last: last[m.id] || '' })).sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.m.name.localeCompare(b.m.name, 'de')));
}
