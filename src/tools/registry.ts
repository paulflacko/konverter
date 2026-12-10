import type { ToolMeta } from './types';
import { imageFormats } from './imagecore';

export const CAT_IMG = 'Bilder';
export const CAT_PDF = 'PDF';
export const CAT_TEXT = 'Text & Texterkennung';

const IMG_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,.heif,.tif,.tiff,.psd,.jxl,.svg,.ico,.tga';

export const tools: ToolMeta[] = [
  {
    id: 'bild-umwandeln',
    label: 'Bilder umwandeln & verkleinern',
    category: CAT_IMG,
    description: 'JPG, PNG, WebP, AVIF, JPEG XL, GIF, BMP, TIFF, ICO – auch iPhone-Fotos (HEIC), Photoshop (PSD) und SVG. Größe und Qualität einstellbar, GPS-Daten werden entfernt.',
    accept: IMG_ACCEPT,
    multiple: true,
    options: [
      {
        key: 'format',
        label: 'Zielformat',
        type: 'select',
        default: 'webp',
        options: Object.entries(imageFormats).map(([value, f]) => ({ value, label: f.label })),
      },
      { key: 'quality', label: 'Qualität', type: 'range', default: '0.85', min: 0.3, max: 1, step: 0.05, showIf: (o) => imageFormats[o.format as keyof typeof imageFormats]?.lossy, hint: '0,8–0,9 ist ein guter Kompromiss aus Größe und Qualität.' },
      { key: 'maxW', label: 'Max. Breite (px)', type: 'number', default: '', min: 1, placeholder: 'unverändert' },
      { key: 'maxH', label: 'Max. Höhe (px)', type: 'number', default: '', min: 1, placeholder: 'unverändert' },
      { key: 'svgWidth', label: 'Breite für SVG-Grafiken (px)', type: 'number', default: '1024', min: 16, hint: 'Nur für SVG-Dateien: In welcher Auflösung soll die Vektorgrafik gerendert werden?' },
    ],
    load: () => import('./run-image').then((m) => m.run),
  },
  {
    id: 'bild-bearbeiten',
    label: 'Bilder drehen, spiegeln, zuschneiden',
    category: CAT_IMG,
    description: 'Drehen in 90°-Schritten, spiegeln und mittig auf ein Seitenverhältnis zuschneiden (z. B. 1:1 für Profilbilder, 16:9). Mehrere Bilder auf einmal.',
    accept: IMG_ACCEPT,
    multiple: true,
    options: [
      {
        key: 'rotate',
        label: 'Drehen',
        type: 'select',
        default: '0',
        options: [
          { value: '0', label: 'nicht drehen' },
          { value: '90', label: '90° im Uhrzeigersinn' },
          { value: '180', label: '180°' },
          { value: '270', label: '90° gegen den Uhrzeigersinn' },
        ],
      },
      {
        key: 'flip',
        label: 'Spiegeln',
        type: 'select',
        default: 'none',
        options: [
          { value: 'none', label: 'nicht spiegeln' },
          { value: 'h', label: 'horizontal (links ↔ rechts)' },
          { value: 'v', label: 'vertikal (oben ↔ unten)' },
          { value: 'hv', label: 'beides' },
        ],
      },
      {
        key: 'crop',
        label: 'Zuschneiden (mittig)',
        type: 'select',
        default: 'none',
        options: [
          { value: 'none', label: 'nicht zuschneiden' },
          { value: '1:1', label: '1:1 quadratisch (Profilbild)' },
          { value: '4:3', label: '4:3' },
          { value: '3:2', label: '3:2 (Foto)' },
          { value: '16:9', label: '16:9 (Breitbild)' },
          { value: '3:4', label: '3:4 hoch' },
          { value: '2:3', label: '2:3 hoch' },
          { value: '9:16', label: '9:16 hoch (Story)' },
          { value: 'a4', label: 'DIN A4 hoch' },
        ],
        hint: 'Seitenverhältnis gilt vor dem Drehen.',
      },
      { key: 'maxW', label: 'Max. Breite (px)', type: 'number', default: '', min: 1, placeholder: 'unverändert' },
    ],
    load: () => import('./run-image').then((m) => m.runEdit),
  },
  {
    id: 'favicon',
    label: 'Favicon-Generator',
    category: CAT_IMG,
    description: 'Aus einem Logo alle Symbole für eine Webseite erzeugen: favicon.ico (16/32/48 px), PNGs, Apple-Touch-Icon und App-Icons – plus HTML-Code zum Einbinden.',
    accept: IMG_ACCEPT,
    multiple: false,
    options: [
      {
        key: 'background',
        label: 'Hintergrund',
        type: 'select',
        default: 'transparent',
        options: [
          { value: 'transparent', label: 'transparent' },
          { value: '#ffffff', label: 'weiß' },
          { value: '#000000', label: 'schwarz' },
        ],
        hint: 'Nicht quadratische Bilder werden mittig quadratisch zugeschnitten.',
      },
    ],
    load: () => import('./run-image').then((m) => m.runFavicon),
  },
  {
    id: 'bilder-zu-pdf',
    label: 'Bilder → PDF',
    category: CAT_PDF,
    description: 'Mehrere Bilder (z. B. Fotos von Belegen) zu einem PDF zusammenfassen – ein Bild pro Seite.',
    accept: IMG_ACCEPT,
    multiple: true,
    ordered: true,
    options: [
      {
        key: 'page',
        label: 'Seitengröße',
        type: 'select',
        default: 'a4',
        options: [
          { value: 'a4', label: 'A4 hoch' },
          { value: 'a4-landscape', label: 'A4 quer' },
          { value: 'image', label: 'wie das Bild' },
        ],
      },
      { key: 'margin', label: 'Rand (mm)', type: 'number', default: '10', min: 0, max: 50, showIf: (o) => o.page !== 'image' },
      { key: 'maxW', label: 'Bilder verkleinern auf max. Breite (px)', type: 'number', default: '2000', min: 100, placeholder: 'unverändert', hint: 'Hält das PDF klein. Leer lassen für Originalgröße.' },
    ],
    load: () => import('./run-pdf').then((m) => m.runImagesToPdf),
  },
  {
    id: 'pdf-zusammenfuegen',
    label: 'PDFs zusammenfügen',
    category: CAT_PDF,
    description: 'Mehrere PDF-Dateien in der gewählten Reihenfolge zu einer Datei verbinden.',
    accept: 'application/pdf,.pdf',
    multiple: true,
    ordered: true,
    minFiles: 2,
    options: [{ key: 'name', label: 'Dateiname', type: 'text', default: 'zusammengefuegt.pdf' }],
    load: () => import('./run-pdf').then((m) => m.runMerge),
  },
  {
    id: 'pdf-seiten',
    label: 'PDF-Seiten drehen, löschen, extrahieren',
    category: CAT_PDF,
    description: 'Einzelne Seiten oder Seitenbereiche (z. B. „1-3, 5, 8-“) bearbeiten.',
    accept: 'application/pdf,.pdf',
    multiple: true,
    options: [
      {
        key: 'action',
        label: 'Aktion',
        type: 'select',
        default: 'extract',
        options: [
          { value: 'extract', label: 'Seiten extrahieren (nur diese behalten)' },
          { value: 'delete', label: 'Seiten löschen' },
          { value: 'rotate', label: 'Seiten drehen' },
        ],
      },
      { key: 'pages', label: 'Seiten', type: 'text', default: '', placeholder: 'z. B. 1-3, 5, 8- (leer = alle)' },
      {
        key: 'angle',
        label: 'Drehung',
        type: 'select',
        default: '90',
        options: [
          { value: '90', label: '90° im Uhrzeigersinn' },
          { value: '180', label: '180°' },
          { value: '270', label: '90° gegen den Uhrzeigersinn' },
        ],
        showIf: (o) => o.action === 'rotate',
      },
    ],
    load: () => import('./run-pdf').then((m) => m.runPages),
  },
  {
    id: 'pdf-zu-bild',
    label: 'PDF → Bilder',
    category: CAT_PDF,
    description: 'Jede PDF-Seite als PNG oder JPG speichern – z. B. für Präsentationen, Messenger oder Webseiten.',
    accept: 'application/pdf,.pdf',
    multiple: true,
    options: [
      {
        key: 'format',
        label: 'Bildformat',
        type: 'select',
        default: 'png',
        options: [
          { value: 'png', label: 'PNG (scharf, größer)' },
          { value: 'jpeg', label: 'JPG (kleiner)' },
        ],
      },
      {
        key: 'dpi',
        label: 'Auflösung',
        type: 'select',
        default: '150',
        options: [
          { value: '72', label: '72 dpi (Bildschirm)' },
          { value: '150', label: '150 dpi (gut lesbar)' },
          { value: '300', label: '300 dpi (Druck)' },
        ],
      },
      { key: 'pages', label: 'Seiten', type: 'text', default: '', placeholder: 'z. B. 1-3, 5 (leer = alle)' },
    ],
    load: () => import('./run-pdf2').then((m) => m.runPdfToImages),
  },
  {
    id: 'pdf-teilen',
    label: 'PDF teilen',
    category: CAT_PDF,
    description: 'Ein PDF in einzelne Seiten oder in Abschnitte zerlegen (z. B. „1-3; 4-6; 7-“).',
    accept: 'application/pdf,.pdf',
    multiple: true,
    options: [{ key: 'groups', label: 'Abschnitte', type: 'text', default: '', placeholder: 'leer = jede Seite einzeln', hint: 'Abschnitte mit Semikolon trennen, z. B. 1-3; 4-6; 7-' }],
    load: () => import('./run-pdf2').then((m) => m.runSplit),
  },
  {
    id: 'pdf-stempeln',
    label: 'Seitenzahlen & Wasserzeichen',
    category: CAT_PDF,
    description: 'Seitenzahlen einfügen (z. B. „Seite 3 von 12“) und/oder ein diagonales Wasserzeichen wie „ENTWURF“ oder „KOPIE“.',
    accept: 'application/pdf,.pdf',
    multiple: true,
    options: [
      {
        key: 'numbers',
        label: 'Seitenzahlen',
        type: 'select',
        default: 'Seite n von N',
        options: [
          { value: 'none', label: 'keine' },
          { value: 'n', label: '3' },
          { value: 'n/N', label: '3 / 12' },
          { value: 'Seite n von N', label: 'Seite 3 von 12' },
        ],
      },
      {
        key: 'position',
        label: 'Position',
        type: 'select',
        default: 'bottom-center',
        options: [
          { value: 'bottom-center', label: 'unten mittig' },
          { value: 'bottom-right', label: 'unten rechts' },
          { value: 'top-right', label: 'oben rechts' },
        ],
        showIf: (o) => o.numbers !== 'none',
      },
      { key: 'start', label: 'Beginnen mit', type: 'number', default: '1', min: 0, showIf: (o) => o.numbers !== 'none' },
      {
        key: 'skipFirst',
        label: 'Deckblatt',
        type: 'select',
        default: 'no',
        options: [
          { value: 'no', label: 'erste Seite mitzählen' },
          { value: 'yes', label: 'erste Seite ohne Nummer (Deckblatt)' },
        ],
        showIf: (o) => o.numbers !== 'none',
      },
      { key: 'watermark', label: 'Wasserzeichen (optional)', type: 'text', default: '', placeholder: 'z. B. ENTWURF' },
      { key: 'opacity', label: 'Deckkraft Wasserzeichen', type: 'range', default: '0.25', min: 0.05, max: 0.8, step: 0.05, showIf: (o) => Boolean(o.watermark?.trim()) },
    ],
    load: () => import('./run-pdf2').then((m) => m.runStamp),
  },
  {
    id: 'pdf-zu-text',
    label: 'PDF → Text',
    category: CAT_TEXT,
    description: 'Den Text aus PDFs als .txt-Datei herausziehen – schnell, für PDFs mit echtem Text (nicht für Scans).',
    accept: 'application/pdf,.pdf',
    multiple: true,
    options: [
      {
        key: 'markers',
        label: 'Seitenmarkierungen',
        type: 'select',
        default: 'yes',
        options: [
          { value: 'yes', label: '„--- Seite 3 ---“ einfügen' },
          { value: 'no', label: 'nur Text' },
        ],
      },
    ],
    load: () => import('./run-pdf2').then((m) => m.runPdfToText),
  },
  {
    id: 'ocr',
    label: 'Texterkennung (OCR)',
    category: CAT_TEXT,
    description: 'Text aus Fotos, Screenshots und gescannten PDFs erkennen – z. B. Typenschilder, Rechnungen, Briefe. Ergebnis als .txt.',
    accept: 'image/*,.pdf,application/pdf,.heic,.heif,.tif,.tiff',
    multiple: true,
    options: [
      {
        key: 'lang',
        label: 'Sprache',
        type: 'select',
        default: 'deu',
        options: [
          { value: 'deu', label: 'Deutsch' },
          { value: 'eng', label: 'Englisch' },
          { value: 'deu+eng', label: 'Deutsch + Englisch' },
        ],
        hint: 'Beim ersten Mal werden ca. 5–8 MB Erkennungsdaten geladen, danach geht es offline.',
      },
    ],
    load: () => import('./run-pdf2').then((m) => m.runOcr),
  },
];

export function findTool(id: string): ToolMeta | undefined {
  return tools.find((t) => t.id === id);
}
