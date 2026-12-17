// 스페인 페이지의 여행일기 섹션. 여행일기는 가족 4명 구글 로그인 전용이다(일정·방문지는 누구에게나 보인다).
// 비로그인·비가족·판정 불가면 일기 내용 대신 로그인 안내만 보이고 목록 조회(listEntries)를 하지 않는다.
// 허용 가족이면 기본은 전체 기록, 일자 칩/?date=/일정 일차 선택 시 그 일자만 보인다.
// JS 캐시가 4시간이라 import에 버전 쿼리를 붙여 배포 즉시 새 코드가 닿게 한다.
import { SUPABASE_URL } from './config.js?v=20261217g19';
import { feedHtml, DAY_DATES, dayForDate, dateForDay, entryDay } from './feedhtml.js?v=20261217g19';
import { attach } from './share.js?v=20261217g19';
import { canRetryThreads, AUTH_TEXT } from './authcore.js?v=20261217g19';
import { importRetry, retryUrl, loadFailHtml } from './modload.js?v=20261217g19';

const root = document.getElementById('jfeed');
let filterBox = document.getElementById('jfilter');
if (root && !filterBox) {
  filterBox = document.createElement('div');
  filterBox.id = 'jfilter'; filterBox.className = 'chips';
  filterBox.setAttribute('role', 'group'); filterBox.setAttribute('aria-label', '여행일기 일자 선택');
  root.before(filterBox);
}
export const hooks = [attach]; // 카드가 그려진 뒤 버튼을 붙일 함수들

function initialDay() {
  if (/^#entry-/.test(location.hash)) return 0; // 특정 글 링크는 전체에서 그 글을 보여준다
  const q = new URLSearchParams(location.search);
  const byDate = dayForDate(q.get('date'));
  if (byDate) return byDate;
  const d = Number(q.get('day'));
  return d >= 1 && d <= 9 ? d : 0;
}
let selectedDay = initialDay();
let allEntries = [];
let apiRef = null;
let userRef = null;
let famRef = null;      // 서버 판정(is_family). 비로그인이면 RPC를 부르지 않는다.
let urlMap = new Map(); // 사진 경로 → 서명 URL(1시간)
let gated = true;       // 로그인 게이트 상태(허용 가족이 아님). 이때는 tour:day를 무시한다.
let blockedEmail = '';
let loadSeq = 0;        // 늦게 끝난 이전 로드가 최신 상태를 덮어쓰지 않게 하는 순번

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const statusEl = () => document.getElementById('jstatus');

function syncUrl() {
  const u = new URL(location.href);
  if (selectedDay) u.searchParams.set('date', dateForDay(selectedDay));
  else u.searchParams.delete('date');
  u.searchParams.delete('day');
  if (!/^#entry-/.test(u.hash)) u.hash = 'journal';
  history.replaceState(null, '', u);
}

// 게이트: 일기 내용·칩·상태문구를 비우고 로그인 안내 + 구글 로그인 버튼만 보인다.
function showGate(state) {
  gated = true; allEntries = []; urlMap = new Map();
  if (filterBox) { filterBox.innerHTML = ''; filterBox.hidden = true; }
  const st = statusEl(); if (st) st.textContent = '';
  const checking = state === 'checking';
  const msg = state === 'forbidden' && blockedEmail
    ? `${blockedEmail} 계정은 여행일기 허용 목록에 없어 로그아웃했습니다. ${AUTH_TEXT.forbidden}`
    : AUTH_TEXT[state] || AUTH_TEXT['login-required'];
  root.innerHTML = `<div class="jgate" data-auth-gate="google"><p class="jempty${state === 'forbidden' ? ' warn' : ''}" role="status">${esc(msg)}</p>` +
    (checking ? '' : `<button type="button" class="jbtn jlogin">${state === 'forbidden' ? '다른 구글 계정으로 로그인' : '구글 계정으로 로그인'}</button>`) + '</div>';
  const b = root.querySelector('.jlogin');
  if (b) b.onclick = async () => {
    b.disabled = true; blockedEmail = '';
    try { await apiRef.signInWithGoogle('/spain/#journal'); }
    catch (x) { b.disabled = false; const p = root.querySelector('.jgate p'); if (p) p.textContent = x.message || String(x); }
  };
}

function renderChips() {
  if (!filterBox) return;
  filterBox.hidden = false;
  const counts = new Map();
  allEntries.forEach(e => counts.set(entryDay(e), (counts.get(entryDay(e)) || 0) + 1));
  filterBox.innerHTML = '';
  const mk = (day, label) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = label;
    b.setAttribute('aria-pressed', String(selectedDay === day));
    b.onclick = () => { selectedDay = day; syncUrl(); render(); };
    filterBox.append(b);
  };
  mk(0, `전체 기록 ${allEntries.length}개`);
  DAY_DATES.forEach((date, i) => {
    const d = i + 1;
    mk(d, `${d}일차 ${date.slice(5).replace('-', '/')} · ${counts.get(d) || 0}`);
  });
  const st = statusEl();
  if (st) {
    st.textContent = selectedDay
      ? `${selectedDay}일차(${dateForDay(selectedDay)}) 기록만 보고 있습니다. 전체를 보려면 위의 전체 기록을 누르세요. `
      : `전체 여행일기 ${allEntries.length}개를 일차순으로 보고 있습니다. 일자를 누르면 그날 기록만 보입니다. `;
    // 로그인 계정 + 로그아웃
    const who = document.createElement('span'); who.className = 'jwho'; who.textContent = `${userRef?.email || ''} 로그인 중 `;
    const out = document.createElement('button'); out.type = 'button'; out.className = 'jbtn jlogout'; out.textContent = '로그아웃';
    out.onclick = async () => { out.disabled = true; await apiRef.signOut(); load(); };
    st.append(who, out);
  }
}

function render() {
  if (gated) return;
  renderChips();
  const cached = p => urlMap.get(p) || '';
  root.innerHTML = feedHtml(allEntries, cached, selectedDay);
  const api = { ...apiRef, cachedPhotoUrl: p => urlMap.get(p) || apiRef.photoUrl(p) };
  const byId = Object.fromEntries(allEntries.map(e => [e.id, e]));
  root.querySelectorAll('.jactions').forEach(box => {
    const e = byId[box.dataset.id];
    if (!e) return;
    hooks.forEach(fn => fn(box, e, api));
    // 스레드 재게시는 서버가 가족으로 판정한 로그인 사용자의 본인 글(author_email == 로그인 이메일)만.
    if (canRetryThreads(e, userRef, famRef)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'jbtn'; b.textContent = '스레드 다시 올리기';
      b.onclick = async () => { b.disabled = true; b.textContent = '올리는 중'; try { const r = await apiRef.requestThreads(e.id); b.textContent = r.status === 'posted' ? '스레드에 올라감' : '실패, 다시 누르기'; } catch { b.textContent = '실패, 다시 누르기'; } b.disabled = false; };
      box.append(b);
    }
  });
}

// 지도/일정에서 일차를 고르면 여행일기도 그 일자로 맞춘다(전체=0). URL은 바꾸지 않는다. 게이트 상태면 무시한다.
document.addEventListener('tour:day', ev => {
  if (gated || !apiRef) return;
  const d = Number(ev.detail?.day);
  if (d >= 0 && d <= 9) { selectedDay = d; render(); }
});

async function load() {
  if (!root) return;
  const seq = ++loadSeq;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) { root.innerHTML = feedHtml([], () => ''); return; }
  apiRef = apiRef || await importRetry(i => import(retryUrl('./api.js?v=20261217g19', i)));
  let access;
  try { access = await apiRef.currentAccess(); } catch { access = { user: null, state: 'checking', isFamily: null }; }
  if (seq !== loadSeq) return;
  const { user, state } = access;
  if (state === 'forbidden') {
    // 서버가 가족이 아니라고 판정한 계정은 세션을 남기지 않는다(write.js와 같은 방식).
    blockedEmail = user?.email || ''; userRef = null; famRef = null;
    showGate('forbidden');
    await apiRef.signOut();
    return;
  }
  if (state !== 'allowed') {
    userRef = null; famRef = null;
    return showGate(state === 'login-required' && blockedEmail ? 'forbidden' : state);
  }
  blockedEmail = ''; userRef = user; famRef = access.isFamily;
  let entries, map;
  try {
    entries = await apiRef.listEntries();
    map = await apiRef.signedPhotoUrls(entries.flatMap(e => e.photos || [])).catch(() => new Map());
  } catch (err) {
    if (seq !== loadSeq) return;
    if (err?.reason) return showGate(err.reason);
    gated = true; if (filterBox) filterBox.hidden = true;
    root.innerHTML = '<p class="jempty">여행일기를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>';
    return;
  }
  if (seq !== loadSeq) return;
  allEntries = entries; urlMap = map; gated = false;
  render();
  // 로그인하고 돌아온 경우 기억해 둔 위치(#journal)로 돌려놓는다.
  const back = apiRef.takeReturnHash?.();
  if (back && !/^#entry-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + back);
  const m = location.hash.match(/^#entry-(.+)$/);
  if (m) document.getElementById('entry-' + m[1])?.scrollIntoView({ block: 'start' });
  else if ((selectedDay || back) && location.hash === '#journal') document.getElementById('journal')?.scrollIntoView({ block: 'start' });
}

load().then(() => {
  // 로그인·로그아웃·토큰 갱신 때 다시 판정해 그린다(순번 가드로 경합 방지).
  // INITIAL_SESSION은 첫 load와 겹치므로, TOKEN_REFRESHED는 상태가 그대로이므로 건너뛴다.
  apiRef?.onAuthChange?.(ev => { if (ev !== 'TOKEN_REFRESHED' && ev !== 'INITIAL_SESSION') load(); });
}).catch(e => {
  // 모듈 로딩 실패 등: '확인 중' 문구에 멈추지 않게 다시 불러오기 버튼을 보인다
  if (root) root.innerHTML = loadFailHtml('여행일기를', e);
});
