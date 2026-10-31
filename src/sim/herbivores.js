import { clamp } from './util.js';

// ════════════════════════════════════════════════════════════════════════════
//  HERBIVORES AND THE PEOPLE WHO OWN THEM
//
//  Grazing is not a coefficient. Herds occupy space, walk to where the forage
//  is, eat the palatable species first and leave the rest, and concentrate
//  damage around water. Fencing does not delete that pressure — it displaces
//  it onto someone else's ground, which is why consent is a resource here.
// ════════════════════════════════════════════════════════════════════════════

// intake is in tropical livestock units: 1.0 eats roughly 3.6 t of dry matter
// a year, which at a standing crop of 4 t/ha is about 0.9 ha of full cover.
const HA_PER_TLU_YEAR = 0.9;
const STANDING_CROP = 4;         // t of dry matter per hectare at full cover

const KIND = {
  cattle: { name: 'Cattle',  intake: 1.0, selectivity: 0.75, browse: 0.15, range: 260, thirst: 1.0 },
  goat:   { name: 'Goats',   intake: 0.22, selectivity: 0.35, browse: 0.85, range: 190, thirst: 0.6 },
  gazelle:{ name: 'Dorcas gazelle', intake: 0.15, selectivity: 0.6, browse: 0.5, range: 420, thirst: 0.25, wild: true },
  oryx:   { name: 'Scimitar oryx', intake: 0.4, selectivity: 0.45, browse: 0.3, range: 600, thirst: 0.2, wild: true },
};

export class Grazing {
  constructor(fields, plants) {
    this.F = fields;
    this.plants = plants;
    this.herds = [];
    this.households = [];
    this.consent = 1;         // social licence, 0-1
    this.wildlife = [];

    const S = fields.SIZE;
    // Stocking is set from the area, at a rate typical of communal dryland
    // rangeland rather than picked out of the air.
    this.hectares = (S * S) / 10000;
    const totalHead = Math.max(6, Math.round(this.hectares * 0.3));
    const perHerd = Math.max(2, Math.round(totalHead / 6));
    // three pastoralist households working this land before you arrived
    for (let h = 0; h < 3; h++) {
      const hx = (Math.random() - 0.5) * S * 0.7;
      const hz = (Math.random() - 0.5) * S * 0.7;
      const hh = { id: h, x: hx, z: hz, consent: 1, grievance: 0 };
      this.households.push(hh);
      for (let k = 0; k < 2; k++) {
        this.herds.push(this.makeHerd(k === 0 ? 'cattle' : 'goat', hx, hz, hh, perHerd));
      }
    }
  }

  makeHerd(kindId, x, z, household, head) {
    const k = KIND[kindId];
    return {
      kindId, kind: k, household,
      x: x + (Math.random() - 0.5) * 80, z: z + (Math.random() - 0.5) * 80,
      homeX: x, homeZ: z, head: head ?? (kindId === 'goat' ? 12 : 8),
      condition: 0.7, vx: 0, vz: 0,
    };
  }

  forageAt(x, z) {
    const F = this.F, P = this.plants;
    const i = F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z)));
    let value = 0;
    for (const s of P.herbs) value += P.cover.get(s.id)[i] * s.palatability;
    return { i, value };
  }

  step(dt, yearFrac, ctx) {
    const F = this.F, P = this.plants, S = F.SIZE;
    const wet = ctx.isWet;

    // wild ungulates arrive as the range recovers, and leave when it fails
    const st = P.ecosystemState();
    const wildTarget = Math.floor(clamp((st.cover - 0.12) * 22, 0, 1) * 9);
    while (this.wildlife.length < wildTarget) {
      const kind = this.wildlife.length % 2 ? 'oryx' : 'gazelle';
      this.wildlife.push(this.makeHerd(kind, (Math.random() - 0.5) * S * 0.8,
        (Math.random() - 0.5) * S * 0.8, null, Math.max(3, Math.round(this.hectares * 0.02))));
    }
    while (this.wildlife.length > wildTarget) this.wildlife.pop();

    for (const herd of [...this.herds, ...this.wildlife]) {
      // walk uphill on the forage gradient, inside the home range
      let bestX = herd.x, bestZ = herd.z, best = -1;
      for (let a = 0; a < 7; a++) {
        const ang = Math.random() * Math.PI * 2;
        const d = 12 + Math.random() * 46;
        const nx = clamp(herd.x + Math.cos(ang) * d, -S / 2 + 10, S / 2 - 10);
        const nz = clamp(herd.z + Math.sin(ang) * d, -S / 2 + 10, S / 2 - 10);
        if (Math.hypot(nx - herd.homeX, nz - herd.homeZ) > herd.kind.range) continue;
        const f = this.forageAt(nx, nz);
        // fenced ground repels domestic stock; wildlife ignores fences
        const blocked = !herd.kind.wild && F.fenced[f.i] ? 1 : 0;
        const water = F.water[f.i] > 0.02 ? 0.25 * herd.kind.thirst : 0;
        const score = f.value + water - blocked * 5;
        if (score > best) { best = score; bestX = nx; bestZ = nz; }
      }
      const lerpK = Math.min(1, dt * 0.55);
      herd.x += (bestX - herd.x) * lerpK;
      herd.z += (bestZ - herd.z) * lerpK;

      // Eat across the ground the herd actually covers, not the single cell it
      // stands on: a herd of twenty spreads over a hectare or more, and the
      // offtake is selective by palatability. This is what drives the range
      // toward unpalatable shrubs under sustained pressure.
      const radius = Math.max(1, Math.round(Math.sqrt(herd.head) * 9 / F.CELL));
      const cc = Math.round(F.colAt(herd.x)), cr = Math.round(F.rowAt(herd.z));
      // demand in square metres of full cover: head x TLU x ha/TLU/yr
      const demand_m2 = herd.head * herd.kind.intake * HA_PER_TLU_YEAR * 10000 * yearFrac;
      let cells = 0;
      const patch = [];
      for (let dr = -radius; dr <= radius; dr++) for (let dc = -radius; dc <= radius; dc++) {
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= F.N || nr >= F.N) continue;
        if (Math.hypot(dc, dr) > radius) continue;
        const j = F.idx(nc, nr);
        if (!herd.kind.wild && F.fenced[j]) continue;   // stock cannot enter
        patch.push(j);
        cells++;
      }
      if (cells > 0) {
        // spread the demand over the ground the herd covers, in cover units
        const cellArea = F.CELL * F.CELL;
        const demand = demand_m2 / (cells * cellArea);
        let taken = 0;
        for (const j of patch) {
          for (const s of P.herbs) {
            const cv = P.cover.get(s.id);
            const wanted = s.form === 'shrub' ? herd.kind.browse : 1;
            const pull = demand * s.palatability * wanted *
                         (0.4 + herd.kind.selectivity * s.palatability);
            const eat = Math.min(cv[j], pull);
            cv[j] -= eat;
            taken += eat;
          }
          // trampling seals the surface where stock concentrate
          P.crust[j] = clamp(P.crust[j] + herd.head * 0.00025 * yearFrac / cells * 40, 0, 1);
        }
        const need = demand_m2 / (F.CELL * F.CELL);
        herd.condition = clamp(herd.condition +
          (taken > need * 0.5 ? 0.6 : -0.9) * yearFrac, 0, 1);
      } else {
        // fenced out of its own range: condition falls, and so does consent
        herd.condition = clamp(herd.condition - 0.7 * yearFrac, 0, 1);
      }

      // herds grow in good years and are sold or die in bad ones
      if (wet && herd.condition > 0.6) herd.head += herd.head * 0.22 * yearFrac;
      if (herd.condition < 0.25) herd.head -= herd.head * 0.5 * yearFrac;
      herd.head = clamp(herd.head, 2, Math.max(20, this.hectares * 0.9));
    }
    P.recomputeTotals();

    // ── consent ───────────────────────────────────────────────────────────
    // Every hectare fenced is forage taken from someone. If their animals lose
    // condition and nothing is offered in return, the fences start coming down.
    let fencedCells = 0;
    for (let i = 0; i < F.fenced.length; i++) if (F.fenced[i]) fencedCells++;
    this.fencedShare = fencedCells / F.fenced.length;

    const meanCondition = this.herds.reduce((a, h) => a + h.condition, 0) /
                          Math.max(1, this.herds.length);
    const pressure = this.fencedShare * 2.2 + (1 - meanCondition) * 0.8;
    this.consent = clamp(this.consent + (0.55 - pressure) * yearFrac * 0.5, 0, 1);

    this.breaches = 0;
    if (this.consent < 0.35 && Math.random() < yearFrac * (0.4 - this.consent)) {
      // fences get cut where they hurt most: the best forage inside an exclosure
      let bestI = -1, bestV = 0;
      for (let i = 0; i < F.fenced.length; i += 7) {
        if (!F.fenced[i]) continue;
        let v = 0;
        for (const s of P.herbs) v += P.cover.get(s.id)[i] * s.palatability;
        if (v > bestV) { bestV = v; bestI = i; }
      }
      if (bestI >= 0) {
        const N = F.N, c0 = bestI % N, r0 = (bestI / N) | 0;
        for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) {
          const c = c0 + dc, r = r0 + dr;
          if (c < 0 || r < 0 || c >= N || r >= N) continue;
          F.fenced[F.idx(c, r)] = 0;
        }
        this.breaches = 1;
      }
    }
  }

  get stock() { return this.herds.reduce((a, h) => a + h.head, 0); }
  get wild()  { return this.wildlife.reduce((a, h) => a + h.head, 0); }
}

export { KIND };
