// PDF -> plain text with one line per visual row, using pdf.js (vendored, runs locally in a worker).
// Cells that are far apart on the same row are joined with 4 spaces, which the parser treats as a column break.
let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = await import("./vendor/pdfjs/pdf.min.mjs");
    lib.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  }
  return lib;
}
export async function pdfToText(bytes) {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();
    out.push(rowsToText(items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 10 }))));
  }
  return out.join("\n\n");
}
// Exported for tests: group text pieces into rows by baseline, sort by x, insert gaps.
export function rowsToText(pieces) {
  const rows = [];
  for (const it of pieces.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const r = rows.find((r) => Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.35));
    if (r) r.items.push(it); else rows.push({ y: it.y, items: [it] });
  }
  return rows.map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    let line = "", end = null;
    for (const it of r.items) {
      if (end != null) { const gap = it.x - end; line += gap > it.h * 1.5 ? "    " : gap > it.h * 0.15 && !/\s$/.test(line) && !/^\s/.test(it.s) ? " " : ""; }
      line += it.s; end = it.x + it.w;
    }
    return line.trimEnd();
  }).join("\n");
}
