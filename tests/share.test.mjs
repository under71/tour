import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyForNaver } from '../journal/share.js';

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
