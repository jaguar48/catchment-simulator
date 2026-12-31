For Catchment Landscapes, see [how to play](START-HERE.md) and [deployment instructions](DEPLOY.md). Earlier project notes follow.

# Catchment

A restoration simulation on continuous terrain. No tiles.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (default http://localhost:5173).

`npm run build` produces `dist/`. It must be served over HTTP, not opened as a
file, because it uses ES modules.

## How it is put together

```
src/
  config/biomes.js     every number that makes a place itself: land form,
                       climate, palette, species, objectives
  sim/
    util.js            value noise, fBm, ridged noise
    terrain.js         biome-driven heightfield: dunes, laterite caps, wadi
    fields.js          the raster substrate + droplet hydraulic erosion + D8 flow
    ecology.js         rain, infiltration, runoff, erosion, herb layer, trees
  world/
    scene.js           renderer, sky, sun, PMREM environment
    textures.js        surface maps — swap scanned PBR sets in here
    terrainMesh.js     heightfield mesh, vertex colouring from the fields
    water.js           ephemeral surface water with depth-faded shoreline
    vegetation.js      instanced herb layer and trees, wind shader
    props.js           boulders, dead stumps, field station, harmattan dust
  core/cameraRig.js    orbit, first-person walk, eased view presets
  game/
    treatments.js      what the player can do and what it does to the land
    perimeter.js       polygon drawing on terrain, persistent zone markers
  ui/hud.js            readouts, objectives, log
  main.js              wiring and the frame loop
```

## Land use, agreements and measured objectives

Degraded land here is not a past injury: each level carries the land use that
is still breaking it (`src/config/pressures.js`, modelled in
`src/sim/pressure.js`) — fuelwood cutting and grazing at Tahoua, mangrove
cutting in the delta, farm encroachment and logging along the Oban haul road.
It acts every year, in your run and in the untreated counterfactual alike.
Fences stop it on the ground they enclose; **Negotiate** (an agreement with the
people using the land) reduces it everywhere, and lapses unless renewed.
**Protect regrowth** is farmer-managed natural regeneration: living stumps
released and protected, growing into trees in a few years.

Objectives are measured rather than written by hand. `npm run calibrate`
simulates each level for its full funding period with no intervention and
under three strategies a player could run on the in-game budget, then sets
each target halfway between doing nothing and the best strategy
(`tools/calibrate/`, output in `src/config/targets.js`). Re-run it after any
change to the model, species, costs or land use. It takes about 20 minutes.

## The model

Terrain starts as noise, then ~55,000 rain droplets erode it: they pick up
sediment on steep ground, widen channels, and drop it where the gradient dies.
Soil depth is seeded from where that sediment settled, so the fertile ground is
in the hollows and the ridges are thin.

Each frame, rain falls at a rate set by the season. Infiltration depends on soil
depth, root cover and slope; crusted bare ground sheds most of it. Runoff routes
downhill by steepest descent. Shear stress — discharge times slope, resisted by
roots — strips soil and lowers the terrain mesh, so gullies cut themselves in.

Trees are individual agents with a crown that shades the cells beneath it, draws
moisture, builds soil, and recruits seedlings once mature.

Treatments are physical. Stone bunds raise contour ridges in the heightfield;
retention ponds excavate a basin. The hydrology then reacts on its own — nothing
is scripted.

## Levels

Three original sites, plus the eight-site Russia campaign below, all generated
by the same code from different numbers in `src/config/biomes.js` and
`src/config/russia.js`:

**Desert Bloom** — Sahelian dryland. 900 m of near-flat ground with 17 m of
relief, dune fields, laterite caps and an ephemeral wadi. 340 mm of rain in a
handful of storms. Fails by crusting and shrub encroachment.

**Tidal Ground** — mangrove delta. Almost level, tidal creeks, and a real
salinity field falling away from the channel. The tide floods twice a day; water
here is a floor, not an event. Fails by invasion — nypa palm and mangrove fern
take ground that mangrove cannot get back.

**The Arrested Gap** — logged rainforest. Steep, dissected, 2200 mm of rain and
heavy hydraulic carving. Light is the currency, not water. Fails by arrest:
siam weed and elephant grass hold the gaps, cure to fuel, and burn.

Salinity is a trait match like any other — `saltTol` against the site's salinity
field — so the same competition code runs all three.

## The landing page

The landing page lists every site as a card with a painting of the place
(`src/ui/scenes.js`). The hill lines in each painting are transects across that
level's own terrain generator, the trees are the site's own tree forms, and
each site carries the detail that tells its story (Kola's smelter, Kuban's
elevator and shelterbelts, Elbrus's twin summits, Sochi's sea).

Sites can be filtered by region, sorted (suggested order, name, wettest,
driest, fastest warming, north to south) and searched by name or place. The
choice of filter and sort is remembered. Each card shows annual rain, warming
or aridity class, and the soil type from `src/config/soils.js`. The page works
from phone width up; the navigation folds into a menu below 860 px. The
interface uses Onest (SIL Open Font License, bundled in `src/fonts`), which
also carries the Cyrillic place names.

## Playing a year at a time

The game is played in years, the way the original Desert Bloom prototype was,
with the real seasons this version models played out inside each year.

1. **Plan.** The clock is stopped when you arrive. Survey, trace blocks and
   apply treatments with the starting budget, then press **Start year 1**
   (or `Space`).
2. **Live the year.** A year takes about a minute at 1× (20 s at 3×, 6 s at
   10×), so each month lasts about five seconds and the seasons can be
   followed. The strip of twelve marks in the top bar shows the months: amber
   for dry, blue for wet, grey for frozen. `Space` or the button pauses and
   resumes the year without opening the menu.
3. **Read the report.** At the end of each year the clock stops and a report
   says what the weather did (rain against normal; snow, cold and growing
   season on cold sites; fires), what it did to the land (cover, mature
   trees, soil lost, local support), and what money came in. It ends with a
   seasonal outlook for the next year and, about two years in three, one
   decision.
4. **Adjust, then start the next year.** "Make changes first" closes the
   report so you can spend the new budget before starting.

**Don't stop** runs year after year without the report, logging a one-line
summary instead; the demonstration (`M`) turns it on.

The **seasonal outlook** is a tercile forecast, the form real seasonal
forecasts take: the chance that next year's rain falls below, near or above
normal. It is read from the rain the model will actually deliver and leans the
right way about seven years in ten, so it is worth acting on and still
sometimes wrong (`src/game/years.js`).

The **decisions** are adapted from the original prototype's event cards, and
each choice pulls a lever the simulation really has: a funder who pays on
what they see against untreated land or on the strength of your survey, local
seed for sale, a volunteer work day (labour and local support), water bought
ahead of a dry outlook, a paid fire watch that cuts ignitions for the year,
and herders asking for a corridor through your fences (local support).

**Field notes** (also from the original's Eco-Dex) unlock the first time the
thing they explain happens on your site: a dry year, a fire, deep snow, the
crust breaking where you ripped it, your first quadrats. Each year report
carries the newest one, the Notes tab keeps them all, and each site's advisor
adds its notes about that place from the second year on, one every three years. The results
screen ends with a three-question quiz drawn from the notes you collected
(`src/config/fieldNotes.js`).

## Sound

Every sound is synthesised in the browser (`src/audio/soundscape.js`), as in
the original prototype, but the ambience is read from the simulation: wind
that is louder in the harmattan and over bare ground and muffled under snow,
rain only while rain is actually falling, birds that call more often as cover
and biodiversity return and fall silent in a frozen winter, insects on a warm
green site in the growing season, and fire crackle while cells burn. The
interface sounds are short and quiet. The speaker button in the top bar turns
it all off, and the choice is remembered.

## Your record

Ranks and experience, adapted from the original's XP and achievements
(`src/game/record.js`). The ranks are the jobs on a restoration programme,
from Volunteer to Chief scientist. XP comes from living through years,
meeting objectives, finishing a site, the end quiz, and the entries. Every
entry is for something the simulation measured: more cover than the
untreated copy, a dry year lost less than a point of cover, soil loss
brought under 1 t/ha, fifty more mature trees, local support held after ten
years. New entries appear in the year report; the landing page lists all of
them under **Your record**.

## Accounts and cloud saves (optional)

**Switched off for now:** `ACCOUNTS_ENABLED` at the top of
`src/net/account.js` is `false`, so the game never connects and shows no
sign-in, whatever is in `.env`. Set it to `true` when you are ready, then
follow the steps below.

Without setup the game keeps the record and saves in the browser and never
mentions accounts. To let players sign in and carry their record and saves
between computers:

1. Create a project at supabase.com.
2. In its SQL editor, run `supabase/schema.sql`. It creates two tables,
   `player_state` (record and best results) and `game_saves` (one slot per
   site), each locked so a player can only read and write their own rows.
3. Copy `.env.example` to `.env` and fill in the project URL and the anon
   (public) key from Project Settings, API. Never use the service_role key.
4. Restart `npm run dev`, or rebuild for deployment.

Players can then sign in or create an account from the landing page (email
and password; email confirmation follows your Supabase Auth settings). On
sign-in the browser's record and the account's are merged. Saves go to the
browser first and the account second, and loading takes whichever is newer.

## Beyond the edge

The land around the playable square is built to continue the site rather than
frame it (`src/world/horizon.js`). Its colour is read from the site's own
painted ground at the nearest point of the edge, multiplied by the same ground
textures the terrain uses, and eased into the site's average a short way out,
so the square has no seam. A coast carries on as sea, under one sea surface
that also lies beneath the site, so the land itself draws the shoreline. Forest
sites are ringed by a dense band of trees that starts just inside the edge and
thins outwards, coloured like the site's own.

## Seasons and walking

The visible season (snow, bare deciduous crowns, dry-season leaf drop) eases
towards what the simulation says over a few seconds instead of switching at
once, and the sun drifts slowly through one long afternoon rather than
circling the sky every few minutes.

Walking (F) does not capture the mouse pointer. Drag to look around, move with
WASD, and leave with F, Esc or the Stop walking button.

## How the world is drawn

- Trees (`src/world/treeShapes.js`): spruce and fir are stacks of drooping,
  ragged branch tiers; broadleaf crowns are clusters of lumpy leaf masses;
  acacias are layered pads. Each crown has baked self-shading (darker inside
  and underneath) and a leaf texture, and uses a matte material, since foliage
  has no sky reflection worth drawing. Grass is tufts of curving blades.
- Snow is laid in the shader on faces that point up: on branch tops, roofs and
  rocks, never on undersides. Thin snow on the ground lies in drifts and
  patches; deep snow covers. Exposure steps down as snow builds, the way a
  camera would.
- Beyond the playable square the site's own land cover continues (dense spruce
  around the taiga, scattered larch on the tundra, open steppe in Kalmykia),
  and takes the same snow.
- Buildings (`src/world/buildings.js`) are built like the real ones: log houses
  of notched logs under pitched metal roofs with shutters and brick chimneys; a
  grain elevator of concrete silos and a head house; the Kola smelter's banded
  stacks over a sawtooth-roofed hall, with a plume whose density follows the
  smelter's recorded emissions. Surfaces are painted textures with bump.

## Russia: one warming climate, eight landscapes

A second campaign on the level select, built so students can see what a
changing climate has done to real places — where it made the land harder to
hold, and in the few places it helped. Russia has warmed about 0.51 °C a decade
since 1976 (Roshydromet), nearly three times the global rate.

| # | Level | Place | What climate does there |
|---|-------|-------|-------------------------|
| 01 | The Box Forest | Sochi, Black Sea | Mild winters give the box tree moth up to four generations a year |
| 02 | Below the Ice | Baksan valley, Elbrus | Glaciers lost 22.8% of volume 1997–2017; new ground opens below them |
| 03 | The Grain Belt | Kuban, Krasnodar Krai | Longer season, hotter and drier summers (2025 drought) |
| 04 | The Black Lands | Kalmykia | Higher evaporation in dry years as flocks grow again |
| 05 | The Smoke Bogs | Shatura, Moscow Oblast | Hot summers turn drained peat into fuel (2010) |
| 06 | The Grey Taiga | Yenisei, Krasnoyarsk Krai | Siberian silk moth's cycle shortens from two years to one |
| 07 | After the Smoke | Monchegorsk, Kola | Good news: emissions down, longer summers helping trees back |
| 08 | The Frozen Ground | Kolyma, Chersky | Permafrost warming; herds that pack the snow keep it colder |

All eight live in `src/config/russia.js`; site climates in `src/config/sites.js`.

**Climate scenarios.** Each Russian level can be played in the climate of the
1980s (1985), today (2025) or 2050. The site's measured trend keeps running
through every run, so a 1985 game lives through the warming that actually
happened. 2050 is the measured trend carried forward in a straight line — not a
climate-model projection, and the interface says so.

**The cold-climate model** (`src/sim/climate.js`) switches on only for sites
with a month below 5 °C or a warming trend; the three original levels run
exactly as before (there is a test for it).

- temperature interpolated between monthly normals, plus the warming offset
- precipitation below 0.5 °C stored as snow; degree-day melt (3.5 mm/°C/day)
- growth and germination gated by temperature, relative to the site's own
  1991–2020 season — so a longer season means more growth
- Thornthwaite PET from temperature (daylight capped at 16 h north of 60°)
- no fire under snow or in frozen ground
- deciduous trees bare and evergreens snow-dusted in winter (render only)

**Mechanics added for these places**

| Mechanic | Where | Lever |
|----------|-------|-------|
| Insect outbreak with generations set by degree-days | Sochi, taiga | *Spray Bt* (`protect`) |
| Smelter emissions by calendar year; metal load in the soil | Kola | *Lime soil* (`lime`) |
| Drainage blocked, water table held at the surface | Meshchera | *Rewet peat* (`rewet`) |
| Permafrost via n-factors: snow insulates, shrubs trap it, herds pack it; thermokarst subsidence | Kolyma | *Release a herd* (`herd`) |
| Permanent-ice line climbing ~150 m per °C | Elbrus | (watch it) |
| Crop shown on ploughed fields through the year | Kuban | — |

Shared tools are renamed per site (`toolText` in each level): a fence on the
Kuban is a set-aside strip, an agreement on Kola is pressure for emission cuts.

**Education panels.** Each level's arrival card and in-game *Climate* tab show
the trend, what warming made worse, what it made better, what people have done,
and the sources. Statements marked *(model)* are what the simulation shows, not
citations. Advisors are fictional.

**Approximate data, flagged in the code and the game.** Terskol (Elbrus) climate
is a gridded estimate, not station normals; Chersky precipitation is taken from
a table that gives it in inches; Monchegorsk months other than January and July
are interpolated to the published annual values; Shatura uses Moscow's normals.
Thornthwaite under-estimates evaporation in the hot steppe.

Re-calibrate the Russian levels with
`node tools/calibrate/run.mjs sochi elbrus kuban kalmykia meshchera taiga kola kolyma && node tools/calibrate/make-targets.mjs`;
the run now saves after every job.

## Horizon and drainage

Two things separate a landscape from a diorama, and both are now handled.

`src/sim/channels.js` builds a real drainage network: a trunk that meanders by
noise-warped heading, splitting into tributaries that split again, each narrower
than its parent, indexed on a uniform grid so the distance query is cheap. The
carve is flat-floored between the banks and steep outside. The mangrove delta
gets twelve branches and reads as a creek network from the air; the rainforest
gets a dendritic net; the Sahel gets a braided wadi.

`src/world/horizon.js` continues the same landform seven world-widths out, with
aerial perspective baked into the vertex colours so distant ground desaturates
toward the haze, optional ridgelines on the skyline where the biome calls for
them, and a procedural cumulus deck drifting overhead. The delta gets no
mountains, because a delta horizon is water and sky.

## Game layer

- Level select with per-level best results in localStorage
- Cinematic establishing shot on arrival, four framed views on `V`
- Year by year: `Space` starts or pauses the year, speed 1× / 3× / 10× (`,` and `.` step it), pause menu on `Esc`
- `H` hides the entire interface for photography
- Drone camera pans with `WASD` or the arrow keys, oriented to where it looks,
  and `Q` / `E` swing it around its target
- On foot, `WASD` walks at a 3.4 m eye height and `Q` / `E` turn on the spot
- `Shift+Q` reads a quadrat, since `Q` is now a camera key
- Every treatment gives a prognosis before you pay for it, read from the ground
  inside the perimeter: sealed surfaces refuse seed, dry rooting zones kill
  seedlings, level ground gives bunds nothing to catch
- End of run: objectives met, final state, and the counterfactual difference

## Traits, not ranks

`src/config/species.js` defines seven Sahelian species purely by function:
rooting depth, drought tolerance, growth rate, shade tolerance, palatability,
nitrogen fixation, dispersal mode, fire response, lifespan, germination
threshold and seed longevity.

There is no pioneer/shrub/canopy ladder anywhere in the codebase. Succession is
what falls out when those traits meet a site. Cram-cram is an annual that
explodes after rain and vanishes; Panicum is slow but survives drought and holds
sand; Leptadenia is unpalatable, so heavy grazing actively selects for it;
Senegalia and Faidherbia fix nitrogen and build the soil everything later needs.
Faidherbia carries leaf in the dry season and drops it in the wet, which is a
trait flag, not a special case. Adding a species is adding a row.

## Thresholds and hysteresis

Rangelands do not degrade smoothly. Two state variables make damage stick:

- **Surface crust** — raindrop impact seals bare ground; roots and litter break
  it open; trampling makes it worse. A sealed surface sheds most rainfall.
- **Seed bank** — per species, decaying at its own longevity, refilled only by
  plants that reach reproductive cover.

Lose both and the community enters a **Sealed** state that fencing and rain will
not reverse. The only way back is `rip` — mechanical crust breaking — followed
by reseeding. Grazing pressure on palatable species can also tip the range into
**Shrub-encroached**, where unpalatable shrubs hold the ground and removing
stock alone entrenches them.

## Herbivores and consent

Grazing is not a coefficient. Herds are agents belonging to pastoralist
households, with home ranges, forage-gradient movement, selective intake by
palatability, browse preference, water seeking, and condition that drives
breeding and loss. Trampling seals the ground where they concentrate.

Fencing does not delete grazing pressure — it displaces it. Every hectare
enclosed is forage taken from someone, and consent falls as fenced share rises
and herd condition drops. Below 35% consent, fences start getting cut, targeted
at the best forage inside the exclosure. Wild gazelle and oryx return on their
own as cover recovers, and ignore fences entirely.

Drought runs on a multi-year cycle, not a script.

## Hydrology

`src/sim/hydrology.js`. The earlier version generated a runoff depth each step
and drained it downhill immediately, which is why water blinked on and off. It
is now a monthly-timestep catchment model:

1. **Green-Ampt infiltration** — capacity falls as the wetting front advances,
   `f = Ks(1 + ψΔθ/F)`. Crust multiplies `Ks` down, which is the physical
   mechanism behind a sealed surface shedding rain.
2. **Event-based rainfall** — a month's total is partitioned into storm hours at
   the site's characteristic intensity (28 mm/h for Sahelian convective storms,
   17 mm/h for delta monsoon). Averaging the total across 700 hours gives a
   fraction of a millimetre an hour, which any surface absorbs and which
   generates no runoff at all — this was a real bug the tests caught.
3. **Steady-state routing** — discharge accumulates down the D8 network. At a
   monthly step sheet flow has long equilibrated, so `Q = Σ q·A` rather than a
   travelling wave.
4. **Manning normal depth** — `h = (Qn / w√S)^(3/5)`. Vegetated ground has a
   higher roughness and therefore a deeper, slower, less erosive flow at the
   same discharge.
5. **Depression storage by priority-flood** — every cell gets the water level at
   which it would spill to the domain edge (Barnes, Lehman & Mulla 2014), so an
   excavated basin holds its whole volume rather than one cell's worth. Storage
   loses water to evaporation and seepage, and the seepage recharges the soil
   beneath the pond.

Erosion is now driven by stream power from routed discharge rather than by
standing water, which is the physically meaningful driver.

What this means in play: natural micro-relief holds water only while it rains —
against 50 mm a step of open-water evaporation, centimetres of hollow cannot
survive, and Sahelian ponds are genuinely ephemeral. Ground you excavate holds
water for months. Both are tested.

## What each treatment leaves on the ground

Ecological response takes years, so every treatment now also builds the physical
works, immediately visible:

- **Stone bund** — lines of stone laid along the contour, three per cell
- **Rip the crust** — parallel scarifier furrows
- **Broadcast seed** — scattered seed and mulch litter
- **Exclosure** — fence posts every few metres
- **Clear / weed** — cut material stacked in windrows
- **Pond / channel** — real excavation, which then fills and holds
- **Prescribed burn** — flame front, smoke, and a burn scar that darkens the
  ground for years

Ground that water has run over stays visibly damp for days afterwards, so a
watercourse remains legible between storms instead of vanishing.

## Interface

Rebuilt as a field instrument rather than floating boxes. A status bar carrying
site, coordinates, date, rainfall, runoff and stored water; a left rail of
vitals with the counterfactual under it; a tabbed right panel for site state,
treatments and evidence; and a bottom action bar that appears while a perimeter
is open, showing area, vertex count, cost and — most importantly — the prognosis
for that specific ground before you pay. Events that happen *to* you arrive as
toasts; things you did go to the log.

## Real climate, not invented curves

`src/config/sites.js` anchors each level to an actual place with published
monthly normals: Tahoua in Niger (377 mm/yr, unimodal, nine dry months), Bonny
in the Niger Delta (3057 mm/yr with a 1.9 m spring tidal range), and the Oban
Hills in Cross River (2814 mm/yr). Monthly rainfall and PET drive the model
directly, with coordinates, soil texture and infiltration class alongside them.

Soil water is a real balance in millimetres, not a coefficient. Two stores:
a topsoil bucket of 18 mm, which is what a germinating seed actually responds
to and which dries within days, and a rooting zone of 90 mm per metre of soil
over an effective 0.6 m, which is what established plants draw on. Infiltration
takes what the surface will accept — crust, slope and soil control that — and
the remainder becomes runoff. Actual evapotranspiration is potential scaled down
by a landscape coefficient and limited by supply as the store empties.

## Tests

```bash
npm test
```

Thirty-four tests over the simulation, run with the node test runner. They are
not smoke tests; several of them found real bugs during development:

- **Rainfall delivery** caught storm noise supplying only half each site's
  published annual total. The multiplier is now measured at construction and
  normalised so the delivered total matches the record within a few per cent.
- **Germination** caught the surface store being emptied by ET within a single
  step, so seeds never saw the wetting. Germination now responds to the peak
  of the wetting event, which is how it works in the field.
- **The sealed state** caught crust pinning permanently at 1.0, making
  degradation absorbing rather than hysteretic. Sealing now takes years and
  ripping buys a real window.
- **Fencing** caught grazing offtake being applied to the single cell a herd
  stood on — six square metres for twenty cattle. Offtake is now spatial, and
  stocking and intake are calibrated in tropical livestock units.
- **Competition** caught total cover exceeding 100% because species grew into
  the same free space within a step.
- **Terrain relief** caught droplet erosion growing spikes on near-flat ground,
  producing 292 m of relief on a plain specified at 17 m. Erosion is now bounded
  to an envelope around the original landform and relaxed afterwards.

Statistical claims are tested as statistical claims: the survey estimator's
95% interval is checked for coverage rate across sixty replicates rather than
on a single draw, because a correct interval fails one run in twenty.

## Fire

`src/sim/fire.js`. Cured fuel accumulates from standing biomass and litter and
only carries fire when the season has cured it. Spread is computed per cell
from fuel load, fuel moisture, slope (fire runs uphill) and wind alignment,
with the wind wandering and blowing hardest in the harmattan. Ignitions have a
rate, not a script, rising with drought.

The fire-response trait decides the outcome: resprouters are top-killed and
come back from rootstock, seeders die but leave a heat-stimulated seed bank,
fire-killed species simply go. Tree survival scales with size, so a young
planting burns out and a mature stand mostly holds. Behind the front: ash
nitrogen, a briefly opened then re-sealing surface, and a scar that persists a
few years.

Prescribed burning is a treatment. It runs through exactly the same physics as
a lightning strike, so it can get away from you.

## Measurement as gameplay

`src/game/survey.js`. You are not paid for what the simulation knows — you are
paid for what you can demonstrate.

- `Q` reads a quadrat where you are pointing, with observer error
- `T` runs a transect of twelve quadrats between two placed points

Each year's payment is made on the **lower 95% confidence bound** of your recent
sampling, so a thin survey under-claims a real recovery. Claim materially above
field reality and the audit fails, which costs credibility and multiplies down
every future payment. Sampling error is real, and so is the incentive to sample
honestly and often.

## The counterfactual

`src/sim/counterfactual.js`. A shadow copy of the same land, from the identical
starting state, receiving the identical weather, left completely alone. Press
`C` to compare cover and soil loss against it.

This is the only honest score. A wet decade greens a valley whether or not you
were there; the difference between the two runs is what you actually did.

## Rendering

**Triplanar splatting.** Terrain UVs stretch badly on slopes, so each of three
surface layers — bare ground, rock, vegetated — is sampled from the world
position on all three axes and blended by the surface normal. The layer weights
come from the simulation itself, written per vertex alongside the colour, so
what you see is the state of the ground rather than a painted texture. Macro
variation on top breaks the tiling at distance.

**The materials ship with the repo.** Nine sets in `public/materials`, generated
by `tools/make_materials.py` — no download, no account, nothing to source
yourself:

| site | layers |
| --- | --- |
| sahel | aeolian sand sheet, sealed crust, laterite gravel, cured annual grass |
| delta | tidal mud with drainage rills, sun-baked clay pan, shell hash, mangrove litter |
| rainforest | weathered ferralsol, compacted skid trail, mossy rock, leaf litter |

Each has an albedo, a normal map derived from the height field by wrapped Sobel
gradients, a roughness map, and an ambient occlusion map from local relief. They
tile seamlessly by construction: all the noise is band-limited in the Fourier
domain, so it wraps exactly with no visible repeat seam. The crust cracks are a
wrapped Voronoi F2-F1 field, the gravel and shell hash are scattered wrapped
discs, the tufts are blob fields modulated by fBm.

Repeat counts put each texture at its real physical size: 300 across a 900 m
site is one tile every 3 m, which lands the sand ripples at about 11 cm and the
crust plates at about 5 cm. Getting this wrong is what makes a sand sheet read
as a drained clay pan — two-metre desiccation polygons are a playa, not a
desert. Crust is its own layer weighted by the crust field, so sealing shows up
in patches where the ground is genuinely sealed rather than as a blanket.

Regenerate or retune them with `npm run materials`. Every parameter — crack
width, pebble density, base colour, roughness — is a named argument in that
script.

**If you want photographs instead**, `npm run materials:scanned` pulls CC0
scanned sets from Poly Haven straight into the same folders. No API key and no
attribution required. If it fails for any reason the generated maps stay in
place and the game keeps rendering.

Note for anyone tracing texture paths: three.js ships its example textures in
the git repo but **not** in the npm package, so they must be loaded from the
GitHub CDN endpoint (`cdn.jsdelivr.net/gh/mrdoob/three.js@r180/...`). Loading
them from the npm path returns 404 silently and leaves every surface blank.

**Ambient occlusion.** GTAO with SMAA, in `src/world/postfx.js`, toggled with
`G`. The AO radius scales with the size of the site. This is the cheapest thing
available that stops objects looking pasted onto the terrain: without it a
boulder sits *on* the surface, with it the contact darkens and it sits *in* it.
If the composer fails to initialise, rendering falls back to the plain path.

**Level of detail.** Beyond 220 m a trunk is a pixel wide and a subdivided crown
is wasted, so far trees collapse to a single low-poly crown with no
shadow (a pine or birch keeps its stem, or its crown would hang in the air) — the same trick a glTF LOD chain performs, without the download. The
herb layer concentrates its instance budget near the camera rather than
scattering evenly across the site, so the near field can be much denser.

**What each site looks like, and why.** Every site was checked from above, at
the edge and close up, against what the real place looks like.

- *Kuban* is fields, not a green sheet: long plots between Soviet-era
  shelterbelts, each with one crop (`src/world/fieldPlots.js`). In winter that
  is black autumn ploughing beside thin green wheat; in June gold wheat beside
  green sunflower. The belts carry on beyond the edge and are bare from
  November to March. Inside the site the belt was cut, and its stumps stand in
  a row: planting it back is the player's job. Chernozem has no stones in it,
  so no rocks are scattered.
- *Snow* covers the ground fully from about 20 cm; thinner snow lies in drifts
  with ground between (the Kalmyk "Black Lands"). Standing water freezes in a
  cold winter and carries snow.
- *Forest beyond the edge* is the site's own: pine and birch at Meshchera
  (birch bare in winter), spruce at Kola and Elbrus, open larch at Kolyma
  (bare from October to May).
- *Rocks* are the site's own rock: laterite in West Africa, grey granite and
  gneiss in the north, limestone at Sochi; none in peat, chernozem or delta mud.
- *Oban Hills* has log landings on the haul road where the timber was stacked.
- *Trees* are built from leaf cards: many small cut-out sprigs of leaves, or
  sprays of needles on drooping whorls, around a dense core, all from one
  generated texture (`cardAtlas()` in `src/world/treeShapes.js`). The cards
  break the outline and let light through, which is what makes a crown read
  as foliage. Distant crowns are lighter clusters of the same cards. Leafless
  crowns are twig sprays, and a bare larch is a narrow spire of fine branches.
  Trunk thickness follows how tall the species grows. Pines have rounded
  crowns of needles; an acacia stands on a short trunk that forks into
  crooked stems under its flat crown; a leafless broadleaf is a branching
  skeleton of four orders ending in twig sprays.
- *The sun* stands where it would at the site's latitude on that date, in the
  early afternoon. In a Kola or Kolyma January it stays just under the horizon
  and the site sits in blue polar twilight; central Russia gets a low winter
  sun; the Sahel a high one.
- *Mountain walls* are held to the angle rock can stand at (`talus` in a site's
  terrain settings), so a carved gorge has steep slopes, not thin blades.

## Water: what the numbers say

The wetted area is measurable, so it is worth stating rather than eyeballing.
Share of the site carrying a visible water surface, by month:

```
sahel        0  0  0  0  0  3  6  6  6  4  0  0 %
rainforest  10 10 10 11 12 12 12 12 12 11 11 10 %
delta       36 39 42 34 34 43 39 36 32 40 42 33 %   (11% low tide / 57% high)
```

Getting here took three fixes, each a real bug rather than a look-and-feel
tweak:

- **Hydraulic geometry.** Manning normal depth was solved with a fixed narrow
  channel width in every cell. On a hillslope the flow is a sheet spread across
  the whole cell, and only where discharge concentrates does it narrow into a
  channel, so a fixed width overestimated hillslope depth several times over.
  Width is now interpolated from flow accumulation. This alone took the
  rainforest from 40% inundated year-round to 10-12%.
- **Tide ordering.** The tidal floor was applied before the hydrology step,
  which writes `F.water` from its own depth calculation and therefore erased it.
  The delta had no working tide at all. It is now applied after, and flooding
  cycles from 11% at low water to 57% at high.
- **Render threshold.** A surface is drawn only above 20 mm. Below that the
  ground is damp, not under water, and dampness is already handled by the
  wetness field darkening the terrain. Depth is also blurred over a 3x3 kernel
  first, because a single wet cell on a 5 m grid renders as a hard-edged shard,
  and dry vertices are pinned to the terrain at zero alpha so there are no
  skirts dropping below ground to catch the light.

One test changed its claim in the process. It asserted an excavated basin holds
water "into the dry season", but open-water evaporation here runs at roughly
7 mm/day, and a shallow Sahelian pond genuinely does not survive nine dry
months. It now pins both ends of the real behaviour: the basin must still hold
after three weeks, and must be largely empty after twenty.

## Analysis tools

**Overlays** (`X` to cycle, `Shift+X` back). Any of the simulation's fields can
be drawn over the terrain as banded false colour, straight from a data texture
updated once a second: rooting-zone moisture, surface sealing, vegetation cover,
flow accumulation on a log scale, soil depth, cured fuel, salinity. This is the
same thing you would do with a raster in a GIS, except it is the live state of
the model. The flow accumulation layer in particular shows you where to put
bunds before you spend anything.

**Indicator series** (`Y`). One point per year for cover, canopy and crust,
plotted against the counterfactual's cover as a dashed line, with the running
difference in percentage points. A wet decade lifts both lines; only the gap
between them is yours.

**Export** — the button on the chart panel writes a CSV containing every quadrat
ever read (year, position, cover and crust estimates) and the full yearly series.
It opens in a spreadsheet or loads straight into R or pandas.

## Species choice

Seeding and planting default to letting the site decide, scoring every candidate
by traits against the cell. Or pick a species yourself from the dropdown, which
lists the trait that matters for the decision — rooting depth and drought
tolerance for trees, lifespan and palatability for grasses. Choosing badly is a
real way to lose money: a shallow-rooted annual on a dry interfluve, or a
palatable species on unfenced ground.

## Save and load

From the pause menu. The field arrays are the state and there are a dozen of
them at 192², so they are quantised to a byte per cell before storage — with one
exception. Elevation is stored at full precision, because bunds and ponds are
the player's own edits to the terrain and rounding them would flatten the
earthworks. Trees, herds, seed banks, survey records and the yearly series all
persist. A save is roughly 300 KB.

## Closing the canopy

The rainforest objective is 60% canopy, and it turned out to be unreachable:
canopy plateaued at 37% no matter how long a run went. Two causes, both real
rather than cosmetic.

**Stem density was a magic number.** The tree cap was 3000 everywhere. Over 49
hectares that is 61 stems per hectare, which is open woodland — a closed
rainforest canopy physically cannot form at that density. Density is now a
biome property in stems per hectare, and the cap follows from it and the site
area: 460 for lowland rainforest, 260 for mangrove, 40 for Sahelian woodland.
Canopy now peaks near 76% and settles around 60%, so the objective is winnable.

**Crowns were drawn clear of each other.** The crown radius coefficient kept
neighbouring trees from touching, which reads as scattered trees at any density.
It is wider now, with per-tree variation in spread and leaf colour, and a
lightness gradient with height so emergent crowns catch the sun while the
sub-canopy sits in shade. Without that a closed canopy renders as one flat green
sheet.

The renderer's cap follows the simulation's, and the distance tiers are what
make tens of thousands of crowns affordable.

## Landform and the haul road

Rainforest relief was 62 m over 700 m, giving a median slope of 4 degrees — a
floodplain, not a ridge system. Oban Hills runs 120-480 m. Relief is now 190 m
with deeper incision, giving broad crests and valley floors around 8 degrees and
side slopes at 49: the bimodal distribution that dissected terrain actually has.

`src/sim/roads.js` traces a haul road along the crest, because a ridgeline is
the only line through dissected terrain that never crosses a watercourse. It
finds a start that is a genuine spine rather than an isolated knob, then follows
the ridge using **flow accumulation** — the honest definition, since a crest is
where almost nothing drains through, and it is already computed for the
hydrology. Scoring on local height differences either side only sees one scale
of landform and averaged 46% on-crest; the accumulation approach holds above
60% across generated maps, which the test checks over five of them rather than
one.

The road is benched into the ground, its surface compacted to subsoil, and the
batters either side left partly bare. That scar is the first thing you see from
the air over a logged block, and closing it is what the level asks of you.

## Learning it

**Tutorial.** Seven steps on the Sahel, fewer on the other two, each waiting on
a real condition rather than a timer: it will not advance past "break the crust"
until you have ripped something. It teaches the order that actually works,
because the intuitive order does not — sowing seed on a sealed surface produces
nothing for a decade, which reads as a broken game rather than a lesson.

**Demo** (`M`). Plays the site itself: reads the fields, picks blocks that need
the treatment it is about to apply, sequences them the way a restoration is
actually sequenced, and moves the camera to watch the work. It runs the real
simulation through the real treatment code, so there is no scripted outcome — it
can and does struggle in a drought, and it runs out of money.

## People

The simulation had three pastoralist households with herds, consent and
grievance, and drew none of them. That mattered: an exclosure that displaces
somebody's grazing means very little when you cannot see whose. Now there are
compounds with huts, a granary on stilts and a thorn fence; a herder walking
with each herd; and a work crew that turns out wherever you apply a treatment
and goes home when the job is done. Figures are at correct human scale, which
also gives the landscape something to be measured against.

## Do the actions do anything?

A fair question, and testing it found one that did not. Every treatment now
measures the ground inside the perimeter before and after itself, and reports
the difference rather than restating what was ordered. On a Sahelian block:

```
seed    seed bank   2% → 57%
plant   64 seedlings in the ground
rip     crust      52% → 0%
fence   100% of the block enclosed
bund    ground     +1.05 m ridges, −0.55 m borrow trench
pond    ground     −1.36 m
burn    ignition points set
```

Four of those change fields with no visible object attached — a seed bank, a
crust, an exclosure flag, a fuel load — so without the report they read as
having done nothing at all. `test/ecology.test.js` walks every treatment on
every site and fails on any that reports no measurable change; that is what
caught `burn`, which sets cells alight but consumes nothing until the fire
steps, so it registered as silent.

Two things were genuinely too small to see and have been corrected: a stone
bund is a metre-high ridge with a borrow trench above it, not the half-metre it
was, and the terrain now repaints the moment a treatment is applied instead of
waiting for the next scheduled pass — ripping the crust changes which surface
layer the shader blends to, and a second's delay made it feel inert.

## Trees in the desert: the actual bug

Reported as "why is there a tree in the desert" and "the pond thing doesn't
respond well." Both were real, and both are fixed at the model, not papered
over with a warning label.

**Suitability let soil depth substitute for water.** The formula added a
soil-depth term directly onto moisture:

```
water = clamp((m + reach * 0.25 - drought_penalty) * 2.2, 0, 1)
```

`reach` saturated at a soil depth of about 0.34 m, which most of a degraded
Sahel map already has. Past that point the term contributed a fixed 0.25
regardless of *actual* moisture, so a drought-tolerant deep-rooted species
could clear the planting threshold at essentially zero water, as long as the
soil under it was merely deep. Depth without water is not water, and that is
what put trees on visibly dry ground.

Root depth now multiplies the water a cell actually has, rather than
supplying its own:

```
reach = clamp(0.55 + soil * 0.85 + rootDepth * 0.045, 0.55, 1.55)
water = clamp((m * reach - drought_penalty) * 2.0, 0, 1)
```

At zero moisture this is zero regardless of soil depth or root depth, for
every species. On an untreated degraded Sahel map, planting across it now
refuses 350 of 384 attempted sites and plants 34 — before the fix it would
have forced trees onto most of that ground.

**Planting itself had no minimum bar.** Separately, the code that chose a
species picked whichever one scored highest without checking the score was
usable — `bestScore` started at -1 and `if (best)` only confirmed a species
had been found, not that it could survive. A tree could be forced onto ground
scoring near zero and would render immediately, then sit there dying with no
visible outcome. There is now an explicit minimum (`suitability >= 0.12`)
below which the site refuses outright, on both `plant` and `propagule`, and
whether a species was chosen by the player or picked automatically.

**The pond wasn't unresponsive — it starts empty, silently.** A basin is
excavated as terrain, and only fills once rain actually falls on it; before
that it is a real hollow with zero water in it, which looked like nothing had
happened. Digging one now reports its volume and states plainly that it
starts empty and fills at the next storm, rather than leaving the player to
infer that from nothing.

**The water sometimes visible in the desert is not a bug.** Measured
wetted-area share by month: 0% for eight months, rising to 3-6% only during
the actual monsoon (July-September), then back to 0%. That is a flash flood
draining on schedule, not standing water. It was never explained anywhere,
which is a fair complaint even though the physics were already correct.

`test/ecology.test.js` pins all of this: planting refuses on ground it cannot
support regardless of who chose the species, plants normally once conditions
are real, and propagules refuse outside the tidal band the same way.

## People and animals

`src/world/figures.js`. A restoration site is worked, grazed and lived on, and
until now the game showed none of that: livestock were bare cylinders with no
legs or head, and there were no human figures anywhere, so nothing on screen
gave a human-height reference.

Figures are built from boxes and cylinders merged into a single geometry and
instanced, because at 1.72 m and usually fifty metres away only silhouette and
colour read. They stand at true scale, which is the point — the buildings and
the trees are now measurable against something familiar.

Nothing here is decorative:

- A herder stands with each domestic herd the grazing model is simulating, so
  where you see animals, someone owns them.
- Settlement populations follow the consent value. A place losing its social
  licence visibly empties out.
- Animals differ by species the way the real ones do: zebu cattle carry a hump,
  gazelle are longer in the leg relative to body than cattle, oryx are larger
  than dorcas gazelle. Body colour tracks herd condition, so a failing range
  shows in the animals before it shows in the numbers.
- Clothing palettes differ by site: indigo and white in the Sahel, brighter
  print in the delta and forest.

`test/figures.test.js` pins the proportions and checks the retired cylinder
renderer is actually gone rather than left drawing livestock twice.

## Canopy geometry

`src/sim/canopy.js` holds crown size and placement as pure functions, testable
without a renderer. `crownRatio` in the species table is a spread index, not a
radius: real crown diameter runs about 1.0-1.3x tree height for a flat-topped
acacia and 0.6-0.9x for a rainforest emergent, and the coefficient converts the
index into that range.

Treating the index as a radius directly, which is what the renderer did for
several versions, gave a mature faidherbia a 37 m crown on an 11 m trunk and a
milicia a 91 m one. On screen they read as pale boulders floating over buried
stems. `test/canopy.test.js` now pins the proportions: diameter between 0.5 and
1.4 times height, flat-topped species broader than rounded ones, the crown
seated on the stem rather than hovering above it or sunk into the ground, and a
germinant with a crown under 1.2 m.

The foliage colour was also authored around 0.28 saturation, which washed out
to pale mint under the sky term of the hemisphere light. Leaf colour is far
more saturated and darker than it looks by eye, and it has to out-argue the sky.

## Interface wiring

`test/ui.test.js` cross-checks every `getElementById` in the source against the
ids present in `index.html`, plus any written into the DOM by the code itself.
It also asserts that `main.js` never binds a listener straight off a raw lookup,
because `getElementById(...).addEventListener` throws on null and takes the
whole session down before the first frame — which is exactly what happened when
the panel markup was redesigned and the save and load buttons moved. Bindings
now go through a guard that warns and continues. A third test checks that every
key advertised in the hint bar has a handler behind it.

## Action clarity, ported from the reference project

The original 2D prototype (`ecology-simulator`) defined every action with a
short subtitle and a plain-language `desc` line stating the actual mechanic —
"Required to plant trees on bare sand" rather than an adjective. Ours had a
single vague `hint` per treatment. Each of the twelve treatments now carries
three fields instead: `sub` (category tag), `rule` (the hard mechanic — what
gates or limits it), `desc` (the outcome you're actually paying for). The
in-game tool card and the action bar both render all three, so a treatment's
constraints are visible before you spend on it, not discovered afterward.

Objectives were the same problem one level up: a bare numeric threshold
("Establish perennial grass over 12%") with no stated reason to care. The
reference project's objectives carry an `impact` line translating the number
into a consequence ("Provides year-round drinking water for 200 people").
Every objective across all three biomes now has one.

The reference project also runs a toast system — a short-lived, glyph-and-text
notification distinct from its scrolling log, for things that just happened.
Ours already had one (`HUD.toast`), used for droughts, fires, and fence
breaches, but never fired when the player's own action was the thing that just
happened. It now fires on every treatment application, success or refusal, so
the confirmation is where your eyes already are rather than three lines down
in a log feed.

`test/ui.test.js` pins both: every treatment must state its subtitle, rule and
outcome, and every objective must state its impact, so a treatment or
objective added later cannot silently ship without them.

## Recommended sequence and the advisor

Taken from the reference project's `GUIDES` build-order pattern, which is the
part that most directly answers "I don't understand what my actions do."

The problem was never that individual treatments were unexplained. It was that
the player was handed a palette with no stated order, when order is the entire
mechanic: in a dryland you cannot plant into ground that sheds its own
rainfall, and in a logged forest you cannot establish shade species in a weed
thicket that burns every dry season.

`src/config/guidance.js` gives every site three things:

- **A governing rule**, one line. Sahel: "Water first, then roots, then canopy.
  Nothing survives ground that sheds its own rainfall."
- **An ordered build sequence** with a reason per step, rendered above the
  treatment list. Completed steps go green, the current step is highlighted in
  ochre and expands to show its reasoning.
- **An advisor** with a name and role, in a bar at the bottom left, who states
  the step actually in front of you.

The sequence is not a fixed script. Each step carries a `done` predicate read
against live simulation state, so the advisor tracks real progress: start a
Sahel run and it opens on step 2 rather than step 1, because that site's
initial crust is already below the step-1 threshold.

`test/ui.test.js` checks that every site has a complete plan, that no plan step
recommends a treatment the site does not offer, and that the advisor actually
advances when conditions are met.

## Resource economy and objective progress

Two more things taken from the reference project's interface.

**Four resources, not one.** The reference costs each action a combination
(water, seeds, energy, budget), and that is what creates a decision. A single
money pool means every choice is the same choice: can I afford it, yes or no.
There are now four pools, and each treatment draws on a different mix. Ripping
a site is cheap in seed and expensive in labour; planting is the reverse.
Budget accumulates, but water, seed and labour are replenished annually and
capped at roughly two years' worth, so unspent capacity is lost. That is what
makes sequencing matter rather than saving up and doing everything at once.
Each treatment card shows its cost as chips, and the action bar names exactly
which pool is short when something is unaffordable.

**Objectives show partial progress.** Each objective now carries a `progress`
function alongside its pass/fail `test`, so the panel draws a filling bar
rather than an empty circle that snaps to complete. Being 80 per cent of the
way to a canopy target now looks different from having made no start at all.

## Test suite stability

One test measured whether a traced ridge road stays on the crest, averaged
across five generated maps. Roughly one rainforest map in six has no continuous
spine to follow, and on those the tracer legitimately scores as low as 0.33, so
two such maps in a sample of five dragged the mean below threshold and the test
failed about once in twelve runs. It now samples nine maps and asserts the
median, which is robust to the spineless maps while still failing if the tracer
itself regresses. Verified over fifteen consecutive runs.

## Resources and objective progress

Two more things taken from the reference project's interface.

**Four pooled resources instead of one money pool.** The reference charges each
action a combination (budget, water, seeds, energy), which is what makes an
action a decision rather than a purchase. Catchment now runs budget, water,
seed and labour: biological treatments draw seed and water, earthworks draw
labour, everything draws budget. Ripping a whole site is cheap in seed and
expensive in labour; planting it is the reverse, so the build order has a real
cost shape rather than just a total.

Budget accumulates. The other three replenish annually and cap at roughly two
years' allocation, so unspent capacity is lost. That is deliberate: it stops
the optimal strategy being "save up and do everything in year 20," and makes
sequencing matter.

Each treatment card shows its cost as chips, and the action bar states the full
mix before you commit. Affordability is checked against every pool, so a
treatment can be refused for want of seed while you are still holding plenty of
money, and the refusal names the pool that is short.

**Objective progress bars.** Previously an objective was a bare pass or fail
with no sense of distance. Each now carries a progress function read against
live state and rendered as a bar, so partial movement toward "40 mature trees"
or "surface sealing below 30 per cent" is visible rather than binary.

`test/ui.test.js` checks that most treatments draw on more than budget (or the
pools would be decorative), that costs scale with area, that the afford check
respects every pool independently, and that every objective reports finite,
non-negative partial progress.

## Next

- GPU ping-pong fields at 512², Green-Ampt infiltration
- Scanned PBR sets via `world/textures.js`, triplanar by slope and moisture
- GTAO, cascaded shadows, glTF models with LODs
- Real DEM, rainfall and soil data for a named site
