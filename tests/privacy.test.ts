import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { anonymize, ibanValid, luhn, describeExif, stripPdfMetadata } from '../src/tools/privacy';
import { decodeText, encodeCp1252, parseCsv, toCsv, tableToObjects, jsonToTable, smartValue, readXlsx, writeXlsx } from '../src/tools/tables';

const ALL = ['email', 'iban', 'card', 'phone', 'ip', 'date', 'plate', 'url'] as const;

describe('Text anonymisieren', () => {
  it('ersetzt typische Daten und nummeriert gleiche Werte gleich', () => {
    const t =
      'Hallo, ich bin max.muster@example.com, Tel. 06031 123456 oder +49 170 1234567. ' +
      'IBAN DE89 3704 0044 0532 0130 00, Karte 4111 1111 1111 1111. ' +
      'Server 192.168.1.20, Termin am 24.12.2026, Auto FB-AB 123. Nochmal: max.muster@example.com ' +
      'Infos: https://example.com/x?y=1';
    const r = anonymize(t, [...ALL]);
    expect(r.text).not.toMatch(/example\.com|123456|1234567|DE89|4111|192\.168|24\.12|FB-AB/);
    expect(r.text.match(/\[E-MAIL 1\]/g)?.length).toBe(2);
    expect(r.text).toContain('[IBAN 1]');
    expect(r.text).toContain('[KARTE 1]');
    expect(r.text).toContain('[IP 1]');
    expect(r.text).toContain('[DATUM 1]');
    expect(r.text).toContain('[KENNZEICHEN 1]');
    expect(r.text).toContain('[LINK 1]');
    expect(r.counts.phone).toBe(2);
  });
  it('lässt ungültige IBANs/Kartennummern und normale Zahlen stehen', () => {
    const r = anonymize('Rechnung 2026-004, Betrag 1.234,56 €, IBAN DE00 1234 5678 9012 3456 78, Bestellnr. 1234567890123', ['iban', 'card']);
    expect(r.text).toContain('DE00 1234');
    expect(r.text).toContain('1234567890123');
    expect(r.text).toContain('1.234,56');
  });
  it('ohne Nummerierung und nur ausgewählte Arten', () => {
    expect(anonymize('a@b.de und 06031 123456', ['email'], false).text).toBe('[E-MAIL] und 06031 123456');
  });
  it('Prüfsummen', () => {
    expect(ibanValid('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(luhn('4111 1111 1111 1111')).toBe(true);
    expect(luhn('4111 1111 1111 1112')).toBe(false);
  });
});

describe('Metadaten', () => {
  it('beschreibt EXIF lesbar', () => {
    const lines = describeExif({ latitude: 50.33333, longitude: 8.75, Make: 'Apple', Model: 'iPhone 15', Software: '18.1' });
    expect(lines[0]).toBe('GPS-Position 50.33333, 8.75000');
    expect(lines).toContain('Kamera: Apple iPhone 15');
    expect(describeExif(null)).toEqual([]);
  });
  it('entfernt PDF-Metadaten', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.setTitle('Geheimes Angebot');
    doc.setAuthor('Max Muster');
    doc.setProducer('Word 2026');
    const { found, bytes } = await stripPdfMetadata(await doc.save());
    expect(found).toContain('Autor: Max Muster');
    expect(found).toContain('Titel: Geheimes Angebot');
    const clean = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(clean.getAuthor()).toBeUndefined();
    expect(clean.getTitle()).toBeUndefined();
    expect(clean.getProducer()).toBeUndefined();
    expect(clean.getPageCount()).toBe(1);
  });
});

describe('Tabellen', () => {
  it('Zeichensatz: erkennt UTF-8 und Windows-1252', () => {
    expect(decodeText(new TextEncoder().encode('Größe;Maß')).encoding).toBe('utf-8');
    const cp = encodeCp1252('Größe;Maß;€');
    expect([...cp]).toEqual([0x47, 0x72, 0xf6, 0xdf, 0x65, 0x3b, 0x4d, 0x61, 0xdf, 0x3b, 0x80]);
    expect(decodeText(cp)).toEqual({ text: 'Größe;Maß;€', encoding: 'windows-1252' });
  });
  it('CSV lesen und schreiben (Semikolon, deutsche Zahlen)', () => {
    const t = parseCsv('Name;Preis\r\n"Kabel; NYM";12,50\r\nDose;0,99\r\n');
    expect(t).toEqual([
      ['Name', 'Preis'],
      ['Kabel; NYM', '12,50'],
      ['Dose', '0,99'],
    ]);
    expect(toCsv([['a', 'b'], [1.5, 'x;y']], ';')).toBe('a;b\r\n1,5;"x;y"');
    expect(smartValue('1.234,5')).toBe(1234.5);
    expect(smartValue('0049')).toBe('0049');
    expect(smartValue('42')).toBe(42);
  });
  it('JSON ↔ Tabelle', () => {
    const t = jsonToTable([{ a: 1, b: 'x' }, { a: 2, c: true }]);
    expect(t).toEqual([
      ['a', 'b', 'c'],
      [1, 'x', null],
      [2, null, true],
    ]);
    expect(tableToObjects(t)[1]).toEqual({ a: 2, b: null, c: true });
    expect(jsonToTable({ daten: [[1, 2]] })).toEqual([[1, 2]]);
    expect(() => jsonToTable({ a: 1 })).toThrow();
  });
  it('Excel schreiben und wieder lesen', async () => {
    const xlsx = await writeXlsx([
      ['Artikel', 'Menge', 'Preis'],
      ['NYM-J 3x2,5', 100, 0.89],
      ['Wago 221', 50, 0.35],
    ]);
    expect([...xlsx.slice(0, 2)]).toEqual([0x50, 0x4b]); // ZIP
    const back = await readXlsx(xlsx);
    expect(back).toEqual([
      ['Artikel', 'Menge', 'Preis'],
      ['NYM-J 3x2,5', 100, 0.89],
      ['Wago 221', 50, 0.35],
    ]);
  });
});
