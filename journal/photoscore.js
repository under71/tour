// 가족 사진(업로드·갤러리) 순수 로직: 브라우저와 node 테스트가 함께 쓴다.
// 사진은 시놀로지 NAS에 저장되고, 맥미니의 사진 서버(photos.lupa.kr)가 가족 로그인 토큰을 확인한 뒤에만 보여준다.
// 공개 URL은 없다. 모든 요청은 Authorization: Bearer <Supabase access_token>.
export const PHOTO_API = 'https://photos.lupa.kr';
export const MAX_BYTES = 50 * 1024 * 1024;
export const PHOTO_DATES = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];

// 'YYYY-MM-DD' → 일차(1~9), 기간 밖 0 (서버 lib.mjs tripDay와 같은 규칙)
export function photoDay(date) {
  const i = PHOTO_DATES.indexOf(String(date || ''));
  return i < 0 ? 0 : i + 1;
}

// 사진 메타(exif.js photoMeta 결과: date, time, source) → 서버에 보낼 taken_at(현지 벽시계, 오프셋 없음). 없으면 ''(서버가 업로드 시각 사용)
export function takenAtFor(meta) {
  if (!meta?.date || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) return '';
  const t = /^\d{2}:\d{2}(:\d{2})?$/.test(meta.time || '') ? meta.time : '12:00';
  return `${meta.date}T${t.length === 5 ? t + ':00' : t}`;
}

// 미리보기 문구: "촬영 12/17 10:23 · 2일차" / "파일 날짜 12/15 09:00 · 여행 기간 밖" / "촬영 시각 없음 · 업로드 시각 기준"
export function previewLabel(meta) {
  if (!meta?.date) return '촬영 시각 없음 · 업로드 시각 기준';
  const [, mo, d] = meta.date.split('-');
  const head = `${meta.source === 'exif' ? '촬영' : '파일 날짜'} ${+mo}/${+d}${meta.time ? ' ' + meta.time : ''}`;
  const day = photoDay(meta.date);
  return `${head} · ${day ? day + '일차' : '여행 기간 밖'}`;
}

const IMAGE_EXT = /\.(jpe?g|png|heic|heif|webp|avif)$/i;
const IMAGE_TYPE = /^image\/(jpeg|png|heic|heif|webp|avif)$/i;
// 올리기 전 클라이언트 검사(최종 판정은 서버가 파일 내용으로 한다). 오류 문구 또는 ''.
export function checkFile(f) {
  if (!f) return '파일이 없습니다.';
  if (!(IMAGE_TYPE.test(f.type || '') || IMAGE_EXT.test(f.name || ''))) return '사진 파일(JPG·PNG·HEIC·WEBP)만 올릴 수 있습니다.';
  if (!(f.size > 0)) return '빈 파일입니다.';
  if (f.size > MAX_BYTES) return '50MB보다 큰 파일은 올릴 수 없습니다.';
  return '';
}

// 서버 응답 코드 → 안내 문구
export function errorText(status) {
  return ({
    0: '사진 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    401: '로그인이 만료됐습니다. 새로고침 후 다시 로그인해 주세요.',
    403: '이 계정은 가족 사진을 볼 수 없습니다.',
    413: '50MB보다 큰 파일은 올릴 수 없습니다.',
    415: '사진 파일(JPG·PNG·HEIC·WEBP)만 올릴 수 있습니다.',
    503: '사진 저장소(NAS) 또는 로그인 확인 서버가 잠시 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.'
  })[status] || `사진 서버 오류(${status})가 났습니다. 잠시 뒤 다시 시도해 주세요.`;
}

// 갤러리 그룹 제목: "2일차 · 12/17" / "여행 전후 · 12/15" / "날짜 미상"
export function groupTitle(g) {
  if (!g?.date) return '날짜 미상';
  const [, mo, d] = g.date.split('-');
  const day = g.day || photoDay(g.date);
  return `${day ? day + '일차' : '여행 기간 밖'} · ${+mo}/${+d}`;
}

// 서버 경로("day2_2026-12-17/파일명") → API URL. 경로 조각마다 인코딩한다.
export function fileUrl(kind, p) {
  if (kind !== 'thumb' && kind !== 'photo') throw new Error('bad kind');
  return `${PHOTO_API}/${kind}/${String(p).split('/').map(encodeURIComponent).join('/')}`;
}

export function uploadUrl(name, takenAt) {
  const q = new URLSearchParams({ filename: String(name || 'photo') });
  if (takenAt) q.set('taken_at', takenAt);
  return `${PHOTO_API}/upload?${q}`;
}

// "13:05" 같은 표시용 시각
export function shortTime(takenAt) {
  const m = String(takenAt || '').match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : '';
}

// 업로드 진행률(0~100 정수). total이 0 이하·NaN이면 0, loaded가 음수·NaN이면 0, loaded>total이면 100.
// 순수 함수는 단순 반올림+클램프만 한다. 완료 전 99 상한은 화면(photos.js)에서 적용한다.
export function filePercent(loaded, total) {
  const t = Number(total), l = Number(loaded);
  if (!(t > 0) || !(l > 0)) return 0;
  return Math.min(100, Math.round(l / t * 100));
}

// 전체 진행률: (처리 끝난 파일 바이트 합 + 현재 파일 전송 바이트) / 전체 바이트
export function overallPercent(doneBytes, currentLoaded, totalBytes) {
  const d = Number(doneBytes) > 0 ? Number(doneBytes) : 0;
  const c = Number(currentLoaded) > 0 ? Number(currentLoaded) : 0;
  return filePercent(d + c, totalBytes);
}

// 파일 선택 input에서 고른 파일을 꺼낸다. 파일 목록을 먼저 복사한 뒤 선택을 비운다(같은 사진 재선택 가능하게).
// clear()가 input.value=''를 하므로 순서가 바뀌면(비운 뒤 읽으면) 선택이 사라져 빈 배열이 된다.
export function takePickedFiles(input) {
  const files = [...(input?.files || [])];
  if (input) input.value = '';
  return files;
}

// 한 번에 많이 고르면(BIG_BATCH장 초과) 화면 켜 두기·나눠 올리기를 안내한다. 적으면 ''.
export const BIG_BATCH = 30;
export function batchNote(n) {
  return n > BIG_BATCH ? `사진이 ${n}장입니다. 올리는 동안 화면을 켜 두세요. ${BIG_BATCH}장씩 나눠 올리면 더 안전합니다.` : '';
}

// ── 폰 캐시 규칙 ──
// 목록: 받은 지 LIST_TTL_MS 안이면 서버에 다시 묻지 않는다(업로드 직후·페이지 새로고침은 강제로 다시 묻는다).
export const LIST_TTL_MS = 60 * 1000;
export function listFresh(savedAt, now, ttl = LIST_TTL_MS) {
  const age = now - savedAt;
  return Number.isFinite(age) && age >= 0 && age < ttl;
}
// 원본은 크므로 최근 PHOTO_KEEP장만 남긴다. keys는 넣은 순서(오래된 것부터) → 지울 키
export const PHOTO_KEEP = 30;
export function overflowKeys(keys, keep = PHOTO_KEEP) {
  return keys.length > keep ? keys.slice(0, keys.length - keep) : [];
}
// 새 목록에 없는 썸네일 캐시 URL(서버에서 지워진 사진)
// 목록에 없는(다른 가족이 지운) 사진의 썸네일·원본 캐시 키. 목록을 새로 받을 때마다 정리한다.
export function staleCached(cachedUrls, paths) {
  const keep = new Set(paths.flatMap(p => [fileUrl('thumb', p), fileUrl('photo', p)]));
  return cachedUrls.filter(u => (u.includes('/thumb/') || u.includes('/photo/')) && !keep.has(u));
}

// 삭제 결과 안내. 서버는 자기 사진만 지우고(휴지통으로 옮김) 나머지는 사유와 함께 돌려준다.
export function deleteSummary(r) {
  const d = (r && r.deleted || []).length, f = (r && r.refused || []).length;
  if (!d && !f) return '지운 사진이 없습니다.';
  return `${d}장 지웠습니다. 휴지통에서 되살릴 수 있습니다.` + (f ? ` ${f}장은 지우지 못했습니다(이미 지워졌거나 없는 사진).` : '');
}

// ── 끊긴 업로드 이어 올리기 ──
// 서버 파일 이름에 원본 SHA-256 앞 10자리가 들어간다("<시각>_<해시10>_<이름>.<형식>").
// 목록에서 이 값을 모아 두면, 같은 사진을 다시 골랐을 때 보내지 않고 건너뛸 수 있다.
export function knownDigests(data) {
  const set = new Set();
  for (const g of (data && data.groups) || []) for (const p of g.photos || []) {
    const m = String(p.name || p.path || '').split('/').pop().match(/^\d{8}-\d{6}_([0-9a-f]{10})_/);
    if (m) set.add(m[1]);
  }
  return set;
}
export function hex10(buf) {
  return [...new Uint8Array(buf).slice(0, 5)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// 연결 끊김(0)만 다시 시도한다. 로그인 만료·권한·형식 오류는 다시 해도 같다.
export const NET_RETRIES = 5;
export function shouldRetry(status, attempt) { return status === 0 && attempt < NET_RETRIES; }
// 같은 파일을 두 번 고르면 한 번만(이름·크기가 같으면 같은 파일로 본다. 수정 시각은 선택할 때마다 바뀌는 폰이 있다)
export function fileKey(f) { return `${f.name}|${f.size}`; }
export function pendingNote(p, now = Date.now()) {
  if (!p || !(p.n > 0)) return '';
  const min = Math.max(0, Math.round((now - p.t) / 60000));
  const ago = min < 1 ? '방금' : min < 60 ? `${min}분 전` : `${Math.round(min / 60)}시간 전`;
  return `${ago} 올리기가 ${p.n}장 남은 채 멈췄습니다. 같은 사진들을 다시 고르면 이미 올라간 사진은 건너뛰고 남은 것만 올립니다.`;
}

// 스와이프 방향: 왼쪽으로 밀면 다음(+1), 오른쪽이면 이전(-1). 짧거나 세로가 더 크면 0
export function swipeDir(dx, dy, min = 50) {
  if (Math.abs(dx) < min || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function restoreSummary(r) {
  const d = (r && r.restored || []).length, ex = (r && r.refused || []).filter(x => x.reason === 'exists').length, f = (r && r.refused || []).length - ex;
  return `${d}장 되살렸습니다.` + (ex ? ` ${ex}장은 같은 사진이 이미 있어 그대로 두었습니다.` : '') + (f ? ` ${f}장은 되살리지 못했습니다.` : '');
}

// 즐겨찾기는 별(star)·하트(heart) 두 가지, 사람마다 따로. 보기 'all' 또는 '<종류>:<me|가족 이름>'
export const FAV = { star: { on: '★', off: '☆', name: '별' }, heart: { on: '♥', off: '♡', name: '하트' } };
export function favFilter(groups, view) {
  if (view === 'all') return groups;
  const [kind, who] = view.split(/:(.*)/);
  const keep = p => who === 'me' ? !!p[kind] : (p[kind + 'By'] || []).includes(who);
  return groups.map(g => { const photos = g.photos.filter(keep); return { ...g, photos, count: photos.length }; }).filter(g => g.count);
}
export function favChips(groups) {
  const ps = groups.flatMap(g => g.photos), out = [];
  for (const kind of Object.keys(FAV)) {
    const by = new Map(), me = ps.filter(p => p[kind]).length, s = FAV[kind].on;
    for (const p of ps) for (const n of p[kind + 'By'] || []) by.set(n, (by.get(n) || 0) + 1);
    if (me) out.push({ view: `${kind}:me`, label: `${s} 내 ${FAV[kind].name} ${me}` }); // 0장 보기는 빈 화면이라 만들지 않는다
    for (const [n, k] of [...by].sort((a, b) => a[0].localeCompare(b[0], 'ko'))) out.push({ view: `${kind}:${n}`, label: `${s} ${n} ${k}` });
  }
  return out.length ? [{ view: 'all', label: `전체 ${ps.length}` }, ...out] : [];
}
