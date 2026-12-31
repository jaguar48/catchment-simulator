// ════════════════════════════════════════════════════════════════════════════
//  REAL DEM TERRAIN
//
//  Replaces the procedural heightfield with the actual measured landform at a
//  coordinate. The difference is not cosmetic: procedural terrain invents its
//  own valleys, so where water collects is a property of the noise function.
//  With a real DEM the valleys are the ones that exist, and every downstream
//  result — runoff routing, where ponds fill, which slopes erode — is a claim
//  about that catchment rather than about the generator.
//
//  Drainage is derived, not drawn. The synthetic path carved channels with a
//  ChannelNetwork; here the channels come out of the elevation itself via D8
//  flow accumulation, thresholded to a stream network. That is the standard
//  hydrological derivation, so the streams are where the terrain says they are.
//
//  A site with no `dem` block falls through to the procedural generator, so
//  authored levels are untouched.
// ════════════════════════════════════════════════════════════════════════════

// ── bilinear sampling ───────────────────────────────────────────────────────
// The DEM arrives as a square grid of elevations covering the site footprint.
// World coordinates are metres from the centre; map them onto grid space and
// interpolate, so the surface is smooth rather than stepped at DEM resolution.
function makeSampler(dem) {
  const { width, height, data, sizeMetres } = dem;
  const half = sizeMetres / 2;

  return function sample(x, z) {
    // world metres -> [0,1] across the footprint
    const u = (x + half) / sizeMetres;
    const v = (z + half) / sizeMetres;

    // grid space, clamped so pins near the edge do not read out of bounds
    const gx = Math.min(width - 1, Math.max(0, u * (width - 1)));
    const gz = Math.min(height - 1, Math.max(0, v * (height - 1)));

    const x0 = Math.min(width - 2, Math.floor(gx)), z0 = Math.min(height - 2, Math.floor(gz));
    const x1 = x0 + 1, z1 = z0 + 1;
    const fx = gx - x0, fz = gz - z0;

    const h00 = data[z0 * width + x0], h10 = data[z0 * width + x1];
    const h01 = data[z1 * width + x0], h11 = data[z1 * width + x1];

    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) +
           (h01 * (1 - fx) + h11 * fx) * fz;
  };
}

// ── D8 flow accumulation ────────────────────────────────────────────────────
// Each cell drains to its steepest lower neighbour. Processing cells from high
// to low means a cell's own accumulation is final before it passes downstream,
// so one sorted pass is enough — no iteration to convergence.
function flowAccumulation(dem) {
  const { width: W, height: H, data } = dem;
  const n = W * H;
  const acc = new Float32Array(n).fill(1);      // each cell contributes itself
  const down = new Int32Array(n).fill(-1);

  // steepest descent neighbour, including diagonals (distance-weighted)
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      let best = -1, bestSlope = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          const j = nz * W + nx;
          const dist = (dx && dz) ? Math.SQRT2 : 1;
          const slope = (data[i] - data[j]) / dist;
          if (slope > bestSlope) { bestSlope = slope; best = j; }
        }
      }
      down[i] = best;                            // -1 = pit or edge outlet
    }
  }

  // high to low, so upstream is always resolved first
  const order = Array.from({ length: n }, (_, i) => i)
                     .sort((a, b) => data[b] - data[a]);
  for (const i of order) {
    const j = down[i];
    if (j >= 0) acc[j] += acc[i];
  }
  return acc;
}

// Distance (in world metres) from every cell to the nearest channel cell.
// Two-pass chamfer transform: cheap, and accurate enough for a proximity field.
function channelDistanceField(dem, acc, thresholdCells) {
  const { width: W, height: H, sizeMetres } = dem;
  const n = W * H;
  const INF = 1e9;
  const d = new Float32Array(n).fill(INF);

  for (let i = 0; i < n; i++) if (acc[i] >= thresholdCells) d[i] = 0;

  const cell = sizeMetres / (W - 1);             // metres per DEM cell
  const D1 = cell, D2 = cell * Math.SQRT2;

  // forward pass
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      let v = d[i];
      if (x > 0)           v = Math.min(v, d[i - 1] + D1);
      if (z > 0)           v = Math.min(v, d[i - W] + D1);
      if (x > 0 && z > 0)  v = Math.min(v, d[i - W - 1] + D2);
      if (x < W - 1 && z > 0) v = Math.min(v, d[i - W + 1] + D2);
      d[i] = v;
    }
  }
  // backward pass
  for (let z = H - 1; z >= 0; z--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = z * W + x;
      let v = d[i];
      if (x < W - 1)              v = Math.min(v, d[i + 1] + D1);
      if (z < H - 1)              v = Math.min(v, d[i + W] + D1);
      if (x < W - 1 && z < H - 1) v = Math.min(v, d[i + W + 1] + D2);
      if (x > 0 && z < H - 1)     v = Math.min(v, d[i + W - 1] + D2);
      d[i] = v;
    }
  }
  return d;
}

// ── the generator ───────────────────────────────────────────────────────────
// Matches the interface of makeTerrainGenerator so fields.js needs no change.
export function makeDemTerrainGenerator(biome, dem) {
  const sampleRaw = makeSampler(dem);

  // Real 1 km patches are often flatter than a designed level. `reliefGain`
  // lets a site exaggerate true relief for playability WITHOUT altering its
  // shape — valleys stay where they are, they just get deeper. Default 1 = the
  // land as measured. Anything above 1 must be disclosed if results are
  // reported, so it is recorded on the generator.
  const gain = dem.reliefGain ?? 1;
  const mean = dem.meanElevation ?? 0;

  const bedrock = (x, z) => mean + (sampleRaw(x, z) - mean) * gain;

  // Drainage from the measured surface. Threshold: a cell is channel if enough
  // upstream area drains through it. 0.8% of the grid is a conventional-ish
  // starting point and gives a branching network at this scale.
  const acc = flowAccumulation(dem);
  const threshold = Math.max(8, dem.width * dem.height * 0.008);
  const distField = channelDistanceField(dem, acc, threshold);

  const { width: W, height: H, sizeMetres } = dem;
  const half = sizeMetres / 2;
  function channelDistance(x, z) {
    const u = (x + half) / sizeMetres, v = (z + half) / sizeMetres;
    const gx = Math.round(Math.min(W - 1, Math.max(0, u * (W - 1))));
    const gz = Math.round(Math.min(H - 1, Math.max(0, v * (H - 1))));
    return distField[gz * W + gx];
  }

  // The old generator exposed a channel centreline for orientation. With a real
  // network there is no single axis, so report the local downhill direction —
  // the honest analogue of "which way does water go here".
  function channelAxis(x) {
    const e = 8;
    return (bedrock(x + e, 0) - bedrock(x - e, 0)) < 0 ? 1 : -1;
  }

  return {
    bedrock, channelDistance, channelAxis,
    network: null,                 // no synthetic network; drainage is derived
    _source: 'dem',
    _reliefGain: gain,
    _channelThreshold: threshold,
  };
}

// Basic shape check before the sim trusts a DEM block.
export function validateDem(dem) {
  if (!dem || typeof dem !== 'object') return null;
  const { width, height, data, sizeMetres } = dem;
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(sizeMetres)) return null;
  if (!Array.isArray(data) && !ArrayBuffer.isView(data)) return null;
  if (data.length !== width * height) return null;
  const arr = ArrayBuffer.isView(data) ? data : Float32Array.from(data);
  for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) return null;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  return { ...dem, data: arr, meanElevation: dem.meanElevation ?? sum / arr.length };
}
