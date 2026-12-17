import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SITE_URL } from '../journal/config.js';
import { entryLink } from '../journal/share.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SPAIN = 'https://tour.lupa.kr/spain/';

test('share and caption addresses point to /spain/', () => {
  assert.equal(SITE_URL, SPAIN);
  assert.equal(entryLink({ id: 'x' }), SPAIN + '#entry-x');
  const ts = read('supabase/functions/post-to-threads/index.ts');
  assert.ok(ts.includes(`const SITE = '${SPAIN}'`));
  assert.ok(ts.includes("const ORIGINS = ['https://tour.lupa.kr',"));
});
test('spain page uses parent-relative paths', () => {
  const h = read('spain/index.html');
  const feed = h.match(/src="(\.\.\/journal\/feed\.js)(\?[^"]*)?"/);
  assert.ok(feed, 'src="../journal/feed.js"');
  assert.ok(existsSync(new URL('../spain/' + feed[1], import.meta.url)), 'feed.js exists');
  for (const s of ['href="../write.html"', 'src="../assets/chat.js?v=', "src=\"../assets/'+PHOTO", 'class="home" href="../"']) assert.ok(h.includes(s), s);
  assert.ok(!/(href|src)="(write\.html|journal\/|assets\/)/.test(h));
  assert.ok(!h.includes("'assets/"));
});
test('root is the family archive linking to spain/', () => {
  const h = read('index.html');
  assert.ok(h.includes('우리 가족 여행 기록') && h.includes('href="spain/"'));
  for (const t of ['보홀', '태국', '일본', '제주']) assert.ok(h.includes(t), t);
  assert.ok(existsSync(new URL('../assets/sagrada.jpg', import.meta.url)));
});
test('root redirects old #entry- links to spain/', () => {
  const h = read('index.html');
  const head = h.slice(h.indexOf('<head>'), h.indexOf('</head>'));
  const s = "<script>if(location.hash.indexOf('#entry-')===0)location.replace('spain/'+location.hash)</script>";
  assert.ok(head.startsWith('<head>\n' + s), 'redirect is first in head');
});
test('write page links home to archive and journal to spain', () => {
  const h = read('write.html');
  assert.ok(h.includes('<a href="./">⌂ 홈</a>') && h.includes('href="spain/#journal"'));
});
