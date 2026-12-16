// 여행일기 순수 로직: 브라우저와 테스트(node --test)가 함께 쓴다.
const TZ = 'Europe/Madrid';
const START = Date.UTC(2026, 11, 16); // 1일차 12/16

function madridParts(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
  }).formatToParts(date).map(x => [x.type, x.value]));
  return p;
}

// 스페인 현지 날짜로 일차(1~9)를 고른다. 여행 전은 1, 끝난 뒤는 9.
export function tripDayFor(date) {
  const p = madridParts(date);
  const d = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day) - START) / 86400000) + 1;
  return Math.min(9, Math.max(1, d));
}

// 스페인 현지(Europe/Madrid) 날짜 YYYY-MM-DD
export function madridDate(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// 여행일기 기본 태그: 공통 4개 + 그날(마드리드 날짜) 도시 태그. 기간 밖은 공통 태그만.
export const BASE_TAGS = '#스페인여행 #가족여행 #네식구 #스페인일주';
export const CITY_TAGS = {
  '2026-12-16': '#바르셀로나', '2026-12-17': '#바르셀로나 #발렌시아', '2026-12-18': '#그라나다',
  '2026-12-19': '#론다 #세비야', '2026-12-20': '#콘수에그라 #톨레도', '2026-12-21': '#마드리드 #사라고사',
  '2026-12-22': '#몬세라트 #바르셀로나', '2026-12-23': '#바르셀로나'
};
export function defaultTags(date) {
  const city = CITY_TAGS[madridDate(date)];
  return city ? `${BASE_TAGS} ${city}` : BASE_TAGS;
}
// 임시저장 복원: 저장된 태그가 있으면(빈 문자열 포함) 그대로, 없을 때만 기본 태그.
export const restoredTags = (draft, date) => draft?.tags ?? defaultTags(date);

const WD = { Sun: '일', Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토' };
export function formatMadrid(iso) {
  const p = madridParts(new Date(iso));
  return `${+p.month}/${+p.day}(${WD[p.weekday]}) ${p.hour}:${p.minute}`;
}

export function fitBox(w, h, max = 2000) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 네이버 블로그에 붙여 넣을 원고 HTML
export function naverHtml(entry, photoUrls, link) {
  const out = [];
  if (entry.title) out.push(`<h2>${esc(entry.title)}</h2>`);
  photoUrls.forEach(u => out.push(`<p><img src="${esc(u)}" style="max-width:100%"></p>`));
  String(entry.body || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)
    .forEach(s => out.push(`<p>${esc(s).replace(/\n/g, '<br>')}</p>`));
  out.push(`<p>${entry.day}일차${entry.place ? ' · ' + esc(entry.place) : ''}</p>`);
  out.push(`<p><a href="${esc(link)}">${esc(link)}</a></p>`);
  return out.join('\n');
}
