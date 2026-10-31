// Level select, progression and the end-of-run report.

import { openWorldMap } from './worldMap.js';
import { resolveSite } from '../config/resolveSite.js';

const KEY = 'catchment.progress.v1';

// ── aridity, for the palette and the class label ────────────────────────────
// The interface colours each site by its UNEP aridity class, computed from its
// own rainfall and PET. Colour therefore reports something true rather than
// decorating: two arid sites look alike because they are alike.
const BANDS = [
  { max: 0.05, name: 'hyper-arid',   token: 'var(--hyperarid)' },
  { max: 0.20, name: 'arid',         token: 'var(--arid)' },
  { max: 0.50, name: 'semi-arid',    token: 'var(--semiarid)' },
  { max: 0.65, name: 'dry subhumid', token: 'var(--subhumid)' },
  { max: Infinity, name: 'humid',    token: 'var(--humid)' },
];

function aridity(site) {
  const p = site.monthlyRain.reduce((a, b) => a + b, 0);
  const pet = site.monthlyPET.reduce((a, b) => a + b, 0);
  const ai = pet > 0 ? p / pet : 1;
  return { ai, annual: Math.round(p), band: BANDS.find(b => ai < b.max) };
}

// Twelve real monthly normals as bars. This is the signature element: the
// shape of a year. A single sharp Sahelian spike and a broad Delta plateau are
// different silhouettes before a word is read.
function rainShape(site) {
  const r = site.monthlyRain;
  const peak = Math.max(...r, 1);
  return r.map((mm, i) => {
    const h = Math.max(1, Math.round((mm / peak) * 34));
    const label = `${['J','F','M','A','M','J','J','A','S','O','N','D'][i]} ${Math.round(mm)} mm`;
    return `<i style="height:${h}px" title="${label}"></i>`;
  }).join('');
}

export const PROGRESS = {
  all() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  },
  record(id, result) {
    const all = this.all();
    const prev = all[id];
    if (!prev || result.met > prev.met || (result.met === prev.met && result.delta > prev.delta))
      all[id] = result;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
  },
};

export function mountMenu(BIOMES, order) {
  document.body.classList.add('menu-mode');
  const done = PROGRESS.all();
  const root = document.getElementById('intro');

  const rows = order.map((id, k) => {
    const b = BIOMES[id];
    const r = done[id];
    let site;
    try { site = resolveSite(b.site); } catch { site = null; }
    const a = site ? aridity(site) : null;
    const band = a ? a.band.token : 'var(--arid)';

    return `<button class="level" data-id="${id}" style="--band:${band}">
      <span class="num mono">${String(k + 1).padStart(2, '0')}</span>
      <span class="lbody">
        <span class="lname">${b.name}</span>
        <span class="lsub">${site ? site.name : b.subtitle}</span>
        <span class="lblurb">${b.blurb}</span>
        <span class="lmeta">${b.yearsAllowed} yr · ${b.objectives.length} objectives${
          r ? ` · <b class="lbest">best ${r.met}/${r.of}, ${r.delta >= 0 ? '+' : ''}${r.delta.toFixed(1)} vs untreated</b>` : ''
        }</span>
      </span>
      <span class="rain">
        <span class="rain-bars">${site ? rainShape(site) : ''}</span>
        <span class="rain-cap"><b>${a ? a.annual : '—'} mm</b> · ${a ? a.band.name : ''}</span>
      </span>
    </button>`;
  }).join('');

  root.innerHTML = `
    <div class="intro-inner">
      <div class="mast">
        <div>
          <span class="eyebrow">Ecological restoration simulator</span>
          <h1>Catch<em>ment</em></h1>
        </div>
        <div class="mast-meta">
          <div><b>Green-Ampt</b> infiltration</div>
          <div><b>CHIRPS</b> rainfall record</div>
          <div><b>GBIF</b> species occurrence</div>
        </div>
      </div>

      <p class="lede">Degraded ground, real weather, and thirty years to turn it
        around. Rain either soaks in or runs off, and everything follows from
        which. <strong>Nothing here is scripted</strong> — the droughts are the
        ones that happened, and the plants only grow where the water reaches.</p>

      <div class="levels">
        ${rows}
        <button class="level anywhere" id="playAnywhere">
          <span class="num mono">◈</span>
          <span class="lbody">
            <span class="lname">Anywhere on Earth</span>
            <span class="lsub">Drop a pin — terrain, soil, rainfall and species come from that point</span>
            <span class="lblurb">Elevation from Copernicus, rainfall from CHIRPS, ground cover from
              WorldCover, species from GBIF. Traits are estimated from growth form and climate.</span>
          </span>
          <svg class="globe" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <circle cx="16" cy="16" r="13" stroke="var(--water)" stroke-width="1.1"/>
            <ellipse cx="16" cy="16" rx="5.6" ry="13" stroke="var(--water)" stroke-width="1.1"/>
            <path d="M3.4 11.6h25.2M3.4 20.4h25.2" stroke="var(--water)" stroke-width="1.1"/>
          </svg>
        </button>
      </div>

      <p class="foot">Every run is scored against a counterfactual: the same
        ground, the same weather, left alone. Beating it is the only result that counts.</p>
    </div>
  `;

  root.querySelectorAll('.level').forEach(b =>
    b.addEventListener('click', () => {
      if (b.id === 'playAnywhere') { openWorldMap(); return; }
      location.search = '?level=' + b.dataset.id;
    }));
}

export function showResults(biome, met, delta, stats, shadowStats) {
  const el = document.getElementById('results');
  const verdict = met.length === biome.objectives.length
    ? 'Restoration achieved'
    : met.length >= biome.objectives.length / 2 ? 'Partial recovery' : 'The land was lost';
  el.innerHTML = `
    <div class="card">
      <span class="eyebrow">${biome.yearsAllowed} years elapsed</span>
      <h2>${verdict}</h2>
      <div class="objgrid">
        ${biome.objectives.map(o => `<div class="${met.includes(o) ? 'hit' : 'miss'}">
          <span class="dot"></span>${o.label}</div>`).join('')}
      </div>
      <div class="cf">
        <div><span>Final cover</span><span class="mono">${(stats.cover * 100).toFixed(1)}%</span></div>
        <div><span>Untreated counterfactual</span><span class="mono">${(shadowStats.cover * 100).toFixed(1)}%</span></div>
        <div class="big"><span>Difference you caused</span>
          <span class="mono" style="color:${delta >= 0 ? 'var(--living)' : 'var(--rust)'}">
          ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pts</span></div>
        <div><span>Ecosystem state</span><span class="mono">${stats.state}</span></div>
        <div><span>Soil loss, final year</span><span class="mono">${stats.loss.toFixed(1)} t/ha</span></div>
        <div><span>Consent</span><span class="mono">${Math.round(stats.consent * 100)}%</span></div>
      </div>
      <div class="acts">
        <button id="again">Run it again</button>
        <button id="menu2" class="ghost">Level select</button>
      </div>
    </div>`;
  el.classList.remove('hidden');
  document.getElementById('again').addEventListener('click', () => location.reload());
  document.getElementById('menu2').addEventListener('click', () => { location.search = ''; });
}
