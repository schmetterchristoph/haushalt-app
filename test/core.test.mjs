import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../app/src/main/assets/www/core.js';
import * as B from '../app/src/main/assets/www/bank.js'; import crypto from 'node:crypto';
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
  assert.equal(t.fixY, 52000 + 12000 + 60000); assert.equal(t.varM, 4000 + 10000); assert.equal(t.inY, 2400000); assert.equal(t.onceY, 12000); assert.equal(t.totalY, t.fixY + 168000);
  const o = C.totals(r, '2026-03-15', { off: new Set(['kinder', 'lebensmittel']) });
  assert.equal(o.fixY, 12000 + 60000); assert.equal(o.varM, 10000); assert.equal(o.totalY, 72000 + 120000); assert.equal(o.inY, t.inY); assert.deepEqual(o.cats, t.cats);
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

test('Gleiche Einkäufe am selben Tag: zählen einzeln, doppelte Auszüge nicht', () => {
  const b = (date, name, amount) => ({ date, name, amount, purpose: 'Karte' }), N = C.newTransactions;
  const bread = b('2026-12-01', 'Bäcker Muster', -250), a = [b('2026-11-28', 'REWE', -3000), b('2026-11-30', 'ARAL', -5000), bread];
  const one = N(a, [], 'i1').list;
  // zweiter Einkauf kam nach dem ersten Auszug dazu
  const later = N([...a, bread, b('2026-12-03', 'REWE', -1000)], one, 'i2');
  assert.deepEqual([later.list.length, later.dup, later.unsure.length], [2, 3, 0]);
  const all = [...one, ...later.list]; assert.equal(new Set(all.map(t => t.id)).size, 5);
  // derselbe Auszug noch einmal, und beide zusammen
  for (const f of [a, [...a, bread, b('2026-12-03', 'REWE', -1000)]]) { const r = N(f, all, 'i3'); assert.deepEqual([r.list.length, r.dup, r.unsure.length], [0, f.length, 0]); }
  // zweiter Auszug brachte nur eine Buchung und wird noch einmal gelesen
  const x2 = N([...a, bread], one, 'i7'), re = N([...a, bread], [...one, ...x2.list], 'i8'); assert.deepEqual([x2.list.length, re.list.length, re.dup, re.unsure.length], [1, 0, 4, 0]);
  // anderes Konto im selben Zeitraum: nachfragen
  const other = [b('2026-11-28', 'dm', -900), b('2026-11-29', 'LIDL', -2100), bread, b('2026-12-02', 'H&M', -4000)], r = N(other, one, 'i4');
  assert.deepEqual([r.list.length, r.dup, r.unsure.map(t => t.key)], [3, 0, ['baecker muster']]);
  assert.ok(!all.some(t => t.id === r.unsure[0].id && one.includes(t)));
  // danach derselbe Auszug des anderen Kontos: nichts doppelt, keine Frage
  const again = N(other, [...one, ...r.list, ...r.unsure], 'i5'); assert.deepEqual([again.list.length, again.dup, again.unsure.length], [0, 4, 0]);
  // Auszüge berühren sich nur mit einer einzigen Buchung
  assert.equal(N([bread, b('2026-12-05', 'REWE', -700)], one, 'i6').unsure.length, 1);
});
test('Einnahmen mit Datum: Konto, von Hand und regelmäßig, nichts doppelt', () => {
  const recs = [{ ...T('g1', 'firma', 280000, 'einnahmen'), date: '2026-01-30' }, { ...T('g2', 'firma', 281000, 'einnahmen'), date: '2026-02-27' }, { ...T('u', 'sparkonto', 9900, 'umbuchung'), date: '2026-02-01' }, { ...T('x', 'markt', -500, 'einkauf'), date: '2026-02-01' },
    { id: 'f1', k: 'fix', dir: 'in', key: 'firma', amount: 281000, interval: 1, last: '2026-02-27' }, { id: 'f2', k: 'fix', dir: 'in', amount: 25500, interval: 1, last: '2026-01-31' },
    { ...T('k', 'familienkasse', 25500, 'einnahmen'), date: '2026-02-27' }, { id: 'f3', k: 'fix', dir: 'in', amount: 100, interval: 1, last: null }, { id: 'e', k: 'exp', dir: 'in', amount: 4000, date: '2026-03-02' }];
  assert.deepEqual(C.received(recs, '2026-03-31').map(e => [e.date, e.id, !!e.plan]), [['2026-03-31', 'f2', true], ['2026-03-27', 'f1', true], ['2026-03-02', 'e', false], ['2026-02-27', 'g2', false], ['2026-02-27', 'k', false], ['2026-01-31', 'f2', true], ['2026-01-30', 'g1', false]]);
});
test('Ein Monat: echte Beträge, Einmaliges getrennt, nichts doppelt', () => {
  const recs = [{ ...T('g', 'firma', 280000, 'einnahmen'), date: '2026-02-27' }, { ...T('b', 'verkauf', 240000, 'einnahmen'), date: '2026-02-10' }, { ...T('m', 'vermieter', -98000, 'wohnen'), date: '2026-02-03' },
    { ...T('s', 'depot', -10000, 'umbuchung'), date: '2026-02-05' }, { ...T('v', 'sparkonto', -50000, 'umbuchung'), date: '2026-02-05' }, { ...T('r', 'rewe', -5000, 'lebensmittel'), date: '2026-02-06' }, { ...T('h', 'huk', -60000, 'versicherung'), date: '2026-01-02' },
    { id: 'f1', k: 'fix', dir: 'in', key: 'firma', amount: 280000, interval: 1, last: '2026-02-27', cat: 'einnahmen' }, { id: 'f2', k: 'fix', dir: 'out', key: 'vermieter', amount: 98000, interval: 1, last: '2026-02-03', cat: 'wohnen' },
    { id: 'f3', k: 'fix', dir: 'out', key: 'depot', amount: 10000, interval: 1, last: '2026-02-05', cat: 'umbuchung' }, { id: 'f4', k: 'fix', dir: 'out', key: 'huk', amount: 60000, interval: 12, last: '2026-01-02', cat: 'versicherung' },
    { id: 'f5', k: 'fix', dir: 'out', amount: 700, interval: 1, last: null, cat: 'abo' }];
  const m = (mo, o) => C.monthly(recs, '2026-03-15', mo, o), feb = m('2026-02');
  assert.deepEqual([feb.in, feb.once, feb.out, feb.first, feb.bank, feb.nodate], [520000, 240000, 113000, '2026-01', '2026-02-27', 1]);
  assert.deepEqual([m('2026-01').out, m('2026-03').in, m('2026-03').out], [60000, 0, 108000]);
  assert.equal(m('2026-02', { off: new Set(['wohnen']) }).out, 15000);
  const t = C.totals(recs, '2026-03-15'); assert.deepEqual([t.inM, t.onceY], [280000, 240000]);
});

test('Aufgaben: gleichzeitige Änderungen an verschiedenen Feldern bleiben beide erhalten', () => {
  const t = { id: 't1', k: 'todo', u: 10, title: 'Rasen', p: 0, q: 0, text: '', prio: 5, f: {} };
  const a = { ...C.editTodo(t, { p: 60, q: 60 }, 20), u: 20 }, b = { ...C.editTodo(t, { text: 'Benzin holen' }, 30), u: 30 };
  const m = C.merge({ t1: a }, { t1: b }).t1; assert.deepEqual([m.p, m.text], [60, 'Benzin holen']);
  assert.deepEqual(m, C.merge({ t1: b }, { t1: a }).t1);
  assert.equal(C.sameRecords({ t1: m }, { t1: b }), false, 'muss hochgeladen werden');
  assert.deepEqual(C.merge({ t1: a }, { t1: m }).t1, m); assert.deepEqual(C.merge({ t1: m }, { t1: b }).t1, m);
  assert.equal(C.merge({ t1: m }, { t1: { id: 't1', k: 'todo', d: 1, u: 99 } }).t1.d, 1);
});
test('Aufgaben: Reihenfolge und Wunschdatum', () => {
  const l = [{ id: 'a', prio: 5, at: 1 }, { id: 'b', prio: 1, at: 2, p: 100 }, { id: 'c', prio: 5, due: '2026-05-01', at: 3 }], ids = by => C.sortTodos(l, by).map(t => t.id).join('');
  assert.deepEqual([ids('prio'), ids('due'), ids('neu')], ['bca', 'cba', 'cba']);
  assert.equal(C.dueText('2026-03-30', '2026-03-28').late, false); assert.equal(C.dueText('2026-03-29', '2026-03-28').text, 'Morgen'); assert.deepEqual(C.dueText('2026-03-25', '2026-03-28'), { text: 'Seit 3 Tagen fällig', late: true });
});
test('Erinnerung: 9 Uhr am Wunschdatum, Tag vorher, aus, erledigt', () => {
  const at = t => { const r = C.remindAt(t); return r && new Date(r).toString().slice(4, 21); };
  assert.equal(at({ due: '2026-03-01' }), 'Mar 01 2026 09:00'); assert.equal(at({ due: '2026-03-01', rem: '18:30', remd: 1 }), 'Feb 28 2026 18:30');
  assert.equal(at({ due: '2026-03-01', rem: '' }), null); assert.equal(at({ due: '2026-03-01', p: 100 }), null); assert.equal(at({ due: '' }), null);
});
test('Unterpunkte ziehen den Fortschritt mit', () => {
  assert.deepEqual([C.subProgress(0, 1, 3, true), C.subProgress(80, 1, 3, true), C.subProgress(60, 3, 3, true), C.subProgress(90, 1, 3, false), C.subProgress(10, 2, 3, false)], [30, 80, 90, 30, 10]);
});
test('Sicherung mit Bildern, alte Sicherung, abgeschnittene und fremde Datei', async () => {
  const read = async (s, n = 7) => { const b = new TextEncoder().encode(s), o = { pics: {} }; await C.readBackup(new ReadableStream({ start(c) { for (let i = 0; i < b.length; i += n) c.enqueue(b.subarray(i, i + n)); c.close(); } }), r => { o.recs = r; }, (i, d) => { o.pics[i] = d; }); return o; };
  const recs = { a: { id: 'a', name: 'Müll „ä"\n{' } }, neu = JSON.stringify({ haushalt: 1, recs }).slice(0, -1) + ',"pics":{\n"p1":"QUJD",\n"p2":"REVG=="\n}}';
  assert.deepEqual(JSON.parse(neu).pics, { p1: 'QUJD', p2: 'REVG==' }); assert.deepEqual(await read(neu), { recs, pics: { p1: 'QUJD', p2: 'REVG==' } });
  assert.deepEqual(await read(JSON.stringify({ haushalt: 1, recs })), { recs, pics: {} }); assert.deepEqual(await read(JSON.stringify({ haushalt: 1, recs }).slice(0, -1) + ',"pics":{\n}}'), { recs, pics: {} });
  await assert.rejects(read(neu.slice(0, -12)), e => e.teil); await assert.rejects(read('{"x":1}'), e => !e.teil); await assert.rejects(read(''));
});
test('Bank: Umsätze lesen, Seiten holen, Token, Fehler', async () => {
  const x = (o, a = '12.30') => ({ status: 'BOOK', transaction_amount: { currency: 'EUR', amount: a }, credit_debit_indicator: 'DBIT', booking_date: '2026-12-01', creditor: { name: 'REWE' }, remittance_information: ['Kauf', '1'], ...o });
  const l = B.toTx([x({}), x({ status: 'PDNG' }), x({ credit_debit_indicator: 'CRDT', debtor: { name: 'Arbeitgeber' } }, '2000.10'), x({ creditor: null, creditor_account: { iban: 'DE1' } }), x({ transaction_amount: { currency: 'USD', amount: '1' } })], ['DE1']);
  assert.deepEqual(l.map(t => [t.date, t.amount, t.name, t.purpose, t.own]), [['2026-12-01', -1230, 'REWE', 'Kauf 1', false], ['2026-12-01', 200010, 'Arbeitgeber', 'Kauf 1', false], ['2026-12-01', -1230, 'Kauf 1', 'Kauf 1', true]]);
  assert.equal(C.newTransactions(l, [], 'b').list[2].cat, 'umbuchung');
  // leere Seite mit Fortsetzung, danach nur die letzten Tage
  const seen = [], call = async (m, p) => { seen.push(p.split('?')[1]); return seen.length === 1 ? { transactions: [], continuation_key: 'a b' } : { transactions: [x({})], continuation_key: null }; };
  assert.equal((await B.fetchTx(call, 'u', null, '2026-12-29')).length, 1); await B.fetchTx(call, 'u', '2026-12-20', '2026-12-29');
  assert.deepEqual(seen, ['strategy=longest&date_from=2025-12-29', 'strategy=longest&date_from=2025-12-29&continuation_key=a%20b', 'date_from=2026-12-10']);
  // ein Jahr abgelehnt: kürzer versuchen; Netzfehler nicht
  let n = 0; await B.fetchTx(async () => { if (!n++) throw new B.BankError('WRONG_TRANSACTIONS_PERIOD', ''); return { transactions: [] }; }, 'u', null, '2026-12-29'); assert.equal(n, 2);
  await assert.rejects(B.fetchTx(async () => { throw new B.BankError('netz', ''); }, 'u', null, '2026-12-29'), e => e.code === 'netz');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), key = await B.readPem(privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const [h, p, s] = (await B.makeToken('app-1', key, 1e12)).split('.'); assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + p), publicKey, Buffer.from(s, 'base64url')));
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { typ: 'JWT', alg: 'RS256', kid: 'app-1' }); assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'api.enablebanking.com');
  await assert.rejects(B.readPem('x'), e => e.code === 'schluessel'); assert.equal(B.appId('AAAAAAAA-bbbb-cccc-dddd-eeeeeeeeeeee (1).pem'), 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  const err = (status, o) => B.client(async () => ({ status, text: JSON.stringify(o) }), 'a', key)('GET', '/x').catch(e => e.code);
  assert.deepEqual([await err(401, { error: 'EXPIRED_SESSION' }), await err(403, { code: 403 }), await err(429, {}), await err(0, {})], ['abgelaufen', 'zugang', 'HTTP429', 'netz']);
});
test('Bank: wiederholter Abruf zählt nichts doppelt und holt Gelöschtes nicht zurück', () => {
  const b = (date, name, amount) => ({ date, name, amount, purpose: 'Karte' }), N = C.newTransactions, brot = b('2026-12-01', 'Bäcker Muster', -250);
  const one = N([brot], [], 'ib1', { same: true }).list;
  assert.deepEqual([N([brot], one, 'ib1', { same: true }).dup, N([brot, brot], one, 'ib1', { same: true }).list.length], [1, 1]);
  const gone = new Set([one[0].id]);
  assert.deepEqual([N([brot], [], 'ib1', { same: true, gone }).list.length, N([brot, brot], [], 'ib1', { same: true, gone }).list.length, N([brot], [], 'ib1', { same: true }).list.length], [0, 1, 1]);
});
