import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { defaults, sanitize } from '../shared/schema.js';
import { newPet } from '../shared/sim.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new Database(path.join(DATA_DIR, 'kitten.db'));
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS days (
    day TEXT PRIMARY KEY, feed INTEGER DEFAULT 0, water INTEGER DEFAULT 0, tickle INTEGER DEFAULT 0, play INTEGER DEFAULT 0,
    seconds REAL DEFAULT 0, play_seconds REAL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, type TEXT NOT NULL, text TEXT);
  CREATE INDEX IF NOT EXISTS log_ts ON log (ts);
`);

export function kvGet(key, fallback = null) { const r = db.prepare('SELECT json FROM kv WHERE key = ?').get(key); return r ? JSON.parse(r.json) : fallback; }
export function kvSet(key, v) { db.prepare('INSERT INTO kv (key, json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json').run(key, JSON.stringify(v)); }

export function getSettings() { const s = kvGet('settings'); if (s) return sanitize(s); const d = sanitize(defaults()); kvSet('settings', d); return d; }
export function saveSettings(s) { const clean = sanitize(s); kvSet('settings', clean); return clean; }

export function getPet() { let p = kvGet('pet'); if (!p) { p = newPet(); kvSet('pet', p); } return p; }
export function savePet(p) { kvSet('pet', p); }

export function getDay(day) {
  return db.prepare('SELECT * FROM days WHERE day = ?').get(day) || { day, feed: 0, water: 0, tickle: 0, play: 0, seconds: 0, play_seconds: 0 };
}
export function saveDay(d) {
  db.prepare(`INSERT INTO days (day, feed, water, tickle, play, seconds, play_seconds) VALUES (@day, @feed, @water, @tickle, @play, @seconds, @play_seconds)
    ON CONFLICT(day) DO UPDATE SET feed = excluded.feed, water = excluded.water, tickle = excluded.tickle, play = excluded.play, seconds = excluded.seconds, play_seconds = excluded.play_seconds`).run(d);
}
export function recentDays(n) { return db.prepare('SELECT * FROM days ORDER BY day DESC LIMIT ?').all(n); }

export function addLog(type, text) { db.prepare('INSERT INTO log (ts, type, text) VALUES (?, ?, ?)').run(Date.now(), type, text); }
export function logSince(ts) { return db.prepare('SELECT * FROM log WHERE ts >= ? ORDER BY ts DESC LIMIT 200').all(ts); }

export function exportAll() {
  return { version: 1, exportedAt: new Date().toISOString(), settings: getSettings(), pet: getPet(), days: db.prepare('SELECT * FROM days').all(), log: db.prepare('SELECT * FROM log ORDER BY ts').all() };
}
export function importAll(b) {
  db.transaction(() => {
    if (b.settings) saveSettings(b.settings);
    if (b.pet) savePet(b.pet);
    if (Array.isArray(b.days)) { db.prepare('DELETE FROM days').run(); for (const d of b.days) saveDay({ seconds: 0, play_seconds: 0, feed: 0, water: 0, tickle: 0, play: 0, ...d }); }
    if (Array.isArray(b.log)) { db.prepare('DELETE FROM log').run(); const st = db.prepare('INSERT INTO log (ts, type, text) VALUES (?, ?, ?)'); for (const l of b.log) st.run(l.ts, l.type, l.text); }
  })();
}
export function resetAll() {
  db.transaction(() => { db.prepare('DELETE FROM days').run(); db.prepare('DELETE FROM log').run(); kvSet('pet', newPet()); })();
}
