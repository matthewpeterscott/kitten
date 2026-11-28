import { SCHEMA, COLLARS, getPath, setPath } from '/shared/schema.js';

const TABS = [['today', 'Today'], ['cat', 'Customise'], ['care', 'Care'], ['weather', 'Weather'], ['system', 'System']];
const SWATCH = {
  'cat.colour': { ginger: '#d9883f', cream: '#e9cfa4', grey: '#8f969f', black: '#1d1c20', white: '#f3f1ec', brown: '#8a6440' },
  'cat.eyes': { green: '#7fae3a', gold: '#e0a526', blue: '#5f9fd6', copper: '#c46a2a', odd: 'linear-gradient(90deg, #5f9fd6 50%, #e0a526 50%)' },
  'cat.collar': { ...Object.fromEntries(Object.entries(COLLARS).map(([k, v]) => [k, v || 'repeating-linear-gradient(45deg, #fff 0 4px, #e6d2b8 4px 8px)'])) }
};
const LOOKS = {
  'Ginger tabby': { colour: 'ginger', pattern: 'tabby', eyes: 'green', fur: 'short', ears: 'upright', tail: 'long', collar: 'red' },
  'Grey tuxedo': { colour: 'grey', pattern: 'tuxedo', eyes: 'gold', fur: 'short', ears: 'upright', tail: 'long', collar: 'blue' },
  'Fluffy calico': { colour: 'cream', pattern: 'calico', eyes: 'odd', fur: 'fluffy', ears: 'tufted', tail: 'fluffy', collar: 'purple' },
  'Black, folded ears': { colour: 'black', pattern: 'solid', eyes: 'gold', fur: 'short', ears: 'folded', tail: 'long', collar: 'gold' },
  'Fluffy white': { colour: 'white', pattern: 'solid', eyes: 'blue', fur: 'fluffy', ears: 'upright', tail: 'fluffy', collar: 'pink' },
  'Big brown tabby': { colour: 'brown', pattern: 'tabby', eyes: 'copper', fur: 'short', ears: 'upright', tail: 'short', collar: 'green', build: 'big' }
};

let tab = location.hash.slice(1) || 'today';
let saved = null, draft = null, summary = null, previewReady = false, previewGrowth = null, previewSky = null;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const preview = $('#preview');

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400); }
const post = (msg) => { if (previewReady) preview.contentWindow.postMessage(msg, location.origin); };
const pushPreview = () => { post({ type: 'preview-cat', cat: draft.cat, growth: previewGrowth }); post({ type: 'preview-sky', sky: previewSky }); };
function markDirty() { $('#savebar').hidden = JSON.stringify(draft) === JSON.stringify(saved); pushPreview(); $('#brand-name').textContent = draft.cat.name; }
window.addEventListener('message', (m) => { if (m.origin === location.origin && m.data?.type === 'preview-ready') { previewReady = true; pushPreview(); } });

// ---------------- generic fields from the schema ----------------
function fieldHtml(f) {
  const v = getPath(draft, f.key);
  const id = 'f-' + f.key.replace('.', '-');
  let ctl;
  if (f.type === 'pills') ctl = `<div class="row">${f.options.map((o) => `<button type="button" class="pill" data-key="${f.key}" data-val="${o}" aria-pressed="${v === o}">${esc(pretty(f.key, o))}</button>`).join('')}</div>`;
  else if (f.type === 'swatch') ctl = `<div class="row">${f.options.map((o) => `<button type="button" class="swatch" data-key="${f.key}" data-val="${o}" aria-pressed="${v === o}" aria-label="${esc(o)}" title="${esc(o)}" style="background: ${SWATCH[f.key][o]}"></button>`).join('')}</div>`;
  else if (f.type === 'toggle') return `<div class="field"><label class="switch"><input type="checkbox" data-key="${f.key}" ${v ? 'checked' : ''}><span>${esc(f.label)}${f.hint ? `<br><span class="sub">${esc(f.hint)}</span>` : ''}</span></label></div>`;
  else if (f.type === 'range') ctl = `<div class="row"><input type="range" id="${id}" data-key="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}"><b data-show="${f.key}">${v}</b></div>`;
  else if (f.type === 'time') ctl = `<input type="time" id="${id}" data-key="${f.key}" value="${v}" style="max-width: 180px">`;
  else if (f.type === 'number') ctl = `<input type="number" id="${id}" data-key="${f.key}" value="${v}" step="any" style="max-width: 180px">`;
  else if (f.type === 'readonly') ctl = `<div>${esc(v)}</div>`;
  else ctl = `<input type="text" id="${id}" data-key="${f.key}" value="${esc(v)}" maxlength="${f.max || 80}">`;
  return `<div class="field"><label for="${id}" class="label">${esc(f.label)}</label>${f.hint ? `<span class="sub">${esc(f.hint)}</span>` : ''}${ctl}</div>`;
}
function pretty(key, o) { return key === 'care.growth' ? { real: 'Real life', faster: 'Faster', kitten: 'Stay a kitten' }[o] : key === 'location.units' ? `°${o}` : o; }
function fields(group, filter = () => true) { return SCHEMA.filter((f) => f.group === group && filter(f)).map(fieldHtml).join(''); }
function bind(root) {
  root.querySelectorAll('[data-key]').forEach((el) => {
    const f = SCHEMA.find((x) => x.key === el.dataset.key);
    if (el.tagName === 'BUTTON') {
      el.addEventListener('click', () => {
        setPath(draft, f.key, el.dataset.val);
        root.querySelectorAll(`[data-key="${f.key}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.val === el.dataset.val)));
        markDirty();
      });
    } else {
      const h = () => {
        let v = f.type === 'toggle' ? el.checked : f.type === 'range' || f.type === 'number' ? Number(el.value) : el.value;
        if (f.key === 'cat.tag') v = String(v).toUpperCase();
        setPath(draft, f.key, v);
        const show = root.querySelector(`[data-show="${f.key}"]`); if (show) show.textContent = v;
        markDirty();
      };
      el.addEventListener('input', h); el.addEventListener('change', h);
    }
  });
}

// ---------------- tabs ----------------
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(([id, label]) => `<button type="button" data-tab="${id}" ${id === tab ? 'aria-current="page"' : ''}>${label}</button>`).join('');
  $('#tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; location.hash = tab; renderTabs(); render(); }));
}
async function render() {
  const p = $('#panel');
  $('#preview-col').hidden = !(tab === 'cat' || tab === 'weather');
  if (tab === 'today') return renderToday(p);
  if (tab === 'cat') {
    p.innerHTML = `<div class="card"><h2>Customise ${esc(draft.cat.name)}</h2><p class="muted" style="margin: 0">Every change shows in the 3D preview straight away.</p></div>
      <div class="card"><h3>Ready-made looks</h3><div class="looks">${Object.entries(LOOKS).map(([n, l]) => `<button type="button" data-look="${esc(n)}"><i style="background: ${SWATCH['cat.colour'][l.colour]}"></i>${esc(n)}</button>`).join('')}</div></div>
      <div class="card">${fields('cat')}</div>
      <div class="card"><h3>See them grow</h3><div class="field" style="border: 0; padding-top: 0"><label for="grow">Preview age<span class="sub"> · preview only</span></label>
      <div class="row"><input type="range" id="grow" min="0" max="1" step="0.01" value="${previewGrowth ?? summary?.age.growth ?? 0}"><b id="grow-label">${previewGrowth == null ? 'now' : ''}</b><button type="button" class="btn" id="grow-now">Now</button></div></div></div>`;
    bind(p);
    p.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => { Object.assign(draft.cat, LOOKS[b.dataset.look]); markDirty(); render(); }));
    const g = $('#grow', p);
    const label = (v) => (v < 0.02 ? '9 weeks' : v < 0.5 ? `${Math.round(2 + v * 8)} months` : v < 0.99 ? `${Math.round(6 + (v - 0.5) * 12)} months` : '1 year+');
    if (previewGrowth != null) $('#grow-label').textContent = label(previewGrowth);
    g.addEventListener('input', () => { previewGrowth = Number(g.value); $('#grow-label').textContent = label(previewGrowth); pushPreview(); });
    $('#grow-now', p).addEventListener('click', () => { previewGrowth = null; $('#grow-label').textContent = 'now'; g.value = summary?.age.growth ?? 0; pushPreview(); });
    return;
  }
  if (tab === 'care') {
    p.innerHTML = `<div class="card"><h2>Care</h2><p class="muted" style="margin: 0">Keep it to a few gentle minutes a day.</p></div>
      <div class="card">${fields('care')}</div>
      <div class="card"><h3>Going away?</h3><p class="muted" style="margin-top: 0">Holiday pause freezes ${esc(draft.cat.name)}'s needs and growing until you're back.</p>
      <button type="button" class="btn ${summary?.holiday ? 'primary' : ''}" id="holiday">${summary?.holiday ? 'End holiday pause' : 'Pause for a holiday'}</button></div>`;
    bind(p);
    $('#holiday', p).addEventListener('click', async () => { const on = !summary?.holiday; await api('/api/admin/holiday', { method: 'POST', body: JSON.stringify({ on }) }); toast(on ? 'Holiday pause on' : 'Welcome back!'); await loadSummary(); render(); });
    return;
  }
  if (tab === 'weather') {
    const w = summary?.weather;
    p.innerHTML = `<div class="card"><h2>Window weather</h2><p class="muted" style="margin: 0">The window shows the real sky and weather for your town, updated every 15 minutes.</p></div>
      <div class="card"><div class="field" style="border: 0"><label for="q">Town or postcode</label>
        <form class="row" id="search"><input type="search" id="q" placeholder="e.g. Bristol or SW1A 1AA" autocomplete="off"><button class="btn dark" type="submit">Find</button></form>
        <div class="results" id="results"></div>
        <div class="sub">Now set to <b>${esc(draft.location.name)}</b> (${draft.location.lat.toFixed(3)}, ${draft.location.lon.toFixed(3)})</div></div>
        ${w ? `<div class="sub" style="padding-bottom: 8px">Latest: ${esc(w.word)}, ${Math.round(w.tempC)}°C · checked ${Math.round((Date.now() - w.at) / 60000)} min ago <button type="button" class="btn" id="wx-refresh" style="min-height: 36px; margin-left: 8px">Check now</button></div>` : '<div class="sub">No weather yet: the server checks shortly after starting. <button type="button" class="btn" id="wx-refresh" style="min-height: 36px; margin-left: 8px">Check now</button></div>'}
      </div>
      <div class="card">${fields('weather', (f) => ['toggle', 'pills'].includes(f.type))}</div>
      <div class="card"><h3>Try the window</h3><p class="muted" style="margin-top: 0">Preview only.</p>
        <div class="row" id="sky-time">${['live', 'day', 'evening', 'night'].map((t) => `<button type="button" class="pill" data-time="${t}" aria-pressed="${(previewSky?.time || 'live') === t}">${t}</button>`).join('')}</div>
        <div class="row" id="sky-wx" style="margin-top: 10px">${['sun', 'cloud', 'rain', 'snow'].map((t) => `<button type="button" class="pill" data-wx="${t}" aria-pressed="${previewSky?.weather === t}">${{ sun: 'sunny', cloud: 'cloudy', rain: 'rain', snow: 'snow' }[t]}</button>`).join('')}</div></div>`;
    bind(p);
    $('#search', p).addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = $('#q', p).value.trim(); if (!q) return;
      $('#results', p).innerHTML = '<div class="sub">Searching…</div>';
      try {
        const list = await api('/api/admin/geocode', { method: 'POST', body: JSON.stringify({ q }) });
        $('#results', p).innerHTML = list.length ? list.map((r, i) => `<button type="button" data-i="${i}">${esc(r.name)} <span class="sub">${r.lat.toFixed(2)}, ${r.lon.toFixed(2)}</span></button>`).join('') : '<div class="sub">Nothing found. Try a nearby town.</div>';
        $('#results', p).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
          const r = list[Number(b.dataset.i)]; draft.location.name = r.name; draft.location.lat = r.lat; draft.location.lon = r.lon; markDirty(); render(); toast('Press Save to use this place');
        }));
      } catch (err) { $('#results', p).innerHTML = `<div class="sub">${esc(err.message)}</div>`; }
    });
    $('#wx-refresh', p)?.addEventListener('click', async () => { try { await api('/api/admin/weather/refresh', { method: 'POST' }); await loadSummary(); render(); toast('Weather updated'); } catch (err) { toast(err.message); } });
    const setSky = (time, wx) => {
      const t = time ?? previewSky?.time ?? 'live', w = wx ?? previewSky?.weather ?? summary?.weather?.scene ?? 'sun';
      previewSky = t === 'live' && !wx && !previewSky?.weather ? null : { time: t === 'live' ? 'day' : t, weather: w };
      pushPreview(); render();
    };
    p.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => setSky(b.dataset.time, null)));
    p.querySelectorAll('[data-wx]').forEach((b) => b.addEventListener('click', () => setSky(null, b.dataset.wx)));
    return;
  }
  if (tab === 'system') {
    p.innerHTML = `<div class="card"><h2>System</h2><p class="muted" style="margin: 0">${summary?.displays ?? 0} screen(s) connected.</p></div>
      <div class="card"><h3>Screens</h3><button type="button" class="btn" id="reload">Reload all screens</button></div>
      <div class="card"><h3>Backup</h3><div class="row"><a class="btn" href="/api/admin/backup" download>Download backup</a><label class="btn">Restore from file<input type="file" id="restore" accept="application/json" hidden></label></div>
        <p class="sub">A backup keeps the cat, its age, settings and care history.</p></div>
      <div class="card"><h3>A new kitten</h3><p class="muted" style="margin-top: 0">Starts again with a 9-week-old kitten and clears the care history. Download a backup first if you might want this cat back.</p>
        <div class="row"><input type="text" id="confirm" placeholder="Type NEW KITTEN" style="max-width: 220px"><button type="button" class="btn danger" id="reset">Start again</button></div></div>`;
    $('#reload', p).addEventListener('click', async () => { const r = await api('/api/admin/reload', { method: 'POST' }); toast(`Reloaded ${r.displays} screen(s)`); });
    $('#restore', p).addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f || !confirm('Replace everything with this backup?')) return;
      try { await api('/api/admin/restore', { method: 'POST', body: await f.text() }); toast('Restored'); await load(); } catch (err) { toast(err.message); }
    });
    $('#reset', p).addEventListener('click', async () => {
      try { await api('/api/admin/reset', { method: 'POST', body: JSON.stringify({ confirm: $('#confirm', p).value.trim().toUpperCase() }) }); toast('A new kitten has arrived'); await load(); } catch (err) { toast(err.message); }
    });
  }
}

async function renderToday(p) {
  await loadSummary();
  const s = summary, name = esc(s.settings.cat.name);
  const goal = s.settings.care.goal;
  const max = Math.max(goal * 1.6, ...s.week.map((d) => d.minutes));
  const todo = ['feed', 'water', 'tickle', 'play'].filter((k) => !s.today[k]);
  p.innerHTML = `<div class="stats">
      <div class="card stat"><span>Age</span><b>${esc(s.age.label)}</b><span>${esc(s.age.stage)}${s.settings.care.growth === 'kitten' ? ' · staying a kitten' : ''}</span></div>
      <div class="card stat"><span>Care streak</span><b>${s.streak} day${s.streak === 1 ? '' : 's'}</b><span>All four kinds of care</span></div>
      <div class="card stat"><span>Care today</span><b>${s.today.minutes} of ${goal} min</b><span>${todo.length ? `Still to do: ${todo.join(', ')}` : 'All done today'}</span></div>
      <div class="card stat"><span>Mood</span><b>${esc(s.holiday ? 'On holiday' : s.asleep ? 'Asleep' : s.mood.mood)}</b><span>Food ${s.levels.food} · water ${s.levels.water} · love ${s.levels.love} · play ${s.levels.play}</span></div>
    </div>
    <div class="card"><div class="row" style="justify-content: space-between"><h3 style="margin: 0">Care this week</h3><span class="muted">Minutes a day · goal ${goal}</span></div>
      <div class="chart" style="margin-top: 16px"><div class="goal" style="bottom: ${(goal / max) * 100}%"></div>${s.week.map((d, i) => `<div class="bar ${i === 6 ? 'today' : ''}" style="height: ${(d.minutes / max) * 100}%" title="${d.minutes} min"></div>`).join('')}</div>
      <div class="days">${s.week.map((d) => `<span>${esc(d.label)}</span>`).join('')}</div></div>
    <div class="card log"><h3>Today with ${name}</h3>${s.log.length ? s.log.map((l) => `<div><span>${esc(l.text)}</span><span class="muted">${new Date(l.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') : '<p class="muted">Nothing yet today.</p>'}</div>`;
}

async function loadSummary() { summary = await api('/api/admin/summary'); }

$('#save').addEventListener('click', async () => {
  try { saved = await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(draft) }); draft = clone(saved); markDirty(); toast('Saved. The iPad has updated.'); await loadSummary(); }
  catch (err) { toast(`Save failed: ${err.message}`); }
});
$('#discard').addEventListener('click', () => { draft = clone(saved); markDirty(); render(); });
window.addEventListener('beforeunload', (e) => { if (JSON.stringify(draft) !== JSON.stringify(saved)) e.preventDefault(); });
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t && t !== tab && TABS.some(([id]) => id === t)) { tab = t; renderTabs(); render(); } });

async function load() {
  saved = await api('/api/admin/settings'); draft = clone(saved);
  await loadSummary();
  renderTabs(); render(); markDirty();
}
load();
