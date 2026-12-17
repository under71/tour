import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../spain/dashboard.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('1~9일차 날짜·숙소 데이터', () => {
  assert.equal(D.DAYS.length, 9);
  D.DAYS.forEach((d, i) => {
    assert.equal(d.day, i + 1);
    assert.equal(d.date, `2026-12-${16 + i}`);
    assert.ok(d.stops.length >= 1, `${d.day}일차 방문지`);
    assert.ok(d.transport && d.hotel && d.wx.length === 2);
    for (const p of [...d.stops.map(s => s.p), d.hotel.p, d.wx]) {
      assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), `${d.day}일차 좌표 숫자`);
    }
  });
  const hotels = D.DAYS.map(d => d.hotel.name);
  assert.deepEqual(hotels.slice(0, 7), ['알렉상드르 피라 콩그레스', '유로스타스 악테온', '옥시덴탈 그라나다',
    'AC 호텔 세비야 포럼', '유로스타스 푸에르타 마드리드', '에우로스타스 레이 페르난도', '호텔 HCC 리헨테']);
  D.DAYS.slice(0, 7).forEach(d => assert.equal(d.hotel.status, '확정'));
  assert.equal(D.DAYS[7].hotel.name, '기내 숙박');
  assert.deepEqual(D.DAYS[7].hotel.p, [41.3936, 2.1616]); // HCC 리헨테 근처
  assert.equal(D.DAYS[8].hotel.name, '숙소 없음');
  assert.deepEqual(D.DAYS[8].hotel.p, [37.46, 126.441]);
  assert.deepEqual(D.DAYS[1].stops[0].p, [41.4036, 2.1744]);
});

test('Open-Meteo URL 구성', () => {
  assert.equal(D.dayUrl(D.DAYS[1]),
    'https://api.open-meteo.com/v1/forecast?latitude=39.47&longitude=-0.376&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FMadrid&start_date=2026-12-16&end_date=2026-12-24');
  const u9 = D.dayUrl(D.DAYS[8]);
  assert.ok(u9.includes('latitude=37.46&longitude=126.441'));
  assert.ok(u9.includes('timezone=Asia%2FSeoul'));
  // 같은 도시(바르셀로나 1·7·8일차 중 1·7)는 같은 캐시 키
  assert.equal(D.weatherKey(D.DAYS[0]), D.weatherKey(D.DAYS[6]));
  assert.notEqual(D.weatherKey(D.DAYS[0]), D.weatherKey(D.DAYS[8]));
});

test('날씨 코드 라벨', () => {
  assert.equal(D.weatherLabel(0), '맑음');
  assert.equal(D.weatherLabel(3), '흐림');
  assert.equal(D.weatherLabel(63), '비');
  assert.equal(D.weatherLabel(95), '뇌우');
  assert.equal(D.weatherLabel(null), '—');
  assert.equal(D.weatherLabel(12345), '—');
});

test('오늘 일차 계산(Europe/Madrid, 클램프)', () => {
  assert.deepEqual(D.todayDay(new Date('2026-12-01T12:00:00Z')), { day: 1, inTrip: false });
  assert.deepEqual(D.todayDay(new Date('2026-12-17T12:00:00Z')), { day: 2, inTrip: true });
  // 12/17 23:30 UTC = 12/18 00:30 마드리드
  assert.deepEqual(D.todayDay(new Date('2026-12-17T23:30:00Z')), { day: 3, inTrip: true });
  assert.deepEqual(D.todayDay(new Date('2027-01-05T12:00:00Z')), { day: 9, inTrip: false });
});

test('?day= 파싱', () => {
  assert.equal(D.parseDay('?day=4'), 4);
  assert.equal(D.parseDay('?x=1&day=9'), 9);
  assert.equal(D.parseDay('?day=0'), null);
  assert.equal(D.parseDay('?day=10'), null);
  assert.equal(D.parseDay(''), null);
});

test('일별 값 추출과 빈 값 —', () => {
  const j = { daily: { time: ['2026-12-16', '2026-12-17'], weather_code: [1, null],
    temperature_2m_min: [6.4, null], temperature_2m_max: [14.6, null],
    precipitation_probability_max: [10, null], wind_speed_10m_max: [18.2, null] } };
  assert.deepEqual(D.pickDaily(j, '2026-12-16'), { code: 1, tmin: 6.4, tmax: 14.6, pop: 10, wind: 18.2 });
  const e = D.pickDaily(j, '2026-12-17');
  assert.equal(D.fmt(e.pop), '—');
  assert.equal(D.fmt(D.pickDaily(j, '2026-12-24').tmax), '—');
  assert.equal(D.fmt(14.6), '15');
});

test('폴리라인 순서: 방문지 → 숙소(1~7일차)', () => {
  const p2 = D.routePoints(D.DAYS[1]);
  assert.equal(p2.length, 3);
  assert.deepEqual(p2.at(-1), D.DAYS[1].hotel.p);
  assert.equal(D.routePoints(D.DAYS[7]).length, D.DAYS[7].stops.length);
});

test('spain/index.html 대시보드 마크업', () => {
  const h = read('spain/index.html');
  const top = h.indexOf('</header>'), sec = h.indexOf('<section id="dashboard">'), jump = h.indexOf('<nav class="jump"');
  assert.ok(top > 0 && sec > top && jump > sec, 'header → dashboard → nav.jump 순서');
  assert.ok(h.includes('src="../assets/sagrada.jpg"'));
  assert.ok(h.includes('id="dashchips"') && h.includes('id="dashpanel"'));
  assert.ok(/<nav class="jump"[\s\S]*?<a href="#dashboard">대시보드<\/a><a href="#map">/.test(h));
  assert.ok(/<script defer src="dashboard\.js\?v=[^"]+"><\/script>/.test(h));
  assert.ok(!/@[a-z0-9-]+\.(com|kr|net)/i.test(read('spain/dashboard.js')), '이메일 없음');
});
