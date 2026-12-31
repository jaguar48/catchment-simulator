// Level select, progression and the end-of-run report.

import {openEarth} from './earth.js';
import { paintAll, repaintOnResize } from './scenes.js';
import { SOILS, SITE_CARD } from '../config/soils.js';
import { resolveSite } from '../config/resolveSite.js';
import { SCENARIOS, SCENARIO_ORDER } from '../sim/climate.js';
import { mountRecord } from './recordPage.js';

const CLIMATE_KEY = 'catchment.climate.v1';
function storedScenario() {
  try { const v = localStorage.getItem(CLIMATE_KEY); return SCENARIOS[v] ? v : 'today'; } catch { return 'today'; }
}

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

const VIEW_KEY = 'catchment.view.v1';
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SORTS = {
  suggested: { label: 'Suggested order', fn: (a, b) => a.rank - b.rank },
  name: { label: 'Name', fn: (a, b) => a.title.localeCompare(b.title) },
  wet: { label: 'Wettest first', fn: (a, b) => b.rain - a.rain },
  dry: { label: 'Driest first', fn: (a, b) => a.rain - b.rain },
  warming: { label: 'Fastest warming', fn: (a, b) => (b.warming ?? -1) - (a.warming ?? -1) },
  north: { label: 'North to south', fn: (a, b) => b.lat - a.lat },
};

// The landing page: a short introduction, then every site as a card that can
// be filtered by region, sorted, and searched.
export function mountMenu(BIOMES, order, russiaOrder = []) {
  document.body.classList.add('menu-mode');
  const done = PROGRESS.all();
  const root = document.getElementById('intro');
  const ru = new Set(russiaOrder);
  let scen = storedScenario();
  const view = (() => { try { return JSON.parse(localStorage.getItem(VIEW_KEY)) || {}; } catch { return {}; } })();
  let region = ['all', 'africa', 'russia'].includes(view.region) ? view.region : 'all';
  let sort = SORTS[view.sort] ? view.sort : 'suggested';
  let query = '';

  // one record per site, everything the cards and the sorting need
  const sites = [...order, ...russiaOrder].filter(id => BIOMES[id]).map((id, rank) => {
    const b = BIOMES[id];
    let site = null; try { site = resolveSite(b.site); } catch { /* pinned sites */ }
    const a = site ? aridity(site) : null;
    const r = done[id];
    return {
      id, rank, b, site,
      title: b.name,
      place: site?.name || b.subtitle || '',
      ru: SITE_CARD[id]?.ru || '',
      region: ru.has(id) ? 'russia' : 'africa',
      rain: a?.annual ?? 0,
      climate: a ? a.band.name[0].toUpperCase() + a.band.name.slice(1) : '',
      warming: site?.warming?.perDecade ?? null,
      lat: site?.lat ?? 0,
      soil: SOILS[id]?.name || '',
      line: b.blurb || b.climate?.headline || '',
      best: r ? (r.met === r.of ? 'Restored' : `Best: ${r.met} of ${r.of} objectives`) : '',
    };
  });
  const count = reg => sites.filter(s => reg === 'all' || s.region === reg).length;
  let options='&wide';
  const href = s => `?level=${s.id}${options}${s.region === 'russia' ? `&climate=${scen}` : ''}`;

  const card = s => `
    <li class="site-card" data-id="${s.id}">
      <a class="card-link" href="${href(s)}">
        <div class="card-art"><canvas data-scene="${s.id}" aria-hidden="true"></canvas>
          ${s.best ? `<span class="card-best${s.best === 'Restored' ? ' won' : ''}">${s.best}</span>` : ''}</div>
        <div class="card-body">
          <p class="card-place">${esc(s.place)}${s.ru ? ` <span lang="ru">${esc(s.ru)}</span>` : ''}</p>
          <h3>${esc(s.title)}</h3>
          <p class="card-line">${esc(s.line)}</p>
          <dl class="card-facts">
            <div><dt>Rain a year</dt><dd>${s.rain.toLocaleString('en')} mm</dd></div>
            ${s.warming != null ? `<div><dt>Warming a decade</dt><dd>+${s.warming.toFixed(2)} °C</dd></div>`
                                : `<div><dt>Climate</dt><dd>${esc(s.climate)}</dd></div>`}
            ${s.soil ? `<div><dt>Soil</dt><dd>${esc(s.soil)}</dd></div>` : ''}
          </dl>
        </div>
      </a>
    </li>`;

  root.innerHTML = `
    <div class="lp">
      <header class="lp-bar">
        <div class="lp-bar-in">
          <a class="lp-logo" href="./"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17c3-1 5-4 9-4s6 3 9 4"/><path d="M3 21c3-1 5-3 9-3s6 2 9 3"/><path d="M12 13V4m0 3c-1.6-1.6-3.3-2-5-1.6M12 7c1.6-1.6 3.3-2 5-1.6"/></svg>Catchment</a>
          <button class="lp-menu" type="button" aria-expanded="false" aria-controls="lpNav"><span></span><span></span><span class="sr">Menu</span></button>
          <nav class="lp-nav" id="lpNav" aria-label="Main">
            <a href="#sites" data-go="all">All sites</a>
            <a href="#sites" data-go="africa">West Africa</a>
            <a href="#sites" data-go="russia">Russia</a>
            <a href="#how">How it works</a>
            <a href="#yourRecord">Your record</a>
            <button class="btn btn-quiet" type="button" id="playAnywhere">Explore Earth</button>
            <button class="btn btn-quiet" type="button" id="lpAccount" hidden>Sign in</button>
          </nav>
        </div>
      </header>

      <main>
        <section class="lp-hero">
          <div class="lp-hero-text">
            <h1>Catchment</h1>
            <p class="lp-lede">Explore Earth, restore damaged habitats and see how land changes over 30 years.</p>
            <p>Choose a country on the globe or follow one of ${sites.length} guided campaigns. Compare your restoration choices with a landscape left alone.</p>
            <div class="lp-hero-cta">
              <button id="earthStart" class="btn btn-main">Explore Earth ↗</button>
              <a class="btn btn-line" href="#sites">Guided campaigns</a>
            </div>
          </div>
          <figure class="lp-hero-art">
            <canvas data-scene="sochi" data-detail="1.6" aria-hidden="true"></canvas>
            <figcaption>The Black Sea coast at Sochi. A moth that arrived on imported box plants in 2012 has stripped its old box forests.</figcaption>
          </figure>
        </section>

        <section class="lp-sites" id="sites" aria-labelledby="sitesH">
          <div class="lp-sites-head">
            <h2 id="sitesH">Sites</h2>
            <p class="lp-count" id="lpCount" aria-live="polite"></p>
          </div>
          <div class="landOptions">
            <label>Restoration area <select id="extentMode"><option value="wide">Landscape · 16× area</option><option value="">Field · original area</option></select></label>
            <label>Terrain <select id="terrainMode"><option value="">Copernicus elevation</option><option value="generated">Generated teaching terrain</option></select></label>
            <label><input type="checkbox" id="lightMode"> Lighter graphics</label>
          </div>
          <div class="lp-tools">
            <div class="seg" role="group" aria-label="Region">
              ${[['all', 'All'], ['africa', 'West Africa'], ['russia', 'Russia']].map(([k, l]) =>
                `<button type="button" data-region="${k}" aria-pressed="${k === region}">${l} <span>${count(k)}</span></button>`).join('')}
            </div>
            <label class="lp-sort"><span>Sort by</span>
              <select id="lpSort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${v.label}</option>`).join('')}</select>
            </label>
            <label class="lp-search"><span class="sr">Search sites</span>
              <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg>
              <input type="search" id="lpSearch" placeholder="Search by name or place" autocomplete="off">
            </label>
          </div>
          <div class="lp-clim" id="lpClim">
            <span id="climK">Russian sites play in the climate of</span>
            <div class="seg seg-sm" role="group" aria-labelledby="climK">
              ${SCENARIO_ORDER.map(id => `<button type="button" data-scen="${id}" aria-pressed="${id === scen}">${SCENARIOS[id].label}</button>`).join('')}
            </div>
            <p id="climNote">${esc(SCENARIOS[scen].note)}</p>
          </div>
          <ul class="lp-grid" id="lpGrid">${sites.map(card).join('')}</ul>
          <div class="lp-empty" id="lpEmpty" hidden>
            <p>No sites match <b id="lpEmptyQ"></b>.</p>
            <button type="button" class="btn btn-line" id="lpClear">Clear the search</button>
          </div>
        </section>

        <section class="lp-rec" id="yourRecord" aria-labelledby="yourRecordH"></section>

        <section class="lp-how" id="how" aria-labelledby="howH">
          <h2 id="howH">How it works</h2>
          <div class="lp-how-grid">
            <div>
              <h3>Weather and climate</h3>
              <p>Explore Earth uses monthly NASA POWER averages from 2001 to 2025 with simulated yearly variation. The guided campaigns have their own weather records and the Russian sites offer three climate scenarios.</p>
            </div>
            <div>
              <h3>Land and species</h3>
              <p>Terrain affects how rain flows downhill. In Explore Earth, six teaching scenarios supply the plants, animals and land use. Treat them as examples when studying the local climate and elevation.</p>
            </div>
            <div>
              <h3>A plot left alone</h3>
              <p>Alongside your site the game runs an identical copy where nobody does anything. The result is the difference between the two, so a wet decade can't take the credit for your work.</p>
            </div>
          </div>
        </section>
      </main>

      <footer class="lp-foot">
        <p>Explore Earth uses Natural Earth, NASA POWER and AWS Terrain Tiles. Guided campaigns use CHIRPS and station normals. Infiltration: Green–Ampt. Species: GBIF. Warming trends: Roshydromet, plus a published glacier study for Elbrus. Each source is listed in the game files.</p>
      </footer>
    </div>`;

  const $ = sel => root.querySelector(sel);
  mountRecord(root, Object.fromEntries(sites.map(x => [x.id, SITE_CARD[x.id]?.short || x.title])), sites.length);
  const grid = $('#lpGrid');
  const cardEls = new Map([...grid.children].map(li => [li.dataset.id, li]));

  const apply = () => {
    const q = query.trim().toLowerCase();
    const shown = sites
      .filter(s => region === 'all' || s.region === region)
      .filter(s => !q || [s.title, s.place, s.ru, s.soil, SITE_CARD[s.id]?.short].join(' ').toLowerCase().includes(q))
      .sort(SORTS[sort].fn);
    const keep = new Set(shown.map(s => s.id));
    for (const [id, li] of cardEls) li.hidden = !keep.has(id);
    for (const s of shown) grid.appendChild(cardEls.get(s.id));        // reorder in place
    $('#lpCount').textContent = `${shown.length} of ${sites.length} sites`;
    $('#lpEmpty').hidden = shown.length > 0;
    $('#lpEmptyQ').textContent = `“${query.trim()}”`;
    $('#lpClim').hidden = region === 'africa' || !shown.some(s => s.region === 'russia');
    root.querySelectorAll('[data-region]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.region === region)));
    try { localStorage.setItem(VIEW_KEY, JSON.stringify({ region, sort })); } catch { /* private mode */ }
    paintAll(grid, BIOMES);
  };

  root.querySelectorAll('[data-region]').forEach(b => b.addEventListener('click', () => { region = b.dataset.region; apply(); }));
  $('#lpSort').addEventListener('change', e => { sort = e.target.value; apply(); });
  $('#lpSearch').addEventListener('input', e => { query = e.target.value; apply(); });
  $('#lpClear').addEventListener('click', () => { query = ''; $('#lpSearch').value = ''; apply(); $('#lpSearch').focus(); });
  root.querySelectorAll('[data-scen]').forEach(b => b.addEventListener('click', () => {
    scen = b.dataset.scen;
    try { localStorage.setItem(CLIMATE_KEY, scen); } catch { /* private mode */ }
    root.querySelectorAll('[data-scen]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('#climNote').textContent = SCENARIOS[scen].note;
    for (const s of sites) if (s.region === 'russia') cardEls.get(s.id).querySelector('a').href = href(s);
  }));

  $('#extentMode').onchange=$('#terrainMode').onchange=$('#lightMode').onchange=()=>{
    options=($('#extentMode').value?'&wide':'')+($('#terrainMode').value?'&generated':'')+($('#lightMode').checked?'&light':'');
    for(const s of sites)cardEls.get(s.id).querySelector('a').href=href(s);
  };
  // navigation: region links filter the grid; the menu folds away on phones
  const menuBtn = $('.lp-menu'), nav = $('#lpNav');
  const closeMenu = () => { menuBtn.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); };
  menuBtn.addEventListener('click', () => {
    const open = menuBtn.getAttribute('aria-expanded') !== 'true';
    menuBtn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open);
  });
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    if (a.dataset.go) { region = a.dataset.go; apply(); }
    closeMenu();
  }));
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  // smooth in-page jumps inside the scrolling overlay
  root.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const t = root.querySelector(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }));
  $('#playAnywhere').addEventListener('click', () => { closeMenu(); openEarth(); });
  root.addEventListener('scroll', () => root.querySelector('.lp-bar').classList.toggle('scrolled', root.scrollTop > 8), { passive: true });

  apply();
  $('#earthStart').onclick=()=>openEarth();
  const earth=new URLSearchParams(location.search).get('earth');
  if(earth)openEarth(earth==='1'?'NGA-0':earth);
  paintAll(root, BIOMES);
  repaintOnResize(root, BIOMES);
}

export function showResults(biome, met, delta, stats, shadowStats, climate = null) {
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
        <div><span>${biome.referenceFrom==null?'Untreated site':'No further work from year '+biome.referenceFrom}</span><span class="mono">${(shadowStats.cover * 100).toFixed(1)}%</span></div>
        <div class="big"><span>Modelled cover gap</span>
          <span class="mono" style="color:${Math.abs(delta) < 0.05 ? 'var(--ink)' : delta > 0 ? 'var(--living)' : 'var(--rust)'}">
          ${Math.abs(delta) < 0.05 ? '0.0' : (delta > 0 ? '+' : '−') + Math.abs(delta).toFixed(1)} pts</span></div>
        <div><span>Ecosystem state</span><span class="mono">${stats.state}</span></div>
        <div><span>Soil loss, final year</span><span class="mono">${stats.loss.toFixed(1)} t/ha</span></div>
        <div><span>Consent</span><span class="mono">${Math.round(stats.consent * 100)}%</span></div>
        ${climate ? `<div><span>Climate, ${climate.from}–${climate.to}</span><span class="mono">+${climate.warmed.toFixed(1)} °C over the run</span></div>
        ${stats.permafrostT !== undefined ? `<div><span>Ground temperature</span><span class="mono">${stats.permafrostT.toFixed(1)} °C · untreated ${(shadowStats.permafrostT ?? 0).toFixed(1)} °C</span></div>` : ''}
        ${stats.hostTrees !== undefined ? `<div><span>Host trees alive</span><span class="mono">${stats.hostTrees} · untreated ${shadowStats.hostTrees ?? 0}</span></div>` : ''}` : ''}
      </div>
      ${climate ? `<p class="res-climate">You played ${biome.name} in the climate of <b>${climate.scenario.label}</b>. Try it in another decade and compare what the same land does.</p>` : ''}
      <div class="acts">
        <button id="again">Run it again</button>
        <button id="menu2" class="ghost">Level select</button>
      </div>
    </div>`;
  el.classList.remove('hidden');
  document.getElementById('again').addEventListener('click', () => location.reload());
  document.getElementById('menu2').addEventListener('click', () => { location.search = ''; });
}
