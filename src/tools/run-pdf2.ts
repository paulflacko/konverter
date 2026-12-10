import { ToolError, withExt, type OutFile, type RunFn } from './types';
import { parsePageRanges, splitPdf, stampPdf, type StampOptions } from './pdfcore';

const pad = (n: number, total: number) => String(n).padStart(String(total).length, '0');
const baseName = (n: string) => n.replace(/\.[^.]+$/, '') || 'datei';

/** PDF → Bilder */
export const runPdfToImages: RunFn = async (files, opts, progress) => {
  const { openPdf, renderPage } = await import('./pdfjs');
  const dpi = Number(opts.dpi) || 150;
  const format = opts.format === 'jpeg' ? 'jpeg' : 'png';
  const out: OutFile[] = [];
  for (const f of files) {
    const doc = await openPdf(f.bytes, f.name);
    const pages = parsePageRanges(opts.pages ?? '', doc.numPages);
    for (let k = 0; k < pages.length; k++) {
      const canvas = await renderPage(doc, pages[k] + 1, dpi);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, `image/${format}`, 0.9));
      if (!blob) throw new ToolError('Seite konnte nicht als Bild gespeichert werden.');
      out.push({ name: `${baseName(f.name)}-S${pad(pages[k] + 1, doc.numPages)}.${format === 'jpeg' ? 'jpg' : 'png'}`, type: blob.type, data: blob });
      progress(k + 1, pages.length);
    }
    await doc.cleanup();
  }
  return out;
};

/** PDF → Text */
export const runPdfToText: RunFn = async (files, opts, progress) => {
  const { openPdf, pageText } = await import('./pdfjs');
  const out: OutFile[] = [];
  for (const f of files) {
    const doc = await openPdf(f.bytes, f.name);
    const parts: string[] = [];
    let chars = 0;
    for (let p = 1; p <= doc.numPages; p++) {
      const t = await pageText(doc, p);
      chars += t.length;
      parts.push(opts.markers === 'no' ? t : `--- Seite ${p} ---\n${t}`);
      progress(p, doc.numPages);
    }
    await doc.cleanup();
    if (chars === 0) throw new ToolError(`„${f.name}“ enthält keinen auslesbaren Text – vermutlich ein Scan. Bitte das Werkzeug „Texterkennung (OCR)“ verwenden.`);
    out.push({ name: withExt(f.name, 'txt'), type: 'text/plain;charset=utf-8', data: new TextEncoder().encode(parts.join('\n\n') + '\n') });
  }
  return out;
};

/** OCR für Bilder und gescannte PDFs */
export const runOcr: RunFn = async (files, opts, progress) => {
  const { recognize, getOcr } = await import('./ocr');
  const langs = opts.lang || 'deu';
  await getOcr(langs);
  const out: OutFile[] = [];
  let step = 0;
  const total = files.length;
  for (const f of files) {
    let text = '';
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      const { openPdf, renderPage } = await import('./pdfjs');
      const doc = await openPdf(f.bytes, f.name);
      const parts: string[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const canvas = await renderPage(doc, p, 300);
        parts.push(`--- Seite ${p} ---\n${await recognize(canvas, langs)}`);
        progress(step + p / doc.numPages, total);
      }
      await doc.cleanup();
      text = parts.join('\n\n');
    } else {
      const { decode, draw, closeDrawable } = await import('./browser-image');
      const img = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name);
      const canvas = draw(img, { maxW: 4000, background: '#ffffff' });
      closeDrawable(img);
      text = await recognize(canvas, langs);
    }
    step++;
    progress(step, total);
    out.push({ name: withExt(f.name, 'txt'), type: 'text/plain;charset=utf-8', data: new TextEncoder().encode((text || '(kein Text erkannt)') + '\n') });
  }
  return out;
};

/** PDF teilen */
export const runSplit: RunFn = async (files, opts, progress) => {
  const out: OutFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const parts = await splitPdf(f.bytes, f.name, opts.groups ?? '');
    parts.forEach((bytes, k) => out.push({ name: `${baseName(f.name)}-teil${pad(k + 1, parts.length)}.pdf`, type: 'application/pdf', data: bytes }));
    progress(i + 1, files.length);
  }
  return out;
};

/** Seitenzahlen & Wasserzeichen */
export const runStamp: RunFn = async (files, opts, progress) => {
  const o: StampOptions = {};
  if (opts.numbers !== 'none') {
    o.numbers = {
      position: (opts.position as NonNullable<StampOptions['numbers']>['position']) || 'bottom-center',
      format: (opts.numbers as NonNullable<StampOptions['numbers']>['format']) || 'n',
      start: Number(opts.start) || 1,
      skipFirst: opts.skipFirst === 'yes',
    };
  }
  if (opts.watermark?.trim()) o.watermark = { text: opts.watermark.trim(), opacity: Number(opts.opacity) || 0.25 };
  if (!o.numbers && !o.watermark) throw new ToolError('Bitte Seitenzahlen oder ein Wasserzeichen wählen.');
  const out: OutFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    out.push({ name: withExt(f.name, 'gestempelt.pdf'), type: 'application/pdf', data: await stampPdf(f.bytes, f.name, o) });
    progress(i + 1, files.length);
  }
  return out;
};
