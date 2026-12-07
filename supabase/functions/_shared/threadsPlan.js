// 스레드 게시 단계(Threads Graph API v1.0). 순수 로직이라 Node 테스트로 검증한다.
export function threadsPlan(photoUrls, text) {
  if (!photoUrls.length) return [{ media_type: 'TEXT', text }];
  if (photoUrls.length === 1) return [{ media_type: 'IMAGE', image_url: photoUrls[0], text }];
  const items = photoUrls.slice(0, 20).map(u => ({ media_type: 'IMAGE', image_url: u, is_carousel_item: true }));
  return [...items, { media_type: 'CAROUSEL', children: items.map((_, i) => '$' + i), text }];
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitReady(api, id, pollMs, deadline) {
  for (;;) {
    const s = await api.status(id);
    if (s === 'FINISHED') return;
    if (s === 'ERROR' || s === 'EXPIRED') throw new Error(`스레드 컨테이너 ${s}`);
    if (Date.now() > deadline) throw new Error('스레드 처리 시간이 너무 오래 걸립니다');
    await sleep(pollMs);
  }
}

// api: { create(params) -> containerId, status(id) -> 'IN_PROGRESS'|'FINISHED'|'ERROR'|..., publish(creationId) -> mediaId }
export async function runPlan(plan, api, { pollMs = 2000, timeoutMs = 30000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  const ids = [];
  for (const step of plan) {
    const p = { ...step };
    if (p.children) p.children = p.children.map(c => ids[+c.slice(1)]).join(',');
    const id = await api.create(p);
    await waitReady(api, id, pollMs, deadline);
    ids.push(id);
  }
  return { mediaId: await api.publish(ids[ids.length - 1]) };
}
