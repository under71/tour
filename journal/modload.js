// 휴대폰 사파리는 CDN 모듈 로딩이 가끔 실패한다("Importing a module script failed").
// 브라우저가 실패한 주소를 기억하므로 load(i)가 시도마다 주소를 바꿔(retryUrl) 다시 부른다. 끝내 실패하면 오류를 그대로 던진다.
export async function importRetry(load, tries = 3, wait = ms => new Promise(r => setTimeout(r, ms))) {
  for (let i = 0; ; i++) {
    try { return await load(i); }
    catch (e) { if (i >= tries - 1) throw e; await wait(700 * (i + 1)); }
  }
}

// 시도 번호를 붙인 주소. 첫 시도는 원래 주소 그대로(캐시 재사용).
export const retryUrl = (url, i) => i ? `${url}&r=${i}` : url;

// 불러오기 실패 안내 + 다시 불러오기 버튼(data-reload: 페이지가 전체 새로고침으로 연결. 전체 새로고침만이 모듈 실패 기억을 확실히 지운다).
export function loadFailHtml(what, err) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<div class="jgate"><p class="jempty warn" role="alert">${esc(what)} 불러오지 못했습니다. 인터넷 연결을 확인하고 아래 버튼을 눌러 주세요.` +
    (err ? ` <small>(${esc(err.message || err)})</small>` : '') +
    '</p><button type="button" class="jbtn" data-reload>다시 불러오기</button></div>';
}
