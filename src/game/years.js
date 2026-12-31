// ════════════════════════════════════════════════════════════════════════════
//  YEARS
//  The game is played a year at a time. You plan with the clock stopped, then
//  live through a year of weather, then stop and look at what it did before
//  spending the next year's money. This file holds the parts of that loop
//  that are not drawing: the seasonal outlook, the year's summary, and the
//  decisions that come up between years.
//
//  The decisions are adapted from the original Desert Bloom prototype's event
//  cards, rebuilt so that each choice pulls a lever the simulation actually
//  has (budget, seed, water, labour, consent, the fire watch). A choice that
//  only changed a number on screen would teach nothing about the land.
// ════════════════════════════════════════════════════════════════════════════

import { RESOURCE_KEYS } from './treatments.js';

// ── seasonal outlook ──────────────────────────────────────────────────────
// Real seasonal forecasts (PRESASS in the Sahel, Roshydromet's in Russia) are
// given as the chance that the season falls in each third of the historical
// record: below, near or above normal. They are right more often than chance
// and wrong often enough to matter, which is the judgement the player has to
// make. The outlook here leans the right way about seven years in ten.

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const TERCILES = ['below', 'near', 'above'];
export function tercileOf(ratio) { return ratio < 0.85 ? 'below' : ratio > 1.15 ? 'above' : 'near'; }

// `rain` is what the model will actually deliver next year (eco.yearRain).
export function outlook(rain, key) {
  const r = rng(hash(key));
  const truth = TERCILES.indexOf(tercileOf(rain.ratio));
  // seven in ten the forecast leans the right way; otherwise it leans to a
  // neighbouring category, never straight past the truth to the far one
  let lead = truth;
  if (r() > 0.7) lead = truth === 1 ? (r() < 0.5 ? 0 : 2) : 1;
  const pLead = 0.45 + r() * 0.17;
  const p = [0, 0, 0];
  p[lead] = pLead;
  const rest = [0, 1, 2].filter(i => i !== lead);
  // the category next to the lead and nearer the truth takes more of the rest
  const near = rest.sort((a, b) => Math.abs(a - truth) - Math.abs(b - truth));
  p[near[0]] = (1 - pLead) * 0.66;
  p[near[1]] = 1 - pLead - p[near[0]];
  const pct = p.map(v => Math.round(v * 100));
  pct[lead] += 100 - pct.reduce((a, b) => a + b, 0);
  return { lead: TERCILES[lead], probs: { below: pct[0], near: pct[1], above: pct[2] } };
}

export function outlookSentence(o) {
  const p = o.probs[o.lead];
  return o.lead === 'below' ? `Rain likely below normal (${p}% chance).`
       : o.lead === 'above' ? `Rain likely above normal (${p}% chance).`
       : `Rain most likely near normal (${p}% chance).`;
}

// ── the year in one line ─────────────────────────────────────────────────
export function verdict(sum) {
  const r = sum.rain.ratio;
  if (sum.fires >= 2 || sum.burnedHa > 2) return 'A fire year';
  if (r < 0.6) return 'The rains failed';
  if (r < 0.85) return 'A dry year';
  if (sum.cold && sum.snowPeak > 0.9) return 'A deep-snow winter';
  if (r > 1.25) return 'A wet year';
  if (sum.cold && sum.warming > 1.5) return 'A warm year';
  return 'An ordinary year';
}

export function landSentence(sum) {
  const d = (sum.end.cover - sum.start.cover) * 100;
  const t = sum.end.matureTrees - sum.start.matureTrees;
  const cover = Math.abs(d) < 0.5 ? 'Plant cover held steady'
    : d > 0 ? `Plant cover rose ${d.toFixed(1)} points` : `Plant cover fell ${(-d).toFixed(1)} points`;
  const trees = t === 0 ? '' : t > 0 ? `, and ${t} more trees reached maturity` : `, and ${-t} mature trees were lost`;
  return cover + trees + '.';
}

// ── decisions between years ───────────────────────────────────────────────
// Each has a test for whether it can arise on this site this year, a body,
// and two choices. `apply` changes the game and returns the line for the log.
// Costs use the same four resources as the treatments.

const has = (biome, id) => biome.treatments.includes(id);

export const DECISIONS = [
  {
    id: 'funder',
    when: c => c.year >= 2,
    title: 'A funder wants to see results',
    body: () => 'A programme officer from the people paying for this work is visiting. ' +
      'They can walk the site, or they can read your survey data.',
    choices: [
      {
        label: 'Walk them round the site', cost: { labour: 8 },
        sub: 'They will judge what they see against land left alone',
        apply: c => {
          const gain = Math.max(0, c.eco.stats.cover - c.shadow.stats.cover);
          const pay = Math.round(Math.min(420, 70 + gain * 900));
          c.state.funds += pay;
          return gain > 0.05
            ? `The funder saw the difference from the untreated land and added <b>${pay}</b> to the budget.`
            : `There was not much to see yet. The funder added <b>${pay}</b>.`;
        },
      },
      {
        label: 'Send them your survey data', cost: {},
        sub: 'Pays well if your sampling is solid',
        apply: c => {
          const est = c.survey.currentEstimate(c.year);
          const solid = est.n >= 6 && c.survey.credibility >= 0.55;
          const pay = solid ? 240 : 40;
          c.state.funds += pay;
          return solid
            ? `Your ${est.n} quadrats convinced them. <b>${pay}</b> added to the budget.`
            : `They wanted more evidence than ${est.n} quadrat${est.n === 1 ? '' : 's'}. Only <b>${pay}</b> this time. Read more quadrats (<kbd>Shift+Q</kbd>) next year.`;
        },
      },
    ],
  },
  {
    id: 'seedgroup',
    when: c => (has(c.biome, 'seed') || has(c.biome, 'plant') || has(c.biome, 'propagule')) && c.state.seed < 60,
    title: 'Local seed for sale',
    body: () => 'A local group has been collecting seed from the plants that still grow nearby. ' +
      'Seed from local plants is adapted to this soil and weather.',
    choices: [
      { label: 'Buy their seed', cost: { funds: 80 }, sub: '+24 seed',
        apply: c => { c.state.seed += 24; return 'Bought <b>24</b> seed from the local collectors.'; } },
      { label: 'Not this year', cost: {}, sub: 'Keep the budget',
        apply: () => 'Declined the local seed.' },
    ],
  },
  {
    id: 'volunteers',
    when: c => c.eco.stats.consent > 0.55 && c.year >= 1,
    title: 'Volunteers offer a day of work',
    body: () => 'A school and a few families from nearby want to help. Hosting them costs ' +
      'tools and food, and people who have worked on a place tend to look after it.',
    choices: [
      { label: 'Host a work day', cost: { funds: 40 }, sub: '+24 labour, more local support',
        apply: c => {
          c.state.labour += 24;
          c.eco.grazing.consent = Math.min(1, c.eco.grazing.consent + 0.04);
          return 'Volunteers came out. <b>+24</b> labour, and local support rose.';
        } },
      { label: 'Not this year', cost: {}, sub: 'Nothing changes',
        apply: () => 'Thanked the volunteers and declined.' },
    ],
  },
  {
    id: 'dryprep',
    when: c => c.outlook?.lead === 'below' && !c.eco.cold && c.state.water < 80,
    title: 'The outlook is dry',
    body: c => `${outlookSentence(c.outlook)} Water can be bought and stored now, before ` +
      'everyone else needs it. A forecast is a chance, not a promise.',
    choices: [
      { label: 'Buy water in now', cost: { funds: 100 }, sub: '+30 water',
        apply: c => { c.state.water += 30; return 'Stored <b>30</b> water ahead of a dry year.'; } },
      { label: 'Wait and see', cost: {}, sub: 'Keep the budget',
        apply: () => 'Waited on the forecast.' },
    ],
  },
  {
    id: 'firewatch',
    when: c => c.eco.stats.fuel > 0.18 || has(c.biome, 'firebreak') || has(c.biome, 'burn'),
    title: 'Fire season is coming',
    body: c => (c.outlook?.lead === 'below' ? 'The outlook is dry, and dry ' : 'Dry ') +
      'grass carries fire. A paid fire watch patrols in the driest weeks and puts out ' +
      'most starts before they spread.',
    choices: [
      { label: 'Pay for a fire watch', cost: { funds: 90, labour: 6 }, sub: 'Far fewer fires this year',
        apply: c => { c.eco.fire.watch = 1; return 'A fire watch will patrol the site this year.'; } },
      { label: 'Accept the risk', cost: {}, sub: 'Keep the budget',
        apply: () => 'No fire watch this year.' },
    ],
  },
  {
    id: 'corridor',
    when: c => (c.biome.livestock ?? 1) > 0 && (c.eco.stats.fencedShare ?? 0) > 0.02,
    title: 'Herders ask for a way through',
    body: () => 'Your fences cross the path the herds take to water in the dry months. ' +
      'The herders ask for a fenced corridor along the edge.',
    choices: [
      { label: 'Build a corridor', cost: { funds: 30, labour: 6 }, sub: 'Local support rises',
        apply: c => {
          c.eco.grazing.consent = Math.min(1, c.eco.grazing.consent + 0.09);
          return 'Built a corridor to the water. Local support rose.';
        } },
      { label: 'Keep the fences as they are', cost: {}, sub: 'Local support falls',
        apply: c => {
          c.eco.grazing.consent = Math.max(0, c.eco.grazing.consent - 0.07);
          return 'Kept the fences closed. The herders are unhappy.';
        } },
    ],
  },
];

export function affordable(cost, state) {
  return RESOURCE_KEYS.every(k => (state[k] ?? 0) >= (cost[k] || 0));
}

// At most one decision a year, about two years in three, never the same one
// twice running.
export function pickDecision(ctx, lastId, key) {
  const r = rng(hash(key));
  if (r() > 0.68) return null;
  const pool = DECISIONS.filter(d => d.id !== lastId && safe(() => d.when(ctx)));
  if (!pool.length) return null;
  return pool[Math.floor(r() * pool.length)];
}

function safe(fn) { try { return !!fn(); } catch { return false; } }
