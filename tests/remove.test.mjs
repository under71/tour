import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeEntry } from '../journal/remove.js';

const entry = { id: 'a', photos: ['a/0.jpg'], threads_media_id: 'm1' };
function ops(threadsResult) {
  const log = [];
  return { log, threads: async () => { log.push('threads'); return threadsResult; }, deleteRow: async () => { log.push('row'); }, removePhotos: async () => { log.push('photos'); } };
}
test('Threads delete failure stops everything', async () => {
  const o = ops({ status: 'failed', error: 'x' });
  await assert.rejects(removeEntry(entry, true, o), /스레드/);
  assert.deepEqual(o.log, ['threads']);
});
test('row is deleted before photos', async () => {
  const o = ops({ status: 'off' });
  await removeEntry(entry, true, o);
  assert.deepEqual(o.log, ['threads', 'row', 'photos']);
});
test('keeps Threads post when not asked', async () => {
  const o = ops({ status: 'off' });
  await removeEntry(entry, false, o);
  assert.deepEqual(o.log, ['row', 'photos']);
});
