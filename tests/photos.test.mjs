import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { photoDay, takenAtFor, previewLabel, checkFile, errorText, groupTitle, fileUrl, uploadUrl, shortTime, filePercent, overallPercent, takePickedFiles, batchNote, BIG_BATCH, listFresh, LIST_TTL_MS, overflowKeys, PHOTO_KEEP, staleCached, deleteSummary, knownDigests, hex10, shouldRetry, NET_RETRIES, fileKey, pendingNote, PHOTO_API, MAX_BYTES } from '../journal/photoscore.js';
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
  assert.ok(init.indexOf("access.state !== 'allowed'") < init.indexOf('loadGallery('), '허용 전 목록 조회 없음');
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
  assert.ok(h.includes('<script type="module" src="../journal/photos.js?v=20261217g33"></script>'));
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

test('진행률: filePercent 경계값(0·중간·초과·total 0·음수·NaN)', () => {
  assert.equal(filePercent(0, 100), 0);
  assert.equal(filePercent(50, 100), 50);
  assert.equal(filePercent(1, 3), 33);
  assert.equal(filePercent(2, 3), 67);
  assert.equal(filePercent(995, 1000), 100, 'round: 99.5 → 100 (표시 쪽에서 완료 전 99 상한)');
  assert.equal(filePercent(100, 100), 100);
  assert.equal(filePercent(150, 100), 100, '초과는 100으로 클램프');
  assert.equal(filePercent(10, 0), 0);
  assert.equal(filePercent(10, -5), 0);
  assert.equal(filePercent(10, NaN), 0);
  assert.equal(filePercent(-10, 100), 0);
  assert.equal(filePercent(NaN, 100), 0);
  assert.equal(filePercent(undefined, undefined), 0);
  for (const v of [filePercent(7, 13), filePercent(12345, 99999)]) assert.ok(Number.isInteger(v));
});

test('진행률: overallPercent = (완료 바이트 + 현재 전송) / 전체', () => {
  assert.equal(overallPercent(0, 0, 1000), 0);
  assert.equal(overallPercent(300, 200, 1000), 50);
  assert.equal(overallPercent(1000, 0, 1000), 100);
  assert.equal(overallPercent(900, 500, 1000), 100, '초과 클램프');
  assert.equal(overallPercent(100, 0, 0), 0);
  assert.equal(overallPercent(100, 0, -1), 0);
  assert.equal(overallPercent(100, 0, NaN), 0);
  assert.equal(overallPercent(-100, 50, 1000), 5, '음수 완료 바이트는 0');
  assert.equal(overallPercent(100, -50, 1000), 10, '음수 전송 바이트는 0');
  assert.equal(overallPercent(NaN, NaN, 1000), 0);
  assert.equal(overallPercent(1, 0, 3), 33);
});

test('photos.js: 업로드는 XHR(진행률), 토큰 게이트 유지, 나머지는 authFetch', () => {
  const p = read('journal/photos.js');
  const up = p.slice(p.indexOf('async function uploadFile'), p.indexOf('function setBar'));
  assert.ok(up.includes('new XMLHttpRequest()') && up.includes('xhr.upload.onprogress') && up.includes('lengthComputable'));
  assert.ok(up.includes('await api.accessToken()') && up.includes('if (!token)') && up.includes('errorText(401)'), '토큰 없으면 요청 안 함');
  assert.ok(up.indexOf('if (!token)') < up.indexOf('new XMLHttpRequest()'));
  assert.ok(up.includes("setRequestHeader('Authorization', `Bearer ${token}`)"));
  assert.ok(up.includes("setRequestHeader('Content-Type', 'application/octet-stream')"));
  assert.ok(up.includes('uploadUrl(f.name, takenAtFor(meta))') && up.includes('xhr.send(f)'));
  assert.ok(up.includes('fail(0)') && up.includes('fail(xhr.status)'), '네트워크 오류 0, 비2xx는 status');
  // 업로드는 더 이상 authFetch를 쓰지 않는다
  assert.ok(!/authFetch\(uploadUrl/.test(p));
  const go = p.slice(p.indexOf("box.querySelector('#pgo').onclick"), p.indexOf('// ── 폰 캐시 ──'));
  // 업로드 버튼 안의 authFetch는 올리기 전 목록 조회(건너뛸 사진 판정) 한 번뿐, 업로드 자체는 XHR
  assert.deepEqual(go.match(/authFetch\([^)]*\)/g), ['authFetch(`${PHOTO_API}/list`)']);
  assert.ok(go.includes('uploadFile('));
  assert.ok(go.includes('e.status === 401 || e.status === 403'), '401/403이면 중단');
  assert.ok(go.includes('loadGallery(true)'));
  // 진행바 마크업·접근성
  assert.ok(p.includes('id="poverall" hidden') && p.includes('aria-label="전체 업로드 진행률"'));
  assert.ok(p.includes("setAttribute('aria-valuenow'"));
  const ov = p.slice(p.indexOf('<div class="poverall"'), p.indexOf('</div>`;', p.indexOf('<div class="poverall"')));
  assert.ok(!ov.includes('aria-live'), '전체 바 텍스트는 aria-live 없음');
  assert.ok(p.includes('<span id="pprog" aria-live="polite"></span>'), '기존 #pprog 유지');
  assert.ok(p.includes('cancel.disabled = true') && p.includes('input.disabled = true'), '업로드 중 취소·파일선택 비활성');
  // 목록은 authFetch, 썸네일·원본은 캐시에 없을 때만 cachedBlob 안의 authFetch
  for (const s of ['authFetch(`${PHOTO_API}/list`)', 'const blob = await (await authFetch(url)).blob();', "cachedBlob('thumb'", "cachedBlob('photo'"]) assert.ok(p.includes(s), s);
});

test('spain/index.html: 진행바 CSS는 테마 변수만, 모바일 넘침 방지', () => {
  const h = read('spain/index.html');
  const css = h.split('\n').filter(l => /^#photos \.(pbar|poverall)/.test(l)).join('\n');
  assert.ok(css.includes('height:10px') && css.includes('height:6px') && css.includes('transition:width'));
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), '하드코딩 색 없음');
  assert.ok(h.includes('#photos .ppreview li{position:relative;display:grid;align-content:start;gap:3px;min-width:0;'), '타일이 넘치지 않게 min-width:0');
});

test('takePickedFiles: 선택을 비우기 전에 파일 목록을 복사해 반환', () => {
  const a = { name: 'a.jpg' }, b = { name: 'b.heic' };
  let files = [a, b], value = 'C:\\fakepath\\a.jpg';
  const input = { get files() { return files; }, get value() { return value; }, set value(v) { value = v; if (v === '') files = []; } };
  const got = takePickedFiles(input);
  assert.deepEqual(got, [a, b]);
  assert.equal(input.value, '');
  assert.equal(input.files.length, 0, 'value=""가 실제로 선택을 지움');
  assert.deepEqual(got, [a, b], '반환값은 복사본이라 지워져도 유지');
  assert.deepEqual(takePickedFiles(null), []);
  assert.deepEqual(takePickedFiles(undefined), []);
  assert.deepEqual(takePickedFiles({ files: null, value: '' }), []);
  const empty = { files: [], value: 'x' };
  assert.deepEqual(takePickedFiles(empty), []);
  assert.equal(empty.value, '');
});

test('photos.js: onchange는 clear() 전에 파일을 꺼내고, 선택 상태·가드·초기화 실패를 문구로 보인다', () => {
  const p = read('journal/photos.js');
  assert.ok(/import \{[^}]*takePickedFiles[^}]*\} from '\.\/photoscore\.js/.test(p));
  const oc = p.slice(p.indexOf('input.onchange'), p.indexOf("box.querySelector('#pgo').onclick"));
  const take = oc.indexOf('takePickedFiles(input)'), clr = oc.indexOf('clear();');
  assert.ok(take > 0 && clr > 0 && take < clr, 'takePickedFiles(input)가 clear()보다 먼저');
  assert.ok(!oc.includes('[...input.files]'), 'clear 뒤 input.files 직접 읽기 없음');
  assert.ok(p.includes('<p class="pnote" id="psel" aria-live="polite"></p>'));
  // 안내는 목록 위, 버튼은 목록 아래 하단 고정 바(#pdock) 안
  assert.ok(p.indexOf('id="psel"') < p.indexOf('id="ppreview"') && p.indexOf('id="ppreview"') < p.indexOf('id="pdock"') && p.indexOf('id="pdock"') < p.indexOf('id="pactions"'));
  const clearFn = p.slice(p.indexOf('const clear = '), p.indexOf('\n', p.indexOf('const clear = ')));
  assert.ok(clearFn.includes("box.querySelector('#psel').textContent = ''"), 'clear()가 #psel도 비움');
  assert.ok(oc.includes('선택된 사진이 없습니다. 사진 고르기를 눌러 다시 선택해 주세요.'));
  assert.ok(oc.includes('장 확인 중…') && oc.includes('장 선택됨') && oc.includes('사진을 읽지 못했습니다. 다시 선택해 주세요.'));
  assert.ok(oc.includes('올릴 수 있는 사진이 없습니다. 아래 사유를 확인해 주세요.'));
  const go = p.slice(p.indexOf("box.querySelector('#pgo').onclick"), p.indexOf('// ── 갤러리 ──'));
  const guard = go.indexOf('if (!picked.length)');
  assert.ok(guard > 0 && guard < go.indexOf('go.disabled = true'), '#pgo 맨 앞 가드');
  assert.ok(go.includes('선택된 사진이 없습니다. 사진 고르기를 눌러 먼저 선택해 주세요.'));
  const tail = p.slice(p.lastIndexOf('init().then('));
  // 실패 문구·이스케이프·다시 불러오기 버튼은 loadFailHtml(tests/modload.test.mjs)
  assert.ok(tail.includes('.catch(') && tail.includes("loadFailHtml('가족 사진을', e)"));
  assert.ok(tail.includes('api?.onAuthChange?.('), 'onAuthChange 등록 유지');
});

test('사진 1장 선택 후 맨 위로 튀지 않음: 파일 입력은 hidden 없이 라벨을 덮고, 선택 전 위치를 복원', () => {
  const p = read('journal/photos.js');
  const tag = p.match(/<input type="file" id="pfile"[^>]*>/);
  assert.ok(tag, 'pfile 입력 존재');
  assert.ok(!/\shidden[\s>]/.test(tag[0]), 'pfile 입력에 hidden 없음(display:none이면 포커스 복귀 시 0,0으로 스크롤)');
  assert.ok(tag[0].includes('multiple') && tag[0].includes('accept="image/jpeg,image/png,image/heic,image/heif,image/webp,.heic,.heif"'));
  assert.ok(/<label class="pbtn ppick">사진 고르기<input type="file" id="pfile"[^>]*><\/label>/.test(p), '라벨 ppick 안에 입력');
  const h = read('spain/index.html');
  const css = h.split('\n').filter(l => /^#photos \.ppick/.test(l)).join('\n');
  assert.ok(css.includes('#photos .ppick{position:relative}'));
  const inp = css.match(/#photos \.ppick input\{([^}]*)\}/);
  assert.ok(inp && inp[1].includes('position:absolute') && inp[1].includes('inset:0') && inp[1].includes('opacity:0'));
  assert.ok(/#photos \.ppick:focus-within\{outline:3px solid var\(--accent\)/.test(css));
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), '하드코딩 색 없음');
  // 이중 방어: click에서 저장 → onchange 첫 await 전에 scrollTo + rAF 복원
  const up = p.slice(p.indexOf('function renderUploader'), p.indexOf("box.querySelector('#pgo').onclick"));
  assert.ok(/input\.onclick = \(\) => \{ pickScrollY = window\.scrollY; \}/.test(up), 'click 시 scrollY 저장');
  const rs = up.slice(up.indexOf('const restorePickScroll'), up.indexOf('input.onclick'));
  assert.ok(rs.includes('window.scrollTo(0, y)') && rs.includes('requestAnimationFrame(() => window.scrollTo(0, y))') && rs.includes('pickScrollY = null'));
  assert.ok(rs.indexOf('pickScrollY = null') < rs.indexOf('requestAnimationFrame'), '복원 뒤 저장값 비움');
  const oc = up.slice(up.indexOf('input.onchange'));
  const r = oc.indexOf('restorePickScroll()'), aw = oc.indexOf('await ');
  assert.ok(r > 0 && aw > 0 && r < aw, 'await photoMeta 전에 복원');
  assert.ok(r < oc.indexOf('takePickedFiles(input)') && oc.indexOf('takePickedFiles(input)') < oc.indexOf('clear();'), '복사 먼저, clear 나중 유지');
  // 업로드 완료·갤러리 갱신 뒤에는 강제 복원 없음
  const go = p.slice(p.indexOf("box.querySelector('#pgo').onclick"), p.indexOf('// ── 갤러리 ──'));
  const gal = p.slice(p.indexOf('async function loadGallery'), p.indexOf('let viewer'));
  assert.ok(!/scrollTo|restorePickScroll/.test(go + gal));
});

test('대량 선택 안내: BIG_BATCH장 초과일 때만 화면 켜 두기·나눠 올리기', () => {
  assert.equal(BIG_BATCH, 30);
  assert.equal(batchNote(0), '');
  assert.equal(batchNote(30), '');
  assert.equal(batchNote(31), '사진이 31장입니다. 올리는 동안 화면을 켜 두세요. 30장씩 나눠 올리면 더 안전합니다.');
  assert.ok(batchNote(100).includes('100장'));
});

test('100장 선택해도 버튼이 보임: 하단 고정 바, 확인 진행 표시, 작은 썸네일·지연 로딩, Wake Lock', () => {
  const p = read('journal/photos.js'), h = read('spain/index.html');
  const oc = p.slice(p.indexOf('input.onchange'), p.indexOf("box.querySelector('#pgo').onclick"));
  // 확인 중에도 바를 띄우고 i/n 진행을 보인다, 끝나면 바로 버튼
  assert.ok(oc.includes('const checking = i => `${i}/${files.length}장 확인 중…`'));
  assert.ok(oc.indexOf('dock.hidden = false') < oc.indexOf('for (const [i, f] of files.entries())'));
  assert.ok(oc.includes('prog.textContent = c;'));
  assert.ok(oc.includes('acts.hidden = !picked.length; dock.hidden = !picked.length;'));
  assert.ok(oc.includes('batchNote(files.length)'));
  // 미리보기는 지연 로딩
  assert.ok(oc.includes('<img alt="" loading="lazy" decoding="async" src='));
  // 하단 고정 바: 메뉴 버튼(16px+48px) 위, 테마 변수만
  const dockCss = h.split('\n').filter(l => /^#photos \.pdock/.test(l)).join('\n');
  assert.match(dockCss, /#photos \.pdock\{position:sticky;bottom:calc\(72px \+ env\(safe-area-inset-bottom\)\)/);
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(dockCss), '하드코딩 색 없음');
  // 폰은 한 줄 4장
  assert.ok(h.includes('#photos .ppreview{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}'));
  // Wake Lock: 업로드 시작 때 잡고 끝(finally)에 놓는다, 화면 복귀 시 다시
  const go = p.slice(p.indexOf("box.querySelector('#pgo').onclick"), p.indexOf('// ── 갤러리 ──'));
  assert.ok(go.indexOf('uploading = true; holdWake();') > 0 && go.indexOf('uploading = true; holdWake();') < go.indexOf('for (let i = 0; i < n; i++)'));
  assert.ok(go.slice(go.indexOf('} finally {')).includes('dropWake();'));
  assert.match(p, /navigator\.wakeLock\?\.request\('screen'\)/);
  assert.match(p, /if \(uploading && document\.visibilityState === 'visible'\) holdWake\(\)/);
});

test('폰 캐시 규칙: 목록 1분, 원본 최근 30장, 지워진 사진 썸네일 정리', () => {
  assert.equal(LIST_TTL_MS, 60000);
  assert.equal(listFresh(1000, 1000), true);
  assert.equal(listFresh(1000, 60999), true);
  assert.equal(listFresh(1000, 61000), false);
  assert.equal(listFresh(5000, 1000), false, '미래 시각(시계 바뀜)은 신선하지 않다');
  assert.equal(listFresh(undefined, 1000), false);
  assert.equal(PHOTO_KEEP, 30);
  assert.deepEqual(overflowKeys(['a', 'b', 'c'], 2), ['a']);
  assert.deepEqual(overflowKeys(['a'], 2), []);
  const t = p => fileUrl('thumb', p), o = p => fileUrl('photo', p);
  assert.deepEqual(staleCached([t('d1/a.jpg'), o('d1/a.jpg'), t('d1/b.jpg'), o('d1/b.jpg'), 'https://x/other'], ['d1/a.jpg']), [t('d1/b.jpg'), o('d1/b.jpg')], '다른 가족이 지운 사진은 썸네일·원본 모두');
  assert.deepEqual(staleCached([t('d1/a.jpg'), o('d1/a.jpg')], []), [t('d1/a.jpg'), o('d1/a.jpg')], '갤러리가 비면 모두 정리');
});

test('photos.js 캐시: Cache Storage·목록 캐시, 업로드·새로고침은 강제 갱신, 로그아웃 시 삭제, 같은 계정 이벤트는 다시 그리지 않음', () => {
  const p = read('journal/photos.js');
  // 썸네일·원본 모두 캐시 경유, 인증 fetch 직접 호출 없음
  assert.ok(p.includes("await cachedBlob('thumb', c.dataset.path)") && p.includes("await cachedBlob('photo', p)"));
  assert.ok(!/authFetch\(fileUrl\(/.test(p));
  const cb = p.slice(p.indexOf('async function cachedBlob'), p.indexOf('async function trimPhotos'));
  assert.ok(cb.indexOf('c.match(url)') < cb.indexOf('authFetch(url)'), '캐시 먼저');
  assert.ok(cb.includes("if (kind === 'photo') trimPhotos(c)"));
  // 목록: 저장본 먼저 보이고, 신선하면 서버에 안 묻고, 같으면 다시 안 그림
  const lg = p.slice(p.indexOf('async function loadGallery'), p.indexOf('function renderGallery'));
  assert.ok(lg.includes('if (saved && !force && listFresh(saved.t, Date.now())) return;'));
  assert.ok(lg.indexOf('renderGallery(saved.data, my)') < lg.indexOf('authFetch('));
  assert.ok(lg.includes('JSON.stringify(saved.data) === JSON.stringify(data)) return;'));
  assert.ok(p.includes('loadGallery(true); // 방금 올린 사진'));
  assert.ok(p.includes("performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload'"));
  // 개인정보: 로그아웃·가족 아님이면 캐시 삭제
  const gate = p.slice(p.indexOf('function showGate'), p.indexOf('// 업로드 중 화면 꺼짐'));
  assert.ok(gate.includes("if (state === 'login-required' || state === 'forbidden') dropPhotoCache();"));
  const drop = p.slice(p.indexOf('function dropPhotoCache'), p.indexOf('function readList'));
  assert.ok(drop.includes('localStorage.removeItem(LIST_KEY)') && drop.includes('caches.delete(CACHE)'));
  // 로그인 이벤트: 같은 계정 무시, 겹치면 한 번만
  const tail = p.slice(p.lastIndexOf('init().then('));
  assert.ok(tail.includes("if (ev !== 'SIGNED_OUT' && email && email === shownFor) return;"));
  assert.ok(tail.includes('reinit();') && !/\binit\(\);/.test(tail.slice(tail.indexOf('onAuthChange'))));
  assert.ok(p.includes('if (running) { again = true; return running; }'));
});

test('올린 사람 표시·선택 삭제: 가족 누구의 사진이든 고르고, 서버 /delete(JSON)로 보내고, 끝나면 캐시 정리·목록 강제 갱신', () => {
  assert.equal(deleteSummary({ deleted: ['a', 'b'], refused: [] }), '2장 지웠습니다. 휴지통에서 되살릴 수 있습니다.');
  assert.match(deleteSummary({ deleted: ['a'], refused: [{ path: 'b', reason: 'not found' }] }), /1장 지웠습니다\. .* 1장은 지우지 못했습니다/);
  assert.equal(deleteSummary({ deleted: [], refused: [] }), '지운 사진이 없습니다.');
  const js = read('journal/photos.js');
  assert.match(js, /class="pby">\$\{esc\(by\)\}/);
  assert.match(js, /p\.by \|\| '알 수 없음'/);
  assert.doesNotMatch(js, /dataset\.mine/);                         // 남의 사진도 선택된다
  assert.match(js, /휴지통에서 되살릴 수 있습니다/);
  const del = js.slice(js.indexOf('async function removePhotos'), js.indexOf('let viewer'));
  assert.match(del, /confirm\(/);
  assert.match(del, /authFetch\(`\$\{PHOTO_API\}\/delete`, \{ method: 'POST', headers: \{ 'Content-Type': 'application\/json' \}/);
  assert.match(del, /c\.delete\(fileUrl\('thumb', p\)\); await c\.delete\(fileUrl\('photo', p\)\)/);
  assert.match(del, /loadGallery\(true\)/);
  // 미리보기에서 바로 지우기: 같은 흐름(확인창→removePhotos), 지워지면 다음 장, 다 지우면 닫기
  assert.match(js, /class="pbtn pvdel">지우기</);
  const cur = js.slice(js.indexOf('async function deleteCurrent'), js.indexOf('// 휴지통: 가족 누구나'));
  assert.match(cur, /confirm\(delAsk\(1\)\)/);
  assert.match(cur, /removePhotos\(\[p\]\)/);
  assert.match(cur, /vPaths\.splice\(vIdx, 1\)/);
  assert.match(cur, /if \(!vPaths\.length\) return viewer\.close\(\)/);
  assert.doesNotMatch(js, EMAIL_RE);
  assert.match(js, /LIST_KEY = 'tp_list2'/); // 이전 형식(올린 사람 없음) 저장 목록은 버린다
  const html = read('spain/index.html');
  assert.doesNotMatch(html, /:not\(\[data-mine\]\)/);
});

test('끊긴 업로드: 서버에 있는 사진은 해시로 건너뛰고, 연결 끊김만 다시 시도, 남은 장수 기록', () => {
  const data = { groups: [{ photos: [{ path: 'day2_2026-12-17/20261217-120000_0a1b2c3d4e_IMG_1.jpg' }, { path: 'day2_2026-12-17/weird.jpg' }] }] };
  assert.deepEqual([...knownDigests(data)], ['0a1b2c3d4e']);
  assert.equal(knownDigests(null).size, 0);
  assert.equal(hex10(new Uint8Array([0x0a, 0x1b, 0x2c, 0x3d, 0x4e, 0xff]).buffer), '0a1b2c3d4e');
  assert.equal(shouldRetry(0, 1), true); assert.equal(shouldRetry(0, NET_RETRIES), false);
  for (const st of [401, 403, 413, 415, 500]) assert.equal(shouldRetry(st, 1), false, st);
  assert.equal(fileKey({ name: 'a.jpg', size: 3, lastModified: 9 }), fileKey({ name: 'a.jpg', size: 3, lastModified: 10 }));
  const now = Date.parse('2026-12-17T12:00:00Z');
  assert.match(pendingNote({ n: 37, t: now - 5 * 60000 }, now), /^5분 전 올리기가 37장 남은 채 멈췄습니다/);
  assert.equal(pendingNote({ n: 0, t: now }, now), '');
  assert.equal(pendingNote(null, now), '');
  const js = read('journal/photos.js');
  const go = js.slice(js.indexOf("box.querySelector('#pgo').onclick"), js.indexOf('// ── 폰 캐시 ──'));
  assert.match(go, /crypto\.subtle\.digest\('SHA-256', await f\.arrayBuffer\(\)\)/);
  assert.match(go, /known\.has\(h\)/);
  assert.match(go, /if \(!shouldRetry\(e\.status, attempt\)\) throw e;/);
  assert.match(go, /await waitBack\(attempt\)/);
  assert.match(go, /if \(h\) known\.add\(h\);/);
  assert.match(go, /남은 \$\{picked\.length\}장 다시 올리기/);
  assert.match(go, /savePending\(picked\.length\)/);
  assert.match(js, /localStorage\.removeItem\(PEND_KEY\)/); // 로그아웃이면 기록도 지움
  // 여러 번 나눠 고르기(더하기), 같은 파일은 한 번만
  assert.match(js, /filter\(f => !have\.has\(fileKey\(f\)\)\)/);
  assert.match(js, /if \(!picked\.length\) clear\(\);/);
  // 삭제 선택: 전체·일차별 한꺼번에
  assert.match(js, /data-all hidden>모두 선택/);
  assert.ok(js.includes(`class="pdaysel" hidden>이 \${placed ? '묶음' : '일차'} 사진 모두 선택`));
  // 장소별 보기: 가족 누구나 /places, 한 번 물은 사진은 다시 묻지 않음
  assert.ok(js.includes('authFetch(`${PHOTO_API}/places`)')); assert.match(js, /placesAsked/);
});

test('업로드가 다 끝나면 선택을 비우고 완료 안내, 숨긴 버튼은 실제로 숨김', () => {
  const p = readFileSync(new URL('../journal/photos.js', import.meta.url), 'utf8');
  const go = p.slice(p.indexOf("box.querySelector('#pgo').onclick"), p.indexOf('// ── 폰 캐시 ──'));
  assert.match(go, /if \(!picked\.length\) \{ clear\(\); box\.querySelector\('#psel'\)\.textContent = `\$\{summary\} — 아래 갤러리에 추가했습니다\.`; \}/);
  assert.ok(go.indexOf('clear();') < go.indexOf('loadGallery(true)'));
  const h = readFileSync(new URL('../spain/index.html', import.meta.url), 'utf8');
  assert.ok(h.includes('#photos .pbtn[hidden]{display:none}'), '.pbtn inline-flex가 [hidden]을 이기면 버튼이 남는다');
});

test('사진 크게 보기: 좌우 스와이프 방향 판정', async () => {
  const { swipeDir } = await import('../journal/photoscore.js');
  assert.equal(swipeDir(-80, 10), 1);   // 왼쪽으로 밀면 다음
  assert.equal(swipeDir(80, 10), -1);   // 오른쪽이면 이전
  assert.equal(swipeDir(-30, 0), 0);    // 짧으면 무시
  assert.equal(swipeDir(-80, 120), 0);  // 세로 스크롤이 더 크면 무시
});

test('사진 크게 보기: 갤러리 순서로 열고 이전·다음 버튼·키·스와이프, 늦게 온 원본은 버림', () => {
  const p = readFileSync(new URL('../journal/photos.js', import.meta.url), 'utf8');
  assert.ok(p.includes("openPhoto(cells.map(x => ({ path: x.dataset.path, by: x.querySelector('.pby')?.textContent || '', star: x.parentElement.querySelector('.pfav[data-kind=\"star\"]')?.getAttribute('aria-pressed') === 'true', heart: x.parentElement.querySelector('.pfav[data-kind=\"heart\"]')?.getAttribute('aria-pressed') === 'true' })), cells.indexOf(c))"));
  const v = p.slice(p.indexOf('async function openPhoto'), p.indexOf('async function init()'));
  assert.ok(v.includes('올린 사람 ${vPaths[i].by}') && v.includes('<span class="pvby">'), '크게 보기에도 올린 사람');
  assert.ok(v.includes('aria-label="이전 사진"') && v.includes('aria-label="다음 사진"'));
  assert.ok(v.includes("'ArrowLeft'") && v.includes("'ArrowRight'") && v.includes('swipeDir(dx, dy)'));
  assert.ok(v.includes("cachedBlob('thumb', p)") && v.indexOf("cachedBlob('thumb', p)") < v.indexOf("cachedBlob('photo', p)"), '썸네일 먼저');
  assert.ok(v.includes('if (tok !== vTok) return;'), '넘긴 뒤 도착한 원본 무시');
  assert.ok(v.includes("addEventListener('close'") && v.includes('vFree()'), '닫으면 blob URL 해제');
});

test('휴지통: 목록(올린 사람·지운 사람)·썸네일·되살리기 후 갤러리 강제 갱신', async () => {
  const { restoreSummary } = await import('../journal/photoscore.js');
  assert.equal(restoreSummary({ restored: ['a'], refused: [] }), '1장 되살렸습니다.');
  assert.match(restoreSummary({ restored: [], refused: [{ reason: 'exists' }, { reason: 'not found' }] }), /1장은 같은 사진이 이미 있어.*1장은 되살리지 못했습니다/);
  const js = readFileSync(new URL('../journal/photos.js', import.meta.url), 'utf8');
  const t = js.slice(js.indexOf('async function openTrash'), js.indexOf('let viewer'));
  assert.ok(t.includes('authFetch(`${PHOTO_API}/trash`)') && t.includes('/trashthumb/${encodeURIComponent(items[k].id)}'));
  assert.ok(t.includes("x.deleted_by || '기록 없음'") && t.includes("x.by || '알 수 없음'"));
  assert.ok(t.includes('authFetch(`${PHOTO_API}/restore`') && t.indexOf('loadGallery(true)') > t.indexOf('/restore'));
  assert.ok(t.includes("timeZone: 'Asia/Seoul'"));
  assert.ok((js.match(/data-trash/g) || []).length >= 3, '갤러리 바와 빈 갤러리 모두 휴지통 버튼');
});

test('즐겨찾기: 별·하트 따로 보기 필터·가족별 칩, 표시는 실패하면 되돌리고, zip은 1회용 주소로 브라우저가 직접 받기', async () => {
  const { favFilter, favChips } = await import('../journal/photoscore.js');
  const g = [{ key: 'd1', count: 3, photos: [{ path: 'd1/a', star: true, starBy: ['아빠', '엄마'], heart: false, heartBy: [] }, { path: 'd1/b', star: false, starBy: ['엄마'], heart: true, heartBy: ['아빠'] }, { path: 'd1/c', starBy: [], heartBy: [] }] },
    { key: 'd2', count: 1, photos: [{ path: 'd2/d', starBy: [], heartBy: ['엄마'] }] }];
  assert.equal(favFilter(g, 'all'), g);
  assert.deepEqual(favFilter(g, 'star:me').map(x => [x.key, x.count]), [['d1', 1]]);
  assert.deepEqual(favFilter(g, 'heart:me').flatMap(x => x.photos.map(p => p.path)), ['d1/b']);
  assert.deepEqual(favFilter(g, 'star:엄마').flatMap(x => x.photos.map(p => p.path)), ['d1/a', 'd1/b']);
  assert.deepEqual(favFilter(g, 'heart:엄마').flatMap(x => x.photos.map(p => p.path)), ['d2/d']);
  assert.deepEqual(favChips(g).map(c => c.label), ['전체 4', '★ 내 별 1', '★ 아빠 1', '★ 엄마 2', '♥ 내 하트 1', '♥ 아빠 1', '♥ 엄마 1']);
  assert.deepEqual(favChips([{ photos: [{ starBy: [], heartBy: [] }] }]), [], '즐겨찾기가 하나도 없으면 칩 없음');
  assert.deepEqual(favChips([{ photos: [{ star: false, starBy: ['엄마'], heartBy: [] }] }]).map(c => c.view), ['all', 'star:엄마'], '내 별 0이면 그 칩 없음');
  const js = readFileSync(new URL('../journal/photos.js', import.meta.url), 'utf8');
  const tf = js.slice(js.indexOf('async function toggleFav'), js.indexOf('function showFav'));
  assert.ok(tf.indexOf('set(on)') < tf.indexOf('/fav') && tf.includes('set(!on)'), '먼저 바꾸고 실패하면 되돌림');
  assert.ok(tf.includes('JSON.stringify({ path, kind, on })'));
  const dz = js.slice(js.indexOf('async function downloadZip'), js.indexOf('let viewer'));
  assert.ok(dz.includes('/zipticket') && dz.includes('a.href = PHOTO_API + t.url') && !dz.includes('.blob()'), '큰 zip을 메모리에 올리지 않음');
  assert.ok(dz.includes('e.status === 413') && dz.includes('paths.length > 300'));
  assert.ok(js.includes('class="pfav" data-kind=') && js.includes('aria-label="내 ${f.name}"'));
  assert.ok(js.includes('data-kind="star" aria-pressed="false">☆ 별') && js.includes('data-kind="heart" aria-pressed="false">♡ 하트'));
  const html = readFileSync(new URL('../spain/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('#pgallery.selecting .pfav{display:none}'));
  const rg = js.slice(js.indexOf('function renderGallery'), js.indexOf('root.innerHTML', js.indexOf('function renderGallery')));
  assert.ok(rg.includes("root.classList.remove('selecting')"), '다시 그릴 때 선택 모드 해제');
});
