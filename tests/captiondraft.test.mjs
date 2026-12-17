import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainTone, captionDraft, captionTags, bodyFromCaption, captionFromEntry, ADDRESS } from '../journal/captiondraft.js';
import { shareToInstagram, entryFiles, shareEntryToInstagram, IG_GUIDE, DAD_NOTE } from '../journal/igshare.js';

const tagsOf = c => c.split('\n').pop().split(' ');

test('plainTone: polite endings softened, sentimental endings removed', () => {
  assert.equal(plainTone('성당이 정말 컸답니다.'), '성당이 정말 컸다.');
  assert.equal(plainTone('여기가 알함브라이랍니다.'), '여기가 알함브라이다.');
  assert.equal(plainTone('바람이 셌어요. 이런 날도 오군요.'), '바람이 셌다.');
  assert.equal(plainTone('최고입니다! 성당입니다.'), '최고다! 성당이다.');
  assert.equal(plainTone('많이 걸었습니다. 다리가 아팠어요.'), '많이 걸었다. 다리가 아팠다.');
  assert.equal(plainTone('사람이 많네요'), '사람이 많네');
  assert.equal(plainTone('첫 줄\n둘째 줄\n\n\n셋째 줄'), '첫 줄\n둘째 줄\n\n셋째 줄');
  // 단어 중간은 건드리지 않는다
  assert.equal(plainTone('입니다만 괜찮다'), '입니다만 괜찮다');
});

test('captionDraft: lines kept, info line, address, 7~10 tags, no invented facts', () => {
  const c = captionDraft({ title: '누에보 다리', body: '다리가 엄청 높았어요.\n아래를 보니 아찔했답니다.', day: 4, place: '누에보 다리', tags: '#스페인여행 #가족여행 #네식구 #스페인일주 #론다 #세비야', author: '희은' });
  const lines = c.split('\n');
  assert.deepEqual(lines.slice(0, 3), ['누에보 다리', '다리가 엄청 높았다.', '아래를 보니 아찔했다.']);
  assert.ok(lines.includes('4일차 · 누에보 다리'));
  assert.ok(lines.includes(ADDRESS));
  const tags = tagsOf(c);
  assert.ok(tags.length >= 7 && tags.length <= 10, String(tags.length));
  assert.deepEqual(tags.slice(0, 4), ['#스페인여행', '#가족여행', '#네식구', '#스페인일주']);
  assert.ok(tags.includes('#론다') && tags.includes('#누에보다리') && tags.includes('#4일차'));
  assert.equal(new Set(tags).size, tags.length);
  assert.ok(!c.includes('희은')); // 작성자도 지어 넣지 않는다
  assert.ok(!/(답니다|입니다|해요|어요|군요)/.test(c));
});
test('captionDraft fills tags to 7 and cuts at 10', () => {
  const few = tagsOf(captionDraft({ body: '좋았다', day: 2, tags: '' }));
  assert.equal(few.length, 7); assert.ok(few.includes('#스페인일주여행'));
  const many = tagsOf(captionDraft({ body: '좋았다', day: 2, place: '구엘 공원', tags: '#a #b #c #d #e #f #g #h #i #바르셀로나' }));
  assert.equal(many.length, 10);
  assert.ok(many.includes('#바르셀로나') && many.includes('#구엘공원') && many.includes('#2일차'));
});
test('captionDraft moves tag lines from body into tag line; empty body OK', () => {
  const c = captionDraft({ body: '좋았다\n\n#가우디', day: 2, tags: '' });
  assert.ok(!c.split('\n').slice(0, -1).some(l => l.includes('#')));
  assert.ok(tagsOf(c).includes('#가우디'));
  const e = captionDraft({ body: '', day: 1, tags: '' });
  assert.ok(e.startsWith('1일차') && e.includes(ADDRESS));
  assert.deepEqual(captionTags({ day: 3 }).length, 7);
});

test('bodyFromCaption drops only the address line (and duplicated title)', () => {
  const c = captionDraft({ title: '제목', body: '본문이다', day: 3, place: '알함브라 궁전', tags: '' });
  const b = bodyFromCaption(c, '제목');
  assert.ok(!b.includes('tour.lupa.kr') && !b.startsWith('제목'));
  assert.ok(b.startsWith('본문이다') && b.includes('3일차 · 알함브라 궁전') && b.includes('#스페인여행'));
  assert.ok(!/\n{3}/.test(b));
  assert.equal(bodyFromCaption('a\nhttps://tour.lupa.kr/spain/#entry-1\n#x'), 'a\n#x');
});
test('saved body works with existing tag dedupe (threads caption) and rebuilds IG caption', async () => {
  const { threadsCaption } = await import('../supabase/functions/_shared/caption.js');
  const c = captionDraft({ title: 't', body: '좋다', day: 3, place: '그라나다', tags: '' });
  const body = bodyFromCaption(c, 't');
  assert.equal(threadsCaption({ title: 't', body, day: 3, place: '그라나다' }, 'L').split('#스페인여행').length - 1, 1);
  const ig = captionFromEntry({ title: 't', body });
  assert.ok(ig.startsWith('t\n좋다') && ig.includes(ADDRESS));
  assert.ok(ig.indexOf(ADDRESS) < ig.indexOf('#스페인여행'));
  assert.equal(captionFromEntry({ title: '', body: '그냥 글' }), '그냥 글\n\n' + ADDRESS);
});

// 인스타 공유 흐름(가짜 navigator)
const clip = () => { const c = { text: null, writeText: async t => { c.text = t; } }; return c; };
test('shareToInstagram copies caption first then opens share sheet with files', async () => {
  const c = clip(); const order = []; let got;
  c.writeText = async t => { order.push('copy'); c.text = t; };
  const r = await shareToInstagram({ files: ['f1'], caption: 'cap' }, { clipboard: c, canShare: () => true, share: async d => { order.push('share'); got = d; } });
  assert.equal(r, 'shared'); assert.deepEqual(order, ['copy', 'share']); assert.deepEqual(got, { files: ['f1'], text: 'cap' });
});
test('shareToInstagram falls back to copy when files cannot be shared; abort = cancelled', async () => {
  const c = clip();
  assert.equal(await shareToInstagram({ files: ['f'], caption: 'x' }, { clipboard: c, canShare: () => false, share: async () => { throw new Error('no'); } }), 'copied');
  assert.equal(c.text, 'x');
  assert.equal(await shareToInstagram({ files: ['f'], caption: 'x' }, { clipboard: c }), 'copied');
  const abort = Object.assign(new Error('a'), { name: 'AbortError' });
  assert.equal(await shareToInstagram({ files: ['f'], caption: 'x' }, { clipboard: c, canShare: () => true, share: async () => { throw abort; } }), 'cancelled');
  await assert.rejects(shareToInstagram({ files: [], caption: 'x' }, { clipboard: { writeText: async () => { throw new Error('denied'); } } }));
});
test('saved entry → fetched Files → share with rebuilt caption', async () => {
  const fetchFn = async u => ({ blob: async () => new Blob([u], { type: 'image/jpeg' }) });
  const e = { id: 'a', day: 2, title: '', body: '좋다\n\n#스페인여행', photos: ['a/0.jpg', 'a/1.jpg'] };
  const files = await entryFiles(e, p => 'https://cdn/' + p, fetchFn);
  assert.equal(files.length, 2); assert.equal(files[1].name, '2일차-2.jpg');
  let got; const c = clip();
  assert.equal(await shareEntryToInstagram(e, p => 'https://cdn/' + p, { clipboard: c, canShare: () => true, share: async d => { got = d; } }, fetchFn), 'shared');
  assert.equal(got.files.length, 2); assert.ok(got.text.includes(ADDRESS) && c.text === got.text);
});
test('entryFiles awaits async signed urls', async () => {
  const seen = [];
  const fetchFn = async u => { seen.push(u); return { blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }; };
  const files = await entryFiles({ day: 3, photos: ['p/0.jpg', 'p/1.jpg'] }, async p => 'https://signed/' + p, fetchFn);
  assert.equal(files.length, 2);
  assert.deepEqual(seen, ['https://signed/p/0.jpg', 'https://signed/p/1.jpg']);
});
test('guide texts', () => {
  assert.ok(IG_GUIDE.includes('자기 계정으로 로그인돼 있으면') && IG_GUIDE.includes('붙여넣으세요'));
  assert.ok(DAD_NOTE.includes('중복'));
});
