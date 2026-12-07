import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripDayFor, fitBox, naverHtml, formatMadrid } from '../journal/core.js';

test('tripDayFor uses Madrid date', () => {
  assert.equal(tripDayFor(new Date('2026-12-19T22:30:00Z')), 4); // 마드리드 23:30 12/19
  assert.equal(tripDayFor(new Date('2026-12-19T23:30:00Z')), 5); // 마드리드 00:30 12/20
  assert.equal(tripDayFor(new Date('2026-12-01T10:00:00Z')), 1);
  assert.equal(tripDayFor(new Date('2026-12-30T10:00:00Z')), 9);
});
test('fitBox', () => {
  assert.deepEqual(fitBox(4032, 3024), { w: 2000, h: 1500 });
  assert.deepEqual(fitBox(3024, 4032), { w: 1500, h: 2000 });
  assert.deepEqual(fitBox(800, 600), { w: 800, h: 600 });
});
test('naverHtml escapes and orders photos', () => {
  const h = naverHtml({ title: '<a>', body: '첫줄\n\n둘째', day: 4, place: '론다' }, ['u1', 'u2'], 'L');
  assert.ok(h.indexOf('u1') < h.indexOf('u2'));
  assert.ok(h.includes('&lt;a&gt;') && !h.includes('<a>'));
  assert.ok(h.includes('4일차 · 론다'));
  assert.ok(h.includes('<p>첫줄</p>') && h.includes('<p>둘째</p>'));
});
test('formatMadrid', () => {
  assert.equal(formatMadrid('2026-12-19T22:05:00Z'), '12/19(토) 23:05');
});
