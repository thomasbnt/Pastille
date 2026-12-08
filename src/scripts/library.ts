// "Mes tags" panel: inventory, history and templates.

import { CONTENT_TYPES } from '../lib/payloads.ts';
import { backupKeys, type HistoryEntry, type InventoryEntry, type Template } from '../lib/storage.ts';
import { guard } from './auth.ts';
import { refreshTrusted } from './security.ts';
import { $, button, confirmAction, el, library, renderRecords, setStatus } from './ui.ts';

let useTemplate: (template: Template) => void = () => {};

function report(saved: boolean, message: string): void {
  setStatus(saved ? message : 'Impossible d’enregistrer sur cet appareil.', saved ? 'success' : 'error');
  refreshLibrary();
}

function templateItem(template: Template): HTMLLIElement {
  const remove = async () => {
    const message = `« ${template.name} » sera supprimé.`;
    if (!(await confirmAction('Supprimer ce modèle ?', message, 'Glisser pour supprimer'))) return;
    report(library.deleteTemplate(template.id), 'Modèle supprimé.');
  };
  return el(
    'li',
    { class: 'card' },
    el('h3', {}, template.name),
    el('p', { class: 'muted' }, CONTENT_TYPES[template.type].label),
    el(
      'div',
      { class: 'actions' },
      button('Utiliser', () => useTemplate(template)),
      button('Supprimer', () => void remove(), 'danger'),
    ),
  );
}

function inventoryItem({ serialNumber, name }: InventoryEntry): HTMLLIElement {
  const input = el('input', { type: 'text', value: name, 'aria-label': `Nom du tag ${serialNumber}`, required: '' });
  const form = el(
    'form',
    { class: 'inline' },
    input,
    el('button', { type: 'submit', class: 'secondary' }, 'Renommer'),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) report(library.setTagName(serialNumber, input.value), 'Nom enregistré.');
  });
  const remove = async () => {
    const message = `« ${name} » sera retiré de l’inventaire.`;
    if (!(await confirmAction('Retirer ce tag ?', message, 'Glisser pour retirer'))) return;
    report(library.setTagName(serialNumber, ''), 'Tag retiré de l’inventaire.');
  };
  return el(
    'li',
    { class: 'card' },
    form,
    el('p', { class: 'muted' }, serialNumber),
    button('Retirer', () => void remove(), 'danger'),
  );
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

function historyItem({ date, serialNumber, records }: HistoryEntry): HTMLLIElement {
  const parsed = new Date(date);
  const when = Number.isNaN(parsed.getTime()) ? date : dateFormat.format(parsed);
  const name = library.tagName(serialNumber) || serialNumber || 'Tag sans numéro';
  const types = records.map((record) => record.title).join(', ') || 'Vide';
  return el(
    'li',
    { class: 'card' },
    el('details', {}, el('summary', {}, `${when} · ${name} · ${types}`), ...renderRecords(records)),
  );
}

function fill(selector: string, items: HTMLLIElement[], empty: string): void {
  $(selector).replaceChildren(...(items.length ? items : [el('li', { class: 'muted' }, empty)]));
}

export function refreshLibrary(): void {
  fill('#templates', library.templates().map(templateItem), 'Aucun modèle. Enregistres-en un depuis « Écrire ».');
  fill('#inventory', library.inventory().map(inventoryItem), 'Aucun tag nommé. Scanne un tag puis donne-lui un nom.');
  const history = library.history();
  fill('#history', history.map(historyItem), 'Aucun scan pour le moment.');
  $('#clear-history').hidden = !history.length;
}

function exportBackup(): void {
  const url = URL.createObjectURL(new Blob([library.exportData()], { type: 'application/json' }));
  el('a', { href: url, download: `pastille-${new Date().toISOString().slice(0, 10)}.json` }).click();
  // Leaves time for the download to start.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  setStatus('Sauvegarde téléchargée.', 'success');
}

async function importBackup(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const text = await file.text().catch(() => '');
  const known = new Set(library.trustedKeys().map((key) => key.id));
  const keys = (await backupKeys(text)).filter((key) => !known.has(key.id));
  const trust = keys.length
    ? `\nClés de confiance ajoutées : ${keys.map((key) => `${key.name} (${key.id})`).join(', ')}.`
    : '';
  const confirmed = await confirmAction(
    'Importer cette sauvegarde ?',
    `« ${file.name} » : les tags de même numéro et les modèles de même nom seront remplacés.${trust}`,
    'Glisser pour importer',
    'primary',
  );
  if (!confirmed) return;
  if (keys.length && !(await guard('Ajouter des clés de confiance.'))) return;
  const result = library.importData(text);
  const trusted = typeof result === 'object' ? keys.filter((key) => library.trustKey(key)).length : 0;
  refreshLibrary();
  await refreshTrusted();
  if (result === 'invalid') setStatus('Ce fichier n’est pas une sauvegarde Pastille.', 'error');
  else if (result === 'storage') setStatus('Impossible d’enregistrer sur cet appareil.', 'error');
  else setStatus(`Importé : ${result.tags} tag(s), ${result.templates} modèle(s), ${trusted} clé(s).`, 'success');
}

export function initLibrary(onUseTemplate: (template: Template) => void): void {
  useTemplate = onUseTemplate;
  $('#clear-history').addEventListener('click', async () => {
    const message = 'Tous les scans enregistrés seront supprimés.';
    if (!(await confirmAction('Effacer l’historique ?', message, 'Glisser pour effacer'))) return;
    report(library.clearHistory(), 'Historique effacé.');
  });

  const enabled = $<HTMLInputElement>('#history-enabled');
  enabled.checked = library.historyEnabled();
  enabled.addEventListener('change', () => {
    const message = enabled.checked ? 'Historique activé.' : 'Historique désactivé : les prochains scans ne seront pas gardés.';
    report(library.setHistoryEnabled(enabled.checked), message);
  });

  $('#export').addEventListener('click', exportBackup);
  const file = $<HTMLInputElement>('#import-file');
  file.addEventListener('change', () => void importBackup(file));
  refreshLibrary();
}
