import { clamp, fbm, ridged } from './util.js';
import { ChannelNetwork } from './channels.js';
import { makeDemTerrainGenerator, validateDem } from './demTerrain.js';

// ════════════════════════════════════════════════════════════════════════════
//  TERRAIN GENERATION
//  Biome-driven. A Sahelian plain and an incised humid catchment come out of
//  the same function with different numbers — no separate code paths.
//
//  If the site carries a measured DEM the procedural path is skipped entirely
//  and the real landform is used, with drainage derived from it by flow
//  accumulation. Otherwise terrain is generated as before.
// ════════════════════════════════════════════════════════════════════════════

export function makeTerrainGenerator(biome) {
  // Real measured landform wins over the generator when it is present and sane.
  const dem = validateDem(biome.site && typeof biome.site === 'object' ? biome.site.dem : null);
  if (dem) return makeDemTerrainGenerator(biome, dem);

  const T = biome.terrain;

  // a branching, meandering drainage network rather than a single line
  const network = new ChannelNetwork(T.channel, T.size, T.channel.seed ?? 7);
  const channelAxis = x => Math.sin(x * T.channel.wavelength) * T.channel.sinuosity;
  const channelDistance = (x, z) => network.nearest(x, z).d;

  function bedrock(x, z) {
    const tilt  = -x * T.tilt;
    const macro = (fbm(x * T.macroScale + 40, z * T.macroScale + 90, 6) - 0.5) * T.relief;
    const fine  = (fbm(x * T.detailScale, z * T.detailScale, 3) - 0.5) * T.detailAmp;

    // transverse dune fields, aligned to the prevailing wind
    const ca = Math.cos(T.dunes.angle), sa = Math.sin(T.dunes.angle);
    const du = (x * ca + z * sa) * T.dunes.wavelength;
    const dv = (-x * sa + z * ca) * T.dunes.wavelength * 0.35;
    const duneWave = Math.sin(du + fbm(dv, du * 0.4, 3) * 2.4) * 0.5 + 0.5;
    const duneMask = clamp(fbm(x * 0.0011 + 300, z * 0.0011 + 70, 3) * 1.8 - 0.55, 0, 1);
    const dunes = Math.pow(duneWave, T.dunes.sharpness) * T.dunes.amp * duneMask;

    // laterite plateaux: flat caps with abrupt scarps, the Sahel's hard edges
    const pn = ridged(x * T.plateau.scale + 12, z * T.plateau.scale + 88, 3);
    const cap = clamp((pn - T.plateau.threshold) * 9, 0, 1);
    const plateau = cap * T.plateau.amp;

    // the drainage cuts through everything else
    const cut = network.carve(x, z, T.channel.depth);

    return T.baseElevation + tilt + macro + fine + dunes + plateau + cut;
  }

  return { bedrock, channelAxis, channelDistance, network };
}
