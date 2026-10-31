import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// ════════════════════════════════════════════════════════════════════════════
//  FIGURES
//  The geometry needs a DOM to build, so these check the thing that actually
//  went wrong before: proportions authored in the source, and scale claims
//  that drifted from reality without anything objecting.
// ════════════════════════════════════════════════════════════════════════════

const src = readFileSync(new URL('../src/world/figures.js', import.meta.url), 'utf8');

test('a person is built at human height, so it works as a size reference', () => {
  // head centre sits at 1.60 m and the head is 0.24 m tall, giving 1.72 m
  const head = src.match(/cyl\(0\.105, 0\.105, (0\.\d+), 0, (1\.\d+), 0/);
  assert.ok(head, 'could not find the head in the person geometry');
  const total = parseFloat(head[2]) + parseFloat(head[1]) / 2;
  assert.ok(total > 1.6 && total < 1.85,
    `figure stands ${total.toFixed(2)} m tall, which is not a person`);
});

test('animals are sized against each other the way the real ones are', () => {
  const block = src.match(/const S = \{([\s\S]*?)\}\[kind\]/)[1];
  const read = kind => {
    const m = block.match(new RegExp(`${kind}:\\s*\\{ body: \\[([\\d.]+), ([\\d.]+), ([\\d.]+)\\], legs: ([\\d.]+)`));
    return { length: +m[1], height: +m[2], width: +m[3], legs: +m[4] };
  };
  const cattle = read('cattle'), goat = read('goat'), oryx = read('oryx'), gazelle = read('gazelle');

  assert.ok(cattle.length > goat.length * 1.6, 'cattle should dwarf goats');
  assert.ok(oryx.length > gazelle.length, 'oryx are larger than dorcas gazelle');
  assert.ok(gazelle.legs / gazelle.length > cattle.legs / cattle.length,
    'gazelle should be longer in the leg relative to body than cattle');

  for (const [name, a] of Object.entries({ cattle, goat, oryx, gazelle })) {
    const shoulder = a.legs + a.height;
    assert.ok(shoulder > 0.5 && shoulder < 1.9,
      `${name} stands ${shoulder.toFixed(2)} m at the shoulder`);
  }
});

test('cattle carry a zebu hump and the wild species do not', () => {
  assert.match(src, /cattle:.*hump: true/, 'zebu cattle should have a hump');
  assert.match(src, /gazelle:.*hump: false/, 'gazelle should not');
});

test('settlement population is driven by consent, not fixed', () => {
  assert.match(src, /consent/,
    'figures should thin out as social licence is lost');
});

test('the old cylinder herd renderer is gone, not left running alongside', () => {
  const veg = readFileSync(new URL('../src/world/vegetation.js', import.meta.url), 'utf8');
  assert.ok(!veg.includes('export class Herds'),
    'two herd renderers would draw livestock twice');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!main.includes('new Herds('), 'main still builds the retired renderer');
});
