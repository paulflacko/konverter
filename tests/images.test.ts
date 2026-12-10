import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { buildIco, centerCrop, pngSize, imageFormats, NEEDS_MAGICK } from '../src/tools/imagecore';
import { withExt } from '../src/tools/types';

function makePng(w: number, h: number): Uint8Array {
  const png = new PNG({ width: w, height: h });
  png.data.fill(128);
  return new Uint8Array(PNG.sync.write(png));
}

describe('Bild-Hilfen v0.2', () => {
  it('liest PNG-Größe', () => {
    expect(pngSize(makePng(48, 32))).toEqual({ w: 48, h: 32 });
  });
  it('baut eine gültige ICO-Datei', () => {
    const parts = [makePng(16, 16), makePng(32, 32), makePng(256, 256)];
    const ico = buildIco(parts);
    const dv = new DataView(ico.buffer);
    expect(dv.getUint16(2, true)).toBe(1);
    expect(dv.getUint16(4, true)).toBe(3);
    expect(ico[6]).toBe(16);
    expect(ico[6 + 16]).toBe(32);
    expect(ico[6 + 32]).toBe(0); // 256 wird als 0 gespeichert
    const off = dv.getUint32(6 + 12, true);
    expect(off).toBe(6 + 3 * 16);
    expect([...ico.slice(off, off + 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(() => buildIco([makePng(300, 300)])).toThrow();
  });
  it('schneidet mittig zu', () => {
    expect(centerCrop(4000, 3000, 1, 1)).toEqual({ x: 500, y: 0, w: 3000, h: 3000 });
    expect(centerCrop(1080, 1920, 16, 9)).toEqual({ x: 0, y: 656, w: 1080, h: 608 });
    expect(centerCrop(1600, 900, 16, 9)).toEqual({ x: 0, y: 0, w: 1600, h: 900 });
  });
  it('erkennt Formate für ImageMagick', () => {
    expect(NEEDS_MAGICK.test('IMG_1234.HEIC')).toBe(true);
    expect(NEEDS_MAGICK.test('scan.tif')).toBe(true);
    expect(NEEDS_MAGICK.test('foto.jpg')).toBe(false);
    expect(withExt('IMG_1234.HEIC', imageFormats.avif.ext)).toBe('IMG_1234.avif');
  });
});

describe('ImageMagick (WASM)', () => {
  it('schreibt alle Zielformate und liest sie zurück', async () => {
    const { initializeImageMagick, ImageMagick, MagickFormat } = await import('@imagemagick/magick-wasm');
    await initializeImageMagick(fs.readFileSync('node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm'));
    // kleines PNG → jedes Magick-Zielformat → wieder lesbar
    const src = makePng(20, 10);
    for (const fmt of [MagickFormat.Avif, MagickFormat.Gif, MagickFormat.Bmp, MagickFormat.Tiff, MagickFormat.Ico, MagickFormat.Jxl]) {
      const bytes = ImageMagick.read(src, (img) => img.write(fmt, (d) => new Uint8Array(d)));
      // ICO hat keine eindeutige Signatur → Format beim Zurücklesen angeben
      const size = fmt === MagickFormat.Ico ? ImageMagick.read(bytes, MagickFormat.Ico, (img) => [img.width, img.height]) : ImageMagick.read(bytes, (img) => [img.width, img.height]);
      expect(size, fmt).toEqual([20, 10]);
    }
  }, 30000);
});
