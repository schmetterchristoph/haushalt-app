import test from 'node:test'; import assert from 'node:assert/strict';
import * as W from '../app/src/main/assets/www/waren.js';
const k = W.keyOf, eq = assert.deepEqual;

test('Zahlen in der Suche sind nie eine Menge', () => {
  for (const [t, n, bare] of [['Mehl 1050', 'Mehl 1050', 'Mehl'], ['2 milch', '2 milch', 'milch'], ['500 g Hackfleisch', '500 g Hackfleisch', 'Hackfleisch'], ['  cola   1,5 l', 'Cola 1,5 l', 'Cola'], ['7 Up', '7 Up', 'Up'], ['1050', '1050', '1050'], ['4711', '4711', '4711']]) eq([W.cleanName(t), W.noNumbers(W.cleanName(t))], [n, bare], t);
  eq([W.toAmt(1.5, 'kg'), W.toAmt(2, ''), W.toAmt(1, 'Dose')], [{ v: 1500, u: 'g' }, { v: 2, u: '' }, { v: 1, u: 'Dose' }]);
  eq(W.parseSize('6 x 1,5 l'), { v: 9000, u: 'ml' }); eq(W.parseSize('2.000 Blatt'), { v: 2000, u: 'blatt' }); eq(W.parseSize('800 g'), { v: 800, u: 'g' }); eq(W.parseSize('3 x 25 g'), { v: 75, u: 'g' }); eq(W.parseSize('62.5 g'), { v: 62.5, u: 'g' }); eq(W.parseSize(''), null);
  eq(W.amtText(W.parseAmount('1 kg + 2')), '1 kg + 2 ×'); eq(W.parseAmount('viel'), []);
});
test('Einzahl und Mehrzahl sind derselbe Artikel, Abteilung wird erkannt', () => {
  assert.equal(k('Tomate'), k('Tomaten')); assert.equal(k('Kartoffel'), k('kartoffeln')); assert.equal(k('Ei'), k('Eier')); assert.notEqual(k('Milch'), k('Milchreis'));
  eq(['Bergkäse', 'Vollmilch', 'Bio Tomaten', 'Haarshampoo', 'Schraube', 'Eiersalat'].map(W.aisleOf), ['kuehl', 'kuehl', 'obst', 'drog', 'sonst', 'obst']);
});
test('Suche: genau ein allgemeiner Vorschlag, auch bei Tippfehlern und anderen Wörtern', () => {
  const w = (name, n = 1) => ({ key: k(name), name, b: Array(n).fill('2026-12-01') }), l = [w('Toilettenpapier 4-lagig 16 x 150 Blatt', 9), w('Omas Kuchen'), w('H-Milch 1,5 % haltbare fettarme Milch', 5), w('Mineralwasser', 12)];
  for (const [t, n] of [['Toilettenpapier', 'Toilettenpapier'], ['toil', 'Toilettenpapier'], ['toiletten papier', 'Toilettenpapier'], ['Toilletenpapir', 'Toilettenpapier'], ['klopapier', 'Toilettenpapier'], ['kase', 'Käse'], ['Kaese', 'Käse'], ['tomate', 'Tomaten'], ['Buter', 'Butter'], ['Hakfleisch', 'Hackfleisch'], ['milch', 'Milch'], ['mi', 'Mineralwasser'], ['oma', 'Omas Kuchen'], ['brö', 'Brötchen'], ['bro', 'Brot'], ['Mehl 1050', 'Mehl 1050'], ['2 Milch', '2 Milch'], ['Schraubendreher', ''], ['', ''], ['?', '']]) assert.equal(W.suggestOne(t, l), n, t);
});
test('Derselbe Artikel heißt überall gleich', () => { eq(['tomate', 'Ei', 'Mehl 1050', 'Omas Kuchen'].map(W.properName), ['Tomaten', 'Eier', 'Mehl 1050', 'Omas Kuchen']); });
test('Produkte: die Sache selbst, nicht was nur so ähnlich heißt', () => {
  const P = (name, c, size, a) => ({ name, brand: '', c, ...W.parseSize(size), aisles: a });
  const milk = [P('Frische Vollmilch 3,5 % 1 l', 95, '1 l', ['Milch']), P('Frische Milch 1,5 % 1 l, fettarm', 85, '1 l', ['Milch']), P('Kondensmilch 4 % 340 g', 69, '340 g', ['Milch']), P('Milchaufschäumer', 1299), P('Milchdrink 500 ml, Erdbeere', 89, '500 ml', ['Milch'])];
  assert.equal(W.pickProduct(k('Milch'), 'kuehl', milk).c, 85);
  const tom = [P('Romatomaten 500 g', 111, '500 g', ['Obst & Gemüse']), P('Tomate frito 400 g, passierte Tomaten', 79, '400 g', ['Vorrat']), P('Tomatenmark 200 g', 89, '200 g', ['Vorrat'])];
  assert.equal(W.pickProduct(k('Tomaten'), 'obst', tom).c, 111);
  assert.equal(W.pickProduct(k('Hackfleisch'), 'fleisch', [P('Hackfleisch gemischt 800 g', 729, '800 g', ['Fleisch']), P('Rinder-Cevapcici 400 g', 529, '400 g', ['Fleisch'])]).c, 729);
  assert.equal(W.pickProduct(k('Bier'), 'trinken', milk), null);
});
test('Lernen: Rhythmus, was zusammen gekauft wird, Vorschläge beim Tippen', () => {
  const w = (name, ...b) => ({ key: k(name), name, b });
  const l = [w('Milch', '2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'), w('Salz', '2026-12-22'), w('Käse', '2026-12-26', '2026-12-28'), w('Miesmuscheln', '2026-12-01')];
  assert.equal(W.rhythm(l[0]), 7); eq(W.forecast(l, new Set(), '2026-12-29').map(x => x.w.name), ['Milch']); eq(W.forecast(l, new Set([k('Milch')]), '2026-12-29'), []);
  const n = [w('Nudeln', '2026-10-01', '2026-10-20', '2026-12-10'), w('Pesto', '2026-10-01', '2026-10-20', '2026-12-10')];
  assert.equal(W.forecast(n, new Set([k('Nudeln')]), '2026-12-15')[0].mit, k('Nudeln'));
  eq(W.bought(l[1], '2026-12-22', false).b, []); eq(W.bought(l[1], '2026-12-22').b, ['2026-12-22']);
});
test('Weg durch den Markt wird aus dem Abhaken gelernt', () => {
  const w = W.learnWay(null, ['trinken', 'trinken', 'kuehl', 'obst']); assert.ok(W.aisleOrder(w).indexOf('trinken') < W.aisleOrder(w).indexOf('obst')); assert.equal(W.learnWay(null, ['obst', 'brot']), null);
});
test('Preise: eigene vor ALDI vor gemeldeten, Altes zählt nicht, nichts erfunden', () => {
  const own = { rewe: W.addPrice(null, k('Milch'), 'rewe', 109, { v: 1000, u: 'ml' }, '2026-12-20'), netto: W.addPrice(null, k('Milch'), 'netto', 90, null, '2025-01-01') };
  own.rewe = W.addPrice(own.rewe, k('Milch'), 'rewe', 99, { v: 1000, u: 'ml' }, '2026-12-28');
  const R = (name, c, size, t = '2026-11-01') => ({ name, brand: '', c, ...W.parseSize(size), t, n: 1 });
  const rep = { rewe: [R('Milch', 50, '1 l')], edeka: [R('Vollmilch', 480, '2 l'), R('Vollmilch', 119, '1 l'), R('Alpenmilch', 199, '100 g'), R('Milch Schokolade', 60, '1 l')], rossmann: [R('Milch', 99, '1 l', '2024-01-01')] };
  const o = W.offers({ key: k('Milch'), aisle: 'kuehl', own, web: { c: 85, v: 1000, u: 'ml', t: '2026-12-29' }, rep, today: '2026-12-29' });
  eq(Object.entries(o).map(([s, x]) => [s, x.c, x.src]), [['aldi', 85, 'web'], ['rewe', 99, 'own'], ['edeka', 119, 'rep']]); assert.equal(o.rewe.avg, 104);
  assert.equal(W.offers({ key: k('Milch'), aisle: 'kuehl', web: { c: 85, t: '2026-12-20' }, today: '2026-12-29' }).aldi, undefined, 'alter Netzpreis gilt nicht als aktuell');
});
test('Gemeldete Namen: nur die Sache selbst mit Beiwerk', () => {
  const y = (q, t, b) => W.strict(k(q), t, b);
  assert.ok(y('Milch', 'Frische fettarme Milch, 1,5 % Fett') && y('Butter', 'Landliebe Butter', 'Landliebe') && y('Butter', 'Deutsche Markenbutter - mildgesäuert') && y('Passierte Tomaten', 'Passierte Tomaten 500 g') && y('Nutella', 'Nutella'));
  assert.ok(y('Mehl 1050', 'Mehl Typ 1050') && !y('Mehl 1050', 'Mehl Typ 405')); assert.equal(W.aisleOf('Mehl 1050'), 'back');
  assert.ok(!y('Zucker', 'Cola Zero Zucker') && !y('Kaffee', 'Eis Kaffee to go') && !y('Chips', 'American Cookies mit Chocolate Chips') && !y('Tomaten', 'Tomaten gehackt') && !y('Milch', 'Kokos und Milch Duschgel'));
});
test('Vergleich rechnet auf gleiche Menge und nennt nur mit genug Preisen einen Sieger', () => {
  const c = W.costs([], { aldi: { c: 729, v: 800, u: 'g' }, rewe: { c: 499, v: 500, u: 'g' } }); eq(c, { aldi: 729, rewe: 798 }); assert.equal(W.cheapest(c), 'aldi');
  eq(W.costs([{ v: 400, u: 'g' }], { aldi: { c: 800, v: 800, u: 'g' } }), { aldi: 400 }); eq(W.costs([{ v: 3, u: '' }], { aldi: { c: 85 } }), { aldi: 255 }); eq(W.costs([{ v: 2, u: 'EL' }], { aldi: { c: 85 } }), { aldi: 85 });
  eq([W.costs([{ v: 3, u: '' }], { rewe: { c: 129, v: 1000, u: 'g' } }, 'obst'), W.costs([{ v: 2, u: '' }], { rewe: { c: 60, v: 1, u: 'st' } }, 'obst'), W.costs([{ v: 12, u: '' }], { aldi: { c: 299, v: 10, u: 'st' } }, 'kuehl', 'ei')], [{ rewe: 129 }, { rewe: 120 }, { aldi: 598 }]);
  eq([W.pay([], { c: 119, v: 1000, u: 'g' }, 'frueh'), W.pay([{ v: 1200, u: 'g' }], { c: 729, v: 800, u: 'g' }, 'fleisch'), W.pay([{ v: 1500, u: 'g' }], { c: 200, v: 1000, u: 'g' }, 'obst'), W.pay([{ v: 2, u: '' }], { c: 85, v: 1000, u: 'ml' }, 'kuehl')], [119, 1458, 300, 170], 'echte Packungspreise');
  assert.equal(W.compare([{ aldi: 100, rewe: 200 }, { aldi: 100 }, {}]).win, null);
  const r = W.compare([{ aldi: 100, rewe: 120, edeka: 90 }, { aldi: 100, rewe: 120 }, { aldi: 100, rewe: 90 }, {}]); eq([r.win.store, r.win.n, r.priced, r.all, r.mix], ['aldi', 3, 3, 4, 280]); eq(r.win.sums, [['aldi', 300], ['rewe', 330]]);
});
test('Gerichte: Zutaten zusammenzählen und auf Personen umrechnen', () => {
  const Z = l => l.map(t => { const m = /^(\d+(?: (?:g|Dose))?) (.+)$/.exec(t); return m ? { name: m[2], amts: W.parseAmount(m[1]) } : { name: t, amts: [] }; }), a = { name: 'Bolognese', p: 2, z: Z(['500 g Hackfleisch', '1 Zwiebel', 'Salz']) }, b = { name: 'Chili', p: 4, z: Z(['800 g Hackfleisch', '2 Zwiebeln', '1 Dose Mais']) };
  eq(W.mergeMeals([{ meal: a, p: 4 }, { meal: b, p: 4 }]).map(z => [z.name, W.amtText(z.amts), z.from.length]), [['Hackfleisch', '1,8 kg', 2], ['Zwiebel', '4 ×', 2], ['Salz', '', 1], ['Mais', '1 Dose', 1]]);
});
test('Angebote: nur was ALDI heute als Angebot führt, nichts aus der Zukunft', () => {
  const A = (sku, name, amount, cats, x = {}) => ({ sku, name, sellingSize: '500 g', categories: cats.map(name => ({ name })), onSaleDate: x.on, price: { amount, wasPriceDisplay: x.was } }), day = '2026-12-29';
  const l = W.readAldi({ data: [A('1', 'Paprika Mix 500 g', 159, ['Wochenangebote', 'Frischeprodukte im Angebot'], { was: '2,19 €' }), A('2', 'Paprika rot 500 g', 199, ['Obst & Gemüse']), A('3', 'Paprika Edelsüß', 75, ['Saucen, Öle & Gewürze'], { was: '0,79 €' }), A('4', 'Paprika Mix 500 g', 99, ['Wochenangebote'], { on: '2027-01-04' })] }, day);
  eq(l.map(p => [p.id, p.sale, p.was]), [['1', 1, 219], ['2', undefined, undefined], ['3', undefined, 79]]);
  assert.equal(W.saleOf(k('Paprika'), 'obst', l).id, '1'); assert.equal(W.pickProduct(k('Paprika'), 'obst', l).id, '1'); assert.equal(W.saleOf(k('Paprika'), 'obst', l, '2'), null); assert.equal(W.saleOf(k('Milch'), 'kuehl', l), null); assert.equal(W.saleOf(k('Milch'), 'kuehl', undefined), null);
});
test('Lidl und dm: dm führt wie Rossmann Drogerie', () => {
  eq(['lidl', 'dm', 'rossmann'].map(s => [W.carries(s, 'kuehl'), W.carries(s, 'drog')]), [[true, true], [false, true], [false, true]]);
  eq(Object.keys(W.readReported({ liste: [['lidl', 'Milch', '', '1 l', 95, 1, '2026-12-01'], ['dm', 'Seife', '', '', 55, 1, '2026-12-01']] })), ['lidl', 'dm']);
});
test('Wochenplan: Montag zuerst, nur Offenes ab heute, lange nicht Gekochtes zuerst', () => {
  eq(W.weekOf('2026-12-29'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']); assert.equal(W.weekOf('2027-01-03')[0], '2026-12-28'); assert.equal(W.weekOf('2026-03-23', 1)[0], '2026-03-30');
  const l = [{ id: 1, g: 'a', day: '2026-12-28' }, { id: 2, g: 'a', day: '2026-12-29' }, { id: 3, g: 'b', day: '2026-12-30', buy: 1 }, { id: 4, day: '2026-12-31' }, { id: 5, g: 'b', day: '2027-01-04' }];
  eq(W.toBuy(l, W.weekOf('2026-12-29'), '2026-12-29').map(p => p.id), [2]);
  eq(W.byLast([{ id: 'b', name: 'B' }, { id: 'a', name: 'A' }, { id: 'c', name: 'C' }], l).map(e => e.m.id), ['c', 'a', 'b']);
});
test('Antwort von ALDI lesen, auch wenn Felder fehlen', () => {
  const l = W.readAldi({ data: [{ sku: '1', name: 'Eier aus Freilandhaltung, 10er-Packung', price: { amount: 299 } }, { name: 'ohne Preis', price: null }, { sku: 2, name: 'H-Milch 1 l', sellingSize: '1 l', onSaleDate: '2026-12-14', price: { amount: 88, comparison: 88, comparisonDisplay: '0,88 €/1 l' }, categories: [{ name: 'Milch' }] }] }, '2026-12-29');
  eq(l.map(p => [p.c, p.v, p.u, p.offer]), [[299, 10, 'st', undefined], [88, 1000, 'ml', '2026-12-14']]); eq(W.readAldi(null, 'x'), []);
  eq(W.readReported({ liste: [['rewe', 'Milch', 'ja!', '1000 ml', 95, 2, '2026-12-01'], ['fremd', 'x', '', '', 1, 1, '']] }).rewe.length, 1);
});
