// Gemeinsame Daten: ein verschlüsseltes Dokument im Konto (konto.js), dazu die Suche nach neuen Versionen.
import { merge, sameRecords } from './core.js';
import * as K from './konto.js';

export const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
const importKey = k => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export async function seal(plain, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), plain));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
}
export async function unseal(u8, key) {
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, await importKey(key), u8.subarray(12))); }
  catch { throw new SyncError('schluessel', 'Die gemeinsamen Daten passen nicht zu dieser Anmeldung.'); }
}
export const encrypt = async (obj, key) => seal(await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip')), key);
export const decrypt = async (u8, key) => JSON.parse(new TextDecoder().decode(await pipe(await unseal(u8, key), new DecompressionStream('gzip'))));

export class SyncError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const newer = d => { if (d.v > 1) throw new SyncError('version', 'Bitte aktualisiere die App, bevor du abgleichst.'); return d.recs; };
async function pull(cfg) { const f = await K.read(cfg, 'haushalt'); return f ? { rev: f.rev, recs: newer(await decrypt(f.data, cfg.key)) } : { rev: null, recs: {} }; }

// getLocal liefert den aktuellen Stand, apply übernimmt den zusammengeführten.
export async function sync(cfg, getLocal, apply) {
  for (let i = 0; i < 5; i++) {
    const remote = await pull(cfg);
    const m = merge(getLocal(), remote.recs);
    if (!sameRecords(m, getLocal())) apply(m);
    if (sameRecords(m, remote.recs) && remote.rev) return;
    if (await K.write(cfg, 'haushalt', await encrypt({ v: 1, recs: m }, cfg.key), remote.rev)) return;
    await new Promise(f => setTimeout(f, 300 + Math.random() * 900 * (i + 1))); // anderes Handy war schneller
  }
  throw new SyncError('http', 'Der Abgleich ist gerade nicht möglich.');
}

// Bilder zu Aufgaben: je Bild ein eigenes verschlüsseltes Dokument, das sich nie ändert.
const pic = id => 'bild-' + encodeURIComponent(id);
export async function putPic(cfg, id, data) { await K.write(cfg, pic(id), await seal(unb64(data), cfg.key), null); } // false: liegt schon dort
export async function getPic(cfg, id) { const f = await K.read(cfg, pic(id)); return f && b64(await unseal(f.data, cfg.key)); } // null: das andere Handy lädt es noch hoch

// Der Zweig "apk" enthält die veröffentlichte App und version.json.
export async function latestRelease(repo) {
  const base = `https://raw.githubusercontent.com/${repo}/apk/`, r = await fetch(base + 'version.json', { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return Number.isInteger(j.code) && /^[\w.-]+\.apk$/.test(j.file) ? { code: j.code, name: String(j.name), url: base + j.file, notes: String(j.notes || ''), shell: String(j.huelle || ''), sig: String(j.websig || ''), web: /^[\w.-]+\.zip$/.test(j.web) ? base + j.web : '' } : null;
}
