// 비밀값 비교(순수 함수). Edge Function(Deno)과 node 테스트가 함께 쓴다.
// 길이가 다르거나 값이 비면 false. 길이가 같으면 모든 글자를 끝까지 비교해(XOR 누적) 일치 위치로 시간 차이가 나지 않게 한다.
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!a.length || !b.length) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 요청 헤더 값과 서버 비밀값(환경변수)을 비교. 비밀값이 설정되지 않았으면 항상 거부(fail-closed).
export function secretOk(headerValue, secret) {
  if (!secret) return false;
  return safeEqual(String(headerValue ?? ''), String(secret));
}
