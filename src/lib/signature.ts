// Signed tags. A signature covers the content and the serial number of the tag (ECDSA P-256).

import { contentFingerprint, toHex, toWriteRecord, type RawRecord, type WriteRecord } from './ndef.ts';

// "effleure" is the former name of the app. It stays in the identifiers written on tags or
// stored on the device, so that existing signatures and data remain readable.
export const RECORD_SIGNATURE = 'effleure:sig';

const VERSION = 1;
const ID_BYTES = 8;
const SIGNATURE_BYTES = 64;
const PUBLIC_KEY_BYTES = 65;
/** Payload of the signature record: version, key identifier, signature. */
export const SIGNATURE_SIZE = 1 + ID_BYTES + SIGNATURE_BYTES;

const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGNING = { name: 'ECDSA', hash: 'SHA-256' } as const;
const KEY_PREFIX = 'effleure-key:';

export interface SigningKey {
  privateKey: CryptoKey;
  /** Raw public key. */
  publicKey: Uint8Array;
}

export interface TrustedKey {
  /** Hexadecimal identifier derived from the public key. */
  id: string;
  name: string;
  /** Raw public key, in base64url. */
  publicKey: string;
}

export type Verification =
  | { status: 'unsigned' }
  | { status: 'valid'; signer: string }
  | { status: 'invalid'; signer: string }
  | { status: 'unknown'; id: string };

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function keyId(publicKey: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(publicKey));
  return toHex(new Uint8Array(digest, 0, ID_BYTES), '');
}

/** The private key cannot be exported: it stays in the browser that created it. */
export async function generateSigningKey(): Promise<SigningKey> {
  const pair = await crypto.subtle.generateKey(ALGORITHM, false, ['sign', 'verify']);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { privateKey: pair.privateKey, publicKey };
}

export const exportPublicKey = (publicKey: Uint8Array): string => KEY_PREFIX + toBase64Url(publicKey);

const importPublicKey = (raw: Uint8Array) =>
  crypto.subtle.importKey('raw', new Uint8Array(raw), ALGORITHM, false, ['verify']);

/** Reads a public key shared as text. Returns null when it is not one. */
export async function parsePublicKey(text: string): Promise<Omit<TrustedKey, 'name'> | null> {
  const value = text.trim();
  if (!value.startsWith(KEY_PREFIX)) return null;
  try {
    const raw = fromBase64Url(value.slice(KEY_PREFIX.length));
    if (raw.length !== PUBLIC_KEY_BYTES) return null;
    await importPublicKey(raw);
    return { id: await keyId(raw), publicKey: toBase64Url(raw) };
  } catch {
    return null;
  }
}

export const withoutSignature = (records: RawRecord[]): RawRecord[] =>
  records.filter((record) => record.recordType !== RECORD_SIGNATURE);

function signedBytes(serialNumber: string, records: WriteRecord[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    new TextEncoder().encode(JSON.stringify(['effleure', VERSION, serialNumber, contentFingerprint(records)])),
  );
}

/** Returns the records followed by their signature, valid for this serial number only. */
export async function signRecords(serialNumber: string, records: WriteRecord[], key: SigningKey): Promise<WriteRecord[]> {
  const signature = await crypto.subtle.sign(SIGNING, key.privateKey, signedBytes(serialNumber, records));
  const id = await keyId(key.publicKey);
  const data = new Uint8Array(SIGNATURE_SIZE);
  data[0] = VERSION;
  data.set(
    Uint8Array.from(id.match(/../g)!, (pair) => parseInt(pair, 16)),
    1,
  );
  data.set(new Uint8Array(signature), 1 + ID_BYTES);
  return [...records, { recordType: RECORD_SIGNATURE, data }];
}

export async function verifyRecords(
  serialNumber: string,
  records: RawRecord[],
  keys: TrustedKey[],
): Promise<Verification> {
  const signatures = records.filter((record) => record.recordType === RECORD_SIGNATURE);
  if (!signatures.length) return { status: 'unsigned' };

  const data = signatures[0]!.data;
  if (signatures.length > 1 || !data || data.length !== SIGNATURE_SIZE || data[0] !== VERSION) {
    return { status: 'invalid', signer: '' };
  }
  const id = toHex(data.subarray(1, 1 + ID_BYTES), '');
  const key = keys.find((item) => item.id === id);
  if (!key) return { status: 'unknown', id };

  try {
    const valid = await crypto.subtle.verify(
      SIGNING,
      await importPublicKey(fromBase64Url(key.publicKey)),
      new Uint8Array(data.subarray(1 + ID_BYTES)),
      signedBytes(serialNumber, withoutSignature(records).map(toWriteRecord)),
    );
    return { status: valid ? 'valid' : 'invalid', signer: key.name };
  } catch {
    return { status: 'invalid', signer: key.name };
  }
}
