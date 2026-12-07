// 스레드 장기 토큰(60일)을 갱신한다. pg_cron이 매주 호출한다(002_threads_cron.sql).
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.headers.get('authorization') !== `Bearer ${Deno.env.get('CRON_SECRET')}`) return new Response('forbidden', { status: 403 });
  const db = createClient((Deno.env.get('SUPABASE_URL') ?? ''), (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''));
  const { data: sec } = await db.from('secrets_threads').select('*').eq('id', 1).maybeSingle();
  if (!sec) return new Response('no token', { status: 404 });
  const u = new URL('https://graph.threads.net/refresh_access_token');
  u.searchParams.set('grant_type', 'th_refresh_token');
  u.searchParams.set('access_token', sec.token);
  const r = await fetch(u); const j = await r.json();
  if (!r.ok || !j.access_token) return new Response('refresh failed: ' + (j.error?.message || r.status), { status: 502 });
  const expires_at = new Date(Date.now() + (j.expires_in || 5184000) * 1000).toISOString();
  await db.from('secrets_threads').update({ token: j.access_token, expires_at }).eq('id', 1);
  return new Response(JSON.stringify({ ok: true, expires_at }), { headers: { 'Content-Type': 'application/json' } });
});
