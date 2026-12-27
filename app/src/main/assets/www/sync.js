// Gemeinsame Daten: eine verschlüsselte Datei in einem privaten GitHub-Repository.
// GitHub sieht nur Chiffretext; der Schlüssel steckt ausschließlich im Kopplungscode.
import { merge, sameRecords } from './core.js';

const API = 'https://api.github.com', FILE = 'haushalt.bin';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
const importKey = k => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export async function encrypt(obj, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), plain));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
}
export async function decrypt(u8, key) {
  let p;
  try { p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, await importKey(key), u8.subarray(12)); }
  catch { throw new SyncError('schluessel', 'Die gemeinsamen Daten gehören zu einem anderen Kopplungscode.'); }
  return JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(p), new DecompressionStream('gzip'))));
}

export class SyncError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export function makeCode(c) { return 'HH1.' + b64(new TextEncoder().encode(JSON.stringify([c.repo, c.token, c.key]))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function readCode(s) {
  const m = /HH1\.([\w-]+)/.exec(s || ''); if (!m) return null;
  try { const [repo, token, key] = JSON.parse(new TextDecoder().decode(unb64(m[1]))); return repo && token && unb64(key).length === 32 ? { repo, token, key } : null; } catch { return null; }
}

async function gh(cfg, path, opt = {}) {
  let r;
  try {
    r = await fetch(API + '/repos/' + cfg.repo + path, { cache: 'no-store', ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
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

export async function latestRelease(repo) {
  const r = await fetch(`${API}/repos/${repo}/releases/latest`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(), code = +(/(\d+)$/.exec(j.tag_name)?.[1] || 0), apk = j.assets.find(a => a.name.endsWith('.apk'));
  return apk && code ? { code, name: j.tag_name.replace(/^v/, ''), url: apk.browser_download_url, notes: j.body || '' } : null;
}
