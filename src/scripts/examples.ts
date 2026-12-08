// "Exemples" panel: the cards are built by ExamplesPanel.astro, this wires their buttons.

import { EXAMPLES, type Example } from '../lib/examples.ts';
import { CONTENT_TYPES } from '../lib/payloads.ts';
import { setStatus } from './ui.ts';
import { storeTemplate } from './write.ts';

async function save({ title, content }: Example): Promise<void> {
  // Placeholder passwords are not worth keeping: the real one is typed when the template is used.
  if (!(await storeTemplate(content, title, false))) return;
  if (CONTENT_TYPES[content.type].fields.some((field) => field.secret)) {
    setStatus(`Modèle « ${title} » enregistré sans mot de passe.`, 'success');
  }
}

export function initExamples(onUse: (example: Example) => void): void {
  for (const example of EXAMPLES) {
    document
      .querySelector(`[data-use-example="${example.id}"]`)
      ?.addEventListener('click', () => onUse(example));
    document
      .querySelector(`[data-save-example="${example.id}"]`)
      ?.addEventListener('click', () => void save(example));
  }
}
