import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groupMoments, recommend, momentLabel, draftFor, placeLabel, dayChecklist, isPosted, routeOf, recommendCount } from '../journal/moments.js';
import { DAY_PLACES } from '../journal/core.js';

const ph = (t, o = {}) => ({ path: `day2_2026-12-17/${t.replace(/\D/g, '')}_${o.n || 'a'}.jpg`, by: '엄마', mine: false, starBy: [], heartBy: [], taken_at: t, taken_source: 'exif', city: null, spot: null, scene: true, ...o });

test('묶음: 날짜·90분 공백·장소가 바뀌면 나누고, 장소 모르는 사진은 가까운 묶음에 붙는다, 최신이 먼저', () => {
  const ms = groupMoments([
    ph('2026-12-17T10:00', { city: '바르셀로나', spot: '성 가족 성당' }),
    ph('2026-12-17T10:40'),                                                       // 위치 없음 → 성당 묶음
    ph('2026-12-17T11:10', { city: '바르셀로나', spot: '성 가족 성당', taken_source: 'upload' }),
    ph('2026-12-17T11:30', { city: '바르셀로나', spot: '구엘 공원' }),             // 장소 바뀜
    ph('2026-12-17T15:30', { city: '바르셀로나', spot: '구엘 공원' }),             // 4시간 공백
    ph('2026-12-18T09:00', { city: '그라나다' }),                                  // 날짜 바뀜
    { ...ph('x'), taken_at: null }                                                // 시각 없음은 뺀다
  ]);
  assert.deepEqual(ms.map(m => [m.date, m.from, m.to, m.spot || m.city, m.photos.length]), [
    ['2026-12-18', '09:00', '09:00', '그라나다', 1], ['2026-12-17', '15:30', '15:30', '구엘 공원', 1],
    ['2026-12-17', '11:30', '11:30', '구엘 공원', 1], ['2026-12-17', '10:00', '11:10', '성 가족 성당', 3]]);
  assert.equal(ms[3].uploadTimed, 1); assert.equal(ms[3].day, 2); assert.equal(ms[0].day, 3);
  assert.equal(momentLabel(ms[3]), '2일차 · 12/17 10:00~11:10 · 바르셀로나 성 가족 성당 · 사진 3장');
  assert.equal(placeLabel({ city: null, spot: null }), '장소 정보 없음');
  assert.deepEqual(ms.map(m => m.kind), ['city', 'spot', 'spot', 'spot']);
  assert.deepEqual(groupMoments([]), []); assert.deepEqual(groupMoments(null), []);
});

test('추천: 사람 없는 카메라 사진만(사람·확인 중·올린 시각 제외), 별·하트 많은 순 → 먼저 찍은 순, 3분 안 연사는 한 장, 시각 순', async () => {
  const { pickable, recommendable } = await import('../journal/moments.js');
  const a = ph('2026-12-17T10:00', { n: 'a' }), b = ph('2026-12-17T10:01', { n: 'b', starBy: ['엄마', '희은'] }), c = ph('2026-12-17T10:02', { n: 'c', heartBy: ['아빠'] });
  const d = ph('2026-12-17T10:30', { n: 'd', taken_source: 'upload' }), e = ph('2026-12-17T10:40', { n: 'e' });
  const f = ph('2026-12-17T10:50', { n: 'f', scene: false, starBy: ['엄마', '희은', '예은'] }), g = ph('2026-12-17T11:00', { n: 'g', scene: null }), h = ph('2026-12-17T11:10', { n: 'h', scene: false, mine: true });
  const all = [a, b, c, d, e, f, g, h];
  assert.deepEqual(recommend(all, 3).map(p => p.path.slice(-5)), ['b.jpg', 'c.jpg', 'e.jpg']);          // 3장 채우려면 연사 중 하트 있는 c
  assert.deepEqual(recommend(all, 2).map(p => p.path.slice(-5)), ['b.jpg', 'e.jpg']);                    // 별 많은 b, 연사 a·c 건너뛰고 e
  assert.deepEqual(recommend([a, b, c], 3).map(p => p.path.slice(-5)), ['a.jpg', 'b.jpg', 'c.jpg']);   // 연사뿐이면 채운다
  assert.ok(!recommend(all, 9).some(p => [d, f, g, h].includes(p)));                                   // 사람·확인 중·올린 시각은 절대 추천 안 함
  assert.deepEqual([recommendable(a), recommendable(d), recommendable(f), recommendable(g)], [true, false, false, false]);
  const rec = recommend(all, 2);
  assert.deepEqual(pickable(all, rec).map(p => p.path.slice(-5)), ['f.jpg', 'g.jpg', 'h.jpg']);          // 인물(누구 사진이든)·확인 중·내 사진
  assert.deepEqual(pickable([ph('2026-12-17T09:00', { n: 'm', mine: true })], []).length, 1);           // 사람 없는 내 사진도 고를 수 있다
  assert.equal(recommend([f, g], 4).length, 0);
});

test('초안: 날짜·시각·장소 사실만, 일차 1~9, 장소는 명소 이름(글쓰기 장소 칸), 태그', () => {
  const [m] = groupMoments([ph('2026-12-17T10:05', { city: '바르셀로나', spot: '성 가족 성당' }), ph('2026-12-17T11:20', { city: '바르셀로나', spot: '성 가족 성당' }), ph('2026-12-17T12:40', { city: '바르셀로나', spot: '성 가족 성당' }), ph('2026-12-17T13:20', { city: '바르셀로나', spot: '성 가족 성당' })]);
  assert.deepEqual(draftFor(m), { day: 2, place: '성 가족 성당', title: '성 가족 성당', body: '12월 17일 오전 10:05~오후 1:20, 바르셀로나 성 가족 성당.\n\n다음 일정: 구엘 공원',
    tags: '#스페인여행 #가족여행 #네식구 #스페인일주 #바르셀로나 #성가족성당' });
  const none = draftFor({ date: '2026-12-25', day: null, from: '00:30', to: '00:30', spot: null, city: null, kind: 'move' });
  assert.deepEqual([none.day, none.place, none.title, none.body], [1, '', '이동 중 풍경', '12월 25일 오전 12:30, 이동하는 길.']);
});

test('화면: 초안 버튼은 서버가 drafter를 줄 때만, 글쓰기로 넘길 때 스레드는 끔·게시하지 않음, 좌표·이메일 없음', () => {
  const js = fs.readFileSync(new URL('../journal/photos.js', import.meta.url), 'utf8');
  assert.match(js, /\$\{data\.drafter \? '<button type="button" class="pbtn ghost" data-draft>게시물 초안 만들기<\/button>' : ''\}/);
  const ui = fs.readFileSync(new URL('../journal/momentsui.js', import.meta.url), 'utf8');
  assert.match(ui, /\/moments`/);
  assert.match(ui, /threads: false/);
  assert.match(ui, /source: 'moments'/);
  assert.match(ui, /location\.href = '\/write\.html'/);
  assert.doesNotMatch(ui, /saveEntry|submitEntry|requestThreads|\/delete/);   // 게시·삭제는 하지 않는다
  assert.doesNotMatch(ui + fs.readFileSync(new URL('../journal/moments.js', import.meta.url), 'utf8'), /\blat\b|\blon\b|@[a-z0-9-]+\./i);
  const w = fs.readFileSync(new URL('../journal/write.js', import.meta.url), 'utf8');
  assert.match(w, /d\.source === 'moments' \? '사진 갤러리에서 만든 초안입니다/);
});

test('동선: 위치 없는 묶음은 이동 중(앞뒤 묶음·그날 일정 도시로 출발→도착), 시내·관광지 구분, 짧은 소개', () => {
  const ms = groupMoments([
    ph('2026-12-17T10:00', { city: '바르셀로나', spot: '성 가족 성당' }),
    ph('2026-12-17T13:00', { city: '바르셀로나' }),
    ph('2026-12-17T16:00'), ph('2026-12-17T16:20'),                 // 휴게소·차 안(위치 없음)
    ph('2026-12-17T20:00', { city: '발렌시아' }),
    ph('2026-12-17T22:00')                                          // 마지막: 뒤 묶음 없음 → 일정 마지막 도시
  ]).reverse();
  assert.deepEqual(ms.map(m => [m.kind, placeLabel(m)]), [['spot', '바르셀로나 성 가족 성당'], ['city', '바르셀로나 시내'], ['move', '이동 중 · 바르셀로나 → 발렌시아'], ['city', '발렌시아 시내'], ['move', '이동 중 · 발렌시아']]);
  const mv = draftFor(ms[2]);
  assert.deepEqual([mv.title, mv.body, mv.place], ['이동 중 풍경', '12월 17일 오후 4:00~오후 4:20, 바르셀로나에서 발렌시아로 가는 길.', '']);
  assert.match(mv.tags, /#바르셀로나 #발렌시아 #이동중$/);
  assert.equal(draftFor(ms[4]).body, '12월 17일 오후 10:00, 발렌시아 일정 중 이동하는 길.');
  assert.deepEqual([draftFor(ms[1]).title, draftFor(ms[1]).body], ['바르셀로나 시내', '12월 17일 오후 1:00, 바르셀로나 시내.']);
  assert.deepEqual([recommendCount(ms[2]), recommendCount(ms[0])], [2, 4]);
  assert.deepEqual(routeOf('2026-12-17'), ['바르셀로나', '발렌시아']); assert.deepEqual(routeOf('2027-01-01'), []);
  const lone = groupMoments([ph('2026-12-24T09:00')])[0];             // 일정 도시도 없으면 출발·도착 없이
  assert.deepEqual([placeLabel(lone), draftFor(lone).body], ['이동 중', '12월 24일 오전 9:00, 이동하는 길.']);
});

test('대표 관광지 체크리스트: 그날 일정 중 사진 위치로 알 수 있는 명소마다 사진 수·게시 여부', () => {
  const ms = groupMoments([ph('2026-12-17T10:00', { city: '바르셀로나', spot: '성 가족 성당' }), ph('2026-12-17T10:05', { city: '바르셀로나', spot: '성 가족 성당' })]);
  assert.deepEqual(dayChecklist(2, ms, [{ day: 2, place: '구엘 공원' }]), [{ name: '성 가족 성당', photos: 2, posted: false }, { name: '구엘 공원', photos: 0, posted: true }]);
  assert.ok(!dayChecklist(4, [], []).some(c => c.name === '플라멩코 공연'));   // 위치로 알 수 없는 일정은 빼고
  assert.deepEqual(DAY_PLACES[2], ['성 가족 성당', '구엘 공원', '발렌시아']);
  assert.equal(isPosted(ms[0], [{ day: 2, place: '성 가족 성당' }]), true);
  assert.equal(isPosted(ms[0], [{ day: 3, place: '성 가족 성당' }]), false);
});

test('위치 추정: 20분 안 가장 가까운 GPS 사진(가족 누구든), 앞뒤가 다르면 같은 도시까지만, 올린 시각 사진은 안 함, 묶음·초안에 (추정)', async () => {
  const { inferPlaces, INFER_MIN } = await import('../journal/moments.js');
  assert.equal(INFER_MIN, 20);
  const S = { city: '바르셀로나', spot: '성 가족 성당' }, G = { city: '바르셀로나', spot: '구엘 공원' };
  const r = inferPlaces([
    ph('2026-12-17T10:00', { n: 'a', ...S, by: '아빠' }),
    ph('2026-12-17T10:15', { n: 'b', by: '엄마' }),                   // 15분 전 성당 → 성당(추정)
    ph('2026-12-17T10:40', { n: 'c' }),                               // 앞 40분·뒤 25분 → 그대로
    ph('2026-12-17T11:20', { n: 'd' }),                               // 앞 11:05 구엘(15분), 뒤 없음(12:00은 40분) → 구엘
    ph('2026-12-17T11:05', { n: 'e', ...G }),
    ph('2026-12-17T11:12', { n: 'f' }),                               // 앞 구엘 7분, 뒤 없음 → 구엘
    ph('2026-12-17T10:20', { n: 'g', taken_source: 'upload' }),       // 올린 시각 → 추정 안 함
    ph('2026-12-17T12:00', { n: 'h', city: '바르셀로나', spot: '까사 밀라' }),
    ph('2026-12-17T12:08', { n: 'i' }),                               // 앞 밀라 8분, 뒤 바뜨요 7분 → 서로 달라 도시까지만
    ph('2026-12-17T12:15', { n: 'j', city: '바르셀로나', spot: '까사 바뜨요' }),
    ph('2026-12-17T15:00', { n: 'k', city: '발렌시아' }),
    ph('2026-12-17T14:50', { n: 'l' }), ph('2026-12-17T14:45', { n: 'm', city: '바르셀로나' })  // 앞뒤 도시가 다름 → 추정 안 함
  ]);
  const by = n => r.find(p => p.path.endsWith('_' + n + '.jpg'));
  assert.deepEqual([by('b').spot, by('b').inferred], ['성 가족 성당', true]);
  assert.equal(by('c').city, null);
  assert.deepEqual([by('d').spot, by('f').spot], ['구엘 공원', '구엘 공원']);
  assert.equal(by('g').inferred, undefined);
  assert.deepEqual([by('i').city, by('i').spot, by('i').inferred], ['바르셀로나', null, true]);
  assert.equal(by('l').city, null);
  assert.equal(by('a').inferred, undefined);                         // GPS 사진은 그대로
  // 묶음: GPS 확인 사진이 없고 추정만 있으면 (추정)
  const [m] = groupMoments([ph('2026-12-17T10:00', { ...S }), ph('2026-12-17T10:05')]);
  assert.deepEqual([m.inferred, m.placeGuessed, placeLabel(m)], [1, false, '바르셀로나 성 가족 성당']);
  const only = groupMoments([ph('2026-12-17T10:00', { ...S }), ph('2026-12-17T13:00'), ph('2026-12-17T13:10')]).find(x => x.from === '13:00');
  assert.equal(only.city, null);                                     // 3시간 떨어지면 추정 안 함 → 이동 중
  const est = groupMoments(inferPlaces([ph('2026-12-17T10:00', { city: '바르셀로나' }), ph('2026-12-17T10:10')]).filter(p => p.inferred));
  assert.deepEqual([placeLabel(est[0]), draftFor(est[0]).title, draftFor(est[0]).body], ['바르셀로나 시내(추정)', '바르셀로나 시내(추정)', '12월 17일 오전 10:10, 바르셀로나 시내(추정).']);
});

test('갤러리 장소별 보기: 시간순 묶음, 날 바뀌는 첫 묶음에 일차 머리, 위치 추정 표시, 시각 모르는 사진은 끝에', async () => {
  const { placeGroups } = await import('../journal/moments.js');
  const gal = ['a', 'b', 'c', 'd', 'e', 'z'].map(k => ({ path: k, by: '엄마' }));
  const info = new Map([
    ['a', { taken_at: '2026-12-17T10:00', taken_source: 'exif', city: '바르셀로나', spot: '성 가족 성당' }],
    ['b', { taken_at: '2026-12-17T10:10', taken_source: 'exif', city: null, spot: null }],
    ['c', { taken_at: '2026-12-17T13:00', taken_source: 'exif', city: '바르셀로나', spot: '구엘 공원' }],
    ['d', { taken_at: '2026-12-18T09:00', taken_source: 'exif', city: null, spot: null }],
    ['e', { taken_at: '2026-12-18T12:00', taken_source: 'exif', city: '발렌시아', spot: null }]
  ]);
  const g = placeGroups(gal, info);
  assert.deepEqual(g.map(x => x.photos.map(p => p.path).join('')), ['ab', 'c', 'd', 'e', 'z']);
  assert.equal(g[0].photos[0], gal[0]);                         // 갤러리 사진 객체 그대로(별·하트·올린 사람 유지)
  assert.ok(g[0].head && !g[1].head && g[2].head && !g[3].head); // 날이 바뀔 때만 일차 머리
  assert.match(g[0].title, /^10:00~10:10 · 바르셀로나 성 가족 성당$/);
  assert.match(g[2].title, /이동 중/);
  assert.match(g[3].title, /발렌시아 시내/);
  assert.equal(g[4].key, 'rest'); assert.equal(g[4].count, 1);
});

test('주제별 초안: 한 장소를 실외·실내·음식·기타로 나누고(2장 미만은 기타), 이동 중은 그대로, 게시 판정은 제목의 주제로', async () => {
  const { splitThemes, draftFor, isPosted, momentLabel } = await import('../journal/moments.js');
  const s = { city: '바르셀로나', spot: '성 가족 성당' };
  const ms = groupMoments([ph('2026-12-17T10:00', { ...s, n: 'a', theme: '실외' }), ph('2026-12-17T10:05', { ...s, n: 'b', theme: '실외' }),
    ph('2026-12-17T10:20', { ...s, n: 'c', theme: '실내' }), ph('2026-12-17T10:25', { ...s, n: 'd', theme: '실내' }),
    ph('2026-12-17T10:30', { ...s, n: 'e', theme: '음식' }), ph('2026-12-17T10:40', { ...s, n: 'f', theme: null })]);
  const parts = splitThemes(ms[0]);
  assert.deepEqual(parts.map(m => [m.theme, m.photos.length, m.from, m.to]), [['실외', 2, '10:00', '10:05'], ['실내', 2, '10:20', '10:25'], ['기타', 2, '10:30', '10:40']]);
  const d = draftFor(parts[1]);
  assert.equal(d.title, '성 가족 성당 · 실내'); assert.match(d.body, /성 가족 성당 실내\./); assert.equal(d.place, '성 가족 성당');
  assert.match(momentLabel(parts[0]), / · 실외 · 사진 2장$/);
  assert.match(draftFor(parts[2]).body, /성 가족 성당\.\n/);   // 기타는 본문에 주제를 쓰지 않는다
  assert.equal(isPosted(parts[0], [{ day: 2, place: '성 가족 성당', title: '성 가족 성당 · 실외' }]), true);
  assert.equal(isPosted(parts[1], [{ day: 2, place: '성 가족 성당', title: '성 가족 성당 · 실외' }]), false);
  // 한 주제뿐이면 나누지 않는다, 이동 중은 나누지 않는다
  const one = groupMoments([ph('2026-12-17T10:00', { ...s, n: 'a', theme: '실외' }), ph('2026-12-17T10:05', { ...s, n: 'b', theme: '실내' })]);
  assert.deepEqual(splitThemes(one[0]).map(m => m.theme), [undefined]);
  const mv = groupMoments([ph('2026-12-17T10:00', { n: 'a', theme: '실외' }), ph('2026-12-17T10:05', { n: 'b', theme: '실내' }), ph('2026-12-17T10:06', { n: 'c', theme: '실내' }), ph('2026-12-17T10:07', { n: 'e', theme: '실외' })]);
  assert.equal(splitThemes(mv[0]).length, 1);
});

test('초안 장소 소개: 사이트 관광지 카드 글 그대로(그날 카드 먼저), 다음 일정은 일정표 순서·마지막이면 내일 첫 곳, 이동 중·추정은 소개 없음', async () => {
  const { draftFor, placeInfo, nextStop } = await import('../journal/moments.js');
  const info = [{ d: 2, c: '바르셀로나', n: '성 가족 성당(사그라다 파밀리아)', t: '가우디 소개' }, { d: 2, c: '바르셀로나', n: '구엘 공원', t: '구엘 소개' },
    { d: 2, c: '발렌시아', n: '발렌시아(숙박)', t: '발렌시아 소개' }, { d: 4, c: '세비야', n: '세비야 대성당과 히랄다 탑', t: '세비야 소개' }];
  const spot = (sp, city, t = '2026-12-17T11:00') => groupMoments([ph(t, { city, spot: sp })])[0];
  assert.equal(draftFor(spot('성 가족 성당', '바르셀로나'), info).body, '12월 17일 오전 11:00, 바르셀로나 성 가족 성당.\n\n가우디 소개\n\n다음 일정: 구엘 공원');
  assert.equal(nextStop(spot('구엘 공원', '바르셀로나')), '다음 일정: 발렌시아');
  const vlc = spot(null, '발렌시아', '2026-12-17T20:00');
  assert.equal(placeInfo(vlc, info), '발렌시아 소개');
  assert.equal(nextStop(vlc), '내일 일정: 알함브라 궁전');
  assert.equal(placeInfo(spot('세비야 대성당', '세비야', '2026-12-19T15:00'), info), '세비야 소개');
  assert.equal(placeInfo(spot(null, '바르셀로나'), info), '');                 // 바르셀로나 시내 카드는 없다
  assert.equal(placeInfo({ ...spot('구엘 공원', '바르셀로나'), placeGuessed: true }, info), '');
  assert.equal(draftFor(spot('구엘 공원', '바르셀로나')).body.includes('소개'), false); // 카드가 없으면 소개 없이
  assert.match(fs.readFileSync(new URL('../spain/index.html', import.meta.url), 'utf8'), /window\.TOUR_PLACES=PLACES;/);
});
