import * as api from './api.js?v=20261217g27';
import { canPostThreads, AUTH_TEXT } from './authcore.js?v=20261217g27';
import { store } from './draft.js?v=20261217g27';
import { submitEntry } from './submit.js?v=20261217g27';
import { tripDayFor, fitBox, formatMadrid, defaultTags, restoredTags } from './core.js?v=20261217g27';
import { photoMeta, metaLabel } from './exif.js?v=20261217g27';
import { autoTagsFor, mergeAutoTags, suggestFrom, splitTags } from './autotags.js?v=20261217g27';
import { captionDraft, bodyFromCaption, captionFromEntry } from './captiondraft.js?v=20261217g27';
import { shareToInstagram, copyCaption, entryFiles, igResultText, IG_GUIDE, DAD_NOTE } from './igshare.js?v=20261217g27';
import { pickFromSaved, nameFromPick, CUSTOM } from './author.js?v=20261217g27';

// shortcut: index.html의 DAYS/PLACES와 같은 목록을 여기 한 번 더 둔다. 일정이 바뀌면 두 곳 모두 고친다.
const DAYS = ['12/16(수) 바르셀로나 도착', '12/17(목) 바르셀로나 → 발렌시아', '12/18(금) 그라나다', '12/19(토) 론다 · 세비야',
  '12/20(일) 콘수에그라 · 톨레도', '12/21(월) 마드리드 · 사라고사', '12/22(화) 몬세라트', '12/23(수) 바르셀로나 마지막 날', '12/24(목) 귀국'];
const PLACES = {
  1: ['바르셀로나', '기내'], 2: ['성 가족 성당', '구엘 공원', '발렌시아'], 3: ['알함브라 궁전', '알바이신 지구', '그라나다'],
  4: ['누에보 다리', '론다 투우장', '스페인 광장', '세비야 대성당', '플라멩코 공연'], 5: ['콘수에그라 풍차 언덕', '톨레도 대성당', '산토 토메 교회', '톨레도 파라도르'],
  6: ['프라도 미술관', '마요르 광장', '마드리드 왕궁', '필라르 대성당'], 7: ['몬세라트 수도원', '몬세라트 케이블카'],
  8: ['까사 밀라', '까사 바뜨요', '크리스마스 마켓', '람블라스 거리', '보께리아 시장', '고딕지구'], 9: ['공항', '기내']
};
const MAX = 10;
const $ = id => document.getElementById(id);
const formDraft = store('form'), upDraft = store('upload');
let files = [], editing = null;
// 사진 메타(도시/장소 이름과 촬영 날짜만, 좌표 없음). 파일 객체를 키로 기억한다.
const metas = new WeakMap();
let autoAdded = [], dismissed = [], dayTouched = false, placeTouched = false;
let pending = null;   // 확인 화면에 올라간 글
let last = null;      // 방금 올린 글의 인스타 공유 데이터 { files, caption }
const igCache = new Map(); // 내 글 목록 공유용 사진 파일

async function resize(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { w, h } = fitBox(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close?.();
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.82));
}

function fillDays() {
  $('day').innerHTML = DAYS.map((d, i) => `<option value="${i + 1}">${i + 1}일차 ${d}</option>`).join('');
  $('day').value = String(tripDayFor(new Date()));
  fillPlaces();
}
function fillPlaces() {
  const d = +$('day').value;
  $('place').innerHTML = '<option value="">고르지 않음</option>' + PLACES[d].map(p => `<option>${p}</option>`).join('');
}
function showFiles() {
  $('thumbs').innerHTML = '';
  files.forEach((f, i) => {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.alt = `사진 ${i + 1}`; img.src = URL.createObjectURL(f);
    const x = document.createElement('button'); x.type = 'button'; x.className = 'rm'; x.textContent = '빼기';
    x.setAttribute('aria-label', `사진 ${i + 1} 빼기`); x.onclick = () => { files.splice(i, 1); readMetas(); };
    const m = document.createElement('span'); m.className = 'meta'; m.textContent = metaLabel(metas.get(f));
    li.append(img, x, m); $('thumbs').append(li);
  });
  $('count').textContent = files.length ? `${files.length}/${MAX}장` : '';
}
// 사진 메타를 읽어 사진 아래 요약, 자동 태그, 일차/장소 제안을 반영한다.
async function readMetas() {
  await Promise.all(files.filter(f => typeof f !== 'string' && !metas.has(f)).map(async f => metas.set(f, await photoMeta(f).catch(() => null))));
  const list = files.map(f => metas.get(f)).filter(Boolean);
  const r = mergeAutoTags($('tags').value, autoAdded, autoTagsFor(list), dismissed);
  $('tags').value = r.tags; autoAdded = r.added;
  const sg = suggestFrom(list);
  if (sg && !editing) {
    if (!dayTouched && +$('day').value !== sg.day) { $('day').value = String(sg.day); fillPlaces(); }
    if (!placeTouched && sg.spot && [...$('place').options].some(o => o.value === sg.spot)) $('place').value = sg.spot;
  }
  showFiles(); saveForm();
}
// 사용자가 태그칸을 고치면, 지운 자동 태그는 다시 넣지 않고 남은 것만 자동 태그로 기억한다.
function onTagsEdited() {
  const now = new Set(splitTags($('tags').value));
  dismissed = [...new Set([...dismissed, ...autoAdded.filter(t => !now.has(t))])];
  autoAdded = autoAdded.filter(t => now.has(t));
}
function currentName() { return nameFromPick($('who').value, $('name').value); }
function syncWho() { $('nameRow').hidden = $('who').value !== CUSTOM; }
function fields() {
  return { day: +$('day').value, place: $('place').value, title: $('title').value.trim(), body: $('body').value.trim(), tags: $('tags').value.trim(), threads: $('threads').checked };
}
// 태그를 본문 끝에 한 줄 띄워 붙인다. 이미 같은 태그 문자열이 있으면 그대로 둔다.
const withTags = (body, tags) => !tags || body.includes(tags) ? body : (body ? body + '\n\n' + tags : tags);
async function saveForm() { if (!editing) await formDraft.save({ ...fields(), files, autoAdded, dismissed, dayTouched, placeTouched }); }
function say(msg, kind = '') { $('status').textContent = msg; $('status').className = 'status ' + kind; }

async function onSubmit(e) {
  e.preventDefault();
  const name = currentName();
  if (!name) return say($('who').value === CUSTOM ? '이름(또는 애칭)을 적어 주세요.' : '누가 쓰는지 골라 주세요.', 'err');
  api.saveName(name);
  const f = fields();
  if (!f.body && !files.length && !editing) return say('소감이나 사진 중 하나는 있어야 합니다.', 'err');
  if (!editing) return openConfirm(f, name);
  $('go').disabled = true;
  try {
    await api.saveEntry({ ...editing, day: f.day, place: f.place || null, title: f.title, body: withTags(f.body, f.tags) }, name);
    say('고쳤습니다. 스레드에 이미 올라간 글은 그대로입니다.', 'ok'); editing = null; resetForm();
    await listMine();
  } catch (err) {
    say(`${err.message || err} 연결이 돌아오면 다시 저장해 주세요.`, 'err');
  } finally { $('go').disabled = false; }
}

// [올리기] → 확인 화면: 사진 썸네일 + 캡션 초안(편집 가능)
function openConfirm(f, name) {
  pending = { f, name };
  $('caption').value = captionDraft({ title: f.title, body: f.body, day: f.day, place: f.place, tags: f.tags, author: name });
  $('cthumbs').innerHTML = '';
  files.forEach((file, i) => { const li = document.createElement('li'); const img = document.createElement('img'); img.alt = `사진 ${i + 1}`; img.src = URL.createObjectURL(file); li.append(img); $('cthumbs').append(li); });
  $('form').hidden = true; $('confirm').hidden = false; $('done').hidden = true; say('');
  $('confirmH').scrollIntoView({ block: 'start' }); $('caption').focus({ preventScroll: true });
}
function closeConfirm() { $('confirm').hidden = true; $('form').hidden = false; pending = null; }

async function approve() {
  if (!pending) return;
  const { f, name } = pending;
  const caption = $('caption').value.trim();
  // 본문 = 승인된 캡션에서 주소 줄만 뺀 것(태그 줄 포함). 이미 태그가 들어 있으니 withTags를 다시 쓰지 않는다.
  const body = bodyFromCaption(caption, f.title);
  api.saveName(name);
  $('approve').disabled = true; $('back').disabled = true;
  try {
    let done = 0;
    const tracked = { ...api, uploadPhoto: async (...a) => { const p = await api.uploadPhoto(...a); say(`사진 ${++done}/${files.length} 올리는 중`); return p; } };
    say(files.length ? `사진 0/${files.length} 올리는 중` : '올리는 중');
    const r = await submitEntry({ ...f, body, files }, { ...tracked, saveEntry: entry => tracked.saveEntry(entry, name) }, upDraft, resize);
    // 공유용 사진은 다시 저장한 JPEG(EXIF·위치 없음)로 미리 만들어 둔다.
    const igFiles = [];
    for (let i = 0; i < files.length; i++) { try { igFiles.push(new File([await resize(files[i])], `${f.day}일차-${i + 1}.jpg`, { type: 'image/jpeg' })); } catch { /* 읽지 못한 사진은 뺀다 */ } }
    last = { files: igFiles, caption };
    await formDraft.clear(); resetForm();
    showDone(name);
    let msg = '올렸습니다.';
    if (r.skipped) msg += ` 사진 ${r.skipped}장은 형식을 읽지 못해 빠졌습니다(JPEG로 저장 후 다시 올려 주세요).`;
    if (r.threads.status === 'posted') msg += ' 스레드에도 올라갔습니다.';
    else if (r.threads.status === 'failed') msg += ' 스레드 게시는 실패했습니다. 아래 내 글에서 다시 올릴 수 있습니다.';
    say(msg, 'ok');
    listMine();
  } catch (err) {
    say(`${err.message || err} 연결이 돌아오면 [이대로 올리기]를 다시 누르세요. 쓰던 글과 이미 올린 사진은 남아 있습니다.`, 'err');
  } finally { $('approve').disabled = false; $('back').disabled = false; }
}

function showDone(name) {
  pending = null;
  $('confirm').hidden = true; $('form').hidden = true; $('done').hidden = false;
  $('igGuide').textContent = IG_GUIDE;
  $('dadNote').hidden = name !== '아빠'; $('dadNote').textContent = DAD_NOTE;
  $('doneH').scrollIntoView({ block: 'start' });
}
async function igShare(getData, btn) {
  btn.disabled = true;
  try { const data = await getData(); const r = await shareToInstagram(data); say(igResultText(r), r === 'blocked' ? '' : 'ok'); }
  catch (x) { say('인스타 공유를 열지 못했습니다: ' + (x.message || x), 'err'); }
  finally { btn.disabled = false; }
}
function resetForm() { $('title').value = ''; $('body').value = ''; $('tags').value = defaultTags(new Date()); files = []; autoAdded = []; dismissed = []; dayTouched = placeTouched = false; showFiles(); $('go').textContent = '올리기'; $('cancel').hidden = true; $('photosRow').hidden = false; }

async function listMine() {
  let mine;
  try { mine = (await api.listMine()).reverse(); }
  catch (err) { say(`내 글을 불러오지 못했습니다. ${err.message || err}`, 'err'); return; }
  const ul = $('mine'); ul.innerHTML = mine.length ? '' : '<li class="empty">아직 올린 글이 없습니다.</li>';
  mine.forEach(e => {
    const li = document.createElement('li');
    const t = document.createElement('div'); t.className = 'mt';
    t.textContent = `${e.day}일차 · ${e.title || (e.body || '').slice(0, 24) || '사진'} · ${formatMadrid(e.created_at)}`;
    const st = document.createElement('div'); st.className = 'ms';
    st.textContent = { posted: '스레드에 올라감', failed: '스레드 게시 실패', pending: '스레드 올리는 중', off: '스레드에 안 올림' }[e.threads_status] || '';
    const row = document.createElement('div'); row.className = 'mrow';
    const b = (label, fn) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.onclick = fn; row.append(x); };
    b('고치기', () => { editing = e; $('done').hidden = true; $('confirm').hidden = true; $('form').hidden = false; $('day').value = e.day; fillPlaces(); $('place').value = e.place || ''; $('title').value = e.title; $('body').value = e.body; $('tags').value = '';
      $('photosRow').hidden = true; $('go').textContent = '고친 내용 저장'; $('cancel').hidden = false; $('body').focus(); });
    if (e.photos?.length || e.body) b('내 인스타에 올리기', ev => igShare(async () => {
      if (!igCache.has(e.id)) igCache.set(e.id, await entryFiles(e, api.photoUrl)); // 비공개 버킷: 사진마다 서명 URL(비동기)
      return { files: igCache.get(e.id), caption: captionFromEntry(e) };
    }, ev.target));
    // 스레드 게시는 본인 로그인 글만(레거시 기기 식별자 글은 서버도 거부한다)
    if (e.threads_status !== 'posted' && canPostThreads(e, user, userFam)) b('스레드에 올리기', async () => {
      say('스레드에 올리는 중'); try { const r = await api.requestThreads(e.id); say(r.status === 'posted' ? '스레드에 올라갔습니다.' : '스레드 게시 실패: ' + (r.error || ''), r.status === 'posted' ? 'ok' : 'err'); } catch (x) { say('스레드 게시 실패: ' + x.message, 'err'); } listMine(); });
    li.append(t, st, row); ul.append(li);
  });
}

async function showApp() {
  const p = pickFromSaved(api.savedName()); $('who').value = p.who; $('name').value = p.custom; syncWho();
  const d = await formDraft.load();
  if (d) { $('day').value = d.day; fillPlaces(); $('place').value = d.place || ''; $('title').value = d.title; $('body').value = d.body; $('tags').value = restoredTags(d, new Date()); $('threads').checked = d.threads; files = d.files || [];
    autoAdded = d.autoAdded || []; dismissed = d.dismissed || []; dayTouched = !!d.dayTouched; placeTouched = !!d.placeTouched; showFiles(); readMetas();
    say(d.source === 'moments' ? '사진 갤러리에서 만든 초안입니다. 아직 게시 전입니다. 확인하고 [올리기] → [이대로 올리기]를 눌러야 가족에게 공개됩니다.' : '올리다 멈춘 글이 있습니다. [올리기]를 누르면 이어서 올립니다.'); }
  listMine();
}

// ── 글쓰기 로그인 게이트 ──
// 확인이 끝나기 전에는 폼을 보이지 않는다(#app은 처음부터 hidden). 여행일기 보기(spain/#journal)도 같은 가족 로그인을 쓴다.
let user = null, userFam = null, started = false, blockedEmail = '';
function showGate(state) {
  $('app').hidden = true; $('mineWrap').hidden = true; $('gate').hidden = false;
  const checking = state === 'checking';
  $('gateMsg').textContent = state === 'forbidden' && blockedEmail
    ? `${blockedEmail} 계정은 여행일기 허용 목록에 없어 로그아웃했습니다. ${AUTH_TEXT.forbidden}`
    : AUTH_TEXT[state] || '';
  $('gateMsg').className = state === 'forbidden' ? 'lead warn' : 'lead';
  $('login').hidden = checking;
  $('login').textContent = state === 'forbidden' ? '다른 구글 계정으로 로그인' : '구글 계정으로 로그인';
}
// 매 호출마다 순번을 올려, 늦게 끝난 이전 확인 결과가 최신 상태를 덮어쓰지 않게 한다(비동기 경합 가드).
let authSeq = 0;
async function refreshAuth() {
  const seq = ++authSeq;
  let access;
  try { access = await api.currentAccess(); } catch { access = { user: null, state: 'checking', isFamily: null, failed: true }; }
  if (seq !== authSeq) return; // 더 새로운 확인이 진행 중
  const { user: u, state } = access;
  if (state === 'forbidden') {
    // 서버가 가족이 아니라고 판정한 계정은 세션을 남기지 않는다. 안내 문구는 blockedEmail로 계속 유지한다.
    blockedEmail = u.email; user = null; userFam = null;
    await api.signOut();
    if (seq !== authSeq) return;
    return showGate('forbidden');
  }
  if (state === 'login-required' && !access.failed) { user = null; userFam = null; return showGate(blockedEmail ? 'forbidden' : 'login-required'); }
  if (state !== 'allowed') {
    // 판정 불가(RPC 오류·서버 미적용 등): 글쓰기 차단(fail-closed). 세션은 유지하고 새로고침을 안내한다.
    user = null; userFam = null;
    return showGate('checking');
  }
  blockedEmail = ''; user = u; userFam = access.isFamily;
  $('gate').hidden = true; $('app').hidden = false; $('mineWrap').hidden = false;
  $('whoami').textContent = `${u.email} 로그인 중`;
  if (!started) { started = true; startApp(); } else listMine();
}

async function init() {
  if (!api.configured) { $('setup').hidden = false; $('mineWrap').hidden = true; return; }
  showGate('checking');
  $('login').onclick = async () => {
    $('login').disabled = true; blockedEmail = '';
    try { await api.signInWithGoogle(); } catch (x) { say(x.message || String(x), 'err'); $('login').disabled = false; }
  };
  $('logout').onclick = async () => { $('logout').disabled = true; await api.signOut(); $('logout').disabled = false; refreshAuth(); };
  api.onAuthChange(() => refreshAuth());
  await refreshAuth();
}

function startApp() {
  fillDays();
  $('tags').value = defaultTags(new Date());
  $('day').onchange = () => { dayTouched = true; fillPlaces(); saveForm(); };
  $('place').addEventListener('change', () => { placeTouched = true; });
  $('tags').addEventListener('input', onTagsEdited);
  ['place', 'title', 'body', 'tags', 'threads'].forEach(id => $(id).addEventListener('change', saveForm));
  $('who').addEventListener('change', () => { syncWho(); if ($('who').value === CUSTOM) $('name').focus(); const n = currentName(); if (n) api.saveName(n); });
  $('name').addEventListener('change', () => { const n = currentName(); if (n) api.saveName(n); });
  $('approve').onclick = approve;
  $('back').onclick = () => { closeConfirm(); $('body').focus(); };
  $('igShare').onclick = ev => igShare(async () => last || { files: [], caption: '' }, ev.currentTarget);
  $('igCopy').onclick = async () => { try { await copyCaption(last?.caption || ''); say('캡션을 복사했습니다.', 'ok'); } catch { say('복사하지 못했습니다.', 'err'); } };
  $('again').onclick = () => { $('done').hidden = true; $('form').hidden = false; last = null; say(''); };
  $('pick').onchange = e => {
    const add = [...e.target.files]; e.target.value = '';
    if (files.length + add.length > MAX) say(`사진은 한 번에 ${MAX}장까지입니다. 앞의 ${MAX - files.length}장만 넣었습니다.`, 'err');
    files = files.concat(add).slice(0, MAX); showFiles(); readMetas();
  };
  $('form').onsubmit = onSubmit;
  $('cancel').onclick = () => { editing = null; resetForm(); say(''); };
  showApp();
}
init();
