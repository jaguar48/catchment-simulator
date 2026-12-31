# Catchment Landscapes

Select Landscape for a large project or Field for detail. In Explore Earth the playable square grows from 900 m to 3.6 km per side (81 to 1,296 ha). Each location represents one area within its country. In the 11 campaigns the enlarged areas range from 784 to 1,296 ha. Load saves at their original scale.

Try drawing a restoration zone near the outer edge in Whole site view. The large mode multiplies starting supplies and funding by 16. The same number of simulation cells now spans four times the distance in each direction. For precise interventions choose Field. Individual tree agents are capped for performance, so stem counts are simulated examples. Outcomes and campaign targets at this scale have not been calibrated against field observations.

Choose Walk to follow the fieldworker. Switch to First person to inspect the ground. Click Biodiversity or Habitat score and choose an occupied plant patch or herd to visit. Watch how changes in plant abundance affect effective diversity even when species richness stays constant. Compare with the habitat score and export the yearly results. Grazers are visual samples of simulated herds. Birds illustrate habitat use. The models are generic and the species list is a teaching scenario.

# Catchment Earth

Open **Explore Earth** after launch. See [EARTH.md](EARTH.md) for the global explorer, plot selection, data sources and a Nanka and Utuh investigation. The earlier Fieldwork instructions follow.

# Catchment • Fieldwork

Built from catchment-simulator-years(4).zip. The 11 sites share one game with the original yearly plans, interventions, advisors, field notebook, decisions, quiz and progress record.

## Launch

Extract the whole ZIP first. Install Node.js 22 or 24 if needed. On Windows double-click Play-Windows.cmd. On macOS or Linux open a terminal in the extracted folder and run `node play.mjs`. Open http://127.0.0.1:8190/ in a WebGL 2 browser and keep the terminal open while playing. Ctrl+C stops the server.

No package installation is needed to play. Keep public, dist, tools and src together. Built-in terrain and nature assets are local. Optional world map lookups require internet. Account features require separate configuration. For a slower device tick Lighter graphics on the site list.

## Explore a site

- Select Copernicus elevation for measured landforms or Generated teaching terrain for the earlier terrain exercises. The Russian sites offer the 1980s, today and a 2050 trend scenario. The last extends a trend for class discussion.
- Enter the site. The clock waits for Start year 1. Use Whole site or O for a north-up view. A dashed line marks the playable area. Drag to rotate, pinch or scroll to zoom and right-drag to pan.
- Station or J visits the local base. Walk uses WASD, drag to turn, and Shift to run. Touch screens have direction buttons. Exit walk returns to flight. Controls restores the planning interface. The menu button opens save, load, restart and site selection.
- Choose a map layer to look at soil water, ground cover, surface sealing or flow accumulation. Select Surface to return to the landscape.
- In planning mode choose a treatment, mark its area and check its requirements before applying it. Press Start year, then use the report to decide how to adapt. The game can be paused mid-season.

## A two-plot class exercise

1. Open Oban Hills. Discuss how vegetation might change on a slope compared with a wetter channel. Choose Whole site, then Soil moisture.
2. Choose Plots and tap two contrasting cells. Record an A, B or tie prediction. Ground cover measures herbs and shrubs. The simulation tracks tree canopy separately. A tie means the difference is below 0.05 percentage points.
3. Close the study panel and select Controls. Run the first year without an intervention. Read the rainfall report. Reopen Plots to check the outcome. Save CSV before resetting, loading or leaving. The plot study is held in memory for the current visit.
4. Try a treatment near one plot. Keep the same points and collect a second year. What changed in soil water, surface sealing and plant cover? Why might two different starting environments confound a treatment comparison?
5. Use the paired model comparison for a different question. How much cover did the managed site gain or lose compared with the same initial landscape left alone? Compare the gap in percentage points and soil loss in tonnes per hectare per year.
6. Repeat on a Russian site. Keep the terrain mode, location and decisions the same while changing the climate scenario. Discuss the roles of snow, growing season and frozen ground. A single run does not quantify uncertainty.

## Reading the evidence

The comparison runs both landscapes at 120 equal steps per model year. Changes in treatment can also change later random draws. A loaded game starts a fresh comparison from the restored state. Old comparison values are omitted from the chart after loading. The inherited save format rounds field values. Do a continuous run for a full comparison. Older progress scores and intervention thresholds may reflect the earlier terrain and timing.

Elevation represents a surface, which may include buildings and vegetation. Habitats, buildings, species placement, snow lines and interventions are simulated. The forest outside the boundary is scenery. The game is an educational model. Its output is unsuitable for flood forecasts, engineering design or site surveys. See LANDSCAPES.md for grid locations, sources and visual asset credits.

## Development

Use `npm ci`, then `npm run dev`. Run `npm test`, `npm run smoke` and `npm run build`. For web hosting, build first and serve the resulting dist folder at the site root. The included compact distribution shares its static assets with public via play.mjs. The source project's README and change list are retained for background.
