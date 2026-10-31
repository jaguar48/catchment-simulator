// ════════════════════════════════════════════════════════════════════════════
//  LOCAL SITE ENDPOINT (Vite dev middleware)
//  Serves GET /catchment/api/site?lat=..&lon=.. on the same dev server as the
//  game, so fetchSite() works on localhost with nothing else running.
//
//  Right now it answers from the synthetic generator. Later, the very same
//  route on Hostinger (a few lines of Node) will answer from the Earth Engine
//  descriptors instead — same URL, same JSON shape, so the game is unaffected.
//
//  To swap in real data locally before Hostinger: point loadDescriptor() at a
//  folder of JSON files the Colab wrote, keyed by rounded lat/lon, and fall
//  back to synthetic only when a tile has not been fetched yet.
// ════════════════════════════════════════════════════════════════════════════

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syntheticSite } from '../src/config/syntheticSite.js';

// This file is an ES module, so __dirname does not exist; derive it.
function __dirnameCompat() {
  return path.dirname(fileURLToPath(import.meta.url));
}

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

// Real descriptors live as JSON files in tools/descriptors/, one per tile,
// named by coordinate rounded to 0.1 degree (about 11 km). The Earth Engine
// notebook writes them; drop them in that folder and they are served from the
// next request onward. A coordinate with no file falls back to the synthetic
// generator, so the folder can be filled in a few tiles at a time.
//
// Naming: 14.9, 5.3 -> "14.9_5.3.json";  -25.3, 131.0 -> "m25.3_131.json"
// (a leading minus becomes "m", because some filesystems dislike it).
const DESCRIPTOR_DIR = path.join(__dirnameCompat(), 'descriptors');

function tileKey(lat, lon) {
  const r = v => (Math.round(v * 10) / 10).toString().replace('-', 'm');
  return `${r(lat)}_${r(lon)}`;
}

async function loadDescriptor(lat, lon) {
  const file = path.join(DESCRIPTOR_DIR, `${tileKey(lat, lon)}.json`);
  try {
    const desc = JSON.parse(await fs.readFile(file, 'utf8'));
    desc._origin = 'fetched';
    return desc;
  } catch (e) {
    // ENOENT just means this tile has not been fetched yet, which is normal.
    // Anything else is a real problem worth seeing in the terminal.
    if (e.code !== 'ENOENT') {
      console.warn(`[siteEndpoint] ${file} exists but could not be read: ${e.message}`);
    }
    return null;
  }
}

// One handler, mounted on both the dev server and the preview server.
//
// configureServer is a DEV-ONLY Vite hook. Mounting there alone means the
// endpoint vanishes under `vite preview` and the request falls through to the
// SPA fallback, which answers with index.html — so the browser tries to parse
// "<!DOCTYPE html>" as JSON and reports an unhelpful syntax error. Mounting on
// configurePreviewServer as well keeps the two servers behaving the same.
//
// Note this still cannot help a statically hosted dist/ (GitHub Pages, a plain
// CDN), because there is no Node process there to answer at all. That case
// needs the route running on a real server; the client says so rather than
// failing with a parse error.
function mount(server) {
  server.middlewares.use('/catchment/api/site', async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const lat = parseFloat(url.searchParams.get('lat'));
      const lon = parseFloat(url.searchParams.get('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
          lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return send(res, 400, { error: 'lat and lon required, in range' });
      }
      const real = await loadDescriptor(lat, lon);
      const desc = real || syntheticSite(lat, lon);
      return send(res, 200, desc);
    } catch (e) {
      return send(res, 500, { error: String((e && e.message) || e) });
    }
  });
}

export function siteEndpoint() {
  return {
    name: 'catchment-site-endpoint',
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
