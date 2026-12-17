-- 004: 여행일기 "열람은 공개, 글쓰기만 구글 로그인 + 가족 4명" 기준.
--
-- 기준
--   * 읽기(entries select, trip-photos 사진 select): 누구나(anon 포함). 로그인 불필요.
--   * 쓰기(entries insert/update/delete, trip-photos insert/update/delete): authenticated + family 허용목록.
--   * 허용목록은 family 표에만 있다. 공개 저장소·프론트 코드에는 두지 않는다.
--     family 표는 anon/authenticated 모두 직접 조회 불가(select 정책 없음 + revoke all).
--     프론트는 security definer RPC public.is_family() 의 boolean 결과만 받는다(로그인 사용자만 호출 가능).
--
-- 적용 순서(이 파일은 아직 DB에 적용하지 않았다)
--   1) Supabase Authentication → Providers → Google 활성화(Client ID/Secret), Site URL / Redirect URLs에
--      https://tour.lupa.kr/write.html 등록.
--   2) SQL Editor에서 이 파일을 실행한다. 저장소 밖 비공개 적용 파일(이 파일 전체 + family seed insert)이 있으면
--      그 파일 하나를 실행하면 된다. 003의 "누구나 쓰기" 정책을 이 파일이 대체한다.
--   3) family seed(가족 이메일·이름 insert)는 이 저장소에 없다. 대시보드 SQL Editor에서 비공개 파일로만 실행한다.
--      형식: public.family 표에 (email, name) 행을 넣고 이미 있는 email은 건너뛴다(on conflict do nothing).
--   4) 이 파일은 drop policy if exists / create or replace 로 다시 실행해도 안전하다.
--
-- 주의
--   * 미적용 상태에서 새 클라이언트(캐시버스터 g3 이후)는 is_family RPC가 가족 판정을 주지 못하므로
--     글쓰기 폼을 열지 않는다(fail-closed).
--   * 그러나 DB의 003 "누구나 쓰기" 정책은 이 파일을 적용하기 전까지 그대로 남아 있다(anon 키로 직접 쓰기 가능).

-- ── 이메일 정규화 ─────────────────────────────────────────────────
-- 비교용 정규화: trim + 소문자, gmail.com/googlemail.com이면 로컬파트의 점을 없애고 도메인을 gmail.com으로 통일.
-- Gmail은 점 유무가 같은 메일함인데 구글 로그인 JWT email은 점 포함 형태로 온다.
-- 같은 규칙이 프론트 journal/authcore.js의 normalizeEmail에도 있다(바꾸면 두 곳 모두).
create or replace function public.norm_email(e text) returns text
language sql immutable set search_path = pg_catalog as $$
  select case
    when split_part(lower(trim(coalesce(e, ''))), '@', 2) in ('gmail.com', 'googlemail.com')
         and array_length(string_to_array(lower(trim(coalesce(e, ''))), '@'), 1) = 2
      then replace(split_part(lower(trim(coalesce(e, ''))), '@', 1), '.', '') || '@gmail.com'
    else lower(trim(coalesce(e, '')))
  end;
$$;
grant execute on function public.norm_email(text) to anon, authenticated;

-- ── family 판정 헬퍼 ───────────────────────────────────────────────
-- security definer + search_path 고정: family 표를 직접 조회할 수 없는 호출자도 boolean 결과만 얻는다.
-- (entries/storage 정책 안에서 family 표 RLS를 다시 타지 않게 하는 재귀 방지 역할도 한다.)
create or replace function public.is_family() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family
    where public.norm_email(email) = public.norm_email(auth.jwt() ->> 'email')
  );
$$;
revoke all on function public.is_family() from public;
revoke all on function public.is_family() from anon;
grant execute on function public.is_family() to authenticated;

-- 로그인 사용자의 이메일(norm_email 정규화). 비로그인이면 ''.
create or replace function public.jwt_email() returns text
language sql stable set search_path = public as $$
  select public.norm_email(auth.jwt() ->> 'email');
$$;
grant execute on function public.jwt_email() to anon, authenticated;

-- 레거시 글 판정: author_email이 family 허용 이메일이 아닌 글
-- (= 로그인 도입 전 브라우저 식별자(deviceId, UUID)가 author_email에 들어간 글).
-- RLS 정책(authenticated 대상)에서만 쓴다. anon이 임의 문자열로 명단을 탐색하지 못하게 anon/public 실행권을 뺀다.
create or replace function public.is_legacy_author(author text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.family where public.norm_email(email) = public.norm_email(author)
  );
$$;
revoke all on function public.is_legacy_author(text) from public;
revoke all on function public.is_legacy_author(text) from anon;
grant execute on function public.is_legacy_author(text) to authenticated;

-- ── family 표(명단 비공개) ─────────────────────────────────────────
-- 001 스키마: family(email text primary key, name text not null).
-- RLS는 켜 두고 select 정책은 두지 않는다(001의 family_self 제거). 표 권한도 anon/authenticated 모두 회수.
-- 명단 조회·수정은 대시보드(postgres/service_role)에서만 한다. seed는 위 적용 순서 3) 참고.
alter table public.family enable row level security;
drop policy if exists family_self on public.family;
revoke all on table public.family from anon, authenticated;

-- ── entries ───────────────────────────────────────────────────────
alter table public.entries enable row level security;
grant select on public.entries to anon, authenticated;
grant insert, update, delete on public.entries to authenticated;
revoke insert, update, delete on public.entries from anon;

-- 읽기: 누구나(001과 같음). 열람은 로그인과 무관하다.
drop policy if exists entries_read on public.entries;
create policy entries_read on public.entries for select to anon, authenticated
  using (true);

-- 새 글: 가족 로그인 + 작성자 = 로그인 이메일(norm_email 비교)
drop policy if exists entries_insert on public.entries;
create policy entries_insert on public.entries for insert to authenticated
  with check (public.is_family() and public.norm_email(author_email) = public.jwt_email());

-- 고치기/지우기 대상: 가족 로그인 + (본인 글 OR 레거시 글)
-- 레거시 글 판단: 로그인 도입 전 글은 author_email이 브라우저 식별자라 원래 작성자를 증명할 수 없다.
--   가족 4명만 쓰던 시기의 글이므로, 허용된 가족 로그인 사용자라면 누구나 레거시 글을 수정/삭제할 수 있게 한다.
--   다른 가족의 로그인 글(author_email이 허용 이메일)은 본인만 수정/삭제할 수 있다.
-- WITH CHECK: 수정 후 행도 같은 조건을 만족하면 된다. author_email을 편집자 이메일로 바꾸도록 강제하지 않으므로
--   레거시 글의 원래 author_email(기기 식별자)을 그대로 보존할 수 있다(프론트도 수정 시 원본을 보존한다).
--   단, 레거시 글을 다른 가족의 이메일로 바꾸는 것은 막힌다(그 경우 본인 글도 레거시 글도 아니게 되므로).
drop policy if exists entries_update on public.entries;
create policy entries_update on public.entries for update to authenticated
  using (public.is_family()
         and (public.norm_email(author_email) = public.jwt_email() or public.is_legacy_author(author_email)))
  with check (public.is_family()
         and (public.norm_email(author_email) = public.jwt_email() or public.is_legacy_author(author_email)));

-- 지우기: 정책은 같은 기준으로 두지만, 사이트 화면에는 지우기 버튼이 없다(대시보드에서 직접 지운다).
drop policy if exists entries_delete on public.entries;
create policy entries_delete on public.entries for delete to authenticated
  using (public.is_family()
         and (public.norm_email(author_email) = public.jwt_email() or public.is_legacy_author(author_email)));

-- ── storage: trip-photos ─────────────────────────────────────────
-- 버킷은 public 유지(피드와 스레드가 공개 URL로 사진을 읽는다).
insert into storage.buckets (id, name, public) values ('trip-photos', 'trip-photos', true)
  on conflict (id) do update set public = true;

drop policy if exists trip_photos_read on storage.objects;
create policy trip_photos_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'trip-photos');

-- 올리기/덮어쓰기/지우기: 가족 로그인만. (001의 owns_photo_folder 조건은 쓰지 않는다:
--   레거시 글 사진 폴더나 업로드 재시도 덮어쓰기를 막지 않기 위해. 경로는 '<UUID 글 id>/<n>.jpg'.)
drop policy if exists trip_photos_write on storage.objects;
create policy trip_photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and public.is_family());

drop policy if exists trip_photos_update on storage.objects;
create policy trip_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-photos' and public.is_family())
  with check (bucket_id = 'trip-photos' and public.is_family());

drop policy if exists trip_photos_delete on storage.objects;
create policy trip_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and public.is_family());
