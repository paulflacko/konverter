// Datenschutz: Texte anonymisieren, Metadaten beschreiben und aus PDFs entfernen.
// Reine Funktionen (ohne DOM) → in Node testbar.

export type PiiKind = 'email' | 'iban' | 'card' | 'phone' | 'ip' | 'date' | 'plate' | 'url';

export const PII_LABELS: Record<PiiKind, string> = {
  email: 'E-MAIL',
  iban: 'IBAN',
  card: 'KARTE',
  phone: 'TELEFON',
  ip: 'IP',
  date: 'DATUM',
  plate: 'KENNZEICHEN',
  url: 'LINK',
};

/** IBAN-Prüfsumme (ISO 13616) */
export function ibanValid(raw: string): boolean {
  const s = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  let rem = 0;
  for (const ch of s.slice(4) + s.slice(0, 4)) {
    const d = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const c of d) rem = (rem * 10 + Number(c)) % 97;
  }
  return rem === 1;
}

/** Luhn-Prüfung für Kartennummern */
export function luhn(digits: string): boolean {
  const d = digits.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

// Reihenfolge ist wichtig: Spezielles (IBAN, Karte, URL, E-Mail) vor Allgemeinem (Telefon, Datum).
const PATTERNS: [PiiKind, RegExp, ((m: string) => boolean)?][] = [
  ['url', /\bhttps?:\/\/[^\s<>"')]+/gi],
  ['email', /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ['iban', /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g, ibanValid],
  ['card', /\b(?:\d[ -]?){12,18}\d\b/g, luhn],
  ['ip', /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g],
  ['date', /\b(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:19|20)?\d{2}\b/g],
  ['phone', /(?:\+|\b00)\d{1,3}[ /-]?\(?0?\d{1,5}\)?[ /-]?\d{2,}(?:[ -]?\d{2,})*\b|\b0\d{2,5}[ /-]?\d{3,}(?:[ -]?\d{2,})*\b/g],
  ['plate', /\b[A-ZÄÖÜ]{1,3}[- ][A-Z]{1,2}[ -]?[1-9]\d{0,3}[EH]?\b/g],
];

export interface AnonymizeResult {
  text: string;
  counts: Partial<Record<PiiKind, number>>;
}

/**
 * Ersetzt personenbezogene Daten durch Platzhalter.
 * numbered = true: gleiche Werte bekommen dieselbe Nummer ([E-MAIL 1], [E-MAIL 2] …) – hilfreich, damit der Text verständlich bleibt.
 */
export function anonymize(text: string, kinds: PiiKind[], numbered = true): AnonymizeResult {
  const counts: Partial<Record<PiiKind, number>> = {};
  const ids = new Map<string, string>();
  let out = text;
  for (const [kind, re, check] of PATTERNS) {
    if (!kinds.includes(kind)) continue;
    out = out.replace(re, (m) => {
      if (/^\[[A-ZÄÖÜ-]+(?: \d+)?\]$/.test(m)) return m;
      if (check && !check(m)) return m;
      const key = `${kind}:${m.replace(/\s+/g, '').toLowerCase()}`;
      if (!ids.has(key)) {
        counts[kind] = (counts[kind] ?? 0) + 1;
        ids.set(key, numbered ? `[${PII_LABELS[kind]} ${counts[kind]}]` : `[${PII_LABELS[kind]}]`);
      }
      return ids.get(key)!;
    });
  }
  return { text: out, counts };
}

/** Lesbare Zusammenfassung der von exifr gelesenen Metadaten */
export function describeExif(m: Record<string, unknown> | null | undefined): string[] {
  if (!m) return [];
  const out: string[] = [];
  const lat = m.latitude as number | undefined;
  const lon = m.longitude as number | undefined;
  if (typeof lat === 'number' && typeof lon === 'number') out.push(`GPS-Position ${lat.toFixed(5)}, ${lon.toFixed(5)}`);
  const cam = [m.Make, m.Model].filter(Boolean).join(' ');
  if (cam) out.push(`Kamera: ${cam}`);
  const date = (m.DateTimeOriginal ?? m.CreateDate) as Date | string | undefined;
  if (date) out.push(`Aufnahmezeit: ${date instanceof Date ? date.toLocaleString('de-DE') : String(date)}`);
  if (m.Software) out.push(`Software: ${m.Software}`);
  if (m.Artist || m.Copyright) out.push(`Urheber: ${[m.Artist, m.Copyright].filter(Boolean).join(' / ')}`);
  if (m.LensModel) out.push(`Objektiv: ${m.LensModel}`);
  if (m.SerialNumber || m.BodySerialNumber) out.push('Seriennummer der Kamera');
  if (m.ImageDescription || m.XPComment || m.UserComment) out.push('Beschreibung/Kommentar');
  return out;
}

export interface PdfMetaReport {
  found: string[];
  bytes: Uint8Array;
}

/** Entfernt Info-Wörterbuch (Titel, Autor, Software …) und XMP-Metadaten aus einem PDF. */
export async function stripPdfMetadata(input: Uint8Array): Promise<PdfMetaReport> {
  const { PDFDocument, PDFName } = await import('pdf-lib');
  const doc = await PDFDocument.load(input, { updateMetadata: false });
  const found: string[] = [];
  const fields: [string, string | undefined][] = [
    ['Titel', doc.getTitle()],
    ['Autor', doc.getAuthor()],
    ['Betreff', doc.getSubject()],
    ['Stichwörter', doc.getKeywords()],
    ['Erstellt mit', doc.getCreator()],
    ['PDF-Erzeuger', doc.getProducer()],
  ];
  for (const [label, value] of fields) if (value) found.push(`${label}: ${value}`);
  const created = doc.getCreationDate();
  if (created) found.push(`Erstellt am: ${created.toLocaleString('de-DE')}`);
  // Info-Wörterbuch leeren
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const info = doc.context.lookup(infoRef);
    if (info && 'keys' in (info as object)) {
      const dict = info as unknown as { keys(): unknown[]; delete(k: unknown): void };
      for (const k of dict.keys()) dict.delete(k);
    }
  }
  // XMP-Metadaten im Katalog entfernen
  if (doc.catalog.get(PDFName.of('Metadata'))) {
    found.push('XMP-Metadaten');
    doc.catalog.delete(PDFName.of('Metadata'));
  }
  const bytes = await doc.save({ updateFieldAppearances: false });
  return { found, bytes };
}
