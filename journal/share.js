// 네이버 블로그용 원고 복사, 사진 받기, SNS 공유
import { naverHtml, BASE_TAGS } from './core.js?v=20261217g14';
const SITE = 'https://tour.lupa.kr/spain/';

export const entryLink = entry => `${SITE}#entry-${encodeURIComponent(entry.id)}`;

// 본문 속 해시태그(없으면 기본 태그)
export function entryTags(entry) {
  const found = [...new Set(String(entry.tags || entry.body || '').match(/#[^\s#]+/g) || [])];
  return found.length ? found.join(' ') : BASE_TAGS;
}

// SNS 공유용 순수 데이터: 각 대상의 웹 공유 URL 또는 복사할 텍스트
export function shareLinks(entry) {
  const url = entryLink(entry);
  const title = entry.title || `${entry.day}일차${entry.place ? ' ' + entry.place : ''} 여행일기`;
  const bodyNoTags = String(entry.body || '').replace(/#[^\s#]+/g, '').replace(/\s+/g, ' ').trim();
  const excerpt = bodyNoTags.length > 120 ? bodyNoTags.slice(0, 120) + '…' : bodyNoTags;
  const e = encodeURIComponent;
  return {
    url, title,
    text: excerpt ? `${title} - ${excerpt}` : title,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`,
    threads: `https://www.threads.net/intent/post?text=${e(title + '\n' + url)}`,
    instagramCaption: [title, excerpt, entryTags(entry), url].filter(Boolean).join('\n\n')
  };
}

const navDeps = () => globalThis.navigator ? { share: navigator.share?.bind(navigator), clipboard: navigator.clipboard, open: (u) => globalThis.open(u, '_blank', 'noopener') } : {};

// 공유 시트(navigator.share) 우선, 없으면 링크 복사. 결과: 'shared' | 'copied' | 'cancelled'
export async function shareOrCopy(entry, deps = navDeps()) {
  const s = shareLinks(entry);
  if (deps.share) {
    try { await deps.share({ title: s.title, text: s.text, url: s.url }); return 'shared'; }
    catch (err) { if (err?.name === 'AbortError') return 'cancelled'; }
  }
  await deps.clipboard.writeText(s.url);
  return 'copied';
}

export async function copyLink(entry, deps = navDeps()) { await deps.clipboard.writeText(entryLink(entry)); return 'copied'; }
export async function copyInstagram(entry, deps = navDeps()) { await deps.clipboard.writeText(shareLinks(entry).instagramCaption); return 'copied'; }

function plain(entry, link) {
  return [entry.title, entry.body, `${entry.day}일차${entry.place ? ' · ' + entry.place : ''}`, link].filter(Boolean).join('\n\n');
}

export async function copyForNaver(entry, url, deps = globalThis.navigator ? { clipboard: navigator.clipboard, ClipboardItem: globalThis.ClipboardItem } : {}) {
  const link = entryLink(entry);
  // url은 동기(피드의 서명 URL 맵)·비동기(단건 서명) 모두 받는다. 모두 동기면 await 없이 바로 써서
  // 사파리의 클릭 권한(사용자 제스처)이 끊기지 않게 한다. 사진 주소를 못 받으면 글만 복사한다.
  let urls = [];
  try {
    const raw = (entry.photos || []).map(p => url(p));
    urls = (raw.some(u => typeof u?.then === 'function') ? await Promise.all(raw) : raw).filter(Boolean);
  } catch { urls = null; }
  const html = urls ? naverHtml(entry, urls, link) : '';
  const text = plain(entry, link);
  try {
    if (!urls) throw new Error('no photo urls');
    await deps.clipboard.write([new deps.ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' })
    })]);
    return 'html';
  } catch {
    await deps.clipboard.writeText(text);
    return 'text';
  }
}

// 사진을 순서대로 받는다(아이폰 사파리는 한 장씩 저장 확인을 묻는다).
export async function downloadPhotos(entry, url) {
  for (let i = 0; i < (entry.photos || []).length; i++) {
    const blob = await (await fetch(await url(entry.photos[i]))).blob(); // url은 서명 URL을 비동기로 줄 수 있다
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${entry.day}일차-${entry.place || '사진'}-${i + 1}.jpg`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await new Promise(r => setTimeout(r, 400));
  }
}

// 여행일기 카드에 버튼을 붙인다(feed.js의 hooks로 등록). api.photoUrl은 비동기 서명 URL 함수다.
export function attach(box, entry, api) {
  const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jbtn'; b.textContent = label; b.onclick = () => fn(b); box.prepend(b); return b; };
  const say = (b, msg, label) => { b.textContent = msg; setTimeout(() => { b.textContent = label; }, 2500); };
  const s = shareLinks(entry);
  const open = u => window.open(u, '_blank', 'noopener');
  // prepend라 화면에는 역순으로 보인다: 공유하기 · 링크 복사 · 페이스북 · 쓰레드 · 카카오톡 · 인스타그램 · 네이버 · 사진
  if (entry.photos?.length) btn('사진 모두 받기', async b => { b.disabled = true; b.textContent = '받는 중'; try { await downloadPhotos(entry, api.photoUrl); /* 매번 새 서명 URL */ b.textContent = '받았음'; } catch { b.textContent = '다시 받기'; } b.disabled = false; });
  btn('네이버용 원고 복사', async b => {
    // 피드가 만든 서명 URL 맵(동기)이 있으면 그것으로 바로 복사해 클릭 권한을 지킨다. 없으면 단건 서명 URL.
    const how = await copyForNaver(entry, api.cachedPhotoUrl || api.photoUrl).catch(() => null);
    say(b, how === 'html' ? '복사됨 · 네이버 글쓰기에 붙여 넣기' : how === 'text' ? '글만 복사됨' : '복사 실패', '네이버용 원고 복사');
  });
  btn('인스타그램', async b => {
    const r = await copyInstagram(entry).catch(() => null);
    say(b, r ? '캡션·링크 복사됨 · 인스타 글쓰기에 붙여 넣기' : '복사 실패', '인스타그램');
  });
  btn('카카오톡', async b => {
    const r = await shareOrCopy(entry).catch(() => null);
    say(b, r === 'shared' ? '공유함' : r === 'copied' ? '링크 복사됨 · 카톡에 붙여넣기' : r === 'cancelled' ? '취소함' : '복사 실패', '카카오톡');
  });
  btn('쓰레드', () => open(s.threads));
  btn('페이스북', () => open(s.facebook));
  btn('링크 복사', async b => {
    const r = await copyLink(entry).catch(() => null);
    say(b, r ? '링크 복사됨' : '복사 실패', '링크 복사');
  });
  btn('공유하기', async b => {
    const r = await shareOrCopy(entry).catch(() => null);
    say(b, r === 'shared' ? '공유함' : r === 'copied' ? '링크 복사됨' : r === 'cancelled' ? '취소함' : '공유 실패', '공유하기');
  });
}
