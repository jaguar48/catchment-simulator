// ════════════════════════════════════════════════════════════════════════════
//  WEATHER
//  Where a simulated month's rainfall actually comes from.
//
//  The model has two modes, and the difference matters:
//
//  SYNTHETIC (the original behaviour). Twelve monthly normals replayed every
//  year, scaled by an invented multi-year drought cycle from fbm noise. The
//  droughts are plausible but fictional — the model is making up its own bad
//  years. Fine for a game, not defensible as a claim about a real place.
//
//  HISTORICAL. A real recorded series for this coordinate: CHIRPS monthly
//  rainfall, 1981 to present. Year 3 of a run IS 1984 at that location, with
//  the drought that actually happened. Nothing is invented, so the model's
//  response can be checked against what the real land did.
//
//  A site with no history falls back to synthetic automatically, so authored
//  sites and unfetched pins behave exactly as before.
// ════════════════════════════════════════════════════════════════════════════

// Wrap a run year onto the historical record. A 40-year run against a 44-year
// record plays it straight through; a longer run wraps and repeats. `offset`
// lets a level start at a chosen year (e.g. begin in 1983 to walk into the
// 1984 Sahel drought) instead of always at the start of the record.
function recordYear(history, runYear, offset = 0) {
  const n = history.monthlyRain.length;
  if (!n) return null;
  const idx = (offset + runYear) % n;
  return {
    index: idx,
    calendarYear: (history.startYear || 0) + idx,
    rain: history.monthlyRain[idx],
    temp: history.monthlyTemp ? history.monthlyTemp[idx] : null,
  };
}

// Long-term mean for a month across the whole record. Used to express a given
// year as an anomaly, which is what makes a drought legible to the player:
// "1984 · 46% of normal" says far more than a raw millimetre figure.
function monthNormal(history, month) {
  const rows = history.monthlyRain;
  let sum = 0;
  for (const r of rows) sum += r[month];
  return sum / rows.length;
}

export class Weather {
  // `site` is a resolved site descriptor. If it carries `history`, this runs in
  // historical mode; otherwise it reproduces the original synthetic behaviour.
  constructor(site, { startOffset = 0 } = {}) {
    this.site = site;
    this.history = site.history || null;
    this.startOffset = startOffset;
    this.mode = this.history ? 'historical' : 'synthetic';

    if (this.history) {
      // Precompute per-month normals once, for anomaly reporting.
      this.normals = Array.from({ length: 12 }, (_, m) => monthNormal(this.history, m));
      this.recordLength = this.history.monthlyRain.length;
    } else {
      this.normals = site.monthlyRain.slice();
      this.recordLength = 0;
    }
  }

  // Rainfall in mm for a given (runYear, month). In historical mode this is a
  // measured value. In synthetic mode the caller still applies its own drought
  // factor, so we return the plain normal and leave that behaviour untouched.
  rainFor(runYear, month) {
    if (!this.history) return this.site.monthlyRain[month];
    const yr = recordYear(this.history, runYear, this.startOffset);
    return yr ? yr.rain[month] : this.site.monthlyRain[month];
  }

  // What year of the real record are we in, and how does it compare to normal?
  // Returns null in synthetic mode — there is no real year to name.
  contextFor(runYear) {
    if (!this.history) return null;
    const yr = recordYear(this.history, runYear, this.startOffset);
    if (!yr) return null;
    const annual = yr.rain.reduce((a, b) => a + b, 0);
    const normalAnnual = this.normals.reduce((a, b) => a + b, 0);
    return {
      calendarYear: yr.calendarYear,
      annual: Math.round(annual),
      normalAnnual: Math.round(normalAnnual),
      anomaly: normalAnnual > 0 ? annual / normalAnnual : 1,   // 1.0 = normal
    };
  }

  // Drought severity 0..1 derived from the REAL record, for the parts of the
  // model that want a scalar stress signal. In synthetic mode the caller keeps
  // using its own fbm cycle; this returns null so nothing silently changes.
  droughtFor(runYear) {
    const ctx = this.contextFor(runYear);
    if (!ctx) return null;
    // A year at 100% of normal is no drought; 40% or below is total.
    return Math.max(0, Math.min(1, (1 - ctx.anomaly) / 0.6));
  }
}
