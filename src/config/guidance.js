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

  // ── Russia (advisors are fictional) ─────────────────────────────────────
  kalmykia: {
    advisor: { initials: 'BO', name: 'Bair Ochirov', role: 'Steppe ecologist, Elista' },
    rule: 'Rest the range first. Grass that is grazed every week never sets seed, and sand that has nothing on it moves.',
    buildOrder: [
      { step: 1, tool: 'agree', action: 'Agree a grazing plan',
        tip: 'The flocks are the pressure here. A plan with the farmers takes some of it off the whole range, including what you cannot fence.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
      { step: 2, tool: 'fence', action: 'Rest a paddock',
        tip: 'Fence the patches that still have perennial grass, so they can set seed. Fencing bare sand protects nothing.',
        done: s => s.fencedShare > 0.08 },
      { step: 3, tool: 'seed', action: 'Sow wheatgrass and kochia',
        tip: 'Sow into rested ground in autumn or early spring, when there is snowmelt in the soil. Summer sowing dries out.',
        done: s => (s.perennialExtent ?? 0) > 0.12 },
      { step: 4, tool: 'plant', action: 'Plant a shelterbelt',
        tip: 'Russian olive and elm break the wind across the sand and fix nitrogen. Plant only where there is some moisture.',
        done: s => s.matureTrees > 50 },
    ],
    tips: [
      { title: 'The steppe has recovered before', body: 'When Kalmykia\'s flocks shrank in the 1990s, bare ground fell by two thirds in twenty years. The grass came back on its own because the pressure came off.' },
      { title: 'Why the dry years matter more now', body: 'Warmer summers take more water out of the soil. The same rainfall supports less grass than it did in the 1980s, so the same flock does more damage.' },
    ],
  },
  kuban: {
    advisor: { initials: 'EK', name: 'Elena Kovalenko', role: 'Agronomist, Kuban' },
    rule: 'Keep the soil covered and the wind broken. Black earth left bare in a hot summer goes in the first storm.',
    buildOrder: [
      { step: 1, tool: 'fence', action: 'Take strips out of the plough',
        tip: 'Start with the field edges and the hollows where water runs. Those strips are where grass and trees can stay.',
        done: s => s.fencedShare > 0.06 },
      { step: 2, tool: 'seed', action: 'Sow grass on the strips',
        tip: 'Smooth brome and fescue make a sod that holds the soil and catches the runoff from the field.',
        done: s => (s.perennialExtent ?? 0) > 0.06 },
      { step: 3, tool: 'plant', action: 'Plant shelterbelts',
        tip: 'A belt of oak and black locust across the wind cuts evaporation on the field behind it and holds snow in winter.',
        done: s => s.matureTrees > 70 },
      { step: 4, tool: 'agree', action: 'Agree no-till',
        tip: 'Less ploughing keeps stubble on the surface. It is the only lever that reaches the open field.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
      { step: 5, tool: 'weed', action: 'Pull ragweed',
        tip: 'Ragweed takes every bare margin. Pull it before it seeds: its seed lives in the soil for decades.',
        done: s => (s.invasive ?? 0) < 0.03 },
    ],
    tips: [
      { title: 'Hotter, drier summers', body: 'The 2025 drought cut Kuban yields by about a quarter. A field that holds snowmelt and shelter from the wind loses less in a year like that.' },
    ],
  },
  meshchera: {
    advisor: { initials: 'AV', name: 'Andrei Volkov', role: 'Peatland hydrologist, Moscow' },
    rule: 'Water first. Dry peat is fuel; wet peat is a bog. Nothing else you do matters until the ditches are blocked.',
    buildOrder: [
      { step: 1, tool: 'rewet', action: 'Block the ditches',
        tip: 'Dam the drainage channels where the peat is driest. The water table rises behind the dams and stays up through the summer.',
        done: s => (s.rewetShare ?? 0) > 0.12 },
      { step: 2, tool: 'firebreak', action: 'Cut firebreaks',
        tip: 'Until the whole field is wet, the dry parts can still burn. Strip the reed-grass along the edges of what you have rewetted.',
        done: s => (s.yearsSinceFire ?? 0) > 2 },
      { step: 3, tool: 'seed', action: 'Spread moss and cottongrass',
        tip: 'On rewetted ground, spread sphagnum fragments and cottongrass. On dry ground they will just die.',
        done: s => s.state === 'Wet mire returning' },
      { step: 4, tool: 'agree', action: 'Agree a burning ban',
        tip: 'Most fires here are spring grass burns that get away. Agreement with the villages takes that risk off the whole site.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
    ],
    tips: [
      { title: 'What happened in 2010', body: 'The hottest summer on record dried out the drained bogs east of Moscow. Peat fires burned for weeks and the smoke reached the city.' },
    ],
  },
  sochi: {
    advisor: { initials: 'NG', name: 'Nino Gogua', role: 'Forest entomologist, Sochi' },
    rule: 'Save what is still alive before planting anything new. Old box takes centuries; the moth takes a summer.',
    buildOrder: [
      { step: 1, tool: 'protect', action: 'Spray the box stands',
        tip: 'Spray where the box is densest. Biological spray protects the trees you treat for about two seasons. Treat again before it runs out.',
        done: s => (s.pest ?? 1) < 0.5 },
      { step: 2, tool: 'agree', action: 'Quarantine imports',
        tip: 'The moth arrived on imported plants. Stopping new arrivals keeps the population from being topped up.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
      { step: 3, tool: 'plant', action: 'Plant the canopy back',
        tip: 'Hornbeam and beech close the gaps left by dead box and cut trees. Box grows under them, in their shade.',
        done: s => s.canopy > 0.1 },
      { step: 4, tool: 'seed', action: 'Seed the forest floor',
        tip: 'Bare slopes under a broken canopy lose soil in the heavy autumn rain. Seed them while the trees grow.',
        done: s => s.cover > 0.1 },
    ],
    tips: [
      { title: 'Why this moth is so bad here', body: 'In its native range in East Asia, enemies keep it down. Here it has none, and Sochi\'s long warm season gives it up to four generations a year.' },
    ],
  },
  elbrus: {
    advisor: { initials: 'MT', name: 'Murat Tebuev', role: 'Mountain geographer, Nalchik' },
    rule: 'You cannot save the ice from here. You can make sure the ground it leaves behind holds together.',
    buildOrder: [
      { step: 1, tool: 'agree', action: 'Agree a pasture plan',
        tip: 'Fewer animals and marked ski routes take pressure off every slope at once.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
      { step: 2, tool: 'bund', action: 'Check dams in gullies',
        tip: 'Stone baskets across the gullies slow the meltwater and stop the moraine washing out.',
        done: s => s.loss < 6 },
      { step: 3, tool: 'fence', action: 'Rest the steepest slopes',
        tip: 'Turf on steep moraine is the first to break. Keep flocks and skiers off it for a few summers.',
        done: s => s.fencedShare > 0.06 },
      { step: 4, tool: 'seed', action: 'Seed native grass',
        tip: 'Sow fescue and lady\'s mantle into rested ground. Mat-grass will come by itself; it is what grazing leaves.',
        done: s => (s.perennialExtent ?? 0) > 0.25 },
      { step: 5, tool: 'plant', action: 'Plant at the treeline',
        tip: 'Pine and birch can now grow higher than they could forty years ago. Plant just above the existing trees.',
        done: s => s.matureTrees > 160 },
    ],
    tips: [
      { title: 'Watch the ice line', body: 'The white above the valley is permanent ice. Play the 1980s, today and 2050 and see where its edge sits in each.' },
    ],
  },
  taiga: {
    advisor: { initials: 'IS', name: 'Irina Sokolova', role: 'Forest pathologist, Krasnoyarsk' },
    rule: 'Stop the outbreak where it starts, then make the forest harder to eat: more birch and larch, less fir.',
    buildOrder: [
      { step: 1, tool: 'protect', action: 'Spray the outbreak',
        tip: 'Treat the dense fir and Siberian pine first. Spraying early, while numbers are still building, does far more than spraying at the peak.',
        done: s => (s.pest ?? 1) < 0.3 },
      { step: 2, tool: 'firebreak', action: 'Firebreaks round dead stands',
        tip: 'Dead fir dries out and burns. Cut breaks before the reed-grass under it cures in autumn.',
        done: s => (s.yearsSinceFire ?? 0) > 3 },
      { step: 3, tool: 'plant', action: 'Replant a mixed stand',
        tip: 'Larch, spruce and birch are eaten less. A mixed forest is a smaller meal for the next outbreak.',
        done: s => s.canopy > 0.08 },
      { step: 4, tool: 'agree', action: 'Agree salvage rules',
        tip: 'Logging live trees in a stressed forest makes things worse. An agreement keeps the green trees standing.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
    ],
    tips: [
      { title: 'One year instead of two', body: 'The silk moth used to need two summers to finish its life cycle. Warmer summers now let many finish in one, so outbreaks build twice as fast.' },
    ],
  },
  kolyma: {
    advisor: { initials: 'SZ', name: 'Sasha Zharov', role: 'Permafrost researcher, Chersky' },
    rule: 'Keep the winter cold getting into the ground. Packed snow and grass let it in; deep snow and shrubs keep it out.',
    buildOrder: [
      { step: 1, tool: 'herd', action: 'Release a herd',
        tip: 'Horses, bison and musk oxen packed densely trample the snow and break the shrubs. The ground beneath freezes harder.',
        done: s => (s.herdShare ?? 0) > 0.1 },
      { step: 2, tool: 'seed', action: 'Sow grass behind the herd',
        tip: 'Grass thrives on dung and grazing. Sow it where the herd has already opened the ground.',
        done: s => (s.perennialExtent ?? 0) > 0.2 },
      { step: 3, tool: 'herd', action: 'Expand the paddock',
        tip: 'The effect only shows at high density over a large area. Grow the park once the first block is grass.',
        done: s => (s.herdShare ?? 0) > 0.3 },
    ],
    tips: [
      { title: 'The thaw shows up as holes', body: 'When ice-rich ground thaws, it collapses and the hollows fill with water. Watch the permafrost readout and the new ponds.' },
      { title: 'An upper bound, not a plan', body: 'Modelling suggests herds could slow permafrost loss substantially if scaled up, but no one has done that at scale.' },
    ],
  },
  kola: {
    advisor: { initials: 'TL', name: 'Tatiana Lapina', role: 'Soil scientist, Apatity' },
    rule: 'Make the soil liveable, then cover it. Seed on poisoned ground dies; limed ground left bare blows away.',
    buildOrder: [
      { step: 1, tool: 'agree', action: 'Press for emission cuts',
        tip: 'Every tonne of sulphur and metal the smelter does not emit is a tonne you do not have to fight on the ground.',
        done: s => (s.pressureRelief ?? 0) > 0.15 },
      { step: 2, tool: 'lime', action: 'Lime the barren',
        tip: 'Lime binds the metals so roots can survive. Start nearest the plant, where it is worst.',
        done: s => (s.toxicity ?? 1) < 0.5 },
      { step: 3, tool: 'seed', action: 'Sow tolerant grass',
        tip: 'Wavy hair-grass and crowberry tolerate what is left in the soil. Sow straight onto limed ground.',
        done: s => s.cover > 0.12 },
      { step: 4, tool: 'plant', action: 'Plant birch, then pine',
        tip: 'Mountain birch first: it tolerates the most. Pine and spruce follow once there is cover and cleaner air.',
        done: s => s.matureTrees > 60 },
    ],
    tips: [
      { title: 'A recovery that is really happening', body: 'Since emissions fell after 2000, pine growth near the smelter has measurably picked up. Try the 1980s scenario to see the barrens at their worst.' },
    ],
  },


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
