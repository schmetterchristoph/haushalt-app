// Prüft konto.js und firestore.rules gegen die Firebase-Emulatoren:
// firebase emulators:exec --project demo-haushalt --only auth,firestore "node firebase/konto-test.mjs"
import assert from 'node:assert/strict';
import * as K from '../app/src/main/assets/www/konto.js';
import * as Y from '../app/src/main/assets/www/sync.js';
Object.assign(K.FB, { project: process.env.GCLOUD_PROJECT, apiKey: 'demo', auth: 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', token: 'http://127.0.0.1:9099/securetoken.googleapis.com', db: 'http://127.0.0.1:8080' });
const code = c => e => { assert.equal(e.code, c, e.message); return true; };
const M = `a${Date.now()}@example.com`, PIN = '482915';
for (const p of ['12345', '123456', '654321', '111111', '121212']) assert.ok(K.pinProblem(p), p);
assert.equal(K.pinProblem(PIN), '');

assert.equal(await K.login(M, PIN), null);
const a = await K.register(M, PIN);
await assert.rejects(K.register(M, '739164'), code('besetzt'));
let ra = { x: { id: 'x', k: 'exp', u: 1, amount: 5 } };
await Y.sync(a, () => ra, m => { ra = m; });

// Zweites Handy mit eigenen Einträgen
const b = await K.login(' ' + M.toUpperCase() + ' ', PIN); assert.equal(b.key, a.key);
let rb = { y: { id: 'y', k: 'exp', u: 2, amount: 7 } };
await Y.sync(b, () => rb, m => { rb = m; }); assert.deepEqual(Object.keys(rb).sort(), ['x', 'y']);
await Y.sync(a, () => ra, m => { ra = m; }); assert.deepEqual(Object.keys(ra).sort(), ['x', 'y']);
// Beide gleichzeitig
ra = { ...ra, p: { id: 'p', k: 'exp', u: 3 } }; rb = { ...rb, q: { id: 'q', k: 'exp', u: 3 } };
await Promise.all([Y.sync(a, () => ra, m => { ra = m; }), Y.sync(b, () => rb, m => { rb = m; })]);
await Y.sync(a, () => ra, m => { ra = m; }); await Y.sync(b, () => rb, m => { rb = m; });
assert.deepEqual(Object.keys(ra).sort(), ['p', 'q', 'x', 'y']); assert.deepEqual(ra, rb);
// Großes Bild in Teilen
const big = Y.b64(new Uint8Array(2100000).map((_, i) => i * 7)); await Y.putPic(a, 'pic1', big); await Y.putPic(a, 'pic1', big); assert.equal(await Y.getPic(b, 'pic1'), big); assert.equal(await Y.getPic(b, 'nix'), null);

// Anderer Haushalt sieht nichts, auch nicht mit fremder Kontonummer
const c = await K.register('b' + M, PIN); assert.notEqual(c.key, a.key);
await assert.rejects(K.read({ ...c, konto: a.konto }, 'haushalt'), code('anmeldung'));
await assert.rejects(K.write({ ...c, konto: a.konto }, 'neu', new Uint8Array(3), null), code('anmeldung'));
await assert.rejects(K.changePin({ ...c, konto: a.konto, mail: a.mail }, '739164'));

// PIN ändern, alte gilt nicht mehr, angemeldete Handys bleiben drin
await K.changePin(b, '739164'); await assert.rejects(K.login(M, PIN), code('pin')); assert.equal((await K.login(M, '739164')).key, a.key);
await Y.sync(a, () => ra, m => { ra = m; });

// Rohzugriffe an der App vorbei
const tok = async rt => (await (await fetch(K.FB.token + '/v1/token?key=demo', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + rt })).json()).id_token;
const root = `projects/${K.FB.project}/databases/(default)/documents`, T = await tok(c.rt), kk = `${root}/konten/${a.konto}`;
const raw = async (path, body) => (await fetch(`http://127.0.0.1:8080/v1/${root}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + T }, body: body && JSON.stringify(body) })).status;
const at = f => [{ fieldPath: f, setToServerValue: 'REQUEST_TIME' }], guess = { update: { name: `${kk}/versuche/${c.uid}`, fields: { proof: { bytesValue: Y.b64(new Uint8Array(32)) } } } };
const member = { update: { name: `${kk}/mitglieder/${c.uid}`, fields: {} }, updateTransforms: at('at') };
const zahl = n => ({ update: { name: `${kk}/zaehler/z`, fields: { n: { integerValue: String(n) }, uid: { stringValue: c.uid } } }, updateTransforms: at('t') });
assert.equal(await raw(`/konten/${a.konto}`), 403, 'Tresor lesen'); assert.equal(await raw(`/konten/${a.konto}/versuche/${b.uid}`), 403, 'Versuch lesen'); assert.equal(await raw('/konten'), 403, 'Konten auflisten');
assert.equal(await raw(':commit', { writes: [guess] }), 403, 'raten ohne Zähler'); assert.equal(await raw(':commit', { writes: [member] }), 403, 'beitreten ohne PIN');
assert.equal(await raw(':commit', { writes: [zahl(0)] }), 403, 'Zähler zurücksetzen'); assert.equal(await raw(':commit', { writes: [zahl(0), guess, member] }), 403, 'alles auf einmal');
assert.equal(await raw(':commit', { writes: [zahl(1), guess] }), 200, 'ein gezählter Versuch'); assert.equal(await raw(':commit', { writes: [guess] }), 403, 'zweiter Versuch mit demselben Zähler'); assert.equal(await raw(':commit', { writes: [member] }), 403, 'falsche PIN');

// Sperre: nach fünf Fehlversuchen hilft auch die richtige PIN erst später
for (let i = 1; i < 5; i++) await assert.rejects(K.login(M, '555123'), code('pin'));
await assert.rejects(K.login(M, '555123'), code('sperre')); await assert.rejects(K.login(M, '739164'), code('sperre'));
await Y.sync(b, () => rb, m => { rb = m; });
await K.logout(b); await assert.rejects(K.read(b, 'haushalt'), code('anmeldung'));
console.log('Anmeldung: alles in Ordnung');
