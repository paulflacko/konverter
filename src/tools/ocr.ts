// Texterkennung (OCR) mit Tesseract. Worker, Kern und Sprachdaten liegen auf der
// eigenen Seite (public/ocr) – es wird nichts an Dritte gesendet.
import type { Worker } from 'tesseract.js';
import { ToolError } from './types';

let worker: Promise<Worker> | null = null;
let workerLangs = '';

export async function getOcr(langs: string, onProgress?: (p: number) => void): Promise<Worker> {
  if (worker && workerLangs === langs) return worker;
  if (worker) await (await worker).terminate();
  workerLangs = langs;
  worker = (async () => {
    const { createWorker, OEM } = await import('tesseract.js');
    const base = new URL('ocr/', document.baseURI).href;
    try {
      return await createWorker(langs.split('+'), OEM.LSTM_ONLY, {
        workerPath: base + 'worker.min.js',
        corePath: base + 'core',
        langPath: base + 'lang',
        gzip: true,
        logger: (m) => {
          if (m.status === 'recognizing text' && onProgress) onProgress(m.progress);
        },
      });
    } catch {
      worker = null;
      throw new ToolError('Die Texterkennung konnte nicht geladen werden (beim ersten Mal ist eine Internetverbindung nötig).');
    }
  })();
  return worker;
}

export async function recognize(image: HTMLCanvasElement | Blob, langs: string): Promise<string> {
  const w = await getOcr(langs);
  const { data } = await w.recognize(image);
  return data.text.trim();
}
