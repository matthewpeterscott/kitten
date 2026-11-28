import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCat } from '/display/cat.js';
import { buildRoom } from '/display/room.js';
import { sunTimes } from '/display/sun.js';
import { needLevels, moodOf, minutesOf, dayKey } from '/shared/sim.js';
import { COLLARS } from '/shared/schema.js';
import * as sfx from '/display/audio.js';

const PREVIEW = new URLSearchParams(location.search).has('preview');
if (PREVIEW) document.body.classList.add('preview');
const $ = (id) => document.getElementById(id);

// ---------------- renderer, scene, camera ----------------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// ?fx=low renders at lower resolution, for older iPads
const LOWFX = new URLSearchParams(location.search).get('fx') === 'low';
renderer.setPixelRatio(LOWFX ? 0.75 : Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = !LOWFX; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#efdfc6');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const CAM = PREVIEW ? { pos: [0, 0.45, 1.6], target: [0.05, 0.5, 0] } : { pos: [0, 0.5, 1.95], target: [0.05, 0.52, 0] };
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 50);
camera.position.set(...CAM.pos); camera.lookAt(...CAM.target);
const DESIGN = 1180 / 820;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep the same width of room in view on taller (4:3) screens
  camera.fov = camera.aspect < DESIGN ? (2 * Math.atan(Math.tan((42 * Math.PI) / 360) * (DESIGN / camera.aspect)) * 180) / Math.PI : 42;
  camera.updateProjectionMatrix();
  document.documentElement.style.setProperty('--k', Math.min(w / 1180, h / 820));
}
window.addEventListener('resize', resize); resize();

const room = buildRoom();
scene.add(room.group);
room.setFood(0.15); room.setWater(0.3);
const HOME = room.spots.home;

// The actor holds the cat model, so the cat can be rebuilt (new look, older) without losing its place.
const actor = new THREE.Group(); actor.position.set(HOME[0], 0, HOME[1]); scene.add(actor);
let model = null, refs = null, catKey = '';

// ---------------- state from the server ----------------
let S = null;               // latest state
let offset = 0;             // server clock minus ours
let previewCat = null, previewGrowth = null, previewSky = null;
const now = () => Date.now() + offset;

function catOptions() {
  const c = previewCat || S.settings.cat;
  return { stage: 'kitten', colour: c.colour, pattern: c.pattern, eyes: c.eyes, fur: c.fur, build: c.build, ears: c.ears, tail: c.tail, collar: COLLARS[c.collar] ?? null, growth: previewGrowth ?? S.age.growth, look: [0, 0.3, 2] };
}
function ensureCat() {
  const o = catOptions();
  const key = JSON.stringify({ ...o, growth: Math.round(o.growth * 100) });
  if (key === catKey) return;
  catKey = key;
  if (model) { actor.remove(model); model.traverse((n) => { n.geometry?.dispose(); if (n.material) { n.material.map?.dispose(); n.material.dispose(); } }); }
  model = buildCat(o);
  model.scale.multiplyScalar(1.5);
  model.traverse((n) => { if (n.isMesh) n.userData.isCat = true; });
  refs = model.userData.refs;
  actor.add(model);
}

// ---------------- animation state ----------------
const anim = { blink: 0, nextBlink: 2, happy: 0, wide: 0, crouch: 0, sleep: 0, eating: false, lapping: false, hop: 0, hopV: 0, yaw: 0, lookAt: new THREE.Vector3(...CAM.pos), lookMode: 'camera' };
let desiredYaw = 0;
let walk = null; // { x, z, speed, hop, resolve }
let mode = 'idle'; // idle | busy | tickle | play | sleep
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function walkTo(x, z, speed = 0.5, hop = 0.022) {
  return new Promise((resolve) => { walk = { x, z, speed, hop, resolve }; });
}
const walkHome = async () => { await walkTo(HOME[0], HOME[1]); faceCamera(); };
// where to stand to reach a bowl: a little way back from it, toward home
function besideBowl([bx, bz]) { const dx = HOME[0] - bx, dz = HOME[1] - bz, d = Math.hypot(dx, dz) || 1; return [bx + (dx / d) * 0.2, bz + (dz / d) * 0.2]; }
function faceTo(x, z) { desiredYaw = Math.atan2(x - actor.position.x, z - actor.position.z); }
function faceCamera() { faceTo(camera.position.x, camera.position.z); }
function angleLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

const tmp = new THREE.Vector3();
function updateCat(dt, t) {
  if (!model) return;
  // walking: little hops, turning toward where it's going
  if (walk) {
    const dx = walk.x - actor.position.x, dz = walk.z - actor.position.z, d = Math.hypot(dx, dz);
    if (d < 0.02) { const r = walk.resolve; walk = null; anim.hop = 0; r(); }
    else {
      const step = Math.min(d, walk.speed * dt);
      actor.position.x += (dx / d) * step; actor.position.z += (dz / d) * step;
      desiredYaw = Math.atan2(dx, dz);
      anim.hop = Math.abs(Math.sin(t * 0.012)) * walk.hop;
    }
  }
  // pounce arc
  if (anim.hopV !== 0 || anim.pounceY > 0) {
    anim.pounceY = (anim.pounceY || 0) + anim.hopV * dt; anim.hopV -= 2.2 * dt;
    if (anim.pounceY <= 0) { anim.pounceY = 0; anim.hopV = 0; }
  }
  actor.rotation.y = angleLerp(actor.rotation.y, desiredYaw, Math.min(1, dt * 6));
  model.position.y = anim.hop + (anim.pounceY || 0);

  // breathing, crouching, sleeping
  const breath = Math.sin(t * (anim.sleep > 0.5 ? 0.0016 : 0.0026)) * 0.014;
  refs.torso.scale.set(1 + breath * 0.5, (1 + breath) * (1 - anim.crouch * 0.2) * (1 - anim.sleep * 0.18), 1 + breath * 0.5);
  model.rotation.z = anim.sleep * 0.12;
  refs.head.position.copy(refs.headHome); refs.head.position.y *= 1 - anim.crouch * 0.2 - anim.sleep * 0.25;

  // tail sway: lazy when calm, twitchy when hunting
  const tailAmp = anim.wide > 0.5 ? 0.5 : anim.sleep > 0.5 ? 0.05 : 0.22;
  refs.tail.rotation.y = Math.sin(t * (anim.wide > 0.5 ? 0.009 : 0.0016)) * tailAmp;

  // head: look at the camera, a toy or a bowl
  model.updateMatrixWorld(true);
  tmp.copy(anim.lookAt); model.worldToLocal(tmp); tmp.sub(refs.head.position);
  let yaw = Math.max(-0.9, Math.min(0.9, Math.atan2(tmp.x, tmp.z)));
  let pitch = Math.max(-0.5, Math.min(0.6, -Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z))));
  if (anim.eating || anim.lapping) pitch = 0.62 + Math.sin(t * (anim.lapping ? 0.02 : 0.011)) * 0.1;
  if (anim.sleep > 0.5) { pitch = 0.35; yaw = 0.2; }
  refs.head.rotation.y += (yaw - refs.head.rotation.y) * Math.min(1, dt * 5);
  refs.head.rotation.x += (pitch - refs.head.rotation.x) * Math.min(1, dt * 5);
  refs.head.rotation.z = anim.happy * 0.12 * Math.sin(t * 0.003);

  // eyes: blink, happy squint, sleep, wide pupils for play
  anim.nextBlink -= dt;
  if (anim.nextBlink <= 0) { anim.blink = 1; anim.nextBlink = 2.5 + Math.random() * 4; }
  anim.blink = Math.max(0, anim.blink - dt * 7);
  const close = Math.max(anim.blink > 0.5 ? 1 - Math.abs(anim.blink - 0.75) * 4 : 0, anim.happy * 0.8, anim.sleep * 0.94);
  for (const e of refs.eyes) {
    e.scale.y = Math.max(0.06, 1 - close);
    const want = anim.wide > 0.5 ? e.userData.maps.wide : e.userData.maps.normal;
    if (e.material.map !== want) { e.material.map = want; e.material.needsUpdate = true; }
  }
  for (const r of refs.rims) r.scale.y = Math.max(0.06, 1 - close);
}

// ---------------- HUD ----------------
const NEED_UI = {
  food: { label: 'Food', colour: '#d9542b', icon: '<svg viewBox="0 0 34 22"><path d="M2 11 C8 2 20 2 26 11 C20 20 8 20 2 11Z M26 11 L33 4 V18Z" fill="#d9542b"/></svg>' },
  water: { label: 'Water', colour: '#2878b8', icon: '<svg viewBox="0 0 24 30"><path d="M12 2 C12 2 3 13 3 19 a9 9 0 0 0 18 0 C21 13 12 2 12 2Z" fill="#2878b8"/></svg>' },
  love: { label: 'Love', colour: '#c4467a', icon: '<svg viewBox="0 0 30 28"><path d="M15 26 C5 18 2 13 2 8.5 A6.5 6.5 0 0 1 15 6 A6.5 6.5 0 0 1 28 8.5 C28 13 25 18 15 26Z" fill="#c4467a"/></svg>' },
  play: { label: 'Play', colour: '#3f8f32', icon: '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="12" fill="#3f8f32"/><path d="M5 10 Q15 16 25 9 M4 18 Q15 12 26 20 M12 3 Q18 15 13 27" stroke="#d6efc9" stroke-width="2" fill="none"/></svg>' }
};
$('needs').innerHTML = Object.entries(NEED_UI).map(([k, n]) => `<div class="need"><div class="ring" id="ring-${k}"><div>${n.icon}</div></div><span>${n.label}</span></div>`).join('');
const PAW = (on) => `<svg viewBox="0 0 26 24" role="img" aria-label="${on ? 'done' : 'not yet'}"><ellipse cx="13" cy="16" rx="7" ry="6" fill="${on ? '#c4467a' : '#e3cdb4'}"/><circle cx="5" cy="9" r="3" fill="${on ? '#c4467a' : '#e3cdb4'}"/><circle cx="10" cy="4" r="3" fill="${on ? '#c4467a' : '#e3cdb4'}"/><circle cx="16" cy="4" r="3" fill="${on ? '#c4467a' : '#e3cdb4'}"/><circle cx="21" cy="9" r="3" fill="${on ? '#c4467a' : '#e3cdb4'}"/></svg>`;
const ACT_NEED = { feed: 'food', water: 'water', tickle: 'love', play: 'play' };

function levels() { return S ? needLevels(S.pet, now(), S.settings.care.gentle) : { food: 80, water: 80, love: 80, play: 80 }; }

function renderHud() {
  if (!S || PREVIEW) return;
  const L = levels();
  const name = S.settings.cat.name;
  $('name').textContent = name;
  document.querySelectorAll('.catname').forEach((n) => { n.textContent = name; });
  $('age').textContent = `${S.age.stage} · ${S.age.label}`;
  $('paws').innerHTML = ['feed', 'water', 'tickle', 'play'].map((k) => PAW(S.today[k])).join('');
  for (const k of Object.keys(NEED_UI)) $(`ring-${k}`).style.background = `conic-gradient(${NEED_UI[k].colour} 0 ${L[k]}%, #f1dcc4 ${L[k]}% 100%)`;
  const resting = S.asleep || S.holiday;
  document.querySelectorAll('.act').forEach((b) => {
    b.disabled = mode !== 'idle' || resting;
    b.querySelector('.badge').hidden = L[ACT_NEED[b.dataset.act]] >= 50 || resting;
  });
  $('actions').hidden = mode === 'play' || mode === 'tickle';
  $('sleep').hidden = !resting;
  $('sleep-text').textContent = S.holiday ? `${name} is on holiday. Back soon!` : `${name} is asleep. Wakes at ${S.settings.care.wake}`;
  // weather label under the window
  const w = S.weather, chip = $('weather');
  chip.hidden = !w || !S.settings.location.showChip || mode === 'play';
  if (w) {
    const temp = S.settings.location.units === 'F' ? `${Math.round(w.tempC * 9 / 5 + 32)}°F` : `${Math.round(w.tempC)}°C`;
    const place = (S.settings.location.name || '').split(',')[0];
    chip.innerHTML = `${WX_ICON[w.scene] || ''}<span>${w.word} in ${place} · ${temp}</span>`;
  }
}
const WX_ICON = {
  sun: '<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="7" fill="#f2b632"/><path d="M15 2v4M15 24v4M2 15h4M24 15h4M5.8 5.8l2.8 2.8M21.4 21.4l2.8 2.8M5.8 24.2l2.8-2.8M21.4 8.6l2.8-2.8" stroke="#f2b632" stroke-width="2.4" stroke-linecap="round"/></svg>',
  cloud: '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M8 22h14a5 5 0 0 0 0-10 7 7 0 0 0-13-1A5.5 5.5 0 0 0 8 22Z" fill="#9aa4b0"/></svg>',
  rain: '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M8 17h14a5 5 0 0 0 0-10 7 7 0 0 0-13-1A5.5 5.5 0 0 0 8 17Z" fill="#8a96a6"/><path d="M10 21l-1.5 4M16 21l-1.5 4M22 21l-1.5 4" stroke="#2878b8" stroke-width="2" stroke-linecap="round"/></svg>',
  snow: '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M8 17h14a5 5 0 0 0 0-10 7 7 0 0 0-13-1A5.5 5.5 0 0 0 8 17Z" fill="#a9b3bf"/><circle cx="10" cy="23" r="1.6" fill="#7aa3c4"/><circle cx="16" cy="25" r="1.6" fill="#7aa3c4"/><circle cx="22" cy="23" r="1.6" fill="#7aa3c4"/></svg>'
};

const proj = new THREE.Vector3();
function placeOverlays() {
  if (PREVIEW || !refs) return;
  // speech bubble beside the cat's head
  const b = $('bubble');
  if (!b.hidden) { refs.head.getWorldPosition(proj); proj.y += 0.08; proj.project(camera); b.style.left = `${(proj.x * 0.5 + 0.5) * innerWidth + 40}px`; b.style.top = `${(-proj.y * 0.5 + 0.5) * innerHeight - 60}px`; }
  const c = $('weather');
  if (!c.hidden) { proj.set(0.15, 0.86, -1.5).project(camera); c.style.left = `${(proj.x * 0.5 + 0.5) * innerWidth}px`; c.style.top = `${(-proj.y * 0.5 + 0.5) * innerHeight}px`; }
}

let bubbleText = '';
function say(text, ms) {
  const b = $('bubble');
  if (!text) { b.hidden = true; bubbleText = ''; return; }
  if (text !== bubbleText) { bubbleText = text; $('bubble-text').textContent = text; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  if (ms) setTimeout(() => { if (bubbleText === text) say(null); }, ms);
}
function toast(text, ms = 2200) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms); }

// ---------------- sky through the window ----------------
function skyNow() {
  if (previewSky) return previewSky;
  const loc = S?.settings.location;
  const weather = S?.weather?.scene || 'sun';
  if (!loc || !loc.realSky) return { time: 'day', weather };
  const t = now(), st = sunTimes(new Date(t), loc.lat, loc.lon), M = 60000;
  const time = t < st.rise - 30 * M || t > st.set + 30 * M ? 'night' : Math.abs(t - st.set) < 45 * M || Math.abs(t - st.rise) < 45 * M ? 'evening' : 'day';
  return { time, weather };
}

// ---------------- server calls ----------------
async function act(type, extra = {}) {
  try {
    const res = await fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, ...extra }) });
    const data = await res.json();
    if (!res.ok) { toast(data.error || 'Something went wrong'); return; }
    S = data; renderHud();
    if (S.today.feed && S.today.water && S.today.tickle && S.today.play && !celebrated) { celebrated = dayKey(new Date()); setTimeout(() => { sfx.chime(); toast(`All done for today! ${S.settings.cat.name} is so happy`); }, 1200); }
  } catch { toast('Can’t reach the cattery right now'); }
}
let celebrated = null;

// ---------------- care actions ----------------
const canAct = () => S && mode === 'idle' && !S.asleep && !S.holiday;

async function doFeed() {
  if (!canAct()) return;
  mode = 'busy'; say(null); renderHud();
  room.setFood(1); sfx.pour('food');
  const [fx, fz] = room.spots.food;
  anim.lookAt.set(fx, 0.05, fz);
  await walkTo(...besideBowl([fx, fz]));
  faceTo(fx, fz); await wait(300);
  anim.eating = true;
  for (let i = 0; i < 10; i++) { await wait(380); sfx.crunch(); room.setFood(1 - (i / 10) * 0.8); }
  anim.eating = false; anim.happy = 1; sfx.meow(1.15, 0.6);
  act('feed');
  await wait(700); anim.happy = 0;
  anim.lookAt.copy(camera.position);
  await walkHome(); mode = 'idle'; renderHud();
}

async function doWater() {
  if (!canAct()) return;
  mode = 'busy'; say(null); renderHud();
  room.setWater(1); sfx.pour('water');
  const [wx, wz] = room.spots.water;
  anim.lookAt.set(wx, 0.05, wz);
  await walkTo(...besideBowl([wx, wz]));
  faceTo(wx, wz); await wait(300);
  anim.lapping = true;
  for (let i = 0; i < 14; i++) { await wait(260); sfx.lap(); room.setWater(1 - (i / 14) * 0.35); }
  anim.lapping = false; anim.happy = 1;
  act('water');
  await wait(600); anim.happy = 0;
  anim.lookAt.copy(camera.position);
  await walkHome(); mode = 'idle'; renderHud();
}

// tickles: stroke the cat with a finger
let rub = 0, lastRub = 0, lastHeart = 0, lastPointer = null;
function startTickle() {
  if (!canAct()) return;
  mode = 'tickle'; say(null); rub = 0; $('tickle-meter').style.width = '0';
  $('tickle-bar').hidden = false; faceCamera(); renderHud();
}
function finishTickle() {
  if (mode !== 'tickle') return;
  $('tickle-bar').hidden = true; sfx.purr(false); anim.happy = 0;
  if (rub >= 0.8) { act('tickle', { seconds: rub }); toast(`${S.settings.cat.name} loved that!`); }
  mode = 'idle'; renderHud();
}
function heart(x, y) {
  const h = document.createElement('div'); h.className = 'heart';
  h.innerHTML = NEED_UI.love.icon; h.style.left = `${x}px`; h.style.top = `${y}px`;
  document.body.appendChild(h); setTimeout(() => h.remove(), 1300);
}

// play: laser dot or feather on a string, following a finger
const playUI = { left: 0, used: 0, pounces: 0, toy: 'laser', cooldown: 0, target: null };
const laser = new THREE.Group();
const dot = new THREE.Mesh(new THREE.CircleGeometry(0.016, 24), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false })); dot.rotation.x = -Math.PI / 2;
const glow = new THREE.Mesh(new THREE.CircleGeometry(0.055, 24), new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.35, toneMapped: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.001;
laser.add(dot, glow); laser.visible = false; scene.add(laser);
const feather = new THREE.Group();
const plume = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: '#c4467a', roughness: 0.9 })); plume.scale.set(0.02, 0.07, 0.012);
const plume2 = plume.clone(); plume2.material = new THREE.MeshStandardMaterial({ color: '#3f8f32', roughness: 0.9 }); plume2.position.set(0.02, 0.01, 0); plume2.rotation.z = -0.5;
const stringGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.2, 0)]);
const string = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: '#7a5238' }));
feather.add(plume, plume2, string); feather.visible = false; scene.add(feather);

function startPlay() {
  if (!canAct()) return;
  if (S.today.playLeft <= 0) { toast(`${S.settings.cat.name} has played enough today. Maybe tomorrow!`); sfx.meow(0.9, 0.5); return; }
  mode = 'play'; say(null);
  playUI.left = Math.min(S.today.playLeft, 120); playUI.used = 0; playUI.pounces = 0; playUI.target = null; playUI.cooldown = 0;
  $('play-ui').hidden = false; document.body.classList.add('playing'); setToy('laser'); $('pounce-count').textContent = '0';
  anim.wide = 1; renderer.toneMappingExposure = 0.85; renderHud();
}
function setToy(toy) {
  playUI.toy = toy;
  document.querySelectorAll('[data-toy]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.toy === toy)));
  $('toy-word').textContent = toy === 'laser' ? 'light' : 'feather';
}
async function endPlay() {
  if (mode !== 'play') return;
  mode = 'busy';
  $('play-ui').hidden = true; document.body.classList.remove('playing'); laser.visible = false; feather.visible = false;
  anim.wide = 0; anim.crouch = 0; renderer.toneMappingExposure = 1.05;
  if (playUI.used >= 3) { act('play', { seconds: playUI.used, pounces: playUI.pounces, toy: playUI.toy }); toast(playUI.left <= 0 ? `${S.settings.cat.name} is tired. Great playing!` : 'What fun!'); }
  anim.lookAt.copy(camera.position);
  await walkHome(); mode = 'idle'; renderHud();
}
function updatePlay(dt, t, realDt) {
  if (mode !== 'play') return;
  playUI.left -= realDt; playUI.used += realDt;
  const sLeft = Math.max(0, Math.ceil(playUI.left));
  $('play-time').textContent = `${Math.floor(sLeft / 60)}:${String(sLeft % 60).padStart(2, '0')}`;
  $('play-ring').style.background = `conic-gradient(#ffd84a 0 ${(playUI.left / 120) * 100}%, rgba(255,250,242,0.25) 0 100%)`;
  if (playUI.left <= 0) { endPlay(); return; }
  const tg = playUI.target;
  laser.visible = !!tg && playUI.toy === 'laser'; feather.visible = !!tg && playUI.toy === 'feather';
  if (!tg) { anim.crouch = Math.max(0, anim.crouch - dt * 2); return; }
  laser.position.set(tg.x, 0.014, tg.z);
  feather.position.set(tg.x + Math.sin(t * 0.004) * 0.02, 0.1 + Math.abs(Math.sin(t * 0.006)) * 0.05, tg.z);
  anim.lookAt.set(tg.x, playUI.toy === 'feather' ? feather.position.y : 0.02, tg.z);
  const dx = tg.x - actor.position.x, dz = tg.z - actor.position.z, d = Math.hypot(dx, dz);
  playUI.cooldown -= dt;
  anim.crouch = Math.min(1, anim.crouch + dt * 3);
  if (d > 0.2) {
    // stalk toward the toy, staying a body-length away until the pounce
    const sp = Math.min(d - 0.18, 0.75 * dt);
    actor.position.x += (dx / d) * sp; actor.position.z += (dz / d) * sp;
    desiredYaw = Math.atan2(dx, dz);
    anim.hop = Math.abs(Math.sin(t * 0.016)) * 0.01;
  } else if (playUI.cooldown <= 0) {
    desiredYaw = Math.atan2(dx, dz);
    anim.hopV = playUI.toy === 'feather' ? 0.85 : 0.6; anim.pounceY = 0.001;
    playUI.cooldown = 1.3; playUI.pounces++; $('pounce-count').textContent = String(playUI.pounces);
    sfx.pounce();
    // a little lunge forward
    actor.position.x += (dx / d) * 0.1; actor.position.z += (dz / d) * 0.1;
  }
}

// ---------------- sleep, waking, reminders ----------------
async function goSleep(instant) {
  mode = 'sleep'; say(null); sfx.purr(false);
  const [bx, bz] = room.spots.bed;
  if (instant) actor.position.set(bx, 0.07, bz); else { await walkTo(bx, bz, 0.4, 0.015); actor.position.y = 0.07; }
  desiredYaw = 0.6; anim.sleep = 1; renderHud();
}
async function wakeUp() {
  anim.sleep = 0; actor.position.y = 0; mode = 'busy';
  await wait(400); sfx.meow(1, 0.8); await walkHome(); mode = 'idle'; renderHud();
}
let reminded = null;
function checkReminder() {
  if (!S || PREVIEW || mode !== 'idle' || S.asleep || S.holiday || !S.settings.care.reminder) return;
  const d = new Date(now()), k = dayKey(d);
  if (reminded === k) return;
  const all = S.today.feed && S.today.water && S.today.tickle && S.today.play;
  if (all) return;
  if (d.getHours() * 60 + d.getMinutes() < minutesOf(S.settings.care.reminderTime)) return;
  reminded = k;
  sfx.chime(); setTimeout(() => sfx.meow(1.1, 1.2), 500);
  say('Come and see me!', 20000);
}

// idle chatter: say what's needed now and then
let nextChat = 4;
function updateIdle(dt) {
  if (mode !== 'idle' || !S) return;
  nextChat -= dt;
  if (nextChat > 0) return;
  nextChat = 25 + Math.random() * 30;
  const m = moodOf(levels());
  if (m.text) { say(m.text, 9000); if (Math.random() < 0.5) sfx.meow(1, 0.7); }
  else if (Math.random() < 0.3) { anim.lookAt.set((Math.random() - 0.5) * 2, 0.6, -1.2); setTimeout(() => anim.lookAt.copy(camera.position), 2500); }
}

// ---------------- pointer: tickles, toys, taps ----------------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function setNdc(e) { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function hitsCat() { return ray.intersectObject(actor, true).length > 0; }
canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock(); canvas.setPointerCapture(e.pointerId); lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() };
  setNdc(e);
  if (mode === 'play') { const p = new THREE.Vector3(); if (ray.ray.intersectPlane(floor, p)) playUI.target = clampFloor(p); return; }
  if (mode === 'idle' && hitsCat()) { anim.happy = 1; sfx.meow(1.2, 0.5); anim.hopV = 0.35; anim.pounceY = 0.001; setTimeout(() => { anim.happy = 0; }, 700); }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons === 0 && e.pointerType !== 'mouse') return;
  setNdc(e);
  if (mode === 'play') { const p = new THREE.Vector3(); if (ray.ray.intersectPlane(floor, p)) playUI.target = clampFloor(p); return; }
  if (mode === 'tickle' && e.buttons) {
    const t = performance.now();
    const moved = lastPointer && Math.hypot(e.clientX - lastPointer.x, e.clientY - lastPointer.y) > 2;
    if (moved && hitsCat()) {
      rub += Math.min(0.1, (t - lastPointer.t) / 1000); lastRub = t;
      anim.happy = 1; sfx.purr(true);
      if (t - lastHeart > 350) { heart(e.clientX, e.clientY); lastHeart = t; }
      $('tickle-meter').style.width = `${Math.min(100, (rub / 6) * 100)}%`;
      if (rub >= 6) setTimeout(finishTickle, 900);
    }
    lastPointer = { x: e.clientX, y: e.clientY, t };
  }
});
canvas.addEventListener('pointerup', () => { if (mode === 'play') playUI.target = null; });
function clampFloor(p) { return { x: Math.max(-1.5, Math.min(1.4, p.x)), z: Math.max(-0.8, Math.min(1.15, p.z)) }; }

document.querySelectorAll('.act').forEach((b) => b.addEventListener('click', () => {
  sfx.unlock();
  ({ feed: doFeed, water: doWater, tickle: startTickle, play: startPlay })[b.dataset.act]();
}));
$('tickle-done').addEventListener('click', finishTickle);
$('play-done').addEventListener('click', endPlay);
document.querySelectorAll('[data-toy]').forEach((b) => b.addEventListener('click', () => setToy(b.dataset.toy)));

// ---------------- live connection ----------------
async function loadState() {
  const r = await fetch('/api/state', { cache: 'no-store' });
  applyState(await r.json());
}
function applyState(st) {
  S = st; offset = st.serverTime - Date.now();
  sfx.setAudio(S.settings.care.sound, S.settings.care.volume);
  ensureCat();
  room.applySky(skyNow());
  const resting = (S.asleep || S.holiday) && !PREVIEW;
  if (resting && mode === 'idle') goSleep(!booted);
  else if (!resting && mode === 'sleep') wakeUp();
  renderHud();
}
let ws, retry = 1000;
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { retry = 1000; $('offline').hidden = true; loadState().catch(() => {}); };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.type === 'state') applyState(msg.state);
    if (msg.type === 'reload' && !PREVIEW) location.reload();
  };
  ws.onclose = () => { $('offline').hidden = false; setTimeout(connect, retry); retry = Math.min(retry * 2, 60000); };
}

if (PREVIEW) {
  window.addEventListener('message', (m) => {
    if (m.origin !== location.origin) return;
    const d = m.data || {};
    if (d.type === 'preview-cat') { previewCat = d.cat; previewGrowth = d.growth ?? null; ensureCat(); }
    if (d.type === 'preview-sky') { previewSky = d.sky; room.applySky(skyNow()); }
  });
}

// keep the screen on
async function wake() { try { if ('wakeLock' in navigator && !document.hidden) await navigator.wakeLock.request('screen'); } catch { /* needs https on iPad */ } }
document.addEventListener('visibilitychange', wake);

// ---------------- main loop ----------------
let booted = false, last = performance.now(), slow = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const realDt = Math.min(1, (t - last) / 1000), dt = Math.min(0.1, realDt); last = t;
  if (document.hidden || !S) return;
  if (mode === 'tickle' && performance.now() - lastRub > 400) { anim.happy = Math.max(0, anim.happy - dt * 3); sfx.purr(false); }
  updatePlay(dt, t, realDt);
  updateIdle(dt);
  updateCat(dt, t);
  slow += dt;
  if (slow > 2) { slow = 0; renderHud(); room.applySky(skyNow()); }
  placeOverlays();
  renderer.render(scene, camera);
}

await loadState().catch(() => {});
booted = true;
if (!PREVIEW) connect();
setInterval(checkReminder, 30000);
setInterval(() => { const d = new Date(); if (!PREVIEW && d.getHours() === 4 && d.getMinutes() === 0) location.reload(); }, 60000);
wake();
requestAnimationFrame(frame);
if (PREVIEW) parent.postMessage({ type: 'preview-ready' }, location.origin);
window.__ready = true;
window.__dbg = () => ({ mode, walk: walk && { x: walk.x, z: walk.z }, pos: [actor.position.x, actor.position.z], eating: anim.eating });
