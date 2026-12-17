// 일기 한 건을 스레드에 올리거나(action:'post') 지운다(action:'delete').
// 비밀값(SUPABASE_SERVICE_ROLE_KEY, 스레드 토큰)은 이 함수 안에서만 쓴다.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { threadsCaption } from '../_shared/caption.js';
import { threadsPlan, runPlan } from '../_shared/threadsPlan.js';
import { normalizeEmail, sameEmail } from '../_shared/email.js';

const URL_ = (Deno.env.get('SUPABASE_URL') ?? '');
const ANON = (Deno.env.get('SUPABASE_ANON_KEY') ?? '');
const SERVICE = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
const DRY = Deno.env.get('THREADS_DRY_RUN') === '1';
const SITE = 'https://tour.lupa.kr/spain/';
const GRAPH = 'https://graph.threads.net/v1.0';
const ORIGINS = ['https://tour.lupa.kr', 'http://127.0.0.1:8765', 'http://localhost:8765'];

function cors(req: Request) {
  const o = req.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Vary': 'Origin' };
}

async function graph(method: string, path: string, params: Record<string, string>) {
  const u = new URL(GRAPH + path);
  let body: URLSearchParams | undefined;
  if (method === 'GET' || method === 'DELETE') Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  else body = new URLSearchParams(params);
  const r = await fetch(u, { method, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `Threads API ${r.status}`);
  return j;
}

Deno.serve(async (req) => {
  const h = { ...cors(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  const reply = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: h });

  const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user?.email) return reply({ status: 'failed', error: '로그인이 필요합니다' }, 401);

  const { id, action = 'post' } = await req.json().catch(() => ({}));
  const db = createClient(URL_, SERVICE);
  const { data: entry } = await db.from('entries').select('*').eq('id', id).maybeSingle();
  if (!entry) return reply({ status: 'failed', error: '글을 찾을 수 없습니다' }, 404);
  // 본인 확인: Gmail 점/googlemail 차이를 무시하고 비교(journal/authcore.js, DB norm_email과 같은 규칙)
  if (!sameEmail(entry.author_email, user.email)) return reply({ status: 'failed', error: '본인이 쓴 글만 올릴 수 있습니다' }, 403);
  // 가족 확인: family 표(service role로만 조회 가능)에 로그인 이메일이 있어야 한다
  const { data: fam } = await db.from('family').select('email');
  const me = normalizeEmail(user.email);
  if (!(fam || []).some((f: { email: string }) => normalizeEmail(f.email) === me)) return reply({ status: 'failed', error: '가족 계정만 올릴 수 있습니다' }, 403);

  const { data: sec } = await db.from('secrets_threads').select('*').eq('id', 1).maybeSingle();
  if (!sec && !DRY) return reply({ status: 'failed', error: '스레드 연결이 아직 안 되어 있습니다' });
  const token = sec?.token || '';

  try {
    if (action === 'delete') {
      if (entry.threads_media_id && !DRY) await graph('DELETE', `/${entry.threads_media_id}`, { access_token: token });
      await db.from('entries').update({ threads_status: 'off', threads_url: null, threads_media_id: null, threads_error: null }).eq('id', id);
      return reply({ status: 'off' });
    }
    if (entry.threads_status === 'posted') return reply({ status: 'posted', url: entry.threads_url });

    // 버킷이 비공개라 service role 서명 URL(1시간)을 스레드에 넘긴다(스레드가 게시 중 사진을 받아 간다).
    const photos: string[] = entry.photos || [];
    let photoUrls: string[] = [];
    if (photos.length) {
      const { data: signed, error: se } = await db.storage.from('trip-photos').createSignedUrls(photos, 3600);
      if (se) throw new Error('사진 주소를 만들지 못했습니다: ' + se.message);
      const byPath = new Map((signed || []).map((x: { path: string | null; signedUrl: string }) => [x.path, x.signedUrl]));
      photoUrls = photos.map(p => byPath.get(p)).filter((u): u is string => !!u);
      if (photoUrls.length !== photos.length) throw new Error('일부 사진 주소를 만들지 못했습니다');
    }
    const text = threadsCaption(entry, `${SITE}#entry-${id}`);
    const plan = threadsPlan(photoUrls, text);
    if (DRY) {
      await db.from('entries').update({ threads_status: 'off', threads_error: 'dry-run: ' + JSON.stringify(plan) }).eq('id', id);
      return reply({ status: 'off', dryRun: true, plan });
    }
    await db.from('entries').update({ threads_status: 'pending', threads_error: null }).eq('id', id);
    const uid = sec?.user_id;
    const { mediaId } = await runPlan(plan, {
      create: async (p: Record<string, unknown>) => (await graph('POST', `/${uid}/threads`, { ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])), access_token: token })).id,
      status: async (cid: string) => (await graph('GET', `/${cid}`, { fields: 'status', access_token: token })).status,
      publish: async (cid: string) => (await graph('POST', `/${uid}/threads_publish`, { creation_id: cid, access_token: token })).id
    });
    const { permalink } = await graph('GET', `/${mediaId}`, { fields: 'permalink', access_token: token });
    await db.from('entries').update({ threads_status: 'posted', threads_url: permalink, threads_media_id: mediaId }).eq('id', id);
    return reply({ status: 'posted', url: permalink });
  } catch (e) {
    const error = String((e as Error).message || e);
    await db.from('entries').update({ threads_status: 'failed', threads_error: error }).eq('id', id);
    return reply({ status: 'failed', error });
  }
});
