# Landscape extent

The relief preview and original 31 × 31 sample describe the central Field. The large map uses a separate 121 × 121 grid sampled over 3.6 km from the same AWS terrain source. A 30 m spacing does not imply 30 m accuracy. Three nearly flat regional grids use generated relief. Climate still represents a single sample point. The four preview-only plots remain unavailable for restoration.

# Catchment Earth • first global release

## Explore a place

1. Use Explore Earth on the home screen. Drag the globe, select a country or use the country list. The list is useful for small islands and keyboard users. Start typing a name while the list has focus.
2. Choose one of the available plots. Each country or territory has one central sample. Nine have additional examples. Selecting a country always opens its sample, even if you tapped a different part of it. The optional online pin tool uses a separate descriptor service which can fall back to synthetic values.
3. Inspect rainfall, temperature and relief. Select Climate CSV for all twelve months. On plots with terrain data, use 3D relief to rotate the elevation surface. Its vertical magnification appears below the map. The larger number makes small slopes easier to see and does not change the game terrain.
4. Enter the 3D landscape. Use Whole site to frame the square or Station to visit the field base. Follow the plot exercise in START-HERE.md. Use the pause menu and Site select to return to your globe selection.
5. There is one local save slot for the atlas and one for the existing campaign system. Saving a second atlas site replaces the previous atlas save. Load from the same country and plot. Keep CSVs for comparisons. The 11 detailed campaigns remain on the home page.

## Classroom investigation • Nanka and Utuh

Before viewing relief, compare the two climate CSVs. What environmental difference would you expect if the two samples shared a rainfall record but had different terrain?

Open the two relief blocks in turn. Note the height range and the vertical magnification of each. Inside the game, use the flow accumulation layer to locate a converging channel and a shoulder slope. Compare two plots and predict how cover will change. Run one year without intervention. Repeat after changing land management. Keep track of starting conditions and separate the modelled gap from your observations.

These two sample points share the same coarse POWER climate values. Their elevation surfaces differ. Discuss the additional evidence needed to map an active gully, including field dimensions, local storm intensity, soil properties and drainage works. The game cannot establish whether a gully exists at either coordinate.

## Data and limits

- The globe and boundaries use [Natural Earth](https://www.naturalearthdata.com/) 1:50m Natural Earth II shaded relief with water and 1:50m admin-0 countries. Public domain. Boundaries are simplified for interaction. The 242 entries include territories and geographic units and do not imply a position on sovereignty.
- The 255 point records contain [NASA POWER](https://power.larc.nasa.gov/) MERRA-2 monthly climatology, January 2001 through December 2025, from the climatology point API for the agricultural community. T2M is 2 m air temperature in °C. PRECTOTCORR daily mean precipitation was multiplied by the days per month, using 28.24 for February. Annual rain is the sum of these rounded estimates. Mean temperature is an unweighted mean of the 12 months. These are gridded estimates, not local gauges. The model varies the weather around the averages.
- Heights come from [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) in Terrarium format. See [Mapzen terrain source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Elevation data include contributions from Mapzen, USGS, SRTM, GMTED, ETOPO1 and additional regional sources. Zoom 12 tiles, or zoom 11 above 65° absolute latitude, were sampled on a 31 by 31 grid covering approximately 900 m. Heights are stored in decimetres, without implying that level of accuracy. Negative coastal heights and mixed water and land cells are possible. Terrain is shifted to a local vertical origin. Three central island samples and the Baikal regional sample had less than 0.4 m relief in the tiles and use generated teaching terrain instead.
- Six model templates supply plants, soils, pressure and restoration actions. The selection uses rainfall, monthly temperatures and relief. It is an educational assumption. Forest exercises can appear over developed land. Buildings, vegetation, species and land use are illustrative. Land cover, roads and local inventories have not been surveyed. Soil, water, ecology and treatment costs are uncalibrated. Avoid using this model for forecasts or site management.
- Four plots with a warmest monthly mean below 3 °C have relief and climate exploration only. They are Antarctica, Greenland, Siachen Glacier and South Georgia and the Islands. This cut-off is a game design choice. It does not classify whole countries or imply that no vegetation exists there.
- The globe and bundled plots work without network access after installation. A WebGL 2 browser is needed for 3D. For a slower device turn on Lighter graphics on the home page before opening the globe.
