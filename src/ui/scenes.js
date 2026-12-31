// ════════════════════════════════════════════════════════════════════════════
//  SITE PAINTINGS
//  Each site on the landing page is a flat, layered landscape painting. The
//  hill lines are not invented: every layer is a transect across the level's
//  own terrain generator, nearer layers cut closer to the camera. The trees
//  are the site's own tree forms (spruce cones, acacia umbrellas, birch), and
//  each site carries the one detail that tells its story: Kola's smelter,
//  Kuban's elevator and shelterbelts, Elbrus's twin summits, Sochi's sea.
// ════════════════════════════════════════════════════════════════════════════

import { makeTerrainGenerator } from '../sim/terrain.js';

// ── art direction per site ──────────────────────────────────────────────────
// sky: top and bottom of the sky gradient. layers run far to near; `y` is the
// layer's mean height as a fraction of the canvas, `amp` how much the real
// transect is allowed to lift it. Trees sit on a layer's ridge line, and
// `rows` more step down its slope. `peaks` adds summits to a mountain layer.
const ART = {
  sahel: {
    sky: ['#A9C9D8', '#EEDDBE'], sun: { x: 0.78, y: 0.26, r: 0.045, c: '#FFF6E2' }, haze: '#E9D6B4',
    layers: [
      { c: '#CDAE86', y: 0.6, amp: 0.1 },
      { c: '#BC8F5F', y: 0.7, amp: 0.08, trees: { form: 'flat', every: 0.16, size: 0.9 } },
      { c: '#A06F45', y: 0.83, amp: 0.05, trees: { form: 'flat', every: 0.28, size: 1.6 }, shrubs: 0.05 },
    ],
  },
  delta: {
    sky: ['#B4CBCF', '#E7E3D2'], haze: '#D9DED3', clouds: 2,
    layers: [
      { c: '#8FA898', y: 0.58, amp: 0.04, trees: { form: 'round', every: 0.018, size: 0.55 } },
      { water: '#7FA3A0', y: 0.68 },
      { c: '#4F7454', y: 0.74, amp: 0.04, trees: { form: 'mangrove', every: 0.028, size: 0.9, rows: 1 } },
      { water: '#5E8A86', y: 0.86 },
      { c: '#2F4F38', y: 0.92, amp: 0.03, trees: { form: 'mangrove', every: 0.05, size: 1.4 } },
    ],
  },
  rainforest: {
    sky: ['#BFD0CB', '#E4E8DC'], haze: '#D3DDD2', mist: 0.5,
    layers: [
      { c: '#93AE98', y: 0.46, amp: 0.14, trees: { form: 'round', every: 0.014, size: 0.6, rows: 2 } },
      { c: '#6B8E6E', y: 0.6, amp: 0.12, trees: { form: 'round', every: 0.016, size: 0.8, rows: 2 } },
      { c: '#46694A', y: 0.74, amp: 0.1, trees: { form: 'round', every: 0.02, size: 1.1, emergent: 0.12, rows: 2 } },
      { c: '#2B4730', y: 0.88, amp: 0.06, trees: { form: 'round', every: 0.03, size: 1.6 } },
    ],
  },
  sochi: {
    sky: ['#9EC4DF', '#E9EEEA'], haze: '#DCE6E8', clouds: 2,
    layers: [
      { c: '#A8B9C9', y: 0.4, amp: 0.16, snow: 0.42, peaks: [[0.3, 0.16, 0.6], [0.62, 0.12, 0.42]] },
      { c: '#7F9C8A', y: 0.5, amp: 0.14, trees: { form: 'round', every: 0.02, size: 0.6, rows: 3 } },
      { c: '#56795C', y: 0.62, amp: 0.1, trees: { form: 'round', every: 0.022, size: 0.85, rows: 3 } },
      { sea: '#3F7FA3', y: 0.8 },
      { c: '#3A5A3F', y: 0.76, amp: 0.05, from: 0, to: 0.46, trees: { form: 'round', every: 0.028, size: 1.3, rows: 2, to: 0.38 } },
    ],
  },
  elbrus: {
    sky: ['#8FB5D6', '#E4ECF0'], haze: '#D8E2EA',
    layers: [
      { c: '#B8C6D4', y: 0.42, amp: 0.17, snow: 0.2, peaks: [[0.56, 0.075, 0.72], [0.7, 0.065, 0.64], [0.2, 0.2, 0.25]] },
      { c: '#8A9BA6', y: 0.5, amp: 0.14, snow: 0.2 },
      { c: '#6E8467', y: 0.66, amp: 0.1, trees: { form: 'cone', every: 0.016, size: 0.7, rows: 2 } },
      { c: '#3E5840', y: 0.82, amp: 0.06, trees: { form: 'cone', every: 0.028, size: 1.3 } },
    ],
  },
  kuban: {
    sky: ['#A6C6DC', '#F0E8D2'], sun: { x: 0.2, y: 0.24, r: 0.04, c: '#FFF8E8' }, haze: '#E7E1CC', clouds: 2,
    layers: [
      { c: '#A9B49A', y: 0.56, amp: 0.03, trees: { form: 'round', every: 0.012, size: 0.45, belts: true } },
      { c: '#C9A65E', y: 0.66, amp: 0.03, fields: ['#C9A65E', '#7E8C4E', '#D5B672', '#5D4B37'], trees: { form: 'round', every: 0.01, size: 0.7, belts: true } },
      { c: '#BE9A54', y: 0.8, amp: 0.02, fields: ['#BE9A54', '#76864A', '#D0AE66', '#4E3F30'] },
    ],
    props: [{ kind: 'elevator', x: 0.72, layer: 1, size: 1 }],
  },
  kalmykia: {
    sky: ['#B9CBD6', '#EFE3CB'], sun: { x: 0.72, y: 0.3, r: 0.038, c: '#FFF4DF' }, haze: '#E6DCC6',
    layers: [
      { c: '#C7BC9B', y: 0.62, amp: 0.03 },
      { c: '#B3A47C', y: 0.7, amp: 0.03, trees: { form: 'round', every: 0.011, size: 0.5, from: 0.12, to: 0.48 } },
      { c: '#DCC796', y: 0.8, amp: 0.05, shrubs: 0.03 },
      { c: '#A3946E', y: 0.9, amp: 0.03, grass: true },
    ],
  },
  meshchera: {
    sky: ['#C2C6C4', '#E9DCC6'], haze: '#DDD5C6',
    layers: [
      { c: '#A9AE9A', y: 0.56, amp: 0.03, trees: { form: 'cone', every: 0.012, size: 0.5 } },
      { c: '#8E9772', y: 0.66, amp: 0.03, trees: { form: 'birch', every: 0.02, size: 0.75 } },
      { c: '#6A563C', y: 0.76, amp: 0.02, ditches: true },
      { c: '#4D3E2C', y: 0.88, amp: 0.02, trees: { form: 'birch', every: 0.07, size: 1.4, from: 0.6, to: 1 } },
    ],
    props: [{ kind: 'smoke', x: 0.3, layer: 2, low: true }, { kind: 'smoke', x: 0.52, layer: 2, low: true }],
  },
  taiga: {
    sky: ['#A9BED0', '#E8E8DE'], haze: '#D7DEDC',
    layers: [
      { c: '#9FB0B3', y: 0.48, amp: 0.12, trees: { form: 'cone', every: 0.008, size: 0.45 } },
      { c: '#6F8679', y: 0.6, amp: 0.1, trees: { form: 'cone', every: 0.009, size: 0.7, grey: 0.3, rows: 3 } },
      { c: '#45604C', y: 0.74, amp: 0.08, trees: { form: 'cone', every: 0.012, size: 1.05, grey: 0.2, rows: 2 } },
      { c: '#2C4334', y: 0.88, amp: 0.05, trees: { form: 'cone', every: 0.02, size: 1.6 } },
    ],
  },
  kola: {
    sky: ['#B7C3CC', '#E5E3DC'], haze: '#D8D9D4',
    layers: [
      { c: '#A9B2B3', y: 0.46, amp: 0.12, snow: 0.6, peaks: [[0.68, 0.2, 0.5]] },
      { c: '#8D9387', y: 0.6, amp: 0.08, trees: { form: 'cone', every: 0.014, size: 0.5, from: 0.5, to: 1 } },
      { c: '#8C8273', y: 0.72, amp: 0.06, trees: { form: 'dead', every: 0.03, size: 0.8, from: 0, to: 0.55 } },
      { c: '#5A5F4A', y: 0.86, amp: 0.04, trees: { form: 'birch', every: 0.045, size: 1.2, from: 0.45, to: 1 } },
    ],
    props: [{ kind: 'stacks', x: 0.2, layer: 1, size: 1 }],
  },
  kolyma: {
    sky: ['#AFC4D4', '#EAE6DA'], haze: '#DCE0DC', clouds: 1,
    layers: [
      { c: '#A6B1AC', y: 0.56, amp: 0.05 },
      { c: '#8E9874', y: 0.66, amp: 0.03, trees: { form: 'larch', every: 0.03, size: 0.55 } },
      { c: '#9C9768', y: 0.76, amp: 0.02, lakes: '#8DB0BE' },
      { c: '#7C7F56', y: 0.88, amp: 0.02, trees: { form: 'larch', every: 0.09, size: 1.2 }, shrubs: 0.04 },
    ],
  },
};
const FALLBACK = ART.kuban;

// ── small helpers ───────────────────────────────────────────────────────────
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c, f) => c.map(v => Math.max(0, Math.min(255, v * f)));
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

// Transects across the level's own terrain, normalised 0..1, cached per site
const RIDGES = new Map();
function ridges(id, biome, count) {
  const key = id + ':' + count;
  if (RIDGES.has(key)) return RIDGES.get(key);
  const out = [];
  try {
    const gen = makeTerrainGenerator(biome);
    const S = biome.terrain.size, n = 96;
    for (let k = 0; k < count; k++) {
      const z = (-0.45 + 0.9 * (k / Math.max(1, count - 1))) * S;
      const row = new Float32Array(n);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < n; i++) {
        const v = gen.bedrock((i / (n - 1) - 0.5) * S, z);
        row[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
      }
      const span = Math.max(hi - lo, 1e-6);
      for (let i = 0; i < n; i++) row[i] = (row[i] - lo) / span;
      // soften: a painted ridge is the skyline, not the river notches in it
      for (let pass = 0; pass < 3; pass++) {
        const src = row.slice();
        for (let i = 0; i < n; i++) {
          let s = 0, c = 0;
          for (let j = -4; j <= 4; j++) { const q = i + j; if (q >= 0 && q < n) { s += src[q]; c++; } }
          row[i] = s / c;
        }
      }
      let lo2 = Infinity, hi2 = -Infinity;
      for (let i = 0; i < n; i++) { lo2 = Math.min(lo2, row[i]); hi2 = Math.max(hi2, row[i]); }
      for (let i = 0; i < n; i++) row[i] = (row[i] - lo2) / Math.max(hi2 - lo2, 1e-6);
      out.push(row);
    }
  } catch {
    for (let k = 0; k < count; k++) out.push(Float32Array.from({ length: 96 }, (_, i) => 0.5 + 0.3 * Math.sin(i * 0.08 + k)));
  }
  RIDGES.set(key, out);
  return out;
}
const sample = (row, u) => {
  const f = Math.max(0, Math.min(1, u)) * (row.length - 1), i = Math.floor(f), t = f - i;
  return row[i] * (1 - t) + row[Math.min(i + 1, row.length - 1)] * t;
};

// ── tree silhouettes ────────────────────────────────────────────────────────
// (x, y) is where the stem meets the ground; h is the full height in pixels.
const TREES = {
  cone(ctx, x, y, h, c) {
    ctx.fillStyle = rgb(c);
    const w = h * 0.36;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const top = y - h * (0.42 + k * 0.29), bot = y - h * (0.06 + k * 0.27), ww = w * (1 - k * 0.24);
      ctx.moveTo(x, top); ctx.lineTo(x + ww, bot); ctx.lineTo(x - ww, bot); ctx.closePath();
    }
    ctx.fill();
    ctx.fillRect(x - h * 0.02, y - h * 0.1, h * 0.04, h * 0.1);
  },
  larch(ctx, x, y, h, c) {
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.15, y - h * 0.12); ctx.lineTo(x - h * 0.15, y - h * 0.12); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - h * 0.015, y - h * 0.14, h * 0.03, h * 0.14);
  },
  round(ctx, x, y, h, c, R) {
    ctx.fillStyle = rgb(c);
    ctx.fillRect(x - h * 0.025, y - h * 0.45, h * 0.05, h * 0.45);
    const r = h * 0.27;
    ctx.beginPath();
    ctx.arc(x, y - h * 0.68, r, 0, Math.PI * 2);
    ctx.arc(x - r * 0.62, y - h * 0.56, r * 0.72, 0, Math.PI * 2);
    ctx.arc(x + r * 0.66, y - h * 0.58, r * 0.76, 0, Math.PI * 2);
    if (R() < 0.5) ctx.arc(x + r * 0.1, y - h * 0.86, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  },
  mangrove(ctx, x, y, h, c) {
    ctx.strokeStyle = rgb(c); ctx.lineWidth = Math.max(1, h * 0.03);
    for (const d of [-0.22, -0.08, 0.08, 0.22]) {
      ctx.beginPath(); ctx.moveTo(x, y - h * 0.4); ctx.quadraticCurveTo(x + d * h * 0.5, y - h * 0.3, x + d * h, y); ctx.stroke();
    }
    ctx.fillStyle = rgb(c);
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.62, h * 0.36, h * 0.26, 0, 0, Math.PI * 2);
    ctx.ellipse(x + h * 0.2, y - h * 0.72, h * 0.22, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  flat(ctx, x, y, h, c) {
    ctx.strokeStyle = rgb(c); ctx.lineWidth = Math.max(1, h * 0.045); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.5);
    ctx.moveTo(x, y - h * 0.45); ctx.lineTo(x - h * 0.28, y - h * 0.78);
    ctx.moveTo(x, y - h * 0.5); ctx.lineTo(x + h * 0.3, y - h * 0.8); ctx.stroke();
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(x, y - h * 0.84, h * 0.62, h * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  },
  birch(ctx, x, y, h, c) {
    ctx.fillStyle = rgb(mix(c, [240, 238, 230], 0.75));
    ctx.fillRect(x - h * 0.02, y - h * 0.62, h * 0.04, h * 0.62);
    ctx.fillStyle = rgb(c);
    ctx.beginPath(); ctx.ellipse(x, y - h * 0.68, h * 0.17, h * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  },
  dead(ctx, x, y, h, c) {
    ctx.strokeStyle = rgb(c); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, h * 0.035);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + h * 0.02, y - h);
    ctx.moveTo(x + h * 0.01, y - h * 0.55); ctx.lineTo(x + h * 0.16, y - h * 0.72);
    ctx.moveTo(x + h * 0.015, y - h * 0.75); ctx.lineTo(x - h * 0.12, y - h * 0.88);
    ctx.stroke();
  },
};

// ── the painting ────────────────────────────────────────────────────────────
export function paintScene(canvas, id, biome, { detail = 1 } = {}) {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(2, Math.round(canvas.clientWidth * dpr));
  const H = Math.max(2, Math.round(canvas.clientHeight * dpr));
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const art = ART[id] || FALLBACK;
  const R = rng(seedOf(id));
  // tall canvases keep the land in the lower part; wide ones use the height
  const tall = H / W;
  const Y = f => H * (tall > 0.9 ? 0.28 + f * 0.72 : f);
  const unit = Math.min(W, H * 1.6);
  const vert = tall > 0.9 ? 0.72 : 1;

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, art.sky[0]); sky.addColorStop(0.75, art.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  if (art.sun) {
    const s = art.sun, sx = s.x * W, sy = Y(s.y), sr = s.r * unit;
    const g = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 5);
    g.addColorStop(0, rgb(hex(s.c), 0.55)); g.addColorStop(1, rgb(hex(s.c), 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < (art.clouds || 0); k++) {
    const cx = (0.15 + R() * 0.7) * W, cy = Y(0.1 + R() * 0.16), cw = unit * (0.12 + R() * 0.12);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, cw * 0.16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - cw * 0.3, cy - cw * 0.08, cw * 0.4, cw * 0.15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.25, cy - cw * 0.1, cw * 0.32, cw * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const land = art.layers.filter(l => l.c);
  const rows = ridges(id, biome || {}, land.length);
  const haze = hex(art.haze);
  let li = 0;
  const tops = [];                     // ridge line of each layer, for props
  art.layers.forEach((L, idx) => {
    const depth = idx / Math.max(1, art.layers.length - 1);      // 0 far, 1 near
    if (L.water || L.sea) {
      const c = hex(L.water || L.sea), y0 = Y(L.y);
      const g = ctx.createLinearGradient(0, y0, 0, H);
      g.addColorStop(0, rgb(mix(c, haze, 0.25))); g.addColorStop(1, rgb(shade(c, 0.85)));
      ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = Math.max(1, dpr);
      for (let k = 0; k < 14 * detail; k++) {
        const y = y0 + (H - y0) * Math.pow(R(), 1.6) * 0.8 + 3, x = R() * W, w = unit * (0.02 + R() * 0.06);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
      }
      tops.push(null);
      return;
    }
    const row = rows[li++];
    const c = hex(L.c);
    const from = L.from ?? 0, to = L.to ?? 1;
    // mountain layers get summits on top of the transect, so the range has
    // peaks rather than a plateau where the transect happens to run high
    const lift = u => L.peaks ? 0.25 * sample(row, u) + L.peaks.reduce((a, [cx, w, h]) => a + h * Math.exp(-(((u - cx) / w) ** 2)), 0) : sample(row, u);
    const ridgeAt = u => Math.max(H * 0.12, Y(L.y) - (lift(u) - 0.5) * 2 * L.amp * H * vert);
    // a layer that stops short of the edge slopes down to a shore
    const endY = Y(L.y + 0.05);
    const top = u => {
      const y = ridgeAt(u), t = L.to != null && L.to < 1 ? Math.min(1, Math.max(0, (u - (L.to - 0.1)) / 0.1)) : 0;
      return y + (endY - y) * t * t;
    };
    tops.push(top);
    const x0 = from * W, x1 = to * W;
    ctx.beginPath();
    ctx.moveTo(x0, H);
    for (let x = x0; x <= x1 + 1; x += Math.max(2, W / 160)) ctx.lineTo(x, top(x / W));
    ctx.lineTo(x1, top(to)); ctx.lineTo(x1, H); ctx.closePath();
    const yTop = Y(L.y) - L.amp * H;
    const g = ctx.createLinearGradient(0, yTop, 0, H);
    g.addColorStop(0, rgb(shade(c, 1.04))); g.addColorStop(1, rgb(shade(c, 0.82)));
    ctx.fillStyle = g; ctx.fill();

    // what lies on the layer
    if (L.snow) {
      ctx.save(); ctx.clip();
      const line = Y(L.y) - L.amp * H * L.snow * 2 * vert;
      ctx.fillStyle = 'rgba(247,250,252,0.95)';
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      for (let x = W; x >= 0; x -= W / 40) ctx.lineTo(x, line + (R() - 0.5) * H * 0.03 + Math.sin(x * 0.03) * H * 0.012);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (L.fields) {
      ctx.save(); ctx.clip();
      const yT = Y(L.y) - L.amp * H, band = (H - yT) / 5;
      for (let k = 0, x = -W * 0.2; x < W * 1.2; k++) {
        const w = W * (0.14 + R() * 0.16);
        ctx.fillStyle = L.fields[k % L.fields.length];
        ctx.beginPath();
        ctx.moveTo(x, yT); ctx.lineTo(x + w, yT); ctx.lineTo(x + w + band * 2.4, H); ctx.lineTo(x + band * 2.4, H); ctx.closePath();
        ctx.fill();
        x += w;
      }
      // furrows, fading with distance
      ctx.strokeStyle = 'rgba(40,30,20,0.08)'; ctx.lineWidth = Math.max(1, dpr * 0.8);
      for (let y = yT + 4; y < H; y += Math.max(3, (y - yT) * 0.06 + 2)) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.restore();
    }
    if (L.ditches) {
      ctx.save(); ctx.clip();
      const yT = Y(L.y) - L.amp * H;
      ctx.strokeStyle = 'rgba(70,92,86,0.75)'; ctx.lineWidth = Math.max(1.5, dpr * 1.6);
      for (let k = 0; k < 7; k++) {
        const x = (k / 6) * W * 1.3 - W * 0.15;
        ctx.beginPath(); ctx.moveTo(x, yT); ctx.lineTo(x + (x - W / 2) * 0.9, H); ctx.stroke();
      }
      ctx.restore();
    }
    if (L.lakes) {
      ctx.save(); ctx.clip();
      ctx.fillStyle = L.lakes;
      const yT = Y(L.y);
      for (let k = 0; k < 5; k++) {
        const x = R() * W, y = yT + (H - yT) * (0.1 + R() * 0.5), w = unit * (0.05 + R() * 0.08);
        ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (L.grass) {
      ctx.strokeStyle = rgb(mix(c, [236, 228, 206], 0.45), 0.8); ctx.lineWidth = Math.max(1, dpr * 0.8);
      for (let k = 0; k < 160 * detail; k++) {
        const x = R() * W, y = top(x / W) + R() * (H - top(x / W)), h = unit * (0.012 + R() * 0.02);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + h * 0.2, y - h * 0.6, x + h * 0.5, y - h); ctx.stroke();
      }
    }
    if (L.shrubs) {
      ctx.fillStyle = rgb(shade(c, 0.78));
      for (let u = R() * L.shrubs; u < 1; u += L.shrubs * (0.6 + R())) {
        const x = u * W, y = top(u) + R() * (H - top(u)) * 0.6, r = unit * (0.006 + R() * 0.008);
        ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r, 0, Math.PI, 0); ctx.fill();
      }
    }
    if (L.trees) {
      const T = L.trees, draw = TREES[T.form] || TREES.round;
      const tc = shade(mix(c, [24, 34, 28], 0.28 + depth * 0.3), 0.9);
      const tf = T.from ?? from, tt = T.to ?? to;
      const step = T.every / detail;
      // forests cover the slope, not just the skyline: rows step down the layer
      const rowsN = T.rows ?? 0;
      for (let r = rowsN; r >= 0; r--) {
        for (let u = tf + R() * step; u < tt; u += step * (0.5 + R()) * (1 + r * 0.15)) {
          if (T.belts && Math.floor(u * 7) % 3 !== 0) continue;      // shelterbelts, not woodland
          let h = unit * 0.06 * T.size * (0.7 + R() * 0.6);
          if (T.emergent && R() < T.emergent) h *= 1.7;
          let col = shade(tc, 1 - r * 0.04);
          if (T.grey && R() < T.grey) col = mix(tc, [150, 140, 128], 0.55);   // trees the moth has stripped
          const y = top(u) + h * 0.06 + r * unit * 0.06 * T.size * 0.42 * (0.8 + R() * 0.4);
          if (y > H + h) continue;
          draw(ctx, u * W + (R() - 0.5) * step * W * 0.5, y, h, col, R);
        }
      }
    }
    // atmospheric depth: everything behind the nearest layers fades to haze
    if (idx < art.layers.length - 1) {
      ctx.fillStyle = rgb(haze, 0.1 + (art.mist || 0) * 0.12);
      ctx.fillRect(0, 0, W, H);
    }
  });

  // props, standing on a layer's ridge
  for (const P of art.props || []) {
    const top = tops.filter(Boolean)[P.layer] || tops.find(Boolean);
    if (!top) continue;
    const x = P.x * W, y = top(P.x), s = unit * 0.06 * (P.size || 1);
    if (P.kind === 'stacks') {
      ctx.fillStyle = '#5F625F';
      ctx.fillRect(x - s * 0.9, y - s * 0.55, s * 1.8, s * 0.55);
      for (const [dx, hh] of [[-0.5, 2.6], [0.35, 2.2]]) {
        ctx.fillStyle = '#5A5D5A'; ctx.fillRect(x + dx * s - s * 0.09, y - s * hh, s * 0.18, s * hh);
        ctx.fillStyle = '#A65446'; ctx.fillRect(x + dx * s - s * 0.09, y - s * hh, s * 0.18, s * 0.2);
        smoke(ctx, x + dx * s, y - s * hh, s, R, false);
      }
    }
    if (P.kind === 'elevator') {
      ctx.fillStyle = '#C9C3B6';
      for (let k = 0; k < 4; k++) {
        ctx.fillRect(x + k * s * 0.32, y - s * 1.3, s * 0.28, s * 1.3);
        ctx.beginPath(); ctx.ellipse(x + k * s * 0.32 + s * 0.14, y - s * 1.3, s * 0.14, s * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#B4AC9D'; ctx.fillRect(x + s * 1.32, y - s * 1.9, s * 0.36, s * 1.9);
    }
    if (P.kind === 'smoke') smoke(ctx, x, y - s * 0.1, s, R, true);
  }

  // a fine grain, so the flat colour reads as paint rather than vector
  const grain = grainPattern(ctx);
  if (grain) { ctx.globalAlpha = 0.03; ctx.fillStyle = grain; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  canvas.classList.add('painted');
}

function smoke(ctx, x, y, s, R, low) {
  for (let k = 0; k < 9; k++) {
    const q = k / 8;
    const px = x + q * s * (low ? 3.2 : 4.5), py = y - q * s * (low ? 0.9 : 2.2);
    const r = s * (0.18 + q * (low ? 0.6 : 0.8));
    ctx.fillStyle = low ? `rgba(120,112,104,${0.22 * (1 - q * 0.8)})` : `rgba(226,224,220,${0.5 * (1 - q * 0.85)})`;
    ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r, 0, 0, Math.PI * 2); ctx.fill();
  }
}

let GRAIN = null;
function grainPattern(ctx) {
  if (GRAIN === false) return null;
  try {
    if (!GRAIN) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), img = x.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      GRAIN = c;
    }
    return ctx.createPattern(GRAIN, 'repeat');
  } catch { GRAIN = false; return null; }
}

// Paint every canvas carrying data-scene once it has a size, a few per frame
// so the page appears first and the paintings follow.
export function paintAll(root, BIOMES) {
  const list = [...root.querySelectorAll('canvas[data-scene]')].filter(c => !c.classList.contains('painted'));
  const tick = () => {
    const t0 = performance.now();
    while (list.length && performance.now() - t0 < 20) {
      const cv = list.shift();
      if (!cv.clientWidth) continue;      // hidden by a filter: painted when shown
      paintScene(cv, cv.dataset.scene, BIOMES[cv.dataset.scene], { detail: +(cv.dataset.detail || 1) });
    }
    if (list.length) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Repaint on resize (debounced), since a canvas is painted at its pixel size
export function repaintOnResize(root, BIOMES) {
  let t = null, w = innerWidth;
  addEventListener('resize', () => {
    if (Math.abs(innerWidth - w) < 40) return;
    w = innerWidth;
    clearTimeout(t);
    t = setTimeout(() => {
      root.querySelectorAll('canvas[data-scene].painted').forEach(c => c.classList.remove('painted'));
      paintAll(root, BIOMES);
    }, 180);
  });
}
