import { TREATMENTS, polygonArea, zoneStats, prognosis,
         RESOURCES, RESOURCE_KEYS, scaleCost, canAfford, shortfall } from '../game/treatments.js';
import { GUIDANCE, currentStep } from '../config/guidance.js';
import { clamp } from '../sim/util.js';
import { MONTHS } from '../config/sites.js';

const el = id => document.getElementById(id);

export class HUD {
  constructor(biome, site, handlers) {
    this.biome = biome;
    this.site = site;
    this.handlers = handlers;
    this.lastToast = {};

    el('title').textContent = biome.name;
    el('subtitle').textContent = biome.subtitle;
    el('blurb').textContent = biome.blurb;
    el('siteName').textContent = site.name.split(',')[0];
    el('siteCoords').textContent =
      `${site.lat.toFixed(2)}°${site.lat >= 0 ? 'N' : 'S'} ` +
      `${Math.abs(site.lon).toFixed(2)}°${site.lon >= 0 ? 'E' : 'W'}`;
    document.title = `Catchment — ${biome.name}`;

    this.buildTools();
    this.buildObjectives();
    this.guide = GUIDANCE[biome.id] || null;
    this.buildPlan();
    this.lastAdvice = null;
    this.bindTabs();

    el('apply').addEventListener('click', () => handlers.apply());
    el('cancel').addEventListener('click', () => handlers.cancel());
    el('begin').addEventListener('click', () => handlers.begin());
    this.defaultHint();
  }

  bindTabs() {
    document.querySelectorAll('.tab').forEach(t => {
      t.addEventListener('click', () => this.showTab(t.dataset.tab));
    });
  }

  showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
    document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('on', p.dataset.pane === name));
  }

  buildSpeciesPicker(species) {
    const sel = document.getElementById('speciesPick');
    if (!sel) return;
    sel.innerHTML = '<option value="">Auto — best suited to each cell</option>' +
      species.map(s => {
        const traits = s.form === 'tree'
          ? `${s.rootDepth} m roots · drought ${Math.round(s.droughtTol * 100)}%` +
            (s.nFix > 0 ? ' · fixes N' : '')
          : `${s.lifespan <= 1 ? 'annual' : 'perennial'} · palatability ${Math.round(s.palatability * 100)}%`;
        return `<option value="${s.id}" data-form="${s.form}">${s.name} — ${traits}</option>`;
      }).join('');
    sel.addEventListener('change', () => { this.handlers.chooseSpecies(sel.value || null); });
  }

  showSpeciesPicker(tool) {
    const wrap = document.getElementById('speciesWrap');
    if (!wrap) return;
    const wanted = tool === 'seed' ? 'grass' : (tool === 'plant' || tool === 'propagule') ? 'tree' : null;
    wrap.classList.toggle('hidden', !wanted);
    if (!wanted) return;
    for (const opt of document.getElementById('speciesPick').options)
      if (opt.value) opt.hidden = opt.dataset.form !== wanted &&
        !(wanted === 'grass' && opt.dataset.form === 'shrub');
  }

  buildTools() {
    const wrap = el('toolList');
    wrap.innerHTML = '';
    this.biome.treatments.forEach((id, k) => {
      const t = TREATMENTS[id];
      const b = document.createElement('button');
      b.className = 'tool';
      b.dataset.tool = id;
      b.innerHTML =
        `<span class="row"><span class="tname">${t.name}</span>` +
        `<span class="cost">${t.rate}/ha</span></span>` +
        `<span class="tsub">${t.sub}</span>` +
        `<span class="chips">` + RESOURCE_KEYS
          .filter(k => (t.cost?.[k] || 0) > 0)
          .map(k => `<span class="chip chip-${k}">${RESOURCES[k].short} ${t.cost[k]}</span>`)
          .join('') + `</span>` +
        `<span class="trule">${t.rule}</span>`;
      b.addEventListener('click', () => this.handlers.selectTool(id));
      wrap.appendChild(b);
    });
  }

  // The ordered sequence, with the reason for each step. Order is the whole
  // point of a restoration plan, and a palette of treatments with no stated
  // order is the main reason the system reads as opaque.
  buildPlan() {
    if (!this.guide) return;
    const rule = el('planRule');
    if (rule) rule.textContent = this.guide.rule;
    const wrap = el('planSteps');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const s of this.guide.buildOrder) {
      const d = document.createElement('div');
      d.className = 'planstep';
      d.id = 'plan-' + s.step;
      d.innerHTML = `<span class="num">${s.step}</span>` +
        `<span><span class="pact">${s.action}</span>` +
        `<span class="ptip">${s.tip}</span></span>`;
      wrap.appendChild(d);
    }
  }

  updatePlan(stats) {
    if (!this.guide) return;
    const now = currentStep(this.biome.id, stats);
    for (const s of this.guide.buildOrder) {
      const node = el('plan-' + s.step);
      if (!node) continue;
      let done = false;
      try { done = !!s.done(stats); } catch { done = false; }
      node.classList.toggle('done', done);
      node.classList.toggle('now', !!now && now.step === s.step);
    }

    // the advisor speaks to the step actually in front of the player
    const say = now
      ? `Next: ${now.action.toLowerCase()}. ${now.tip}`
      : 'Every step in the plan is met. Hold the site and keep sampling to prove it.';
    if (say !== this.lastAdvice) {
      this.lastAdvice = say;
      const box = el('advisor');
      if (box && this.guide.advisor) {
        box.classList.remove('hidden');
        el('advInitials').textContent = this.guide.advisor.initials;
        el('advName').textContent = this.guide.advisor.name;
        el('advRole').textContent = this.guide.advisor.role;
        el('advSay').textContent = say;
      }
    }
  }

  buildObjectives() {
    const wrap = el('objectives');
    wrap.innerHTML = '';
    for (const o of this.biome.objectives) {
      const d = document.createElement('div');
      d.className = 'obj';
      d.id = 'obj-' + o.id;
      d.innerHTML = `<span class="dot"></span>` +
        `<span class="objtext"><span class="objlabel">${o.label}</span>` +
        `<span class="objbar"><i id="objbar-${o.id}"></i></span>` +
        (o.impact ? `<span class="objimpact">${o.impact}</span>` : '') + `</span>`;
      wrap.appendChild(d);
    }
  }

  setTool(tool) {
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    if (tool) this.showTab('treat');
  }

  // ── the action bar: what you are about to do, what it costs, what it will
  //    actually achieve on this particular ground ──────────────────────────
  updateApply(perim, pools, fields, eco) {
    const bar = el('actionbar');
    if (!perim.pts.length) { bar.classList.add('hidden'); el('hint').style.opacity = 1; return; }
    bar.classList.remove('hidden');
    el('hint').style.opacity = 0;

    const closed = perim.closed;
    const ha = closed ? polygonArea(perim.pts) / 10000 : 0;
    const t = perim.tool ? TREATMENTS[perim.tool] : null;

    el('abTool').textContent = t ? t.name : (closed ? 'Choose a treatment' : 'Tracing perimeter');
    el('abMeta').textContent = closed
      ? `${ha.toFixed(2)} ha · ${perim.pts.length} vertices`
      : `${perim.pts.length} point${perim.pts.length === 1 ? '' : 's'} · Enter to close`;

    const note = el('abNote');
    const btn = el('apply');
    if (!closed || !t) {
      note.textContent = '';
      btn.disabled = true;
      return;
    }
    const cost = scaleCost(perim.tool, ha);
    const affordable = canAfford(cost, pools);
    const p = fields && eco ? prognosis(perim.tool, zoneStats(perim.pts, fields, eco), eco) : null;
    const colour = !affordable ? 'var(--rust)'
      : p ? (p.level === 'bad' ? 'var(--rust)' : p.level === 'warn' ? 'var(--ochre)' : 'var(--living)')
      : 'var(--dim)';
    note.style.color = colour;
    note.textContent = !affordable
      ? `Short of ${shortfall(cost, pools).join(' and ').toLowerCase()}.`
      : (p ? p.text : '');
    // the situational prognosis above states what THIS ground will do; below
    // it, the treatment's general outcome, so both "why" and "what" are on
    // screen at once rather than one replacing the other
    const outcome = el('abOutcome');
    if (outcome) outcome.textContent = t.desc || '';
    el('abMeta').textContent += ' · ' + RESOURCE_KEYS
      .filter(k => (cost[k] || 0) > 0)
      .map(k => `${cost[k]} ${RESOURCES[k].label.toLowerCase()}`).join(', ');
    btn.disabled = !affordable;
  }

  composition(eco) {
    const P = eco.plants, cells = P.total.length;
    const rows = [];
    for (const s of P.herbs) {
      const cv = P.cover.get(s.id);
      let sum = 0;
      for (let i = 0; i < cells; i += 3) sum += cv[i];
      rows.push({ name: s.name, v: (sum * 3) / cells });
    }
    const byTree = new Map();
    for (const t of P.trees) byTree.set(t.sp.name, (byTree.get(t.sp.name) || 0) + 1);
    el('composition').innerHTML =
      rows.filter(r => r.v > 0.002).sort((a, b) => b.v - a.v)
        .map(r => `<div class="sp"><span>${r.name}</span><span class="mono">${(r.v * 100).toFixed(1)}%</span></div>`)
        .join('') +
      [...byTree.entries()].sort((a, b) => b[1] - a[1])
        .map(([n, c]) => `<div class="sp tree"><span>${n}</span><span class="mono">${c}</span></div>`).join('') ||
      '<div class="sp"><span>Nothing established</span><span class="mono">—</span></div>';
  }

  meter(name, value, text) {
    el('f-' + name).style.width = clamp(value * 100, 0, 100) + '%';
    el('v-' + name).textContent = text;
  }

  update(state, eco, survey, shadow) {
    const s = eco.stats;
    this.updatePlan(s);
    el('year').textContent = String(state.year).padStart(2, '0');
    el('season').textContent = (MONTHS[eco.month] || '—') +
      (eco.isWet ? ' · wet' : eco.isDry ? ' · dry' : '');
    el('rain').innerHTML = Math.round(this.site.monthlyRain[eco.month || 0]) + '<i>mm</i>';
    el('runoff').innerHTML = (eco.hydro
      ? (eco.hydro.runoff.reduce((a, v, i) => i % 7 ? a : a + v, 0) * 7 / eco.hydro.runoff.length)
      : 0).toFixed(1) + '<i>mm/h</i>';
    el('ponded').innerHTML = Math.round(s.ponded || 0) + '<i>m³</i>';
    el('funds').textContent = Math.round(state.funds);
    for (const k of RESOURCE_KEYS) {
      const node = el('res-' + k);
      if (node) node.textContent = Math.round(state[k] ?? 0);
    }

    this.meter('cover', s.cover, Math.round(s.cover * 100) + '%');
    this.meter('moist', s.moist, Math.round(s.moist * 100) + '%');
    this.meter('soil', s.soil / 1.2, s.soil.toFixed(2) + ' m');
    this.meter('bio', s.bio, Math.round(s.bio * 100));

    el('stateName').textContent = s.state;
    el('stateNote').textContent = s.note;
    el('crustv').textContent = Math.round(s.crust * 100) + '%';
    const cons = el('consent');
    cons.textContent = Math.round(s.consent * 100) + '%';
    cons.style.color = s.consent < 0.4 ? 'var(--rust)' : s.consent < 0.7 ? 'var(--ochre)' : 'var(--living)';
    el('stock').textContent = s.stock + ' head';
    el('wild').textContent = s.wild ? s.wild + ' head' : 'none';
    // With a real weather record, name the actual year and how far it sits from
    // normal. "1984 · 45%" tells the player far more than "drought" alone, and
    // it is a claim the record can be checked against.
    if (s.yearContext) {
      const c = s.yearContext;
      el('droughtv').textContent = `${c.calendarYear} · ${Math.round(c.anomaly * 100)}%`;
      el('droughtv').style.color = c.anomaly < 0.75 ? 'var(--rust)' : 'var(--bone)';
      this.renderRecord(s);
    } else {
      el('droughtv').textContent = s.drought > 0.45 ? 'drought' : 'normal';
      el('droughtv').style.color = s.drought > 0.45 ? 'var(--rust)' : 'var(--bone)';
    }
    el('fuelv').textContent = Math.round(s.fuel * 100) + '%';
    const fire = el('fireState');
    fire.textContent = s.burning ? `${s.burning} cells alight` : 'none';
    fire.style.color = s.burning ? 'var(--rust)' : 'var(--bone)';

    for (const o of this.biome.objectives) {
      const node = el('obj-' + o.id);
      const met = o.test(s);
      if (node) node.classList.toggle('done', met);
      const bar = el('objbar-' + o.id);
      if (bar && o.progress) {
        let p = 0;
        try { p = o.progress(s); } catch { p = 0; }
        bar.style.width = Math.max(0, Math.min(1, p)) * 100 + '%';
      }
    }

    if (survey) {
      const est = survey.currentEstimate(state.year);
      el('sampleN').textContent = est.n;
      el('sampleEst').textContent = est.n
        ? `${(est.mean * 100).toFixed(1)}% ±${(est.ci * 100).toFixed(1)}` : '—';
      el('credibility').textContent = Math.round(survey.credibility * 100) + '%';
    }
    if (shadow) {
      const u = shadow.stats;
      el('cfTreated').textContent = (s.cover * 100).toFixed(1) + '%';
      el('cfUntreated').textContent = (u.cover * 100).toFixed(1) + '%';
      const delta = (s.cover - u.cover) * 100;
      const node = el('cfDelta');
      // Until something has actually been done to the ground, any gap between
      // the two runs is stochastic drift rather than the player's doing, so it
      // is not attributed to them.
      if (!state.applied) {
        node.textContent = 'nothing done yet';
        node.style.color = 'var(--faint)';
      } else {
        node.textContent = (delta >= 0 ? '+' : '') + delta.toFixed(1) + ' pts';
        node.style.color = delta >= 0 ? 'var(--living)' : 'var(--rust)';
      }
      el('cfLoss').textContent = `${s.loss.toFixed(1)} / ${u.loss.toFixed(1)}`;
    }
    this.composition(eco);
  }

  // Draw the years already lived through, against this site's own normal.
  // Deliberately shows the past only: seeing the coming drought would remove
  // the judgement under uncertainty that the simulation is actually about.
  renderRecord(s) {
    const c = s.yearContext;
    if (!c) return;
    const box = document.getElementById('record');
    if (!box) return;
    box.hidden = false;

    this._record = this._record || [];
    const yr = c.calendarYear;
    // One entry per year, replacing the current year as it updates in place.
    const last = this._record[this._record.length - 1];
    if (!last || last.year !== yr) this._record.push({ year: yr, anomaly: c.anomaly });
    else last.anomaly = c.anomaly;

    const bars = document.getElementById('recBars');
    bars.innerHTML = this._record.map((e, i) => {
      const cls = e.anomaly < 0.55 ? 'fail' : e.anomaly < 0.85 ? 'dry'
                : e.anomaly > 1.2 ? 'wet' : '';
      const h = Math.max(2, Math.min(30, Math.round(e.anomaly * 20)));
      const now = i === this._record.length - 1 ? ' now' : '';
      return `<i class="${cls}${now}" style="height:${h}px" title="${e.year}: ${Math.round(e.anomaly * 100)}% of normal"></i>`;
    }).join('');

    const dry = this._record.filter(e => e.anomaly < 0.85).length;
    document.getElementById('record').querySelector('.rec-now').textContent =
      `${yr} · ${dry} dry of ${this._record.length}`;
  }

  log(html, kind = '') {
    const d = document.createElement('div');
    d.className = 'entry ' + kind;
    d.innerHTML = html;
    const log = el('log');
    log.prepend(d);
    while (log.children.length > 8) log.lastChild.remove();
  }

  // Toasts are for things that happen TO you: a drought, a fire, a cut fence.
  toast(text, kind = '', key = null) {
    if (key) {
      const now = performance.now();
      if (this.lastToast[key] && now - this.lastToast[key] < 12000) return;
      this.lastToast[key] = now;
    }
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.innerHTML = text;
    el('toasts').appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 4200);
  }

  hint(html) { el('hint').innerHTML = html; }

  defaultHint() {
    el('hint').innerHTML =
      'Click ground to trace · <kbd>Enter</kbd> close · <kbd>WASD</kbd> pan · <kbd>QE</kbd> turn · ' +
      '<kbd>F</kbd> walk · <kbd>V</kbd> views · <kbd>⇧Q</kbd> quadrat · <kbd>T</kbd> transect · <kbd>H</kbd> hide';
  }
}