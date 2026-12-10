import { ToolError, withExt, type RunFn } from './types';
import { editPages, imagesToPdf, mergePdfs, type PageAction, type PdfImage } from './pdfcore';
import { sniffImage } from './imagecore';
import { decode, encode, closeDrawable } from './browser-image';

const pdf = (name: string, data: Uint8Array) => ({ name, type: 'application/pdf', data });

export const runMerge: RunFn = async (files, opts, progress) => {
  progress(0, 1);
  const merged = await mergePdfs(files);
  progress(1, 1);
  let name = (opts.name || 'zusammengefuegt.pdf').trim();
  if (!/\.pdf$/i.test(name)) name += '.pdf';
  return [pdf(name, merged)];
};

export const runPages: RunFn = async (files, opts, progress) => {
  const action = (opts.action || 'extract') as PageAction;
  const suffix = { extract: 'auszug', delete: 'bearbeitet', rotate: 'gedreht' }[action];
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const bytes = await editPages(f.bytes, f.name, action, opts.pages ?? '', Number(opts.angle) || 90);
    out.push(pdf(withExt(f.name, `${suffix}.pdf`), bytes));
    progress(i + 1, files.length);
  }
  return out;
};

export const runImagesToPdf: RunFn = async (files, opts, progress) => {
  const maxW = Number(opts.maxW) || undefined;
  const images: PdfImage[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    // Immer über Canvas neu kodieren: so werden Handyfotos richtig gedreht (EXIF-Orientierung,
    // die pdf-lib nicht kennt), andere Formate (WebP, GIF …) funktionieren und Metadaten entfallen.
    const keepPng = sniffImage(f.bytes) === 'png';
    const bmp = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name);
    const blob = await encode(bmp, keepPng ? 'png' : 'jpeg', 0.92, maxW);
    closeDrawable(bmp);
    images.push({ name: f.name, kind: keepPng ? 'png' : 'jpg', bytes: new Uint8Array(await blob.arrayBuffer()) });
    progress(i + 1, files.length + 1);
  }
  if (!images.length) throw new ToolError('Bitte mindestens ein Bild auswählen.');
  const page = (['image', 'a4', 'a4-landscape'].includes(opts.page) ? opts.page : 'a4') as 'image' | 'a4' | 'a4-landscape';
  const bytes = await imagesToPdf(images, page, Number(opts.margin) || 0);
  progress(files.length + 1, files.length + 1);
  return [pdf(files.length === 1 ? withExt(files[0].name, 'pdf') : 'bilder.pdf', bytes)];
};
