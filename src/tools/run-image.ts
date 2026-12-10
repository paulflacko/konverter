import type { RunFn } from './types';
import { withExt } from './types';
import { imageFormats, centerCrop, buildIco, type ImageFormat } from './imagecore';
import { decode, draw, encodeCanvas, closeDrawable, sizeOf } from './browser-image';

const num = (s: string | undefined) => (s && Number(s) > 0 ? Number(s) : undefined);

/** Umwandeln & verkleinern */
export const run: RunFn = async (files, opts, progress) => {
  const format = (opts.format in imageFormats ? opts.format : 'webp') as ImageFormat;
  const quality = Number(opts.quality) || 0.85;
  const noAlpha = format === 'jpeg' || format === 'bmp';
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const img = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name, { svgWidth: num(opts.svgWidth) });
    const canvas = draw(img, { maxW: num(opts.maxW), maxH: num(opts.maxH), background: noAlpha ? opts.background || '#ffffff' : undefined });
    closeDrawable(img);
    const blob = await encodeCanvas(canvas, format, quality);
    out.push({ name: withExt(f.name, imageFormats[format].ext), type: blob.type, data: blob });
    progress(i + 1, files.length);
  }
  return out;
};

const RATIOS: Record<string, [number, number]> = { '1:1': [1, 1], '4:3': [4, 3], '3:2': [3, 2], '16:9': [16, 9], '3:4': [3, 4], '2:3': [2, 3], '9:16': [9, 16], a4: [210, 297] };

/** Drehen, spiegeln, zuschneiden – Format bleibt (sofern der Browser es schreiben kann) */
export const runEdit: RunFn = async (files, opts, progress) => {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const img = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name);
    const { w, h } = sizeOf(img);
    const ratio = RATIOS[opts.crop];
    const canvas = draw(img, {
      rotate: Number(opts.rotate) as 0 | 90 | 180 | 270,
      flipH: opts.flip === 'h' || opts.flip === 'hv',
      flipV: opts.flip === 'v' || opts.flip === 'hv',
      crop: ratio ? centerCrop(w, h, ratio[0], ratio[1]) : undefined,
      maxW: num(opts.maxW),
    });
    closeDrawable(img);
    // Ausgabeformat: JPG bleibt JPG, sonst PNG (verlustfrei, Transparenz bleibt)
    const isJpg = /\.(jpe?g|heic|heif)$/i.test(f.name) || f.type === 'image/jpeg';
    const format: ImageFormat = isJpg ? 'jpeg' : 'png';
    const blob = await encodeCanvas(canvas, format, 0.92);
    out.push({ name: withExt(f.name, `bearbeitet.${imageFormats[format].ext}`), type: blob.type, data: blob });
    progress(i + 1, files.length);
  }
  return out;
};

/** Favicon-Set für Webseiten */
export const runFavicon: RunFn = async (files, opts, progress) => {
  const f = files[0];
  const img = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name, { svgWidth: 1024 });
  const { w, h } = sizeOf(img);
  const square = centerCrop(w, h, 1, 1);
  const bg = opts.background && opts.background !== 'transparent' ? opts.background : undefined;
  const png = async (size: number, background = bg) => {
    const c = draw(img, { crop: square, exact: { w: size, h: size }, background });
    return new Uint8Array(await (await encodeCanvas(c, 'png', 1)).arrayBuffer());
  };
  const sizes = [16, 32, 48];
  const icoParts: Uint8Array[] = [];
  for (const s of sizes) icoParts.push(await png(s));
  progress(1, 3);
  const out = [
    { name: 'favicon.ico', type: 'image/x-icon', data: buildIco(icoParts) },
    { name: 'favicon-16x16.png', type: 'image/png', data: icoParts[0] },
    { name: 'favicon-32x32.png', type: 'image/png', data: icoParts[1] },
    // Apple-Icons brauchen einen Hintergrund (Transparenz wird schwarz)
    { name: 'apple-touch-icon.png', type: 'image/png', data: await png(180, bg ?? '#ffffff') },
    { name: 'icon-192.png', type: 'image/png', data: await png(192) },
    { name: 'icon-512.png', type: 'image/png', data: await png(512) },
  ];
  progress(2, 3);
  closeDrawable(img);
  const html = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<!-- im Web-App-Manifest: icon-192.png und icon-512.png -->
`;
  out.push({ name: 'einbinden.html', type: 'text/html', data: new TextEncoder().encode(html) });
  progress(3, 3);
  return out;
};
