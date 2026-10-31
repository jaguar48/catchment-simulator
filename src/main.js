import * as THREE from 'three';
import './style.css';

import { BIOMES, LEVEL_ORDER } from './config/biomes.js';
import { SPECIES_SETS } from './config/species.js';
import { Fields } from './sim/fields.js';
import { Ecology, SEC_PER_YEAR } from './sim/ecology.js';
import { createRenderer, SkyRig } from './world/scene.js';
import { TerrainMesh } from './world/terrainMesh.js';
import { WaterSheet } from './world/water.js';
import { Vegetation, setWindTime } from './world/vegetation.js';
import { Figures } from './world/figures.js';
import { SHOW_FIGURES, NullFigures, NullPeople } from './world/figuresDisabled.js';
import { scatterProps, createDust, buildLandmarks, ridgeTurbines } from './world/props.js';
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

const params = new URLSearchParams(location.search);
const levelId = params.get('level');

const pinLat = parseFloat(params.get('lat'));
const pinLon = parseFloat(params.get('lon'));

if (Number.isFinite(pinLat) && Number.isFinite(pinLon)) {
  // A dropped pin: fetch its real (or synthetic) descriptor, wrap the matching
  // archetype's physics around it, and boot exactly like an authored level.
  bootFromPin(pinLat, pinLon);
} else if (!levelId || !BIOMES[levelId]) {
  mountMenu(BIOMES, LEVEL_ORDER);
} else {
  boot(BIOMES[levelId]);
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
    mountMenu(BIOMES, LEVEL_ORDER);
  }
}

function boot(biome) {
  // A pin whose descriptor carried real local species uses those; everything
  // else falls back to the archetype's authored set.
  const species = biome.localSpecies || SPECIES_SETS[biome.speciesSet];
  // Resolve the place once here. biome.site is a string today ('tahoua'…) but
  // may be a descriptor object when the player drops a pin, or a fetched one
  // later — resolveSite handles all three and hands back one uniform object.
  const site = resolveSite(biome.site);
  const state = {
    t: 0, year: 0, funds: biome.startFunds,
    water: 60, seed: 45, labour: 70, speed: 1, running: false,
    paused: false, finished: false, showShadow: false,
    // Treatments applied so far. The counterfactual difference is meaningless
    // before the first one: the shadow run draws its own germination and
    // dispersal, so the two arms diverge by a fraction of a per cent on their
    // own, and reporting that as "you caused" blames the player for noise.
    applied: 0,
  };

  const fields = new Fields(biome, 192);
  const eco = new Ecology(fields, biome, species, site);

  const renderer = createRenderer(document.getElementById('scene'));
  const scene = new THREE.Scene();
  const skyRig = new SkyRig(scene, renderer, biome);
  const rig = new CameraRig(renderer, fields);
  const terrain = new TerrainMesh(scene, fields, biome, eco.plants, 240);
  const water = new WaterSheet(scene, fields);
  const veg = new Vegetation(scene, fields, eco.plants);
  const props = scatterProps(scene, fields, biome);
  const landmarks = buildLandmarks(scene, fields, biome);
  // Figures are stubbed by default: the grazing simulation still runs, only the
  // procedural low-poly meshes are gone. See world/figuresDisabled.js.
  const figures = SHOW_FIGURES ? new Figures(scene, fields, biome, eco.grazing) : new NullFigures();
  const settlements = [...(props.settlements || []), ...(landmarks.userData.settlements || [])];

  // A logged block is defined by the road that opened it: it follows the crest,
  // because a ridgeline is the only line through dissected terrain that never
  // crosses a watercourse.
  let turbines = null;
  if (biome.ridgeRoad) {
    const start = findRidgeStart(fields);
    const ridge = traceRidge(fields, start.x, start.z, 110);
    cutHaulRoad(fields, eco.plants, ridge, biome.ridgeRoad.halfWidth ?? 4.5);
    terrain.refreshGeometry();
    terrain.paint();
    if (biome.ridgeRoad.turbines)
      turbines = ridgeTurbines(scene, fields, ridge, biome.ridgeRoad.turbines);
  }
  const dust = createDust(scene, fields);
  const horizon = buildHorizon(scene, fields, biome);
  const people = SHOW_FIGURES ? new People(scene, fields, eco, biome) : new NullPeople();

  // Real models if any are installed, procedural geometry if not. Nothing
  // blocks on this: the game is already running by the time they arrive.
  veg.loadModels(scene, renderer, species, names => {
    if (names.length) hud.log(`Loaded ${names.length} tree models: ${names.join(', ')}.`, 'good');
  });
  const fireVis = new FireVisual(scene, fields, eco.fire);
  const marks = new SurveyMarks(scene);
  const survey = new SurveyProgramme(fields, eco.plants, eco);
  const shadow = new Counterfactual(biome, species, fields);
  const analysis = new Analysis();
  let tutorial = null;
  let demo = null;
  const speciesById = Object.fromEntries(species.map(s => [s.id, s]));
  let chosenSpecies = null;

  const postfx = new PostFX(renderer, scene, rig.camera, fields.SIZE);

  skyRig.setSun(42, 120);
  skyRig.updateEnvironment();

  const perim = new PerimeterTool(scene, renderer, rig, fields,
    () => hud.updateApply(perim, state, fields, eco));
  perim.setTerrain(terrain.mesh);

  const hud = new HUD(biome, site, {
    selectTool(id) { perim.tool = id; hud.setTool(id); hud.updateApply(perim, state, fields, eco); },
    apply() { doApply(); },
    cancel() { perim.clear(); },
    begin() {
      document.getElementById('intro').classList.add('gone');
      state.running = true;
      perim.enabled = true;
      rig.establishingShot();                      // cinematic arrival
      demo = new Demo(biome, fields, eco, species,
        { hud, terrain, veg, rig, people, analysis, state, perim });
      tutorial = new Tutorial(biome.id, hud);
      if (!Tutorial.completed()) tutorial.start();
      hud.log(`${biome.name} · ${site.name}`, 'wet');
      hud.toast(`<b>${biome.name}</b> — ${site.name}. ` +
                `${Math.round(site.monthlyRain.reduce((a, b) => a + b, 0))} mm/yr.`, '', 'intro');
    },
  });

  // ── actions ───────────────────────────────────────────────────────────────
  function doApply() {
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

  on('resume', 'click', () => togglePause(false));
  on('advToggle', 'click', () => document.getElementById('advisor').classList.add('hidden'));
  on('restart', 'click', () => location.reload());
  on('exportCsv', 'click', () => {
    analysis.exportCSV(survey);
    hud.log('Exported quadrat records and the yearly series as CSV.', 'good');
  });
  on('saveGame', 'click', () => {
    const res = saveGame(biome, state, fields, eco, analysis, survey);
    hud.log(res.ok ? `Saved at year ${state.year} (${Math.round(res.bytes / 1024)} KB).`
                   : `Save failed: ${res.error}`, res.ok ? 'good' : 'bad');
    togglePause(false);
  });
  on('loadGame', 'click', () => {
    const payload = hasSave(biome.id);
    if (!payload) { hud.log('No save found for this site.', 'bad'); return; }
    loadGame(payload, state, fields, eco, analysis, survey, speciesById);
    terrain.refreshGeometry();
    terrain.paint();
    veg.rebuildHerbs(rig.camera);
    veg.refreshTrees(eco.isDry, rig.camera);
    water.refresh(0);
    hud.log(`Loaded save from year ${state.year}.`, 'good');
    togglePause(false);
  });
  on('toMenu', 'click', () => { location.search = ''; });

  addEventListener('keydown', (e) => {
    if (!state.running || state.finished) return;
    if (e.code === 'Escape') {
      if (rig.walking) return;                    // pointer lock handles it
      if (perim.pts.length) perim.clear(); else togglePause();
      return;
    }
    if (state.paused) return;
    if (e.code === 'Enter') { if (perim.close()) tutorial?.notify('perimeter'); }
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
      if (demo?.toggle()) { tutorial?.skip(); setSpeed(3); }
    }
    if (e.code === 'KeyG') hud.log(`Ambient occlusion ${postfx.toggle() ? 'on' : 'off'}.`, '');
    if (e.code === 'KeyC') {
      state.showShadow = !state.showShadow;
      document.getElementById('cfbox').classList.toggle('hidden', !state.showShadow);
    }
    if (e.code === 'Space') {
      e.preventDefault();
      setSpeed(SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length]);
    }
    if (e.code === 'KeyF' && !rig.walking) {
      rig.enterWalk();
      hud.hint('Walking · <kbd>WASD</kbd> move · <kbd>Q</kbd><kbd>E</kbd> turn · <kbd>Shift</kbd> run · <kbd>Esc</kbd> return');
    }
    if (e.code === 'KeyV') {
      const name = rig.cycleView();
      if (name) hud.log(`View: <b>${name}</b>`, '');
    }
    if (e.code.startsWith('Digit')) {
      const n = parseInt(e.code.slice(5), 10);
      if (n >= 1 && n <= biome.treatments.length) {
        perim.tool = biome.treatments[n - 1];
        hud.setTool(perim.tool);
        hud.updateApply(perim, state, fields, eco);
      }
    }
  });

  rig.walker.addEventListener('unlock', () => hud.defaultHint());
  addEventListener('resize', () => { rig.resize(); renderer.setSize(innerWidth, innerHeight); postfx.resize(); });

  // ── annual accounting ─────────────────────────────────────────────────────
  let lastState = null;
  function yearTick() {
    const s = eco.stats;
    const baseline = Math.round(110 + s.consent * 220);
    const claim = survey.claim(state.year);
    state.funds += baseline + claim.paid;
    // seed, water and labour are replenished each year by the programme, and
    // do not accumulate without limit: unspent capacity is lost, which is what
    // makes the ordering decision matter rather than just saving up
    for (const k of RESOURCE_KEYS) {
      if (k === 'funds') continue;
      state[k] = Math.min(state[k] + RESOURCES[k].regen, RESOURCES[k].regen * 2.2);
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
    if (eco.grazing.breaches) {
      hud.log('A fence was cut overnight.', 'bad');
      hud.toast('<b>A fence was cut.</b> Consent is failing — you are enclosing forage someone depends on.', 'bad', 'breach');
    }
    if (s.state !== lastState) {
      hud.log(`State transition: <b>${s.state}</b>`, s.state === 'Sealed' ? 'bad' : 'good');
      hud.toast(`<b>${s.state}.</b> ${s.note}`, s.state === 'Sealed' ? 'bad' : 'good');
      lastState = s.state;
    }
    analysis.record(state.year, eco.stats, shadow.stats);
    tutorial?.notify('year', state.year);
    if (state.year >= biome.yearsAllowed) finish();
  }

  function finish() {
    state.finished = true;
    state.running = false;
    const s = eco.stats;
    const met = biome.objectives.filter(o => o.test(s));
    const delta = (s.cover - shadow.stats.cover) * 100;
    PROGRESS.record(biome.id, { met: met.length, of: biome.objectives.length, delta });
    showResults(biome, met, delta, s, shadow.stats);
  }

  // ── loop ──────────────────────────────────────────────────────────────────
  const clock = new THREE.Clock();
  let aWater = 0, aGrass = 0, aPaint = 0, aTrees = 0, aGeo = 0, aHud = 0, aEnv = 0;

  function frame() {
    requestAnimationFrame(frame);
    const raw = Math.min(clock.getDelta(), 0.08);
    const live = state.running && !state.paused && !state.finished;
    const dt = raw * (live ? state.speed : 0);
    const time = clock.elapsedTime;
    setWindTime(time);

    demo?.update(raw);

    if (dt > 0) {
      state.t += dt;
      eco.step(dt, state.t);
      shadow.step(dt, state.t);
      const y = Math.floor(state.t / SEC_PER_YEAR);
      if (y !== state.year) { state.year = y; yearTick(); }
    }

    const dayPhase = (time / 220) % 1;
    skyRig.setSun(36 + Math.sin(dayPhase * Math.PI * 2) * 22, 50 + dayPhase * 360);
    horizon.clouds.update(raw);
    if (landmarks.userData.rotor) landmarks.userData.rotor.rotation.z += raw * 1.4;
    if (turbines) for (const h of turbines.rotors) h.rotation.z += raw * 0.55;
    people.update(raw);
    if (landmarks.userData.beacon)
      landmarks.userData.beacon.intensity = 26 + Math.abs(Math.sin(time * 1.1)) * 46;
    dust.update(raw, eco.isHarmattan ? 1 : eco.isDry ? 0.35 : 0.05);

    aWater += raw; aGrass += raw; aPaint += raw; aTrees += raw; aGeo += raw; aHud += raw; aEnv += raw;
    if (aWater > 0.2) { water.refresh(time); fireVis.refresh(time); aWater = 0; }
    if (aTrees > 0.25) { veg.refreshTrees(eco.isDry, rig.camera); figures.refresh(time, settlements); aTrees = 0; }
    if (aPaint > 1.0) { terrain.paint(eco.fire); aPaint = 0; }
    if (aGrass > 1.6) { veg.rebuildHerbs(rig.camera); aGrass = 0; }
    if (aHud > 0.3) { hud.update(state, eco, survey, shadow); aHud = 0; }
    if (aEnv > 4.5) { skyRig.updateEnvironment(); aEnv = 0; }
    if (aGeo > 3.5) {
      if (eco.terrainDirty) { fields.computeFlow(); eco.hydro.reorder(); terrain.refreshGeometry(); eco.terrainDirty = false; }
      aGeo = 0;
    }

    rig.update(raw);
    postfx.render(scene, rig.camera);
  }

  hud.buildSpeciesPicker(species);
  if (hasSave(biome.id)) hud.log('A save exists for this site. Load it from the pause menu (Esc).', '');
  document.getElementById('loading').style.display = 'none';
  document.getElementById('begin').style.display = 'inline-block';
  setSpeed(1);
  frame();
}