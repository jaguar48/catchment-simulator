import { Fields } from './fields.js';
import { Ecology } from './ecology.js';

// ════════════════════════════════════════════════════════════════════════════
//  COUNTERFACTUAL
//  A shadow copy of the same land, started from the identical state, receiving
//  the identical weather, and left completely alone. It answers the only
//  question that actually scores a restoration: what would have happened here
//  if you had done nothing?
// ════════════════════════════════════════════════════════════════════════════

export class Counterfactual {
  constructor(biome, species, sourceFields) {
    // The shadow shares the generated terrain but owns every field array, so
    // treating the real site cannot reach into it.
    this.fields = sourceFields.clone();
    this.eco = new Ecology(this.fields, biome, species);

  }

  step(dt,t) { this.eco.step(dt,t); }

  get stats() { return this.eco.stats; }
}
