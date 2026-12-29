// Einkaufszettel: gemeinsame Liste, Standardgerichte, Vorschläge aus euren Einkäufen und Preise je Markt.
// Datensätze im gemeinsamen Bestand: kauf (Zettel), ware (Gelerntes je Artikel), preis (eigene Preise je Markt), gericht, plan (Wochenplan), weg (Reihenfolge im Markt).
import * as W from './waren.js';
import { icon } from './todo.js';

const REPORTED = 'https://raw.githubusercontent.com/schmetterchristoph/haushalt-app/preise/preise.json';
const ALDI = q => 'https://asl.api.aldi-sued.de/commerce/v3/product-search?' + new URLSearchParams({ currency: 'EUR', serviceType: 'walk-in', q, limit: 30, offset: 0, sort: 'relevance', servicePoint: 'B384' });
const LEAFLET = { aldi: 'https://www.aldi-sued.de/de/angebote', edeka: 'https://www.edeka.de/', netto: 'https://www.netto-online.de/', rewe: 'https://www.rewe.de/angebote/', rossmann: 'https://www.rossmann.de/de/angebote', lidl: 'https://www.lidl.de/' };
const SRC = { own: 'euer Preis', web: 'ALDI im Netz', rep: 'gemeldet' };

export function createShop(x) {
  const { $, esc, S, N, by, put, del, today, toast, sheet, closeSheet, confirmSheet, render, soft, eur, dShort, uid } = x;
  const store0 = localStorage.getItem('markt'); let store = W.STORES[store0] ? store0 : '', tab = 'liste', meal = null, picked = new Map(), have = null, open = null, typing = '', fresh = null, sugT, week = 0, planDay = '', held = '', press = null, swallow = 0;
  const get = (id, k) => { const r = S().recs[id]; return r && !r.d && r.k === k ? r : null; };
  const store_ = s => W.STORES[s][0], items = () => by('kauf'), wares = () => by('ware'), ware = key => get(W.wareId(key), 'ware');
  const names = () => new Map([...by('kauf'), ...by('ware')].map(r => [r.key, r.name]));
  const learn = (key, name, patch) => { const w = ware(key) || { id: W.wareId(key), k: 'ware', key, name, b: [] }; return { ...w, ...(typeof patch === 'function' ? patch(w) : patch) }; };
  const aisle = (key, name) => ware(key)?.cat || W.aisleOf(name);

  // ---------- Preise holen ----------
  let web = {}; try { web = JSON.parse(localStorage.getItem('aldi') || '{}'); } catch { /* neu anfangen */ }
  let rep = {}, repDate = '', asked = new Map(), busy = false, aldiDown = 0;
  try { const j = JSON.parse(localStorage.getItem('gemeldet') || 'null'); rep = W.readReported(j); repDate = j?.stand || ''; } catch { /* kommt gleich neu */ }
  function saveWeb() {
    const e = Object.entries(web).sort((a, b) => (a[1].t < b[1].t ? 1 : -1)).slice(0, 150); web = Object.fromEntries(e);
    try { localStorage.setItem('aldi', JSON.stringify(web)); } catch (err) { console.error(err); }
  }
  // Nur für Artikel, die ihr sucht oder auf dem Zettel habt, und je Artikel einmal am Tag.
  function askAldi(q) {
    if (!N?.web || Date.now() - aldiDown < 5 * 60000) return Promise.resolve(null);
    return new Promise(ok => { const id = 'w' + Math.random().toString(36).slice(2); asked.set(id, ok); N.web(id, ALDI(q)); setTimeout(() => { if (asked.delete(id)) ok(null); }, 40000); })
      .then(r => { if (!r || r.status !== 200) { if (r) aldiDown = Date.now(); return null; } try { return W.readAldi(JSON.parse(r.body), today()); } catch { return null; } });
  }
  const answer = d => { const ok = asked.get(d.id); if (ok && asked.delete(d.id)) ok(d); };
  async function lookup(key, name) {
    if (web[key]?.t === today()) return web[key].l;
    const l = await askAldi(name); if (!l) return web[key]?.l || null;
    web[key] = { t: today(), l: [...l.slice(0, 12), ...l.slice(12).filter(p => p.sale && W.fits(key, p.name, p.brand))].map(({ aisles, ...p }) => ({ ...p, aisles: aisles.slice(0, 3) })) }; saveWeb(); return web[key].l;
  }
  async function refresh() {
    if (busy || document.hidden) return; busy = true;
    try {
      if (repDate !== today() && Date.now() - (+localStorage.getItem('gemeldetAt') || 0) > 6 * 36e5) {
        const r = await fetch(REPORTED, { cache: 'no-store' }).catch(() => null);
        if (r?.ok) { const j = await r.json(); rep = W.readReported(j); repDate = j.stand; localStorage.setItem('gemeldetAt', Date.now()); try { localStorage.setItem('gemeldet', JSON.stringify(j)); } catch (e) { console.error(e); } soft(); }
      }
      let n = 0;
      for (const i of items()) {
        if (i.done || web[i.key]?.t === today() || !W.carries('aldi', aisle(i.key, i.name))) continue;
        if (!x.active() || Date.now() - aldiDown < 5 * 60000 || !N?.web) break;
        if (await lookup(i.key, i.name)) { if (++n % 4 === 0) soft(); } await new Promise(r => setTimeout(r, 400));
      }
      // Was ihr oft kauft, prüft die App auch dann auf Angebote, wenn es nicht auf dem Zettel steht.
      for (const w of regular()) {
        if (web[w.key]?.t === today()) continue;
        if (!x.active() || Date.now() - aldiDown < 5 * 60000 || !N?.web) break;
        if (await lookup(w.key, w.name)) n++; await new Promise(r => setTimeout(r, 400));
      }
      if (n) soft();
    } catch (e) { console.error(e); } finally { busy = false; }
  }
  function aldiFor(key, name) {
    const l = web[key]?.l; if (!l) return null; const pin = ware(key)?.aldi, p = (pin && l.find(q => q.id === pin)) || W.pickProduct(key, aisle(key, name), l);
    return p ? { ...p, t: web[key].t } : null;
  }
  const regular = () => wares().filter(w => (w.b || []).length > 1 && W.carries('aldi', aisle(w.key, w.name))).sort((a, b) => b.b.length - a.b.length).slice(0, 25);
  // Angebote zeigt die App nur, wenn der Preis heute geprüft wurde.
  const sale = (key, name) => (web[key]?.t === today() ? W.saleOf(key, aisle(key, name), web[key].l, ware(key)?.aldi) : null);
  const was = p => (p.was ? ` statt ${eur(p.was)}` : '');
  const own = key => Object.fromEntries(Object.keys(W.STORES).map(s => [s, get(W.priceId(s, key), 'preis')]).filter(e => e[1]));
  function priced(i) { const a = aisle(i.key, i.name), off = W.offers({ key: i.key, aisle: a, own: own(i.key), web: aldiFor(i.key, i.name), rep, today: today() }), c = W.costs(i.amts, off, a, i.key); return { a, off, c, pay: s => W.pay(i.amts, off[s], a, i.key), best: W.cheapest(c), n: Object.keys(c).length }; }
  const from = o => (o.src === 'own' ? (o.n > 1 ? `Ø ${eur(o.avg)} aus ${o.n} Einkäufen, zuletzt ${dShort(o.t)}` : `von euch, ${dShort(o.t)}`) : o.src === 'web' ? `${o.name}, ${o.sale ? `Angebot${was(o)}, ` : o.offer ? 'Aktion, ' : ''}${o.t === today() ? 'heute geprüft' : 'Stand ' + dShort(o.t)}` : `${o.name}, gemeldet ${dShort(o.t)}`);

  // ---------- Zettel ----------
  function add(name, amts = [], extra = {}) {
    const key = W.keyOf(name); if (!key) return null; const id = W.itemId(key), o = get(id, 'kauf'), known = ware(key);
    if (o && !o.done) {
      if (!amts.length && !extra.from) { toast(`${o.name} steht schon auf dem Zettel.`); fresh = id; return o; }
      const r = { ...o, amts: W.addAmts(o.amts?.length || !extra.from ? (o.amts?.length ? o.amts : [{ v: 1, u: '' }]) : [], amts), from: [...new Set([...(o.from || []), ...(extra.from || [])])] }; put(r); fresh = id; return r;
    }
    const r = { id, k: 'kauf', key, name: known?.name || W.properName(name), amts, at: Date.now(), ...extra }; put(r); fresh = id; return r;
  }
  function tick(id) {
    const i = get(id, 'kauf'); if (!i) return; const done = !i.done, day = done ? today() : i.day || today();
    put({ ...i, done: done ? Date.now() : 0, day: done ? day : '', in: done ? store : '' }, learn(i.key, i.name, w => W.bought(w, day, done)));
  }
  // Abgehaktes von gestern räumt die App selbst weg.
  function tidy() { const old = items().filter(i => i.done && Date.now() - i.done > 18 * 36e5); if (old.length) finish(old); const lim = W.weekOf(today(), -26)[0], ol = plans().filter(p => p.day < lim); if (ol.length) del(...ol.map(p => p.id)); }
  function finish(l) {
    const ups = [], ways = {}; for (const i of [...l].sort((a, b) => a.done - b.done)) if (i.in) (ways[i.in] = ways[i.in] || []).push(aisle(i.key, i.name));
    for (const [s, seq] of Object.entries(ways)) { const o = get('weg-' + s, 'weg'), w = W.learnWay(o, seq); if (w && w !== o) ups.push({ ...w, id: 'weg-' + s, k: 'weg' }); }
    if (ups.length) put(...ups); del(...l.map(i => i.id));
  }

  const chips = () => `<div class="mk" role="group" aria-label="Wo kauft ihr gerade ein?"><button data-a="kstore" data-v="" class="${store ? '' : 'on'}" aria-pressed="${!store}">Alle</button>${Object.entries(W.STORES).map(([k, [l]]) => `<button data-a="kstore" data-v="${k}" class="${store === k ? 'on' : ''}" aria-pressed="${store === k}">${l}</button>`).join('')}</div>`;
  function row(i, p) {
    const o = store && p.off?.[store], an = !i.done && (!store || store === 'aldi') && sale(i.key, i.name), sub = [i.done && W.amtText(i.amts), ...(i.from || [])].filter(Boolean).join(', ');
    let r = ''; if (!i.done) r = store ? (o ? `<b>${eur(p.pay(store))}</b>${p.best === store && p.n > 1 ? '<em>am günstigsten</em>' : p.best !== store ? `<em>${store_(p.best)} günstiger</em>` : ''}` : '<span class="np">Preis?</span>') : p.best ? `<b>${eur(p.pay(p.best))}</b><em>${store_(p.best)}</em>` : '';
    return `<div class="kr ${i.done ? 'on' : ''} ${i.id === fresh ? 'new' : ''} ${i.id === held ? 'held' : ''}" data-i="${esc(i.id)}"><button class="kc" role="checkbox" aria-checked="${!!i.done}" data-a="ktick" data-id="${esc(i.id)}" aria-label="${esc(i.name)} abhaken"><i>${icon('check')}</i></button><button class="kb" data-a="kopen" data-id="${esc(i.id)}"><span class="m"><b>${esc(i.name)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${an ? `<span class="an">Angebot bei ALDI${was(an)}</span>` : ''}</span><span class="kp">${r}</span></button>${i.done || i.id === held ? '' : qtyBtn('kqty', i.id, i)}${i.id === held ? `<button class="kx" data-a="kxdel" data-id="${esc(i.id)}" aria-label="${esc(i.name)} löschen">Löschen</button>` : ''}</div>`;
  }
  function group(l, way) {
    const m = new Map(W.aisleOrder(way).map(a => [a, []])); for (const e of l) m.get(e.p.a).push(e);
    return [...m].filter(e => e[1].length).map(([a, g]) => `<h3 class="kh">${W.AISLES[a][1]} ${W.AISLES[a][0]}</h3>${g.sort((p, q) => p.i.name.localeCompare(q.i.name, 'de')).map(e => row(e.i, e.p)).join('')}`).join('');
  }
  function winner(l) {
    const c = W.compare(l.map(e => e.p.c)); if (!c.priced) return '';
    const best = Object.entries(c.stores).sort((a, b) => b[1].best - a[1].best || b[1].n - a[1].n).filter(e => e[1].best);
    const head = c.win ? `<b>${store_(c.win.store)} ist am günstigsten</b><span>${c.win.n} gleiche Artikel: ${c.win.sums.slice(0, 3).map(([s, v]) => `${store_(s)} ${eur(v)}`).join(', ')}</span>` : best.length ? `<b>Einzeln am günstigsten</b><span>${best.map(([s, o]) => `${store_(s)} ${o.best}`).join(', ')}</span>` : '<b>Noch kein Vergleich möglich</b><span>Dafür braucht es Preise aus mindestens zwei Märkten.</span>';
    return `<button class="kw" data-a="kcomp">${head}<span class="kn">${c.priced} von ${c.all} Artikeln mit Preis</span></button>`;
  }
  function list() {
    const all = items(), openL = all.filter(i => !i.done).map(i => ({ i, p: priced(i) })), done = all.filter(i => i.done).sort((a, b) => b.done - a.done), on = new Set(all.map(i => i.key)), nm = names();
    const deals = regular().filter(w => !on.has(w.key)).map(w => ({ w, p: sale(w.key, w.name) })).filter(e => e.p).slice(0, 8), dealH = deals.length ? `<section class="ks"><h3>Kauft ihr oft, bei ALDI gerade im Angebot</h3><div>${deals.map(e => `<button class="dl" data-a="ksug" data-id="${esc(e.w.id)}">${icon('add')}<span><b>${esc(e.w.name)} ${eur(e.p.c)}</b><small>${esc(e.p.name)}${was(e.p)}</small></span></button>`).join('')}</div></section>` : '';
    const sug = W.forecast(wares(), on, today()).filter(s => !deals.some(e => e.w.id === s.w.id)), sugH = sug.length ? `<section class="ks"><h3>Braucht ihr das wieder?</h3><div>${sug.map(s => `<button data-a="ksug" data-id="${esc(s.w.id)}">${icon('add')}<span><b>${esc(s.w.name)}</b><small>${esc(s.mit ? `${s.why} ${nm.get(s.mit) || ''}` : s.why)}</small></span></button>`).join('')}</div></section>` : '';
    if (!all.length) return `${sugH}${dealH}<section class="tempty kempty"><div class="slip" aria-hidden="true"><i></i><i></i><i></i></div><h2>Der Zettel ist leer</h2><p class="soft">Tippt unten ein, was fehlt. Die Menge stellt ihr danach am Artikel ein. ${wares().length ? '' : 'Die App merkt sich, was ihr kauft, und schlägt es rechtzeitig wieder vor.'}</p></section>`;
    let body;
    if (store) {
      const here = openL.filter(e => (e.i.st ? e.i.st === store : e.p.best === store || (W.carries(store, e.p.a) && (!e.p.best || !(store in e.p.c))))), rest = openL.filter(e => !here.includes(e));
      body = (here.length ? group(here, get('weg-' + store, 'weg')) : `<p class="soft tnone">${openL.length ? 'Für diesen Markt steht nichts auf dem Zettel.' : ''}</p>`) + (rest.length ? `<h2 class="k2">Eher woanders</h2>${rest.map(e => row(e.i, e.p)).join('')}` : '');
    } else body = winner(openL) + group(openL);
    return chips() + sugH + dealH + `<section class="zettel">${body || ''}${!openL.length ? '<p class="soft tnone">Alles im Wagen.</p>' : ''}${done.length ? `<h2 class="k2">Im Wagen <small>${done.length}</small></h2>${done.map(i => row(i, {})).join('')}<button class="btn" data-a="kfin">Einkauf abschließen</button>` : ''}</section>`
      + (openL.length ? '<p class="soft s kinfo">Preise ohne Gewähr. Ein Tipp auf den Artikel zeigt, woher sie stammen.</p>' + (LEAFLET[store] ? `<button class="btn alt" style="background:var(--card)" data-a="open" data-v="${LEAFLET[store]}">Angebote bei ${store_(store)} ansehen</button>` : '') : '');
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
    const i = get(id, 'kauf'); if (!i) return; const p = priced(i), ref = Object.values(p.off).find(o => o.v), l = (web[i.key]?.l || []).filter(q => W.fits(i.key, q.name, q.brand)).slice(0, 6), cur = aldiFor(i.key, i.name);
    open = { id, ref };
    sheet(i.name, `<div class="kq"><label class="f">Menge<input id="k-amt" autocomplete="off" enterkeyhint="done" value="${esc(W.amtText(i.amts))}" placeholder="z. B. 2 oder 500 g"></label><label class="f">Abteilung<select id="k-cat">${Object.entries(W.AISLES).map(([k, [n, e]]) => `<option value="${k}" ${k === p.a ? 'selected' : ''}>${e} ${n}</option>`).join('')}</select></label></div>
<h3>Preise${ref ? ` für ${esc(W.sizeText(ref))}` : ''}</h3><p class="soft s">Tragt ein, was ihr bezahlt habt. Eure Preise gehen vor.</p>
${Object.keys(W.STORES).map(s => { const o = p.off[s], v = o && Math.round(o.v && ref && o.u === ref.u ? o.c * ref.v / o.v : o.c); return `<div class="ps ${p.best === s && p.n > 1 ? 'best' : ''}"><span class="m"><b>${store_(s)}${p.best === s && p.n > 1 ? ' <em>am günstigsten</em>' : ''}</b><span>${o ? esc(from(o)) : 'Kein Preis bekannt'}</span></span><label><input data-p="${s}" inputmode="decimal" autocomplete="off" aria-label="Preis bei ${store_(s)}" placeholder="${v ? (v / 100).toFixed(2).replace('.', ',') : '–'}" value="${o?.src === 'own' ? (v / 100).toFixed(2).replace('.', ',') : ''}"> €</label></div>`; }).join('')}
${l.length ? `<h3 class="rh">Bei ALDI SÜD im Sortiment</h3><p class="soft s">Welcher ist eurer? Danach rechnet die App damit.</p>${l.map(q => `<button class="hv ${cur?.id === q.id ? 'on' : ''}" data-a="kpin" data-v="${esc(q.id)}" role="radio" aria-checked="${cur?.id === q.id}"><i>${icon('check')}</i><span><b>${esc(q.name)}</b><small>${esc([q.brand, q.gp, q.sale ? `Angebot${was(q)}` : q.offer ? `Aktion seit ${dShort(q.offer)}` : ''].filter(Boolean).join(', '))}</small></span><em>${eur(q.c)}</em></button>`).join('')}` : ''}
<h3 class="rh">Wo kaufen?</h3><div class="mk wrap"><button data-a="kfix" data-v="" class="${i.st ? '' : 'on'}">Egal</button>${Object.entries(W.STORES).map(([k, [n]]) => `<button data-a="kfix" data-v="${k}" class="${i.st === k ? 'on' : ''}">${n}</button>`).join('')}</div>
<button class="btn" data-a="kitemok">Fertig</button><button class="btn bad" data-a="kdel" data-id="${esc(id)}">Vom Zettel nehmen</button>`, { close: () => { readItem(); open = null; } });
  }
  function readItem() {
    if (!open || !$('#k-amt')) return; const i = get(open.id, 'kauf'); if (!i) return; const ups = [];
    const a = W.parseAmount($('#k-amt').value); if (W.amtText(a) !== W.amtText(i.amts) && (a.length || !$('#k-amt').value.trim())) ups.push({ ...i, amts: a });
    const c = $('#k-cat').value; if (c !== aisle(i.key, i.name)) ups.push(learn(i.key, i.name, { cat: c }));
    for (const e of document.querySelectorAll('[data-p]')) if (e.dataset.dirty) {
      delete e.dataset.dirty; const s = e.dataset.p, v = Math.round(parseFloat(e.value.replace(/[^\d,.]/g, '').replace(',', '.')) * 100), rec = get(W.priceId(s, i.key), 'preis');
      if (v > 0 && v < 1e6) ups.push(W.addPrice(rec, i.key, s, v, open.ref, today())); else if (!e.value.trim() && rec) del(rec.id);
    }
    if (ups.length) put(...ups);
  }
  function compSheet() {
    const l = items().filter(i => !i.done).map(i => ({ i, p: priced(i) })), c = W.compare(l.map(e => e.p.c));
    sheet('Preisvergleich', `${c.win ? `<p><b>${store_(c.win.store)}</b> ist bei ${c.win.n} Artikeln, deren Preis überall bekannt ist, am günstigsten, auf gleiche Menge gerechnet:</p>${c.win.sums.map(([s, v]) => `<div class="head kl"><span>${store_(s)}</span><b>${eur(v)}</b></div>`).join('')}` : '<p>Für einen Gesamtsieger fehlen noch Preise: Es braucht mindestens drei Artikel, deren Preis in denselben Märkten bekannt ist.</p>'}
<h3 class="rh">Bekannte Preise je Markt</h3>${Object.keys(W.STORES).map(s => { const o = c.stores[s]; return `<div class="ps"><span class="m"><b>${store_(s)}</b><span>${o ? `${o.n} von ${c.all} Artikeln` : 'Noch keine Preise'}</span></span>${LEAFLET[s] ? `<button class="link" data-a="open" data-v="${LEAFLET[s]}">Angebote</button>` : ''}</div>`; }).join('')}
${c.priced ? `<p class="soft s rh">Jeden Artikel dort gekauft, wo er am günstigsten ist: ${eur(l.reduce((a, e) => a + (e.p.best ? e.p.pay(e.p.best) : 0), 0))} für ${c.priced} Artikel.</p>` : ''}
<h3 class="rh">Woher kommen die Preise?</h3><p class="soft s"><b>Eure Preise</b> tragt ihr am Artikel ein. Ab dem zweiten Einkauf zeigt die App den Durchschnitt.</p><p class="soft s"><b>ALDI SÜD</b> fragt die App täglich im Netz ab, auch Angebote. Für die anderen Märkte gibt es dafür keine offene Quelle, dort führt „Angebote“ auf deren Seite.</p><p class="soft s"><b>Gemeldete Preise</b> haben andere Kunden in ganz Deutschland eingetragen, sie können Monate alt sein und im eigenen Markt abweichen. Stand der Datei: ${repDate ? dShort(repDate) : 'noch nicht geladen'}. <button class="link" data-a="open" data-v="https://prices.openfoodfacts.org">Open Prices, Open Food Facts, ODbL</button></p>`);
  }

  // ---------- Eingabe mit Vorschlägen ----------
  const composer = () => `<form id="kform" class="comp" style="--c:#6dbbff"><div id="k-sug"></div><div class="line"><input id="k-new" autocomplete="off" autocorrect="off" enterkeyhint="done" maxlength="120" placeholder="${meal ? 'Welche Zutat?' : 'Was braucht ihr?'}" aria-label="${meal ? 'Zutat' : 'Was braucht ihr?'}" value="${esc(typing)}"><button aria-label="Eintragen">${icon('add')}</button></div></form>`;
  let found = { q: '', l: [] };
  // Beim Tippen reicht der Wortanfang, für Preise nicht.
  const starts = (key, p) => W.keyOf(`${p.brand || ''} ${p.name}`).split(' ').some(w => w.startsWith(key)) || W.fits(key, p.name, p.brand) > 0;
  function reported(key) { const out = []; for (const [s, l] of Object.entries(rep)) for (const p of l) if (starts(key, p)) out.push({ ...p, s }); return out.sort((a, b) => W.fits(key, b.name, b.brand) - W.fits(key, a.name, a.brand) || (a.t < b.t ? 1 : -1)); }
  // Eine Suche für Zettel und Gerichte: oben Artikel, darunter bestimmte Produkte aus den Märkten.
  function suggest() {
    const box = $('#k-sug'); if (!box) return; const q = W.cleanName(typing); if (!W.keyOf(q)) { box.innerHTML = ''; return; }
    const key = W.keyOf(q), plain = W.noNumbers(q), bare = W.keyOf(plain); let l = W.complete(q, wares(), 4);
    // „Mehl 1050“: erst genau das, dann Ähnliches ohne die Zahl.
    if (plain !== q) l = [...l, ...W.complete(plain, wares(), 4)];
    if (!l.some(s => W.keyOf(s.name) === key) && (q.length > 2 || !l.length)) plain !== q || !l.length ? l.unshift({ name: q }) : l.splice(3, 0, { name: q });
    l = l.filter((s, i, a) => a.findIndex(t => W.keyOf(t.name) === W.keyOf(s.name)) === i).slice(0, 4);
    const match = (list, f) => { const m = list.filter(p => f(key, p)); return m.length || bare === key ? m : list.filter(p => f(bare, p)); }, al = found.q === key ? found.l : [];
    const prod = q.length > 2 ? [...match(al, starts).slice(0, 3).map(a => ({ ...a, s: 'aldi' })), ...reported(key).filter(r => !al.length || r.s !== 'aldi').slice(0, 2)] : [];
    const z = meal && new Set((get(meal, 'gericht')?.z || []).map(e => W.keyOf(e.name)));
    const art = l.map(s => {
      const k = W.keyOf(s.name), r = priced({ key: k, name: s.name, amts: [] }), here = meal ? z.has(k) : get(W.itemId(k), 'kauf') && !get(W.itemId(k), 'kauf').done;
      const note = here ? (meal ? 'schon im Gericht' : 'steht auf dem Zettel') : s.own > 1 ? 'kauft ihr oft' : s.own === undefined ? 'neu eintragen' : '';
      return `<button type="button" data-a="ktake" data-v="${esc(s.name)}"><i>${W.AISLES[r.a][1]}</i><span><b>${esc(s.name)}</b>${note ? `<small>${note}</small>` : ''}</span>${r.best ? `<em>${eur(r.pay(r.best))}<small>${store_(r.best)}</small></em>` : ''}</button>`;
    }).join('');
    box.innerHTML = art + (prod.length ? `<h3>Bestimmtes Produkt</h3>${prod.map(a => `<button type="button" data-a="ktake" data-v="${esc(a.name.replace(/\s+\d+([.,]\d+)?\s*(kg|g|ml|l)\b.*$/i, ''))}" data-id="${a.s === 'aldi' && a.id ? esc(a.id) : ''}"><span><b>${esc(a.name)}</b><small>${esc([a.brand, a.sale ? 'Angebot' : '', a.id ? '' : 'gemeldet ' + dShort(a.t)].filter(Boolean).join(', '))}</small></span><em>${eur(a.c)}<small>${store_(a.s)}</small></em></button>`).join('')}` : '');
    clearTimeout(sugT); if (q.length > 2 && found.q !== key) sugT = setTimeout(async () => { const r = await lookup(key, q); if (r && W.keyOf(typing) === key) { found = { q: key, l: r }; suggest(); } }, 500);
  }
  // Derselbe Artikel heißt überall gleich, auf dem Zettel wie in den Gerichten.
  const nameOf = n => ware(W.keyOf(n))?.name || W.properName(n);
  function enter(name, pin) {
    const n = nameOf((name || W.cleanName(typing)).trim()), k = W.keyOf(n); if (!k) return;
    if (meal) { const m = get(meal, 'gericht'), z = m.z || []; if (z.some(q => W.keyOf(q.name) === k)) toast(`${n} ist schon im Gericht.`); else saveMeal({ z: [...z, { name: n, amts: [] }] }); }
    else add(n);
    if (pin) { put(learn(k, n, { aldi: pin })); const a = found.l.find(q => q.id === pin); if (a) { web[k] = { t: today(), l: [a, ...found.l.filter(q => q !== a)] }; saveWeb(); } }
    typing = ''; $('#nav').innerHTML = composer(); draw(); $('#k-new').focus({ preventScroll: true }); if (!meal) { $(`[data-i="${fresh}"]`)?.scrollIntoView({ block: 'nearest' }); refresh(); } else { const v = $('#view'), e = [...v.querySelectorAll('.kz')].pop(); e?.scrollIntoView({ block: 'nearest' }); }
  }
  function saveMeal(patch) { const m = get(meal, 'gericht'); if (m) put({ ...m, ...patch }); }
  function flush() { const m = meal && get(meal, 'gericht'), e = $('#k-mname'); if (m && e && e.value.trim() && e.value.trim() !== m.name) saveMeal({ name: e.value.trim() }); }

  function draw() {
    const v = $('#view'), y = v.scrollTop, m = meal && get(meal, 'gericht'); if (meal && !m) meal = null;
    v.innerHTML = m ? mealView(m) : `<div class="seg kseg"><button data-a="ktab" data-v="liste" class="${tab === 'liste' ? 'on' : ''}" aria-pressed="${tab === 'liste'}">Zettel</button><button data-a="ktab" data-v="gerichte" class="${tab === 'gerichte' ? 'on' : ''}" aria-pressed="${tab === 'gerichte'}">Gerichte</button><button data-a="ktab" data-v="woche" class="${tab === 'woche' ? 'on' : ''}" aria-pressed="${tab === 'woche'}">Woche</button></div>${tab === 'liste' ? list() : tab === 'woche' ? planView() : meals()}`;
    const nav = $('#nav');
    if (tab === 'woche' && !m) { const n = buyable().length; nav.innerHTML = n ? `<div class="kgo"><button class="btn" data-a="kpgo">Einkaufsliste aus ${n === 1 ? '1 Gericht' : n + ' Gerichten'}</button></div>` : ''; }
    else if (tab === 'gerichte' && !m) nav.innerHTML = picked.size ? `<div class="kgo"><button class="btn" data-a="kmgo">Einkaufsliste aus ${picked.size === 1 ? '1 Gericht' : picked.size + ' Gerichten'}</button></div>` : '';
    else if (!$('#kform') || !nav.contains(document.activeElement)) { nav.innerHTML = composer(); suggest(); }
    const c = $('.mk .on'); if (c && store) c.parentNode.scrollLeft = c.offsetLeft - (c.parentNode.clientWidth - c.offsetWidth) / 2;
    v.scrollTop = y; if (fresh) setTimeout(() => { fresh = null; }, 0);
  }
  const top = () => { $('#view').scrollTop = 0; };

  const actions = {
    kauf: () => { x.show(); tab = 'liste'; meal = null; tidy(); render(); top(); refresh(); },
    ktab: e => { tab = e.v; typing = ''; $('#nav').innerHTML = ''; render(); top(); }, kstore: e => { store = e.v; localStorage.setItem('markt', store); render(); },
    ktick: e => { tick(e.id); render(); }, kopen: e => { const i = get(e.id, 'kauf'); if (!i) return; itemSheet(e.id); if (web[i.key]?.t !== today()) lookup(i.key, i.name).then(l => { if (l && open?.id === e.id && !document.activeElement?.closest('.sheet input, .sheet select') && !$('.sheet [data-dirty]')) itemSheet(e.id); }); },
    kqty: e => { const i = get(e.id, 'kauf'); if (i) qtySheet(i, saveItem(i.id)); }, kzqty: e => { flush(); const z = get(meal, 'gericht')?.z[e.id]; if (z) qtySheet(z, saveZ(meal, W.keyOf(z.name))); },
    kqs: e => { const s = { g: 50, ml: 50, kg: .5, l: .5 }[qty.u] || 1; $('#k-qty').value = String(Math.max(0, Math.round((qtyVal() + s * e.v) * 100) / 100) || '').replace('.', ','); },
    kqu: e => { qty.u = e.v; for (const b of document.querySelectorAll('[data-a=kqu]')) { b.classList.toggle('on', b.dataset.v === e.v); b.setAttribute('aria-pressed', b.dataset.v === e.v); } },
    kqok: () => { const v = qtyVal(); if (!v && $('#k-qty').value.trim()) return toast('Bitte eine Zahl eintragen.'); qty.save(v ? [W.toAmt(v, qty.u)] : []); closeSheet(); render(); }, kqno: () => { qty.save([]); closeSheet(); render(); },
    kxdel: e => { held = ''; del(e.id); render(); toast('Vom Zettel gelöscht.'); },
    ksug: e => { const w = get(e.id, 'ware'); if (w) { add(w.name); render(); refresh(); } }, ktake: e => enter(e.v, e.id), kcomp: compSheet,
    kpin: e => { readItem(); const i = get(open.id, 'kauf'); put(learn(i.key, i.name, { aldi: e.v })); itemSheet(i.id); }, kfix: e => { readItem(); const i = get(open.id, 'kauf'); put({ ...i, st: e.v }); itemSheet(i.id); },
    kitemok: closeSheet, kdel: e => { open = null; del(e.id); closeSheet(); toast('Vom Zettel genommen.'); },
    kfin: () => sheet('Einkauf abschließen', `<p>Das Abgehakte verschwindet vom Zettel. Was offen ist, bleibt stehen.</p><label class="f">Bezahlt in Euro (freiwillig)<input id="k-sum" class="amt" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><p class="soft s">Mit Betrag trägt die App den Einkauf bei „Haushalt“ ein. Bezahlt ihr mit Karte und lest das Konto ein, lasst das Feld leer.</p><button class="btn" data-a="kfinok">Fertig</button>`),
    kfinok: () => { const v = Math.round(parseFloat($('#k-sum').value.replace(/[^\d,.]/g, '').replace(',', '.')) * 100), l = items().filter(i => i.done), s = l.map(i => i.in).find(Boolean); if (v > 0) put({ id: uid('e'), k: 'exp', dir: 'out', name: s ? store_(s) : 'Einkauf', cat: W.DRUG.has(s) ? 'drogerie' : 'lebensmittel', amount: v, date: today() }); finish(l); closeSheet(); toast(v > 0 ? 'Eingetragen und aufgeräumt.' : 'Aufgeräumt.'); },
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
    khok: () => { const need = have.l.filter(z => !z.have); put(...have.l.map(z => learn(z.key, z.name, w => ({ h: z.have ? (w.h || 0) + 1 : 0 })))); for (const z of need) add(z.name, z.amts, { from: z.from }); const pl = (have.ids || []).map(id => get(id, 'plan')).filter(Boolean); if (pl.length) put(...pl.map(p => ({ ...p, buy: 1 }))); picked.clear(); have = null; tab = 'liste'; $('#nav').innerHTML = ''; closeSheet(); top(); toast(need.length ? `${need.length} ${need.length === 1 ? 'Zutat steht' : 'Zutaten stehen'} auf dem Zettel.` : 'Ihr habt alles da.'); refresh(); },
  };

  document.addEventListener('input', ev => { if (ev.target.id === 'k-new') { typing = ev.target.value; suggest(); } if (ev.target.dataset?.p) ev.target.dataset.dirty = 1; });
  document.addEventListener('change', ev => { if (ev.target.id === 'k-mname') flush(); });
  document.addEventListener('submit', ev => { if (ev.target.id === 'kform') { ev.preventDefault(); enter(); } if (ev.target.id === 'kpform') { ev.preventDefault(); const n = $('#k-free').value.trim(); if (n) plan(n); } });
  document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'k-mname') ev.target.blur(); if (ev.key === 'Enter' && ev.target.id === 'k-qty') actions.kqok(); });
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
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else if (x.active()) refresh(); });

  return {
    draw, actions, answer, flush, detailOpen: () => !!meal, title: () => (meal ? 'Gericht' : 'Einkaufszettel'),
    back: () => { if (held) { held = ''; draw(); return true; } if (typing) { typing = ''; $('#nav').innerHTML = composer(); return true; } if (meal) { actions.kback(); return true; } if (tab !== 'liste') { actions.ktab({ v: 'liste' }); return true; } return false; },
    preview: () => { const o = items().filter(i => !i.done); return { heute: plans().filter(p => p.day === today()).sort((a, b) => a.at - b.at).map(p => mealOf(p)?.name || p.name).join(', '), n: o.length, any: items().length, top: o.sort((a, b) => b.at - a.at).slice(0, 3).map(i => i.name) }; },
  };
}
