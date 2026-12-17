// 스페인 페이지의 여행일기 섹션. 기본은 전체 기록, 일자 칩/?date=/일정 일차 선택 시 그 일자만 보인다.
// JS 캐시가 4시간이라 import에 버전 쿼리를 붙여 배포 즉시 새 코드가 닿게 한다.
import { SUPABASE_URL } from './config.js?v=20261217g3';
import { feedHtml, DAY_DATES, dayForDate, dateForDay, entryDay } from './feedhtml.js?v=20261217g3';
import { attach } from './share.js?v=20261217g3';
import { canRetryThreads } from './authcore.js?v=20261217g3';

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
let famRef = null; // 서버 판정(is_family). 비로그인이면 RPC를 부르지 않는다.

function syncUrl() {
  const u = new URL(location.href);
  if (selectedDay) u.searchParams.set('date', dateForDay(selectedDay));
  else u.searchParams.delete('date');
  u.searchParams.delete('day');
  if (!/^#entry-/.test(u.hash)) u.hash = 'journal';
  history.replaceState(null, '', u);
}

function renderChips() {
  if (!filterBox) return;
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
  const st = document.getElementById('jstatus');
  if (st) st.textContent = selectedDay
    ? `${selectedDay}일차(${dateForDay(selectedDay)}) 기록만 보고 있습니다. 전체를 보려면 위의 전체 기록을 누르세요.`
    : `전체 여행일기 ${allEntries.length}개를 일차순으로 보고 있습니다. 일자를 누르면 그날 기록만 보입니다.`;
}

function render() {
  renderChips();
  root.innerHTML = feedHtml(allEntries, apiRef.photoUrl, selectedDay);
  const byId = Object.fromEntries(allEntries.map(e => [e.id, e]));
  root.querySelectorAll('.jactions').forEach(box => {
    const e = byId[box.dataset.id];
    if (!e) return;
    hooks.forEach(fn => fn(box, e, apiRef));
    // 스레드 재게시는 서버가 가족으로 판정한 로그인 사용자의 본인 글(author_email == 로그인 이메일)만. 열람은 로그인과 무관.
    if (canRetryThreads(e, userRef, famRef)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'jbtn'; b.textContent = '스레드 다시 올리기';
      b.onclick = async () => { b.disabled = true; b.textContent = '올리는 중'; try { const r = await apiRef.requestThreads(e.id); b.textContent = r.status === 'posted' ? '스레드에 올라감' : '실패, 다시 누르기'; } catch { b.textContent = '실패, 다시 누르기'; } b.disabled = false; };
      box.append(b);
    }
  });
}

// 지도/일정에서 일차를 고르면 여행일기도 그 일자로 맞춘다(전체=0). URL은 바꾸지 않는다.
document.addEventListener('tour:day', ev => {
  const d = Number(ev.detail?.day);
  if (d >= 0 && d <= 9) { selectedDay = d; if (apiRef) render(); }
});

async function load() {
  if (!root) return;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) { root.innerHTML = feedHtml([], () => ''); return; }
  apiRef = await import('./api.js?v=20261217g3');
  try { allEntries = await apiRef.listEntries(); }
  catch { root.innerHTML = '<p class="jempty">여행일기를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>'; return; }
  // 비로그인이면 null(열람은 그대로). 실패해도 공유 버튼 부착까지 막지 않는다.
  userRef = await Promise.resolve().then(() => apiRef.currentUser?.()).catch(() => null);
  // 로그인 사용자일 때만 서버 판정. 실패하면 null(재게시 버튼 없음, fail-closed).
  famRef = userRef ? await Promise.resolve().then(() => apiRef.isFamily?.()).catch(() => null) : null;
  render();
  const m = location.hash.match(/^#entry-(.+)$/);
  if (m) document.getElementById('entry-' + m[1])?.scrollIntoView({ block: 'start' });
  else if (selectedDay && location.hash === '#journal') document.getElementById('journal')?.scrollIntoView({ block: 'start' });
}
load();
