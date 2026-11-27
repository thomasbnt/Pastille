// Entry point: tabs, panels, shared content, NFC support detection and service worker.

import type { RawRecord } from '../lib/ndef.ts';
import { contentFromShare, SHARE_PARAMETERS } from '../lib/payloads.ts';
import { initInstall } from './install.ts';
import { initLibrary } from './library.ts';
import { nfcSupport, stopOperation } from './nfc.ts';
import { initRead } from './read.ts';
import { initSecurity } from './security.ts';
import { $, setStatus } from './ui.ts';
import { emptyTag, initWrite, loadContent, loadCopy, loadTemplate, refreshSigning } from './write.ts';

const tabs = [...document.querySelectorAll<HTMLButtonElement>('.tab')];

function selectTab(selected: HTMLButtonElement): void {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.toggleAttribute('focusgroupstart', active);
    $(`#panel-${tab.dataset.panel}`).hidden = !active;
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  // Selection follows keyboard focus.
  tab.addEventListener('focus', () => selectTab(tab));
}

if (!Object.hasOwn(HTMLElement.prototype, 'focusGroup')) {
  void import('@microsoft/focusgroup-polyfill').then(({ polyfill }) => polyfill(document.body));
}

const showWriteTab = () => selectTab($<HTMLButtonElement>('#tab-write'));

function rewrite(records: RawRecord[]): void {
  showWriteTab();
  loadCopy(records);
  setStatus('Contenu prêt : écris-le sur le tag de destination.');
}

initRead(rewrite, emptyTag);
initWrite();
initLibrary((template) => {
  loadTemplate(template);
  showWriteTab();
  setStatus(`Modèle « ${template.name} » chargé.`, 'success');
});
initSecurity(() => void refreshSigning());
initInstall();

// Content received through "Share" from another app.
const parameters = new URLSearchParams(location.search);
if (SHARE_PARAMETERS.some((name) => parameters.has(name))) {
  const shared = contentFromShare(parameters);
  // Reloading must not bring the shared content back.
  history.replaceState(null, '', location.pathname);
  if (shared) {
    loadContent(shared);
    showWriteTab();
    setStatus('Contenu partagé prêt à écrire.', 'success');
  }
}

$('#stop').addEventListener('click', stopOperation);

const support = nfcSupport();
if (!support.available) {
  const banner = $('#support');
  banner.textContent = support.reason;
  banner.hidden = false;
  $<HTMLFieldSetElement>('#controls').disabled = true;
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Service worker', error));
}
