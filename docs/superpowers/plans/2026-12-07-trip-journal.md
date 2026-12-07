# 여행일기 플랫폼 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가족이 tour.lupa.kr에서 사진과 소감을 올리면 사이트 여행일기에 쌓이고, 스레드에 자동 게시되고, 네이버용 원고를 복사할 수 있게 한다.

**Architecture:** 정적 사이트(GitHub Pages)는 그대로 두고, 로그인·DB·사진 저장·서버 코드는 Supabase에 둔다. 브라우저 코드는 빌드 없는 ES 모듈(`journal/`), 순수 로직은 `journal/core.js`와 `supabase/functions/_shared/`에 모아 Node 내장 테스트로 검증한다. 스레드 게시는 Edge Function이 Threads Graph API로 한다.

**Tech Stack:** HTML + 바닐라 JS(ES modules), `@supabase/supabase-js@2`(https://esm.sh/@supabase/supabase-js@2), Supabase Postgres/Storage/Edge Functions(Deno), pg_cron, Threads Graph API v1.0, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-07-trip-journal-design.md`

## Global Constraints

- 브라우저 코드와 저장소에는 Supabase anon 키만. 스레드 토큰과 service role 키는 Edge Function secret과 `secrets_threads` 테이블에만.
- 빌드 도구 없음. 새 npm 의존성 없음(테스트는 `node --test`).
- "오늘"과 표시 시각은 Europe/Madrid. 여행 기간 2026-12-16(1일차) ~ 2026-12-24(9일차).
- 사진: 긴 변 2000px, JPEG 품질 0.82, 글 하나에 최대 10장.
- 스레드 본문 최대 500자. 해시태그 줄 `#스페인여행 · {d}일차 {place}`, 마지막 줄 `https://tour.lupa.kr/#entry-{id}`.
- `threads_status` 값: `off` | `pending` | `posted` | `failed`.
- `THREADS_DRY_RUN=1`이면 실제 게시 없이 보낼 내용만 기록.
- 기존 페이지의 3D 장면·지도·일정 동작을 바꾸지 않는다. 기존 디자인 톤(토큰 `--bg --surface --ink --accent`, 둥근 알약 버튼) 유지.

## Review Focus

- 아이폰 HEIC나 아주 큰 사진: 디코딩이 안 되면 "이 사진 형식은 올릴 수 없습니다(JPEG로 저장 후 다시)"를 보여 주고 나머지는 올린다. → Task 3 `rejects undecodable photo`.
- 올리다 끊김: 다시 시도하면 이미 올라간 사진은 다시 올리지 않고 글이 두 번 생기지 않는다. → Task 3 `retry does not duplicate`(entry id를 클라이언트가 미리 만든다).
- 가족 명단에 없는 로그인 사용자의 쓰기: DB가 거부한다. → Task 2 Step 3.
- 500자 넘는 소감, 이모지: 잘린 자리에 깨진 글자 없이 "…"로 끝난다. → Task 1 `caption truncates by code point`.
- 스레드 컨테이너가 아직 처리 중일 때 publish: `FINISHED`까지 기다린 뒤 publish, 30초 넘으면 `failed`. → Task 5 `waits for container FINISHED`.

---

### Task 1: 순수 로직 (일차 계산, 사진 크기, 캡션, 네이버 원고)

**Files:**
- Create: `journal/core.js`, `supabase/functions/_shared/caption.js`
- Test: `tests/core.test.mjs`, `tests/caption.test.mjs`

**Interfaces:**
- Produces:
  - `tripDayFor(date: Date): number` — Europe/Madrid 날짜 기준 1~9, 12/16 이전은 1, 12/24 이후는 9.
  - `formatMadrid(iso: string): string` — `"12/19(토) 23:05"`.
  - `fitBox(w: number, h: number, max = 2000): {w, h}` — 비율 유지, 이미 작으면 그대로.
  - `naverHtml(entry: Entry, photoUrls: string[], link: string): string` — 제목 `<h2>`, 사진 `<p><img src></p>` 순서대로, 소감 문단(빈 줄로 나눔), `{d}일차 · {place}`, 링크. 텍스트는 HTML 이스케이프.
  - `threadsCaption(entry: Entry, link: string): string` (caption.js, Deno·브라우저 공용).
  - `Entry = {id, day, place, title, body, author_name, created_at, photos, threads_status, threads_url}`

- [ ] **Step 1: 실패하는 테스트 작성**

```js
// tests/core.test.mjs
test('tripDayFor uses Madrid date', () => {
  assert.equal(tripDayFor(new Date('2026-12-19T22:30:00Z')), 4); // 마드리드 23:30 12/19
  assert.equal(tripDayFor(new Date('2026-12-19T23:30:00Z')), 5); // 마드리드 00:30 12/20
  assert.equal(tripDayFor(new Date('2026-12-01T10:00:00Z')), 1);
  assert.equal(tripDayFor(new Date('2026-12-30T10:00:00Z')), 9);
});
test('fitBox', () => {
  assert.deepEqual(fitBox(4032, 3024), {w: 2000, h: 1500});
  assert.deepEqual(fitBox(800, 600), {w: 800, h: 600});
});
test('naverHtml escapes and orders photos', () => {
  const h = naverHtml({title: '<a>', body: '첫줄\n\n둘째', day: 4, place: '론다'}, ['u1', 'u2'], 'L');
  assert.ok(h.indexOf('u1') < h.indexOf('u2'));
  assert.ok(h.includes('&lt;a&gt;') && !h.includes('<a>'));
  assert.ok(h.includes('4일차 · 론다'));
});
// tests/caption.test.mjs
test('caption shape', () => {
  const c = threadsCaption({title: '누에보 다리', body: '멋졌다', day: 4, place: '론다'}, 'https://tour.lupa.kr/#entry-x');
  assert.equal(c, '누에보 다리\n멋졌다\n\n#스페인여행 · 4일차 론다\nhttps://tour.lupa.kr/#entry-x');
});
test('caption truncates by code point', () => {
  const c = threadsCaption({title: '', body: '😀'.repeat(600), day: 1, place: null}, 'L');
  assert.ok([...c].length <= 500);
  assert.ok(c.includes('…'));
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(c)); // 짝 잃은 서로게이트 없음
  assert.ok(c.endsWith('#스페인여행 · 1일차\nL'));
});
```

- [ ] **Step 2: 실패 확인** — Run: `node --test tests/` Expected: FAIL (모듈 없음)
- [ ] **Step 3: 구현** — `Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'})`로 날짜를 얻어 12/16과의 일수 차이 + 1을 1~9로 자른다. 캡션은 해시태그 줄과 링크를 먼저 확보하고 남은 길이만큼 `제목\n소감`을 코드 포인트(`[...s]`) 단위로 자른다. 제목이 비면 제목 줄 생략, place가 null이면 `#스페인여행 · {d}일차`.
- [ ] **Step 4: 통과 확인** — Run: `node --test tests/` Expected: PASS
- [ ] **Step 5: 커밋** — `git add journal/core.js supabase/functions/_shared/caption.js tests/ && git commit -m "feat(journal): pure helpers for day, photo size, captions"`

### Task 2: Supabase 스키마, 권한, 준비 안내

**Files:**
- Create: `supabase/migrations/001_journal.sql`, `journal/config.js`, `docs/journal-setup.md`

**Interfaces:**
- Produces: 테이블 `family(email pk, name)`, `entries`(스펙 컬럼 + `threads_media_id text`, `id uuid primary key`는 클라이언트가 생성), `secrets_threads(id int pk default 1, user_id text, token text, expires_at timestamptz)`; 버킷 `trip-photos`(public read), 경로 `{entry_id}/{n}.jpg`; 함수 `is_family() returns boolean`(`auth.jwt()->>'email'`이 family에 있는지); `journal/config.js`의 `export const SUPABASE_URL, SUPABASE_ANON_KEY, SITE_URL = 'https://tour.lupa.kr/'`.

- [ ] **Step 1: SQL 작성** — RLS: `entries` select 모두, insert/update/delete는 `is_family() and author_email = auth.jwt()->>'email'`. `family`는 본인 행만 select. `secrets_threads`는 RLS 켜고 정책 없음(service role만). storage.objects: `trip-photos` select 모두, insert/delete는 `is_family()`.
- [ ] **Step 2: 준비 안내 작성** — `docs/journal-setup.md`: ① Supabase 프로젝트 생성, SQL Editor에서 `001_journal.sql` 실행, 이메일 가입 끄기, Users에서 가족 계정 직접 추가, `family`에 이메일·이름 ② Project URL·anon 키를 `journal/config.js`에 ③ Meta 개발자 앱(Threads API, `threads_basic`·`threads_content_publish`), 스레드 계정 연결, 장기 토큰과 user id를 `secrets_threads`에 ④ Edge Function 배포와 secret `THREADS_DRY_RUN=1`. 사용자가 직접 할 단계(비밀번호·인증 코드)를 표시.
- [ ] **Step 3: 사용자와 함께 적용 후 검증** — 가족 아닌 테스트 계정으로 `insert into entries …` → `new row violates row-level security policy`; 가족 계정 → 성공; anon으로 `select * from secrets_threads` → 0행.
- [ ] **Step 4: 커밋** — `git commit -m "feat(journal): schema, RLS and setup guide"` (config.js에는 anon 키만)

### Task 3: 쓰기 화면 (로그인, 사진 줄이기, 올리기, 임시 저장)

**Files:**
- Create: `write.html`, `journal/api.js`, `journal/draft.js`, `journal/write.js`
- Test: `tests/write.test.mjs` (가짜 api 주입으로 흐름 검증)

**Interfaces:**
- Consumes: Task 1 `tripDayFor, fitBox`; Task 2 테이블·버킷·config.
- Produces (`journal/api.js`): `signIn(email, pw)`, `signOut()`, `currentUser(): Promise<{email, name} | null>`, `uploadPhoto(entryId, n, blob): Promise<string>`(경로), `saveEntry(entry): Promise<void>`(id로 upsert), `listEntries(): Promise<Entry[]>`(day, created_at 오름차순), `deleteEntry(id, alsoThreads: boolean)`, `photoUrl(path): string`, `requestThreads(id): Promise<{status, url?, error?}>`.
- Produces (`journal/write.js`): `submitEntry(form, api, draftStore, decode): Promise<{entry: Entry, skipped: number}>` — 사진을 차례로 올리되 draft에 기록된 이미 올린 경로는 건너뛰고, 다 올린 뒤 `saveEntry`, 스레드 체크 시 `requestThreads`, 성공하면 draft 삭제.

- [ ] **Step 1: 실패하는 테스트** — `retry does not duplicate`: 가짜 api의 3번째 uploadPhoto가 한 번 실패 → 재시도 후 uploadPhoto 총 4회, saveEntry 1회, 두 번 모두 같은 id. `rejects undecodable photo`: decode가 1장에서 throw, 2장은 정상 → `entry.photos.length === 2`, `skipped === 1`.
- [ ] **Step 2: 실패 확인** — `node --test tests/write.test.mjs` FAIL
- [ ] **Step 3: 구현** — 사진 줄이기는 `createImageBitmap` + canvas로 `fitBox` 후 JPEG 0.82 Blob. draft는 IndexedDB `tour-journal`/`draft` 한 건(글 필드, 줄인 사진 Blob, 올린 경로, entry id). 화면은 스펙 스케치대로: 일차 기본값 `tripDayFor(new Date())`, 장소 select는 일차별 방문지 이름 배열을 write.js에 둔다(shortcut: index.html의 PLACES와 두 곳, 일정이 바뀌면 둘 다 수정). 내 글 목록에 수정·삭제. 진행 표시 "사진 2/5 올리는 중".
- [ ] **Step 4: 통과 확인** — `node --test tests/` PASS
- [ ] **Step 5: 브라우저 확인** — 로컬 서버에서 가족 계정 로그인, 사진 3장 글 올리기, 오프라인 전환 후 재시도, Supabase에 1행·사진 3개.
- [ ] **Step 6: 커밋** — `git commit -m "feat(journal): write page with photo resize and resumable upload"`

### Task 4: 사이트의 여행일기 섹션

**Files:**
- Modify: `index.html` (바로가기 메뉴에 `<a href="#journal">여행일기</a>`, `#places` 다음에 `<section id="journal">`, 모듈 스크립트 한 줄)
- Create: `journal/feed.js`

**Interfaces:**
- Consumes: `listEntries, photoUrl, currentUser, requestThreads` (Task 3), `formatMadrid` (Task 1).
- Produces: `renderFeed(root: HTMLElement, entries: Entry[], user)`; 카드 `id="entry-{id}"`, 버튼 자리 `.jactions`(Task 6이 채움), `threads_url` 있으면 "스레드에서 보기", 가족 로그인 상태이고 `failed`면 "스레드 다시 올리기".

- [ ] **Step 1:** 일기가 없을 때 "여행이 시작되면 가족이 올린 사진과 이야기가 여기에 쌓입니다." + `write.html` 링크.
- [ ] **Step 2:** 일차별 헤딩(`4일차 12/19(토)`), 카드: 첫 사진 크게, 나머지 썸네일, 작성자·시각(`formatMadrid`)·소감. `#entry-…`로 들어오면 해당 카드로 스크롤.
- [ ] **Step 3: 확인** — `node /Users/rt_macmini/.claude/skills/taste-skill/scripts/lint.mjs index.html` 0 FAIL, 지도 도시 클릭이 여전히 일차를 연다.
- [ ] **Step 4: 커밋·배포** — `git commit -m "feat(journal): journal section on the trip page" && git push` (여기까지면 여행에 쓸 수 있음)

### Task 5: 스레드 자동 게시와 토큰 갱신

**Files:**
- Create: `supabase/functions/_shared/threadsPlan.js`, `supabase/functions/post-to-threads/index.ts`, `supabase/functions/refresh-threads-token/index.ts`, `supabase/migrations/002_threads_cron.sql`
- Test: `tests/threads.test.mjs`

**Interfaces:**
- Consumes: `threadsCaption` (Task 1), `secrets_threads`, `entries`.
- Produces: `POST /functions/v1/post-to-threads {id, action?: 'post'|'delete'}` → `{status: 'posted', url}` | `{status: 'failed', error}`; `threadsPlan(photoUrls: string[], text: string): Step[]`; `runPlan(plan, api, {pollMs = 2000, timeoutMs = 30000}): Promise<{mediaId}>`(api 주입).

- [ ] **Step 1: 실패하는 테스트** — `threadsPlan([], 't')` → `[{media_type: 'TEXT', text: 't'}]`; 1장 → `[{media_type: 'IMAGE', image_url, text}]`; 3장 → 3개 `{media_type: 'IMAGE', image_url, is_carousel_item: true}` + `{media_type: 'CAROUSEL', children: ['$0', '$1', '$2'], text}`. `waits for container FINISHED`: 가짜 api가 status를 `IN_PROGRESS`, `IN_PROGRESS`, `FINISHED`로 주면 publish 1회; 계속 `IN_PROGRESS`면 timeoutMs 뒤 throw.
- [ ] **Step 2: 실패 확인** — `node --test tests/threads.test.mjs` FAIL
- [ ] **Step 3: 구현** — 요청자 JWT로 작성자 확인 후 service role로 처리. `pending` → 컨테이너 생성 `POST https://graph.threads.net/v1.0/{user_id}/threads` → `GET /{id}?fields=status` 폴링 → `POST /{user_id}/threads_publish` → `GET /{media_id}?fields=permalink`로 `threads_url`, `threads_media_id` 기록. `THREADS_DRY_RUN=1`이면 계획과 캡션을 `threads_error`에 `dry-run: …`으로, status `off`. `action: 'delete'`면 `DELETE /{media_id}`. 갱신 함수: `GET https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=…`로 `secrets_threads` 갱신; `002_threads_cron.sql`로 매주 월요일 03:00 UTC 호출.
- [ ] **Step 4: 통과 확인** — `node --test tests/` PASS, `supabase functions deploy post-to-threads refresh-threads-token`
- [ ] **Step 5: 시험 모드 확인** — 사진 3장 글을 올려 `threads_error`에 dry-run 계획 확인. 사용자 동의 후 `THREADS_DRY_RUN` 해제, 실제 1건 게시 → 카드에 "스레드에서 보기" → 그 글 삭제(스레드에서도 지워짐 확인).
- [ ] **Step 6: 커밋·배포**

### Task 6: 네이버용 원고 복사와 사진 모두 받기

**Files:**
- Create: `journal/share.js`
- Modify: `journal/feed.js` (`.jactions`에 버튼 연결)

**Interfaces:**
- Consumes: `naverHtml` (Task 1), `photoUrl` (Task 3).
- Produces: `copyForNaver(entry): Promise<'html' | 'text'>` — `navigator.clipboard.write([new ClipboardItem({'text/html', 'text/plain'})])`, 실패 시 text만. `downloadPhotos(entry): Promise<void>` — 사진을 `fetch` → Blob URL → `<a download="{d}일차-{n}.jpg">` 차례로(zip 라이브러리 추가 안 함).

- [ ] **Step 1: 먼저 검증** — 사용자가 네이버 블로그 글쓰기 창에 `copyForNaver` 결과를 붙여 넣어 외부 이미지가 들어오는지 확인(네이버 로그인은 사용자가). 안 들어오면 원고에서 `<img>`를 빼고 버튼 옆에 "사진은 '사진 모두 받기'로 받아 끌어 넣으세요"를 둔다.
- [ ] **Step 2:** 버튼 2개 연결, 복사 성공 시 버튼 글자 "복사됨" 2초.
- [ ] **Step 3: 확인** — 크롬과 아이폰 사파리에서 복사·받기.
- [ ] **Step 4: 커밋·배포**

### Task 7: 마무리 점검

- [ ] `node --test tests/` 전부 PASS
- [ ] `inspect.mjs https://tour.lupa.kr/` FAIL 수가 이번 작업 전(5개, 3D 장면 관련)보다 늘지 않음
- [ ] 휴대폰으로 로그인 → 사진 올리기 → 사이트 표시 → 스레드 게시 → 네이버 원고 복사 한 번
- [ ] 토큰·service role 키 유출 없음: `git grep -nE "service_role|EAA|THQ" -- . ':!docs'` 결과 없음
