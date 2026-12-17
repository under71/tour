// 스페인 페이지의 "가족 사진" 섹션: 업로드(EXIF 촬영일시로 일차 분리) + 일차별 썸네일 갤러리.
// 여행일기와 같은 게이트: 비로그인이면 로그인 안내만, 로그인했지만 가족이 아니면 접근 불가 안내만.
// 사진은 NAS에 있고 photos.lupa.kr 서버가 매 요청마다 토큰으로 가족 여부를 확인한다. 공개 URL은 없다.
// 썸네일·원본은 인증 fetch → blob URL로만 보여준다(브라우저 주소로 직접 열 수 없음).
import { SUPABASE_URL } from './config.js?v=20261217g10';
import { photoMeta } from './exif.js?v=20261217g10';
import { checkFile, previewLabel, takenAtFor, errorText, groupTitle, fileUrl, uploadUrl, shortTime, PHOTO_API } from './photoscore.js?v=20261217g10';

const root = document.getElementById('pgallery');
const box = document.getElementById('pupload');
const statusEl = document.getElementById('pstatus');
let api = null, seq = 0, blobs = [];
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

function showGate(state) {
  freeBlobs();
  if (box) { box.hidden = true; box.innerHTML = ''; }
  if (statusEl) statusEl.textContent = '';
  const msg = state === 'forbidden'
    ? '이 구글 계정은 가족 사진에 접근할 수 없습니다. 가족 사진은 허용된 가족 계정만 보고 올릴 수 있습니다. 다른 계정으로 로그인해 주세요.'
    : state === 'checking'
      ? '가족 사진 권한을 확인하고 있습니다. 이 문구가 계속 보이면 잠시 뒤 새로고침해 주세요.'
      : '가족 사진은 가족만 보고 올릴 수 있습니다. 허용된 구글 계정으로 로그인해 주세요.';
  root.innerHTML = `<div class="jgate" data-auth-gate="google"><p class="jempty${state === 'forbidden' ? ' warn' : ''}" role="status">${esc(msg)}</p>` +
    (state === 'checking' ? '' : `<button type="button" class="jbtn plogin">${state === 'forbidden' ? '다른 구글 계정으로 로그인' : '구글 계정으로 로그인'}</button> <a class="plink" href="#journal">여행일기 로그인으로 가기</a>`) + '</div>';
  const b = root.querySelector('.plogin');
  if (b) b.onclick = async () => {
    b.disabled = true;
    try { await api.signInWithGoogle('/spain/#photos'); }
    catch (x) { b.disabled = false; const p = root.querySelector('.jgate p'); if (p) p.textContent = x.message || String(x); }
  };
}

// ── 업로드 ──
function renderUploader() {
  box.hidden = false;
  box.innerHTML = `<label class="pbtn ppick">사진 고르기<input type="file" id="pfile" accept="image/jpeg,image/png,image/heic,image/heif,image/webp,.heic,.heif" multiple hidden></label>
<p class="pnote">사진의 촬영 시각(EXIF)으로 일차를 나눠 NAS에 원본 그대로 저장합니다. 촬영 시각이 없으면 파일 날짜, 그것도 없으면 올린 시각 기준입니다. 한 장 최대 50MB.</p>
<ul class="ppreview" id="ppreview"></ul>
<div class="pactions" hidden id="pactions"><button type="button" class="pbtn" id="pgo">올리기</button><button type="button" class="pbtn ghost" id="pclear">선택 취소</button><span id="pprog" aria-live="polite"></span></div>`;
  const input = box.querySelector('#pfile'), list = box.querySelector('#ppreview'), acts = box.querySelector('#pactions');
  let picked = [], previews = [];
  const clear = () => { previews.forEach(u => URL.revokeObjectURL(u)); previews = []; picked = []; list.innerHTML = ''; acts.hidden = true; input.value = ''; box.querySelector('#pprog').textContent = ''; };
  box.querySelector('#pclear').onclick = clear;
  input.onchange = async () => {
    clear();
    const files = [...input.files];
    for (const f of files) {
      const err = checkFile(f);
      const meta = err ? null : await photoMeta(f).catch(() => null);
      const url = URL.createObjectURL(f); previews.push(url);
      const li = document.createElement('li');
      li.innerHTML = `<img alt="" src="${esc(url)}"><div><b>${esc(f.name)}</b><span class="pmeta">${esc(err || previewLabel(meta))}</span><span class="pst"></span></div>`;
      // HEIC 등 브라우저가 못 그리는 형식은 이름만 보인다
      li.querySelector('img').onerror = function () { this.replaceWith(Object.assign(document.createElement('span'), { className: 'pnoimg', textContent: 'HEIC' })); };
      if (err) li.classList.add('bad');
      list.append(li);
      if (!err) picked.push({ f, meta, li });
    }
    acts.hidden = !picked.length;
  };
  box.querySelector('#pgo').onclick = async () => {
    const go = box.querySelector('#pgo'), prog = box.querySelector('#pprog');
    go.disabled = true;
    let ok = 0, fail = 0;
    for (let i = 0; i < picked.length; i++) {
      const { f, meta, li } = picked[i];
      const st = li.querySelector('.pst');
      prog.textContent = `${i + 1}/${picked.length}장 올리는 중…`;
      st.textContent = ' · 올리는 중';
      try {
        const r = await authFetch(uploadUrl(f.name, takenAtFor(meta)), { method: 'POST', body: f, headers: { 'Content-Type': 'application/octet-stream' } });
        const j = await r.json();
        st.textContent = j.duplicate ? ' · 이미 올라간 사진' : ` · 저장됨(${j.day ? j.day + '일차' : j.date})`;
        li.classList.add('done'); ok++;
      } catch (e) {
        st.textContent = ' · ' + e.message; li.classList.add('bad'); fail++;
        if (e.status === 401 || e.status === 403) break;
      }
    }
    prog.textContent = `완료: ${ok}장${fail ? `, 실패 ${fail}장` : ''}`;
    go.disabled = false;
    picked = picked.filter(p => !p.li.classList.contains('done'));
    if (!picked.length) acts.querySelector('#pgo').hidden = true;
    loadGallery();
  };
}

// ── 갤러리 ──
async function loadGallery() {
  const my = ++seq;
  let data;
  try { data = await (await authFetch(`${PHOTO_API}/list`)).json(); }
  catch (e) {
    if (my !== seq) return;
    if (e.status === 403) return showGate('forbidden');
    root.innerHTML = `<p class="jempty">${esc(e.message)}</p>`;
    return;
  }
  if (my !== seq) return;
  freeBlobs();
  const groups = data.groups || [];
  const total = groups.reduce((n, g) => n + g.count, 0);
  if (!total) { root.innerHTML = '<p class="jempty">아직 올라간 가족 사진이 없습니다. 위에서 사진을 골라 올려 보세요.</p>'; return; }
  root.innerHTML = groups.map(g => `<div class="pgroup"><h3>${esc(groupTitle(g))} <small>${g.count}장</small></h3><div class="pgrid">` +
    g.photos.map(p => `<button type="button" class="pcell" data-path="${esc(p.path)}" aria-label="${esc((shortTime(p.taken_at) || '') + ' 사진 원본 보기')}"><span class="pph"></span>${shortTime(p.taken_at) ? `<i>${esc(shortTime(p.taken_at))}</i>` : ''}</button>`).join('') +
    '</div></div>').join('');
  if (statusEl) statusEl.textContent = `가족 사진 ${total}장 · 사진을 누르면 원본을 봅니다.`;
  const cells = [...root.querySelectorAll('.pcell')];
  cells.forEach(c => c.onclick = () => openPhoto(c.dataset.path));
  // 썸네일: 화면에 보일 때 인증 fetch → blob
  const load = async c => {
    if (c.dataset.loaded) return; c.dataset.loaded = '1';
    try {
      const u = URL.createObjectURL(await (await authFetch(fileUrl('thumb', c.dataset.path))).blob());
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

let viewer = null;
async function openPhoto(p) {
  if (!viewer) {
    viewer = document.createElement('dialog'); viewer.className = 'pview';
    viewer.innerHTML = '<button type="button" class="pbtn pclose">닫기</button><p class="pvst"></p><img alt="원본 사진">';
    viewer.querySelector('.pclose').onclick = () => viewer.close();
    viewer.addEventListener('close', () => { const i = viewer.querySelector('img'); if (i.src.startsWith('blob:')) URL.revokeObjectURL(i.src); i.removeAttribute('src'); });
    viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
    document.body.append(viewer);
  }
  const img = viewer.querySelector('img'), st = viewer.querySelector('.pvst');
  st.textContent = '원본을 불러오는 중…'; img.hidden = true;
  viewer.showModal();
  try {
    const blob = await (await authFetch(fileUrl('photo', p))).blob();
    const u = URL.createObjectURL(blob);
    img.onload = () => { st.textContent = ''; img.hidden = false; };
    img.onerror = () => { st.textContent = '이 브라우저는 이 형식(HEIC 등)을 바로 보여주지 못합니다. 아래 버튼으로 내려받아 보세요.'; };
    img.src = u;
    const a = document.createElement('a'); a.className = 'pbtn'; a.textContent = '원본 내려받기'; a.href = u; a.download = p.split('/').pop();
    viewer.querySelector('a.pbtn')?.remove(); viewer.insertBefore(a, img);
  } catch (e) { st.textContent = e.message; }
}

async function init() {
  if (!root) return;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) return showGate('login-required');
  api = api || await import('./api.js?v=20261217g10');
  let access;
  try { access = await api.currentAccess(); } catch { access = { state: 'checking' }; }
  if (access.state !== 'allowed') { seq++; return showGate(access.state); }
  if (box && box.hidden) renderUploader();
  root.innerHTML = '<p class="jempty">가족 사진을 불러오는 중입니다.</p>';
  await loadGallery();
  if (location.hash === '#photos') document.getElementById('photos')?.scrollIntoView({ block: 'start' });
}

init().then(() => {
  api?.onAuthChange?.(ev => { if (ev !== 'TOKEN_REFRESHED' && ev !== 'INITIAL_SESSION') { if (box) { box.hidden = true; box.innerHTML = ''; } init(); } });
});
