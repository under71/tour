import { test } from 'node:test';
import assert from 'node:assert/strict';
import { threadsPlan, runPlan } from '../supabase/functions/_shared/threadsPlan.js';

test('plan: text only', () => {
  assert.deepEqual(threadsPlan([], 't'), [{ media_type: 'TEXT', text: 't' }]);
});
test('plan: one photo', () => {
  assert.deepEqual(threadsPlan(['u1'], 't'), [{ media_type: 'IMAGE', image_url: 'u1', text: 't' }]);
});
test('plan: carousel', () => {
  assert.deepEqual(threadsPlan(['u1', 'u2', 'u3'], 't'), [
    { media_type: 'IMAGE', image_url: 'u1', is_carousel_item: true },
    { media_type: 'IMAGE', image_url: 'u2', is_carousel_item: true },
    { media_type: 'IMAGE', image_url: 'u3', is_carousel_item: true },
    { media_type: 'CAROUSEL', children: ['$0', '$1', '$2'], text: 't' }
  ]);
});

function fakeApi(statuses) {
  const calls = { create: [], publish: [] }; let n = 0, s = 0;
  return { calls,
    async create(p) { calls.create.push(p); return 'c' + n++; },
    async status() { return statuses[Math.min(s++, statuses.length - 1)]; },
    async publish(id) { calls.publish.push(id); return 'm1'; } };
}
test('waits for container FINISHED', async () => {
  const api = fakeApi(['IN_PROGRESS', 'IN_PROGRESS', 'FINISHED']);
  const r = await runPlan(threadsPlan(['u1'], 't'), api, { pollMs: 1, timeoutMs: 1000 });
  assert.equal(api.calls.publish.length, 1);
  assert.equal(r.mediaId, 'm1');
});
test('times out when never FINISHED', async () => {
  const api = fakeApi(['IN_PROGRESS']);
  await assert.rejects(runPlan(threadsPlan(['u1'], 't'), api, { pollMs: 1, timeoutMs: 20 }), /시간/);
  assert.equal(api.calls.publish.length, 0);
});
test('carousel children resolve to created ids', async () => {
  const api = fakeApi(['FINISHED']);
  await runPlan(threadsPlan(['u1', 'u2'], 't'), api, { pollMs: 1, timeoutMs: 100 });
  assert.equal(api.calls.create[2].children, 'c0,c1');
  assert.deepEqual(api.calls.publish, ['c2']);
});
test('container ERROR fails fast', async () => {
  const api = fakeApi(['ERROR']);
  await assert.rejects(runPlan(threadsPlan(['u1'], 't'), api, { pollMs: 1, timeoutMs: 1000 }), /ERROR/);
});

test('timeout applies per container, not to the whole carousel', async () => {
  let n = 0; const polls = {};
  const api = { calls: { publish: [] },
    async create() { return 'c' + n++; },
    async status(id) { polls[id] = (polls[id] || 0) + 1; await new Promise(r => setTimeout(r, 4)); return polls[id] >= 3 ? 'FINISHED' : 'IN_PROGRESS'; },
    async publish(id) { api.calls.publish.push(id); return 'm'; } };
  const urls = Array.from({ length: 10 }, (_, i) => 'u' + i);
  await runPlan(threadsPlan(urls, 't'), api, { pollMs: 2, timeoutMs: 60 });
  assert.equal(api.calls.publish.length, 1);
});
