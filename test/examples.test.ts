import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../src/lib/examples.ts';
import { buildRecord, estimateSize, TAG_CAPACITIES, validate } from '../src/lib/payloads.ts';

const ntag213 = TAG_CAPACITIES.find((tag) => tag.name === 'NTAG213')!.bytes;

test('example identifiers and titles are unique', () => {
  for (const key of ['id', 'title'] as const) {
    assert.equal(new Set(EXAMPLES.map((example) => example[key])).size, EXAMPLES.length, key);
  }
});

test('every example is valid and fits on an NTAG213', () => {
  for (const { id, content } of EXAMPLES) {
    assert.deepEqual(validate(content), {}, id);
    const record = buildRecord(content);
    assert.ok(record.recordType, id);
    const size = estimateSize([record]);
    assert.ok(size <= ntag213, `${id}: ${size} octets`);
  }
});
