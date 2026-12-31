// ════════════════════════════════════════════════════════════════════════════
//  SOUNDSCAPE
//  Every sound is synthesised with the Web Audio API, as in the original
//  Desert Bloom prototype, so there are no files to load. What changes is
//  what drives it. The ambience is read from the simulation a few times a
//  second, so it reports the land rather than decorating it:
//
//    wind     louder in the harmattan and on bare ground, muffled under snow
//    rain     follows the rain actually falling; snow falls silently
//    birds    call more often as cover and biodiversity come back, and stop
//             in a frozen winter
//    insects  a warm, green site hums in the growing season
//    fire     crackles while cells are burning
//
//  The interface sounds are short and quiet: a tool going into the ground,
//  the year starting, the year ending, a choice made, an entry for the
//  record. Nothing plays until the player has clicked (browsers require it),
//  and the switch is remembered.
// ════════════════════════════════════════════════════════════════════════════

const KEY = 'catchment.sound.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let ctx = null, master = null, noiseBuf = null;
let beds = null;
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* private mode */ }
let duck = 1;                 // lowered while the pause menu is open
let birdTimer = 0, birdRate = 0;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    // pinkish noise (Paul Kellet's filter) sounds like air rather than hiss
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function loop(filterType, freq, q = 0.7) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(0, Math.random() * 2);
  return { src, f, g };
}

function buildBeds() {
  if (beds || !audio()) return;
  beds = {
    wind: loop('bandpass', 420, 0.5),
    rain: loop('highpass', 2400, 0.4),
    drum: loop('lowpass', 500, 0.6),       // the low body of heavy rain
    insects: loop('bandpass', 4600, 6),
    fire: loop('bandpass', 1300, 1.2),
  };
  // insects pulse rather than drone
  const lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.frequency.value = 13; depth.gain.value = 0.5;
  const pulse = ctx.createGain(); pulse.gain.value = 0.5;
  beds.insects.g.disconnect(); beds.insects.g.connect(pulse); pulse.connect(master);
  lfo.connect(depth); depth.connect(pulse.gain); lfo.start();
}

function set(bed, v, tau = 0.6) {
  if (bed) bed.g.gain.setTargetAtTime(v * duck, ctx.currentTime, tau);
}

// ── public ────────────────────────────────────────────────────────────────
export const Sound = {
  get enabled() { return enabled; },

  // first click in the level: build the ambience
  start() { if (audio()) buildBeds(); },

  toggle(v = !enabled) {
    enabled = v;
    try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* ignore */ }
    if (!ctx && v) audio();
    if (ctx) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.15);
    if (v) buildBeds();
    return enabled;
  },

  duck(on) { duck = on ? 0.25 : 1; },

  // Called a few times a second with the live simulation.
  update(eco, { live, dt }) {
    if (!ctx || !beds || !enabled) return;
    const s = eco.stats, cold = eco.cold;
    const frozen = cold && (eco.airT < 0 || eco.climate.swe > 5);
    const snowing = cold && eco.airT < 0.5;
    const cover = clamp(s.cover ?? 0, 0, 1), canopy = clamp((s.canopy ?? 0) * 3, 0, 1);
    // wind: stronger over open ground and in the harmattan, dulled by snow
    const wind = 0.045 + (eco.isHarmattan ? 0.05 : 0) + (1 - Math.max(cover, canopy)) * 0.025;
    set(beds.wind, wind);
    beds.wind.f.frequency.setTargetAtTime(frozen ? 260 : 420 + Math.sin(performance.now() / 4100) * 90, ctx.currentTime, 1.2);
    // rain, only while the year is being lived and only as rain
    const rate = live && !snowing ? clamp((eco.rainNow || 0) / Math.max(400, (eco.annual || 600) * 2.5), 0, 1) : 0;
    set(beds.rain, rate * 0.11, 0.8);
    set(beds.drum, rate * rate * 0.06, 0.8);
    // insects: warm, green, growing
    const warm = clamp(((eco.airT ?? eco.site.monthlyTemp[eco.month || 0]) - 14) / 12, 0, 1);
    const growing = eco.isWet || (!cold && !eco.isDry);
    set(beds.insects, warm * Math.max(cover, canopy) * (growing ? 1 : 0.3) * 0.022, 1.5);
    // fire
    set(beds.fire, clamp((s.burning || 0) / 60, 0, 1) * 0.12, 0.3);
    if (s.burning) beds.fire.f.frequency.setValueAtTime(900 + Math.random() * 1400, ctx.currentTime);
    // birds: a call every so often, more as the land comes back
    birdRate = frozen ? 0 : 0.04 + clamp((s.bio ?? 0) * 0.6 + cover * 0.3 + canopy * 0.4, 0, 1) * 0.45;
    birdTimer -= dt;
    if (birdTimer <= 0) {
      if (birdRate > 0.05 && Math.random() < birdRate) bird(cold);
      birdTimer = 1.2 + Math.random() * 2.6;
    }
  },

  // ── interface ───────────────────────────────────────────────────────────
  // a tool going into the ground: a dull thud with a little grit
  apply() {
    if (!audio() || !enabled) return;
    const t = ctx.currentTime;
    tone(92, t, 0.16, 0.22, 'sine', 60);
    burst(t, 0.12, 900, 0.09);
  },
  // the year starts: one soft wooden tick
  yearStart() {
    if (!audio() || !enabled) return;
    const t = ctx.currentTime;
    tone(880, t, 0.05, 0.07, 'triangle');
    tone(1320, t + 0.01, 0.04, 0.03, 'sine');
  },
  // the year ends: a low bell, two partials, long tail
  yearEnd() {
    if (!audio() || !enabled) return;
    const t = ctx.currentTime;
    tone(392, t, 1.8, 0.09, 'sine');
    tone(587.3, t, 1.2, 0.04, 'sine');
    tone(784, t + 0.005, 0.6, 0.02, 'sine');
  },
  choose() {
    if (!audio() || !enabled) return;
    tone(660, ctx.currentTime, 0.06, 0.06, 'triangle');
  },
  // an entry for the record: two notes a fifth apart
  record() {
    if (!audio() || !enabled) return;
    const t = ctx.currentTime;
    tone(523.3, t, 0.5, 0.07, 'sine');
    tone(784, t + 0.12, 0.7, 0.06, 'sine');
  },
  answer(right) {
    if (!audio() || !enabled) return;
    const t = ctx.currentTime;
    if (right) { tone(659.3, t, 0.25, 0.06, 'sine'); tone(987.8, t + 0.08, 0.35, 0.05, 'sine'); }
    else tone(220, t, 0.2, 0.06, 'triangle');
  },
};

function tone(freq, t, dur, vol, type = 'sine', glideTo = null) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function burst(t, dur, freq, vol) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}

// Three kinds of call, chosen at random: a falling whistle, a short trill,
// and (in the north) a two-note tit-like call.
function bird(cold) {
  const t = ctx.currentTime, pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const out = ctx.createGain(); out.gain.value = 0.05 + Math.random() * 0.04;
  if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; out.connect(pan); pan.connect(master); } else out.connect(master);
  const kind = Math.random();
  const note = (f0, f1, at, dur) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.exponentialRampToValueAtTime(1, t + at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    o.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + dur + 0.02);
  };
  const base = 2600 + Math.random() * 1600;
  if (cold && kind < 0.45) { note(base * 1.2, base * 1.15, 0, 0.12); note(base * 0.9, base * 0.85, 0.18, 0.14); }
  else if (kind < 0.7) { note(base * 1.25, base * 0.8, 0, 0.32); }
  else { const n = 4 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) note(base, base * 1.1, i * 0.06, 0.045); }
}
