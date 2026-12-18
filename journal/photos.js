// 스페인 페이지의 "가족 사진" 섹션: 업로드(EXIF 촬영일시로 일차 분리) + 일차별 썸네일 갤러리.
// 여행일기와 같은 게이트: 비로그인이면 로그인 안내만, 로그인했지만 가족이 아니면 접근 불가 안내만.
// 사진은 NAS에 있고 photos.lupa.kr 서버가 매 요청마다 토큰으로 가족 여부를 확인한다. 공개 URL은 없다.
// 썸네일·원본은 인증 fetch → blob URL로만 보여준다(브라우저 주소로 직접 열 수 없음).
import { SUPABASE_URL } from './config.js?v=20261217g33';
import { photoMeta } from './exif.js?v=20261217g33';
import { checkFile, previewLabel, takenAtFor, errorText, groupTitle, fileUrl, uploadUrl, shortTime, filePercent, overallPercent, takePickedFiles, batchNote, listFresh, overflowKeys, staleCached, swipeDir, favFilter, favChips, FAV, deleteSummary, restoreSummary, knownDigests, hex10, shouldRetry, fileKey, pendingNote, PHOTO_API } from './photoscore.js?v=20261217g33';
import { importRetry, retryUrl, loadFailHtml } from './modload.js?v=20261217g33';
import { placeGroups } from './moments.js?v=20261217g33';

const root = document.getElementById('pgallery');
const box = document.getElementById('pupload');
const statusEl = document.getElementById('pstatus');
let api = null, seq = 0, blobs = [], favView = 'all', curData = null;
// 보기: 장소별(기본, 시간순·장소 묶음) / 일차별(예전 보기). 장소 정보는 사진 서버 /places에서 받아 이 페이지 동안 기억한다.
const VIEW_KEY = 'tp_view';
let byPlace = (() => { try { return localStorage.getItem(VIEW_KEY) !== 'day'; } catch { return true; } })();
let places = null, placesJob = null, placesErr = '', placesAsked = new Set();
// 한 번 물어본 사진은 다시 묻지 않는다(저장된 예전 목록에만 있는 지운 사진 때문에 되풀이하지 않게)
function loadPlaces(paths) {
  paths.forEach(p => placesAsked.add(p));
  placesJob ||= authFetch(`${PHOTO_API}/places`).then(r => r.json()).then(d => { places = new Map((d.photos || []).map(p => [p.path, p])); placesErr = ''; })
    .catch(e => { placesErr = `장소 정보를 받지 못해 일차별로 보여 줍니다(${e.message || e}).`; })
    .finally(() => { placesJob = null; if (curData) renderGallery(curData, seq); });
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function freeBlobs() { blobs.forEach(u => URL.revokeObjectURL(u)); blobs = []; }

async function authFetch(url, opts = {}) {
  const token = await api.accessToken();
  if (!token) { const e = new Error(errorText(401)); e.status = 401; throw e; }
  let r;
  try { r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` }, cache: 'no-store' }); }
  catch { const e = new Error(errorText(0)); e.status = 0; throw e; }
  if (!r.ok) { const e = new Error(errorText(r.status)); e.status = r.status; throw e; }
  return r;
}

// 업로드만 XMLHttpRequest: fetch는 업로드 진행률을 주지 않는다. 토큰·헤더·응답 처리는 authFetch와 같은 계약.
async function uploadFile(f, meta, onProgress) {
  const token = await api.accessToken();
  if (!token) { const e = new Error(errorText(401)); e.status = 401; throw e; }
  return new Promise((resolve, reject) => {
    const fail = s => { const e = new Error(errorText(s)); e.status = s; reject(e); };
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl(f.name, takenAtFor(meta)));
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return fail(xhr.status);
      try { resolve(JSON.parse(xhr.responseText)); } catch (x) { reject(x); }
    };
    xhr.onerror = () => fail(0);
    xhr.onabort = () => fail(0);
    xhr.send(f);
  });
}

// 진행바(role=progressbar) 너비와 aria-valuenow를 함께 맞춘다
function setBar(bar, pct) {
  if (!bar) return;
  bar.querySelector('i').style.width = pct + '%';
  bar.setAttribute('aria-valuenow', String(pct));
}

function showGate(state) {
  freeBlobs();
  // 로그아웃·다른 계정·가족 아님: 이 폰에 남긴 가족 사진 캐시를 지운다(판정 불가 checking은 일시 오류일 수 있어 남긴다)
  if (state === 'login-required' || state === 'forbidden') dropPhotoCache();
  if (box) { box.hidden = true; box.innerHTML = ''; }
  if (statusEl) statusEl.textContent = '';
  const msg = state === 'forbidden'
    ? '이 구글 계정은 가족 사진에 접근할 수 없습니다. 가족 사진은 허용된 가족 계정만 보고 올릴 수 있습니다. 다른 계정으로 로그인해 주세요.'
    : state === 'checking'
      ? '가족 사진 권한을 확인하고 있습니다. 이 문구가 계속 보이면 잠시 뒤 새로고침해 주세요.'
      : '가족 사진은 가족만 보고 올릴 수 있습니다. 허용된 구글 계정으로 로그인해 주세요.';
  root.innerHTML = `<div class="jgate" data-auth-gate="google"><p class="jempty${state === 'forbidden' ? ' warn' : ''}" role="status">${esc(msg)}</p>` +
    (state === 'checking' ? '<button type="button" class="jbtn" data-reload>새로고침</button>' :`<button type="button" class="jbtn plogin">${state === 'forbidden' ? '다른 구글 계정으로 로그인' : '구글 계정으로 로그인'}</button> <a class="plink" href="#journal">여행일기 로그인으로 가기</a>`) + '</div>';
  const b = root.querySelector('.plogin');
  if (b) b.onclick = async () => {
    b.disabled = true;
    try { await api.signInWithGoogle('/spain/#photos'); }
    catch (x) { b.disabled = false; const p = root.querySelector('.jgate p'); if (p) p.textContent = x.message || String(x); }
  };
}

// 업로드 중 화면 꺼짐 방지(Wake Lock, 지원 브라우저만). 화면이 숨겨지면 브라우저가 풀어 버리므로 다시 보일 때 다시 잡는다.
let wake = null, uploading = false;
async function holdWake() { try { wake = (await navigator.wakeLock?.request('screen')) || null; } catch { wake = null; } }
function dropWake() { uploading = false; wake?.release?.().catch(() => {}); wake = null; }
document.addEventListener('visibilitychange', () => { if (uploading && document.visibilityState === 'visible') holdWake(); });

// 끊긴 업로드 기록: 페이지가 닫히거나 새로 열려도 "N장 남은 채 멈춤"을 알려 준다(사진 자체는 저장하지 않는다)
const PEND_KEY = 'tp_pending';
function savePending(n) { try { n > 0 ? localStorage.setItem(PEND_KEY, JSON.stringify({ n, t: Date.now() })) : localStorage.removeItem(PEND_KEY); } catch { /* 저장소 없음 */ } }
function readPending() { try { return JSON.parse(localStorage.getItem(PEND_KEY) || 'null'); } catch { return null; } }
// 화면이 보이고 온라인일 때까지 기다린 뒤(보이면 조금 쉬고) 돌아온다
function waitBack(attempt) {
  const ready = () => document.visibilityState === 'visible' && navigator.onLine !== false;
  return new Promise(resolve => {
    const go = () => setTimeout(resolve, Math.min(15000, 1500 * attempt));
    if (ready()) return go();
    const h = () => { if (!ready()) return; document.removeEventListener('visibilitychange', h); window.removeEventListener('online', h); go(); };
    document.addEventListener('visibilitychange', h); window.addEventListener('online', h);
  });
}

// ── 업로드 ──
function renderUploader() {
  box.hidden = false;
  box.innerHTML = `<label class="pbtn ppick">사진 고르기<input type="file" id="pfile" accept="image/jpeg,image/png,image/heic,image/heif,image/webp,.heic,.heif" multiple></label>
<p class="pnote">사진의 촬영 시각(EXIF)으로 일차를 나눠 NAS에 원본 그대로 저장합니다. 촬영 시각이 없으면 파일 날짜, 그것도 없으면 올린 시각 기준입니다. 한 장 최대 50MB.</p>
<p class="pnote" id="psel" aria-live="polite"></p>
<ul class="ppreview" id="ppreview"></ul>
<div class="pdock" id="pdock" hidden><span id="pprog" aria-live="polite"></span><div class="pactions" hidden id="pactions"><button type="button" class="pbtn" id="pgo">올리기</button><button type="button" class="pbtn ghost" id="pclear">선택 취소</button></div>
<div class="poverall" id="poverall" hidden><div class="pbar" role="progressbar" aria-label="전체 업로드 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div><span class="ptext"></span></div></div>`;
  // 안내(#psel)는 목록 위, 버튼·진행(#pdock)은 목록 아래에서 화면 하단에 붙는다(sticky): 100장을 골라도 버튼이 늘 보인다
  const input = box.querySelector('#pfile'), list = box.querySelector('#ppreview'), acts = box.querySelector('#pactions'), dock = box.querySelector('#pdock');
  const overall = box.querySelector('#poverall'), obar = overall.querySelector('.pbar'), otext = overall.querySelector('.ptext');
  let picked = [], previews = [];
  const resetOverall = () => { overall.hidden = true; obar.classList.remove('fail'); setBar(obar, 0); otext.textContent = ''; };
  const pickLabel = box.querySelector('.ppick').firstChild;
  const clear = () => { previews.forEach(u => URL.revokeObjectURL(u)); previews = []; picked = []; list.innerHTML = ''; acts.hidden = true; dock.hidden = true; input.value = ''; box.querySelector('#pprog').textContent = ''; box.querySelector('#psel').textContent = ''; const g = box.querySelector('#pgo'); g.hidden = false; g.textContent = '올리기'; pickLabel.textContent = '사진 고르기'; resetOverall(); };
  box.querySelector('#pclear').onclick = clear;
  const pend = pendingNote(readPending());
  if (pend) box.querySelector('#psel').textContent = pend;
  // 모바일은 파일 선택기가 닫힌 뒤 입력으로 포커스를 되돌리며 스크롤한다. 선택기 열기 직전 위치를 기억해 되돌린다.
  // 업로드 완료·갤러리 갱신 뒤에는 복원하지 않는다(그 사이 사용자가 스크롤할 수 있다).
  let pickScrollY = null;
  const restorePickScroll = () => {
    if (pickScrollY === null) return;
    const y = pickScrollY; pickScrollY = null;
    window.scrollTo(0, y);
    requestAnimationFrame(() => window.scrollTo(0, y)); // 포커스 스크롤이 change 뒤에 오는 브라우저 대비
  };
  input.onclick = () => { pickScrollY = window.scrollY; };
  input.onchange = async () => {
    restorePickScroll(); // await 전에 동기 실행
    // 이미 고른 사진이 있으면 더해서 고른다(폰 사진 선택기가 한 번에 100장까지만 고르게 하는 경우 여러 번 나눠 고르기)
    const have = new Set(picked.map(p => fileKey(p.f)));
    const files = takePickedFiles(input).filter(f => !have.has(fileKey(f))); // input.value=''로 선택을 지운다
    if (!picked.length) clear();
    const sel = box.querySelector('#psel');
    if (!files.length) { sel.textContent = picked.length ? `새로 더한 사진이 없습니다. 지금 ${picked.length}장 선택됨.` : '선택된 사진이 없습니다. 사진 고르기를 눌러 다시 선택해 주세요.'; return; }
    const base = picked.length;
    const prog = box.querySelector('#pprog'), note = batchNote(files.length);
    const checking = i => `${i}/${files.length}장 확인 중…`;
    sel.textContent = checking(0) + (note ? ' ' + note : '');
    prog.textContent = checking(0); dock.hidden = false;
    try {
      for (const [i, f] of files.entries()) {
        const err = checkFile(f);
        const meta = err ? null : await photoMeta(f).catch(() => null);
        const url = URL.createObjectURL(f); previews.push(url);
        const li = document.createElement('li');
        const label = err || previewLabel(meta);
        li.title = `${f.name} · ${label}`;
        // 작은 썸네일(한 줄 4장). 원본 미리보기는 화면에 올 때만 그린다(대량 선택 시 메모리 절약)
        li.innerHTML = `<img alt="" loading="lazy" decoding="async" src="${esc(url)}"><b>${esc(f.name)}</b><span class="pmeta">${esc(label)}</span><span class="pst">${err ? '' : '대기'}</span>` +
          (err ? '' : `<div class="pbar pfbar" role="progressbar" aria-label="${esc(f.name)} 업로드 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>`);
        // HEIC 등 브라우저가 못 그리는 형식은 이름만 보인다
        li.querySelector('img').onerror = function () { this.replaceWith(Object.assign(document.createElement('span'), { className: 'pnoimg', textContent: 'HEIC' })); };
        if (err) li.classList.add('bad');
        list.append(li);
        if (!err) picked.push({ f, meta, li });
        const c = checking(i + 1);
        prog.textContent = c; sel.textContent = c + (note ? ' ' + note : '');
      }
    } catch (e) {
      dock.hidden = true;
      sel.textContent = `사진을 읽지 못했습니다. 다시 선택해 주세요. (${e?.message || e})`;
      return;
    }
    acts.hidden = !picked.length; dock.hidden = !picked.length;
    if (picked.length) { pickLabel.textContent = '사진 더 고르기'; const g = box.querySelector('#pgo'); g.hidden = false; g.textContent = '올리기'; }
    prog.textContent = picked.length ? `${picked.length}장 선택됨` : '';
    sel.textContent = picked.length ? `${picked.length}장 선택됨${base ? `(이번에 ${picked.length - base}장 더함)` : ''} — 화면 아래 올리기 버튼을 누르세요. 더 올릴 사진은 '사진 더 고르기'로 더할 수 있습니다.${note ? ' ' + note : ''}` : '올릴 수 있는 사진이 없습니다. 아래 사유를 확인해 주세요.';
  };
  box.querySelector('#pgo').onclick = async () => {
    if (!picked.length) { box.querySelector('#psel').textContent = '선택된 사진이 없습니다. 사진 고르기를 눌러 먼저 선택해 주세요.'; return; }
    const go = box.querySelector('#pgo'), cancel = box.querySelector('#pclear'), prog = box.querySelector('#pprog');
    go.disabled = true; cancel.disabled = true; input.disabled = true;
    uploading = true; holdWake(); // 업로드 동안 화면이 꺼지지 않게
    const n = picked.length, totalBytes = picked.reduce((s, p) => s + p.f.size, 0);
    // 재시도 때도 남은 파일만 기준으로 처음부터: 파일별 바 0/대기, 전체 바 0
    for (const { li } of picked) {
      li.classList.remove('bad');
      const bar = li.querySelector('.pfbar'); bar.classList.remove('fail'); setBar(bar, 0);
      li.querySelector('.pst').textContent = '대기';
    }
    obar.classList.remove('fail'); setBar(obar, 0); overall.hidden = false;
    let ok = 0, fail = 0, doneBytes = 0, tried = 0, stopped = null, skipped = 0;
    let summary = '';
    // 서버에 이미 있는 사진(같은 내용)은 보내지 않는다: 끊긴 뒤 같은 사진들을 다시 골라도 남은 것만 올라간다
    let known = new Set();
    try { known = knownDigests(await (await authFetch(`${PHOTO_API}/list`)).json()); } catch { known = knownDigests(readList()?.data); }
    savePending(n);
    const showOverall = (pct, i, name) => { setBar(obar, pct); otext.textContent = `${pct}% · ${i}/${n}장 · ${name}`; };
    try {
      for (let i = 0; i < n; i++) {
        const { f, meta, li } = picked[i];
        const st = li.querySelector('.pst'), bar = li.querySelector('.pfbar');
        prog.textContent = `${i + 1}/${n}장 올리는 중…`;
        st.textContent = '0%';
        showOverall(Math.min(99, overallPercent(doneBytes, 0, totalBytes)), i + 1, f.name);
        try {
          let h = null;
          try { h = hex10(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())); } catch { /* 해시 실패면 그냥 보낸다(서버가 중복을 다시 거른다) */ }
          if (h && known.has(h)) {
            setBar(bar, 100); st.textContent = '이미 있음(건너뜀)'; li.classList.add('done'); ok++; skipped++;
          } else {
            let j;
            for (let attempt = 1; ; attempt++) {
              try {
                j = await uploadFile(f, meta, (loaded, total) => {
                  const fp = Math.min(99, filePercent(loaded, total));
                  setBar(bar, fp); st.textContent = `${fp}%`;
                  showOverall(Math.min(99, overallPercent(doneBytes, f.size * fp / 100, totalBytes)), i + 1, f.name);
                });
                break;
              } catch (e) {
                if (!shouldRetry(e.status, attempt)) throw e;
                // 연결 끊김: 화면이 꺼졌거나 다른 앱으로 갔으면 돌아올 때까지 기다렸다가 같은 사진부터 다시 올린다
                const away = document.visibilityState !== 'visible';
                st.textContent = away ? '멈춤 — 화면으로 돌아오면 이어 올립니다' : `연결 끊김 — 다시 시도 ${attempt}`;
                prog.textContent = `${i + 1}/${n}장: ${st.textContent}`;
                await waitBack(attempt);
                if (document.visibilityState === 'visible') holdWake();
              }
            }
            if (h) known.add(h); // 같은 묶음 안의 같은 사진도 한 번만
            setBar(bar, 100);
            st.textContent = j.duplicate ? '이미 있음' : `저장됨(${j.day ? j.day + '일차' : j.date})`;
            li.classList.add('done'); ok++;
          }
          savePending(n - ok - fail);
        } catch (e) {
          st.textContent = e.message; li.classList.add('bad'); bar.classList.add('fail'); fail++;
          if (e.status === 401 || e.status === 403) stopped = e;
        }
        // 실패도 시도가 끝났으면 처리 완료 바이트에 넣는다(전부 시도하면 100%)
        doneBytes += f.size; tried++;
        if (stopped) break;
      }
    } finally {
      summary = `완료: ${ok}장${skipped ? `(이미 있던 ${skipped}장 건너뜀)` : ''}${fail ? `, 실패 ${fail}장` : ''}`;
      prog.textContent = summary;
      if (tried < n) {
        // 로그인 만료·권한 없음으로 중단: 남은 파일이 있으니 100%로 보이지 않게
        obar.classList.add('fail');
        setBar(obar, Math.min(99, overallPercent(doneBytes, 0, totalBytes)));
        otext.textContent = `중단: ${stopped ? stopped.message : '업로드가 멈췄습니다.'} · ${tried}/${n}장 시도 · ${summary}, 남은 ${n - tried}장`;
      } else {
        if (fail) obar.classList.add('fail');
        setBar(obar, 100);
        otext.textContent = `100% · ${n}/${n}장 · ${summary}`;
      }
      go.disabled = false; cancel.disabled = false; input.disabled = false;
      dropWake();
    }
    picked = picked.filter(p => !p.li.classList.contains('done'));
    savePending(picked.length);
    // 다 올라가면 선택을 비우고 완료 안내만 남긴다(올리기·선택 취소가 남아 업로드 전처럼 보이던 문제)
    if (!picked.length) { clear(); box.querySelector('#psel').textContent = `${summary} — 아래 갤러리에 추가했습니다.`; }
    else acts.querySelector('#pgo').textContent = `남은 ${picked.length}장 다시 올리기`; // 실패·중단된 사진만 다시 보낸다
    loadGallery(true); // 방금 올린 사진이 보이게 목록을 다시 받는다
  };
}

// ── 폰 캐시 ──
// 사진 파일 이름에 고유값이 붙어 같은 경로는 내용이 같다 → 한 번 받은 썸네일·원본은 Cache Storage에서 꺼낸다(서버 응답은 그대로 no-store).
// 목록은 localStorage에 두고 LIST_TTL_MS 안에는 다시 묻지 않는다. 로그아웃·다른 계정이면 모두 지운다.
const CACHE = 'tour-photos-v1', LIST_KEY = 'tp_list2';
const hasCache = () => typeof caches !== 'undefined';
async function cachedBlob(kind, path) {
  const url = fileUrl(kind, path);
  const c = hasCache() ? await caches.open(CACHE).catch(() => null) : null;
  const hit = c && await c.match(url).catch(() => null);
  if (hit) return hit.blob();
  const blob = await (await authFetch(url)).blob();
  if (c) {
    await c.put(url, new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } })).catch(() => {});
    if (kind === 'photo') trimPhotos(c);
  }
  return blob;
}
// shortcut: 넣은 순서로 오래된 원본부터 지운다(다시 본 사진도 순서가 안 바뀜). 진짜 LRU가 필요하면 본 시각을 따로 기록.
async function trimPhotos(c) {
  try { for (const u of overflowKeys((await c.keys()).map(r => r.url).filter(u => u.includes('/photo/')))) await c.delete(u); } catch { /* 정리 실패는 무시 */ }
}
async function pruneCache(paths) {
  if (!hasCache()) return;
  try { const c = await caches.open(CACHE); for (const u of staleCached((await c.keys()).map(r => r.url), paths)) await c.delete(u); } catch { /* 무시 */ }
}
function dropPhotoCache() {
  try { localStorage.removeItem(LIST_KEY); localStorage.removeItem(PEND_KEY); } catch { /* 저장소 없음 */ }
  if (hasCache()) caches.delete(CACHE).catch(() => {});
}
function readList() { try { const v = JSON.parse(localStorage.getItem(LIST_KEY) || 'null'); return v && v.data ? v : null; } catch { return null; } }
function saveList(data) { try { localStorage.setItem(LIST_KEY, JSON.stringify({ t: Date.now(), data })); } catch { /* 가득 참 등 */ } }

// ── 갤러리 ──
// force: 업로드 직후·페이지 새로고침이면 목록이 신선해도 서버에 다시 묻는다
async function loadGallery(force = false) {
  const my = ++seq;
  const saved = readList();
  if (saved) renderGallery(saved.data, my); // 저장된 목록을 먼저 바로 보여 준다
  else root.innerHTML = '<p class="jempty">가족 사진을 불러오는 중입니다.</p>';
  if (saved && !force && listFresh(saved.t, Date.now())) return;
  let data;
  try { data = await (await authFetch(`${PHOTO_API}/list`)).json(); }
  catch (e) {
    if (my !== seq) return;
    if (e.status === 403) return showGate('forbidden');
    // 연결 오류면 저장된 목록을 그대로 둔다. 로그인 만료(401)는 안내를 보인다.
    if (!saved || e.status === 401) root.innerHTML = `<p class="jempty">${esc(e.message)}</p>`;
    return;
  }
  if (my !== seq) return;
  saveList(data);
  pruneCache((data.groups || []).flatMap(g => g.photos.map(p => p.path)));
  if (saved && JSON.stringify(saved.data) === JSON.stringify(data)) return; // 바뀐 게 없으면 다시 그리지 않는다
  renderGallery(data, my);
}

function renderGallery(data, my) {
  freeBlobs(); curData = data;
  root.classList.remove('selecting'); // 다시 그리면 선택 모드는 풀린다(지운 뒤 별이 숨은 채로 남던 문제)
  const allGroups = data.groups || [], chips = favChips(allGroups);
  if (!chips.some(c => c.view === favView)) favView = 'all'; // 그 즐겨찾기가 비면 전체로
  const dayGroups = favFilter(allGroups, favView);
  const total = dayGroups.reduce((n, g) => n + g.count, 0);
  const all = dayGroups.flatMap(g => g.photos);
  // 장소 정보가 없거나 새 사진이 생겼으면 받아 온다(받는 동안은 일차별로 보여 준다)
  if (byPlace && !placesJob && !placesErr && all.some(p => !placesAsked.has(p.path))) loadPlaces(all.map(p => p.path));
  const placed = byPlace && places && !placesJob;
  const groups = placed ? placeGroups(all, places) : dayGroups;
  if (!total) { root.innerHTML = '<p class="jempty">지금 보이는 가족 사진이 없습니다. 위의 사진 고르기로 올리거나, 지운 사진은 휴지통에서 되살릴 수 있습니다.</p><p><button type="button" class="pbtn ghost" data-trash>휴지통 열기</button></p>'; root.querySelector('[data-trash]').onclick = openTrash; if (statusEl) statusEl.textContent = '가족 사진 0장'; return; }
  root.innerHTML = (chips.length ? `<div class="pfavbar" role="group" aria-label="즐겨찾기 보기">${chips.map(c => `<button type="button" class="pchip" data-view="${esc(c.view)}" aria-pressed="${c.view === favView}">${esc(c.label)}</button>`).join('')}</div>` +
    (favView !== 'all' ? `<p class="pfavzip"><button type="button" class="pbtn" data-zip>이 ${total}장 원본 한꺼번에 내려받기(zip)</button><span class="pnote" aria-live="polite"></span></p>` : '') : '') +
    `<div class="pfavbar pviewbar" role="group" aria-label="사진 나누어 보기"><button type="button" class="pchip" data-by="place" aria-pressed="${byPlace}">시간·장소별</button><button type="button" class="pchip" data-by="day" aria-pressed="${!byPlace}">일차별</button></div>` +
    (byPlace && !placed ? `<p class="pnote">${esc(placesErr || '장소별로 나누는 중입니다…')}</p>` : '') +
    groups.map(g => `${g.head ? `<h3 class="pdayhead">${esc(g.head)}</h3>` : ''}<div class="pgroup"><h3${placed ? ' class="pplace"' : ''}>${esc(placed ? g.title : groupTitle(g))} <small>${g.count}장</small> <button type="button" class="pdaysel" hidden>이 ${placed ? '묶음' : '일차'} 사진 모두 선택</button></h3><div class="pgrid">` +
    g.photos.map(p => { const by = p.by || '알 수 없음'; return `<div class="pitem"><button type="button" class="pcell" data-path="${esc(p.path)}"${p.mine ? ' data-mine="1"' : ''} aria-label="${esc(`${shortTime(p.taken_at) || ''} ${by} 사진 원본 보기`.trim())}"><span class="pph"></span><b class="pby">${esc(by)}</b>${shortTime(p.taken_at) ? `<i>${esc(shortTime(p.taken_at))}</i>` : ''}</button>${Object.entries(FAV).map(([k, f]) => `<button type="button" class="pfav" data-kind="${k}" data-path="${esc(p.path)}" aria-pressed="${!!p[k]}" aria-label="내 ${f.name}">${p[k] ? f.on : f.off}</button>`).join('')}</div>`; }).join('') +
    '</div></div>').join('') +
    `<div class="pdock pselbar"><p class="pselmsg" aria-live="polite"></p><div class="pactions"><button type="button" class="pbtn ghost" data-sel>사진 선택해서 지우기</button><button type="button" class="pbtn ghost" data-trash>휴지통</button>${data.drafter ? '<button type="button" class="pbtn ghost" data-draft>게시물 초안 만들기</button>' : ''}<button type="button" class="pbtn ghost" data-all hidden>모두 선택</button><button type="button" class="pbtn" data-del hidden disabled>선택한 사진 지우기</button><button type="button" class="pbtn ghost" data-selend hidden>선택 끝내기</button></div></div>`;
  if (statusEl) statusEl.textContent = favView === 'all' ? `가족 사진 ${total}장 · 사진을 누르면 원본을 봅니다. ☆ 별·♡ 하트를 누르면 내 즐겨찾기.` : `${chips.find(c => c.view === favView).label.replace(/ \d+$/, '')} ${total}장`;
  root.querySelectorAll('.pchip[data-view]').forEach(b => b.onclick = () => { favView = b.dataset.view; renderGallery(curData, seq); });
  root.querySelectorAll('.pchip[data-by]').forEach(b => b.onclick = () => {
    byPlace = b.dataset.by === 'place'; placesErr = '';
    try { localStorage.setItem(VIEW_KEY, byPlace ? 'place' : 'day'); } catch { /* 저장소 없음 */ }
    renderGallery(curData, seq);
  });
  root.querySelectorAll('.pfav').forEach(b => b.onclick = () => toggleFav(b.dataset.path, b.dataset.kind, b.getAttribute('aria-pressed') !== 'true'));
  root.querySelector('[data-zip]')?.addEventListener('click', e => downloadZip(groups.flatMap(g => g.photos.map(p => p.path)), e.currentTarget));
  const cells = [...root.querySelectorAll('.pcell')];
  let selecting = false;
  const chosen = new Set();
  const bar = root.querySelector('.pselbar');
  const showSel = () => {
    bar.querySelector('[data-sel]').hidden = selecting; bar.querySelector('[data-trash]').hidden = selecting;
    const dr = bar.querySelector('[data-draft]'); if (dr) dr.hidden = selecting;
    bar.querySelector('[data-selend]').hidden = !selecting;
    const all = bar.querySelector('[data-all]');
    all.hidden = !selecting; all.textContent = chosen.size === total ? '모두 선택 해제' : `모두 선택(${total}장)`;
    root.querySelectorAll('.pdaysel').forEach(b => { b.hidden = !selecting; });
    const del = bar.querySelector('[data-del]');
    del.hidden = !selecting; del.disabled = !chosen.size;
    del.textContent = `선택한 ${chosen.size}장 지우기`;
    bar.querySelector('.pselmsg').textContent = selecting ? `지울 사진을 누르세요. ${chosen.size}장 선택됨. 지운 사진은 휴지통에서 되살릴 수 있습니다.` : '';
    root.classList.toggle('selecting', selecting);
  };
  const pick = (c, on) => { on ? chosen.add(c.dataset.path) : chosen.delete(c.dataset.path); c.classList.toggle('sel', on); c.setAttribute('aria-pressed', String(on)); };
  cells.forEach(c => c.onclick = () => {
    if (!selecting) return openPhoto(cells.map(x => ({ path: x.dataset.path, by: x.querySelector('.pby')?.textContent || '', star: x.parentElement.querySelector('.pfav[data-kind="star"]')?.getAttribute('aria-pressed') === 'true', heart: x.parentElement.querySelector('.pfav[data-kind="heart"]')?.getAttribute('aria-pressed') === 'true' })), cells.indexOf(c)); // 갤러리 순서대로 좌우 넘김
    pick(c, !chosen.has(c.dataset.path));
    showSel();
  });
  // 한꺼번에: 일차별·전체. 이미 다 골라져 있으면 해제
  const pickMany = cs => { const on = cs.some(c => !chosen.has(c.dataset.path)); cs.forEach(c => pick(c, on)); showSel(); };
  root.querySelectorAll('.pdaysel').forEach(b => b.onclick = () => pickMany([...b.closest('.pgroup').querySelectorAll('.pcell')]));
  {
    bar.querySelector('[data-trash]').onclick = openTrash;
    // 게시물 초안: 서버가 아빠 계정에만 drafter를 준다(/moments도 서버가 다시 막는다)
    bar.querySelector('[data-draft]')?.addEventListener('click', async () => {
      try { (await importRetry(i => import(retryUrl('./momentsui.js?v=20261217g33', i)))).openMoments({ authFetch, cachedBlob, esc, PHOTO_API, listEntries: () => api.listEntries() }); }
      catch { bar.querySelector('.pselmsg').textContent = '초안 화면을 불러오지 못했습니다. 새로고침 후 다시 눌러 주세요.'; }
    });
    bar.querySelector('[data-sel]').onclick = () => { selecting = true; showSel(); };
    bar.querySelector('[data-selend]').onclick = () => {
      selecting = false; chosen.clear();
      cells.forEach(c => { c.classList.remove('sel'); c.removeAttribute('aria-pressed'); });
      showSel();
    };
    bar.querySelector('[data-all]').onclick = () => pickMany(cells);
    bar.querySelector('[data-del]').onclick = () => deletePhotos([...chosen], bar);
  }
  // 썸네일: 화면에 보일 때 폰 캐시 → 없으면 인증 fetch 후 캐시 → blob URL
  const load = async c => {
    if (c.dataset.loaded) return; c.dataset.loaded = '1';
    try {
      const u = URL.createObjectURL(await cachedBlob('thumb', c.dataset.path));
      if (my !== seq) return URL.revokeObjectURL(u);
      blobs.push(u);
      const img = document.createElement('img'); img.alt = ''; img.src = u; img.decoding = 'async';
      c.querySelector('.pph').replaceWith(img);
    } catch { c.querySelector('.pph')?.classList.add('err'); }
  };
  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); load(e.target); } }), { rootMargin: '300px' });
    cells.forEach(c => io.observe(c));
  } else cells.forEach(load);
}

// 사진 지우기(가족 누구나): 서버가 휴지통 폴더로 옮긴다. 끝나면 폰 캐시에서도 빼고 목록을 다시 받는다. 실패는 throw.
async function removePhotos(paths) {
  const r = await (await authFetch(`${PHOTO_API}/delete`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) })).json();
  if (hasCache()) {
    try { const c = await caches.open(CACHE); for (const p of r.deleted || []) { await c.delete(fileUrl('thumb', p)); await c.delete(fileUrl('photo', p)); } } catch { /* 무시 */ }
  }
  await loadGallery(true);
  if (statusEl) statusEl.textContent = deleteSummary(r);
  return r;
}
const delAsk = n => `${n === 1 ? '이 사진을' : `선택한 사진 ${n}장을`} 지울까요?\n가족 사진에서 빠지고 휴지통으로 갑니다. 휴지통에서 되살릴 수 있습니다.`;
async function deletePhotos(paths, bar) {
  if (!paths.length || !confirm(delAsk(paths.length))) return;
  const msg = bar.querySelector('.pselmsg');
  bar.querySelectorAll('button').forEach(b => b.disabled = true);
  msg.textContent = `${paths.length}장 지우는 중…`;
  try { await removePhotos(paths); } catch (e) {
    msg.textContent = e.message;
    bar.querySelectorAll('button').forEach(b => b.disabled = false);
  }
}
// 미리보기에서 지금 보는 한 장 지우기: 지워지면 다음 사진(마지막이었으면 이전), 남은 게 없으면 닫는다
async function deleteCurrent(btn) {
  const p = vPaths[vIdx]?.path;
  if (!p || !confirm(delAsk(1))) return;
  const st = viewer.querySelector('.pvst');
  btn.disabled = true; st.textContent = '지우는 중…';
  let r;
  try { r = await removePhotos([p]); } catch (e) { st.textContent = e.message; btn.disabled = false; return; }
  btn.disabled = false;
  if (!(r.deleted || []).includes(p)) { st.textContent = deleteSummary(r); return; }
  vPaths.splice(vIdx, 1);
  if (!vPaths.length) return viewer.close();
  showAt(Math.min(vIdx, vPaths.length - 1));
}

// 휴지통: 가족 누구나 지운 사진을 보고 되살린다(서버 trash/ 폴더, 올린 사람·지운 사람·지운 시각 표시)
let trashDlg = null, trashUrls = [];
async function openTrash() {
  if (!trashDlg) {
    trashDlg = document.createElement('dialog'); trashDlg.className = 'pview ptrash';
    trashDlg.innerHTML = '<div class="pvbar"><button type="button" class="pbtn pclose">닫기</button><b>휴지통</b><button type="button" class="pbtn" data-all hidden>모두 되살리기</button></div><p class="pvst" aria-live="polite"></p><ul class="ptlist"></ul>';
    trashDlg.querySelector('.pclose').onclick = () => trashDlg.close();
    trashDlg.addEventListener('close', () => { trashUrls.forEach(u => URL.revokeObjectURL(u)); trashUrls = []; });
    trashDlg.addEventListener('click', e => { if (e.target === trashDlg) trashDlg.close(); });
    document.body.append(trashDlg);
  }
  if (!trashDlg.open) trashDlg.showModal();
  const st = trashDlg.querySelector('.pvst'), ul = trashDlg.querySelector('.ptlist'), all = trashDlg.querySelector('[data-all]');
  st.textContent = '휴지통을 불러오는 중…'; ul.innerHTML = ''; all.hidden = true;
  let items;
  try { items = (await (await authFetch(`${PHOTO_API}/trash`)).json()).items || []; } catch (e) { st.textContent = e.message; return; }
  st.textContent = items.length ? `지운 사진 ${items.length}장 · 되살리면 원래 일차로 돌아갑니다.` : '휴지통이 비어 있습니다.';
  all.hidden = !items.length;
  all.onclick = () => restorePhotos(items.map(x => x.id));
  ul.innerHTML = items.map(x => `<li><span class="pph"></span><div><p>올린 사람 <b>${esc(x.by || '알 수 없음')}</b> · 지운 사람 <b>${esc(x.deleted_by || '기록 없음')}</b></p><p class="pnote">${esc(trashWhen(x.deleted_at))}에 지움${shortTime(x.taken_at) ? ` · 찍은 시각 ${esc(shortTime(x.taken_at))}` : ''}</p><button type="button" class="pbtn ghost" data-id="${esc(x.id)}">되살리기</button></div></li>`).join('');
  ul.querySelectorAll('[data-id]').forEach(b => b.onclick = () => restorePhotos([b.dataset.id]));
  ul.querySelectorAll('li').forEach(async (li, k) => {
    if (!items[k].thumb) return;
    try {
      const u = URL.createObjectURL(await (await authFetch(`${PHOTO_API}/trashthumb/${encodeURIComponent(items[k].id)}`)).blob());
      trashUrls.push(u); const img = document.createElement('img'); img.alt = ''; img.src = u; li.querySelector('.pph').replaceWith(img);
    } catch { /* 썸네일 없으면 빈 칸 */ }
  });
}
const trashWhen = iso => { try { return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) + '(한국)'; } catch { return ''; } };
async function restorePhotos(ids) {
  const st = trashDlg.querySelector('.pvst');
  trashDlg.querySelectorAll('button:not(.pclose)').forEach(b => b.disabled = true);
  st.textContent = `${ids.length}장 되살리는 중…`;
  let r;
  try { r = await (await authFetch(`${PHOTO_API}/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })).json(); }
  catch (e) { st.textContent = e.message; trashDlg.querySelectorAll('button').forEach(b => b.disabled = false); return; }
  await loadGallery(true);
  await openTrash();
  st.textContent = restoreSummary(r) + ' ' + st.textContent;
}

// 즐겨찾기(별·하트): 표시를 바로 바꾸고 서버에 저장, 실패하면 되돌린다. 성공하면 목록을 다시 받아 가족별 수를 맞춘다.
async function toggleFav(path, kind, on) {
  const marks = [...root.querySelectorAll('.pfav')].filter(b => b.dataset.path === path && b.dataset.kind === kind);
  const set = v => marks.forEach(b => { b.setAttribute('aria-pressed', String(v)); b.textContent = v ? FAV[kind].on : FAV[kind].off; });
  set(on);
  try {
    await authFetch(`${PHOTO_API}/fav`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, kind, on }) });
  } catch (e) { set(!on); if (statusEl) statusEl.textContent = `즐겨찾기를 저장하지 못했습니다: ${e.message}`; return false; }
  loadGallery(true);
  return true;
}
function showFav() {
  viewer.querySelectorAll('.pvfav').forEach(b => { const k = b.dataset.kind, on = !!vPaths[vIdx]?.[k]; b.setAttribute('aria-pressed', String(on)); b.textContent = `${on ? FAV[k].on : FAV[k].off} ${FAV[k].name}`; });
}
// 묶어 받기: 서버가 1회용 주소를 주고, 브라우저가 그 주소로 직접 내려받는다(큰 zip을 폰 메모리에 올리지 않음)
async function downloadZip(paths, btn) {
  const note = btn.nextElementSibling;
  if (paths.length > 300) { note.textContent = '한 번에 300장까지 받을 수 있습니다. 가족별·일차별로 나눠 받아 주세요.'; return; }
  btn.disabled = true; note.textContent = '내려받기 준비 중…';
  try {
    const t = await (await authFetch(`${PHOTO_API}/zipticket`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) })).json();
    const a = document.createElement('a'); a.href = PHOTO_API + t.url; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    note.textContent = `${t.count}장(약 ${Math.max(1, Math.round(t.bytes / 1048576))}MB) 내려받기를 시작했습니다. 폰은 다운로드(파일) 폴더에 zip으로 저장됩니다.`;
  } catch (e) { note.textContent = e.status === 413 ? '너무 커서 한 번에 받을 수 없습니다. 가족별로 나눠 받아 주세요.' : e.message; }
  btn.disabled = false;
}

let viewer = null, vPaths = [], vIdx = 0, vTok = 0, vUrls = [];
const vFree = () => { vUrls.forEach(u => URL.revokeObjectURL(u)); vUrls = []; };
// 한 장을 크게: 썸네일을 먼저 크게 보여 주고 원본으로 바꾼다. 좌우 스와이프·화살표 키·‹ › 버튼으로 이전·다음.
async function openPhoto(paths, idx) {
  if (!viewer) {
    viewer = document.createElement('dialog'); viewer.className = 'pview';
    viewer.innerHTML = '<div class="pvbar"><button type="button" class="pbtn pclose">닫기</button><span class="pvby"></span><span class="pvno" aria-live="polite"></span><button type="button" class="pbtn pvfav" data-kind="star" aria-pressed="false">☆ 별</button><button type="button" class="pbtn pvfav" data-kind="heart" aria-pressed="false">♡ 하트</button><button type="button" class="pbtn pvdel">지우기</button></div><p class="pvst"></p><div class="pvstage"><button type="button" class="pvnav" data-d="-1" aria-label="이전 사진">‹</button><img alt="사진"><button type="button" class="pvnav" data-d="1" aria-label="다음 사진">›</button></div>';
    viewer.querySelector('.pclose').onclick = () => viewer.close();
    viewer.querySelectorAll('.pvfav').forEach(b => b.onclick = async () => { const v = vPaths[vIdx], k = b.dataset.kind, on = !v[k]; if (await toggleFav(v.path, k, on)) { v[k] = on; showFav(); } });
    viewer.querySelectorAll('.pvnav').forEach(b => b.onclick = () => showAt(vIdx + Number(b.dataset.d)));
    viewer.querySelector('.pvdel').onclick = e => deleteCurrent(e.currentTarget);
    viewer.addEventListener('close', () => { vTok++; vFree(); viewer.querySelector('img').removeAttribute('src'); });
    viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
    viewer.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') showAt(vIdx - 1); else if (e.key === 'ArrowRight') showAt(vIdx + 1); });
    // 스와이프: 가로로 50px 넘게, 세로보다 크게 움직였을 때만(세로 스크롤·확대와 구분)
    let sx = null, sy = 0;
    const stage = viewer.querySelector('.pvstage');
    stage.addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
    stage.addEventListener('touchend', e => {
      if (sx === null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      const d = swipeDir(dx, dy); if (d) showAt(vIdx + d);
    }, { passive: true });
    document.body.append(viewer);
  }
  vPaths = paths; viewer.showModal(); showAt(idx);
}
async function showAt(i) {
  if (i < 0 || i >= vPaths.length) return;
  vIdx = i; const tok = ++vTok, p = vPaths[i].path;
  viewer.querySelector('.pvby').textContent = vPaths[i].by ? `올린 사람 ${vPaths[i].by}` : ''; // 넘길 때마다 그 사진의 이름표
  showFav();
  const img = viewer.querySelector('img'), st = viewer.querySelector('.pvst');
  viewer.querySelector('.pvno').textContent = `${i + 1} / ${vPaths.length}`;
  viewer.querySelectorAll('.pvnav').forEach(b => { b.disabled = (i + Number(b.dataset.d)) < 0 || (i + Number(b.dataset.d)) >= vPaths.length; });
  viewer.querySelector('a.pbtn')?.remove();
  vFree(); img.removeAttribute('src'); img.hidden = true; st.textContent = '원본을 불러오는 중…';
  const put = blob => { const u = URL.createObjectURL(blob); vUrls.push(u); img.src = u; img.hidden = false; };
  try { const t = await cachedBlob('thumb', p); if (tok === vTok) put(t); } catch { /* 썸네일 없으면 원본만 */ }
  try {
    const blob = await cachedBlob('photo', p);
    if (tok !== vTok) return; // 그 사이 다른 사진으로 넘어감
    const u = URL.createObjectURL(blob); vUrls.push(u);
    const full = new Image();
    full.onload = () => { if (tok === vTok) { img.src = u; img.hidden = false; st.textContent = ''; } };
    full.onerror = () => { if (tok === vTok) st.textContent = '이 브라우저는 이 형식(HEIC 등)을 바로 보여주지 못합니다. 아래 버튼으로 내려받아 보세요.'; };
    full.src = u;
    const a = document.createElement('a'); a.className = 'pbtn'; a.textContent = '원본 내려받기'; a.href = u; a.download = p.split('/').pop();
    viewer.querySelector('.pvbar').append(a);
  } catch (e) { if (tok === vTok) st.textContent = e.message; }
}

async function init() {
  if (!root) return;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) return showGate('login-required');
  api = api || await importRetry(i => import(retryUrl('./api.js?v=20261217g33', i)));
  let access;
  try { access = await api.currentAccess(); } catch { access = { state: 'checking' }; }
  if (access.state !== 'allowed') { seq++; shownFor = null; return showGate(access.state); }
  shownFor = access.user?.email || null;
  if (box && box.hidden) renderUploader();
  // 페이지 새로고침(↻ 버튼 포함)이면 목록이 신선해도 다시 받는다. 그 외에는 1분 캐시
  const reloaded = performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
  await loadGallery(firstLoad && reloaded);
  firstLoad = false;
  if (location.hash === '#photos') document.getElementById('photos')?.scrollIntoView({ block: 'start' });
}

// 로그인 이벤트로 다시 그리기: 같은 계정의 세션 알림(SIGNED_IN 재알림 등)은 무시하고, 겹쳐 오면 한 번만 실행한다.
// 이전에는 이벤트마다 init()이 겹쳐 /list가 한꺼번에 여러 번 나가고(1분 40회), 업로드 중 선택이 지워질 수 있었다.
let shownFor = null, firstLoad = true, running = null, again = false;
function reinit() {
  if (running) { again = true; return running; }
  if (box) { box.hidden = true; box.innerHTML = ''; }
  running = init().catch(e => { if (root) root.innerHTML = loadFailHtml('가족 사진을', e); })
    .finally(() => { running = null; if (again) { again = false; reinit(); } });
  return running;
}

init().then(() => {
  api?.onAuthChange?.((ev, session) => {
    if (ev === 'TOKEN_REFRESHED' || ev === 'INITIAL_SESSION') return;
    const email = String(session?.user?.email || '').trim().toLowerCase() || null;
    if (ev !== 'SIGNED_OUT' && email && email === shownFor) return; // 같은 계정이면 그대로 둔다
    reinit();
  });
}).catch(e => {
  if (root) root.innerHTML = loadFailHtml('가족 사진을', e);
});
