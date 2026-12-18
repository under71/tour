// 여행일기 카드 HTML(화면 연결과 분리해 테스트한다)
import { formatMadrid, tripDayFor } from './core.js?v=20261217g23';

// 1일차=2026-12-16 ... 8일차=2026-12-23(스페인 마지막 날), 9일차=2026-12-24(귀국)
export const DAY_DATES = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
const DATES = ['12/16(수)', '12/17(목)', '12/18(금)', '12/19(토)', '12/20(일)', '12/21(월)', '12/22(화)', '12/23(수)', '12/24(목)'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 'YYYY-MM-DD' -> 일차(1~9). 여행 기간 밖/형식 오류는 0(=전체)
export function dayForDate(s) {
  const i = DAY_DATES.indexOf(String(s || ''));
  return i < 0 ? 0 : i + 1;
}
export function dateForDay(d) { return DAY_DATES[d - 1] || ''; }

// entry.day가 기준. 없거나 범위를 벗어나면 작성 시각의 마드리드 날짜로 일차를 구한다.
export function entryDay(e) {
  const d = Number(e?.day);
  if (d >= 1 && d <= 9) return d;
  const t = new Date(e?.created_at);
  return Number.isNaN(t.getTime()) ? 0 : tripDayFor(t);
}
export function filterByDay(entries, day) {
  return !day ? [...entries] : entries.filter(e => entryDay(e) === day);
}

function card(e, url) {
  const ph = e.photos || [];
  const pics = ph.length ? `<div class="jph"><img class="jbig" src="${esc(url(ph[0]))}" alt="${esc((e.place || entryDay(e) + '일차') + ' 사진 1')}" loading="lazy">` +
    (ph.length > 1 ? `<div class="jthumbs">${ph.slice(1).map((p, i) => `<img src="${esc(url(p))}" alt="${esc((e.place || '') + ' 사진 ' + (i + 2))}" loading="lazy">`).join('')}</div>` : '') + '</div>' : '';
  const body = String(e.body || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`).join('');
  const th = e.threads_status === 'posted' && /^https:\/\/(www\.)?threads\.(net|com)\//.test(e.threads_url || '') ? `<a class="jlink" href="${esc(e.threads_url)}" target="_blank" rel="noopener">스레드에서 보기</a>` : '';
  return `<article class="jentry${ph.length ? '' : ' nophoto'}" id="entry-${esc(e.id)}">${pics}<div class="jtx">` +
    (e.title ? `<h4>${esc(e.title)}</h4>` : '') +
    `<p class="jmeta">${esc(e.author_name)} · ${esc(formatMadrid(e.created_at))}${e.place ? ' · ' + esc(e.place) : ''}</p>${body}` +
    `<div class="jactions" data-id="${esc(e.id)}">${th}</div></div></article>`;
}

// day=0이면 전체 기록, 1~9면 그 일자 기록만
export function feedHtml(entries, url, day = 0) {
  if (!entries.length) return '<p class="jempty">여행이 시작되면 가족이 올린 사진과 이야기가 여기에 쌓입니다. <a href="../write.html">여행일기 쓰기</a></p>';
  const list = filterByDay(entries, day);
  if (!list.length) return `<p class="jempty">${day}일차 ${DATES[day - 1]} 기록이 아직 없습니다. <a href="?#journal">전체 기록 보기</a></p>`;
  const byDay = new Map();
  [...list].sort((a, b) => entryDay(a) - entryDay(b) || String(a.created_at).localeCompare(String(b.created_at)))
    .forEach(e => { const d = entryDay(e); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(e); });
  return [...byDay].map(([d, l]) => `<div class="jday"><h3>${d}일차 ${DATES[d - 1]}</h3>${l.map(e => card(e, url)).join('')}</div>`).join('');
}
