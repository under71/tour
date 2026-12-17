-- 005: 여행일기 "읽기+쓰기 모두 가족 4명 구글 로그인 전용" 기준.
--
-- 기준
--   * 읽기(entries select, trip-photos 사진 select): authenticated + public.is_family() 만. anon(비로그인)은 읽기 불가.
--   * 쓰기 정책은 004 그대로(가족 로그인만). 이 파일은 읽기 정책과 사진 버킷 공개 여부만 바꾼다.
--   * 허용목록(family 표)과 seed는 이 저장소에 없다(004와 같음).
--
-- 적용 순서(이 파일은 아직 DB에 적용하지 않았다)
--   1) 004_family_write_auth.sql 적용.
--   2) family seed(가족 이메일·이름)를 대시보드 SQL Editor에서 비공개 파일로 실행.
--   3) 가족 계정으로 구글 로그인 → 글쓰기 화면이 열리는지(is_family = true) 확인.
--      Authentication → URL Configuration의 Redirect URLs에 https://tour.lupa.kr/spain/ 도 등록한다
--      (여행일기 피드의 로그인 버튼이 /spain/ 으로 돌아온다).
--   4) Edge Function crosspost-feed 배포 + 비밀값 CROSSPOST_SECRET 설정(자동게시 쪽이 x-cron-secret 헤더로 부른다).
--      post-to-threads도 서명 URL 버전으로 다시 배포한다.
--   5) 그 다음 이 파일을 SQL Editor에서 실행한다.
--
-- 주의
--   * 이 파일 적용 후 trip-photos 버킷은 private이다. 공개 URL(/storage/v1/object/public/...)은 동작하지 않는다.
--     사이트(서명 URL 1시간), 스레드 게시(post-to-threads, service role 서명 URL), 자동게시(crosspost-feed, service role
--     서명 URL 24시간) 모두 서명 URL을 쓴다. 이미 외부(스레드·블로그)에 붙여 넣은 공개 사진 주소는 더 이상 열리지 않는다.
--   * drop policy if exists / on conflict 로 다시 실행해도 안전하다.

-- ── entries 읽기: 가족 로그인만 ───────────────────────────────────
alter table public.entries enable row level security;
revoke select on public.entries from anon;
grant select on public.entries to authenticated;

drop policy if exists entries_read on public.entries;
create policy entries_read on public.entries for select to authenticated
  using (public.is_family());

-- ── storage: trip-photos 비공개 전환 + 읽기는 가족 로그인만 ──────────
insert into storage.buckets (id, name, public) values ('trip-photos', 'trip-photos', false)
  on conflict (id) do update set public = false;

drop policy if exists trip_photos_read on storage.objects;
create policy trip_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'trip-photos' and public.is_family());

-- ── service_role 테이블 권한 (대시보드에서 이미 실행함, 기록용) ─────────
-- 이유: crosspost-feed / post-to-threads Edge Function은 service role 키로 entries·family·secrets_threads를
--       조회·갱신한다. service role은 RLS를 우회하지만 테이블 GRANT는 따로 필요하다. 권한이 없으면
--       "permission denied for table ..." 오류로 함수가 실패한다.
-- grant는 이미 부여된 권한이면 아무 변화가 없으므로 다시 실행해도 안전하다.
grant select, insert, update, delete on public.entries to service_role;
grant select on public.family to service_role;
grant select, insert, update, delete on public.secrets_threads to service_role;
