import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIOMES, LEVEL_ORDER, RUSSIA_ORDER } from '../src/config/biomes.js';
import { SOILS, SITE_CARD, horizonsFor, PROFILE_DEPTH } from '../src/config/soils.js';

// ════════════════════════════════════════════════════════════════════════════
//  SOIL PROFILES
// ════════════════════════════════════════════════════════════════════════════

const levels = [...LEVEL_ORDER, ...RUSSIA_ORDER].filter(id => BIOMES[id]);

test('every level has a soil profile and a card', () => {
  for (const id of levels) {
    assert.ok(SOILS[id], `${id} has no soil profile`);
    assert.ok(SITE_CARD[id]?.short && /^#[0-9a-f]{6}$/i.test(SITE_CARD[id].tone), `${id} has no card`);
  }
});

test('horizons run downwards without gaps and stay inside the profile', () => {
  for (const id of levels) {
    for (const sc of ['past', 'today', 'future']) {
      const hz = horizonsFor(id, sc);
      assert.ok(hz.length >= 2, `${id}: fewer than two horizons`);
      let from = 0;
      for (const h of hz) {
        assert.equal(h.from, from, `${id}: gap above ${h.label}`);
        assert.ok(h.to > h.from && h.to <= PROFILE_DEPTH, `${id}: ${h.label} has a bad depth`);
        assert.ok(/^#[0-9a-f]{6}$/i.test(h.c), `${id}: ${h.label} has no colour`);
        from = h.to;
      }
      assert.ok(SOILS[id].rock?.label, `${id}: nothing named below the profile`);
    }
  }
});

test('the Kolyma active layer deepens as the climate warms', () => {
  const active = sc => horizonsFor('kolyma', sc).find(h => h.label === 'Active layer').to;
  assert.ok(active('past') < active('today') && active('today') < active('future'));
});
