// 太陽、月亮的方位與高度（低精度公式，誤差約 1–2 分鐘），台灣固定 UTC+8
const RAD = Math.PI / 180;
const E = RAD * 23.4397;
const toDays = (ms) => ms / 864e5 + 2440587.5 - 2451545;

function sunCoords(d) {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { dec: Math.asin(Math.sin(L) * Math.sin(E)), ra: Math.atan2(Math.sin(L) * Math.cos(E), Math.cos(L)), dist: 149598000 };
}
function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F);
  return {
    ra: Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l)),
    dec: Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l)),
    dist: 385001 - 20905 * Math.cos(M),
  };
}
function altAz(ra, dec, d, lat, lon) {
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - ra, phi = RAD * lat;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { alt: alt / RAD, az: (az / RAD + 180 + 360) % 360 };
}

export function sunPos(ms, lat, lon) { const d = toDays(ms), s = sunCoords(d); return altAz(s.ra, s.dec, d, lat, lon); }
export function moonPos(ms, lat, lon) {
  const d = toDays(ms), s = sunCoords(d), m = moonCoords(d);
  const p = altAz(m.ra, m.dec, d, lat, lon);
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(s.dist * Math.sin(phi), m.dist - s.dist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { ...p, fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI };
}
/** 當地日期的日出（rise=true）或日落時刻（UTC 毫秒），太陽上緣 -0.833° */
export function findSunEvent(date, lat, lon, rise) {
  const from = Date.parse(`${date}T${rise ? '04' : '15'}:00:00+08:00`);
  let prev = sunPos(from, lat, lon).alt + 0.833;
  for (let t = from + 60e3; t < from + 6 * 3600e3; t += 60e3) {
    const cur = sunPos(t, lat, lon).alt + 0.833;
    if (rise ? prev < 0 && cur >= 0 : prev >= 0 && cur < 0) return t;
    prev = cur;
  }
  return from + 2 * 3600e3;
}
export function hhmm(ms) {
  const t = new Date(ms + 8 * 3600e3);
  return `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
}
const DIRS = ['北', '北北東', '東北', '東北東', '東', '東南東', '東南', '南南東', '南', '南南西', '西南', '西南西', '西', '西北西', '西北', '北北西'];
export const compassName = (az) => DIRS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
