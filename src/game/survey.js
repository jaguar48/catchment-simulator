import { clamp } from '../sim/util.js';

// ════════════════════════════════════════════════════════════════════════════
//  MEASUREMENT
//  You are not paid for what the simulation knows. You are paid for what you
//  can demonstrate. Payments run off surveyed estimates, and estimates carry
//  real sampling error — so a thin survey under-claims a genuine recovery, and
//  a biased one over-claims and gets caught at audit.
// ════════════════════════════════════════════════════════════════════════════

export class SurveyProgramme {
  constructor(fields, plants, eco) {
    this.F = fields; this.P = plants; this.eco = eco;
    this.records = [];        // every quadrat ever read
    this.transects = [];
    this.lastAudit = 0;
    this.credibility = 0.6;   // trust built by consistent, honest sampling
  }

  // One quadrat: a single cell read, with observer error
  readQuadrat(x, z) {
    const F = this.F, P = this.P;
    const i = F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z)));
    const trueCover = P.total[i];
    const trueCrust = P.crust[i];
    const err = (Math.random() - 0.5) * 0.12;           // ocular estimate error
    const rec = {
      x, z, i, year: this.eco.yearStamp || 0,
      cover: clamp(trueCover + err, 0, 1),
      crust: clamp(trueCrust + err * 0.6, 0, 1),
      species: {},
    };
    for (const s of P.herbs) {
      const v = P.cover.get(s.id)[i];
      if (v > 0.01) rec.species[s.id] = clamp(v + (Math.random() - 0.5) * 0.06, 0, 1);
    }
    this.records.push(rec);
    if (this.records.length > 4000) this.records.shift();
    return rec;
  }

  // A transect: a line of quadrats at fixed interval, the standard method
  runTransect(a, b, quadrats = 12) {
    const pts = [];
    for (let k = 0; k < quadrats; k++) {
      const t = quadrats === 1 ? 0.5 : k / (quadrats - 1);
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      pts.push(this.readQuadrat(x, z));
    }
    const transect = { a, b, pts, year: this.eco.yearStamp || 0 };
    this.transects.push(transect);
    return this.summarise(pts);
  }

  // Mean, standard error and 95% interval — the numbers a payment body wants
  summarise(recs) {
    const n = recs.length;
    if (!n) return { n: 0, mean: 0, se: 0, ci: 0 };
    const mean = recs.reduce((a, r) => a + r.cover, 0) / n;
    const varr = n > 1
      ? recs.reduce((a, r) => a + (r.cover - mean) ** 2, 0) / (n - 1)
      : 0;
    const se = Math.sqrt(varr / n);
    return { n, mean, se, ci: se * 1.96, sd: Math.sqrt(varr) };
  }

  // Everything sampled within the last few years, as the current estimate
  currentEstimate(currentYear, window = 3) {
    const recent = this.records.filter(r => currentYear - r.year <= window);
    return this.summarise(recent);
  }

  // Payment is made on the LOWER confidence bound: sample badly and you are
  // paid for the worst case your data can rule out.
  claim(currentYear) {
    const est = this.currentEstimate(currentYear);
    if (est.n < 6) {
      return { paid: 0, est, reason: 'Insufficient sampling. No verifiable claim.' };
    }
    const lower = Math.max(0, est.mean - est.ci);
    const truth = this.P.ecosystemState().cover;
    // audit: a claim far above reality costs credibility
    const overclaim = lower - truth;
    if (overclaim > 0.06) {
      this.credibility = clamp(this.credibility - 0.25, 0, 1);
      return { paid: 0, est, reason: 'Audit failed. The claim exceeded field reality.' };
    }
    this.credibility = clamp(this.credibility + 0.05, 0, 1);
    const rate = 5200;                       // per unit cover per year, verified
    const paid = Math.round(lower * rate * this.credibility);
    return { paid, est, lower, truth, reason: null };
  }
}
