import PDFDocument from '../tools/node_modules/pdfkit/js/pdfkit.js';
// Erzeugt Kontoauszüge in den Layouts verbreiteter Banken (erfundene Daten).
const eur = c => (Math.abs(c) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const D = (y, m, d) => [String(d).padStart(2, '0'), String(m).padStart(2, '0'), y];

export function bookings(months) { // [[2026,1],...]
  const r = [];
  for (const [y, m] of months) {
    r.push([D(y, m, 1), 'Dauerauftrag', 'Hausverwaltung Sommer GmbH', 'Miete Wohnung 12', -98000]);
    r.push([D(y, m, 2), 'Lastschrift', 'Stadtwerke Musterstadt', 'Abschlag Strom Kd 4711', -8900]);
    r.push([D(y, m, 4), 'Lastschrift', 'Telekom Deutschland GmbH', 'Festnetz Rechnung ' + m, m % 2 ? -4495 : -4612]);
    r.push([D(y, m, 5), 'Lastschrift', 'Vodafone GmbH', 'Mobilfunk Vertrag A', -1999]);
    r.push([D(y, m, 5), 'Lastschrift', 'Vodafone GmbH', 'Mobilfunk Vertrag B', -999]);
    r.push([D(y, m, 6), 'Kartenzahlung', 'REWE SAGT DANKE. 4512//Musterstadt/DE', 'Karte 1234', -5000 - m * 313]);
    r.push([D(y, m, 14), 'Kartenzahlung', 'REWE SAGT DANKE. 4512//Musterstadt/DE', 'Karte 1234', -7000 - m * 117]);
    r.push([D(y, m, 15), 'Lastschrift', 'PayPal Europe S.a.r.l. et Cie S.C.A', 'PP.4711.PP . Spotify AB, Ihr Einkauf bei Spotify AB', -1799]);
    r.push([D(y, m, 17), 'Kartenzahlung', 'ARAL Station 77', 'Tanken', -6000 - m * 91]);
    if (m % 3 === 1) r.push([D(y, m, 15), 'Lastschrift', 'Rundfunk ARD, ZDF, DRadio', 'Beitragsservice', -5508]);
    if (m === 2) r.push([D(y, m, 10), 'Lastschrift', 'HUK-COBURG Allgemeine', 'Kfz Versicherung 01.01.2026-31.12.2026 Jahresbeitrag', -61240]);
    r.push([D(y, m, 28), 'Gehalt', 'Muster Metallbau GmbH', 'Lohn und Gehalt', 284512]);
  }
  return r;
}
function pdf(draw) {
  return new Promise(res => { const doc = new PDFDocument({ size: 'A4', margin: 40, compress: true }), b = []; doc.on('data', x => b.push(x)); doc.on('end', () => res(new Uint8Array(Buffer.concat(b)))); draw(doc); doc.end(); });
}
const right = (doc, s, x, y) => doc.text(s, x - doc.widthOfString(s), y, { lineBreak: false });

export const layouts = {
  // Vorzeichen vorn, volles Datum, Name in der Zeile, zweite Zeile mit Valuta (ING, Sparkasse)
  minus: bs => pdf(doc => {
    let y = 60, sum = 100000; doc.fontSize(9);
    doc.text('Kontoauszug 3/2026  Auszugsdatum 31.03.2026', 40, y, { lineBreak: false }); y += 24;
    doc.text('Alter Kontostand', 40, y, { lineBreak: false }); right(doc, '1.000,00 EUR', 550, y); y += 24;
    doc.text('Buchung', 40, y, { lineBreak: false }); doc.text('Verwendungszweck', 110, y, { lineBreak: false }); right(doc, 'Betrag (EUR)', 550, y); y += 20;
    for (const [d, t, n, p, a] of bs) {
      if (y > 760) { doc.text('Seite 1 von 9', 40, 800, { lineBreak: false }); doc.addPage(); y = 60; }
      doc.text(d.join('.'), 40, y, { lineBreak: false }); doc.text(t + ' ' + n, 110, y, { lineBreak: false }); right(doc, (a < 0 ? '-' : '') + eur(a), 550, y); y += 11;
      doc.text(d.join('.'), 40, y, { lineBreak: false }); doc.text(p, 110, y, { lineBreak: false }); y += 18; sum += a;
    }
    doc.text('Neuer Kontostand', 40, y + 10, { lineBreak: false }); right(doc, (sum < 0 ? '-' : '') + eur(sum) + ' EUR', 550, y + 10);
  }),
  // Kurzes Datum, S/H hinter dem Betrag (Volksbank)
  sh: bs => pdf(doc => {
    let y = 60, sum = 100000; doc.fontSize(9);
    doc.text('Kontoauszug Nr. 3/2026 erstellt am 01.04.2026', 40, y, { lineBreak: false }); y += 24;
    doc.text('alter Kontostand vom 31.12.2025', 110, y, { lineBreak: false }); right(doc, '1.000,00 H', 550, y); y += 24;
    for (const [d, t, n, p, a] of bs) {
      if (y > 740) { doc.addPage(); y = 60; }
      const s = `${d[0]}.${d[1]}.`;
      doc.text(s + ' ' + s, 40, y, { lineBreak: false }); doc.text((t === 'Lastschrift' ? 'Basislastschrift' : t) + ' PN:931', 110, y, { lineBreak: false }); right(doc, eur(a), 535, y); doc.text(a < 0 ? 'S' : 'H', 542, y, { lineBreak: false }); y += 11;
      doc.text(n, 120, y, { lineBreak: false }); y += 11; doc.text(p, 120, y, { lineBreak: false }); y += 18; sum += a;
    }
    doc.text('neuer Kontostand vom 31.03.2026', 110, y + 14, { lineBreak: false }); right(doc, eur(sum) + (sum < 0 ? ' S' : ' H'), 550, y + 14);
  }),
  // Getrennte Spalten Soll und Haben ohne Vorzeichen
  cols: bs => pdf(doc => {
    let y = 60; doc.fontSize(9);
    doc.text('Auszug vom 01.01.2026 bis 31.03.2026', 40, y, { lineBreak: false }); y += 24;
    const head = () => { doc.text('Datum', 40, y, { lineBreak: false }); doc.text('Vorgang', 110, y, { lineBreak: false }); right(doc, 'Soll', 470, y); right(doc, 'Haben', 550, y); y += 20; }; head();
    for (const [d, t, n, p, a] of bs) {
      if (y > 760) { doc.addPage(); y = 60; head(); }
      doc.text(d.join('.'), 40, y, { lineBreak: false }); doc.text(n, 110, y, { lineBreak: false }); right(doc, eur(a), a < 0 ? 470 : 550, y); y += 11; doc.text(t + ' ' + p, 110, y, { lineBreak: false }); y += 18;
    }
  }),
};
const q = s => `"${s}"`;
export const csv = {
  sparkasse: bs => Buffer.from(['"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"', ...bs.map(([d, t, n, p, a]) => ['DE00', `${d[0]}.${d[1]}.${String(d[2]).slice(2)}`, '', t, p, '', '', n, '', '', (a < 0 ? '-' : '') + eur(a), 'EUR', 'Umsatz gebucht'].map(q).join(';'))].join('\r\n'), 'latin1'),
  dkb: bs => Buffer.from(['"Girokonto";"DE00"', '"Kontostand vom 31.03.2026:";"1.234,00 €"', '""', '"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)";"Gläubiger-ID"', ...bs.map(([d, t, n, p, a]) => [`${d[0]}.${d[1]}.${String(d[2]).slice(2)}`, '', 'Gebucht', a > 0 ? n : 'Wir', a > 0 ? 'Wir' : n, p, a > 0 ? 'Eingang' : 'Ausgang', '', (a < 0 ? '-' : '') + eur(a), ''].map(q).join(';'))].join('\n')),
  ing: bs => Buffer.from(['Umsatzanzeige;Datei erstellt am: 01.04.2026', '', 'Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Saldo;Währung;Betrag;Währung', ...bs.map(([d, t, n, p, a]) => [d.join('.'), d.join('.'), n, t, p, '1.000,00', 'EUR', (a < 0 ? '-' : '') + eur(a), 'EUR'].join(';'))].join('\n'), 'latin1'),
  n26: bs => Buffer.from(['"Booking Date","Value Date","Partner Name","Partner Iban",Type,"Payment Reference","Account Name","Amount (EUR)","Original Amount"', ...bs.map(([d, t, n, p, a]) => [`${d[2]}-${d[1]}-${d[0]}`, '', q(n), '', t, q(p), 'Main', (a / 100).toFixed(2), ''].join(','))].join('\n')),
};
