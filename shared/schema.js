// Settings: used by the server (defaults, validation) and the admin page (forms).

export const COLLARS = { none: null, red: '#c8312b', blue: '#2f6fb0', purple: '#7a3fa0', gold: '#e2b13c', pink: '#e46a9a', green: '#3f8f32' };

export const SCHEMA = [
  // the cat
  { group: 'cat', key: 'cat.name', label: 'Name', type: 'text', default: 'Biscuit', max: 20 },
  { group: 'cat', key: 'cat.colour', label: 'Coat colour', type: 'swatch', options: ['ginger', 'cream', 'grey', 'black', 'white', 'brown'], default: 'ginger' },
  { group: 'cat', key: 'cat.pattern', label: 'Pattern', type: 'pills', options: ['solid', 'tabby', 'tuxedo', 'bicolour', 'calico'], default: 'tabby' },
  { group: 'cat', key: 'cat.eyes', label: 'Eyes', type: 'swatch', options: ['green', 'gold', 'blue', 'copper', 'odd'], default: 'green', hint: 'Kittens start with blue eyes, which change as they grow' },
  { group: 'cat', key: 'cat.fur', label: 'Fur', type: 'pills', options: ['short', 'fluffy'], default: 'short' },
  { group: 'cat', key: 'cat.build', label: 'Size when grown', type: 'pills', options: ['petite', 'medium', 'big'], default: 'medium' },
  { group: 'cat', key: 'cat.ears', label: 'Ears', type: 'pills', options: ['upright', 'folded', 'tufted'], default: 'upright' },
  { group: 'cat', key: 'cat.tail', label: 'Tail', type: 'pills', options: ['long', 'short', 'fluffy'], default: 'long' },
  { group: 'cat', key: 'cat.collar', label: 'Collar', type: 'swatch', options: Object.keys(COLLARS), default: 'red' },
  { group: 'cat', key: 'cat.tag', label: 'Name tag', type: 'text', default: 'BISCUIT', max: 10 },

  // care
  { group: 'care', key: 'care.growth', label: 'Growing speed', type: 'pills', options: ['real', 'faster', 'kitten'], default: 'real', hint: 'Real life: grown up in about a year. Faster: about 3 months. Kitten: stays a kitten.' },
  { group: 'care', key: 'care.goal', label: 'Daily care goal (minutes)', type: 'range', min: 2, max: 15, step: 1, default: 5 },
  { group: 'care', key: 'care.playMinutes', label: 'Play time per day (minutes)', type: 'range', min: 1, max: 10, step: 1, default: 3, hint: 'After this the cat curls up for a nap' },
  { group: 'care', key: 'care.wake', label: 'Awake from', type: 'time', default: '07:00' },
  { group: 'care', key: 'care.bedtime', label: 'Bedtime', type: 'time', default: '19:30' },
  { group: 'care', key: 'care.gentle', label: 'Gentle mode', type: 'toggle', default: true, hint: 'Never gets ill. If a day is missed the cat just gets sleepy and is extra pleased to see you' },
  { group: 'care', key: 'care.reminder', label: 'Soft meow reminder', type: 'toggle', default: true },
  { group: 'care', key: 'care.reminderTime', label: 'Reminder time', type: 'time', default: '17:00' },
  { group: 'care', key: 'care.sound', label: 'Sounds on the iPad', type: 'toggle', default: true },
  { group: 'care', key: 'care.volume', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },

  // window weather
  { group: 'weather', key: 'location.name', label: 'Place', type: 'readonly', default: 'London, England' },
  { group: 'weather', key: 'location.lat', label: 'Latitude', type: 'number', min: -90, max: 90, default: 51.5072 },
  { group: 'weather', key: 'location.lon', label: 'Longitude', type: 'number', min: -180, max: 180, default: -0.1276 },
  { group: 'weather', key: 'location.realSky', label: 'Real day and night in the window', type: 'toggle', default: true },
  { group: 'weather', key: 'location.units', label: 'Temperature', type: 'pills', options: ['C', 'F'], default: 'C' },
  { group: 'weather', key: 'location.showChip', label: 'Show the weather label', type: 'toggle', default: true }
];

export function getPath(o, k) { return k.split('.').reduce((a, p) => (a == null ? undefined : a[p]), o); }
export function setPath(o, k, v) {
  const parts = k.split('.'); let x = o;
  for (let i = 0; i < parts.length - 1; i++) { if (typeof x[parts[i]] !== 'object' || x[parts[i]] === null) x[parts[i]] = {}; x = x[parts[i]]; }
  x[parts[parts.length - 1]] = v;
}
export function defaults() { const o = {}; for (const f of SCHEMA) setPath(o, f.key, f.default); return o; }

export function sanitize(input) {
  const out = {};
  for (const f of SCHEMA) {
    let v = getPath(input || {}, f.key);
    if (v === undefined) v = f.default;
    switch (f.type) {
      case 'toggle': v = v === true || v === 'true'; break;
      case 'range': case 'number': v = Number(v); if (!Number.isFinite(v)) v = f.default; if (f.min != null) v = Math.max(f.min, v); if (f.max != null) v = Math.min(f.max, v); break;
      case 'pills': case 'swatch': v = f.options.includes(String(v)) ? String(v) : f.default; break;
      case 'time': v = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : f.default; break;
      default: v = String(v ?? '').slice(0, f.max || 80);
    }
    setPath(out, f.key, v);
  }
  if (!out.cat.name.trim()) out.cat.name = 'Biscuit';
  out.cat.tag = out.cat.tag.toUpperCase();
  return out;
}
