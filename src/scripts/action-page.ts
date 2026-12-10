// Opens the link carried after the "#". It comes from outside: only the allowed schemes are
// opened, and its parts are only ever inserted as text.

import { actionFromHash, appleUri } from '../lib/tagpages.ts';
import { $ } from './dom.ts';
import { isApple } from './tag-page.ts';

const title = $('#action-title');
const output = $('#tag-text');
const open = $<HTMLButtonElement>('#open-action');

const ACTIONS: Record<string, { title: string; button: string }> = {
  tel: { title: 'Appeler', button: 'Ouvrir le téléphone' },
  mailto: { title: 'Écrire un e-mail', button: 'Ouvrir la messagerie' },
  sms: { title: 'Envoyer un SMS', button: 'Ouvrir les messages' },
  geo: { title: 'Voir une position', button: 'Ouvrir la carte' },
};

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** What the link does, in words: target, then subject and message when present. */
function describe(uri: string): string {
  const [target = '', query = ''] = uri.slice(uri.indexOf(':') + 1).split('?');
  const parameters = new Map(
    query
      .split('&')
      .filter(Boolean)
      .map((part) => [part.slice(0, part.indexOf('=')), decode(part.slice(part.indexOf('=') + 1))]),
  );
  return [decode(target), parameters.get('subject'), parameters.get('body')].filter(Boolean).join('\n\n');
}

let uri: string | null = null;

function show(): void {
  const carried = actionFromHash(location.hash);
  uri = carried && isApple() ? appleUri(carried) : carried;
  const action = carried && ACTIONS[carried.slice(0, carried.indexOf(':')).toLowerCase()];
  if (!carried || !action) {
    title.textContent = 'Action du tag';
    output.textContent = 'Ce lien est abîmé ou ne correspond à aucune action.';
    output.dataset.empty = 'true';
    open.hidden = true;
    return;
  }
  title.textContent = action.title;
  output.textContent = describe(carried);
  output.dataset.empty = 'false';
  open.textContent = action.button;
  open.hidden = false;
  // Opens the application at once. A browser that waits for a press keeps the button.
  location.assign(uri!);
}

open.addEventListener('click', () => {
  if (uri) location.assign(uri);
});

// A second tag may reuse the open page: only the part after "#" changes then.
window.addEventListener('hashchange', show);
show();
