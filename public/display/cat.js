// A procedural, customisable 3D cat built from simple shapes with shell-textured fur.
// Swap-in point: replace buildCat() with a loaded, rigged .glb later; the options stay the same.
import * as THREE from 'three';

export const COAT_COLOURS = {
  ginger: { base: '#d9883f', light: '#f3c48a', dark: '#9a4f1c' },
  cream: { base: '#e9cfa4', light: '#f8ead2', dark: '#c49a66' },
  grey: { base: '#8f969f', light: '#c3c8ce', dark: '#585f69' },
  black: { base: '#1d1c20', light: '#3a3940', dark: '#0b0b0d' },
  white: { base: '#f3f1ec', light: '#ffffff', dark: '#d8d3c8' },
  brown: { base: '#8a6440', light: '#c49a6c', dark: '#4a321f' }
};
export const EYE_COLOURS = { green: '#7fae3a', gold: '#e0a526', blue: '#5f9fd6', copper: '#c46a2a', kitten: '#7aa3c4' };

export const DEFAULT_CAT = {
  stage: 'kitten',          // kitten | junior | adult
  colour: 'ginger',         // key of COAT_COLOURS
  pattern: 'tabby',         // solid | tabby | tuxedo | bicolour | calico
  eyes: 'green',            // key of EYE_COLOURS, or 'odd'
  fur: 'short',             // short | fluffy
  build: 'medium',          // petite | medium | big
  ears: 'upright',          // upright | folded | tufted
  tail: 'long',             // long | short | fluffy
  collar: '#c8312b',        // colour, or null for none
  pose: 'sit',              // sit | crouch
  look: [0, 0.3, 3]         // point the eyes look at, in the cat's own coordinates
};

const STAGES = {
  kitten: { scale: 0.66, head: 1.28, eye: 1.2, ear: 1.35, body: 0.84, leg: 0.88 },
  junior: { scale: 0.84, head: 1.1, eye: 1.22, ear: 1.08, body: 0.94, leg: 1 },
  adult: { scale: 1, head: 1, eye: 1.18, ear: 1, body: 1, leg: 1 }
};
const BUILDS = { petite: 0.9, medium: 1, big: 1.14 };
function stageParams(o) {
  if (o.growth == null) return STAGES[o.stage] || STAGES.kitten;
  const g = Math.max(0, Math.min(1, o.growth));
  const [a, b, t] = g < 0.5 ? [STAGES.kitten, STAGES.junior, g / 0.5] : [STAGES.junior, STAGES.adult, (g - 0.5) / 0.5];
  const out = {};
  for (const k of Object.keys(a)) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

// ---------- textures ----------
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}

let rnd = 1;
const rand = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };

// Fur strand pattern for the shells (white = hair).
let furNoise = null;
function furAlpha() {
  if (furNoise) return furNoise;
  furNoise = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = Math.floor(Math.pow(rand(), 0.8) * 255); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, 1);
  furNoise.colorSpace = THREE.NoColorSpace;
  furNoise.wrapS = furNoise.wrapT = THREE.RepeatWrapping;
  return furNoise;
}

// Paint the coat for one body part. UV front (+z) is u = 0.25.
function coatTexture(part, o) {
  const C = COAT_COLOURS[o.colour] || COAT_COLOURS.ginger;
  const white = '#f4f1ea';
  rnd = 7 + part.length * 13;
  return canvasTex(1024, 512, (g, w, h) => {
    const pat = o.pattern;
    const base = pat === 'calico' ? white : C.base;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // soft light-to-dark gradient from back (top) to belly
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, pat === 'calico' ? '#e9e5dc' : C.dark + '55'); grd.addColorStop(0.5, '#00000000'); grd.addColorStop(1, (pat === 'calico' ? white : C.light) + 'aa');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    if (pat === 'tabby') {
      g.filter = 'blur(2px)';
      g.strokeStyle = C.dark; g.lineCap = 'round';
      const n = part === 'head' ? 0 : part === 'tail' ? 14 : 18;
      for (let i = 0; i < n; i++) {
        const x0 = (i / n) * w + rand() * 20;
        g.lineWidth = 10 + rand() * 12; g.globalAlpha = 0.55;
        g.beginPath(); g.moveTo(x0, part === 'tail' ? 0 : h * 0.05);
        for (let y = 0; y <= h * (part === 'tail' ? 1 : 0.72); y += 20) g.lineTo(x0 + Math.sin(y / 40 + i) * 14, y);
        g.stroke();
      }
      if (part === 'head') {
        // forehead "M" and cheek stripes, centred on the face (u = 0.25)
        g.globalAlpha = 0.6; g.lineWidth = 9;
        const fx = w * 0.25;
        for (const dx of [-40, -14, 14, 40]) { g.beginPath(); g.moveTo(fx + dx, h * 0.12); g.quadraticCurveTo(fx + dx * 0.8, h * 0.28, fx + dx * 0.55, h * 0.36); g.stroke(); }
        for (const s of [-1, 1]) for (const dy of [0, 26]) { g.beginPath(); g.moveTo(fx + s * 150, h * 0.5 + dy); g.quadraticCurveTo(fx + s * 115, h * 0.46 + dy, fx + s * 90, h * 0.52 + dy); g.stroke(); }
        for (let i = 0; i < 6; i++) { g.lineWidth = 12; g.beginPath(); const x = w * 0.45 + i * 70; g.moveTo(x, h * 0.05); g.lineTo(x + 10, h * 0.45); g.stroke(); }
      }
      g.globalAlpha = 1; g.filter = 'none';
    }
    if (pat === 'calico') {
      g.filter = 'blur(5px)';
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? '#d9883f' : '#1d1c20';
        g.beginPath(); g.ellipse(w * (0.35 + rand() * 0.6), h * (0.05 + rand() * 0.45), 60 + rand() * 90, 40 + rand() * 60, rand() * 3, 0, Math.PI * 2); g.fill();
      }
      if (part === 'head') { g.fillStyle = '#d9883f'; g.beginPath(); g.ellipse(w * 0.13, h * 0.16, 60, 50, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1d1c20'; g.beginPath(); g.ellipse(w * 0.38, h * 0.14, 55, 45, 0, 0, Math.PI * 2); g.fill(); }
      g.filter = 'none';
    }
    if (pat === 'tuxedo' || pat === 'bicolour') {
      g.fillStyle = white;
      if (part === 'body' || part === 'chest') { g.beginPath(); g.ellipse(w * 0.25, h * 0.85, pat === 'tuxedo' ? 150 : 230, h * (pat === 'tuxedo' ? 0.5 : 0.6), 0, 0, Math.PI * 2); g.fill(); }
      if (part === 'head') { g.beginPath(); g.ellipse(w * 0.25, h * 0.75, 110, h * 0.33, 0, 0, Math.PI * 2); g.fill(); if (pat === 'bicolour') { g.beginPath(); g.moveTo(w * 0.25 - 30, h * 0.6); g.lineTo(w * 0.25, h * 0.2); g.lineTo(w * 0.25 + 30, h * 0.6); g.fill(); } }
    }
  });
}

function eyeTexture(colour, pupilW) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1a120c'; g.fillRect(0, 0, w, h);
    const cx = w * 0.25, cy = h * 0.5;
    const r = g.createRadialGradient(cx, cy, 4, cx, cy, 70);
    r.addColorStop(0, '#fff6c8'); r.addColorStop(0.35, colour); r.addColorStop(0.95, '#2a1a0c');
    g.fillStyle = r; g.beginPath(); g.ellipse(cx, cy, 74, 74, 0, 0, Math.PI * 2); g.fill();
    // iris fibres
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1.5;
    for (let a = 0; a < Math.PI * 2; a += 0.12) { g.beginPath(); g.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18); g.lineTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66); g.stroke(); }
    g.fillStyle = '#050302'; g.beginPath(); g.ellipse(cx, cy, 66 * pupilW, 58, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(cx - 22, cy - 26, 11, 9, 0, 0, Math.PI * 2); g.fill();
  });
}

// ---------- geometry helpers ----------
function shells(mesh, map, len, layers, tint) {
  // Shell-texture fur: copies of the mesh pushed out along normals, more transparent toward the tips.
  const group = new THREE.Group();
  const alpha = furAlpha();
  const geo = mesh.geometry;
  for (let i = 1; i <= layers; i++) {
    const t = i / layers;
    const g2 = geo.clone();
    const pos = g2.attributes.position, nor = g2.attributes.normal;
    for (let k = 0; k < pos.count; k++) {
      pos.setXYZ(k, pos.getX(k) + nor.getX(k) * len * t, pos.getY(k) + nor.getY(k) * len * t, pos.getZ(k) + nor.getZ(k) * len * t);
    }
    const a = alpha.clone(); a.needsUpdate = true; a.repeat.set(5, 2.5); a.magFilter = THREE.NearestFilter;
    const m = new THREE.MeshStandardMaterial({
      map, alphaMap: a, transparent: false, alphaTest: 0.15 + t * 0.75, roughness: 0.95,
      color: new THREE.Color('#ffffff').multiplyScalar(0.78 + t * 0.3)
    });
    const s = new THREE.Mesh(g2, m);
    s.castShadow = i < 3; s.receiveShadow = false;
    group.add(s);
  }
  group.position.copy(mesh.position); group.rotation.copy(mesh.rotation); group.scale.copy(mesh.scale);
  return group;
}

function part(name, geo, o, opts = {}) {
  const map = coatTexture(name, o);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, color: opts.color || '#ffffff' });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.scale) m.scale.set(...opts.scale);
  if (opts.rot) m.rotation.set(...opts.rot);
  const g = new THREE.Group(); g.add(m);
  const fluffy = o.fur === 'fluffy';
  const len = (opts.furLen ?? 1) * (fluffy ? 0.034 : 0.017);
  const layers = fluffy ? 22 : 14;
  if (opts.fur !== false) g.add(shells(m, map, len, layers, '#d8cfc4'));
  return g;
}

// ---------- the cat ----------
export function buildCat(opts = {}) {
  const o = { ...DEFAULT_CAT, ...opts };
  const S = stageParams(o);
  const young = o.growth != null ? o.growth < 0.3 : o.stage === 'kitten';
  const bld = BUILDS[o.build] || 1;
  const cat = new THREE.Group();
  const b = S.body * bld, h = S.head, L = S.leg;
  const crouch = o.pose === 'crouch';
  const sphere = new THREE.SphereGeometry(1, 48, 32);

  const bodyY = crouch ? 0.1 * b : 0.17 * b;
  // body, chest and haunches
  cat.add(part('body', sphere, o, { pos: [0, bodyY, crouch ? -0.06 : -0.02], scale: crouch ? [0.12 * b, 0.1 * b, 0.19 * b] : [0.13 * b, 0.15 * b, 0.14 * b] }));
  cat.add(part('chest', sphere, o, { pos: [0, crouch ? 0.12 * b : 0.2 * b, crouch ? 0.1 : 0.07 * b], scale: [0.095 * b, 0.105 * b, 0.09 * b] }));
  for (const s of [-1, 1]) cat.add(part('body', sphere, o, { pos: [s * 0.09 * b, 0.085 * b, crouch ? -0.13 : -0.03 * b], scale: [0.075 * b, 0.085 * b, 0.1 * b] }));

  // front legs and paws
  const pawWhite = ['tuxedo', 'bicolour', 'calico'].includes(o.pattern);
  for (const s of [-1, 1]) {
    const legLen = (crouch ? 0.12 : 0.14) * b * L;
    const leg = crouch
      ? part('legs', new THREE.CapsuleGeometry(0.026 * b, legLen, 8, 16), o, { pos: [s * 0.05 * b, 0.028, 0.19 * b], rot: [Math.PI / 2, 0, 0], furLen: 0.7 })
      : part('legs', new THREE.CapsuleGeometry(0.027 * b, legLen, 8, 16), o, { pos: [s * 0.045 * b, 0.02 + legLen / 2, 0.09 * b], furLen: 0.7 });
    cat.add(leg);
    const paw = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: pawWhite ? '#f4f1ea' : (COAT_COLOURS[o.colour] || COAT_COLOURS.ginger).light, roughness: 0.9 }));
    paw.scale.set(0.031 * b, 0.02 * b, 0.04 * b); paw.position.set(s * (crouch ? 0.05 : 0.045) * b, 0.016, (crouch ? 0.27 : 0.11) * b); paw.castShadow = true;
    cat.add(paw);
  }

  // tail
  const tl = o.tail === 'short' ? 0.55 : 1;
  const tailPts = crouch
    ? [[0, 0.06, -0.24], [0.05, 0.03, -0.36], [0.1, 0.04, -0.46], [0.14, 0.08, -0.52]]
    : [[0.08, 0.035, -0.12], [0.17, 0.025, 0.0], [0.14, 0.02, 0.14], [0.03, 0.02, 0.19]];
  const pts = tailPts.slice(0, o.tail === 'short' ? 3 : 4).map((p) => new THREE.Vector3(p[0] * b * tl + (1 - tl) * 0.05, p[1], p[2] * b * tl));
  const tailR = (o.tail === 'fluffy' ? 0.03 : 0.019) * b;
  const tailGroup = new THREE.Group(); tailGroup.position.copy(pts[0]); cat.add(tailGroup);
  const local = pts.map((p) => p.clone().sub(pts[0]));
  tailGroup.add(part('tail', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(local), 40, tailR, 12), o, { furLen: o.tail === 'fluffy' ? 1.6 : 0.8 }));
  const tip = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: o.pattern === 'calico' ? '#1d1c20' : (COAT_COLOURS[o.colour] || COAT_COLOURS.ginger).base, roughness: 0.9 }));
  tip.scale.setScalar(tailR * 0.95); tip.position.copy(local[local.length - 1]); tailGroup.add(tip);

  // head
  const head = new THREE.Group();
  const hy = crouch ? 0.2 * b + 0.06 * h : 0.3 * b + 0.06 * h, hz = crouch ? 0.17 * b : 0.08 * b;
  head.position.set(0, hy, hz);
  cat.add(head);
  head.add(part('head', sphere, o, { scale: [0.11 * h, 0.095 * h, 0.1 * h] }));
  for (const s of [-1, 1]) head.add(part('head', sphere, o, { pos: [s * 0.058 * h, -0.03 * h, 0.03 * h], scale: [0.055 * h, 0.05 * h, 0.05 * h], furLen: 1.2 }));
  const muzzleCol = ['tuxedo', 'bicolour'].includes(o.pattern) || o.colour === 'white' ? '#f6f3ee' : (COAT_COLOURS[o.colour] || COAT_COLOURS.ginger).light;
  const muzzleMat = new THREE.MeshStandardMaterial({ color: muzzleCol, roughness: 0.9 });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(sphere, muzzleMat); m.scale.set(0.033 * h, 0.027 * h, 0.03 * h); m.position.set(s * 0.021 * h, -0.045 * h, 0.085 * h); head.add(m); }
  const chin = new THREE.Mesh(sphere, muzzleMat); chin.scale.set(0.024 * h, 0.018 * h, 0.022 * h); chin.position.set(0, -0.066 * h, 0.075 * h); head.add(chin);
  const nose = new THREE.Mesh(sphere, new THREE.MeshPhysicalMaterial({ color: o.colour === 'black' ? '#3a2c2e' : '#d98a86', roughness: 0.35, clearcoat: 0.6 }));
  nose.scale.set(0.014 * h, 0.009 * h, 0.01 * h); nose.position.set(0, -0.022 * h, 0.107 * h); head.add(nose);

  // eyes: glossy, iris and pupil painted on, turned toward the look target (cat-local coordinates)
  const eyeR = 0.022 * S.eye * h;
  const eyeCols = o.eyes === 'odd' ? [EYE_COLOURS.blue, EYE_COLOURS.gold] : [EYE_COLOURS[young ? 'kitten' : o.eyes] || EYE_COLOURS.green];
  const pupilW = crouch ? 0.6 : young ? 0.34 : 0.24;
  const refs = { eyes: [], rims: [] };
  for (const s of [-1, 1]) {
    const col = eyeCols[s < 0 ? 0 : eyeCols.length - 1];
    const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 40, 28), new THREE.MeshPhysicalMaterial({ map: eyeTexture(col, pupilW), roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 }));
    eye.position.set(s * 0.043 * h, 0.008 * h, 0.072 * h);
    const wx = eye.position.x, wy = hy + eye.position.y, wz = hz + eye.position.z;
    const dx = o.look[0] - wx, dy = o.look[1] - wy, dz = o.look[2] - wz;
    eye.rotation.y = Math.atan2(dx, dz) * 0.9;
    eye.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.9;
    eye.userData.maps = { normal: eye.material.map, wide: eyeTexture(col, 0.66) };
    head.add(eye); refs.eyes.push(eye);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(eyeR * 0.93, eyeR * 0.13, 8, 40), new THREE.MeshStandardMaterial({ color: '#21150d', roughness: 0.8 }));
    rim.position.copy(eye.position).add(new THREE.Vector3(0, 0, eyeR * 0.4)); rim.scale.set(1.06, 1, 1);
    head.add(rim); refs.rims.push(rim);
  }

  // ears
  const ear = S.ear / h;
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.06 * h, 0.075 * h, -0.01 * h);
    const outer = part('head', new THREE.ConeGeometry(0.048 * h * ear, 0.095 * h * ear * (o.ears === 'folded' ? 0.6 : 1), 24, 1), o, { furLen: 0.6 });
    outer.scale.set(1, 1, 0.5);
    eg.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.034 * h * ear, 0.072 * h * ear * (o.ears === 'folded' ? 0.6 : 1), 24, 1), new THREE.MeshStandardMaterial({ color: '#e7a49a', roughness: 0.8 }));
    inner.scale.set(1, 1, 0.3); inner.position.set(0, -0.004, 0.012 * h); eg.add(inner);
    if (o.ears === 'tufted') { const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.006 * h, 0.04 * h, 8), new THREE.MeshStandardMaterial({ color: (COAT_COLOURS[o.colour] || COAT_COLOURS.ginger).dark })); tuft.position.y = 0.055 * h * ear; eg.add(tuft); }
    eg.rotation.z = -s * 0.32;
    if (o.ears === 'folded') { eg.rotation.x = 1.0; eg.position.y -= 0.012 * h; eg.position.z += 0.02 * h; }
    head.add(eg);
  }

  // whiskers
  const wMat = new THREE.MeshBasicMaterial({ color: '#fbf8f2' });
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
    const start = new THREE.Vector3(s * 0.03 * h, -0.045 * h + k * 0.006 * h, 0.1 * h);
    const curve = new THREE.QuadraticBezierCurve3(start, new THREE.Vector3(s * 0.09 * h, -0.04 * h + k * 0.012 * h, 0.11 * h), new THREE.Vector3(s * 0.15 * h, -0.05 * h + k * 0.03 * h, 0.08 * h));
    head.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0007, 4), wMat));
  }

  // collar
  if (o.collar) {
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.075 * b, 0.009, 12, 48), new THREE.MeshStandardMaterial({ color: o.collar, roughness: 0.5 }));
    col.rotation.x = Math.PI / 2 - (crouch ? 0.9 : 0.25); col.position.set(0, crouch ? 0.17 * b : 0.255 * b, crouch ? 0.13 * b : 0.06 * b);
    cat.add(col);
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 24), new THREE.MeshStandardMaterial({ color: '#e2b13c', metalness: 0.9, roughness: 0.25 }));
    tag.rotation.x = Math.PI / 2; tag.position.set(0, col.position.y - 0.022, col.position.z + 0.075 * b); cat.add(tag);
  }

  const torso = new THREE.Group();
  for (const ch of [...cat.children]) if (ch !== head && ch !== tailGroup) torso.add(ch);
  cat.add(torso);
  cat.userData.refs = { ...refs, head, tail: tailGroup, torso, headHome: head.position.clone() };
  cat.scale.setScalar(S.scale);
  return cat;
}
