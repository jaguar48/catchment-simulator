import { TREATMENTS, polygonArea, zoneStats, prognosis,
         RESOURCES, RESOURCE_KEYS, scaleCost, canAfford, shortfall } from '../game/treatments.js';
import { GUIDANCE, currentStep } from '../config/guidance.js';
import { clamp } from '../sim/util.js';
import { MONTHS } from '../config/sites.js';
import { icon, hydrateIcons } from './icons.js';
import { SCENARIOS, SCENARIO_ORDER } from '../sim/climate.js';
import { paintScene } from './scenes.js';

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
    this.drawArrivalMap();
    el('siteName').textContent = site.name.split(',')[0];
    el('siteCoords').textContent =
      `${site.lat.toFixed(2)}°${site.lat >= 0 ? 'N' : 'S'} ` +
      `${Math.abs(site.lon).toFixed(2)}°${site.lon >= 0 ? 'E' : 'W'}`;
    document.title = `${biome.name}: Catchment`;

    this.buildClimate();
    hydrateIcons();
    this.buildIntroBrief();
    const area=document.createElement('p'),width=biome.terrain.size;
    area.textContent=(biome.extent?'Landscape':'Field')+' · '+(width/1000).toFixed(1)+' km across · '+(width**2/10000).toLocaleString('en')+' ha open for restoration';
    el('introBrief').prepend(area);
    if(biome.surveyedSurface&&!biome.atlasId){
      const note=document.createElement('p');
      note.textContent='Copernicus GLO-30 surface · simulated land use and habitats'+(biome.id==='kolyma'?' · Chersky climate, nearby lowland plot':'');
      el('introBrief').appendChild(note);
    }
    const pl = el('prLabel');
    if (pl) pl.textContent = biome.pressure?.label || 'Land use';

    this.buildTools();
    this.buildObjectives();
    this.guide = biome.atlasId?null:GUIDANCE[biome.id] || null;
    this.buildPlan();
    this.lastAdvice = null;
    this.bindTabs();

    this.fitRail();
    addEventListener('resize', () => this.fitRail());
    if (window.ResizeObserver && el('bottomleft')) new ResizeObserver(() => this.fitRail()).observe(el('bottomleft'));
    el('apply').addEventListener('click', () => handlers.apply());
    el('cancel').addEventListener('click', () => handlers.cancel());
    el('begin').addEventListener('click', () => handlers.begin());
    this.defaultHint();
  }

  // The left column holds four cards and the advisor sits under it. On a
  // short window they used to overlap; the column now ends above the advisor
  // and scrolls if there is more than fits.
  fitRail() {
    const rail = el('rail'), bl = el('bottomleft');
    if (!rail) return;
    const top = rail.getBoundingClientRect().top;
    const box = bl?.getBoundingClientRect();
    const floor = box && box.height > 0 ? box.top - 10 : innerHeight - 12;
    rail.style.maxHeight = Math.max(120, floor - top) + 'px';
    this.railFade();
  }

  railFade() {
    const rail = el('rail');
    if (!rail) return;
    if (!this._railScroll) { rail.addEventListener('scroll', () => this.railFade(), { passive: true }); this._railScroll = true; }
    rail.classList.toggle('more', rail.scrollTop + rail.clientHeight < rail.scrollHeight - 4);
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
    sel.innerHTML = '<option value="">Auto: best suited to each cell</option>' +
      species.map(s => {
        const traits = s.form === 'tree'
          ? `${s.rootDepth} m roots · drought ${Math.round(s.droughtTol * 100)}%` +
            (s.nFix > 0 ? ' · fixes N' : '')
          : `${s.lifespan <= 1 ? 'annual' : 'perennial'} · palatability ${Math.round(s.palatability * 100)}%`;
        return `<option value="${s.id}" data-form="${s.form}">${s.name}: ${traits}</option>`;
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

  // The level card before play: what is breaking the place, and what you are
  // asked to achieve, with where the bar sits against doing nothing.
  buildIntroBrief() {
    const box = el('introBrief');
    if (!box) return;
    const p = this.biome.pressure;
    box.innerHTML = this.climateBriefHTML() +
      (p ? `<div class="ib-pressure"><span class="ib-k">${icon('pressure')}What is breaking this place</span>
              <b>${p.label}</b><p>${(p.note || '').replace(/\s+/g, ' ')}</p></div>` : '') +
      `<div class="ib-objs"><span class="ib-k">What you are asked to achieve</span>` +
      this.biome.objectives.map(o => `<div class="ib-obj"><span class="ib-dot"></span><span>${o.label}` +
        (o.basis ? `<em>${o.basis}</em>` : '') + `</span></div>`).join('') + `</div>`;
  }

  // The arrival card carries a survey sheet of the site: contours from the
  // terrain the level is about to generate, with its coordinates.
  drawArrivalMap() {
    const cv = el('arriveArt'), cap = el('siteMapCap');
    if (!cv) return;
    requestAnimationFrame(() => {
      paintScene(cv, this.biome.id, this.biome, { detail: 1.6 });
      cv.classList.add('painted');
    });
    const s = this.site;
    if (cap && s) {
      const ns = `${Math.abs(s.lat).toFixed(2)}° ${s.lat >= 0 ? 'N' : 'S'}`;
      const ew = `${Math.abs(s.lon).toFixed(2)}° ${s.lon >= 0 ? 'E' : 'W'}`;
      cap.textContent = `${s.name}, ${ns} ${ew}`;
    }
  }

  // ── climate ─────────────────────────────────────────────────────────────
  // For sites with a warming trend: a scenario picker on the arrival card, a
  // live readout in the rail, and the story with its sources in its own tab.
  get warming() { return this.site.warming || null; }

  scenarioPicker() {
    const now = this.biome.scenario || 'today';
    return `<div class="scen" role="group" aria-label="Climate">` + SCENARIO_ORDER.map(id => {
      const sc = SCENARIOS[id];
      return `<button class="scen-b${id === now ? ' on' : ''}" data-scen="${id}" title="${sc.note}">` +
        `<b>${sc.label}</b><span class="mono">${sc.year}</span></button>`;
    }).join('') + `</div><p class="scen-note">${SCENARIOS[now].note}` +
      (this.biome.scenarioNotes?.[now] ? ` ${this.biome.scenarioNotes[now]}` : '') + `</p>`;
  }

  climateBriefHTML() {
    const c = this.biome.climate, w = this.warming;
    if (!c || !w) return '';
    const li = arr => arr.map(t => `<li>${t}</li>`).join('');
    return `<div class="ib-climate">
      <span class="ib-k">${icon('thermo')}Warming ${w.perDecade.toFixed(2)} °C a decade
        <em>(${w.basis})</em></span>
      <b class="ib-head">${c.headline}</b>
      <div class="ib-cols">
        <div class="ib-col worse"><span>Made worse</span><ul>${li(c.worse.slice(0, 2))}</ul></div>
        <div class="ib-col better"><span>Made better</span><ul>${li(c.better.slice(0, 2))}</ul></div>
      </div>
      <span class="ib-k">Play this place in</span>
      ${this.scenarioPicker()}
    </div>`;
  }

  buildClimate() {
    const c = this.biome.climate, w = this.warming;
    if (!w) return;
    el('climateCard')?.classList.remove('hidden');
    el('climateTab')?.classList.remove('hidden');
    const story = el('climateStory');
    if (story && c) {
      const li = arr => (arr || []).map(t => `<li>${t}</li>`).join('');
      const src = (c.sources || []).map(x => Array.isArray(x)
        ? `<li><a href="${x[1]}" target="_blank" rel="noopener">${x[0]}</a></li>` : `<li>${x}</li>`).join('');
      story.innerHTML =
        `<div class="cs-head">${c.headline}</div>` +
        `<div class="cs-trend"><b class="mono">${w.perDecade >= 0 ? '+' : ''}${w.perDecade.toFixed(2)} °C</b> per decade · ${w.basis}<em>${w.source}</em></div>` +
        `<span class="micro">Made worse</span><ul class="cs-list worse">${li(c.worse)}</ul>` +
        `<span class="micro">Made better</span><ul class="cs-list better">${li(c.better)}</ul>` +
        `<span class="micro">What people have done</span><ul class="cs-list people">${li(c.people)}</ul>` +
        `<span class="micro">Play it again in</span>${this.scenarioPicker()}` +
        `<span class="micro">Sources</span><ul class="cs-src">${src}<li>Site climate: ${this.site.source}</li></ul>` +
        `<p class="cs-foot">Lines marked (model) are what this simulation shows, not a citation.</p>`;
    }
    // switching scenario restarts the level in that climate
    document.addEventListener('click', e => {
      const b = e.target.closest?.('.scen-b');
      if (!b) return;
      const q = new URLSearchParams(location.search);
      q.set('climate', b.dataset.scen);
      location.search = q.toString();
    });
  }

  updateClimate(eco) {
    const s = eco.stats;
    if (!this.warming || !eco.cold) return;
    const sign = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
    el('clYear').textContent = s.calendarYear ?? '—';
    el('clAir').textContent = `${sign(eco.airT ?? 0)}°`;
    el('clWarm').textContent = `${sign(s.warming ?? 0)}°`;
    const cm = Math.round((s.snowDepth ?? 0) * 100);
    el('clSnow').textContent = cm > 0 ? `${cm} cm` : 'none';
    const then = eco.climate.normalGrowingDaysAt(1985);
    const gd = Math.round(s.growingDays ?? 0);
    const dd = then ? gd - then : 0;
    el('clSeason').innerHTML = `${gd} days` +
      (dd ? ` <i class="cl-vs">${dd > 0 ? '+' : '−'}${Math.abs(dd)} on 1985</i>` : '');
    el('clSeason').title = `Days above 5 °C. In the climate of 1985 this site had about ${then}.`;
    const rows = [];
    if (s.permafrostT !== undefined) {
      rows.push(['Ground temperature', `${sign(s.permafrostT)} °C`]);
      rows.push(['Summer thaw depth', `${Math.round(s.activeLayer * 100)} cm`]);
    } else if (s.pest !== undefined) {
      rows.push(['Moth outbreak', `${Math.round(s.pest * 100)}%`]);
      rows.push(['Generations a year', (s.generations ?? 0).toFixed(1)]);
    } else if (s.toxicity !== undefined) {
      rows.push(['Soil metal load', `${Math.round(s.toxicity * 100)}%`]);
      rows.push(['Smelter emissions', s.emission != null ? `${Math.round(s.emission * 100)}% of 1999` : '—']);
    } else if (this.biome.pressure?.kind === 'drainage') {
      rows.push(['Peat rewetted', `${Math.round((s.rewetShare ?? 0) * 100)}%`]);
    }
    const put = (k, row) => {
      const r = el(row === 1 ? 'clExtraRow' : 'clExtraRow2');
      if (!k) { r?.classList.add('hidden'); return; }
      r?.classList.remove('hidden');
      el(row === 1 ? 'clExtraK' : 'clExtraK2').textContent = k[0];
      el(row === 1 ? 'clExtra' : 'clExtra2').textContent = k[1];
    };
    put(rows[0], 1); put(rows[1], 2);
  }

  // Tools live in a dock under your hand; the Plan tab holds the full card for
  // whichever one is selected, so the rule and costs are there when you need
  // them and out of the way when you do not.
  buildTools() {
    const dock = el('dock');
    if (dock) {
      dock.innerHTML = '';
      this.biome.treatments.forEach((id, k) => {
        const t = TREATMENTS[id];
        const b = document.createElement('button');
        b.className = 'dtool';
        b.dataset.tool = id;
        b.title = `${t.name}: ${t.sub}`;
        b.innerHTML = `${icon(id)}<span class="dname">${t.short || t.name}</span><kbd>${k + 1}</kbd>` +
          `<span class="dtip"><b>${t.name}</b><span class="dsub">${t.sub}</span>` +
          `<span class="chips">` + RESOURCE_KEYS.filter(r => (t.cost?.[r] || 0) > 0)
            .map(r => `<span class="chip chip-${r}">${RESOURCES[r].short} ${t.cost[r]}</span>`).join('') +
          `<span class="per">${t.social ? 'whole site' : 'per ha'}</span></span>` +
          `<span class="drule">${t.rule}</span></span>`;
        b.addEventListener('click', () => this.handlers.selectTool(id));
        dock.appendChild(b);
      });
    }
    this.renderToolDetail(null);
  }

  renderToolDetail(id) {
    const wrap = el('toolList');
    if (!wrap) return;
    if (!id) {
      wrap.innerHTML = `<div class="tool-empty">Pick a tool from the dock below, or press its number key.</div>`;
      return;
    }
    const t = TREATMENTS[id];
    wrap.innerHTML =
      `<div class="tool on" data-tool="${id}">` +
      `<span class="row">${icon(id)}<span class="tname">${t.name}</span>` +
      `<span class="cost">${t.social ? 'whole site' : 'per ha'}</span></span>` +
      `<span class="tsub">${t.sub}</span>` +
      `<span class="chips">` + RESOURCE_KEYS.filter(k => (t.cost?.[k] || 0) > 0)
        .map(k => `<span class="chip chip-${k}">${RESOURCES[k].short} ${t.cost[k]}</span>`).join('') + `</span>` +
      `<span class="tdesc">${t.desc}</span>` +
      `<span class="trule">${t.rule}</span></div>`;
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
    const now = this.biome.atlasId?null:currentStep(this.biome.id, stats);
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
    document.querySelectorAll('.dtool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    this.renderToolDetail(tool);
    this.showSpeciesPicker?.(tool);
    if (tool) this.showTab('treat');
  }

  // ── the action bar: what you are about to do, what it costs, what it will
  //    actually achieve on this particular ground ──────────────────────────
  updateApply(perim, pools, fields, eco) {
    const bar = el('actionbar');
    const social = perim.tool && TREATMENTS[perim.tool]?.social;
    if (social) {
      // A whole-site action: no perimeter to trace, the bar goes straight up.
      bar.classList.remove('hidden');
      el('hint').style.opacity = 0;
      const t = TREATMENTS[perim.tool];
      const ic = el('abIcon'); if (ic) ic.innerHTML = icon(perim.tool);
      const cost = scaleCost(perim.tool, 1);
      const ok = canAfford(cost, pools);
      el('abTool').textContent = t.name;
      el('abMeta').textContent = 'Whole site · ' + RESOURCE_KEYS.filter(k => (cost[k] || 0) > 0)
        .map(k => `${cost[k]} ${RESOURCES[k].label.toLowerCase()}`).join(', ');
      const p = eco ? prognosis(perim.tool, {}, eco) : null;
      const note = el('abNote');
      note.style.color = ok ? 'var(--living)' : 'var(--rust)';
      note.textContent = ok ? (p ? p.text : '') : `Short of ${shortfall(cost, pools).join(' and ').toLowerCase()}.`;
      const outcome = el('abOutcome'); if (outcome) outcome.textContent = t.desc || '';
      el('apply').disabled = !ok;
      return;
    }
    if (!perim.pts.length) { bar.classList.add('hidden'); el('hint').style.opacity = 1; return; }
    bar.classList.remove('hidden');
    el('hint').style.opacity = 0;

    const closed = perim.closed;
    const ha = closed ? polygonArea(perim.pts) / 10000 : 0;
    const t = perim.tool ? TREATMENTS[perim.tool] : null;
    const ic = el('abIcon'); if (ic) ic.innerHTML = t ? icon(perim.tool) : '';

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

  // Twelve marks for the months of the year being lived, each as tall as the
  // site's normal rain for that month, so the shape of the rainy season is
  // there in the top bar. Gone months darken; the month now is green;
  // freezing months are grey-blue.
  updateMonths(state, eco) {
    const box = el('months');
    if (!box) return;
    if (!this._months) {
      const rain = this.site.monthlyRain, top = Math.max(...rain, 1);
      const cold = this.site.monthlyTemp ? this.site.monthlyTemp.map(t => t < 0) : [];
      box.innerHTML = MONTHS.map((m, i) =>
        `<i class="${cold[i] ? 'cold' : ''}" style="height:${(3 + 16 * rain[i] / top).toFixed(1)}px" ` +
        `title="${m}: ${Math.round(rain[i])} mm in a normal year"></i>`).join('');
      this._months = [...box.children];
    }
    const living = state.phase === 'season';
    const done = state.phase === 'review' || state.finished;
    this._months.forEach((n, i) => {
      n.classList.toggle('past', done || (living && i < eco.month));
      n.classList.toggle('now', living && i === eco.month);
    });
  }

  meter(name, value, text) {
    el('f-' + name).style.setProperty('--p', String(clamp(+value || 0, 0, 1)));
    el('v-' + name).textContent = text;
  }

  update(state, eco, survey, shadow) {
    const s = eco.stats;
    this.updatePlan(s);
    this.updateClimate(eco);
    this.railFade();
    // the year being lived, or the one about to start while the clock is stopped
    const living = state.phase === 'season';
    el('year').textContent = String(Math.min(state.year + 1, this.biome.yearsAllowed)).padStart(2, '0');
    el('season').textContent = state.finished ? 'Finished'
      : !living ? (state.year === 0 ? 'Planning' : 'Between years')
      : (MONTHS[eco.month] || '—') + (eco.cold
        ? (eco.airT < 0 || eco.climate.swe > 5 ? ' · frozen' : eco.isDry ? ' · dry' : eco.isWet ? ' · growing' : ' · dormant')
        : (eco.isWet ? ' · wet' : eco.isDry ? ' · dry' : ''));
    this.updateMonths(state, eco);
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
    this.meter('bio', s.bio ?? 0, Math.round((s.bio ?? 0) * 100));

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
    // Land use: how much of it is still acting on the site, and what it took.
    const prBar = el('prBar');
    if (prBar) {
      const left = 1 - clamp(s.pressureRelief || 0, 0, 1);
      prBar.style.width = (left * 100).toFixed(0) + '%';
      el('prRelief').textContent = (s.pressureRelief || 0) > 0.02
        ? `Agreements hold ${Math.round(s.pressureRelief * 100)}% off`
        : 'No agreement in place';
      el('prRelief').classList.toggle('good', (s.pressureRelief || 0) > 0.02);
      const taken = eco.pressure?.removedTrees || 0;
      el('prTaken').textContent = taken ? `${taken} trees taken this year` : '';
    }

    if (shadow) {
      const u = shadow.stats;
      const top = Math.max(s.cover, u.cover, 0.05);
      const bt = el('cfBarT'), bu = el('cfBarU');
      if (bt) bt.style.width = (s.cover / top * 100).toFixed(0) + '%';
      if (bu) bu.style.width = (u.cover / top * 100).toFixed(0) + '%';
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