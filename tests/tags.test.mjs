import { test } from 'node:test';
import assert from 'node:assert/strict';
import { madridDate, defaultTags, restoredTags, BASE_TAGS } from '../journal/core.js';

const B = '#스페인여행 #가족여행 #네식구 #스페인일주';
const at = iso => new Date(iso);

test('base tags unchanged', () => assert.equal(BASE_TAGS, B));
test('city tags by Madrid date', () => {
  assert.equal(defaultTags(at('2026-12-16T12:00:00Z')), `${B} #바르셀로나`);
  assert.equal(defaultTags(at('2026-12-17T12:00:00Z')), `${B} #바르셀로나 #발렌시아`);
  assert.equal(defaultTags(at('2026-12-19T12:00:00Z')), `${B} #론다 #세비야`);
  assert.equal(defaultTags(at('2026-12-22T12:00:00Z')), `${B} #몬세라트 #바르셀로나`);
  assert.equal(defaultTags(at('2026-12-23T12:00:00Z')), `${B} #바르셀로나`);
});
test('outside trip: base tags only', () => {
  assert.equal(defaultTags(at('2026-12-15T12:00:00Z')), B);
  assert.equal(defaultTags(at('2026-12-24T12:00:00Z')), B);
});
test('timezone boundary: UTC 23:30 is next day in Madrid', () => {
  assert.equal(madridDate(at('2026-12-17T23:30:00Z')), '2026-12-18');
  assert.equal(defaultTags(at('2026-12-17T23:30:00Z')), `${B} #그라나다`);
  assert.equal(defaultTags(at('2026-12-15T23:30:00Z')), `${B} #바르셀로나`);
  assert.equal(defaultTags(at('2026-12-23T23:30:00Z')), B);
});
test('draft restore keeps saved tags', () => {
  const now = at('2026-12-20T12:00:00Z');
  assert.equal(restoredTags({ tags: '#내태그' }, now), '#내태그');
  assert.equal(restoredTags({ tags: `${B} #그라나다` }, now), `${B} #그라나다`);
  assert.equal(restoredTags({ tags: '' }, now), '');
  assert.equal(restoredTags({ body: 'x' }, now), `${B} #콘수에그라 #톨레도`);
});
