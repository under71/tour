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
// 캐러셀 사진들은 한꺼번에 만들고 함께 기다린다. 제한 시간은 컨테이너마다 따로 센다.
export async function runPlan(plan, api, { pollMs = 2000, timeoutMs = 30000 } = {}) {
  const ready = async p => { const id = await api.create(p); await waitReady(api, id, pollMs, Date.now() + timeoutMs); return id; };
  const items = plan.slice(0, -1), last = { ...plan[plan.length - 1] };
  const ids = await Promise.all(items.map(s => ready({ ...s })));
  if (last.children) last.children = last.children.map(c => ids[+c.slice(1)]).join(',');
  return { mediaId: await api.publish(await ready(last)) };
}
