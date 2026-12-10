import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fromBase32,
  hashPassword,
  hasProtection,
  parseProtection,
  toBase32,
  totp,
  verifyPassword,
  verifyTotp,
} from '../src/lib/auth.ts';

// Secret and vectors from RFC 6238, appendix B (SHA-1).
const secret = toBase32(new TextEncoder().encode('12345678901234567890'));

test('base32 survives a round trip', () => {
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  for (let length = 0; length < 12; length++) {
    const bytes = Uint8Array.from({ length }, (_, index) => (index * 97 + 200) % 256);
    assert.deepEqual(fromBase32(toBase32(bytes)), bytes);
  }
  assert.throws(() => fromBase32('1!'));
});

test('one-time codes match RFC 6238', async () => {
  const vectors: [number, string][] = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [20000000000, '65353130'],
  ];
  for (const [seconds, code] of vectors) assert.equal(await totp(secret, seconds * 1000, 8), code);
});

test('a one-time code is accepted one step around its time only', async () => {
  const time = 1_111_111_109_000;
  const code = await totp(secret, time);
  assert.equal(await verifyTotp(secret, code, time + 30_000), true);
  assert.equal(await verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, time), true);
  assert.equal(await verifyTotp(secret, code, time + 90_000), false);
  assert.equal(await verifyTotp(secret, '', time), false);
});

test('only the right password is accepted and it is not stored', async () => {
  const record = await hashPassword('mot de passe', 1000);
  assert.equal(await verifyPassword('mot de passe', record), true);
  assert.equal(await verifyPassword('mot de Passe', record), false);
  assert.ok(!JSON.stringify(record).includes('mot de passe'));
});

test('corrupted protection settings are treated as none', () => {
  for (const text of [null, 'non', '[]', '{"password":{"salt":1},"totp":3,"passkeys":[null]}']) {
    assert.equal(hasProtection(parseProtection(text)), false, String(text));
  }
  assert.equal(hasProtection(parseProtection('{"totp":"ABCD"}')), true);
  const password = (iterations: number) =>
    parseProtection(JSON.stringify({ password: { salt: 'a', hash: 'b', iterations } })).password;
  assert.equal(password(0), undefined);
  assert.equal(password(1.5), undefined);
  assert.ok(password(600_000));
});
