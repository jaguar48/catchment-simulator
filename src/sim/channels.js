import { fbm, clamp } from './util.js';

// ════════════════════════════════════════════════════════════════════════════
//  CHANNEL NETWORKS
//  A real drainage is not one sine wave. It is a trunk that meanders and
//  splits, with tributaries that split again, each narrower than its parent —
//  the branching creek pattern of a delta, or the dendritic net of a hillside.
//  Everything downstream of here (carving, salinity, tides) queries this.
// ════════════════════════════════════════════════════════════════════════════

export class ChannelNetwork {
  constructor(cfg, size, seed = 1) {
    this.cfg = cfg;
    this.size = size;
    this.segments = [];      // {x1,z1,x2,z2,w} in world units
    this.seed = seed;
    this.build();
    this.index();
  }

  rnd(n) { // deterministic per-network jitter
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return (this.seed / 4294967296) * n;
  }

  build() {
    const C = this.cfg, S = this.size;
    // trunk enters from the west and works east, meandering as it goes
    this.trace(-S / 2, this.rnd(S * 0.3) - S * 0.15, 0, C.width, C.branches ?? 0, 0);
  }

  // Walk a channel forward, wandering, and spawn tributaries as it goes
  trace(x, z, heading, width, branchesLeft, depth) {
    const S = this.size, C = this.cfg;
    const stepLen = S * 0.009;
    let steps = Math.round((S * (depth === 0 ? 1.15 : 0.42)) / stepLen);
    let h = heading;
    for (let k = 0; k < steps; k++) {
      // meander: a slow sinusoidal wander plus noise, the way a real one goes
      // meandering is a short-wavelength wander superposed on a long one:
      // without the high-frequency term a channel draws a straight spoke
      h += (fbm(x * 0.035 + depth * 13, z * 0.035, 4) - 0.5) * 1.15
         + (fbm(x * 0.004 + 60, z * 0.004, 3) - 0.5) * 0.55
         + Math.sin(k * 0.55 + depth * 2.1) * 0.28;
      h = clamp(h, -1.35, 1.35);
      const nx = x + Math.cos(h) * stepLen;
      const nz = z + Math.sin(h) * stepLen;
      const w = width * (1 - k / steps * 0.35);
      this.segments.push({ x1: x, z1: z, x2: nx, z2: nz, w });
      x = nx; z = nz;
      if (Math.abs(z) > S * 0.55 || x > S * 0.55) break;

      // tributaries: narrower, joining at an angle, splitting again
      if (branchesLeft > 0 && k > 4 &&
          k % Math.max(4, Math.round(steps / (branchesLeft + 1))) === 0) {
        const side = this.rnd(1) > 0.5 ? 1 : -1;
        // tributaries join at a range of angles and are free to wander back
        this.trace(x, z, h + side * (0.7 + this.rnd(0.9)),
                   width * (0.45 + this.rnd(0.25)), branchesLeft - 2, depth + 1);
      }
    }
  }

  // Uniform grid index so the distance query is not O(segments) per cell
  index() {
    this.cell = this.size / 48;
    this.grid = new Map();
    for (let s = 0; s < this.segments.length; s++) {
      const g = this.segments[s];
      const c0 = Math.floor(Math.min(g.x1, g.x2) / this.cell) - 1;
      const c1 = Math.floor(Math.max(g.x1, g.x2) / this.cell) + 1;
      const r0 = Math.floor(Math.min(g.z1, g.z2) / this.cell) - 1;
      const r1 = Math.floor(Math.max(g.z1, g.z2) / this.cell) + 1;
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
        const key = c + ',' + r;
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key).push(s);
      }
    }
  }

  // Distance to the nearest channel centreline, and that channel's half-width
  nearest(x, z) {
    const c = Math.floor(x / this.cell), r = Math.floor(z / this.cell);
    let best = Infinity, bestW = this.cfg.width;
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      const list = this.grid.get((c + dc) + ',' + (r + dr));
      if (!list) continue;
      for (const si of list) {
        const g = this.segments[si];
        const vx = g.x2 - g.x1, vz = g.z2 - g.z1;
        const len2 = vx * vx + vz * vz || 1;
        let t = ((x - g.x1) * vx + (z - g.z1) * vz) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - (g.x1 + vx * t), dz = z - (g.z1 + vz * t);
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < best) { best = d; bestW = g.w; }
      }
    }
    if (best === Infinity) {   // coarse fallback for cells far from any branch
      for (const g of this.segments) {
        const d = Math.hypot(x - g.x1, z - g.z1);
        if (d < best) { best = d; bestW = g.w; }
      }
    }
    return { d: best, w: bestW };
  }

  // Incision profile: flat-floored inside the banks, rising steeply outside
  carve(x, z, depth) {
    const { d, w } = this.nearest(x, z);
    if (d > w * 3.2) return 0;
    const inside = clamp(1 - (d / w) * (d / w), 0, 1);
    const bank = clamp(1 - (d - w) / (w * 2.2), 0, 1);
    return -depth * Math.max(Math.pow(inside, 0.55), bank * 0.35);
  }
}
