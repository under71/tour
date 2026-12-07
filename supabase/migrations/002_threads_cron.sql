-- 매주 월요일 03:00 UTC에 스레드 토큰 갱신 함수를 부른다.
-- 실행 전 Vault에 두 값을 넣는다(Dashboard → Project Settings → Vault):
--   project_url  = https://<프로젝트>.supabase.co
--   cron_secret  = refresh-threads-token 함수의 CRON_SECRET과 같은 값
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('refresh-threads-token') where exists (select 1 from cron.job where jobname = 'refresh-threads-token');
select cron.schedule('refresh-threads-token', '0 3 * * 1', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/refresh-threads-token',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  );
$$);
