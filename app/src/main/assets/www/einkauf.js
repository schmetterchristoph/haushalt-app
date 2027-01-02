// Einkaufszettel: gemeinsame Liste, Standardgerichte, Wochenplan und Vorschläge aus euren Einkäufen.
// Datensätze im gemeinsamen Bestand: kauf (Zettel, st = Markt), ware (Gelerntes je Artikel, st = zuletzt gewählter Markt), gericht, plan (Wochenplan), weg (Reihenfolge im Markt).
import * as W from './waren.js';
import { photo } from './bild.js';
import * as B from './bon.js';
import { icon, shrink } from './todo.js';

export function createShop(x) {
  const { $, esc, S, by, put, del, today, toast, sheet, closeSheet, confirmSheet, render, dShort, uid, N, pics, chooseFile, eur } = x;
  let tab = 'liste', meal = null, picked = new Map(), have = null, open = null, typing = '', fresh = null, week = 0, planDay = '', mkt = W.STORE, held = '', find = '', press = null, swallow = 0, bon = null, reading = false;
  const get = (id, k) => { const r = S().recs[id]; return r && !r.d && r.k === k ? r : null; };
  const items = () => by('kauf'), wares = () => by('ware'), ware = key => get(W.wareId(key), 'ware');
  const names = () => new Map([...by('kauf'), ...by('ware')].map(r => [r.key, r.name]));
  const learn = (key, name, patch) => { const w = ware(key) || { id: W.wareId(key), k: 'ware', key, name, b: [] }; return { ...w, ...(typeof patch === 'function' ? patch(w) : patch) }; };
  const aisle = (key, name) => ware(key)?.cat || W.aisleOf(name);

  const stOf = o => (W.STORES[o?.st] ? o.st : W.STORE), storeName = s => W.STORES[s];
  const storeOpts = on => Object.entries(W.STORES).map(([k, n]) => `<option value="${k}" ${k === on ? 'selected' : ''}>${n}</option>`).join('');
  // Zwischengespeicherte Preise aus Fassungen bis 1.0.27
  for (const k of ['aldi', 'gemeldet', 'gemeldetAt', 'markt']) localStorage.removeItem(k);

  // ---------- Zettel ----------
  // st: von Hand gewählter Markt. Ohne Auswahl (Gerichte, Vorschläge) gilt der zuletzt gewählte, sonst Aldi.
  function add(name, amts = [], extra = {}, st = '') {
    const key = W.keyOf(name); if (!key) return null; const id = W.itemId(key), o = get(id, 'kauf'), known = ware(key);
    if (o && !o.done) {
      if (!amts.length && !extra.from) {
        fresh = id; if (!st || st === W.STORE || st === stOf(o)) { toast(`${o.name} steht schon bei ${storeName(stOf(o))}.`); return o; }
        setStore(o, st); toast(`${o.name} steht jetzt bei ${storeName(st)}.`); return get(id, 'kauf');
      }
      const r = { ...o, amts: W.addAmts(o.amts?.length || !extra.from ? (o.amts?.length ? o.amts : [{ v: 1, u: '' }]) : [], amts), from: [...new Set([...(o.from || []), ...(extra.from || [])])] }; put(r); fresh = id; return r;
    }
    const r = { id, k: 'kauf', key, name: known?.name || W.properName(name), amts, at: Date.now(), ...extra, st: st || stOf(known) }; put(r, ...(st && st !== stOf(known) ? [learn(key, r.name, { st })] : [])); fresh = id; return r;
  }
  function setStore(i, st) { put({ ...i, st }, learn(i.key, i.name, { st })); }
  function tick(id) {
    const i = get(id, 'kauf'); if (!i) return; const done = !i.done, day = done ? today() : i.day || today();
    put({ ...i, done: done ? Date.now() : 0, day: done ? day : '', ...(i.p ? { p: 0 } : {}) }, learn(i.key, i.name, w => W.bought(w, day, done)));
  }
  // Abgehaktes von gestern räumt die App selbst weg.
  function tidy() { const old = items().filter(i => i.done && Date.now() - i.done > 18 * 36e5); if (old.length) finish(old); const lim = W.weekOf(today(), -26)[0], ol = plans().filter(p => p.day < lim); if (ol.length) del(...ol.map(p => p.id)); }
  const wayOf = st => get('weg-' + st, 'weg') || get('weg-alle', 'weg');
  function finish(l) {
    const ways = {}; for (const i of [...l].sort((a, b) => a.done - b.done)) (ways[stOf(i)] = ways[stOf(i)] || []).push(aisle(i.key, i.name));
    for (const [st, seq] of Object.entries(ways)) { const o = wayOf(st), w = W.learnWay(o, seq); if (w && w !== o) put({ ...w, id: 'weg-' + st, k: 'weg' }); }
    del(...l.map(i => i.id));
  }

  function row(i) {
    const sub = [i.done && W.amtText(i.amts), ...(i.from || [])].filter(Boolean).join(', ');
    return `<div class="kr ${i.done ? 'on' : ''} ${i.id === fresh ? 'new' : ''} ${i.id === held ? 'held' : ''}" data-i="${esc(i.id)}"><button class="kc" role="checkbox" aria-checked="${!!i.done}" data-a="ktick" data-id="${esc(i.id)}" aria-label="${esc(i.name)} abhaken"><i>${icon('check')}</i></button><button class="kb" data-a="kopen" data-id="${esc(i.id)}">${thumb(i.key)}<span class="m"><b>${esc(i.name)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</span>${i.done && i.p ? `<em class="kp">${eur(i.p)}</em>` : ''}</button>${i.done || i.id === held ? '' : qtyBtn('kqty', i.id, i)}${i.id === held ? `<button class="kx" data-a="kxdel" data-id="${esc(i.id)}" aria-label="${esc(i.name)} löschen">Löschen</button>` : ''}</div>`;
  }
  function group(l, st) {
    const m = new Map(W.aisleOrder(wayOf(st)).map(a => [a, []])); for (const i of l) m.get(aisle(i.key, i.name)).push(i);
    return [...m].filter(e => e[1].length).map(([a, g]) => `<h3 class="kh">${W.AISLES[a][1]} ${W.AISLES[a][0]}</h3>${g.sort((p, q) => p.name.localeCompare(q.name, 'de')).map(row).join('')}`).join('');
  }
  function list() {
    const all = items(), openL = all.filter(i => !i.done), done = all.filter(i => i.done).sort((a, b) => b.done - a.done), on = new Set(all.map(i => i.key)), nm = names();
    const sug = W.forecast(wares(), on, today()), sugH = sug.length ? `<section class="ks"><h3>Braucht ihr das wieder?</h3><div>${sug.map(s => `<button data-a="ksug" data-id="${esc(s.w.id)}">${thumb(s.w.key, icon('add'))}<span><b>${esc(s.w.name)}</b><small>${esc(s.mit ? `${s.why} ${nm.get(s.mit) || ''}` : s.why)}</small></span></button>`).join('')}</div></section>` : '';
    if (!all.length) return `${sugH}<section class="tempty kempty"><div class="slip" aria-hidden="true"><i></i><i></i><i></i></div><h2>Der Zettel ist leer</h2><p class="soft">Tippt unten ein, was fehlt. Die Menge stellt ihr danach am Artikel ein. ${wares().length ? '' : 'Die App merkt sich, was ihr kauft, und schlägt es rechtzeitig wieder vor.'}</p></section>${bonBtn()}`;
    const parts = Object.keys(W.STORES).map(st => [st, openL.filter(i => stOf(i) === st)]).filter(e => e[1].length);
    return `<label class="kfind">${icon('search')}<input id="k-find" type="text" autocomplete="off" autocorrect="off" enterkeyhint="search" placeholder="Auf dem Zettel suchen" aria-label="Auf dem Zettel suchen" value="${esc(find)}"><button id="k-clear" data-a="kclear" aria-label="Suche leeren" hidden>×</button></label><p id="k-hits" class="soft tnone" role="status" hidden></p>` + sugH + parts.map(([st, l]) => `<section class="zettel"><h2 class="ms">${storeName(st)} <small>${l.length}</small></h2>${group(l, st)}</section>`).join('') + (parts.length ? '' : '<section class="zettel"><p class="soft tnone">Alles im Wagen.</p></section>') + `${done.length ? `<section class="zettel"><h2 class="ms">Im Wagen <small>${done.length}</small>${done.some(i => i.p) ? `<em class="kp">${eur(done.reduce((s, i) => s + (i.p || 0), 0))}</em>` : ''}</h2>${done.map(row).join('')}<button class="btn" data-a="kfin">Einkauf abschließen</button></section>` : ''}${bonBtn()}`;
  }

  // ---------- Quittung ----------
  // Gelesen wird auf dem Handy. Zur Wahl stehen die Artikel auf dem Zettel und was in den letzten Tagen gekauft wurde.
  const bonArts = () => {
    const from = W.dayBefore(today(), 3), on = new Map(items().map(i => [i.key, { key: i.key, name: i.name, now: !!i.done, q: ware(i.key)?.q }]));
    for (const w of wares()) if (!on.has(w.key) && (w.b || []).some(d => d >= from)) on.set(w.key, { key: w.key, name: w.name, now: true, q: w.q }); return [...on.values()];
  };
  const bonBtn = () => (N && (items().length || bonArts().length) ? `<button class="btn alt kbon" data-a="kbon">${icon('cam')}Quittung scannen</button>` : '');
  const bonPick = `<button class="btn" data-a="kbonpic" data-v="cam">Mit der Kamera</button><button class="btn alt" data-a="kbonpic" data-v="gal">Aus der Galerie</button>`;
  const bonStart = why => sheet('Quittung scannen', `<p>${why || 'Legt die Quittung glatt hin und fotografiert sie gerade von oben, möglichst nah. Die App liest die Preise und ordnet sie euren Artikeln zu.'}</p>${bonPick}`);
  function bonRead() { reading = true; sheet('Quittung scannen', '<p role="status">Die Quittung wird gelesen …</p>', { close: () => { reading = false; } }); }
  function bonText(d) {
    if (!reading) return; reading = false; const r = B.parse(B.toRows(d?.l || [])); if (!r.l.length) return bonStart('Auf dem Foto waren keine Preise zu erkennen. Versucht es noch einmal mit mehr Licht und etwas näher dran.');
    const no = bonNo(), l = B.assign(r.l, bonArts(), W.known()).map(e => (no.includes(e.k) ? { ...e, key: '', art: '' } : e)); bon = { ...r, l, was: new Map() }; bonSave(); bonSheet();
  }
  // Posten, die zu „Keiner davon“ korrigiert wurden
  const bonNo = () => JSON.parse(localStorage.getItem('bonnein') || '[]');
  const bonRow = (e, n) => `<button class="hv" data-a="kbonrow" data-v="${n}"><span><b>${esc(e.art || e.name)}</b>${e.art || e.n > 1 ? `<small>${esc([e.art && e.name, e.n > 1 && `${e.n} Stück`, e.key && e.weak && 'vermutlich'].filter(Boolean).join(', '))}</small>` : ''}</span><em>${eur(e.c)}</em></button>`;
  function bonSheet() {
    const l = bon.l.map((e, n) => [e, n]), yes = l.filter(([e]) => e.key), no = l.filter(([e]) => !e.key);
    sheet(bon.st ? `Quittung ${storeName(bon.st)}` : 'Quittung', `<p class="soft">${yes.length ? 'Die Preise sind eingetragen. Stimmt etwas nicht, tippt es an. Die App merkt sich eure Korrektur.' : 'Die App kennt keinen dieser Artikel. Tippt einen Posten an, um ihn zuzuordnen.'}</p>${yes.map(([e, n]) => bonRow(e, n)).join('')}${no.length ? `<details class="kbno" ${yes.length && !bon.rest ? '' : 'open'}><summary>${no.length === 1 ? '1 Posten' : `${no.length} Posten`} ohne Artikel</summary>${no.map(([e, n]) => bonRow(e, n)).join('')}</details>` : ''}<div class="stick"><button class="btn" data-a="kbonok">Fertig</button></div>`);
  }
  function bonRowSheet(n) {
    const e = bon.l[n], l = bonArts().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    sheet('Welcher Artikel ist das?', `<p><b>${esc(e.name)}</b>, ${eur(e.c)}</p>${[{ key: '', name: 'Keiner davon' }, ...l].map(a => `<button class="hv ${a.key === e.key ? 'on' : ''}" data-a="kbonset" data-id="${n}" data-v="${esc(a.key)}" aria-pressed="${a.key === e.key}"><i>${icon('check')}</i><span><b>${esc(a.name)}</b></span></button>`).join('')}`);
  }
  /** Trägt die Zuordnung ein. Nach einer Korrektur läuft es noch einmal, dann ausgehend vom Stand vor der Quittung (bon.was). */
  function bonSave() {
    const sum = new Map(), out = new Map(), was = id => { if (!bon.was.has(id)) { const r = S().recs[id]; bon.was.set(id, r && !r.d ? r : null); } return bon.was.get(id); };
    for (const e of bon.l) if (e.key) { const o = sum.get(e.key) || { c: 0, n: 0, q: [], name: e.art }; o.c += e.c; o.n += e.n; if (e.man) o.q.push(e.k); sum.set(e.key, o); }
    // Eine Korrektur gilt auch künftig: Der Name auf der Quittung gehört dann nur noch zu diesem Artikel.
    const fixed = new Set(bon.l.filter(e => e.man).map(e => e.k)), free = q => (q || []).filter(k => !fixed.has(k));
    for (const w of wares()) if (!sum.has(w.key) && w.q?.some(k => fixed.has(k))) { const o = was(w.id) || w; out.set(w.id, { ...o, q: free(o.q) }); }
    for (const [key, o] of sum) {
      const id = W.itemId(key), wid = W.wareId(key), i = was(id), w = was(wid), day = i?.day || today(), fromList = !!i || !w?.b?.some(d => d >= W.dayBefore(today(), 3));
      // Steht es auf der Quittung, ist es gekauft, auch wenn es nicht auf dem Zettel stand.
      if (fromList) out.set(id, { ...(i || { id, k: 'kauf', key, name: w?.name || o.name, amts: [], at: Date.now(), st: bon.st || stOf(w) }), p: o.c, done: i?.done || Date.now(), day });
      const n = w || { id: wid, k: 'ware', key, name: i?.name || o.name, b: [] };
      out.set(wid, { ...n, ...(fromList && !i?.done ? W.bought(n, day) : {}), pr: { c: Math.round(o.c / o.n), st: bon.st, d: today() }, q: [...free(n.q), ...o.q].slice(-12) });
    }
    const gone = []; for (const [id, r] of bon.was) if (!out.has(id)) { if (r) out.set(id, r); else if (S().recs[id] && !S().recs[id].d) gone.push(id); }
    if (out.size) put(...out.values()); if (gone.length) del(...gone); render();
  }

  // ---------- Gerichte ----------
  const mealP = m => picked.get(m.id) || m.p || 2;
  function meals() {
    const l = by('gericht').sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (!l.length) return `<section class="tempty kempty"><div class="slip" aria-hidden="true"><i></i><i></i><i></i></div><h2>Noch keine Gerichte</h2><p class="soft">Speichert eure Standardgerichte einmal mit ihren Zutaten. Danach macht die App aus mehreren Gerichten eine gemeinsame Einkaufsliste.</p><button class="btn" data-a="kmnew">Erstes Gericht anlegen</button></section>`;
    return `<p class="soft kinfo">Tippt an, was ihr kochen wollt.</p>${l.map(m => { const on = picked.has(m.id); return `<article class="km ${on ? 'on' : ''}"><button class="kmb" data-a="kmpick" data-id="${esc(m.id)}" aria-pressed="${on}"><i>${icon('check')}</i><span><b>${esc(m.name)}</b><small>${(m.z || []).map(z => esc(z.name)).join(', ') || 'Noch keine Zutaten'}</small></span></button><div class="kmf">${on ? stepper('kmp', m.id, mealP(m)) : `<span class="soft s">Für ${m.p || 2} ${(m.p || 2) === 1 ? 'Person' : 'Personen'}</span>`}<button class="link" data-a="kmedit" data-id="${esc(m.id)}">Bearbeiten</button></div></article>`; }).join('')}<button class="btn alt" style="background:var(--card)" data-a="kmnew">Neues Gericht</button>`;
  }
  const stepper = (a, id, n) => `<span class="st"><button data-a="${a}" data-id="${esc(id)}" data-v="-1" aria-label="Eine Person weniger" ${n <= 1 ? 'disabled' : ''}>−</button><b>${n} ${n === 1 ? 'Person' : 'Personen'}</b><button data-a="${a}" data-id="${esc(id)}" data-v="1" aria-label="Eine Person mehr">+</button></span>`;
  function mealView(m) {
    return `<section class="card"><label class="f">Name<input id="k-mname" maxlength="80" autocomplete="off" value="${esc(m.name)}" placeholder="z. B. Spaghetti Bolognese"></label>${stepper('kmbase', m.id, m.p || 2)}<p class="soft s" style="margin:8px 0 0">Für so viele Personen gelten die Mengen.</p></section>
<section class="card"><h2>Zutaten${m.z?.length ? ` <small>${m.z.length}</small>` : ''}</h2>${(m.z || []).map((z, n) => `<div class="sub kz"><span class="ki">${W.AISLES[aisle(W.keyOf(z.name), z.name)][1]}</span><b>${esc(z.name)}</b>${qtyBtn('kzqty', n, z)}<button class="sx" data-a="kzdel" data-v="${n}" aria-label="${esc(z.name)} entfernen">${icon('x')}</button></div>`).join('') || '<p class="soft">Tippt unten die Zutaten ein. Die Menge stellt ihr danach daneben ein.</p>'}</section>
<button class="btn" data-a="kback">Fertig</button><button class="btn bad" data-a="kmdel">Gericht löschen</button>`;
  }
  function haveSheet() {
    const l = have.l, n = l.filter(z => !z.have).length;
    sheet('Was habt ihr schon?', `<p class="soft">Tippt an, was noch da ist. Das kommt nicht auf den Zettel.</p>${l.map((z, k) => `<button class="hv ${z.have ? 'on' : ''}" data-a="khave" data-v="${k}" role="checkbox" aria-checked="${!!z.have}"><i>${icon('check')}</i><span><b>${esc(z.name)}</b><small>${esc([W.amtText(z.amts), z.from.join(', ')].filter(Boolean).join(', '))}</small></span><em>${z.have ? 'Haben wir' : ''}</em></button>`).join('')}<div class="stick"><button class="btn" data-a="khok">${n ? `${n} ${n === 1 ? 'Zutat' : 'Zutaten'} auf den Zettel` : 'Alles da, nichts einkaufen'}</button></div>`);
  }

  // ---------- Wochenplan ----------
  const plans = () => by('plan'), dayName = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long' }), dayNum = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  const mealOf = p => p.g && get(p.g, 'gericht'), buyable = () => W.toBuy(plans(), W.weekOf(today(), week), today()).filter(p => mealOf(p)?.z?.length);
  function planView() {
    const days = W.weekOf(today(), week), l = plans();
    return `<div class="kwk"><button data-a="kweek" data-v="-1" aria-label="Woche zurück" ${week <= -1 ? 'disabled' : ''}>${icon('back')}</button><span><b>${week === 0 ? 'Diese Woche' : week === 1 ? 'Nächste Woche' : week === -1 ? 'Letzte Woche' : `In ${week} Wochen`}</b><small>${dayNum(days[0])} bis ${dayNum(days[6])}</small></span><button class="fw" data-a="kweek" data-v="1" aria-label="Woche weiter" ${week >= 4 ? 'disabled' : ''}>${icon('back')}</button></div>
${days.map(d => { const t = l.filter(p => p.day === d).sort((a, b) => a.at - b.at); return `<section class="kd ${d === today() ? 'now' : ''} ${d < today() ? 'past' : ''}"><div class="kdh"><h2>${dayName(d)}</h2><span>${d === today() ? 'heute' : dayNum(d)}</span><button data-a="kplan" data-v="${d}" aria-label="Gericht für ${dayName(d)} eintragen">${icon('add')}</button></div>${t.map(p => `<button class="kdm" data-a="kpopen" data-id="${esc(p.id)}"><b>${esc(mealOf(p)?.name || p.name)}</b><small>${mealOf(p) ? `${p.p} ${p.p === 1 ? 'Person' : 'Personen'}${p.buy ? ', Zutaten eingeplant' : ''}` : 'Ohne Zutaten'}</small></button>`).join('')}</section>`; }).join('')}`;
  }
  function planSheet(day) {
    planDay = day; const l = W.byLast(by('gericht'), plans());
    sheet(`${dayName(day)}, ${dayNum(day)}`, `${l.length ? l.map(({ m, last }) => `<button class="hv" data-a="kpadd" data-id="${esc(m.id)}"><span><b>${esc(m.name)}</b><small>${last ? (last < today() ? `zuletzt am ${dShort(last)}` : `geplant am ${dShort(last)}`) : 'noch nie geplant'}</small></span>${icon('add')}</button>`).join('') : '<p class="soft">Ihr habt noch keine Gerichte gespeichert. Unter „Gerichte“ legt ihr sie mit Zutaten an.</p>'}
<form id="kpform"><label class="f rh">Etwas anderes, ohne Zutaten<input id="k-free" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="z. B. Reste oder Essen gehen"></label><button class="btn">Eintragen</button></form>`);
  }
  function planItem(id) {
    const p = get(id, 'plan'); if (!p) return closeSheet(); const m = mealOf(p);
    sheet(m?.name || p.name, `<p class="soft">${dayName(p.day)}, ${dayNum(p.day)}</p>${m ? `<div class="card" style="padding:0">${stepper('kpp', p.id, p.p)}</div>` : ''}<h3 class="rh">Auf einen anderen Tag</h3><div class="mk wrap wd">${W.weekOf(today(), week).map(d => `<button data-a="kpmove" data-id="${esc(id)}" data-v="${d}" class="${d === p.day ? 'on' : ''}" aria-label="${dayName(d)}">${dayName(d).slice(0, 2)}</button>`).join('')}</div>${p.buy ? `<button class="btn alt" data-a="kpagain" data-id="${esc(id)}">Zutaten noch einmal einkaufen</button>` : ''}<button class="btn" data-a="kclose">Fertig</button><button class="btn bad" data-a="kpdel" data-id="${esc(id)}">Aus dem Plan nehmen</button>`);
  }
  function plan(name, g, p) { put({ id: uid('p'), k: 'plan', day: planDay, name, ...(g ? { g, p } : {}), at: Date.now() }); closeSheet(); render(); }
  function haveFrom(picks, ids) {
    const l = W.mergeMeals(picks); if (!l.length) return toast('Diese Gerichte haben noch keine Zutaten.');
    have = { ids, l: l.map(z => ({ ...z, have: (ware(z.key)?.h || 0) >= 2 })) }; haveSheet();
  }

  // ---------- Menge ----------
  // Zahlen aus der Suche sind nie eine Menge. Sie wird nur hier von Hand eingestellt.
  const qtyBtn = (a, id, o) => { const t = W.amtText(o.amts); return `<button class="qb ${t ? 'on' : ''}" data-a="${a}" data-id="${esc(String(id))}" aria-label="Menge ${esc(o.name)}${t ? ': ' + esc(t) : ''}">${esc(t || 'Menge')}</button>`; };
  let qty = null;
  function qtySheet(o, save) {
    const a = o.amts?.[0], big = a && (a.u === 'g' || a.u === 'ml') && a.v >= 1000; qty = { save, u: !a ? '' : big ? (a.u === 'g' ? 'kg' : 'l') : a.u };
    const v = a ? (big ? a.v / 1000 : a.v) : '';
    sheet(o.name, `${o.amts?.length > 1 ? `<p class="soft">Bisher: ${esc(W.amtText(o.amts))}. Eine neue Menge ersetzt das.</p>` : ''}<div class="qn"><button data-a="kqs" data-v="-1" aria-label="Weniger">−</button><input id="k-qty" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="Menge" placeholder="0" value="${String(v).replace('.', ',')}"><button data-a="kqs" data-v="1" aria-label="Mehr">+</button></div>
<div class="mk wrap">${W.UNITS.map(([u, n]) => `<button data-a="kqu" data-v="${u}" class="${u === qty.u ? 'on' : ''}" aria-pressed="${u === qty.u}">${n}</button>`).join('')}</div><button class="btn" data-a="kqok">Fertig</button><button class="btn alt" data-a="kqno">Ohne Menge</button>`);
  }
  const qtyVal = () => { const v = parseFloat($('#k-qty').value.replace(',', '.')); return v > 0 && v < 1e6 ? v : 0; };
  const saveItem = id => amts => { const i = get(id, 'kauf'); if (i) put({ ...i, amts }); }, saveZ = (m, key) => amts => { const g = get(m, 'gericht'); if (g) put({ ...g, z: g.z.map(z => (W.keyOf(z.name) === key ? { ...z, amts } : z)) }); };

  // ---------- Artikel ----------
  function itemSheet(id) {
    const i = get(id, 'kauf'); if (!i) return; open = { id };
    sheet(i.name, `<div class="kpw"><div class="kpic" id="k-pic"></div><button class="x" id="k-picx" data-a="kpicdel" aria-label="Eigenes Bild entfernen" hidden>×</button><div class="kph"><button data-a="kpic" data-v="cam">${icon('cam')}Kamera</button><button data-a="kpic" data-v="gal">${icon('pic')}Galerie</button></div></div><label class="f">Name<input id="k-name" autocomplete="off" enterkeyhint="done" maxlength="120" value="${esc(i.name)}"></label><div class="kq"><label class="f">Menge<input id="k-amt" autocomplete="off" enterkeyhint="done" value="${esc(W.amtText(i.amts))}" placeholder="z. B. 2 oder 500 g"></label><label class="f">Abteilung<select id="k-cat">${Object.entries(W.AISLES).map(([k, [n, e]]) => `<option value="${k}" ${k === aisle(i.key, i.name) ? 'selected' : ''}>${e} ${n}</option>`).join('')}</select></label></div><label class="f">Markt<select id="k-st">${storeOpts(stOf(i))}</select></label>${ware(i.key)?.pr ? `<p class="soft s">Zuletzt ${eur(ware(i.key).pr.c)}${ware(i.key).pr.st ? ` bei ${storeName(ware(i.key).pr.st)}` : ''}, am ${dShort(ware(i.key).pr.d)}</p>` : ''}
<button class="btn" data-a="kitemok">Fertig</button><button class="btn bad" data-a="kdel" data-id="${esc(id)}">Vom Zettel nehmen</button>`, { close: () => { readItem(); open = null; } });
    drawPic(i);
  }
  // Eigenes Bild je Artikel, auch beim nächsten Einkauf wieder da. Es gehört zum Gelernten, nicht zum Eintrag auf dem Zettel.
  const owner = key => W.wareId(key).replace('-', ''), ownPics = key => by('pic').filter(p => p.t === owner(key)).sort((a, b) => b.at - a.at);
  const thumb = (key, other = '') => { const p = ownPics(key)[0]; return p && pics.list().includes(p.id) ? `<img class="kth" src="${pics.url(p.id)}" alt="" decoding="async">` : other; };
  function drawPic(i) {
    const box = $('#k-pic'); if (!box) return; const own = ownPics(i.key)[0], have = own && pics.list().includes(own.id);
    const set = (url, credit) => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = url; im.alt = i.name; return im.decode().then(() => { const e = $('#k-pic'); if (!e || open?.id !== i.id) return; const c = document.createElement('small'); c.textContent = credit; e.classList.toggle('own', !credit); e.replaceChildren(im, ...(credit ? [c] : [])); }); };
    $('#k-picx').hidden = !own; box.classList.remove('own');
    box.innerHTML = `<span>${W.AISLES[aisle(i.key, i.name)][1]}</span>${own && !have ? '<small>Bild kommt noch vom anderen Handy</small>' : ''}`;
    if (have) return set(pics.url(own.id), '').catch(() => {});
    // Ohne passendes Foto oder ohne Netz bleibt das Zeichen der Abteilung stehen.
    const online = () => photo(i.name).then(p => p && !ownPics(i.key).length && set(p.url, p.credit));
    // Hakt das Netz, gibt es einen zweiten Versuch, solange der Artikel offen ist.
    if (!own) online().catch(e => { console.warn('Foto', String(e)); setTimeout(() => { if (open?.id === i.id && $('#k-pic')) online().catch(e => console.warn('Foto', String(e))); }, 2000); });
  }
  function shoot(key, how) {
    const t = owner(key); if (N) return how === 'cam' ? N.capture(t) : N.pick(t);
    chooseFile('image/*', async f => { if (f[0]) takePhoto({ t, data: await shrink(f[0]).catch(() => null) }); });
  }
  /** Fertiges Foto von Kamera oder Galerie. Gehört es keinem Artikel, ist ToDo zuständig. */
  function takePhoto(o, startup) {
    if (o.t === 'bon') { if (startup) { x.show(); tab = 'liste'; meal = null; render(); } bonRead(); return true; }
    if (!/^ware/.test(o.t)) return false;
    const w = [...items(), ...wares()].find(r => owner(r.key) === o.t), id = uid('p');
    if (!w || !o.data || !pics.save(id, o.data)) { toast('Das Bild ließ sich nicht einfügen.'); return true; }
    const old = ownPics(w.key); put({ id, k: 'pic', t: o.t, at: Date.now() }, learn(w.key, w.name, {})); dropPics(old); render(); toast(`Bild für ${w.name} gespeichert.`);
    const i = open && get(open.id, 'kauf'); if (i?.key === w.key) drawPic(i);
    else if (startup && get(W.itemId(w.key), 'kauf')) { x.show(); tab = 'liste'; meal = null; render(); itemSheet(W.itemId(w.key)); }
    return true;
  }
  function dropPics(l) { if (l.length) { del(...l.map(p => p.id)); l.forEach(p => pics.del(p.id)); } }
  function readItem() {
    if (!open || !$('#k-amt')) return; const i = get(open.id, 'kauf'); if (!i) return; const ups = [];
    const a = W.parseAmount($('#k-amt').value), st = $('#k-st').value, c = $('#k-cat').value, n = { ...i }, w = {};
    if (W.amtText(a) !== W.amtText(i.amts) && (a.length || !$('#k-amt').value.trim())) n.amts = a;
    if (st !== stOf(i)) n.st = w.st = st; if (c !== aisle(i.key, i.name)) w.cat = c;
    const name = W.cleanName($('#k-name').value), key = W.keyOf(name);
    if (key && key !== i.key) return rename(i, { ...n, id: W.itemId(key), key, name }, w);
    if (key && name !== i.name) n.name = w.name = name;
    if (n.amts !== i.amts || w.st || w.name) ups.push(n); if (Object.keys(w).length) ups.push(learn(i.key, i.name, w));
    if (ups.length) put(...ups);
  }
  // Anderer Name heißt anderer Artikel: Der alte Eintrag geht weg, was schon gekauft wurde, bleibt unter dem alten Namen gelernt.
  function rename(i, n, w) {
    const old = ware(i.key), known = ware(n.key), on = get(n.id, 'kauf');
    if (on && !on.done) { n = { ...n, amts: W.addAmts(on.amts, n.amts), from: [...new Set([...(on.from || []), ...(n.from || [])])] }; toast(`${n.name} stand schon auf dem Zettel. Beides ist jetzt zusammengefasst.`); }
    if (!w.cat && old?.cat && !known && W.aisleOf(n.name) === 'sonst') w.cat = old.cat;
    const mine = ownPics(i.key); if (mine.length) { dropPics(ownPics(n.key)); put(...mine.map(p => ({ ...p, t: owner(n.key) }))); }
    put(n, learn(n.key, n.name, { ...w, name: n.name, st: n.st || W.STORE })); del(i.id, ...(old && !old.b?.length ? [old.id] : [])); fresh = n.id;
  }

  // ---------- Eingabe mit Vorschlägen ----------
  const composer = () => `<form id="kform" class="comp" style="--c:#6dbbff"><div id="k-sug"></div><div class="line"><input id="k-new" autocomplete="off" autocorrect="off" enterkeyhint="done" maxlength="120" placeholder="${meal ? 'Welche Zutat?' : 'Artikel'}" aria-label="${meal ? 'Zutat' : 'Artikel'}" value="${esc(typing)}">${meal ? '' : `<select id="k-mkt" aria-label="Markt">${storeOpts(mkt)}</select>`}<button aria-label="Eintragen">${icon('add')}</button></div></form>`;
  // Eine Suche für Zettel und Gerichte: genau ein allgemeiner Vorschlag, ohne Marken.
  function suggest() {
    const box = $('#k-sug'); if (!box) return; const n = W.suggestOne(typing, wares().map(w => (ownPics(w.key).length ? { ...w, foto: true } : w)));
    box.innerHTML = n ? `<button type="button" data-a="ktake" data-v="${esc(n)}">${thumb(W.keyOf(n), `<i>${W.AISLES[aisle(W.keyOf(n), n)][1]}</i>`)}<span><b>${esc(n)}</b></span></button>` : '';
    if (!meal && W.keyOf(typing)) box.innerHTML += `<div class="kph"><button type="button" data-a="knewpic" data-v="cam">${icon('cam')}Mit Foto</button><button type="button" data-a="knewpic" data-v="gal">${icon('pic')}Aus Galerie</button></div>`;
  }
  // Derselbe Artikel heißt überall gleich, auf dem Zettel wie in den Gerichten.
  const nameOf = n => ware(W.keyOf(n))?.name || W.properName(n);
  function enter(name) {
    const n = nameOf((name || W.cleanName(typing)).trim()), k = W.keyOf(n); if (!k) return;
    if (meal) { const m = get(meal, 'gericht'), z = m.z || []; if (z.some(q => W.keyOf(q.name) === k)) toast(`${n} ist schon im Gericht.`); else saveMeal({ z: [...z, { name: n, amts: [] }] }); }
    else { add(n, [], {}, mkt); mkt = W.STORE; }
    typing = find = ''; $('#nav').innerHTML = composer(); draw(); $('#k-new').focus({ preventScroll: true }); if (!meal) { $(`[data-i="${fresh}"]`)?.scrollIntoView({ block: 'nearest' }); } else { const v = $('#view'), e = [...v.querySelectorAll('.kz')].pop(); e?.scrollIntoView({ block: 'nearest' }); }
  }
  function saveMeal(patch) { const m = get(meal, 'gericht'); if (m) put({ ...m, ...patch }); }
  function flush() { const m = meal && get(meal, 'gericht'), e = $('#k-mname'); if (m && e && e.value.trim() && e.value.trim() !== m.name) saveMeal({ name: e.value.trim() }); }

  function draw() {
    const v = $('#view'), y = v.scrollTop, f = document.activeElement?.id === 'k-find' ? $('#k-find').selectionStart : -1, m = meal && get(meal, 'gericht'); if (meal && !m) meal = null;
    v.innerHTML = m ? mealView(m) : `<div class="seg kseg"><button data-a="ktab" data-v="liste" class="${tab === 'liste' ? 'on' : ''}" aria-pressed="${tab === 'liste'}">Zettel</button><button data-a="ktab" data-v="gerichte" class="${tab === 'gerichte' ? 'on' : ''}" aria-pressed="${tab === 'gerichte'}">Gerichte</button><button data-a="ktab" data-v="woche" class="${tab === 'woche' ? 'on' : ''}" aria-pressed="${tab === 'woche'}">Woche</button></div>${tab === 'liste' ? list() : tab === 'woche' ? planView() : meals()}`;
    const nav = $('#nav'); filter(); if (f >= 0 && $('#k-find')) { $('#k-find').focus({ preventScroll: true }); $('#k-find').setSelectionRange(f, f); }
    if (tab === 'woche' && !m) { const n = buyable().length; nav.innerHTML = n ? `<div class="kgo"><button class="btn" data-a="kpgo">Einkaufsliste aus ${n === 1 ? '1 Gericht' : n + ' Gerichten'}</button></div>` : ''; }
    else if (tab === 'gerichte' && !m) nav.innerHTML = picked.size ? `<div class="kgo"><button class="btn" data-a="kmgo">Einkaufsliste aus ${picked.size === 1 ? '1 Gericht' : picked.size + ' Gerichten'}</button></div>` : '';
    else if (!$('#kform') || !nav.contains(document.activeElement)) { nav.innerHTML = composer(); suggest(); }
    v.scrollTop = y; if (fresh) setTimeout(() => { fresh = null; }, 0);
  }
  // Suche auf dem Zettel: blendet nur aus, was nicht passt, damit die Tastatur offen bleibt.
  function filter() {
    const q = find.trim(), v = $('#view'), box = $('#k-hits'); if (!$('#k-find')) return; let n = 0;
    for (const r of v.querySelectorAll('.kr')) { r.hidden = !!q && !W.matches(r.querySelector('b').textContent, q); if (!r.hidden) n++; }
    for (const s of v.querySelectorAll('.zettel')) {
      let any = false, head = null, seen = false; for (const e of s.children) { if (e.matches('.kh')) { if (head) head.hidden = !seen; head = e; seen = false; } else if (e.matches('.kr') && !e.hidden) any = seen = true; }
      if (head) head.hidden = !seen; s.hidden = !!q && !any;
    }
    for (const e of v.querySelectorAll('.ks')) e.hidden = !!q; $('#k-clear').hidden = !q; box.hidden = !q || n > 0; box.textContent = `„${q}“ steht nicht auf dem Zettel.`;
  }
  const top = () => { $('#view').scrollTop = 0; };

  const actions = {
    kauf: () => { x.show(); tab = 'liste'; find = ''; mkt = W.STORE; meal = null; tidy(); render(); top(); },
    kclear: () => { find = ''; $('#k-find').value = ''; filter(); $('#k-find').focus(); },
    ktab: e => { tab = e.v; find = ''; typing = ''; $('#nav').innerHTML = ''; render(); top(); },
    ktick: e => { tick(e.id); render(); }, kopen: e => itemSheet(e.id),
    kqty: e => { const i = get(e.id, 'kauf'); if (i) qtySheet(i, saveItem(i.id)); }, kzqty: e => { flush(); const z = get(meal, 'gericht')?.z[e.id]; if (z) qtySheet(z, saveZ(meal, W.keyOf(z.name))); },
    kqs: e => { const s = { g: 50, ml: 50, kg: .5, l: .5 }[qty.u] || 1; $('#k-qty').value = String(Math.max(0, Math.round((qtyVal() + s * e.v) * 100) / 100) || '').replace('.', ','); },
    kqu: e => { qty.u = e.v; for (const b of document.querySelectorAll('[data-a=kqu]')) { b.classList.toggle('on', b.dataset.v === e.v); b.setAttribute('aria-pressed', b.dataset.v === e.v); } },
    kqok: () => { const v = qtyVal(); if (!v && $('#k-qty').value.trim()) return toast('Bitte eine Zahl eintragen.'); qty.save(v ? [W.toAmt(v, qty.u)] : []); closeSheet(); render(); }, kqno: () => { qty.save([]); closeSheet(); render(); },
    kxdel: e => { held = ''; del(e.id); render(); toast('Vom Zettel gelöscht.'); },
    ksug: e => { const w = get(e.id, 'ware'); if (w) { add(w.name); render(); } }, ktake: e => enter(e.v),
    kpic: e => { const i = open && get(open.id, 'kauf'); if (i) shoot(i.key, e.v); }, kpicdel: () => { const i = open && get(open.id, 'kauf'); if (i) { dropPics(ownPics(i.key)); drawPic(i); render(); toast('Eigenes Bild entfernt.'); } },
    // Der Artikel kommt gleich auf den Zettel, das Bild gehört dann dazu.
    knewpic: e => { const k = W.keyOf(nameOf(W.cleanName(typing))); if (!k) return; enter(); document.activeElement?.blur(); shoot(k, e.v); },
    kitemok: closeSheet, kdel: e => { open = null; del(e.id); closeSheet(); toast('Vom Zettel genommen.'); },
    kfin: () => sheet('Einkauf abschließen', `<p>Das Abgehakte verschwindet vom Zettel. Was offen ist, bleibt stehen.</p><label class="f">Bezahlt in Euro (freiwillig)<input id="k-sum" class="amt" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><p class="soft s">Mit Betrag trägt die App den Einkauf bei „Haushalt“ ein. Bezahlt ihr mit Karte und lest das Konto ein, lasst das Feld leer.</p><button class="btn" data-a="kfinok">Fertig</button>`),
    kfinok: () => { const v = Math.round(parseFloat($('#k-sum').value.replace(/[^\d,.]/g, '').replace(',', '.')) * 100), l = items().filter(i => i.done), st = [...new Set(l.map(stOf))]; if (v > 0) put({ id: uid('e'), k: 'exp', dir: 'out', name: st.length === 1 ? storeName(st[0]) : 'Einkauf', cat: st.join() === 'rossmann' ? 'drogerie' : 'lebensmittel', amount: v, date: today() }); finish(l); closeSheet(); toast(v > 0 ? 'Eingetragen und aufgeräumt.' : 'Aufgeräumt.'); },
    kbon: () => bonStart(), kbonpic: e => (e.v === 'cam' ? N.capture('bon') : N.pick('bon')), kbonrow: e => bonRowSheet(+e.v), kbonok: () => { bon = null; closeSheet(); },
    kbonset: e => { const o = bon.l[+e.id]; if (o.key !== e.v) { Object.assign(o, { key: e.v, art: bonArts().find(a => a.key === e.v)?.name || '', man: true, weak: false }); bon.rest = !e.v; localStorage.setItem('bonnein', JSON.stringify([...bonNo().filter(k => k !== o.k), ...(e.v ? [] : [o.k])].slice(-100))); bonSave(); } bonSheet(); },
    kmpick: e => { picked.has(e.id) ? picked.delete(e.id) : picked.set(e.id, get(e.id, 'gericht')?.p || 2); render(); }, kmp: e => { picked.set(e.id, Math.max(1, picked.get(e.id) + +e.v)); render(); },
    kmnew: () => { const id = uid('g'); put({ id, k: 'gericht', name: 'Neues Gericht', p: 2, z: [] }); tab = 'gerichte'; meal = id; $('#nav').innerHTML = ''; render(); top(); $('#k-mname').focus(); $('#k-mname').select(); },
    kmedit: e => { meal = e.id; $('#nav').innerHTML = ''; render(); top(); }, kback: () => { flush(); meal = null; typing = ''; $('#nav').innerHTML = ''; render(); top(); },
    kmbase: e => { flush(); saveMeal({ p: Math.max(1, (get(meal, 'gericht').p || 2) + +e.v) }); render(); }, kzdel: e => { flush(); saveMeal({ z: get(meal, 'gericht').z.filter((_, n) => n !== +e.v) }); render(); },
    kmdel: () => { flush(); const m = get(meal, 'gericht'); confirmSheet('Gericht löschen?', `„${m.name}“ verschwindet auf beiden Handys.`, 'Löschen', () => { picked.delete(m.id); meal = null; del(m.id); $('#nav').innerHTML = ''; closeSheet(); }); },
    kmgo: () => haveFrom([...picked].map(([id, p]) => ({ meal: get(id, 'gericht'), p })).filter(q => q.meal)),
    kpgo: () => { const l = buyable(); haveFrom(l.map(p => ({ meal: mealOf(p), p: p.p })), l.map(p => p.id)); },
    kweek: e => { week = Math.max(-1, Math.min(4, week + +e.v)); render(); top(); }, kplan: e => planSheet(e.v), kpopen: e => planItem(e.id), kclose: closeSheet,
    kpadd: e => { const m = get(e.id, 'gericht'); if (m) plan(m.name, m.id, m.p || 2); }, kpp: e => { const p = get(e.id, 'plan'); if (p) put({ ...p, p: Math.max(1, p.p + +e.v) }); planItem(e.id); },
    kpmove: e => { const p = get(e.id, 'plan'); if (p) put({ ...p, day: e.v }); closeSheet(); render(); }, kpagain: e => { const p = get(e.id, 'plan'); if (p) put({ ...p, buy: 0 }); closeSheet(); render(); }, kpdel: e => { del(e.id); closeSheet(); render(); },
    khave: e => { have.l[e.v].have = !have.l[e.v].have; haveSheet(); },
    khok: () => { const need = have.l.filter(z => !z.have); put(...have.l.map(z => learn(z.key, z.name, w => ({ h: z.have ? (w.h || 0) + 1 : 0 })))); for (const z of need) add(z.name, z.amts, { from: z.from }); const pl = (have.ids || []).map(id => get(id, 'plan')).filter(Boolean); if (pl.length) put(...pl.map(p => ({ ...p, buy: 1 }))); picked.clear(); have = null; tab = 'liste'; $('#nav').innerHTML = ''; closeSheet(); top(); toast(need.length ? `${need.length} ${need.length === 1 ? 'Zutat steht' : 'Zutaten stehen'} auf dem Zettel.` : 'Ihr habt alles da.'); },
  };

  document.addEventListener('input', ev => { if (ev.target.id === 'k-new') { typing = ev.target.value; suggest(); } if (ev.target.id === 'k-find') { find = ev.target.value; filter(); } });
  document.addEventListener('change', ev => { if (ev.target.id === 'k-mname') flush(); if (ev.target.id === 'k-mkt') { mkt = ev.target.value; $('#k-new').focus({ preventScroll: true }); } });
  document.addEventListener('submit', ev => { if (ev.target.id === 'kform') { ev.preventDefault(); enter(); } if (ev.target.id === 'kpform') { ev.preventDefault(); const n = $('#k-free').value.trim(); if (n) plan(n); } });
  document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ['k-mname', 'k-name', 'k-amt', 'k-find'].includes(ev.target.id)) ev.target.blur(); if (ev.key === 'Enter' && ev.target.id === 'k-qty') actions.kqok(); });
  // Gedrückt halten blendet „Löschen“ ein, ein Tipp daneben blendet es wieder aus.
  const hold = () => { if (!press) return; clearTimeout(press.t); held = press.id; press = null; swallow = Infinity; draw(); };
  const letGo = () => { if (press) { clearTimeout(press.t); press = null; } if (swallow === Infinity) swallow = Date.now() + 400; };
  document.addEventListener('pointerdown', ev => { swallow = 0; const r = x.active() && ev.isPrimary && ev.button === 0 && !ev.target.closest('.kx') && ev.target.closest('.kr'); if (r) press = { id: r.dataset.i, x: ev.clientX, y: ev.clientY, t: setTimeout(hold, 500) }; });
  document.addEventListener('pointermove', ev => { if (press && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 10) letGo(); });
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, letGo);
  document.addEventListener('contextmenu', ev => { if (x.active() && ev.target.closest('.kr')) { ev.preventDefault(); hold(); } });
  document.addEventListener('click', ev => {
    if (Date.now() < swallow) { swallow = 0; ev.stopPropagation(); ev.preventDefault(); return; }
    if (held && !ev.target.closest('.kx')) { held = ''; if (x.active()) { ev.stopPropagation(); ev.preventDefault(); draw(); } }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  return {
    draw, actions, flush, takePhoto, bonText, detailOpen: () => !!meal, title: () => (meal ? 'Gericht' : 'Einkaufszettel'),
    back: () => { if (held) { held = ''; draw(); return true; } if (typing) { typing = ''; $('#nav').innerHTML = composer(); return true; } if (meal) { actions.kback(); return true; } if (tab !== 'liste') { actions.ktab({ v: 'liste' }); return true; } return false; },
    preview: () => { const o = items().filter(i => !i.done); return { heute: plans().filter(p => p.day === today()).sort((a, b) => a.at - b.at).map(p => mealOf(p)?.name || p.name).join(', '), n: o.length, any: items().length, top: o.sort((a, b) => b.at - a.at).slice(0, 3).map(i => i.name) }; },
  };
}
