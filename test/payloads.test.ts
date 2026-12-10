import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeBluetooth, decodeVcard, decodeWifi, describeRecord, toHex, type WriteRecord } from '../src/lib/ndef.ts';
import {
  buildRecord,
  CONTENT_TYPES,
  contentFromShare,
  encodeBluetooth,
  encodeVcard,
  encodeWifi,
  estimateSize,
  normalizeUrl,
  qrText,
  validate,
  type Content,
  type ContentType,
} from '../src/lib/payloads.ts';

const samples: Record<ContentType, Content['values']> = {
  text: { text: 'Bonjour' },
  page: { text: 'Bonjour à tous' },
  url: { url: 'exemple.fr' },
  tel: { number: '+33 6 12 34 56 78' },
  email: { address: 'nom@exemple.fr', subject: 'Un objet', body: 'a & b' },
  sms: { number: '0612345678', body: 'Salut' },
  geo: { latitude: '48,8566', longitude: '2.3522' },
  wifi: { ssid: 'Maison', security: 'wpa2', password: 'motdepasse' },
  bluetooth: { mac: 'aa-bb-cc-dd-ee-ff', name: 'Enceinte' },
  contact: { name: 'Camille Martin', phone: '06 12 34 56 78', email: 'c@exemple.fr' },
  event: { title: 'Atelier', start: '2026-12-10T14:30', end: '', location: 'Salle 2', notes: '' },
  app: { packageName: 'org.mozilla.firefox' },
  custom: { mediaType: 'application/json', data: '{"a":1}' },
};

test('every content type accepts a valid sample and builds a record', () => {
  for (const type of Object.keys(CONTENT_TYPES) as ContentType[]) {
    const content = { type, values: samples[type] };
    assert.deepEqual(validate(content), {}, type);
    assert.ok(buildRecord(content).recordType, type);
  }
});

test('URI content types produce the expected URI', () => {
  const uri = (type: ContentType) => buildRecord({ type, values: samples[type] }).data;
  assert.equal(uri('page'), 'https://pastille.thomasbnt.dev/t/#Bonjour+%C3%A0+tous');
  assert.equal(uri('url'), 'https://exemple.fr');
  // Android opens nothing for these links on a tag: they go through the action page.
  const action = 'https://pastille.thomasbnt.dev/a/#';
  assert.equal(uri('tel'), `${action}tel:+33612345678`);
  assert.equal(uri('email'), `${action}mailto:nom@exemple.fr?subject=Un%20objet&body=a%20%26%20b`);
  assert.equal(uri('sms'), `${action}sms:0612345678?body=Salut`);
  assert.equal(uri('geo'), `${action}geo:48.8566,2.3522`);
  assert.equal(
    uri('contact'),
    'https://pastille.thomasbnt.dev/c/#n=Camille+Martin&t=0612345678&e=c@exemple.fr',
  );
  assert.equal(uri('event'), 'https://pastille.thomasbnt.dev/e/#t=Atelier&s=2026-12-10T14:30&l=Salle+2');
});

test('an event needs a real date and an end after its start', () => {
  const errors = (values: Record<string, string>) =>
    validate({ type: 'event', values: { title: 'A', start: '2026-12-10T14:30', ...values } });
  assert.deepEqual(errors({}), {});
  assert.ok(errors({ start: '2026-02-30T10:00' }).start);
  assert.ok(errors({ start: '10/12/2026' }).start);
  assert.ok(errors({ end: '2026-12-10T14:00' }).end);
  assert.deepEqual(errors({ end: '2026-12-10T16:00' }), {});
});

test('a contact opened from any link cannot slip in another vCard property', () => {
  const vcard = encodeVcard({ name: 'A', email: 'a@b.fr\r\nTEL:0899', phone: '06\n12', url: 'javascript:alert(1)' });
  assert.equal(vcard.match(/^TEL/gm)?.length, 1);
  assert.match(vcard, /^EMAIL:a@b.frTEL:0899\r$/m);
  assert.match(vcard, /^TEL;TYPE=CELL:0612\r$/m);
  assert.ok(!vcard.includes('URL:'));
});

test('a host with a port is not mistaken for a scheme', () => {
  assert.equal(normalizeUrl('exemple.fr:8080/page'), 'https://exemple.fr:8080/page');
  assert.equal(normalizeUrl('spotify:track:1'), 'spotify:track:1');
});

test('invalid values are rejected', () => {
  const invalid: [ContentType, Content['values'], string][] = [
    ['text', { text: '  ' }, 'text'],
    ['url', { url: 'javascript:alert(1)' }, 'url'],
    ['tel', { number: 'abc' }, 'number'],
    ['email', { address: 'a@b.fr?bcc=x@y.fr' }, 'address'],
    ['geo', { latitude: '91', longitude: '0' }, 'latitude'],
    ['wifi', { ssid: 'x', security: 'wpa2', password: 'court' }, 'password'],
    ['wifi', { ssid: 'é'.repeat(17), security: 'open' }, 'ssid'],
    ['bluetooth', { mac: 'AA:BB' }, 'mac'],
    ['app', { packageName: 'firefox' }, 'packageName'],
    ['custom', { mediaType: 'application/json', data: '{' }, 'data'],
  ];
  for (const [type, values, field] of invalid) {
    assert.ok(validate({ type, values })[field], `${type} ${field}`);
  }
});

test('Wi-Fi payload survives a round trip', () => {
  assert.deepEqual(decodeWifi(encodeWifi('Café', 'motdepasse', false)), {
    ssid: 'Café',
    password: 'motdepasse',
    open: false,
  });
  assert.deepEqual(decodeWifi(encodeWifi('Invités', 'ignoré', true)), { ssid: 'Invités', password: '', open: true });
});

test('Wi-Fi payload follows the WSC layout', () => {
  assert.equal(
    toHex(encodeWifi('AB', '12345678', false), ''),
    '100e002d' +
      '1026000101' +
      '104500024142' +
      '100300020020' +
      '100f00020008' +
      '102700083132333435363738' +
      '10200006ffffffffffff',
  );
});

test('Bluetooth payload stores the address in reverse order', () => {
  const payload = encodeBluetooth('AA:BB:CC:DD:EE:FF', 'Hi');
  assert.equal(toHex(payload, ''), '0c00ffeeddccbbaa03094869');
  assert.deepEqual(decodeBluetooth(payload), { mac: 'AA:BB:CC:DD:EE:FF', name: 'Hi' });
});

test('vCard escapes special characters', () => {
  const decoded = decodeVcard(encodeVcard({ name: 'Martin; Camille', org: 'A, B \\ C' }));
  assert.equal(decoded.name, 'Martin; Camille');
  assert.equal(decoded.org, 'A, B \\ C');
});

test('a line break in a value cannot add a vCard property', () => {
  const card = encodeVcard({ name: 'A\r\nTEL:999' });
  assert.equal(decodeVcard(card).phone, '');
});

test('size matches the NDEF layout', () => {
  // Record header (3) + type "U" (1) + prefix byte and "a.fr" (5) + envelope (3).
  const record: WriteRecord = { recordType: 'url', data: 'https://a.fr' };
  assert.equal(estimateSize([record]), 12);
  assert.ok(estimateSize([{ recordType: 'text', data: 'x'.repeat(300) }]) > 300);
});

test('QR text is available only for types with a standard equivalent', () => {
  assert.equal(
    qrText({ type: 'wifi', values: { ssid: 'a;b', security: 'wpa2', password: 'p:w\\d' } }),
    'WIFI:T:WPA;S:a\\;b;P:p\\:w\\\\d;;',
  );
  for (const type of ['bluetooth', 'app', 'custom'] as const) {
    assert.equal(qrText({ type, values: samples[type] }), null);
  }
});

test('a written record is described with its secret flagged', () => {
  const record = buildRecord({ type: 'wifi', values: samples.wifi });
  const description = describeRecord({
    recordType: 'mime',
    mediaType: record.mediaType,
    data: record.data as Uint8Array,
  });
  assert.equal(description.title, 'Wi-Fi');
  assert.equal(description.fields.find((field) => field.secret)?.value, 'motdepasse');
});

test('shared data becomes a link or a text', () => {
  const share = (query: string) => contentFromShare(new URLSearchParams(query));
  assert.deepEqual(share('url=https%3A%2F%2Fa.fr'), { type: 'url', values: { url: 'https://a.fr' } });
  assert.deepEqual(share('title=T&text=https%3A%2F%2Fa.fr'), { type: 'url', values: { url: 'https://a.fr' } });
  assert.deepEqual(share('text=Voir+https%3A%2F%2Fa.fr'), { type: 'page', values: { text: 'Voir https://a.fr' } });
  assert.deepEqual(share('title=Titre'), { type: 'page', values: { text: 'Titre' } });
  assert.equal(share(''), null);
  assert.equal(share('autre=1'), null);
});
