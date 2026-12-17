/* 패키지 포함 식사: 하나투어 패키지 일정표(DAYS의 meal·stay·stops)에 적힌 식사만 수록.
   일정표에 없는 식사는 적지 않고, 식당명이 일정표에 없으면 "미정 · 가이드 안내"로 표시한다. */
(function () {
  "use strict";
  var FOOD = [
    { d: 1, date: "12/16(수)", meal: "기내식(중식, 석식)", place: "기내" },
    { d: 2, date: "12/17(목)", meal: "조식 호텔식(포함)", place: "알렉상드르 피라 콩그레스(바르셀로나)" },
    { d: 3, date: "12/18(금)", meal: "조식 호텔식(포함)", place: "유로스타스 악테온(발렌시아)" },
    { d: 4, date: "12/19(토)", meal: "조식 호텔식(포함)", place: "옥시덴탈 그라나다(그라나다)" },
    { d: 5, date: "12/20(일)", meal: "조식 호텔식(포함)", place: "AC 호텔 세비야 포럼(세비야)" },
    { d: 5, date: "12/20(일)", meal: "일정 중 톨레도 파라도르에서 티타임", place: "톨레도 파라도르" },
    { d: 6, date: "12/21(월)", meal: "조식 호텔식(포함)", place: "유로스타스 푸에르타 마드리드(마드리드)" },
    { d: 6, date: "12/21(월)", meal: "추로스", place: "식당명 미정 · 가이드 안내" },
    { d: 7, date: "12/22(화)", meal: "조식 호텔식(포함)", place: "호텔 에우로스타스 레이 페르난도(사라고사)" },
    { d: 8, date: "12/23(수)", meal: "조식 호텔식(포함)", place: "호텔 HCC 리헨테(바르셀로나)" },
    { d: 9, date: "12/24(목)", meal: "기내식(상품 페이지 기준 확인 필요)", place: "기내" }
  ];
  var TITLE = "패키지 포함 식사";
  var LEAD = "하나투어 패키지 일정표에 적힌 식사만 적었습니다. 일정표에 없는 식사는 포함으로 보지 않았고, 식당명이 일정표에 없으면 미정·가이드 안내로 표시했습니다.";

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function todayDay(now) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(now || new Date());
    var day = Math.round((Date.parse(parts + "T12:00:00Z") - Date.parse("2026-12-16T12:00:00Z")) / 86400000) + 1;
    return day >= 1 && day <= 9 ? day : 0;
  }
  function card(x) {
    return '<article class="fcard"><div class="frow"><span class="fdn">' + x.d + '일차</span><span>' + esc(x.date) + '</span></div>' +
      "<h3>" + esc(x.meal) + '</h3><p class="fplace"><b>장소</b> ' + esc(x.place) + "</p></article>";
  }

  function init() {
    var places = document.getElementById("places");
    if (!document.getElementById("food") && (!places || !places.parentNode)) return;
    var style = document.createElement("style");
    style.textContent =
      ".fgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}" +
      ".fcard{background:var(--surface);border-radius:12px;padding:16px 18px 18px;display:flex;flex-direction:column;gap:8px}" +
      ".frow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px;color:var(--muted);font-weight:700}" +
      ".fdn{background:var(--accent-soft);color:var(--accent);border-radius:6px;padding:1px 8px}" +
      ".fcard h3{font-size:18px;font-weight:700}.fcard p{margin:0;font-size:16px}" +
      ".fplace b{color:var(--muted);margin-right:4px}";
    document.head.appendChild(style);

    var sec = document.getElementById("food");
    if (!sec) {
      sec = document.createElement("section");
      sec.id = "food";
      sec.innerHTML = '<div class="wrap"><h2>' + TITLE + '</h2>' +
        '<p class="lead">' + LEAD + '</p>' +
        '<div class="chips" id="foodchips" role="group" aria-label="식사 일차 필터"></div>' +
        '<div class="fgrid" id="foodgrid"></div></div>';
      places.parentNode.insertBefore(sec, places.nextSibling);
    }

    var nav = document.querySelector("nav.jump .wrap");
    if (nav && !nav.querySelector('a[href="#food"]')) {
      var a = document.createElement("a");
      a.href = "#food"; a.textContent = TITLE;
      var pj = nav.querySelector('a[href="#places"]');
      if (pj && pj.nextSibling) nav.insertBefore(a, pj.nextSibling); else nav.appendChild(a);
    }

    var chips = sec.querySelector("#foodchips");
    var grid = sec.querySelector("#foodgrid");
    var days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    var sel = todayDay();
    if (days.indexOf(sel) < 0) sel = 0;
    function render() {
      chips.innerHTML = days.map(function (d) {
        return '<button type="button" class="chip" data-day="' + d + '" aria-pressed="' + (d === sel) + '">' + (d === 0 ? "전체" : d + "일차") + "</button>";
      }).join("");
      var list = sel === 0 ? FOOD : FOOD.filter(function (x) { return x.d === sel; });
      grid.innerHTML = list.length ? list.map(card).join("") : '<p class="empty">이 일차는 일정표에 적힌 식사가 없습니다.</p>';
    }
    chips.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-day]") : null;
      if (!b) return;
      sel = Number(b.getAttribute("data-day"));
      render();
    });
    render();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { FOOD: FOOD, TITLE: TITLE, LEAD: LEAD, todayDay: todayDay };
  }
})();
