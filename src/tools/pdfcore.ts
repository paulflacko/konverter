// PDF-Funktionen auf Basis von pdf-lib. Reine Byte-Verarbeitung ohne DOM → in Node testbar.
import { PDFDocument, degrees } from 'pdf-lib';
import { ToolError } from './types';

/** "1-3, 5, 8-" → [0,1,2,4,7,8,…] (0-basiert, sortiert, ohne Duplikate). Leer = alle Seiten. */
export function parsePageRanges(spec: string, pageCount: number): number[] {
  const s = spec.replace(/\s+/g, '');
  if (!s) return Array.from({ length: pageCount }, (_, i) => i);
  const out = new Set<number>();
  for (const part of s.split(/[,;]/).filter(Boolean)) {
    const m = /^(\d*)(?:(-)(\d*))?$/.exec(part);
    if (!m || (!m[1] && !m[3])) throw new ToolError(`„${part}“ ist keine gültige Seitenangabe (Beispiel: 1-3, 5, 8-).`);
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from;
    if (from < 1 || to < from) throw new ToolError(`„${part}“ ist kein gültiger Seitenbereich.`);
    if (from > pageCount) throw new ToolError(`Seite ${from} gibt es nicht – das PDF hat ${pageCount} Seiten.`);
    for (let p = from; p <= Math.min(to, pageCount); p++) out.add(p - 1);
  }
  return [...out].sort((a, b) => a - b);
}

async function load(bytes: Uint8Array, name: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/encrypt/i.test(msg)) throw new ToolError(`„${name}“ ist passwortgeschützt und kann nicht bearbeitet werden.`);
    throw new ToolError(`„${name}“ konnte nicht als PDF gelesen werden.`);
  }
}

/** Fügt mehrere PDFs in der angegebenen Reihenfolge zusammen. */
export async function mergePdfs(files: { name: string; bytes: Uint8Array }[]): Promise<Uint8Array> {
  if (files.length < 2) throw new ToolError('Bitte mindestens zwei PDFs auswählen.');
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await load(f.bytes, f.name);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

export type PageAction = 'extract' | 'delete' | 'rotate';

/** Seiten extrahieren, löschen oder drehen. */
export async function editPages(bytes: Uint8Array, name: string, action: PageAction, spec: string, angle = 90): Promise<Uint8Array> {
  const doc = await load(bytes, name);
  const count = doc.getPageCount();
  const selected = parsePageRanges(spec, count);
  if (action === 'rotate') {
    for (const i of selected) {
      const page = doc.getPage(i);
      page.setRotation(degrees((page.getRotation().angle + angle) % 360));
    }
    return doc.save();
  }
  const keep = action === 'extract' ? selected : [...Array(count).keys()].filter((i) => !selected.includes(i));
  if (!keep.length) throw new ToolError('Danach wären keine Seiten mehr übrig.');
  const out = await PDFDocument.create();
  const pages = await out.copyPages(doc, keep);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

export interface PdfImage {
  name: string;
  /** JPEG oder PNG */
  kind: 'jpg' | 'png';
  bytes: Uint8Array;
}

/** A4 in PDF-Punkten (1 pt = 1/72 Zoll) */
export const A4 = { w: 595.28, h: 841.89 };
const MM = 72 / 25.4;

/** Erzeugt ein PDF mit einem Bild pro Seite. */
export async function imagesToPdf(images: PdfImage[], pageSize: 'image' | 'a4' | 'a4-landscape', marginMm = 10): Promise<Uint8Array> {
  if (!images.length) throw new ToolError('Bitte mindestens ein Bild auswählen.');
  const doc = await PDFDocument.create();
  for (const img of images) {
    const embedded = img.kind === 'png' ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
    if (pageSize === 'image') {
      const page = doc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      continue;
    }
    const [pw, ph] = pageSize === 'a4' ? [A4.w, A4.h] : [A4.h, A4.w];
    const m = marginMm * MM;
    const scale = Math.min((pw - 2 * m) / embedded.width, (ph - 2 * m) / embedded.height, 1e9);
    const w = embedded.width * scale;
    const h = embedded.height * scale;
    const page = doc.addPage([pw, ph]);
    page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  return doc.save();
}

export async function pageCount(bytes: Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

// =====================================================================
// v0.3: Teilen, Seitenzahlen, Wasserzeichen
// =====================================================================

/** "1-3; 4-6; 7-" → Gruppen von Seitenindizes. Leer = jede Seite einzeln. */
export function parseGroups(spec: string, pageCount: number): number[][] {
  if (!spec.trim()) return Array.from({ length: pageCount }, (_, i) => [i]);
  return spec
    .split(/[;|]/)
    .map((g) => g.trim())
    .filter(Boolean)
    .map((g) => parsePageRanges(g, pageCount));
}

/** Teilt ein PDF in mehrere Dateien. */
export async function splitPdf(bytes: Uint8Array, name: string, spec: string): Promise<Uint8Array[]> {
  const doc = await load(bytes, name);
  const groups = parseGroups(spec, doc.getPageCount());
  const out: Uint8Array[] = [];
  for (const g of groups) {
    const part = await PDFDocument.create();
    (await part.copyPages(doc, g)).forEach((p) => part.addPage(p));
    out.push(await part.save());
  }
  return out;
}

export interface StampOptions {
  numbers?: { position: 'bottom-center' | 'bottom-right' | 'top-right'; format: 'n' | 'n/N' | 'Seite n von N'; start?: number; skipFirst?: boolean };
  watermark?: { text: string; opacity?: number };
}

export function pageLabel(fmt: NonNullable<StampOptions['numbers']>['format'], n: number, total: number): string {
  if (fmt === 'n/N') return `${n} / ${total}`;
  if (fmt === 'Seite n von N') return `Seite ${n} von ${total}`;
  return String(n);
}

/** Seitenzahlen und/oder diagonales Wasserzeichen aufdrucken. */
export async function stampPdf(bytes: Uint8Array, name: string, o: StampOptions): Promise<Uint8Array> {
  const { StandardFonts, rgb, degrees: deg } = await import('pdf-lib');
  const doc = await load(bytes, name);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const first = o.numbers?.skipFirst ? 1 : 0;
  const total = pages.length - first;
  pages.forEach((page, i) => {
    const { width, height } = page.getSize();
    if (o.watermark?.text) {
      const size = Math.min(width, height) / Math.max(6, o.watermark.text.length * 0.55);
      const tw = bold.widthOfTextAtSize(o.watermark.text, size);
      const angle = Math.atan2(height, width);
      page.drawText(o.watermark.text, {
        x: width / 2 - (Math.cos(angle) * tw) / 2,
        y: height / 2 - (Math.sin(angle) * tw) / 2,
        size,
        font: bold,
        color: rgb(0.6, 0.6, 0.6),
        opacity: o.watermark.opacity ?? 0.25,
        rotate: deg((angle * 180) / Math.PI),
      });
    }
    if (o.numbers && i >= first) {
      const n = i - first + (o.numbers.start ?? 1);
      const text = pageLabel(o.numbers.format, n, total + (o.numbers.start ?? 1) - 1);
      const size = 10;
      const tw = font.widthOfTextAtSize(text, size);
      const margin = 28;
      const pos = o.numbers.position;
      const x = pos === 'bottom-center' ? (width - tw) / 2 : width - margin - tw;
      const y = pos === 'top-right' ? height - margin : margin - size / 2;
      page.drawText(text, { x, y, size, font, color: rgb(0.25, 0.25, 0.25) });
    }
  });
  return doc.save();
}
