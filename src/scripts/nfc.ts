// Web NFC access. A single operation is active at a time.

import type { RawRecord, WriteRecord } from '../lib/ndef.ts';
import { $, scheduleDismissal, setStatus } from './ui.ts';

export interface Reading {
  serialNumber: string;
  records: RawRecord[];
}

export function nfcSupport(): { available: boolean; title: string; reason: string } {
  if (window.isSecureContext && 'NDEFReader' in window) return { available: true, title: '', reason: '' };

  // The user agent only picks the wording: availability relies on feature detection.
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    return {
      available: false,
      title: 'Écriture impossible sur iPhone',
      reason:
        'Safari ne donne pas accès au NFC : écris les tags avec Chrome sur Android. Un iPhone XS ou plus récent lit en revanche ces tags en les approchant : texte, lien, appel, e-mail, SMS, position, contact et événement.',
    };
  }
  if (!/Android/i.test(navigator.userAgent)) {
    return {
      available: false,
      title: 'Pas de NFC sur cet appareil',
      reason: 'Sur ordinateur, tu peux seulement parcourir l’app. Pour lire et écrire, ouvre-la dans Chrome sur Android.',
    };
  }
  return {
    available: false,
    title: window.isSecureContext ? 'Navigateur non compatible' : 'Adresse non sécurisée',
    reason: window.isSecureContext
      ? 'Le NFC ne fonctionne pas ici : ouvre l’app dans Chrome.'
      : 'Le NFC exige HTTPS ou http://localhost.',
  };
}

const ERRORS: Record<string, string> = {
  NotAllowedError: 'Accès au NFC refusé. Autorise-le dans les réglages du site.',
  NotSupportedError: 'NFC absent ou incompatible sur cet appareil.',
  NotReadableError: 'Impossible d’utiliser le NFC. Vérifie qu’il est activé dans les réglages Android.',
  NetworkError: 'Échange interrompu : garde le tag immobile contre le téléphone, puis recommence.',
};

/** Writing fails with vague errors, whatever the cause. */
const WRITE_ERRORS: Record<string, string> = {
  NotAllowedError: 'Écriture refusée. Vérifie l’autorisation NFC du site ; le tag peut aussi être verrouillé.',
  NotSupportedError: 'Écriture impossible : tag verrouillé, trop petit ou non compatible, ou NFC absent.',
  NetworkError:
    'Écriture interrompue. Garde le tag immobile. Si cela persiste, il est peut-être verrouillé, protégé par mot de passe ou trop petit.',
};

/** An error whose message is ready to be shown. */
class NfcError extends Error {}

async function writing(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
  } catch (error) {
    const message = error instanceof Error ? WRITE_ERRORS[error.name] : undefined;
    throw message ? new NfcError(message) : error;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof NfcError) return error.message;
  if (error instanceof Error) return ERRORS[error.name] ?? `Erreur : ${error.message}`;
  return 'Erreur inconnue.';
}

let current: AbortController | null = null;

/** Runs an NFC operation, cancelling the previous one. */
export async function runOperation(task: (signal: AbortSignal) => Promise<void>): Promise<void> {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  const stop = $<HTMLButtonElement>('#stop');
  stop.hidden = false;
  try {
    await task(controller.signal);
  } catch (error) {
    if (!controller.signal.aborted) setStatus(errorMessage(error), 'error');
  } finally {
    // Releases the reader once the task is over.
    controller.abort();
    if (current === controller) {
      current = null;
      stop.hidden = true;
      // The last message gets its full delay once the operation is over.
      scheduleDismissal();
    }
  }
}

export function stopOperation(): void {
  if (!current) return;
  current.abort();
  setStatus('Opération arrêtée.');
}

function toRawRecord(record: NDEFRecord): RawRecord {
  const raw: RawRecord = { recordType: record.recordType };
  if (record.mediaType) raw.mediaType = record.mediaType;
  if (record.id) raw.id = record.id;
  if (record.encoding) raw.encoding = record.encoding;
  if (record.lang) raw.lang = record.lang;
  if (record.data) {
    const { buffer, byteOffset, byteLength } = record.data;
    raw.data = new Uint8Array(buffer, byteOffset, byteLength).slice();
  }
  if (record.recordType === 'smart-poster') {
    raw.records = (record.toRecords?.() ?? []).map(toRawRecord);
  }
  return raw;
}

/**
 * Listens for tags until the handler returns true or the signal is aborted.
 * Handler errors are reported and listening continues. Tags approached while the
 * handler is still running are ignored.
 */
export async function listen(
  signal: AbortSignal,
  onReading: (reading: Reading, reader: NDEFReader) => boolean | void | Promise<boolean | void>,
): Promise<void> {
  signal.throwIfAborted();
  // The scan stops with the operation, but also as soon as this call is over.
  const scan = new AbortController();
  signal.addEventListener('abort', () => scan.abort(signal.reason), { once: true });

  const reader = new NDEFReader();
  let busy = false;
  const done = new Promise<void>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    reader.onreading = async ({ serialNumber, message }) => {
      if (busy || scan.signal.aborted) return;
      busy = true;
      try {
        const reading = { serialNumber, records: message.records.map(toRawRecord) };
        if (await onReading(reading, reader)) {
          scan.abort();
          resolve();
        }
      } catch (error) {
        if (!signal.aborted) setStatus(errorMessage(error), 'error');
      } finally {
        busy = false;
      }
    };
    reader.onreadingerror = () => {
      setStatus('Tag illisible : format non pris en charge ou tag non formaté en NDEF.', 'error');
    };
  });
  // The rejection is observed even if scan() fails first.
  done.catch(() => {});
  try {
    await reader.scan({ signal: scan.signal });
    await done;
  } finally {
    scan.abort();
  }
}

export async function readOnce(signal: AbortSignal): Promise<Reading> {
  let result: Reading | undefined;
  await listen(signal, (reading) => {
    result = reading;
    return true;
  });
  return result!;
}

export async function write(records: WriteRecord[], signal: AbortSignal, reader = new NDEFReader()): Promise<void> {
  await writing(() =>
    reader.write({ records: records as unknown as NDEFRecordInit[] }, { signal, overwrite: true }),
  );
}
