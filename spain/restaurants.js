/* 식당 정보: 일자별·도시별, 방문지 근처. 확인 가능한 공개 정보만 수록(2026-12-17 확인).
   영업시간·휴무·가격은 바뀔 수 있어 현지 확인 안내를 함께 표시한다. */
(function () {
  "use strict";
  var FOOD = [
    { d: 1, c: "바르셀로나", near: "숙소 · 알렉상드르 피라 콩그레스", n: "호텔 내 레스토랑·카페·루프탑 바", q: "Alexandre Fira Congress Barcelona restaurant",
      t: "도착일 저녁은 호텔 안에 레스토랑과 카페, 루프탑 바가 있어 멀리 나가지 않아도 됩니다.",
      tip: "운영 시간은 체크인 때 프런트에서 확인하세요." },
    { d: 2, c: "바르셀로나", near: "성 가족 성당 근처", n: "Madre Taberna Moderna", q: "Madre Taberna Moderna Avenida de Gaudi 11 Barcelona",
      t: "가우디 대로(Av. de Gaudí 11)에 있는 현대식 타파스 집입니다. 익숙한 스페인 요리에 요즘식 손길을 더한 접시를 나눠 먹기 좋습니다.",
      tip: "주방이 쉬지 않고 여는 것으로 알려져 있어 일정 사이 짧은 식사에 맞습니다." },
    { d: 2, c: "바르셀로나", near: "성 가족 성당에서 도보 약 3분", n: "El Glop", q: "El Glop Valencia 443 Barcelona",
      t: "카탈루냐 요리와 쌀 요리가 중심입니다. 먹물 쌀 요리 아로스 네그레(Arròs Negre)와 빠에야가 대표 메뉴로 꼽힙니다.",
      tip: "빠에야·쌀 요리는 최소 2인분, 조리에 30분 이상 걸립니다. 시간 여유가 있을 때 가세요." },
    { d: 2, c: "바르셀로나", near: "성 가족 성당 근처", n: "Bardeni el Meatbar", q: "Bardeni el Meatbar Valencia 454 Barcelona",
      t: "고기 요리를 전문으로 하는 작은 가스트로바입니다. 소고기 타르타르, 미니 버거, 오래 익힌 돼지 볼살 같은 접시가 알려져 있습니다.",
      tip: "자리가 많지 않아 이른 시간 방문이 좋습니다." },
    { d: 2, c: "발렌시아", near: "숙소 · 예술과 과학의 도시 방면", n: "Flor de València", q: "Flor de Valencia Camins al Grau Valencia paella",
      t: "예술과 과학의 도시와 가까운 카미노스 알 그라우 지구의 빠에야 집으로, 숙소(유로스타스 악테온)와 같은 지구입니다.",
      tip: "빠에야는 원래 점심 음식이고 최소 2인분부터인 곳이 많습니다. 저녁에 가면 주문 가능 여부를 먼저 물어보세요." },
    { d: 2, c: "발렌시아", near: "라스 아레나스 해변", n: "La Pepica", q: "La Pepica Valencia paella",
      t: "1898년에 문을 연 해변가의 노포로, 해산물 빠에야로 유명합니다. 점심과 저녁 모두 여는 것으로 알려져 있습니다.",
      tip: "빠에야 발렌시아나(닭·토끼·콩)는 조리에 45분 이상 걸릴 수 있습니다." },
    { d: 2, c: "발렌시아", near: "말바로사 해변", n: "Casa Carmela", q: "Casa Carmela Malvarrosa Valencia paella",
      t: "1922년부터 이어진 집으로, 오렌지나무 장작불에 빠에야를 짓는 것으로 유명합니다.",
      tip: "점심만 열고(13:00~16:00으로 안내) 예약이 필요하며 일요일은 쉽니다. 저녁 도착 일정이면 다음 기회로 미루세요." },
    { d: 3, c: "그라나다", near: "구시가지 · 나바스 거리", n: "Los Diamantes", q: "Los Diamantes Calle Navas 28 Granada",
      t: "1942년부터 이어진 튀김 전문 타파스 바입니다. 작은 생선 튀김 모둠(페스카이토 프리토)이 대표 메뉴입니다. 나바스 거리와 누에바 광장 쪽에 지점이 있습니다.",
      tip: "그라나다는 음료를 시키면 타파스가 함께 나오는 문화로 유명합니다. 사람이 몰리니 서서 먹는 분위기를 감안하세요." },
    { d: 3, c: "그라나다", near: "구시가지", n: "Bodegas Castañeda", q: "Bodegas Castaneda Almireceros Granada",
      t: "1927년부터 이어진 와인 통이 벽을 채운 옛 선술집입니다. 집에서 만든 베르무트와 오래된 방식의 타파스로 알려져 있습니다.",
      tip: "칼리카사스(calicasas)라는 이 지역식 베르무트 마시는 법을 물어보세요." },
    { d: 3, c: "그라나다", near: "알바이신 지구", n: "Casa Torcuato · El Picoteo", q: "Casa Torcuato Albaicin Granada",
      t: "알바이신 골목 안쪽의 테라스 있는 타파스 집입니다. 크로켓, 멸치 튀김, 꿀을 곁들인 가지 튀김이 알려져 있습니다.",
      tip: "알바이신은 경사가 가파릅니다. 전망을 본 뒤 내려오며 들르는 동선이 편합니다. 휴무 요일을 확인하세요." },
    { d: 4, c: "론다", near: "누에보 다리 · 투우장 근처", n: "Tragatá", q: "Tragata Calle Nueva 4 Ronda",
      t: "미쉐린 가이드에 오른 집으로, 작은 접시와 타파스로 나눠 먹는 형식입니다. 러시아식 샐러드와 숭어 브리오슈가 가이드에서 자주 언급됩니다.",
      tip: "예약을 권합니다. 투우장에서 누에보 다리 쪽으로 내려가는 길목에 있습니다." },
    { d: 4, c: "론다", near: "투우장에서 언덕 위쪽", n: "Entrevinos", q: "Entrevinos Calle Pozo 2 Ronda",
      t: "지역 와인과 타파스를 곁들이는 작은 와인 바입니다. 서서 먹는 자리가 중심이라 가볍게 한잔하며 먹기 좋습니다.",
      tip: "일요일은 쉬고, 점심·저녁 시간만 여는 것으로 안내됩니다." },
    { d: 4, c: "론다", near: "누에보 다리 옆 · 에스파냐 광장", n: "파라도르 데 론다 레스토랑", q: "Parador de Ronda restaurant Plaza de Espana",
      t: "협곡 옆 파라도르의 식당으로, 론다식 소꼬리찜(라보 데 토로)과 안달루시아 요리가 대표 메뉴입니다.",
      tip: "점심 13:30~16:00, 저녁 20:30~23:00으로 안내됩니다. 전망 좋은 자리는 예약이 좋습니다." },
    { d: 4, c: "세비야", near: "대성당 · 산타 크루스 지구", n: "Bodega Santa Cruz (Las Columnas)", q: "Bodega Santa Cruz Rodrigo Caro 1 Sevilla",
      t: "산타 크루스 지구의 활기찬 타파스 바로, 작은 샌드위치 몬타디토가 유명합니다. 계산을 바에 분필로 적는 옛 방식이 남아 있습니다.",
      tip: "서서 먹는 자리가 중심이고 늘 붐빕니다. 짧게 먹고 이동하기 좋습니다." },
    { d: 4, c: "세비야", near: "대성당에서 두 걸음", n: "Bodeguita Romero", q: "Bodeguita Romero Calle Harinas Sevilla",
      t: "대성당 가까운 옛 타파스 바로, 고기를 눌러 넣은 몬타디토 데 프링가(별명 피리피)가 세비야에서 손꼽힌다고 알려져 있습니다.",
      tip: "회전이 빠른 집이라 가볍게 한 개씩 맛보기 좋습니다." },
    { d: 4, c: "세비야", near: "엘 아레날 지구", n: "Casa Morales", q: "Casa Morales Garcia de Vinuesa Sevilla",
      t: "큰 토기 항아리가 늘어선 옛 와인 저장고 분위기의 집입니다. 피노 셰리와 몬타디토 데 프링가를 곁들이는 곳으로 알려져 있습니다.",
      tip: "대성당에서 강 쪽으로 걸어가는 길에 들르기 좋습니다." },
    { d: 5, c: "콘수에그라", near: "마을 안", n: "El Alfar", q: "El Alfar Rosa del Azafran 8 Consuegra",
      t: "옛 도자기 공방을 고친 식당으로, 라만차 전통 요리인 미가스(빵 부스러기 볶음)와 피스토 만체고가 알려져 있습니다.",
      tip: "점심 위주로 여는 것으로 안내됩니다. 풍차 언덕 일정과 시간을 맞춰 보세요." },
    { d: 5, c: "콘수에그라", near: "마을 안", n: "Restaurante Castilla", q: "Restaurante Castilla Sertorio 18 Consuegra",
      t: "라만차 전통 요리를 내는 집으로, 가차스(죽), 미가스, 고기 요리와 피스토 만체고가 대표 메뉴로 안내됩니다.",
      tip: "단체 일정 식사가 포함됐는지는 가이드 안내를 먼저 확인하세요." },
    { d: 5, c: "콘수에그라", near: "라 테르시아 건물 안", n: "Tapería Gaudy", q: "Taperia Gaudy Plus Ultra 7 Consuegra",
      t: "역사 건물 라 테르시아 안에 있는 타파스 집으로, 여러 접시를 조금씩 맛보기 좋습니다.",
      tip: "가볍게 먹고 톨레도로 이동하는 일정에 맞습니다." },
    { d: 5, c: "톨레도", near: "마그달레나 광장", n: "Bar Ludeña", q: "Bar Ludena Plaza de la Magdalena Toledo carcamusas",
      t: "톨레도 대표 타파스 카르카무사스(토마토 소스에 조린 돼지고기)의 원조로 꼽히는 집입니다.",
      tip: "카르카무사스는 타파스로 시켜 나눠 먹기 좋습니다." },
    { d: 5, c: "톨레도", near: "대성당 근처", n: "Taberna El Botero", q: "Taberna El Botero Calle Ciudad 5 Toledo",
      t: "대성당 뒤쪽 골목의 집으로, 여러 맛 크로켓 모둠과 작은 접시 요리가 알려져 있습니다.",
      tip: "가격대가 있는 편입니다. 아래층 타베르나의 타파스 코스가 상대적으로 가볍습니다." },
    { d: 5, c: "톨레도", near: "대성당 근처", n: "La Malquerida de la Trinidad", q: "La Malquerida de la Trinidad Toledo",
      t: "대성당 가까운 집으로, 수제 베르무트와 카르카무사스가 대표 메뉴로 꼽힙니다.",
      tip: "점심 시간에는 금방 차니 13:30 전에 가는 편이 좋습니다." },
    { d: 6, c: "마드리드", near: "마요르 광장 근처", n: "Chocolatería San Ginés", q: "Chocolateria San Gines Madrid churros",
      t: "1894년부터 이어진 추로스 집입니다. 진한 핫초콜릿에 추로스를 찍어 먹는 마드리드식 간식의 대표 주소입니다.",
      tip: "일정에 추로스가 들어 있습니다. 줄이 길면 포장 카운터를 이용하세요." },
    { d: 6, c: "마드리드", near: "마요르 광장에서 도보 약 3분", n: "Casa Revuelta", q: "Casa Revuelta Latoneros 3 Madrid",
      t: "1966년부터 이어진 작은 타베르나로, 바삭하게 튀긴 대구(바칼라오 레보사도)가 대표 메뉴입니다.",
      tip: "현금만 받는 것으로 안내되는 곳이니 잔돈을 챙기세요." },
    { d: 6, c: "마드리드", near: "마요르 광장 옆 골목", n: "Bar La Campana", q: "Bar La Campana Botoneras 6 Madrid calamares",
      t: "마요르 광장 바로 옆 골목에서 오징어튀김 샌드위치(보카디요 데 칼라마레스)로 유명한 집입니다.",
      tip: "서서 먹는 가벼운 한 끼로 좋습니다. 광장 테라스보다 골목 안쪽이 낫습니다." },
    { d: 6, c: "사라고사", near: "엘 투보 지구", n: "Taberna Doña Casta", q: "Taberna Dona Casta Estebanes 6 Zaragoza croquetas",
      t: "엘 투보 타파스 골목에서 크로켓으로 가장 유명한 집으로 꼽힙니다. 볼레투스·푸아그라, 먹물 쌀·아이올리 같은 이색 크로켓이 있습니다.",
      tip: "평일에는 점심 시간만 여는 것으로 안내되니 저녁 방문 전 영업시간을 꼭 확인하세요." },
    { d: 6, c: "사라고사", near: "엘 투보 지구", n: "El Méli del Tubo", q: "El Meli del Tubo Libertad 12 Zaragoza",
      t: "필라르 광장에서 몇 분 거리, 창작 타파스와 라시온(큰 접시)을 내는 집입니다. 아라곤 양고기 테르나스코 타파스가 알려져 있습니다.",
      tip: "엘 투보는 골목마다 집이 이어져 있어 조금씩 옮겨 다니며 먹기 좋습니다." },
    { d: 6, c: "사라고사", near: "엘 투보 지구", n: "Bodegas Almau", q: "Bodegas Almau Zaragoza El Tubo anchoas",
      t: "1870년부터 이어진 와인 바·보데가로, 상을 받은 멸치 절임(안초아) 타파스로 알려져 있습니다.",
      tip: "와인 병이 벽을 채운 옛 분위기 자체도 볼거리입니다." },
    { d: 7, c: "몬세라트", near: "수도원 옆", n: "Buffet Montserrat", q: "Buffet Montserrat Mirador dels Apostols",
      t: "미라도르 델스 아포스톨스 건물 2층의 셀프서비스 뷔페로, 산 전망을 보며 지중해식·국제 요리를 먹을 수 있습니다.",
      tip: "12:15~16:00 점심 시간만 여는 것으로 안내됩니다." },
    { d: 7, c: "몬세라트", near: "수도원 옆 호텔 안", n: "Restaurant Abat Cisneros", q: "Restaurant Abat Cisneros Montserrat",
      t: "16세기 마구간을 고친 돌 아치 식당에서 전통 카탈루냐 요리를 내는 앉아서 먹는 집입니다.",
      tip: "점심 13:00~15:00으로 안내됩니다. 자리가 필요하면 예약을 권합니다." },
    { d: 7, c: "몬세라트", near: "수도원 광장", n: "La Cafeteria", q: "La Cafeteria Montserrat monastery",
      t: "샌드위치, 케이크, 따뜻한 요리를 파는 셀프서비스 카페테리아로, 산 위에서 가장 오래 여는 곳으로 안내됩니다.",
      tip: "평일 8:45~17:30으로 안내됩니다. 케이블카 시간에 맞춰 가볍게 먹기 좋습니다." },
    { d: 8, c: "바르셀로나", near: "엘 보른 지구", n: "Cal Pep", q: "Cal Pep Placa de les Olles 8 Barcelona",
      t: "엘 보른의 전설적인 카운터 집으로, 신선한 해산물 타파스가 대표 메뉴입니다. 인쇄된 메뉴 없이 직원 안내로 주문하는 방식이 알려져 있습니다.",
      tip: "줄을 서야 하고 가격대도 있는 편입니다. 자유시간이 넉넉할 때 가세요." },
    { d: 8, c: "바르셀로나", near: "엘 보른 · 몬카다 거리", n: "El Xampanyet", q: "El Xampanyet Montcada 22 Barcelona",
      t: "1929년부터 이어진 보데가로, 집 카바(샴파녯)와 칸타브리아 멸치 절임이 대표 메뉴입니다.",
      tip: "예약 없이 선착순이고 늘 붐빕니다. 여는 시간에 맞춰 가는 편이 좋습니다." },
    { d: 8, c: "바르셀로나", near: "고딕지구", n: "Bar La Plata", q: "Bar La Plata Merce 28 Barcelona",
      t: "1945년부터 같은 네 가지 타파스만 내는 작은 집입니다. 작은 생선 튀김, 토마토 샐러드, 멸치, 부티파라 소시지가 전부입니다.",
      tip: "서서 먹는 카운터 중심이라 가볍게 한 접시씩 맛보기 좋습니다." },
    { d: 8, c: "바르셀로나", near: "보께리아 시장 안", n: "El Quim de la Boqueria · Bar Pinotxo", q: "El Quim de la Boqueria Barcelona",
      t: "보께리아 시장 안 카운터 집들입니다. 엘 킴은 달걀과 작은 오징어 요리, 피노초는 작은 오징어와 흰콩 요리로 알려져 있습니다.",
      tip: "시장 카운터는 낮 시간 중심입니다. 점심으로 계획하고 일찍 가세요." }
  ];

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function gmap(q) {
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
  }
  function todayDay(now) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(now || new Date());
    var day = Math.round((Date.parse(parts + "T12:00:00Z") - Date.parse("2026-12-16T12:00:00Z")) / 86400000) + 1;
    return day >= 1 && day <= 9 ? day : 0;
  }
  function card(x) {
    return '<article class="fcard"><div class="frow"><span class="fdn">' + x.d + '일차</span><span>' + esc(x.c) + " · " + esc(x.near) + '</span></div>' +
      "<h3>" + esc(x.n) + "</h3><p>" + esc(x.t) + '</p><p class="ftip"><b>팁</b> ' + esc(x.tip) + '</p>' +
      '<div class="flinks"><a class="fgm" href="' + gmap(x.q) + '" target="_blank" rel="noopener">구글 지도에서 보기</a></div></article>';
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
      ".ftip{font-size:15px;background:var(--fir-soft);color:var(--ink);border-radius:8px;padding:8px 10px}.ftip b{color:var(--fir)}" +
      ".flinks{margin-top:auto;padding-top:6px}.fgm{display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-size:14px;font-weight:700;text-decoration:none}" +
      ".fgm::after{content:\"↗\";margin-left:6px;font-weight:400}.fgm:hover{background:var(--accent);color:var(--bg)}";
    document.head.appendChild(style);

    var sec = document.getElementById("food");
    if (!sec) {
      sec = document.createElement("section");
      sec.id = "food";
      sec.innerHTML = '<div class="wrap"><h2>식당 정보</h2>' +
        '<p class="lead">일자별 방문지·숙소 근처에서 확인 가능한 식당만 모았습니다. 단체 일정에 식사가 포함됐는지는 가이드 안내가 우선이고, 영업시간·휴무·예약·가격은 바뀔 수 있으니 가기 전에 구글 지도나 현지에서 확인하세요.</p>' +
        '<div class="chips" id="foodchips" role="group" aria-label="식당 일차 필터"></div>' +
        '<div class="fgrid" id="foodgrid"></div></div>';
      places.parentNode.insertBefore(sec, places.nextSibling);
    }

    var nav = document.querySelector("nav.jump .wrap");
    if (nav && !nav.querySelector('a[href="#food"]')) {
      var a = document.createElement("a");
      a.href = "#food"; a.textContent = "식당 정보";
      var pj = nav.querySelector('a[href="#places"]');
      if (pj && pj.nextSibling) nav.insertBefore(a, pj.nextSibling); else nav.appendChild(a);
    }

    var chips = sec.querySelector("#foodchips");
    var grid = sec.querySelector("#foodgrid");
    var days = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    var sel = todayDay();
    if (days.indexOf(sel) < 0) sel = 0;
    function render() {
      chips.innerHTML = days.map(function (d) {
        return '<button type="button" class="chip" data-day="' + d + '" aria-pressed="' + (d === sel) + '">' + (d === 0 ? "전체" : d + "일차") + "</button>";
      }).join("");
      var list = sel === 0 ? FOOD : FOOD.filter(function (x) { return x.d === sel; });
      grid.innerHTML = list.length ? list.map(card).join("") : '<p class="empty">이 일차는 따로 적을 식당 정보가 없습니다.</p>';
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
    module.exports = { FOOD: FOOD, todayDay: todayDay, gmap: gmap };
  }
})();
