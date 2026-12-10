// Secrets that protect writing in this app: password and one-time codes (RFC 6238).
// The checks run on the device: they cannot stop another NFC app from writing on a tag.

import { fromBase64Url, toBase64Url } from './signature.ts';

export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_ITERATIONS = 600_000;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_MS = 30_000;

export interface PasswordRecord {
  salt: string;
  hash: string;
  iterations: number;
}

export interface PasskeyRecord {
  /** Credential identifier, in base64url. */
  id: string;
  added: string;
}

export interface Protection {
  password?: PasswordRecord;
  totp?: string;
  passkeys: PasskeyRecord[];
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize()), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, 256);
  return toBase64Url(new Uint8Array(bits));
}

/** Only a salted hash of the password is kept. */
export async function hashPassword(password: string, iterations = PASSWORD_ITERATIONS): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toBase64Url(salt), hash: await derive(password, salt, iterations), iterations };
}

export async function verifyPassword(password: string, record: PasswordRecord): Promise<boolean> {
  return (await derive(password, fromBase64Url(record.salt), record.iterations)) === record.hash;
}

export function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let text = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xfff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += BASE32[(value >>> bits) & 31];
    }
  }
  if (bits) text += BASE32[(value << (5 - bits)) & 31];
  return text;
}

export function fromBase32(text: string): Uint8Array<ArrayBuffer> {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of text.toUpperCase().replace(/[\s=]/g, '')) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error('Clé base32 invalide');
    value = ((value << 5) | index) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return new Uint8Array(bytes);
}

export const generateTotpSecret = (): string => toBase32(crypto.getRandomValues(new Uint8Array(20)));

export async function totp(secret: string, time: number, digits = 6): Promise<string> {
  const key = await crypto.subtle.importKey('raw', fromBase32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(Math.floor(time / TOTP_STEP_MS)));
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, counter.buffer));
  const offset = mac.getUint8(mac.byteLength - 1) & 15;
  const code = (mac.getUint32(offset) & 0x7fffffff) % 10 ** digits;
  return String(code).padStart(digits, '0');
}

/** One step of clock drift is accepted on each side. */
export async function verifyTotp(secret: string, code: string, time = Date.now()): Promise<boolean> {
  const value = code.replace(/\s/g, '');
  for (const step of [0, -1, 1]) {
    if ((await totp(secret, time + step * TOTP_STEP_MS)) === value) return true;
  }
  return false;
}

export const otpauthUri = (secret: string): string =>
  `otpauth://totp/Pastille?secret=${secret}&issuer=Pastille&algorithm=SHA1&digits=6&period=30`;

const isObject = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input);

/** Missing or corrupted settings mean no protection. */
export function parseProtection(text: string | null): Protection {
  const result: Protection = { passkeys: [] };
  let data: unknown;
  try {
    data = JSON.parse(text ?? '{}');
  } catch {
    return result;
  }
  if (!isObject(data)) return result;

  const { password, totp: secret, passkeys } = data;
  if (
    isObject(password) &&
    typeof password.salt === 'string' &&
    typeof password.hash === 'string' &&
    typeof password.iterations === 'number' &&
    // Below this, the hash would be weak, and zero would make every attempt fail.
    Number.isInteger(password.iterations) &&
    password.iterations >= 100_000
  ) {
    result.password = { salt: password.salt, hash: password.hash, iterations: password.iterations };
  }
  if (typeof secret === 'string' && secret) result.totp = secret;
  if (Array.isArray(passkeys)) {
    result.passkeys = passkeys.filter(
      (item): item is PasskeyRecord => isObject(item) && typeof item.id === 'string' && typeof item.added === 'string',
    );
  }
  return result;
}

export const hasProtection = ({ password, totp: secret, passkeys }: Protection): boolean =>
  Boolean(password || secret || passkeys.length);
