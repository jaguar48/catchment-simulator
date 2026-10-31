import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SITES, annualRain, isWetMonth, waterBalance } from '../src/config/sites.js';

test('every site carries a complete twelve-month record', () => {
  for (const [id, s] of Object.entries(SITES)) {
    assert.equal(s.monthlyRain.length, 12, `${id} rainfall`);
    assert.equal(s.monthlyPET.length, 12, `${id} PET`);
    assert.equal(s.monthlyTemp.length, 12, `${id} temperature`);
    assert.ok(s.monthlyRain.every(v => v >= 0), `${id} rainfall non-negative`);
    assert.ok(s.monthlyPET.every(v => v > 0), `${id} PET positive`);
    assert.ok(Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180, `${id} coordinates`);
  }
});

test('annual totals match the published band for each climate', () => {
  // Sahel proper: 200-600 mm/yr is the defining range
  const sahel = annualRain(SITES.tahoua);
  assert.ok(sahel > 200 && sahel < 600, `Tahoua ${sahel} mm outside Sahelian band`);
  // Niger Delta and Cross River are both above 2000 mm/yr
  assert.ok(annualRain(SITES.bonny) > 2000);
  assert.ok(annualRain(SITES.oban) > 2000);
});

test('the Sahel is in water deficit every month of the year', () => {
  const deficits = SITES.tahoua.monthlyRain.map((_, m) => waterBalance(SITES.tahoua, m));
  assert.ok(deficits.every(d => d < 0), 'Sahelian PET should exceed rainfall year round');
});

test('the monsoon is unimodal and concentrated in three months', () => {
  const r = SITES.tahoua.monthlyRain;
  const total = annualRain(SITES.tahoua);
  const jja = r[6] + r[7] + r[8];                 // Jul, Aug, Sep
  assert.ok(jja / total > 0.75, `only ${(jja / total * 100).toFixed(0)}% falls in the core wet months`);
  assert.ok(isWetMonth(SITES.tahoua, 7));
  assert.ok(!isWetMonth(SITES.tahoua, 1));
});

test('the delta has a genuine tidal range and salinity gradient', () => {
  assert.ok(SITES.bonny.tidalRangeM > 1 && SITES.bonny.tidalRangeM < 4);
  const [mouth, inland] = SITES.bonny.salinityGradient;
  assert.ok(mouth > inland, 'salinity must fall landward');
});
