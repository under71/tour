import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../spain/restaurants.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const WEB_NAMES = ['Madre Taberna', 'El Glop', 'Bardeni', 'Flor de Val', 'La Pepica', 'Casa Carmela', 'Los Diamantes',
  'Castañeda', 'Torcuato', 'Tragatá', 'Entrevinos', '파라도르 데 론다', 'Bodega Santa Cruz', 'Bodeguita Romero', 'Casa Morales',
  'El Alfar', 'Restaurante Castilla', 'Gaudy', 'Bar Ludeña', 'El Botero', 'Malquerida', 'San Ginés', 'Casa Revuelta',
  'La Campana', 'Doña Casta', 'Buffet Montserrat', 'Cal Pep', '루프탑 바'];

test('패키지 일정표 식사만: 1~9일차, 일차·날짜·식사·장소', () => {
  assert.deepEqual(F.FOOD.map(x => [x.d, x.date, x.meal, x.place]), [
    [1, '12/16(수)', '기내식(중식, 석식)', '기내'],
    [2, '12/17(목)', '조식 호텔식(포함)', '알렉상드르 피라 콩그레스(바르셀로나)'],
    [3, '12/18(금)', '조식 호텔식(포함)', '유로스타스 악테온(발렌시아)'],
    [4, '12/19(토)', '조식 호텔식(포함)', '옥시덴탈 그라나다(그라나다)'],
    [5, '12/20(일)', '조식 호텔식(포함)', 'AC 호텔 세비야 포럼(세비야)'],
    [5, '12/20(일)', '일정 중 톨레도 파라도르에서 티타임', '톨레도 파라도르'],
    [6, '12/21(월)', '조식 호텔식(포함)', '유로스타스 푸에르타 마드리드(마드리드)'],
    [6, '12/21(월)', '추로스', '식당명 미정 · 가이드 안내'],
    [7, '12/22(화)', '조식 호텔식(포함)', '호텔 에우로스타스 레이 페르난도(사라고사)'],
    [8, '12/23(수)', '조식 호텔식(포함)', '호텔 HCC 리헨테(바르셀로나)'],
    [9, '12/24(목)', '기내식(상품 페이지 기준 확인 필요)', '기내']
  ]);
  for (const x of F.FOOD) assert.deepEqual(Object.keys(x).sort(), ['d', 'date', 'meal', 'place']);
  // 티타임은 포함 여부를 단정하지 않는다
  assert.ok(!F.FOOD.some(x => /티타임/.test(x.meal) && /포함/.test(x.meal)));
});

test('식사 내용이 index.html DAYS의 date·meal 필드와 일치', () => {
  const h = read('spain/index.html');
  const rows = [...h.matchAll(/\{d:(\d),date:"([^"]+)"[^\n]*?meal:"([^"]+)"/g)];
  assert.equal(rows.length, 9);
  for (const m of rows) {
    const d = Number(m[1]);
    const mine = F.FOOD.filter(x => x.d === d);
    assert.ok(mine.length && mine.every(x => x.date === m[2]), `${d}일차 날짜`);
    const joined = mine.filter(x => !/티타임/.test(x.meal)).map(x => x.meal).join(' · ');
    assert.equal(joined, m[3], `${d}일차 meal`);
  }
  assert.ok(h.includes('"톨레도 파라도르에서 티타임"'));
});

test('웹 추천 식당·지도 링크 전부 제거', () => {
  const js = read('spain/restaurants.js');
  const h = read('spain/index.html');
  const start = h.indexOf('<section id="food">');
  const sec = h.slice(start, h.indexOf('</section>', start));
  for (const n of WEB_NAMES) {
    assert.ok(!js.includes(n), 'restaurants.js: ' + n);
    assert.ok(!sec.includes(n), 'food 섹션: ' + n);
  }
  assert.ok(!/google\.com\/maps|구글 지도|gmap/.test(js));
  assert.equal(F.gmap, undefined);
});

test('오늘 일차 기본 선택(Europe/Madrid)', () => {
  assert.equal(F.todayDay(new Date('2026-12-17T12:00:00Z')), 2);
  assert.equal(F.todayDay(new Date('2026-12-24T12:00:00Z')), 9);
  assert.equal(F.todayDay(new Date('2026-12-01T12:00:00Z')), 0);
  assert.equal(F.todayDay(new Date('2027-01-05T12:00:00Z')), 0);
});

test('제목·lead: 정적 섹션, 동적 fallback, 상단 내비, 칩 1~9일차', () => {
  const html = read('spain/index.html');
  const js = read('spain/restaurants.js');
  assert.equal(F.TITLE, '패키지 포함 식사');
  assert.ok(html.includes('<h2>패키지 포함 식사</h2>'));
  assert.ok(html.includes('<a href="#food">패키지 포함 식사</a>'));
  assert.ok(html.includes(`<p class="lead">${F.LEAD}</p>`));
  assert.ok(F.LEAD.includes('일정표에 적힌 식사만') && F.LEAD.includes('미정·가이드 안내'));
  assert.ok(js.includes('sec.id = "food"') && js.includes("<h2>' + TITLE + '</h2>"));
  assert.ok(!html.includes('식당 정보') && !js.includes('식당 정보'));
  assert.ok(js.includes('var days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]'));
  assert.ok(html.includes('restaurants.js?v=20261217g13'));
});
