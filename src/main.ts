import './base.css';
import './app.css';
import { tools, findTool } from './tools/registry';
import { ToolError, type InFile, type OptionDef, type Opts, type OutFile, type ToolMeta } from './tools/types';
import { formatBytes } from './tools/imagecore';

const app = document.getElementById('app')!;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = String(v);
    else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role' || k === 'for') el.setAttribute(k, String(v));
    else (el as unknown as Record<string, unknown>)[k] = v;
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

function download(name: string, data: Blob | Uint8Array, type: string) {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const sizeOf = (d: Blob | Uint8Array) => (d instanceof Blob ? d.size : d.byteLength);

// ---------- Startseite ----------
function renderHome() {
  document.title = 'Konverter – Dateien umwandeln im Browser';
  const cats = [...new Set(tools.map((t) => t.category))];
  app.replaceChildren(
    h('div', { class: 'card intro' }, h('strong', {}, '🔒 Deine Dateien bleiben auf deinem Gerät.'), ' Alles wird direkt im Browser verarbeitet – nichts wird hochgeladen.'),
    ...cats.map((c) =>
      h(
        'section',
        { class: 'sec' },
        h('h2', {}, c),
        h(
          'div',
          { class: 'tools' },
          ...tools
            .filter((t) => t.category === c)
            .map((t) => h('a', { class: 'tool', href: `#/${t.id}` }, h('div', { class: 'tool-title' }, t.label), h('div', { class: 'tool-sub' }, t.description))),
        ),
      ),
    ),
    h(
      'p',
      { class: 'hint center' },
      'Demnächst: Audio, Video, Office-Dokumente, Archive. ',
      h('a', { href: 'https://github.com/paulflacko/konverter/blob/main/ROADMAP.md' }, 'Zur Roadmap'),
    ),
  );
}

// ---------- Werkzeug ----------
function optionField(o: OptionDef, opts: Opts, onChange: () => void): HTMLElement {
  const id = `opt-${o.key}`;
  let input: HTMLElement;
  let valueLabel: HTMLElement | null = null;
  if (o.type === 'select') {
    const s = h('select', { id });
    for (const x of o.options) s.append(new Option(x.label, x.value));
    s.value = opts[o.key];
    s.addEventListener('change', () => {
      opts[o.key] = s.value;
      onChange();
    });
    input = s;
  } else if (o.type === 'range') {
    const r = h('input', { id, type: 'range', min: o.min, max: o.max, step: o.step, value: opts[o.key], style: 'width:100%' });
    valueLabel = h('span', {}, Number(opts[o.key]).toLocaleString('de-DE'));
    r.addEventListener('input', () => {
      opts[o.key] = r.value;
      valueLabel!.textContent = Number(r.value).toLocaleString('de-DE');
    });
    input = r;
  } else {
    const i = h('input', {
      id,
      type: o.type === 'number' ? 'number' : 'text',
      value: opts[o.key],
      placeholder: 'placeholder' in o ? (o.placeholder ?? '') : '',
      ...(o.type === 'number' ? { min: o.min ?? '', max: o.max ?? '', inputMode: 'numeric' } : {}),
    });
    i.addEventListener('input', () => {
      opts[o.key] = i.value;
    });
    input = i;
  }
  return h('div', { class: 'opt' }, h('label', { for: id }, o.label, valueLabel ? ': ' : '', valueLabel), input, o.hint ? h('p', { class: 'hint' }, o.hint) : null);
}

function renderTool(tool: ToolMeta) {
  document.title = `${tool.label} – Konverter`;
  if (tool.custom) {
    const root = h('div', {});
    app.replaceChildren(h('a', { href: '#/', class: 'back' }, '← Alle Werkzeuge'), root);
    tool
      .custom()
      .then((mount) => mount(root))
      .catch(() => root.replaceChildren(h('p', { class: 'error' }, 'Das Werkzeug konnte nicht geladen werden. Bitte Seite neu laden.')));
    return;
  }
  const files: File[] = [];
  const opts: Opts = Object.fromEntries(tool.options.map((o) => [o.key, o.default]));
  let results: OutFile[] = [];

  const fileInput = h('input', { type: 'file', accept: tool.accept, multiple: tool.multiple, class: 'sr-only', id: 'file' });
  const drop = h(
    'label',
    { class: 'drop', for: 'file' },
    h('div', { class: 'drop-icon' }, '⬆'),
    h('div', {}, h('strong', {}, tool.multiple ? 'Dateien hierher ziehen' : 'Datei hierher ziehen'), ' oder tippen zum Auswählen'),
    fileInput,
  );
  const list = h('ul', { class: 'files' });
  const optsBox = h('div', { class: 'opts' });
  const runBtn = h('button', { class: 'primary', type: 'button' }, 'Umwandeln');
  const progress = h('progress', { max: 1, value: 0, hidden: true });
  const msg = h('div', { role: 'status', 'aria-live': 'polite' });
  const out = h('div', { class: 'results' });

  const addFiles = (fl: FileList | File[]) => {
    const arr = [...fl];
    if (!tool.multiple) files.length = 0;
    files.push(...(tool.multiple ? arr : arr.slice(0, 1)));
    drawFiles();
  };

  const drawFiles = () => {
    list.replaceChildren(
      ...files.map((f, i) => {
        const btn = (label: string, title: string, fn: () => void, disabled = false) => {
          const b = h('button', { type: 'button', class: 'mini', title, 'aria-label': title, disabled }, label);
          b.addEventListener('click', () => {
            fn();
            drawFiles();
          });
          return b;
        };
        return h(
          'li',
          {},
          h('span', { class: 'fname' }, tool.ordered ? `${i + 1}. ` : '', f.name),
          h('span', { class: 'fsize' }, formatBytes(f.size)),
          tool.ordered ? btn('↑', 'Nach oben', () => files.splice(i - 1, 0, ...files.splice(i, 1)), i === 0) : null,
          tool.ordered ? btn('↓', 'Nach unten', () => files.splice(i + 1, 0, ...files.splice(i, 1)), i === files.length - 1) : null,
          btn('✕', 'Entfernen', () => files.splice(i, 1)),
        );
      }),
    );
    const min = tool.minFiles ?? 1;
    runBtn.disabled = files.length < min;
    runBtn.textContent = files.length > 1 ? `${files.length} Dateien umwandeln` : 'Umwandeln';
    msg.textContent = files.length && files.length < min ? `Bitte mindestens ${min} Dateien auswählen.` : '';
    msg.className = 'hint';
  };

  const drawOpts = () => optsBox.replaceChildren(...tool.options.filter((o) => !o.showIf || o.showIf(opts)).map((o) => optionField(o, opts, drawOpts)));

  const drawResults = () => {
    out.replaceChildren();
    if (!results.length) return;
    const items = results.map((r) => {
      const b = h('button', { type: 'button', class: 'primary mini-dl' }, 'Herunterladen');
      b.addEventListener('click', () => download(r.name, r.data, r.type));
      return h('li', {}, h('span', { class: 'fname' }, r.name, r.note ? h('small', { class: 'note' }, r.note) : ''), h('span', { class: 'fsize' }, formatBytes(sizeOf(r.data))), b);
    });
    const parts: HTMLElement[] = [h('h2', {}, 'Ergebnis'), h('ul', { class: 'files' }, ...items)];
    if (results.length > 1) {
      const zip = h('button', { type: 'button' }, 'Alle als ZIP herunterladen');
      zip.addEventListener('click', async () => {
        const { zipSync } = await import('fflate');
        const entries: Record<string, Uint8Array> = {};
        for (const r of results) {
          let name = r.name;
          for (let n = 2; entries[name]; n++) name = r.name.replace(/(\.[^.]+)?$/, `-${n}$1`);
          entries[name] = r.data instanceof Blob ? new Uint8Array(await r.data.arrayBuffer()) : r.data;
        }
        download('konvertiert.zip', zipSync(entries, { level: 0 }), 'application/zip');
      });
      parts.push(h('div', { class: 'actions' }, zip));
    }
    out.append(...parts);
  };

  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true;
    msg.textContent = 'Wird verarbeitet …';
    msg.className = 'hint';
    progress.hidden = false;
    progress.value = 0;
    results = [];
    drawResults();
    try {
      const run = await tool.load();
      const inputs: InFile[] = await Promise.all(files.map(async (f) => ({ name: f.name, type: f.type, file: f, bytes: new Uint8Array(await f.arrayBuffer()) })));
      results = await run(inputs, { ...opts }, (done, total) => {
        progress.max = total;
        progress.value = done;
      });
      const before = files.reduce((s, f) => s + f.size, 0);
      const after = results.reduce((s, r) => s + sizeOf(r.data), 0);
      msg.textContent = `Fertig: ${formatBytes(before)} → ${formatBytes(after)}`;
      if (results.length === 1) download(results[0].name, results[0].data, results[0].type);
    } catch (e) {
      msg.className = 'error';
      msg.textContent = e instanceof ToolError ? e.message : `Unerwarteter Fehler: ${e instanceof Error ? e.message : String(e)}`;
      console.error(e);
    } finally {
      progress.hidden = true;
      runBtn.disabled = files.length < (tool.minFiles ?? 1);
      drawResults();
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files) addFiles(fileInput.files);
    fileInput.value = '';
  });
  for (const ev of ['dragenter', 'dragover'] as const)
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add('over');
    });
  for (const ev of ['dragleave', 'drop'] as const) drop.addEventListener(ev, () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files) addFiles(e.dataTransfer.files);
  });

  drawFiles();
  drawOpts();
  app.replaceChildren(
    h('a', { href: '#/', class: 'back' }, '← Alle Werkzeuge'),
    h(
      'div',
      { class: 'grid2' },
      h('div', { class: 'card' }, h('h2', {}, tool.label), h('p', { class: 'hint' }, tool.description), drop, list),
      h('div', { class: 'card' }, h('h2', {}, 'Einstellungen'), optsBox, h('div', { class: 'actions' }, runBtn), progress, msg, out),
    ),
  );
}

function route() {
  const id = location.hash.replace(/^#\/?/, '');
  const tool = findTool(id);
  window.scrollTo(0, 0);
  if (tool) renderTool(tool);
  else renderHome();
}

// Dateien, die versehentlich neben die Ablagefläche gezogen werden, nicht im Browser öffnen
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());
window.addEventListener('hashchange', route);
route();
