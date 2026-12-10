// Bildverarbeitung im Browser über Canvas. Beim Neuzeichnen gehen alle Metadaten
// (EXIF, GPS-Position, Kameradaten) verloren – gewollt aus Datenschutzgründen.
import { fitSize, imageFormats, type ImageFormat } from './imagecore';
import { ToolError } from './types';

export async function decode(blob: Blob, name: string): Promise<ImageBitmap> {
  try {
    // imageOrientation: Handyfotos werden richtig herum gedreht (EXIF-Orientierung)
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const hint = /\.hei[cf]$/i.test(name) ? ' HEIC-Bilder (iPhone) werden in einer späteren Version unterstützt.' : '';
    throw new ToolError(`„${name}“ kann dieser Browser nicht als Bild öffnen.${hint}`);
  }
}

export async function encode(
  bmp: ImageBitmap,
  format: ImageFormat,
  quality: number,
  maxW?: number,
  maxH?: number,
  background = '#ffffff',
): Promise<Blob> {
  const { w, h } = fitSize(bmp.width, bmp.height, maxW, maxH);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ToolError('Canvas wird von diesem Browser nicht unterstützt.');
  if (format === 'jpeg') {
    // JPG kennt keine Transparenz → Hintergrund füllen statt schwarz
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const mime = imageFormats[format].mime;
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, imageFormats[format].lossy ? quality : undefined));
  if (!blob) throw new ToolError(`Dieser Browser kann nicht als ${imageFormats[format].label} speichern.`);
  if (blob.type !== mime) throw new ToolError(`Dieser Browser kann nicht als ${imageFormats[format].label} speichern (Safari kann z. B. kein WebP schreiben).`);
  return blob;
}
