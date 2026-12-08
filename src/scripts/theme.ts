// Theme dialog. public/theme.js applies the choice, this saves it.

import { $, store } from './ui.ts';

export function initTheme(): void {
  const dialog = $<HTMLDialogElement>('#theme-dialog');
  const form = $<HTMLFormElement>('#theme-form');
  const { dataset } = document.documentElement;

  $('#theme-open').addEventListener('click', () => {
    for (const name of ['mode', 'accent']) {
      const saved = form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${dataset[name]}"]`);
      if (saved) saved.checked = true;
    }
    dialog.showModal();
  });

  form.addEventListener('change', () => {
    const data = new FormData(form);
    const theme = { mode: String(data.get('mode')), accent: String(data.get('accent')) };
    window.applyTheme(theme);
    try {
      store.setItem('effleure.theme', JSON.stringify(theme));
    } catch {
      // Storage refused: the choice lasts until the page is closed.
    }
  });
}
