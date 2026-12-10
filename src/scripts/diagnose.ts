// "Tester un tag": reads the tag, writes a test content, reads it back, then puts the original
// content back. Web NFC gives neither the chip model nor its capacity: the size is an estimate.

import { sameRecords, toWriteRecord, type DetailField, type RawRecord, type WriteRecord } from '../lib/ndef.ts';
import { describeSize } from '../lib/payloads.ts';
import { authorizeLoss } from './auth.ts';
import { errorMessage, listen, runOperation, write } from './nfc.ts';
import { $, renderRecords, setStatus } from './ui.ts';
import { loadCopy } from './write.ts';

interface Report {
  serialNumber: string;
  raw: RawRecord[];
  original: WriteRecord[];
  writeError?: string;
  readBack?: boolean;
  restored?: boolean;
}

function render(report: Report): void {
  const { serialNumber, original, writeError, readBack, restored } = report;
  const filled = original.filter((record) => record.recordType !== 'empty');
  const fields: DetailField[] = [
    { label: 'Lecture', value: 'Réussie' },
    {
      label: 'Numéro de série',
      value: serialNumber || 'Aucun : ce tag ne peut être ni signé, ni écrit en série, ni rangé dans Mes tags.',
    },
    {
      label: 'Contenu d’origine',
      value: filled.length ? `${filled.length} enregistrement(s). ${describeSize(filled)}` : 'Vide.',
    },
    { label: 'Écriture', value: writeError ? `Refusée. ${writeError}` : 'Acceptée' },
  ];
  if (!writeError) {
    fields.push({
      label: 'Relecture',
      value:
        readBack === undefined ? 'Non faite' : readBack ? 'Conforme' : 'Différente : la mémoire du tag n’est pas fiable.',
    });
    fields.push({
      label: 'Contenu d’origine remis',
      value: restored ? 'Oui' : 'Non : il est prêt dans « Copier un tag » pour l’écrire à nouveau.',
    });
  }
  $('#diagnose-result').replaceChildren(...renderRecords([{ title: 'Résultat du test', fields }]));
}

async function diagnose(signal: AbortSignal): Promise<void> {
  const test: WriteRecord[] = [{ recordType: 'text', lang: 'fr', data: `Test Pastille ${crypto.randomUUID()}` }];
  let report: Report | undefined;

  setStatus('Approche le tag et garde-le immobile jusqu’à la fin.', 'wait');
  await listen(signal, async ({ serialNumber, records }, reader) => {
    report = { serialNumber, raw: records, original: records.map(toWriteRecord) };
    try {
      await write(test, signal, reader);
    } catch (error) {
      if (signal.aborted) throw error;
      report.writeError = errorMessage(error);
    }
    return true;
  });
  if (!report) return;
  if (report.writeError) {
    render(report);
    setStatus('Test terminé : ce tag se lit mais refuse l’écriture.', 'error');
    return;
  }

  const current = report;
  const original: WriteRecord[] = current.original.length ? current.original : [{ recordType: 'empty' }];
  try {
    setStatus('Test écrit. Retire le tag, puis rapproche-le pour le vérifier et remettre son contenu.', 'wait');
    await listen(signal, async (next, reader) => {
      if (current.serialNumber && next.serialNumber !== current.serialNumber) {
        setStatus('Ce n’est pas le tag testé. Rapproche le bon tag.', 'error');
        return false;
      }
      current.readBack ??= sameRecords(test, next.records);
      try {
        await write(original, signal, reader);
      } catch (error) {
        if (signal.aborted) throw error;
        setStatus(`${errorMessage(error)} Rapproche le tag pour remettre son contenu.`, 'error');
        return false;
      }
      current.restored = true;
      return true;
    });
  } finally {
    render(current);
    if (!current.restored) {
      // Nothing is lost: the original content can still be written from "Copier un tag".
      if (current.raw.length) loadCopy(current.raw);
      setStatus('Test interrompu : le tag contient le texte de test. Son contenu d’origine reste à réécrire.', 'error');
    }
  }
  navigator.vibrate?.(80);
  setStatus(
    current.readBack ? 'Test réussi : le tag lit et écrit correctement.' : 'Test terminé : la relecture diffère.',
    current.readBack ? 'success' : 'error',
  );
}

export function initDiagnose(): void {
  $('#diagnose').addEventListener('click', async () => {
    const confirmed = await authorizeLoss(
      'Tester le tag ?',
      'Son contenu est remplacé un instant par un texte de test, puis remis. Garde le tag à portée jusqu’à la fin.',
      'Glisser pour tester',
    );
    if (confirmed) await runOperation(diagnose);
  });
}
