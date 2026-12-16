import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const chat = require("../assets/chat.js");

test("todayHotel picks first hotel on 2026-12-16 Madrid time", () => {
  const h = chat.todayHotel(new Date("2026-12-16T18:00:00+01:00"));
  assert.equal(h.name, "알렉상드르 피라 콩그레스");
  assert.equal(h.status, "확정");
});

test("haversine: airport area to hotel is a few km", () => {
  const km = chat.haversineKm(41.2974, 2.0833, 41.35265, 2.12681);
  assert.ok(km > 5 && km < 9, String(km));
});

test("answers cover rating, directions, distance, info", () => {
  const h = chat.HOTELS[0];
  assert.match(chat.answer("숙소 평점 얼마야?", h).text, /8\.2/);
  assert.match(chat.answer("숙소 가는 법", h).text, /L9/);
  assert.equal(chat.answer("여기서 거리 얼마야?", h).needLocation, true);
  assert.match(chat.answer("숙소 정보 업데이트 됐어?", h).text, /확정/);
  assert.match(chat.answer("전체 숙소 목록", h).text, /HCC 리헨테/);
  assert.ok(chat.answer("숙소 가는 법", h).links[0][1].includes("google.com/maps/dir"));
});
