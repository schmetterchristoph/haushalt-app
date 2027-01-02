// ToDo-Bereich: Liste, Aufgabe im Detail und Bilder. Aufgaben und Bilder sind Datensätze (k: 'todo' und 'pic') im gemeinsamen Bestand,
// die Bilddateien selbst liegen daneben auf dem Handy und werden einzeln verschlüsselt abgeglichen.
import { editTodo, sortTodos, dueText, remTime, remindAt, subProgress } from './core.js';

// Je Farbe: kräftig für den erledigten Teil, hell für den Rest. Dunkle Schrift ist auf beiden lesbar.
export const COLORS = {
  sonne: ['Gelb', '#ffc93c', '#ffedb8'], koralle: ['Koralle', '#ff8b6b', '#ffd9cd'], pink: ['Pink', '#ff8fc0', '#ffdceb'], lila: ['Lila', '#b59bff', '#e4daff'],
  himmel: ['Blau', '#6dbbff', '#d3eaff'], tuerkis: ['Türkis', '#45d6c3', '#c6f3ec'], gruen: ['Grün', '#86d95b', '#dcf5cd'], grau: ['Grau', '#b9c4be', '#e6ebe8'],
};
const color = t => COLORS[t.color] || COLORS.sonne;
const prog = t => Math.min(100, Math.max(0, Math.round((+t.p || 0) / 10) * 10));
const prio = t => Math.min(10, Math.max(1, +t.prio || 5));
export const cardVars = t => `--c:${color(t)[1]};--cl:${color(t)[2]};--p:${prog(t)}%`;

const I = {
  search: '<path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.3 15.3 20 20"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', pic: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l4.5-4.5L13 16l2.5-2.5L20 18"/><path d="M15 9h.01"/>',
  cal: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 11h16M8 3.5V7M16 3.5V7"/>', text: '<path d="M5 7h14M5 12h14M5 17h8"/>', add: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>', subs: '<path d="M4 7l1.5 1.5L8 6M4 16l1.5 1.5L8 15M12 7.5h8M12 16.5h8"/>',
};
export const icon = i => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[i]}</svg>`;

/** Bilddateien: auf dem Handy in der App, im Browser (nur zum Testen) im Speicher. */
export function picStore(N) {
  const mem = new Map();
  if (!N) return { list: () => [...mem.keys()], save: (id, b) => { mem.set(id, b); return true; }, read: id => mem.get(id), del: id => mem.delete(id), url: id => 'data:image/jpeg;base64,' + mem.get(id) };
  let have = null; const ids = () => (have = have || new Set(JSON.parse(N.picList())));
  return { list: () => [...ids()], save: (id, b) => { const ok = N.picSave(id, b); if (ok) ids().add(id); return ok; }, read: id => N.picRead(id), del: id => { N.picDelete(id); ids().delete(id); }, url: id => '/pics/' + id + '.jpg' };
}

// Nur im Browser. Auf dem Handy verkleinert Android die Bilder, siehe MainActivity.
export async function shrink(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
  return cv.toDataURL('image/jpeg', .82).split(',')[1];
}

export function createTodo(x) {
  const { $, esc, S, N, by, put, del, uid, today, toast, confirmSheet, closeSheet, render, chooseFile, pics } = x;
  let open = null, filter = 'all', sort = localStorage.getItem('todosort') || 'prio', draft = null, fresh = null, burst = null, textT, drag = null, noClick = 0;
  const get = id => { const t = S().recs[id]; return t && !t.d && t.k === 'todo' ? t : null; };
  const save = (id, patch) => { const t = get(id); if (t) put(editTodo(t, patch, Date.now())); };
  const picsOf = id => by('pic').filter(p => p.t === id).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const subsOf = id => by('sub').filter(s => s.t === id).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const newDraft = () => ({ title: '', color: COLORS[localStorage.getItem('todocolor')] ? localStorage.getItem('todocolor') : 'sonne', prio: 5, due: '' });
  draft = newDraft();

  const colors = (sel, a) => `<div class="cols" role="group" aria-label="Farbe">${Object.entries(COLORS).map(([k, c]) => `<button type="button" data-a="${a}" data-v="${k}" style="--c:${c[1]}" class="${k === sel ? 'on' : ''}" aria-pressed="${k === sel}" aria-label="${c[0]}">${k === sel ? icon('check') : ''}</button>`).join('')}</div>`;
  const prios = (sel, a) => `<div class="prios" role="group" aria-label="Priorität">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-a="${a}" data-v="${i + 1}" class="${i + 1 === sel ? 'on' : ''}" aria-pressed="${i + 1 === sel}" aria-label="Priorität ${i + 1}">${i + 1}</button>`).join('')}</div>`;

  function card(t) {
    const p = prog(t), done = p === 100, due = t.due && dueText(t.due, today()), ph = picsOf(t.id), have = new Set(pics.list()), su = subsOf(t.id);
    const meta = [due ? `<span class="${!done && due.late ? 'late' : ''}">${icon('cal')}${esc(due.text)}</span>` : '', su.length ? `<span>${icon('subs')}${su.filter(s => s.done).length}/${su.length}</span>` : '', t.text?.trim() ? `<span class="tx">${icon('text')}<em>${esc(t.text.trim().split('\n')[0])}</em></span>` : ''].join('');
    const th = ph.filter(q => have.has(q.id)).slice(0, 3);
    return `<article class="todo ${done ? 'done' : ''} ${t.id === fresh ? 'new' : ''} ${t.id === burst ? 'burst' : ''}" data-t="${esc(t.id)}" style="${cardVars(t)}"><button class="ck" role="checkbox" aria-checked="${done}" data-a="tcheck" data-id="${esc(t.id)}" aria-label="${esc(t.title)} erledigt"><i>${icon('check')}</i></button>
<button class="tb" data-a="topen" data-id="${esc(t.id)}"><b>${esc(t.title)}</b>${meta ? `<span class="meta">${meta}</span>` : ''}${ph.length ? `<span class="th">${th.map(q => `<img src="${pics.url(q.id)}" alt="" loading="lazy" decoding="async">`).join('')}${ph.length > th.length ? `<em>${th.length ? '+' : ''}${ph.length - th.length} ${ph.length - th.length === 1 ? 'Bild' : 'Bilder'}</em>` : ''}</span>` : ''}</button>
<div class="pr"><b aria-label="Priorität ${prio(t)}">${prio(t)}</b><span class="pc">${p} %</span></div></article>`;
  }

  function list() {
    const all = by('todo'), done = all.filter(t => prog(t) === 100), n = { all: all.length, open: all.length - done.length, done: done.length };
    const show = sortTodos(all.filter(t => filter === 'all' || (prog(t) === 100) === (filter === 'done')), sort);
    const seg = [['all', 'Alle'], ['open', 'Offen'], ['done', 'Erledigt']].map(([k, l]) => `<button data-a="tfilter" data-v="${k}" class="${filter === k ? 'on' : ''}" aria-pressed="${filter === k}">${l} <small>${n[k]}</small></button>`).join('');
    if (!all.length) return `<section class="tempty"><div class="demo" aria-hidden="true"><i style="--c:#ffc93c;--cl:#ffedb8;--p:70%"></i><i style="--c:#ff8fc0;--cl:#ffdceb;--p:40%"></i><i style="--c:#6dbbff;--cl:#d3eaff;--p:20%"></i></div><h2>Noch keine Aufgaben</h2><p class="soft">Schreib unten die erste hinein. Danach kannst du mit dem Finger über die Karte schieben, um den Fortschritt zu ändern.</p></section>`;
    return `<div class="tbar"><div class="seg">${seg}</div><select data-c="tsort" aria-label="Sortieren">${[['prio', 'Priorität'], ['due', 'Datum'], ['neu', 'Neueste']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
${show.map(card).join('') || `<p class="soft tnone">${filter === 'done' ? 'Noch nichts erledigt.' : 'Alles erledigt.'}</p>`}`;
  }

  function composer() {
    return `<form id="tform" class="comp" style="--c:${COLORS[draft.color][1]}"><div class="opts">${colors(draft.color, 'dcolor')}<div class="lab">Priorität, 1 ist am wichtigsten</div>${prios(draft.prio, 'dprio')}<label class="dt">Wunschdatum<input type="date" id="d-due" value="${esc(draft.due)}"></label></div>
<div class="line"><input id="d-title" autocomplete="off" enterkeyhint="done" maxlength="200" placeholder="Neue Aufgabe" aria-label="Neue Aufgabe" value="${esc(draft.title)}"><button aria-label="Aufgabe eintragen">${icon('add')}</button></div></form>`;
  }
  const setComposer = on => $('#tform')?.classList.toggle('open', on);
  function redrawComposer() { draft.title = $('#d-title').value; draft.due = $('#d-due').value; $('#nav').innerHTML = composer(); setComposer(true); $('#d-title').focus(); }

  function remind(t) {
    const tm = remTime(t), mode = !tm ? '' : t.remd ? '1' : '0', at = remindAt(t);
    return `<h3 class="rh">Erinnerung</h3><div class="quick">${[['', 'Keine'], ['0', 'Am Tag'], ['1', 'Tag vorher']].map(([v, l]) => `<button data-a="trem" data-v="${v}" class="${v === mode ? 'on' : ''}" aria-pressed="${v === mode}">${l}</button>`).join('')}</div>
${tm ? `<label class="dt">Uhrzeit<input type="time" id="t-rem" value="${esc(tm)}"></label>${at && at < Date.now() ? '<p class="soft s rn">Dieser Zeitpunkt ist schon vorbei.</p>' : ''}${N && !N.canNotify() ? '<p class="note rn">Dieses Handy darf noch keine Benachrichtigungen zeigen.</p><button class="btn alt" data-a="tallow">Benachrichtigungen erlauben</button>' : ''}` : ''}`;
  }
  // Alle anstehenden Erinnerungen ans Handy geben. Was eben erst fällig war, bleibt dabei, damit nichts verloren geht.
  let sent = '';
  function remindersToPhone() {
    if (!N) return;
    const l = by('todo').map(t => ({ id: t.id, title: t.title, text: dueText(t.due || today(), t.remd ? minusDay(t.due) : t.due || today()).text + ' fällig', at: remindAt(t) })).filter(r => r.at > Date.now() - 864e5).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(0, 200), s = JSON.stringify(l);
    if (s !== sent) { sent = s; N.setReminders(s); }
  }
  const minusDay = iso => { const e = new Date(iso + 'T12:00:00Z'); e.setUTCDate(e.getUTCDate() - 1); return e.toISOString().slice(0, 10); };
  // Einmal von selbst fragen, danach nur noch auf Knopfdruck.
  function askNotify(id) { if (N && !N.canNotify() && !localStorage.getItem('notifyasked') && (id ? remindAt(get(id)) : by('todo').some(t => remindAt(t) > Date.now()))) { localStorage.setItem('notifyasked', '1'); N.askNotify(false); } }
  function openFromPhone() { const id = N && N.takeOpen(); if (id && get(id)) { flush(); x.show(); open = id; if ($('#layer').firstChild) closeSheet(); else render(); $('#view').scrollTop = 0; } }
  function detail(t) {
    const p = prog(t), ph = picsOf(t.id), have = new Set(pics.list()), su = subsOf(t.id), d = today(), plus = n => { const e = new Date(d + 'T12:00:00'); e.setDate(e.getDate() + n); return e.toISOString().slice(0, 10); };
    const sat = plus((6 - new Date(d + 'T12:00:00').getDay()) % 7), quick = [['Heute', d], ['Morgen', plus(1)], ['Samstag', sat]].filter((q, i, l) => l.findIndex(o => o[1] === q[1]) === i);
    return `<section class="thero ${p === 100 ? 'done' : ''} ${t.id === burst ? 'burst' : ''}" style="${cardVars(t)}"><textarea id="t-title" rows="1" maxlength="200" aria-label="Aufgabe">${esc(t.title)}</textarea>
<div class="pct"><b id="t-pct">${p}<small> %</small></b><button class="fin" data-a="tcheck" data-id="${esc(t.id)}">${icon('check')}${p === 100 ? 'Erledigt' : 'Abhaken'}</button></div>
<input id="t-range" type="range" min="0" max="100" step="10" value="${p}" aria-label="Fortschritt in Prozent"><div class="ticks" aria-hidden="true">${'<i></i>'.repeat(11)}</div></section>
<section class="card"><h2>Unterpunkte${su.length ? ` <small>${su.filter(s => s.done).length} von ${su.length}</small>` : ''}</h2>${su.map(s => `<div class="sub ${s.done ? 'on' : ''}"><button class="sc" role="checkbox" aria-checked="${!!s.done}" data-a="scheck" data-id="${esc(s.id)}" aria-label="${esc(s.title)}"><i>${icon('check')}</i></button><input data-s="${esc(s.id)}" value="${esc(s.title)}" maxlength="200" autocomplete="off" enterkeyhint="done" aria-label="Unterpunkt"><button class="sx" data-a="sdel" data-id="${esc(s.id)}" aria-label="${esc(s.title)} löschen">${icon('x')}</button></div>`).join('')}
<form id="sform" class="sub neu"><span class="sc">${icon('add')}</span><input id="s-new" autocomplete="off" enterkeyhint="done" maxlength="200" placeholder="Unterpunkt hinzufügen" aria-label="Unterpunkt hinzufügen"></form></section>
<section class="card"><h2>Priorität</h2>${prios(prio(t), 'tprio')}<p class="soft s ends"><span>am wichtigsten</span><span>kann warten</span></p></section>
<section class="card"><h2>Farbe</h2>${colors(t.color, 'tcolor')}</section>
<section class="card"><h2>Wunschdatum</h2><div class="due"><input type="date" id="t-due" aria-label="Wunschdatum" value="${esc(t.due || '')}">${t.due ? '<button class="link" data-a="tdue" data-v="">Entfernen</button>' : ''}</div><div class="quick">${quick.map(([l, v]) => `<button data-a="tdue" data-v="${v}" class="${t.due === v ? 'on' : ''}">${l}</button>`).join('')}</div>${t.due ? remind(t) : ''}</section>
<section class="card"><h2>Notizen</h2><textarea id="t-text" class="note-in" placeholder="Was gehört dazu?" aria-label="Notizen">${esc(t.text || '')}</textarea></section>
<section class="card"><h2>Bilder${ph.length ? ` <small>${ph.length}</small>` : ''}</h2>${ph.length ? `<div class="grid">${ph.map((q, i) => have.has(q.id) ? `<button data-a="tview" data-v="${i}" aria-label="Bild ${i + 1} ansehen"><img src="${pics.url(q.id)}" alt="" loading="lazy" decoding="async"></button>` : '<div class="wait">Bild kommt noch vom anderen Handy</div>').join('')}</div>` : ''}
<div class="two"><button class="btn" data-a="tcam">${icon('cam')}Kamera</button><button class="btn alt" data-a="tgal">${icon('pic')}Galerie</button></div></section>
<button class="btn bad" data-a="tdel">Aufgabe löschen</button>`;
  }
  const grow = e => { if (e) { e.style.height = 'auto'; e.style.height = e.scrollHeight + 'px'; } };

  function draw() {
    const t = open && get(open), v = $('#view'), y = v.scrollTop;
    if (open && !t) open = null;
    v.innerHTML = open ? detail(t) : list();
    const nav = $('#nav');
    if (open) nav.innerHTML = ''; else if (!nav.contains(document.activeElement) || !$('#tform')) nav.innerHTML = composer();
    if (open) { grow($('#t-title')); grow($('#t-text')); }
    v.scrollTop = y;
    if (fresh || burst) setTimeout(() => { fresh = burst = null; }, 0);
  }

  // ---------- Erledigt und Fortschritt ----------
  function setProgress(id, p) {
    const t = get(id); if (!t) return;
    const was = prog(t); if (p === was) { render(); return; }
    if (p < 100) { save(id, { p, q: p }); render(); return; }
    confirmSheet('Aufgabe erledigt?', `„${t.title}“ wird abgehakt und bleibt in der Liste stehen.`, 'Ja, erledigt', () => { burst = id; save(id, { p: 100, q: was }); closeSheet(); }, 'Noch nicht');
  }

  // ---------- Bilder ----------
  async function addPics(id, files) {
    let bad = 0, ok = 0;
    if (files.length) toast(files.length > 1 ? `${files.length} Bilder werden eingefügt …` : 'Bild wird eingefügt …');
    for (const f of files) { await new Promise(r => setTimeout(r, 30)); let b = null; try { b = await shrink(f); } catch (e) { console.error(e); } b && storePic(id, b) ? ok++ : bad++; }
    if (bad) toast(bad === 1 ? 'Ein Bild ließ sich nicht einfügen.' : `${bad} Bilder ließen sich nicht einfügen.`); else if (ok) toast(ok > 1 ? 'Bilder eingefügt.' : 'Bild eingefügt.');
    x.soft();
  }
  function storePic(id, b64) {
    const pid = uid('p'); if (!get(id) || !pics.save(pid, b64)) return false;
    put({ id: pid, k: 'pic', t: id, at: Date.now() }); return true;
  }
  // Auch nach einem Neustart: Android beendet die App manchmal, während die Kamera offen ist.
  async function takePhotos(startup) {
    let j, id = null, ok = 0, bad = 0;
    while (N && (j = N.takePhoto())) { const o = JSON.parse(j); if (x.otherPhoto(o, startup)) continue; if (o.data && storePic(o.t, o.data)) { id = o.t; ok++; } else bad++; x.soft(); await new Promise(r => setTimeout(r, 20)); }
    if (id && startup) { x.show(); open = id; render(); }
    if (bad) toast(bad === 1 ? 'Ein Bild ließ sich nicht einfügen.' : `${bad} Bilder ließen sich nicht einfügen.`); else if (ok) toast(ok > 1 ? `${ok} Bilder eingefügt.` : 'Bild eingefügt.');
  }
  function viewer(at) {
    const have = new Set(pics.list()), all = picsOf(open), l = all.filter(q => have.has(q.id));
    $('#layer').innerHTML = `<div class="viewer" role="dialog" aria-modal="true" aria-label="Bilder"><div class="vt"><button class="x" data-a="close" aria-label="Schließen">×</button><button class="link" data-a="tpicdel">Löschen</button></div><div class="vs">${l.map(q => `<figure data-id="${esc(q.id)}"><img src="${pics.url(q.id)}" alt=""></figure>`).join('')}</div></div>`;
    const s = $('.vs'), i = Math.max(0, l.findIndex(q => q.id === all[at]?.id)); s.scrollLeft = i * s.clientWidth;
  }
  const picGone = q => { del(q.id); pics.del(q.id); };

  const actions = {
    todo: () => { x.show(); open = null; render(); $('#view').scrollTop = 0; askNotify(); },
    tback: () => { flush(); open = null; render(); $('#view').scrollTop = 0; },
    topen: e => { if (Date.now() < noClick) return; $('#d-title')?.blur(); open = e.id; render(); $('#view').scrollTop = 0; },
    tcheck: e => { flush(); const t = get(e.id); if (!t) return; if (prog(t) === 100) setProgress(e.id, t.q < 100 ? +t.q || 0 : 0); else setProgress(e.id, 100); },
    tfilter: e => { filter = e.v; render(); $('#view').scrollTop = 0; },
    dcolor: e => { draft.color = e.v; redrawComposer(); }, dprio: e => { draft.prio = +e.v; redrawComposer(); },
    tprio: e => { flush(); save(open, { prio: +e.v }); render(); }, tcolor: e => { flush(); save(open, { color: e.v }); render(); }, tdue: e => { flush(); save(open, { due: e.v }); render(); askNotify(open); },
    trem: e => { flush(); const t = get(open); save(open, e.v === '' ? { rem: '' } : { rem: remTime(t) || '09:00', remd: +e.v }); render(); askNotify(open); }, tallow: () => { const again = localStorage.getItem('notifyasked') === '2'; localStorage.setItem('notifyasked', '2'); N.askNotify(again); },
    scheck: e => { flush(); const s = S().recs[e.id], t = s && get(s.t); if (!t || s.d) return; const done = !s.done; put({ ...s, done }); const l = subsOf(t.id), n = l.filter(q => q.done).length; if (prog(t) < 100) { const p = subProgress(prog(t), n, l.length, done); if (p !== prog(t)) save(t.id, { p, q: p }); } render(); if (done && n === l.length && prog(get(t.id)) < 100) setProgress(t.id, 100); },
    sdel: e => { flush(); del(e.id); render(); },
    tcam: () => { flush(); N ? N.capture(open) : chooseFile('image/*', f => addPics(open, f)); },
    tgal: () => { flush(); const id = open; N ? N.pick(id) : chooseFile('image/*', f => addPics(id, f), true); },
    tview: e => { flush(); viewer(+e.v); },
    tpicdel: () => { const s = $('.vs'), f = s.children[Math.round(s.scrollLeft / s.clientWidth)], q = f && S().recs[f.dataset.id]; if (q) confirmSheet('Bild löschen?', 'Es verschwindet auf beiden Handys.', 'Löschen', () => { picGone(q); closeSheet(); }); },
    tdel: () => { flush(); const t = get(open); confirmSheet('Aufgabe löschen?', `„${t.title}“ verschwindet mit Notizen und Bildern auf beiden Handys.`, 'Löschen', () => { const id = open; open = null; const ph = picsOf(id); del(id, ...ph.map(q => q.id), ...subsOf(id).map(s => s.id)); ph.forEach(q => pics.del(q.id)); closeSheet(); toast('Gelöscht.'); }); },
  };

  // ---------- Eingaben ----------
  function flush() {
    clearTimeout(textT); const t = open && get(open); if (!t || !$('#t-text')) return;
    const title = $('#t-title').value.replace(/\s*\n\s*/g, ' ').trim(), text = $('#t-text').value, ch = {};
    if (title && $('#t-title').dataset.dirty && title !== t.title) ch.title = title;
    if ($('#t-text').dataset.dirty && text !== (t.text || '')) ch.text = text;
    if (Object.keys(ch).length) save(open, ch);
    delete $('#t-title').dataset.dirty; delete $('#t-text').dataset.dirty;
  }
  document.addEventListener('input', ev => {
    const e = ev.target;
    if (e.id === 't-title' || e.id === 't-text') { e.dataset.dirty = 1; if (e.id === 't-title' && e.value.includes('\n')) { e.value = e.value.replace(/\n/g, ''); e.blur(); } grow(e); clearTimeout(textT); textT = setTimeout(flush, 700); }
    if (e.id === 't-range') { $('#t-pct').firstChild.data = e.value; $('.thero').style.setProperty('--p', e.value + '%'); }
  });
  document.addEventListener('change', ev => {
    const e = ev.target;
    if (e.id === 't-range') { flush(); setProgress(open, +e.value); }
    if (e.id === 't-due') { flush(); save(open, { due: e.value }); e.blur(); render(); askNotify(open); }
    if (e.id === 't-rem' && e.value) { flush(); save(open, { rem: e.value }); e.blur(); render(); }
    if (e.dataset.s) { const s = S().recs[e.dataset.s], v = e.value.trim(); if (s && !s.d && v !== s.title) { if (v) put({ ...s, title: v }); else del(s.id); x.soft(); } }
    if (e.dataset.c === 'tsort') { sort = e.value; localStorage.setItem('todosort', sort); render(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  document.addEventListener('focusin', ev => { if (ev.target.id === 'd-title') setComposer(true); });
  document.addEventListener('pointerdown', ev => { // Tippen neben das Eingabefeld klappt es wieder ein
    if ($('#tform.open') && !ev.target.closest('#tform') && !ev.target.closest('#layer')) { setComposer(false); document.activeElement?.blur(); noClick = Date.now() + 350; }
  }, true);
  document.addEventListener('submit', ev => {
    if (ev.target.id === 'sform') { ev.preventDefault(); const v = $('#s-new').value.trim(); if (!v || !open) return; flush(); put({ id: uid('s'), k: 'sub', t: open, title: v, done: false, at: Date.now() }); draw(); $('#s-new').focus({ preventScroll: true }); $('#sform').scrollIntoView({ block: 'nearest' }); return; }
    if (ev.target.id !== 'tform') return; ev.preventDefault();
    const title = $('#d-title').value.trim(); if (!title) { $('#d-title').focus(); return; }
    const now = Date.now(), t = { id: uid('t'), k: 'todo', title, text: '', color: draft.color, prio: draft.prio, due: $('#d-due').value, p: 0, q: 0, at: now, f: {} };
    localStorage.setItem('todocolor', draft.color); fresh = t.id; if (filter === 'done') filter = 'all';
    put(t); const c = draft.color; draft = { ...newDraft(), color: c }; $('#nav').innerHTML = composer(); setComposer(true); draw(); $('#d-title').focus();
    askNotify(t.id);
    document.querySelector(`[data-t="${t.id}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  // Über die Karte schieben ändert den Fortschritt in 10-%-Schritten.
  document.addEventListener('pointerdown', ev => {
    const c = ev.target.closest('.todo'); if (!c || !ev.isPrimary || ev.target.closest('.ck')) return;
    const t = get(c.dataset.t); if (t) drag = { c, id: t.id, x: ev.clientX, y: ev.clientY, from: prog(t), p: prog(t), on: false, w: c.clientWidth, ptr: ev.pointerId };
  });
  document.addEventListener('pointermove', ev => {
    if (!drag || ev.pointerId !== drag.ptr) return; const dx = ev.clientX - drag.x;
    if (!drag.on) { if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(ev.clientY - drag.y) * 1.5) return; drag.on = true; drag.x = ev.clientX; drag.c.setPointerCapture(ev.pointerId); drag.c.classList.add('drag'); return; }
    drag.p = Math.min(100, Math.max(0, drag.from + Math.round(dx / drag.w * 11) * 10));
    drag.c.style.setProperty('--p', drag.p + '%'); drag.c.querySelector('.pc').textContent = drag.p + ' %';
  });
  const end = ok => ev => { if (!drag || ev.pointerId !== drag.ptr) return; const d = drag; drag = null; if (!d.on) return; noClick = Date.now() + 350; d.c.classList.remove('drag'); ok ? setProgress(d.id, d.p) : render(); };
  document.addEventListener('pointerup', end(true)); document.addEventListener('pointercancel', end(false));
  document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset?.s) ev.target.blur(); });
  document.addEventListener('dblclick', ev => { const f = ev.target.closest('.vs figure'); if (f) { f.classList.toggle('zoom'); f.scrollTo(f.scrollWidth / 4, f.scrollHeight / 4); } });

  return {
    draw, actions, takePhotos, remindersToPhone, openFromPhone, flush, detailOpen: () => !!open, dragging: () => !!drag,
    title: () => (open ? 'Aufgabe' : 'ToDo'), back: () => { if ($('#tform.open')) { setComposer(false); document.activeElement?.blur(); return true; } if (open) { actions.tback(); return true; } return false; },
    preview: () => { const o = by('todo').filter(t => prog(t) < 100), late = o.filter(t => t.due && t.due < today()).length; return { n: o.length, late, top: sortTodos(o, 'prio').slice(0, 3) }; },
  };
}
