// ════════════════════════════════════════════════════════════════════════════
//  BUILDINGS
//  The structures that give each site its scale and its story, built the way
//  the real ones are: a Russian log house (izba) of stacked, notched logs
//  under a pitched metal roof with painted shutters; a grain elevator of
//  concrete silos and a head house; a smelter's banded stacks over a
//  sawtooth-roofed hall, with smoke drifting off downwind. Surfaces carry
//  painted textures (logs, planks, corrugated metal, concrete, plaster,
//  brick) with matching bump, so they read as materials, not flat colour.
// ════════════════════════════════════════════════════════════════════════════

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let SEED = 9;
const rand = () => { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; };

// ── painted surfaces ────────────────────────────────────────────────────────
function canvasTex(size, paint, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  paint(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const speckle = (ctx, S, n, dark, light) => {
  for (let k = 0; k < n; k++) {
    ctx.fillStyle = rand() < 0.5 ? dark : light;
    ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2);
  }
};
const PAINT = {
  // a log seen side-on: grain along its length, checks (cracks) and knots
  log(ctx, S) {
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#5a4128'); g.addColorStop(0.3, '#8a6a46'); g.addColorStop(0.55, '#9b7a52');
    g.addColorStop(0.8, '#7a5a3a'); g.addColorStop(1, '#4a3420');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    for (let k = 0; k < 140; k++) {
      const y = rand() * S;
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(40,26,14,0.35)' : 'rgba(190,160,120,0.18)';
      ctx.lineWidth = 0.6 + rand();
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(S * 0.3, y + rand() * 4 - 2, S * 0.7, y + rand() * 4 - 2, S, y); ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = 'rgba(40,24,12,0.6)';
      ctx.beginPath(); ctx.ellipse(rand() * S, S * (0.3 + rand() * 0.4), 3 + rand() * 4, 2 + rand() * 2, 0, 0, Math.PI * 2); ctx.fill();
    }
  },
  // vertical boards with dark gaps, weathered grey-brown
  planks(ctx, S) {
    const n = 8, w = S / n;
    for (let i = 0; i < n; i++) {
      const v = 96 + rand() * 40;
      ctx.fillStyle = `rgb(${v + 10},${v},${v - 18})`; ctx.fillRect(i * w, 0, w, S);
      for (let k = 0; k < 30; k++) {
        ctx.strokeStyle = 'rgba(40,30,20,0.25)'; ctx.lineWidth = 0.6;
        const x = i * w + rand() * w;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + rand() * 2 - 1, S); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,14,8,0.8)'; ctx.fillRect(i * w, 0, 1.5, S);
    }
  },
  // corrugated sheet: ribs as light and dark stripes, streaks of rust
  corrugated(ctx, S) {
    for (let x = 0; x < S; x++) {
      const v = 0.5 + 0.5 * Math.sin((x / S) * Math.PI * 2 * 16);
      const c = 150 + v * 70;
      ctx.fillStyle = `rgb(${c},${c},${c})`; ctx.fillRect(x, 0, 1, S);
    }
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = `rgba(120,60,30,${0.08 + rand() * 0.15})`;
      ctx.fillRect(rand() * S, rand() * S * 0.6, 2 + rand() * 4, 20 + rand() * 80);
    }
  },
  // cast concrete: mottled grey, panel seams, rain stains running down
  concrete(ctx, S) {
    ctx.fillStyle = '#b4aea2'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, 5000, 'rgba(90,86,78,0.3)', 'rgba(230,226,218,0.3)');
    for (let k = 0; k < 60; k++) {
      const x = rand() * S, w = 2 + rand() * 10;
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, 'rgba(70,66,60,0.28)'); g.addColorStop(1, 'rgba(70,66,60,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, w, S * (0.3 + rand() * 0.7));
    }
    ctx.strokeStyle = 'rgba(60,56,50,0.5)'; ctx.lineWidth = 1.2;
    for (let y = S / 4; y < S; y += S / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); }
  },
  // lime plaster, dirtier at the foot of the wall
  plaster(ctx, S) {
    ctx.fillStyle = '#e2dccd'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, 3000, 'rgba(150,140,120,0.25)', 'rgba(255,255,250,0.3)');
    const g = ctx.createLinearGradient(0, S * 0.6, 0, S);
    g.addColorStop(0, 'rgba(120,100,70,0)'); g.addColorStop(1, 'rgba(120,100,70,0.45)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  },
  brick(ctx, S) {
    ctx.fillStyle = '#8c8276'; ctx.fillRect(0, 0, S, S);
    const bh = S / 16, bw = S / 6;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) {
      const v = 120 + rand() * 50;
      ctx.fillStyle = `rgb(${v + 40},${v * 0.55},${v * 0.42})`;
      ctx.fillRect(c * bw + (r % 2) * bw / 2 + 1, r * bh + 1, bw - 2, bh - 2);
    }
  },
  thatch(ctx, S) {
    ctx.fillStyle = '#8f7a4a'; ctx.fillRect(0, 0, S, S);
    for (let k = 0; k < 1800; k++) {
      const x = rand() * S, y = rand() * S, v = 110 + rand() * 90;
      ctx.strokeStyle = `rgba(${v + 30},${v + 10},${v - 40},0.7)`; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rand() * 3 - 1.5, y + 10 + rand() * 14); ctx.stroke();
    }
  },
};
const TEX = {};
const tex = name => (TEX[name] ||= canvasTex(256, PAINT[name]));

// a material with its texture repeated `rx` by `ry` times, the same picture
// doubling as a bump map so ribs, seams and grain catch the light
export function surface(name, { color = 0xffffff, rx = 1, ry = 1, bump = 0.6, roughness = 0.92, metalness = 0 } = {}) {
  const map = tex(name).clone();
  map.needsUpdate = true;
  map.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: bump, color, roughness, metalness, envMapIntensity: 0.25 });
}

const shadowed = m => { m.castShadow = true; m.receiveShadow = true; return m; };

// ── a pitched roof over a w by d footprint, ridge along x ──────────────────
function gableRoof(w, d, rise, mat, over = 0.5) {
  const g = new THREE.Group();
  const half = d / 2 + over, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const side of [-1, 1]) {
    const p = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + over * 2, 0.12, slope), mat));
    p.rotation.x = side * ang;
    p.position.set(0, rise / 2, side * (half / 2));
    g.add(p);
  }
  return g;
}
// the triangle that closes each end of a pitched roof
function gableEnd(d, rise, mat) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, rise); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  // planar UVs in metres so the planks keep their width
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 2, p.getY(i) / 2);
  return shadowed(new THREE.Mesh(geo, mat));
}

// ── window: glass, a white frame and a pair of painted shutters ────────────
function windowUnit(shutter = 0x3d6a8c) {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d2a30, roughness: 0.15, metalness: 0.4, envMapIntensity: 0.8 });
  const frame = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.7 });
  const sh = new THREE.MeshStandardMaterial({ color: shutter, roughness: 0.8 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.05), glass));
  for (const [w, h, x, y] of [[1.05, 0.1, 0, 0.57], [1.05, 0.1, 0, -0.57], [0.1, 1.2, 0.48, 0], [0.1, 1.2, -0.48, 0], [0.06, 1.05, 0, 0]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), frame);
    f.position.set(x, y, 0); g.add(f);
  }
  // the carved head over the window (nalichnik), simplified to a pediment
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.12), frame);
  head.position.set(0, 0.72, 0.02);
  g.add(head);
  for (const x of [-0.78, 0.78]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.06), sh);
    s.position.set(x, 0, 0.02); g.add(s);
  }
  return g;
}

// ── Russian log house ───────────────────────────────────────────────────────
export function logHouse({ w = 6.4, d = 5.2, wall = 2.9, roofColor = 0x4f6658, shutter = 0x3d6a8c } = {}) {
  const g = new THREE.Group();
  const r = 0.15, rows = Math.round(wall / (2 * r));
  const logs = [];
  for (let i = 0; i < rows; i++) {
    const y = r + i * 2 * r;
    // long walls: logs along x, ends crossing past the corners
    for (const z of [-d / 2, d / 2]) {
      const c = new THREE.CylinderGeometry(r, r * 1.05, w + 0.7, 8, 1);
      c.rotateZ(Math.PI / 2); c.translate(0, y, z); logs.push(c);
    }
    // short walls: half a log higher, which is how notched corners sit
    if (i < rows - 1) for (const x of [-w / 2, w / 2]) {
      const c = new THREE.CylinderGeometry(r, r * 1.05, d + 0.7, 8, 1);
      c.rotateX(Math.PI / 2); c.translate(x, y + r, 0); logs.push(c);
    }
  }
  g.add(shadowed(new THREE.Mesh(mergeGeometries(logs), surface('log', { rx: 2, ry: 1, bump: 0.8 }))));
  // stone footing, so the house sits on a slope without floating
  const footing = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.2, d + 0.5), surface('concrete', { color: 0x9a948a, rx: 2, ry: 0.5 })));
  footing.position.y = -0.55; g.add(footing);
  const top = wall + 0.05, rise = d * 0.42;
  const planks = surface('planks', { color: 0xa09080, rx: 1, ry: 1, bump: 0.5 });
  for (const x of [-w / 2 - 0.06, w / 2 - 0.06]) {
    const e = gableEnd(d + 0.3, rise, planks); e.position.set(x, top, 0); g.add(e);
  }
  const roof = gableRoof(w, d, rise, surface('corrugated', { color: roofColor, rx: 3, ry: 1, bump: 0.5, roughness: 0.6, metalness: 0.35 }), 0.55);
  roof.position.y = top; g.add(roof);
  // brick chimney through the roof
  const ch = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), surface('brick', { rx: 0.5, ry: 1 })));
  ch.position.set(w * 0.18, top + rise * 0.8, d * 0.08); g.add(ch);
  // windows on the street side and one on the end
  for (const x of [-w * 0.25, w * 0.22]) { const wu = windowUnit(shutter); wu.position.set(x, 1.55, d / 2 + r + 0.04); g.add(wu); }
  const we = windowUnit(shutter); we.rotation.y = Math.PI / 2; we.position.set(w / 2 + r + 0.04, 1.55, 0); g.add(we);
  // porch steps
  const step = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.1), planks));
  step.position.set(-w / 2 - 0.4, 0.25, d * 0.15); g.add(step);
  return g;
}

// ── plastered farm building with a corrugated pitched roof ─────────────────
export function farmShed({ w = 16, d = 7, wall = 3.2, roofColor = 0x6f706c } = {}) {
  const g = new THREE.Group();
  const body = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, wall, d), surface('plaster', { rx: w / 4, ry: 1, bump: 0.3 })));
  body.position.y = wall / 2; g.add(body);
  const rise = d * 0.3;
  const plaster = surface('plaster', { rx: 1, ry: 1, bump: 0.3 });
  for (const x of [-w / 2 - 0.06, w / 2 - 0.06]) { const e = gableEnd(d, rise, plaster); e.position.set(x, wall, 0); g.add(e); }
  const roof = gableRoof(w, d, rise, surface('corrugated', { color: roofColor, rx: w / 2, ry: 1, roughness: 0.55, metalness: 0.4 }), 0.4);
  roof.position.y = wall; g.add(roof);
  const glass = new THREE.MeshStandardMaterial({ color: 0x23302f, roughness: 0.2, metalness: 0.4 });
  for (let k = 0; k < Math.floor(w / 4); k++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.06), glass);
    win.position.set(-w / 2 + 2 + k * 4, wall * 0.62, d / 2 + 0.03); g.add(win);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 0.08), surface('planks', { color: 0x8a7a66 }));
  door.position.set(w / 2 - 2.5, 1.2, d / 2 + 0.05); g.add(door);
  return g;
}

// ── grain elevator: a row of concrete silos and the tall head house ───────
export function grainElevator({ silos = 5, r = 3.2, h = 28 } = {}) {
  const g = new THREE.Group();
  const conc = surface('concrete', { rx: 3, ry: 2, bump: 0.4 });
  for (let k = 0; k < silos; k++) {
    const s = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), conc));
    s.position.set(k * (2 * r + 0.3), h / 2, 0); g.add(s);
    const cap = shadowed(new THREE.Mesh(new THREE.ConeGeometry(r * 1.02, 1.6, 28), conc));
    cap.position.set(k * (2 * r + 0.3), h + 0.8, 0); g.add(cap);
  }
  const len = (silos - 1) * (2 * r + 0.3);
  // the gallery along the tops, carrying the conveyor
  const gal = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len + 4, 2.6, 3), surface('corrugated', { color: 0xb8b4aa, rx: 8, ry: 1, roughness: 0.5, metalness: 0.4 })));
  gal.position.set(len / 2, h + 2.6, 0); g.add(gal);
  // head house, taller, with its strip windows
  const head = shadowed(new THREE.Mesh(new THREE.BoxGeometry(7, h + 12, 8), conc));
  head.position.set(-r - 4.2, (h + 12) / 2, 0); g.add(head);
  const glass = new THREE.MeshStandardMaterial({ color: 0x1f2a2e, roughness: 0.25, metalness: 0.3 });
  for (let k = 0; k < 6; k++) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(5, 0.7, 0.06), glass);
    w.position.set(-r - 4.2, 6 + k * 5.5, 4.03); g.add(w);
  }
  // loading shed at the foot
  const shed = farmShed({ w: 12, d: 8, wall: 5, roofColor: 0x8a8a84 });
  shed.position.set(len / 2, 0, r + 6); g.add(shed);
  return g;
}

// ── smoke: soft puffs that rise, drift downwind and thin out ───────────────
let PUFF = null;
function puffTexture() {
  if (PUFF) return PUFF;
  PUFF = canvasTex(128, (ctx, S) => {
    const gr = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
  });
  return PUFF;
}
export function smokePlume(parent, { x = 0, y = 0, z = 0, count = 22, rise = 60, drift = 140, size = 10, color = 0xcfcac4, opacity = 0.55 } = {}) {
  const puffs = [];
  for (let k = 0; k < count; k++) {
    const m = new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, depthWrite: false, opacity: 0, fog: true });
    const s = new THREE.Sprite(m);
    s.userData.phase = k / count;
    s.userData.jit = [(rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3];
    s.userData.noAO = true;
    parent.add(s); puffs.push(s);
  }
  let level = 1;
  return {
    setLevel(v) { level = v; },
    tick(t) {
      for (const s of puffs) {
        const q = (s.userData.phase + t * 0.018) % 1;
        const [jx, jz] = s.userData.jit;
        s.position.set(x + q * drift + jx * size * 3, y + Math.sqrt(q) * rise, z + q * drift * 0.35 + jz * size * 3);
        const sc = size * (0.6 + q * 3.2);
        s.scale.set(sc, sc, 1);
        s.material.opacity = opacity * level * Math.sin(Math.PI * Math.min(1, q * 1.1)) * (1 - q * 0.5);
      }
    },
  };
}

// ── smelter: banded stacks over a sawtooth-roofed hall ─────────────────────
export function smelter({ stacks = [[0, 0, 78], [14, 9, 92], [26, 2, 70]] } = {}) {
  const g = new THREE.Group();
  const conc = surface('concrete', { rx: 2, ry: 6, bump: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa8483a, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.8 });
  const tops = [];
  for (const [x, z, h] of stacks) {
    const st = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4.2, h, 20), conc));
    st.position.set(x, h / 2, z); g.add(st);
    // aviation bands near the top
    for (let b = 0; b < 4; b++) {
      const rr = 2.4 + (1.8 * (b * 3 + 2)) / h;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.05, rr + 0.1, 3, 20), b % 2 ? white : red);
      band.position.set(x, h - 1.5 - b * 3, z); g.add(band);
    }
    tops.push([x, h, z]);
  }
  // the hall, clad in corrugated sheet, with a sawtooth north-light roof
  const W = 46, D = 22, H = 15;
  const clad = surface('corrugated', { color: 0x9a948c, rx: 12, ry: 2, roughness: 0.55, metalness: 0.4 });
  const hall = shadowed(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), clad));
  hall.position.set(10, H / 2, -24); g.add(hall);
  const teeth = 6;
  for (let k = 0; k < teeth; k++) {
    const s = new THREE.Shape();
    const tw = W / teeth;
    s.moveTo(0, 0); s.lineTo(tw, 0); s.lineTo(tw, 4.5); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false });
    const m = shadowed(new THREE.Mesh(geo, clad));
    m.position.set(10 - W / 2 + k * tw, H, -24 - D / 2); g.add(m);
  }
  // conveyor gallery up to the furnaces
  const conv = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3, 3, 40), clad));
  conv.rotation.x = -0.35; conv.position.set(-8, 12, -2); g.add(conv);
  const plumes = tops.map(([x, h, z]) => smokePlume(g, { x, y: h + 2, z, size: 7, rise: 70, drift: 180, opacity: 0.6, color: 0xa9a49e }));
  g.userData.tick = t => plumes.forEach(p => p.tick(t));
  g.userData.setLevel = v => plumes.forEach(p => p.setLevel(v));
  return g;
}

// ── a lone chimney (Shatura power station) with a light plume ──────────────
export function chimney({ h = 70 } = {}) {
  const g = new THREE.Group();
  const st = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.8, h, 20), surface('concrete', { rx: 2, ry: 6 })));
  st.position.y = h / 2; g.add(st);
  const red = new THREE.MeshStandardMaterial({ color: 0xa8483a, roughness: 0.8 });
  for (let b = 0; b < 3; b++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.4 + b * 0.25, 2.5 + b * 0.25, 3, 20), red);
    band.position.y = h - 12 - b * 10; g.add(band);
  }
  const p = smokePlume(g, { y: h + 2, size: 6, rise: 50, drift: 150, opacity: 0.32, color: 0xdedbd6 });
  g.userData.tick = t => p.tick(t);
  return g;
}

// ── field station: plastered hut, pitched roof, veranda posts, rain gauge ─
export function fieldStation() {
  const g = farmShed({ w: 8, d: 5.5, wall: 3.1, roofColor: 0x8a7256 });
  const post = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 });
  for (let i = 0; i < 4; i++) {
    const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 6), post));
    p.position.set(i < 2 ? -3.6 : 3.6, 1.3, i % 2 ? 4.6 : 3.3); g.add(p);
  }
  const shade = shadowed(new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.12, 2.2), surface('corrugated', { color: 0x8a7256, rx: 4, roughness: 0.6, metalness: 0.4 })));
  shade.position.set(0, 2.65, 4); shade.rotation.x = 0.08; g.add(shade);
  const mast = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 10, 6), post));
  mast.position.set(6, 5, -2.5); g.add(mast);
  const gauge = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 12), surface('plaster')));
  gauge.position.set(-5.5, 0.55, 2.5); g.add(gauge);
  return g;
}

// textured versions of the plain materials the older landmarks use
export const SURFACES = {
  white: () => surface('plaster', { rx: 2, ry: 1, bump: 0.3 }),
  wood: () => surface('log', { color: 0xb09070, rx: 1, ry: 1, bump: 0.6 }),
  thatch: () => surface('thatch', { rx: 2, ry: 2, bump: 0.9, roughness: 1 }),
  metal: () => surface('corrugated', { color: 0x9a948a, rx: 3, ry: 1, roughness: 0.5, metalness: 0.45 }),
  rust: () => surface('corrugated', { color: 0x8a5634, rx: 3, ry: 1, roughness: 0.75, metalness: 0.3 }),
};
