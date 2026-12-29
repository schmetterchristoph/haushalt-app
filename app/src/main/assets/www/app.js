import * as C from './core.js';
import * as Y from './sync.js';
import { createTodo, picStore, cardVars, icon } from './todo.js';
import { createBank } from './bank.js';
import { createShop } from './einkauf.js';
import qrcode from './lib/qrcode.js';

const APP_REPO = 'schmetterchristoph/haushalt-app', DATA_REPO = 'schmetterchristoph/haushalt-daten';
const N = window.Native || null;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const F2 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }), F0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur = c => F2.format(c / 100), eur0 = c => F0.format(Math.round(c / 100) || 0);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const dFmt = (iso, o) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', o);
const dShort = iso => dFmt(iso, { day: '2-digit', month: '2-digit', year: 'numeric' });
const mLong = m => dFmt(m + '-01', { month: 'long', year: 'numeric' });
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const cat = c => C.CATS[c] || C.CATS.sonstiges;

// ---------- Daten ----------
let S = { recs: {}, cfg: {} };
try { const raw = N ? N.load() : localStorage.getItem('haushalt'); if (raw) S = { recs: {}, cfg: {}, ...JSON.parse(raw) }; }
catch (e) { console.error(e); setTimeout(() => toast('Die gespeicherten Daten sind nicht lesbar. Es gibt eine Sicherungskopie auf dem Handy.')); }
let live = [];
const refresh = () => { live = Object.values(S.recs).filter(r => !r.d); };
refresh();
function persist() { const s = JSON.stringify(S); if (N) { if (!N.save(s)) toast('Speichern fehlgeschlagen. Ist der Speicher voll?'); } else localStorage.setItem('haushalt', s); refresh(); todo?.remindersToPhone(); }
const stamp = r => ({ ...r, u: Math.max(Date.now(), (S.recs[r.id]?.u || 0) + 1) });
function put(...rs) { for (const r of rs) S.recs[r.id] = stamp(r); persist(); queueSync(); }
function del(...ids) { for (const id of ids) if (S.recs[id]) S.recs[id] = stamp({ id, k: S.recs[id].k, d: 1 }); persist(); queueSync(); }
const by = k => live.filter(r => r.k === k);
const opts = () => ({ cash: S.cfg.cash !== false });

const pics = picStore(N);
let todo, bank, shop;

// ---------- Abgleich ----------
let syncing = null, again = false, syncT, syncErr = null, lastSync = 0;
function queueSync() { if (S.cfg.sync) { clearTimeout(syncT); syncT = setTimeout(doSync, 2500); } }
async function doSync() {
  if (!S.cfg.sync) return;
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    try {
      await Y.sync(S.cfg.sync, () => S.recs, m => { S.recs = m; persist(); soft(); });
      syncErr = null; lastSync = Date.now(); await syncPics();
    } catch (e) { syncErr = e; console.error(e); }
  })();
  await syncing; syncing = null; drawTop();
  if (again) { again = false; queueSync(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { doSync(); checkUpdate(); bank.run(); if (area === 'todo' || area === 'kauf') soft(); } });
setInterval(() => { if (!document.hidden) doSync(); }, 60000);

// Fehlende Bilder holen, neue hochladen. Klappt etwas nicht, geht es beim nächsten Abgleich weiter.
let picWait = 0;
async function syncPics() {
  const cfg = S.cfg.sync, have = new Set(pics.list()), up = (S.cfg.up = S.cfg.up || {});
  for (const r of Object.values(S.recs)) if (r.k === 'pic' && r.d && have.has(r.id)) pics.del(r.id);
  const todo = by('pic').filter(p => !have.has(p.id) || !up[p.id]); picWait = todo.length; if (picWait) drawTop();
  try {
    for (const { id } of todo) {
      if (S.cfg.sync !== cfg) return;
      if (have.has(id)) { const d = pics.read(id); if (d) await Y.putPic(cfg, id, d); up[id] = 1; persist(); }
      else { const d = await Y.getPic(cfg, id); if (!d) continue; if (!pics.save(id, d)) { toast('Ein Bild passt nicht mehr auf das Handy. Ist der Speicher voll?'); return; } up[id] = 1; persist(); soft(); }
      picWait--; drawTop();
    }
  } catch (e) { console.error(e); }
}

// ---------- Update ----------
let upd = null, updState = null, updMsg = '', updAt = 0;
const selfUpdate = !N || N.selfUpdate(); // im Play Store kommen Updates von dort
async function checkUpdate(loud) {
  if (!selfUpdate) return;
  if (!loud && Date.now() - updAt < 30 * 60000) return;
  try {
    const r = await Y.latestRelease(APP_REPO); updAt = Date.now();
    upd = r && r.code > version().code ? r : null;
    if (loud && !upd) toast('Du hast die neueste Version.');
    if (upd) soft();
  } catch (e) { if (loud) toast('Update-Prüfung nicht möglich. Bist du online?'); }
}
// Passt die Android-Hülle, reicht die neue Oberfläche. Sonst kommt eine APK, und dabei fragt Play Protect nach.
const webOnly = () => !!(N?.shell && upd?.web && upd.shell && upd.shell === N.shell());
const version = () => (N ? { code: N.versionCode(), name: N.versionName() } : { code: 1, name: '1.0.1' });
function greetUpdate() {
  const now = version(), before = +localStorage.getItem('version') || now.code;
  localStorage.setItem('version', now.code);
  if (now.code > before) localStorage.removeItem('updmsg');
  if (now.code > before) toast(`Aktualisiert auf Version ${now.name}.`);
}
window.onNative = (type, d) => {
  if (type === 'update') { updState = d.state === 'progress' || d.state === 'install' ? d : null; if (d.msg) localStorage.setItem('updmsg', d.msg); if (d.state === 'progress') updMsg = ''; else if (d.msg) updMsg = d.msg; if ((area === 'start' || (area === 'haus' && (tab === 'home' || tab === 'more'))) && !$('#layer').firstChild) { const p = $('.update progress'); p && d.state === 'progress' ? p.value = d.pct : render(); } }
  if (type === 'shared') takeShared();
  if (type === 'web') shop.answer(d);
  if (type === 'http') bank.http(d);
  if (type === 'bank') bank.back();
  if (type === 'photo') todo.takePhotos();
  if (type === 'open') todo.openFromPhone();
  if (type === 'notify') soft();
  if (type === 'toast') toast(d);
};
const updateBox = () => !upd ? '' : `<section class="update"><h2>Update ${esc(upd.name)} ist da</h2>${upd.notes ? `<p>${esc(upd.notes)}</p>` : ''}<div class="s">${updState?.state === 'install' ? 'Wird installiert. Die App schließt sich dabei, öffne sie danach einfach wieder.' : webOnly() ? 'Dauert nur ein paar Sekunden, die App bleibt offen.' : 'Eure Daten bleiben erhalten. Fragt Google Play Protect nach, tippe auf „App scannen“ und danach auf „Installieren“.'}</div>${updMsg ? `<p role="alert">${esc(updMsg)}</p>` : ''}${updState ? `<progress max="100" value="${updState.pct}" aria-label="Download"></progress>` : '<button class="btn" data-a="update">Jetzt aktualisieren</button>'}</section>`;

// ---------- Grundgerüst ----------
let area = 'start', tab = 'home', month = today().slice(0, 7), pickM = 0, heroV = 'mon', heroM = '';
const ICON = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', fix: '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', more: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>', add: '<path d="M12 5v14M5 12h14"/>',
};
const svg = i => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[i]}</svg>`;
const TITLE = { home: 'Unser Haushalt', fix: 'Fixkosten', list: 'Einzelne Buchungen', more: 'Einstellungen' };
function drawTop() {
  let s = '';
  if (S.cfg.sync) s = syncErr && syncErr.code !== 'netz' ? '<button class="sync err" data-a="go" data-v="more">Abgleich prüfen</button>' : `<span class="sync">${syncErr ? 'Offline' : lastSync ? 'Abgeglichen' : 'Gleicht ab …'}</span>`;
  if (area === 'todo' && S.cfg.sync && !syncErr && picWait) s = `<span class="sync">${picWait === 1 ? '1 Bild wird' : picWait + ' Bilder werden'} übertragen</span>`;
  $('#top').innerHTML = area === 'start' ? `<h1>${dFmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</h1>${s}`
    : `<div class="ttl"><button class="hm" data-a="${area === 'todo' && todo.detailOpen() ? 'tback' : area === 'kauf' && shop.detailOpen() ? 'kback' : 'start'}" aria-label="${(area === 'todo' && todo.detailOpen()) || (area === 'kauf' && shop.detailOpen()) ? 'Zur Liste' : 'Zum Startbildschirm'}">${icon('back')}</button><h1>${area === 'todo' ? todo.title() : area === 'kauf' ? shop.title() : TITLE[tab]}</h1></div>${s}`;
}
// Startbildschirm: beide Bereiche mit dem, was gerade ansteht.
function start() {
  const k = shop.preview(), t = todo.preview(), money = live.some(r => ['fix', 'exp', 'tx'].includes(r.k)), tot = money && C.totals(live, today(), { ...opts(), off: offCats() }), fc = money ? C.forecast(live, today()) : [], max = Math.max(...fc.map(f => f.base + f.extra), 1);
  return `${updateBox()}<button class="tile t1" data-a="todo" aria-label="ToDo" aria-describedby="d1"><span class="nm">ToDo</span><span id="d1" class="sub">${t.n ? `${t.n} ${t.n === 1 ? 'Aufgabe' : 'Aufgaben'} offen${t.late ? `, ${t.late} überfällig` : ''}` : by('todo').length ? 'Alles erledigt' : 'Aufgaben für euch beide'}</span>
<span class="strips" aria-hidden="true">${t.top.map(x => `<span style="${cardVars(x)}">${esc(x.title)}</span>`).join('') || '<span style="--c:#ff8fc0;--cl:#ffdceb;--p:60%"></span><span style="--c:#6dbbff;--cl:#d3eaff;--p:30%"></span>'}</span></button>
<button class="tile t3" data-a="kauf" aria-label="Einkaufszettel" aria-describedby="d3"><span class="nm">Einkaufszettel</span><span id="d3" class="sub">${k.n ? `${k.n} Artikel offen` : k.any ? 'Alles im Wagen' : 'Liste, Gerichte und Preise'}${k.heute ? `<br>Heute: ${esc(k.heute)}` : ''}</span>
<span class="slip" aria-hidden="true">${(k.top.length ? k.top : ['', '', '']).map(n => `<i>${esc(n)}</i>`).join('')}</span></button>
<button class="tile t2" data-a="haus" aria-label="Haushalt" aria-describedby="d2"><span class="nm">Haushalt</span><span id="d2" class="sub">Einnahmen und Ausgaben</span>
<span class="bars" aria-hidden="true">${(tot && tot.fixY ? fc.map(f => [f.base / max, f.extra / max]) : [5, 6, 5, 9, 5, 6, 5, 5, 8, 5, 6, 5].map(v => [v / 10, 0])).map(([a, b]) => `<span>${b ? `<i class="e" style="height:${b * 100}%"></i>` : ''}<i style="height:${a * 100}%"></i></span>`).join('')}</span></button>
<div class="sfoot">${S.cfg.sync ? '' : '<button class="link" data-a="join">Mit anderem Handy verbinden</button>'}<button class="link" data-a="go" data-v="more">Einstellungen</button></div>`;
}
// Nach einem Abgleich neu zeichnen, aber niemandem das Eingabefeld unter den Fingern wegziehen.
let stale = false;
const busy = () => !!$('#layer').firstChild || todo.dragging() || !!document.activeElement?.closest('#view input, #view textarea, #view select');
function soft() { if (busy()) stale = true; else render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (stale && !busy()) render(); }, 400));
function render() {
  stale = false; document.body.dataset.area = area; drawTop();
  if (area === 'todo') return todo.draw();
  if (area === 'kauf') return shop.draw();
  if (area === 'start') { $('#nav').innerHTML = ''; $('#view').innerHTML = start(); return; }
  const b = (t, l) => `<button data-a="go" data-v="${t}" class="${tab === t ? 'on' : ''}" ${tab === t ? 'aria-current="page"' : ''}>${svg(t)}${l}</button>`;
  $('#nav').innerHTML = b('home', 'Übersicht') + b('fix', 'Fixkosten') + `<button class="add" data-a="add" aria-label="Neuer Eintrag">${svg('add')}</button>` + b('list', 'Buchungen') + b('more', 'Mehr');
  $('#view').innerHTML = VIEW[tab]();
}
const row = (r, sub, amt, extra = '') => `<button class="row" data-a="edit" data-id="${esc(r.id)}"><span class="ic" aria-hidden="true">${cat(r.cat)[1]}</span><span class="m"><b>${esc(r.name || cat(r.cat)[0])}</b><span>${esc(sub)}</span></span><span class="a">${amt}${extra}</span></button>`;

// Haken bei „Wofür“: Posten ohne Haken bleiben stehen, zählen aber oben nicht mit. Gilt für beide Handys.
const offCats = () => new Set(by('hide').map(h => h.cat));
function catCard(cats, off) {
  const max = cats[0].m, name = c => cat(c.cat)[0];
  return `<section class="card"><h2>Wofür, pro Monat</h2>${cats.map(c => `<div class="catrow ${off.has(c.cat) ? 'off' : ''}"><label><input type="checkbox" data-c="cathide" data-v="${c.cat}" ${off.has(c.cat) ? '' : 'checked'} aria-label="${name(c)} mitzählen"></label><button class="bar" data-a="cat" data-v="${c.cat}"><span class="l"><span>${cat(c.cat)[1]} ${name(c)}</span><b>${eur0(c.m)}</b></span><i style="width:${Math.max(1, c.m / max * 100)}%"></i></button></div>`).join('')}</section>`;
}
const redraw = () => { const y = $('#view').scrollTop; render(); $('#view').scrollTop = y; };

// Grünes Feld: ein Monat zum Blättern oder der Durchschnitt.
function hero(t, off, skipped) {
  const tab = (v, l) => `<button data-a="herov" data-v="${v}" class="${heroV === v ? 'on' : ''}" aria-pressed="${heroV === v}">${l}</button>`, notes = [], inc = 'Einnahmen <span aria-hidden="true">›</span>';
  let html;
  if (heroV === 'mon') {
    const cur = today().slice(0, 7), m = heroM && heroM < cur ? heroM : cur, x = C.monthly(live, today(), m, { ...opts(), off }), rest = x.in - x.out, end = m === cur ? today() : C.addMonths(m + '-01', 1);
    html = `<div class="hpg"><button data-a="herom" data-v="${C.addMonths(m + '-01', -1).slice(0, 7)}" aria-label="Voriger Monat" ${m <= x.first ? 'disabled' : ''}>‹</button><b>${mLong(m)}</b><button data-a="herom" data-v="${C.addMonths(m + '-01', 1).slice(0, 7)}" aria-label="Nächster Monat" ${m >= cur ? 'disabled' : ''}>›</button></div>
<div class="big">${x.anyIn ? `<button data-a="income"><span>${inc}</span><b>${eur0(x.in)}</b>${x.once ? `<em>davon einmalig ${eur0(x.once)}</em>` : ''}</button>` : ''}<div><span>Kosten</span><b>${eur0(x.out)}</b>${m === cur ? '<em>bisher</em>' : ''}</div></div>
${x.anyIn ? `<div class="rest"><span>${rest >= 0 ? 'Bleibt übrig' : 'Fehlt'}</span><b>${eur0(Math.abs(rest))}</b></div>` : ''}`;
    if (x.bank && (new Date(end) - new Date(x.bank)) / 864e5 > 4) notes.push(`Kontoauszug eingelesen bis ${dShort(x.bank)}. Danach zählen nur eure Einträge.`);
    if (x.nodate) notes.push(`${x.nodate === 1 ? '1 regelmäßiger Eintrag' : x.nodate + ' regelmäßige Einträge'} ohne Datum nicht mitgezählt`);
  } else {
    const tr = (n, a, b, c = '') => `<tr class="${c}"><td>${n}</td><td>${eur0(a)}</td><td>${eur0(b)}</td></tr>`;
    html = `<table><tr><th>Im Durchschnitt</th><th>Monat</th><th>Jahr</th></tr>${t.inY ? tr(`<button>${inc}</button>`, t.inM, t.inY, 'tap" data-a="income') : ''}${tr('Kosten', t.totalM, t.totalY)}${tr('Fixkosten', t.fixM, t.fixY, 'part')}${tr(t.avgMonths > 1 ? `Alltag (Ø ${t.avgMonths} Monate)` : 'Alltag', t.varM, t.varY, 'part')}${t.inY ? tr(t.inY >= t.totalY ? 'Bleibt übrig' : 'Fehlt', Math.abs(t.inM - t.totalM), Math.abs(t.inY - t.totalY), 'left') : ''}</table>`;
    if (t.onceY) notes.push(`Einmalige Einnahmen zählen hier nicht mit. Letzte 12 Monate: ${eur0(t.onceY)}`);
    if (t.onceY && !t.inY) notes.push('Kommt Geld regelmäßig, zum Beispiel Gehalt, stell den Eintrag auf „Monatlich“.');
  }
  if (skipped) notes.push(`${skipped === 1 ? '1 Posten' : skipped + ' Posten'} ohne Haken nicht mitgezählt`);
  return `<section class="hero"><div class="htab">${tab('mon', 'Monat')}${tab('avg', 'Durchschnitt')}</div>${html}${notes.map(n => `<p class="skip">${n}</p>`).join('')}</section>`;
}

const VIEW = {
  home() {
    if (!live.some(r => ['fix', 'exp', 'tx'].includes(r.k))) return updateBox() + bankBox() + `<section class="card empty"><h2>Was kostet euer Haushalt?</h2><p class="soft">Lies einen Kontoauszug ein. Die App sucht heraus, was monatlich und was jährlich abgeht.</p><button class="btn" data-a="import">Kontoauszug einlesen</button><button class="btn alt" data-a="add">Von Hand eintragen</button>${S.cfg.sync ? '' : '<button class="btn alt" data-a="join">Mit anderem Handy verbinden</button>'}</section>`;
    const off = offCats(), t = C.totals(live, today(), { ...opts(), off }), skipped = t.cats.filter(c => off.has(c.cat)).length, fc = C.forecast(live, today()), max = Math.max(...fc.map(f => f.base + f.extra), 1);
    const f = fc[pickM];
    const soon = by('fix').filter(x => x.dir === 'out' && x.interval !== 'w' && x.interval !== 1 && x.last).map(x => ({ x, d: C.nextDue(x, today()) })).sort((a, b) => a.d < b.d ? -1 : 1).slice(0, 4);
    return updateBox() + bankBox() + `${hero(t, off, skipped)}
${t.cats.length ? catCard(t.cats, off) : ''}
${t.fixY ? `<section class="card"><h2>Fixkosten der nächsten 12 Monate</h2><div class="legend"><span><i></i>Laufend</span><span><i class="e"></i>Quartal, Halbjahr, Jahr</span></div>
<div class="chart">${fc.map((x, i) => `<button data-a="pickm" data-v="${i}" class="${i === pickM ? 'on' : ''}" aria-label="${mLong(x.month)}: ${eur0(x.base + x.extra)}">${x.extra ? `<i class="e" style="height:${x.extra / max * 92}%"></i>` : ''}<i style="height:${x.base / max * 92}%"></i></button>`).join('')}</div>
<div class="months">${fc.map(x => `<span>${dFmt(x.month + '-01', { month: 'narrow' })}</span>`).join('')}</div>
<div class="tip"><div class="head"><b>${mLong(f.month)}</b><b>${eur(f.base + f.extra)}</b></div>${f.items.length ? f.items.map(i => `<div class="head soft"><span>${esc(i.name)}</span><span>${eur(i.amount)}</span></div>`).join('') : '<span class="soft">Nur laufende Kosten</span>'}</div></section>` : ''}
${soon.length ? `<section class="card"><h2>Nächste größere Zahlungen</h2>${soon.map(({ x, d }) => row(x, dShort(d) + ', ' + C.INTERVALS[x.interval].toLowerCase(), eur(x.amount))).join('')}</section>` : ''}
${bank.has() ? '<button class="btn alt" style="background:var(--card)" data-a="bankrun">Umsätze jetzt holen</button>' : ''}<button class="btn alt" style="background:var(--card)" data-a="import">Kontoauszug einlesen</button>
<p class="soft s" style="padding:12px 4px 0">Alltag ist der Durchschnitt eurer einzelnen Ausgaben aus abgeschlossenen Monaten. Posten ab 500 € werden auf 12 Monate verteilt.</p>`;
  },
  fix() {
    const all = by('fix'), out = all.filter(f => f.dir === 'out'), inc = all.filter(f => f.dir === 'in');
    if (!all.length) return `<section class="card empty"><h2>Noch keine Fixkosten</h2><p class="soft">Miete, Strom, Versicherungen: Trag sie ein oder lies einen Kontoauszug ein.</p><button class="btn" data-a="import">Kontoauszug einlesen</button><button class="btn alt" data-a="add">Von Hand eintragen</button></section>`;
    const grp = (l, iv, title) => {
      const g = l.filter(f => f.interval === iv).sort((a, b) => b.amount - a.amount); if (!g.length) return '';
      return `<section class="card"><div class="head"><h2>${title}</h2><b class="nw">${eur(g.reduce((a, f) => a + f.amount, 0))}</b></div>${g.map(f => row(f, cat(f.cat)[0] + (f.last && iv !== 1 && iv !== 'w' ? ', ' + dShort(C.nextDue(f, today())) : ''), eur(f.amount), iv === 12 ? `<span>${eur(f.amount / 12)} im Monat</span>` : `<span>${eur0(f.amount * C.perYear(iv))} im Jahr</span>`)).join('')}</section>`;
    };
    const order = [1, 12, 6, 3, 2, 'w'];
    return order.map(i => grp(out, i, C.INTERVALS[i])).join('') + order.map(i => grp(inc, i, 'Einnahmen ' + C.INTERVALS[i].toLowerCase())).join('');
  },
  list() {
    const cur = today().slice(0, 7), inM = e => e.date.startsWith(month);
    const ev = C.everyday(live, opts()).filter(inM), inc = C.oneOffIncome(live, opts()).filter(inM), sum = l => l.reduce((a, e) => a + e.amount, 0);
    const items = [...ev.map(e => ({ ...e, s: 1 })), ...inc.map(e => ({ ...e, s: -1 }))].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    let day = '', html = '';
    for (const e of items) {
      if (e.date !== day) { day = e.date; html += `<div class="day">${dFmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</div>`; }
      html += row(e, cat(e.cat)[0] + (e.k === 'tx' ? ', vom Konto' : ''), (e.s < 0 ? '+' : '') + eur(e.amount));
    }
    return `<div class="pager"><button data-a="mon" data-v="-1" aria-label="Voriger Monat">‹</button><h2 style="margin:0">${mLong(month)}</h2><button data-a="mon" data-v="1" aria-label="Nächster Monat" ${month >= cur ? 'disabled' : ''}>›</button></div>
<section class="card"><div class="head"><span>Ausgegeben, ohne Fixkosten</span><b>${eur(sum(ev))}</b></div>${inc.length ? `<div class="head" style="margin-top:8px"><span>Zusätzlich eingenommen</span><b>${eur(sum(inc))}</b></div>` : ''}</section>
${items.length ? `<section class="card" style="padding-top:4px">${html}</section>` : '<section class="card empty"><p class="soft">In diesem Monat ist nichts eingetragen.</p><button class="btn" data-a="add">Eintragen</button></section>'}`;
  },
  more() {
    const v = version(), imps = by('imp').sort((a, b) => a.date < b.date ? 1 : -1);
    const sy = S.cfg.sync
      ? `<p class="soft">${syncErr ? esc(syncErr.message) : 'Beide Handys zeigen dieselben Daten. Alles wird verschlüsselt übertragen.'}</p><button class="btn" data-a="code">Weiteres Handy verbinden</button><button class="btn alt" data-a="syncnow">Jetzt abgleichen</button><button class="btn bad" data-a="unlink">Verbindung auf diesem Handy trennen</button>`
      : '<p class="soft">Ein Handy richtet die Verbindung ein, das andere scannt den Code.</p><button class="btn" data-a="setup">Auf diesem Handy einrichten</button><button class="btn alt" data-a="join">Code vom anderen Handy scannen</button>';
    const learned = [...by('rule'), ...by('rulein')].sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key, 'de'));
    return updateBox() + `<section class="card"><h2>Gemeinsame Daten</h2>${sy}</section>
${bank.section(imps.some(i => i.id.startsWith('ib')))}
<section class="card"><h2>Kontoauszüge</h2><button class="btn" data-a="import">Kontoauszug einlesen</button>${imps.map(i => `<div class="row"><span class="m"><b>${esc(i.name)}</b><span>${dShort(i.date)}, ${i.n} Buchungen</span></span><button class="link" data-a="undo" data-id="${esc(i.id)}">Entfernen</button></div>`).join('')}
<label class="sw row"><span>Bargeldabhebungen als Ausgabe zählen<span class="soft s" style="display:block">Ausschalten, wenn ihr Bareinkäufe einzeln eintragt.</span></span><input type="checkbox" data-c="cash" ${opts().cash ? 'checked' : ''}></label></section>
${learned.length ? `<section class="card"><h2>Gelernte Zuordnungen</h2><p class="soft">Aus euren Korrekturen. Sie gelten für alle neuen Buchungen.</p>${learned.map(l => `<div class="row"><span class="m"><b>${esc(l.name || C.niceName(l.key.toUpperCase()))}</b><span>${cat(l.cat)[1]} ${cat(l.cat)[0]}</span></span><button class="link" data-a="forget" data-id="${esc(l.id)}">Vergessen</button></div>`).join('')}</section>` : ''}
<section class="card"><h2>Sicherung</h2><button class="btn alt" data-a="backup">Sicherung speichern</button><button class="btn alt" data-a="restore">Sicherung laden</button>${by('pic').length ? '<p class="soft s" style="margin:10px 0 0">Die Bilder aus ToDo sind mit dabei.</p>' : ''}</section>
<section class="card"><h2>App</h2><p class="soft">Version ${esc(v.name)}</p>${localStorage.getItem('updmsg') ? `<p class="soft">Letztes Problem beim Update: ${esc(localStorage.getItem('updmsg'))}</p>` : ''}${selfUpdate ? '<button class="btn alt" data-a="chkupd">Nach Update suchen</button>' : ''}</section>`;
  },
};

// ---------- Dialoge ----------
let onClose = null;
function sheet(title, html, { full, close } = {}) {
  if (onClose) onClose(); onClose = close || null;
  const old = $('.sheet'), y = old && old.getAttribute('aria-label') === title ? old.scrollTop : 0; $('#toast').classList.remove('on');
  $('#layer').innerHTML = `<div class="sheet ${full ? 'full' : ''} ${old ? '' : 'in'}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="t"><h1>${esc(title)}</h1><button class="x" data-a="close" aria-label="Schließen">×</button></div>${html}</div>`;
  $('.sheet').scrollTop = y;
}
function closeSheet() { if (onClose) onClose(); onClose = null; R = null; $('#layer').innerHTML = ''; render(); }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3800); }
const confirmSheet = (title, text, btn, fn, no = 'Abbrechen') => { sheet(title, `<p>${esc(text)}</p><button class="btn" data-a="yes">${esc(btn)}</button><button class="btn alt" data-a="close">${esc(no)}</button>`); A.yes = fn; };
window.appBack = () => { if ($('#layer').firstChild) { closeSheet(); return true; } if (area === 'todo' && todo.back()) return true; if (area === 'kauf' && shop.back()) return true;
  if (area === 'haus' && tab !== 'home') { tab = 'home'; render(); return true; } if (area !== 'start') { A.start(); return true; } return false; };

// ---------- Eintragen ----------
let E = null;
const FREQ = [['', 'Einmalig'], ['w', 'Wöchentlich'], [1, 'Monatlich'], [12, 'Jährlich']], FREQ2 = [[2, 'Alle 2 Monate'], [3, 'Vierteljährlich'], [6, 'Halbjährlich']];
function openEntry(rec) {
  if (rec) E = { rec, dir: rec.k === 'tx' ? (rec.amount > 0 ? 'in' : 'out') : rec.dir, iv: rec.k === 'fix' ? rec.interval : '', amount: (Math.abs(rec.amount) / 100).toFixed(2).replace('.', ','), name: rec.name || '', cat: rec.cat, catSet: true, date: rec.k === 'fix' ? rec.last || '' : rec.date };
  else E = { dir: 'out', iv: '', amount: '', name: '', cat: 'lebensmittel', date: today() };
  E.all = true; E.more = FREQ2.some(f => f[0] === E.iv); drawEntry(); if (!rec) $('#e-amt').focus();
}
function drawEntry() {
  const tx = E.rec?.k === 'tx', dis = tx ? 'disabled' : '', chip = ([v, l]) => `<button data-a="iv" data-v="${v}" class="${E.iv === v ? 'on' : ''}" aria-pressed="${E.iv === v}">${l}</button>`;
  sheet(E.rec ? 'Eintrag ändern' : 'Neuer Eintrag', `${tx ? '' : `<div class="seg"><button data-a="dir" data-v="out" aria-pressed="${E.dir === 'out'}" class="${E.dir === 'out' ? 'on' : ''}">Ausgabe</button><button data-a="dir" data-v="in" aria-pressed="${E.dir === 'in'}" class="${E.dir === 'in' ? 'on' : ''}">Einnahme</button></div>`}
<label class="f">Betrag in Euro<input id="e-amt" class="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(E.amount)}" ${dis}></label>
<div class="lab">Wie oft?</div><div class="chips">${FREQ.map(chip).join('')}${E.more ? FREQ2.map(chip).join('') : '<button data-a="ivmore" style="grid-column:1/-1;border-style:dashed">Andere Abstände</button>'}</div>
<label class="f">Bezeichnung<input id="e-name" autocomplete="off" placeholder="${E.dir === 'in' ? 'z. B. Gehalt' : E.iv ? 'z. B. Miete' : 'z. B. Wocheneinkauf'}" value="${esc(E.name)}"></label>
${E.dir === 'in' && !tx ? '' : `<label class="f">Kategorie<select id="e-cat">${Object.entries(C.CATS).filter(([k]) => E.dir === 'in' ? k === 'einnahmen' || k === 'umbuchung' : k !== 'einnahmen').map(([k, [l, i]]) => `<option value="${k}" ${k === E.cat ? 'selected' : ''}>${i} ${l}</option>`).join('')}</select></label>`}
<label class="f">${E.iv ? 'Eine Zahlung am' : 'Datum'}<input id="e-date" type="date" value="${esc(E.date)}" ${dis}></label>
${tx ? `<label class="sw row"><span>Für diesen Händler merken<span class="soft s" style="display:block">Name und Kategorie gelten dann auch für seine anderen Buchungen.</span></span><input type="checkbox" id="e-all" ${E.all ? 'checked' : ''}></label>` : ''}
<div class="stick"><button class="btn" data-a="save">Speichern</button></div>${E.rec ? '<button class="btn bad" data-a="delete">Löschen</button>' : ''}`);
}
function readEntry() { E.amount = $('#e-amt').value; E.name = $('#e-name').value; E.date = $('#e-date').value; if ($('#e-cat')) E.cat = $('#e-cat').value; if ($('#e-all')) E.all = $('#e-all').checked; }
function saveEntry() {
  readEntry(); const amount = Math.abs(C.parseAmount(E.amount) || 0), old = E.rec;
  if (!amount) { toast('Bitte gib einen Betrag ein.'); $('#e-amt').focus(); return; }
  if (!E.iv && !E.date) { toast('Bitte wähle ein Datum.'); return; }
  const c = E.dir === 'in' ? 'einnahmen' : E.cat === 'einnahmen' ? 'sonstiges' : E.cat, name = E.name.trim() || (E.dir === 'in' ? 'Einnahme' : cat(c)[0]);
  if (old?.k === 'tx') {
    const key = old.key, tc = old.amount > 0 ? E.cat : c, { ups, others } = C.correct(live, old, { name, cat: tc, all: E.all });
    if (ups.length > 1) toast(others ? `Gemerkt. Gilt auch für ${others} weitere Buchungen.` : 'Gemerkt für die nächsten Buchungen.');
    if (E.iv) ups.push({ id: 'f' + C.hash([key, E.dir, E.iv, amount].join('|')), k: 'fix', key, dir: E.dir, name, cat: c, amount, interval: E.iv, last: old.date });
    put(...ups);
  } else {
    const base = { dir: E.dir, name, cat: c, amount }, kind = E.iv ? 'fix' : 'exp';
    const rec = kind === 'fix' ? { ...base, k: 'fix', interval: E.iv, last: E.date || null, ...(old?.key ? { key: old.key } : {}) } : { ...base, k: 'exp', date: E.date };
    if (old && old.k !== kind) del(old.id);
    if (old?.k === 'fix' && kind === 'fix') { const ups = C.correctFix(live, old, c); if (ups.length) { put(...ups); toast('Gemerkt für die nächsten Buchungen.'); } }
    put({ ...rec, id: old && old.k === kind ? old.id : uid(kind === 'fix' ? 'm' : 'e') });
  }
  closeSheet(); if (!old) toast('Gespeichert.');
}

// ---------- Kontoauszug ----------
let R = null;
function chooseFile(accept, fn, multiple) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.style.display = 'none'; i.onchange = () => { fn([...i.files]); i.remove(); }; document.body.append(i); i.click(); }
async function readFiles(files) {
  if (!files.length) return;
  sheet('Kontoauszug einlesen', '<p>Die Buchungen werden gelesen. Alles bleibt auf diesem Handy.</p>');
  const imp = uid('i'), news = [], unsure = [], errs = [], notes = []; let dup = 0, sure = false;
  const rules = [...by('rule'), ...by('rulein')];
  for (const f of files) try {
    const buf = new Uint8Array(await f.arrayBuffer()), head = String.fromCharCode(...buf.subarray(0, 1024)); let p;
    if (head.includes('%PDF')) {
      const { pdfWords } = await import('./pdf.js'), words = await pdfWords(buf);
      if (words.length < 5) throw new Error('Diese PDF ist ein Bild ohne lesbaren Text. Lade den Auszug bitte direkt aus dem Online-Banking.');
      p = C.parsePdfWords(words);
    } else if (head.startsWith('PK')) throw new Error('Das ist eine ZIP- oder Excel-Datei. Bitte wähle PDF oder CSV.');
    else { const t = C.decodeText(buf); p = /<(\w+:)?Document/.test(t.slice(0, 2000)) ? C.parseCamt(t) : C.parseCsv(t); }
    if (!p.tx.length) throw new Error('Darin habe ich keine Buchungen erkannt. Lade den Zeitraum bitte als CSV aus dem Online-Banking, das klappt am sichersten.');
    const r = C.newTransactions(p.tx, [...by('tx'), ...news, ...unsure], imp + (files.length > 1 ? files.indexOf(f) : '')); dup += r.dup;
    news.push(...r.list.map(t => C.applyRules(t, rules))); unsure.push(...r.unsure.map(t => C.applyRules(t, rules)));
    if (p.check === true) sure = true;
    if (p.check === false) notes.push(`${f.name}: Die Summe passt nicht zum Kontostand. Vielleicht fehlt eine Buchung oder ein Vorzeichen stimmt nicht.`);
    if (p.guessed) notes.push(`${f.name}: Der Auszug nennt bei ${p.guessed} Buchungen kein Plus oder Minus. Ich habe sie als Ausgaben gelesen, wenn nichts dagegen sprach.`);
  } catch (e) { console.error(e); errs.push(`${f.name}: ${e.name === 'PasswordException' ? 'Diese PDF ist mit einem Passwort geschützt.' : e.message}`); }
  if (!news.length && !unsure.length) { sheet('Kontoauszug einlesen', `${errs.map(e => `<p class="note">${esc(e)}</p>`).join('')}${dup ? '<p>Alle Buchungen aus dieser Datei sind schon da.</p>' : ''}<button class="btn" data-a="import">Andere Datei wählen</button>`); return; }
  const all = [...by('tx'), ...news], m = C.matchSuggestions(C.detect(all), by('fix'), by('ign'));
  R = { imp, news: news.map(t => ({ ...t, imp })), unsure: unsure.map(t => ({ ...t, imp })), dup, errs, notes, sure, name: files.length > 1 ? `${files.length} Dateien` : files[0].name, changed: m.changed, same: m.same, sug: m.neu.map(f => ({ ...f, on: !f.off })) };
  drawReview();
}
// Umsätze direkt von der Bank. Alltägliches übernimmt die App still, bei Neuem oder Unklarem fragt sie vorher.
// Was noch zu prüfen ist, bleibt auch nach einem Neustart liegen.
const waiting = () => S.cfg.bank?.wait;
const bankBox = () => bank.box() + (waiting() ? `<section class="card"><h2>Neue Umsätze von der Bank</h2><p class="soft">Schau kurz drüber, bevor sie zählen.</p><button class="btn" data-a="banklook">Ansehen</button></section>` : '');
function bankReview(got) {
  const rules = [...by('rule'), ...by('rulein')], own = l => l.map(t => (t.cat === 'umbuchung' ? t : C.applyRules(t, rules))), gone = new Set(Object.values(S.recs).filter(r => r.d && r.k === 'tx').map(r => r.id));
  const news = [], unsure = [], imps = []; let dup = 0;
  for (const g of got) {
    const r = C.newTransactions(g.tx, [...by('tx'), ...news, ...unsure], g.id, { same: true, gone: g.first ? null : gone }); dup += r.dup;
    news.push(...own(r.list)); unsure.push(...own(r.unsure)); imps.push({ id: g.id, name: g.label });
  }
  const m = C.matchSuggestions(C.detect([...by('tx'), ...news]), by('fix'), by('ign'));
  return { news, unsure, dup, imps, got, errs: [], notes: [], sure: false, changed: m.changed, same: m.same, sug: m.neu.map(f => ({ ...f, on: !f.off })) };
}
function deliver(got, loud, err) {
  if (!got.length) { if (loud && err) toast(err); return; }
  const r = bankReview(got), n = r.news.length + r.unsure.length;
  const ask = n && (got.some(g => g.first) || r.unsure.length || r.sug.some(s => s.on) || r.changed.some(c => !c.quiet));
  if (!ask && !R) { R = r; save(); if (loud || (n && !err)) toast(err || (n ? `${n === 1 ? '1 neue Buchung' : n + ' neue Buchungen'} von der Bank.` : 'Keine neuen Umsätze.')); return; }
  S.cfg.bank.wait = got; persist(); if (err) r.notes.push(err);
  if (loud && !busy()) { R = r; drawReview(); } else soft();
}
function drawReview() {
  const ds = [...R.news, ...R.unsure].map(t => t.date).sort();
  const line = (s, i) => `<div class="pick ${s.on ? '' : 'off'}"><input type="checkbox" data-c="sug" data-v="${i}" ${s.on ? 'checked' : ''} aria-label="${esc(s.name)} übernehmen"><div class="m"><b>${esc(s.name)}</b><span class="${s.sure ? '' : 'chk'}">${s.sure ? `${s.n} Mal ${s.dir === 'in' ? 'eingegangen' : 'abgebucht'}` : 'Bitte prüfen'}</span></div><div class="a">${eur(s.amount)}<br><select data-c="sugiv" data-v="${i}" aria-label="Wie oft">${['w', 1, 2, 3, 6, 12].map(v => `<option value="${v}" ${v === s.interval ? 'selected' : ''}>${C.INTERVALS[v]}</option>`).join('')}</select></div></div>`;
  const idx = R.sug.map((s, i) => [s, i]), sec = (t, l) => l.length ? `<section class="card"><h2>${t}</h2>${l.map(x => line(...x)).join('')}</section>` : '';
  const ch = R.changed.filter(c => !c.quiet), out = idx.filter(([s]) => s.dir === 'out');
  sheet('Das habe ich gefunden', `<div class="body">${[...R.errs, ...R.notes].map(e => `<p class="note">${esc(e)}</p>`).join('')}
<p class="note ok">${R.news.length} neue Buchungen vom ${dShort(ds[0])} bis ${dShort(ds[ds.length - 1])}.${R.dup ? ` ${R.dup} waren schon da.` : ''}${R.sure ? ' Die Summe passt zum Kontostand.' : ''}</p>
${R.unsure.length ? `<section class="card"><h2>Schon vorhanden?</h2><p class="soft">Gleicher Tag, Händler und Betrag wie eine Buchung, die schon da ist. Setz den Haken, wenn es eine weitere Zahlung war.</p>${R.unsure.map((t, i) => `<div class="pick ${t.on ? '' : 'off'}"><input type="checkbox" data-c="twin" data-v="${i}" ${t.on ? 'checked' : ''} aria-label="${esc(t.name)} vom ${dShort(t.date)} zusätzlich zählen"><div class="m"><b>${esc(t.name)}</b><span>${dShort(t.date)}</span></div><div class="a">${eur(Math.abs(t.amount))}</div></div>`).join('')}</section>` : ''}
${sec('Monatliche Kosten', out.filter(([s]) => s.interval === 1 || s.interval === 'w'))}${sec('Jährliche Kosten', out.filter(([s]) => s.interval === 12))}${sec('Mehrmals im Jahr', out.filter(([s]) => [2, 3, 6].includes(s.interval)))}${sec('Regelmäßige Einnahmen', idx.filter(([s]) => s.dir === 'in'))}
${ch.length ? `<section class="card"><h2>Betrag hat sich geändert</h2>${ch.map(c => `<div class="row"><span class="m"><b>${esc(c.fix.name)}</b><span>bisher ${eur(c.fix.amount)}</span></span><span class="a">${eur(c.f.amount)}</span></div>`).join('')}</section>` : ''}
${!R.sug.length && !ch.length ? '<section class="card"><p style="margin:0">Keine neuen regelmäßigen Kosten. Ein Auszug über mehrere Monate hilft beim Erkennen.</p></section>' : ''}
<p class="soft s" style="padding:0 4px">Alles andere, zum Beispiel Einkäufe, steht danach unter Buchungen.</p></div><div class="foot"><button class="btn" data-a="accept">Übernehmen</button></div>`, { full: true });
}
function save() {
  const extra = R.unsure.filter(t => t.on).map(({ on, ...t }) => t), n = R.news.length + extra.length;
  const add = [...R.news, ...extra, ...(!n ? [] : R.imps ? R.imps.map(i => ({ ...i, k: 'imp', date: today(), n: [...by('tx'), ...R.news, ...extra].filter(t => t.imp === i.id).length })).filter(i => i.n) : [{ id: R.imp, k: 'imp', name: R.name, date: today(), n }])], ign = by('ign'), gone = [];
  for (const s of R.sug) {
    const gid = 'g' + C.hash(s.key + s.dir);
    if (s.on) { add.push({ id: 'f' + C.hash([s.key, s.dir, s.interval, s.amount].join('|')), k: 'fix', key: s.key, dir: s.dir, name: s.name, cat: s.cat, amount: s.amount, interval: s.interval, last: s.last }); if (ign.some(g => g.id === gid)) gone.push(gid); }
    else add.push({ id: gid, k: 'ign', key: s.key, dir: s.dir });
  }
  for (const { fix, f } of R.changed) add.push({ ...fix, key: f.key, amount: f.amount, last: f.last });
  if (R.got) { bank.done(R.got); delete S.cfg.bank?.wait; }
  put(...add); if (gone.length) del(...gone);
  R = null;
}
function accept() {
  save(); tab = 'home'; area = 'haus'; closeSheet(); $('#view').scrollTop = 0; toast('Übernommen.');
}
async function takeShared() {
  let j; while (N && (j = N.takeShared())) { const d = JSON.parse(j); await readFiles([new File([Uint8Array.from(atob(d.data), c => c.charCodeAt(0))], d.name)]); }
}

// ---------- Verbinden ----------
const TOKEN_URL = `https://github.com/settings/personal-access-tokens/new?name=Haushalt-App&description=Gemeinsame%20Daten&expires_in=none&contents=write`;
function setup() {
  sheet('Gemeinsame Daten einrichten', `<p>Das machst du einmal auf einem Handy. Du brauchst dein GitHub-Konto.</p><ol><li><button class="link" data-a="open" data-v="${TOKEN_URL}">GitHub öffnen</button> und anmelden.</li><li>Bei „Repository access“ <b>Only select repositories</b> wählen, dann <b>${DATA_REPO.split('/')[1]}</b>.</li><li>Unten auf <b>Generate token</b> tippen und den Schlüssel kopieren.</li><li>Hier einfügen.</li></ol>
<label class="f">Schlüssel von GitHub<input id="tok" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label><button class="btn" data-a="dosetup">Verbinden</button>`);
}
async function connect(cfg, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Verbinde …'; }
  try {
    await Y.testAccess(cfg);
    await Y.sync(cfg, () => S.recs, m => { S.recs = m; persist(); });
    S.cfg.sync = cfg; S.cfg.up = {}; persist(); syncErr = null; queueSync(); lastSync = Date.now(); return true;
  } catch (e) {
    console.error(e); toast(e.code === 'schluessel' ? 'Dort liegen schon gemeinsame Daten. Verbinde dieses Handy mit dem Code vom anderen Handy.' : e.message);
    if (btn) { btn.disabled = false; btn.textContent = 'Verbinden'; } return false;
  }
}
function showCode() {
  const code = Y.makeCode(S.cfg.sync), q = qrcode(0, 'L'); q.addData(code); q.make();
  sheet('Weiteres Handy verbinden', `<p>Öffne auf dem anderen Handy die App, tippe unten auf „Mehr“, dann auf „Code vom anderen Handy scannen“.</p><div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div><p class="soft s">Der Code ist der Schlüssel zu euren Daten. Zeig ihn sonst niemandem und bewahr eine Kopie sicher auf, falls beide Handys verloren gehen.</p><button class="btn alt" data-a="sharecode">Code als Text teilen</button>`);
}
async function join() {
  let stop = false, stream;
  sheet('Mit anderem Handy verbinden', `<p>Auf dem anderen Handy: Mehr, dann „Weiteres Handy verbinden“.</p><video id="cam" playsinline muted></video><label class="f">Oder Code einfügen<input id="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="HH1.…"></label><button class="btn" data-a="dojoin">Verbinden</button>`, { close: () => { stop = true; stream?.getTracks().forEach(t => t.stop()); } });
  const v = $('#cam');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
    if (stop) { stream.getTracks().forEach(t => t.stop()); return; }
    v.srcObject = stream; await v.play();
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    while (!stop) {
      await new Promise(r => setTimeout(r, 160)); if (stop || !v.videoWidth) continue;
      const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)); cv.width = v.videoWidth * k; cv.height = v.videoHeight * k; g.drawImage(v, 0, 0, cv.width, cv.height);
      const hit = window.jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height), c = hit && Y.readCode(hit.data);
      if (c) { stop = true; await joined(c); return; }
    }
  } catch (e) { if (!stop) v.remove(); }
}
async function joined(c, btn) { if (await connect(c, btn)) { tab = 'home'; area = 'start'; closeSheet(); toast('Verbunden. Ihr seht jetzt dieselben Daten.'); } else if (!btn) closeSheet(); }

// ---------- Aktionen ----------
const A = {
  start: () => { todo.flush(); shop.flush(); area = 'start'; render(); $('#view').scrollTop = 0; }, haus: () => { area = 'haus'; tab = 'home'; render(); $('#view').scrollTop = 0; },
  go: e => { area = 'haus'; tab = e.v; render(); $('#view').scrollTop = 0; }, add: () => openEntry(), close: closeSheet,
  edit: e => { const r = S.recs[e.id]; if (r && !r.d) openEntry(r); },
  dir: e => { readEntry(); E.dir = e.v; drawEntry(); }, iv: e => { readEntry(); E.iv = e.v === '' || e.v === 'w' ? e.v : +e.v; drawEntry(); }, ivmore: () => { readEntry(); E.more = true; drawEntry(); },
  save: saveEntry,
  delete: () => { const r = E.rec; del(r.id); if (r.k === 'fix' && r.key) put({ id: 'g' + C.hash(r.key + r.dir), k: 'ign', key: r.key, dir: r.dir }); closeSheet(); toast('Gelöscht.'); },
  herov: e => { heroV = e.v; redraw(); }, herom: e => { heroM = e.v; redraw(); },
  mon: e => { month = C.addMonths(month + '-01', +e.v).slice(0, 7); render(); }, pickm: e => { pickM = +e.v; redraw(); },
  cat: e => {
    const fx = by('fix').filter(f => f.dir === 'out' && f.cat === e.v), ev = C.everyday(live, opts()).filter(x => x.cat === e.v).slice(0, 40);
    sheet(cat(e.v)[0], (fx.length ? `<h3>Fixkosten</h3>${fx.map(f => row(f, C.INTERVALS[f.interval], eur(f.amount))).join('')}` : '') + (ev.length ? `<h3 style="margin-top:14px">Letzte Buchungen</h3>${ev.map(x => row(x, dShort(x.date), eur(x.amount))).join('')}` : ''));
  },
  income: () => {
    const fx = by('fix').filter(f => f.dir === 'in').sort((a, b) => b.amount - a.amount), months = new Map();
    for (const e of C.received(live, today())) { const m = e.date.slice(0, 7); months.has(m) ? months.get(m).push(e) : months.set(m, [e]); }
    const how = e => e.plan ? ', laut Eintrag' : e.k === 'tx' ? ', vom Konto' : '';
    sheet('Einnahmen', [...months].map(([m, l]) => `<section class="inc"><div class="head"><h3>${mLong(m)}</h3><b class="nw">${eur(l.reduce((a, e) => a + e.amount, 0))}</b></div>${l.map(e => row(e, dFmt(e.date, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) + how(e), eur(e.amount))).join('')}</section>`).join('')
      + (fx.length ? `<section class="inc"><h3>Regelmäßig</h3>${fx.map(f => row(f, C.INTERVALS[f.interval] + (f.last ? ', nächste am ' + dFmt(C.nextDue(f, today()), { day: '2-digit', month: '2-digit' }) : ', ohne Datum'), eur(f.amount))).join('')}</section>` : ''));
  },
  import: () => chooseFile('*/*', readFiles, true), accept,
  undo: e => { const i = S.recs[e.id]; confirmSheet('Kontoauszug entfernen?', `Die Buchungen aus „${i.name}“ verschwinden auf beiden Handys. Übernommene Fixkosten bleiben.`, 'Entfernen', () => { del(i.id, ...by('tx').filter(t => t.imp === i.id).map(t => t.id)); if (i.id.startsWith('ib')) bank.drop(i.id); closeSheet(); }); },
  banklook: () => { if (waiting()) { R = bankReview(waiting()); drawReview(); } },
  forget: e => { const l = S.recs[e.id]; confirmSheet('Zuordnung vergessen?', 'Die App ordnet die Buchungen dieses Händlers dann wieder selbst zu.', 'Vergessen', () => { const ups = C.forget(live, l); del(l.id); if (ups.length) put(...ups); closeSheet(); }); },
  setup, join, code: showCode, open: e => (N ? N.openUrl(e.v) : window.open(e.v)),
  dosetup: async (e, b) => { const token = $('#tok').value.trim(); if (!/^(github_pat_|ghp_)\w+$/.test(token)) return toast('Das sieht nicht wie ein GitHub-Schlüssel aus.'); if (await connect({ repo: DATA_REPO, token, key: Y.newKey() }, b)) { closeSheet(); showCode(); } },
  dojoin: (e, b) => { const c = Y.readCode($('#code').value); c ? joined(c, b) : toast('Dieser Code ist nicht vollständig.'); },
  sharecode: () => { const c = Y.makeCode(S.cfg.sync); N ? N.share(c) : navigator.clipboard.writeText(c); },
  syncnow: async () => { await doSync(); render(); toast(syncErr ? syncErr.message : 'Abgeglichen.'); },
  unlink: () => confirmSheet('Verbindung trennen?', 'Die Daten bleiben auf diesem Handy, neue Einträge kommen aber nicht mehr beim anderen an.', 'Trennen', () => { delete S.cfg.sync; syncErr = null; persist(); closeSheet(); }),
  backup: () => {
    const s = JSON.stringify({ haushalt: 1, recs: S.recs }), n = `haushalt-${today()}.json`, have = new Set(pics.list()), all = by('pic'), ids = all.map(p => p.id).filter(i => have.has(i));
    if (ids.length < all.length) toast(`${all.length - ids.length === 1 ? 'Ein Bild fehlt' : all.length - ids.length + ' Bilder fehlen'} in der Sicherung, weil dieses Handy es noch nicht geladen hat.`);
    if (N) return N.exportFile(n, s, JSON.stringify(ids));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s.slice(0, -1), ',"pics":{', ids.map(i => `\n"${i}":"${pics.read(i)}"`).join(','), '\n}}'])); a.download = n; a.click();
  },
  restore: () => chooseFile('*/*', async ([f]) => {
    if (!f) return; toast('Sicherung wird geladen …');
    let n = 0, bad = 0;
    try {
      await C.readBackup(f.stream(), recs => { S.recs = C.merge(S.recs, recs); persist(); }, (id, b) => { const r = S.recs[id]; if (r?.k === 'pic' && !r.d && !pics.list().includes(id)) pics.save(id, b) ? n++ : bad++; });
      toast(bad ? `${bad} Bilder ließen sich nicht speichern. Ist der Speicher voll?` : n ? `Sicherung mit ${n === 1 ? '1 Bild' : n + ' Bildern'} geladen.` : 'Sicherung geladen.');
    } catch (e) { console.error(e); toast(e.teil ? 'Die Sicherung ist unvollständig. Einträge sind geladen, einige Bilder fehlen.' : 'Das ist keine Sicherung dieser App.'); }
    queueSync(); render();
  }),
  chkupd: () => checkUpdate(true), update: async () => { await checkUpdate(true); if (!upd) return; if (webOnly()) N.updateWeb(upd.web, upd.sig); else if (N) N.update(upd.url); else window.open(upd.url); },
};
todo = createTodo({ $, esc, S: () => S, N, by, put, del, uid, today, toast, confirmSheet, closeSheet, render, soft, chooseFile, pics, show: () => { area = 'todo'; } });
bank = createBank({ N, S: () => S, persist, esc, toast, sheet, closeSheet, confirmSheet, today, dShort, soft, deliver });
shop = createShop({ $, esc, S: () => S, N, by, put, del, uid, today, toast, sheet, closeSheet, confirmSheet, render, soft, eur, dShort, show: () => { area = 'kauf'; }, active: () => area === 'kauf' });
Object.assign(A, todo.actions, bank.actions, shop.actions);
document.addEventListener('click', ev => {
  if (ev.target.id === 'layer' && !R) return closeSheet();
  const b = ev.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]({ v: b.dataset.v, id: b.dataset.id }, b);
});
document.addEventListener('change', ev => {
  const t = ev.target, c = t.dataset.c;
  if (c === 'cash') { S.cfg.cash = t.checked; persist(); }
  if (c === 'cathide') {
    const v = t.dataset.v, id = 'hide-' + v;
    if (t.checked) del(id); else put({ id, k: 'hide', cat: v });
    redraw();
  }
  if (c === 'twin') { R.unsure[t.dataset.v].on = t.checked; t.closest('.pick').classList.toggle('off', !t.checked); }
  if (c === 'sug') { R.sug[t.dataset.v].on = t.checked; t.closest('.pick').classList.toggle('off', !t.checked); }
  if (c === 'sugiv') { const s = R.sug[t.dataset.v]; s.interval = t.value === 'w' ? 'w' : +t.value; s.sure = true; }
  if (t.id === 'e-cat') E.catSet = true;
  if (t.id === 'e-name' && !E.catSet && E.dir === 'out' && t.value) { const g = C.categorize(t.value, '', -1); if (g !== 'sonstiges') { E.cat = g; $('#e-cat').value = g; } }
});

render(); window.appReady = true; doSync(); checkUpdate(); takeShared(); todo.takePhotos(true); todo.remindersToPhone(); todo.openFromPhone(); greetUpdate(); bank.back(); bank.run();
