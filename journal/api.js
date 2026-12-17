// Supabase 연결. 브라우저에는 anon 키만 있다.
// 여행일기 읽기(목록·사진)와 쓰기(작성·수정·사진·스레드) 모두 구글 로그인한 허용 가족만 된다(DB RLS·비공개 버킷이 최종 방어선).
// 가족 여부는 서버 RPC public.is_family()가 판정한다(허용 목록은 공개 코드에 없다). 판정 실패는 읽기·쓰기 차단(fail-closed).
// 사진 버킷은 비공개라 공개 URL이 없다. 화면은 서명 URL(signedPhotoUrls/photoUrl, 1시간)만 쓴다.
// 지우기는 사이트에서 하지 않는다(대표님이 Supabase 대시보드에서 직접 지운다).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=20261217g12';
import { lowerEmail, assertCanWrite, assertCanRead, authorEmailFor, isMine, writeAuthState, splitRedirect } from './authcore.js?v=20261217g12';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT');
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const BUCKET = 'trip-photos';
const SIGN_TTL = 3600; // 사진 서명 URL 만료(초)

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

// 로그인 후 돌아올 경로(기본 글쓰기 화면). 해시(#journal 등)는 redirectTo에 넣지 않고 이 탭에 기억했다가
// 돌아온 뒤 takeReturnHash()로 꺼낸다(implicit 흐름이 붙이는 #access_token과 겹치지 않게).
export async function signInWithGoogle(redirectPath = '/write.html') {
  const { path, hash } = splitRedirect(redirectPath);
  try { if (hash) sessionStorage.setItem('tj_return_hash', hash); else sessionStorage.removeItem('tj_return_hash'); } catch { /* 저장 불가 */ }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + path, queryParams: { prompt: 'select_account' } }
  });
  if (error) throw new Error('구글 로그인을 시작하지 못했습니다: ' + error.message);
}
export function takeReturnHash() {
  try { const h = sessionStorage.getItem('tj_return_hash') || ''; sessionStorage.removeItem('tj_return_hash'); return h; } catch { return ''; }
}
// 가족 사진 서버(photos.lupa.kr)용: 현재 세션 access_token 또는 ''(비로그인). 서버가 이 토큰으로 is_family를 다시 판정한다.
export async function accessToken() {
  if (!sb) return '';
  try { const { data } = await sb.auth.getSession(); return data?.session?.access_token || ''; } catch { return ''; }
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

// 읽기 게이트: 매번 서버 판정(currentAccess)을 받아, 허용 가족이 아니면 조회하지 않고 사유(reason)가 있는 오류를 던진다.
// (err.reason: login-required | forbidden | checking) RLS(005)가 최종 방어선이다.
export async function listEntries() {
  if (!sb) return [];
  assertCanRead((await currentAccess()).state);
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

// 사진 서명 URL: Map(path → url). 실패한 경로는 빠진다(호출부는 map.get(p) || '').
export async function signedPhotoUrls(paths) {
  const list = [...new Set((paths || []).filter(Boolean))];
  const map = new Map();
  if (!sb || !list.length) return map;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(list, SIGN_TTL);
  if (error) throw new Error('사진 주소를 받지 못했습니다: ' + error.message);
  (data || []).forEach(d => { if (d?.signedUrl && !d.error && d.path) map.set(d.path, d.signedUrl); });
  return map;
}
// 단건 서명 URL(비동기). 실패하면 오류를 던진다.
export async function photoUrl(path) {
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, SIGN_TTL);
  if (error || !data?.signedUrl) throw new Error('사진 주소를 받지 못했습니다' + (error ? ': ' + error.message : ''));
  return data.signedUrl;
}

export async function requestThreads(id, action = 'post') {
  await writerEmail();
  const { data, error } = await sb.functions.invoke('post-to-threads', { body: { id, action } });
  if (error) throw new Error(error.message);
  return data;
}
