// Interface helpers shared by the panels.

import { safeHref, type Description, type DetailField } from '../lib/ndef.ts';
import { createLibrary } from '../lib/storage.ts';
import { $, button, el } from './dom.ts';
import { createSlide, type SlideTone } from './slide.ts';

export { $, button, el };

/** Falls back to memory when the browser blocks storage. */
function deviceStore() {
  try {
    return window.localStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    };
  }
}

export const store = deviceStore();
export const library = createLibrary(store);

export type Tone = 'info' | 'success' | 'error' | 'wait';

const DISMISS_AFTER_MS = 3000;
let dismissal: number | undefined;

/** Clears the message after a delay. It stays while an operation runs, so that "Arrêter" is reachable. */
export function scheduleDismissal(): void {
  clearTimeout(dismissal);
  dismissal = window.setTimeout(() => {
    if ($('#stop').hidden) $('#status').textContent = '';
  }, DISMISS_AFTER_MS);
}

export function setStatus(message: string, tone: Tone = 'info'): void {
  const status = $('#status');
  status.textContent = message;
  $('#status-bar').dataset.tone = tone;
  scheduleDismissal();
}

/** Copies a text and reports the result in the status bar. */
export async function copyText(text: string, success: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(success, 'success');
  } catch {
    setStatus('Copie refusée par le navigateur. Sélectionne le texte pour le copier à la main.', 'error');
  }
}

function fieldValue(field: DetailField): Node {
  // Checked again here: stored data may have been changed outside the app.
  const href = field.href && safeHref(field.href);
  if (href) return el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, field.value);
  if (!field.secret) return el('span', {}, field.value);

  const mask = '••••••••';
  const text = el('span', {}, mask);
  const toggle = button('Afficher', () => {
    const show = text.textContent === mask;
    text.textContent = show ? field.value : mask;
    toggle.textContent = show ? 'Masquer' : 'Afficher';
  });
  return el('span', { class: 'secret' }, text, toggle);
}

export function renderRecords(records: Description[]): HTMLElement[] {
  if (!records.length) return [el('p', {}, 'Aucun enregistrement sur ce tag.')];
  return records.map((record) =>
    el(
      'article',
      { class: 'card' },
      el('h3', {}, record.title),
      el('dl', {}, ...record.fields.flatMap((field) => [el('dt', {}, field.label), el('dd', {}, fieldValue(field))])),
    ),
  );
}

/** Opens the confirmation dialog, validated by sliding. Resolves to false when it is dismissed. */
export function confirmAction(
  title: string,
  message: string,
  slideLabel: string,
  tone: SlideTone = 'danger',
): Promise<boolean> {
  const dialog = $<HTMLDialogElement>('#confirm');
  if (dialog.open) return Promise.resolve(false);
  const slot = $('#confirm-slot', dialog);
  let confirmed = false;

  $('#confirm-title', dialog).textContent = title;
  $('#confirm-message', dialog).textContent = message;
  slot.replaceChildren(
    createSlide(slideLabel, tone, () => {
      confirmed = true;
      dialog.close();
    }),
  );
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        slot.replaceChildren();
        resolve(confirmed);
      },
      { once: true },
    );
  });
}
