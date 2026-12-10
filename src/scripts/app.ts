// Entry point: tabs, panels, shared content, NFC support detection and service worker.

import type { RawRecord } from '../lib/ndef.ts';
import { contentFromShare, SHARE_PARAMETERS } from '../lib/payloads.ts';
import { initDiagnose } from './diagnose.ts';
import { initExamples } from './examples.ts';
import { initInstall } from './install.ts';
import { initLibrary } from './library.ts';
import { nfcSupport, stopOperation } from './nfc.ts';
import { initRead } from './read.ts';
import { initSecurity } from './security.ts';
import { initTheme } from './theme.ts';
import { $, el, setStatus } from './ui.ts';
import { emptyTag, initWrite, loadContent, loadContents, loadCopy, loadTemplate, refreshSigning } from './write.ts';

const tabs = [...document.querySelectorAll<HTMLButtonElement>('.tab')];

let current = tabs[0]!;
let sliding: Animation[] = [];

/** Highlight travelling along the navigation while the panels slide. */
const pill = el('span', { class: 'tab-pill', 'aria-hidden': 'true' });
const nav = $('.tabs');

const panelOf = (tab: HTMLButtonElement) => $(`#panel-${tab.dataset.panel}`);

/** Ends any slide: only the panel of the selected tab remains. */
function settle(): void {
  for (const animation of sliding) animation.cancel();
  sliding = [];
  pill.remove();
  nav.classList.remove('moving');
  for (const tab of tabs) {
    const panel = panelOf(tab);
    panel.hidden = tab !== current;
    panel.inert = false;
    panel.classList.remove('aside');
  }
}

/** Slides the panels as one strip, going past every panel between the two tabs. */
function slide(from: number, to: number): void {
  const first = Math.min(from, to);
  const options = { duration: 220 + 80 * Math.abs(to - from), easing: 'cubic-bezier(0.3, 0, 0.2, 1)' };
  sliding = tabs.slice(first, Math.max(from, to) + 1).map((tab, offset) => {
    const index = first + offset;
    const panel = panelOf(tab);
    panel.hidden = false;
    // Only the destination takes room in the page and can be used.
    panel.inert = index !== to;
    panel.classList.toggle('aside', index !== to);
    const at = (position: number) => `calc(${index - position} * (100% + 2rem)) 0`;
    return panel.animate({ translate: [at(from), at(to)] }, options);
  });
  const place = (tab: HTMLButtonElement) => ({ left: `${tab.offsetLeft}px`, width: `${tab.offsetWidth}px` });
  const target = tabs[to]!;
  pill.style.top = `${target.offsetTop}px`;
  pill.style.height = `${target.offsetHeight}px`;
  nav.prepend(pill);
  nav.classList.add('moving');
  // Same timing as the panels: the highlight is over a tab when its panel goes by.
  sliding.push(pill.animate([place(tabs[from]!), place(target)], { ...options, fill: 'forwards' }));
  // A slide replaced by another one is cancelled: nothing to do then.
  sliding[to - first]!.finished.then(settle, () => {});
}

/**
 * Animates a change made on the tabs. A change made by the app stays immediate: the code that
 * follows focuses or scrolls inside the new panel.
 */
function selectTab(selected: HTMLButtonElement, animate = false): void {
  // A click also focuses the tab: the second call has nothing to do.
  if (selected === current) return;
  const from = tabs.indexOf(current);
  current = selected;
  for (const tab of tabs) {
    tab.setAttribute('aria-selected', String(tab === selected));
    tab.toggleAttribute('focusgroupstart', tab === selected);
  }
  settle();
  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) slide(from, tabs.indexOf(selected));
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab, true));
  // Selection follows keyboard focus.
  tab.addEventListener('focus', () => selectTab(tab, true));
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

/** Shows the filled form when the pressed button is about to be hidden. */
function showFilledForm(): void {
  showWriteTab();
  window.scrollTo(0, 0);
  $('#content-type').focus({ preventScroll: true });
}

initRead(rewrite, emptyTag, ({ contents, lossy }) => {
  loadContents(contents);
  showFilledForm();
  setStatus(
    lossy
      ? 'Contenu chargé. Certains détails du tag ne sont pas repris : vérifie avant d’écrire.'
      : 'Contenu chargé : modifie-le, puis écris le tag.',
    lossy ? 'info' : 'success',
  );
});
initWrite();
initDiagnose();
initLibrary((template) => {
  loadTemplate(template);
  showWriteTab();
  setStatus(`Modèle « ${template.name} » chargé.`, 'success');
});
initExamples(({ title, content }) => {
  loadContent(content);
  showFilledForm();
  setStatus(`Exemple « ${title} » chargé. Remplace les valeurs fictives.`, 'success');
});
initSecurity(() => void refreshSigning());
initInstall();
initTheme();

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
  banner.replaceChildren(el('span', {}, el('strong', {}, support.title), support.reason));
  banner.hidden = false;
  $<HTMLFieldSetElement>('#controls').disabled = true;
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Service worker', error));
}
