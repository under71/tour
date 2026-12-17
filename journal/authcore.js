// 글쓰기 인증의 순수 로직(화면·네트워크와 분리해 node 테스트와 브라우저 양쪽에서 쓴다).
// 열람(목록·상세·일정)은 누구나 가능하다. 구글 로그인은 글쓰기(작성·수정·사진·스레드 재게시)에만 요구한다.
// 같은 목록이 DB(004 마이그레이션의 family 표·RLS)에도 있다. 바꾸면 두 곳 모두 고친다.
export const ALLOWED_EMAILS = Object.freeze([
  '[REDACTED]',
  '[REDACTED]',
  '[REDACTED]',
  '[REDACTED]'
]);

export const normalizeEmail = s => String(s ?? '').trim().toLowerCase();

export function isAllowedEmail(email) {
  const e = normalizeEmail(email);
  return !!e && ALLOWED_EMAILS.includes(e);
}

// 세션 사용자 → 'login-required' | 'forbidden' | 'allowed'
export function writeAuthState(user) {
  const e = normalizeEmail(user?.email);
  if (!e) return 'login-required';
  return isAllowedEmail(e) ? 'allowed' : 'forbidden';
}

export const AUTH_TEXT = {
  checking: '로그인 상태를 확인하고 있습니다.',
  'login-required': '여행일기 쓰기는 가족 4명만 할 수 있습니다. 구글 계정으로 로그인해 주세요. 여행일기 보기는 로그인 없이 누구나 할 수 있습니다.',
  forbidden: '이 구글 계정은 글쓰기 허용 목록에 없습니다. 글쓰기는 가족 4명만 할 수 있고, 여행일기 보기는 로그인 없이 누구나 할 수 있습니다. 다른 계정으로 로그인해 주세요.',
  allowed: ''
};

// 저장할 author_email: 수정(기존 글, 레거시 기기 식별자 글 포함)은 원래 값 보존, 새 글은 로그인 이메일(소문자)
export function authorEmailFor(entry, loginEmail) {
  if (entry?.author_email) return { mode: 'update', author_email: entry.author_email };
  return { mode: 'insert', author_email: normalizeEmail(loginEmail) };
}

// 레거시 글: 로그인 도입 전 author_email에 브라우저 식별자(deviceId)가 들어간 글 = 허용 이메일이 아닌 값
export const isLegacyEntry = entry => !!entry?.author_email && !isAllowedEmail(entry.author_email);

// "내가 올린 글": 로그인 이메일이 같거나, 이 브라우저 식별자로 쓴 레거시 글
export function isMine(entry, loginEmail, legacyId) {
  const a = String(entry?.author_email || '');
  if (!a) return false;
  const e = normalizeEmail(loginEmail);
  if (e && normalizeEmail(a) === e) return true;
  return !!legacyId && a === legacyId;
}

// 스레드 재게시: 허용된 로그인 사용자의 본인 글(author_email == 로그인 이메일)만. 서버 함수도 같은 검사를 한다.
export function canPostThreads(entry, user) {
  return writeAuthState(user) === 'allowed' && normalizeEmail(entry?.author_email) === normalizeEmail(user.email);
}
export const canRetryThreads = (entry, user) => canPostThreads(entry, user) && entry?.threads_status === 'failed';

// 쓰기 API 가드: 허용 로그인이 아니면 사유를 담은 오류를 던진다.
export function assertCanWrite(user) {
  const s = writeAuthState(user);
  if (s === 'allowed') return normalizeEmail(user.email);
  const err = new Error(s === 'login-required'
    ? '글쓰기는 구글 로그인이 필요합니다. 다시 로그인해 주세요.'
    : '이 계정은 글쓰기 허용 목록에 없습니다.');
  err.reason = s;
  throw err;
}
