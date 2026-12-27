import * as pdfjs from './lib/pdf.min.js';

// Liest alle Wörter mit Position aus einem PDF.
export async function pdfWords(data, lib = pdfjs, workerSrc = new URL('./lib/pdf.worker.min.js', import.meta.url).href) {
  if (workerSrc) lib.GlobalWorkerOptions.workerSrc = workerSrc;
  const doc = await lib.getDocument({ data, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
  const words = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), H = page.getViewport({ scale: 1 }).height;
    const { items } = await page.getTextContent();
    const parts = items.filter(i => i.str && i.str.trim() && Math.abs(i.transform[1]) < 0.01).map(i => ({ s: i.str, x: i.transform[4], x2: i.transform[4] + i.width, y: H - i.transform[5], h: i.height || Math.abs(i.transform[3]) || 9 }));
    parts.sort((a, b) => Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x - b.x);
    // Manche Banken setzen jeden Buchstaben einzeln: eng Benachbartes zusammenziehen.
    const runs = [];
    for (const i of parts) {
      const l = runs[runs.length - 1];
      if (l && Math.abs(l.y - i.y) <= 1.5 && i.x - l.x2 < i.h * 0.12 && i.x - l.x2 > -i.h * 0.5) { l.s += i.s; l.x2 = i.x2; } else runs.push({ ...i });
    }
    for (const r of runs) {
      const cw = (r.x2 - r.x) / r.s.length;
      for (const m of r.s.matchAll(/\S+/g)) words.push({ page: p, s: m[0], x: r.x + m.index * cw, x2: r.x + (m.index + m[0].length) * cw, y: r.y, h: r.h });
    }
  }
  await doc.loadingTask.destroy();
  return words;
}
