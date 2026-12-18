import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importRetry, retryUrl, loadFailHtml } from '../journal/modload.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const noWait = () => Promise.resolve();

test('모듈 불러오기 재시도: 두 번 실패 후 세 번째 성공, 시도마다 다른 주소', async () => {
  const urls = [];
  const mod = await importRetry(i => { urls.push(retryUrl('./api.js?v=x', i)); if (i < 2) throw new TypeError('Importing a module script failed.'); return { ok: 1 }; }, 3, noWait);
  assert.deepEqual(mod, { ok: 1 });
  assert.deepEqual(urls, ['./api.js?v=x', './api.js?v=x&r=1', './api.js?v=x&r=2']);
});

test('모듈 불러오기 재시도: 끝내 실패하면 마지막 오류를 던진다', async () => {
  let n = 0;
  await assert.rejects(importRetry(() => { n++; throw new TypeError('Importing a module script failed.'); }, 3, noWait), /Importing a module script failed/);
  assert.equal(n, 3);
});

test('불러오기 실패 안내: 다시 불러오기 버튼, 오류 문구 이스케이프', () => {
  const h = loadFailHtml('가족 사진을', new Error('<b>x</b>'));
  assert.match(h, /가족 사진을 불러오지 못했습니다/);
  assert.match(h, /<button type="button" class="jbtn" data-reload>다시 불러오기<\/button>/);
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>x</b>'));
});

test('가족 사진·여행일기: api.js는 재시도로 불러오고, 실패하면 다시 불러오기 안내', () => {
  for (const f of ['journal/photos.js', 'journal/feed.js']) {
    const s = read(f);
    assert.match(s, /importRetry\(i => import\(retryUrl\('\.\/api\.js\?v=20261217g32', i\)\)\)/, f);
    assert.doesNotMatch(s, /await import\('\.\/api\.js/, f);
    assert.match(s, /\.catch\(e => \{[\s\S]*loadFailHtml\(/, f);
  }
});

test('스페인 페이지: 새로고침 버튼, 기본 접힘 섹션, 해시 이동 시 자동 펼침', () => {
  const h = read('spain/index.html');
  assert.match(h, /<button type="button" class="reload" data-reload aria-label="페이지 새로고침">↻ 새로고침<\/button>/);
  assert.match(h, /closest\("\[data-reload\]"\)\) location\.reload\(\)/);
  const fold = h.match(/var foldIds = \[[^\]]*\];/)[0];
  assert.equal(fold, 'var foldIds = ["map","places","food","lastday","prep","annex"];');
  // 대시보드·여행일기·가족 사진은 펼친 채 둔다
  for (const id of ['dashboard', 'journal', 'photos']) assert.ok(!fold.includes(`"${id}"`), id);
  assert.match(h, /addEventListener\("hashchange", function\(\)\{ unfoldFor\(location\.hash\); \}\)/);
  assert.match(h, /unfoldFor\(location\.hash\); \/\/ 주소에/);
});

test('스페인 페이지: 한 번에 한 섹션만 펼침(대시보드 예외), 방문지는 여행 중 오늘 일차', () => {
  const h = read('spain/index.html');
  const show = h.match(/function showOnly\(sec\)\{[\s\S]*?\n  \}/)[0];
  assert.match(show, /sec\.id === "dashboard"\) return/);
  assert.match(show, /s !== sec && s\.id !== "dashboard"\) s\.classList\.add\("folded"\)/);
  assert.match(h, /var sec = el && el\.closest\("section"\);\n    if \(!sec\) return;\n    showOnly\(sec\);/);
  // 제목 눌러 펼칠 때도 한 섹션만
  assert.match(h, /var y = h\.getBoundingClientRect\(\)\.top;\n      showOnly\(sec\);/);
  // 첫 화면 일차: 공통 todayDay 사용, 여행 밖이면 전체(0), tour:day 미발송(applyDay)
  assert.match(h, /T\.parseDay\(location\.search\)\|\|\(t\.inTrip\?t\.day:0\);if\(d!==state\.day\)applyDay\(d\)/);
  assert.match(h, /function setDay\(d\)\{applyDay\(d\);document\.dispatchEvent\(new CustomEvent\("tour:day"/);
  assert.ok(!/function applyDay[^\n]*tour:day/.test(h), 'applyDay는 여행일기 필터 이벤트를 보내지 않는다');
});
