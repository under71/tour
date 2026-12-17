/* 일자별 대시보드 — tour.lupa.kr/spain
   classic script(IIFE), 외부 의존성 없음. window.L(Leaflet)이 있으면 지도, 없으면 핀 목록.
   Node 테스트용: module.exports 로 순수 함수/데이터를 노출한다(브라우저에는 영향 없음). */
(function (root) {
  'use strict';

  var START = '2026-12-16', END = '2026-12-24';
  var C = {
    bcn: [41.387, 2.170], vlc: [39.470, -0.376], grx: [37.177, -3.599], svq: [37.389, -5.985],
    mad: [40.417, -3.704], zaz: [41.649, -0.889], icn: [37.460, 126.441]
  };
  /* 호텔 좌표(도시 내 근사) */
  var H = {
    fira: [41.3566, 2.1262], acteon: [39.4640, -0.3480], occ: [37.1705, -3.6020],
    forum: [37.4040, -5.9580], puerta: [40.4380, -3.6180], fernando: [41.6290, -0.9850],
    regente: [41.3936, 2.1616]
  };

  /* 기존 페이지 DAYS/HOTELS 와 일치하는 9일 데이터 */
  var DAYS = [
    { day: 1, date: '2026-12-16', title: '바르셀로나 도착', route: '인천 → 바르셀로나',
      city: '바르셀로나', wx: C.bcn, tz: 'Europe/Madrid',
      transport: '인천 → 바르셀로나 직항, 공항 → 호텔 버스',
      stops: [{ n: '바르셀로나 엘프라트 공항', p: [41.2974, 2.0833] }],
      hotel: { name: '알렉상드르 피라 콩그레스', city: '바르셀로나', status: '확정', p: H.fira } },
    { day: 2, date: '2026-12-17', title: '성 가족 성당 · 구엘 공원', route: '바르셀로나 → 발렌시아',
      city: '발렌시아', wx: C.vlc, tz: 'Europe/Madrid',
      transport: '버스 약 4시간',
      stops: [{ n: '성 가족 성당(사그라다 파밀리아)', p: [41.4036, 2.1744] },
              { n: '구엘 공원', p: [41.4145, 2.1527] }],
      hotel: { name: '유로스타스 악테온', city: '발렌시아', status: '확정', p: H.acteon } },
    { day: 3, date: '2026-12-18', title: '알함브라 · 헤네랄리페 · 알바이신', route: '발렌시아 → 그라나다',
      city: '그라나다', wx: C.grx, tz: 'Europe/Madrid',
      transport: '버스 약 5시간 30분',
      stops: [{ n: '알함브라 궁전', p: [37.176, -3.588] },
              { n: '헤네랄리페', p: [37.1768, -3.5835] },
              { n: '알바이신 지구', p: [37.1810, -3.5925] }],
      hotel: { name: '옥시덴탈 그라나다', city: '그라나다', status: '확정', p: H.occ } },
    { day: 4, date: '2026-12-19', title: '론다 · 세비야 · 플라멩코', route: '그라나다 → 론다 → 세비야',
      city: '세비야', wx: C.svq, tz: 'Europe/Madrid',
      transport: '버스 3시간 15분 + 1시간 45분',
      stops: [{ n: '론다 누에보 다리', p: [36.746, -5.161] },
              { n: '스페인 광장', p: [37.3772, -5.9869] },
              { n: '세비야 대성당', p: [37.3858, -5.9931] },
              { n: '플라멩코 공연', p: [37.389, -5.985] }],
      hotel: { name: 'AC 호텔 세비야 포럼', city: '세비야', status: '확정', p: H.forum } },
    { day: 5, date: '2026-12-20', title: '콘수에그라 풍차 · 톨레도', route: '세비야 → 콘수에그라 → 톨레도 → 마드리드',
      city: '마드리드', wx: C.mad, tz: 'Europe/Madrid',
      transport: '버스 4시간 30분 + 1시간 + 1시간 30분',
      stops: [{ n: '콘수에그라 풍차 언덕', p: [39.459, -3.605] },
              { n: '톨레도 대성당', p: [39.8568, -4.0237] },
              { n: '톨레도 파라도르 티타임', p: [39.8510, -4.0200] }],
      hotel: { name: '유로스타스 푸에르타 마드리드', city: '마드리드', status: '확정', p: H.puerta } },
    { day: 6, date: '2026-12-21', title: '프라도 · 왕궁 · 필라르 대성당', route: '마드리드 → 사라고사',
      city: '사라고사', wx: C.zaz, tz: 'Europe/Madrid',
      transport: '버스 약 4시간',
      stops: [{ n: '프라도 미술관', p: [40.4138, -3.6921] },
              { n: '마요르 광장', p: [40.4155, -3.7074] },
              { n: '마드리드 왕궁', p: [40.4180, -3.7143] },
              { n: '필라르 대성당', p: [41.6566, -0.8786] }],
      hotel: { name: '에우로스타스 레이 페르난도', city: '사라고사', status: '확정', p: H.fernando } },
    { day: 7, date: '2026-12-22', title: '몬세라트 수도원', route: '사라고사 → 몬세라트 → 바르셀로나',
      city: '바르셀로나', wx: C.bcn, tz: 'Europe/Madrid',
      transport: '버스 3시간 + 1시간',
      stops: [{ n: '몬세라트 수도원 · 케이블카', p: [41.593, 1.838] }],
      hotel: { name: '호텔 HCC 리헨테', city: '바르셀로나', status: '확정', p: H.regente } },
    { day: 8, date: '2026-12-23', title: '가우디 건축 · 크리스마스 마켓', route: '바르셀로나',
      city: '바르셀로나', wx: C.bcn, tz: 'Europe/Madrid',
      transport: '호텔 → 공항',
      stops: [{ n: '까사 밀라', p: [41.3953, 2.1619] },
              { n: '까사 바뜨요', p: [41.3917, 2.1649] },
              { n: '크리스마스 마켓', p: [41.3840, 2.1762] },
              { n: '람블라스', p: [41.3809, 2.1734] },
              { n: '보께리아 시장', p: [41.3817, 2.1719] },
              { n: '고딕지구', p: [41.3833, 2.1777] }],
      hotel: { name: '기내 숙박', city: '밤 비행기 출발', status: '기내', p: H.regente, pinLabel: '호텔 HCC 리헨테(출발 전)' } },
    { day: 9, date: '2026-12-24', title: '인천 도착', route: '바르셀로나 → 인천',
      city: '인천', wx: C.icn, tz: 'Asia/Seoul',
      transport: '바르셀로나 → 인천 직항',
      stops: [{ n: '인천국제공항 도착', p: [37.460, 126.441] }],
      hotel: { name: '숙소 없음', city: '여행 종료', status: '없음', p: C.icn, pinLabel: '인천공항(해산)' } }
  ];

  /* WMO weather_code → 한국어 */
  var WX = {
    0: '맑음', 1: '대체로 맑음', 2: '구름 조금', 3: '흐림', 45: '안개', 48: '안개(서리)',
    51: '약한 이슬비', 53: '이슬비', 55: '강한 이슬비', 56: '어는 이슬비', 57: '어는 이슬비',
    61: '약한 비', 63: '비', 65: '강한 비', 66: '어는 비', 67: '어는 비',
    71: '약한 눈', 73: '눈', 75: '강한 눈', 77: '싸락눈',
    80: '소나기', 81: '소나기', 82: '강한 소나기', 85: '눈 소나기', 86: '강한 눈 소나기',
    95: '뇌우', 96: '뇌우(우박)', 99: '강한 뇌우(우박)'
  };
  function weatherLabel(code) {
    if (code === null || code === undefined || code === '') return '—';
    return WX[code] || '—';
  }

  function weatherUrl(lat, lon, tz) {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max' +
      '&timezone=' + encodeURIComponent(tz || 'Europe/Madrid') +
      '&start_date=' + START + '&end_date=' + END;
  }
  function weatherKey(d) { return d.wx[0] + ',' + d.wx[1] + ',' + d.tz; }
  function dayUrl(d) { return weatherUrl(d.wx[0], d.wx[1], d.tz); }

  /* Europe/Madrid 기준 오늘 날짜(YYYY-MM-DD) */
  function madridDate(now) {
    var n = now || new Date();
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(n);
    } catch (e) { return n.toISOString().slice(0, 10); }
  }
  /* 오늘 일차(1~9 클램프)와 여행 중 여부 */
  function todayDay(now) {
    var t = madridDate(now);
    for (var i = 0; i < DAYS.length; i++) if (DAYS[i].date === t) return { day: DAYS[i].day, inTrip: true };
    return { day: t < START ? 1 : DAYS.length, inTrip: false };
  }
  function parseDay(search) {
    var m = /[?&]day=(\d+)/.exec(search || '');
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return n >= 1 && n <= DAYS.length ? n : null;
  }
  /* Open-Meteo 응답에서 해당 날짜 값 추출. 없으면 null */
  function pickDaily(json, date) {
    var out = { code: null, tmin: null, tmax: null, pop: null, wind: null };
    var dl = json && json.daily; if (!dl || !dl.time) return out;
    var i = dl.time.indexOf(date); if (i < 0) return out;
    function g(k) { var a = dl[k]; var v = a ? a[i] : null; return (v === undefined || v === null || isNaN(v)) ? null : v; }
    out.code = g('weather_code'); out.tmin = g('temperature_2m_min'); out.tmax = g('temperature_2m_max');
    out.pop = g('precipitation_probability_max'); out.wind = g('wind_speed_10m_max');
    return out;
  }
  function fmt(v) { return v === null || v === undefined ? '—' : String(Math.round(v)); }
  /* 폴리라인: 방문지 순서 → 숙소(1~7일차) */
  function routePoints(d) {
    var pts = d.stops.map(function (s) { return s.p; });
    if (d.day <= 7) pts.push(d.hotel.p);
    return pts;
  }

  var API = { DAYS: DAYS, WX: WX, START: START, END: END, weatherLabel: weatherLabel, weatherUrl: weatherUrl,
    weatherKey: weatherKey, dayUrl: dayUrl, madridDate: madridDate, todayDay: todayDay, parseDay: parseDay,
    pickDaily: pickDaily, fmt: fmt, routePoints: routePoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return;
  root.TourDashboard = API;

  /* ---------------- 브라우저 ---------------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var CSS = [
    'section#dashboard{padding-top:clamp(16px,3vw,32px)}',
    '#dashboard .dbanner{margin:0 0 22px;border-radius:14px;overflow:hidden;background:var(--surface);position:relative}',
    '#dashboard .dbanner img{display:block;width:100%;height:clamp(220px,42vw,480px);object-fit:cover}',
    '#dashboard .dbanner figcaption{position:absolute;left:0;right:0;bottom:0;padding:28px 16px 10px;font-size:14px;font-weight:700;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.6))}',
    '#dashchips{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 16px}',
    '#dashchips button{font:inherit;font-size:14px;font-weight:700;padding:8px 13px;border-radius:99px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;font-variant-numeric:tabular-nums;line-height:1.2}',
    '#dashchips button small{display:block;font-size:11px;font-weight:500;color:var(--muted)}',
    '#dashchips button[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--bg)}',
    '#dashchips button[aria-pressed="true"] small{color:inherit;opacity:.85}',
    '#dashchips .today{display:inline-block;margin-left:4px;font-size:10px;padding:1px 5px;border-radius:99px;background:var(--gold-soft);color:var(--gold);vertical-align:2px}',
    '#dashboard button:focus-visible{outline:3px solid var(--fir);outline-offset:2px}',
    '.dhead{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin-bottom:12px}',
    '.dhead h3{font-size:clamp(20px,2.6vw,26px);font-weight:900}',
    '.dhead span{color:var(--muted);font-weight:700}',
    '.dwx{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}',
    '.dwx .wcard{background:var(--surface);border-radius:12px;padding:14px 16px;border:1px solid var(--line)}',
    '.dwx .wcard b{display:block;font-size:13px;color:var(--muted)}',
    '.dwx .wcard .v{display:block;font-size:clamp(28px,5vw,44px);font-weight:900;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;margin-top:4px;white-space:nowrap}',
    '.dwx .wcard .v small{font-size:.45em;font-weight:700;color:var(--muted);margin-left:2px}',
    '@media (max-width:560px){.dwx{gap:6px}.dwx .wcard{padding:10px}}',
    '.dwxmeta{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:8px 0 16px;font-size:14px}',
    '.dwxmeta .st{font-weight:700}.dwxmeta .src{color:var(--muted);font-size:12px}',
    '.dwxmeta .err{color:var(--accent);font-weight:700}',
    '.dwxmeta button{font:inherit;font-size:13px;font-weight:700;padding:4px 12px;border-radius:99px;border:0;background:var(--accent);color:var(--bg);cursor:pointer}',
    '.dmapwrap{background:var(--surface);border-radius:12px;padding:10px;border:1px solid var(--line)}',
    '#dashmap{height:360px;border-radius:8px;background:var(--sea)}',
    '@media (max-width:600px){#dashmap{height:280px}}',
    '#dashmap.flat{height:auto;padding:12px}',
    '.dlegend{display:flex;gap:14px;font-size:13px;color:var(--muted);padding:8px 2px 0}',
    '.dlegend i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:5px;vertical-align:-1px}',
    '.dpin{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;font:900 13px/1 var(--font);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)}',
    '.dpin.h{background:var(--fir);border-radius:6px;font-size:14px}',
    '.dpinlist{margin:0;padding-left:22px;font-size:15px}',
    '.dinfo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-top:12px}',
    '@media (max-width:700px){.dinfo{grid-template-columns:minmax(0,1fr)}}',
    '.dinfo .ib{background:var(--surface);border-radius:12px;padding:14px 16px;border:1px solid var(--line)}',
    '.dinfo h4{margin:0 0 6px;font-size:13px;color:var(--muted)}',
    '.dinfo .hn{font-size:18px;font-weight:900}',
    '.dbadge{display:inline-block;font-size:12px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--fir-soft);color:var(--fir);margin-left:6px;vertical-align:2px}',
    '.dbadge.off{background:var(--gold-soft);color:var(--gold)}',
    '.dinfo ol{margin:6px 0 0;padding-left:20px}',
    '.dinfo .tr{margin-top:8px;font-size:14px}'
  ].join('\n');

  var cache = {};          // weatherKey → Promise<json> (같은 좌표 재요청 금지)
  var cur = 1, todayInfo = null, map = null, layer = null;

  function getWeather(d) {
    var k = weatherKey(d);
    if (!cache[k]) {
      cache[k] = fetch(dayUrl(d)).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
      cache[k].catch(function () { delete cache[k]; });   // 실패는 캐시하지 않음 → 재시도 가능
    }
    return cache[k];
  }

  function chipsHtml() {
    return DAYS.map(function (d) {
      var md = d.date.slice(5).replace('-', '/');
      var t = todayInfo.inTrip && todayInfo.day === d.day ? '<span class="today">오늘</span>' : '';
      return '<button type="button" data-day="' + d.day + '" aria-pressed="' + (d.day === cur) + '">' +
        d.day + '일차' + t + '<small>' + md + '</small></button>';
    }).join('');
  }

  function panelHtml(d) {
    var h = d.hotel, off = h.status !== '확정';
    return '<div class="dhead"><h3>' + d.day + '일차 · ' + esc(d.title) + '</h3><span>' +
      esc(d.date.replace(/-/g, '.')) + ' · ' + esc(d.route) + '</span></div>' +
      '<div class="dwx" aria-label="' + esc(d.city) + ' 날씨">' +
      '<div class="wcard"><b>비 올 확률</b><span class="v" data-k="pop">…</span></div>' +
      '<div class="wcard"><b>기온 최저/최고</b><span class="v" data-k="temp">…</span></div>' +
      '<div class="wcard"><b>바람 최대</b><span class="v" data-k="wind">…</span></div></div>' +
      '<div class="dwxmeta"><span class="st" data-k="st">' + esc(d.city) + ' 날씨 불러오는 중…</span>' +
      '<span class="src">날씨: Open-Meteo, 페이지 열 때 갱신</span></div>' +
      '<div class="dmapwrap"><div id="dashmap" role="region" aria-label="' + d.day + '일차 동선 지도"></div>' +
      '<div class="dlegend"><span><i style="background:var(--accent)"></i>방문지(번호 순)</span><span><i style="background:var(--fir);border-radius:3px"></i>숙소</span></div></div>' +
      '<div class="dinfo"><div class="ib"><h4>숙소</h4><div class="hn">' + esc(h.name) +
      '<span class="dbadge' + (off ? ' off' : '') + '">' + esc(h.status) + '</span></div>' +
      '<div>' + esc(h.city) + '</div><div class="tr"><b>교통</b> ' + esc(d.transport) + '</div></div>' +
      '<div class="ib"><h4>방문지</h4><ol>' + d.stops.map(function (s) { return '<li>' + esc(s.n) + '</li>'; }).join('') + '</ol></div></div>';
  }

  function setWx(panel, d, w, failed) {
    function q(k) { return panel.querySelector('[data-k="' + k + '"]'); }
    var st = q('st'); if (!st) return;
    if (failed) {
      q('pop').textContent = '—'; q('temp').textContent = '—'; q('wind').textContent = '—';
      st.innerHTML = '<span class="err">날씨를 불러오지 못했습니다</span> <button type="button" data-retry>재시도</button>';
      st.querySelector('[data-retry]').addEventListener('click', function () { loadWx(d); });
      return;
    }
    q('pop').innerHTML = fmt(w.pop) + (w.pop === null ? '' : '<small>%</small>');
    q('temp').innerHTML = fmt(w.tmin) + '/' + fmt(w.tmax) + (w.tmin === null && w.tmax === null ? '' : '<small>°C</small>');
    q('wind').innerHTML = fmt(w.wind) + (w.wind === null ? '' : '<small>km/h</small>');
    st.textContent = d.city + ' · ' + weatherLabel(w.code);
  }

  function loadWx(d) {
    var panel = document.getElementById('dashpanel');
    var st = panel.querySelector('[data-k="st"]');
    if (st) st.textContent = d.city + ' 날씨 불러오는 중…';
    getWeather(d).then(function (j) {
      if (cur === d.day) setWx(panel, d, pickDaily(j, d.date), false);
    }, function () {
      if (cur === d.day) setWx(panel, d, null, true);
    });
  }

  function drawMap(d) {
    var el = document.getElementById('dashmap'); if (!el) return;
    var L = root.L;
    if (!L) {   // Leaflet 없음 → 핀 목록 폴백
      el.className = 'flat';
      el.innerHTML = '<ol class="dpinlist">' + d.stops.map(function (s) {
        return '<li>' + esc(s.n) + ' <small>(' + s.p[0] + ', ' + s.p[1] + ')</small></li>';
      }).join('') + '</ol><p style="margin:8px 0 0"><b>숙소</b> ' + esc(d.hotel.pinLabel || d.hotel.name) + '</p>';
      return;
    }
    if (map) {   // 지도 재사용: 기존 지도 노드를 새 패널 자리로 옮김
      var mc = map.getContainer();
      if (mc !== el) { el.parentNode.replaceChild(mc, el); el = mc; }
    } else {
      map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      layer = L.layerGroup().addTo(map);
    }
    el.setAttribute('aria-label', d.day + '일차 동선 지도');
    layer.clearLayers();
    var pts = routePoints(d);
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#a8233a';
    if (pts.length > 1) L.polyline(pts, { color: accent, weight: 4, opacity: 0.8, dashArray: '6 6' }).addTo(layer);
    d.stops.forEach(function (s, i) {
      L.marker(s.p, { title: s.n, icon: L.divIcon({ className: '', html: '<span class="dpin">' + (i + 1) + '</span>', iconSize: [26, 26], iconAnchor: [13, 13] }) })
        .bindTooltip((i + 1) + '. ' + s.n).addTo(layer);
    });
    var hl = d.hotel.pinLabel || d.hotel.name;
    L.marker(d.hotel.p, { title: '숙소: ' + hl, icon: L.divIcon({ className: '', html: '<span class="dpin h">H</span>', iconSize: [26, 26], iconAnchor: [13, 13] }) })
      .bindTooltip('숙소: ' + hl).addTo(layer);
    map.invalidateSize();
    var all = d.stops.map(function (s) { return s.p; }).concat([d.hotel.p]);
    var b = L.latLngBounds(all);
    if (b.getNorthEast().equals(b.getSouthWest())) map.setView(d.hotel.p, 11);
    else map.fitBounds(b, { padding: [30, 30], maxZoom: 15 });
  }

  function select(n, push) {
    cur = n;
    var d = DAYS[n - 1];
    Array.prototype.forEach.call(document.querySelectorAll('#dashchips button'), function (b) {
      b.setAttribute('aria-pressed', String(+b.getAttribute('data-day') === n));
    });
    var panel = document.getElementById('dashpanel');
    if (map) { var mc = map.getContainer(); if (mc.parentNode) mc.parentNode.removeChild(mc); }
    panel.innerHTML = panelHtml(d);
    drawMap(d);
    loadWx(d);
    if (push && root.history && history.replaceState) {
      try {
        var u = new URL(location.href); u.searchParams.set('day', String(n));
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      } catch (e) {}
    }
  }

  function init() {
    var chips = document.getElementById('dashchips'), panel = document.getElementById('dashpanel');
    if (!chips || !panel) return;
    if (!document.getElementById('dash-style')) {
      var s = document.createElement('style'); s.id = 'dash-style'; s.textContent = CSS; document.head.appendChild(s);
    }
    todayInfo = todayDay();
    cur = parseDay(location.search) || todayInfo.day;
    chips.innerHTML = chipsHtml();
    chips.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-day]') : null;
      if (b) select(+b.getAttribute('data-day'), true);
    });
    select(cur, false);
    root.addEventListener('resize', function () { if (map) map.invalidateSize(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);
