// ════════════════════════════════════════════════════════════════════════════
//  ACCOUNTS AND CLOUD SAVES
//  Optional, through Supabase, as in the original Desert Bloom prototype. Set
//  VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in a .env file (see
//  .env.example) and run supabase/schema.sql once in the project's SQL
//  editor. Without them the game runs exactly as before: the record and the
//  saves stay in this browser, and nothing offers to sign in.
//
//  The browser copy is always written first, so the game never waits on the
//  network. When signed in:
//    the record (XP, entries, sites finished) and the best result per site
//    are merged with the account's copy on sign-in and pushed after changes;
//    a save is written to the account as well, one slot per site, and
//    loading takes whichever copy is newer.
// ════════════════════════════════════════════════════════════════════════════

import { createClient } from '@supabase/supabase-js';
import { Record, mergeRecords } from '../game/record.js';

// Accounts are switched off for now. With this false the game never
// connects to Supabase, even if a .env is present: the record and saves stay
// in the browser and no sign-in buttons are shown. Set it to true to use them.
export const ACCOUNTS_ENABLED = false;

const URL = ACCOUNTS_ENABLED ? import.meta.env?.VITE_SUPABASE_URL : null;
const ANON = ACCOUNTS_ENABLED ? import.meta.env?.VITE_SUPABASE_ANON_KEY : null;
const PROGRESS_KEY = 'catchment.progress.v1';

let client = null;
if (URL && ANON) {
  try { client = createClient(URL, ANON, { auth: { persistSession: true, autoRefreshToken: true } }); }
  catch (e) { console.warn('[account] could not start Supabase:', e.message); }
}

let user = null, profileName = null;
const listeners = new Set();
const emit = () => { for (const fn of listeners) { try { fn(Account.state()); } catch { /* ignore */ } } };

function localProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; } catch { return {}; }
}
function mergeProgress(a = {}, b = {}) {
  const out = { ...b };
  for (const [id, r] of Object.entries(a)) {
    const o = out[id];
    if (!o || r.met > o.met || (r.met === o.met && r.delta > o.delta)) out[id] = r;
  }
  return out;
}

// Plain words for what went wrong, rather than the service's error codes.
function explain(error) {
  const m = (error?.message || String(error || '')).toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match an account.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'There is already an account with that email. Sign in instead.';
  if (m.includes('password should be')) return 'Use a password of at least 6 characters.';
  if (m.includes('email not confirmed')) return 'Confirm your email first. The link is in the message we sent.';
  if (m.includes('rate limit')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Could not reach the account service. Check your connection.';
  return error?.message || 'Something went wrong. Try again.';
}

let pushTimer = null;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => Account.push(), 1500);
}

export const Account = {
  get available() { return !!client; },
  get user() { return user; },

  state() {
    return { available: !!client, signedIn: !!user, email: user?.email || null,
             name: profileName || user?.user_metadata?.username || user?.email?.split('@')[0] || null };
  },

  onChange(fn) { listeners.add(fn); fn(this.state()); return () => listeners.delete(fn); },

  async init() {
    if (!client) return this.state();
    const { data } = await client.auth.getSession();
    user = data.session?.user || null;
    client.auth.onAuthStateChange((_event, session) => {
      const was = user?.id;
      user = session?.user || null;
      if (user && user.id !== was) this.pull();
      emit();
    });
    if (user) await this.pull();
    // push the record after it changes, while signed in
    Record.onChange(() => { if (user) schedulePush(); });
    emit();
    return this.state();
  },

  async signUp(email, password, username) {
    if (!client) return { error: 'Accounts are not set up on this copy of the game.' };
    const { data, error } = await client.auth.signUp({ email, password, options: { data: { username } } });
    if (error) return { error: explain(error) };
    // with email confirmation on, there is no session until the link is used
    return { ok: true, confirm: !data.session };
  },

  async signIn(email, password) {
    if (!client) return { error: 'Accounts are not set up on this copy of the game.' };
    const { error } = await client.auth.signInWithPassword({ email, password });
    return error ? { error: explain(error) } : { ok: true };
  },

  async resetPassword(email) {
    if (!client) return { error: 'Accounts are not set up on this copy of the game.' };
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    return error ? { error: explain(error) } : { ok: true };
  },

  async signOut() {
    if (client) await client.auth.signOut();
    user = null; profileName = null; emit();
  },

  // Fetch the account's copy, merge it with this browser's, keep the result
  // in both places.
  async pull() {
    if (!client || !user) return;
    try {
      const { data, error } = await client.from('player_state').select('*').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      profileName = data?.username || user.user_metadata?.username || null;
      const rec = mergeRecords(Record.load(), data?.record || null);
      Record.save(rec, { quiet: true });
      const prog = mergeProgress(localProgress(), data?.progress || {});
      try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog)); } catch { /* ignore */ }
      await this.push();
      emit();
    } catch (e) { console.warn('[account] pull failed:', e.message); }
  },

  async push() {
    if (!client || !user) return;
    try {
      const { error } = await client.from('player_state').upsert({
        user_id: user.id,
        username: profileName || user.user_metadata?.username || null,
        record: Record.load(),
        progress: localProgress(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) throw error;
    } catch (e) { console.warn('[account] push failed:', e.message); }
  },

  // ── saves ───────────────────────────────────────────────────────────────
  async saveRemote(payload) {
    if (!client || !user) return { ok: false };
    try {
      const { error } = await client.from('game_saves').upsert({
        user_id: user.id, level_id: payload.biome, scenario: payload.climate?.scenario || null,
        year: payload.state?.year ?? null, payload, updated_at: payload.saved || new Date().toISOString(),
      }, { onConflict: 'user_id,level_id' });
      if (error) throw error;
      return { ok: true };
    } catch (e) { console.warn('[account] cloud save failed:', e.message); return { ok: false, error: explain(e) }; }
  },

  async loadRemote(levelId) {
    if (!client || !user) return null;
    try {
      const { data, error } = await client.from('game_saves').select('payload, updated_at')
        .eq('user_id', user.id).eq('level_id', levelId).maybeSingle();
      if (error) throw error;
      return data?.payload || null;
    } catch (e) { console.warn('[account] cloud load failed:', e.message); return null; }
  },
};

// The newer of two saves for the same site
export function newerSave(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return (a.saved || '') >= (b.saved || '') ? a : b;
}
