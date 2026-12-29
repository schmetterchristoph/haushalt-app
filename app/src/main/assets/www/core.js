// Reine Logik ohne Oberfläche: Kontoauszüge lesen, Wiederkehrendes erkennen, Summen bilden.
// Alle Beträge sind ganze Cent. Kosten sind negativ in Umsätzen, positiv in Fixkosten.

// 'w' = wöchentlich, sonst Anzahl Monate.
export const INTERVALS = { w: 'Wöchentlich', 1: 'Monatlich', 2: 'Alle 2 Monate', 3: 'Vierteljährlich', 6: 'Halbjährlich', 12: 'Jährlich' };

export const perYear = iv => (iv === 'w' ? 52 : 12 / iv);

export const CATS = {
  wohnen: ['Wohnen', '🏠'], energie: ['Strom, Gas, Wasser', '💡'], internet: ['Internet und Handy', '📶'],
  versicherung: ['Versicherungen', '🛡️'], kredit: ['Kredite und Raten', '🏦'], steuern: ['Steuern und Gebühren', '🧾'],
  auto: ['Auto und Verkehr', '🚗'], abos: ['Abos und Mitgliedschaften', '📺'], kinder: ['Kinder', '🧸'],
  lebensmittel: ['Lebensmittel', '🛒'], drogerie: ['Drogerie', '🧴'], gesundheit: ['Gesundheit', '💊'],
  restaurant: ['Essen gehen', '🍽️'], kleidung: ['Kleidung', '👕'], einkauf: ['Einkäufe', '📦'],
  freizeit: ['Freizeit und Urlaub', '🎈'], tiere: ['Haustiere', '🐾'], bargeld: ['Bargeld', '💶'],
  sonstiges: ['Sonstiges', '•'], umbuchung: ['Sparen und Umbuchungen', '🔁'], einnahmen: ['Einnahmen', '💰'],
};

// Kategorien, in denen regelmäßiges Einkaufen kein Vertrag ist.
const SHOPPING = new Set(['lebensmittel', 'drogerie', 'restaurant', 'kleidung', 'einkauf', 'freizeit', 'gesundheit', 'bargeld', 'tiere', 'sonstiges', 'umbuchung', 'auto']);
const CONTRACT = new Set(['wohnen', 'energie', 'internet', 'versicherung', 'kredit', 'steuern', 'abos', 'kinder']);

const RULES = [
  ['bargeld', /geldautomat|bargeld|auszahlung|\bga nr|\batm\b|abhebung/],
  ['umbuchung', /umbuchung|uebertrag eigen|sparplan|sparkonto|tagesgeld|depot|trade republic|scalable|bausparen|bausparkasse|kreditkartenabrechnung/],
  ['steuern', /finanzamt|steuer|rundfunk|ard zdf|beitragsservice|stadtkasse|gemeindekasse|abfall|\bmuell(abfuhr|gebuehr\w*)?\b|grundbesitz|kontofuehrung|entgeltabschluss|kontoentgelt|kartenentgelt|rechnungsabschluss/],
  ['versicherung', /versicher|allianz|\bhuk\b|huk24|ergo|debeka|\baxa\b|generali|cosmos|signal iduna|gothaer|r v allg|\bdevk\b|lvm|provinzial|wuerttembergische|zurich|hanse ?merkur|barmenia|nuernberger|haftpflicht|hausrat|rechtsschutz|\badac\b|\barag\b|alte leipziger|continentale|\bvhv\b|\bverti\b/],
  ['energie', /stadtwerk|strom|\bgas\b|energie|\be ?on\b|vattenfall|enbw|eprimo|yello|\bewe\b|\brwe\b|lichtblick|naturstrom|octopus|tibber|fernwaerme|wasserwerk|wasserverband|abwasser|enercity|mainova|swm\b|rheinenergie|heizoel|entega/],
  ['internet', /telekom|vodafone|telefonica|\bo2\b|1 1 telecom|1und1|congstar|drillisch|freenet|klarmobil|winsim|aldi talk|unitymedia|glasfaser|ewe tel|netcologne|m net|simon mobile|fraenk|pyur|telefon|mobilfunk|dsl/],
  ['wohnen', /miete|hausgeld|wohnungsbau|hausverwaltung|immobilien|vonovia|wohngeld|nebenkosten|\bwohnbau|deutsche wohnen|grundmiete/],
  ['kredit', /darlehen|kredit|tilgung|ratenzahlung|leasing|santander|consors finanz|targobank|easycredit|teambank|bmw bank|volkswagen bank|vw fs|annuitaet/],
  ['abos', /netflix|spotify|disney|amazon prime|prime video|amazon digital|audible|dazn|\bsky\b|youtube|google|apple com|apple services|itunes|icloud|microsoft|adobe|\brtl\b|joyn|\bwow\b|playstation|nintendo|xbox|zeitung|\babo\b|abonnement|fitness|mcfit|clever fit|urban sports|mitglied|verein\b|\bgym\b|openai|anthropic|dropbox|spende|patreon|deezer|tidal|waipu|zattoo|parship|adac mitglied/],
  ['kinder', /kita|kindergarten|kindertages|schule|\bhort\b|musikschule|taschengeld|unterhalt|elternbeitrag|spielwaren|smyths/],
  ['lebensmittel', /rewe|edeka|aldi|lidl|\bpenny\b|\bnetto\b|kaufland|norma\b|tegut|globus|famila|marktkauf|denns|alnatura|baecker|baeckerei|metzger|fleischerei|getraenke|nahkauf|\bhit\b|combi|wasgau|bio company|supermarkt|lebensmittel|picnic|flink|gorillas|hellofresh/],
  ['drogerie', /\bdm\b|rossmann|mueller handels|drogerie|douglas|budni/],
  ['auto', /aral|shell|esso|\bjet\b|total ?energies|tankstelle|\bstar\b|\bhem\b|\btank|\bagip\b|\beni\b|\bavia\b|kfz|werkstatt|\batu\b|parken|parkhaus|deutsche bahn|db vertrieb|\bbvg\b|\bmvg\b|\bhvv\b|\brmv\b|\bvrr\b|deutschlandticket|tuev|dekra|reifen|adac|ionity|flixbus|uber\b|autohaus|\bq1 |raiffeisen/],
  ['gesundheit', /apotheke|arzt|praxis|zahn|klinik|krankenhaus|optik|fielmann|apollo|physio|docmorris|krankenkasse/],
  ['restaurant', /restaurant|pizz|burger|mcdonald|kfc\b|subway|lieferando|wolt\b|cafe|starbucks|gasthaus|gasthof|imbiss|doener|kebap|sushi|bistro|eiscafe|\bbar\b|mensa|kantine|backwerk|nordsee/],
  ['kleidung', /zalando|h ?m hennes|\bh&m\b|c ?a mode|\bzara\b|about you|deichmann|\bkik\b|takko|new yorker|primark|peek|breuninger|decathlon|bonprix|ernstings/],
  ['tiere', /fressnapf|zooplus|tierarzt|futterhaus|tierklinik/],
  ['freizeit', /kino|theater|museum|schwimmbad|therme|hotel|booking|airbnb|reise|\btui\b|ryanair|lufthansa|eurowings|eventim|\bzoo\b|freizeitpark|steam|camping/],
  ['einkauf', /amazon|amzn|ebay|\botto\b|ikea|media ?markt|saturn|\bobi\b|bauhaus|hornbach|toom|hagebau|\btedi\b|action\b|woolworth|temu|\bshein\b|klarna|kleinanzeigen|etsy|poco|xxxlutz|roller|jysk|thalia|\btchibo\b|paypal|galeria/],
];

export function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}

const INCOME = /gehalt|\blohn|bezuege|rente\b|rentenversicherung bund|kindergeld|familienkasse|elterngeld|bafoeg|besoldung|\bsold\b/;

export function categorize(name, purpose, amount) {
  const n = norm(realMerchant(name, purpose)), all = n + ' ' + norm(purpose);
  if (amount > 0) return /umbuchung|uebertrag eigen|sparkonto|tagesgeld/.test(all) ? 'umbuchung' : 'einnahmen';
  // Der Name ist verlässlicher als der Verwendungszweck.
  for (const [cat, re] of RULES) if (re.test(n)) {
    if (cat === 'einkauf' || cat === 'auto') { const abo = RULES.find(r => r[0] === 'abos')[1]; if (/prime|abo\b/.test(all) && abo.test(all)) return 'abos'; }
    return cat;
  }
  for (const [cat, re] of RULES) if (re.test(all)) return cat;
  return 'sonstiges';
}

// PayPal & Co. verstecken den Händler im Verwendungszweck.
function realMerchant(name, purpose) {
  if (/paypal|klarna/i.test(name)) {
    const m = /(?:ihr einkauf bei|einkauf bei|bei)\s+([^,;/]+)/i.exec(purpose || '');
    if (m && m[1].trim().length > 2 && !/paypal/i.test(m[1])) return m[1].trim();
  }
  return name;
}

const NOISE = new Set('gmbh ag se co kg kgaa mbh ohg ev e v bv b nv sa sarl s a r l ltd inc llc plc cie et gbr ug und sagt danke deutschland germany europe europa international intl de the der die das fuer'.split(' '));

export function merchantKey(name, purpose) {
  const base = realMerchant(name, purpose).replace(/\/\/.*/, '');
  let t = norm(base).split(' ').filter(w => w && !NOISE.has(w) && !/^\d/.test(w) && !/\d{3,}/.test(w));
  if (!t.length) t = norm(purpose).split(' ').filter(w => w.length > 2 && !/\d/.test(w) && !NOISE.has(w));
  return t.slice(0, 2).join(' ') || 'unbekannt';
}

export function niceName(name, purpose) {
  let s = realMerchant(name || purpose || 'Unbekannt', purpose).replace(/\/\/.*/, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s+sagt danke\.?.*/i, '').replace(/[\s.,;:/-]+$/, '');
  if (s.length > 3 && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s\-/.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  s = s.replace(/\b(gmbh|mbh|kg|ag|se)\b/gi, m => ({ gmbh: 'GmbH', mbh: 'mbH' })[m.toLowerCase()] || m.toUpperCase());
  return s.slice(0, 48) || 'Unbekannt';
}

// ---------- Zahlen und Daten ----------

export function parseAmount(raw) {
  let s = String(raw ?? '').replace(/[−–]/g, '-').replace(/\s|EUR|€|'/gi, '');
  let sign = 1;
  const sh = /([SH])$/i.exec(s);
  if (sh) { if (sh[1].toUpperCase() === 'S') sign = -1; s = s.slice(0, -1); }
  if (/^-|-$/.test(s) || /^\(.*\)$/.test(s)) sign = -1;
  s = s.replace(/[()+-]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > d) s = s.replace(/\./g, '').replace(',', '.');
  else if (d > c) s = (c < 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) ? s.replace(/\./g, '') : s.replace(/,/g, '');
  const v = Number(s);
  return Number.isFinite(v) ? sign * Math.round(v * 100) : null;
}

const pad = n => String(n).padStart(2, '0');
export function parseDate(raw) {
  const s = String(raw ?? '').trim();
  let m = /^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/.exec(s);
  if (m) return mk(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? mk(m[1], m[2], m[3]) : null;
}
function mk(y, m, d) {
  y = +y; m = +m; d = +d;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}
const days = iso => Date.parse(iso + 'T00:00:00Z') / 864e5;
export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(d, last))}`;
}

// ---------- CSV ----------

export function decodeText(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('windows-1252').decode(b); }
}

function splitCsv(text, delim) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell.trim() === '') { q = true; cell = ''; }
    else if (c === delim) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

const COL = {
  date: [/^buchungstag/, /^buchungsdatum/, /^buchung$/, /^datum/, /^booking date/, /^date/, /^started date/, /^wertstellung/, /^valuta/],
  amount: [/^betrag(?! ursp)(?!.*(waehrung$|fremd))/, /^umsatz(?!.*(typ|art|status))/, /^amount(?!.*foreign)/, /^betrag/],
  soll: [/^soll$|^soll eur|^belastung|^lastschrift$|^ausgang/],
  haben: [/^haben$|^haben eur|^gutschrift$|^eingang/],
  sh: [/^soll haben|^s h$|^kennzeichen/],
  name: [/^name zahlungsbeteiligter/, /^beguenstigter/, /^auftraggeber/, /^empfaenger(?!.*iban)/, /^partner name/, /^payee/, /^zahlungsempfaenger/, /^gegenpartei/, /^name/, /^beschreibung/, /^description/],
  payer: [/^zahlungspflichtige/],
  purpose: [/^verwendungszweck/, /^vorgang.*verwendung/, /^payment reference/, /^buchungstext/, /^buchungsinformation/, /^beschreibung/, /^description/, /^vorgang/],
  type: [/^buchungstext/, /^umsatztyp/, /^umsatzart/, /^type/, /^vorgang/],
  status: [/^status/, /^info/],
};
const findCol = (head, pats, not = []) => { for (const p of pats) { const i = head.findIndex((h, j) => p.test(h) && !not.includes(j)); if (i >= 0) return i; } return -1; };

export function parseCsv(text) {
  text = text.replace(/^\ufeff/, '');
  let best = null;
  for (const d of [';', ',', '\t', '|']) {
    const rows = splitCsv(text, d);
    const hi = rows.slice(0, 40).findIndex(r => {
      const h = r.map(norm);
      return r.length >= 3 && findCol(h, COL.date) >= 0 && (findCol(h, COL.amount) >= 0 || findCol(h, COL.soll) >= 0);
    });
    if (hi >= 0 && (!best || rows[hi].length > best.rows[best.hi].length)) best = { rows, hi };
  }
  if (!best) return { tx: [], check: null };
  const h = best.rows[best.hi].map(norm), c = {};
  c.date = findCol(h, COL.date); c.sh = findCol(h, COL.sh);
  c.soll = findCol(h, COL.soll, [c.sh]); c.haben = findCol(h, COL.haben, [c.sh]);
  c.amount = findCol(h, COL.amount, [c.sh]);
  c.name = findCol(h, COL.name); c.payer = findCol(h, COL.payer);
  c.purpose = findCol(h, COL.purpose, [c.name]); c.type = findCol(h, COL.type, [c.purpose, c.name]);
  c.status = findCol(h, COL.status, [c.date]);
  const tx = [];
  for (const r of best.rows.slice(best.hi + 1)) {
    const date = parseDate(r[c.date]); if (!date) continue;
    if (c.status >= 0 && /vorgemerkt|pending|reverted/i.test(r[c.status] || '')) continue;
    let a = c.amount >= 0 ? parseAmount(r[c.amount]) : null;
    if (a === null && c.soll >= 0) {
      const s = parseAmount(r[c.soll]), g = c.haben >= 0 ? parseAmount(r[c.haben]) : null;
      a = s ? -Math.abs(s) : g ? Math.abs(g) : null;
    } else if (a !== null && c.sh >= 0) {
      if (/^(s|soll)$/i.test(r[c.sh])) a = -Math.abs(a); else if (/^(h|haben)$/i.test(r[c.sh])) a = Math.abs(a);
    }
    if (!a) continue;
    const g = i => (i >= 0 ? r[i] || '' : '');
    let name = c.payer >= 0 && a > 0 ? g(c.payer) || g(c.name) : g(c.name);
    const purpose = [g(c.type), g(c.purpose)].filter(Boolean).join(' · ');
    if (!name) name = g(c.purpose) || g(c.type);
    tx.push({ date, amount: a, name, purpose });
  }
  return { tx, check: null };
}

// ---------- CAMT.052/053 (XML) ----------

export function parseCamt(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml'), tx = [];
  const all = (el, n) => [...el.getElementsByTagNameNS('*', n)], one = (el, n) => all(el, n)[0]?.textContent.trim() || '';
  for (const e of all(doc, 'Ntry')) {
    if (/PDNG/.test(one(e, 'Sts'))) continue;
    const kids = n => [...e.children].find(x => x.localName === n);
    const cents = Math.round(Number(kids('Amt')?.textContent) * 100), neg = kids('CdtDbtInd')?.textContent.trim() === 'DBIT';
    const date = parseDate((kids('BookgDt') || e).textContent.trim());
    if (!cents || !date) continue;
    const party = all(e, neg ? 'Cdtr' : 'Dbtr')[0];
    const purpose = all(e, 'Ustrd').map(x => x.textContent.trim()).join(' ');
    tx.push({ date, amount: neg ? -cents : cents, name: (party && one(party, 'Nm')) || one(e, 'AddtlNtryInf') || purpose, purpose });
  }
  return { tx, check: null };
}

// ---------- PDF ----------
// words: [{page, x, x2, y, h, s}] aus pdf.js; wir setzen daraus Zeilen zusammen.

const AMT = /^([+\-−–]?)\s?(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s?([+\-−–]|S|H)?$/;
const D_FULL = /^(\d{2})\.(\d{2})\.(\d{4}|\d{2})$/, D_SHORT = /^(\d{2})\.(\d{2})\.?$/;
const BALANCE = /kontostand|saldo|uebertrag|anfangsbestand|endbestand|alter stand|neuer stand|zwischensumme|summe\b|dispo|kreditlinie/;
const TYPE = /^(?:sepa[- ]?)?(?:(?:basis|folge|erst|einmal|firmen|online|echtzeit|dauer|euro)[- ]?)*(?:lastschrift(?:einzug)?|dauerauftrag|(?:ü|ue)berweisung(?:sgutschrift)?|(?:ü|ue)berweisungsauftrag|gutschrift|kartenzahlung|kartenumsatz|kartenverf(?:ü|ue)gung|debitkarte(?:nzahlung)?|girocard|visa debitkartenumsatz|visa|lohn(?:[/ ]*gehalt)?|gehalt(?:[/ ]*rente)?|abbuchung|zahlungseingang|einzug|terminüberweisung|auszahlung girocard)(?:\s*(?:von|an)(?=\s|$))?(?:\s*pn:?\s*\d+)?[\s:,-]*/i;

export function linesFromWords(words) {
  const lines = [];
  const sorted = [...words].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  for (const w of sorted) {
    const l = lines[lines.length - 1];
    if (l && l.page === w.page && Math.abs(l.y - w.y) <= Math.max(2, w.h * 0.3)) l.words.push(w);
    else lines.push({ page: w.page, y: w.y, h: w.h, words: [w] });
  }
  for (const l of lines) {
    l.words.sort((a, b) => a.x - b.x);
    // "- 45,00", "45,00 -" und "45,00 S" zusammenziehen
    const out = [];
    for (const w of l.words) {
      const p = out[out.length - 1];
      if (p && /^[+\-−–]$/.test(p.s) && /^\d[\d.]*,\d{2}/.test(w.s) && w.x - p.x2 < 14) { p.s += w.s; p.x2 = w.x2; }
      else if (p && /^[+\-−–]?\d[\d.]*,\d{2}$/.test(p.s) && /^([+\-−–]|S|H)$/.test(w.s) && w.x - p.x2 < 22) { p.s += w.s; p.x2 = w.x2; }
      else out.push({ ...w });
    }
    l.words = out.filter(w => !/^(EUR|€)$/i.test(w.s)).map(w => ({ ...w, s: w.s.replace(/(?<=\d)€$/, '') }));
    l.text = l.words.map(w => w.s).join(' ');
  }
  return lines.filter(l => l.words.length);
}

export function parsePdfWords(words) {
  const lines = linesFromWords(words);
  const full = lines.map(l => l.text).join('\n');
  // Bezugsdatum für Buchungen ohne Jahr: spätestes volles Datum im Kopf, sonst "Auszug 3/2026".
  const head = lines.filter(l => /auszug|kontostand|saldo|zeitraum|erstellt|vom|bis|stand/i.test(l.text)).map(l => l.text).join(' ');
  const fulls = [...(head || full).matchAll(/(?<!\d)(\d{2}\.\d{2}\.\d{4})(?!\d)/g)].map(m => parseDate(m[1])).filter(Boolean).sort();
  const today = new Date().toISOString().slice(0, 10);
  let ref = fulls.filter(d => d <= addMonths(today, 1)).pop();
  if (!ref) { const m = /(?:auszug|nr\.?)\D{0,20}\d{1,3}\s*\/\s*(20\d{2})/i.exec(full) || /\b(20\d{2})\b/.exec(full); ref = m ? `${m[1]}-12-31` : today; }
  const toDate = s => {
    if (D_FULL.test(s)) return parseDate(s);
    const m = D_SHORT.exec(s); if (!m) return null;
    const y = +ref.slice(0, 4), d = mk(y, m[2], m[1]);
    return d && d > addMonths(ref, 1) ? mk(y - 1, m[2], m[1]) : d;
  };

  const raw = [];
  const run = mode => {
    raw.length = 0;
    let cur = null, cols = null, hasSaldoCol = false, prev = null;
    let open = null, close = null;
    for (const l of lines) {
      const n = norm(l.text), w = l.words;
      const s = w.find(x => /^(soll|belastung(en)?|lasten|ausgang|ausg(ä|ae)nge)$/i.test(x.s)), hb = w.find(x => /^(haben|gutschrift(en)?|gunsten|eingang|eing(ä|ae)nge)$/i.test(x.s));
      const amts = []; for (let i = w.length - 1; i >= 0 && AMT.test(w[i].s); i--) amts.unshift(w[i]);
      if (s && hb && !amts.length) { cols = { s: (s.x + s.x2) / 2, h: (hb.x + hb.x2) / 2 }; cur = null; continue; }
      if (!amts.length && /datum|buchung|valuta/.test(n) && /saldo|kontostand/.test(n)) { hasSaldoCol = true; cur = null; continue; }
      if (BALANCE.test(n) && !(cur && prev && !amts.length)) {
        if (amts.length) {
          const a = amts[amts.length - 1], v = signOf(a, cols, true);
          if (/alter|anfang|start|letzter|vortrag/.test(n)) open ??= v; else if (/neuer|end|aktuell|abschluss/.test(n)) close = v;
          else if (/kontostand am|kontostand vom|saldo vom|saldo am|saldo per/.test(n)) { if (open === null) open = v; else close = v; }
        }
        cur = null; continue;
      }
      let date = null, rest = w.slice(0, w.length - amts.length);
      if (mode === 'start') { date = rest[0] && toDate(rest[0].s); if (date) { rest = rest.slice(1); if (rest[0] && toDate(rest[0].s)) rest = rest.slice(1); } }
      else if (rest.length) { date = toDate(rest[rest.length - 1].s); if (date) rest = rest.slice(0, -1); }
      if (date && amts.length) {
        let a = amts[0];
        if (amts.length > 1 && !hasSaldoCol && /[+\-−–SH]/.test(amts[1].s) && !/[+\-−–SH]/.test(amts[0].s)) a = amts[1];
        cur = { date, a, cols, first: rest.map(x => x.s).join(' '), more: [], y: l.y, page: l.page };
        raw.push(cur); prev = l; continue;
      }
      if (cur && cur.page === l.page && l.y - prev.y < Math.max(l.h, prev.h) * 2.4 && cur.more.length < 8) {
        let t = w.map(x => x.s).join(' ').replace(/^(\d{2}\.\d{2}\.(\d{2,4})?\s*)+/, '').replace(/^(20\d{2}\s+){1,2}/, '').trim();
        if (t) cur.more.push(t);
        prev = l;
      } else cur = null;
    }
    return { open, close };
  };
  let bal = run('start'); if (!raw.length) bal = run('end');

  const anyMinus = raw.some(r => /[-−–S]/.test(r.a.s)), anyPlus = raw.some(r => /[+H]/.test(r.a.s));
  let guessed = 0;
  const tx = raw.map(r => {
    let first = r.first.replace(TYPE, '').trim();
    const more = r.more.map(m => m.replace(/^(?:verwendungszweck|kundenreferenz)[:\s]*/i, '')).filter(Boolean);
    let typ = r.first.slice(0, r.first.length - first.length).trim();
    if (!first && more.length && TYPE.test(more[0]) && !more[0].replace(TYPE, '').trim()) typ += ' ' + more.shift();
    const name = first || more[0] || typ || 'Unbekannt';
    const purpose = [typ, ...(first ? more : more.slice(1))].filter(Boolean).join(' ').replace(/\s+/g, ' ');
    let v = signOf(r.a, r.cols, false);
    if (v === null) {
      const abs = Math.abs(parseAmount(r.a.s));
      if (anyMinus) v = abs; else if (anyPlus) v = -abs;
      else { guessed++; v = (INCOME.test(norm(name + ' ' + purpose)) || /gutschrift|eingang|erstattung/i.test(typ + purpose)) ? abs : -abs; }
    }
    return { date: r.date, amount: v, name, purpose };
  }).filter(t => t.amount);
  let check = null;
  if (bal.open !== null && bal.close !== null && tx.length) check = bal.open + tx.reduce((a, t) => a + t.amount, 0) === bal.close;
  return { tx, check, guessed };
}

function signOf(w, cols, balance) {
  const v = parseAmount(w.s);
  if (/[+\-−–SH]/.test(w.s)) return v;
  if (cols) { const c = (w.x + w.x2) / 2; return Math.abs(c - cols.s) < Math.abs(c - cols.h) ? -Math.abs(v) : Math.abs(v); }
  return balance ? v : null;
}

// ---------- Umsätze übernehmen ----------

const tokens = t => new Set(norm(t.name + ' ' + t.purpose).split(' ').filter(x => x.length >= 4 && !/^\d+$/.test(x)));

const sameTx = (e, t) => e.date === t.date && e.amount === t.amount && (e.key === t.key || [...tokens({ name: e.name, purpose: e.purpose || '' })].some(x => t.tk.has(x)));
const span = l => { const d = l.map(x => x.date).sort(); return [d[0], d[d.length - 1]]; };

// Deckt sich ein früher eingelesener Auszug im gemeinsamen Zeitraum mit dem neuen? 2 = ja, 1 = nur eine einzige gemeinsame Buchung, 0 = nein. Nur bei 2 ist eine gleiche Buchung sicher dieselbe.
// Sonst kann sie auch von einem anderen Konto stammen, oder die Auszüge berühren sich nur mit einer einzigen Buchung.
function overlaps(old, items) {
  const [a1, a2] = span(old), [b1, b2] = span(items), from = a1 > b1 ? a1 : b1, to = a2 < b2 ? a2 : b2;
  const inside = l => l.filter(x => x.date >= from && x.date <= to), o = inside(old), n = inside(items), min = Math.min(o.length, n.length);
  const hits = n.filter(t => { const i = o.findIndex(e => sameTx(e, t)); if (i >= 0) o.splice(i, 1); return i >= 0; }).length;
  return hits < min * 0.8 ? 0 : min === 1 && from === to ? 1 : 2;
}

// Liefert neue Datensätze (list) und solche, die es vielleicht schon gibt (unsure). Sicher Vorhandenes zählt nur in dup.
// same: importId ist ein Bankkonto, das immer wieder abgerufen wird. gone: ids gelöschter Buchungen, die dabei nicht zurückkommen sollen.
export function newTransactions(parsed, existing, importId, { same, gone } = {}) {
  const items = parsed.map(t => ({ ...t, key: merchantKey(t.name, t.purpose), tk: tokens(t) })), byImp = new Map(), pool = new Map();
  for (const e of existing) byImp.has(e.imp) ? byImp.get(e.imp).push(e) : byImp.set(e.imp, [e]);
  const fit = items.length ? [...byImp].map(([imp, l]) => [imp, overlaps(l, items)]) : [];
  // Eine einzelne gemeinsame Buchung reicht, wenn ein anderer Auszug die Überschneidung schon belegt.
  const least = fit.some(f => f[1] === 2) ? 1 : 2, sure = new Set(fit.filter(f => f[1] >= least).map(f => f[0]));
  if (same) sure.add(importId);
  for (const e of existing) { const k = e.date + '|' + e.amount; pool.has(k) ? pool.get(k).push(e) : pool.set(k, [e]); }
  for (const l of pool.values()) l.sort((a, b) => sure.has(b.imp) - sure.has(a.imp));
  const list = [], unsure = [], ids = new Set(existing.map(e => e.id)); let dup = 0;
  for (const t of items) {
    const cand = pool.get(t.date + '|' + t.amount) || [], i = cand.findIndex(e => sameTx(e, t));
    const twin = i >= 0 ? cand.splice(i, 1)[0] : null;
    if (twin && sure.has(twin.imp)) { dup++; continue; }
    const base = [t.date, t.amount, t.key].join('|'); let n = 1, id;
    do id = 't' + hash(base + '|' + n++); while (ids.has(id));
    ids.add(id);
    if (gone?.has(id)) { dup++; continue; }
    (twin ? unsure : list).push({
      id, k: 'tx', date: t.date, amount: t.amount, key: t.key, imp: importId,
      name: niceName(t.name, t.purpose), purpose: String(t.purpose || '').slice(0, 160), cat: t.own ? 'umbuchung' : categorize(t.name, t.purpose, t.amount),
    });
  }
  return { list, dup, unsure };
}

// ---------- Aus Korrekturen lernen ----------
// Regeln sind Datensätze: 'rule' für Ausgaben, 'rulein' für Eingänge. Ältere App-Versionen wenden 'rule' nur auf Ausgaben an.

const ruleKind = amount => (amount > 0 ? 'rulein' : 'rule');
const ruleId = (key, amount) => 'r' + hash(key + (amount > 0 ? '|in' : ''));

// Wendet Gelerntes auf eine neue Buchung an.
export function applyRules(t, rules) {
  const own = rules.filter(r => r.k === ruleKind(t.amount)), r = own.find(x => x.key === t.key);
  if (r) return { ...t, cat: r.cat, name: r.name || t.name };
  if (t.amount > 0 || t.cat !== 'sonstiges') return t;
  // Unbekannter Händler: Sind sich mindestens zwei Regeln mit demselben ersten Wort einig, gilt das auch hier.
  const w = t.key.split(' ')[0], fam = w.length < 4 ? [] : own.filter(x => x.key.split(' ')[0] === w);
  return fam.length > 1 && fam.every(x => x.cat === fam[0].cat) ? { ...t, cat: fam[0].cat } : t;
}

// Korrektur einer Buchung: liefert alle zu ändernden Datensätze. all = für diesen Händler merken.
export function correct(recs, t, { name, cat, all }) {
  const ups = [{ ...t, name, cat }], newCat = cat !== t.cat, newName = name !== t.name;
  if (!all || !(newCat || newName)) return { ups, others: 0 };
  const dir = t.amount > 0 ? 'in' : 'out', id = ruleId(t.key, t.amount), old = recs.find(r => r.id === id && !r.d);
  const learnedName = newName ? name : old?.name;
  ups.push({ id, k: ruleKind(t.amount), key: t.key, cat, ...(learnedName ? { name: learnedName } : {}) });
  let others = 0;
  for (const r of recs) {
    if (r.d || r.id === t.id || r.key !== t.key) continue;
    if (r.k === 'tx' && (r.amount > 0) === (t.amount > 0)) {
      const n = { ...r, cat: newCat ? cat : r.cat, name: newName && r.name === t.name ? name : r.name };
      if (n.cat !== r.cat || n.name !== r.name) { ups.push(n); others++; }
    } else if (r.k === 'fix' && r.dir === dir && newCat && r.cat === t.cat) ups.push({ ...r, cat });
  }
  return { ups, others };
}

// Neue Kategorie einer Fixkosten-Zeile auf den Händler übertragen, außer er hat Verträge in mehreren Kategorien.
export function correctFix(recs, fix, cat) {
  if (!fix.key || fix.dir !== 'out' || fix.cat === cat) return [];
  if (recs.some(r => r.k === 'fix' && !r.d && r.id !== fix.id && r.key === fix.key && r.dir === 'out' && r.cat !== cat)) return [];
  const id = ruleId(fix.key, -1), old = recs.find(r => r.id === id && !r.d);
  return [{ id, k: 'rule', key: fix.key, cat, ...(old?.name ? { name: old.name } : {}) },
    ...recs.filter(r => r.k === 'tx' && !r.d && r.key === fix.key && r.amount < 0 && r.cat !== cat).map(r => ({ ...r, cat }))];
}

// Regel vergessen: betroffene Buchungen bekommen wieder die eingebaute Zuordnung.
export function forget(recs, rule) {
  return recs.filter(r => r.k === 'tx' && !r.d && r.key === rule.key && ruleKind(r.amount) === rule.k)
    .map(r => ({ ...r, cat: categorize(r.key, r.purpose, r.amount) })).filter(r => r.cat !== recs.find(x => x.id === r.id).cat);
}

// ---------- Wiederkehrendes erkennen ----------

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function gapToInterval(g) {
  if (g >= 25 && g <= 36) return 1;
  if (g >= 55 && g <= 66) return 2;
  if (g >= 82 && g <= 100) return 3;
  if (g >= 170 && g <= 195) return 6;
  if (g >= 350 && g <= 380) return 12;
  return 0;
}
const near = (a, b, p) => Math.abs(Math.abs(a) - Math.abs(b)) <= Math.max(Math.abs(a), Math.abs(b)) * p;

export function detect(txs) {
  if (!txs.length) return [];
  const list = txs.filter(t => t.cat !== 'umbuchung' && t.cat !== 'bargeld').sort((a, b) => a.date < b.date ? -1 : 1);
  const all = txs.map(t => t.date).sort(), first = days(all[0]), last = days(all[all.length - 1]);
  const groups = new Map();
  for (const t of list) { const k = (t.amount > 0 ? '+' : '-') + t.key; groups.has(k) ? groups.get(k).push(t) : groups.set(k, [t]); }
  const out = [];
  const add = (g, interval, sure) => {
    const l = g[g.length - 1];
    if (last - days(l.date) > interval * 31 + 25) return; // läuft nicht mehr
    out.push({ key: l.key, dir: l.amount > 0 ? 'in' : 'out', name: l.name, cat: l.cat, amount: Math.abs(l.amount), interval, last: l.date, n: g.length, sure });
  };
  const regular = g => {
    if (g.length < 2) return 0;
    const gaps = g.slice(1).map((t, i) => days(t.date) - days(g[i].date)), iv = gapToInterval(median(gaps));
    if (!iv) return 0;
    const ok = gaps.filter(x => { const u = x / (iv * 30.44); return Math.abs(u - Math.round(u)) * iv * 30.44 <= 8 && Math.round(u) >= 1; }).length;
    return ok >= gaps.length * 0.75 ? iv : 0;
  };
  for (const g of groups.values()) {
    const cat = g[g.length - 1].cat, inc = g[0].amount > 0;
    const loose = CONTRACT.has(cat) || (inc && INCOME.test(norm(g.map(t => t.name + ' ' + t.purpose).join(' '))));
    const med = median(g.map(t => Math.abs(t.amount)));
    const whole = regular(g);
    if (whole && (loose ? g.every(t => near(t.amount, med, 0.4)) : (!SHOPPING.has(cat) || g.length >= 3) && g.every(t => near(t.amount, med, SHOPPING.has(cat) ? 0.005 : 0.03)))) {
      add(g, whole, g.length >= 3 || whole >= 3 || loose); continue;
    }
    // Mehrere Verträge beim selben Anbieter: nach gleichem Betrag trennen.
    const left = [];
    const clusters = [];
    for (const t of g) { const c = clusters.find(c => near(c[c.length - 1].amount, t.amount, loose ? 0.1 : 0.005)); c ? c.push(t) : clusters.push([t]); }
    for (const c of clusters) {
      const iv = regular(c);
      if (iv && (loose || c.length >= 3 || (!SHOPPING.has(cat) && c.length >= 2))) add(c, iv, c.length >= 3 || iv >= 3 || loose);
      else left.push(c);
    }
    // Einzelne Buchungen: nur vorschlagen, wenn der Text dafür spricht.
    for (const c of left) if (c.length === 1) { const iv = guess(c[0], first, last); if (iv) add(c, iv, false); }
  }
  return out.sort((a, b) => b.amount / b.interval - a.amount / a.interval);
}

function guess(t, first, last) {
  const s = norm(t.name + ' ' + t.purpose), raw = t.name + ' ' + t.purpose;
  if (t.amount > 0) return INCOME.test(s) ? 1 : 0;
  if (/jahresbeitrag|jaehrlich|jahresgebuehr|jahresrechnung|jahresabo|kfz steuer|kraftfahrzeugsteuer|jahresmitglied|12 monate/.test(s) && !/viertel|halb/.test(s)) return 12;
  if (/halbjaehrlich|halbjahr/.test(s)) return 6;
  if (/vierteljaehrlich|quartal|rundfunk|beitragsservice|grundsteuer|grundbesitz/.test(s)) return 3;
  const r = /(\d{2}\.\d{2}\.\d{2,4})\s*(?:-|bis)\s*(\d{2}\.\d{2}\.\d{2,4})/.exec(raw);
  if (r && CONTRACT.has(t.cat)) {
    const a = parseDate(r[1]), b = parseDate(r[2]);
    if (a && b) { const m = Math.round((days(b) - days(a) + 1) / 30.44); if (m >= 11 && m <= 13) return 12; if ([1, 2, 3, 6].includes(m)) return m; }
  }
  const contract = CONTRACT.has(t.cat) || /dauerauftrag/.test(s);
  if (!contract) return 0;
  // Genug Umsätze davor und danach, aber nur einmal gesehen: eher jährlich als monatlich.
  const d = days(t.date);
  if (d - first > 40 || last - d > 40) return t.cat === 'versicherung' || t.cat === 'steuern' ? 12 : 0;
  return 1;
}

// Vorschläge mit vorhandenen Fixkosten abgleichen.
export function matchSuggestions(found, fixes, ignored) {
  const ign = new Set(ignored.map(i => i.key + i.dir)), used = new Set(), count = new Map();
  for (const f of found) count.set(f.key + f.dir, (count.get(f.key + f.dir) || 0) + 1);
  const res = { neu: [], changed: [], same: 0 };
  for (const f of found) {
    const free = fixes.filter(x => !used.has(x.id) && x.dir === f.dir);
    let hit = free.filter(x => x.key === f.key).sort((a, b) => Math.abs(a.amount - f.amount) - Math.abs(b.amount - f.amount))[0];
    if (hit && count.get(f.key + f.dir) > 1 && !near(hit.amount, f.amount, 0.4)) hit = null;
    if (!hit) hit = free.find(x => !x.key && x.interval === f.interval && near(x.amount, f.amount, 0.01));
    if (hit) {
      used.add(hit.id);
      if (hit.amount !== f.amount && f.last > (hit.last || '')) res.changed.push({ fix: hit, f });
      else { res.same++; if (!hit.key || f.last > (hit.last || '')) res.changed.push({ fix: hit, f, quiet: true }); }
    } else res.neu.push({ ...f, off: ign.has(f.key + f.dir) });
  }
  return res;
}

// ---------- Summen ----------

export function isFixed(t, fixes) {
  return fixes.some(f => f.key && f.key === t.key && (f.dir === 'in') === (t.amount > 0) && near(f.amount, t.amount, SHOPPING.has(t.cat) ? 0.05 : 0.45));
}

// Einmalige Posten: von Hand Eingetragenes plus Bankumsätze, die keine Fixkosten sind.
// Eine Karte an der Kasse und derselbe Betrag von Hand zählen nur einmal.
function singles(recs, dir, { cash = true } = {}) {
  const sign = dir === 'in' ? 1 : -1;
  const fixes = recs.filter(r => r.k === 'fix');
  const exps = recs.filter(r => r.k === 'exp' && r.dir === dir).map(e => ({ ...e }));
  const open = [...exps], out = [...exps];
  const tx = recs.filter(r => r.k === 'tx' && Math.sign(r.amount) === sign).sort((a, b) => a.date < b.date ? -1 : 1);
  for (const t of tx) {
    if (t.cat === 'umbuchung' || (!cash && t.cat === 'bargeld') || isFixed(t, fixes)) continue;
    const abs = Math.abs(t.amount), i = open.findIndex(e => e.amount === abs && Math.abs(days(e.date) - days(t.date)) <= 5);
    if (i >= 0) { open[i].bank = true; open.splice(i, 1); continue; }
    out.push({ ...t, amount: abs });
  }
  return out.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
}
export const everyday = (recs, opts) => singles(recs, 'out', opts);
export const oneOffIncome = (recs, opts) => singles(recs, 'in', opts);

// Alle Ein- oder Ausgänge mit Datum bis heute, auch die regelmäßigen. Regelmäßiges ohne Kontoumsatz erscheint ab seinem
// letzten bekannten Zahltag und ist mit plan markiert. once: einmalig, gehört also zu keinem regelmäßigen Eintrag.
export function flow(recs, today, dir, opts) {
  const fixes = recs.filter(r => r.k === 'fix' && r.dir === dir), sign = dir === 'in' ? 1 : -1;
  const out = singles(recs.filter(r => r.k !== 'fix'), dir, opts).filter(e => e.date <= today).map(e => ({ ...e, once: !(e.k === 'tx' && isFixed({ ...e, amount: sign * e.amount }, fixes)) }));
  for (const t of recs) if (t.k === 'tx' && t.cat === 'umbuchung' && Math.sign(t.amount) === sign && t.date <= today && isFixed(t, fixes)) out.push({ ...t, amount: Math.abs(t.amount), once: false });
  const real = [...out], gap = (e, d) => Math.abs(days(e.date) - days(d));
  for (const f of fixes.filter(f => f.last)) {
    for (let i = 0, d = f.last; d <= today && i < 1200; i++, d = f.interval === 'w' ? new Date((days(f.last) + i * 7) * 864e5).toISOString().slice(0, 10) : addMonths(f.last, f.interval * i)) {
      const fits = e => (f.key && e.key === f.key ? gap(e, d) <= (f.interval === 'w' ? 3 : 14) : !f.key && near(e.amount, f.amount, 0.05) && gap(e, d) <= 5);
      const hit = real.filter(fits).sort((a, b) => Math.abs(a.amount - f.amount) - Math.abs(b.amount - f.amount) || gap(a, d) - gap(b, d))[0];
      if (hit) { hit.once = false; real.splice(real.indexOf(hit), 1); } else out.push({ ...f, date: d, plan: true, once: false });
    }
  }
  return out.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
}
export const received = (recs, today) => flow(recs, today, 'in');

// Was in einem Monat wirklich ein- und abging. bank: letzter eingelesener Kontoumsatz, nodate: Regelmäßiges ohne Zahltag.
export function monthly(recs, today, month, opts) {
  const counts = e => !opts?.off?.has(e.cat), sum = l => l.reduce((a, e) => a + e.amount, 0);
  const inc = flow(recs, today, 'in'), out = flow(recs, today, 'out', opts).filter(counts), here = l => l.filter(e => e.date.startsWith(month));
  return {
    in: sum(here(inc)), once: sum(here(inc).filter(e => e.once)), out: sum(here(out)), anyIn: inc.length > 0 || recs.some(r => r.k === 'fix' && r.dir === 'in'),
    first: [...inc, ...out].reduce((a, e) => (e.date < a ? e.date : a), today).slice(0, 7),
    bank: recs.reduce((a, r) => (r.k === 'tx' && r.date > a ? r.date : a), ''), nodate: recs.filter(r => r.k === 'fix' && !r.last && (r.dir === 'in' || counts(r))).length,
  };
}

export const BIG = 50000; // Einzelposten ab 500 € werden auf 12 Monate verteilt statt hochgerechnet.

// opts.off: Kategorien, die in den Summen fehlen, in cats aber stehen bleiben.
export function totals(recs, today, opts) {
  const counts = c => !opts?.off?.has(c);
  const fixes = recs.filter(r => r.k === 'fix'), ev = everyday(recs, opts), cur = today.slice(0, 7);
  const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), yearly = f => f.amount * perYear(f.interval);
  const min = addMonths(today, -12).slice(0, 7), month = e => e.date.slice(0, 7);
  const fixY = sum(fixes.filter(f => f.dir === 'out' && counts(f.cat)), yearly);
  // Einmalige Einnahmen verzerren den Durchschnitt und stehen deshalb nur als eigene Summe da.
  const onceY = sum(received(recs, today).filter(e => e.once && month(e) > min), e => e.amount), inY = sum(fixes.filter(f => f.dir === 'in'), yearly);
  const small = ev.filter(e => e.amount < BIG), big = ev.filter(e => e.amount >= BIG && month(e) > min && month(e) <= cur);
  const months = [...new Set(small.map(month))].filter(m => m < cur && m >= min);
  const use = months.length ? months : [cur], share = [];
  for (const e of small) if (use.includes(month(e))) share.push([e.cat, e.amount / use.length]);
  for (const e of big) share.push([e.cat, e.amount / 12]);
  const varM = sum(share.filter(x => counts(x[0])), x => x[1]), cats = new Map();
  for (const f of fixes) if (f.dir === 'out') cats.set(f.cat, (cats.get(f.cat) || 0) + yearly(f) / 12);
  for (const [c, a] of share) cats.set(c, (cats.get(c) || 0) + a);
  return {
    fixM: fixY / 12, fixY, varM, varY: varM * 12, inM: inY / 12, inY, onceY, avgMonths: months.length, big: big.length,
    totalM: fixY / 12 + varM, totalY: fixY + varM * 12,
    cats: [...cats].map(([cat, m]) => ({ cat, m })).filter(c => c.m > 0).sort((a, b) => b.m - a.m), everyday: ev,
  };
}

export function nextDue(f, today) {
  if (!f.last) return null;
  if (f.interval === 'w') {
    const n = Math.max(0, Math.ceil((days(today) - days(f.last)) / 7));
    return new Date((days(f.last) + n * 7) * 864e5).toISOString().slice(0, 10);
  }
  let d = f.last, i = 0;
  while (d < today && i++ < 1200) d = addMonths(f.last, f.interval * i);
  return d;
}

// Fällige Fixkosten je Monat für die nächsten 12 Monate.
export function forecast(recs, today) {
  const start = today.slice(0, 7) + '-01', out = [];
  for (let i = 0; i < 12; i++) out.push({ month: addMonths(start, i).slice(0, 7), base: 0, extra: 0, items: [] });
  for (const f of recs.filter(r => r.k === 'fix' && r.dir === 'out')) {
    if (f.interval === 'w' || f.interval === 1) { for (const o of out) o.base += f.amount * perYear(f.interval) / 12; continue; }
    if (!f.last) continue;
    const [y, m] = f.last.split('-').map(Number);
    for (const o of out) {
      const [oy, om] = o.month.split('-').map(Number), diff = (oy - y) * 12 + om - m;
      if (((diff % f.interval) + f.interval) % f.interval === 0) { o.extra += f.amount; o.items.push(f); }
    }
  }
  return out;
}

// ---------- Abgleich zweier Datenbestände ----------

export function merge(a, b) {
  const out = { ...a };
  for (const [id, r] of Object.entries(b)) {
    const o = out[id];
    if (o && o.k === 'todo' && r.k === 'todo' && !o.d && !r.d && o.f && r.f) { out[id] = mergeTodo(o, r); continue; }
    if (!o || r.u > o.u || (r.u === o.u && JSON.stringify(r) > JSON.stringify(o))) out[id] = r;
  }
  return out;
}

// ---------- Aufgaben ----------
// Jedes Feld merkt sich in f seine letzte Änderung: Hakt einer ab, während der andere die Notiz schreibt, bleibt beides erhalten.
const TODO_FIELDS = ['title', 'text', 'color', 'prio', 'due', 'p', 'q', 'rem', 'remd'];
export function editTodo(t, patch, now) {
  const f = { ...t.f }; for (const k of Object.keys(patch)) f[k] = Math.max(now, (f[k] || 0) + 1);
  return { ...t, ...patch, f };
}
function mergeTodo(a, b) {
  const [hi, lo] = b.u > a.u || (b.u === a.u && JSON.stringify(b) > JSON.stringify(a)) ? [b, a] : [a, b];
  const take = TODO_FIELDS.filter(k => (lo.f[k] || 0) > (hi.f[k] || 0));
  if (!take.length) return hi;
  const out = { ...hi, f: { ...hi.f }, u: hi.u + 1 }; // neuer Stand, damit ihn auch das andere Handy bekommt
  for (const k of take) { out[k] = lo[k]; out.f[k] = lo.f[k]; }
  return out;
}
const day = iso => Date.parse(iso + 'T12:00:00Z') / 864e5;
export function dueText(due, today) {
  const n = Math.round(day(due) - day(today)), d = new Date(due + 'T12:00:00');
  const text = n === 0 ? 'Heute' : n === 1 ? 'Morgen' : n === -1 ? 'Seit gestern fällig' : n < 0 ? `Seit ${-n} Tagen fällig` : n < 7 ? d.toLocaleDateString('de-DE', { weekday: 'long' }) : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(due.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
  return { text, late: n < 0 };
}
// Erinnerung zum Wunschdatum: rem ist die Uhrzeit ('' = keine, ohne Angabe 9 Uhr), remd = 1 erinnert am Tag vorher.
export const remTime = t => t.rem ?? '09:00';
export function remindAt(t) {
  if (!t.due || !/^\d\d:\d\d$/.test(remTime(t)) || +t.p >= 100) return null;
  const d = new Date(t.due + 'T' + remTime(t) + ':00'); if (t.remd) d.setDate(d.getDate() - 1);
  return d.getTime() || null;
}
// Abhaken eines Unterpunkts zieht den Fortschritt höchstens hoch, Zurücknehmen höchstens herunter. 100 % gibt es nur über die Nachfrage.
export function subProgress(p, done, all, ticked) {
  const c = Math.min(90, Math.round(done / all * 10) * 10); return ticked ? Math.max(p, c) : Math.min(p, c);
}
// Priorität 1 ist am wichtigsten. Erledigtes bleibt an seinem Platz.
export function sortTodos(l, by) {
  const pr = t => +t.prio || 5, du = t => t.due || '9999', cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0), neu = (a, b) => b.at - a.at || cmp(a.id, b.id);
  return [...l].sort((a, b) => (by === 'due' ? cmp(du(a), du(b)) || pr(a) - pr(b) : by === 'neu' ? 0 : pr(a) - pr(b) || cmp(du(a), du(b))) || neu(a, b));
}
export function sameRecords(a, b) {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => b[k] && a[k].u === b[k].u && !!a[k].d === !!b[k].d);
}

// ---------- Sicherung ----------
// Erst die Einträge, dann je Zeile ein Bild. Ältere Sicherungen sind eine einzige Zeile ohne Bilder.
export async function readBackup(stream, onRecs, onPic) {
  const rd = stream.pipeThrough(new TextDecoderStream()).getReader(); let parts = [], first = true, end = false;
  const line = l => {
    if (first) {
      const j = JSON.parse(l.endsWith('"pics":{') ? l + '}}' : l); if (!j.haushalt || !j.recs || typeof j.recs !== 'object') throw new Error('keine Sicherung');
      end = !l.endsWith('"pics":{'); onRecs(j.recs); first = false; return;
    }
    if (l === '}}') { end = true; return; }
    const m = /^"([a-z0-9]{1,40})":"([A-Za-z0-9+/=]+)",?$/.exec(l); if (m) onPic(m[1], m[2]);
  };
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    const seg = value.split('\n'); parts.push(seg[0]);
    for (const s of seg.slice(1)) { line(parts.join('')); parts = [s]; }
  }
  if (parts.join('')) line(parts.join(''));
  if (first) throw new Error('leer');
  if (!end) throw Object.assign(new Error('unvollständig'), { teil: true });
}
