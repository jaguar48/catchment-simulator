// ════════════════════════════════════════════════════════════════════════════
//  SAVE AND LOAD
//  The field arrays are the state, and there are a dozen of them at 192², so
//  they are quantised to a byte per cell before storage. Elevation is the one
//  exception: it is stored as a delta from the generated bedrock at full
//  precision, because erosion and excavation are the player's own edits and
//  rounding them would flatten bunds and ponds.
// ════════════════════════════════════════════════════════════════════════════

const KEY = 'catchment.save.v1';

const q8 = (arr, scale) => {
  const out = new Uint8Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(arr[i] * 255 / scale)));
  return out;
};
const dq8 = (bytes, scale, into) => {
  for (let i = 0; i < bytes.length; i++) into[i] = (bytes[i] / 255) * scale;
  return into;
};

const b64 = bytes => {
  let s = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk)
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
};
const unb64 = str => {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

function f32b64(arr) {
  return b64(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
}
function b64f32(str, length) {
  const bytes = unb64(str);
  return new Float32Array(bytes.buffer, bytes.byteOffset, length);
}

export function saveGame(biome, state, fields, eco, analysis, survey) {
  const P = eco.plants;
  const cover = {}, seed = {};
  for (const s of P.herbs) cover[s.id] = b64(q8(P.cover.get(s.id), 1));
  for (const s of P.species) seed[s.id] = b64(q8(P.seed.get(s.id), 1));

  const payload = {
    v: 1,
    biome: biome.runId||biome.atlasId||biome.id, surveyedSurface:!!biome.surveyedSurface, randomState:fields.randomState,
    saved: new Date().toISOString(),
    state: { t: state.t, year: state.year, funds: state.funds,
             water: state.water, seed: state.seed, labour: state.labour },
    fields: {
      h: f32b64(fields.h),                       // full precision: the player's edits
      soil: b64(q8(fields.soil, 1.8)),
      moist: b64(q8(fields.moist, 1)),
      surface: b64(q8(fields.surface, 1)),
      topStore: b64(q8(fields.topStore, 18)),
      water: b64(q8(fields.water, 3)),
      salt: b64(q8(fields.salt, 1)),
      fenced: b64(fields.fenced),
      rewet: b64(q8(fields.rewet, 1)),
      guard: b64(q8(fields.guard, 1)),
      park: b64(q8(fields.park, 1)),
    },
    // the climate and what is living on it: the scenario, the snowpack, the
    // frozen ground, and an insect population mid-outbreak
    climate: {
      scenario: eco.climate?.scenario?.id,
      swe: eco.climate?.swe ?? 0,
      groundT: eco.permafrost ? f32b64(eco.permafrost.groundT) : null,
      pestM: eco.pressure?.pestM ?? null, pestE: eco.pressure?.pestE ?? null,
      host0: eco.pressure?.host0 ?? null,
      agreement: eco.pressure?.agreement ?? 0,
      anyRewet: !!eco.anyRewet, herdShare: eco.herdShare ?? 0,
    },
    plants: {
      cover, seed,
      crust: b64(q8(P.crust, 1)),
      nitrogen: b64(q8(P.nitrogen, 1)),
      trees: P.trees.map(t => [t.sp.id, +t.x.toFixed(1), +t.z.toFixed(1),
                               +t.size.toFixed(3), +t.age.toFixed(2),
                               +t.vigour.toFixed(3), +t.max.toFixed(3),
                               +t.rot.toFixed(2), +t.tilt.toFixed(3),
                               +(t.tone ?? 0).toFixed(3), +(t.crownVar ?? 1).toFixed(3)]),
    },
    fire: { litter: b64(q8(eco.fire.litter, 1)), burned: b64(q8(eco.fire.burned, 4)) },
    grazing: {
      consent: eco.grazing.consent,
      herds: eco.grazing.herds.map(h => [h.kindId, +h.x.toFixed(1), +h.z.toFixed(1),
                                         +h.homeX.toFixed(1), +h.homeZ.toFixed(1),
                                         +h.head.toFixed(1), +h.condition.toFixed(2)]),
    },
    analysis: analysis.history,
    survey: {
      credibility: survey.credibility,
      records: survey.records.map(r => [r.year, +r.x.toFixed(1), +r.z.toFixed(1),
                                        +r.cover.toFixed(3), +r.crust.toFixed(3)]),
    },
  };

  try {
    localStorage.setItem(biome.atlasId?KEY+".atlas":KEY, JSON.stringify(payload));
    return { ok: true, bytes: JSON.stringify(payload).length, payload };
  } catch (err) {
    return { ok: false, error: err.message, payload };
  }
}

export function hasSave(biomeId) {
  try {
    const raw = localStorage.getItem(biomeId?.match(/^[A-Z0-9]{3}-[0-9]+(-wide)?$/)?KEY+".atlas":KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return (!biomeId || p.biome === biomeId) ? p : null;
  } catch { return null; }
}

export function loadGame(payload, state, fields, eco, analysis, survey, speciesById) {
  const P = eco.plants;
  const n = fields.h.length;

  fields.h.set(b64f32(payload.fields.h, n));
  dq8(unb64(payload.fields.soil), 1.8, fields.soil);
  dq8(unb64(payload.fields.moist), 1, fields.moist);
  dq8(unb64(payload.fields.surface), 1, fields.surface);
  dq8(unb64(payload.fields.topStore), 18, fields.topStore);
  dq8(unb64(payload.fields.water), 3, fields.water);
  dq8(unb64(payload.fields.salt), 1, fields.salt);
  fields.fenced.set(unb64(payload.fields.fenced));
  if (payload.fields.rewet) dq8(unb64(payload.fields.rewet), 1, fields.rewet);
  if (payload.fields.guard) dq8(unb64(payload.fields.guard), 1, fields.guard);
  if (payload.fields.park) dq8(unb64(payload.fields.park), 1, fields.park);
  fields.computeFlow();
  const c = payload.climate;
  if (c) {
    if (eco.climate) eco.climate.swe = c.swe ?? eco.climate.swe;
    if (c.groundT && eco.permafrost) eco.permafrost.groundT.set(b64f32(c.groundT, n));
    if (eco.pressure) {
      if (c.pestM != null) eco.pressure.pestM = c.pestM;
      if (c.pestE != null) eco.pressure.pestE = c.pestE;
      eco.pressure.agreement = c.agreement ?? eco.pressure.agreement;
    }
    eco.anyRewet = !!c.anyRewet;
    eco.herdShare = c.herdShare ?? 0;
  }

  dq8(unb64(payload.plants.crust), 1, P.crust);
  dq8(unb64(payload.plants.nitrogen), 1, P.nitrogen);
  for (const s of P.herbs)
    if (payload.plants.cover[s.id]) dq8(unb64(payload.plants.cover[s.id]), 1, P.cover.get(s.id));
  for (const s of P.species)
    if (payload.plants.seed[s.id]) dq8(unb64(payload.plants.seed[s.id]), 1, P.seed.get(s.id));
  P.recomputeTotals();

  P.trees.length = 0;
  for (const [id, x, z, size, age, vigour, max, rot, tilt, tone, crownVar] of payload.plants.trees) {
    const sp = speciesById[id];
    if (!sp) continue;
    P.trees.push({ sp, x, z, size, age, vigour, max, rot, tilt,
                   tone: tone ?? 0, crownVar: crownVar ?? 1 });
  }

  dq8(unb64(payload.fire.litter), 1, eco.fire.litter);
  dq8(unb64(payload.fire.burned), 4, eco.fire.burned);

  eco.grazing.consent = payload.grazing.consent;
  eco.grazing.herds.length = 0;
  for (const [kindId, x, z, homeX, homeZ, head, condition] of payload.grazing.herds) {
    const herd = eco.grazing.makeHerd(kindId, homeX, homeZ, null, head);
    Object.assign(herd, { x, z, condition });
    eco.grazing.herds.push(herd);
  }

  analysis.history = payload.analysis || [];
  survey.credibility = payload.survey?.credibility ?? 0.6;
  survey.records = (payload.survey?.records || []).map(([year, x, z, cover, crust]) =>
    ({ year, x, z, cover, crust, species: {}, i: fields.idx(Math.round(fields.colAt(x)), Math.round(fields.rowAt(z))) }));

  state.t = payload.state.t;
  state.year = payload.state.year;
  state.funds = payload.state.funds;
  for (const k of ['water', 'seed', 'labour']) if (payload.state[k] != null) state[k] = payload.state[k];
  return true;
}
