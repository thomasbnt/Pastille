import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeText,
  describeRecord,
  MIME_BLUETOOTH,
  MIME_WIFI,
  plainText,
  safeHref,
  sameRecords,
  toWriteRecord,
  type RawRecord,
} from '../src/lib/ndef.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

test('only safe schemes become links', () => {
  for (const url of ['https://exemple.fr', 'http://exemple.fr', 'mailto:a@b.fr', 'tel:+33612345678']) {
    assert.equal(safeHref(url), url);
  }
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'pas une url']) {
    assert.equal(safeHref(url), undefined);
  }
});

test('text records are decoded according to their encoding', () => {
  assert.equal(decodeText(bytes('été')), 'été');
  assert.equal(decodeText(new Uint8Array([0x00, 0xe9]), 'utf-16'), 'é');
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0xe9, 0x00]), 'utf-16'), 'é');
});

test('unsafe URL is shown without a link', () => {
  const description = describeRecord({ recordType: 'url', data: bytes('javascript:alert(1)') });
  assert.equal(description.fields[0]?.value, 'javascript:alert(1)');
  assert.equal(description.fields[0]?.href, undefined);
});

test('unknown binary content is shown as hexadecimal', () => {
  const description = describeRecord({
    recordType: 'mime',
    mediaType: 'application/octet-stream',
    data: new Uint8Array([0, 255]),
  });
  assert.equal(description.fields.at(-1)?.value, '00 ff');
});

test('truncated Wi-Fi and Bluetooth payloads do not crash', () => {
  for (const mediaType of [MIME_WIFI, MIME_BLUETOOTH]) {
    const description = describeRecord({ recordType: 'mime', mediaType, data: new Uint8Array([0x10, 0x0e, 0xff]) });
    assert.equal(description.title, mediaType);
  }
});

test('a copy keeps every record, including a smart poster', () => {
  const read: RawRecord[] = [
    { recordType: 'text', encoding: 'utf-8', lang: 'fr', data: bytes('Salut') },
    { recordType: 'url', id: 'lien', data: bytes('https://exemple.fr') },
    { recordType: 'mime', mediaType: 'application/json', data: bytes('{"a":1}') },
    { recordType: 'exemple.fr:type', data: new Uint8Array([1, 2, 3]) },
    {
      recordType: 'smart-poster',
      records: [
        { recordType: 'url', data: bytes('https://exemple.fr') },
        { recordType: ':act', data: new Uint8Array([0]) },
      ],
    },
  ];
  const copy = read.map(toWriteRecord);

  assert.equal(copy[0]?.data, 'Salut');
  assert.equal(copy[1]?.id, 'lien');
  assert.ok(sameRecords(copy, read));
});

test('verification detects a different content', () => {
  const written = [{ recordType: 'text', data: 'A' }];
  assert.ok(sameRecords(written, [{ recordType: 'text', lang: 'en', data: bytes('A') }]));
  assert.ok(!sameRecords(written, [{ recordType: 'text', data: bytes('B') }]));
  assert.ok(!sameRecords(written, []));
});

test('an erased tag is verified as empty', () => {
  assert.ok(sameRecords([{ recordType: 'empty' }], [{ recordType: 'empty' }]));
  assert.ok(sameRecords([{ recordType: 'empty' }], []));
  assert.ok(!sameRecords([{ recordType: 'empty' }], [{ recordType: 'text', data: bytes('A') }]));
});

test('plain text leaves secrets out', () => {
  const text = plainText([
    { title: 'Texte brut', fields: [{ label: 'Texte', value: 'Salut' }] },
    {
      title: 'Wi-Fi',
      fields: [
        { label: 'Réseau', value: 'Maison' },
        { label: 'Sécurité', value: 'Ouvert' },
        { label: 'Mot de passe', value: 'secret', secret: true },
      ],
    },
  ]);
  assert.equal(text, 'Salut\n\nRéseau : Maison\nSécurité : Ouvert');
});
