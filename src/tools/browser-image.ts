// Bildverarbeitung im Browser. Gängige Formate laufen über Canvas (schnell),
// exotische Formate (HEIC, TIFF, PSD, AVIF schreiben …) über ImageMagick (WASM).
// Beim Neuzeichnen gehen alle Metadaten (EXIF, GPS, Kameradaten) verloren – gewollt.
import { fitSize, imageFormats, NEEDS_MAGICK, type ImageFormat } from './imagecore';
import { ToolError } from './types';
import type { MagickTarget } from './magick';

export type Drawable = ImageBitmap | HTMLImageElement;
export const sizeOf = (d: Drawable) => ({ w: d instanceof HTMLImageElement ? d.naturalWidth : d.width, h: d instanceof HTMLImageElement ? d.naturalHeight : d.height });

async function decodeSvg(blob: Blob, name: string, svgWidth = 1024): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    // SVGs ohne feste Größe: Breite vorgeben, Seitenverhältnis aus viewBox
    if (!img.naturalWidth || svgWidth) {
      const ratio = img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 1;
      img.width = svgWidth;
      img.height = Math.round(svgWidth * ratio);
    }
    return img;
  } catch {
    throw new ToolError(`„${name}“ ist kein gültiges SVG.`);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

/** Öffnet ein Bild – notfalls über ImageMagick. */
export async function decode(blob: Blob, name: string, opts: { svgWidth?: number } = {}): Promise<Drawable> {
  if (blob.type === 'image/svg+xml' || /\.svg$/i.test(name)) return decodeSvg(blob, name, opts.svgWidth);
  if (!NEEDS_MAGICK.test(name)) {
    try {
      // imageOrientation: Handyfotos werden richtig herum gedreht (EXIF-Orientierung)
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      /* Browser kennt das Format nicht → ImageMagick versuchen */
    }
  }
  const { magickToPng } = await import('./magick');
  const png = await magickToPng(new Uint8Array(await blob.arrayBuffer()), name);
  return createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }));
}

export interface DrawOptions {
  maxW?: number;
  maxH?: number;
  /** Drehung im Uhrzeigersinn */
  rotate?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  /** Ausschnitt im Quellbild */
  crop?: { x: number; y: number; w: number; h: number };
  /** Hintergrund für Formate ohne Transparenz */
  background?: string;
  /** feste Zielgröße (z. B. Favicon); überschreibt maxW/maxH */
  exact?: { w: number; h: number };
}

/** Zeichnet das Bild mit allen Transformationen auf ein Canvas. */
export function draw(src: Drawable, o: DrawOptions = {}): HTMLCanvasElement {
  const s = sizeOf(src);
  const crop = o.crop ?? { x: 0, y: 0, w: s.w, h: s.h };
  const rot = o.rotate ?? 0;
  const turned = rot === 90 || rot === 270;
  const srcW = turned ? crop.h : crop.w;
  const srcH = turned ? crop.w : crop.h;
  const { w, h } = o.exact ?? fitSize(srcW, srcH, o.maxW, o.maxH);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ToolError('Canvas wird von diesem Browser nicht unterstützt.');
  if (o.background) {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
  const dw = turned ? h : w;
  const dh = turned ? w : h;
  ctx.drawImage(src, crop.x, crop.y, crop.w, crop.h, -dw / 2, -dh / 2, dw, dh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob | null> {
  return new Promise((res) => canvas.toBlob(res, mime, quality));
}

/** Speichert ein Canvas im Zielformat. */
export async function encodeCanvas(canvas: HTMLCanvasElement, format: ImageFormat, quality: number): Promise<Blob> {
  const f = imageFormats[format];
  if (f.engine === 'canvas') {
    const blob = await canvasBlob(canvas, f.mime, f.lossy ? quality : undefined);
    if (blob && blob.type === f.mime) return blob;
    throw new ToolError(
      format === 'webp' ? 'Dieser Browser kann nicht als WebP speichern (z. B. ältere Safari-Versionen) – bitte AVIF oder JPG wählen.' : `Dieser Browser kann nicht als ${f.label} speichern.`,
    );
  }
  const png = await canvasBlob(canvas, 'image/png');
  if (!png) throw new ToolError('Das Bild konnte nicht gespeichert werden.');
  const { magickEncode } = await import('./magick');
  const bytes = await magickEncode(new Uint8Array(await png.arrayBuffer()), format as MagickTarget, quality);
  return new Blob([bytes as BlobPart], { type: f.mime });
}

/** Kurzform: Bild verkleinern und im Zielformat speichern. */
export async function encode(src: Drawable, format: ImageFormat, quality: number, maxW?: number, maxH?: number): Promise<Blob> {
  const transparentOk = format !== 'jpeg' && format !== 'bmp';
  return encodeCanvas(draw(src, { maxW, maxH, background: transparentOk ? undefined : '#ffffff' }), format, quality);
}

export function closeDrawable(d: Drawable) {
  if (!(d instanceof HTMLImageElement)) d.close();
}
