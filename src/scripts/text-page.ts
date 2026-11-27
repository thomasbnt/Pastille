// Shows the text carried by the link. It comes from outside: only ever inserted as text.

import { textFromHash } from '../lib/textpage.ts';
import { $ } from './dom.ts';

const output = $('#tag-text');
const copy = $<HTMLButtonElement>('#copy-tag-text');
const status = $('#copy-status');
let text = '';
let announced = '';
let timer: number | undefined;

function show(): void {
  const decoded = textFromHash(location.hash);
  text = decoded ?? '';
  output.textContent = text || (decoded === null ? 'Ce lien est abîmé : texte illisible.' : 'Aucun texte dans ce lien.');
  output.dataset.empty = String(!text);
  copy.hidden = !text;
  status.textContent = '';
}

function report(message: string): void {
  clearTimeout(timer);
  // A screen reader skips a message identical to the previous one.
  announced = message === announced ? `${message} ` : message;
  status.textContent = announced;
  timer = window.setTimeout(() => (status.textContent = ''), 3000);
}

copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(text);
    report('Texte copié.');
  } catch {
    report('Copie refusée. Sélectionne le texte pour le copier à la main.');
  }
});

// A second tag may reuse the open page: only the part after "#" changes then.
window.addEventListener('hashchange', show);
show();
