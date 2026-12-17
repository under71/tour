// 사진 메타(촬영 날짜·장소 이름) → 자동 태그. 사용자가 고친 태그는 건드리지 않고,
// 직전에 자동으로 넣었던 태그만 빼고 새 자동 태그를 넣는다.
const START = Date.UTC(2026, 11, 16); // 1일차 12/16

const tag = s => '#' + String(s).replace(/\s+/g, '');
export const splitTags = s => String(s || '').split(/\s+/).filter(Boolean);

// 'YYYY-MM-DD' → 여행 일차(1~9). 여행 기간 밖이면 null.
export function dayForDate(date) {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - START) / 86400000) + 1;
  return d >= 1 && d <= 9 ? d : null;
}

// 메타 목록(사진 순서) → 자동 태그 배열(중복 없음): 도시, 장소, 날짜, 일차
export function autoTagsFor(metas) {
  const out = [];
  const add = t => { if (!out.includes(t)) out.push(t); };
  for (const m of metas || []) {
    if (!m) continue;
    if (m.city) add(tag(m.city));
    if (m.spot) add(tag(m.spot));
  }
  for (const m of metas || []) {
    if (!m?.date) continue;
    const [, mo, d] = m.date.split('-');
    add(`#${+mo}월${+d}일`);
    const day = dayForDate(m.date);
    if (day) add(`#${day}일차`);
  }
  return out;
}

// current: 태그 입력칸 문자열, prevAdded: 직전에 자동으로 "새로 넣은" 태그, next: 새 자동 태그
// 결과 { tags: 새 입력칸 문자열, added: 이번에 새로 넣은 태그(다음 교체 때 뺄 대상) }
// 이미 칸에 있던 태그(기본 태그·사용자가 쓴 태그)는 added에 들어가지 않아 나중에 빠지지 않는다.
// dismissed: 사용자가 지운 자동 태그(다시 넣지 않는다)
export function mergeAutoTags(current, prevAdded, next, dismissed = []) {
  const prev = new Set(prevAdded || []), skip = new Set(dismissed || []);
  const kept = [];
  for (const t of splitTags(current)) if (!prev.has(t) && !kept.includes(t)) kept.push(t);
  const added = [];
  for (const t of next || []) if (!skip.has(t) && !kept.includes(t) && !added.includes(t)) added.push(t);
  return { tags: [...kept, ...added].join(' '), added };
}

// 메타 목록에서 일차/장소 제안: 촬영 날짜(EXIF)가 여행 기간인 첫 사진 기준
export function suggestFrom(metas) {
  const m = (metas || []).find(x => x?.source === 'exif' && dayForDate(x.date));
  if (!m) return null;
  const day = dayForDate(m.date);
  const withSpot = (metas || []).find(x => x?.spot && x.date === m.date);
  return { day, spot: withSpot?.spot || m.spot || null, city: m.city || null };
}
