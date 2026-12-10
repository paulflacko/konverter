// pdf.js zum Anzeigen/Rendern und Text auslesen – Worker wird lokal ausgeliefert.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ToolError } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function openPdf(bytes: Uint8Array, name: string) {
  try {
    // Kopie übergeben: pdf.js übernimmt den Puffer
    return await pdfjs.getDocument({ data: bytes.slice() }).promise;
  } catch (e) {
    const msg = e instanceof Error ? e.name + e.message : '';
    if (/password/i.test(msg)) throw new ToolError(`„${name}“ ist passwortgeschützt.`);
    throw new ToolError(`„${name}“ konnte nicht als PDF gelesen werden.`);
  }
}

/** Rendert eine Seite (1-basiert) in ein Canvas. dpi 72 = Originalgröße. */
export async function renderPage(doc: pdfjs.PDFDocumentProxy, pageNo: number, dpi: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  page.cleanup();
  return canvas;
}

/** Text einer Seite mit Zeilenumbrüchen */
export async function pageText(doc: pdfjs.PDFDocumentProxy, pageNo: number): Promise<string> {
  const page = await doc.getPage(pageNo);
  const tc = await page.getTextContent();
  let out = '';
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    out += it.str + (it.hasEOL ? '\n' : '');
  }
  return out.trim();
}
