// Kopiert die OCR-Dateien (Tesseract) nach public/ocr, damit sie von der eigenen Seite
// geladen werden – kein CDN, keine Anfragen an Dritte.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const out = 'public/ocr';
mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });

cpSync('node_modules/tesseract.js/dist/worker.min.js', join(out, 'worker.min.js'));
const core = 'node_modules/tesseract.js-core';
for (const f of readdirSync(core)) if (/^tesseract-core.*lstm\.wasm\.js$/.test(f)) cpSync(join(core, f), join(out, 'core', f));
for (const lang of ['deu', 'eng']) {
  cpSync(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, join(out, 'lang', `${lang}.traineddata.gz`));
}
console.log('OCR-Dateien nach public/ocr kopiert');
