// Gemeinsame Daten: eine verschlüsselte Datei in einem privaten GitHub-Repository.
// GitHub sieht nur Chiffretext; der Schlüssel steckt ausschließlich im Kopplungscode.
import { merge, sameRecords } from './core.js';

const API = 'https://api.github.com', FILE = 'haushalt.bin';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
const importKey = k => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
async function seal(plain, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), plain));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
}
async function unseal(u8, key) {
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, await importKey(key), u8.subarray(12))); }
  catch { throw new SyncError('schluessel', 'Die gemeinsamen Daten gehören zu einem anderen Kopplungscode.'); }
}
export const encrypt = async (obj, key) => seal(await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip')), key);
export const decrypt = async (u8, key) => JSON.parse(new TextDecoder().decode(await pipe(await unseal(u8, key), new DecompressionStream('gzip'))));

export class SyncError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export function makeCode(c) { return 'HH1.' + b64(new TextEncoder().encode(JSON.stringify([c.repo, c.token, c.key]))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function readCode(s) {
  const m = /HH1\.([\w-]+)/.exec(s || ''); if (!m) return null;
  try { const [repo, token, key] = JSON.parse(new TextDecoder().decode(unb64(m[1]))); return repo && token && unb64(key).length === 32 ? { repo, token, key } : null; } catch { return null; }
}

async function gh(cfg, path, opt = {}) {
  let r;
  try {
    r = await fetch(API + '/repos/' + cfg.repo + path, { cache: 'no-store', ...opt, headers: { Accept: opt.accept || 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch { throw new SyncError('netz', 'Keine Verbindung. Der Abgleich läuft später automatisch.'); }
  if (r.status === 401) throw new SyncError('token', 'Der GitHub-Schlüssel ist ungültig oder abgelaufen.');
  if (r.status === 403 || r.status === 429) throw new SyncError('recht', 'GitHub verweigert den Zugriff. Braucht der Schlüssel „Contents: Read and write“?');
  return r;
}

export async function testAccess(cfg) {
  const r = await gh(cfg, '');
  if (r.status === 404) throw new SyncError('repo', 'Der Schlüssel hat keinen Zugriff auf ' + cfg.repo + '.');
  if (!r.ok) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + r.status + '.');
  if ((await r.json()).private === false) throw new SyncError('oeffentlich', cfg.repo + ' ist öffentlich. Bitte stell es auf privat.');
}

async function pull(cfg) {
  const r = await gh(cfg, '/contents/' + FILE);
  if (r.status === 404) return { sha: null, recs: {} };
  if (!r.ok) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + r.status + '.');
  const j = await r.json(); let content = j.content;
  if (!content) { const b = await gh(cfg, '/git/blobs/' + j.sha); if (!b.ok) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + b.status + '.'); content = (await b.json()).content; }
  const d = await decrypt(unb64(content), cfg.key);
  if (d.v > 1) throw new SyncError('version', 'Bitte aktualisiere die App, bevor du abgleichst.');
  return { sha: j.sha, recs: d.recs };
}

// getLocal liefert den aktuellen Stand, apply übernimmt den zusammengeführten.
export async function sync(cfg, getLocal, apply) {
  for (let i = 0; i < 5; i++) {
    const remote = await pull(cfg);
    const m = merge(getLocal(), remote.recs);
    if (!sameRecords(m, getLocal())) apply(m);
    if (sameRecords(m, remote.recs) && remote.sha) return;
    const body = { message: 'Abgleich', content: b64(await encrypt({ v: 1, recs: m }, cfg.key)) };
    if (remote.sha) body.sha = remote.sha;
    const r = await gh(cfg, '/contents/' + FILE, { method: 'PUT', body: JSON.stringify(body) });
    if (r.ok) return;
    if (r.status === 404) throw new SyncError('recht', 'Der Schlüssel darf nicht schreiben. Er braucht „Contents: Read and write“.');
    if (r.status !== 409 && r.status !== 422) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + r.status + '.');
    await new Promise(f => setTimeout(f, 300 + Math.random() * 900 * (i + 1))); // anderes Handy war schneller
  }
  throw new SyncError('http', 'Der Abgleich ist gerade nicht möglich.');
}

// Bilder zu Aufgaben: je Bild eine eigene verschlüsselte Datei, die sich nie ändert.
const picPath = id => '/contents/bilder/' + encodeURIComponent(id) + '.bin';
export async function putPic(cfg, id, data) {
  for (let i = 0; i < 4; i++) {
    const r = await gh(cfg, picPath(id), { method: 'PUT', body: JSON.stringify({ message: 'Bild', content: b64(await seal(unb64(data), cfg.key)) }) });
    if (r.ok || r.status === 422) return; // 422: liegt schon dort
    if (r.status !== 409) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + r.status + '.');
    await new Promise(f => setTimeout(f, 400 + Math.random() * 800 * (i + 1)));
  }
  throw new SyncError('http', 'Das Bild konnte noch nicht übertragen werden.');
}
export async function getPic(cfg, id) {
  const r = await gh(cfg, picPath(id), { accept: 'application/vnd.github.raw+json' });
  if (r.status === 404) return null; // das andere Handy lädt es noch hoch
  if (!r.ok) throw new SyncError('http', 'GitHub antwortet mit Fehler ' + r.status + '.');
  return b64(await unseal(new Uint8Array(await r.arrayBuffer()), cfg.key));
}

// Der Zweig "apk" enthält die veröffentlichte App und version.json.
export async function latestRelease(repo) {
  const base = `https://raw.githubusercontent.com/${repo}/apk/`, r = await fetch(base + 'version.json', { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return Number.isInteger(j.code) && /^[\w.-]+\.apk$/.test(j.file) ? { code: j.code, name: String(j.name), url: base + j.file, notes: String(j.notes || ''), shell: String(j.huelle || ''), sig: String(j.websig || ''), web: /^[\w.-]+\.zip$/.test(j.web) ? base + j.web : '' } : null;
}
