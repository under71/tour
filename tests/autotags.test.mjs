import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoTagsFor, mergeAutoTags, dayForDate, suggestFrom } from '../journal/autotags.js';
import { pickFromSaved, nameFromPick, CUSTOM } from '../journal/author.js';

const B = '#스페인여행 #가족여행 #네식구 #스페인일주';
const m = (o) => ({ date: '2026-12-17', time: '10:00', source: 'exif', city: '바르셀로나', spot: '성 가족 성당', ...o });

test('dayForDate within trip only', () => {
  assert.equal(dayForDate('2026-12-16'), 1); assert.equal(dayForDate('2026-12-24'), 9);
  assert.equal(dayForDate('2026-12-15'), null); assert.equal(dayForDate('2026-12-25'), null); assert.equal(dayForDate('x'), null);
});
test('autoTagsFor: city, spot without spaces, date, day; dedupe', () => {
  assert.deepEqual(autoTagsFor([m(), m({ time: '11:00' })]), ['#바르셀로나', '#성가족성당', '#12월17일', '#2일차']);
  assert.deepEqual(autoTagsFor([m({ date: '2026-11-02', spot: null, city: null, source: 'file' })]), ['#11월2일']);
});
test('merge: adds new auto tags, no duplicates with base/city tags', () => {
  const r = mergeAutoTags(`${B} #바르셀로나 #발렌시아`, [], autoTagsFor([m()]));
  assert.equal(r.tags, `${B} #바르셀로나 #발렌시아 #성가족성당 #12월17일 #2일차`);
  assert.deepEqual(r.added, ['#성가족성당', '#12월17일', '#2일차']); // #바르셀로나는 원래 있던 것
});
test('merge: replaces only previous auto tags, keeps user edits', () => {
  const first = mergeAutoTags(`${B} #바르셀로나`, [], autoTagsFor([m()]));
  const userEdited = first.tags + ' #가우디'; // 사용자가 태그 추가
  const next = mergeAutoTags(userEdited, first.added, autoTagsFor([m({ date: '2026-12-18', city: '그라나다', spot: '알함브라 궁전' })]));
  assert.equal(next.tags, `${B} #바르셀로나 #가우디 #그라나다 #알함브라궁전 #12월18일 #3일차`);
  // 사진을 모두 빼면 자동 태그만 빠지고 기본·도시·사용자 태그는 남는다
  assert.equal(mergeAutoTags(next.tags, next.added, []).tags, `${B} #바르셀로나 #가우디`);
});
test('merge: dismissed auto tags are not re-added', () => {
  const r = mergeAutoTags(B, [], autoTagsFor([m()]), ['#2일차']);
  assert.ok(!r.tags.includes('#2일차') && r.tags.includes('#성가족성당'));
});
test('suggestFrom: EXIF date in trip → day + spot; file date ignored', () => {
  assert.deepEqual(suggestFrom([m({ date: '2026-12-18', city: '그라나다', spot: '알함브라 궁전' })]), { day: 3, spot: '알함브라 궁전', city: '그라나다' });
  assert.equal(suggestFrom([m({ source: 'file' })]), null);
  assert.equal(suggestFrom([m({ date: '2026-10-01' })]), null);
  assert.deepEqual(suggestFrom([m({ spot: null, city: null }), m({ time: '12:00' })]), { day: 2, spot: '성 가족 성당', city: null });
});

test('author pick: family, custom, restore', () => {
  assert.deepEqual(pickFromSaved('희은'), { who: '희은', custom: '' });
  assert.deepEqual(pickFromSaved('할머니'), { who: CUSTOM, custom: '할머니' });
  assert.deepEqual(pickFromSaved(''), { who: '', custom: '' });
  assert.equal(nameFromPick('아빠', 'x'), '아빠');
  assert.equal(nameFromPick(CUSTOM, '  할머니 '), '할머니');
  assert.equal(nameFromPick(CUSTOM, ''), '');
  assert.equal(nameFromPick('', ''), '');
});
