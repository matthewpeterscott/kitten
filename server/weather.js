// Live weather for the cattery window, from Open-Meteo (free, no key).
import { kvGet, kvSet, getSettings } from './db.js';

const UA = { 'User-Agent': 'kitten-to-cat/0.1 (self-hosted)' };
async function getJSON(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

// Town or postcode search. UK postcodes go to postcodes.io; everything else to Open-Meteo geocoding.
export async function geocode(q) {
  q = String(q || '').trim().slice(0, 80);
  if (!q) return [];
  const pc = q.replace(/\s+/g, '').toUpperCase();
  if (/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(pc)) {
    try {
      const r = await getJSON(`https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`);
      if (r.result) return [{ name: `${r.result.admin_district || r.result.parish || q.toUpperCase()}, ${r.result.country}`, lat: r.result.latitude, lon: r.result.longitude }];
    } catch { /* fall through to town search */ }
  }
  const r = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
  return (r.results || []).map((p) => ({ name: [p.name, p.admin1, p.country].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude }));
}

// WMO weather code to what the window shows.
export function sceneWeather(code, snowfall) {
  if ([71, 73, 75, 77, 85, 86].includes(code) || snowfall > 0) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  if (code >= 2) return 'cloud';
  return 'sun';
}
const WORDS = { sun: 'Sunny', cloud: 'Cloudy', rain: 'Raining', snow: 'Snowing' };

export async function refreshWeather() {
  const s = getSettings();
  const { lat, lon } = s.location;
  const r = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,cloud_cover,precipitation,snowfall,is_day&timezone=auto`);
  const c = r.current || {};
  const scene = sceneWeather(c.weather_code, c.snowfall);
  const wx = { scene, word: c.is_day === 0 && scene === 'sun' ? 'Clear' : WORDS[scene], tempC: c.temperature_2m, code: c.weather_code, at: Date.now(), lat, lon };
  kvSet('weather', wx);
  return wx;
}

export function currentWeather() {
  const wx = kvGet('weather');
  const s = getSettings();
  // stale (over 3 hours) or for an old location: ignore
  if (!wx || Date.now() - wx.at > 3 * 3600000 || Math.abs(wx.lat - s.location.lat) > 0.01 || Math.abs(wx.lon - s.location.lon) > 0.01) return null;
  return wx;
}
