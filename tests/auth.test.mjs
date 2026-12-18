import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as core from '../journal/authcore.js';
import {
  writeAuthState, assertCanWrite, authorEmailFor, isLegacyEntry, isMine,
  canPostThreads, canRetryThreads, AUTH_TEXT, normalizeEmail, sameEmail, lowerEmail,
  assertCanRead, splitRedirect
} from '../journal/authcore.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
// 가짜 이메일은 조립해서 만든다(저장소 전체 이메일 패턴 grep이 0이 되도록). 실제 가족 이메일은 어디에도 없다.
const AT = '@';
const EX = AT + 'example' + '.com';
const EXO = AT + 'example' + '.org';
const GM = AT + 'gmail' + '.com';
const GML = AT + 'googlemail' + '.com';
const FAM = 'alice' + EX;            // 서버가 가족으로 판정했다고 가정하는 사용자
const OTHER = 'bob' + EXO;
const LEGACY = '3f2a9c1e-0000-4000-8000-123456789abc';
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

test('authcore no longer ships an allow list', () => {
  for (const k of ['ALLOWED_EMAILS', 'isAllowedEmail', 'ALLOWED_NORM']) assert.equal(k in core, false, k);
  const src = read('journal/authcore.js');
  assert.ok(!/ALLOWED_EMAILS|isAllowedEmail|ALLOWED_NORM/.test(src));
  assert.ok(!EMAIL_RE.test(src), 'no email literal in authcore.js');
});

test('writeAuthState: login-required / allowed / forbidden / checking(fail-closed)', () => {
  for (const u of [null, undefined, {}, { email: '  ' }])
    for (const f of [true, false, null, undefined]) assert.equal(writeAuthState(u, f), 'login-required');
  assert.equal(writeAuthState({ email: FAM }, true), 'allowed');
  assert.equal(writeAuthState({ email: OTHER }, false), 'forbidden');
  for (const f of [null, undefined, 'true', 1, 0, {}, 'false'])
    assert.equal(writeAuthState({ email: FAM }, f), 'checking', String(f));
  assert.equal(writeAuthState({ email: FAM }), 'checking', 'no server verdict → closed');
});

test('assertCanWrite: only server-confirmed family writes', () => {
  assert.throws(() => assertCanWrite(null, true), e => e.reason === 'login-required' && /로그인/.test(e.message));
  assert.throws(() => assertCanWrite({ email: OTHER }, false), e => e.reason === 'forbidden');
  assert.throws(() => assertCanWrite({ email: FAM }, null), e => e.reason === 'checking' && /새로고침/.test(e.message));
  assert.throws(() => assertCanWrite({ email: FAM }), e => e.reason === 'checking');
  assert.equal(assertCanWrite({ email: ' Alice' + EX.toUpperCase() + ' ' }, true), FAM);
});

test('gate texts: journal read+write are family-only, no public-reading wording', () => {
  for (const k of ['login-required', 'forbidden']) {
    assert.ok(AUTH_TEXT[k].includes('가족 4명'), k);
    assert.ok(/보고 쓸|보기와 쓰기/.test(AUTH_TEXT[k]), k + ' mentions reading too');
  }
  for (const [k, v] of Object.entries(AUTH_TEXT)) {
    assert.ok(!/누구나|로그인 없이/.test(v), k + ': no open-reading text');
  }
  assert.ok(AUTH_TEXT.checking.includes('확인'));
  assert.ok(AUTH_TEXT.checking.includes('새로고침'));
  assert.equal(AUTH_TEXT.allowed, '');
  const src = read('journal/authcore.js');
  assert.ok(!src.includes('여행일기 보기는 로그인 없이 누구나'));
  assert.ok(!/열람[^\n]*누구나/.test(src));
});

test('assertCanRead: only allowed reads, others throw with reason', () => {
  assert.equal(assertCanRead('allowed'), true);
  for (const s of ['login-required', 'forbidden', 'checking'])
    assert.throws(() => assertCanRead(s), e => e.reason === s && e.message.length > 0, s);
  assert.throws(() => assertCanRead(undefined), e => e.reason === 'checking');
});

test('splitRedirect keeps hash out of OAuth redirectTo', () => {
  assert.deepEqual(splitRedirect('/spain/#journal'), { path: '/spain/', hash: '#journal' });
  assert.deepEqual(splitRedirect('/write.html'), { path: '/write.html', hash: '' });
  assert.deepEqual(splitRedirect(), { path: '/write.html', hash: '' });
  assert.deepEqual(splitRedirect('spain/'), { path: '/spain/', hash: '' });
});

test('authorEmailFor: new entry uses lowercase login email, edit keeps original', () => {
  assert.deepEqual(authorEmailFor({ id: 'n' }, ' ALICE' + EX), { mode: 'insert', author_email: FAM });
  assert.deepEqual(authorEmailFor({ id: 'o', author_email: LEGACY }, FAM), { mode: 'update', author_email: LEGACY });
  assert.deepEqual(authorEmailFor({ id: 'o', author_email: OTHER }, FAM), { mode: 'update', author_email: OTHER });
});

test('legacy entry = non-empty author_email that is not email-shaped (deviceId UUID)', () => {
  assert.ok(isLegacyEntry({ author_email: LEGACY }));
  assert.ok(isLegacyEntry({ author_email: 'device-xyz' }));
  assert.ok(!isLegacyEntry({ author_email: FAM }));
  assert.ok(!isLegacyEntry({ author_email: 'a.b.c' + GM }));
  assert.ok(!isLegacyEntry({ author_email: OTHER }));
  assert.ok(!isLegacyEntry({ author_email: '' }));
  assert.ok(!isLegacyEntry({}));
  assert.ok(!isLegacyEntry(null));
});

test('isMine: login email entries plus this browser legacy entries', () => {
  assert.ok(isMine({ author_email: FAM }, 'ALICE' + EX, 'dev'));
  assert.ok(isMine({ author_email: LEGACY }, null, LEGACY));
  assert.ok(!isMine({ author_email: LEGACY }, FAM, 'other-device'));
  assert.ok(!isMine({ author_email: OTHER }, FAM, 'dev'));
  assert.ok(!isMine({ author_email: '' }, FAM, ''));
});

test('threads post/retry need server verdict true + own entry', () => {
  const failed = { author_email: FAM, threads_status: 'failed' };
  assert.ok(canRetryThreads(failed, { email: FAM }, true));
  assert.ok(!canRetryThreads(failed, { email: FAM }, null), 'verdict unavailable → closed');
  assert.ok(!canRetryThreads(failed, { email: FAM }, undefined), 'no verdict passed → closed');
  assert.ok(!canRetryThreads(failed, { email: FAM }, false), 'server says not family');
  assert.ok(!canRetryThreads(failed, null, true), 'anonymous viewer');
  assert.ok(!canRetryThreads(failed, { email: OTHER }, true), 'other family member');
  assert.ok(!canRetryThreads({ ...failed, threads_status: 'posted' }, { email: FAM }, true));
  assert.ok(!canRetryThreads({ author_email: LEGACY, threads_status: 'failed' }, { email: FAM }, true), 'legacy entry');
  assert.ok(canPostThreads({ author_email: FAM }, { email: FAM }, true));
  assert.ok(!canPostThreads({ author_email: FAM }, { email: FAM }, null));
});

test('normalizeEmail: gmail dots ignored, googlemail unified, other domains keep dots', () => {
  assert.equal(normalizeEmail(' Pa.Ul.Kim' + GM + ' '), 'paulkim' + GM);
  assert.equal(normalizeEmail('paul.kim' + GML), 'paulkim' + GM);
  assert.equal(normalizeEmail('paul.kim' + EX), 'paul.kim' + EX);
  assert.equal(normalizeEmail(null), '');
  assert.equal(normalizeEmail('a' + AT + 'b' + AT + 'gmail.com'), 'a' + AT + 'b' + AT + 'gmail.com', 'two @ left as is');
  assert.equal(lowerEmail('  A.B' + GM), 'a.b' + GM, 'storage form keeps dots');
});

test('sameEmail: dot/googlemail variants match, different people do not', () => {
  assert.ok(sameEmail('pa.ul' + GM, 'PAUL' + GML));
  assert.ok(sameEmail(' paul' + GM + '\n', 'p.a.u.l' + GM));
  assert.ok(!sameEmail('paul' + GM, 'paul2' + GM));
  assert.ok(!sameEmail('pa.ul' + EX, 'paul' + EX), 'non-gmail dots matter');
  assert.ok(!sameEmail('', ''));
  const dotted = { author_email: 'p.aul' + GM, threads_status: 'failed' };
  assert.ok(isMine(dotted, 'paul' + GM, 'dev'));
  assert.ok(canRetryThreads(dotted, { email: 'PAUL' + GML }, true));
  assert.ok(!canRetryThreads(dotted, { email: 'paul2' + GM }, true));
});

// ── 화면·API 연결(소스 검사) ──
test('write.html hides the form until the Google login gate resolves', () => {
  const h = read('write.html');
  assert.match(h, /<div id="app" hidden>/);
  assert.match(h, /id="gate" hidden data-auth-gate="google"/);
  assert.ok(h.includes('구글 계정으로 로그인'));
  assert.ok(h.includes('id="logout"') && h.includes('id="whoami"'));
  assert.match(h, /journal\/write\.js\?v=20261217g26/);
  assert.ok(!/로그인 없이\)|보기는 누구나/.test(h), 'no open-reading wording');
});

test('api.js asks the server (is_family RPC) and fails closed', () => {
  const a = read('journal/api.js');
  assert.ok(a.includes("sb.rpc('is_family')"));
  const fam = a.slice(a.indexOf('export async function isFamily'), a.indexOf('export async function currentAccess'));
  assert.ok(fam.includes('if (error) return null'));
  assert.ok(fam.includes("typeof data === 'boolean' ? data : null"));
  assert.ok(fam.includes('catch { return null; }'));
  const acc = a.slice(a.indexOf('export async function currentAccess'), a.indexOf('export async function authState'));
  assert.ok(acc.indexOf("state: 'login-required'") < acc.indexOf('isFamily()'), 'no RPC when logged out');
  assert.ok(acc.includes('writeAuthState(user, fam)'));
  const guard = a.slice(a.indexOf('async function writerEmail'), a.indexOf('export async function uploadPhoto'));
  assert.ok(guard.includes('assertCanWrite(user') && guard.includes('await isFamily()'), 'every write re-checks server');
  // 읽기도 게이트: 서버 판정을 받아 허용 가족이 아니면 조회 전에 사유 있는 오류
  const list = a.slice(a.indexOf('export async function listEntries'), a.indexOf('// 내 글:'));
  assert.ok(list.includes('assertCanRead((await currentAccess()).state)'));
  assert.ok(list.indexOf('assertCanRead') < list.indexOf("sb.from('entries')"), 'gate before query');
  for (const fn of ['uploadPhoto', 'saveEntry', 'requestThreads']) {
    const body = a.slice(a.indexOf(`export async function ${fn}`));
    assert.ok(body.slice(0, body.indexOf('\n}')).includes('writerEmail()'), fn);
  }
  assert.ok(a.includes("export async function signInWithGoogle(redirectPath = '/write.html')"));
  assert.ok(a.includes("provider: 'google'") && a.includes('redirectTo: location.origin + path') && a.includes("prompt: 'select_account'"));
});

test('api.js uses signed photo URLs only (private bucket)', () => {
  const a = read('journal/api.js');
  assert.ok(!a.includes('getPublicUrl'), 'no public URL');
  assert.ok(a.includes('export async function signedPhotoUrls(paths)'));
  assert.ok(a.includes('createSignedUrls(list, SIGN_TTL)') && a.includes('const SIGN_TTL = 3600'));
  assert.ok(a.includes('export async function photoUrl(path)') && a.includes('createSignedUrl(path, SIGN_TTL)'));
  for (const p of ['journal', 'supabase/functions']) {
    for (const f of readdirSync(new URL('../' + p, import.meta.url), { recursive: true }).filter(f => /\.(js|ts)$/.test(f))) {
      const s = read(p + '/' + f);
      assert.ok(!s.includes('getPublicUrl') && !s.includes('/object/public/'), p + '/' + f);
    }
  }
});

test('write.js gates on currentAccess with race guard; only allowed shows the form', () => {
  const w = read('journal/write.js');
  assert.ok(w.includes("showGate('checking')"));
  assert.ok(w.includes('api.signOut()') && w.includes('api.signInWithGoogle()'));
  const r = w.slice(w.indexOf('async function refreshAuth'), w.indexOf('async function init'));
  assert.ok(r.includes('api.currentAccess()'));
  assert.ok(r.includes('const seq = ++authSeq') && r.includes('if (seq !== authSeq) return'));
  assert.ok(r.includes("state !== 'allowed'") && r.indexOf("state !== 'allowed'") < r.indexOf("$('app').hidden = false"),
    'non-allowed states return before the form is shown');
  assert.ok(!w.includes('writeAuthState('), 'no client-side allow decision');
  assert.ok(w.includes('canPostThreads(e, user, userFam)'));
  assert.ok(w.includes('AUTH_TEXT.forbidden') && w.includes('AUTH_TEXT[state]'));
  assert.ok(w.includes('entryFiles(e, api.photoUrl)'));
});

test('feed.js gates the journal on family login before listing', () => {
  const f = read('journal/feed.js');
  assert.ok(f.includes('canRetryThreads(e, userRef, famRef)'));
  assert.ok(f.includes("apiRef.signInWithGoogle('/spain/#journal')"));
  const ld = f.slice(f.indexOf('async function load()'));
  assert.ok(ld.includes('apiRef.currentAccess()'));
  assert.ok(ld.indexOf("state !== 'allowed'") < ld.indexOf('apiRef.listEntries()'), 'no listEntries before allowed');
  assert.ok(ld.indexOf("state === 'forbidden'") < ld.indexOf('apiRef.signOut()'), 'non-family signed out');
  assert.ok(ld.includes('if (seq !== loadSeq) return'), 'race guard');
  assert.ok(ld.includes('apiRef.signedPhotoUrls('));
  assert.ok(f.includes('urlMap.get(p) || \'\'') && f.includes('feedHtml(allEntries, cached, selectedDay)'));
  assert.ok(f.includes('onAuthChange'));
  assert.ok(/addEventListener\('tour:day'[\s\S]*?if \(gated \|\| !apiRef\) return/.test(f), 'tour:day ignored while gated');
  const gate = f.slice(f.indexOf('function showGate'), f.indexOf('function renderChips'));
  assert.ok(gate.includes("filterBox.innerHTML = ''") && gate.includes("st.textContent = ''"), 'chips/status cleared');
  assert.ok(f.includes('로그아웃') && f.includes('로그인 중'));
  assert.ok(f.includes('hooks.forEach(fn => fn(box, e, api))'));
});

test('spain page journal lead says family login only', () => {
  const h = read('spain/index.html');
  const sec = h.slice(h.indexOf('<section id="journal">'), h.indexOf('</section>', h.indexOf('<section id="journal">')));
  assert.ok(sec.includes('가족 4명만 보고 쓸 수') && sec.includes('로그인'));
});

// ── 캐시버스터 g9 ──
const V = '?v=20261217g26';
test('cache buster g9: every local import and script src is versioned, no g8/g7/g6/g5/g4/g3/g2 left', () => {
  const files = readdirSync(new URL('../journal', import.meta.url)).filter(f => f.endsWith('.js')).map(f => 'journal/' + f);
  for (const p of [...files, 'write.html', 'spain/index.html']) {
    const s = read(p);
    assert.ok(!/20261217g(1[01]|[0-9])\b/.test(s), p + ' has old buster');
    for (const m of s.matchAll(/(?:from\s*|import\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) assert.ok(m[1].endsWith(V), `${p}: ${m[1]}`);
  }
  assert.ok(read('spain/index.html').includes('src="../journal/feed.js' + V + '"'));
  assert.ok(read('spain/index.html').includes('src="../assets/chat.js' + V + '"'));
  assert.ok(read('write.html').includes('src="journal/write.js' + V + '"'));
  for (const p of ['write.html', 'spain/index.html', 'index.html'])
    for (const m of read(p).matchAll(/<script[^>]*\ssrc="([^"]+)"/g))
      if (!/^https?:/.test(m[1])) assert.ok(m[1].endsWith(V), `${p}: ${m[1]}`);
});

test('no service worker', () => {
  for (const p of ['index.html', 'spain/index.html', 'write.html', 'assets/chat.js', ...readdirSync(new URL('../journal', import.meta.url)).map(f => 'journal/' + f)])
    assert.ok(!read(p).includes('serviceWorker'), p);
});

// ── 마이그레이션 004 ──
const sql = () => read('supabase/migrations/004_family_write_auth.sql');
const fnBody = (s, n) => s.slice(s.indexOf(`function public.${n}(`), s.indexOf('$$;', s.indexOf(`function public.${n}(`)));

test('migration 004 has no seed and no email literals', () => {
  const s = sql();
  assert.ok(!EMAIL_RE.test(s), 'no email-shaped text');
  assert.ok(!/insert\s+into\s+public\.family\s*\(email,\s*name\)\s*values\s*\(/i.test(s), 'no seed insert');
  assert.ok(!/on conflict \(email\)/.test(s.replace(/^--.*$/gm, '')), 'no executable seed');
  assert.ok(/seed/.test(s) && s.includes('비공개'), 'explains private seed');
  assert.ok(s.includes('fail-closed') && s.includes('003'), 'header warns about unapplied state');
});

test('migration 004: family table is not directly readable', () => {
  const s = sql();
  assert.ok(s.includes('alter table public.family enable row level security'));
  assert.ok(s.includes('drop policy if exists family_self on public.family'));
  assert.ok(!/create policy [^;]* on public\.family/.test(s), 'no policy on family');
  assert.ok(s.includes('revoke all on table public.family from anon, authenticated'));
});

test('migration 004: RPC grants are scoped', () => {
  const s = sql();
  assert.ok(s.includes('revoke all on function public.is_family() from public'));
  assert.ok(s.includes('revoke all on function public.is_family() from anon'));
  assert.ok(s.includes('grant execute on function public.is_family() to authenticated;'));
  assert.ok(!/grant execute on function public\.is_family\(\) to [^;]*anon/.test(s));
  assert.ok(s.includes('revoke all on function public.is_legacy_author(text) from public'));
  assert.ok(s.includes('revoke all on function public.is_legacy_author(text) from anon'));
  assert.ok(s.includes('grant execute on function public.is_legacy_author(text) to authenticated;'));
  assert.ok(!/grant execute on function public\.is_legacy_author\(text\) to [^;]*anon/.test(s));
  assert.ok(s.includes('grant execute on function public.norm_email(text) to anon, authenticated'));
  assert.ok(s.includes('grant execute on function public.jwt_email() to anon, authenticated'));
  assert.match(fnBody(s, 'is_family'), /security definer/);
  assert.match(s, /function public\.is_family\(\) returns boolean/);
});

test('migration 004 keeps reads public and gates writes on family', () => {
  const s = sql();
  assert.match(s, /create policy entries_read on public\.entries for select to anon, authenticated\s+using \(true\)/);
  assert.match(s, /create policy trip_photos_read on storage\.objects for select to anon, authenticated/);
  for (const p of ['entries_insert', 'entries_update', 'entries_delete', 'trip_photos_write', 'trip_photos_update', 'trip_photos_delete'])
    assert.match(s, new RegExp(`create policy ${p} [^;]*to authenticated[^;]*public\\.is_family\\(\\)`), p);
  assert.ok(s.includes('revoke insert, update, delete on public.entries from anon'));
});

test('migration 004 compares emails via immutable norm_email', () => {
  const s = sql();
  assert.match(s, /create or replace function public\.norm_email\(e text\) returns text\s+language sql immutable set search_path = pg_catalog/);
  assert.ok(s.includes("in ('gmail.com', 'googlemail.com')") && s.includes("|| '@gmail.com'"));
  assert.ok(fnBody(s, 'is_family').includes("public.norm_email(email) = public.norm_email(auth.jwt() ->> 'email')"));
  assert.ok(fnBody(s, 'is_legacy_author').includes('public.norm_email(email) = public.norm_email(author)'));
  assert.ok(fnBody(s, 'jwt_email').includes('public.norm_email('));
  for (const p of ['entries_insert', 'entries_update', 'entries_delete'])
    assert.match(s, new RegExp(`create policy ${p} [^;]*public\\.norm_email\\(author_email\\) = public\\.jwt_email\\(\\)`), p);
  assert.ok(!/lower\(trim\((email|author_email|author)\)\)/.test(s), 'no raw lower(trim()) comparisons left');
});

// ── 마이그레이션 005 ──
const sql5 = () => read('supabase/migrations/005_family_read_auth.sql');
const code5 = () => sql5().replace(/^\s*--.*$/gm, '');

test('migration 005: no emails, no seed', () => {
  const s = sql5();
  assert.ok(!EMAIL_RE.test(s));
  assert.ok(!/insert\s+into\s+public\.family/i.test(s));
});

test('migration 005: reads need family login, anon has none, bucket private', () => {
  const c = code5();
  assert.match(c, /drop policy if exists entries_read on public\.entries;\s*create policy entries_read on public\.entries for select to authenticated\s+using \(public\.is_family\(\)\);/);
  assert.ok(c.includes('revoke select on public.entries from anon;'));
  assert.ok(c.includes('grant select on public.entries to authenticated;'));
  assert.ok(!/to [^;]*anon/.test(c.replace('revoke select on public.entries from anon;', '')), 'no grant/policy to anon');
  assert.ok(!/using \(true\)/.test(c));
  assert.ok(!/public\s*=\s*true|,\s*true\)/.test(c), 'no public=true');
  assert.match(c, /insert into storage\.buckets \(id, name, public\) values \('trip-photos', 'trip-photos', false\)\s*on conflict \(id\) do update set public = false;/);
  assert.match(c, /drop policy if exists trip_photos_read on storage\.objects;\s*create policy trip_photos_read on storage\.objects for select to authenticated\s+using \(bucket_id = 'trip-photos' and public\.is_family\(\)\);/);
  for (const m of c.matchAll(/create policy (\w+)/g)) assert.ok(c.includes(`drop policy if exists ${m[1]} `), 're-runnable ' + m[1]);
});

test('migration 005 header: apply order and signed-URL note', () => {
  const s = sql5();
  for (const k of ['004', 'seed', 'crosspost-feed', '서명 URL', 'private', '공개 URL'])
    assert.ok(s.includes(k), k);
});

// ── crosspost-feed / post-to-threads ──
test('crosspost-feed: secret header gate, service role, 24h signed urls, no hard-coded secret', () => {
  const s = read('supabase/functions/crosspost-feed/index.ts');
  assert.ok(s.includes("secretOk(req.headers.get('x-cron-secret'), Deno.env.get('CROSSPOST_SECRET')"));
  assert.ok(s.indexOf('secretOk(') < s.indexOf('createClient(URL_, SERVICE)'), 'check before DB');
  assert.ok(s.includes("json({ error: 'unauthorized' }, 401)"));
  assert.ok(s.includes("Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')"));
  assert.ok(s.includes("select('id,day,place,title,body,photos,author_name,created_at')"));
  assert.ok(s.includes("order('created_at', { ascending: true })"));
  assert.ok(s.includes('createSignedUrls(photos, TTL)') && s.includes('const TTL = 86400'));
  assert.ok(s.includes('photo_urls') && s.includes('json({ entries })'));
  assert.ok(!/CROSSPOST_SECRET\s*[=:]\s*['"]/.test(s) && !EMAIL_RE.test(s));
  assert.match(read('supabase/config.toml'), /\[functions\.crosspost-feed\]\s*verify_jwt = false/);
});

test('post-to-threads: signed urls, normalized self check, family check', () => {
  const s = read('supabase/functions/post-to-threads/index.ts');
  assert.ok(!s.includes('/object/public/'));
  assert.ok(s.includes("createSignedUrls(photos, 3600)"));
  assert.ok(s.includes('sameEmail(entry.author_email, user.email)'));
  assert.ok(!s.includes('entry.author_email !== user.email'));
  assert.ok(s.includes("db.from('family')") && s.includes('normalizeEmail(f.email) === me'));
  assert.ok(!EMAIL_RE.test(s));
});
