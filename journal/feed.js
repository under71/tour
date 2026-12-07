// 메인 페이지의 여행일기 섹션. Supabase 연결 전에는 안내 문구만 보이고 라이브러리도 불러오지 않는다.
import { SUPABASE_URL } from './config.js';
import { feedHtml } from './feedhtml.js';
import { attach } from './share.js';

const root = document.getElementById('jfeed');
export const hooks = [attach]; // 카드가 그려진 뒤 버튼을 붙일 함수들

async function load() {
  if (SUPABASE_URL.includes('YOUR-PROJECT')) { root.innerHTML = feedHtml([], () => ''); return; }
  const api = await import('./api.js');
  let entries = [];
  try { entries = await api.listEntries(); }
  catch { root.innerHTML = '<p class="jempty">여행일기를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>'; return; }
  root.innerHTML = feedHtml(entries, api.photoUrl);
  const user = await api.currentUser().catch(() => null);
  const byId = Object.fromEntries(entries.map(e => [e.id, e]));
  root.querySelectorAll('.jactions').forEach(box => {
    const e = byId[box.dataset.id];
    hooks.forEach(fn => fn(box, e, api));
    if (user?.name && user.email === e.author_email && e.threads_status === 'failed') {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'jbtn'; b.textContent = '스레드 다시 올리기';
      b.onclick = async () => { b.disabled = true; b.textContent = '올리는 중'; try { const r = await api.requestThreads(e.id); b.textContent = r.status === 'posted' ? '스레드에 올라감' : '실패, 다시 누르기'; } catch { b.textContent = '실패, 다시 누르기'; } b.disabled = false; };
      box.append(b);
    }
  });
  const m = location.hash.match(/^#entry-(.+)$/);
  if (m) document.getElementById('entry-' + m[1])?.scrollIntoView({ block: 'start' });
}
load();
