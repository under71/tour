// 이메일 비교용 정규화(journal/authcore.js의 normalizeEmail, DB public.norm_email과 같은 규칙).
// trim + 소문자, gmail.com/googlemail.com이면 로컬파트의 점을 없애고 도메인을 gmail.com으로 통일. 바꾸면 세 곳 모두 고친다.
export function normalizeEmail(s) {
  const e = String(s ?? '').trim().toLowerCase();
  const parts = e.split('@');
  if (parts.length !== 2) return e;
  const [local, domain] = parts;
  if (domain === 'gmail.com' || domain === 'googlemail.com') return local.replace(/\./g, '') + '@gmail.com';
  return e;
}
export const sameEmail = (a, b) => { const x = normalizeEmail(a); return !!x && x === normalizeEmail(b); };
