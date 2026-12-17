import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyForNaver, shareLinks, shareOrCopy, copyLink, copyInstagram, entryTags } from '../journal/share.js';

const entry = { id: 'a', day: 4, place: '론다', title: '다리', body: '좋다', photos: ['a/0.jpg'] };
const url = p => 'https://cdn/' + p;
class FakeItem { constructor(o) { this.o = o; } }

test('copies html and plain text together', async () => {
  let got;
  const clip = { write: async items => { got = items; }, writeText: async () => { throw new Error('no'); } };
  const r = await copyForNaver(entry, url, { clipboard: clip, ClipboardItem: FakeItem });
  assert.equal(r, 'html');
  const o = got[0].o;
  assert.ok(await o['text/html'].text().then(t => t.includes('https://cdn/a/0.jpg') && t.includes('<h2>다리</h2>')));
  assert.ok(await o['text/plain'].text().then(t => t.includes('다리') && t.includes('좋다') && t.includes('#entry-a')));
});
test('falls back to plain text', async () => {
  let txt;
  const clip = { write: async () => { throw new Error('denied'); }, writeText: async t => { txt = t; } };
  assert.equal(await copyForNaver(entry, url, { clipboard: clip, ClipboardItem: FakeItem }), 'text');
  assert.ok(txt.includes('좋다') && !txt.includes('<'));
});

// SNS 공유 (가짜 데이터)
const post = { id: 'x1', day: 2, place: '바르셀로나', title: '가우디 & 성당', body: '테스트 본문입니다.\n\n#테스트태그 #바르셀로나' };
const LINK = 'https://tour.lupa.kr/spain/#entry-x1';

test('shareLinks builds post link and web share URLs', () => {
  const s = shareLinks(post);
  assert.equal(s.url, LINK);
  assert.equal(s.facebook, 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(LINK));
  assert.ok(s.threads.startsWith('https://www.threads.net/intent/post?text='));
  const txt = decodeURIComponent(s.threads.split('text=')[1]);
  assert.ok(txt.includes('가우디 & 성당') && txt.includes(LINK));
  assert.ok(!s.threads.includes('&성당') && !s.threads.includes(' '));
});
test('instagram caption has title, excerpt, tags and link', () => {
  const c = shareLinks(post).instagramCaption;
  assert.ok(c.includes('가우디 & 성당') && c.includes('테스트 본문입니다.') && c.includes('#테스트태그 #바르셀로나') && c.endsWith(LINK));
  assert.ok(!c.split('\n\n')[1].includes('#'));
});
test('tags fall back to base tags; title falls back to day/place', () => {
  assert.ok(entryTags({ body: '태그 없음' }).startsWith('#'));
  assert.equal(shareLinks({ id: 'q', day: 3, body: '' }).title, '3일차 여행일기');
  assert.ok(shareLinks({ id: 'q', day: 3, body: 'a'.repeat(300) }).text.endsWith('…'));
});
test('shareOrCopy prefers navigator.share', async () => {
  let got; const clip = { writeText: async () => { throw new Error('should not copy'); } };
  assert.equal(await shareOrCopy(post, { share: async d => { got = d; }, clipboard: clip }), 'shared');
  assert.deepEqual(got, { title: '가우디 & 성당', text: '가우디 & 성당 - 테스트 본문입니다.', url: LINK });
});
test('shareOrCopy falls back to copying link (no share / share error), abort is cancel', async () => {
  let txt; const clip = { writeText: async t => { txt = t; } };
  assert.equal(await shareOrCopy(post, { clipboard: clip }), 'copied');
  assert.equal(txt, LINK);
  txt = null;
  assert.equal(await shareOrCopy(post, { share: async () => { throw new Error('x'); }, clipboard: clip }), 'copied');
  assert.equal(txt, LINK);
  const abort = Object.assign(new Error('a'), { name: 'AbortError' });
  assert.equal(await shareOrCopy(post, { share: async () => { throw abort; }, clipboard: clip }), 'cancelled');
});
test('copyLink and copyInstagram write to clipboard', async () => {
  let txt; const clip = { writeText: async t => { txt = t; } };
  await copyLink(post, { clipboard: clip }); assert.equal(txt, LINK);
  await copyInstagram(post, { clipboard: clip }); assert.equal(txt, shareLinks(post).instagramCaption);
});

test('copyForNaver accepts async (signed) url function', async () => {
  let got; const clip = { write: async items => { got = items; } };
  const r = await copyForNaver(entry, async p => 'https://signed/' + p + '?token=t', { clipboard: clip, ClipboardItem: FakeItem });
  assert.equal(r, 'html');
  assert.ok(await got[0].o['text/html'].text().then(t => t.includes('https://signed/a/0.jpg?token=t')));
});
test('copyForNaver falls back to text when signing fails', async () => {
  let txt = '', wrote = false; const clip = { write: async () => { wrote = true; }, writeText: async t => { txt = t; } };
  assert.equal(await copyForNaver(entry, async () => { throw new Error('sign'); }, { clipboard: clip, ClipboardItem: FakeItem }), 'text');
  assert.ok(!wrote && txt.includes('좋다'));
});
