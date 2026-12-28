import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../app/src/main/assets/www/core.js';
import { bookings, layouts, csv } from './fixtures.mjs';
import * as pdfjs from '../tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import { pdfWords } from '../app/src/main/assets/www/pdf.js';
const Q = [[2026, 1], [2026, 2], [2026, 3]], bs = bookings(Q);
const want = bs.map(b => [b[0].slice().reverse().join('-'), b[4]]);
const recsOf = parsed => C.newTransactions(parsed, [], 'i1').list;

test('Beträge und Daten', () => {
  for (const [s, v] of [['1.234,56', 123456], ['-12,99', -1299], ['12,99-', -1299], ['45,00 S', -4500], ['1,234.56', 123456], ['-9.5', -950], ['1.000', 100000], ['−3,00 €', -300], ['x', null], ['', null]]) assert.equal(C.parseAmount(s), v, s);
  assert.equal(C.parseDate('31.02.2026'), null); assert.equal(C.parseDate('05.03.26'), '2026-03-05');
  assert.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(C.addMonths('2026-01-15', -12), '2025-01-15');
});
for (const k of Object.keys(csv)) test('CSV ' + k, () => {
  const { tx } = C.parseCsv(C.decodeText(csv[k](bs)));
  assert.deepEqual(tx.map(t => [t.date, t.amount]), want); check(recsOf(tx));
});
for (const k of Object.keys(layouts)) test('PDF ' + k, async () => {
  const r = C.parsePdfWords(await pdfWords(await layouts[k](bs), pdfjs, '')); 
  assert.deepEqual(r.tx.map(t => [t.date, t.amount]), want); if (k !== 'cols') assert.equal(r.check, true); check(recsOf(r.tx));
});
function check(recs) {
  const f = C.detect(recs), by = f.map(x => `${x.key}|${x.interval}|${x.amount}|${x.dir}`).sort();
  assert.deepEqual(by, ['huk coburg|12|61240|out', 'hausverwaltung sommer|1|98000|out', 'muster metallbau|1|284512|in', 'spotify ab|1|1799|out', 'stadtwerke musterstadt|1|8900|out',
    'telekom|1|4495|out', 'vodafone|1|1999|out', 'vodafone|1|999|out', 'rundfunk ard|3|5508|out'].sort());
}
test('PDF und CSV derselben Zeit ergeben keine Dubletten', async () => {
  const a = recsOf(C.parseCsv(C.decodeText(csv.ing(bs))).tx);
  const p = C.parsePdfWords(await pdfWords(await layouts.sh(bs), pdfjs, '')).tx;
  const r = C.newTransactions(p, a, 'i2'); assert.equal(r.list.length, 0); assert.equal(r.dup, bs.length);
});
test('Ein einzelner Monat liefert Vorschläge zum Prüfen', () => {
  const f = C.detect(recsOf(C.parseCsv(C.decodeText(csv.ing(bookings([[2026, 2]])))).tx));
  assert.ok(f.some(x => x.key === 'huk coburg' && x.interval === 12)); assert.ok(f.some(x => x.key === 'hausverwaltung sommer' && x.interval === 1)); assert.ok(!f.some(x => /rewe|aral/.test(x.key)));
});
test('Summen, Wochen, keine Doppelzählung', () => {
  const r = [
    { k: 'fix', dir: 'out', amount: 1000, interval: 'w', cat: 'kinder' }, { k: 'fix', dir: 'out', amount: 12000, interval: 12, cat: 'steuern', last: '2026-02-10' },
    { k: 'fix', dir: 'out', amount: 5000, interval: 1, cat: 'energie', key: 'strom' }, { k: 'fix', dir: 'in', amount: 200000, interval: 1, cat: 'einnahmen' },
    { k: 'exp', dir: 'out', amount: 4000, date: '2026-02-03', cat: 'lebensmittel' }, { k: 'exp', dir: 'in', amount: 12000, date: '2026-02-03', cat: 'einnahmen' },
    { k: 'tx', amount: -4000, date: '2026-02-04', cat: 'lebensmittel', key: 'rewe' }, { k: 'tx', amount: -5000, date: '2026-02-04', cat: 'energie', key: 'strom' },
    { k: 'exp', dir: 'out', amount: 120000, date: '2026-02-20', cat: 'einkauf' },
  ];
  const t = C.totals(r, '2026-03-15');
  assert.equal(t.fixY, 52000 + 12000 + 60000); assert.equal(t.varM, 4000 + 10000); assert.equal(t.inY, 2412000); assert.equal(t.totalY, t.fixY + 168000);
  assert.equal(C.forecast(r, '2026-03-15').find(m => m.month === '2027-02').extra, 12000);
  assert.equal(C.nextDue({ last: '2026-03-02', interval: 'w' }, '2026-03-15'), '2026-03-16');
});
test('Bekannte Fixkosten werden erkannt, Preisänderung gemeldet', () => {
  const f = [{ key: 'netflix', dir: 'out', amount: 1399, interval: 1, last: '2026-03-01', name: 'Netflix' }, { key: 'x y', dir: 'out', amount: 90000, interval: 1, last: '2026-03-01' }];
  const m = C.matchSuggestions(f, [{ id: 'a', key: 'netflix', dir: 'out', amount: 1299, interval: 1, last: '2026-02-01' }, { id: 'b', dir: 'out', amount: 90000, interval: 1 }], []);
  assert.equal(m.neu.length, 0); assert.equal(m.changed.filter(c => !c.quiet).length, 1); assert.equal(m.changed.filter(c => c.quiet)[0].fix.id, 'b');
});
test('Zusammenführen ist reihenfolgeunabhängig', () => {
  const a = { x: { id: 'x', u: 2, v: 1 }, y: { id: 'y', u: 1 } }, b = { x: { id: 'x', u: 2, v: 2 }, y: { id: 'y', u: 3, d: 1 }, z: { id: 'z', u: 1 } };
  assert.deepEqual(C.merge(a, b), C.merge(b, a)); assert.equal(C.merge(a, b).y.d, 1);
});

const T = (id, key, amount, cat, x = {}) => ({ id, k: 'tx', date: '2026-03-01', key, name: key, purpose: '', amount, cat, ...x });
const apply = (recs, ups) => { const m = new Map(recs.map(r => [r.id, r])); for (const u of ups) m.set(u.id, u); return [...m.values()]; };
test('Korrektur gilt für den Händler, für Fixkosten und für neue Buchungen', () => {
  let recs = [T('a', 'hof meier', -1200, 'sonstiges'), T('b', 'hof meier', -900, 'sonstiges'), T('c', 'hof meier', 500, 'einnahmen'), T('d', 'andere firma', -100, 'sonstiges'),
    { id: 'f', k: 'fix', dir: 'out', key: 'hof meier', name: 'Hof', cat: 'sonstiges', amount: 1200, interval: 1 }];
  const { ups, others } = C.correct(recs, recs[0], { name: 'Hofladen', cat: 'lebensmittel', all: true });
  recs = apply(recs, ups); const g = id => recs.find(r => r.id === id);
  assert.equal(others, 1); assert.deepEqual([g('b').cat, g('b').name, g('f').cat, g('c').cat, g('d').cat], ['lebensmittel', 'Hofladen', 'lebensmittel', 'einnahmen', 'sonstiges']);
  const rules = recs.filter(r => /^rule/.test(r.k)); assert.equal(rules.length, 1);
  const n = C.applyRules(T('n', 'hof meier', -700, 'sonstiges'), rules); assert.deepEqual([n.cat, n.name], ['lebensmittel', 'Hofladen']);
  assert.equal(C.applyRules(T('n', 'hof meier', 700, 'einnahmen'), rules).cat, 'einnahmen');
  assert.deepEqual(C.forget(recs, rules[0]).map(r => [r.id, r.cat]), [['a', 'sonstiges'], ['b', 'sonstiges']]);
});
test('Nur diese Buchung ändern lernt nichts, Umbuchung bei Eingängen schon', () => {
  const recs = [T('a', 'amazon', -1200, 'einkauf'), T('b', 'amazon', -900, 'einkauf'), T('c', 'max muster', 5000, 'einnahmen')];
  assert.deepEqual(C.correct(recs, recs[0], { name: 'amazon', cat: 'kinder', all: false }).ups.map(r => r.id), ['a']);
  assert.equal(C.correct(recs, recs[0], { name: 'amazon', cat: 'einkauf', all: true }).ups.length, 1);
  const r = C.correct(recs, recs[2], { name: 'max muster', cat: 'umbuchung', all: true }).ups.find(u => u.k === 'rulein');
  assert.equal(C.applyRules(T('n', 'max muster', 100, 'einnahmen'), [r]).cat, 'umbuchung'); assert.equal(C.applyRules(T('n', 'max muster', -100, 'sonstiges'), [r]).cat, 'sonstiges');
});
test('Ähnliche Händler erst ab zwei einigen Regeln, eingebaute Zuordnung bleibt', () => {
  const R = (key, cat) => ({ k: 'rule', key, cat }), two = [R('gaertnerei a', 'einkauf'), R('gaertnerei b', 'einkauf')];
  const t = T('n', 'gaertnerei c', -100, 'sonstiges');
  assert.equal(C.applyRules(t, two).cat, 'einkauf'); assert.equal(C.applyRules(t, two.slice(1)).cat, 'sonstiges');
  assert.equal(C.applyRules(t, [...two, R('gaertnerei d', 'kinder')]).cat, 'sonstiges'); assert.equal(C.applyRules({ ...t, cat: 'auto' }, two).cat, 'auto');
});
test('Fixkosten-Kategorie wird gelernt, außer bei mehreren Verträgen mit anderer Kategorie', () => {
  const f = { id: 'f', k: 'fix', dir: 'out', key: 'vodafone', cat: 'internet' }, g = { ...f, id: 'g' }, t = T('t', 'vodafone', -999, 'internet');
  assert.deepEqual(C.correctFix([f, t], f, 'abos').map(r => [r.k, r.cat]), [['rule', 'abos'], ['tx', 'abos']]);
  assert.deepEqual(C.correctFix([f, g, t], f, 'abos'), []);
});
test('Einnahmen mit Datum: Konto, von Hand und regelmäßig, nichts doppelt', () => {
  const recs = [{ ...T('g1', 'firma', 280000, 'einnahmen'), date: '2026-01-30' }, { ...T('g2', 'firma', 281000, 'einnahmen'), date: '2026-02-27' }, { ...T('u', 'sparkonto', 9900, 'umbuchung'), date: '2026-02-01' }, { ...T('x', 'markt', -500, 'einkauf'), date: '2026-02-01' },
    { id: 'f1', k: 'fix', dir: 'in', key: 'firma', amount: 281000, interval: 1, last: '2026-02-27' }, { id: 'f2', k: 'fix', dir: 'in', amount: 25500, interval: 1, last: '2026-01-31' },
    { ...T('k', 'familienkasse', 25500, 'einnahmen'), date: '2026-02-27' }, { id: 'f3', k: 'fix', dir: 'in', amount: 100, interval: 1, last: null }, { id: 'e', k: 'exp', dir: 'in', amount: 4000, date: '2026-03-02' }];
  assert.deepEqual(C.received(recs, '2026-03-31').map(e => [e.date, e.id, !!e.plan]), [['2026-03-31', 'f2', true], ['2026-03-02', 'e', false], ['2026-02-27', 'g2', false], ['2026-02-27', 'k', false], ['2026-01-31', 'f2', true], ['2026-01-30', 'g1', false]]);
});
