-- 여행일기: 가족 명단, 일기, 스레드 토큰, 사진 버킷과 권한
create table if not exists public.family (
  email text primary key,
  name  text not null
);

create table if not exists public.entries (
  id               uuid primary key,              -- 브라우저가 미리 만든다(재시도 중복 방지)
  author_email     text not null,
  author_name      text not null,
  day              int  not null check (day between 1 and 9),
  place            text,
  title            text not null default '',
  body             text not null default '',
  photos           text[] not null default '{}',  -- trip-photos 경로, 순서 유지
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  threads_status   text not null default 'off' check (threads_status in ('off','pending','posted','failed')),
  threads_url      text,
  threads_media_id text,
  threads_error    text
);
create index if not exists entries_day_idx on public.entries (day, created_at);

create table if not exists public.secrets_threads (
  id         int primary key default 1 check (id = 1),
  user_id    text not null,
  token      text not null,
  expires_at timestamptz
);

create or replace function public.is_family() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.family where lower(email) = lower(auth.jwt() ->> 'email')); -- 대소문자 무시
$$;

-- 사진 경로 '<글 id>/<n>.jpg'의 첫 폴더가 내 글이거나, 아직 저장 전인 새 글이면 true
create or replace function public.owns_photo_folder(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.entries where id::text = (storage.foldername(path))[1])
      then exists (select 1 from public.entries where id::text = (storage.foldername(path))[1]
                   and lower(author_email) = lower(auth.jwt() ->> 'email'))
    else true
  end;
$$;

alter table public.family          enable row level security;
alter table public.entries         enable row level security;
alter table public.secrets_threads enable row level security; -- 정책 없음: service role만 접근

drop policy if exists family_self on public.family;
create policy family_self on public.family for select using (lower(email) = lower(auth.jwt() ->> 'email'));

drop policy if exists entries_read on public.entries;
create policy entries_read on public.entries for select using (true);
drop policy if exists entries_insert on public.entries;
create policy entries_insert on public.entries for insert
  with check (public.is_family() and author_email = auth.jwt() ->> 'email');
drop policy if exists entries_update on public.entries;
create policy entries_update on public.entries for update
  using (public.is_family() and author_email = auth.jwt() ->> 'email')
  with check (author_email = auth.jwt() ->> 'email');
drop policy if exists entries_delete on public.entries;
create policy entries_delete on public.entries for delete
  using (public.is_family() and author_email = auth.jwt() ->> 'email');

-- 사진 버킷: 누구나 읽기(스레드가 URL로 가져감), 가족만 올리기·지우기
insert into storage.buckets (id, name, public) values ('trip-photos', 'trip-photos', true)
  on conflict (id) do update set public = true;
drop policy if exists trip_photos_read on storage.objects;
create policy trip_photos_read on storage.objects for select using (bucket_id = 'trip-photos');
drop policy if exists trip_photos_write on storage.objects;
create policy trip_photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and public.is_family() and public.owns_photo_folder(name));
drop policy if exists trip_photos_update on storage.objects;
create policy trip_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-photos' and public.is_family() and public.owns_photo_folder(name))
  with check (bucket_id = 'trip-photos' and public.is_family() and public.owns_photo_folder(name));
drop policy if exists trip_photos_delete on storage.objects;
create policy trip_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and public.is_family() and public.owns_photo_folder(name));
