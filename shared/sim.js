// The pet simulation: needs that slowly drop, age that grows at real-life speed, mood and what the cat says.
// Shared by the server (the source of truth) and the iPad (smooth in-between updates).

export const DAY = 86400000;
export const HOUR = 3600000;
// hours for each need to drain from full to empty
export const DRAIN_HOURS = { food: 26, water: 22, love: 30, play: 34 };
export const NEEDS = ['food', 'water', 'love', 'play'];
export const START_AGE_DAYS = 63; // adopted at 9 weeks
const GROWTH_MULT = { real: 1, faster: 4, kitten: 0 };

export function newPet(now = Date.now()) {
  const needs = {};
  for (const n of NEEDS) needs[n] = { v: 80, at: now };
  return { adoptedAt: now, age: { days: START_AGE_DAYS, at: now, mult: 1 }, needs, holiday: null, version: 1 };
}

// "Effective now": time stands still for the cat while on holiday.
export function effNow(pet, now) { return pet.holiday ? pet.holiday.since : now; }

export function needLevels(pet, now, gentle = true) {
  const t = effNow(pet, now);
  const out = {};
  for (const n of NEEDS) {
    const s = pet.needs[n];
    let v = s.v - ((t - s.at) / HOUR) * (100 / DRAIN_HOURS[n]);
    v = Math.max(gentle ? 12 : 0, Math.min(100, v));
    out[n] = Math.round(v);
  }
  return out;
}

export function ageDays(pet, now) {
  const t = effNow(pet, now);
  return pet.age.days + ((t - pet.age.at) / DAY) * pet.age.mult;
}

// Re-anchor age when the growth speed changes, so age never jumps.
export function setGrowth(pet, growth, now) {
  pet.age = { days: ageDays(pet, now), at: effNow(pet, now), mult: GROWTH_MULT[growth] ?? 1 };
}

// 0 = 9-week kitten, 0.5 = 6 months, 1 = grown up at a year.
export function growthOf(days) {
  if (days <= START_AGE_DAYS) return 0;
  if (days < 183) return ((days - START_AGE_DAYS) / (183 - START_AGE_DAYS)) * 0.5;
  if (days < 365) return 0.5 + ((days - 183) / (365 - 183)) * 0.5;
  return 1;
}

export function stageOf(days) {
  return days < 183 ? 'Kitten' : days < 365 ? 'Young cat' : 'Grown-up cat';
}

export function ageLabel(days) {
  const d = Math.floor(days);
  if (d < 112) return `${Math.floor(d / 7)} weeks old`;
  const months = Math.floor(d / 30.44);
  if (months < 24) return `${months} months old`;
  const years = Math.floor(d / 365.25);
  return `${years} year${years === 1 ? '' : 's'} old`;
}

export function moodOf(levels) {
  const low = NEEDS.reduce((a, n) => (levels[n] < levels[a] ? n : a), 'food');
  const v = levels[low];
  if (v <= 15) return { mood: 'Sleepy', low, text: { food: "I'm so hungry…", water: "I'm so thirsty…", love: 'I missed you…', play: 'I missed you…' }[low] };
  if (v < 45) return { mood: { food: 'Hungry', water: 'Thirsty', love: 'Lonely', play: 'Bored' }[low], low, text: { food: "I'm hungry!", water: "I'm thirsty!", love: 'Cuddle me?', play: "Let's play!" }[low] };
  if (v < 70) return { mood: 'Content', low, text: { food: 'Snack time?', water: 'Some water?', love: 'Stroke me?', play: 'Play with me?' }[low] };
  return { mood: 'Happy', low: null, text: null };
}

export function minutesOf(hhmm) { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; }

// Is the cat asleep at this local time?
export function isBedtime(date, care) {
  const m = date.getHours() * 60 + date.getMinutes();
  const wake = minutesOf(care.wake), bed = minutesOf(care.bedtime);
  return wake < bed ? m < wake || m >= bed : m >= bed && m < wake;
}

export function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
