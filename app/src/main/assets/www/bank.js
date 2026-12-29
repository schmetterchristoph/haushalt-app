// Umsätze über Enable Banking holen. Der Schlüssel gehört dem Nutzer, er liegt nur auf diesem Handy und nie im Quelltext.
import { parseDate, addMonths, hash } from './core.js';

const SITE = 'https://schmetterchristoph.github.io/haushalt-app/', PAGE = SITE + 'bank.html', PANEL = 'https://enablebanking.com/cp/applications';
export const BANKS = ['Volksbank an der Niers', 'Deutsche Bank'];
const DAY = 864e5, PAUSE = 8 * 36e5; // Banken erlauben ohne Zutun des Kunden meist nur vier Abrufe am Tag

export class BankError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// ---------- Schlüssel ----------
const url64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64 = u8 => btoa(String.fromCharCode(...u8));
// Das Schlüsselpaar entsteht auf dem Handy. Nur der öffentliche Teil verlässt es, damit lässt sich nichts abrufen.
export async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign', 'verify']);
  return { key: k.privateKey, pub: b64(new Uint8Array(await crypto.subtle.exportKey('spki', k.publicKey))) };
}
export const makeCode = pub => 'HAUSHALT-BANK:' + pub;
// Unter diesem Kürzel steht in zugang.json, welcher Zugang bei Enable Banking zu diesem Schlüssel gehört.
export async function keyName(pub) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pub)));
  return [...h.subarray(0, 16)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function makeToken(app, key, now = Date.now()) {
  const enc = o => url64(new TextEncoder().encode(JSON.stringify(o))), iat = Math.floor(now / 1000) - 30;
  const body = enc({ typ: 'JWT', alg: 'RS256', kid: app }) + '.' + enc({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + 600 });
  return body + '.' + url64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body))));
}
// Der Schlüssel liegt als nicht auslesbares Objekt in der Datenbank der App.
const db = (mode, fn) => new Promise((ok, no) => {
  const o = indexedDB.open('bank', 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('k', mode), r = fn(t.objectStore('k')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => no(t.error); };
});
const keys = { get: () => db('readonly', s => s.get('key')), set: k => db('readwrite', s => s.put(k, 'key')) };

// ---------- Schnittstelle ----------
const MSG = {
  ASPSP_RATE_LIMIT_EXCEEDED: 'Die Bank lässt heute keine weiteren Abrufe zu. Die App versucht es später wieder.',
  ASPSP_ERROR: 'Die Bank antwortet gerade nicht richtig. Versuch es später noch einmal.', ASPSP_TIMEOUT: 'Die Bank antwortet gerade nicht. Versuch es später noch einmal.',
  NO_ACCOUNTS_ADDED: 'Für diesen Zugang ist noch kein Konto verknüpft. Tipp auf „Bank verbinden“, dort steht, wie es geht.',
  REDIRECT_URI_NOT_ALLOWED: 'Bei Enable Banking fehlt die Rücksprungadresse.',
};
const GONE = ['EXPIRED_SESSION', 'CLOSED_SESSION', 'REVOKED_SESSION', 'SESSION_DOES_NOT_EXIST'];
export function client(send, app, key) {
  return async (method, path, body) => {
    let r; try { r = await send(method, path, await makeToken(app, key), body ? JSON.stringify(body) : ''); } catch { r = { status: 0 }; }
    if (!r.status) throw new BankError('netz', 'Keine Verbindung. Bist du online?');
    let j = {}; try { j = JSON.parse(r.text); } catch { /* keine lesbare Antwort */ }
    if (r.status < 300) return j;
    const code = typeof j.error === 'string' ? j.error : 'HTTP' + r.status;
    if (GONE.includes(code)) throw new BankError('abgelaufen', 'Die Freigabe der Bank ist abgelaufen.');
    if (!MSG[code] && (r.status === 401 || r.status === 403)) throw new BankError('zugang', 'Enable Banking lehnt den Zugang ab. Tipp auf „Bank verbinden“, um das zu prüfen.');
    throw new BankError(code, MSG[code] || (r.status === 429 ? MSG.ASPSP_RATE_LIMIT_EXCEEDED : `Enable Banking meldet einen Fehler (${code}).`));
  };
}

// Gebuchte Umsätze in Euro, im selben Aufbau wie aus einem Kontoauszug.
export function toTx(list, ownIbans = []) {
  const own = new Set(ownIbans), out = [];
  for (const t of list) {
    if (t.status !== 'BOOK' || t.transaction_amount?.currency !== 'EUR') continue;
    const cents = Math.abs(Math.round(Number(t.transaction_amount.amount) * 100)), neg = t.credit_debit_indicator === 'DBIT', date = parseDate(String(t.booking_date || t.value_date || t.transaction_date || ''));
    if (!cents || !date) continue;
    const purpose = (t.remittance_information || []).join(' ').trim(), kind = t.bank_transaction_code?.description || '', other = neg ? t.creditor_account : t.debtor_account;
    out.push({ date, amount: neg ? -cents : cents, name: (neg ? t.creditor : t.debtor)?.name || purpose || kind || 'Buchung', purpose: purpose || kind, own: own.has(other?.iban) });
  }
  return out;
}

export async function fetchTx(call, uid, last, today) {
  const load = async q => {
    const all = []; let k = null, n = 0;
    do { const r = await call('GET', `/accounts/${uid}/transactions?${q}${k ? '&continuation_key=' + encodeURIComponent(k) : ''}`); all.push(...(r.transactions || [])); k = r.continuation_key; } while (k && ++n < 200);
    if (k) throw new BankError('viel', 'Die Bank liefert zu viele Seiten. Versuch es später noch einmal.');
    return all;
  };
  const back = (iso, d) => new Date(Date.parse(iso) - d * DAY).toISOString().slice(0, 10);
  if (last) return load('date_from=' + [back(last, 10), back(today, 89)].sort()[1]);
  try { return await load('strategy=longest&date_from=' + addMonths(today, -12)); }
  catch (e) { if (!/PERIOD|HTTP4|WRONG/.test(e.code)) throw e; return load('date_from=' + back(today, 89)); }
}

// ---------- Oberfläche ----------
export function createBank({ N, S, persist, esc, toast, sheet, closeSheet, confirmSheet, today, dShort, soft, deliver }) {
  const cfg = () => S().cfg.bank, conns = () => cfg()?.conns || [];
  const wait = new Map(); let rid = 0, running = false;
  const send = (method, path, token, body) => N ? new Promise(ok => { const id = ++rid; wait.set(id, ok); N.bankHttp(id, method, path, token, body); })
    : fetch('https://api.enablebanking.com' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body || undefined }).then(async r => ({ status: r.status, text: await r.text() }));
  async function api() {
    const k = cfg()?.app && await keys.get();
    if (!k) throw new BankError('schluessel', 'Der Zugang fehlt auf diesem Handy. Richte ihn unter „Mehr“ neu ein.');
    return client(send, cfg().app, k.key);
  }
  const days = c => Math.ceil((Date.parse(c.until) - Date.now()) / DAY), dead = c => c.err === 'abgelaufen' || days(c) <= 0;
  const step = (n, title, html) => sheet('Bank verbinden', `<p class="soft">Schritt ${n} von 3</p><h2>${title}</h2>${html}`);
  const copyCode = async pub => {
    const t = document.createElement('textarea'); t.value = makeCode(pub); t.readOnly = true; t.className = 'offscreen'; document.querySelector('.sheet').append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  };
  // Sucht selbst heraus, was als Nächstes dran ist. Erledigtes erscheint nicht mehr.
  async function setup() {
    try {
      let k = await keys.get();
      if (!k?.pub) { sheet('Bank verbinden', '<p>Einen Moment …</p>'); k = await newKeys(); await keys.set(k); if (cfg()?.app) delete cfg().app; }
      if (!cfg()?.app) {
        sheet('Bank verbinden', '<p>Einen Moment …</p>');
        const all = await fetch(SITE + 'zugang.json?' + Date.now(), { cache: 'no-store' }).then(r => (r.ok ? r.json() : {}), () => null), app = all?.[await keyName(k.pub)];
        if (!all) throw new BankError('netz', 'Keine Verbindung. Bist du online?');
        if (!app) {
          return cfg()?.sent ? step(1, 'Der Zugang wird angelegt', '<p>Du hast den Code schon kopiert. Schick ihn im Chat an Claude, falls noch nicht geschehen. Claude sagt dir Bescheid, sobald es weitergeht.</p><button class="btn" data-a="banksetup">Weiter</button><button class="btn alt" data-a="bankcode">Code noch einmal kopieren</button>')
            : step(1, 'Code an Claude schicken', '<p>Damit legt Claude deinen Zugang an. Der Code ist nicht geheim, man kann damit nichts abrufen.</p><button class="btn" data-a="bankcode">Code kopieren</button>');
        }
        S().cfg.bank = { conns: [], ...cfg(), app }; delete cfg().sent; persist(); soft();
      }
      const a = await client(send, cfg().app, k.key)('GET', '/application');
      if (a.active === false) return step(2, 'Konten freischalten', `<p>Das geht am besten am PC. Tipp auf der Seite auf <b>Activate by linking accounts</b> und melde dich bei deiner Bank an. Mach das einmal für jede Bank.</p><button class="btn" data-a="banksetup">Erledigt, weiter</button><button class="btn alt" data-a="open" data-v="${PANEL}">Seite auf diesem Handy öffnen</button>`);
      choose();
    } catch (e) { console.error(e.code || e.name); closeSheet(); toast(e instanceof BankError ? e.message : 'Das hat nicht geklappt. Versuch es noch einmal.'); }
  }
  async function sendCode() {
    const k = await keys.get(), ok = await copyCode(k.pub);
    S().cfg.bank = { conns: [], ...cfg(), sent: 1 }; persist();
    step(1, ok ? 'Code kopiert' : 'Code an Claude schicken', `<p>${ok ? 'Öffne jetzt den Chat mit Claude, füg den Code ein und schick ihn ab. Danach legt Claude deinen Zugang an und sagt dir Bescheid.' : 'Das Kopieren ging nicht. Teile den Code direkt mit der Claude-App.'}</p>${N ? '<button class="btn alt" data-a="bankshare">Code teilen</button>' : ''}<button class="btn" data-a="close">Fertig</button>`);
  }
  function choose() {
    step(3, 'Welche Bank?', `<p>Du bestätigst kurz bei der Bank und kommst dann hierher zurück. Bei der Volksbank gibst du NetKey und PIN auf der Seite von Enable Banking ein. Die App selbst sieht deine PIN nie.</p>${BANKS.map(b => `<button class="btn" data-a="bankgo" data-v="${esc(b)}">${esc(b)}</button>`).join('')}`);
  }
  async function go(name, btn) {
    btn.disabled = true;
    try {
      const page = await fetch(PAGE, { cache: 'no-store' }).then(r => r.ok, () => false);
      if (!page) throw new BankError('seite', 'Keine Verbindung. Bist du online?');
      const call = await api(), bank = ((await call('GET', '/aspsps?country=DE')).aspsps || []).find(b => b.name === name);
      if (!bank) throw new BankError('bank', `${name} ist bei Enable Banking gerade nicht verfügbar.`);
      const secs = Math.min(bank.maximum_consent_validity || 90 * 86400, 180 * 86400) - 600, state = crypto.randomUUID();
      const r = await call('POST', '/auth', { access: { valid_until: new Date(Date.now() + secs * 1000).toISOString() }, aspsp: { name, country: 'DE' }, state, redirect_url: PAGE, psu_type: 'personal', language: 'de' });
      if (!/^https:\/\/([\w-]+\.)*enablebanking\.com\//.test(r.url)) throw new BankError('url', 'Enable Banking hat keine gültige Adresse geschickt.');
      cfg().pend = { state, name }; persist(); closeSheet(); N ? N.openUrl(r.url) : window.open(r.url);
    } catch (e) { btn.disabled = false; toast(e instanceof BankError ? e.message : 'Das hat nicht geklappt.'); }
  }
  // Rückkehr von der Bank
  async function back() {
    const q = N?.takeBank?.(), p = cfg()?.pend; if (!q || !p) return;
    const u = new URLSearchParams(q); if (u.get('state') !== p.state) return;
    delete cfg().pend; persist();
    if (!u.get('code')) return toast(u.get('error') === 'access_denied' ? 'Die Freigabe wurde abgebrochen.' : 'Die Bank hat die Freigabe nicht erteilt.');
    toast('Die Bank wird verbunden …');
    try {
      const s = await (await api())('POST', '/sessions', { code: u.get('code') }), old = conns().find(c => c.name === p.name);
      const accts = (s.accounts || []).filter(a => a.uid).map(a => {
        const iban = a.account_id?.iban || '', h = a.identification_hash || iban || a.uid, was = old?.accts.find(x => x.h === h);
        return { uid: a.uid, h, iban, label: `${p.name}${iban ? ' …' + iban.slice(-4) : a.product ? ', ' + a.product : ''}`, on: was ? was.on : true, last: was?.last || null };
      });
      if (!accts.length) throw new BankError('leer', `Die Konten der ${p.name} sind bei Enable Banking noch nicht freigeschaltet. Hol das am PC nach und versuch es dann noch einmal.`);
      cfg().conns = [...conns().filter(c => c.name !== p.name), { name: p.name, sid: s.session_id, until: s.access?.valid_until || new Date(Date.now() + 90 * DAY).toISOString(), accts }];
      persist(); soft(); await run(true);
    } catch (e) { toast(e instanceof BankError ? e.message : 'Die Bank ließ sich nicht verbinden.'); soft(); }
  }
  async function run(loud) {
    if (running || !conns().length) return;
    if (!loud && (cfg().pend || Date.now() - (cfg().at || 0) < PAUSE)) return;
    running = true; if (loud) toast('Umsätze werden geholt …');
    const got = []; let err = null;
    try {
      const call = await api(), ibans = conns().flatMap(c => c.accts.map(a => a.iban)).filter(Boolean);
      cfg().at = Date.now();
      for (const c of conns()) {
        if (dead(c)) { err = new BankError('abgelaufen', `Die Freigabe für ${c.name} ist abgelaufen. Erneuere sie unter „Mehr“.`); continue; }
        for (const a of c.accts.filter(x => x.on)) try { got.push({ h: a.h, id: 'ib' + hash(a.h), label: a.label, first: !a.last, tx: toTx(await fetchTx(call, a.uid, a.last, today()), ibans) }); delete c.err; }
          catch (e) { err = e; c.err = e.code || 'fehler'; if (e.code === 'netz' || e.code === 'abgelaufen') break; }
      }
      persist();
    } catch (e) { err = e; }
    running = false; if (err) console.error(err.code || err.name);
    deliver(got, loud, err ? (err instanceof BankError ? err.message : 'Der Abruf hat nicht geklappt.') : ''); soft();
  }
  // Erst wenn die Buchungen übernommen sind, rückt der Abruf weiter.
  function done(got) { for (const g of got) for (const c of conns()) for (const a of c.accts) if (a.h === g.h) a.last = today(); }

  const section = shared => {
    const l = conns();
    if (!cfg()?.app) return `<section class="card"><h2>Bankkonten</h2><p class="soft">${shared ? 'Die Umsätze holt das andere Handy ab. Sie erscheinen hier von selbst.' : cfg()?.sent ? 'Fast geschafft. Sobald Claude deinen Zugang angelegt hat, geht es hier weiter.' : 'Die App holt die Umsätze von Volksbank und Deutscher Bank selbst. Dafür nutzt sie den Dienst Enable Banking, der die Umsätze dabei sieht. Für private Konten ist er kostenlos.'}</p>${shared ? '' : `<button class="btn alt" data-a="banksetup">${cfg()?.sent ? 'Weiter' : 'Bank verbinden'}</button>`}</section>`;
    return `<section class="card"><h2>Bankkonten</h2>${l.map((c, i) => `<div class="row"><span class="m"><b>${esc(c.name)}</b><span>${dead(c) ? 'Freigabe abgelaufen' : `Freigabe bis ${dShort(c.until.slice(0, 10))}`}</span></span><button class="link" data-a="bankoff" data-v="${i}">Trennen</button></div>${c.accts.map((a, k) => `<label class="sw row"><span>${esc(a.label)}<span class="soft s" style="display:block">${a.last ? 'Zuletzt übernommen am ' + dShort(a.last) : 'Noch nichts übernommen'}</span></span><input type="checkbox" data-c="bankacc" data-v="${i}.${k}" ${a.on ? 'checked' : ''}></label>`).join('')}${dead(c) || days(c) <= 14 ? `<button class="btn" data-a="bankgo" data-v="${esc(c.name)}">Freigabe erneuern</button>` : ''}`).join('')}
${l.length ? '<button class="btn" data-a="bankrun">Umsätze jetzt holen</button>' : ''}<button class="btn alt" data-a="banksetup">${l.length ? 'Weitere Bank verbinden' : 'Bank verbinden'}</button></section>`;
  };
  const box = () => conns().filter(c => dead(c) || days(c) <= 7).map(c => `<section class="card"><h2>${esc(c.name)}</h2><p class="soft">${dead(c) ? 'Die Freigabe ist abgelaufen. Neue Umsätze kommen erst nach dem Erneuern.' : `Die Freigabe läuft am ${dShort(c.until.slice(0, 10))} ab.`}</p><button class="btn" data-a="bankgo" data-v="${esc(c.name)}">Freigabe erneuern</button></section>`).join('');

  const actions = {
    banksetup: setup, bankcode: sendCode, bankshare: async () => N.share(makeCode((await keys.get()).pub)), bankgo: (e, b) => go(e.v, b), bankrun: () => run(true),
    bankoff: e => { const c = conns()[e.v]; confirmSheet('Bank trennen?', `Die App holt von ${c.name} keine Umsätze mehr. Übernommene Buchungen bleiben.`, 'Trennen', async () => {
      cfg().conns = conns().filter(x => x !== c); const last = !conns().length; closeSheet();
      try { await (await api())('DELETE', '/sessions/' + c.sid); } catch { toast('Getrennt. Enable Banking war nicht erreichbar, die Freigabe dort endet von selbst.'); }
      if (last) delete cfg().wait; persist(); soft();
    }); },
  };
  document.addEventListener('change', ev => { const t = ev.target; if (t.dataset.c !== 'bankacc') return; const [i, k] = t.dataset.v.split('.'), a = conns()[i].accts[k]; a.on = t.checked; persist(); });
  return {
    actions, section, box, run, back, done, has: () => conns().length > 0,
    http: d => { wait.get(d.id)?.(d); wait.delete(d.id); },
    // „Entfernen“ bei einem Bankkonto: nicht sofort wieder holen, beim Einschalten von vorn beginnen.
    drop: imp => { for (const c of conns()) for (const a of c.accts) if ('ib' + hash(a.h) === imp) { a.on = false; a.last = null; } persist(); },
  };
}
