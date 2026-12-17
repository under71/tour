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
    'https://api.open-meteo.com/v1/forecast?latitude=39.47&longitude=-0.376&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&hourly=temperature_2m,precipitation_probability,wind_speed_10m&timezone=Europe%2FMadrid&start_date=2026-12-16&end_date=2026-12-24');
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

test('Open-Meteo URL: hourly 기온·비 확률·바람 포함, daily/timezone/기간 유지', () => {
  for (const d of D.DAYS) {
    const u = new URL(D.dayUrl(d));
    assert.equal(u.searchParams.get('hourly'), 'temperature_2m,precipitation_probability,wind_speed_10m');
    assert.equal(u.searchParams.get('daily'), 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max');
    assert.equal(u.searchParams.get('timezone'), d.tz);
    assert.equal(u.searchParams.get('start_date'), '2026-12-16');
    assert.equal(u.searchParams.get('end_date'), '2026-12-24');
  }
});

test('시간대별 값 추출(pickHourly): 09~19시 2시간 간격, 빈 값 null', () => {
  assert.deepEqual(D.TOUR_HOURS, [9, 11, 13, 15, 17, 19]);
  const time = [], temp = [], pop = [], wind = [];
  for (const day of ['2026-12-16', '2026-12-17']) for (let h = 0; h < 24; h++) {
    time.push(`${day}T${String(h).padStart(2, '0')}:00`);
    const k = day === '2026-12-17' ? 100 : 0;
    temp.push(k + h + 0.4); pop.push(h === 13 ? null : h); wind.push(h === 15 ? undefined : k + h * 2);
  }
  const j = { hourly: { time, temperature_2m: temp, precipitation_probability: pop, wind_speed_10m: wind } };
  const s = D.pickHourly(j, '2026-12-17');
  assert.equal(s.length, 6);
  assert.deepEqual(s.map(x => x.hour), [9, 11, 13, 15, 17, 19]);
  assert.deepEqual(s[0], { hour: 9, temp: 109.4, pop: 9, wind: 118 });   // 같은 날짜의 09시만(전날 값 섞이지 않음)
  assert.deepEqual(s[5], { hour: 19, temp: 119.4, pop: 19, wind: 138 });
  assert.equal(s[2].pop, null);   // null → null
  assert.equal(s[3].wind, null);  // undefined → null
  assert.equal(D.fmt(s[2].pop), '—');
  assert.equal(D.pickHourly(j, '2026-12-16')[0].temp, 9.4);
  // 날짜 없음/hourly 없음/빈 응답 → 6칸 모두 null (daily 는 정상일 수 있음: 부분 실패 허용)
  const empty = [9, 11, 13, 15, 17, 19].map(hour => ({ hour, temp: null, pop: null, wind: null }));
  assert.deepEqual(D.pickHourly(j, '2026-12-24'), empty);
  assert.deepEqual(D.pickHourly({ daily: { time: ['2026-12-17'] } }, '2026-12-17'), empty);
  assert.deepEqual(D.pickHourly(null, '2026-12-17'), empty);
  // 배열 일부 누락(키 없음)
  assert.deepEqual(D.pickHourly({ hourly: { time } }, '2026-12-17')[0], { hour: 9, temp: null, pop: null, wind: null });
});

test('대시보드 UI: 시간대별 스트립(제목·현지 시각·6열)과 로딩/실패 초기화', () => {
  const src = read('spain/dashboard.js');
  assert.ok(src.includes("' · 낮 투어 시간대별 (현지 시각)"));
  assert.ok(src.includes('data-k="hourly"'));
  assert.ok(src.includes('grid-template-columns:repeat(6,minmax(0,1fr))'));
  assert.ok(/splitHourly\(j, same \? j : je, d\.date, wp\.c, ev\.c\)/.test(src), '캐시된 같은 응답에서 시간대 값 사용(낮/저녁 분리)');
  assert.equal((src.match(/fetch\(/g) || []).length, 1, '추가 네트워크 요청 없음');
  // 기존 daily 카드 3개 유지
  for (const t of ['비 올 확률', '기온 최저/최고', '바람 최대']) assert.ok(src.includes('<b>' + t + '</b>'), t);
});

test('폴리라인: 묶음별 방문지 순서선, 숙소는 가까울 때만 끝에 연결(1~7일차)', () => {
  // 2일차: 발렌시아 숙소(300km+)로는 선을 긋지 않음
  const p2 = D.routePoints(D.DAYS[1]);
  assert.deepEqual(p2, [[D.DAYS[1].stops[0].p, D.DAYS[1].stops[1].p]]);
  assert.ok(!p2.flat().some(q => q === D.DAYS[1].hotel.p));
  // 3일차: 그라나다 숙소가 가까움 → 방문지 3곳 뒤에 숙소
  const p3 = D.routePoints(D.DAYS[2]);
  assert.equal(p3.length, 1);
  assert.equal(p3[0].length, 4);
  assert.deepEqual(p3[0].at(-1), D.DAYS[2].hotel.p);
  // 4일차: 론다(단독) 선 없음, 세비야 3곳 → 세비야 숙소
  const p4 = D.routePoints(D.DAYS[3]);
  assert.equal(p4.length, 1);
  assert.deepEqual(p4[0], [...D.DAYS[3].stops.slice(1).map(s => s.p), D.DAYS[3].hotel.p]);
  // 5일차: 마드리드 숙소는 톨레도에서 멀어 제외 → 톨레도 두 곳만
  assert.deepEqual(D.routePoints(D.DAYS[4]), [[D.DAYS[4].stops[1].p, D.DAYS[4].stops[2].p]]);
  // 6일차: 마드리드 3곳 선 + 필라르 → 사라고사 숙소, 두 도시 사이는 잇지 않음
  const p6 = D.routePoints(D.DAYS[5]);
  assert.equal(p6.length, 2);
  assert.deepEqual(p6[0], D.DAYS[5].stops.slice(0, 3).map(s => s.p));
  assert.deepEqual(p6[1], [D.DAYS[5].stops[3].p, D.DAYS[5].hotel.p]);
  // 7일차: 몬세라트 1곳, 바르셀로나 숙소 35km → 선 없음
  assert.deepEqual(D.routePoints(D.DAYS[6]), []);
  // 8일차(기내 숙박): 방문지만, 숙소 안 붙음
  const p8 = D.routePoints(D.DAYS[7]);
  assert.equal(p8.length, 1);
  assert.equal(p8[0].length, D.DAYS[7].stops.length);
  // 모든 선의 인접 점은 NEAR_KM 이내(먼 도시 간 선 금지)
  for (const d of D.DAYS) for (const ln of D.routePoints(d))
    for (let i = 1; i < ln.length; i++) assert.ok(D.distKm(ln[i - 1], ln[i]) <= D.NEAR_KM, `${d.day}일차 선 길이`);
});

test('거리 계산(하버사인)', () => {
  assert.equal(D.distKm([41.4, 2.17], [41.4, 2.17]), 0);
  const bv = D.distKm(D.DAYS[1].stops[0].p, D.DAYS[1].hotel.p); // 성 가족 성당 → 발렌시아 숙소
  assert.ok(bv > 290 && bv < 320, String(bv));
  const sg = D.distKm(D.DAYS[1].stops[0].p, D.DAYS[1].stops[1].p); // 성당 → 구엘 공원 약 2km
  assert.ok(sg > 1.5 && sg < 2.5, String(sg));
});

test('클러스터링: 두 도시로 갈리는 날만 묶음 2개', () => {
  const labels = d => D.clusterStops(d.stops).map(c => c.label);
  const idx = d => D.clusterStops(d.stops).map(c => c.idx);
  assert.deepEqual(labels(D.DAYS[3]), ['론다', '세비야']);
  assert.deepEqual(idx(D.DAYS[3]), [[0], [1, 2, 3]]);
  assert.deepEqual(labels(D.DAYS[4]), ['콘수에그라', '톨레도']);
  assert.deepEqual(idx(D.DAYS[4]), [[0], [1, 2]]);
  assert.deepEqual(labels(D.DAYS[5]), ['마드리드', '사라고사']);
  assert.deepEqual(idx(D.DAYS[5]), [[0, 1, 2], [3]]);
  for (const n of [1, 2, 3, 7, 8, 9]) assert.equal(D.clusterStops(D.DAYS[n - 1].stops).length, 1, `${n}일차 단일 묶음`);
  // 순서와 무관하게 가까운 점은 같은 묶음, 모든 스톱이 정확히 한 번씩 들어감
  const mixed = [{ n: 'a', p: [40.41, -3.70] }, { n: 'b', p: [41.65, -0.88] }, { n: 'c', p: [40.42, -3.71] }];
  assert.deepEqual(D.clusterStops(mixed).map(c => c.idx), [[0, 2], [1]]);
  for (const d of D.DAYS) {
    const all = D.clusterStops(d.stops).flatMap(c => c.idx).sort((a, b) => a - b);
    assert.deepEqual(all, d.stops.map((_, i) => i));
  }
});

test('미니맵 포커스: 숙소 제외, 첫 관광 묶음 기본, 전환 버튼', () => {
  // 2일차: 성 가족 성당·구엘 공원만 맞춤, 발렌시아 숙소는 핀/범위 모두 제외, 버튼 없음
  const v2 = D.mapView(D.DAYS[1]);
  assert.deepEqual(v2.fit, [D.DAYS[1].stops[0].p, D.DAYS[1].stops[1].p]);
  assert.equal(v2.showHotel, false);
  assert.deepEqual(v2.tabs, []);
  const lat = v2.fit.map(p => p[0]), lon = v2.fit.map(p => p[1]);
  assert.ok(Math.min(...lat) > 41.39 && Math.max(...lat) < 41.42 && Math.min(...lon) > 2.14 && Math.max(...lon) < 2.18, '바르셀로나 시내 범위');
  for (const [w, h] of [[700, 360], [1040, 360], [340, 280]]) {
    const z = D.fitZoom(v2.fit, w, h);
    assert.ok(z >= 12 && z <= 14, `2일차 줌 ${z} (${w}x${h})`);
  }
  // 4일차: 기본 론다, 세비야로 전환, 숙소(세비야)는 표시
  const v4 = D.mapView(D.DAYS[3]);
  assert.deepEqual(v4.tabs, ['론다', '세비야']);
  assert.equal(v4.focus, 0);
  assert.deepEqual(v4.fit, [D.DAYS[3].stops[0].p]);
  assert.equal(v4.showHotel, true);
  assert.equal(v4.hotelCluster, 1);
  const v4s = D.mapView(D.DAYS[3], 1);
  assert.deepEqual(v4s.fit, D.DAYS[3].stops.slice(1).map(s => s.p));
  assert.ok(!v4s.fit.includes(D.DAYS[3].hotel.p), '숙소는 맞춤 대상 아님');
  assert.ok(D.fitZoom(v4s.fit, 700, 360) >= 13);
  // 5일차: 콘수에그라 → 톨레도, 마드리드 숙소는 지도 밖
  const v5 = D.mapView(D.DAYS[4]);
  assert.deepEqual(v5.tabs, ['콘수에그라', '톨레도']);
  assert.deepEqual(v5.fit, [D.DAYS[4].stops[0].p]);
  assert.equal(v5.showHotel, false);
  assert.deepEqual(D.mapView(D.DAYS[4], 1).fit, D.DAYS[4].stops.slice(1).map(s => s.p));
  // 6일차: 마드리드 기본, 사라고사 전환(숙소 근처 → 표시)
  const v6 = D.mapView(D.DAYS[5]);
  assert.deepEqual(v6.tabs, ['마드리드', '사라고사']);
  assert.deepEqual(v6.fit, D.DAYS[5].stops.slice(0, 3).map(s => s.p));
  assert.ok(D.fitZoom(v6.fit, 700, 360) >= 13);
  assert.deepEqual(D.mapView(D.DAYS[5], 1).fit, [D.DAYS[5].stops[3].p]);
  assert.equal(v6.hotelCluster, 1);
  // 범위 밖 포커스는 첫 묶음으로
  assert.equal(D.mapView(D.DAYS[5], 9).focus, 0);
  assert.equal(D.mapView(D.DAYS[5], -1).focus, 0);
  // 7일차: 몬세라트, 바르셀로나 숙소 35km → 숙소 핀 없음
  assert.equal(D.mapView(D.DAYS[6]).showHotel, false);
  // 3·8일차: 숙소 근처 → 핀 표시
  assert.equal(D.mapView(D.DAYS[2]).showHotel, true);
  assert.equal(D.mapView(D.DAYS[7]).showHotel, true);
  // 어떤 날도 맞춤 범위에 숙소 좌표가 섞이지 않음(방문지와 같은 좌표인 9일차 제외)
  for (const d of D.DAYS.slice(0, 8)) for (let k = 0; k < D.mapView(d).clusters.length; k++)
    assert.ok(!D.mapView(d, k).fit.includes(d.hotel.p), `${d.day}일차`);
});

test('줌 계산(fitZoom): 단일 점·최대 줌·넓은 범위', () => {
  assert.equal(D.fitZoom([[41.59, 1.84]], 700, 360), 13);
  assert.equal(D.fitZoom([[37.176, -3.588], [37.1768, -3.5835]], 700, 360), 15); // maxZoom 클램프
  // 예전 동작(바르셀로나 + 발렌시아 숙소 전체)은 줌 7 이하 → 새 동작과 확연히 다름
  assert.ok(D.fitZoom([...D.DAYS[1].stops.map(s => s.p), D.DAYS[1].hotel.p], 700, 360) <= 7);
});

test('spain/index.html 대시보드 마크업', () => {
  const h = read('spain/index.html');
  const top = h.indexOf('</header>'), sec = h.indexOf('<section id="dashboard">'), jump = h.indexOf('<nav class="jump"');
  assert.ok(top > 0 && sec > top && jump > sec, 'header → dashboard → nav.jump 순서');
  assert.ok(/<figure class="dbanner"><img src="\.\.\/assets\/sagrada-exterior\.jpg\?v=[^"]+"/.test(h), '대문은 전경 사진');
  assert.ok(!/<figure class="dbanner"><img src="\.\.\/assets\/sagrada\.jpg/.test(h), '대문에 천장 사진 금지');
  assert.ok(h.includes('"sagrada"'), '방문지 카드는 기존 sagrada.jpg 유지');
  assert.ok(h.includes('id="dashchips"') && h.includes('id="dashpanel"'));
  assert.ok(/<nav class="jump"[\s\S]*?<a href="#dashboard">대시보드<\/a><a href="#map">/.test(h));
  assert.ok(/<script defer src="dashboard\.js\?v=[^"]+"><\/script>/.test(h));
  assert.ok(!/@[a-z0-9-]+\.(com|kr|net)/i.test(read('spain/dashboard.js')), '이메일 없음');
});

test('대문 전경 사진 파일과 출처', () => {
  const buf = readFileSync(new URL('../assets/sagrada-exterior.jpg', import.meta.url));
  assert.ok(buf[0] === 0xff && buf[1] === 0xd8, 'JPEG');
  assert.ok(buf.length < 600 * 1024, '웹용 크기');
  readFileSync(new URL('../assets/sagrada.jpg', import.meta.url)); // 기존 파일 유지
  const cr = JSON.parse(read('assets/credits.json'));
  const e = cr.find(x => x.file === 'assets/sagrada-exterior.jpg');
  assert.ok(e && e.creator && e.license && e.page.startsWith('https://commons.wikimedia.org/wiki/File:'));
  assert.ok(e.width > e.height, '가로 사진');
  assert.ok(cr.some(x => x.file === 'assets/sagrada.jpg'));
  assert.ok(read('spain/index.html').includes(e.page), '페이지 출처 표기');
});

test('날씨 기준 도시: 낮 관광 도시(카드·09~17시) / 숙박 도시(19시)', () => {
  const day = n => D.DAYS[n - 1];
  const dayC = (n, f) => D.wxPoint(day(n), f).c;
  // 일차별 낮 관광 도시(기본 = 첫 관광 묶음) / 저녁 숙박 도시
  const exp = { 1: ['바르셀로나', '바르셀로나'], 2: ['바르셀로나', '발렌시아'], 3: ['그라나다', '그라나다'],
    4: ['론다', '세비야'], 5: ['콘수에그라', '마드리드'], 6: ['마드리드', '사라고사'], 7: ['몬세라트', '바르셀로나'],
    8: ['바르셀로나', '바르셀로나'], 9: ['인천', '인천'] };
  for (const [n, [dc, ec]] of Object.entries(exp)) {
    assert.equal(dayC(+n), dc, n + '일차 낮');
    assert.equal(D.eveningPoint(day(+n)).c, ec, n + '일차 저녁');
  }
  // 두 도시 날: 지도 지역 전환 순서와 같은 낮 도시
  for (const n of [4, 5, 6]) assert.deepEqual(day(n).dayWx.map(x => x.c), D.mapView(day(n)).tabs, n + '일차 지역 순서');
  assert.equal(dayC(4, 1), '세비야'); assert.equal(dayC(5, 1), '톨레도'); assert.equal(dayC(6, 1), '사라고사');
  assert.equal(dayC(6, 9), '마드리드', '범위 밖 포커스 → 첫 도시');
  // 낮 관광 도시 좌표는 그날 관광지 근처(40km 이내)
  for (const d of D.DAYS.slice(0, 8)) {
    const cs = D.clusterStops(d.stops);
    d.dayWx.forEach((w, k) => assert.ok(cs[Math.min(k, cs.length - 1)].pts.some(p => D.distKm(p, w.p) < 40), d.day + '일차 ' + w.c));
  }
  // 2일차: 카드·낮 URL = 바르셀로나 좌표, 저녁 URL = 발렌시아 좌표
  const d2 = day(2), w2 = D.wxPoint(d2), e2 = D.eveningPoint(d2);
  assert.deepEqual(w2.p, [41.387, 2.170]);
  assert.ok(D.pointUrl(w2, d2.tz).includes('latitude=41.387&longitude=2.17&'));
  assert.ok(D.pointUrl(e2, d2.tz).includes('latitude=39.47&longitude=-0.376&'));
  assert.notEqual(D.pointKey(w2, d2.tz), D.pointKey(e2, d2.tz));
  assert.equal(D.pointKey(D.wxPoint(day(1)), 'Europe/Madrid'), D.pointKey(w2, 'Europe/Madrid'), '1·2일차 바르셀로나 캐시 공유');
});

test('splitHourly: 09~17시 낮 도시 응답, 19시만 저녁 도시 응답', () => {
  const mk = base => ({ hourly: { time: Array.from({ length: 24 }, (_, h) => '2026-12-17T' + String(h).padStart(2, '0') + ':00'),
    temperature_2m: Array.from({ length: 24 }, (_, h) => base + h), precipitation_probability: Array(24).fill(base),
    wind_speed_10m: Array(24).fill(base) } });
  const bcn = mk(100), vlc = mk(500);
  const s = D.splitHourly(bcn, vlc, '2026-12-17', '바르셀로나', '발렌시아');
  assert.deepEqual(s.map(x => x.hour), [9, 11, 13, 15, 17, 19]);
  for (const x of s.slice(0, 5)) { assert.equal(x.city, '바르셀로나'); assert.equal(x.evening, false); assert.equal(x.temp, 100 + x.hour); assert.equal(x.pop, 100); }
  assert.deepEqual(s[5], { hour: 19, temp: 519, pop: 500, wind: 500, city: '발렌시아', evening: true });
  // 저녁 응답 실패(null) → 19시만 null, 낮 칸 정상
  const f = D.splitHourly(bcn, null, '2026-12-17', '바르셀로나', '발렌시아');
  assert.equal(f[5].temp, null); assert.equal(f[0].temp, 109);
});

test('대시보드 UI: 카드·스트립에 기준 도시 표기, 저녁 칸 분리', () => {
  const src = read('spain/dashboard.js');
  assert.ok(src.includes('data-k="cc"'), '카드마다 기준 도시');
  assert.ok(src.includes("'낮 관광 ' + esc(wp.c) + ' 기준'"));
  assert.ok(src.includes("'<span class=\"c\">저녁 ' + esc(eve) + '</span>'"), '19시 칸 저녁 도시명');
  assert.ok(/function setFocus[\s\S]*?loadWx\(DAYS\[cur - 1\]\)/.test(src), '지역 전환 시 낮 도시 날씨도 전환');
  assert.ok(/getWeather\(ev, d\.tz\)/.test(src) && /getWeather\(wp, d\.tz\)/.test(src));
});
