// 자동게시(크로스포스트)용 여행일기 피드. 사진 버킷이 비공개라 서명 URL(24시간)을 붙여 준다.
// 로그인 토큰이 아니라 x-cron-secret 헤더(= 환경변수 CROSSPOST_SECRET)로만 동작한다(config.toml에서 verify_jwt=false).
// 비밀값(CROSSPOST_SECRET, SUPABASE_SERVICE_ROLE_KEY)은 이 함수 안에서만 쓴다. 코드에 값을 두지 않는다.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { secretOk } from '../_shared/secret.js';

const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const BUCKET = 'trip-photos';
const TTL = 86400; // 서명 URL 만료(초)

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (!secretOk(req.headers.get('x-cron-secret'), Deno.env.get('CROSSPOST_SECRET') ?? '')) return json({ error: 'unauthorized' }, 401);

  const db = createClient(URL_, SERVICE);
  const { data: rows, error } = await db.from('entries')
    .select('id,day,place,title,body,photos,author_name,created_at')
    .order('created_at', { ascending: true });
  if (error) return json({ error: error.message }, 500);

  const entries = [];
  for (const e of rows || []) {
    const photos: string[] = e.photos || [];
    let photo_urls: string[] = [];
    if (photos.length) {
      const { data: signed, error: se } = await db.storage.from(BUCKET).createSignedUrls(photos, TTL);
      if (se) return json({ error: se.message }, 500);
      const byPath = new Map((signed || []).map((s: { path: string | null; signedUrl: string }) => [s.path, s.signedUrl]));
      photo_urls = photos.map(p => byPath.get(p)).filter((u): u is string => !!u);
    }
    entries.push({ ...e, photo_urls });
  }
  return json({ entries });
});
