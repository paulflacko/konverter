// Werkzeug-Architektur: Jedes Werkzeug beschreibt seine Eingaben und Optionen als Daten.
// Die eigentliche Verarbeitung (`run`) wird erst geladen, wenn das Werkzeug geöffnet wird –
// so bleibt die Startseite klein, auch wenn später große Bibliotheken (ffmpeg, Pandoc …) dazukommen.

export type OptionDef =
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[]; default: string; showIf?: (o: Opts) => boolean; hint?: string }
  | { key: string; label: string; type: 'number'; default: string; min?: number; max?: number; step?: number; placeholder?: string; showIf?: (o: Opts) => boolean; hint?: string }
  | { key: string; label: string; type: 'text'; default: string; placeholder?: string; showIf?: (o: Opts) => boolean; hint?: string }
  | { key: string; label: string; type: 'range'; default: string; min: number; max: number; step: number; showIf?: (o: Opts) => boolean; hint?: string };

export type Opts = Record<string, string>;

export interface InFile {
  name: string;
  type: string;
  bytes: Uint8Array;
  /** Original-File (für Browser-APIs wie createImageBitmap) */
  file?: Blob;
}

export interface OutFile {
  name: string;
  type: string;
  data: Blob | Uint8Array;
  /** Hinweis, der unter dem Dateinamen angezeigt wird (z. B. entfernte Metadaten) */
  note?: string;
}

export type RunFn = (files: InFile[], opts: Opts, progress: (done: number, total: number) => void) => Promise<OutFile[]>;

export interface ToolMeta {
  id: string;
  label: string;
  category: string;
  description: string;
  /** für <input accept> */
  accept: string;
  multiple: boolean;
  /** Reihenfolge der Dateien ist wichtig (z. B. PDF zusammenfügen) */
  ordered?: boolean;
  minFiles?: number;
  options: OptionDef[];
  /** lädt die Verarbeitung erst bei Bedarf */
  load: () => Promise<RunFn>;
  /** Eigene Oberfläche statt Datei → Einstellungen → Umwandeln (z. B. Schwärzen) */
  custom?: () => Promise<(root: HTMLElement) => void>;
}

export class ToolError extends Error {}

/** Ersetzt die Endung eines Dateinamens. */
export function withExt(name: string, ext: string): string {
  const base = name.replace(/\.[^./\\]+$/, '');
  return `${base || 'datei'}.${ext}`;
}
