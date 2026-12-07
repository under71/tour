import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitEntry } from '../journal/submit.js';

function memDraft() { let d = null; return { load: async () => d, save: async x => { d = structuredClone(x); }, clear: async () => { d = null; }, peek: () => d }; }
function fakeApi({ failUploadAt = -1 } = {}) {
  const calls = { upload: [], save: [], threads: [] }; let n = 0;
  return {
    calls,
    async uploadPhoto(id, i, blob) { n++; calls.upload.push([id, i]); if (n === failUploadAt) throw new Error('network'); return `${id}/${i}.jpg`; },
    async saveEntry(e) { calls.save.push(e); },
    async requestThreads(id) { calls.threads.push(id); return { status: 'posted', url: 'u' }; }
  };
}
const form = (files, threads = false) => ({ day: 4, place: '론다', title: 't', body: 'b', files, threads });
const okDecode = async f => { if (f === 'bad') throw new Error('decode'); return new Blob([f]); };

test('retry does not duplicate', async () => {
  const api = fakeApi({ failUploadAt: 3 }); const draft = memDraft(); const f = form(['a', 'b', 'c']);
  await assert.rejects(submitEntry(f, api, draft, okDecode));
  const firstId = draft.peek().id;
  const { entry } = await submitEntry(f, api, draft, okDecode);
  assert.equal(api.calls.upload.length, 4);
  assert.equal(api.calls.save.length, 1);
  assert.equal(entry.id, firstId);
  assert.deepEqual(entry.photos, [`${firstId}/0.jpg`, `${firstId}/1.jpg`, `${firstId}/2.jpg`]);
  assert.equal(draft.peek(), null);
});

test('rejects undecodable photo', async () => {
  const api = fakeApi(); const { entry, skipped } = await submitEntry(form(['a', 'bad', 'c']), api, memDraft(), okDecode);
  assert.equal(entry.photos.length, 2);
  assert.equal(skipped, 1);
});

test('threads requested only when checked', async () => {
  const api = fakeApi();
  await submitEntry(form(['a']), api, memDraft(), okDecode);
  assert.equal(api.calls.threads.length, 0);
  const r = await submitEntry(form(['a'], true), api, memDraft(), okDecode);
  assert.equal(api.calls.threads.length, 1);
  assert.equal(r.threads.status, 'posted');
});

test('threads failure does not lose the entry', async () => {
  const api = fakeApi(); api.requestThreads = async () => { throw new Error('down'); };
  const draft = memDraft();
  const r = await submitEntry(form(['a'], true), api, draft, okDecode);
  assert.equal(api.calls.save.length, 1);
  assert.equal(r.threads.status, 'failed');
  assert.equal(draft.peek(), null);
});

test('retry after removing a photo attaches only current photos', async () => {
  const api = fakeApi({ failUploadAt: 3 }); const draft = memDraft();
  await assert.rejects(submitEntry(form(['a', 'b', 'c', 'd']), api, draft, okDecode));
  const { entry } = await submitEntry(form(['b', 'c', 'd']), api, draft, okDecode); // 'a' 뺌
  assert.equal(entry.photos.length, 3);
  const uploadedNames = api.calls.upload.map(([, i]) => i);
  assert.equal(new Set(entry.photos).size, 3);
  assert.ok(!entry.photos.includes(`${entry.id}/0.jpg`), 'removed photo a must not be attached');
});
test('text-only retry drops earlier uploads', async () => {
  const api = fakeApi({ failUploadAt: 2 }); const draft = memDraft();
  await assert.rejects(submitEntry(form(['a', 'b']), api, draft, okDecode));
  const { entry } = await submitEntry(form([]), api, draft, okDecode);
  assert.deepEqual(entry.photos, []);
});
