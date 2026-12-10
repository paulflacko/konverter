import type { RunFn } from './types';
import { withExt } from './types';
import { imageFormats, type ImageFormat } from './imagecore';
import { decode, encode } from './browser-image';

export const run: RunFn = async (files, opts, progress) => {
  const format = (opts.format in imageFormats ? opts.format : 'webp') as ImageFormat;
  const quality = Number(opts.quality) || 0.85;
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const bmp = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name);
    const blob = await encode(bmp, format, quality, Number(opts.maxW) || undefined, Number(opts.maxH) || undefined);
    bmp.close();
    out.push({ name: withExt(f.name, imageFormats[format].ext), type: blob.type, data: blob });
    progress(i + 1, files.length);
  }
  return out;
};
