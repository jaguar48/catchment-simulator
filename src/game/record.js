// ════════════════════════════════════════════════════════════════════════════
//  THE PLAYER'S RECORD
//  Experience, a rank, and entries for things done, adapted from the original
//  Desert Bloom prototype's XP and achievements. Two changes: the ranks are
//  the jobs on a real restoration programme rather than invented titles, and
//  every entry is earned by an outcome the simulation measured (land better
//  than the untreated copy, soil held, a dry year survived), never by clicking.
//
//  The record lives in this browser and, when the player is signed in, in
//  their account (net/account.js merges the two).
// ════════════════════════════════════════════════════════════════════════════

const KEY = 'catchment.record.v1';

export const RANKS = [
  { title: 'Volunteer', min: 0 },
  { title: 'Field assistant', min: 200 },
  { title: 'Field technician', min: 500 },
  { title: 'Site ecologist', min: 1000 },
  { title: 'Restoration lead', min: 1800 },
  { title: 'Programme manager', min: 3000 },
  { title: 'Regional director', min: 4600 },
  { title: 'Chief scientist', min: 6800 },
];

export function rankOf(xp) {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (xp >= RANKS[k].min) i = k;
  const next = RANKS[i + 1] || null;
  return {
    index: i, title: RANKS[i].title, next: next?.title || null,
    toNext: next ? next.min - xp : 0,
    progress: next ? (xp - RANKS[i].min) / (next.min - RANKS[i].min) : 1,
  };
}

// XP that is not tied to an entry
export const XP = { year: 10, yearGain: 6, objective: 60, finish: 50, quizRight: 20 };

const AFRICA = ['sahel', 'delta', 'rainforest'];
const RUSSIA = ['sochi', 'elbrus', 'kuban', 'kalmykia', 'meshchera', 'taiga', 'kola', 'kolyma'];

// `scope` says when an entry is checked:
//   apply   a treatment was applied           { tool }
//   year    a year ended                       { sum, eco, shadow, state, run }
//   finish  a run ended                        { met, of, delta, biome, record, run }
//   quiz    the end quiz was finished          { score, total }
export const ENTRIES = [
  { id: 'broke-ground', scope: 'apply', xp: 20, title: 'Broke ground',
    desc: 'Applied your first treatment.', test: () => true },
  { id: 'first-year', scope: 'year', xp: 20, title: 'The first year',
    desc: 'Lived through a whole year on a site.', test: () => true },
  { id: 'dry-year', scope: 'year', xp: 60, title: 'Through a dry year',
    desc: 'Lost less than a point of cover in a year with under three quarters of the normal rain.',
    test: c => c.sum.rain.ratio < 0.75 && c.sum.end.cover - c.sum.start.cover > -0.01 && c.run.applied > 0 },
  { id: 'fire-watch', scope: 'year', xp: 40, title: 'The watch paid off',
    desc: 'Paid for a fire watch and had no fires that year.',
    test: c => c.run.watched && c.sum.fires === 0 },
  { id: 'paid-on-evidence', scope: 'year', xp: 40, title: 'Paid on evidence',
    desc: 'Your survey was solid enough to be paid on.', test: c => c.sum.pay.claim > 0 },
  { id: 'beat-untreated', scope: 'year', xp: 60, title: 'Better than doing nothing',
    desc: 'Your site reached 5 points more cover than the same land left alone.',
    test: c => c.run.applied > 0 && (c.eco.stats.cover - c.shadow.stats.cover) >= 0.05 },
  { id: 'real-difference', scope: 'year', xp: 120, title: 'A real difference',
    desc: 'Your site reached 15 points more cover than the land left alone.',
    test: c => c.run.applied > 0 && (c.eco.stats.cover - c.shadow.stats.cover) >= 0.15 },
  { id: 'soil-held', scope: 'year', xp: 80, title: 'Soil held',
    desc: 'Brought soil loss under 1 t/ha a year on a site that was losing more than 3.',
    test: c => c.run.maxLoss > 3 && c.sum.end.loss < 1 && c.run.applied > 0 },
  { id: 'trees-up', scope: 'year', xp: 80, title: 'Trees grew up',
    desc: 'Fifty more mature trees than when you arrived.',
    test: c => c.sum.end.matureTrees - c.run.startTrees >= 50 && c.run.applied > 0 },
  { id: 'kept-support', scope: 'year', xp: 60, title: 'Kept the peace',
    desc: 'Local support at 80% or more after ten years of work.',
    test: c => c.sum.year >= 10 && c.sum.end.consent >= 0.8 && c.run.applied > 0 },
  { id: 'saw-it-through', scope: 'finish', xp: 60, title: 'Saw it through',
    desc: 'Played a site to the end of its years.', test: () => true },
  { id: 'restored', scope: 'finish', xp: 200, title: 'Restoration achieved',
    desc: 'Met every objective on a site.', test: c => c.met === c.of },
  { id: 'three-sites', scope: 'finish', xp: 150, title: 'Three landscapes',
    desc: 'Finished three different sites.', test: c => Object.keys(c.record.finished).length >= 3 },
  { id: 'west-africa', scope: 'finish', xp: 200, title: 'West Africa',
    desc: 'Finished all three West African sites.', test: c => AFRICA.every(id => c.record.finished[id]) },
  { id: 'across-russia', scope: 'finish', xp: 400, title: 'Across Russia',
    desc: 'Finished all eight Russian sites.', test: c => RUSSIA.every(id => c.record.finished[id]) },
  { id: 'then-and-now', scope: 'finish', xp: 100, title: 'Then and now',
    desc: 'Finished the same Russian site in two different climates.',
    test: c => Object.values(c.record.finished).some(f => (f.scenarios || []).length >= 2) },
  { id: 'notebook', scope: 'finish', xp: 80, title: 'A full notebook',
    desc: 'Collected eight field notes on one site.', test: c => (c.run.notes || 0) >= 8 },
  { id: 'learned-it', scope: 'quiz', xp: 50, title: 'Learned it',
    desc: 'Answered every question in an end-of-site quiz.', test: c => c.score === c.total },
];

export function emptyRecord() {
  return { xp: 0, unlocked: {}, finished: {}, updated: null };
}

export const Record = {
  listeners: new Set(),
  load() {
    try { return { ...emptyRecord(), ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; }
    catch { return emptyRecord(); }
  },
  save(rec, { quiet = false } = {}) {
    rec.updated = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch { /* private mode */ }
    if (!quiet) for (const fn of this.listeners) { try { fn(rec); } catch { /* ignore */ } }
    return rec;
  },
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },

  // Check every entry in a scope; unlock and pay out the new ones.
  check(scope, ctx) {
    const rec = this.load();
    const earned = [];
    for (const e of ENTRIES) {
      if (e.scope !== scope || rec.unlocked[e.id]) continue;
      let ok = false;
      try { ok = !!e.test({ ...ctx, record: ctx.record || rec }); } catch { ok = false; }
      if (ok) { rec.unlocked[e.id] = new Date().toISOString(); rec.xp += e.xp; earned.push(e); }
    }
    if (earned.length) this.save(rec);
    return earned;
  },

  addXP(n) {
    if (!n) return this.load();
    const rec = this.load();
    rec.xp += Math.round(n);
    return this.save(rec);
  },

  // A finished run: which site, in which climate.
  finish(siteId, scenario) {
    const rec = this.load();
    const f = rec.finished[siteId] || { scenarios: [], times: 0 };
    if (scenario && !f.scenarios.includes(scenario)) f.scenarios.push(scenario);
    f.times += 1;
    rec.finished[siteId] = f;
    return this.save(rec);
  },
};

// Two records, one from this browser and one from the account: keep the
// larger XP, every entry either has earned (earliest date), and every site
// either has finished.
export function mergeRecords(a, b) {
  if (!b) return a;
  if (!a) return b;
  const unlocked = { ...b.unlocked };
  for (const [id, at] of Object.entries(a.unlocked || {}))
    if (!unlocked[id] || at < unlocked[id]) unlocked[id] = at;
  const finished = { ...b.finished };
  for (const [id, f] of Object.entries(a.finished || {})) {
    const g = finished[id];
    finished[id] = g ? { scenarios: [...new Set([...(g.scenarios || []), ...(f.scenarios || [])])],
                         times: Math.max(g.times || 0, f.times || 0) } : f;
  }
  return { xp: Math.max(a.xp || 0, b.xp || 0), unlocked, finished,
           updated: [a.updated, b.updated].filter(Boolean).sort().pop() || null };
}
