// ════════════════════════════════════════════════════════════════════════════
//  WORLD MAP  ·  "Play anywhere on Earth"
//  A Leaflet map the player clicks to drop a pin. On click we fetch the site
//  descriptor for that coordinate (synthetic today, Earth Engine later) and
//  show a small preview — climate summary and which archetype it will run —
//  before committing. Confirm navigates to ?lat=..&lon=.. which main.js boots.
//
//  Leaflet is loaded from CDN on demand, the same way the project already
//  pulls fonts and example textures, so it costs nothing until this screen
//  is actually opened.
// ════════════════════════════════════════════════════════════════════════════

const LEAFLET_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
const LEAFLET_JS  = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';

function loadOnce(tag, attrs) {
  return new Promise((resolve, reject) => {
    const sel = tag === 'script' ? `script[src="${attrs.src}"]` : `link[href="${attrs.href}"]`;
    if (document.querySelector(sel)) return resolve();
    const el = document.createElement(tag);
    Object.assign(el, attrs);
    el.onload = resolve;
    el.onerror = () => reject(new Error(`failed to load ${attrs.src || attrs.href}`));
    document.head.appendChild(el);
  });
}

async function ensureLeaflet() {
  await loadOnce('link', { rel: 'stylesheet', href: LEAFLET_CSS });
  await loadOnce('script', { src: LEAFLET_JS });
  return window.L;
}

function annual(desc) {
  return Math.round(desc.monthlyRain.reduce((a, b) => a + b, 0));
}

export async function openWorldMap() {
  const host = document.createElement('div');
  host.id = 'worldmap';
  host.innerHTML = `
    <style>
      #worldmap{position:fixed;inset:0;z-index:5000;background:#0F0C08;display:flex;flex-direction:column;
        font-family:'Space Grotesk',system-ui,sans-serif;color:var(--marl,#EDE4D0)}
      #worldmap header{display:flex;align-items:flex-end;gap:var(--s4,16px);
        padding:18px 24px 14px;border-bottom:1px solid rgba(237,228,208,0.16)}
      #worldmap .wm-eyebrow{font-family:'JetBrains Mono',monospace;font-size:10px;
        letter-spacing:0.28em;text-transform:uppercase;color:var(--water,#5AB0CC);display:block}
      #worldmap header h2{margin:4px 0 0;font-family:'Fraunces',Georgia,serif;
        font-variation-settings:'SOFT' 0,'WONK' 1,'opsz' 60;
        font-size:28px;font-weight:500;letter-spacing:-0.02em;line-height:1}
      #worldmap header p{margin:5px 0 0;font-size:12.5px;color:#A79D8D;max-width:52ch}
      #worldmap .wm-back{margin-left:auto;background:none;border:1px solid rgba(237,228,208,0.22);
        color:var(--marl,#EDE4D0);padding:9px 18px;border-radius:2px;cursor:pointer;
        font:inherit;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;
        transition:background .22s,border-color .22s}
      #worldmap .wm-back:hover{background:rgba(237,228,208,0.07);border-color:rgba(237,228,208,0.4)}
      #wm-map{flex:1;min-height:0;filter:saturate(.55) contrast(.94) brightness(.82)}
      #wm-panel{position:absolute;right:24px;bottom:24px;width:312px;
        background:rgba(18,15,10,0.93);border:1px solid rgba(237,228,208,0.18);
        border-radius:3px;padding:20px;backdrop-filter:blur(10px);display:none;z-index:6000;
        box-shadow:0 18px 48px rgba(0,0,0,.55)}
      #wm-panel.show{display:block}
      #wm-panel::before{content:'';position:absolute;left:0;top:0;bottom:0;width:2px;
        background:var(--wm-band,#D2903A)}
      #wm-panel h3{margin:0;font-family:'JetBrains Mono',monospace;font-size:10px;
        letter-spacing:0.24em;text-transform:uppercase;color:#6E675C;font-weight:500}
      #wm-panel .wm-coord{font-family:'Fraunces',Georgia,serif;
        font-variation-settings:'opsz' 40;font-size:19px;margin:3px 0 14px;letter-spacing:-0.01em}
      #wm-panel .wm-row{display:flex;justify-content:space-between;align-items:baseline;
        font-size:12.5px;padding:5px 0;color:#A79D8D;
        border-bottom:1px solid rgba(237,228,208,0.07)}
      #wm-panel .wm-row span:last-child{color:var(--marl,#EDE4D0);
        font-family:'JetBrains Mono',monospace;font-size:12px;font-variant-numeric:tabular-nums}
      #wm-panel .wm-arch{margin:14px 0 0;padding:8px 11px;
        background:rgba(237,228,208,0.05);border-left:2px solid var(--wm-band,#D2903A);
        font-size:11.5px;color:#BCB2A0;line-height:1.5}
      #wm-panel button.wm-go{width:100%;margin-top:14px;background:var(--wm-band,#D2903A);
        border:0;color:#14110B;padding:12px;border-radius:2px;cursor:pointer;font:inherit;
        font-size:11.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;
        transition:opacity .22s}
      #wm-panel button.wm-go:hover:not(:disabled){opacity:.86}
      #wm-panel button.wm-go:disabled{opacity:.32;cursor:default}
      #wm-hint{position:absolute;left:24px;bottom:24px;max-width:300px;
        background:rgba(18,15,10,0.9);border:1px solid rgba(237,228,208,0.14);
        border-radius:3px;padding:10px 14px;font-size:11.5px;color:#A79D8D;z-index:6000;
        line-height:1.5}
      @media (max-width:720px){
        #wm-panel{right:12px;left:12px;bottom:12px;width:auto}
        #wm-hint{display:none}
      }
    </style>
    <header>
      <div>
        <span class="wm-eyebrow">Site selection</span>
        <h2>Anywhere on Earth</h2>
        <p>Click any land point. Terrain, soil, rainfall and species are read from that coordinate.</p>
      </div>
      <button class="wm-back">Back</button>
    </header>
    <div id="wm-map"></div>
    <div id="wm-hint">Click a point to preview it.</div>
    <div id="wm-panel">
      <h3 id="wm-name">Selected point</h3>
      <div class="wm-coord" id="wm-coord">—</div>
      <div class="wm-row"><span>Annual rainfall</span><span id="wm-rain">—</span></div>
      <div class="wm-row"><span>Mean temp</span><span id="wm-temp">—</span></div>
      <div class="wm-row"><span>Storm intensity</span><span id="wm-storm">—</span></div>
      <div class="wm-row"><span>Infiltration</span><span id="wm-inf">—</span></div>
      <div class="wm-row"><span>Ground cover</span><span id="wm-cover">—</span></div>
      <div class="wm-arch" id="wm-arch">—</div>
      <button class="wm-go" id="wm-go" disabled>Restore this ground</button>
    </div>
  `;
  document.body.appendChild(host);

  const close = () => host.remove();
  host.querySelector('.wm-back').addEventListener('click', close);

  let L;
  try {
    L = await ensureLeaflet();
  } catch (e) {
    host.querySelector('#wm-hint').textContent = 'Map failed to load (offline?). ' + e.message;
    return;
  }

  const map = L.map('wm-map', { worldCopyJump: true, minZoom: 2 }).setView([12, 8], 3);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap', maxZoom: 12,
  }).addTo(map);

  let marker = null;
  let picked = null;
  const panel = host.querySelector('#wm-panel');
  const go = host.querySelector('#wm-go');

  map.on('click', async (ev) => {
    const { lat, lng } = ev.latlng;
    if (marker) marker.remove();
    marker = L.marker([lat, lng]).addTo(map);
    host.querySelector('#wm-hint').textContent = 'Loading descriptor…';
    go.disabled = true;

    try {
      const res = await fetch(`/catchment/api/site?lat=${lat}&lon=${lng}`);
      if (!res.ok) throw new Error(`endpoint returned ${res.status}`);

      // If the site service is not running, the request falls through to the
      // page-not-found fallback and we are handed index.html. Parsing that as
      // JSON throws "Unexpected token '<'", which tells the player nothing
      // about what is actually wrong, so name the real problem instead.
      const body = await res.text();
      if (/^\s*</.test(body)) {
        throw new Error(
          'the site service is not answering. It runs with "npm run dev" or ' +
          '"npm run preview"; a statically hosted build has no server to answer it.');
      }
      let desc;
      try {
        desc = JSON.parse(body);
      } catch {
        throw new Error('the site service returned something that is not JSON');
      }
      if (desc.error) throw new Error(desc.error);
      picked = { lat, lon: lng };

      host.querySelector('#wm-name').textContent = 'Selected point';
      host.querySelector('#wm-coord').textContent = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
      host.querySelector('#wm-rain').textContent = `${annual(desc)} mm/yr`;
      const meanT = Math.round(desc.monthlyTemp.reduce((a, b) => a + b, 0) / 12);
      host.querySelector('#wm-temp').textContent = `${meanT} °C`;
      host.querySelector('#wm-storm').textContent = `${desc.stormIntensity} mm/h`;
      host.querySelector('#wm-inf').textContent = desc.infiltrationClass;
      host.querySelector('#wm-cover').textContent = desc.landCover || 'unknown';

      // Colour the panel by this point's aridity class, matching the menu, so
      // the accent reports the site rather than decorating the dialog.
      const pet = desc.monthlyPET.reduce((a, b) => a + b, 0);
      const ai = pet > 0 ? annual(desc) / pet : 1;
      const band = ai < 0.05 ? ['#B4472B', 'hyper-arid'] : ai < 0.20 ? ['#D2903A', 'arid']
                 : ai < 0.50 ? ['#8E9A4B', 'semi-arid'] : ai < 0.65 ? ['#5F9257', 'dry subhumid']
                 : ['#3F8A6E', 'humid'];
      panel.style.setProperty('--wm-band', band[0]);

      const synthetic = desc.source && desc.source.startsWith('SYNTHETIC');
      host.querySelector('#wm-arch').innerHTML =
        `<b>${band[1]}</b> · aridity index ${ai.toFixed(2)}<br>` +
        `Runs the ${desc.archetype} archetype` +
        (synthetic ? ' · climate is synthetic, not measured' : '');
      panel.classList.add('show');

      // Water, ice and built-up ground have nothing to restore.
      if (desc.playable === false) {
        host.querySelector('#wm-hint').textContent =
          `That point is ${desc.landCover}. Pick land with something growing on it.`;
        go.disabled = true;
      } else {
        host.querySelector('#wm-hint').textContent = 'Click elsewhere to pick a different point.';
        go.disabled = false;
      }
    } catch (e) {
      host.querySelector('#wm-hint').textContent = 'Could not load that point: ' + e.message;
      panel.classList.remove('show');
    }
  });

  go.addEventListener('click', () => {
    if (!picked) return;
    location.search = `?lat=${picked.lat.toFixed(4)}&lon=${picked.lon.toFixed(4)}`;
  });
}
