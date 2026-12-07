-- 가족 로그인 없이 이 주소를 아는 사람이면 누구나 글을 쓰고 사진을 올릴 수 있게 연다.
-- 지우기는 사이트에서 막는다(실수로 지워지는 것 방지). 지울 일이 있으면 Supabase 대시보드
-- (Table Editor의 entries 표, Storage의 trip-photos 버킷)에서 대표님이 직접 지운다.

-- 쓰기(올리기): 누구나
drop policy if exists entries_insert on public.entries;
create policy entries_insert on public.entries for insert
  with check (true);

-- 고치기(오탈자 수정 등): 누구나 — 지우기와는 다른 요청이라 열어 둔다
drop policy if exists entries_update on public.entries;
create policy entries_update on public.entries for update
  using (true) with check (true);

-- 지우기: 정책을 두지 않는다 = 사이트(anon 키)로는 아무도 지울 수 없다.
drop policy if exists entries_delete on public.entries;

-- 사진 올리기: 누구나
drop policy if exists trip_photos_write on storage.objects;
create policy trip_photos_write on storage.objects for insert
  with check (bucket_id = 'trip-photos');

-- 사진 다시 올리기(업로드 재시도 중 같은 파일 자리 덮어쓰기): 누구나
drop policy if exists trip_photos_update on storage.objects;
create policy trip_photos_update on storage.objects for update
  using (bucket_id = 'trip-photos') with check (bucket_id = 'trip-photos');

-- 사진 지우기: 정책을 두지 않는다 = 사이트로는 지울 수 없다. Storage 화면에서 직접 지운다.
drop policy if exists trip_photos_delete on storage.objects;
