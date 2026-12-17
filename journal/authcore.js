// 글쓰기 인증의 순수 로직(화면·네트워크와 분리해 node 테스트와 브라우저 양쪽에서 쓴다).
// 열람(목록·상세·일정)은 누구나 가능하다. 구글 로그인은 글쓰기(작성·수정·사진·스레드 재게시)에만 요구한다.
// 가족 허용 목록은 공개 코드에 두지 않는다. 판정은 서버(Supabase RPC public.is_family, 004 마이그레이션)가 하고,
// 여기 함수들은 그 결과(isFamily: true | false | 판정 불가)를 받아 화면 상태를 정한다. DB RLS가 최종 방어선이다.

// 저장·표시용: 공백 제거 + 소문자(점은 그대로 둔다. author_email은 이 형태로 저장한다).
export const lowerEmail = s => String(s ?? '').trim().toLowerCase();

// 비교용 정규화: trim + 소문자, gmail.com/googlemail.com이면 로컬파트의 점을 없애고 도메인을 gmail.com으로 통일.
// (Gmail은 점 유무가 같은 메일함. 구글 로그인 JWT email은 점 포함 형태로 올 수 있다.)
// 같은 규칙이 DB(004 마이그레이션의 public.norm_email)에도 있다. 바꾸면 두 곳 모두 고친다.
export function normalizeEmail(s) {
  const e = lowerEmail(s);
  const parts = e.split('@');
  if (parts.length !== 2) return e;
  const [local, domain] = parts;
  if (domain === 'gmail.com' || domain === 'googlemail.com') return local.replace(/\./g, '') + '@gmail.com';
  return e;
}
export const sameEmail = (a, b) => { const x = normalizeEmail(a); return !!x && x === normalizeEmail(b); };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 세션 사용자 + 서버 판정 → 'login-required' | 'allowed' | 'forbidden' | 'checking'
// isFamily가 true/false가 아니면(판정 전·RPC 실패·004 미적용) 'checking' = 글쓰기 차단(fail-closed).
export function writeAuthState(user, isFamily) {
  const e = lowerEmail(user?.email);
  if (!e) return 'login-required';
  if (isFamily === true) return 'allowed';
  if (isFamily === false) return 'forbidden';
  return 'checking';
}

export const AUTH_TEXT = {
  checking: '글쓰기 권한을 확인하고 있습니다. 이 문구가 계속 보이면 확인에 실패한 것이니 잠시 뒤 새로고침해 주세요. 여행일기 보기는 로그인 없이 누구나 할 수 있습니다.',
  'login-required': '여행일기 쓰기는 가족 4명만 할 수 있습니다. 구글 계정으로 로그인해 주세요. 여행일기 보기는 로그인 없이 누구나 할 수 있습니다.',
  forbidden: '이 구글 계정은 글쓰기 허용 목록에 없습니다. 글쓰기는 가족 4명만 할 수 있고, 여행일기 보기는 로그인 없이 누구나 할 수 있습니다. 다른 계정으로 로그인해 주세요.',
  allowed: ''
};

// 저장할 author_email: 수정(기존 글, 레거시 기기 식별자 글 포함)은 원래 값 보존, 새 글은 로그인 이메일(소문자)
export function authorEmailFor(entry, loginEmail) {
  if (entry?.author_email) return { mode: 'update', author_email: entry.author_email };
  return { mode: 'insert', author_email: lowerEmail(loginEmail) };
}

// 레거시 글: 로그인 도입 전 author_email에 브라우저 식별자(deviceId UUID)가 들어간 글 = 이메일 형태가 아닌 값
export const isLegacyEntry = entry => {
  const a = String(entry?.author_email ?? '').trim();
  return !!a && !EMAIL_SHAPE.test(a);
};

// "내가 올린 글": 로그인 이메일이 같거나, 이 브라우저 식별자로 쓴 레거시 글
export function isMine(entry, loginEmail, legacyId) {
  const a = String(entry?.author_email || '');
  if (!a) return false;
  if (sameEmail(a, loginEmail)) return true;
  return !!legacyId && a === legacyId;
}

// 스레드 재게시: 서버가 가족으로 판정한 로그인 사용자의 본인 글(author_email == 로그인 이메일)만.
export function canPostThreads(entry, user, isFamily) {
  return writeAuthState(user, isFamily) === 'allowed' && sameEmail(entry?.author_email, user.email);
}
export const canRetryThreads = (entry, user, isFamily) =>
  canPostThreads(entry, user, isFamily) && entry?.threads_status === 'failed';

// 쓰기 API 가드: 허용 로그인이 아니면 사유(login-required | forbidden | checking)를 담은 오류를 던진다.
export function assertCanWrite(user, isFamily) {
  const s = writeAuthState(user, isFamily);
  if (s === 'allowed') return lowerEmail(user.email);
  const err = new Error(
    s === 'login-required' ? '글쓰기는 구글 로그인이 필요합니다. 다시 로그인해 주세요.'
    : s === 'forbidden' ? '이 계정은 글쓰기 허용 목록에 없습니다.'
    : '글쓰기 권한을 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.');
  err.reason = s;
  throw err;
}
