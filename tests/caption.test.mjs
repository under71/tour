import { test } from 'node:test';
import assert from 'node:assert/strict';
import { threadsCaption } from '../supabase/functions/_shared/caption.js';

test('caption shape', () => {
  const c = threadsCaption({ title: '누에보 다리', body: '멋졌다', day: 4, place: '론다' }, 'https://tour.lupa.kr/spain/#entry-x');
  assert.equal(c, '누에보 다리\n멋졌다\n\n#스페인여행 · 4일차 론다\nhttps://tour.lupa.kr/spain/#entry-x');
});
test('caption without title or place', () => {
  assert.equal(threadsCaption({ title: '', body: '좋다', day: 2, place: null }, 'L'), '좋다\n\n#스페인여행 · 2일차\nL');
});
test('caption truncates by code point', () => {
  const c = threadsCaption({ title: '', body: '😀'.repeat(600), day: 1, place: null }, 'L');
  assert.ok([...c].length <= 500);
  assert.ok(c.includes('…'));
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(c));
  assert.ok(c.endsWith('#스페인여행 · 1일차\nL'));
});
test('caption skips tail tag when body already has it', () => {
  const c = threadsCaption({ title: '', body: '좋다\n\n#스페인여행 #가족여행 #네식구 #스페인일주', day: 3, place: '그라나다' }, 'L');
  assert.equal(c, '좋다\n\n#스페인여행 #가족여행 #네식구 #스페인일주\n\n3일차 그라나다\nL');
  assert.equal(c.split('#스페인여행').length - 1, 1);
});
