// "Écrire" panel: content form, writing, series, signature, verification, copy, emptying,
// QR code and templates. Writing only asks for identification when it is due: approaching the tag
// confirms it.

import QRCode from 'qrcode';
import { describeRecord, sameRecords, toWriteRecord, type RawRecord, type WriteRecord } from '../lib/ndef.ts';
import {
  buildRecord,
  CONTENT_TYPES,
  describeSize,
  isContentType,
  qrText,
  validate,
  type Content,
  type ContentType,
  type Values,
} from '../lib/payloads.ts';
import { RECORD_SIGNATURE, SIGNATURE_SIZE, signRecords, withoutSignature } from '../lib/signature.ts';
import type { Template } from '../lib/storage.ts';
import { authorizeLoss, guard } from './auth.ts';
import { loadSigningKey } from './keys.ts';
import { refreshLibrary } from './library.ts';
import { errorMessage, listen, readOnce, runOperation, write, type Reading } from './nfc.ts';
import { $, button, confirmAction, el, library, renderRecords, setStatus } from './ui.ts';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const form = () => $<HTMLFormElement>('#write-form');

function currentType(): ContentType {
  const selected = $<HTMLSelectElement>('#content-type').value;
  return isContentType(selected) ? selected : 'page';
}

const control = (type: ContentType, name: string) => $<Control>(`#field-${type}-${name}`);

function currentContent(): Content {
  const type = currentType();
  const values: Values = {};
  for (const { name } of CONTENT_TYPES[type].fields) values[name] = control(type, name).value;
  return { type, values };
}

function showError(type: ContentType, name: string, message: string): void {
  control(type, name).setAttribute('aria-invalid', String(Boolean(message)));
  $(`#error-${type}-${name}`).textContent = message;
}

/** Shows every error and focuses the first invalid field. Returns null when invalid. */
function validContent(): Content | null {
  const content = currentContent();
  const errors = validate(content);
  for (const { name } of CONTENT_TYPES[content.type].fields) showError(content.type, name, errors[name] ?? '');
  const first = Object.keys(errors)[0];
  if (first) {
    control(content.type, first).focus();
    setStatus('Corrige les champs signalés.', 'error');
    return null;
  }
  setStatus('');
  return content;
}

function hideOutputs(): void {
  $('#qr').hidden = true;
  $('#size').textContent = '';
}

function showType(type: ContentType): void {
  $<HTMLSelectElement>('#content-type').value = type;
  for (const fieldset of form().querySelectorAll<HTMLFieldSetElement>('fieldset[data-type]')) {
    const active = fieldset.dataset.type === type;
    fieldset.hidden = !active;
    fieldset.disabled = !active;
  }
  $('#show-qr').hidden = qrText({ type, values: {} }) === null;
  hideOutputs();
}

function fillForm({ type, values }: Content): void {
  showType(type);
  for (const { name, options } of CONTENT_TYPES[type].fields) {
    control(type, name).value = values[name] ?? options?.[0]?.value ?? '';
    showError(type, name, '');
  }
}

// --- Several contents on one tag ---

/** Contents written before the one in the form. */
let extras: Content[] = [];

function renderExtras(): void {
  $('#extras-block').hidden = !extras.length;
  $('#extras').replaceChildren(
    ...extras.map((content, index) => {
      const { label, fields } = CONTENT_TYPES[content.type];
      const remove = button('Retirer', () => {
        extras.splice(index, 1);
        renderExtras();
        hideOutputs();
        $('#content-type').focus();
      }, 'danger');
      remove.setAttribute('aria-label', `Retirer : ${label}`);
      return el(
        'li',
        { class: 'card' },
        el('h3', {}, label),
        el('p', { class: 'muted' }, content.values[fields[0]!.name] ?? ''),
        remove,
      );
    }),
  );
}

/** True when nothing was typed. Lists always have a value, so they do not count. */
function formIsBlank(): boolean {
  const { type, values } = currentContent();
  return CONTENT_TYPES[type].fields.every((field) => field.options || !values[field.name]?.trim());
}

function addContent(): void {
  const content = validContent();
  if (!content) return;
  extras.push(content);
  fillForm({ type: content.type, values: {} });
  renderExtras();
  $('#content-type').focus();
  setStatus('Contenu ajouté. Saisis le suivant, ou écris le tag.', 'success');
}

/** Every content to write, or null when the form is invalid. */
function contentsToWrite(): Content[] | null {
  if (extras.length && formIsBlank()) return extras;
  const content = validContent();
  return content && [...extras, content];
}

/** Fills the form with a content coming from elsewhere, replacing what was prepared. */
export function loadContent(content: Content): void {
  loadContents([content]);
}

/** Same with several contents: the last one stays editable in the form. */
export function loadContents(contents: Content[]): void {
  extras = contents.slice(0, -1);
  renderExtras();
  fillForm(contents.at(-1)!);
}

export function loadTemplate(template: Template): void {
  loadContent(template);
  $<HTMLInputElement>('#template-name').value = template.name;
}

// --- Signature ---

type Signer = (serialNumber: string, records: WriteRecord[]) => Promise<WriteRecord[]>;

const signingWanted = () => !$('#sign-option').hidden && $<HTMLInputElement>('#sign').checked;

/** Shows the signature option only when this device has a key. */
export async function refreshSigning(): Promise<void> {
  $('#sign-option').hidden = !(await loadSigningKey());
}

async function signer(): Promise<Signer | undefined> {
  if (!signingWanted()) return undefined;
  const key = await loadSigningKey();
  if (!key) throw new Error('clé de signature introuvable.');
  return (serialNumber, records) => signRecords(serialNumber, records, key);
}

function sizeOf(records: WriteRecord[]): string {
  const signature = { recordType: RECORD_SIGNATURE, data: new Uint8Array(SIGNATURE_SIZE) };
  return describeSize(signingWanted() ? [...records, signature] : records);
}

// --- Tag operations ---

interface WriteOptions {
  sign?: Signer;
  /** Serial number of the only tag that may be written. */
  only?: string;
}

/**
 * Writes to the next tag approached. The tag has to be read before writing it when a signature,
 * tied to the serial number, is wanted or when a single tag is accepted.
 */
async function writeToTag(
  records: WriteRecord[],
  signal: AbortSignal,
  { sign, only }: WriteOptions,
): Promise<{ records: WriteRecord[]; serialNumber: string }> {
  if (!sign && !only) {
    await write(records, signal);
    return { records, serialNumber: '' };
  }
  let result = { records, serialNumber: '' };
  await listen(signal, async ({ serialNumber }, reader) => {
    if (only && serialNumber !== only) {
      setStatus('Ce n’est pas le tag scanné. Approche le bon tag ou arrête.', 'error');
      return false;
    }
    if (sign && !serialNumber) {
      setStatus('Ce tag n’a pas de numéro de série : impossible de le signer.', 'error');
      return false;
    }
    const content = sign ? await sign(serialNumber, records) : records;
    await write(content, signal, reader);
    result = { records: content, serialNumber };
    return true;
  });
  return result;
}

async function writeAndVerify(
  records: WriteRecord[],
  verify: boolean,
  signal: AbortSignal,
  { success, ...options }: WriteOptions & { success?: string } = {},
): Promise<void> {
  setStatus('Approche le tag et garde-le immobile.', 'wait');
  const written = await writeToTag(records, signal, options);
  navigator.vibrate?.(80);
  if (!verify) {
    setStatus(success ?? (options.sign ? 'Écriture signée réussie.' : 'Écriture réussie.'), 'success');
    return;
  }
  setStatus('Écrit. Retire le tag, puis rapproche-le pour vérifier.', 'wait');
  let reading: Reading | undefined;
  await listen(signal, (next) => {
    if (written.serialNumber && next.serialNumber !== written.serialNumber) {
      setStatus('Ce n’est pas le tag qui vient d’être écrit.', 'error');
      return false;
    }
    reading = next;
    return true;
  });
  if (sameRecords(written.records, reading!.records)) {
    setStatus('Vérification réussie : le contenu du tag est conforme.', 'success');
  } else {
    setStatus('Vérification échouée : le contenu lu est différent. Recommence l’écriture.', 'error');
  }
}

/** Writes the same content to each new tag until stopped. */
async function writeSeries(records: WriteRecord[], signal: AbortSignal, sign?: Signer): Promise<void> {
  const written = new Set<string>();
  setStatus('Série : le contenu de chaque tag approché sera remplacé. 0 écrit.', 'wait');
  await listen(signal, async ({ serialNumber }, reader) => {
    if (!serialNumber) {
      setStatus(`Tag sans numéro de série, ignoré en mode série. ${written.size} écrit(s).`, 'error');
      return;
    }
    if (written.has(serialNumber)) {
      setStatus(`Tag déjà écrit, passe au suivant. ${written.size} écrit(s).`);
      return;
    }
    try {
      await write(sign ? await sign(serialNumber, records) : records, signal, reader);
      written.add(serialNumber);
      navigator.vibrate?.(80);
      setStatus(`${written.size} tag(s) écrit(s). Approche le suivant ou arrête.`, 'success');
    } catch (error) {
      if (!signal.aborted) setStatus(`${errorMessage(error)} Rapproche ce tag.`, 'error');
    }
  });
}

async function submit(): Promise<void> {
  const contents = contentsToWrite();
  if (!contents) return;
  const records = contents.map(buildRecord);
  const series = $<HTMLInputElement>('#series').checked;
  const verify = $<HTMLInputElement>('#verify').checked && !series;
  $('#size').textContent = sizeOf(records);

  if (!(await guard(series ? 'Écrire une série de tags.' : 'Écrire sur le tag.'))) return;
  await runOperation(async (signal) => {
    const sign = await signer();
    await (series ? writeSeries(records, signal, sign) : writeAndVerify(records, verify, signal, { sign }));
  });
}

/**
 * Empties a tag: the next one approached, or only the one already scanned.
 * Resolves to true once the tag has been emptied.
 */
export async function emptyTag(scanned?: { serialNumber: string; label: string }): Promise<boolean> {
  const confirmed = await authorizeLoss(
    'Vider le tag ?',
    `Le contenu du tag ${scanned ? `${scanned.label} ` : ''}sera définitivement perdu.`,
    'Glisser pour vider',
  );
  if (!confirmed) return false;
  // The verification option belongs to the writing form: it does not apply after a scan.
  const verify = !scanned && $<HTMLInputElement>('#verify').checked;
  let done = false;
  await runOperation(async (signal) => {
    await writeAndVerify([{ recordType: 'empty' }], verify, signal, {
      only: scanned?.serialNumber,
      success: 'Tag vidé.',
    });
    done = true;
  });
  return done;
}

// --- Copy ---

let copied: RawRecord[] | null = null;

function showCopy(records: RawRecord[]): void {
  // A signature is only valid on the tag it was written to.
  copied = withoutSignature(records);
  $('#copy-records').replaceChildren(...renderRecords(copied.map(describeRecord)));
  $('#copy-size').textContent = sizeOf(copied.map(toWriteRecord));
  $('#copy-result').hidden = false;
}

/** Prepares the content of a tag already read, to write it on another one. */
export function loadCopy(records: RawRecord[]): void {
  showCopy(records);
  $<HTMLDetailsElement>('#copy-details').open = true;
  $('#copy-details').scrollIntoView({ block: 'start' });
}

function readSource(): void {
  void runOperation(async (signal) => {
    setStatus('Approche le tag à copier.', 'wait');
    const { records } = await readOnce(signal);
    if (withoutSignature(records).every((record) => record.recordType === 'empty')) {
      setStatus('Ce tag est vide : rien à copier.', 'error');
      return;
    }
    showCopy(records);
    setStatus('Contenu lu. Retire ce tag, puis écris sur le tag de destination.', 'success');
  });
}

async function writeCopy(): Promise<void> {
  if (!copied) return;
  const records = copied.map(toWriteRecord);
  if (!(await guard('Écrire la copie.'))) return;
  const verify = $<HTMLInputElement>('#verify').checked;
  await runOperation(async (signal) => writeAndVerify(records, verify, signal, { sign: await signer() }));
}

// --- QR code and templates ---

async function showQr(): Promise<void> {
  const content = validContent();
  const text = content && qrText(content);
  if (!text) return;
  try {
    $<HTMLImageElement>('#qr-image').src = await QRCode.toDataURL(text, { width: 512, margin: 2 });
    $('#qr').hidden = false;
    $('#qr').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch {
    setStatus('Contenu trop long pour un QR code.', 'error');
  }
}

async function saveTemplate(): Promise<void> {
  const nameInput = $<HTMLInputElement>('#template-name');
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.focus();
    setStatus('Donne un nom au modèle.', 'error');
    return;
  }
  const content = validContent();
  if (!content) return;
  await storeTemplate(content, name, $<HTMLInputElement>('#template-secret').checked);
}

/** Saves a template, asking before replacing one. Resolves to true once it is saved. */
export async function storeTemplate(content: Content, name: string, includeSecrets: boolean): Promise<boolean> {
  if (library.templates().some((item) => item.name === name)) {
    const replace = await confirmAction(
      'Remplacer le modèle ?',
      `Un modèle « ${name} » existe déjà.`,
      'Glisser pour remplacer',
      'primary',
    );
    if (!replace) return false;
  }
  if (!library.saveTemplate({ ...content, id: crypto.randomUUID(), name }, includeSecrets)) {
    setStatus('Impossible d’enregistrer sur cet appareil.', 'error');
    return false;
  }
  refreshLibrary();
  setStatus(`Modèle « ${name} » enregistré.`, 'success');
  return true;
}

export function initWrite(): void {
  const select = $<HTMLSelectElement>('#content-type');
  select.addEventListener('change', () => showType(currentType()));
  // The browser may restore the previous selection after a reload.
  showType(currentType());

  form().addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });

  // Errors are shown when leaving an edited field and cleared as soon as it is fixed.
  const edited = new WeakSet<EventTarget>();
  const check = (target: EventTarget | null, show: boolean) => {
    const element = target as Control | null;
    const type = currentType();
    const definition = CONTENT_TYPES[type].fields.find((item) => element?.id === `field-${type}-${item.name}`);
    if (!definition) return;
    const message = validate(currentContent())[definition.name] ?? '';
    if (show || !message) showError(type, definition.name, message);
  };
  form().addEventListener('input', (event) => {
    if (event.target) edited.add(event.target);
    hideOutputs();
    check(event.target, false);
  });
  form().addEventListener('focusout', (event) => {
    // An error appearing now would move the button being pressed, and the press would be lost.
    // The buttons of the form check the content themselves.
    if (event.relatedTarget instanceof HTMLButtonElement) return;
    if (event.target && edited.has(event.target)) check(event.target, true);
  });

  $<HTMLInputElement>('#series').addEventListener('change', (event) => {
    $<HTMLInputElement>('#verify').disabled = (event.target as HTMLInputElement).checked;
  });

  $('#show-password').addEventListener('change', (event) => {
    control('wifi', 'password').setAttribute('type', (event.target as HTMLInputElement).checked ? 'text' : 'password');
  });

  $('#add-content').addEventListener('click', addContent);
  $('#show-qr').addEventListener('click', () => void showQr());
  $('#save-template').addEventListener('click', () => void saveTemplate());
  $('#erase').addEventListener('click', () => void emptyTag());
  $('#copy-read').addEventListener('click', readSource);
  $('#copy-write').addEventListener('click', () => void writeCopy());
  $('#sign').addEventListener('change', hideOutputs);
  void refreshSigning();
}
