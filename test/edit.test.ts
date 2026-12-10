import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editableContents } from '../src/lib/edit.ts';
import { EXAMPLES } from '../src/lib/examples.ts';
import type { RawRecord, WriteRecord } from '../src/lib/ndef.ts';
import { buildRecord, type Content } from '../src/lib/payloads.ts';

const encoder = new TextEncoder();

/** The record as the browser would report it after writing. */
function read({ recordType, mediaType, data }: WriteRecord): RawRecord {
  return { recordType, mediaType, data: typeof data === 'string' ? encoder.encode(data) : (data as Uint8Array) };
}

const link = (url: string) => read({ recordType: 'url', data: url });

test('a tag written by the form can be edited without loss', () => {
  const contents: Content[] = [
    ...EXAMPLES.map((example) => example.content),
    { type: 'text', values: { text: 'Bonjour' } },
    { type: 'bluetooth', values: { mac: 'AA:BB:CC:DD:EE:FF', name: 'Enceinte' } },
    { type: 'custom', values: { mediaType: 'application/json', data: '{"a":1}' } },
  ];
  for (const content of contents) {
    const result = editableContents([read(buildRecord(content))]);
    assert.equal(result?.contents[0]?.type, content.type, content.type);
    assert.equal(result?.lossy, false, content.type);
  }
});

test('several records keep their order', () => {
  const records = [link('https://a.fr'), read(buildRecord({ type: 'app', values: { packageName: 'a.b' } }))];
  assert.deepEqual(
    editableContents(records)?.contents.map((content) => content.type),
    ['url', 'app'],
  );
});

test('a link the specific form cannot reproduce stays a plain link', () => {
  const url = 'mailto:a@b.fr?cc=c@d.fr';
  assert.deepEqual(editableContents([link(url)]), { contents: [{ type: 'url', values: { url } }], lossy: false });
});

test('a contact with extra properties is flagged as lossy', () => {
  const data = encoder.encode('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:A\r\nNOTE:x\r\nEND:VCARD\r\n');
  assert.equal(editableContents([{ recordType: 'mime', mediaType: 'text/vcard', data }])?.lossy, true);
});

test('an older tag holding the link itself loads in its form and is upgraded', () => {
  assert.deepEqual(editableContents([link('tel:+33612345678')]), {
    contents: [{ type: 'tel', values: { number: '+33612345678' } }],
    lossy: true,
  });
});

test('content without a form equivalent cannot be edited', () => {
  assert.equal(editableContents([{ recordType: 'mime', mediaType: 'image/png', data: new Uint8Array([1]) }]), null);
  assert.equal(editableContents([link('javascript:alert(1)')]), null);
  assert.equal(editableContents([{ recordType: 'empty' }]), null);
});
