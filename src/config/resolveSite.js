// ════════════════════════════════════════════════════════════════════════════
//  SITE RESOLVER
//  One seam between "what biome physics to run" and "which real place to run
//  them on". A biome no longer hardcodes a single site key; it names a default,
//  and the resolver returns a full site descriptor from ONE of three sources:
//
//    1. an authored site in sites.js          (offline, curated — today)
//    2. a descriptor object passed in directly (a pin the player dropped)
//    3. a descriptor fetched from the backend  (data-driven — later)
//
//  Every consumer downstream (ecology, hydrology, hud) already expects a plain
//  site object with the sites.js shape. So as long as the resolver returns that
//  exact shape, nothing else in the simulation has to change — an authored
//  level and a clicked-anywhere level boot through the identical code path.
// ════════════════════════════════════════════════════════════════════════════

import { SITES } from './sites.js';

// The fields every downstream consumer reads. A descriptor missing any of these
// is not playable; we fail loudly here rather than let a NaN leak into the sim.
const REQUIRED = ['monthlyRain', 'monthlyPET', 'monthlyTemp', 'infiltrationClass'];

// Sensible fallbacks for optional fields, so a sparse fetched descriptor (e.g.
// one with no tide data over a landlocked pin) still boots instead of crashing.
const DEFAULTS = {
  stormIntensity: 20,        // mm/h — a middling convective intensity
  elevationRange: [0, 100],
  soilTexture: 'unclassified',
  harmattanMonths: [],
  name: 'Unnamed site',
  source: 'runtime descriptor',
  // Observed vegetation structure from ESA WorldCover, when the descriptor came
  // from the Earth Engine pipeline. Unknown for synthetic or hand-authored ones.
  landCover: 'unknown',
  playable: true,            // false for water, ice, built-up — nothing to restore
};

// Validate a descriptor has the twelve-month arrays the model needs, and that
// they really are twelve numbers, before anything downstream divides by them.
function validate(desc, where) {
  for (const key of REQUIRED) {
    if (desc[key] == null) {
      throw new Error(`[resolveSite] ${where}: missing required field "${key}"`);
    }
  }
  for (const key of ['monthlyRain', 'monthlyPET', 'monthlyTemp']) {
    const arr = desc[key];
    if (!Array.isArray(arr) || arr.length !== 12 || arr.some(v => !Number.isFinite(v))) {
      throw new Error(`[resolveSite] ${where}: "${key}" must be 12 finite numbers`);
    }
  }
  // A real weather record is optional, but if present it has to be well formed:
  // every year must be twelve finite months, or the sim will silently run on a
  // hole in the record.
  if (desc.history) {
    const h = desc.history;
    if (!Array.isArray(h.monthlyRain) || !h.monthlyRain.length) {
      throw new Error(`[resolveSite] ${where}: history.monthlyRain must be a non-empty array of years`);
    }
    h.monthlyRain.forEach((yr, i) => {
      if (!Array.isArray(yr) || yr.length !== 12 || yr.some(v => !Number.isFinite(v))) {
        throw new Error(`[resolveSite] ${where}: history year ${i} must be 12 finite months`);
      }
    });
  }
  return desc;
}

// Fill optional gaps and stamp a resolved flag so downstream code and the HUD
// can tell an authored site from a live-fetched one if it ever wants to.
function normalise(desc, origin) {
  const out = { ...DEFAULTS, ...desc };
  out._origin = origin;                    // 'authored' | 'descriptor' | 'fetched'
  return out;
}

// ── the one function the game calls ─────────────────────────────────────────
// biome.site may be:
//   • a string  -> look it up in the authored SITES table
//   • an object -> treat it as a descriptor the caller already has in hand
// This keeps every existing level ('tahoua', 'bonny', 'oban') working untouched
// while letting a dropped pin pass a descriptor object through the same door.
export function resolveSite(siteRef) {
  if (typeof siteRef === 'string') {
    const authored = SITES[siteRef];
    if (!authored) throw new Error(`[resolveSite] unknown authored site "${siteRef}"`);
    return normalise(validate(authored, `authored "${siteRef}"`), 'authored');
  }
  if (siteRef && typeof siteRef === 'object') {
    const site = normalise(validate(siteRef, 'descriptor'), siteRef._origin || 'descriptor');
    // Open water, ice and built-up ground have nothing to restore. Fail here with
    // a readable reason so the caller can tell the player to pick elsewhere,
    // rather than booting a level on a sea tile.
    if (site.playable === false) {
      throw new Error(`this point is ${site.landCover} — pick land with something growing on it`);
    }
    return site;
  }
  throw new Error('[resolveSite] site reference must be a string key or a descriptor object');
}

// ── the future data-driven door ─────────────────────────────────────────────
// Fetch a descriptor for an arbitrary coordinate from the Hostinger endpoint,
// then run it through the very same resolver. Left here as the single, obvious
// place the backend plugs in — it is not called yet, and the game does not
// depend on it existing.
export async function fetchSite(lat, lon, { base = '/catchment/api' } = {}) {
  const res = await fetch(`${base}/site?lat=${lat}&lon=${lon}`);
  if (!res.ok) throw new Error(`[fetchSite] backend returned ${res.status}`);
  const desc = await res.json();
  desc._origin = 'fetched';
  return resolveSite(desc);
}
