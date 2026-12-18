// 게시물 초안(아빠만) 순수 로직: 사진 서버 /moments 결과 → 시간·장소 묶음, 추천 사진, 초안 글.
// 사진: { path, by, mine, starBy, heartBy, taken_at:'YYYY-MM-DDTHH:MM', taken_source:'exif'|'upload', city, spot }
import { dayForDate } from './autotags.js?v=20261217g33';
import { BASE_TAGS, CITY_TAGS, DAY_PLACES } from './core.js?v=20261217g33';
import { SPOTS } from './places.js?v=20261217g33';

export const GAP_MIN = 90;   // 이 시간보다 오래 비면 다른 묶음
export const PICK_MAX = 3;   // 내 사진은 2~3장
const mins = t => { const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : NaN; };
const most = xs => { const c = new Map(); xs.filter(Boolean).forEach(x => c.set(x, (c.get(x) || 0) + 1)); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };

// 위치 추정: 위치(GPS) 없이 촬영 시각(EXIF)만 있는 사진은, 가족 누구의 사진이든 앞뒤로 가장 가까운 GPS 사진과 비교한다.
// INFER_MIN분 안에 있을 때만 쓰고, 앞뒤가 서로 다른 곳이면 같은 도시까지만(도시도 다르면 추정하지 않음). 추정한 사진은 inferred: true.
// 올린 시각 기준 사진은 시각을 믿을 수 없어 추정하지 않는다.
export const INFER_MIN = 20;
export function inferPlaces(photos) {
  const known = (photos || []).filter(p => p.city && p.taken_source === 'exif' && Number.isFinite(mins(p.taken_at))).sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
  return (photos || []).map(p => {
    if (p.city || p.taken_source !== 'exif' || !Number.isFinite(mins(p.taken_at))) return p;
    const t = mins(p.taken_at), near = q => q && Math.abs(mins(q.taken_at) - t) <= INFER_MIN ? q : null;
    const after = known.findIndex(q => mins(q.taken_at) >= t);
    const prev = near(after === -1 ? known.at(-1) : known[after - 1]), next = near(after === -1 ? null : known[after]);
    if (!prev && !next) return p;
    if (prev && next && (prev.city !== next.city || (prev.spot || null) !== (next.spot || null))) {
      return prev.city === next.city ? { ...p, city: prev.city, spot: null, inferred: true } : p;
    }
    const q = prev || next;
    return { ...p, city: q.city, spot: q.spot || null, inferred: true };
  });
}

// 시각 순으로 훑어, 날짜가 바뀌거나 90분 넘게 비거나 알려진 장소가 바뀌면 새 묶음. 최신 묶음이 먼저.
export function groupMoments(photos) {
  const list = inferPlaces(photos).filter(p => Number.isFinite(mins(p.taken_at))).sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
  const out = [];
  let cur = null;
  for (const p of list) {
    const t = mins(p.taken_at), date = p.taken_at.slice(0, 10), pl = p.spot || p.city || null;
    if (!cur || date !== cur.date || t - cur.end > GAP_MIN || (pl && cur.place && pl !== cur.place)) { cur = { date, end: t, place: pl, photos: [] }; out.push(cur); }
    cur.end = t; cur.place = cur.place || pl; cur.photos.push(p);
  }
  const ms = out.map(m => ({
    key: m.photos[0].path, date: m.date, day: dayForDate(m.date), from: m.photos[0].taken_at.slice(11, 16), to: m.photos.at(-1).taken_at.slice(11, 16),
    spot: most(m.photos.map(p => p.spot)), city: most(m.photos.map(p => p.city)), photos: m.photos,
    uploadTimed: m.photos.filter(p => p.taken_source !== 'exif').length, inferred: m.photos.filter(p => p.inferred).length,
    // 위치를 GPS로 확인한 사진이 하나도 없고 추정만 있으면 장소 뒤에 "(추정)"
    placeGuessed: m.photos.some(p => p.inferred) && !m.photos.some(p => p.city && !p.inferred)
  }));
  // 종류: 관광지(명소 반경 안) · 시내(도시만) · 이동 중(위치 없음 — 휴게소·차 안 등). 이동 중은 앞뒤 묶음(없으면 그날 일정 도시)으로 출발·도착을 붙인다.
  ms.forEach((m, i) => {
    m.kind = m.spot ? 'spot' : m.city ? 'city' : 'move';
    if (m.kind !== 'move') return;
    const route = routeOf(m.date), near = x => (x && x.date === m.date && x.city) || null;
    m.fromCity = near(ms[i - 1]) || route[0] || null;
    m.toCity = near(ms[i + 1]) || route.at(-1) || null;
    if (m.toCity === m.fromCity) m.toCity = null;
  });
  return ms.reverse();
}

// 그날 일정의 도시 순서(core.js CITY_TAGS: '#바르셀로나 #발렌시아' → ['바르셀로나','발렌시아'])
export const routeOf = date => (CITY_TAGS[date] || '').split(/\s+/).filter(Boolean).map(t => t.slice(1));

// 그날 대표 관광지(일정 중 사진 위치로 알아볼 수 있는 명소)마다: 사진 묶음이 있는지, 이미 올린 글이 있는지.
// entries: 여행일기 글 [{ day, place }]
export function dayChecklist(day, moments, entries = []) {
  const names = new Set(SPOTS.map(s => s.name));
  return (DAY_PLACES[day] || []).filter(n => names.has(n)).map(name => ({
    name, photos: moments.filter(m => m.day === day && m.spot === name).reduce((n, m) => n + m.photos.length, 0),
    posted: entries.some(e => e.day === day && e.place === name)
  }));
}
// 주제로 나눈 초안은 제목에 주제가 들어간 글이 있어야 게시된 것으로 본다(실외만 올렸으면 실내 초안은 남는다)
export const isPosted = (m, entries = []) => m.kind === 'spot' && entries.some(e => e.day === m.day && e.place === m.spot && (!m.theme || String(e.title || '').includes(m.theme)));

// 주제(사진 서버가 이 맥에서 판정: 실외·실내·음식·기타, 확인 전 null)로 한 장소 묶음을 나눈다.
// 이동 중 묶음은 나누지 않는다. 2장이 안 되는 주제는 기타로 모으고, 나눠 봐야 하나뿐이면 그대로 둔다.
export const THEMES = ['실외', '실내', '음식', '기타'];
export function splitThemes(m) {
  if (m.kind === 'move') return [m];
  const by = new Map(THEMES.map(t => [t, []]));
  for (const p of m.photos) by.get(THEMES.includes(p.theme) ? p.theme : '기타').push(p);
  for (const t of THEMES.slice(0, 3)) if (by.get(t).length < 2) { by.get('기타').push(...by.get(t)); by.set(t, []); }
  const parts = THEMES.filter(t => by.get(t).length);
  if (parts.length < 2) return [m];
  return parts.map(t => {
    const photos = by.get(t).sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
    return { ...m, theme: t, key: photos[0].path, photos, from: photos[0].taken_at.slice(11, 16), to: photos.at(-1).taken_at.slice(11, 16),
      uploadTimed: photos.filter(p => p.taken_source !== 'exif').length, inferred: photos.filter(p => p.inferred).length };
  });
}

// 추천 후보: 사람·손·바코드가 없다고 판정된(scene === true) 카메라 사진(EXIF)만. 사람이 나온 사진은 아빠가 직접 고른다.
// 판정 전(null)·애매·실패(false)는 빼고, 화면 캡처처럼 촬영 정보가 없는 사진도 뺀다.
export const recommendable = p => p.scene === true && p.taken_source === 'exif';
// 직접 고르기 후보: 추천에 없는 사진 중 내 사진이거나 사람이 나온(또는 아직 모르는) 사진
export const pickable = (photos, rec) => (photos || []).filter(p => !rec.includes(p) && (p.mine || p.scene !== true));
// 추천: 가족이 별·하트를 많이 준 사진 → 먼저 찍은 사진 순. 연사처럼 3분 안에 붙은 사진은 한 장만(모자라면 그때 채운다).
export function recommend(photos, n = 4) {
  const score = p => 2 * new Set([...(p.starBy || []), ...(p.heartBy || [])]).size;
  const sorted = (photos || []).filter(recommendable).sort((a, b) => score(b) - score(a) || mins(a.taken_at) - mins(b.taken_at));
  const picked = [];
  for (const p of sorted) { if (picked.length >= n) break; if (picked.every(q => Math.abs(mins(q.taken_at) - mins(p.taken_at)) >= 3)) picked.push(p); }
  for (const p of sorted) { if (picked.length >= n) break; if (!picked.includes(p)) picked.push(p); }
  return picked.sort((a, b) => mins(a.taken_at) - mins(b.taken_at));
}

const ampm = hm => { const h = +hm.slice(0, 2); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${hm.slice(3)}`; };
export const placeLabel = m => m.kind === 'move' ? `이동 중${m.fromCity ? ` · ${m.fromCity}${m.toCity ? ` → ${m.toCity}` : ''}` : ''}`
  : ([m.city, m.spot && m.spot !== m.city ? m.spot : ''].filter(Boolean).join(' ') + (m.kind === 'city' ? ' 시내' : '') + (m.placeGuessed ? '(추정)' : '')) || '장소 정보 없음';
export const recommendCount = m => m.kind === 'move' ? 2 : 4; // 이동 중 사진은 가볍게 두 장
export function momentLabel(m) {
  const [, mo, d] = m.date.split('-');
  return `${m.day ? m.day + '일차 · ' : ''}${+mo}/${+d} ${m.from === m.to ? m.from : `${m.from}~${m.to}`} · ${placeLabel(m)}${m.theme ? ` · ${m.theme}` : ''} · 사진 ${m.photos.length}장`;
}

// 초안: 사실(날짜·시각·장소) + 사이트에 이미 있는 장소 소개 + 일정표의 다음 곳. 감상은 아빠가 쓴다(지어내지 않음).
// 이동 중(휴게소·차 안 등 위치 없는 사진)은 출발·도착 도시로 짧은 소개 한 줄.
// 장소 소개: 사이트 관광지 카드(spain/index.html PLACES {d 일차, c 도시, n 이름, t 소개})의 글을 그대로 쓴다(새로 지어내지 않음).
// 명소는 이름이 들어간 카드(그날 것 먼저), 시내는 그 도시 이름으로 시작하는 카드. 이동 중·추정 장소는 붙이지 않는다.
export function placeInfo(m, info = []) {
  if (m.kind === 'move' || m.placeGuessed) return '';
  const hit = p => m.spot ? String(p.n).includes(m.spot) : String(p.n).startsWith(m.city) && p.c === m.city;
  const cards = (info || []).filter(p => p && p.t && hit(p));
  return (cards.find(p => p.d === m.day) || cards[0])?.t || '';
}
// 다음 일정: 그날 일정 목록(DAY_PLACES)에서 이 장소 다음 곳, 그날 마지막이면 다음 날 첫 곳.
export function nextStop(m) {
  if (m.kind === 'move' || !m.day) return '';
  const list = DAY_PLACES[m.day] || [], i = list.indexOf(m.spot || m.city);
  if (i === -1) return '';
  if (list[i + 1]) return `다음 일정: ${list[i + 1]}`;
  const tmr = (DAY_PLACES[m.day + 1] || []).find(x => !['기내', '공항'].includes(x));
  return tmr ? `내일 일정: ${tmr}` : '';
}
export function draftFor(m, info = []) {
  const [, mo, d] = m.date.split('-');
  const when = `${+mo}월 ${+d}일 ${m.from === m.to ? ampm(m.from) : `${ampm(m.from)}~${ampm(m.to)}`}`;
  const cities = m.kind === 'move' ? [m.fromCity, m.toCity] : [m.city];
  const tags = [BASE_TAGS, ...[...cities, m.spot].filter(Boolean).map(x => '#' + x.replace(/\s+/g, ''))];
  let title, body;
  if (m.kind === 'move') {
    title = '이동 중 풍경';
    body = m.fromCity && m.toCity ? `${when}, ${m.fromCity}에서 ${m.toCity}로 가는 길.` : m.fromCity ? `${when}, ${m.fromCity} 일정 중 이동하는 길.` : `${when}, 이동하는 길.`;
    tags.push('#이동중');
  } else {
    title = (m.spot || (m.city ? `${m.city} 시내` : (m.day ? `${m.day}일차` : ''))) + (m.placeGuessed && m.city ? '(추정)' : '') + (m.theme ? ` · ${m.theme}` : '');
    body = `${when}, ${placeLabel(m)}${m.theme && m.theme !== '기타' ? ` ${m.theme}` : ''}.`;
    const about = placeInfo(m, info), next = nextStop(m);
    if (about) body += `\n\n${about}`;
    if (next) body += `\n\n${next}`;
  }
  return { day: Math.min(9, Math.max(1, m.day || 1)), place: m.spot || '', title, body, tags: tags.join(' ') };
}

// 가족 사진 갤러리 "장소별" 보기: 갤러리 사진 + 사진 서버 /places({path, taken_at, taken_source, city, spot}) →
// 초안과 같은 시간·장소 묶음(위치 추정 포함)을 시간순으로. 날이 바뀌는 첫 묶음에 head(일차·날짜). 시각을 모르는 사진은 맨 끝에 모은다.
export function placeGroups(photos, info) {
  const by = new Map((photos || []).map(p => [p.path, p]));
  const ms = groupMoments([...by.keys()].filter(k => info.get(k)).map(k => ({ ...info.get(k), path: k }))).reverse();
  const used = new Set(), out = ms.map((m, i) => {
    const [, mo, d] = m.date.split('-');
    m.photos.forEach(x => used.add(x.path));
    return { key: m.key, date: m.date, day: m.day, kind: m.kind, head: m.date !== ms[i - 1]?.date ? `${m.day ? m.day + '일차 · ' : ''}${+mo}/${+d}` : null,
      title: `${m.from === m.to ? m.from : `${m.from}~${m.to}`} · ${placeLabel(m)}`, count: m.photos.length, photos: m.photos.map(x => by.get(x.path)) };
  });
  const rest = [...by.values()].filter(p => !used.has(p.path));
  if (rest.length) out.push({ key: 'rest', head: '시각 정보 없음', title: '찍은 시각을 알 수 없는 사진', count: rest.length, photos: rest });
  return out;
}
