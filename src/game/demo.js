// ════════════════════════════════════════════════════════════════════════════
//  DEMO
//  Plays the site itself: reads the ground, picks blocks that need work, and
//  applies the treatments in the order that actually works, while the camera
//  moves between them. It runs the real simulation through the real treatment
//  code — there is no scripted outcome, so it can and does go badly in a
//  drought.
// ════════════════════════════════════════════════════════════════════════════

import { scaleCost, TREATMENTS, applyTreatment, zoneStats } from './treatments.js';

export class Demo {
  constructor(biome, fields, eco, species, deps) {
    this.biome = biome;
    this.F = fields;
    this.eco = eco;
    this.species = species;
    this.d = deps;                 // { hud, terrain, veg, rig, people, analysis, state }
    this.active = false;
    this.cool = 0;
    this.plan = this.buildPlan();
    this.stepIndex = 0;
  }

  // The order a restoration is actually sequenced in, per site
  buildPlan() {
    if (this.biome.demoPlan) return this.biome.demoPlan;
    if (this.biome.id === 'delta') return ['clear', 'propagule', 'channel', 'clear', 'propagule', 'fence'];
    if (this.biome.id === 'rainforest') return ['weed', 'plant', 'firebreak', 'weed', 'plant', 'seed'];
    return ['rip', 'seed', 'fence', 'bund', 'rip', 'seed', 'fence', 'plant', 'pond'];
  }

  toggle() {
    this.active = !this.active;
    this.d.hud.log(this.active
      ? 'Demonstration running. It plays the real simulation, so it can still fail.'
      : 'Demonstration stopped.', this.active ? 'good' : '');
    return this.active;
  }

  // Find a block worth treating, by reading the field the treatment cares about
  pickBlock(tool) {
    const F = this.F, P = this.eco.plants;
    const score = i => {
      if (tool === 'rip') return P.crust[i];
      if (tool === 'seed') return (1 - P.crust[i]) * (1 - P.total[i]) * (F.soil[i] + 0.2);
      if (tool === 'fence') return P.total[i] * (F.fenced[i] ? 0 : 1);
      if (tool === 'bund') return F.slope[i] * (1 - P.total[i]);
      if (tool === 'pond' || tool === 'channel') return Math.log(F.acc[i] + 1) * (1 - F.slope[i] * 4);
      if (tool === 'plant' || tool === 'propagule') return F.moist[i] * (1 - P.crust[i]);
      if (tool === 'clear' || tool === 'weed') {
        let inv = 0;
        for (const s of P.herbs) if (s.invasive) inv += P.cover.get(s.id)[i];
        return inv;
      }
      if (tool === 'firebreak') return this.eco.fire.fuel[i];
      if (tool === 'lime') return F.salt[i] * (1 - P.total[i]);
      if (tool === 'rewet') return (1 - F.moist[i]) * (F.rewet[i] ? 0 : 1);
      if (tool === 'herd') return (F.park[i] ? 0 : 1) * (0.3 + P.total[i]);
      if (tool === 'protect') {
        // where the host trees stand thickest
        return F.shade[i] * (F.guard[i] > 0.3 ? 0 : 1);
      }
      return Math.random();
    };

    let best = -Infinity, bc = 0, br = 0;
    const step = 4;
    for (let r = 6; r < F.N - 6; r += step) for (let c = 6; c < F.N - 6; c += step) {
      // score a small window, so the block is coherent rather than one hot cell
      let sum = 0;
      for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++)
        sum += score(F.idx(c + dc, r + dr));
      if (sum > best) { best = sum; bc = c; br = r; }
    }

    const x = F.worldX(bc), z = F.worldZ(br);
    const half = F.CELL * 5;
    return [
      { x: x - half, z: z - half }, { x: x + half, z: z - half },
      { x: x + half, z: z + half }, { x: x - half, z: z + half },
    ].map(p => ({ x: p.x, z: p.z, y: F.groundY(p.x, p.z) }));
  }

  update(dt) {
    if (!this.active) return;
    this.cool -= dt;
    if (this.cool > 0) return;
    this.cool = 4.5;

    const tool = this.plan[this.stepIndex % this.plan.length];
    this.stepIndex++;

    const pts = this.pickBlock(tool);
    const hectares = 1.2;
    // the same per-hectare price the player pays (there is no `rate` field;
    // reading one made the demo's cost NaN, and then the budget NaN)
    const cost = scaleCost(tool, hectares).funds || 0;
    if (cost > this.d.state.funds) {
      this.d.hud.log('Demonstration is out of funds, and waits for the next payment.', 'bad');
      this.cool = 9;
      return;
    }
    this.d.state.funds -= cost;

    const res = applyTreatment(tool, pts, this.F, this.eco, this.species);
    this.d.perim.markZone(pts, tool);
    if (res.reshaped) this.d.terrain.refreshGeometry();
    this.d.terrain.paint();
    this.d.veg.rebuildHerbs(this.d.rig.camera);
    this.d.people.sendCrew(pts, tool, res.hectares);

    this.d.hud.log(`<b>Demo</b> · ${TREATMENTS[tool].name} · ` +
      (res.changes.length ? res.changes.join(' · ') : 'no effect here'),
      res.nothingHappened ? 'bad' : 'good');

    // move the camera to watch the work
    const c = pts.reduce((a, p) => ({ x: a.x + p.x / 4, z: a.z + p.z / 4 }), { x: 0, z: 0 });
    const S = this.F.SIZE;
    const a = Math.random() * Math.PI * 2;
    this.d.rig.flyTo(
      [c.x + Math.cos(a) * S * 0.13, this.F.groundY(c.x, c.z) + S * 0.075, c.z + Math.sin(a) * S * 0.13],
      [c.x, 0, c.z], 3200);
  }
}
