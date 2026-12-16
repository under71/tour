/* tour.lupa.kr 채팅형 질문 창: 일정·숙소 데이터 기반 키워드 답변 */
(function () {
  "use strict";
  var HOTELS = [
    { day: 1, date: "2026-12-16", city: "바르셀로나", name: "알렉상드르 피라 콩그레스", en: "Alexandre Hotel Fira Congress", status: "확정", stars: 4,
      address: "C. de José Agustín Goytisolo 9-11, 08908 L'Hospitalet de Llobregat, Barcelona",
      phone: "+34 932 67 18 00", lat: 41.35265, lng: 2.12681,
      info: "피라 그란 비아 전시장 맞은편 4성급. 지하철 L9 피라역 약 100m, 공항 두 터미널 직결. 시내 중심까지 약 20분.",
      rating: "부킹닷컴 약 8.2/10(후기 1,000건 이상, 사이트 기록), trivago 종합 8.2/10(7,537건), KAYAK 8.5/10(3,315건). 평점은 변동될 수 있어요.",
      wifi: "객실 와이파이 무료, 부킹닷컴 와이파이 평점 8.6. 비밀번호는 체크인 때 프런트에서 받아요.",
      extra: "체크인 15:00, 체크아웃 12:00(Google 호텔 정보). 레스토랑·카페·루프탑 바·헬스장, 조식 뷔페 포함. 야외 수영장은 6/15~9/15만 운영이라 12월 이용 불가." },
    { day: 2, date: "2026-12-17", city: "발렌시아", name: "유로스타스 악테온", en: "Eurostars Acteón", status: "확정", stars: 4, lat: 39.46368, lng: -0.34783,
      address: "Calle Vicente Beltrán Grimal 2, 46023 Valencia",
      info: "예술과 과학의 도시까지 도보 약 15분, 아요라 지하철역 약 650m. 24시간 프런트, 조식 뷔페 포함.",
      rating: "사이트에 평점 기록이 없어요. Google Maps에서 숙소명을 검색하면 최신 평점을 볼 수 있어요." },
    { day: 3, date: "2026-12-18", city: "그라나다", name: "옥시덴탈 그라나다", en: "Occidental Granada", status: "확정", stars: 4,
      info: "구시가지까지 도보 약 10분, 호텔 옆 지하철 정류장, 알함브라까지 약 1.4km. 조식 뷔페 포함.",
      rating: "사이트에 평점 기록이 없어요. Google Maps에서 숙소명을 검색하면 최신 평점을 볼 수 있어요." },
    { day: 4, date: "2026-12-19", city: "세비야", name: "AC 호텔 세비야 포럼 바이 메리어트", en: "AC Hotel Sevilla Fórum by Marriott", status: "확정", stars: 4,
      info: "공항 약 2.5km, 세비야 대성당·스페인 광장까지 차로 약 15분. 조식 뷔페 포함.",
      rating: "부킹닷컴 평점 약 8.4/10(사이트 기록). 평점은 변동될 수 있어요." },
    { day: 5, date: "2026-12-20", city: "마드리드", name: "유로스타스 푸에르타 마드리드", en: "Eurostars Puerta Madrid", status: "확정", stars: 4,
      info: "IFEMA 차로 약 5분, 바라하스 공항 약 10분, 시내 중심 약 8km. 조식 뷔페 포함.",
      rating: "사이트에 평점 기록이 없어요. 와이파이 평점은 부킹닷컴 8.2로 기록돼 있어요." },
    { day: 6, date: "2026-12-21", city: "사라고사", name: "호텔 에우로스타스 레이 페르난도", en: "Hotel Eurostars Rey Fernando", status: "확정", stars: 4,
      info: "물류단지(PLAZA), 공항 차로 약 5분, 필라르 대성당 약 18km. 조식 뷔페 포함.",
      rating: "사이트에 평점 기록이 없어요. Google Maps에서 숙소명을 검색하면 최신 평점을 볼 수 있어요." },
    { day: 7, date: "2026-12-22", city: "바르셀로나", name: "호텔 HCC 리헨테", en: "Hotel HCC Regente", status: "확정", stars: 4, lat: 41.39219, lng: 2.16216,
      address: "Rambla de Catalunya 76, 08008 Barcelona",
      info: "람블라 데 카탈루냐 76번지, 프로벤사역 근처, 파세이그 데 그라시아 도보 약 4분. 조식 뷔페 포함.",
      rating: "사이트에 평점 기록이 없어요. 와이파이 평점은 부킹닷컴 8.6 안팎으로 기록돼 있어요." }
  ];

  function todayHotel(now) {
    var d = now || new Date();
    var iso;
    try { iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
    catch (e) { iso = d.toISOString().slice(0, 10); }
    for (var i = 0; i < HOTELS.length; i++) if (HOTELS[i].date === iso) return HOTELS[i];
    if (iso < HOTELS[0].date) return HOTELS[0];
    return HOTELS[HOTELS.length - 1];
  }
  function haversineKm(aLat, aLng, bLat, bLng) {
    var R = 6371, p = Math.PI / 180;
    var dLat = (bLat - aLat) * p, dLng = (bLng - aLng) * p;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(aLat * p) * Math.cos(bLat * p) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function dest(h) { return (h.lat != null) ? h.lat + "," + h.lng : encodeURIComponent(h.en + ", " + h.city + ", Spain"); }
  function dirLink(h, mode, origin) {
    var u = "https://www.google.com/maps/dir/?api=1&destination=" + dest(h) + "&travelmode=" + (mode || "driving");
    if (origin) u += "&origin=" + origin.lat + "," + origin.lng;
    return u;
  }
  function searchLink(h) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(h.en + ", " + h.city + ", Spain"); }
  function airportLink(h) {
    return "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent("Aeropuerto de Barcelona-El Prat, Spain") +
      "&destination=" + dest(h) + "&travelmode=transit";
  }

  function answer(q, h) {
    q = (q || "").toLowerCase();
    h = h || todayHotel();
    var head = h.day + "일차 " + h.city + " 숙소 " + h.name + "(" + h.stars + "성, " + h.status + ") 기준이에요.\n";
    if (/평점|후기|리뷰|rating/.test(q)) return { text: head + h.rating, links: [["Google Maps에서 평점 보기", searchLink(h)]] };
    if (/거리|얼마나|몇 ?km|멀/.test(q)) return { text: head + "아래 '여기서 거리' 버튼을 누르면 현재 위치를 허용받아 직선거리를 계산해요. 실제 길찾기는 Google Maps 링크에서 확인하세요.", links: [["Google Maps 길찾기(현재 위치→숙소)", dirLink(h, "driving")], ["대중교통 길찾기", dirLink(h, "transit")]] , needLocation: true };
    if (/가는|길찾기|어떻게 가|교통|지하철|택시|버스|공항에서/.test(q)) {
      var t = head;
      if (h.day === 1) t += "공항에서는 하나투어 피켓을 든 가이드를 만나 호텔로 이동하는 일정이에요. 따로 가면 지하철 L9 피라역(호텔에서 약 100m)이 공항 두 터미널과 바로 연결되고, 차로는 약 10분 거리예요.";
      else t += h.info;
      return { text: t, links: [["현재 위치→숙소 길찾기", dirLink(h, "driving")], ["대중교통 길찾기", dirLink(h, "transit")], ["공항→숙소(대중교통)", airportLink(h)]] };
    }
    if (/와이파이|wifi|비밀번호/.test(q)) return { text: head + (h.wifi || "객실 와이파이 무료로 기록돼 있어요. 비밀번호는 체크인 때 프런트에서 받아요.") };
    if (/조식|아침/.test(q)) return { text: head + "조식 뷔페가 포함돼 있어요. 모든 숙박은 조식 포함으로 기록돼 있습니다." };
    if (/체크인|체크아웃/.test(q)) return { text: head + (h.extra || "체크인·체크아웃 시간은 사이트에 기록이 없어요. 가이드나 프런트에 확인하세요.") };
    if (/주소|전화|연락/.test(q)) return { text: head + (h.address ? "주소: " + h.address + "\n" : "") + (h.phone ? "전화: " + h.phone : "전화번호는 사이트에 기록이 없어요."), links: [["Google Maps에서 열기", searchLink(h)]] };
    if (/전체|모든 숙소|숙소 목록|일정/.test(q)) {
      return { text: HOTELS.map(function (x) { return x.day + "일차 " + x.date.slice(5) + " " + x.city + " · " + x.name + " (" + x.status + ")"; }).join("\n") + "\n8일차 12/23은 기내 숙박이에요." };
    }
    if (/숙소|호텔|정보|업데이트|확정/.test(q)) {
      return { text: head + "사이트 데이터에 확정으로 업데이트돼 있어요.\n" + h.info + (h.address ? "\n주소: " + h.address : "") + (h.extra ? "\n" + h.extra : ""),
        links: [["Google Maps에서 열기", searchLink(h)], ["현재 위치→숙소 길찾기", dirLink(h, "driving")]] };
    }
    return { text: "숙소 가는 법, 숙소 정보, 여기서 거리, 숙소 평점, 와이파이, 조식, 주소처럼 물어보세요. 아래 빠른 질문 버튼도 쓸 수 있어요." };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { HOTELS: HOTELS, todayHotel: todayHotel, haversineKm: haversineKm, answer: answer, dirLink: dirLink };
    return;
  }
  if (typeof document === "undefined") return;

  var css = document.createElement("style");
  css.textContent =
    "#tourchat-btn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9999;border:0;border-radius:999px;padding:13px 20px;background:var(--accent,#a8233a);color:#fff;font:700 15px var(--font,sans-serif);box-shadow:0 6px 24px rgba(0,0,0,.28);cursor:pointer}" +
    "#tourchat{position:fixed;right:16px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:9999;width:min(92vw,380px);max-height:min(72svh,560px);display:none;flex-direction:column;background:var(--surface,#fff);color:var(--ink,#16242b);border:1px solid var(--line,#d6dedd);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.3);overflow:hidden;font-family:var(--font,sans-serif)}" +
    "#tourchat.open{display:flex}" +
    "#tourchat .tc-head{padding:12px 16px;font-weight:900;border-bottom:1px solid var(--line,#d6dedd);display:flex;justify-content:space-between;align-items:center}" +
    "#tourchat .tc-head button{border:0;background:none;font-size:20px;color:var(--muted,#566870);cursor:pointer}" +
    "#tc-log{padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.55}" +
    ".tc-msg{max-width:88%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-break:keep-all}" +
    ".tc-bot{background:var(--fir-soft,#dcebe5);align-self:flex-start;border-bottom-left-radius:4px}" +
    ".tc-me{background:var(--accent-soft,#f6e3e6);align-self:flex-end;border-bottom-right-radius:4px}" +
    ".tc-msg a{display:inline-block;margin:6px 6px 0 0;padding:5px 10px;border-radius:999px;background:var(--surface,#fff);border:1px solid var(--accent,#a8233a);color:var(--accent,#a8233a);font-weight:700;text-decoration:none;font-size:13px}" +
    "#tc-quick{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 10px}" +
    "#tc-quick button{border:1px solid var(--line,#d6dedd);background:var(--bg,#f3f5f4);color:var(--ink,#16242b);border-radius:999px;padding:7px 12px;font:700 13px var(--font,sans-serif);cursor:pointer}" +
    "#tc-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line,#d6dedd)}" +
    "#tc-input{flex:1;min-width:0;border:1px solid var(--line,#d6dedd);border-radius:999px;padding:10px 14px;font:400 15px var(--font,sans-serif);background:var(--bg,#f3f5f4);color:var(--ink,#16242b)}" +
    "#tc-send{border:0;border-radius:999px;padding:10px 16px;background:var(--accent,#a8233a);color:#fff;font:700 14px var(--font,sans-serif);cursor:pointer}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.id = "tourchat-btn"; btn.type = "button"; btn.textContent = "질문하기";
  btn.setAttribute("aria-label", "여행 질문 창 열기");
  var panel = document.createElement("div");
  panel.id = "tourchat"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "여행 질문");
  panel.innerHTML =
    '<div class="tc-head"><span>여행 질문</span><button type="button" id="tc-close" aria-label="닫기">×</button></div>' +
    '<div id="tc-log"></div>' +
    '<div id="tc-quick"></div>' +
    '<form id="tc-form"><input id="tc-input" type="text" placeholder="예: 숙소 평점 얼마야?" autocomplete="off"><button id="tc-send" type="submit">보내기</button></form>';
  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var log = panel.querySelector("#tc-log");
  function add(text, cls, links) {
    var m = document.createElement("div");
    m.className = "tc-msg " + cls;
    m.textContent = text;
    (links || []).forEach(function (l) {
      var a = document.createElement("a");
      a.href = l[1]; a.target = "_blank"; a.rel = "noopener"; a.textContent = l[0];
      m.appendChild(document.createElement("br"));
      m.appendChild(a);
    });
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }
  function ask(q) {
    add(q, "tc-me");
    var h = todayHotel();
    var r = answer(q, h);
    if (r.needLocation) { distance(h); return; }
    add(r.text, "tc-bot", r.links);
  }
  function distance(h) {
    if (!navigator.geolocation) { add("이 브라우저는 위치를 지원하지 않아요. Google Maps 링크로 확인하세요.", "tc-bot", [["Google Maps 길찾기", dirLink(h, "driving")]]); return; }
    add("현재 위치를 확인 중이에요. 위치 허용을 눌러주세요.", "tc-bot");
    navigator.geolocation.getCurrentPosition(function (pos) {
      var o = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      var text;
      if (h.lat != null) {
        var km = haversineKm(o.lat, o.lng, h.lat, h.lng);
        text = h.name + "까지 직선거리 약 " + (km < 1 ? Math.round(km * 1000) + "m" : km.toFixed(1) + "km") + "예요. 실제 도로·대중교통 거리와 시간은 Google Maps에서 확인하세요.";
      } else {
        text = h.name + " 좌표가 사이트에 없어 직선거리는 계산하지 못했어요. Google Maps 길찾기에서 현재 위치 기준 거리와 시간을 확인하세요.";
      }
      add(text, "tc-bot", [["차로 길찾기", dirLink(h, "driving", o)], ["대중교통 길찾기", dirLink(h, "transit", o)], ["걸어서 길찾기", dirLink(h, "walking", o)]]);
    }, function () {
      add("위치가 거부됐어요. Google Maps 링크를 열면 현재 위치 기준으로 거리와 시간을 보여줘요.", "tc-bot",
        [["Google Maps 길찾기(현재 위치→숙소)", dirLink(h, "driving")], ["대중교통 길찾기", dirLink(h, "transit")]]);
    }, { timeout: 10000, maximumAge: 60000 });
  }

  ["숙소 가는 법", "숙소 정보", "여기서 거리", "숙소 평점"].forEach(function (label) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.addEventListener("click", function () { ask(label); });
    panel.querySelector("#tc-quick").appendChild(b);
  });
  panel.querySelector("#tc-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var input = panel.querySelector("#tc-input");
    var q = input.value.trim();
    if (!q) return;
    input.value = "";
    ask(q);
  });
  var greeted = false;
  btn.addEventListener("click", function () {
    panel.classList.toggle("open");
    if (panel.classList.contains("open") && !greeted) {
      greeted = true;
      var h = todayHotel();
      add("안녕하세요. 오늘 숙소는 " + h.city + " " + h.name + "(" + h.status + ")예요. 가는 법, 거리, 평점, 와이파이 같은 걸 물어보세요.", "tc-bot");
    }
  });
  panel.querySelector("#tc-close").addEventListener("click", function () { panel.classList.remove("open"); });
})();
