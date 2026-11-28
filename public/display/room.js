// The cosy cottage cattery, with a window onto the real weather outside.
import * as THREE from 'three';

function tex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
let seed = 3;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// What you see through the window: sky, garden and weather.
export function outsideTexture({ time = 'day', weather = 'sun' }) {
  seed = 11;
  return tex(1024, 768, (g, w, h) => {
    const night = time === 'night', eve = time === 'evening';
    const grey = weather === 'rain' || weather === 'snow' || weather === 'cloud';
    const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
    if (night) { sky.addColorStop(0, '#0a1226'); sky.addColorStop(1, '#1f2b4a'); }
    else if (eve) { sky.addColorStop(0, '#3b4a7e'); sky.addColorStop(1, '#f2a56a'); }
    else if (grey) { sky.addColorStop(0, '#8d98a6'); sky.addColorStop(1, '#c9d0d8'); }
    else { sky.addColorStop(0, '#5f9fd8'); sky.addColorStop(1, '#cfe6f5'); }
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (night) {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 90; i++) { g.globalAlpha = 0.4 + rand() * 0.6; g.fillRect(rand() * w, rand() * h * 0.5, 2, 2); }
      g.globalAlpha = 1; g.fillStyle = '#f4efdc'; g.beginPath(); g.arc(w * 0.72, h * 0.2, 34, 0, Math.PI * 2); g.fill();
    } else if (!grey) {
      g.fillStyle = eve ? '#ffb070' : '#fff4c8'; g.beginPath(); g.arc(w * (eve ? 0.2 : 0.74), h * (eve ? 0.55 : 0.18), eve ? 46 : 40, 0, Math.PI * 2); g.fill();
    }
    // clouds
    const nC = weather === 'sun' ? 3 : 9;
    for (let i = 0; i < nC; i++) {
      const cx = rand() * w, cy = h * (0.08 + rand() * 0.3), s = 40 + rand() * 50;
      g.fillStyle = night ? 'rgba(60,70,95,0.8)' : grey ? 'rgba(170,178,188,0.95)' : 'rgba(255,255,255,0.95)';
      for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + (k - 2) * s * 0.6, cy + (rand() - 0.5) * s * 0.3, s * 0.7, s * 0.45, 0, 0, Math.PI * 2); g.fill(); }
    }
    // garden: hills, hedge, a tree
    const hill = (y, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); g.lineTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 140 + y) * 18); g.lineTo(w, h); g.fill(); };
    const dim = night ? 0.25 : eve ? 0.7 : grey ? 0.8 : 1;
    const shade = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.round(v * dim); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
    hill(h * 0.58, shade('#8fbf72'));
    hill(h * 0.7, shade('#6fa257'));
    g.fillStyle = shade('#6b4a2e'); g.fillRect(w * 0.2, h * 0.42, 22, h * 0.25);
    g.fillStyle = shade('#4f8a3f'); g.beginPath(); g.arc(w * 0.2 + 11, h * 0.4, 80, 0, Math.PI * 2); g.fill();
    g.fillStyle = shade('#5a9a48'); g.beginPath(); g.arc(w * 0.2 - 30, h * 0.44, 55, 0, Math.PI * 2); g.fill();
    if (weather === 'snow') { g.fillStyle = 'rgba(245,248,252,0.92)'; hill(h * 0.72, 'rgba(245,248,252,0.92)'); g.beginPath(); g.ellipse(w * 0.2 + 5, h * 0.33, 70, 20, 0, 0, Math.PI * 2); g.fill(); }
    if (weather === 'rain') {
      g.strokeStyle = 'rgba(230,238,248,0.55)'; g.lineWidth = 2;
      for (let i = 0; i < 260; i++) { const x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 26); g.stroke(); }
    }
    if (weather === 'snow') {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 220; i++) { g.beginPath(); g.arc(rand() * w, rand() * h, 2 + rand() * 3, 0, Math.PI * 2); g.fill(); }
    }
  });
}

export function buildRoom({ time = 'day', weather = 'sun' } = {}) {
  const kibbles = [];
  const room = new THREE.Group();
  seed = 3;
  // floor: warm oak planks
  const floorTex = tex(1024, 1024, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const base = 150 + Math.floor(rand() * 30);
      g.fillStyle = `rgb(${base + 40},${base - 10},${base - 60})`; g.fillRect(0, i * 128, w, 128);
      g.strokeStyle = 'rgba(90,55,30,0.18)'; g.lineWidth = 2;
      for (let k = 0; k < 14; k++) { const y = i * 128 + rand() * 128; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3); g.stroke(); }
      g.fillStyle = 'rgba(70,40,20,0.55)'; g.fillRect(0, i * 128, w, 3);
      const joint = rand() * w; g.fillRect(joint, i * 128, 3, 128);
    }
  }, [3, 3]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; room.add(floor);

  // walls: cream striped paper over a panelled dado
  const wallTex = tex(512, 512, (g, w, h) => { g.fillStyle = '#efdfc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9d6b9'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 6, h); }, [6, 2]);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.4), wallMat); back.position.set(0, 1.7, -1.6); back.receiveShadow = true; room.add(back);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), wallMat); side.rotation.y = Math.PI / 2; side.position.set(-2.6, 1.7, 1.4); side.receiveShadow = true; room.add(side);
  const dadoMat = new THREE.MeshStandardMaterial({ color: '#d9b88f', roughness: 0.7 });
  const dado = new THREE.Mesh(new THREE.BoxGeometry(8, 0.62, 0.04), dadoMat); dado.position.set(0, 0.31, -1.58); dado.receiveShadow = true; room.add(dado);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(8, 0.05, 0.07), new THREE.MeshStandardMaterial({ color: '#b98d5e', roughness: 0.6 })); rail.position.set(0, 0.64, -1.56); room.add(rail);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 0.06), new THREE.MeshStandardMaterial({ color: '#8c6240' })); skirt.position.set(0, 0.05, -1.55); room.add(skirt);
  for (let x = -3.5; x <= 3.5; x += 0.7) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.02), new THREE.MeshStandardMaterial({ color: '#e1c39c', roughness: 0.7 })); p.position.set(x, 0.32, -1.55); room.add(p); }

  // window with the outside view
  const win = new THREE.Group(); win.position.set(0.15, 1.55, -1.58); room.add(win);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.0), new THREE.MeshBasicMaterial({ map: outsideTexture({ time, weather }), toneMapped: false }));
  view.position.z = 0.005; win.add(view);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#fbf5ea', roughness: 0.5 });
  const bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), frameMat); m.position.set(x, y, 0.03); m.castShadow = true; win.add(m); };
  bar(1.44, 0.08, 0, 0.54); bar(1.44, 0.08, 0, -0.54); bar(0.08, 1.16, -0.69, 0); bar(0.08, 1.16, 0.69, 0); bar(0.04, 1.0, 0, 0); bar(1.3, 0.04, 0, 0.05);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.2), frameMat); sill.position.set(0, -0.6, 0.08); sill.castShadow = true; win.add(sill);
  // curtains with soft folds
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#c0623f', roughness: 0.9, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const cg = new THREE.PlaneGeometry(0.42, 1.5, 24, 1);
    const pos = cg.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 38) * 0.03);
    cg.computeVertexNormals();
    const c = new THREE.Mesh(cg, curtainMat); c.position.set(s * 0.86, -0.05, 0.12); c.castShadow = true; win.add(c);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 12), new THREE.MeshStandardMaterial({ color: '#6e4528', roughness: 0.4 })); rod.rotation.z = Math.PI / 2; rod.position.set(0, 0.72, 0.14); win.add(rod);
  // a potted plant on the sill
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.12, 20), new THREE.MeshStandardMaterial({ color: '#b9603f', roughness: 0.8 })); pot.position.set(0.45, -0.52, 0.1); pot.castShadow = true; win.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#4f8a43', roughness: 0.7 });
  for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), leafMat); l.scale.set(0.02, 0.09, 0.012); l.position.set(0.45 + Math.cos(i) * 0.04, -0.4 + (i % 3) * 0.02, 0.1 + Math.sin(i) * 0.04); l.rotation.set(Math.sin(i) * 0.6, 0, Math.cos(i * 1.7) * 0.7); l.castShadow = true; win.add(l); }

  // shelf with books
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.22), new THREE.MeshStandardMaterial({ color: '#9b6a42', roughness: 0.6 })); shelf.position.set(1.75, 1.5, -1.48); shelf.castShadow = true; room.add(shelf);
  ['#5b7fa6', '#d9a441', '#a2553b', '#6f8f5a'].forEach((c, i) => { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22 + (i % 2) * 0.05, 0.16), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })); bk.position.set(1.95 + i * 0.065, 1.63 + (i % 2) * 0.025, -1.48); bk.castShadow = true; room.add(bk); });

  // rug
  const rugTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#d6a46d'; g.fillRect(0, 0, w, h);
    for (const [r, c] of [[240, '#c78a4f'], [228, '#d6a46d'], [190, '#e8c08c'], [184, '#d6a46d']]) { g.fillStyle = c; g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(120,70,30,0.12)'; for (let i = 0; i < 1600; i++) { const a = rand() * 6.28, r = rand() * 250; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); g.lineTo(w / 2 + Math.cos(a) * (r + 6), h / 2 + Math.sin(a) * (r + 6)); g.stroke(); }
  });
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.012, 64), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  rug.scale.set(1.05, 1, 0.75); rug.position.set(0, 0.006, 0.35); rug.receiveShadow = true; room.add(rug);

  // cat bed
  const bed = new THREE.Group(); bed.position.set(-1.0, 0, -0.72); room.add(bed);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 20, 48), new THREE.MeshStandardMaterial({ color: '#8c5a3a', roughness: 0.9 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.09; rim.castShadow = true; rim.receiveShadow = true; bed.add(rim);
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 40), new THREE.MeshStandardMaterial({ color: '#efd5b4', roughness: 1 })); cushion.position.y = 0.05; cushion.receiveShadow = true; bed.add(cushion);

  // bowls
  const bowlProfile = [[0, 0], [0.09, 0], [0.11, 0.015], [0.115, 0.05], [0.1, 0.055], [0.085, 0.02], [0, 0.02]].map((p) => new THREE.Vector2(p[0], p[1]));
  const bowl = (x, z, col) => { const b = new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 40), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 0.6 })); b.position.set(x, 0, z); b.castShadow = true; b.receiveShadow = true; room.add(b); return b; };
  bowl(-0.72, 0.12, '#3f72a8');
  const kibble = new THREE.MeshStandardMaterial({ color: '#8e5a2e', roughness: 0.8 });
  for (let i = 0; i < 26; i++) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), kibble); const a = rand() * 6.28, r = rand() * 0.07; k.position.set(-0.72 + Math.cos(a) * r, 0.03 + rand() * 0.01, 0.12 + Math.sin(a) * r); k.castShadow = true; room.add(k); kibbles.push(k); }
  bowl(-0.46, 0.42, '#dfe8ee');
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.095, 32), new THREE.MeshPhysicalMaterial({ color: '#7fb9e0', roughness: 0.05, transmission: 0.3, clearcoat: 1 })); water.rotation.x = -Math.PI / 2; water.position.set(-0.46, 0.042, 0.42); room.add(water);

  // ball of wool
  const wool = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), new THREE.MeshStandardMaterial({ color: '#c4467a', roughness: 1 })); wool.position.set(0.42, 0.06, 0.05); wool.castShadow = true; room.add(wool);

  // floor lamp (lit in the evening and at night)
  const lamp = new THREE.Group(); lamp.position.set(-1.6, 0, -1.1); room.add(lamp);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 12), new THREE.MeshStandardMaterial({ color: '#3a2a1e', metalness: 0.5, roughness: 0.4 })); pole.position.y = 0.75; lamp.add(pole);
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#f3e2c4', emissive: '#ffc77a', emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 0.9 });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.26, 32, 1, true), shadeMat); shade.position.y = 1.55; lamp.add(shade);

  // lights, set for the time of day and weather by applySky()
  const hemi = new THREE.HemisphereLight('#fff3e0', '#6b4a30', 0.9); room.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  sun.position.set(0.6, 3.2, -4.5); sun.target.position.set(0.2, 0, 0.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -3; sun.shadow.camera.right = 3; sun.shadow.camera.top = 3; sun.shadow.camera.bottom = -3; sun.shadow.bias = -0.0005; sun.shadow.radius = 6;
  room.add(sun, sun.target);
  const lampLight = new THREE.PointLight('#ffb768', 0, 6, 2); lampLight.position.set(-1.5, 1.5, -1.0); room.add(lampLight);
  const front = new THREE.PointLight('#fff0dc', 1.0, 5, 2); front.position.set(0, 1.0, 2.6); room.add(front);

  let current = '';
  function applySky(sky) {
    const key = sky.time + '|' + sky.weather;
    if (key === current) return;
    current = key;
    const old = view.material.map; view.material.map = outsideTexture(sky); view.material.needsUpdate = true; old.dispose();
    const night = sky.time === 'night', eve = sky.time === 'evening', grey = sky.weather !== 'sun';
    hemi.color.set(night ? '#5d6a90' : '#fff3e0'); hemi.intensity = night ? 0.25 : eve ? 0.55 : grey ? 0.8 : 0.9;
    sun.color.set(night ? '#9fb2e0' : eve ? '#ffb27a' : grey ? '#e9eef5' : '#fff1d6'); sun.intensity = night ? 0.25 : grey ? 1.2 : eve ? 1.8 : 2.6;
    lampLight.intensity = night ? 6 : eve ? 4 : 0;
    shadeMat.emissiveIntensity = night || eve ? 0.9 : 0;
    front.intensity = night ? 0.6 : 1.0;
  }
  applySky({ time, weather });

  return {
    group: room,
    applySky,
    setFood(level) { const n = Math.round(kibbles.length * Math.max(0, Math.min(1, level))); kibbles.forEach((k, i) => { k.visible = i < n; }); },
    setWater(level) { const l = Math.max(0, Math.min(1, level)); water.visible = l > 0.02; water.position.y = 0.022 + 0.02 * l; water.scale.setScalar(0.75 + 0.25 * l); },
    spots: { home: [0.06, 0.12], food: [-0.72, 0.12], water: [-0.46, 0.42], bed: [-1.0, -0.72] }
  };
}
