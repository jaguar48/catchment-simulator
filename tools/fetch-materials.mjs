#!/usr/bin/env node
/**
 * Downloads scanned CC0 PBR sets from Poly Haven into public/materials,
 * replacing the generated ones. No API key, no attribution required.
 *
 *   node tools/fetch-materials.mjs            # 1k maps (default)
 *   node tools/fetch-materials.mjs 2k         # higher resolution
 *
 * If it fails — offline, API moved, rate limited — nothing breaks: the
 * generated maps already in public/materials stay where they are.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RES = process.argv[2] || '1k';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'materials');

// Poly Haven asset slugs chosen to match what each layer represents.
// Swap any slug for another from polyhaven.com/textures and rerun.
const WANTED = {
  sahel: {
    crust:    'cracked_concrete_wall',
    laterite: 'aerial_rocks_02',
    grass:    'coast_sand_rocks_02',
  },
  delta: {
    mud:    'mud_cracked_dry_riverbed_002',
    shell:  'gravelly_sand',
    litter: 'forest_leaves_02',
  },
  rainforest: {
    ferralsol:  'brown_mud_leaves_01',
    rock:       'rock_boulder_dry',
    leaflitter: 'forest_leaves_03',
  },
};

// Poly Haven names its maps differently per asset, so map its keys to ours
const MAP_KEYS = {
  diff: ['Diffuse', 'diffuse', 'albedo', 'Color', 'col'],
  nor:  ['nor_gl', 'nor_dx', 'Normal', 'normal'],
  rough: ['Rough', 'rough', 'roughness'],
  ao:   ['AO', 'ao'],
};

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function pick(files, keys) {
  for (const k of keys) if (files[k]) return files[k];
  return null;
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

async function fetchLayer(biome, layerName, slug) {
  const files = await getJSON(`https://api.polyhaven.com/files/${slug}`);
  const dir = join(ROOT, biome);
  await mkdir(dir, { recursive: true });

  for (const [ourKey, theirKeys] of Object.entries(MAP_KEYS)) {
    const group = pick(files, theirKeys);
    if (!group) { console.warn(`   no ${ourKey} map for ${slug}`); continue; }
    const entry = group[RES] || group[Object.keys(group)[0]];
    const file = entry?.jpg || entry?.png || Object.values(entry || {})[0];
    if (!file?.url) { console.warn(`   no ${RES} ${ourKey} for ${slug}`); continue; }
    const ext = file.url.endsWith('.png') ? 'png' : 'jpg';
    const dest = join(dir, `${layerName}_${ourKey}.${ext}`);
    await download(file.url, dest);
    console.log(`   ${layerName}_${ourKey}.${ext}`);
  }
}

const main = async () => {
  for (const [biome, layers] of Object.entries(WANTED)) {
    console.log(biome);
    for (const [name, slug] of Object.entries(layers)) {
      try { await fetchLayer(biome, name, slug); }
      catch (err) { console.warn(`   ${name}: ${err.message} — keeping generated map`); }
    }
  }
  console.log('\nIf any map arrived as .png where the config expects .jpg,');
  console.log('update the path in src/config/materials.js to match.');
};

main().catch(err => { console.error(err); process.exitCode = 1; });
