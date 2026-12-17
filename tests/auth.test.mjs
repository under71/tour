import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALLOWED_EMAILS, isAllowedEmail, writeAuthState, assertCanWrite, authorEmailFor,
  isLegacyEntry, isMine, canPostThreads, canRetryThreads, AUTH_TEXT, normalizeEmail
} from '../journal/authcore.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const FAM = '[REDACTED]';
const LEGACY = '3f2a9c1e-0000-4000-8000-123456789abc';

test('allowed list has exactly the 4 family emails', () => {
  assert.deepEqual([...ALLOWED_EMAILS].sort(), ['[REDACTED]', '[REDACTED]', '[REDACTED]', '[REDACTED]']);
});
test('isAllowedEmail normalizes case and whitespace', () => {
  for (const e of ALLOWED_EMAILS) assert.ok(isAllowedEmail(e), e);
  assert.ok(isAllowedEmail('  [REDACTED] '));
  assert.ok(isAllowedEmail('[REDACTED]'));
  assert.ok(isAllowedEmail('\[REDACTED]\n'));
});
test('isAllowedEmail rejects others and is null-safe', () => {
  for (const v of ['someone@gmail.com', '[REDACTED]', '[REDACTED]', '', '   ', null, undefined, 0, {}, LEGACY])
    assert.equal(isAllowedEmail(v), false, String(v));
});
test('writeAuthState: login-required / forbidden / allowed', () => {
  assert.equal(writeAuthState(null), 'login-required');
  assert.equal(writeAuthState(undefined), 'login-required');
  assert.equal(writeAuthState({}), 'login-required');
  assert.equal(writeAuthState({ email: '  ' }), 'login-required');
  assert.equal(writeAuthState({ email: 'stranger@gmail.com' }), 'forbidden');
  assert.equal(writeAuthState({ email: ' [REDACTED] ' }), 'allowed');
});
test('assertCanWrite blocks anonymous and non-family writers', () => {
  assert.throws(() => assertCanWrite(null), e => e.reason === 'login-required' && /로그인/.test(e.message));
  assert.throws(() => assertCanWrite({ email: 'stranger@gmail.com' }), e => e.reason === 'forbidden');
  assert.equal(assertCanWrite({ email: '[REDACTED]' }), '[REDACTED]');
});
test('gate texts say writing is family-only and reading is open', () => {
  for (const k of ['login-required', 'forbidden']) {
    assert.ok(AUTH_TEXT[k].includes('가족 4명'), k);
    assert.ok(AUTH_TEXT[k].includes('누구나'), k);
  }
});
test('authorEmailFor: new entry uses lowercase login email, edit keeps original', () => {
  assert.deepEqual(authorEmailFor({ id: 'n' }, ' [REDACTED]'), { mode: 'insert', author_email: FAM });
  assert.deepEqual(authorEmailFor({ id: 'o', author_email: LEGACY }, FAM), { mode: 'update', author_email: LEGACY });
  assert.deepEqual(authorEmailFor({ id: 'o', author_email: '[REDACTED]' }, FAM), { mode: 'update', author_email: '[REDACTED]' });
});
test('legacy entry = author_email not in allowed list', () => {
  assert.ok(isLegacyEntry({ author_email: LEGACY }));
  assert.ok(!isLegacyEntry({ author_email: FAM }));
  assert.ok(!isLegacyEntry({ author_email: '' }));
});
test('isMine: login email entries plus this browser legacy entries', () => {
  assert.ok(isMine({ author_email: FAM }, '[REDACTED]', 'dev'));
  assert.ok(isMine({ author_email: LEGACY }, null, LEGACY));
  assert.ok(!isMine({ author_email: LEGACY }, FAM, 'other-device'));
  assert.ok(!isMine({ author_email: '[REDACTED]' }, FAM, 'dev'));
  assert.ok(!isMine({ author_email: '' }, FAM, ''));
});
test('threads retry only for own logged-in entry', () => {
  const failed = { author_email: FAM, threads_status: 'failed' };
  assert.ok(canRetryThreads(failed, { email: '[REDACTED]' }));
  assert.ok(!canRetryThreads(failed, null), 'anonymous viewer');
  assert.ok(!canRetryThreads(failed, { email: '[REDACTED]' }), 'other family');
  assert.ok(!canRetryThreads({ ...failed, threads_status: 'posted' }, { email: FAM }));
  assert.ok(!canRetryThreads({ author_email: LEGACY, threads_status: 'failed' }, { email: FAM }), 'legacy entry');
  assert.ok(!canPostThreads({ author_email: 'stranger@gmail.com' }, { email: 'stranger@gmail.com' }), 'non-family');
});

test('write.html hides the form until the Google login gate resolves', () => {
  const h = read('write.html');
  assert.match(h, /<div id="app" hidden>/);
  assert.match(h, /id="gate" hidden data-auth-gate="google"/);
  assert.ok(h.includes('구글 계정으로 로그인'));
  assert.ok(h.includes('id="logout"') && h.includes('id="whoami"'));
  assert.match(h, /journal\/write\.js\?v=20261217g2/);
});
test('write.js starts with the gate and uses Google OAuth via api', () => {
  const w = read('journal/write.js');
  assert.ok(w.includes("showGate('checking')"));
  assert.ok(w.includes('api.signOut()') && w.includes('api.signInWithGoogle()'));
  const a = read('journal/api.js');
  assert.ok(a.includes("provider: 'google'") && a.includes("location.origin + '/write.html'") && a.includes("prompt: 'select_account'"));
  // 공개 읽기에는 로그인 가드가 없다
  const list = a.slice(a.indexOf('export async function listEntries'), a.indexOf('export async function listMine'));
  assert.ok(!list.includes('writerEmail') && !list.includes('currentUser'));
  for (const fn of ['uploadPhoto', 'saveEntry', 'requestThreads']) {
    const body = a.slice(a.indexOf(`export async function ${fn}`));
    assert.ok(body.slice(0, body.indexOf('\n}')).includes('writerEmail()'), fn);
  }
});
test('migration 004 keeps reads public and gates writes on family', () => {
  const s = read('supabase/migrations/004_family_write_auth.sql');
  assert.match(s, /create policy entries_read on public\.entries for select to anon, authenticated\s+using \(true\)/);
  assert.match(s, /create policy trip_photos_read on storage\.objects for select to anon, authenticated/);
  for (const p of ['entries_insert', 'entries_update', 'entries_delete', 'trip_photos_write', 'trip_photos_update', 'trip_photos_delete'])
    assert.match(s, new RegExp(`create policy ${p} [^;]*to authenticated[^;]*public\\.is_family\\(\\)`), p);
  for (const e of ALLOWED_EMAILS) assert.ok(s.includes(`'${e}'`), e);
  assert.ok(s.includes('on conflict (email) do nothing'));
});

test('normalizeEmail: gmail dots ignored, googlemail unified, other domains keep dots', () => {
  assert.equal(normalizeEmail(' [REDACTED] '), '[REDACTED]');
  assert.equal(normalizeEmail('[REDACTED]'), '[REDACTED]');
  assert.equal(normalizeEmail('[REDACTED]'), '[REDACTED]');
  assert.equal(normalizeEmail(null), '');
});
test('Google account with dots ([REDACTED]) is allowed', () => {
  assert.ok(isAllowedEmail('[REDACTED]'));
  assert.equal(writeAuthState({ email: '[REDACTED]' }), 'allowed');
  assert.equal(assertCanWrite({ email: '[REDACTED]' }), '[REDACTED]');
});
test('dot variants with uppercase/whitespace are allowed', () => {
  for (const e of ['  [REDACTED] ', '\[REDACTED]\n', '[REDACTED]', ' [REDACTED]'])
    assert.ok(isAllowedEmail(e), e);
});
test('googlemail.com variants are allowed', () => {
  for (const e of ['[REDACTED]', '[REDACTED]', ' [REDACTED] '])
    assert.ok(isAllowedEmail(e), e);
});
test('non-allowed gmail stays blocked even with dot variants', () => {
  for (const e of ['@', '@', '[REDACTED]', '[REDACTED]',
                   '[REDACTED]', '[REDACTED]', '[REDACTED]', '[REDACTED]@evil.com'])
    assert.equal(isAllowedEmail(e), false, e);
  assert.equal(writeAuthState({ email: '@' }), 'forbidden');
});
test('own-entry and legacy checks use normalized comparison', () => {
  const dotted = { author_email: '[REDACTED]', threads_status: 'failed' };
  assert.ok(isMine(dotted, FAM, 'dev'));
  assert.ok(isMine({ author_email: FAM }, ' [REDACTED]', 'dev'));
  assert.ok(!isMine(dotted, '[REDACTED]', 'dev'));
  assert.ok(!isLegacyEntry(dotted));
  assert.ok(!isLegacyEntry({ author_email: '[REDACTED]' }));
  assert.ok(canRetryThreads(dotted, { email: FAM }));
  assert.ok(canRetryThreads({ ...dotted, author_email: FAM }, { email: '[REDACTED]' }));
  assert.ok(!canRetryThreads(dotted, { email: '[REDACTED]' }));
});
test('migration 004 compares emails via immutable norm_email', () => {
  const s = read('supabase/migrations/004_family_write_auth.sql');
  assert.match(s, /create or replace function public\.norm_email\(e text\) returns text\s+language sql immutable set search_path = pg_catalog/);
  assert.ok(s.includes("in ('gmail.com', 'googlemail.com')") && s.includes("|| '@gmail.com'"));
  const fn = n => s.slice(s.indexOf(`function public.${n}(`), s.indexOf('$$;', s.indexOf(`function public.${n}(`)));
  assert.ok(fn('is_family').includes("public.norm_email(email) = public.norm_email(auth.jwt() ->> 'email')"));
  assert.ok(fn('is_legacy_author').includes('public.norm_email(email) = public.norm_email(author)'));
  assert.ok(fn('jwt_email').includes('public.norm_email('));
  assert.match(s, /create policy family_self [^;]*public\.norm_email\(email\) = public\.jwt_email\(\)/);
  for (const p of ['entries_insert', 'entries_update', 'entries_delete'])
    assert.match(s, new RegExp(`create policy ${p} [^;]*public\\.norm_email\\(author_email\\) = public\\.jwt_email\\(\\)`), p);
  assert.ok(!/lower\(trim\((email|author_email|author)\)\)/.test(s), 'no raw lower(trim()) comparisons left');
});
