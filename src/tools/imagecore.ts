// Reine Hilfsfunktionen für die Bildumwandlung (ohne DOM → testbar).

export const imageFormats = {
  jpeg: { label: 'JPG', mime: 'image/jpeg', ext: 'jpg', lossy: true },
  png: { label: 'PNG', mime: 'image/png', ext: 'png', lossy: false },
  webp: { label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true },
} as const;

export type ImageFormat = keyof typeof imageFormats;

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

/** Erkennt JPEG/PNG an den ersten Bytes (für pdf-lib, das nur diese beiden kennt). */
export function sniffImage(bytes: Uint8Array): 'jpg' | 'png' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} KB`;
  return `${(n / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}
