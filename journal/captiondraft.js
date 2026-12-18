// 멘트 → 인스타 캡션 초안(순수 함수). 멘트에 없는 내용은 지어내지 않고,
// 장소/일차/주소/태그만 기계적으로 덧붙인다.
import { BASE_TAGS } from './core.js?v=20261217g30';

export const ADDRESS = 'tour.lupa.kr/spain';
const ADDRESS_RE = /^(https?:\/\/)?tour\.lupa\.kr\/spain\/?\S*$/;
const FILLERS = ['#스페인일주여행', '#스페인가족여행', '#유럽여행', '#스페인9일'];
const CITY = ['바르셀로나', '발렌시아', '그라나다', '론다', '세비야', '콘수에그라', '톨레도', '마드리드', '사라고사', '몬세라트'];
const END = '(?=[.!?~…\\s]|$)';
const jong = c => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k <= 11171 ? k % 28 : -1; };
const hasJong = c => jong(c) !== 0;
const isTagLine = l => /^#\S+(\s+#\S+)*$/.test(l.trim());

// 공손·감상 종결을 담백하게. 안전하게 바꿀 수 있는 것만 바꾼다.
export function plainTone(text) {
  return String(text || '').split('\n').map(line => {
    let s = line
      // "이런 날도 오군요" 같은 감상 종결 문장은 뺀다
      .replace(/[^.!?\n]*군요[.!?~…]*/g, '')
      .replace(new RegExp('이랍니다' + END, 'g'), '이다')
      .replace(new RegExp('답니다' + END, 'g'), '다')
      // 받침 있으면 "이다", 없으면 "다": 최고입니다→최고다, 성당입니다→성당이다
      .replace(new RegExp('(.)입니다' + END, 'g'), (_, c) => c + (hasJong(c) ? '이다' : '다'))
      // 받침 ㅆ(과거·있다)·없/겠 뒤의 습니다/어요 → 다: 셌어요→셌다, 걸었습니다→걸었다, 없어요→없다
      .replace(new RegExp('(.)(습니다|어요)' + END, 'g'), (all, c) => (jong(c) === 20 || c === '없' || c === '겠') ? c + '다' : all)
      .replace(new RegExp('이에요' + END, 'g'), '이다')
      .replace(new RegExp('좋아요' + END, 'g'), '좋다')
      .replace(new RegExp('해요' + END, 'g'), '해')
      .replace(new RegExp('네요' + END, 'g'), '네');
    s = s.replace(/\s{2,}/g, ' ').trim();
    return s;
  }).reduce((acc, l) => { // 빈 줄은 한 줄까지만
    if (!l && (!acc.length || !acc[acc.length - 1])) return acc;
    acc.push(l); return acc;
  }, []).join('\n').trim();
}

// 태그 7~10개: 기본 4 + 도시 + 장소 + 일차/날짜 + 소재. 부족하면 정보성 태그로 채우고 10개에서 자른다.
export function captionTags({ tags = '', place = '', day } = {}, extra = []) {
  const user = [...String(tags).split(/\s+/), ...extra].filter(t => /^#\S+$/.test(t));
  const out = [];
  const add = t => { if (t && !out.includes(t)) out.push(t); };
  BASE_TAGS.split(' ').forEach(add);
  user.filter(t => CITY.includes(t.slice(1))).forEach(add);
  if (place) add('#' + place.replace(/\s+/g, ''));
  if (day) add(`#${day}일차`);
  user.forEach(add);
  for (const f of FILLERS) { if (out.length >= 7) break; add(f); }
  return out.slice(0, 10);
}

export function captionDraft({ title = '', body = '', day, place = '', tags = '', author = '' } = {}) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  const bodyTags = lines.filter(isTagLine).join(' ').split(/\s+/).filter(Boolean);
  const text = plainTone(lines.filter(l => !isTagLine(l) && !ADDRESS_RE.test(l.trim())).join('\n'));
  // author는 받아 두지만 캡션에 넣지 않는다(각자 자기 계정에 올리므로 작성자 표기가 필요 없다).
  void author;
  const info = [day ? `${day}일차` : '', place].filter(Boolean).join(' · ');
  const out = [];
  if (title.trim()) out.push(title.trim());
  if (text) out.push(text);
  out.push('', ...(info ? [info] : []), ADDRESS, '', captionTags({ tags, place, day }, bodyTags).join(' '));
  return out.join('\n').replace(/^\n+/, '').trim();
}

// 승인된 캡션 → 저장할 일기 본문: 주소 줄을 빼고, 맨 위 줄이 제목과 같으면 그것도 뺀다(화면에 제목이 따로 나온다).
export function bodyFromCaption(caption, title = '') {
  let lines = String(caption || '').replace(/\r/g, '').split('\n').filter(l => !ADDRESS_RE.test(l.trim()));
  if (title.trim() && lines[0]?.trim() === title.trim()) lines = lines.slice(1);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 저장된 글 → 공유용 캡션: 제목 + 본문, 주소 줄은 맨 끝 태그 줄 앞에 넣는다.
export function captionFromEntry(entry) {
  const lines = String(entry?.body || '').replace(/\r/g, '').split('\n');
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const last = lines.length && isTagLine(lines[lines.length - 1]) ? lines.pop() : null;
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const head = [entry?.title?.trim(), lines.join('\n').trim()].filter(Boolean).join('\n');
  return [head, ADDRESS + (last ? '\n\n' + last : '')].filter(Boolean).join('\n\n');
}
