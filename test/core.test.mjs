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
