import test from 'node:test'; import assert from 'node:assert/strict';
import * as W from '../app/src/main/assets/www/waren.js';
const k = W.keyOf, eq = assert.deepEqual;

test('Zahlen in der Suche sind nie eine Menge', () => {
  for (const [t, n, bare] of [['Mehl 1050', 'Mehl 1050', 'Mehl'], ['2 milch', '2 milch', 'milch'], ['500 g Hackfleisch', '500 g Hackfleisch', 'Hackfleisch'], ['  cola   1,5 l', 'Cola 1,5 l', 'Cola'], ['7 Up', '7 Up', 'Up'], ['1050', '1050', '1050'], ['4711', '4711', '4711']]) eq([W.cleanName(t), W.noNumbers(W.cleanName(t))], [n, bare], t);
  eq([W.toAmt(1.5, 'kg'), W.toAmt(2, ''), W.toAmt(1, 'Dose')], [{ v: 1500, u: 'g' }, { v: 2, u: '' }, { v: 1, u: 'Dose' }]);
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
test('Gerichte: Zutaten zusammenzählen und auf Personen umrechnen', () => {
  const Z = l => l.map(t => { const m = /^(\d+(?: (?:g|Dose))?) (.+)$/.exec(t); return m ? { name: m[2], amts: W.parseAmount(m[1]) } : { name: t, amts: [] }; }), a = { name: 'Bolognese', p: 2, z: Z(['500 g Hackfleisch', '1 Zwiebel', 'Salz']) }, b = { name: 'Chili', p: 4, z: Z(['800 g Hackfleisch', '2 Zwiebeln', '1 Dose Mais']) };
  eq(W.mergeMeals([{ meal: a, p: 4 }, { meal: b, p: 4 }]).map(z => [z.name, W.amtText(z.amts), z.from.length]), [['Hackfleisch', '1,8 kg', 2], ['Zwiebel', '4 ×', 2], ['Salz', '', 1], ['Mais', '1 Dose', 1]]);
});
test('Wochenplan: Montag zuerst, nur Offenes ab heute, lange nicht Gekochtes zuerst', () => {
  eq(W.weekOf('2026-12-29'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']); assert.equal(W.weekOf('2027-01-03')[0], '2026-12-28'); assert.equal(W.weekOf('2026-03-23', 1)[0], '2026-03-30');
  const l = [{ id: 1, g: 'a', day: '2026-12-28' }, { id: 2, g: 'a', day: '2026-12-29' }, { id: 3, g: 'b', day: '2026-12-30', buy: 1 }, { id: 4, day: '2026-12-31' }, { id: 5, g: 'b', day: '2027-01-04' }];
  eq(W.toBuy(l, W.weekOf('2026-12-29'), '2026-12-29').map(p => p.id), [2]);
  eq(W.byLast([{ id: 'b', name: 'B' }, { id: 'a', name: 'A' }, { id: 'c', name: 'C' }], l).map(e => e.m.id), ['c', 'a', 'b']);
});

test('Suche auf dem Zettel: Umlaute, Leerzeichen und Großschreibung sind egal', () => {
  for (const [n, q, ok] of [['Möhren', 'mohr', true], ['Möhren', 'MÖH', true], ['Möhren', 'moehren', true], ['Brot dinkel', 'brotd', true], ['Brot', 'brö', false], ['Milch', 'butter', false]]) eq(W.matches(n, q), ok, n + ' ' + q);
});

test('Foto zum Artikel: gleicher Name, letztes Wort, Tippfehler', () => {
  const keys = ['Müsli', 'Milch', 'Brot', 'Champignons', 'Zahnpasta', 'Rote Bete', 'Eier', 'Eis', 'Reis'].map(k);
  for (const [n, want] of [['Milch', 'Milch'], ['Schokodinkelmüsli', 'Müsli'], ['Brot dinkel', 'Brot'], ['Champions', 'Champignons'], ['Zahnpasta, perlweiß', 'Zahnpasta'], ['rote bete 500 g', 'Rote Bete'], ['Basmatireis', 'Reis'], ['Reis', 'Reis'], ['Schrauben', '']]) eq(W.pictureKey(n, keys), want && k(want), n);
});

test('Artikel mit eigenem Foto werden zuerst vorgeschlagen', () => {
  const w = [{ key: k('Zahnpasta, perlweiß'), name: 'Zahnpasta, perlweiß', b: [] }, { key: k('Honig vom Imker Hof'), name: 'Honig vom Imker Hof', b: [] }], f = w.map(x => ({ ...x, foto: true }));
  eq(W.suggestOne('zahnp', w), 'Zahnpasta'); eq(W.suggestOne('zahnp', f), 'Zahnpasta, perlweiß'); eq(W.suggestOne('hon', f), 'Honig vom Imker Hof'); eq(W.suggestOne('honig', f), 'Honig vom Imker Hof'); eq(W.suggestOne('honig', [{ key: k('Waldhonig'), name: 'Waldhonig', b: [], foto: true }]), 'Waldhonig'); eq(W.suggestOne('milch', [{ key: k('Milchreis'), name: 'Milchreis', b: [], foto: true }]), 'Milch');
});
