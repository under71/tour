import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeEqual, secretOk } from '../supabase/functions/_shared/secret.js';
import * as fnEmail from '../supabase/functions/_shared/email.js';
import { normalizeEmail } from '../journal/authcore.js';

test('safeEqual: equal only when same length and content', () => {
  assert.equal(safeEqual('abc123', 'abc123'), true);
  assert.equal(safeEqual('abc123', 'abc124'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', ''), false);
  assert.equal(safeEqual(null, 'x'), false);
  assert.equal(safeEqual('x', undefined), false);
  assert.equal(safeEqual('xyz', 'XYZ'), false);
});

test('secretOk: unset secret always rejects (fail-closed)', () => {
  assert.equal(secretOk('anything', ''), false);
  assert.equal(secretOk('', ''), false);
  assert.equal(secretOk(null, undefined), false);
  assert.equal(secretOk('t0k-en', 't0k-en'), true);
  assert.equal(secretOk('t0k-en ', 't0k-en'), false);
  assert.equal(secretOk(null, 't0k-en'), false);
});

test('safeEqual compares every char (no early return in loop)', () => {
  const src = safeEqual.toString();
  const loopLine = src.split('\n').find(l => l.includes('for ('));
  assert.ok(loopLine && loopLine.includes('diff |=') && !/return|break/.test(loopLine), 'loop accumulates, no early exit');
  assert.ok(src.includes('a.length !== b.length'));
});

test('edge function email normalization matches authcore', () => {
  const AT = '@';
  for (const e of [' Pa.Ul' + AT + 'gmail.com', 'p.aul' + AT + 'googlemail.com', 'a.b' + AT + 'example.com', '', 'x' + AT + 'y' + AT + 'gmail.com'])
    assert.equal(fnEmail.normalizeEmail(e), normalizeEmail(e), e);
  assert.ok(fnEmail.sameEmail('pa.ul' + AT + 'gmail.com', 'PAUL' + AT + 'googlemail.com'));
  assert.ok(!fnEmail.sameEmail('', ''));
});
