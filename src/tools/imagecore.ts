// Reine Hilfsfunktionen für die Bildumwandlung (ohne DOM → testbar).

/** Zielformate. `engine` sagt, wer kodiert: der Browser (Canvas) oder ImageMagick (WASM). */
export const imageFormats = {
  jpeg: { label: 'JPG', mime: 'image/jpeg', ext: 'jpg', lossy: true, engine: 'canvas' },
  png: { label: 'PNG', mime: 'image/png', ext: 'png', lossy: false, engine: 'canvas' },
  webp: { label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true, engine: 'canvas' },
  avif: { label: 'AVIF', mime: 'image/avif', ext: 'avif', lossy: true, engine: 'magick' },
  jxl: { label: 'JPEG XL', mime: 'image/jxl', ext: 'jxl', lossy: true, engine: 'magick' },
  gif: { label: 'GIF', mime: 'image/gif', ext: 'gif', lossy: false, engine: 'magick' },
  bmp: { label: 'BMP', mime: 'image/bmp', ext: 'bmp', lossy: false, engine: 'magick' },
  tiff: { label: 'TIFF', mime: 'image/tiff', ext: 'tif', lossy: false, engine: 'magick' },
  ico: { label: 'ICO (Windows-Symbol, max. 256 px)', mime: 'image/x-icon', ext: 'ico', lossy: false, engine: 'magick' },
} as const;

export type ImageFormat = keyof typeof imageFormats;

/** Dateiendungen, die der Browser nicht selbst öffnet → ImageMagick */
export const NEEDS_MAGICK = /\.(hei[cf]|tiff?|psd|jxl|dng|cr2|nef|arw|tga|pcx|xcf)$/i;

/**
 * Zielgröße unter Beibehaltung des Seitenverhältnisses.
 * maxW/maxH = 0 oder NaN bedeutet „keine Begrenzung“. Es wird nie vergrößert.
 */
export function fitSize(w: number, h: number, maxW?: number, maxH?: number): { w: number; h: number } {
  let scale = 1;
  if (maxW && maxW > 0) scale = Math.min(scale, maxW / w);
  if (maxH && maxH > 0) scale = Math.min(scale, maxH / h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** Mittiger Zuschnitt auf ein Seitenverhältnis (rw:rh). */
export function centerCrop(w: number, h: number, rw: number, rh: number): { x: number; y: number; w: number; h: number } {
  const target = rw / rh;
  if (w / h > target) {
    const cw = Math.round(h * target);
    return { x: Math.round((w - cw) / 2), y: 0, w: cw, h };
  }
  const ch = Math.round(w / target);
  return { x: 0, y: Math.round((h - ch) / 2), w, h: ch };
}

/** Erkennt JPEG/PNG an den ersten Bytes (für pdf-lib, das nur diese beiden kennt). */
export function sniffImage(bytes: Uint8Array): 'jpg' | 'png' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  return null;
}

/** Liest Breite/Höhe aus einem PNG-Header. */
export function pngSize(bytes: Uint8Array): { w: number; h: number } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}

/**
 * Baut eine ICO-Datei aus mehreren PNGs (moderne ICOs dürfen PNG-Daten enthalten).
 * Unterstützt Größen bis 256 px.
 */
export function buildIco(pngs: Uint8Array[]): Uint8Array {
  const count = pngs.length;
  const headerSize = 6 + 16 * count;
  const total = headerSize + pngs.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true); // reserviert
  dv.setUint16(2, 1, true); // Typ 1 = Icon
  dv.setUint16(4, count, true);
  let offset = headerSize;
  pngs.forEach((png, i) => {
    const { w, h } = pngSize(png);
    if (w > 256 || h > 256) throw new Error('ICO-Einträge dürfen höchstens 256 px groß sein.');
    const e = 6 + 16 * i;
    out[e] = w === 256 ? 0 : w;
    out[e + 1] = h === 256 ? 0 : h;
    out[e + 2] = 0; // Palette
    out[e + 3] = 0;
    dv.setUint16(e + 4, 1, true); // Farbebenen
    dv.setUint16(e + 6, 32, true); // Bit pro Pixel
    dv.setUint32(e + 8, png.length, true);
    dv.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} KB`;
  return `${(n / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}
