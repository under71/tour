import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../spain/sidebar.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('메뉴 항목 목록과 순서', () => {
  assert.deepEqual(S.MENU, [
    ['대시보드', '#dashboard'], ['일차별 일정', '#map'], ['여행일기', '#journal'], ['가족 사진', '#photos'], ['방문지', '#places'], ['패키지 포함 식사', '#food'],
    ['일기 쓰기', '../write.html'], ['마지막 날', '#lastday'], ['쇼핑 가이드', '#shop'],
    ['준비·유의', '#prep'], ['별첨', '#annex'], ['홈', '../']
  ]);
});

test('해시 링크 대상 섹션이 spain/index.html에 모두 있다', () => {
  const h = read('spain/index.html');
  assert.deepEqual(S.sectionIds(), ['dashboard', 'map', 'journal', 'photos', 'places', 'food', 'lastday', 'shop', 'prep', 'annex']);
  for (const id of S.sectionIds()) assert.ok(h.includes(`<section id="${id}"`), id);
  assert.ok(h.includes('id="shopd"'));
});

function fakeDoc(folded = []) {
  const els = {};
  for (const id of S.sectionIds()) {
    const cls = new Set(folded.includes(id) ? ['folded'] : []);
    els[id] = { classList: { contains: c => cls.has(c), remove: c => cls.delete(c) }, cls };
  }
  els.shopd = { open: false };
  return { getElementById: id => els[id] || null, els };
}

test('#shop 클릭 시 details#shopd 를 연다', () => {
  const d = fakeDoc();
  assert.deepEqual(S.prepareTarget('#shop', d), ['openShop']);
  assert.equal(d.els.shopd.open, true);
});

test('다른 링크는 shopd 를 열지 않고, 접힌 섹션은 펼친다', () => {
  const d = fakeDoc(['places', 'prep']);
  assert.deepEqual(S.prepareTarget('#places', d), ['unfold']);
  assert.equal(d.els.places.cls.has('folded'), false);
  assert.equal(d.els.prep.cls.has('folded'), true);
  assert.equal(d.els.shopd.open, false);
  assert.deepEqual(S.prepareTarget('#map', d), []);
  assert.deepEqual(S.prepareTarget('../write.html', d), []);
  assert.deepEqual(S.prepareTarget('../', d), []);
  assert.deepEqual(S.prepareTarget('#nope', d), []);
  assert.deepEqual(S.prepareTarget('#shop', null), []);
});

test('현재 섹션 고르기', () => {
  assert.equal(S.pickActive([]), null);
  assert.equal(S.pickActive([{ id: 'map', ratio: 0, top: 0 }]), null);
  assert.equal(S.pickActive([{ id: 'map', ratio: 120, top: 10 }, { id: 'places', ratio: 300, top: 200 }]), 'places');
  assert.equal(S.pickActive([{ id: 'prep', ratio: 100, top: 300 }, { id: 'shop', ratio: 100, top: 50 }]), 'shop');
});

test('채팅보다 낮은 z-index, 왼쪽 배치, 접근성 속성', () => {
  assert.ok(S.Z < 9999);
  const js = read('spain/sidebar.js');
  assert.match(js, /#tsb-btn\{position:fixed;left:16px;bottom:calc\(16px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(js, /width:min\(72vw,240px\)/);
  assert.match(js, /min-height:44px/);
  for (const a of ['aria-expanded', 'aria-controls', 'aria-label']) assert.ok(js.includes(a), a);
  assert.ok(js.includes('Escape'));
  assert.ok(!/right:\s*\d/.test(js), '오른쪽(채팅 자리)에 두지 않는다');
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(js), '이메일 없음');
});

test('맨 위로 버튼: 메뉴 버튼 오른쪽, 한 화면 넘게 내려갔을 때만, 동작 줄이기 존중', () => {
  const js = read('spain/sidebar.js');
  assert.match(js, /#tsb-top\{position:fixed;left:calc\(24px \+ var\(--tsb-w,110px\)\)/);
  assert.match(js, /topBtn\.textContent = "↑ 맨 위로"/);
  assert.match(js, /topBtn\.setAttribute\("aria-label", "페이지 맨 위로 이동"\)/);
  assert.match(js, /topBtn\.hidden = window\.scrollY < window\.innerHeight/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /@media print\{#tsb-btn,#tsb-panel,#tsb-top\{display:none\}\}/);
});

test('spain/index.html 에 sidebar.js defer 태그 1개(g6)', () => {
  const h = read('spain/index.html');
  const tags = h.match(/<script[^>]*sidebar\.js[^>]*><\/script>/g) || [];
  assert.deepEqual(tags, ['<script defer src="sidebar.js?v=20261217g32"></script>']);
  assert.ok(h.indexOf('sidebar.js') > h.indexOf('assets/chat.js'), '채팅 스크립트 뒤에 로드');
});
