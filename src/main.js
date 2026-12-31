import {livingScene} from './world/fauna.js';
import {Nature} from './world/nature.js';
import {aerialDensity,cloudOpacity} from './core/visibility.js';
import * as THREE from 'three';
import './style.css';
import './field.css';
import {atlasData,atlasBiome} from './config/atlas.js';
import {landscape} from './config/land.js';
import {mountInvestigation} from './ui/investigation.js';

import { BIOMES, LEVEL_ORDER, RUSSIA_ORDER } from './config/biomes.js';
import { SCENARIOS } from './sim/climate.js';
import { SPECIES_SETS } from './config/species.js';
import { Fields } from './sim/fields.js';
import { Ecology, SEC_PER_YEAR } from './sim/ecology.js';
import { createRenderer, SkyRig } from './world/scene.js';
import { TerrainMesh } from './world/terrainMesh.js';
import { WaterSheet } from './world/water.js';
import { Vegetation, setWindTime } from './world/vegetation.js';
import { SHOW_FIGURES, NullFigures, NullPeople } from './world/figuresDisabled.js';
import { scatterProps, createDust, buildLandmarks, ridgeTurbines, logLandings } from './world/props.js';
import { traceRidge, cutHaulRoad, findRidgeStart } from './sim/roads.js';
import { FireVisual, SurveyMarks } from './world/effects.js';
import { buildHorizon } from './world/horizon.js';
import { People } from './world/people.js';
import { PostFX } from './world/postfx.js';
import { CameraRig } from './core/cameraRig.js';
import { PerimeterTool } from './game/perimeter.js';
import { TREATMENTS, polygonArea, applyTreatment, zoneStats, prognosis,
         RESOURCES, RESOURCE_KEYS, scaleCost, canAfford, shortfall } from './game/treatments.js';
import { SurveyProgramme } from './game/survey.js';
import { Counterfactual } from './sim/counterfactual.js';
import { HUD } from './ui/hud.js';
import { SITES } from './config/sites.js';
import { resolveSite, fetchSite } from './config/resolveSite.js';
import { composeBiome } from './config/composeBiome.js';
import { mountMenu, showResults, PROGRESS } from './ui/menu.js';
import { Analysis, OVERLAYS } from './ui/analysis.js';
import { Tutorial } from './ui/tutorial.js';
import { Demo } from './game/demo.js';
import { saveGame, loadGame, hasSave } from './game/persistence.js';
import { outlook, pickDecision, verdict, landSentence } from './game/years.js';
import { YearReport } from './ui/yearReport.js';
import { Notebook } from './ui/notes.js';
import { Sound } from './audio/soundscape.js';
import { Record, XP, rankOf } from './game/record.js';
import { Account, newerSave } from './net/account.js';
import { icon } from './ui/icons.js';

// How long a game year takes to watch at 1×, in real seconds. The simulation
// keeps its own clock (SEC_PER_YEAR); this only sets how fast it is shown, so
// a month lasts about five seconds and the seasons can be followed.
const YEAR_SECONDS = 60;

const params = new URLSearchParams(location.search);
import {wideCampaign,wideAtlas} from './config/extent.js';
const wide=params.has('wide');
const levelId = params.get('level');
// 1980s / today / 2050, for the sites that carry a warming trend
const scenarioId = SCENARIOS[params.get('climate')] ? params.get('climate') : 'today';

const pinLat = parseFloat(params.get('lat'));
const pinLon = parseFloat(params.get('lon'));

if(params.has('country')){
  atlasData().then(async rows=>{
    const country=rows.find(x=>x.id===params.get('country'));
    if(!country)throw Error('Unknown country');
    const b=atlasBiome(country,Number(params.get('plot')||0));
    boot(wide?wideAtlas(b,await atlasData('regions/'+b.atlasId)):b);
  }).catch(err=>{console.error(err);location.replace('./?earth=1');});
}else if (Number.isFinite(pinLat) && Number.isFinite(pinLon)) {
  // A dropped pin: fetch its real (or synthetic) descriptor, wrap the matching
  // archetype's physics around it, and boot exactly like an authored level.
  bootFromPin(pinLat, pinLon);
} else if (!levelId || !BIOMES[levelId]) {
  mountMenu(BIOMES, LEVEL_ORDER, RUSSIA_ORDER);
} else {
  const base={...BIOMES[levelId],scenario:scenarioId};
  if(!params.has('generated')){
    fetch('./land/'+levelId+'.json').then(r=>r.json()).then(data=>landscape(base,data))
      .then(b=>boot(wide?wideCampaign(b):b),()=>{location.search=location.search+'&generated';});
  }else boot(wide?wideCampaign(base):base);
}

async function bootFromPin(lat, lon) {
  try {
    const descriptor = await fetchSite(lat, lon);
    boot(composeBiome(descriptor));
  } catch (e) {
    // A bad pin should never white-screen the game; fall back to the menu with
    // a readable reason rather than dying on a fetch error or a sea tile.
    console.error('[bootFromPin]', e);
    document.body.insertAdjacentHTML('afterbegin',
      `<div style="position:fixed;top:0;left:0;right:0;padding:10px;background:#511;` +
      `color:#fff;font:14px system-ui;z-index:9999">Could not load that point ` +
      `(${lat.toFixed(2)}, ${lon.toFixed(2)}): ${e.message}. Showing the menu.</div>`);
    mountMenu(BIOMES, LEVEL_ORDER, RUSSIA_ORDER);
  }
}

function boot(biome) {
  // Site-specific wording for shared tools: a "fence" on a Kuban field is a
  // strip taken out of the plough, and an agreement in Kola is with a smelter.
  // One level runs per page load, so the shared table can simply take it.
  for (const [id, text] of Object.entries(biome.toolText || {}))
    if (TREATMENTS[id]) Object.assign(TREATMENTS[id], text);
  // On the smelter site the salt field carries metal contamination
  if (biome.saltLabel) {
    const o = OVERLAYS.find(x => x.id === 7);
    if (o) { o.name = biome.saltLabel; o.note = 'Nickel and copper in the soil, from the smelter'; }
  }
  // A pin whose descriptor carried real local species uses those; everything
  // else falls back to the archetype's authored set.
  const species = biome.localSpecies || SPECIES_SETS[biome.speciesSet];
  // Resolve the place once here. biome.site is a string today ('tahoua'…) but
  // may be a descriptor object when the player drops a pin, or a fetched one
  // later — resolveSite handles all three and hands back one uniform object.
  const site = resolveSite(biome.site);
  const areaFactor=biome.extent||1;
  const state = {
    t: 0, year: 0, funds: biome.startFunds*areaFactor,
    water: 60*areaFactor, seed: 45*areaFactor, labour: 70*areaFactor, speed: 1, running: false,
    paused: false, finished: false, showShadow: false,
    // The year loop. 'plan': clock stopped before the first year. 'season': a
    // year is being lived (held = paused by the player without the menu).
    // 'review': the year is over and its report is up, clock stopped.
    phase: 'plan', held: false, keepGoing: false, lastDecision: null,
    // Report a treatment gap only after the first intervention.
    applied: 0,
  };

  const siteKey=biome.runId||biome.atlasId||biome.id;
  const fields = new Fields(biome, 192);
  const shadow = new Counterfactual(biome, species, fields);
  const eco = new Ecology(fields, biome, species, site);
  // One instant of simulation so the readouts describe the land from the
  // first frame, while the clock is still stopped for planning.
  eco.step(1e-3, 0);
  shadow.eco.step(1e-3,0);

  // Permanent ice on a glacier site sits above a line that climbs ~150 m per
  // degree of warming, mapped from real elevation onto the model terrain.
  let hMin = Infinity, hMax = -Infinity;
  for (let i = 0; i < fields.h.length; i++) { hMin = Math.min(hMin, fields.h[i]); hMax = Math.max(hMax, fields.h[i]); }
  function glacierLine() {
    const g = biome.glacier;
    if (!g) return null;
    const span = hMax - hMin, real = (g.siteRange[1] - g.siteRange[0]) || 600;
    const warming = eco.climate.offset(state.t / SEC_PER_YEAR);
    return hMax - g.top * span + g.perDegree * warming * (span / real);
  }
  // What the eye sees of the season eases towards what the simulation says,
  // over a few seconds, instead of flipping: a game year is only 30 s at 1x,
  // so a hard switch made snow and leaves blink on and off every season.
  const seasonVis = { snow: 0, bare: 0, dry: 0, ice: 0, ready: false };
  function seasonTarget() {
    const c = eco.cold;
    return {
      // How white the ground is drawn follows the depth, not just whether
      // there is snow: ten centimetres on open steppe lies in drifts with
      // ground between (the Black Lands are named for it), forty is a blanket.
      // Ten centimetres or so lies in drifts; by twenty it is a blanket.
      snow: c ? Math.min(eco.climate.snowCover, Math.pow(Math.min(1, Math.max(0, ((eco.climate.snowDepth || 0) - 0.03) / 0.17)), 0.75)) : 0,
      // standing water freezes over once the air stays below freezing
      ice: c && eco.airT < -1 ? 1 : 0,
      bare: c && (eco.airT < 4 || eco.climate.swe > 5) ? 1 : 0,
      dry: eco.isDry ? 1 : 0,
    };
  }
  function easeSeason(dt) {
    const t = seasonTarget();
    const k = seasonVis.ready ? 1 - Math.exp(-dt / 2.4) : 1;
    for (const key of ['snow', 'bare', 'dry', 'ice']) seasonVis[key] += (t[key] - seasonVis[key]) * k;
    seasonVis.ready = true;
  }
  function winterState() {
    if (!seasonVis.ready) easeSeason(0);
    return {
      snowCover: seasonVis.snow,
      glacierLine: glacierLine(),
      month: eco.month ?? 6,
      bare: seasonVis.bare,
    };
  }

  const renderer = createRenderer(document.getElementById('scene'));
  const scene = new THREE.Scene();
  const skyRig = new SkyRig(scene, renderer, biome);
  const rig = new CameraRig(renderer, fields);
  const terrain = new TerrainMesh(scene, fields, biome, eco.plants, 240);
  terrain.setWinter(winterState());
  terrain.paint();
  const water = new WaterSheet(scene, fields, biome.terrain.sea?.level ?? null, biome.waterColor);
  const veg = new Vegetation(scene, fields, eco.plants);
  const detail = ['sahel','delta','rainforest'].includes(biome.id)
    ? new Nature(scene,fields,eco.plants,params.has('light')) : null;
  veg.detail=detail;
  const props = scatterProps(scene, fields, biome);
  const station=props.station.position;
  rig.views[2]={name:'Field station',p:[station.x+16,9,station.z+24],t:[station.x,0,station.z]};
  const landmarks = buildLandmarks(scene, fields, biome);
  rig.station=station;
  const figures = livingScene(scene,fields,eco,rig,station);
  const settlements = [...(props.settlements || []), ...(landmarks.userData.settlements || [])];

  if(detail)detail.exclusions=[props.station.position,...settlements];
  // A logged block is defined by the road that opened it: it follows the crest,
  // because a ridgeline is the only line through dissected terrain that never
  // crosses a watercourse.
  let turbines = null;
  if (biome.ridgeRoad) {
    const start = findRidgeStart(fields);
    const ridge = traceRidge(fields, start.x, start.z, 110);
    shadow.fields.randomState=fields.randomState;
    cutHaulRoad(shadow.fields,shadow.eco.plants,ridge,biome.ridgeRoad.halfWidth??4.5);
    shadow.eco.hydro.reorder();
    cutHaulRoad(fields, eco.plants, ridge, biome.ridgeRoad.halfWidth ?? 4.5);
    eco.hydro.reorder();
    terrain.refreshGeometry();
    terrain.paint();
    if (biome.ridgeRoad.turbines)
      turbines = ridgeTurbines(scene, fields, ridge, biome.ridgeRoad.turbines);
    if (biome.ridgeRoad.landings) logLandings(scene, fields, ridge, biome.ridgeRoad.landings);
  }
  const dust = createDust(scene, fields);
  const horizon = buildHorizon(scene, fields, biome, terrain);
  const initialSeason=winterState();
  horizon.setSnow(initialSeason.snowCover,initialSeason.glacierLine);
  horizon.setMonth(initialSeason.month);
  const people = SHOW_FIGURES ? new People(scene, fields, eco, biome) : new NullPeople();

  // Real models if any are installed, procedural geometry if not. Nothing
  // blocks on this: the game is already running by the time they arrive.
  veg.loadModels(scene, renderer, species, names => {
    if (names.length) hud.log(`Loaded ${names.length} tree models: ${names.join(', ')}.`, 'good');
  });
  const fireVis = new FireVisual(scene, fields, eco.fire);
  const marks = new SurveyMarks(scene);
  const survey = new SurveyProgramme(fields, eco.plants, eco);

  const analysis = new Analysis();
  let tutorial = null;
  let demo = null;
  const speciesById = Object.fromEntries(species.map(s => [s.id, s]));
  let chosenSpecies = null;

  const baseDensity=scene.fog.density;
  horizon.clouds.mesh.position.y=Math.max(horizon.clouds.mesh.position.y,
    fields.h.reduce((a,b)=>Math.max(a,b),-Infinity)+fields.SIZE*.65);
  const postfx = new PostFX(renderer, scene, rig.camera, fields.SIZE);
  // handle for automated checks and the browser console
  window.__catchment = { shadow, horizon, detail, eco, veg, terrain, rig, state, fields, winterState, skyRig, postfx, renderer, scene };

  // Where the sun stands, from the site's latitude and the date: the game's
  // light is an early afternoon, about two hours past noon, drifting slowly.
  // Kolyma in January gets the sun a hair below the horizon all day; the Sahel
  // in June gets it high overhead (held to 62° so shadows still read).
  const sunAt = (yearPhase, drift = 0) => {
    const lat = THREE.MathUtils.degToRad(site.lat ?? 45);
    const doy = yearPhase * 365;
    const decl = THREE.MathUtils.degToRad(-23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365));
    const hour = THREE.MathUtils.degToRad(30 + drift * 14);        // 2 pm, give or take an hour
    const sinE = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hour);
    return Math.min(62, Math.max(-6, THREE.MathUtils.radToDeg(Math.asin(sinE))));
  };
  skyRig.setSun(sunAt(0), 120);
  skyRig.updateEnvironment();

  const perim = new PerimeterTool(scene, renderer, rig, fields,
    () => hud.updateApply(perim, state, fields, eco));
  perim.setTerrain(terrain.mesh);

  const hud = new HUD(biome, site, {
    selectTool(id) { study.plan(); perim.tool = id; hud.setTool(id); hud.updateApply(perim, state, fields, eco); },
    chooseSpecies(id) { chosenSpecies = id; },
    apply() { doApply(); },
    cancel() {
      // a whole-site action has no perimeter to clear: cancelling it means
      // putting the tool down
      if (perim.tool && TREATMENTS[perim.tool]?.social) { perim.tool = null; hud.setTool(null); }
      perim.clear();
      hud.updateApply(perim, state, fields, eco);
    },
    begin() {
      document.body.classList.add('playing');
      Sound.start();
      document.getElementById('intro').classList.add('gone');
      state.running = true;
      perim.enabled = true;
      rig.establishingShot();
      veg.refreshTrees(seasonVis.dry,rig.camera);
      veg.rebuildHerbs(rig.camera);
      water.refresh(0);                      // cinematic arrival
      demo = new Demo(biome, fields, eco, species,
        { hud, terrain, veg, rig, people, analysis, state, perim });
      tutorial = new Tutorial(biome.id, hud);
      // the tutorial teaches the controls on the dryland site's ground; the
      // Russian sites have their own advisor and climate brief instead
      if (!Tutorial.completed() && !biome.region) tutorial.start();
      hud.log(`${biome.name} · ${site.name}`, 'wet');
      hud.toast(`<b>${biome.name}</b>, ${site.name}. ` +
                `${Math.round(site.monthlyRain.reduce((a, b) => a + b, 0))} mm/yr.`, '', 'intro');
      hud.toast('<b>The clock is stopped.</b> Plan your first year, then press <b>Start year 1</b>.', 'good', 'plan');
      updateClock();
    },
  });

  // ── actions ───────────────────────────────────────────────────────────────
  // An agreement with the people using the land. It is the only lever that
  // reaches the ground you cannot fence, and it is worth almost nothing in a
  // year when the range is visibly getting worse — people believe what the
  // land is doing, not what they are told it will do.
  const study=mountInvestigation({rig,scene,fields,eco,state,perim,terrain,analysis,props,hud});
  window.__catchment.study=study;
  function negotiate() {
    const cost = scaleCost('agree', 1);
    if (!canAfford(cost, state)) {
      hud.toast(`Not enough ${shortfall(cost, state).join(' and ').toLowerCase()}.`, 'bad');
      return;
    }
    for (const k of RESOURCE_KEYS) state[k] -= (cost[k] || 0);
    const s = eco.stats;
    const improving = state.lastCover == null || s.cover > state.lastCover - 0.005;
    const credible = improving ? 1 : 0.22;
    eco.pressure.negotiate(credible);
    eco.grazing.consent = Math.min(1, eco.grazing.consent + (1 - eco.grazing.consent) * 0.15 * credible);
    state.applied++;
    const held = Math.round(eco.pressure.agreement * 62);
    if (!improving) {
      hud.log('They listened. Nobody committed, though the range is worse than last year and they can see it.', 'bad');
      hud.toast('<b>No agreement.</b> Get something visibly working first, then negotiate from it.', 'bad');
    } else {
      hud.log(`Agreement reached · <b>${held}%</b> of the land-use pressure held off, site-wide.`, 'good');
      hud.toast(`<b>Agreement reached.</b> ${held}% of the pressure held off across the whole site. It lapses unless renewed.`, 'good');
    }
    tutorial?.notify('applied', 'agree');
    usedTools.add('agree');
    Sound.apply();
    announceRecord(Record.check('apply', { tool: 'agree' }));
  }

  function doApply() {
    if (perim.tool && TREATMENTS[perim.tool]?.social) {
      negotiate();
      perim.tool = null; hud.setTool(null); perim.clear();
      hud.updateApply(perim, state, fields, eco);
      return;
    }
    if (!perim.closed || !perim.tool) return;
    const ha = polygonArea(perim.pts) / 10000;
    const cost = scaleCost(perim.tool, ha);
    if (!canAfford(cost, state)) {
      hud.toast(`Not enough ${shortfall(cost, state).join(' and ').toLowerCase()}.`, 'bad');
      return;
    }
    for (const k of RESOURCE_KEYS) state[k] -= (cost[k] || 0);
    const res = applyTreatment(perim.tool, perim.pts, fields, eco, species, chosenSpecies);
    state.applied++;
    if (res.reshaped) eco.hydro.reorder();
    perim.markZone(perim.pts, perim.tool, eco);
    if (res.reshaped) terrain.refreshGeometry();
    const t = TREATMENTS[perim.tool];

    // Say what changed, measured, rather than only what was ordered. Several
    // treatments alter fields the player cannot see — a seed bank, a crust, an
    // exclosure flag — and without this they read as having done nothing.
    if (res.nothingHappened) {
      hud.log(`${t.name} over ${res.hectares.toFixed(1)} ha changed nothing here.`, 'bad');
      const p = prognosis(perim.tool, zoneStats(perim.pts, fields, eco), eco);
      if (p) hud.log(p.text, 'bad');
      // the log entry alone is easy to miss under a scrolling feed — a toast
      // puts "this did nothing" where the player is actually looking
      hud.toast(`<b>${t.name}</b> changed nothing here. ${p ? p.text : ''}`, 'bad');
    } else {
      hud.log(`${t.name} · <b>${res.hectares.toFixed(1)} ha</b> · ` + res.changes.join(' · '), 'good');
      hud.toast(`<b>${t.name} applied.</b> ${res.changes[0] || t.desc}`, 'good');
      tutorial?.notify('applied', perim.tool);
      usedTools.add(perim.tool);
      Sound.apply();
      notebook.announce(notebook.check(noteContext()));
      announceRecord(Record.check('apply', { tool: perim.tool }));
    }

    // Repaint at once: ripping the crust changes which surface layer the
    // terrain shader blends to, and waiting a second for the scheduled repaint
    // makes the action feel like it did nothing.
    terrain.paint();
    if (analysis.overlay > 0) terrain.updateData(eco);
    veg.rebuildHerbs(rig.camera);
    veg.refreshTrees(eco.isDry, rig.camera);
    people.sendCrew(perim.pts, perim.tool, res.hectares);

    perim.clear();
  }

  function readQuadrat() {
    const p = perim.ring.visible ? perim.ring.position : null;
    if (!p) { hud.log('Point at the ground to place a quadrat.', ''); return; }
    const rec = survey.readQuadrat(p.x, p.z);
    marks.add(p.x, fields.groundY(p.x, p.z), p.z);
    hud.log(`Quadrat: cover <b>${(rec.cover * 100).toFixed(0)}%</b>, crust ${(rec.crust * 100).toFixed(0)}%`, '');
    tutorial?.notify('quadrat');
    notebook.announce(notebook.check(noteContext()));
  }

  function runTransect() {
    if (perim.pts.length < 2) { hud.log('Place two points, then <b>T</b> runs a transect between them.', ''); return; }
    const a = perim.pts[0], b = perim.pts[perim.pts.length - 1];
    const s = survey.runTransect(a, b, 12);
    for (const q of survey.records.slice(-12)) marks.add(q.x, fields.groundY(q.x, q.z), q.z);
    hud.log(`Transect · n=${s.n} · cover <b>${(s.mean * 100).toFixed(1)}%</b> ±${(s.ci * 100).toFixed(1)}`, 'good');
    perim.clear();
  }

  // ── controls ──────────────────────────────────────────────────────────────
  const SPEEDS = [1, 3, 10];
  function setSpeed(v) {
    state.speed = v;
    document.querySelectorAll('.spd').forEach(b =>
      b.classList.toggle('on', Number(b.dataset.spd) === v));
  }
  document.querySelectorAll('.spd').forEach(b =>
    b.addEventListener('click', () => setSpeed(Number(b.dataset.spd))));

  function togglePause(force) {
    state.paused = force !== undefined ? force : !state.paused;
    Sound.duck(state.paused);
    document.getElementById('pause').classList.toggle('hidden', !state.paused);
  }
  // Bind only if the element is actually in the document. The interface markup
  // changes far more often than the simulation does, and a renamed panel should
  // cost a missing button, not the entire session.
  const on = (id, event, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, fn);
    else console.warn(`UI element #${id} not found; skipping ${event} handler`);
  };

  on('fieldMenu','click',()=>togglePause(true));
  on('toggleVitals','click',()=>document.body.classList.toggle('mobileVitals'));
  on('resume', 'click', () => togglePause(false));
  on('advToggle', 'click', () => document.getElementById('advisor').classList.add('hidden'));
  on('restart', 'click', () => location.reload());
  on('exportCsv', 'click', () => {
    analysis.exportCSV(survey);
    hud.log('Exported quadrat records and the yearly series as CSV.', 'good');
  });
  on('saveGame', 'click', async () => {
    const res = saveGame(biome, state, fields, eco, analysis, survey);
    hud.log(res.ok ? `Saved at year ${state.year} (${Math.round(res.bytes / 1024)} KB).`
                   : `Could not save in this browser: ${res.error}`, res.ok ? 'good' : 'bad');
    togglePause(false);
    if (Account.user && res.payload) {
      const r = await Account.saveRemote(res.payload);
      hud.log(r.ok ? 'Saved to your account as well.' : `Could not save to your account. ${r.error || ''}`, r.ok ? 'good' : 'bad');
    }
  });
  on('loadGame', 'click', async () => {
    // this browser's save and the account's, whichever is newer
    const payload = newerSave(hasSave(siteKey), await Account.loadRemote(siteKey));
    if (!payload) { hud.log('No save found for this site.', 'bad'); return; }
    // a save belongs to the climate it was played in: reopen in that one
    const savedScen = payload.climate?.scenario;
    if ((savedScen && biome.scenario && savedScen !== biome.scenario) || !!payload.surveyedSurface!==!!biome.surveyedSurface || state.t>0 || state.applied) {
      try { sessionStorage.setItem('catchment.autoload', '1'); } catch { /* ignore */ }
      const query=new URLSearchParams(location.search);
      if(savedScen)query.set('climate',savedScen);
      if(payload.surveyedSurface)query.delete('generated');else query.set('generated','1');
      location.search=query.toString();
      return;
    }
    loadGame(payload, state, fields, eco, analysis, survey, speciesById);
    loadGame(payload,{},shadow.fields,shadow.eco,{}, {},speciesById);
    fields.randomState=shadow.fields.randomState=payload.randomState??fields.randomState;
    for(const model of [eco,shadow.eco])model.hydro.reorder();
    state.applied=0;
    biome.referenceFrom=state.year;
    for(const m of [eco,shadow.eco])m.step(.001,state.t);
    analysis.history=analysis.history.map(row=>({...row,cfCover:null,cfLoss:null}));
    document.querySelector('#cfCard .card-h').textContent='No further work from year '+state.year;
    study.reset();study.plan();pending=0;
    terrain.refreshGeometry();
    terrain.paint();
    veg.rebuildHerbs(rig.camera);
    veg.refreshTrees(eco.isDry, rig.camera);
    water.refresh(0);
    hud.log(`Loaded save from year ${state.year}.`, 'good');
    report.hide();
    state.phase = 'season'; state.held = true;
    yearAcc = freshYear();
    updateClock();
    togglePause(false);
  });
  on('toMenu', 'click', () => { location.search = biome.atlasId?'?earth='+biome.atlasId:''; });

  addEventListener('keydown', (e) => {
    if (!state.running || state.finished || document.getElementById('life')?.open) return;
    if (e.code === 'Escape') {
      if (rig.walking) { rig.exitWalk(); return; }
      if (report.open) { report.hide(); updateClock(); return; }
      if(study.exit())return;
      if (perim.pts.length) perim.clear(); else togglePause();
      return;
    }
    if (state.paused) return;
    if(e.target?.matches('select,input,textarea'))return;
    if(e.code==='KeyO')study.overhead();
    if(e.code==='KeyJ')document.getElementById('visitBase').click();
    if (e.code === 'Enter' && !e.target?.matches('button')) { if (perim.close()) tutorial?.notify('perimeter'); }
    if (e.code === 'KeyQ' && !rig.walking && e.shiftKey) readQuadrat();
    if (e.code === 'KeyT') runTransect();
    if (e.code === 'KeyH') document.body.classList.toggle('cinema');
    if (e.code === 'KeyX') {
      const o = analysis.cycleOverlay(e.shiftKey ? -1 : 1);
      terrain.setOverlay(o.id);
      if (o.id > 0) terrain.updateData(eco);
      hud.log(`Overlay: <b>${o.name}</b>`, '');
      if (o.id > 0) tutorial?.notify('overlay');
    }
    if (e.code === 'KeyY') analysis.toggle();
    if (e.code === 'KeyM') {
      if (demo?.toggle()) {
        tutorial?.skip(); setSpeed(3);
        // the demonstration runs the years back to back
        setKeepGoing(true);
        if (report.pending) report.decision = null;
        if (state.phase !== 'season') startYear();
        else if (state.held) advance();
      }
    }
    if (e.code === 'KeyG') hud.log(`Ambient occlusion ${postfx.toggle() ? 'on' : 'off'}.`, '');
    if (e.code === 'KeyC') {
      state.showShadow = !state.showShadow;
      document.getElementById('cfbox').classList.toggle('hidden', !state.showShadow);
    }
    if (e.code === 'Space' && e.target?.matches('button'))return;
    if (e.code === 'Space') { e.preventDefault(); advance(); }
    if (e.code === 'Period') setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(state.speed) + 1)]);
    if (e.code === 'Comma') setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(state.speed) - 1)]);
    if (e.code === 'KeyF') { if (rig.walking) rig.exitWalk(); else rig.enterWalk(); }
    if (e.code === 'KeyV') {
      const name = rig.cycleView();
      if (name) hud.log(`View: <b>${name}</b>`, '');
    }
    if (e.code.startsWith('Digit')) {
      const n = parseInt(e.code.slice(5), 10);
      if (n >= 1 && n <= biome.treatments.length) {
        study.plan();perim.tool = biome.treatments[n - 1];
        hud.setTool(perim.tool);
        hud.updateApply(perim, state, fields, eco);
      }
    }
  });

  // walking: an on-screen way back out, and a hint that says how to look
  const walkExit = document.getElementById('walkExit');
  walkExit?.addEventListener('click', () => rig.exitWalk());
  rig.onWalkChange = walking => {
    walkExit?.classList.toggle('hidden', !walking);
    if (walking) hud.hint('Walking: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move, drag to look, <kbd>Shift</kbd> run, <kbd>F</kbd> or <kbd>Esc</kbd> to stop');
    else hud.defaultHint();
  };
  addEventListener('resize', () => { rig.resize(); renderer.setSize(innerWidth, innerHeight); postfx.resize(); });

  // ── annual accounting ─────────────────────────────────────────────────────
  let lastState = null;
  function yearTick() {
    study.year();
    if(!state.keepGoing)study.plan();
    const s = eco.stats;
    const fires = eco.fire.ignitionsThisYear;
    const watched = eco.fire.watch > 0;
    const breaches = !!eco.grazing.breaches;
    let taken = '';
    const baseline = Math.round((110 + s.consent * 220)*areaFactor);
    const claim = survey.claim(state.year);
    state.funds += baseline + claim.paid;
    // seed, water and labour are replenished each year by the programme, and
    // do not accumulate without limit: unspent capacity is lost, which is what
    // makes the ordering decision matter rather than just saving up
    for (const k of RESOURCE_KEYS) {
      if (k === 'funds') continue;
      state[k] = Math.min(state[k] + RESOURCES[k].regen*areaFactor, RESOURCES[k].regen*areaFactor * 2.2);
    }
    hud.log(`<b>Year ${state.year}</b> · loss ${s.loss.toFixed(1)} t/ha · payment <b>${baseline + claim.paid}</b>`,
            s.loss > 4 ? 'bad' : 'wet');
    if (claim.reason) hud.log(claim.reason, 'bad');
    else if (claim.paid > 0)
      hud.log(`Verified on ${claim.est.n} quadrats: paid on <b>${(claim.lower * 100).toFixed(1)}%</b> cover.`, 'good');
    if (s.drought > 0.45) {
      hud.log('Drought year. The rains failed.', 'bad');
      hud.toast('<b>Drought.</b> The rains have failed this year.', 'bad', 'drought');
    }
    if (eco.fire.ignitionsThisYear) {
      hud.log(`${eco.fire.ignitionsThisYear} ignition(s) this year.`, 'bad');
      hud.toast(`<b>Fire.</b> ${eco.fire.ignitionsThisYear} ignition(s) in the cured fuel.`, 'bad', 'fire');
      eco.fire.ignitionsThisYear = 0;
    }
    // a fire watch is paid for one year at a time
    eco.fire.watch = 0;
    if (eco.grazing.breaches) {
      hud.log('A fence was cut overnight.', 'bad');
      hud.toast('<b>A fence was cut.</b> Consent is failing: you are enclosing forage someone depends on.', 'bad', 'breach');
    }
    // What the land use took this year, alongside what you built. Accounting
    // that reports only the planting is why projects are surprised by their
    // own net figures.
    shadow.eco.pressure.yearReport();shadow.eco.fire.ignitionsThisYear=0;
    const pr = eco.pressure.yearReport();
    if (pr.removedTrees > 2 || pr.clearedHa > 0.4) {
      const bits = [];
      if (pr.removedTrees > 2) bits.push(`${pr.removedTrees} trees taken`);
      if (pr.clearedHa > 0.4) bits.push(`${pr.clearedHa.toFixed(1)} ha cleared`);
      taken = bits.join(', ');
      hud.log(`${pr.label}: <b>${bits.join(', ')}</b>` +
              (pr.relieved > 0.05 ? ` · agreements holding ${Math.round(pr.relieved * 100)}% off` : ' · no agreement in place'), 'bad');
    }
    state.lastCover = s.cover;
    if (s.state !== lastState) {
      hud.log(`State transition: <b>${s.state}</b>`, s.state === 'Sealed' ? 'bad' : 'good');
      hud.toast(`<b>${s.state}.</b> ${s.note}`, s.state === 'Sealed' ? 'bad' : 'good');
      lastState = s.state;
    }
    analysis.record(state.year, eco.stats, shadow.stats);
    tutorial?.notify('year', state.year);
    if (state.year >= biome.yearsAllowed) finish();
    return { pay: { baseline, claim: claim.paid }, fires, breaches, taken, watched };
  }

  // ── the year loop ─────────────────────────────────────────────────────────
  const report = new YearReport({
    start: () => startYear(),
    later: () => {
      updateClock();
      hud.toast(`Make your changes, then press <b>Start year ${state.year + 1}</b>.`, '', 'later');
    },
    decided: (d, c, line) => { state.lastDecision = d.id; hud.log(line, 'good'); Sound.choose(); updateClock(); },
  });
  let yearAcc = null;
  const notebook = new Notebook(biome, hud);
  // what the record needs to know about this run
  const run = { applied: 0, watched: false, maxLoss: eco.stats.loss || 0,
                startTrees: eco.stats.matureTrees || 0, notes: 0, xpAtStart: Record.load().xp };
  function announceRecord(earned) {
    if (!earned.length) return;
    Sound.record();
    for (const e of earned) hud.toast(`<b>For your record:</b> ${e.title}. ${e.xp} XP.`, 'good');
  }
  const usedTools = new Set();
  function noteContext(sum = null) {
    return { year: state.year, sum, stats: eco.stats, eco, applied: usedTools,
             samples: survey.records.length, biome };
  }
  function snapshot() {
    const s = eco.stats;
    return { cover: s.cover, matureTrees: s.matureTrees, loss: s.loss, consent: s.consent };
  }
  function freshYear() { return { start: snapshot(), snowPeak: 0, minT: Infinity }; }

  function startYear() {
    if (!state.running || state.finished) return;
    if (report.pending) { report.reopen(); return; }
    report.hide();
    state.phase = 'season';
    state.held = false;
    yearAcc = freshYear();
    Sound.yearStart();
    updateClock();
  }

  // the one button: start the next year, or hold and resume the current one
  function advance() {
    if (!state.running || state.finished) return;
    if (state.phase === 'season') { state.held = !state.held; updateClock(); return; }
    startYear();
  }

  function endOfYear(info) {
    const yr = state.year;                        // years now completed
    const sum = {
      year: yr, of: biome.yearsAllowed, cold: eco.cold,
      rain: eco.yearRain(yr - 1),
      start: yearAcc?.start ?? snapshot(), end: snapshot(),
      snowPeak: yearAcc?.snowPeak ?? 0,
      minT: Number.isFinite(yearAcc?.minT) ? yearAcc.minT : (eco.airT ?? 0),
      growingDays: eco.stats.growingDays ?? null, warming: eco.stats.warming ?? 0,
      fires: info.fires, taken: info.taken, breaches: info.breaches,
      pay: info.pay, funds: state.funds,
      outlook: outlook(eco.yearRain(yr), `${biome.id}:${biome.scenario || ''}:${yr}`),
    };
    const fresh = notebook.check(noteContext(sum));
    Sound.yearEnd();
    Record.addXP(XP.year + (sum.end.cover - sum.start.cover > 0.005 ? XP.yearGain : 0));
    Object.assign(run, { applied: state.applied, watched: info.watched, notes: notebook.found.length });
    const earned = Record.check('year', { sum, eco, shadow, state, run });
    run.maxLoss = Math.max(run.maxLoss, sum.end.loss);
    if (earned.length) setTimeout(() => Sound.record(), 900);
    if (state.keepGoing) {
      hud.log(`<b>Year ${yr}:</b> ${verdict(sum).toLowerCase()}. ${landSentence(sum)}`,
              sum.rain.ratio < 0.85 || sum.fires ? 'bad' : 'good');
      notebook.announce(fresh);
      notebook.unshown.length = 0;
      for (const e of earned) hud.toast(`<b>For your record:</b> ${e.title}. ${e.xp} XP.`, 'good');
      yearAcc = freshYear();
      return;
    }
    state.phase = 'review';
    const ctx = { biome, eco, shadow, survey, state, year: yr, outlook: sum.outlook };
    const decision = pickDecision(ctx, state.lastDecision, `${biome.id}:${yr}:decide`);
    report.show(sum, decision, ctx, notebook.takeForReport(), earned);
    updateClock();
  }

  const goBtn = document.getElementById('yearGo');
  goBtn?.addEventListener('click', () => advance());
  function updateClock() {
    if (!goBtn) return;
    const next = Math.min(state.year + 1, biome.yearsAllowed);
    let text, ico, cls;
    if (state.finished) { text = 'Finished'; ico = 'clock'; cls = 'done'; }
    else if (state.phase !== 'season') {
      text = report.pending ? `Year ${state.year} report` : `Start year ${next}`;
      ico = 'play'; cls = 'go';
    } else if (state.held) { text = `Resume year ${next}`; ico = 'play'; cls = 'go'; }
    else { text = `Pause year ${next}`; ico = 'pause'; cls = 'run'; }
    document.getElementById('yearGoText').textContent = text;
    goBtn.querySelector('.yr-btn-ico').innerHTML = icon(ico);
    goBtn.className = 'yr-btn ' + cls;
    goBtn.disabled = state.finished || !state.running;
  }

  const soundBtn = document.getElementById('soundBtn');
  function drawSound() {
    if (!soundBtn) return;
    soundBtn.innerHTML = icon(Sound.enabled ? 'sound' : 'mute');
    soundBtn.setAttribute('aria-pressed', String(Sound.enabled));
    soundBtn.title = Sound.enabled ? 'Sound on' : 'Sound off';
  }
  soundBtn?.addEventListener('click', () => { Sound.toggle(); drawSound(); });
  drawSound();
  // signed-in players save to their account as well
  Account.init();

  const keepBox = document.getElementById('keepGoing');
  function setKeepGoing(v) {
    state.keepGoing = v;
    if (keepBox) keepBox.checked = v;
    if (v && state.phase === 'review' && !report.pending) startYear();
  }
  keepBox?.addEventListener('change', () => setKeepGoing(keepBox.checked));

  function finish() {
    study.plan();document.body.classList.remove('playing');
    state.finished = true;
    report.hide();
    updateClock();
    state.running = false;
    const s = eco.stats;
    const met = biome.objectives.filter(o => o.test(s));
    const delta = (s.cover - shadow.stats.cover) * 100;
    PROGRESS.record(biome.atlasId||biome.id, { met: met.length, of: biome.objectives.length, delta });
    showResults(biome, met, delta, s, shadow.stats, eco.cold && site.warming ? {
      from: eco.climate.calendarYear(0), to: eco.climate.calendarYear(biome.yearsAllowed),
      warmed: eco.climate.offset(biome.yearsAllowed) - eco.climate.offset(0),
      scenario: eco.climate.scenario,
    } : null);
    Record.finish(biome.atlasId||biome.id, biome.scenario || null);
    Record.addXP(XP.finish + XP.objective * met.length);
    run.notes = notebook.found.length;
    const earned = Record.check('finish', { met: met.length, of: biome.objectives.length, delta, biome, run });
    const card = document.querySelector('#results .card');
    const box = document.createElement('section');
    box.className = 'res-record';
    const drawRecord = () => {
      const rec = Record.load(), r = rankOf(rec.xp), gained = rec.xp - run.xpAtStart;
      box.innerHTML = `<h3>For your record</h3>
        <p>This site earned you <b>${gained.toLocaleString()} XP</b>. Your rank is <b>${r.title}</b>` +
        (r.next ? `, ${r.toNext.toLocaleString()} XP short of ${r.next}.` : '.') + `</p>` +
        (earned.length ? `<ul>${earned.map(e => `<li><b>${e.title}</b> ${e.desc} <span>${e.xp} XP</span></li>`).join('')}</ul>` : '');
    };
    drawRecord();
    card?.insertBefore(box, card.querySelector('.acts'));
    if (earned.length) Sound.record();
    notebook.mountQuiz(card, (score, total) => {
      Record.addXP(score * XP.quizRight);
      Record.check('quiz', { score, total });
      drawRecord();
    }, right => Sound.answer(right));
  }

  // ── loop ──────────────────────────────────────────────────────────────────
  const clock = new THREE.Clock();
  let pending=0;
  let needsGeometry=false;
  let aWater = 0, aGrass = 0, aPaint = 0, aTrees = 0, aGeo = 0, aHud = 0, aEnv = 0;

  function frame() {
    requestAnimationFrame(frame);
    const raw = Math.min(clock.getDelta(), 0.08);
    const live = state.running && state.phase === 'season' && !state.held &&
                 !state.paused && !state.finished;
    const dt = raw * (live ? state.speed * SEC_PER_YEAR / YEAR_SECONDS : 0);
    const time = clock.elapsedTime;
    setWindTime(time);

    demo?.update(raw);

    const step=SEC_PER_YEAR/120;
    pending+=dt;
    while(live && pending>=step && state.phase==='season' && !state.finished){
      pending-=step;
      state.t+=step;
      eco.step(step,state.t-step/2);
      shadow.step(step,state.t-step/2);
      if(Math.round(state.t/step)%8===0){
        for(const model of [eco,shadow.eco])if(model.terrainDirty){
          model.F.computeFlow();model.hydro.reorder();model.terrainDirty=false;
          if(model===eco)needsGeometry=true;
        }
      }
      if (yearAcc && eco.cold) {
        yearAcc.snowPeak = Math.max(yearAcc.snowPeak, eco.climate.snowDepth || 0);
        yearAcc.minT = Math.min(yearAcc.minT, eco.airT ?? 0);
      }
      const y = Math.floor(state.t / SEC_PER_YEAR);
      if (y !== state.year) {
        state.year = y;
        const info = yearTick();
        if (!state.finished) endOfYear(info);
      }
    }

    // the light drifts slowly over a long afternoon rather than circling the
    // sky every few minutes
    const dayPhase = (time / 1500) % 1;
    const yearPhase = ((state.t / SEC_PER_YEAR) % 1 + 1) % 1;
    skyRig.setSun(sunAt(yearPhase, Math.sin(dayPhase * Math.PI * 2)), 52 + Math.sin(dayPhase * Math.PI * 2 + 1.1) * 28);
    horizon.clouds.update(raw);
    if (landmarks.userData.rotor) landmarks.userData.rotor.rotation.z += raw * 1.4;
    landmarks.userData.tick?.(time);
    if (turbines) for (const h of turbines.rotors) h.rotation.z += raw * 0.55;
    people.update(raw);
    if (landmarks.userData.beacon)
      landmarks.userData.beacon.intensity = 26 + Math.abs(Math.sin(time * 1.1)) * 46;
    dust.update(raw, eco.isHarmattan ? 1 : eco.isDry ? 0.35 : 0.05);

    easeSeason(dt > 0 ? raw : 0);
    // a camera stops down for snow: full exposure turned a snowfield into
    // featureless white
    // and opens up again in twilight, as an eye or a camera does
    renderer.toneMappingExposure = (biome.palette.exposure ?? 1) * (1 - 0.24 * seasonVis.snow)
      * (1 + 0.9 * (1 - (skyRig.daylight ?? 1)));
    aWater += raw; aGrass += raw; aPaint += raw; aTrees += raw; aGeo += raw; aHud += raw; aEnv += raw;
    if (aWater > 0.2) {
      water.ice = seasonVis.ice; water.snow = seasonVis.snow;
      water.refresh(time); fireVis.refresh(time); aWater = 0;
    }
    if (aTrees > 0.25) {
      const w = winterState();
      veg.winter = { bare: w.bare, snow: w.snowCover, depth: eco.cold ? (eco.climate.snowDepth || 0) * Math.min(1, w.snowCover * 1.5) : 0 };
      veg.refreshTrees(seasonVis.dry, rig.camera); figures.refresh(time, settlements); aTrees = 0;
    }
    if (aPaint > 0.5) {
      const w = winterState();
      terrain.setWinter(w); terrain.paint(eco.fire); horizon.setSnow(w.snowCover,w.glacierLine); horizon.setMonth?.(w.month); aPaint = 0;
    }
    if (aGrass > 1.6) { veg.rebuildHerbs(rig.camera); aGrass = 0; }
    if (aHud > 0.3) {
      Sound.update(eco, { live, dt: aHud });
      hud.update(state, eco, survey, shadow);
      // the smelter's plume follows its real emissions
      if (eco.pressure?.emission != null) landmarks.userData.setSmoke?.(eco.pressure.emission);
      aHud = 0;
    }
    if (aEnv > 4.5) { skyRig.updateEnvironment(); aEnv = 0; }
    if (aGeo > 3.5) {
      if(needsGeometry){terrain.refreshGeometry();needsGeometry=false;}
      aGeo = 0;
    }

    rig.update(raw);
    figures.update(raw);
    const range=rig.walking?0:rig.camera.position.distanceTo(rig.orbit.target);
    study.update(range,aHud===0);
    scene.fog.density=aerialDensity(baseDensity,range);
    const clouds=horizon.clouds.mesh;
    clouds.material.opacity=cloudOpacity(rig.camera.position.y,clouds.position.y,fields.SIZE);
    clouds.visible=clouds.material.opacity>.001;
    detail?.update(rig.camera,time,aGrass===0);
    if (analysis.overlay>0 && aPaint===0)terrain.updateData(eco);
    postfx.render(scene, rig.camera);
  }

  hud.buildSpeciesPicker(species);
  if (hasSave(siteKey)) hud.log('A save exists for this site. Load it from the pause menu (Esc).', '');
  try {
    if (sessionStorage.getItem('catchment.autoload')) {
      sessionStorage.removeItem('catchment.autoload');
      document.getElementById('loadGame')?.click();
    }
  } catch { /* ignore */ }
  async function ready(){
  if(detail){
    try{await detail.load();props.rocks.visible=false;props.snags.visible=false;}
    catch(err){console.warn('Using standard vegetation',err);}
  }
  document.getElementById('loading').style.display = 'none';
  document.getElementById('begin').style.display = 'inline-block';
  setSpeed(1);
  frame();
  }
  ready();
}