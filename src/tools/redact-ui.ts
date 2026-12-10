// Interaktives Schwärzen/Verpixeln von Bildbereichen.
import { decode, draw, encodeCanvas, closeDrawable, sizeOf, type Drawable } from './browser-image';
import { ToolError } from './types';

type Mode = 'black' | 'pixel' | 'blur';
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  mode: Mode;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = String(v);
    else if (k.startsWith('aria-') || k === 'for') el.setAttribute(k, String(v));
    else (el as unknown as Record<string, unknown>)[k] = v;
  }
  el.append(...children);
  return el;
}

/** Wendet einen Effekt auf einen Bereich des (vollauflösenden) Canvas an. */
export function applyRect(ctx: CanvasRenderingContext2D, r: Rect) {
  const x = Math.round(Math.max(0, r.x));
  const y = Math.round(Math.max(0, r.y));
  const w = Math.round(Math.min(r.w, ctx.canvas.width - x));
  const hgt = Math.round(Math.min(r.h, ctx.canvas.height - y));
  if (w < 1 || hgt < 1) return;
  if (r.mode === 'black') {
    ctx.fillStyle = '#000';
    ctx.fillRect(x, y, w, hgt);
    return;
  }
  if (r.mode === 'pixel') {
    const block = Math.max(8, Math.round(Math.max(w, hgt) / 10));
    const tw = Math.max(1, Math.round(w / block));
    const th = Math.max(1, Math.round(hgt / block));
    const tmp = document.createElement('canvas');
    tmp.width = tw;
    tmp.height = th;
    tmp.getContext('2d')!.drawImage(ctx.canvas, x, y, w, hgt, 0, 0, tw, th);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, tw, th, x, y, w, hgt);
    ctx.restore();
    return;
  }
  // Weichzeichnen: Ausschnitt stark verkleinern und weich vergrößern (funktioniert auch ohne ctx.filter)
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.round(w / 24));
  tmp.height = Math.max(1, Math.round(hgt / 24));
  tmp.getContext('2d')!.drawImage(ctx.canvas, x, y, w, hgt, 0, 0, tmp.width, tmp.height);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, x, y, w, hgt);
  ctx.restore();
}

export function mount(root: HTMLElement) {
  let img: Drawable | null = null;
  let fileName = 'bild.png';
  let isJpeg = false;
  const rects: Rect[] = [];
  let mode: Mode = 'black';

  const fileInput = h('input', { type: 'file', accept: 'image/*,.heic,.heif', id: 'file', class: 'sr-only' });
  const drop = h('label', { class: 'drop', for: 'file' }, h('div', { class: 'drop-icon' }, '⬆'), h('div', {}, h('strong', {}, 'Bild hierher ziehen'), ' oder tippen zum Auswählen'), fileInput);
  const canvas = h('canvas', { class: 'redact-canvas', 'aria-label': 'Bild – Bereich zum Schwärzen mit gedrückter Maus oder Finger markieren' });
  const stage = h('div', { class: 'redact-stage', hidden: true }, canvas);
  const msg = h('div', { role: 'status', class: 'hint' });

  const modeSel = h('select', { id: 'mode' });
  for (const [v, l] of [
    ['black', 'Schwärzen (sicher)'],
    ['pixel', 'Verpixeln'],
    ['blur', 'Weichzeichnen'],
  ]) modeSel.append(new Option(l, v));
  modeSel.addEventListener('change', () => (mode = modeSel.value as Mode));

  const undo = h('button', { type: 'button', disabled: true }, '↶ Rückgängig');
  const clear = h('button', { type: 'button', disabled: true }, 'Alle entfernen');
  const save = h('button', { type: 'button', class: 'primary', disabled: true }, 'Bild speichern');

  const refresh = () => {
    undo.disabled = clear.disabled = save.disabled = rects.length === 0;
    msg.textContent = img ? (rects.length ? `${rects.length} Bereich(e) markiert.` : 'Bereich mit gedrückter Maus oder mit dem Finger aufziehen.') : '';
  };

  /** Vorschau: verkleinertes Bild + Effekte */
  let scale = 1;
  const render = (draft?: Rect) => {
    if (!img) return;
    const { w, h: hh } = sizeOf(img);
    const maxW = Math.min(1600, stage.clientWidth * (window.devicePixelRatio || 1) || 1200);
    scale = Math.min(1, maxW / w);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(hh * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const r of rects) applyRect(ctx, { ...r, x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale });
    if (draft) {
      ctx.save();
      ctx.strokeStyle = '#ff1744';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(draft.x * scale, draft.y * scale, draft.w * scale, draft.h * scale);
      ctx.restore();
    }
  };

  // Zeichnen mit Maus/Touch (Pointer Events)
  let start: { x: number; y: number } | null = null;
  const toImage = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * canvas.width / scale, y: ((e.clientY - b.top) / b.height) * canvas.height / scale };
  };
  const norm = (a: { x: number; y: number }, b: { x: number; y: number }): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y), mode });
  canvas.addEventListener('pointerdown', (e) => {
    if (!img) return;
    canvas.setPointerCapture(e.pointerId);
    start = toImage(e);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (start) render(norm(start, toImage(e)));
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!start) return;
    const r = norm(start, toImage(e));
    start = null;
    if (r.w > 3 && r.h > 3) rects.push(r);
    render();
    refresh();
  });

  undo.addEventListener('click', () => {
    rects.pop();
    render();
    refresh();
  });
  clear.addEventListener('click', () => {
    rects.length = 0;
    render();
    refresh();
  });
  save.addEventListener('click', async () => {
    if (!img) return;
    try {
      const full = draw(img, { background: isJpeg ? '#ffffff' : undefined });
      const ctx = full.getContext('2d')!;
      for (const r of rects) applyRect(ctx, r);
      const blob = await encodeCanvas(full, isJpeg ? 'jpeg' : 'png', 0.92);
      const a = h('a', { href: URL.createObjectURL(blob), download: fileName.replace(/\.[^.]+$/, '') + `.geschwärzt.${isJpeg ? 'jpg' : 'png'}` });
      document.body.append(a);
      a.click();
      a.remove();
      msg.textContent = 'Gespeichert – Metadaten (z. B. GPS) wurden dabei ebenfalls entfernt.';
    } catch (e) {
      msg.textContent = e instanceof ToolError ? e.message : 'Speichern fehlgeschlagen.';
    }
  });

  const load = async (f: File) => {
    try {
      msg.textContent = 'Bild wird geladen …';
      if (img) closeDrawable(img);
      img = await decode(f, f.name);
      fileName = f.name;
      isJpeg = /\.(jpe?g|heic|heif)$/i.test(f.name) || f.type === 'image/jpeg';
      rects.length = 0;
      stage.hidden = false;
      drop.classList.add('compact');
      render();
      refresh();
    } catch (e) {
      msg.textContent = e instanceof Error ? e.message : String(e);
    }
  };
  fileInput.addEventListener('change', () => fileInput.files?.[0] && load(fileInput.files[0]));
  drop.addEventListener('dragover', (e) => e.preventDefault());
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) void load(f);
  });
  window.addEventListener('resize', () => render());

  root.append(
    h(
      'div',
      { class: 'card' },
      h('h2', {}, 'Bereiche schwärzen & verpixeln'),
      h('p', { class: 'hint' }, 'Für Text (Ausweisnummer, IBAN, Adresse) immer „Schwärzen“ verwenden – Verpixeln und Weichzeichnen lassen sich bei Schrift teilweise zurückrechnen.'),
      drop,
      h('div', { class: 'row redact-tools' }, h('div', {}, h('label', { for: 'mode' }, 'Art'), modeSel)),
      h('div', { class: 'actions' }, undo, clear, save),
      msg,
      stage,
    ),
  );
}
