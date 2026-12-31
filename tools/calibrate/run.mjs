// Simulates every authored level under each strategy and writes
// tools/calibrate/calibration.json. Then run make-targets.mjs.
//   npm run calibrate            (both steps; ~20 min on 8 cores)
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { ALL_LEVELS } from '../../src/config/biomes.js';

const MODES = ['none', 'full', 'wide', 'control'];
// `node run.mjs kola kolyma` re-runs only those levels and keeps the rest of
// calibration.json as it was
const only = process.argv.slice(2);
const levels = only.length ? only : ALL_LEVELS;
const jobs = levels.flatMap(id => MODES.map(m => [id, m]));
const LIMIT = Math.max(2, Math.min(12, cpus().length));
const out = [];
// Written after every job, so an interrupted run keeps what it finished
const PATH = 'tools/calibrate/calibration.json';
const kept = only.length && existsSync(PATH)
  ? JSON.parse(readFileSync(PATH, 'utf8')).filter(r => !levels.includes(r.id)) : [];
function save() { writeFileSync(PATH, JSON.stringify([...kept, ...out], null, 1)); }
let next = 0, active = 0, done = 0;
await new Promise(res => {
  const tick = () => {
    while (active < LIMIT && next < jobs.length) {
      const [id, mode] = jobs[next++]; active++;
      execFile('node', ['tools/calibrate/probe.mjs', id, mode], { maxBuffer: 1 << 22 }, (err, so) => {
        active--; done++;
        if (err) out.push({ id, mode, error: String(err).slice(0, 200) });
        else out.push(JSON.parse(so.trim().split('\n').pop()));
        save();
        process.stderr.write(`\r${done}/${jobs.length}  `);
        if (done === jobs.length) res(); else tick();
      });
    }
  };
  tick();
});
process.stderr.write('\n');
save();
out.unshift(...kept);
for (const r of out.sort((a, b) => (a.id + a.mode).localeCompare(b.id + b.mode)))
  console.log(r.id.padEnd(11), r.mode.padEnd(8), r.error || JSON.stringify(r.end));
