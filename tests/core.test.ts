import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { PNG } from 'pngjs';
import { parsePageRanges, mergePdfs, editPages, imagesToPdf, A4 } from '../src/tools/pdfcore';
import { fitSize, sniffImage, formatBytes } from '../src/tools/imagecore';
import { withExt, ToolError } from '../src/tools/types';

/** Erzeugt ein PDF mit n Seiten; Seite i hat die Breite 100 + i (zum Wiedererkennen). */
async function makePdf(n: number, offset = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([100 + offset + i, 200]);
  return doc.save();
}
const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));

function makePng(w: number, h: number): Uint8Array {
  const png = new PNG({ width: w, height: h });
  png.data.fill(200);
  return new Uint8Array(PNG.sync.write(png));
}

describe('Seitenangaben', () => {
  it('liest Bereiche', () => {
    expect(parsePageRanges('1-3, 5, 8-', 10)).toEqual([0, 1, 2, 4, 7, 8, 9]);
    expect(parsePageRanges('', 3)).toEqual([0, 1, 2]);
    expect(parsePageRanges('-2', 5)).toEqual([0, 1]);
    expect(parsePageRanges('3,1,3', 5)).toEqual([0, 2]);
    expect(parsePageRanges('2-99', 4)).toEqual([1, 2, 3]);
  });
  it('meldet Fehler verständlich', () => {
    expect(() => parsePageRanges('7', 5)).toThrow(/5 Seiten/);
    expect(() => parsePageRanges('a', 5)).toThrow(ToolError);
    expect(() => parsePageRanges('4-2', 5)).toThrow(ToolError);
  });
});

describe('PDF', () => {
  it('fügt in Reihenfolge zusammen', async () => {
    const a = await makePdf(2, 0); // 100, 101
    const b = await makePdf(1, 50); // 150
    const c = await makePdf(3, 10); // 110, 111, 112
    expect(await widths(await mergePdfs([{ name: 'c', bytes: c }, { name: 'a', bytes: a }, { name: 'b', bytes: b }]))).toEqual([110, 111, 112, 100, 101, 150]);
  });
  it('braucht mindestens zwei Dateien', async () => {
    await expect(mergePdfs([{ name: 'a', bytes: await makePdf(1) }])).rejects.toThrow(/zwei/);
  });
  it('erkennt kaputte Dateien', async () => {
    await expect(mergePdfs([{ name: 'x.pdf', bytes: new Uint8Array([1, 2, 3]) }, { name: 'y', bytes: await makePdf(1) }])).rejects.toThrow(/x\.pdf/);
  });
  it('extrahiert, löscht und dreht Seiten', async () => {
    const doc = await makePdf(5); // 100..104
    expect(await widths(await editPages(doc, 'd', 'extract', '2, 4-'))).toEqual([101, 103, 104]);
    expect(await widths(await editPages(doc, 'd', 'delete', '1-2'))).toEqual([102, 103, 104]);
    const rotated = await PDFDocument.load(await editPages(doc, 'd', 'rotate', '1', 90));
    expect(rotated.getPage(0).getRotation().angle).toBe(90);
    expect(rotated.getPage(1).getRotation().angle).toBe(0);
    await expect(editPages(doc, 'd', 'delete', '')).rejects.toThrow(/keine Seiten/);
  });
  it('macht aus Bildern ein PDF', async () => {
    const out = await PDFDocument.load(await imagesToPdf([{ name: 'a.png', kind: 'png', bytes: makePng(40, 20) }, { name: 'b.png', kind: 'png', bytes: makePng(10, 30) }], 'a4'));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getWidth()).toBeCloseTo(A4.w, 1);
    const own = await PDFDocument.load(await imagesToPdf([{ name: 'a.png', kind: 'png', bytes: makePng(40, 20) }], 'image'));
    expect([own.getPage(0).getWidth(), own.getPage(0).getHeight()]).toEqual([40, 20]);
  });
});

describe('Bild-Hilfen', () => {
  it('skaliert proportional und nie größer', () => {
    expect(fitSize(4000, 3000, 1920)).toEqual({ w: 1920, h: 1440 });
    expect(fitSize(4000, 3000, 1920, 1000)).toEqual({ w: 1333, h: 1000 });
    expect(fitSize(800, 600, 1920)).toEqual({ w: 800, h: 600 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
  });
  it('erkennt JPG/PNG', () => {
    expect(sniffImage(makePng(1, 1))).toBe('png');
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniffImage(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeNull();
  });
  it('Dateinamen und Größen', () => {
    expect(withExt('IMG_0001.HEIC', 'jpg')).toBe('IMG_0001.jpg');
    expect(withExt('archiv.tar.gz', 'zip')).toBe('archiv.tar.zip');
    expect(withExt('ohne', 'png')).toBe('ohne.png');
    expect(formatBytes(1536)).toBe('1,5 KB');
  });
});

describe('PDF v0.3', () => {
  it('Gruppen zum Teilen', async () => {
    const { parseGroups } = await import('../src/tools/pdfcore');
    expect(parseGroups('', 3)).toEqual([[0], [1], [2]]);
    expect(parseGroups('1-2; 3-', 5)).toEqual([[0, 1], [2, 3, 4]]);
  });
  it('teilt ein PDF', async () => {
    const { splitPdf } = await import('../src/tools/pdfcore');
    const parts = await splitPdf(await makePdf(5), 'x.pdf', '1-2; 4-');
    expect(parts.length).toBe(2);
    expect(await widths(parts[0])).toEqual([100, 101]);
    expect(await widths(parts[1])).toEqual([103, 104]);
    expect((await splitPdf(await makePdf(3), 'x.pdf', '')).length).toBe(3);
  });
  it('Seitenzahlen-Text', async () => {
    const { pageLabel } = await import('../src/tools/pdfcore');
    expect(pageLabel('Seite n von N', 3, 12)).toBe('Seite 3 von 12');
    expect(pageLabel('n/N', 3, 12)).toBe('3 / 12');
  });
  it('stempelt Seitenzahlen und Wasserzeichen lesbar ins PDF', async () => {
    const { stampPdf } = await import('../src/tools/pdfcore');
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([595, 842]);
    const out = await stampPdf(await doc.save(), 'x.pdf', { numbers: { position: 'bottom-center', format: 'Seite n von N', skipFirst: true }, watermark: { text: 'ENTWURF' } });
    // Text mit pdf.js wieder auslesen
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: out.slice() }).promise;
    const text = async (n: number) => ((await (await pdf.getPage(n)).getTextContent()).items as { str: string }[]).map((i) => i.str).join(' ');
    expect(await text(1)).toBe('ENTWURF');
    expect(await text(2)).toContain('Seite 1 von 2');
    expect(await text(3)).toContain('Seite 2 von 2');
  });
});
