import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../spain/restaurants.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('식당 데이터: 1~8일차 커버, 필수 필드', () => {
  assert.ok(F.FOOD.length >= 30);
  for (let d = 1; d <= 8; d++) assert.ok(F.FOOD.some(x => x.d === d), `${d}일차 식당`);
  for (const x of F.FOOD) {
    assert.ok(x.c && x.near && x.n && x.q && x.t && x.tip, x.n);
    assert.ok(!/@/.test(x.n + x.t + x.tip), '이메일 없음');
  }
  const names = F.FOOD.map(x => x.n).join(' ');
  for (const n of ['La Pepica', 'Casa Carmela', 'Los Diamantes', 'Tragatá', 'Bodega Santa Cruz', 'Bar Ludeña', 'San Ginés', 'Doña Casta', 'Buffet Montserrat', 'Cal Pep']) {
    assert.ok(names.includes(n), n);
  }
});

test('오늘 일차 기본 선택(Europe/Madrid)', () => {
  assert.equal(F.todayDay(new Date('2026-12-17T12:00:00Z')), 2);
  assert.equal(F.todayDay(new Date('2026-12-01T12:00:00Z')), 0);
  assert.equal(F.todayDay(new Date('2027-01-05T12:00:00Z')), 0);
});

test('페이지에 식당 섹션 스크립트 연결', () => {
  const html = read('spain/index.html');
  assert.ok(html.includes('restaurants.js?v='));
  const js = read('spain/restaurants.js');
  assert.ok(js.includes('id = "food"') || js.includes("id=\"food\"") || js.includes('sec.id = "food"'));
  assert.ok(js.includes('식당 정보'));
  assert.ok(js.includes('영업시간·휴무·예약·가격은 바뀔 수 있으니'));
});
