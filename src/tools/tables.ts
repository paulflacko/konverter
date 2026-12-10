// Tabellen: CSV ↔ Excel ↔ JSON, Trennzeichen und Zeichensatz (für deutsches Excel).
import Papa from 'papaparse';
import { ToolError } from './types';

export type Cell = string | number | boolean | null;
export type Table = Cell[][];

/** Erkennt UTF-8; sonst wird Windows-1252 (Excel-Standard unter Windows) angenommen. */
export function decodeText(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1252' } {
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(hasBom ? bytes.subarray(3) : bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'windows-1252' };
  }
}

// Windows-1252: Bereich 0x80–0x9F weicht von Latin-1 ab
const CP1252_EXTRA: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

/** Kodiert Text als Windows-1252; nicht darstellbare Zeichen werden zu „?“. */
export function encodeCp1252(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    out[n++] = c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : (CP1252_EXTRA[c] ?? 0x3f);
  }
  return out.subarray(0, n);
}

export function parseCsv(text: string, delimiter = ''): Table {
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { delimiter, skipEmptyLines: 'greedy' });
  if (res.errors.length && !res.data.length) throw new ToolError(`CSV konnte nicht gelesen werden: ${res.errors[0].message}`);
  return res.data;
}

export function toCsv(table: Table, delimiter: string): string {
  return Papa.unparse(
    table.map((r) => r.map((c) => (c === null || c === undefined ? '' : typeof c === 'number' && delimiter === ';' ? String(c).replace('.', ',') : String(c)))),
    { delimiter, newline: '\r\n' },
  );
}

/** Erste Zeile = Spaltennamen → Liste von Objekten */
export function tableToObjects(table: Table): Record<string, Cell>[] {
  if (!table.length) return [];
  const [head, ...rows] = table;
  const keys = head.map((h, i) => String(h ?? '').trim() || `Spalte ${i + 1}`);
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? null])));
}

/** JSON (Liste von Objekten oder Liste von Listen) → Tabelle */
export function jsonToTable(json: unknown): Table {
  if (!Array.isArray(json)) {
    // { "daten": [ ... ] } → erstes Array im Objekt nehmen
    const arr = json && typeof json === 'object' ? Object.values(json).find(Array.isArray) : undefined;
    if (!arr) throw new ToolError('Das JSON enthält keine Liste, die sich als Tabelle darstellen lässt.');
    return jsonToTable(arr);
  }
  if (!json.length) return [];
  if (json.every(Array.isArray)) return json as Table;
  const keys: string[] = [];
  for (const o of json) if (o && typeof o === 'object') for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
  const cell = (v: unknown): Cell => (v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : (v as Cell));
  return [keys, ...json.map((o) => keys.map((k) => cell((o as Record<string, unknown>)?.[k])))];
}

/** Deutsche Zahlen ("1.234,5") in CSV-Zellen als Zahl erkennen (für Excel/JSON-Ausgabe) */
export function smartValue(c: Cell): Cell {
  if (typeof c !== 'string') return c;
  const s = c.trim();
  if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^0\d/.test(s)) return Number(s);
  return c;
}

export async function readXlsx(bytes: Uint8Array): Promise<Table> {
  const { readSheet } = await import('read-excel-file/universal');
  const data = await readSheet(bytes);
  return data.map((row) => row.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : (c as Cell))));
}

export async function writeXlsx(table: Table): Promise<Uint8Array> {
  const { default: writeXlsxFile } = await import('write-excel-file/universal');
  const rows = table.map((r, i) => r.map((c) => (c === null ? null : i === 0 ? { value: String(c), fontWeight: 'bold' as const } : { value: c })));
  const ab = await writeXlsxFile(rows as never).toArrayBuffer();
  return new Uint8Array(ab);
}
