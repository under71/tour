// 게시물 초안(아빠만) 순수 로직: 사진 서버 /moments 결과 → 시간·장소 묶음, 추천 사진, 초안 글.
// 사진: { path, by, mine, starBy, heartBy, taken_at:'YYYY-MM-DDTHH:MM', taken_source:'exif'|'upload', city, spot }
import { dayForDate } from './autotags.js?v=20261217g27';
import { BASE_TAGS } from './core.js?v=20261217g27';

export const GAP_MIN = 90;   // 이 시간보다 오래 비면 다른 묶음
export const PICK_MAX = 3;   // 내 사진은 2~3장
const mins = t => { const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : NaN; };
const most = xs => { const c = new Map(); xs.filter(Boolean).forEach(x => c.set(x, (c.get(x) || 0) + 1)); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };

// 시각 순으로 훑어, 날짜가 바뀌거나 90분 넘게 비거나 알려진 장소가 바뀌면 새 묶음. 최신 묶음이 먼저.
export function groupMoments(photos) {
  const list = (photos || []).filter(p => Number.isFinite(mins(p.taken_at))).sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
  const out = [];
  let cur = null;
  for (const p of list) {
    const t = mins(p.taken_at), date = p.taken_at.slice(0, 10), pl = p.spot || p.city || null;
    if (!cur || date !== cur.date || t - cur.end > GAP_MIN || (pl && cur.place && pl !== cur.place)) { cur = { date, end: t, place: pl, photos: [] }; out.push(cur); }
    cur.end = t; cur.place = cur.place || pl; cur.photos.push(p);
  }
  return out.map(m => ({
    key: m.photos[0].path, date: m.date, day: dayForDate(m.date), from: m.photos[0].taken_at.slice(11, 16), to: m.photos.at(-1).taken_at.slice(11, 16),
    spot: most(m.photos.map(p => p.spot)), city: most(m.photos.map(p => p.city)), photos: m.photos,
    uploadTimed: m.photos.filter(p => p.taken_source !== 'exif').length
  })).reverse();
}

// 추천: 가족이 별·하트를 많이 준 사진 → 촬영 정보(EXIF)가 있는 사진 → 먼저 찍은 사진 순.
// 연사처럼 3분 안에 붙은 사진은 한 장만(장수가 모자라면 그때 채운다).
export function recommend(photos, n = 4) {
  const score = p => 2 * new Set([...(p.starBy || []), ...(p.heartBy || [])]).size + (p.taken_source === 'exif' ? 1 : 0);
  const sorted = [...(photos || [])].sort((a, b) => score(b) - score(a) || mins(a.taken_at) - mins(b.taken_at));
  const picked = [];
  for (const p of sorted) { if (picked.length >= n) break; if (picked.every(q => Math.abs(mins(q.taken_at) - mins(p.taken_at)) >= 3)) picked.push(p); }
  for (const p of sorted) { if (picked.length >= n) break; if (!picked.includes(p)) picked.push(p); }
  return picked.sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
}

const ampm = hm => { const h = +hm.slice(0, 2); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${hm.slice(3)}`; };
export const placeLabel = m => [m.city, m.spot && m.spot !== m.city ? m.spot : ''].filter(Boolean).join(' ') || '장소 정보 없음';
export function momentLabel(m) {
  const [, mo, d] = m.date.split('-');
  return `${m.day ? m.day + '일차 · ' : ''}${+mo}/${+d} ${m.from === m.to ? m.from : `${m.from}~${m.to}`} · ${placeLabel(m)} · 사진 ${m.photos.length}장`;
}

// 초안: 사실(날짜·시각·장소)만 적는다. 감상은 아빠가 쓴다(지어내지 않음).
export function draftFor(m) {
  const [, mo, d] = m.date.split('-');
  const when = `${+mo}월 ${+d}일 ${m.from === m.to ? ampm(m.from) : `${ampm(m.from)}~${ampm(m.to)}`}`;
  const where = m.spot || m.city ? placeLabel(m) : '';
  return {
    day: Math.min(9, Math.max(1, m.day || 1)), place: m.spot || '', title: m.spot || m.city || (m.day ? `${m.day}일차` : ''),
    body: where ? `${when}, ${where}.` : `${when}.`,
    tags: [BASE_TAGS, ...[m.city, m.spot].filter(Boolean).map(x => '#' + x.replace(/\s+/g, ''))].join(' ')
  };
}
