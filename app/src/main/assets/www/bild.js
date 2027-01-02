// Fotos zu Artikeln, gesucht wird immer erst beim Antippen. Zuerst zählt die Liste bilder.json im Zweig "bilder" mit ausgesuchten Fotos
// (eigene Datei oder Adresse bei Wikimedia), sonst das Foto vom ersten Treffer der Wikipedia-Suche. Auf dem Handy bleibt nur die Adresse.
import { pictureKey, keyOf, noNumbers } from './waren.js';
const BASE = 'https://raw.githubusercontent.com/schmetterchristoph/haushalt-app/bilder/', WIKI = 'https://de.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&';
const ours = u => /^https:\/\/thumb\.wikimedia\.org\//.test(u);
// Kleine Bilder nennt Wikipedia als Original auf upload.wikimedia.org. Das lehnt Apps ab, der Vorschaudienst nicht.
const small = t => t && t.source.split('?')[0].replace(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/(\w+)\/(\w\/\w\w\/([^/]+))$/, (_, w, f, n) => `https://thumb.wikimedia.org/wikipedia/${w}/thumb/${f}/${t.width > 330 ? 330 : 250}px-${n}`);
let index = null; const files = new Map();
caches.delete('bilder').catch(() => {}); // Fassung 1.0.30 hat Fotos auf dem Handy behalten
const json = async u => { const r = await fetch(u, { referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); };
async function listed(name) {
  index ||= await json(BASE + 'bilder.json').catch(() => null);
  const k = index && pictureKey(name, Object.keys(index)); if (!k) return null;
  const [file, credit] = index[k]; if (file.startsWith('https:')) return ours(file) ? { url: file, credit } : null;
  if (!files.has(file)) { const r = await fetch(BASE + file); if (!r.ok) throw Error('Bild fehlt'); files.set(file, URL.createObjectURL(await r.blob())); }
  return { url: files.get(file), credit };
}
const text = h => new DOMParser().parseFromString(h || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
/** Nur der erste Treffer zählt, weiter hinten stehen oft ganz andere Dinge. */
async function searched(name) {
  const k = keyOf(name), old = JSON.parse(localStorage.getItem('fotos') || '{}'); if (old[k]) return { url: old[k][0], credit: old[k][1] };
  const p = (await json(WIKI + 'generator=search&gsrlimit=1&prop=pageimages&piprop=name|thumbnail&pithumbsize=500&pilicense=free&gsrsearch=' + encodeURIComponent(noNumbers(name)))).query?.pages?.[0];
  const url = small(p?.thumbnail); if (!/\.jpe?g$/i.test(p?.pageimage || '') || !ours(url || '')) return null;
  const m = await json(WIKI + 'prop=imageinfo&iiprop=extmetadata&iiextmetadatafilter=Artist|LicenseShortName&titles=' + encodeURIComponent('Datei:' + p.pageimage)).then(j => j.query.pages[0].imageinfo[0].extmetadata).catch(() => ({}));
  const credit = [text(m.Artist?.value).slice(0, 60), text(m.LicenseShortName?.value), 'Wikimedia Commons'].filter(Boolean).join(', ');
  localStorage.setItem('fotos', JSON.stringify(Object.fromEntries([...Object.entries(old).slice(-199), [k, [url, credit]]])));
  return { url, credit };
}
export const photo = async name => (await listed(name).catch(() => null)) || searched(name);
