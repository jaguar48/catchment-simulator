// ════════════════════════════════════════════════════════════════════════════
//  ROADS
//  Pure terrain operations: no renderer, no THREE, so they can be tested
//  headlessly alongside the rest of the simulation.
// ════════════════════════════════════════════════════════════════════════════

// Picks a place to start: high ground that is genuinely a spine rather than an
// isolated knob, and far enough out that the road has a map to run across.
export function findRidgeStart(F) {
  let accMax = 1;
  for (let i = 0; i < F.acc.length; i++) if (F.acc[i] > accMax) accMax = F.acc[i];
  const logAccMax = Math.log(accMax + 1);

  const heights = [];
  for (let i = 0; i < F.h.length; i++) heights.push(F.h[i]);
  heights.sort((a, b) => a - b);
  const highCut = heights[Math.floor(heights.length * 0.78)];

  let best = null, bestScore = -Infinity;
  const edge = 8;
  for (let r = edge; r < F.N - edge; r++) for (let c = edge; c < F.N - edge; c++) {
    const i = F.idx(c, r);
    if (F.h[i] < highCut) continue;
    const x = F.worldX(c), z = F.worldZ(r);
    const drains = Math.log(F.acc[i] + 1) / logAccMax;
    // out from the centre, so the alignment has somewhere to go
    const fromCentre = Math.hypot(x, z) / (F.SIZE * 0.5);
    const score = (1 - drains) * 3 + fromCentre * 1.4 + (F.h[i] - highCut) * 0.02;
    if (score > bestScore) { bestScore = score; best = { x, z }; }
  }
  return best ?? { x: 0, z: 0 };
}

export function traceRidge(F, startX, startZ, steps = 90, stepLen = null) {
  const len = stepLen ?? F.CELL * 1.6;
  let x = startX, z = startZ;
  // set off along the crest, in whichever direction climbs least steeply
  let heading = 0, best = -Infinity;
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    const px = x + Math.cos(ang) * len * 3, pz = z + Math.sin(ang) * len * 3;
    if (Math.abs(px) > F.SIZE / 2 - 20 || Math.abs(pz) > F.SIZE / 2 - 20) continue;
    const i = F.idx(Math.round(F.colAt(px)), Math.round(F.rowAt(pz)));
    const score = F.groundY(px, pz) - Math.log(F.acc[i] + 1) * 3;
    if (score > best) { best = score; heading = ang; }
  }

  // normalising constant for the accumulation term, computed once
  let accMax = 1;
  for (let i = 0; i < F.acc.length; i++) if (F.acc[i] > accMax) accMax = F.acc[i];
  const logAccMax = Math.log(accMax + 1);

  const path = [{ x, z }];
  const margin = 14;
  const lim = F.SIZE / 2 - margin;

  for (let s = 0; s < steps; s++) {
    let bestAng = null, bestScore = -Infinity;
    // Search a wide arc ahead. A narrow one strands the road as soon as the
    // crest turns sharply or runs at the boundary, which is exactly where the
    // highest ground on a generated map tends to be.
    for (let a = -7; a <= 7; a++) {
      const ang = heading + a * 0.17;
      const nx = x + Math.cos(ang) * len, nz = z + Math.sin(ang) * len;
      if (Math.abs(nx) > lim || Math.abs(nz) > lim) continue;
      const h = F.groundY(nx, nz);
      const left = F.groundY(nx - Math.sin(ang) * len * 2.2, nz + Math.cos(ang) * len * 2.2);
      const right = F.groundY(nx + Math.sin(ang) * len * 2.2, nz - Math.cos(ang) * len * 2.2);
      const crest = h - (left + right) / 2;       // stands above its own flanks

      // Flow accumulation is the honest definition of a ridge: it counts the
      // cells draining through, so a crest is where almost nothing does. That
      // is already computed for the hydrology, and it is far more robust than
      // sampling heights either side, which only sees one scale of landform.
      const ci = F.idx(Math.round(F.colAt(nx)), Math.round(F.rowAt(nz)));
      const drains = Math.log(F.acc[ci] + 1) / logAccMax;   // 0 on a crest, 1 in a channel
      const score = (1 - drains) * 4 + crest * 1.2 - Math.abs(a) * 0.35;
      if (score > bestScore) { bestScore = score; bestAng = ang; }
    }

    // Nothing ahead is on the map: turn back inward rather than stopping, the
    // way a road switchbacks at the end of a spur.
    if (bestAng === null) {
      const inward = Math.atan2(-z, -x);
      if (Math.abs(inward - heading) < 0.2) break;
      heading = inward + (Math.random() - 0.5) * 0.4;
      continue;
    }

    heading = bestAng;
    x += Math.cos(heading) * len;
    z += Math.sin(heading) * len;
    path.push({ x, z });
  }
  return path;
}

// Cuts the road into the heightfield and strips the surface along it.
export function cutHaulRoad(F, plants, path, halfWidth = 4.5) {
  const cells = new Set();
  for (const p of path) {
    const c0 = Math.round(F.colAt(p.x)), r0 = Math.round(F.rowAt(p.z));
    const rad = Math.ceil(halfWidth / F.CELL) + 1;
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= F.N || r >= F.N) continue;
      const dist = Math.hypot(dc, dr) * F.CELL;
      if (dist > halfWidth * 2.4) continue;
      const i = F.idx(c, r);
      const onRoad = dist < halfWidth;
      if (onRoad) {
        F.h[i] -= 0.7;                       // benched into the ridge
        F.soil[i] = Math.min(F.soil[i], 0.05);  // subsoil, compacted
        if (plants) {
          for (const s of plants.herbs) plants.cover.get(s.id)[i] = 0;
          plants.crust[i] = Math.max(plants.crust[i], 0.85);
        }
      } else if (plants) {
        // the batters either side: disturbed, partly bare, slow to recover
        const t = 1 - (dist - halfWidth) / (halfWidth * 1.4);
        for (const s of plants.herbs) plants.cover.get(s.id)[i] *= 1 - t * 0.8;
        plants.crust[i] = Math.max(plants.crust[i], t * 0.6);
      }
      cells.add(i);
    }
  }
  if (plants) plants.recomputeTotals();
  F.computeFlow();
  return cells.size;
}

