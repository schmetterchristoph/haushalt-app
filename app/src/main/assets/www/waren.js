// Einkaufszettel, reine Logik ohne Oberfläche: Eingaben verstehen, aus Einkäufen lernen, Preise vergleichen.
import { hash } from './core.js';

export const STORES = { aldi: ['ALDI SÜD', '#00246f'], edeka: ['EDEKA', '#e3a500'], netto: ['Netto', '#d3261c'], rewe: ['REWE', '#b0052b'], rossmann: ['Rossmann', '#c3002d'], lidl: ['Lidl', '#0050aa'], dm: ['dm', '#002878'] };
export const DRUG = new Set(['rossmann', 'dm']);
// Abteilungen in der Reihenfolge, in der man meist durch den Markt geht. Die Muster ordnen Abteilungen von ALDI zu.
export const AISLES = {
  obst: ['Obst und Gemüse', '🥦', /obst|gemüse/i], brot: ['Brot und Backwaren', '🥖', /brot|back(waren|box)/i], fleisch: ['Fleisch, Wurst, Fisch', '🥩', /fleisch|wurst|fisch/i], kuehl: ['Milch, Käse, Eier', '🧀', /milch|käse|eier|kühl/i],
  tk: ['Tiefkühl', '🧊', /tiefkühl|eis/i], vorrat: ['Nudeln, Reis, Konserven', '🍝', /vorrat|nudel|reis|konserv|sauce|soße|öl/i], back: ['Backen und Gewürze', '🧂', /back|gewürz/i], frueh: ['Frühstück und Kaffee', '☕', /frühstück|kaffee|tee|müsli|aufstrich/i],
  snack: ['Süßes und Snacks', '🍫', /süß|snack|schoko|knabber/i], trinken: ['Getränke', '🧃', /getränk|wasser|saft|wein|bier/i], haushalt: ['Haushalt', '🧽', /haushalt|reinig|wasch|papier/i], drog: ['Drogerie', '🧴', /drogerie|pflege|kosmetik|hygiene/i],
  baby: ['Baby und Kind', '🍼', /baby|kind/i], tier: ['Haustier', '🐾', /tier/i], sonst: ['Sonstiges', '🛒', /$^/],
};
const DROGERIE = new Set(['drog', 'haushalt', 'baby', 'tier']);
export const carries = (store, aisle) => !DRUG.has(store) || DROGERIE.has(aisle) || aisle === 'sonst';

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
const fold = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const stem = w => (w === 'eier' ? 'ei' : w.length > 4 ? w.replace(/(en|er|n|e|s)$/, '') : w);
const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
export const keyOf = name => words(name).map(stem).join(' ');
const KNOWN = new Map(); for (const [a, l] of Object.entries(CATALOG)) for (const n of l.split(',')) KNOWN.set(keyOf(n), { name: n, aisle: a });
/** Schreibweise aus dem Katalog, sonst wie eingetippt: „tomate“ → „Tomaten“ */
export const properName = n => KNOWN.get(keyOf(n))?.name || n;
/** Abteilung für einen Namen: bekannter Artikel, sonst das längste bekannte Wort am Wortende (Bergkäse → Käse). */
export function aisleOf(name) {
  const k = keyOf(name); if (KNOWN.has(k)) return KNOWN.get(k).aisle;
  let best = '', a = 'sonst';
  for (const w of k.split(' ')) for (const [q, v] of KNOWN) if (q.length > best.length && q.length > 2 && (w === q || (q.length > 3 && w.endsWith(q)))) { best = q; a = v.aisle; }
  return a;
}
/** Wie gut passt ein Produkt zum gesuchten Namen? 2 = es ist die Sache selbst, 1 = der Name kommt vor, 0 = passt nicht. */
export function fits(key, title, brand = '') {
  const q = key.split(' ').filter(Boolean); if (!q.length) return 0;
  const has = (l, w) => l.some(x => x === w || (w.length > 3 && x.endsWith(w))), all = words(brand + ' ' + title).map(stem);
  if (!q.every(w => has(all, w))) return 0;
  const main = title.split(/,|\d/)[0].trim().split(/[\s-]+/).filter(w => /^[A-ZÄÖÜ]/.test(w) && !/^(Mix|Trio|Netz|Schale|Packung|Klasse)$/.test(w)); // „Hackfleisch gemischt 800 g“ → Hackfleisch
  return main.length && has(words(main[main.length - 1]).map(stem), q[q.length - 1]) ? 2 : 1;
}
// Gemeldete Artikel tragen freie Namen. Als Preis für „Milch“ zählt nur, was außer der Sache selbst höchstens Beiwerk im Namen hat.
const SAME = { milch: 'vollmilch hmilch', butter: 'markenbutter', quark: 'speisequark magerquark', sahne: 'schlagsahne', mehl: 'weizenmehl', kartoffeln: 'speisekartoffeln', tomaten: 'rispentomaten romatomaten', gurke: 'salatgurke', joghurt: 'naturjoghurt', nudeln: 'eiernudeln', eier: 'huehnereier', wurst: 'aufschnitt', zucker: 'raffinadezucker feinzucker', karotten: 'moehren', moehren: 'karotten', reis: 'langkornreis', mineralwasser: 'sprudel', zahnpasta: 'zahncreme' };
const SYN = new Map(Object.entries(SAME).map(([a, b]) => [keyOf(a), new Set(b.split(' ').map(stem))]));
const FILL = new Set(('bio frisch frische frischer deutsche deutscher fettarm fettarme fettarmer mager laktosefrei laktosefreie haltbar haltbare laenger h esl mild milde mildgesaeuert natur zart extra fein feine feiner kernig gemischt ungesalzen suessrahm sauerrahm rein reiner reines pur klassisch classic original regional lose lagig fett tr i im der die das mit ohne und aus guete klasse gueteklasse a l ml g kg er pack packung stueck gross grosse gewaschen raffinade typ medium still spritzig freiland freilandhaltung bodenhaltung ungeschwefelt natives nativ basmati').split(' ').map(stem));
export function strict(key, title, brand = '') {
  const all = key.split(' '), nr = all.filter(w => /^\d+$/.test(w)), q = all.filter(w => !nr.includes(w)), b = new Set(words(brand).map(stem)); if (!q.length || !nr.every(n => words(title).includes(n))) return false;
  const l = words(title).map(stem).filter(w => !/^\d+$/.test(w)), syn = q.length === 1 && SYN.get(key), hit = w => q.includes(w) || syn?.has?.(w);
  return (syn ? l.some(hit) : q.every(w => l.includes(w) || b.has(w))) && l.every(w => hit(w) || b.has(w) || FILL.has(w));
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
/** Packungsgröße aus „800 g“, „6 x 1,5 l“, „2.000 Blatt“ */
export function parseSize(s) {
  const m = /^(?:(\d+)\s*x\s*)?(\d+(?:\.\d{3})*(?:,\d+)?|\d+\.\d+)\s*([A-Za-zäöü]+)/.exec((s || '').trim()); if (!m) return null;
  const n = /^\d+(\.\d{3})+(,\d+)?$/.test(m[2]) ? +m[2].replace(/\./g, '').replace(',', '.') : +m[2].replace(',', '.'), f = fold(m[3]), c = +(m[1] || 1);
  const u = UNIT[f]; if (u && u[0]) return { v: c * n * u[1], u: u[0] };
  return n > 0 ? { v: c * n, u: f === 'stueck' || f === 'stk' ? 'st' : f } : null;
}
export const sizeText = o => (o?.v ? (o.u === 'g' || o.u === 'ml' ? amtText([o]) : `${de(o.v)} ${o.u === 'st' ? 'Stück' : cap(o.u)}`) : '');

// ---------- Lernen ----------
const DAY = 864e5, dayNo = iso => Math.round(Date.parse(iso + 'T12:00:00Z') / DAY);
const middle = l => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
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
function slips(q, w) {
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
    for (const w of wares) if (!KNOWN.has(w.key)) see(w.name, w.name, (w.b || []).length, /\d/.test(w.name) || words(w.name).length > 2 ? -9 : 0);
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

// ---------- Preise ----------
export const priceId = (store, key) => `preis-${store}-${hash(key)}`;
export function addPrice(rec, key, store, cents, size, day) {
  const h = (rec?.h || []).filter(x => x.t !== day); h.push({ c: cents, t: day, ...(size ? { v: size.v, u: size.u } : {}) });
  return { ...rec, id: priceId(store, key), k: 'preis', key, st: store, h: h.sort((a, b) => (a.t < b.t ? -1 : 1)).slice(-8) };
}
const unitPrice = o => (o.v ? o.c / o.v : null);
// ALDI führt Angebote in eigenen Abteilungen, die nichts über die Ware sagen.
const OFFER = /angebot/i;
/** Sucht unter Produkten das günstigste, das wirklich passt. l: [{ name, brand, c, v, u, aisles, offer }] */
export function pickProduct(key, aisle, l) {
  const known = KNOWN.has(key), rx = AISLES[aisle]?.[2];
  let c = l.map(p => ({ p, f: fits(key, p.name, p.brand), a: rx && p.aisles?.some(x => rx.test(x)) || (p.sale && p.aisles?.length && p.aisles.every(x => OFFER.test(x))) ? 1 : 0 })).filter(x => x.f && (!known || x.f === 2)); if (!c.length) return null;
  const best = Math.max(...c.map(x => x.a)), f = Math.max(...c.filter(x => x.a === best).map(x => x.f)); c = c.filter(x => x.a === best && x.f === f).map(x => x.p);
  const u = middleUnit(c), sized = c.filter(p => p.v && p.u === u); if (sized.length * 2 >= c.length) return sized.sort((a, b) => unitPrice(a) - unitPrice(b))[0];
  return c.sort((a, b) => a.c - b.c)[0];
}
/** Passendes Produkt, das gerade im Angebot ist. Ist einer als eurer gewählt, zählt nur der. */
export function saleOf(key, aisle, l, pin) { const s = (l || []).filter(p => p.sale); return (pin && l?.some(p => p.id === pin) ? s.find(p => p.id === pin) : pickProduct(key, aisle, s)) || null; }
const middleUnit = l => { const n = {}; for (const p of l) if (p.v) n[p.u] = (n[p.u] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; };
const FRESH = { own: 180, web: 3, rep: 365 };
/** Bekannte Preise je Markt für einen Artikel. Eigene zuerst, dann ALDI im Netz, dann von anderen gemeldete. Nichts wird geschätzt. */
export function offers({ key, aisle, own = {}, web = null, rep = {}, today }) {
  const t = dayNo(today), out = {}, ok = (d, k) => d && t - dayNo(d) <= FRESH[k];
  for (const s of Object.keys(STORES)) {
    const h = own[s]?.h?.filter(x => ok(x.t, 'own')) || [], last = h[h.length - 1];
    if (last) out[s] = { ...last, src: 'own', n: h.length, avg: Math.round(h.reduce((a, x) => a + x.c, 0) / h.length) };
    else if (s === 'aldi' && web && ok(web.t, 'web')) out[s] = { ...web, src: 'web' };
  }
  const got = {}, ref = Object.values(out).find(o => o.v);
  for (const s of Object.keys(STORES)) if (!out[s] && rep[s]?.length) got[s] = rep[s].filter(p => p.v && ok(p.t, 'rep') && strict(key, p.name, p.brand));
  // Passt die Packungsart nicht oder liegt der Grundpreis weit daneben, ist es vermutlich etwas anderes.
  const all = Object.values(got).flat(), u = ref?.u || middleUnit(all), fair = ref ? unitPrice(ref) : middle(all.filter(p => p.u === u).map(unitPrice));
  for (const s of Object.keys(got)) {
    const l = got[s].filter(p => p.u === u && unitPrice(p) < 2.5 * fair && unitPrice(p) > fair / 2.5).sort((a, b) => unitPrice(a) - unitPrice(b));
    if (l.length) out[s] = { ...l[0], src: 'rep' };
  }
  return out;
}
/** Kosten für die gewünschte Menge, auf gleiche Packungsgröße gerechnet, damit Märkte vergleichbar sind. */
export function costs(amts, off, aisle = '', key = '') {
  const l = Object.entries(off), ref = l.map(([, o]) => o).find(o => o.v), out = {};
  const weight = (amts || []).find(a => a.u === 'g' || a.u === 'ml'), count = f => Math.max(1, (amts || []).filter(f).reduce((s, a) => s + a.v, 0)), loose = aisle === 'obst' || key === 'ei';
  // „3 Zwiebeln“ und „10 Eier“ sind Stücke, keine Packungen. „2 Milch“ sind zwei Packungen.
  const n = Math.ceil(count(a => a.u !== 'g' && a.u !== 'ml' && !SPOON.has(a.u) && (a.u || !loose))), pieces = count(a => !a.u);
  for (const [s, o] of l) out[s] = Math.round(!o.v ? o.c * n : loose && o.u === 'st' ? o.c * (o.v > 1 ? Math.ceil(pieces / o.v) : pieces) : weight && weight.u === o.u ? o.c * weight.v / o.v : ref && ref.u === o.u ? o.c * n * ref.v / o.v : o.c * n);
  return out;
}
/** Was ihr an der Kasse dafür zahlt: ganze Packungen zum bekannten Preis. */
export function pay(amts, o, aisle, key) {
  const w = (amts || []).find(a => o.v && a.u === o.u && (a.u === 'g' || a.u === 'ml')); if (!w) return costs(amts, { x: o }, aisle, key).x;
  return aisle === 'obst' && o.v === 1000 ? Math.round(o.c * w.v / 1000) : o.c * Math.ceil(w.v / o.v - 1e-9);
}
export const cheapest = c => Object.entries(c).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
/** Vergleich für die ganze Liste. Einen Sieger gibt es nur, wenn mindestens drei gleiche Artikel in mehreren Märkten bekannt sind. */
export function compare(list) {
  const st = {}; let mix = 0, priced = 0;
  for (const c of list) { const e = Object.entries(c); if (!e.length) continue; priced++; mix += Math.min(...e.map(x => x[1])); const b = cheapest(c); for (const [s, v] of e) { const o = (st[s] = st[s] || { n: 0, sum: 0, best: 0 }); o.n++; o.sum += v; if (s === b && e.length > 1) o.best++; } }
  const cand = Object.keys(st).sort((a, b) => st[b].n - st[a].n); let win = null;
  for (let k = cand.length; k >= 2 && !win; k--) {
    const g = cand.slice(0, k), common = list.filter(c => g.every(s => s in c)); if (common.length < 3) continue;
    const sums = g.map(s => [s, common.reduce((a, c) => a + c[s], 0)]).sort((a, b) => a[1] - b[1]); win = { store: sums[0][0], sums, n: common.length };
  }
  return { stores: st, priced, all: list.length, mix, win };
}
/** Antwort von ALDI in unsere Form bringen. Unbekanntes wird übergangen. */
export function readAldi(j, day) {
  return (j?.data || []).filter(p => p?.name && p.price?.amount > 0 && !p.discontinued && !(String(p.onSaleDate || '').slice(0, 10) > day)).map(p => {
    const u = p.price.comparison, z = parseSize(p.sellingSize) || parseSize((/(\d+\s*x\s*)?\d+(,\d+)?\s*(kg|g|ml|l)\b/i.exec(p.name) || [])[0]) || (/(\d+)er[- ]?(Pack|Box)/i.exec(p.name) ? { v: +/(\d+)er/.exec(p.name)[1], u: 'st' } : null);
    const cats = (p.categories || []).map(c => String(c.name)), was = Math.round(parseFloat(String(p.price.wasPriceDisplay || '').replace(/[^\d,]/g, '').replace(',', '.')) * 100), sale = cats.some(c => OFFER.test(c));
    return { id: String(p.sku), name: String(p.name), brand: String(p.brandName || ''), c: p.price.amount, ...(z || {}), t: day, aisles: cats, ...(sale ? { sale: 1 } : {}), ...(was > p.price.amount ? { was } : {}), ...(p.onSaleDate ? { offer: String(p.onSaleDate).slice(0, 10) } : {}), ...(u ? { gp: String(p.price.comparisonDisplay || '') } : {}) };
  });
}
/** Datei mit gemeldeten Preisen: [Markt, Name, Marke, Größe, Cent, Anzahl, Datum] */
export function readReported(j) {
  const out = {}; for (const r of j?.liste || []) if (STORES[r[0]] && r[4] > 0) (out[r[0]] = out[r[0]] || []).push({ name: r[1], brand: r[2], ...(parseSize(r[3]) || {}), c: r[4], n: r[5], t: r[6] }); return out;
}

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
