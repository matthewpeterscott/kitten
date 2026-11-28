import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getSettings, saveSettings, getPet, savePet, getDay, saveDay, recentDays, addLog, logSince, exportAll, importAll, resetAll } from './db.js';
import { geocode, refreshWeather, currentWeather } from './weather.js';
import { needLevels, ageDays, growthOf, stageOf, ageLabel, moodOf, setGrowth, isBedtime, dayKey, effNow, NEEDS } from '../shared/sim.js';
import { SCHEMA } from '../shared/schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' }, bodyLimit: 20 * 1024 * 1024 });
await app.register(fastifyWebsocket);

// ---------- admin auth (HTTP Basic) ----------
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
function isAdminPath(req) {
  let p = req.url.split('?')[0];
  try { p = decodeURIComponent(p); } catch { return true; }
  p = p.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
  const route = req.routeOptions?.url || '';
  return p.startsWith('/admin') || p.startsWith('/api/admin') || route.startsWith('/api/admin');
}
app.addHook('onRequest', async (req, reply) => {
  if (!isAdminPath(req)) return;
  if (!ADMIN_PASSWORD) { reply.code(503).type('text/plain').send('Set ADMIN_PASSWORD to use the admin page.'); return reply; }
  const [scheme, enc] = (req.headers.authorization || '').split(' ');
  if (scheme === 'Basic' && enc) {
    const [u, ...rest] = Buffer.from(enc, 'base64').toString().split(':');
    if (same(u, ADMIN_USER) && same(rest.join(':'), ADMIN_PASSWORD)) return;
  }
  reply.code(401).header('WWW-Authenticate', 'Basic realm="Kitten admin"').send('Authentication required');
  return reply;
});

// ---------- static ----------
await app.register(fastifyStatic, { root: path.join(ROOT, 'public'), prefix: '/' });
await app.register(fastifyStatic, { root: path.join(ROOT, 'shared'), prefix: '/shared/', decorateReply: false });
await app.register(fastifyStatic, { root: path.join(ROOT, 'node_modules', 'three'), prefix: '/vendor/three/', decorateReply: false, maxAge: '7d' });
await app.register(fastifyStatic, { root: path.join(ROOT, 'node_modules', '@fontsource', 'fredoka'), prefix: '/fonts/fredoka/', decorateReply: false, maxAge: '30d' });
await app.register(fastifyStatic, { root: path.join(ROOT, 'node_modules', '@fontsource', 'nunito'), prefix: '/fonts/nunito/', decorateReply: false, maxAge: '30d' });
app.get('/', (req, reply) => reply.redirect('/display/'));
app.get('/healthz', () => ({ ok: true }));

// ---------- live updates ----------
const clients = new Set();
const broadcast = (msg) => { const d = JSON.stringify(msg); for (const c of clients) { try { c.send(d); } catch { /* gone */ } } };
app.get('/ws', { websocket: true }, (socket) => { clients.add(socket); socket.on('close', () => clients.delete(socket)); });
setInterval(() => broadcast({ type: 'ping' }), 30000);

// ---------- state ----------
function state() {
  const s = getSettings();
  const pet = getPet();
  const now = Date.now();
  const levels = needLevels(pet, now, s.care.gentle);
  const days = ageDays(pet, now);
  const today = getDay(dayKey(new Date()));
  return {
    settings: s,
    pet: { ...pet },
    levels,
    mood: moodOf(levels),
    age: { days, label: ageLabel(days), stage: stageOf(days), growth: growthOf(days) },
    today: { feed: !!today.feed, water: !!today.water, tickle: !!today.tickle, play: !!today.play, minutes: Math.round(today.seconds / 6) / 10, playLeft: Math.max(0, s.care.playMinutes * 60 - today.play_seconds) },
    asleep: isBedtime(new Date(), s.care),
    holiday: !!pet.holiday,
    weather: currentWeather(),
    serverTime: now
  };
}
const push = () => broadcast({ type: 'state', state: state() });

app.get('/api/state', () => state());

// The child's care actions.
app.post('/api/act', (req, reply) => {
  const { type } = req.body || {};
  const seconds = Math.max(0, Math.min(180, Number(req.body?.seconds) || 0));
  const s = getSettings();
  const pet = getPet();
  if (pet.holiday) return reply.code(409).send({ error: `${s.cat.name} is on holiday` });
  if (isBedtime(new Date(), s.care)) return reply.code(409).send({ error: `${s.cat.name} is asleep` });
  const now = Date.now();
  const levels = needLevels(pet, now, s.care.gentle);
  const day = getDay(dayKey(new Date()));
  const name = s.cat.name;
  const set = (n, v) => { pet.needs[n] = { v: Math.max(0, Math.min(100, v)), at: effNow(pet, now) }; };
  let text;
  switch (type) {
    case 'feed': set('food', 100); day.feed = 1; day.seconds += 25; text = `Fed ${name}`; break;
    case 'water': set('water', 100); day.water = 1; day.seconds += 20; text = `Filled ${name}'s water bowl`; break;
    case 'tickle': {
      const s2 = Math.max(1, seconds);
      set('love', levels.love + s2 * 14); if (s2 >= 3) day.tickle = 1; day.seconds += s2 + 5;
      text = `Tickles for ${Math.round(s2)} s · ${name} purred`; break;
    }
    case 'play': {
      const allowed = Math.max(0, s.care.playMinutes * 60 - day.play_seconds);
      const s2 = Math.min(seconds, allowed);
      if (s2 <= 0) return reply.code(409).send({ error: `${name} has played enough today` });
      set('play', levels.play + s2 * 1.4); if (s2 >= 20) day.play = 1; day.play_seconds += s2; day.seconds += s2;
      const pounces = Math.max(0, Math.min(99, Number(req.body?.pounces) || 0));
      text = `${req.body?.toy === 'feather' ? 'Feather' : 'Laser'} play · ${Math.floor(s2 / 60) ? `${Math.floor(s2 / 60)} min ` : ''}${Math.round(s2 % 60)} s${pounces ? `, ${pounces} pounces` : ''}`;
      break;
    }
    default: return reply.code(400).send({ error: 'unknown action' });
  }
  savePet(pet); saveDay(day); addLog(type, text); push();
  return state();
});

// ---------- admin ----------
app.get('/api/admin/schema', () => SCHEMA);
app.get('/api/admin/settings', () => getSettings());
app.put('/api/admin/settings', (req) => {
  const before = getSettings();
  const saved = saveSettings(req.body || {});
  if (saved.care.growth !== before.care.growth) { const pet = getPet(); setGrowth(pet, saved.care.growth, Date.now()); savePet(pet); }
  if (saved.location.lat !== before.location.lat || saved.location.lon !== before.location.lon) refreshWeather().then(push).catch((e) => app.log.warn(`weather: ${e.message}`));
  push();
  return saved;
});
app.post('/api/admin/geocode', async (req, reply) => {
  try { return await geocode(req.body?.q); } catch (e) { return reply.code(502).send({ error: `Search failed: ${e.message}` }); }
});
app.post('/api/admin/weather/refresh', async (req, reply) => {
  try { const w = await refreshWeather(); push(); return w; } catch (e) { return reply.code(502).send({ error: e.message }); }
});
app.get('/api/admin/summary', () => {
  const st = state();
  const days = recentDays(60);
  const byDay = Object.fromEntries(days.map((d) => [d.day, d]));
  const week = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d); week.push({ day: k, label: d.toLocaleDateString('en-GB', { weekday: 'short' }), minutes: Math.round(((byDay[k]?.seconds) || 0) / 6) / 10 }); }
  // streak: consecutive days with all four kinds of care, counting back from today (or yesterday if today isn't finished yet)
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = new Date(); d.setDate(d.getDate() - i); const r = byDay[dayKey(d)];
    const full = r && r.feed && r.water && r.tickle && r.play;
    if (full) streak++; else if (i > 0) break;
  }
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  return { ...st, week, streak, log: logSince(midnight.getTime()), displays: clients.size };
});
app.post('/api/admin/holiday', (req) => {
  const pet = getPet(); const now = Date.now(); const on = !!req.body?.on;
  if (on && !pet.holiday) { pet.holiday = { since: now }; addLog('holiday', 'Holiday pause started'); }
  if (!on && pet.holiday) {
    const gap = now - pet.holiday.since;
    for (const n of NEEDS) pet.needs[n].at += gap;
    pet.age.at += gap;
    pet.holiday = null; addLog('holiday', 'Back from holiday');
  }
  savePet(pet); push(); return state();
});
app.post('/api/admin/reload', () => { broadcast({ type: 'reload' }); return { ok: true, displays: clients.size }; });
app.get('/api/admin/backup', (req, reply) => { reply.header('Content-Disposition', `attachment; filename="kitten-backup-${dayKey(new Date())}.json"`); return exportAll(); });
app.post('/api/admin/restore', (req, reply) => {
  if (!req.body?.settings || !req.body?.pet) return reply.code(400).send({ error: 'Not a kitten backup file' });
  importAll(req.body); broadcast({ type: 'reload' }); return { ok: true };
});
app.post('/api/admin/reset', (req, reply) => {
  if (req.body?.confirm !== 'NEW KITTEN') return reply.code(400).send({ error: 'Type NEW KITTEN to confirm' });
  resetAll(); const pet = getPet(); setGrowth(pet, getSettings().care.growth, Date.now()); savePet(pet); addLog('reset', 'A new kitten arrived'); push(); return state();
});

// ---------- timers ----------
const tickWeather = () => refreshWeather().then(push).catch((e) => app.log.warn(`weather: ${e.message}`));
setTimeout(tickWeather, 3000);
setInterval(tickWeather, 15 * 60000);
// push a fresh state every minute so needs and bedtime stay current on every screen
setInterval(push, 60000);

await app.listen({ port: PORT, host: '0.0.0.0' });
if (!ADMIN_PASSWORD) app.log.warn('ADMIN_PASSWORD is not set: the admin page is disabled.');
