// 네이버 블로그용 원고 복사와 사진 받기
import { naverHtml } from './core.js';
const SITE = 'https://tour.lupa.kr/';

function plain(entry, link) {
  return [entry.title, entry.body, `${entry.day}일차${entry.place ? ' · ' + entry.place : ''}`, link].filter(Boolean).join('\n\n');
}

export async function copyForNaver(entry, url, deps = globalThis.navigator ? { clipboard: navigator.clipboard, ClipboardItem: globalThis.ClipboardItem } : {}) {
  const link = `${SITE}#entry-${entry.id}`;
  const html = naverHtml(entry, (entry.photos || []).map(url), link);
  const text = plain(entry, link);
  try {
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
    const blob = await (await fetch(url(entry.photos[i]))).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${entry.day}일차-${entry.place || '사진'}-${i + 1}.jpg`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await new Promise(r => setTimeout(r, 400));
  }
}

// 여행일기 카드에 버튼을 붙인다(feed.js의 hooks로 등록)
export function attach(box, entry, api) {
  const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jbtn'; b.textContent = label; b.onclick = () => fn(b); box.prepend(b); return b; };
  if (entry.photos?.length) btn('사진 모두 받기', async b => { b.disabled = true; b.textContent = '받는 중'; try { await downloadPhotos(entry, api.photoUrl); b.textContent = '받았음'; } catch { b.textContent = '다시 받기'; } b.disabled = false; });
  btn('네이버용 원고 복사', async b => {
    const how = await copyForNaver(entry, api.photoUrl).catch(() => null);
    b.textContent = how === 'html' ? '복사됨 · 네이버 글쓰기에 붙여 넣기' : how === 'text' ? '글만 복사됨' : '복사 실패';
    setTimeout(() => { b.textContent = '네이버용 원고 복사'; }, 2500);
  });
}
