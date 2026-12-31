// Legacy figures only. The current fieldworker and herds use fauna.js.
// ════════════════════════════════════════════════════════════════════════════
//  FIGURES DISABLED
//
//  The herder, livestock and work-crew figures were procedural low-poly meshes
//  built from primitives. At the scale they render they read as blocky rather
//  than as people, and a crude human figure draws the eye away from the thing
//  the simulation is actually modelling — the land.
//
//  They are stubbed rather than deleted: same interfaces, no geometry. The
//  grazing and labour SIMULATION is untouched and still runs. Herbivores still
//  eat, consent still falls, crews still cost labour. Only the visible figures
//  are gone.
//
//  To restore them, set SHOW_FIGURES to true and the real modules are used.
// ════════════════════════════════════════════════════════════════════════════

export const SHOW_FIGURES = false;

// Null objects: every method the game calls, doing nothing.
export class NullFigures {
  constructor() {}
  refresh() {}
  update() {}
  dispose() {}
}

export class NullPeople {
  constructor() {}
  sendCrew() {}
  update() {}
  refresh() {}
  dispose() {}
  get busy() { return false; }
}
