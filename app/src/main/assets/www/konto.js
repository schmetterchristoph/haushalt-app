// Anmeldung mit Mail und PIN. Die Daten liegen verschlüsselt bei Google Firebase (Firestore, ohne eigenen Server).
// Der Datenschlüssel ist mit der PIN verpackt; Fehlversuche begrenzt firebase/firestore.rules.
import { SyncError, b64, unb64, seal, unseal, newKey } from './sync.js';

// Beide Werte sind öffentlich, sie weisen nur den Weg zum Projekt. Den Zugang regelt firestore.rules.
export const FB = { project: 'haushalt-d8ee0', apiKey: 'AIzaSyBmRDqGSXa9_ATLo0WxtdDAgTd2dPtFu04', auth: 'https://identitytoolkit.googleapis.com', token: 'https://securetoken.googleapis.com', db: 'https://firestore.googleapis.com' };

const te = new TextEncoder(), PART = 900000;
const root = () => `projects/${FB.project}/databases/(default)/documents`;
export const cleanMail = m => String(m || '').trim().toLowerCase();
export const mailOk = m => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanMail(m));
export function pinProblem(p) {
  if (!/^\d{6}$/.test(p)) return 'Die PIN braucht genau 6 Ziffern.';
  const d = [...p].map(Number), step = d[1] - d[0];
  if (new Set(d).size < 3 || (Math.abs(step) === 1 && d.every((x, i) => !i || x - d[i - 1] === step))) return 'Diese PIN ist zu leicht zu erraten. Bitte wähl eine andere.';
  return '';
}
export async function derive(mail, pin) {
  const m = cleanMail(mail), base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const u = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('haushalt-konto:' + m), iterations: 600000 }, base, 512));
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('haushalt-mail:' + m)))].map(x => x.toString(16).padStart(2, '0')).join('');
  return { id, proof: b64(u.subarray(0, 32)), wrap: b64(u.subarray(32)) };
}

async function http(url, opt) {
  try { return await fetch(url, { cache: 'no-store', ...opt }); }
  catch { throw new SyncError('netz', 'Keine Verbindung. Der Abgleich läuft später automatisch.'); }
}
const bad = r => new SyncError(r.status === 429 ? 'voll' : 'http', r.status === 429 ? 'Der Speicher macht gerade Pause. Bitte versuch es später noch einmal.' : 'Der Speicher antwortet mit Fehler ' + r.status + '.');

const tokens = new Map(); // refreshToken -> { t, bis }
async function signUp() {
  const r = await http(`${FB.auth}/v1/accounts:signUp?key=${FB.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
  if (!r.ok) throw bad(r);
  const j = await r.json(); tokens.set(j.refreshToken, { t: j.idToken, bis: Date.now() + (j.expiresIn - 120) * 1000 });
  return { rt: j.refreshToken, uid: j.localId };
}
async function idToken(rt) {
  const c = tokens.get(rt); if (c && c.bis > Date.now()) return c.t;
  const r = await http(`${FB.token}/v1/token?key=${FB.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) });
  if (r.status === 400) throw new SyncError('anmeldung', 'Bitte melde dich neu an.');
  if (!r.ok) throw bad(r);
  const j = await r.json(); tokens.set(rt, { t: j.id_token, bis: Date.now() + (j.expires_in - 120) * 1000 }); return j.id_token;
}
const call = async (rt, path, body) => http(`${FB.db}/v1/${root()}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + await idToken(rt), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
const commit = (rt, writes) => call(rt, ':commit', { writes });
async function get(rt, path) {
  const r = await call(rt, path); if (r.status === 404) return null;
  if (r.status === 403 || r.status === 401) throw new SyncError('anmeldung', 'Bitte melde dich neu an.');
  if (!r.ok) throw bad(r); return r.json();
}
const bytes = s => ({ bytesValue: s }), now = f => [{ fieldPath: f, setToServerValue: 'REQUEST_TIME' }];
const put = (path, fields, more = {}) => ({ update: { name: root() + path, fields }, ...more });
const NEU = { currentDocument: { exists: false } };
const count = (k, n, uid, more = {}) => put(k + '/zaehler/z', { n: { integerValue: String(n) }, uid: { stringValue: uid } }, { updateTransforms: now('t'), ...more });

// Liefert die Verbindung, oder null, wenn es zu dieser Mail noch kein Konto gibt.
export async function login(mail, pin) {
  const d = await derive(mail, pin), k = '/konten/' + d.id, me = await signUp();
  const z = await get(me.rt, k + '/zaehler/z'); if (!z) return null;
  const n = +z.fields.n.integerValue;
  const r = await commit(me.rt, [count(k, n + 1, me.uid, { currentDocument: { updateTime: z.updateTime } }), put(k + '/versuche/' + me.uid, { proof: bytes(d.proof) })]);
  if (r.status === 403) throw new SyncError('sperre', 'Zu viele falsche Versuche. Bitte warte eine Stunde.');
  if (r.status === 400 || r.status === 409) throw new SyncError('http', 'Gerade meldet sich noch ein Handy an. Bitte versuch es gleich noch einmal.');
  if (!r.ok) throw bad(r);
  const m = await commit(me.rt, [put(k + '/mitglieder/' + me.uid, {}, { updateTransforms: now('at'), ...NEU })]);
  if (m.status === 403) throw new SyncError('pin', n >= 4 ? 'Die PIN stimmt nicht. Der nächste Versuch geht in einer Stunde.' : 'Die PIN stimmt nicht.');
  if (!m.ok) throw bad(m);
  await commit(me.rt, [count(k, 0, me.uid)]);
  const key = b64(await unseal(unb64((await get(me.rt, k)).fields.vault.bytesValue), d.wrap));
  return { konto: d.id, mail: cleanMail(mail), rt: me.rt, uid: me.uid, key };
}
export async function register(mail, pin) {
  const d = await derive(mail, pin), k = '/konten/' + d.id, me = await signUp(), key = newKey();
  const r = await commit(me.rt, [put(k, { proof: bytes(d.proof), vault: bytes(b64(await seal(unb64(key), d.wrap))) }, NEU), count(k, 0, me.uid, NEU), put(k + '/mitglieder/' + me.uid, {}, { updateTransforms: now('at'), ...NEU })]);
  if (r.status === 409 || r.status === 403) throw new SyncError('besetzt', 'Zu dieser Mail gibt es schon ein Konto. Bitte melde dich an.');
  if (!r.ok) throw bad(r);
  return { konto: d.id, mail: cleanMail(mail), rt: me.rt, uid: me.uid, key };
}
// Geht auf jedem angemeldeten Handy, auch wenn die alte PIN vergessen ist.
export async function changePin(cfg, pin) {
  const d = await derive(cfg.mail, pin);
  const r = await commit(cfg.rt, [put('/konten/' + cfg.konto, { proof: bytes(d.proof), vault: bytes(b64(await seal(unb64(cfg.key), d.wrap))) }, { currentDocument: { exists: true } })]);
  if (!r.ok) throw bad(r);
}
export async function logout(cfg) { await commit(cfg.rt, [{ delete: `${root()}/konten/${cfg.konto}/mitglieder/${cfg.uid}` }]); }

// ---------- Ablage: ein Dokument fasst höchstens 1 MB, Größeres liegt in Teilen ----------
const doc = (cfg, name) => `/konten/${cfg.konto}/daten/${name}`;
export async function read(cfg, name) {
  const h = await get(cfg.rt, doc(cfg, name)); if (!h) return null;
  const n = +(h.fields.n?.integerValue || 1), out = [unb64(h.fields.b.bytesValue)];
  for (let i = 1; i < n; i++) { const p = await get(cfg.rt, doc(cfg, `${name}.${i}`)); if (!p) return null; out.push(unb64(p.fields.b.bytesValue)); }
  return { rev: h.updateTime, data: new Uint8Array(await new Blob(out).arrayBuffer()) };
}
// rev: erwarteter Stand, null für neu. false heißt, ein anderes Handy war schneller.
export async function write(cfg, name, u8, rev) {
  const n = Math.max(1, Math.ceil(u8.length / PART)), part = i => bytes(b64(u8.subarray(i * PART, (i + 1) * PART)));
  if (n > 10) throw new SyncError('gross', 'Die Daten sind zu groß für den gemeinsamen Speicher.');
  const w = [put(doc(cfg, name), { b: part(0), n: { integerValue: String(n) } }, { currentDocument: rev ? { updateTime: rev } : { exists: false } })];
  for (let i = 1; i < n; i++) w.push(put(doc(cfg, `${name}.${i}`), { b: part(i) }));
  const r = await commit(cfg.rt, w); if (r.ok) return true;
  if (r.status === 409 || r.status === 400) return false;
  if (r.status === 403) throw new SyncError('anmeldung', 'Bitte melde dich neu an.');
  throw bad(r);
}
