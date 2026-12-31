import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// a localStorage for node
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};
const { Record, ENTRIES, RANKS, rankOf, mergeRecords, emptyRecord } = await import('../src/game/record.js');
const { newerSave, Account } = await import('../src/net/account.js');

beforeEach(() => store.clear());

test('ranks rise with XP and report the distance to the next', () => {
  assert.equal(rankOf(0).title, RANKS[0].title);
  const r = rankOf(RANKS[1].min + 10);
  assert.equal(r.title, RANKS[1].title);
  assert.equal(r.toNext, RANKS[2].min - RANKS[1].min - 10);
  assert.equal(rankOf(1e7).next, null);
});

test('entries unlock once, pay their XP once, and keep the date', () => {
  const first = Record.check('apply', { tool: 'rip' });
  assert.deepEqual(first.map(e => e.id), ['broke-ground']);
  assert.equal(Record.load().xp, ENTRIES.find(e => e.id === 'broke-ground').xp);
  assert.equal(Record.check('apply', { tool: 'seed' }).length, 0);
  assert.ok(Record.load().unlocked['broke-ground']);
});

test('year entries read what the simulation measured', () => {
  const sum = { year: 3, rain: { ratio: 0.6 }, fires: 0, pay: { claim: 0 },
                start: { cover: 0.2, matureTrees: 10 }, end: { cover: 0.205, matureTrees: 10, loss: 2, consent: 0.9 } };
  const eco = { stats: { cover: 0.3 } }, shadow = { stats: { cover: 0.1 } };
  const run = { applied: 2, watched: false, maxLoss: 0, startTrees: 10 };
  const ids = Record.check('year', { sum, eco, shadow, run }).map(e => e.id);
  assert.ok(ids.includes('dry-year'));
  assert.ok(ids.includes('beat-untreated') && ids.includes('real-difference'));
  assert.ok(!ids.includes('fire-watch'));
  // nothing done, nothing earned for the land
  store.clear();
  const idle = Record.check('year', { sum, eco, shadow, run: { ...run, applied: 0 } }).map(e => e.id);
  assert.ok(!idle.includes('beat-untreated') && !idle.includes('dry-year'));
});

test('finishing sites counts toward the regional entries', () => {
  for (const id of ['sahel', 'delta', 'rainforest']) Record.finish(id, 'today');
  const ids = Record.check('finish', { met: 1, of: 3, run: {} }).map(e => e.id);
  assert.ok(ids.includes('three-sites') && ids.includes('west-africa'));
  assert.ok(!ids.includes('restored'));
});

test('merging two records keeps everything either one earned', () => {
  const a = { ...emptyRecord(), xp: 300, unlocked: { x: '2026-01-02' }, finished: { sahel: { scenarios: ['today'], times: 1 } } };
  const b = { ...emptyRecord(), xp: 500, unlocked: { x: '2026-01-01', y: '2026-02-01' }, finished: { sahel: { scenarios: ['past'], times: 2 } } };
  const m = mergeRecords(a, b);
  assert.equal(m.xp, 500);
  assert.equal(m.unlocked.x, '2026-01-01');
  assert.ok(m.unlocked.y);
  assert.deepEqual(m.finished.sahel.scenarios.sort(), ['past', 'today']);
});

test('the newer save wins, and accounts stay off without configuration', () => {
  const a = { saved: '2026-05-01T10:00:00Z' }, b = { saved: '2026-05-02T10:00:00Z' };
  assert.equal(newerSave(a, b), b);
  assert.equal(newerSave(null, a), a);
  assert.equal(Account.available, false);
});
