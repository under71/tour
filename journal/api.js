// Supabase 연결. 브라우저에는 anon 키만 있고, 권한은 DB 정책이 지킨다.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { removeEntry } from './remove.js';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT');
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const BUCKET = 'trip-photos';
let me = null;

export async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error('로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.');
  me = null;
  return currentUser();
}
export async function signOut() { me = null; await sb.auth.signOut(); }

export async function currentUser() {
  if (!sb) return null;
  if (me) return me;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const email = session.user.email;
  const { data } = await sb.from('family').select('name').eq('email', email).maybeSingle();
  me = { email, name: data?.name || null }; // name이 없으면 가족 명단에 없는 계정
  return me;
}

export async function uploadPhoto(entryId, n, blob) {
  const path = `${entryId}/${n}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw new Error('사진을 올리지 못했습니다: ' + error.message);
  return path;
}

export async function saveEntry(entry) {
  const u = await currentUser();
  const row = { ...entry, author_email: u.email, author_name: u.name, updated_at: new Date().toISOString() };
  const { error } = await sb.from('entries').upsert(row);
  if (error) throw new Error('글을 저장하지 못했습니다: ' + error.message);
}

export async function listEntries() {
  if (!sb) return [];
  const { data, error } = await sb.from('entries').select('*').order('day').order('created_at');
  if (error) throw error;
  return data;
}

export function photoUrl(path) {
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function requestThreads(id, action = 'post') {
  const { data, error } = await sb.functions.invoke('post-to-threads', { body: { id, action } });
  if (error) throw new Error(error.message);
  return data;
}

export function deleteEntry(entry, alsoThreads) {
  return removeEntry(entry, alsoThreads, {
    threads: id => requestThreads(id, 'delete'),
    deleteRow: async id => { const { error } = await sb.from('entries').delete().eq('id', id); if (error) throw new Error('지우지 못했습니다: ' + error.message); },
    removePhotos: paths => sb.storage.from(BUCKET).remove(paths)
  });
}
