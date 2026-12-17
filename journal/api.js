// Supabase 연결. 브라우저에는 anon 키만 있고, 이 주소를 아는 사람은 누구나 쓰고 올릴 수 있다.
// 지우기는 DB 쪽에서 막혀 있다(대표님이 Supabase 대시보드에서 직접 지운다).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT');
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const BUCKET = 'trip-photos';

// 로그인이 없어 "내가 올린 글"은 이 브라우저만 기억하는 식별자로 가린다(신원 확인이 아니다).
function deviceId() {
  let id = localStorage.getItem('tj_device');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('tj_device', id); }
  return id;
}
export function savedName() { return localStorage.getItem('tj_name') || ''; }
export function saveName(name) { localStorage.setItem('tj_name', name); }
export function myId() { return deviceId(); }
// feed.js가 "내 글" 판단에 쓴다. 로그인이 없으므로 이 브라우저 식별자와 저장된 이름을 돌려준다.
export async function currentUser() { return { email: deviceId(), name: savedName() }; }

export async function uploadPhoto(entryId, n, blob) {
  const path = `${entryId}/${n}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw new Error('사진을 올리지 못했습니다: ' + error.message);
  return path;
}

export async function saveEntry(entry, name) {
  const row = { ...entry, author_email: deviceId(), author_name: name, updated_at: new Date().toISOString() };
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
