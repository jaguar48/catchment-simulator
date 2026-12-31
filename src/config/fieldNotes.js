// ════════════════════════════════════════════════════════════════════════════
//  FIELD NOTES
//  The learning layer, adapted from the original Desert Bloom prototype's
//  Eco-Dex and quizzes. A note is unlocked the first time the player sees the
//  thing it explains happen on their own site: a drought year, a fire, deep
//  snow, the crust breaking. Reading about infiltration means more the year
//  you watched rain run off a crust.
//
//  At the end of a run the quiz asks about the notes this player actually
//  collected, so it tests what they saw rather than what they were told.
//
//  `when(c)` receives { year, sum, stats, eco, applied, samples, biome },
//  where `sum` is the year report just written (null mid-year) and
//  `applied` is the set of tools used so far.
// ════════════════════════════════════════════════════════════════════════════

export const NOTES = [
  {
    id: 'outlook',
    title: 'Reading a seasonal outlook',
    body: 'Weather services forecast a whole season as three chances: that it falls in the driest ' +
      'third of past years, the middle third, or the wettest third. "Below normal 55%" means a dry ' +
      'year is more likely than not. It still leaves a 45% chance it is not.',
    when: c => !!c.sum,
  },
  {
    id: 'drought',
    title: 'Dry years are part of this climate',
    body: 'Rainfall here changes a lot from one year to the next. Plants that grow here survive the ' +
      'dry years by going dormant, rooting deep, or waiting in the soil as seed. Young plantings have ' +
      'none of these defences yet, which is why they die first.',
    when: c => c.sum && c.sum.rain.ratio < 0.85 && !c.eco.cold,
  },
  {
    id: 'infiltration',
    title: 'Water has to get in first',
    body: 'Rain that hits a sealed crust runs off and takes topsoil with it. Breaking the crust, or ' +
      'building a low bank across the slope, slows the water so it soaks in. The soil underneath ' +
      'then stays moist for weeks after the storm.',
    when: c => c.applied.has('rip') || c.applied.has('bund'),
  },
  {
    id: 'succession',
    title: 'Nature rebuilds in order',
    body: 'Bare ground is taken first by fast, short-lived plants. They shade the soil, drop litter ' +
      'and hold water, and that lets slower perennials and then trees take hold. Restoration works ' +
      'with this order. Planting trees into bare, hot soil usually skips a step and fails.',
    when: c => c.sum && c.sum.end.cover - c.sum.start.cover > 0.02,
  },
  {
    id: 'fire',
    title: 'Fuel, weather and a spark',
    body: 'A fire needs dry fuel, dry weather and something to light it. Grass that has died back in ' +
      'the dry season is the fuel that carries fire across open land. Firebreaks, grazing and early ' +
      'cool burns all work by taking fuel away before the worst weeks.',
    when: c => c.sum && c.sum.fires > 0,
  },
  {
    id: 'snow',
    title: 'Snow is a blanket',
    body: 'Snow traps air, and still air is a poor conductor of heat. Under deep snow the soil can ' +
      'stay near 0 °C while the air above falls to −40 °C. A winter with thin snow freezes the ground ' +
      'much harder, and a deep-snow winter keeps it warmer.',
    when: c => c.eco.cold && c.sum && c.sum.snowPeak > 0.2,
  },
  {
    id: 'season',
    title: 'A longer growing season',
    body: 'Warmer springs and autumns add days when plants can grow. That helps some plants, but it ' +
      'also gives insect pests more time to breed and lets summer soils dry out further.',
    when: c => c.eco.cold && (c.stats.warming ?? 0) > 0.3 && c.year >= 2,
  },
  {
    id: 'compare',
    title: 'Compare with doing nothing',
    body: 'Land changes on its own: a wet decade greens it, a dry one browns it. The only fair test ' +
      'of your work is the same land left untreated through the same weather. Press C to see that ' +
      'comparison.',
    when: c => c.year >= 3 && c.applied.size > 0,
  },
  {
    id: 'sampling',
    title: 'Why you sample',
    body: 'One small plot can sit on a lucky patch or a bare one. Reading many quadrats across the ' +
      'site gives an estimate with a margin of error, and the more you read the smaller that margin ' +
      'gets. Funders pay on what you can show.',
    when: c => c.samples >= 3,
  },
  {
    id: 'people',
    title: 'Land has people on it',
    body: 'Most damaged land is still being used by someone. Work that takes away grazing, fuel or a ' +
      'path to water without agreement loses local support, and fences that people resent get cut.',
    when: c => (c.stats.consent ?? 1) < 0.6,
  },
  {
    id: 'soil',
    title: 'Soil is slow to make',
    body: 'New soil forms from rock and dead plants over centuries. A field that loses several tonnes ' +
      'a hectare in one year loses something that will not come back in a human lifetime.',
    when: c => (c.stats.loss ?? 0) > 4 && c.year >= 1,
  },
  {
    id: 'trees',
    title: 'Trees take a decade',
    body: 'A planted tree spends its first years building roots and is easily killed by drought, ' +
      'browsing or fire. Most of what you see in the first five years is grass and shrubs. The trees ' +
      'show later.',
    when: c => c.sum && c.sum.end.matureTrees > c.sum.start.matureTrees && c.year >= 3,
  },
];

// The quiz asks about the notes collected, in the order they were found.
export const QUIZ = {
  outlook: {
    q: 'A seasonal outlook says "below normal 55%". What does that mean?',
    options: ['It will certainly be a dry year', 'A dry year is more likely than not, but not certain',
      'It will rain on 55% of days'],
    answer: 1,
    why: 'Outlooks give chances. A 55% chance of a dry year still leaves a 45% chance of a normal or wet one.',
  },
  drought: {
    q: 'Why do new plantings die first in a dry year?',
    options: ['Animals prefer young plants', 'They have not yet grown deep roots',
      'They need more sunlight than old plants'],
    answer: 1,
    why: 'Established plants reach water deeper down. A seedling only has the top few centimetres, which dry first.',
  },
  infiltration: {
    q: 'What does breaking a surface crust do?',
    options: ['Lets rain soak in instead of running off', 'Warms the soil', 'Removes salt from the soil'],
    answer: 0,
    why: 'A crust seals the surface. Once it is broken, water gets into the soil where roots can use it.',
  },
  succession: {
    q: 'Why do restoration projects often start with grasses and shrubs before trees?',
    options: ['Trees cost too much', 'Early plants protect and build the soil that later plants need',
      'Grass is easier to count'],
    answer: 1,
    why: 'This is succession: each stage makes the ground ready for the next.',
  },
  fire: {
    q: 'Which makes a fire most likely to spread?',
    options: ['Green leaves after rain', 'Dry, dead grass and wind', 'Bare rock'],
    answer: 1,
    why: 'Cured grass is the fuel and wind drives the flames. Taking away the fuel stops the spread.',
  },
  snow: {
    q: 'How does deep snow affect the ground under it in winter?',
    options: ['It keeps the ground warmer than the air', 'It freezes the ground faster', 'It has no effect'],
    answer: 0,
    why: 'Snow holds still air, which insulates the ground from the cold above.',
  },
  season: {
    q: 'What does a warming climate do to the growing season at a cold site?',
    options: ['Makes it longer', 'Makes it shorter', 'Leaves it the same'],
    answer: 0,
    why: 'More days are warm enough for plants to grow, and for pests to breed.',
  },
  compare: {
    q: 'How can you tell whether your work made the difference?',
    options: ['Count how much money you spent', 'Compare with the same land left untreated',
      'Look at the land after the wettest year'],
    answer: 1,
    why: 'The weather changes the land too. Only the untreated comparison separates your work from the weather.',
  },
  sampling: {
    q: 'Why read many quadrats instead of one?',
    options: ['One small plot may not represent the whole site', 'Each quadrat makes plants grow',
      'Quadrats are free'],
    answer: 0,
    why: 'More samples give a better estimate and a smaller margin of error.',
  },
  people: {
    q: 'Why does local support matter in restoration?',
    options: ['It changes the rainfall', 'People who depend on the land can undo work they oppose',
      'It does not matter'],
    answer: 1,
    why: 'Fences get cut and plantings get grazed when the people using the land were not part of the plan.',
  },
  soil: {
    q: 'Why is losing topsoil so serious?',
    options: ['It grows back in one season', 'It only matters on farms', 'New soil takes centuries to form'],
    answer: 2,
    why: 'Soil forms very slowly, so what washes or blows away is effectively gone.',
  },
  trees: {
    q: 'Why does tree planting take years to show?',
    options: ['Trees take a decade or more to mature', 'Trees only grow in wet years', 'Planting only works in winter'],
    answer: 0,
    why: 'Young trees spend years building roots before they grow tall.',
  },
};

// Questions for the end of a run: the notes found, topped up from the ones
// every run teaches, three at most.
export function quizFor(found, n = 3) {
  const order = [...found, 'compare', 'succession', 'sampling', 'outlook'];
  const ids = [...new Set(order)].filter(id => QUIZ[id]).slice(0, n);
  return ids.map(id => ({ id, ...QUIZ[id] }));
}
