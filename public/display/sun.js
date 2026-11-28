// Sunrise and sunset for the window, from the standard sunrise equation.
const RAD = Math.PI / 180;

export function sunTimes(date, lat, lon) {
  const noon = new Date(date); noon.setHours(12, 0, 0, 0);
  const J = noon.getTime() / 86400000 + 2440587.5;
  const n = Math.round(J - 2451545.0 + 0.0008);
  const Js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Js) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const L = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
  const decl = Math.asin(Math.sin(L * RAD) * Math.sin(23.44 * RAD));
  const cosw = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) / (Math.cos(lat * RAD) * Math.cos(decl));
  const toMs = (j) => (j - 2440587.5) * 86400000;
  if (cosw > 1) return { rise: toMs(Jt), set: toMs(Jt), polar: 'night' };
  if (cosw < -1) return { rise: toMs(Jt) - 12 * 3600000, set: toMs(Jt) + 12 * 3600000, polar: 'day' };
  const w = Math.acos(cosw) / RAD / 360;
  return { rise: toMs(Jt - w), set: toMs(Jt + w) };
}
