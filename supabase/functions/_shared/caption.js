// 스레드 본문(최대 500자). Edge Function과 브라우저가 함께 쓴다.
const LIMIT = 500;
export function threadsCaption(entry, link) {
  const tail = `\n\n#스페인여행 · ${entry.day}일차${entry.place ? ' ' + entry.place : ''}\n${link}`;
  let head = [entry.title, entry.body].map(s => (s || '').trim()).filter(Boolean).join('\n');
  const room = LIMIT - [...tail].length;
  const cps = [...head];
  if (cps.length > room) head = cps.slice(0, room - 1).join('').trimEnd() + '…';
  return head + tail;
}
