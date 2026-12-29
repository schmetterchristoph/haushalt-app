// Umsätze über Enable Banking holen. Der Schlüssel gehört dem Nutzer, er liegt nur auf diesem Handy und nie im Quelltext.
import { parseDate, addMonths, hash } from './core.js';

const PAGE = 'https://schmetterchristoph.github.io/haushalt-app/bank.html', REPO = 'https://github.com/schmetterchristoph/haushalt-app';
export const BANKS = ['Volksbank an der Niers', 'Deutsche Bank'];
const DAY = 864e5, PAUSE = 8 * 36e5; // Banken erlauben ohne Zutun des Kunden meist nur vier Abrufe am Tag

export class BankError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// ---------- Schlüssel ----------
const url64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function readPem(text) {
  const m = /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/.exec(text);
  try { return await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(m[1].replace(/\s/g, '')), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']); }
  catch { throw new BankError('schluessel', 'Das ist nicht die Schlüsseldatei von Enable Banking. Sie endet auf „.pem“.'); }
}
export const appId = name => /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(name)?.[0].toLowerCase() || '';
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
const keys = { get: () => db('readonly', s => s.get('key')), set: k => db('readwrite', s => s.put(k, 'key')), clear: () => db('readwrite', s => s.delete('key')) };

// ---------- Schnittstelle ----------
const MSG = {
  ASPSP_RATE_LIMIT_EXCEEDED: 'Die Bank lässt heute keine weiteren Abrufe zu. Die App versucht es später wieder.',
  ASPSP_ERROR: 'Die Bank antwortet gerade nicht richtig. Versuch es später noch einmal.', ASPSP_TIMEOUT: 'Die Bank antwortet gerade nicht. Versuch es später noch einmal.',
  NO_ACCOUNTS_ADDED: 'Für diesen Zugang ist noch kein Konto verknüpft. Hol das bei Enable Banking nach (Schritt 4).',
  REDIRECT_URI_NOT_ALLOWED: 'Bei Enable Banking fehlt die Rücksprungadresse. Trag sie dort genau so ein, wie sie in der Anleitung steht.',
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
    if (!MSG[code] && (r.status === 401 || r.status === 403)) throw new BankError('zugang', 'Enable Banking lehnt den Zugang ab. Ist die App dort aktiv, und passt die Schlüsseldatei dazu?');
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
export function createBank({ N, S, persist, esc, toast, sheet, closeSheet, confirmSheet, chooseFile, today, dShort, soft, deliver }) {
  const cfg = () => S().cfg.bank, conns = () => cfg()?.conns || [];
  const wait = new Map(); let rid = 0, running = false;
  const send = (method, path, token, body) => N ? new Promise(ok => { const id = ++rid; wait.set(id, ok); N.bankHttp(id, method, path, token, body); })
    : fetch('https://api.enablebanking.com' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body || undefined }).then(async r => ({ status: r.status, text: await r.text() }));
  async function api() {
    const key = cfg()?.app && await keys.get();
    if (!key) throw new BankError('schluessel', 'Die Schlüsseldatei fehlt auf diesem Handy. Wähl sie unter „Bankkonten“ noch einmal aus.');
    return client(send, cfg().app, key);
  }
  const days = c => Math.ceil((Date.parse(c.until) - Date.now()) / DAY), dead = c => c.err === 'abgelaufen' || days(c) <= 0;
  const copy = (l, v) => `<label class="f">${l}<input readonly data-copy value="${esc(v)}"></label>`;

  function guide() {
    sheet('Bankkonten einrichten', `<p>Das machst du einmal auf diesem Handy. Der Dienst Enable Banking holt die Umsätze bei eurer Bank ab und sieht sie dabei. Für private Konten ist er kostenlos.</p>
<h3>1. Rückweg zur App einschalten</h3><p><button class="link" data-a="open" data-v="${REPO}/settings/pages">GitHub öffnen</button>. Bei „Branch“ <b>seite</b> wählen, dann <b>Save</b>.</p>
<h3>2. Bei Enable Banking anmelden</h3><p><button class="link" data-a="open" data-v="https://enablebanking.com/sign-in/">Enable Banking öffnen</button>, E-Mail-Adresse eingeben und den Link aus der Mail antippen.</p>
<h3>3. Zugang anlegen</h3><p>Unter „API applications“ <b>Production</b> und <b>Generate in the browser</b> wählen. Dann diese Angaben eintragen. Antippen kopiert.</p>
${copy('Name', 'Haushalt')}${copy('Redirect URL', PAGE)}${copy('Beschreibung', 'Private household budget app')}${copy('Privacy URL', REPO + '/blob/main/DATENSCHUTZ.md')}${copy('Terms URL', REPO + '/blob/main/NUTZUNG.md')}
<p>Bei der Datenschutz-Adresse deine eigene E-Mail eintragen. Nach „Register“ lädt das Handy eine Datei herunter, die auf „.pem“ endet. Öffne sie nicht, du wählst sie erst in Schritt 5 aus.</p>
<h3>4. Eure Konten verknüpfen</h3><p>Dort auf <b>Activate by linking accounts</b> tippen und jedes Konto einmal bei der Bank freigeben.</p>
<h3>5. Schlüsseldatei wählen</h3><p>Die Datei ist der Schlüssel zu euren Umsätzen. Gib sie niemandem. Danach kannst du sie aus den Downloads löschen.</p>
<button class="btn" data-a="bankkey">Schlüsseldatei wählen</button>`);
  }
  const askId = () => new Promise(ok => { sheet('Fast fertig', '<p>Der Name der Datei wurde geändert. Kopier bei Enable Banking die „Application ID“ und füg sie hier ein.</p><label class="f">Application ID<input id="bk-id" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn" data-a="bankid">Weiter</button>'); actions.bankid = () => { const id = appId(document.querySelector('#bk-id').value); id ? ok(id) : toast('Das ist keine Application ID.'); }; });
  async function useKey(f) {
    try {
      const key = await readPem(await f.text()), app = appId(f.name) || await askId();
      const a = await client(send, app, key)('GET', '/application');
      if (a.active === false) throw new BankError('inaktiv', 'Der Zugang ist noch nicht aktiv. Verknüpf zuerst eure Konten bei Enable Banking (Schritt 4).');
      await keys.set(key); S().cfg.bank = { conns: [], ...(cfg()?.app === app ? cfg() : {}), app }; persist(); choose();
    } catch (e) { console.error(e.code || e.name); toast(e instanceof BankError ? e.message : 'Der Schlüssel ließ sich nicht speichern.'); }
  }
  function choose() {
    sheet('Welche Bank?', `<p>Es öffnet sich eine Seite von Enable Banking. Bei der Volksbank gibst du NetKey und PIN dort ein, bei der Deutschen Bank auf der Seite der Bank. Die App selbst sieht deine PIN nie.</p>${BANKS.map(b => `<button class="btn" data-a="bankgo" data-v="${esc(b)}">${esc(b)}</button>`).join('')}`);
  }
  async function go(name, btn) {
    btn.disabled = true;
    try {
      const page = await fetch(PAGE, { cache: 'no-store' }).then(r => r.ok, () => false);
      if (!page) throw new BankError('seite', 'Der Rückweg zur App ist noch nicht eingeschaltet (Schritt 1). Nach dem Speichern dauert es ein paar Minuten.');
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
      if (!accts.length) throw new BankError('leer', 'Für diese Bank ist noch kein Konto verknüpft. Hol das bei Enable Banking nach (Schritt 4).');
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
    if (!cfg()?.app) return `<section class="card"><h2>Bankkonten</h2><p class="soft">${shared ? 'Die Umsätze holt das andere Handy ab. Sie erscheinen hier von selbst.' : 'Die App kann die Umsätze von Volksbank und Deutscher Bank selbst holen.'}</p>${shared ? '' : '<button class="btn alt" data-a="bankguide">Einrichten</button>'}</section>`;
    return `<section class="card"><h2>Bankkonten</h2>${l.map((c, i) => `<div class="row"><span class="m"><b>${esc(c.name)}</b><span>${dead(c) ? 'Freigabe abgelaufen' : `Freigabe bis ${dShort(c.until.slice(0, 10))}`}</span></span><button class="link" data-a="bankoff" data-v="${i}">Trennen</button></div>${c.accts.map((a, k) => `<label class="sw row"><span>${esc(a.label)}<span class="soft s" style="display:block">${a.last ? 'Zuletzt übernommen am ' + dShort(a.last) : 'Noch nichts übernommen'}</span></span><input type="checkbox" data-c="bankacc" data-v="${i}.${k}" ${a.on ? 'checked' : ''}></label>`).join('')}${dead(c) || days(c) <= 14 ? `<button class="btn" data-a="bankgo" data-v="${esc(c.name)}">Freigabe erneuern</button>` : ''}`).join('')}
${l.length ? '<button class="btn" data-a="bankrun">Umsätze jetzt holen</button>' : ''}<button class="btn alt" data-a="bankadd">Bank verbinden</button><button class="link" data-a="bankguide">Anleitung und Schlüsseldatei</button></section>`;
  };
  const box = () => conns().filter(c => dead(c) || days(c) <= 7).map(c => `<section class="card"><h2>${esc(c.name)}</h2><p class="soft">${dead(c) ? 'Die Freigabe ist abgelaufen. Neue Umsätze kommen erst nach dem Erneuern.' : `Die Freigabe läuft am ${dShort(c.until.slice(0, 10))} ab.`}</p><button class="btn" data-a="bankgo" data-v="${esc(c.name)}">Freigabe erneuern</button></section>`).join('');

  const actions = {
    bankguide: guide, bankadd: choose, bankkey: () => chooseFile('*/*', ([f]) => f && useKey(f)), bankgo: (e, b) => go(e.v, b), bankrun: () => run(true),
    bankoff: e => { const c = conns()[e.v]; confirmSheet('Bank trennen?', `Die App holt von ${c.name} keine Umsätze mehr. Übernommene Buchungen bleiben.`, 'Trennen', async () => {
      cfg().conns = conns().filter(x => x !== c); const last = !conns().length; closeSheet();
      try { await (await api())('DELETE', '/sessions/' + c.sid); } catch { toast('Getrennt. Enable Banking war nicht erreichbar, die Freigabe dort endet von selbst.'); }
      if (last) { delete S().cfg.bank; await keys.clear().catch(() => {}); } persist(); soft();
    }); },
  };
  document.addEventListener('click', ev => { const i = ev.target.closest('[data-copy]'); if (i) { i.select(); if (document.execCommand('copy')) toast('Kopiert.'); } });
  document.addEventListener('change', ev => { const t = ev.target; if (t.dataset.c !== 'bankacc') return; const [i, k] = t.dataset.v.split('.'), a = conns()[i].accts[k]; a.on = t.checked; persist(); });
  return {
    actions, section, box, run, back, done, has: () => conns().length > 0,
    http: d => { wait.get(d.id)?.(d); wait.delete(d.id); },
    // „Entfernen“ bei einem Bankkonto: nicht sofort wieder holen, beim Einschalten von vorn beginnen.
    drop: imp => { for (const c of conns()) for (const a of c.accts) if ('ib' + hash(a.h) === imp) { a.on = false; a.last = null; } persist(); },
  };
}
