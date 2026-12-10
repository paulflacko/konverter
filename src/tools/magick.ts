// ImageMagick als WebAssembly – wird erst geladen, wenn ein Format gebraucht wird,
// das der Browser selbst nicht kann (HEIC, TIFF, PSD, AVIF/TIFF/BMP/ICO/GIF schreiben …).
// Die 32-Bit-Variante läuft in allen aktuellen Browsern.
import wasmUrl from '@imagemagick/magick-wasm/magick.wasm?url';
import { ToolError } from './types';

type MagickModule = typeof import('@imagemagick/magick-wasm');
let ready: Promise<MagickModule> | null = null;

export function loadMagick(): Promise<MagickModule> {
  ready ??= (async () => {
    const m = await import('@imagemagick/magick-wasm');
    try {
      await m.initializeImageMagick(new URL(wasmUrl, location.href));
    } catch {
      ready = null;
      throw new ToolError('Die Bildbibliothek konnte nicht geladen werden (beim ersten Mal ist eine Internetverbindung nötig).');
    }
    return m;
  })();
  return ready;
}

/** Liest ein beliebiges Bild (HEIC, TIFF, PSD …), dreht es nach EXIF und liefert PNG-Bytes. */
export async function magickToPng(bytes: Uint8Array, name: string): Promise<Uint8Array> {
  const m = await loadMagick();
  try {
    return m.ImageMagick.read(bytes, (img) => {
      img.autoOrient();
      return img.write(m.MagickFormat.Png, (d) => new Uint8Array(d));
    });
  } catch {
    throw new ToolError(`„${name}“ konnte nicht gelesen werden – Format nicht erkannt oder Datei beschädigt.`);
  }
}

export type MagickTarget = 'avif' | 'gif' | 'bmp' | 'tiff' | 'ico' | 'jxl';

/** Kodiert PNG-Bytes in ein Format, das der Browser nicht selbst schreiben kann. */
export async function magickEncode(png: Uint8Array, target: MagickTarget, quality: number): Promise<Uint8Array> {
  const m = await loadMagick();
  const fmt = {
    avif: m.MagickFormat.Avif,
    gif: m.MagickFormat.Gif,
    bmp: m.MagickFormat.Bmp,
    tiff: m.MagickFormat.Tiff,
    ico: m.MagickFormat.Ico,
    jxl: m.MagickFormat.Jxl,
  }[target];
  return m.ImageMagick.read(png, (img) => {
    img.quality = Math.round(quality * 100);
    if (target === 'ico' && (img.width > 256 || img.height > 256)) img.resize(256, 256);
    return img.write(fmt, (d) => new Uint8Array(d));
  });
}
