import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('의견 페이지: 검색 제외, 공개 코드에 글·이메일·사진 주소가 없다', () => {
  const h = read('spain/review/index.html'), j = read('journal/review.js');
  assert.ok(h.includes('noindex, nofollow, noarchive'));
  for (const s of [h, j]) assert.ok(!/@gmail|googleusercontent|사그라다|blogspot/.test(s));
});
test('의견 페이지: 다른 페이지와 같은 캐시버스터를 쓴다', () => {
  const v = read('write.html').match(/write\.js\?v=(\w+)/)[1];
  for (const s of [read('spain/review/index.html'), read('journal/review.js')]) for (const m of s.matchAll(/\.js\?v=(\w+)/g)) assert.equal(m[1], v);
});
