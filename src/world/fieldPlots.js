// ════════════════════════════════════════════════════════════════════════════
//  FIELD PLOTS
//  The layout of an arable landscape, for sites that have one (biome.crop).
//  Kuban's fields are long rectangles inside a lattice of Soviet-era
//  shelterbelts: main belts about every 500 m across the prevailing wind, and
//  lighter belts every kilometre or so along it. Inside each rectangle there
//  is one crop in a year, so a winter view is a patchwork of black autumn
//  ploughing (for sunflower and maize in spring) and thin green winter wheat,
//  and a summer view is gold wheat beside green rows.
//
//  This is what the eye sees, not what the simulation grows: the cover,
//  erosion and treatments still work cell by cell, and a set-aside strip or a
//  planted belt still shows as itself. The same function lays out the fields
//  inside the site and beyond its edge, so the pattern runs on into the haze.
// ════════════════════════════════════════════════════════════════════════════

const ANGLE = 0.21;                    // the lattice is not square to the site
const CA = Math.cos(ANGLE), SA = Math.sin(ANGLE);
const STRIP = 520;                     // between main belts (m)
const FIELD = 760;                     // field length along a strip (m), varies

const hash = (a, b) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

// Which field a point is in, what is growing there, and how far it is to the
// field's edge and to the nearest shelterbelt line.
export function plotAt(x, z) {
  const u = x * CA - z * SA + 137, v = x * SA + z * CA + 911;
  const i = Math.floor(u / STRIP);
  const off = hash(i, 7) * FIELD;                  // fields do not line up strip to strip
  const len = FIELD * (0.8 + hash(i, 3) * 0.5);
  const j = Math.floor((v + off) / len);
  const fu = u - i * STRIP, fv = v + off - j * len;
  const du = Math.min(fu, STRIP - fu), dv = Math.min(fv, len - fv);
  const r = hash(i, j);
  // winter wheat about half the land, sunflower a third, maize the rest
  const kind = r < 0.5 ? 'wheat' : r < 0.82 ? 'sunflower' : 'maize';
  return {
    id: i * 1000 + j, kind,
    edge: Math.min(du, dv),
    belt: du,                                     // main belts run between strips
    beltSide: dv,                                 // a lighter belt on some field ends
    beltSideOn: hash(i, j + 101) < 0.45,
    gap: hash(Math.floor(v / 60), i) < 0.18,      // belts have gaps where they were cut or died
    vary: hash(i + 53, j + 17),
  };
}

// The crop's colour in a month (0 = January) and how much it covers the soil.
// `green` says how much of that is living leaf, which decides whether the
// terrain shows its plant texture or its soil texture.
const C = {
  // autumn-ploughed chernozem, black-brown; drawn lighter than it is, because
  // the overcast sky light and the haze turn a darker value blue-grey
  plough: 0x5e4231,
  shoots: 0x5a7238,     // winter wheat through the winter, thin rows over black
  wheat: 0x6f8f3c,
  ripe: 0xc8a659,
  stubble: 0x9c8762,
  sunflower: 0x4f6b2e,
  bloom: 0xb59a2c,
  dryhead: 0x5a4a33,
  maize: 0x5e7a30,
  tan: 0xa18b5c,
  stalks: 0x7c6a4c,
};

export function cropStage(kind, m) {
  if (kind === 'wheat') {
    if (m === 8) return [C.plough, 0.9, 0];                    // ploughed and drilled in September
    if (m >= 9 || m <= 2) return [C.shoots, 0.75, 0.35];       // tillered, thin, through the winter
    if (m <= 4) return [C.wheat, 0.9, 0.9];                    // spring growth
    if (m === 5) return [C.ripe, 0.85, 0.2];                   // ripening in June
    return [C.stubble, 0.75, 0];                               // harvested in July
  }
  if (kind === 'sunflower') {
    if (m >= 10 || m <= 3) return [C.plough, 0.9, 0];          // autumn ploughing, sown late April
    if (m === 4) return [C.plough, 0.85, 0.1];
    if (m === 5) return [C.sunflower, 0.85, 0.75];
    if (m === 6) return [C.bloom, 0.8, 0.5];                   // flowering in July
    if (m === 7) return [C.sunflower, 0.75, 0.4];
    return [C.dryhead, 0.8, 0];                                // brown heads, harvested in September
  }
  // maize: stalks left standing over winter, ploughed in spring
  if (m >= 10 || m <= 2) return [C.stalks, 0.75, 0];
  if (m <= 4) return [C.plough, 0.9, 0.05];
  if (m === 5) return [C.maize, 0.7, 0.55];
  if (m <= 7) return [C.maize, 0.9, 0.9];
  if (m === 8) return [C.tan, 0.85, 0.1];
  return [C.stalks, 0.8, 0];
}

export const TRACK = 0x7d6c55;          // the dirt track along a field edge

// Points along the shelterbelt lines within a square of half-size R: the
// main belts between strips and the lighter ones across some field ends.
// Each belt is a few rows of trees; `step` is the spacing along a row.
// Gaps are left where a stretch of belt was cut or has died.
export function beltPoints(R, step = 7) {
  const out = [];
  const toXZ = (u, v) => {
    const a = u - 137, b = v - 911;
    return [a * CA + b * SA, -a * SA + b * CA];
  };
  const span = R * 1.5;
  // the lattice coordinates of the square's corners bound the loops
  const i0 = Math.floor((137 - span) / STRIP), i1 = Math.ceil((137 + span) / STRIP);
  for (let i = i0; i <= i1; i++) {
    const u = i * STRIP;
    // main belt: three rows, about 15 m wide
    for (let v = 911 - span; v < 911 + span; v += step) {
      if (hash(Math.floor(v / 60), i) < 0.18) continue;
      for (const du of [-5, 0, 5]) {
        const [x, z] = toXZ(u + du + (hash(i, v | 0) - 0.5) * 2, v + (hash(v | 0, i + du) - 0.5) * step * 0.6);
        if (Math.abs(x) <= R && Math.abs(z) <= R) out.push({ x, z, main: true, k: hash(v | 0, du + 31) });
      }
    }
    // lighter belts across the ends of some fields in the strip to its right
    const off = hash(i, 7) * FIELD, len = FIELD * (0.8 + hash(i, 3) * 0.5);
    const j0 = Math.floor((911 - span + off) / len), j1 = Math.ceil((911 + span + off) / len);
    for (let j = j0; j <= j1; j++) {
      if (hash(i, j + 101) >= 0.45) continue;
      const v = j * len - off;
      for (let uu = u + 8; uu < u + STRIP - 8; uu += step) {
        if (hash(Math.floor(uu / 60), j + 7) < 0.25) continue;
        for (const dv of [-3, 3]) {
          const [x, z] = toXZ(uu, v + dv);
          if (Math.abs(x) <= R && Math.abs(z) <= R) out.push({ x, z, main: false, k: hash(uu | 0, j + dv) });
        }
      }
    }
  }
  return out;
}
