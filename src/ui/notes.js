// ════════════════════════════════════════════════════════════════════════════
//  NOTEBOOK
//  Collects field notes as the player earns them, shows the newest in the
//  year report, keeps them all in the Notes tab, and runs the short quiz on
//  the results screen.
// ════════════════════════════════════════════════════════════════════════════

import { NOTES, quizFor } from '../config/fieldNotes.js';
import { GUIDANCE } from '../config/guidance.js';

const el = id => document.getElementById(id);

export class Notebook {
  constructor(biome, hud) {
    this.biome = biome;
    this.hud = hud;
    this.found = [];          // in the order found
    this.unshown = [];        // found but not yet shown in a report
    // the site's own facts, written by its advisor, arrive from the second
    // year on, one every three years, once there is something on the ground
    // to connect them to
    const g = biome.atlasId?null:GUIDANCE[biome.id];
    this.siteNotes = (g?.tips || []).map((t, i) => ({
      id: `site-${i}`, title: t.title, body: t.body, site: true,
      who: g.advisor ? `${g.advisor.name}, ${g.advisor.role.split(',')[0].toLowerCase()}` : null,
      atYear: 2 + 3 * i,
    }));
    this.render();
  }

  has(id) { return this.found.some(n => n.id === id); }

  add(note, year = 0) {
    if (this.has(note.id)) return false;
    const entry = { ...note, year };
    this.found.push(entry);
    this.unshown.push(entry);
    this.render();
    return true;
  }

  // Check every note against what just happened. Returns the new ones.
  check(c) {
    const fresh = [];
    for (const n of NOTES) {
      if (this.has(n.id)) continue;
      let ok = false;
      try { ok = !!n.when(c); } catch { ok = false; }
      if (ok && this.add(n, c.year)) fresh.push(this.found[this.found.length - 1]);
    }
    for (const n of this.siteNotes)
      if (c.sum && c.year >= n.atYear && this.add(n, c.year)) fresh.push(this.found[this.found.length - 1]);
    return fresh;
  }

  // One note per report, oldest first, so a year with several finds does not
  // bury the report under reading.
  takeForReport() { return this.unshown.shift() || null; }

  // Mid-year finds (a tool applied) are announced without stopping play.
  announce(notes) {
    for (const n of notes) this.unshown = this.unshown.filter(x => x !== n);
    for (const n of notes) this.hud.toast(`<b>New field note:</b> ${n.title}. Read it in the Notes tab.`, 'good');
  }

  render() {
    const list = el('notesList');
    const count = el('notesCount');
    if (count) count.textContent = this.found.length ? String(this.found.length) : '';
    if (!list) return;
    if (!this.found.length) {
      list.innerHTML = '<p class="notes-empty">Notes appear here as things happen on your site: a dry year, ' +
        'a fire, the first snow, the crust breaking where you ripped it.</p>';
      return;
    }
    list.innerHTML = [...this.found].reverse().map(n =>
      `<article class="note"><h4>${n.title}</h4><p>${n.body}</p>` +
      `<span class="note-meta">${n.year ? `Year ${n.year}` : 'Before the first year'}` +
      `${n.who ? `. ${n.who}` : ''}</span></article>`).join('');
  }

  // ── quiz ──────────────────────────────────────────────────────────────
  mountQuiz(card, onDone = () => {}, onAnswer = () => {}) {
    if (!card) return;
    const qs = quizFor(this.found.filter(n => !n.site).map(n => n.id));
    if (!qs.length) return;
    const box = document.createElement('section');
    box.className = 'quiz';
    let score = 0, done = 0;
    box.innerHTML = `<h3>What did this place teach you?</h3>
      <p class="quiz-lede">${qs.length} questions from your field notes.</p>` +
      qs.map((q, i) => `<div class="quiz-q" data-q="${i}"><p>${q.q}</p><div class="quiz-opts">` +
        q.options.map((o, k) => `<button type="button" data-k="${k}"><span class="mk" aria-hidden="true">` +
          `${'abc'[k]}</span><span>${o}</span></button>`).join('') +
        `</div><p class="quiz-why" hidden></p></div>`).join('') +
      `<p class="quiz-score" hidden></p>`;
    box.querySelectorAll('.quiz-q').forEach(node => {
      const q = qs[Number(node.dataset.q)];
      node.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const k = Number(b.dataset.k);
        node.querySelectorAll('button').forEach(x => {
          x.disabled = true;
          const kk = Number(x.dataset.k);
          if (kk === q.answer) { x.classList.add('right'); x.querySelector('.mk').textContent = '✓'; }
          else if (kk === k) { x.classList.add('wrong'); x.querySelector('.mk').textContent = '✗'; }
        });
        if (k === q.answer) score++;
        onAnswer(k === q.answer);
        const why = node.querySelector('.quiz-why');
        why.textContent = (k === q.answer ? 'Right. ' : 'Not quite. ') + q.why;
        why.hidden = false;
        if (++done === qs.length) {
          const s = box.querySelector('.quiz-score');
          s.textContent = `${score} of ${qs.length} right.`;
          s.hidden = false;
          onDone(score, qs.length);
        }
      }));
    });
    const acts = card.querySelector('.acts');
    card.insertBefore(box, acts);
  }
}
