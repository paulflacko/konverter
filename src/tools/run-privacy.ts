import { ToolError, withExt, type OutFile, type RunFn } from './types';
import { describeExif, stripPdfMetadata } from './privacy';
import { imageFormats, type ImageFormat } from './imagecore';

const isPdf = (name: string, type: string) => type === 'application/pdf' || /\.pdf$/i.test(name);

/** Metadaten anzeigen & entfernen */
export const runStripMeta: RunFn = async (files, _opts, progress) => {
  const out: OutFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (isPdf(f.name, f.type)) {
      const { found, bytes } = await stripPdfMetadata(f.bytes);
      out.push({ name: withExt(f.name, 'bereinigt.pdf'), type: 'application/pdf', data: bytes, note: found.length ? `Entfernt: ${found.join(' · ')}` : 'Keine Metadaten gefunden.' });
    } else {
      const exifr = (await import('exifr')).default;
      let meta: Record<string, unknown> | null = null;
      try {
        meta = await exifr.parse(f.bytes, { gps: true, tiff: true, exif: true, xmp: true, iptc: true, translateValues: true });
      } catch {
        meta = null;
      }
      const found = describeExif(meta);
      // Neu kodieren entfernt alle Metadaten. Format möglichst beibehalten.
      const { decode, draw, encodeCanvas, closeDrawable } = await import('./browser-image');
      const ext = (f.name.split('.').pop() ?? '').toLowerCase();
      const format: ImageFormat = ext === 'png' ? 'png' : ext === 'webp' ? 'webp' : 'jpeg';
      const img = await decode(f.file ?? new Blob([f.bytes as BlobPart]), f.name);
      const blob = await encodeCanvas(draw(img, { background: format === 'jpeg' ? '#ffffff' : undefined }), format, 0.95);
      closeDrawable(img);
      out.push({
        name: withExt(f.name, `bereinigt.${imageFormats[format].ext}`),
        type: blob.type,
        data: blob,
        note: found.length ? `Entfernt: ${found.join(' · ')}` : 'Keine auffälligen Metadaten gefunden – Datei trotzdem neu gespeichert.',
      });
    }
    progress(i + 1, files.length);
  }
  return out;
};

/** Tabellen umwandeln */
export const runTables: RunFn = async (files, opts, progress) => {
  const t = await import('./tables');
  const out: OutFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
    let table: import('./tables').Table;
    if (ext === 'xlsx') table = await t.readXlsx(f.bytes);
    else if (ext === 'json') {
      try {
        table = t.jsonToTable(JSON.parse(t.decodeText(f.bytes).text));
      } catch (e) {
        throw e instanceof ToolError ? e : new ToolError(`„${f.name}“ ist kein gültiges JSON.`);
      }
    } else table = t.parseCsv(t.decodeText(f.bytes).text, opts.inDelim === 'auto' ? '' : opts.inDelim);
    if (!table.length) throw new ToolError(`„${f.name}“ enthält keine Daten.`);
    const smart = (tb: typeof table) => tb.map((r, ri) => (ri === 0 ? r : r.map(t.smartValue)));
    const target = opts.target || 'xlsx';
    if (target === 'xlsx') {
      out.push({ name: withExt(f.name, 'xlsx'), type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', data: await t.writeXlsx(smart(table)) });
    } else if (target === 'json') {
      out.push({ name: withExt(f.name, 'json'), type: 'application/json', data: new TextEncoder().encode(JSON.stringify(t.tableToObjects(smart(table)), null, 2) + '\n') });
    } else {
      const delim = opts.outDelim === 'tab' ? '\t' : opts.outDelim || ';';
      const csv = t.toCsv(table, delim);
      const data = opts.encoding === 'windows-1252' ? t.encodeCp1252(csv) : new TextEncoder().encode((opts.encoding === 'utf-8-bom' ? '﻿' : '') + csv);
      out.push({ name: withExt(f.name, opts.outDelim === 'tab' ? 'tsv' : 'csv'), type: 'text/csv', data, note: `${table.length} Zeilen` });
    }
    progress(i + 1, files.length);
  }
  return out;
};
