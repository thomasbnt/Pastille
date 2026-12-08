// "Lire" panel: continuous scan, signature check, actions on the content, tag naming and history.

import { editableContents, type Editable } from '../lib/edit.ts';
import { describeRecord, plainText, type Description, type RawRecord } from '../lib/ndef.ts';
import {
  keyId,
  toBase64Url,
  verifyRecords,
  withoutSignature,
  type TrustedKey,
  type Verification,
} from '../lib/signature.ts';
import { loadSigningKey } from './keys.ts';
import { refreshLibrary } from './library.ts';
import { listen, runOperation, stopOperation, type Reading } from './nfc.ts';
import { $, copyText, library, renderRecords, setStatus } from './ui.ts';

let last: { serialNumber: string; records: RawRecord[]; descriptions: Description[] } = {
  serialNumber: '',
  records: [],
  descriptions: [],
};

/** Other trusted signers, plus this device. */
async function knownKeys(): Promise<TrustedKey[]> {
  const keys = library.trustedKeys();
  const own = await loadSigningKey();
  if (own) {
    keys.unshift({ id: await keyId(own.publicKey), name: 'ce téléphone', publicKey: toBase64Url(own.publicKey) });
  }
  return keys;
}

const MESSAGES: Record<Verification['status'], (result: Verification) => string> = {
  valid: (result) => `Signature valide, par ${(result as { signer: string }).signer}.`,
  invalid: () => 'Signature invalide : contenu modifié, ou copié depuis un autre tag.',
  unknown: (result) => `Signé avec une clé inconnue (${(result as { id: string }).id}).`,
  unsigned: () => 'Contenu non signé.',
};

function showSignature(result: Verification, hasKeys: boolean): void {
  const badge = $('#read-signature');
  // "Not signed" only matters to someone who uses signatures.
  badge.hidden = result.status === 'unsigned' && !hasKeys;
  badge.dataset.status = result.status;
  badge.textContent = MESSAGES[result.status](result);
}

async function onReading({ serialNumber, records }: Reading): Promise<void> {
  const content = withoutSignature(records);
  const descriptions = content.map(describeRecord);
  const keys = await knownKeys();
  const verification = await verifyRecords(serialNumber, records, keys);
  last = { serialNumber, records: content, descriptions };

  const name = library.tagName(serialNumber);
  $('#read-title').textContent = name || 'Tag scanné';
  $('#read-serial').textContent = serialNumber
    ? `Numéro de série : ${serialNumber}`
    : 'Ce tag ne communique pas de numéro de série.';
  showSignature(verification, keys.length > 0);
  $('#read-records').replaceChildren(...renderRecords(descriptions));
  $('#edit-content').hidden = !editableContents(content);
  $('#read-actions').hidden = !content.some((record) => record.recordType !== 'empty');
  // Without a serial number, the scanned tag cannot be told apart from another one.
  $('#empty-scanned').hidden = !serialNumber;
  $<HTMLFormElement>('#name-form').hidden = !serialNumber;
  $<HTMLInputElement>('#tag-name').value = name;
  $('#read-result').hidden = false;

  library.addHistory({ date: new Date().toISOString(), serialNumber, records: descriptions });
  refreshLibrary();
  navigator.vibrate?.(80);
  setStatus('Tag lu. Approche un autre tag ou arrête le scan.', 'success');
}

export function initRead(
  onRewrite: (records: RawRecord[]) => void,
  onEmpty: (scanned: { serialNumber: string; label: string }) => Promise<boolean>,
  onEdit: (editable: Editable) => void,
): void {
  $('#scan').addEventListener('click', () => {
    void runOperation(async (signal) => {
      setStatus('Approche un tag du dos du téléphone.', 'wait');
      await listen(signal, onReading);
    });
  });

  $('#copy-text').addEventListener('click', () => {
    const text = plainText(last.descriptions);
    if (text) void copyText(text, 'Contenu copié (sans les mots de passe).');
    else setStatus('Aucun texte à copier.', 'error');
  });
  $('#edit-content').addEventListener('click', () => {
    const editable = editableContents(last.records);
    if (!editable) return;
    stopOperation();
    onEdit(editable);
  });
  $('#rewrite').addEventListener('click', () => {
    stopOperation();
    onRewrite(last.records);
  });
  $('#empty-scanned').addEventListener('click', async () => {
    // Another tag scanned during the confirmation must not become the target.
    stopOperation();
    const { serialNumber } = last;
    const name = library.tagName(serialNumber);
    if (await onEmpty({ serialNumber, label: name ? `« ${name} »` : serialNumber })) {
      // The content shown no longer exists.
      $('#read-result').hidden = true;
    }
  });

  $<HTMLFormElement>('#name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $<HTMLInputElement>('#tag-name').value;
    if (!library.setTagName(last.serialNumber, name)) {
      setStatus('Impossible d’enregistrer sur cet appareil.', 'error');
      return;
    }
    $('#read-title').textContent = name.trim() || 'Tag scanné';
    refreshLibrary();
    setStatus(name.trim() ? 'Nom enregistré.' : 'Tag retiré de l’inventaire.', 'success');
  });
}
