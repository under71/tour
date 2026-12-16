// 여행일기 카드 HTML(화면 연결과 분리해 테스트한다)
import { formatMadrid } from './core.js';

const DATES = ['12/16(수)', '12/17(목)', '12/18(금)', '12/19(토)', '12/20(일)', '12/21(월)', '12/22(화)', '12/23(수)', '12/24(목)'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function card(e, url) {
  const ph = e.photos || [];
  const pics = ph.length ? `<div class="jph"><img class="jbig" src="${esc(url(ph[0]))}" alt="${esc((e.place || e.day + '일차') + ' 사진 1')}" loading="lazy">` +
    (ph.length > 1 ? `<div class="jthumbs">${ph.slice(1).map((p, i) => `<img src="${esc(url(p))}" alt="${esc((e.place || '') + ' 사진 ' + (i + 2))}" loading="lazy">`).join('')}</div>` : '') + '</div>' : '';
  const body = String(e.body || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`).join('');
  const th = e.threads_status === 'posted' && /^https:\/\/(www\.)?threads\.(net|com)\//.test(e.threads_url || '') ? `<a class="jlink" href="${esc(e.threads_url)}" target="_blank" rel="noopener">스레드에서 보기</a>` : '';
  return `<article class="jentry${ph.length ? '' : ' nophoto'}" id="entry-${esc(e.id)}">${pics}<div class="jtx">` +
    (e.title ? `<h4>${esc(e.title)}</h4>` : '') +
    `<p class="jmeta">${esc(e.author_name)} · ${esc(formatMadrid(e.created_at))}${e.place ? ' · ' + esc(e.place) : ''}</p>${body}` +
    `<div class="jactions" data-id="${esc(e.id)}">${th}</div></div></article>`;
}

export function feedHtml(entries, url) {
  if (!entries.length) return '<p class="jempty">여행이 시작되면 가족이 올린 사진과 이야기가 여기에 쌓입니다. <a href="../write.html">여행일기 쓰기</a></p>';
  const byDay = new Map();
  [...entries].sort((a, b) => a.day - b.day || String(a.created_at).localeCompare(String(b.created_at)))
    .forEach(e => { if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); });
  return [...byDay].map(([d, list]) => `<div class="jday"><h3>${d}일차 ${DATES[d - 1]}</h3>${list.map(e => card(e, url)).join('')}</div>`).join('');
}
