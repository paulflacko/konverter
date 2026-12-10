import type { ToolMeta } from './types';
import { imageFormats } from './imagecore';

export const CAT_IMG = 'Bilder';
export const CAT_PDF = 'PDF';

const IMG_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif';

export const tools: ToolMeta[] = [
  {
    id: 'bild-umwandeln',
    label: 'Bilder umwandeln & verkleinern',
    category: CAT_IMG,
    description: 'JPG, PNG und WebP ineinander umwandeln, Größe ändern, Qualität einstellen. Metadaten wie GPS-Position werden entfernt.',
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
      { key: 'quality', label: 'Qualität', type: 'range', default: '0.85', min: 0.3, max: 1, step: 0.05, showIf: (o) => o.format !== 'png', hint: '0,8–0,9 ist ein guter Kompromiss aus Größe und Qualität.' },
      { key: 'maxW', label: 'Max. Breite (px)', type: 'number', default: '', min: 1, placeholder: 'unverändert' },
      { key: 'maxH', label: 'Max. Höhe (px)', type: 'number', default: '', min: 1, placeholder: 'unverändert' },
    ],
    load: () => import('./run-image').then((m) => m.run),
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
];

export function findTool(id: string): ToolMeta | undefined {
  return tools.find((t) => t.id === id);
}
