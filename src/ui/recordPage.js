// ════════════════════════════════════════════════════════════════════════════
//  YOUR RECORD (landing page)
//  Rank and experience, the entries earned and still to earn, the sites
//  finished, and the account: sign in, create one, or sign out. When the
//  game has no account service configured the account parts are left out
//  and the record is simply this browser's.
// ════════════════════════════════════════════════════════════════════════════

import { Record, ENTRIES, rankOf } from '../game/record.js';
import { Account } from '../net/account.js';

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = iso => {
  try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  catch { return ''; }
};

export function mountRecord(root, siteNames = {}, totalSites = 11) {
  const sec = root.querySelector('#yourRecord');
  const navBtn = root.querySelector('#lpAccount');
  if (!sec) return;

  const render = (acct = Account.state()) => {
    const rec = Record.load();
    const r = rankOf(rec.xp);
    const done = ENTRIES.filter(e => rec.unlocked[e.id])
      .sort((a, b) => (rec.unlocked[b.id] || '').localeCompare(rec.unlocked[a.id] || ''));
    const todo = ENTRIES.filter(e => !rec.unlocked[e.id]);
    const finished = Object.keys(rec.finished);

    const who = !acct.available ? `<p class="lr-acct">Your record is kept in this browser.</p>`
      : acct.signedIn ? `<p class="lr-acct">Signed in as <b>${esc(acct.name)}</b>. Your record and saves are kept in your account.
          <button type="button" class="lr-link" data-act="out">Sign out</button></p>`
      : `<p class="lr-acct">Your record is kept in this browser. Sign in to keep it, and your saves, on any device.</p>
         <div class="lr-acts"><button type="button" class="btn btn-main" data-act="in">Sign in</button>
         <button type="button" class="btn btn-line" data-act="up">Create an account</button></div>`;

    sec.innerHTML = `
      <div class="lr-head">
        <h2 id="yourRecordH">Your record</h2>
        ${who}
      </div>
      <div class="lr-body">
        <div class="lr-rank">
          <p class="lr-k">Rank</p>
          <p class="lr-title">${r.title}</p>
          <p class="lr-xp"><b>${rec.xp.toLocaleString()} XP</b>${r.next ? `. ${r.toNext.toLocaleString()} more to reach ${r.next}.` : '. The highest rank.'}</p>
          <div class="lr-line" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.progress * 100)}"
            aria-label="Progress to the next rank"><i style="width:${(r.progress * 100).toFixed(1)}%"></i></div>
          <p class="lr-k lr-k2">Sites finished</p>
          <p class="lr-sites">${finished.length
            ? `${finished.length} of ${totalSites}: ${finished.map(id => esc(siteNames[id] || id)).join(', ')}.`
            : 'None yet. A site is finished when you play it to the end of its years.'}</p>
          <p class="lr-how">XP comes from living through years, meeting objectives, finishing sites, the end-of-site quiz,
            and the entries on the right. Every entry is for something the simulation measured on your land.</p>
        </div>
        <div class="lr-entries">
          <p class="lr-k">Entries, ${done.length} of ${ENTRIES.length}</p>
          <ul>
            ${done.map(e => `<li class="got"><span class="lr-e"><b>${e.title}</b><span>${e.desc}</span></span>
              <span class="lr-meta">${e.xp} XP<br>${day(rec.unlocked[e.id])}</span></li>`).join('')}
            ${todo.map(e => `<li><span class="lr-e"><b>${e.title}</b><span>${e.desc}</span></span>
              <span class="lr-meta">${e.xp} XP</span></li>`).join('')}
          </ul>
        </div>
      </div>`;

    sec.querySelector('[data-act="in"]')?.addEventListener('click', () => openDialog('in'));
    sec.querySelector('[data-act="up"]')?.addEventListener('click', () => openDialog('up'));
    sec.querySelector('[data-act="out"]')?.addEventListener('click', () => Account.signOut());

    if (navBtn) {
      navBtn.hidden = !acct.available;
      navBtn.textContent = acct.signedIn ? acct.name : 'Sign in';
      navBtn.onclick = () => acct.signedIn ? sec.scrollIntoView({ behavior: 'smooth' }) : openDialog('in');
    }
  };

  // ── the sign-in dialog ─────────────────────────────────────────────────
  const dlg = document.createElement('dialog');
  dlg.className = 'acct';
  dlg.setAttribute('aria-labelledby', 'acctH');
  root.appendChild(dlg);
  let mode = 'in';

  function drawDialog(msg = '', kind = '') {
    const up = mode === 'up', reset = mode === 'reset';
    dlg.innerHTML = `
      <form method="dialog" class="acct-f" novalidate>
        <div class="acct-top">
          <h2 id="acctH">${reset ? 'Reset your password' : up ? 'Create an account' : 'Sign in'}</h2>
          <button type="button" class="acct-x" aria-label="Close">×</button>
        </div>
        <p class="acct-lede">${reset ? 'We will email you a link to set a new password.'
          : 'An account keeps your record and your saved games, so you can carry on from another computer.'}</p>
        ${up ? `<label>Name shown on your record<input name="username" autocomplete="nickname" maxlength="40" required></label>` : ''}
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        ${reset ? '' : `<label>Password<input name="password" type="password" minlength="6"
          autocomplete="${up ? 'new-password' : 'current-password'}" required></label>`}
        <p class="acct-msg ${kind}" role="status" aria-live="polite">${msg}</p>
        <button type="submit" class="btn btn-main acct-go">${reset ? 'Send the link' : up ? 'Create account' : 'Sign in'}</button>
        <p class="acct-alt">
          ${mode === 'in' ? `No account? <button type="button" class="lr-link" data-m="up">Create one</button>.
             <button type="button" class="lr-link" data-m="reset">Forgot your password?</button>`
          : `Already have an account? <button type="button" class="lr-link" data-m="in">Sign in</button>.`}
        </p>
      </form>`;
    dlg.querySelector('.acct-x').addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; drawDialog(); }));
    const form = dlg.querySelector('form');
    // report back in place, so what was typed stays in the fields
    const say = (text, kind = '') => {
      const m = form.querySelector('.acct-msg');
      m.textContent = text; m.className = `acct-msg ${kind}`;
      const go = form.querySelector('.acct-go');
      go.disabled = false;
      go.textContent = reset ? 'Send the link' : up ? 'Create account' : 'Sign in';
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(form);
      const email = String(f.get('email') || '').trim(), password = String(f.get('password') || '');
      const username = String(f.get('username') || '').trim();
      if (!email.includes('@')) return say('Enter your email address.', 'bad');
      if (!reset && password.length < 6) return say('Use a password of at least 6 characters.', 'bad');
      if (up && !username) return say('Enter a name for your record.', 'bad');
      const go = form.querySelector('.acct-go');
      go.disabled = true; go.textContent = 'Working…';
      const res = reset ? await Account.resetPassword(email)
        : up ? await Account.signUp(email, password, username)
        : await Account.signIn(email, password);
      if (res.error) { say(res.error, 'bad'); return; }
      if (reset) { say('Check your email for the link.', 'good'); return; }
      if (res.confirm) { mode = 'in'; drawDialog('Account created. Confirm it with the link we emailed, then sign in.', 'good'); return; }
      dlg.close();
    });
    requestAnimationFrame(() => dlg.querySelector('input')?.focus());
  }

  function openDialog(m) {
    mode = m;
    drawDialog();
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  Account.onChange(render);
  Record.onChange(() => render());
  Account.init();
}
