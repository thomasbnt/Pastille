import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportPublicKey, generateSigningKey, parsePublicKey } from '../src/lib/signature.ts';
import { backupKeys, createLibrary, HISTORY_LIMIT, type KeyValueStore } from '../src/lib/storage.ts';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

test('corrupted or unexpected data is treated as empty', () => {
  const library = createLibrary(
    memoryStore({
      'effleure.inventory': 'pas du JSON',
      'effleure.history': '{"a":1}',
      'effleure.templates': '[null, 3, {"id":"1","name":"x","type":"inconnu","values":{}}]',
    }),
  );
  assert.deepEqual(library.inventory(), []);
  assert.deepEqual(library.history(), []);
  assert.deepEqual(library.templates(), []);
});

test('a tag can be named, renamed and removed', () => {
  const library = createLibrary(memoryStore());
  library.setTagName('04:aa', 'Salon');
  library.setTagName('04:aa', 'Bureau');
  assert.equal(library.tagName('04:aa'), 'Bureau');
  assert.equal(library.inventory().length, 1);
  library.setTagName('04:aa', '');
  assert.deepEqual(library.inventory(), []);
  assert.equal(library.setTagName('', 'Sans numéro'), false);
});

test('history is limited and never stores secrets', () => {
  const store = memoryStore();
  const library = createLibrary(store);
  for (let index = 0; index < HISTORY_LIMIT + 5; index++) {
    library.addHistory({
      date: new Date(index).toISOString(),
      serialNumber: String(index),
      records: [{ title: 'Wi-Fi', fields: [{ label: 'Mot de passe', value: 'tres-secret', secret: true }] }],
    });
  }
  assert.equal(library.history().length, HISTORY_LIMIT);
  assert.equal(library.history()[0]?.serialNumber, String(HISTORY_LIMIT + 4));
  assert.ok(!store.data.get('effleure.history')?.includes('tres-secret'));
});

test('a template keeps the password only on request', () => {
  const library = createLibrary(memoryStore());
  const template = { id: '1', name: 'Invités', type: 'wifi' as const, values: { ssid: 'x', password: 'secret123' } };

  library.saveTemplate(template, false);
  assert.equal(library.templates()[0]?.values.password, undefined);

  library.saveTemplate({ ...template, id: '2' }, true);
  assert.equal(library.templates().length, 1);
  assert.equal(library.templates()[0]?.values.password, 'secret123');

  library.deleteTemplate('2');
  assert.deepEqual(library.templates(), []);
});

test('a full storage is reported', () => {
  const library = createLibrary({
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
  });
  assert.equal(library.clearHistory(), false);
});

test('the history can be turned off without losing past entries', () => {
  const library = createLibrary(memoryStore());
  const entry = { date: new Date(0).toISOString(), serialNumber: '1', records: [] };
  assert.equal(library.historyEnabled(), true);
  library.addHistory(entry);
  library.setHistoryEnabled(false);
  library.addHistory(entry);
  assert.equal(library.historyEnabled(), false);
  assert.equal(library.history().length, 1);
});

test('a backup can be restored and merged', () => {
  const source = createLibrary(memoryStore());
  source.setTagName('04:aa', 'Salon');
  source.saveTemplate({ id: '1', name: 'Site', type: 'url', values: { url: 'exemple.fr' } }, false);

  const target = createLibrary(memoryStore());
  target.setTagName('04:aa', 'Ancien nom');
  target.setTagName('04:bb', 'Bureau');
  target.saveTemplate({ id: '2', name: 'Site', type: 'url', values: { url: 'ancien.fr' } }, false);

  assert.deepEqual(target.importData(source.exportData()), { tags: 1, templates: 1 });
  assert.equal(target.tagName('04:aa'), 'Salon');
  assert.equal(target.tagName('04:bb'), 'Bureau');
  assert.deepEqual(
    target.templates().map((item) => item.values.url),
    ['exemple.fr'],
  );
});

test('an invalid backup changes nothing', () => {
  const library = createLibrary(memoryStore());
  library.setTagName('04:aa', 'Salon');
  for (const text of ['non', '[]', '{}', '{"app":"autre","version":1,"inventory":[],"templates":[]}']) {
    assert.equal(library.importData(text), 'invalid', text);
  }
  assert.equal(library.inventory().length, 1);
});

test('a trusted key can be added, renamed and removed', () => {
  const library = createLibrary(memoryStore());
  library.trustKey({ id: 'a', name: 'Camille', publicKey: 'x' });
  library.trustKey({ id: 'a', name: 'Sacha', publicKey: 'x' });
  assert.deepEqual(
    library.trustedKeys().map((key) => key.name),
    ['Sacha'],
  );
  assert.ok(library.exportData().includes('Sacha'));
  library.untrustKey('a');
  assert.deepEqual(library.trustedKeys(), []);
});

test('trusted keys of a backup are checked and their identifier computed again', async () => {
  const { publicKey } = await generateSigningKey();
  const key = (await parsePublicKey(exportPublicKey(publicKey)))!;
  const source = createLibrary(memoryStore());
  source.trustKey({ ...key, id: 'faux', name: 'Camille' });
  source.trustKey({ id: 'b', name: 'Cassée', publicKey: '???' });
  assert.deepEqual(await backupKeys(source.exportData()), [{ ...key, name: 'Camille' }]);
  assert.deepEqual(await backupKeys('non'), []);

  const target = createLibrary(memoryStore());
  target.importData(source.exportData());
  assert.deepEqual(target.trustedKeys(), []);
});
