// ════════════════════════════════════════════════════════════════════════════
//  TUTORIAL
//  Restoration fails slowly and quietly, so a player who does the obvious thing
//  first — sow seed on sealed ground — watches nothing happen for a decade and
//  concludes the game is broken. This walks through the order that actually
//  works, and each step waits on a real condition rather than a timer.
// ════════════════════════════════════════════════════════════════════════════

const KEY = 'catchment.tutorial.done.v1';

export const LESSONS = {
  sahel: [
    {
      id: 'look',
      title: 'Read the ground first',
      body: 'This land is sealed: rain runs off a crust instead of soaking in. ' +
            'Press <kbd>X</kbd> to colour the terrain by what the simulation knows. ' +
            'Cycle to <b>Surface sealing</b> and look at how much of the block is red.',
      done: ctx => ctx.overlayUsed,
    },
    {
      id: 'perimeter',
      title: 'Draw a block to work in',
      body: 'Click the ground three or more times to trace a perimeter, then press ' +
            '<kbd>Enter</kbd> to close it. Everything you do is applied to a block, ' +
            'the way restoration is actually managed.',
      done: ctx => ctx.perimeterClosed,
    },
    {
      id: 'rip',
      title: 'Break the crust before anything else',
      body: 'Choose <b>Rip the crust</b> and apply it. Seed sown on a sealed surface ' +
            'will not germinate however much you buy, so this comes first. Watch the ' +
            'ground change colour where you rip it.',
      done: ctx => ctx.applied.has('rip'),
    },
    {
      id: 'seed',
      title: 'Now the seed has somewhere to go',
      body: 'Draw a block over the ripped ground and apply <b>Broadcast seed</b>. ' +
            'Nothing appears yet: germination waits on the rains, which arrive in July.',
      done: ctx => ctx.applied.has('seed'),
    },
    {
      id: 'fence',
      title: 'Protect it, or lose it',
      body: 'There are herds on this land. Seedlings are grazed off in their first ' +
            'season unless you fence them. Apply an <b>Exclosure</b> over what you sowed, ' +
            'and watch the consent figure, because that forage belonged to someone.',
      done: ctx => ctx.applied.has('fence'),
    },
    {
      id: 'measure',
      title: 'You are paid for evidence, not outcomes',
      body: 'Press <kbd>Shift+Q</kbd> to read a quadrat, or <kbd>T</kbd> to run a transect ' +
            'between two placed points. Payment is made on the lower bound of your sampling, ' +
            'so a thin survey under-claims a real recovery.',
      done: ctx => ctx.quadrats >= 3,
    },
    {
      id: 'time',
      title: 'Now give it years',
      body: 'Press <b>Start year</b> (or <kbd>Space</kbd>) to live through a year. The clock ' +
            'stops at the end of each one and shows what the weather did. Grass takes seasons, ' +
            'trees take a decade. <kbd>Y</kbd> shows the chart, <kbd>C</kbd> compares against ' +
            'the same land left untreated. That difference is the only real score.',
      done: ctx => ctx.year >= 3,
    },
  ],
  delta: [
    { id: 'look', title: 'Read the water first',
      body: 'The tide floods this delta twice a day and salinity falls away from the creeks. ' +
            'Press <kbd>X</kbd> and cycle to <b>Salinity</b>: only the salt-tolerant species ' +
            'will hold the ground nearest the channels.',
      done: ctx => ctx.overlayUsed },
    { id: 'clear', title: 'The invaders came first',
      body: 'Nypa palm and mangrove fern hold ground that mangrove cannot get back. ' +
            'Draw a block and apply <b>Clear invasive</b>.',
      done: ctx => ctx.applied.has('clear') },
    { id: 'propagule', title: 'Plant into the gap you made',
      body: 'Apply <b>Propagule planting</b> over the cleared ground, quickly: bare mud ' +
            'is retaken by the fern within a season or two.',
      done: ctx => ctx.applied.has('propagule') },
    { id: 'time', title: 'Give it years',
      body: 'Press <b>Start year</b> (or <kbd>Space</kbd>) to live through a year. <kbd>Y</kbd> shows the chart, <kbd>C</kbd> ' +
            'compares against the untreated delta.',
      done: ctx => ctx.year >= 3 },
  ],
  rainforest: [
    { id: 'look', title: 'The canopy is the whole problem',
      body: 'Weed thickets hold the gaps open and cure into fuel every dry season. ' +
            'Press <kbd>X</kbd> and cycle to <b>Cured fuel</b> to see where a fire would run.',
      done: ctx => ctx.overlayUsed },
    { id: 'weed', title: 'Open the gap',
      body: 'Draw a block over a thicket and apply <b>Weed the gap</b>, so seedlings ' +
            'can see light.',
      done: ctx => ctx.applied.has('weed') },
    { id: 'plant', title: 'Plant before it closes again',
      body: 'Apply <b>Tree planting</b> on the weeded ground. The dropdown lets you choose ' +
            'the species: fast light-demanders close the canopy, shade-tolerant hardwoods ' +
            'establish underneath and outlive them.',
      done: ctx => ctx.applied.has('plant') },
    { id: 'firebreak', title: 'Keep fire out of it',
      body: 'One dry-season fire undoes a decade here. Apply a <b>Cut firebreak</b> along ' +
            'the edge of your planting.',
      done: ctx => ctx.applied.has('firebreak') },
    { id: 'time', title: 'Give it years',
      body: 'Press <b>Start year</b> (or <kbd>Space</kbd>) to live through a year. <kbd>Y</kbd> shows the chart, <kbd>C</kbd> ' +
            'the land left untreated.',
      done: ctx => ctx.year >= 3 },
  ],
};

export class Tutorial {
  constructor(biomeId, hud) {
    this.steps = LESSONS[biomeId] || LESSONS.sahel;
    this.hud = hud;
    this.index = 0;
    this.active = false;
    this.ctx = { overlayUsed: false, perimeterClosed: false, applied: new Set(), quadrats: 0, year: 0 };
    this.el = document.getElementById('tutorial');
  }

  static completed() {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  }
  static markComplete() {
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
  }

  start() {
    if (!this.el) return;
    this.active = true;
    this.render();
  }

  skip() {
    this.active = false;
    if (this.el) this.el.classList.add('hidden');
    Tutorial.markComplete();
  }

  // called on every relevant player action; advances when the step's own
  // condition is satisfied, never on a timer
  notify(event, value) {
    if (!this.active) return;
    if (event === 'overlay') this.ctx.overlayUsed = true;
    if (event === 'perimeter') this.ctx.perimeterClosed = true;
    if (event === 'applied') this.ctx.applied.add(value);
    if (event === 'quadrat') this.ctx.quadrats++;
    if (event === 'year') this.ctx.year = value;

    const step = this.steps[this.index];
    if (step && step.done(this.ctx)) {
      this.index++;
      if (this.index >= this.steps.length) {
        this.hud.log('That is the whole loop. The rest is judgement.', 'good');
        this.skip();
      } else {
        this.render();
      }
    }
  }

  render() {
    const step = this.steps[this.index];
    if (!step || !this.el) return;
    this.el.classList.remove('hidden');
    this.el.innerHTML = `
      <div class="tstep">${this.index + 1} of ${this.steps.length}</div>
      <h3>${step.title}</h3>
      <p>${step.body}</p>
      <div class="tacts">
        <button id="tutNext" class="ghost">Skip this step</button>
        <button id="tutSkip" class="ghost">Don't show again</button>
      </div>`;
    const next = document.getElementById('tutNext');
    const skip = document.getElementById('tutSkip');
    if (next) next.addEventListener('click', () => {
      this.index++;
      if (this.index >= this.steps.length) this.skip(); else this.render();
    });
    if (skip) skip.addEventListener('click', () => this.skip());
  }
}
