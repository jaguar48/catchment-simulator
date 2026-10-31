#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════════════════
//  DOCTOR  ·  npm run doctor
//
//  Checks the chain that serves a clicked map point, and says which link is
//  broken. Written because "the site service is not answering" has several
//  possible causes and guessing between them wastes time.
//
//  Checks the files on disk only. It does not need a running server.
// ════════════════════════════════════════════════════════════════════════════

import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const ok   = (name, detail) => results.push({ state: 'ok',   name, detail });
const bad  = (name, detail, fix) => results.push({ state: 'bad', name, detail, fix });

async function read(rel) {
  try { return await readFile(path.join(ROOT, rel), 'utf8'); }
  catch { return null; }
}

// 1. the plugin file exists
const endpoint = await read('tools/siteEndpoint.js');
if (!endpoint) {
  bad('tools/siteEndpoint.js', 'missing',
      'Copy siteEndpoint.js into tools/.');
} else if (!endpoint.includes('export function siteEndpoint')) {
  bad('tools/siteEndpoint.js', 'present but does not export siteEndpoint()',
      'Replace it with the current version.');
} else {
  const preview = endpoint.includes('configurePreviewServer');
  ok('tools/siteEndpoint.js',
     preview ? 'exports siteEndpoint(), serves dev and preview'
             : 'exports siteEndpoint(), DEV ONLY (no configurePreviewServer)');
  if (!preview) {
    bad('preview support', 'this version only mounts on the dev server',
        'Use the newer siteEndpoint.js if you run "npm run preview".');
  }
}

// 2. vite.config.js actually registers it — the step most easily missed,
//    because the two files above can be perfectly correct and still unused
const cfg = await read('vite.config.js');
if (!cfg) {
  bad('vite.config.js', 'missing', 'This file is required for Vite to start.');
} else {
  const imports = /import\s*\{\s*siteEndpoint\s*\}\s*from/.test(cfg);
  const registers = /plugins\s*:\s*\[[^\]]*siteEndpoint\s*\(/s.test(cfg);
  if (imports && registers) {
    ok('vite.config.js', 'imports and registers siteEndpoint()');
  } else {
    bad('vite.config.js',
        !imports ? 'does not import siteEndpoint'
                 : 'imports siteEndpoint but never puts it in plugins[]',
        'Add these two lines:\n' +
        "        import { siteEndpoint } from './tools/siteEndpoint.js';\n" +
        '        ...and inside defineConfig({ ... }):   plugins: [siteEndpoint()],');
  }
}

// 3. the client calls the route the plugin serves
const wm = await read('src/ui/worldMap.js');
if (!wm) {
  bad('src/ui/worldMap.js', 'missing', 'Copy worldMap.js into src/ui/.');
} else if (!wm.includes('/catchment/api/site')) {
  bad('src/ui/worldMap.js', 'does not request /catchment/api/site',
      'Replace it with the current version.');
} else {
  ok('src/ui/worldMap.js', 'requests /catchment/api/site');
}

// 4. the descriptor folder is optional, but report what is in it
let tiles = 0;
try {
  const { readdir } = await import('node:fs/promises');
  const files = await readdir(path.join(ROOT, 'tools/descriptors'));
  tiles = files.filter(f => f.endsWith('.json')).length;
  ok('tools/descriptors/', tiles
      ? `${tiles} real descriptor${tiles === 1 ? '' : 's'}; other points use synthetic data`
      : 'present but empty, so every point uses synthetic data (expected for now)');
} catch {
  ok('tools/descriptors/', 'not present, so every point uses synthetic data (fine)');
}

// ── report ────────────────────────────────────────────────────────────────
const pad = Math.max(...results.map(r => r.name.length));
console.log('\nCatchment doctor\n');
for (const r of results) {
  const mark = r.state === 'ok' ? '  OK  ' : ' FAIL ';
  console.log(`${mark} ${r.name.padEnd(pad)}  ${r.detail}`);
}
const failures = results.filter(r => r.state === 'bad');
if (!failures.length) {
  console.log('\nAll checks passed. Start the game with "npm run dev".');
  console.log('If a clicked point still fails, the dev server is probably running');
  console.log('an older config: stop it with Ctrl+C and start it again, because');
  console.log('Vite reads vite.config.js only at startup.\n');
} else {
  console.log(`\n${failures.length} problem${failures.length === 1 ? '' : 's'} to fix:\n`);
  for (const f of failures) console.log(`  ${f.name}\n    ${f.fix}\n`);
  process.exitCode = 1;
}
