// 자기 폰 인스타 앱으로 올리기: 캡션을 먼저 복사하고, 사진 파일을 공유 시트로 넘긴다.
// Instagram API(OAuth)는 쓰지 않는다. 각자 폰의 인스타 앱에 로그인된 계정으로 게시된다.
import { captionFromEntry } from './captiondraft.js?v=20261217g14';

export const IG_URL = 'https://www.instagram.com/';
export const IG_GUIDE = '자기 폰 인스타 앱에 자기 계정으로 로그인돼 있으면 그대로 올라갑니다. 다른 계정이면 인스타 앱에서 계정을 바꿔 주세요. 캡션은 복사해 뒀으니 붙여넣으세요.';
export const DAD_NOTE = '아빠 계정에는 자동으로 올라갑니다. 직접 또 올리면 중복됩니다';

const navDeps = () => globalThis.navigator ? {
  share: navigator.share?.bind(navigator), canShare: navigator.canShare?.bind(navigator), clipboard: navigator.clipboard
} : {};

// 결과: 'shared' | 'cancelled' | 'copied'(공유 시트 미지원: 캡션만 복사됨, 사진은 따로 받기)
export async function shareToInstagram({ files = [], caption = '' }, deps = navDeps()) {
  let copied = false;
  try { await deps.clipboard?.writeText(caption); copied = true; } catch { copied = false; }
  const data = { files, text: caption };
  const can = files.length && deps.share && deps.canShare && (() => { try { return deps.canShare({ files }); } catch { return false; } })();
  if (can) {
    try { await deps.share(data); return 'shared'; }
    catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
      if (e?.name === 'NotAllowedError') return 'blocked'; // 사진 준비가 길어 클릭 권한이 끝남: 한 번 더 누르면 된다
    }
  }
  if (!copied) throw new Error('캡션을 복사하지 못했습니다');
  return 'copied';
}

export async function copyCaption(caption, deps = navDeps()) { await deps.clipboard.writeText(caption); return 'copied'; }

// 저장된 사진을 받아 File로 만든다(공유 시트용). url은 동기/비동기(서명 URL) 모두 받는다.
export async function entryFiles(entry, url, fetchFn = globalThis.fetch) {
  const out = [];
  for (let i = 0; i < (entry.photos || []).length; i++) {
    const blob = await (await fetchFn(await url(entry.photos[i]))).blob();
    out.push(new File([blob], `${entry.day}일차-${i + 1}.jpg`, { type: blob.type || 'image/jpeg' }));
  }
  return out;
}

export async function shareEntryToInstagram(entry, url, deps = navDeps(), fetchFn = globalThis.fetch) {
  const files = await entryFiles(entry, url, fetchFn);
  return shareToInstagram({ files, caption: captionFromEntry(entry) }, deps);
}

export const igResultText = r => ({
  shared: '공유 시트를 열었습니다. 인스타를 고르고 캡션을 붙여넣으세요.',
  cancelled: '공유를 취소했습니다. 캡션은 복사돼 있습니다.',
  blocked: '사진을 준비했습니다. [내 인스타에 올리기]를 한 번 더 눌러 주세요.',
  copied: '이 브라우저는 사진 공유를 지원하지 않습니다. 캡션은 복사했으니 사진을 받아 인스타 앱에서 올려 주세요.'
}[r] || '');
