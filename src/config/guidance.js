// ════════════════════════════════════════════════════════════════════════════
//  GUIDANCE
//  Ported from the reference project's guide/build-order pattern. The single
//  biggest reason a restoration sim feels opaque is that the player is handed
//  a palette of treatments with no stated order, when order is the entire
//  point: in a dryland you cannot plant into ground that sheds its rainfall,
//  and in a logged forest you cannot establish shade species into a weed
//  thicket that burns every dry season.
//
//  Each site therefore carries an advisor, an ordered build sequence with a
//  reason per step, and a `done` predicate so the advisor can work out which
//  step the player is actually on and say so, rather than repeating a fixed
//  tutorial line.
// ════════════════════════════════════════════════════════════════════════════

export const GUIDANCE = {

  sahel: {
    advisor: { initials: 'AD', name: 'Aminata Diallo', role: 'Rangeland scientist' },
    rule: 'Water first, then roots, then canopy. Nothing survives ground that sheds its own rainfall.',
    buildOrder: [
      { step: 1, tool: 'rip', action: 'Rip the crust',
        tip: 'Start here. Sealed ground sheds most of the rain that lands on it, so seed and seedlings are wasted until the surface is broken.',
        done: s => s.crust < 0.55 },
      { step: 2, tool: 'bund', action: 'Stone bunds',
        tip: 'Lay bunds across the slope, not down it. They pond runoff long enough for it to soak in instead of leaving the site.',
        done: s => s.moist > 0.10 },
      { step: 3, tool: 'fence', action: 'Exclosure',
        tip: 'Fence before you sow, not after. Unfenced seedlings are grazed off in their first season and the money is gone.',
        done: s => s.fencedShare > 0.12 },
      { step: 4, tool: 'seed', action: 'Broadcast seed',
        tip: 'Sow into ripped, fenced ground. Annual grasses establish first and hold the surface while the perennials get going.',
        done: s => s.cover > 0.06 },
      { step: 5, tool: 'plant', action: 'Tree planting',
        tip: 'Only once grass is holding. Trees refuse dry ground outright, so if planting is being rejected, go back to bunds and cover.',
        done: s => s.matureTrees > 8 },
      { step: 6, tool: 'pond', action: 'Retention pond',
        tip: 'Late. A basin dug into bare ground silts up; dig it once roots are holding the surrounding soil together.',
        done: s => s.moist > 0.25 },
    ],
    tips: [
      { title: 'Why order matters here',
        body: 'Every step creates the condition the next one needs. Seed on sealed ground does not germinate. Trees on unfenced ground are browsed. You cannot skip ahead, and the treatment will refuse rather than take your money quietly.' },
      { title: 'Watch the crust figure',
        body: 'Surface sealing is the controlling variable on this site. Above roughly 60 per cent, most rainfall runs off and nothing you plant will establish. Below 30 per cent, the site can begin to recover on its own.' },
      { title: 'Consent is a resource',
        body: 'Every hectare you fence pushes grazing onto someone else. If consent falls far enough, fences start getting cut, and you lose the exclosure you paid for.' },
    ],
  },

  delta: {
    advisor: { initials: 'EO', name: 'Ebiere Opuene', role: 'Mangrove ecologist' },
    rule: 'Get the tide back in, clear what is holding the ground, then plant to the tidal band.',
    buildOrder: [
      { step: 1, tool: 'channel', action: 'Reopen creek',
        tip: 'Blocked creeks are why the interior died. Restore tidal exchange before planting anything, or propagules go into ground the tide never reaches.',
        done: s => s.moist > 0.35 },
      { step: 2, tool: 'clear', action: 'Clear invasive',
        tip: 'Nypa and fern hold ground mangrove cannot re-enter. Clear it, but do not clear more than you can replant in the same season.',
        done: s => s.invasive < 0.18 },
      { step: 3, tool: 'propagule', action: 'Propagule planting',
        tip: 'Plant straight into cleared ground while it is still open. Species are matched to salinity, so planting will refuse where the band is wrong.',
        done: s => s.matureTrees > 15 },
      { step: 4, tool: 'fence', action: 'Exclosure',
        tip: 'Protects young propagules on the landward fringe where livestock reach them.',
        done: s => s.canopy > 0.15 },
    ],
    tips: [
      { title: 'Clearing without planting fails',
        body: 'Cleared ground is open ground, and nypa returns to it faster than mangrove does. Clear and plant as one operation rather than clearing the whole site first.' },
      { title: 'Salinity decides the species',
        body: 'Black mangrove takes the saltiest ground, white mangrove the landward fringe. Leave species selection on automatic unless you have checked the salinity overlay.' },
    ],
  },

  rainforest: {
    advisor: { initials: 'NE', name: 'Ngozi Eze', role: 'Forest restoration lead' },
    rule: 'Break the fire cycle first. A gap that burns every dry season never closes, whatever you plant in it.',
    buildOrder: [
      { step: 1, tool: 'firebreak', action: 'Cut firebreaks',
        tip: 'First, and before any planting. Weed thickets cure into standing fuel each dry season, and one fire erases a decade of planting.',
        done: s => s.yearsSinceFire > 2 },
      { step: 2, tool: 'weed', action: 'Weed the gap',
        tip: 'Slash siam weed and elephant grass to buy light for seedlings. This is temporary: the thicket returns unless you plant into it quickly.',
        done: s => s.invasive < 0.20 },
      { step: 3, tool: 'plant', action: 'Plant the gap',
        tip: 'Plant into the weeded gap in the same season. Fast pioneers close the canopy first and shade the weed out permanently.',
        done: s => s.canopy > 0.35 },
      { step: 4, tool: 'plant', action: 'Underplant hardwoods',
        tip: 'Once canopy is closing, shade-tolerant hardwoods can establish underneath it. These are the species that make the forest a forest again.',
        done: s => s.shadeTolerant > 12 },
    ],
    tips: [
      { title: 'The arrested gap',
        body: 'Weed, fuel, and fire reinforce each other: the thicket cures to fuel, the fire kills seedlings, and the gap stays open for the weed. Breaking any one link is not enough on its own, but fire is the one to break first.' },
      { title: 'Shade is the weapon',
        body: 'Siam weed and elephant grass are light-demanding. Once a canopy closes over them they lose, permanently, without any further intervention from you.' },
    ],
  },
};

// Which step is the player actually on? The first one whose condition is not
// yet met, so the advisor tracks real progress rather than a fixed script.
export function currentStep(biomeId, stats) {
  const g = GUIDANCE[biomeId];
  if (!g) return null;
  for (const s of g.buildOrder) {
    let done = false;
    try { done = !!s.done(stats); } catch { done = false; }
    if (!done) return s;
  }
  return null;      // every step satisfied
}

export function progressThroughPlan(biomeId, stats) {
  const g = GUIDANCE[biomeId];
  if (!g) return 0;
  let n = 0;
  for (const s of g.buildOrder) {
    try { if (s.done(stats)) n++; else break; } catch { break; }
  }
  return n / g.buildOrder.length;
}
