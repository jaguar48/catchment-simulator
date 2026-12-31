// ════════════════════════════════════════════════════════════════════════════
//  YEAR REPORT
//  A page from the field book for the year just lived, with the clock
//  stopped. It is built around one figure, the year's climate diagram: rain
//  month by month against the normal for each month, with the temperature
//  line, the way an ecologist reads a climate (Walter and Lieth). Everything
//  else is short sentences and a few numbers. It sits at the side of the
//  screen so the land it describes stays in view.
// ════════════════════════════════════════════════════════════════════════════

import { RESOURCES, RESOURCE_KEYS } from '../game/treatments.js';
import { verdict, landSentence, affordable } from '../game/years.js';
import { MONTHS } from '../config/sites.js';

const el = id => document.getElementById(id);
const pct = v => Math.round(v * 100);
const minus = v => (v < 0 ? '−' : '') + Math.abs(v);
const signed = (v, digits = 0) => {
  const r = Number(Math.abs(v).toFixed(digits));
  return r === 0 ? '' : (v > 0 ? '+' : '−') + r.toFixed(digits);
};

function costText(cost) {
  const bits = RESOURCE_KEYS.filter(k => (cost[k] || 0) > 0)
    .map(k => `${cost[k]} ${RESOURCES[k].label.toLowerCase()}`);
  return bits.length ? bits.join(', ') : 'No cost';
}

// The year's climate diagram, as inline SVG. Bars are the rain that fell,
// the short dark line across each column is that month's normal, and the
// curve is air temperature on its own scale to the right. Months below
// freezing are shaded.
export function climograph(r) {
  const W = 420, H = 150, top = 10, base = 118, left = 30, right = 30;
  const colW = (W - left - right) / 12;
  const maxMM = Math.max(10, ...r.months, ...r.normals) * 1.12;
  const step = maxMM > 400 ? 200 : maxMM > 200 ? 100 : maxMM > 80 ? 50 : 20;
  const y = mm => base - (mm / maxMM) * (base - top);
  const tMin = Math.min(...r.temps, 0) - 2, tMax = Math.max(...r.temps, 10) + 2;
  const ty = t => base - ((t - tMin) / (tMax - tMin)) * (base - top);
  let s = '';
  // frost months
  r.temps.forEach((t, m) => {
    if (t < 0) s += `<rect class="cg-frost" x="${left + m * colW}" y="${top}" width="${colW}" height="${base - top}"/>`;
  });
  // rain scale
  for (let v = step; v < maxMM; v += step)
    s += `<line class="cg-grid" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/>` +
         `<text class="cg-ax" x="${left - 6}" y="${y(v) + 3.5}" text-anchor="end">${v}</text>`;
  s += `<text class="cg-ax" x="${left - 6}" y="${top + 2}" text-anchor="end">mm</text>`;
  // bars and normals
  r.months.forEach((mm, m) => {
    const cx = left + (m + 0.5) * colW, bw = colW * 0.56;
    const short = r.normals[m] > 8 && mm < r.normals[m] * 0.6;
    s += `<rect class="cg-bar${short ? ' short' : ''}" x="${cx - bw / 2}" y="${y(mm)}" width="${bw}" height="${Math.max(0, base - y(mm))}">` +
         `<title>${MONTHS[m]}: ${Math.round(mm)} mm, normal ${Math.round(r.normals[m])} mm</title></rect>`;
    s += `<line class="cg-norm" x1="${cx - colW * 0.42}" x2="${cx + colW * 0.42}" y1="${y(r.normals[m])}" y2="${y(r.normals[m])}"/>`;
    s += `<text class="cg-mo" x="${cx}" y="${base + 15}" text-anchor="middle">${MONTHS[m][0]}</text>`;
  });
  s += `<line class="cg-base" x1="${left}" x2="${W - right}" y1="${base}" y2="${base}"/>`;
  // temperature
  const pts = r.temps.map((t, m) => `${left + (m + 0.5) * colW},${ty(t)}`).join(' ');
  s += `<polyline class="cg-temp" points="${pts}"/>`;
  if (tMin < 0 && tMax > 0)
    s += `<line class="cg-zero" x1="${left}" x2="${W - right}" y1="${ty(0)}" y2="${ty(0)}"/>` +
         `<text class="cg-ax t" x="${W - right + 6}" y="${ty(0) + 3.5}">0°</text>`;
  const hi = Math.round(Math.max(...r.temps)), lo = Math.round(Math.min(...r.temps));
  s += `<text class="cg-ax t" x="${W - right + 6}" y="${ty(hi) + 3.5}">${minus(hi)}°</text>`;
  if (hi - lo > 6) s += `<text class="cg-ax t" x="${W - right + 6}" y="${ty(lo) + 3.5}">${minus(lo)}°</text>`;
  return `<svg class="cg" viewBox="0 0 ${W} ${H - 10}" role="img" ` +
    `aria-label="Rain each month this year against the normal, with air temperature">${s}</svg>`;
}

function weatherSentences(s) {
  const r = s.rain;
  const out = [`${r.mm} mm of rain fell, ${pct(r.ratio)}% of the normal ${r.normal} mm.`];
  if (s.cold) {
    const snow = Math.round(s.snowPeak * 100);
    out.push(snow > 0
      ? `Snow lay up to ${snow} cm deep and the air fell to ${minus(Math.round(s.minT))} °C.`
      : `The air fell to ${minus(Math.round(s.minT))} °C.`);
    if (s.growingDays) out.push(`${Math.round(s.growingDays)} days were warm enough to grow.`);
    if (Math.abs(s.warming) >= 0.1)
      out.push(`The year ran ${Math.abs(s.warming).toFixed(1)} °C ${s.warming > 0 ? 'warmer' : 'cooler'} than 1991–2020.`);
  }
  out.push(s.fires === 0 ? 'No fires.' : s.fires === 1 ? 'One fire started.' : `${s.fires} fires started.`);
  return out.join(' ');
}

export class YearReport {
  constructor(handlers) {
    this.h = handlers;
    this.root = el('yearReport');
    this.decision = null;      // the decision still waiting on a choice
    this.chosen = null;
  }

  get pending() { return !!this.decision && this.chosen === null; }
  get open() { return this.root && !this.root.classList.contains('hidden'); }

  show(sum, decision, ctx, note = null, earned = []) {
    if (!this.root) return;
    Object.assign(this, { sum, ctx, decision, note, earned, chosen: null, result: null });
    this.render();
    this.root.classList.remove('hidden');
    this.root.scrollTop = 0;
    requestAnimationFrame(() => this.root.querySelector('.ys-go')?.focus({ preventScroll: true }));
  }

  reopen() {
    if (!this.root || !this.sum) return;
    this.render();
    this.root.classList.remove('hidden');
  }

  hide() { this.root?.classList.add('hidden'); }

  render() {
    const s = this.sum, next = s.year + 1;
    const when = s.rain.calendarYear ? `, ${s.rain.calendarYear}` : '';
    const dCover = (s.end.cover - s.start.cover) * 100;
    const dTrees = s.end.matureTrees - s.start.matureTrees;
    const row = (k, v, d = '', cls = '') =>
      `<tr><th scope="row">${k}</th><td>${v}</td><td class="d ${cls}">${d}</td></tr>`;
    const trend = (v, eps) => (v > eps ? 'up' : v < -eps ? 'down' : '');

    const losses = [s.taken && `Land use this year: ${s.taken}.`, s.breaches && 'A fence was cut.'].filter(Boolean).join(' ');

    let decide = '';
    if (this.decision) {
      const d = this.decision;
      decide = `<section class="ys-sec ys-decide">
        <h3>${d.title}</h3>
        <p>${d.body(this.ctx)}</p>
        <div class="ys-choices" role="radiogroup" aria-label="${d.title}">` + d.choices.map((c, i) => {
          const ok = affordable(c.cost, this.ctx.state);
          const on = this.chosen === i;
          const locked = this.chosen !== null || !ok;
          const short = RESOURCE_KEYS.filter(k => (this.ctx.state[k] ?? 0) < (c.cost[k] || 0))
            .map(k => RESOURCES[k].label.toLowerCase()).join(' or ');
          return `<button type="button" role="radio" aria-checked="${on}" class="ys-choice${on ? ' on' : ''}" ` +
            `data-choice="${i}"${locked && !on ? ' disabled' : ''}>` +
            `<span class="ys-radio" aria-hidden="true"></span>` +
            `<span class="ys-ch"><b>${c.label}</b><span>${c.sub}</span></span>` +
            `<span class="ys-cost">${ok ? costText(c.cost) : `Not enough ${short}`}</span></button>`;
        }).join('') + `</div>
        ${this.result ? `<p class="ys-result">${this.result}</p>` : ''}
      </section>`;
    }

    const o = s.outlook;
    const outlook = s.final ? '' : `<section class="ys-sec">
        <h3>Next year's rain</h3>
        <div class="ys-ol">` + [['below', 'Below normal'], ['near', 'Near normal'], ['above', 'Above normal']].map(([k, l]) =>
          `<div class="${o.lead === k ? 'lead' : ''}"><b>${o.probs[k]}%</b><span>${l}</span></div>`).join('') + `</div>
        <p class="ys-small">A seasonal forecast. It leans the right way more often than not, and is still wrong some years.</p>
      </section>`;

    const record = this.earned.length ? `<section class="ys-sec ys-record">
        <h3>For your record</h3>
        <ul>${this.earned.map(a => `<li><b>${a.title}</b> ${a.desc} <span>${a.xp} XP</span></li>`).join('')}</ul>
      </section>` : '';

    const note = this.note ? `<section class="ys-sec ys-note">
        <h3>Field note</h3>
        <h4>${this.note.title}</h4>
        <p>${this.note.body}</p>
        ${this.note.who ? `<p class="ys-who">${this.note.who}</p>` : ''}
      </section>` : '';

    this.root.innerHTML = `
      <article class="ys" aria-labelledby="ysTitle">
        <header class="ys-head">
          <p class="ys-when">Year ${s.year} of ${s.of}${when}</p>
          <h2 id="ysTitle">${verdict(s)}</h2>
          <p class="ys-lede">${landSentence(s)}</p>
        </header>
        <figure class="ys-fig">
          ${climograph(s.rain)}
          <figcaption>${weatherSentences(s)}</figcaption>
        </figure>
        <div class="ys-tables">
          <table><caption>The land</caption><tbody>
            ${row('Plant cover', `${pct(s.end.cover)}%`, signed(dCover, 1), trend(dCover, 0.4))}
            ${row('Mature trees', s.end.matureTrees, signed(dTrees), trend(dTrees, Math.max(1, s.start.matureTrees * 0.005)))}
            ${row('Soil lost', `${s.end.loss.toFixed(1)} t/ha`, '', s.end.loss > 4 ? 'down' : '')}
            ${row('Local support', `${pct(s.end.consent)}%`, signed((s.end.consent - s.start.consent) * 100), trend(s.end.consent - s.start.consent, 0.02))}
          </tbody></table>
          <table><caption>The money</caption><tbody>
            ${row('Yearly payment', `+${s.pay.baseline}`)}
            ${row('Paid on survey', s.pay.claim > 0 ? `+${s.pay.claim}` : '0')}
            ${row('Budget now', Math.round(s.funds))}
          </tbody></table>
        </div>
        ${losses ? `<p class="ys-loss">${losses}</p>` : ''}
        <p class="ys-small">Seed, water and labour have been restocked for the new year.</p>
        ${decide}
        ${record}
        ${outlook}
        ${note}
        <footer class="ys-foot">
          <button type="button" class="ys-go"${this.pending ? ' disabled' : ''}>${this.pending ? 'Make the choice above first' : `Start year ${next}`}</button>
          <button type="button" class="ys-later">Make changes first</button>
        </footer>
      </article>`;

    this.root.querySelector('.ys-go').addEventListener('click', () => this.h.start());
    this.root.querySelector('.ys-later').addEventListener('click', () => { this.hide(); this.h.later(); });
    this.root.querySelectorAll('.ys-choice').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.choice);
      const c = this.decision.choices[i];
      if (this.chosen !== null || !affordable(c.cost, this.ctx.state)) return;
      for (const k of RESOURCE_KEYS) this.ctx.state[k] -= (c.cost[k] || 0);
      this.chosen = i;
      this.result = c.apply(this.ctx);
      this.h.decided(this.decision, c, this.result);
      this.render();
      this.root.querySelector('.ys-go')?.focus({ preventScroll: true });
    }));
  }
}
