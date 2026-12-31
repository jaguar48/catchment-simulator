// ════════════════════════════════════════════════════════════════════════════
//  ANALYSIS
//  A yearly record of the indicators, plotted against the counterfactual. This
//  is the panel that answers whether a decade of work made any difference, as
//  opposed to whether the last rains were good.
// ════════════════════════════════════════════════════════════════════════════

export const OVERLAYS = [
  { id: 0, name: 'Surface',            note: 'The ground as it appears' },
  { id: 1, name: 'Soil moisture',      note: 'Rooting-zone water, fraction of capacity' },
  { id: 2, name: 'Surface sealing',    note: 'Crust: red sheds rain, green takes it' },
  { id: 3, name: 'Vegetation cover',   note: 'Combined herb and shrub cover' },
  { id: 4, name: 'Flow accumulation',  note: 'Where runoff concentrates, log scale' },
  { id: 5, name: 'Soil depth',         note: 'What erosion has left behind' },
  { id: 6, name: 'Cured fuel',         note: 'What a fire would carry' },
  { id: 7, name: 'Salinity',           note: 'Porewater salt, coastal sites' },
];

export class Analysis {
  constructor() {
    this.history = [];      // one entry per completed year
    this.overlay = 0;
    this.visible = false;
  }

  record(year, stats, shadowStats) {
    this.history.push({
      year,
      cover: stats.cover,
      canopy: stats.canopy,
      crust: stats.crust,
      moist: stats.moist,
      loss: stats.loss,
      bio: stats.bio, rich:stats.diversity?.rich,effective:stats.diversity?.effective,wild:stats.wild,stock:stats.stock,
      consent: stats.consent,
      cfCover: shadowStats.cover,
      cfLoss: shadowStats.loss,
    });
    if (this.visible) this.draw();
  }

  toggle() {
    this.visible = !this.visible;
    document.getElementById('analysis').classList.toggle('hidden', !this.visible);
    if (this.visible) this.draw();
    return this.visible;
  }

  cycleOverlay(dir = 1) {
    this.overlay = (this.overlay + dir + OVERLAYS.length) % OVERLAYS.length;
    const o = OVERLAYS[this.overlay];
    const box = document.getElementById('overlaybox');
    box.classList.toggle('hidden', this.overlay === 0);
    if (this.overlay > 0) {
      document.getElementById('overlayName').textContent = o.name;
      document.getElementById('overlayNote').textContent = o.note;
    }
    return o;
  }

  draw() {
    const cv = document.getElementById('chart');
    if (!cv) return;
    const dpr = Math.min(devicePixelRatio, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 30, r: 8, t: 10, b: 18 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const n = Math.max(this.history.length, 2);
    const x = k => pad.l + (k / (n - 1)) * iw;
    const y = v => pad.t + (1 - v) * ih;

    // frame and gridlines at 25% intervals
    ctx.strokeStyle = 'rgba(220,200,165,0.14)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = pad.t + (g / 4) * ih;
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
      ctx.fillStyle = 'rgba(154,144,131,0.85)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(String(100 - g * 25), 6, gy + 3);
    }

    if (this.history.length < 2) {
      ctx.fillStyle = 'rgba(154,144,131,0.9)';
      ctx.font = '11px "Space Grotesk", sans-serif';
      ctx.fillText('Recording. One point per year.', pad.l + 6, pad.t + ih / 2);
      return;
    }

    const line = (key, colour, dashed = false) => {
      ctx.beginPath();
      ctx.strokeStyle = colour;
      ctx.lineWidth = dashed ? 1.4 : 1.8;
      ctx.setLineDash(dashed ? [4, 3] : []);
      this.history.forEach((d, k) => {
        if(d[key]==null)return;
        const v = Math.max(0, Math.min(1, d[key]));
        k ? ctx.lineTo(x(k), y(v)) : ctx.moveTo(x(k), y(v));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // treated versus untreated is the comparison that matters
    line('cfCover', 'rgba(198,85,60,0.9)', true);
    line('cover', '#8FBF5F');
    line('canopy', '#4FA8C4');
    line('crust', '#D9A441');

    const last = this.history[this.history.length - 1];
    const delta = (last.cover - last.cfCover) * 100;
    ctx.fillStyle = 'rgba(237,230,214,0.95)';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(last.cfCover==null?'Reference restarts at load':`yr ${last.year}   Δ vs reference ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pts`,
                 pad.l + 4, h - 5);
  }

  // Everything measured, as a CSV a spreadsheet or R can read
  exportCSV(survey) {
    const rows = [['year', 'x', 'z', 'cover_est', 'crust_est']];
    for (const r of survey.records)
      rows.push([r.year, r.x.toFixed(2), r.z.toFixed(2), r.cover.toFixed(4), r.crust.toFixed(4)]);
    rows.push([]);
    rows.push(['year', 'cover', 'canopy', 'crust', 'moisture', 'soil_loss_t_ha',
               'habitat_score_fraction', 'consent', 'counterfactual_cover','plant_richness','effective_ground_species','wild_grazers','livestock']);
    for (const d of this.history)
      rows.push([d.year, d.cover.toFixed(4), d.canopy.toFixed(4), d.crust.toFixed(4),
                 d.moist.toFixed(4), d.loss.toFixed(3), d.bio.toFixed(4),
                 d.consent.toFixed(3), d.cfCover?.toFixed(4)??'',d.rich,d.effective?.toFixed(3),d.wild,d.stock]);
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `catchment-data-year-${this.history.length}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
