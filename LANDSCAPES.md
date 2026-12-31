In Landscape mode, the 11 campaigns use the central four field widths of the surrounding elevation raster, interpolated onto a 113 × 113 grid. Widths below refer to Field mode.

# Surface elevation and visual assets

Each of the 11 built-in locations in Copernicus mode uses two north-up raster windows from [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/). Each outer window spans seven playable widths. The central grid contains 41 × 41 samples and the outer grid 193 × 193. Both were bilinearly resampled, rounded to centimetres for storage and shifted to a local vertical origin. Source resolution is about 30 metres. Interpolation adds no measured detail.

| Site | Centre N, E | Width | Height range in metres | Source tiles |
| --- | --- | --- | --- | --- |
| delta | 4.45°, 7.17° | 820 m | 0.00 to 5.47 | N04_00_E007 |
| elbrus | 43.26°, 42.51° | 900 m | 2135.42 to 2524.73 | N43_00_E042 |
| kalmykia | 46.31°, 44.26° | 900 m | 90.26 to 130.71 | N46_00_E044 |
| kola | 67.94°, 32.93° | 800 m | 126.00 to 151.53 | N67_00_E032 |
| kolyma | 68.73°, 161.32° | 800 m | 0.20 to 5.16 | N68_00_E161 |
| kuban | 45.04°, 38.98° | 800 m | 23.16 to 42.05 | N45_00_E038, N45_00_E039 |
| meshchera | 55.58°, 39.54° | 700 m | 123.24 to 137.09 | N55_00_E039 |
| rainforest | 5.52°, 8.58° | 700 m | 677.66 to 827.09 | N05_00_E008 |
| sahel | 14.89°, 5.27° | 900 m | 377.94 to 390.23 | N14_00_E005 |
| sochi | 43.58°, 39.72° | 700 m | 0.00 to 37.15 | N43_00_E039 |
| taiga | 56.01°, 92.85° | 800 m | 154.36 to 170.76 | N56_00_E092, N55_00_E092 |

Kolyma uses a nearby lowland plot because the central window at the original climate coordinate (68.75° N, 161.28° E) had constant zero elevations. The game retains the Chersky climate series. The Sochi sea surface sits 0.35 m above raster zero to keep the water visible. Bonny uses the model mean tide as the vertical offset. These are display and simulation choices. There is no local tidal calibration. The outer grid blends at the playable margin. Only the central surface is used for field dynamics. Roads and erosion can alter it after loading.

To reproduce the extracts, download each AWS object using the path pattern below and save it as TILE.tif. Run `python3 tools/land.py /path/to/tiles` with GDAL and NumPy available.

```
https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_TILE_00_DEM/Copernicus_DSM_COG_10_TILE_00_DEM.tif
```

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## Visual assets

Ten original GLB meshes have three detail levels each. The generator uses species height, crown proportions and a seeded branching pattern. The renderer applies scanned bark and a shared cutout leaf texture. These are illustrative tree models. They do not establish species presence or exact branch and leaf anatomy. The sky photograph and surface materials are representative assets from other places. No registered local aerial photography or individual tree inventory is included.

Ground dressing is visual only. Dry litter and gravel do not add cover or change runoff. Shadows concentrate near the viewer during ground inspection. When comparing model outputs, use the data panels, overlays and exports. Appearance alone cannot validate a recovery trajectory.

CC0 sources from [Poly Haven](https://polyhaven.com/license) are listed below.

- [aerial_grass_rock](https://polyhaven.com/a/aerial_grass_rock)
- [brown_mud](https://polyhaven.com/a/brown_mud)
- [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01)
- [dry_ground_rocks](https://polyhaven.com/a/dry_ground_rocks)
- [dry_mud_field_001](https://polyhaven.com/a/dry_mud_field_001)
- [fever_tree_bark](https://polyhaven.com/a/fever_tree_bark)
- [forest_ground_04](https://polyhaven.com/a/forest_ground_04)
- [red_sand](https://polyhaven.com/a/red_sand)
- [rock_ground](https://polyhaven.com/a/rock_ground)
- [Kloofendal partly cloudy sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)

The bundled water normal map is from [Three.js r180](https://github.com/mrdoob/three.js/blob/r180/examples/textures/waternormals.jpg). See THREE-LICENSE.txt.
New [Poly Haven](https://polyhaven.com/license) CC0 models and textures were adapted for real-time rendering. Source pages follow.

- [rock_07](https://polyhaven.com/a/rock_07)
- [tree_stump_01](https://polyhaven.com/a/tree_stump_01)
- [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01)
- [grass_medium_01](https://polyhaven.com/a/grass_medium_01)
- [grass_bermuda_01](https://polyhaven.com/a/grass_bermuda_01)
- [fern_02](https://polyhaven.com/a/fern_02)
- [shrub_02](https://polyhaven.com/a/shrub_02)
- [tree_small_02](https://polyhaven.com/a/tree_small_02)
- [island_tree_01](https://polyhaven.com/a/island_tree_01)
- [jacaranda_tree](https://polyhaven.com/a/jacaranda_tree)


The African sites use detailed meshes close to the camera and angle-dependent imagery at distance. Russian vegetation retains seasonal crown and branch models. Plant models are illustrative. See THREE-LICENSE.txt and public/fonts for additional licensing. Optional asset preprocessing uses GDAL and NumPy for terrain and meshoptimizer with ImageMagick and the original glTF inputs for nature models.
