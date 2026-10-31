// ════════════════════════════════════════════════════════════════════════════
//  SYNTHETIC LANDFORM AND WEATHER RECORD
//
//  The Earth Engine pipeline supplies a measured DEM and a real CHIRPS series.
//  Until a pin has been fetched, this stands in for both — so the DEM terrain
//  path and the historical weather path are exercised rather than lying idle,
//  and a pin plays with derived drainage and multi-year droughts today.
//
//  Two properties matter here:
//
//  DETERMINISM. Everything is seeded from the coordinate itself, so the same
//  pin always yields the same land and the same weather. A run is repeatable,
//  which is the minimum for comparing two strategies on one site.
//
//  PERSISTENCE. Real droughts are not independent bad years; annual rainfall
//  is autocorrelated, so dry years cluster into multi-year droughts. A series
//  of independent draws would let the player rebuild between every bad year,
//  which is precisely the mistake that makes restoration look easy. This uses
//  a lag-1 autoregressive process on log rainfall, which is the standard cheap
//  model for that behaviour.
//
//  These are clearly synthetic and stamped as such. They are a stand-in for
//  measured data, not a substitute for it.
// ════════════════════════════════════════════════════════════════════════════

// ── deterministic RNG ───────────────────────────────────────────────────────
// mulberry32: small, fast, good enough distribution for terrain and weather.
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A stable integer seed from a coordinate, so one pin is always one place.
function coordSeed(lat, lon) {
  const a = Math.round((lat + 90) * 10000);
  const b = Math.round((lon + 180) * 10000);
  return (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0;
}

// Box-Muller, for the weather process.
function gauss(r) {
  let u = 0, v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ── synthetic DEM ───────────────────────────────────────────────────────────
// Value-noise fractal with a regional tilt. The point is not realism of any
// particular hill: it is that the surface has coherent slopes and valleys, so
// flow accumulation derives a branching network from it exactly as it would
// from a measured DEM.
function valueNoise(seed) {
  const r = rng(seed);
  const perm = new Float32Array(256 * 256);
  for (let i = 0; i < perm.length; i++) perm[i] = r();
  const at = (x, y) => perm[((y & 255) << 8) | (x & 255)];
  const smooth = t => t * t * (3 - 2 * t);

  return function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = smooth(xf), v = smooth(yf);
    const a = at(xi, yi),     b = at(xi + 1, yi);
    const c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

export function syntheticDem(lat, lon, {
  grid = 96, sizeMetres = 1200, baseElevation = 300, relief = 45,
} = {}) {
  const seed = coordSeed(lat, lon);
  const noise = valueNoise(seed);
  const r = rng(seed ^ 0x9E3779B9);

  // A regional slope direction, so water has somewhere to go rather than
  // pooling in a basin with no outlet.
  const tiltAngle = r() * Math.PI * 2;
  const tiltAmount = 0.012 + r() * 0.02;          // metres per metre
  const tx = Math.cos(tiltAngle) * tiltAmount;
  const ty = Math.sin(tiltAngle) * tiltAmount;

  const data = new Float32Array(grid * grid);
  const cell = sizeMetres / (grid - 1);

  for (let z = 0; z < grid; z++) {
    for (let x = 0; x < grid; x++) {
      const wx = (x - grid / 2) * cell;
      const wz = (z - grid / 2) * cell;

      // fractal sum: a few octaves, each finer and weaker
      let h = 0, amp = 1, freq = 2.2 / grid * 4, norm = 0;
      for (let o = 0; o < 5; o++) {
        h += noise(x * freq + o * 37, z * freq + o * 91) * amp;
        norm += amp;
        amp *= 0.48;
        freq *= 2.07;
      }
      h = (h / norm - 0.5) * relief;

      data[z * grid + x] = baseElevation + h + wx * tx + wz * ty;
    }
  }

  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];

  return {
    width: grid, height: grid, sizeMetres,
    meanElevation: sum / data.length,
    reliefGain: 1,
    data: Array.from(data, v => +v.toFixed(2)),
    source: 'SYNTHETIC fractal landform — replace with Copernicus DEM',
  };
}

// ── synthetic weather record ────────────────────────────────────────────────
// Annual totals from a lag-1 autoregressive process in log space, so droughts
// persist across years instead of arriving independently. Each year's total is
// then distributed across months using the site's own seasonal shape, with a
// little variation in timing so no two years are identical.
export function syntheticHistory(lat, lon, monthlyNormals, {
  startYear = 1981, years = 43,
} = {}) {
  const seed = coordSeed(lat, lon) ^ 0x5bf03635;
  const r = rng(seed);

  const normalAnnual = monthlyNormals.reduce((a, b) => a + b, 0);
  if (normalAnnual <= 0) return null;

  // Drier climates are far more variable year to year. CV runs about 0.30 in
  // the Sahel and about 0.12 in the humid tropics; interpolate on rainfall.
  const cv = Math.max(0.11, Math.min(0.34, 0.36 - normalAnnual / 12000));
  const phi = 0.34;                       // lag-1 persistence: droughts cluster
  const sigma = Math.sqrt(Math.log(1 + cv * cv));
  const mu = Math.log(normalAnnual) - sigma * sigma / 2;

  const shape = monthlyNormals.map(v => v / normalAnnual);

  const rows = [];
  let z = gauss(r) * sigma;               // start somewhere in the distribution
  for (let y = 0; y < years; y++) {
    // AR(1): this year is partly last year plus a fresh shock.
    z = phi * z + Math.sqrt(1 - phi * phi) * gauss(r) * sigma;
    const annual = Math.exp(mu + z);

    // Distribute across months, jittering the seasonal shape slightly.
    const jitter = shape.map(s => s * (0.82 + r() * 0.36));
    const jSum = jitter.reduce((a, b) => a + b, 0) || 1;
    rows.push(jitter.map(s => Math.round((s / jSum) * annual)));
  }

  return {
    startYear,
    monthlyRain: rows,
    source: 'SYNTHETIC AR(1) rainfall — replace with CHIRPS record',
  };
}
