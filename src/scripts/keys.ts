// The signing key lives in IndexedDB, which can store a non-exportable CryptoKey.

import { generateSigningKey, type SigningKey } from '../lib/signature.ts';

const DATABASE = 'effleure';
const STORE = 'keys';
const ID = 'signing';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** Returns null when there is no key or when storage is unavailable. */
export async function loadSigningKey(): Promise<SigningKey | null> {
  try {
    return ((await run('readonly', (store) => store.get(ID))) as SigningKey | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function createSigningKey(): Promise<void> {
  const key = await generateSigningKey();
  await run('readwrite', (store) => store.put(key, ID));
  // Asks the browser not to evict the key when it runs short of space.
  await navigator.storage?.persist?.();
}

export async function deleteSigningKey(): Promise<void> {
  await run('readwrite', (store) => store.delete(ID));
}
