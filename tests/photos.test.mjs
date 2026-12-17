import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { photoDay, takenAtFor, previewLabel, checkFile, errorText, groupTitle, fileUrl, uploadUrl, shortTime, PHOTO_API, MAX_BYTES } from '../journal/photoscore.js';
import { tripDayFor } from '../journal/core.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;

test('일차 경계: 12/16=1일차 ~ 12/24=9일차, 밖은 0 (core.tripDayFor와 일치)', () => {
  assert.equal(photoDay('2026-12-15'), 0);
  assert.equal(photoDay('2026-12-16'), 1);
  assert.equal(photoDay('2026-12-24'), 9);
  assert.equal(photoDay('2026-12-25'), 0);
  assert.equal(photoDay(''), 0);
  for (let d = 16; d <= 24; d++) assert.equal(photoDay(`2026-12-${d}`), tripDayFor(new Date(`2026-12-${d}T12:00:00+01:00`)));
});

test('taken_at: EXIF 현지 벽시계 그대로, 없으면 빈 값(서버가 업로드 시각)', () => {
  assert.equal(takenAtFor({ date: '2026-12-17', time: '10:23', source: 'exif' }), '2026-12-17T10:23:00');
  assert.equal(takenAtFor({ date: '2026-12-17', time: null, source: 'file' }), '2026-12-17T12:00:00');
  assert.equal(takenAtFor({ date: null }), '');
  assert.equal(takenAtFor(null), '');
  assert.equal(takenAtFor({ date: '17/12/2026', time: '10:00' }), '');
});

test('미리보기 문구: 촬영일시 + 일차', () => {
  assert.equal(previewLabel({ date: '2026-12-17', time: '10:23', source: 'exif' }), '촬영 12/17 10:23 · 2일차');
  assert.equal(previewLabel({ date: '2026-12-15', time: '09:00', source: 'file' }), '파일 날짜 12/15 09:00 · 여행 기간 밖');
  assert.equal(previewLabel(null), '촬영 시각 없음 · 업로드 시각 기준');
});

test('파일 검사: 형식·크기', () => {
  assert.equal(checkFile({ name: 'a.jpg', type: 'image/jpeg', size: 10 }), '');
  assert.equal(checkFile({ name: 'IMG_1.HEIC', type: '', size: 10 }), '');
  assert.equal(checkFile({ name: 'a.webp', type: 'image/webp', size: 10 }), '');
  assert.match(checkFile({ name: 'a.gif', type: 'image/gif', size: 10 }), /사진 파일/);
  assert.match(checkFile({ name: 'a.mov', type: 'video/quicktime', size: 10 }), /사진 파일/);
  assert.match(checkFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_BYTES + 1 }), /50MB/);
  assert.match(checkFile({ name: 'a.jpg', type: 'image/jpeg', size: 0 }), /빈 파일/);
  assert.equal(MAX_BYTES, 50 * 1024 * 1024);
});

test('오류 문구·그룹 제목·URL', () => {
  for (const c of [0, 401, 403, 413, 415, 503, 500]) assert.ok(errorText(c).length > 5, String(c));
  assert.equal(groupTitle({ day: 2, date: '2026-12-17' }), '2일차 · 12/17');
  assert.equal(groupTitle({ day: 0, date: '2026-12-15' }), '여행 기간 밖 · 12/15');
  assert.equal(groupTitle({ date: null }), '날짜 미상');
  assert.equal(PHOTO_API, 'https://photos.lupa.kr');
  assert.equal(fileUrl('thumb', 'day2_2026-12-17/a b.jpg'), 'https://photos.lupa.kr/thumb/day2_2026-12-17/a%20b.jpg');
  assert.equal(fileUrl('photo', 'day2_2026-12-17/x.jpg'), 'https://photos.lupa.kr/photo/day2_2026-12-17/x.jpg');
  assert.throws(() => fileUrl('list', 'x'));
  assert.equal(uploadUrl('IMG 1.jpg', '2026-12-17T10:00:00'), 'https://photos.lupa.kr/upload?filename=IMG+1.jpg&taken_at=2026-12-17T10%3A00%3A00');
  assert.equal(uploadUrl('a.jpg', ''), 'https://photos.lupa.kr/upload?filename=a.jpg');
  assert.equal(shortTime('2026-12-17T10:23:45'), '10:23');
});

test('photos.js: 게이트 먼저, 모든 요청은 Bearer 토큰, 공개 URL 없음', () => {
  const p = read('journal/photos.js');
  const init = p.slice(p.indexOf('async function init'));
  assert.ok(init.indexOf("access.state !== 'allowed'") < init.indexOf('renderUploader()'), '허용 전 업로드 UI 없음');
  assert.ok(init.indexOf("access.state !== 'allowed'") < init.indexOf('loadGallery()'), '허용 전 목록 조회 없음');
  assert.ok(p.includes('Authorization: `Bearer ${token}`'));
  // fetch는 authFetch 한 곳에서만
  assert.equal((p.match(/(?<![\w.])fetch\(/g) || []).length, 1, 'raw fetch only inside authFetch');
  const af = p.slice(p.indexOf('async function authFetch'), p.indexOf('function showGate'));
  assert.ok(/(?<![\w.])fetch\(/.test(af) && af.includes('if (!token)'), '토큰 없으면 요청 안 함');
  assert.ok(p.includes('URL.createObjectURL') && p.includes('URL.revokeObjectURL'), 'blob URL로만 표시');
  assert.ok(!/<img[^>]*src="\$\{[^}]*fileUrl/.test(p), 'img src에 서버 주소 직접 사용 안 함');
  assert.ok(p.includes("signInWithGoogle('/spain/#photos')"));
  assert.ok(p.includes("showGate('forbidden')") && p.includes('접근할 수 없습니다'));
  assert.ok(p.includes('href="#journal"'), '로그인 안내 링크');
  assert.ok(p.includes("import { photoMeta } from './exif.js"), 'EXIF 파서 재사용');
  const a = read('journal/api.js');
  assert.ok(a.includes('export async function accessToken()') && a.includes('access_token'));
});

test('spain/index.html: 가족 사진 섹션·빠른 메뉴·스크립트', () => {
  const h = read('spain/index.html');
  const sec = h.slice(h.indexOf('<section id="photos">'), h.indexOf('</section>', h.indexOf('<section id="photos">')));
  assert.ok(sec.includes('<h2>가족 사진</h2>') && sec.includes('id="pupload" hidden') && sec.includes('id="pgallery"'));
  assert.ok(sec.includes('로그인'));
  assert.ok(h.includes('<script type="module" src="../journal/photos.js?v=20261217g10"></script>'));
  assert.ok(h.indexOf('<section id="photos">') > h.indexOf('<section id="journal">') && h.indexOf('<section id="photos">') < h.indexOf('<section id="lastday">'));
  assert.ok(h.includes('<a href="#journal">여행일기</a><a href="#photos">가족 사진</a>'));
  // 상단 빠른 진입: 일기 쓰기(중복) 대신 가족 사진
  const quick = h.slice(h.indexOf('<nav class="quick"'), h.indexOf('</nav>', h.indexOf('<nav class="quick"')));
  assert.ok(quick.includes('<a href="#map">일차별 일정</a><a href="#journal">여행일기</a><a href="#places">방문지</a><a href="#photos">가족 사진</a>'));
  assert.ok(!quick.includes('write.html'));
  // 기존 섹션은 그대로
  for (const id of ['dashboard', 'map', 'places', 'food', 'journal', 'lastday', 'shop', 'prep', 'annex']) assert.ok(h.includes(`<section id="${id}"`), id);
});

test('공개 코드에 이메일·비밀값·NAS 정보 없음', () => {
  for (const p of ['journal/photos.js', 'journal/photoscore.js', 'spain/sidebar.js']) {
    const s = read(p);
    assert.ok(!EMAIL_RE.test(s), p + ' email');
    assert.ok(!/service_role|sb_secret_|192\.168\.|\/Volumes\/|smb:\/\//.test(s), p + ' secret/NAS');
  }
  const h = read('spain/index.html');
  assert.ok(!/service_role|sb_secret_|192\.168\.|\/Volumes\//.test(h));
});
