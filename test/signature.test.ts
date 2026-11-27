import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RawRecord, WriteRecord } from '../src/lib/ndef.ts';
import {
  exportPublicKey,
  generateSigningKey,
  parsePublicKey,
  RECORD_SIGNATURE,
  signRecords,
  verifyRecords,
  withoutSignature,
} from '../src/lib/signature.ts';

/** What the browser reports after reading a written record. */
function asRead(record: WriteRecord): RawRecord {
  const { data } = record;
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : (data as Uint8Array);
  return {
    recordType: record.recordType,
    ...(record.mediaType ? { mediaType: record.mediaType } : {}),
    ...(record.recordType === 'text' ? { encoding: 'utf-8', lang: 'fr' } : {}),
    data: bytes,
  };
}

const content: WriteRecord[] = [
  { recordType: 'text', data: 'Bonjour' },
  { recordType: 'mime', mediaType: 'application/json', data: new TextEncoder().encode('{}') },
];

async function setup() {
  const key = await generateSigningKey();
  const trusted = { ...(await parsePublicKey(exportPublicKey(key.publicKey)))!, name: 'Moi' };
  const tag = (await signRecords('04:aa', content, key)).map(asRead);
  return { trusted, tag };
}

test('a signed tag is recognised', async () => {
  const { trusted, tag } = await setup();
  assert.equal(tag.at(-1)?.recordType, RECORD_SIGNATURE);
  assert.deepEqual(await verifyRecords('04:aa', tag, [trusted]), { status: 'valid', signer: 'Moi' });
  assert.equal(withoutSignature(tag).length, content.length);
});

test('a modified content or another tag invalidates the signature', async () => {
  const { trusted, tag } = await setup();
  const changed = [asRead({ recordType: 'text', data: 'Bonsoir' }), ...tag.slice(1)];
  const added = [asRead({ recordType: 'url', data: 'https://a.fr' }), ...tag];
  for (const records of [changed, added, tag.slice(1), [...tag, tag.at(-1)!]]) {
    assert.equal((await verifyRecords('04:aa', records, [trusted])).status, 'invalid');
  }
  assert.equal((await verifyRecords('04:bb', tag, [trusted])).status, 'invalid');
});

test('missing signatures and unknown keys are told apart', async () => {
  const { trusted, tag } = await setup();
  assert.deepEqual(await verifyRecords('04:aa', withoutSignature(tag), [trusted]), { status: 'unsigned' });
  assert.deepEqual(await verifyRecords('04:aa', tag, []), { status: 'unknown', id: trusted.id });
});

test('only a public key is accepted as one', async () => {
  for (const text of ['', 'bonjour', 'effleure-key:abc', 'effleure-key:!!']) {
    assert.equal(await parsePublicKey(text), null, text);
  }
});
