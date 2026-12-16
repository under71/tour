import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedHtml } from '../journal/feedhtml.js';

const url = p => 'https://cdn/' + p;
const e = (o) => ({ id: 'a', day: 4, place: '론다', title: '다리', body: '와\n\n좋다', author_name: '엄마', created_at: '2026-12-19T22:05:00Z', photos: ['a/0.jpg', 'a/1.jpg'], threads_status: 'off', threads_url: null, ...o });

test('empty feed points to the write page', () => {
  const h = feedHtml([], url);
  assert.ok(h.includes('여행이 시작되면') && h.includes('href="../write.html"'));
});
test('groups by day in order with dated headings', () => {
  const h = feedHtml([e({ id: 'b', day: 2 }), e({ id: 'a', day: 4 })], url);
  assert.ok(h.indexOf('2일차 12/17(목)') < h.indexOf('4일차 12/19(토)'));
  assert.ok(h.includes('id="entry-a"') && h.includes('id="entry-b"'));
});
test('card shows photos, author, Madrid time, escaped text', () => {
  const h = feedHtml([e({ title: '<b>' })], url);
  assert.ok(h.indexOf('https://cdn/a/0.jpg') < h.indexOf('https://cdn/a/1.jpg'));
  assert.ok(h.includes('엄마') && h.includes('12/19(토) 23:05'));
  assert.ok(h.includes('&lt;b&gt;') && !h.includes('<b>'));
  assert.ok(h.includes('<p>와</p>') && h.includes('<p>좋다</p>'));
});
test('threads link only when posted', () => {
  assert.ok(!feedHtml([e()], url).includes('스레드에서 보기'));
  assert.ok(feedHtml([e({ threads_status: 'posted', threads_url: 'https://www.threads.net/x' })], url).includes('href="https://www.threads.net/x"'));
});

test('threads link must be a threads https URL', () => {
  const h = feedHtml([e({ threads_status: 'posted', threads_url: 'javascript:alert(1)' })], url);
  assert.ok(!h.includes('javascript:'));
});
