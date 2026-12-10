// Oberfläche: Text anonymisieren.
import { anonymize, PII_LABELS, type PiiKind } from './privacy';

const KIND_TEXT: Record<PiiKind, string> = {
  email: 'E-Mail-Adressen',
  phone: 'Telefonnummern',
  iban: 'IBAN (mit Prüfsumme)',
  card: 'Kartennummern (mit Prüfsumme)',
  ip: 'IP-Adressen',
  date: 'Datumsangaben',
  plate: 'Kfz-Kennzeichen',
  url: 'Links',
};

export function mount(root: HTMLElement) {
  const input = document.createElement('textarea');
  input.id = 'anon-in';
  input.rows = 10;
  input.placeholder = 'Text hier einfügen …';
  const output = document.createElement('textarea');
  output.id = 'anon-out';
  output.rows = 10;
  output.readOnly = true;
  const stats = document.createElement('p');
  stats.className = 'hint';
  stats.setAttribute('aria-live', 'polite');

  const checks = document.createElement('div');
  checks.className = 'checks';
  const selected = new Set<PiiKind>(['email', 'phone', 'iban', 'card', 'ip', 'plate']);
  for (const k of Object.keys(KIND_TEXT) as PiiKind[]) {
    const label = document.createElement('label');
    label.className = 'check';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selected.has(k);
    cb.addEventListener('change', () => {
      if (cb.checked) selected.add(k);
      else selected.delete(k);
      run();
    });
    label.append(cb, ` ${KIND_TEXT[k]}`);
    checks.append(label);
  }
  const numbered = document.createElement('input');
  numbered.type = 'checkbox';
  numbered.checked = true;
  const numLabel = document.createElement('label');
  numLabel.className = 'check';
  numLabel.append(numbered, ' Gleiche Werte gleich nummerieren ([E-MAIL 1], [E-MAIL 2] …)');
  numbered.addEventListener('change', () => run());

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'primary';
  copy.textContent = 'Ergebnis kopieren';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      stats.textContent = 'In die Zwischenablage kopiert.';
    } catch {
      output.select();
    }
  });

  function run() {
    const r = anonymize(input.value, [...selected], numbered.checked);
    output.value = r.text;
    const parts = Object.entries(r.counts).map(([k, n]) => `${n}× ${PII_LABELS[k as PiiKind]}`);
    stats.textContent = input.value ? (parts.length ? `Ersetzt: ${parts.join(', ')}` : 'Nichts gefunden.') : '';
  }
  input.addEventListener('input', run);

  const card = (title: string, ...children: Node[]) => {
    const c = document.createElement('div');
    c.className = 'card';
    const h2 = document.createElement('h2');
    h2.textContent = title;
    c.append(h2, ...children);
    return c;
  };
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Erkennt typische Muster automatisch – Namen und Adressen erkennt es nicht. Ergebnis vor dem Weitergeben kurz prüfen. Der Text verlässt das Gerät nicht.';
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(copy);
  const grid = document.createElement('div');
  grid.className = 'grid2';
  grid.append(card('Text anonymisieren', hint, input, checks, numLabel), card('Ergebnis', output, actions, stats));
  root.append(grid);
}
