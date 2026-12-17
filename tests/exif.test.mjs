import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExif, metaFrom, metaLabel } from '../journal/exif.js';
import { nearestPlace, haversineKm } from '../journal/places.js';

// 최소 JPEG + EXIF(APP1) 바이트를 코드로 만든다.
// entries: IFD0에 DateTimeOriginal이 든 Exif IFD, GPS IFD(위도/경도 도분초)
function makeJpeg({ le = false, dto, gps } = {}) {
  const parts = []; // TIFF 본체를 바이트 배열로 조립
  const w16 = (a, o, v) => { if (le) { a[o] = v & 255; a[o + 1] = v >> 8; } else { a[o] = v >> 8; a[o + 1] = v & 255; } };
  const w32 = (a, o, v) => { for (let i = 0; i < 4; i++) a[o + (le ? i : 3 - i)] = (v >>> (8 * i)) & 255; };
  const buf = new Uint8Array(512);
  buf.set(le ? [0x49, 0x49] : [0x4d, 0x4d], 0); w16(buf, 2, 42); w32(buf, 4, 8);
  let dataAt = 300; // 큰 값은 여기부터
  const writeIfd = (off, entries) => {
    w16(buf, off, entries.length);
    entries.forEach(([tag, type, count, value], i) => {
      const e = off + 2 + i * 12; w16(buf, e, tag); w16(buf, e + 2, type); w32(buf, e + 4, count);
      if (typeof value === 'number') { if (type === 3) w16(buf, e + 8, value); else w32(buf, e + 8, value); }
      else if (value.length <= 4) buf.set(value, e + 8);
      else { buf.set(value, dataAt); w32(buf, e + 8, dataAt); dataAt += value.length + (value.length % 2); }
    });
    w32(buf, off + 2 + entries.length * 12, 0);
  };
  const ascii = s => [...s].map(c => c.charCodeAt(0)).concat(0);
  const rat = vals => { const a = new Uint8Array(vals.length * 8); vals.forEach(([n, d], i) => { w32(a, i * 8, n); w32(a, i * 8 + 4, d); }); return [...a]; };
  const ifd0 = [];
  if (dto) ifd0.push([0x8769, 4, 1, 100]);
  if (gps) ifd0.push([0x8825, 4, 1, 160]);
  writeIfd(8, ifd0);
  if (dto) writeIfd(100, [[0x9003, 2, 20, ascii(dto)]]);
  if (gps) writeIfd(160, [
    [1, 2, 2, ascii(gps.latRef)], [2, 5, 3, rat(gps.lat)],
    [3, 2, 2, ascii(gps.lonRef)], [4, 5, 3, rat(gps.lon)]
  ]);
  const tiff = buf.slice(0, dataAt);
  const len = 2 + 6 + tiff.length;
  parts.push(0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xda, 0, 2, 0xff, 0xd9);
  return new Uint8Array(parts).buffer;
}
// 사그라다 파밀리아 41°24'13"N 2°10'28"E
const SAGRADA = { latRef: 'N', lat: [[41, 1], [24, 1], [1300, 100]], lonRef: 'E', lon: [[2, 1], [10, 1], [2800, 100]] };

test('parses DateTimeOriginal and GPS (big endian)', () => {
  const r = parseExif(makeJpeg({ dto: '2026:12:17 10:23:45', gps: SAGRADA }));
  assert.equal(r.date, '2026-12-17'); assert.equal(r.time, '10:23');
  assert.ok(Math.abs(r.lat - 41.4036) < 0.001 && Math.abs(r.lon - 2.1744) < 0.001);
});
test('parses little endian and west/south refs', () => {
  const r = parseExif(makeJpeg({ le: true, dto: '2026:12:21 09:05:00', gps: { latRef: 'N', lat: [[40, 1], [25, 1], [0, 1]], lonRef: 'W', lon: [[3, 1], [42, 1], [0, 1]] } }));
  assert.equal(r.date, '2026-12-21'); assert.ok(r.lon < 0);
  assert.equal(nearestPlace(r.lat, r.lon).city, '마드리드');
});
test('no EXIF / not JPEG / broken → null', () => {
  assert.equal(parseExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer), null);
  assert.equal(parseExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer), null);
  assert.equal(parseExif(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 40, 0x45, 0x78]).buffer), null);
  assert.equal(parseExif(new ArrayBuffer(0)), null);
});
test('date only EXIF has no coordinates', () => {
  const r = parseExif(makeJpeg({ dto: '2026:12:18 18:00:00' }));
  assert.deepEqual(r, { date: '2026-12-18', time: '18:00' });
});

test('nearestPlace: landmark beats city, radius limits', () => {
  assert.deepEqual(nearestPlace(41.4036, 2.1744), { city: '바르셀로나', spot: '성 가족 성당' });
  assert.deepEqual(nearestPlace(37.1761, -3.5881), { city: '그라나다', spot: '알함브라 궁전' });
  assert.deepEqual(nearestPlace(37.3772, -5.9869), { city: '세비야', spot: '스페인 광장' });
  assert.deepEqual(nearestPlace(41.40, 2.20), { city: '바르셀로나', spot: null }); // 도시 안, 명소 밖
  assert.equal(nearestPlace(48.8566, 2.3522), null); // 파리
  assert.equal(nearestPlace(NaN, 1), null);
  assert.ok(haversineKm(41.3874, 2.1686, 40.4168, -3.7038) > 450);
});

test('metaFrom keeps only names, never coordinates', () => {
  const m = metaFrom({ date: '2026-12-17', time: '10:23', lat: 41.4036, lon: 2.1744 }, 0);
  assert.deepEqual(m, { date: '2026-12-17', time: '10:23', source: 'exif', city: '바르셀로나', spot: '성 가족 성당' });
  assert.ok(!JSON.stringify(m).includes('41.4'));
  assert.equal(metaLabel(m), '촬영 12/17 10:23 · 성 가족 성당 근처');
  assert.ok(!/\d+\.\d{2,}/.test(metaLabel(m)));
});
test('metaFrom falls back to file lastModified (Madrid date)', () => {
  const m = metaFrom(null, Date.parse('2026-12-18T23:30:00Z'));
  assert.equal(m.date, '2026-12-19'); assert.equal(m.time, '00:30'); assert.equal(m.source, 'file'); assert.equal(m.city, null);
  assert.equal(metaLabel(m), '파일 날짜 12/19 00:30');
  assert.equal(metaLabel(metaFrom({ date: '2026-12-20', time: '11:00', lat: 39.4560, lon: -3.6070 })), '촬영 12/20 11:00 · 콘수에그라 풍차 언덕 근처');
});
