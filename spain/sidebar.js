/* tour.lupa.kr/spain 플로팅 사이드바 메뉴: 좌하단 "☰ 메뉴" 버튼 → 위로 뜨는 패널.
   CSS는 chat.js처럼 JS에서 주입한다. 채팅(z-index 9999, 우하단)보다 낮은 z-index, 왼쪽에 둔다.
   Node 테스트용: module.exports 로 순수 함수/데이터를 노출한다(브라우저에는 영향 없음). */
(function () {
  "use strict";

  var MENU = [
    ["대시보드", "#dashboard"],
    ["일차별 일정", "#map"],
    ["여행일기", "#journal"],
    ["가족 사진", "#photos"],
    ["방문지", "#places"],
    ["패키지 포함 식사", "#food"],
    ["일기 쓰기", "../write.html"],
    ["마지막 날", "#lastday"],
    ["쇼핑 가이드", "#shop"],
    ["준비·유의", "#prep"],
    ["별첨", "#annex"],
    ["홈", "../"]
  ];
  var Z = 9990; // 채팅(9999)보다 낮게

  function isHash(href) { return typeof href === "string" && href.charAt(0) === "#" && href.length > 1; }
  function sectionIds() { return MENU.filter(function (m) { return isHash(m[1]); }).map(function (m) { return m[1].slice(1); }); }

  /* 동적 링크 클릭 시 페이지 쪽 준비: 접힌 섹션 펼치기, #shop이면 details#shopd 열기.
     doc는 getElementById만 있으면 된다(테스트에서 가짜 객체 사용). 처리한 동작 목록을 돌려준다. */
  function prepareTarget(href, doc) {
    var done = [];
    if (!isHash(href) || !doc) return done;
    var sec = doc.getElementById(href.slice(1));
    if (sec && sec.classList && sec.classList.contains("folded")) { sec.classList.remove("folded"); done.push("unfold"); }
    if (href === "#shop") {
      var d = doc.getElementById("shopd");
      if (d) { d.open = true; done.push("openShop"); }
    }
    return done;
  }

  /* 화면 가운데 띠에 보이는 섹션 목록 [{id, ratio(보이는 높이), top}]에서 강조할 id 하나를 고른다. */
  function pickActive(entries) {
    var best = null;
    (entries || []).forEach(function (e) {
      if (!e || !(e.ratio > 0)) return;
      if (!best || e.ratio > best.ratio || (e.ratio === best.ratio && e.top < best.top)) best = e;
    });
    return best ? best.id : null;
  }

  var API = { MENU: MENU, Z: Z, isHash: isHash, sectionIds: sectionIds, prepareTarget: prepareTarget, pickActive: pickActive };
  if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }
  if (typeof document === "undefined") return;

  var css = document.createElement("style");
  css.textContent =
    "#tsb-btn{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:" + Z + ";min-height:48px;border:1px solid var(--line,#d6dedd);border-radius:999px;padding:12px 18px;background:var(--surface,#fff);color:var(--ink,#16242b);font:700 15px var(--font,sans-serif);box-shadow:0 6px 24px rgba(0,0,0,.22);cursor:pointer}" +
    "#tsb-btn[aria-expanded=\"true\"]{background:var(--accent,#a8233a);color:#fff;border-color:var(--accent,#a8233a)}" +
    "#tsb-btn:focus-visible,#tsb-panel a:focus-visible{outline:3px solid var(--accent,#a8233a);outline-offset:2px}" +
    "#tsb-panel{position:fixed;left:16px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:" + Z + ";width:min(72vw,240px);max-height:min(64svh,520px);overflow-y:auto;overscroll-behavior:contain;margin:0;padding:6px;background:var(--surface,#fff);color:var(--ink,#16242b);border:1px solid var(--line,#d6dedd);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.3);font-family:var(--font,sans-serif)}" +
    "#tsb-panel[hidden]{display:none}" +
    "#tsb-panel ul{list-style:none;margin:0;padding:0}" +
    "#tsb-panel a{display:flex;align-items:center;min-height:44px;padding:0 14px;border-radius:10px;color:var(--ink,#16242b);text-decoration:none;font-size:15px;font-weight:500}" +
    "#tsb-panel a:hover{background:var(--accent-soft,#f6e3e6)}" +
    "#tsb-panel a[aria-current=\"true\"]{background:var(--accent-soft,#f6e3e6);color:var(--accent,#a8233a);font-weight:700}" +
    "#tsb-panel li.sep{height:1px;margin:4px 8px;background:var(--line,#d6dedd)}" +
    "#tsb-top{position:fixed;left:calc(24px + var(--tsb-w,110px));bottom:calc(16px + env(safe-area-inset-bottom));z-index:" + Z + ";min-height:48px;border:1px solid var(--line,#d6dedd);border-radius:999px;padding:12px 16px;background:var(--surface,#fff);color:var(--ink,#16242b);font:700 15px var(--font,sans-serif);box-shadow:0 6px 24px rgba(0,0,0,.22);cursor:pointer}" +
    "#tsb-top[hidden]{display:none}#tsb-top:focus-visible{outline:3px solid var(--accent,#a8233a);outline-offset:2px}" +
    "@media print{#tsb-btn,#tsb-panel,#tsb-top{display:none}}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.id = "tsb-btn"; btn.type = "button"; btn.textContent = "☰ 메뉴";
  btn.setAttribute("aria-label", "페이지 메뉴 열기");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "tsb-panel");

  var panel = document.createElement("nav");
  panel.id = "tsb-panel"; panel.hidden = true;
  panel.setAttribute("aria-label", "페이지 메뉴");
  var ul = document.createElement("ul");
  var links = {};
  MENU.forEach(function (m) {
    if (m[1] === "../") { var sep = document.createElement("li"); sep.className = "sep"; sep.setAttribute("aria-hidden", "true"); ul.appendChild(sep); }
    var li = document.createElement("li");
    var a = document.createElement("a");
    a.href = m[1]; a.textContent = m[0];
    a.addEventListener("click", function () { prepareTarget(m[1], document); close(false); });
    if (isHash(m[1])) links[m[1].slice(1)] = a;
    li.appendChild(a); ul.appendChild(li);
  });
  panel.appendChild(ul);

  function isOpen() { return !panel.hidden; }
  function open() {
    // 채팅 창이 열려 있으면 닫아 두 창이 겹치지 않게 한다
    var chat = document.getElementById("tourchat");
    if (chat && chat.classList.contains("open")) chat.classList.remove("open");
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    btn.setAttribute("aria-label", "페이지 메뉴 닫기");
  }
  function close(focusBtn) {
    if (!isOpen()) return;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "페이지 메뉴 열기");
    if (focusBtn) btn.focus();
  }

  btn.addEventListener("click", function () { isOpen() ? close(false) : open(); });
  document.addEventListener("keydown", function (e) { if ((e.key === "Escape" || e.key === "Esc") && isOpen()) close(true); });
  document.addEventListener("click", function (e) {
    if (isOpen() && !panel.contains(e.target) && !btn.contains(e.target)) close(false);
  });

  document.body.appendChild(panel);
  document.body.appendChild(btn);

  // 맨 위로: 메뉴 버튼 바로 오른쪽, 한 화면 넘게 내려갔을 때만 보인다
  var topBtn = document.createElement("button");
  topBtn.id = "tsb-top"; topBtn.type = "button"; topBtn.textContent = "↑ 맨 위로"; topBtn.hidden = true;
  topBtn.setAttribute("aria-label", "페이지 맨 위로 이동");
  topBtn.addEventListener("click", function () {
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  });
  document.body.appendChild(topBtn);
  document.documentElement.style.setProperty("--tsb-w", btn.offsetWidth + "px");
  function syncTop() { topBtn.hidden = window.scrollY < window.innerHeight; }
  window.addEventListener("scroll", syncTop, { passive: true });
  syncTop();

  // 채팅 창이 열리면 메뉴 패널을 닫는다(채팅 쪽 코드는 그대로)
  function watchChat() {
    var chat = document.getElementById("tourchat");
    if (!chat || typeof MutationObserver === "undefined") return false;
    new MutationObserver(function () { if (chat.classList.contains("open")) close(false); })
      .observe(chat, { attributes: true, attributeFilter: ["class"] });
    return true;
  }
  if (!watchChat()) window.addEventListener("load", watchChat);

  // 현재 섹션 강조
  if (typeof IntersectionObserver !== "undefined") {
    var seen = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { seen[en.target.id] = { id: en.target.id, ratio: en.isIntersecting ? en.intersectionRect.height : 0, top: en.boundingClientRect.top }; });
      var id = pickActive(Object.keys(seen).map(function (k) { return seen[k]; }));
      Object.keys(links).forEach(function (k) {
        if (k === id) links[k].setAttribute("aria-current", "true"); else links[k].removeAttribute("aria-current");
      });
    }, { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] });
    sectionIds().forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }
})();
