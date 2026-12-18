// JPEG EXIF 파서(외부 라이브러리 없음). 촬영 일시와 GPS 위도/경도만 읽는다.
// GPS 좌표는 장소 판정에만 쓰고 화면 표시·업로드·저장에는 절대 쓰지 않는다(photoMeta가 좌표를 버린다).
import { nearestPlace } from './places.js?v=20261217g23';
import { madridDate } from './core.js?v=20261217g23';

const TAG_DATETIME = 0x0132, TAG_EXIF_IFD = 0x8769, TAG_GPS_IFD = 0x8825, TAG_DTO = 0x9003;
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

// TIFF(EXIF 본체)를 읽는다. tiff: DataView, 시작 0.
function readTiff(v) {
  const bo = v.getUint16(0);
  const le = bo === 0x4949; if (!le && bo !== 0x4d4d) return null;
  if (v.getUint16(2, le) !== 42) return null;
  const u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le);
  function ifd(off) {
    const out = {};
    if (off + 2 > v.byteLength) return out;
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > v.byteLength) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      const bytes = (SIZE[type] || 1) * count;
      const at = bytes <= 4 ? e + 8 : u32(e + 8);
      if (at + bytes > v.byteLength) continue;
      out[tag] = { type, count, at };
    }
    return out;
  }
  const ascii = f => { let s = ''; for (let i = 0; i < f.count; i++) { const c = v.getUint8(f.at + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
  const rationals = f => Array.from({ length: f.count }, (_, i) => { const d = u32(f.at + i * 8 + 4); return d ? u32(f.at + i * 8) / d : 0; });
  const ifd0 = ifd(u32(4));
  const exif = ifd0[TAG_EXIF_IFD] ? ifd(u32(ifd0[TAG_EXIF_IFD].at)) : {};
  const gps = ifd0[TAG_GPS_IFD] ? ifd(u32(ifd0[TAG_GPS_IFD].at)) : {};
  const out = {};
  const dt = exif[TAG_DTO] ? ascii(exif[TAG_DTO]) : ifd0[TAG_DATETIME] ? ascii(ifd0[TAG_DATETIME]) : '';
  const m = dt.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) out.date = `${m[1]}-${m[2]}-${m[3]}`, out.time = `${m[4]}:${m[5]}`;
  if (gps[2] && gps[4] && gps[2].type === 5 && gps[4].type === 5) {
    const dms = a => a[0] + (a[1] || 0) / 60 + (a[2] || 0) / 3600;
    let lat = dms(rationals(gps[2])), lon = dms(rationals(gps[4]));
    if (gps[1] && ascii(gps[1]).toUpperCase() === 'S') lat = -lat;
    if (gps[3] && ascii(gps[3]).toUpperCase() === 'W') lon = -lon;
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) out.lat = lat, out.lon = lon;
  }
  return out;
}

// JPEG 바이트에서 EXIF를 찾는다. 결과: { date:'YYYY-MM-DD', time:'HH:MM', lat, lon } (없는 값은 빠짐) 또는 null.
export function parseExif(buf) {
  try {
    const v = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
    let o = 2;
    while (o + 4 <= v.byteLength) {
      if (v.getUint8(o) !== 0xff) return null;
      const marker = v.getUint8(o + 1);
      if (marker === 0xda || marker === 0xd9) return null; // 이미지 데이터 시작: EXIF 없음
      const len = v.getUint16(o + 2);
      if (marker === 0xe1 && o + 10 <= v.byteLength && v.getUint32(o + 4) === 0x45786966 && v.getUint16(o + 8) === 0) {
        const start = o + 10, end = Math.min(v.byteLength, o + 2 + len);
        const r = readTiff(new DataView(v.buffer, v.byteOffset + start, end - start));
        return r && Object.keys(r).length ? r : null;
      }
      o += 2 + len;
    }
  } catch { /* 깨진 파일은 메타 없음으로 처리 */ }
  return null;
}

const pad = n => String(n).padStart(2, '0');
function madridTime(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}

// 사진 파일의 메타 요약. 좌표는 여기서 장소 이름으로 바꾸고 버린다.
// 결과: { date, time, source:'exif'|'file', city, spot }
export function metaFrom(exif, lastModified) {
  const out = { date: null, time: null, source: null, city: null, spot: null };
  if (exif?.date) Object.assign(out, { date: exif.date, time: exif.time, source: 'exif' });
  else if (lastModified) Object.assign(out, { date: madridDate(new Date(lastModified)), time: madridTime(lastModified), source: 'file' });
  if (exif && exif.lat != null) { const p = nearestPlace(exif.lat, exif.lon); if (p) Object.assign(out, { city: p.city, spot: p.spot }); }
  return out;
}

export async function photoMeta(file) {
  let exif = null;
  try { exif = parseExif(await file.slice(0, 256 * 1024).arrayBuffer()); } catch { exif = null; }
  return metaFrom(exif, file.lastModified);
}

// 사진 아래 표시 문구: "촬영 12/17 10:23 · 바르셀로나 근처"
export function metaLabel(m) {
  if (!m) return '';
  const parts = [];
  if (m.date) {
    const [, mo, d] = m.date.split('-');
    parts.push(`${m.source === 'exif' ? '촬영' : '파일 날짜'} ${+mo}/${+d}${m.time ? ' ' + m.time : ''}`);
  }
  if (m.spot || m.city) parts.push(`${m.spot || m.city} 근처`);
  return parts.join(' · ');
}
