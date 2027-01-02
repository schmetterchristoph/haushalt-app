// Fotos zu Artikeln aus dem Zweig "bilder": bilder.json nennt je Artikel Datei und Urheber. Neue Fotos kommen so ohne Update der App.
// Abgefragt wird beim Antippen nur der Dateiname des allgemeinen Artikels, danach liegt das Foto auf dem Handy.
import { pictureKey } from './waren.js';
const BASE = 'https://raw.githubusercontent.com/schmetterchristoph/haushalt-app/bilder/';
let index = null; const urls = new Map();
async function load(file, fresh) {
  const box = await caches.open('bilder').catch(() => null), old = await box?.match(BASE + file); if (old && !fresh) return old;
  try { const r = await fetch(BASE + file, fresh ? { cache: 'no-cache' } : {}); if (!r.ok) throw Error('HTTP ' + r.status); await box?.put(BASE + file, r.clone()).catch(() => {}); return r; }
  catch (e) { if (old) return old; throw e; }
}
export async function photo(name) {
  index ||= await (await load('bilder.json', true)).json();
  const k = pictureKey(name, Object.keys(index)); if (!k) return null;
  const [file, credit] = index[k]; if (!urls.has(file)) urls.set(file, URL.createObjectURL(await (await load(file)).blob()));
  return { url: urls.get(file), credit };
}
