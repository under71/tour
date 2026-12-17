// Supabase 연결. 브라우저에는 anon 키만 있다.
// 읽기(여행일기 목록·사진)는 누구나, 쓰기(작성·수정·사진·스레드)는 구글 로그인한 허용 가족만 된다(DB RLS가 최종 방어선).
// 가족 여부는 서버 RPC public.is_family()가 판정한다(허용 목록은 공개 코드에 없다). 판정 실패는 글쓰기 차단(fail-closed).
// 지우기는 사이트에서 하지 않는다(대표님이 Supabase 대시보드에서 직접 지운다).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { lowerEmail, assertCanWrite, authorEmailFor, isMine, writeAuthState } from './authcore.js?v=20261217g3';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT');
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const BUCKET = 'trip-photos';

// 로그인 도입 전(레거시) 글을 "내 글"로 알아보기 위한 이 브라우저 식별자. 신원 확인이 아니다.
function deviceId() {
  let id = localStorage.getItem('tj_device');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('tj_device', id); }
  return id;
}
export function savedName() { return localStorage.getItem('tj_name') || ''; }
export function saveName(name) { localStorage.setItem('tj_name', name); }
export function myId() { return deviceId(); }

// 실제 Supabase 세션 사용자 { email(소문자), name } 또는 null(비로그인). throw 하지 않는다.
export async function currentUser() {
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    const email = lowerEmail(data?.session?.user?.email);
    return email ? { email, name: savedName() } : null;
  } catch { return null; }
}

// 서버 판정: true(가족) | false(가족 아님) | null(판정 불가: 오류·미적용·boolean 아님 → fail-closed). throw 하지 않는다.
export async function isFamily() {
  if (!sb) return null;
  try {
    const { data, error } = await sb.rpc('is_family');
    if (error) return null;
    return typeof data === 'boolean' ? data : null;
  } catch { return null; }
}

// { user, state }: 비로그인이면 RPC 없이 login-required. 로그인 상태면 매번 서버 판정을 받는다.
export async function currentAccess() {
  const user = await currentUser();
  if (!user) return { user: null, state: 'login-required', isFamily: null };
  const fam = await isFamily();
  return { user, state: writeAuthState(user, fam), isFamily: fam };
}
// 'login-required' | 'forbidden' | 'allowed' | 'checking'(판정 불가)
export async function authState() { return (await currentAccess()).state; }

export async function signInWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + '/write.html', queryParams: { prompt: 'select_account' } }
  });
  if (error) throw new Error('구글 로그인을 시작하지 못했습니다: ' + error.message);
}
export async function signOut() { try { await sb?.auth.signOut(); } catch { /* 이미 로그아웃 */ } }
export function onAuthChange(cb) {
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((event, session) => { setTimeout(() => cb(event, session), 0); });
  return () => data?.subscription?.unsubscribe();
}

// 쓰기 가드: 매번 서버 판정을 받아, 허용된 로그인 이메일(소문자)을 돌려주거나 오류를 던진다.
async function writerEmail() {
  const user = await currentUser();
  return assertCanWrite(user, user ? await isFamily() : null);
}

export async function uploadPhoto(entryId, n, blob) {
  await writerEmail();
  const path = `${entryId}/${n}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw new Error('사진을 올리지 못했습니다: ' + error.message);
  return path;
}

// 새 글은 로그인 이메일로 insert. 수정은 원래 author_email(레거시 기기 식별자 글 포함)을 그대로 두고 update.
export async function saveEntry(entry, name) {
  const email = await writerEmail();
  const { mode, author_email } = authorEmailFor(entry, email);
  const row = { ...entry, author_email, author_name: name || entry.author_name, updated_at: new Date().toISOString() };
  const { error } = mode === 'update'
    ? await sb.from('entries').update(row).eq('id', entry.id)
    : await sb.from('entries').insert(row);
  if (error) throw new Error('글을 저장하지 못했습니다: ' + error.message);
}

// 공개 읽기: 로그인 없이 동작한다.
export async function listEntries() {
  if (!sb) return [];
  const { data, error } = await sb.from('entries').select('*').order('day').order('created_at');
  if (error) throw error;
  return data || [];
}

// 내 글: 로그인 이메일 글 + 이 브라우저에서 쓴 레거시 글
export async function listMine() {
  const user = await currentUser();
  const id = deviceId();
  return (await listEntries()).filter(e => isMine(e, user?.email, id));
}

export function photoUrl(path) {
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function requestThreads(id, action = 'post') {
  await writerEmail();
  const { data, error } = await sb.functions.invoke('post-to-threads', { body: { id, action } });
  if (error) throw new Error(error.message);
  return data;
}
