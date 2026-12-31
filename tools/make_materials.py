"""
Generates tileable PBR material sets for Catchment.

These are procedurally synthesised, not photographed: seamless by construction
(all noise is band-limited in the Fourier domain, so it wraps exactly), with a
height field driving a real derived normal map, an ambient occlusion map from
local relief, and a roughness map keyed to the surface type.

Run:  python3 tools/make_materials.py
Out:  public/materials/<biome>/<layer>_{diff.jpg,nor.png,rough.jpg,ao.jpg}
"""
import os
import numpy as np
from PIL import Image

SIZE = 512
RNG = np.random.default_rng(7)


def tileable_noise(size, beta, seed):
    """Band-limited noise via FFT. Wraps exactly, so it tiles with no seam."""
    rng = np.random.default_rng(seed)
    white = rng.normal(size=(size, size))
    f = np.fft.fft2(white)
    fy = np.fft.fftfreq(size)[:, None]
    fx = np.fft.fftfreq(size)[None, :]
    r = np.sqrt(fx ** 2 + fy ** 2)
    r[0, 0] = 1e-6
    spectrum = 1.0 / (r ** beta)
    spectrum[0, 0] = 0
    out = np.real(np.fft.ifft2(f * spectrum))
    out -= out.min()
    return out / (out.max() + 1e-9)


def fbm(size, seed, octaves=4, beta=2.0):
    total = np.zeros((size, size))
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        total += tileable_noise(size, beta + o * 0.25, seed + o * 91) * amp
        norm += amp
        amp *= 0.55
    return total / norm


def voronoi_cracks(size, points, seed, width=0.018):
    """Polygonal desiccation cracks: the F2-F1 distance of a wrapped Voronoi."""
    rng = np.random.default_rng(seed)
    pts = rng.random((points, 2))
    ys, xs = np.mgrid[0:size, 0:size] / size
    d1 = np.full((size, size), 10.0)
    d2 = np.full((size, size), 10.0)
    for px, py in pts:
        # wrap in both axes so the pattern is seamless
        dx = np.abs(xs - px); dx = np.minimum(dx, 1 - dx)
        dy = np.abs(ys - py); dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d))
        d1 = np.where(closer, d, d1)
    edge = d2 - d1
    return np.clip(1.0 - edge / width, 0, 1)


def pebbles(size, count, seed, rmin=0.004, rmax=0.016):
    rng = np.random.default_rng(seed)
    field = np.zeros((size, size))
    ys, xs = np.mgrid[0:size, 0:size] / size
    for _ in range(count):
        px, py = rng.random(2)
        rad = rng.uniform(rmin, rmax)
        dx = np.abs(xs - px); dx = np.minimum(dx, 1 - dx)
        dy = np.abs(ys - py); dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy) / rad
        field = np.maximum(field, np.clip(1 - d * d, 0, 1) ** 0.5)
    return field


def clumps(size, count, seed, rmin=0.01, rmax=0.05):
    """Vegetation tufts: soft overlapping blobs with internal structure."""
    base = pebbles(size, count, seed, rmin, rmax)
    return base * (0.6 + 0.4 * fbm(size, seed + 5, 3, 1.6))


def normal_from_height(height, strength=2.4):
    """Sobel gradients, wrapped, packed into a tangent-space normal map."""
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nz = np.ones_like(height)
    length = np.sqrt(gx ** 2 + gy ** 2 + nz ** 2)
    n = np.stack([-gx / length, gy / length, nz / length], axis=-1)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def ao_from_height(height, radius=6):
    """Cheap ambient occlusion: how much a point sits below its surroundings."""
    blurred = height.copy()
    for _ in range(3):
        blurred = (blurred
                   + np.roll(blurred, radius, 0) + np.roll(blurred, -radius, 0)
                   + np.roll(blurred, radius, 1) + np.roll(blurred, -radius, 1)) / 5.0
    ao = np.clip(0.5 + (height - blurred) * 2.2, 0, 1)
    return (ao ** 1.3 * 255).astype(np.uint8)


def colorise(height, base, variation, tint_noise, speckle=None, speckle_color=None):
    h = height[..., None]
    col = np.array(base)[None, None, :] * (0.72 + 0.56 * h)
    col = col * (1 - variation + variation * tint_noise[..., None] * 2)
    if speckle is not None:
        sc = np.array(speckle_color)[None, None, :]
        m = speckle[..., None]
        col = col * (1 - m) + sc * m
    return np.clip(col * 255, 0, 255).astype(np.uint8)


def save(path, arr, quality=90):
    img = Image.fromarray(arr)
    if path.endswith('.jpg'):
        img.convert('RGB').save(path, quality=quality, optimize=True)
    else:
        img.save(path, optimize=True)


def write_layer(outdir, name, albedo, height, rough, strength=2.4):
    os.makedirs(outdir, exist_ok=True)
    save(f'{outdir}/{name}_diff.jpg', albedo)
    save(f'{outdir}/{name}_nor.png', normal_from_height(height, strength))
    rough = np.broadcast_to(np.asarray(rough, dtype=float), height.shape)   # a constant is allowed
    save(f'{outdir}/{name}_rough.jpg', (np.clip(rough, 0, 1) * 255).astype(np.uint8))
    save(f'{outdir}/{name}_ao.jpg', ao_from_height(height))
    print('  ', name)


# ════════════════════════════════════════════════════════════════════════════
#  THE LAYERS
#  Three per site, matching what the terrain shader blends between: bare
#  ground, rock, and vegetated surface.
# ════════════════════════════════════════════════════════════════════════════

def sahel(out):
    print('sahel')
    # ── aeolian sand sheet: this is what most of the Sahel surface IS ─────
    # wind ripples with a wavelength of a few centimetres, fine grain, and a
    # scattered gravel lag. No cracks: continuous desiccation polygons are a
    # clay pan, not a sand sheet.
    grain = fbm(SIZE, 11, 5, 1.6)
    xs = np.mgrid[0:SIZE, 0:SIZE][1] / SIZE
    zs = np.mgrid[0:SIZE, 0:SIZE][0] / SIZE
    ripple_phase = (xs * 0.94 + zs * 0.34) * 26 * np.pi + fbm(SIZE, 33, 3, 2.4) * 7
    ripples = 0.5 + 0.5 * np.sin(ripple_phase)
    lag = pebbles(SIZE, 260, 15, 0.0025, 0.007)
    height = np.clip(grain * 0.35 + ripples * 0.45 + lag * 0.5, 0, 1)
    albedo = colorise(height, [0.84, 0.72, 0.53], 0.14, fbm(SIZE, 44, 3, 2.0),
                      speckle=(lag > 0.5) * 0.35, speckle_color=[0.52, 0.40, 0.27])
    rough = 0.9 + 0.08 * grain
    write_layer(out, 'sand', albedo, height, rough, 2.0)

    # ── sealed crust: patchy, and at its real scale of a few centimetres ──
    cracks = voronoi_cracks(SIZE, 520, 21, width=0.006)
    plates = fbm(SIZE, 23, 4, 1.9)
    height = np.clip(plates * 0.45 + 0.3 - cracks * 0.8, 0, 1)
    albedo = colorise(height, [0.76, 0.66, 0.50], 0.13, fbm(SIZE, 27, 3, 2.0),
                      speckle=cracks * 0.55, speckle_color=[0.40, 0.32, 0.23])
    rough = 0.7 + 0.2 * plates - cracks * 0.1
    write_layer(out, 'crust', albedo, height, rough, 2.4)

    # ── laterite gravel and ironstone ────────────────────────────────────
    stones = pebbles(SIZE, 1500, 55, 0.0022, 0.008)
    matrix = fbm(SIZE, 66, 4, 1.9)
    height = np.clip(stones * 0.85 + matrix * 0.3, 0, 1)
    albedo = colorise(height, [0.58, 0.34, 0.20], 0.22, fbm(SIZE, 77, 3, 1.8),
                      speckle=(stones > 0.55) * 0.45, speckle_color=[0.36, 0.22, 0.14])
    rough = 0.7 + 0.25 * (1 - stones)
    write_layer(out, 'laterite', albedo, height, rough, 3.6)

    # ── cured annual grass over sand ─────────────────────────────────────
    tufts = clumps(SIZE, 1600, 88, 0.004, 0.013)
    litter = fbm(SIZE, 99, 5, 1.6)
    height = np.clip(tufts * 0.7 + litter * 0.35, 0, 1)
    albedo = colorise(height, [0.62, 0.58, 0.30], 0.3, fbm(SIZE, 111, 4, 1.7),
                      speckle=(tufts > 0.6) * 0.4, speckle_color=[0.45, 0.47, 0.20])
    rough = 0.9 - 0.1 * tufts
    write_layer(out, 'grass', albedo, height, rough, 2.6)


def delta(out):
    print('delta')
    # ── tidal mud with worm casts and drainage rills ─────────────────────
    rills = voronoi_cracks(SIZE, 220, 12, width=0.01)
    silt = fbm(SIZE, 13, 5, 2.3)
    casts = pebbles(SIZE, 900, 17, 0.002, 0.005)
    height = np.clip(silt * 0.6 + casts * 0.4 - rills * 0.35, 0, 1)
    albedo = colorise(height, [0.34, 0.31, 0.24], 0.2, fbm(SIZE, 19, 3, 2.1),
                      speckle=rills * 0.4, speckle_color=[0.2, 0.2, 0.18])
    rough = 0.45 + 0.3 * silt          # wet mud is much less rough than sand
    write_layer(out, 'mud', albedo, height, rough, 2.2)

    # ── sun-baked mud above the tide line: this IS a cracked clay pan ─────
    baked = voronoi_cracks(SIZE, 300, 91, width=0.008)
    height = np.clip(fbm(SIZE, 93, 4, 2.0) * 0.4 + 0.3 - baked * 0.8, 0, 1)
    albedo = colorise(height, [0.44, 0.40, 0.32], 0.16, fbm(SIZE, 97, 3, 2.0),
                      speckle=baked * 0.5, speckle_color=[0.26, 0.24, 0.19])
    rough = 0.72 + 0.16 * height
    write_layer(out, 'baked', albedo, height, rough, 2.4)

    # ── shell hash and oyster rubble on the bank ─────────────────────────
    shells = pebbles(SIZE, 2200, 23, 0.002, 0.006)
    height = np.clip(shells * 0.9 + fbm(SIZE, 29, 4, 1.9) * 0.25, 0, 1)
    albedo = colorise(height, [0.55, 0.52, 0.46], 0.18, fbm(SIZE, 31, 3, 1.8),
                      speckle=(shells > 0.5) * 0.5, speckle_color=[0.78, 0.75, 0.68])
    rough = 0.6 + 0.25 * (1 - shells)
    write_layer(out, 'shell', albedo, height, rough, 3.2)

    # ── mangrove litter and pneumatophores ───────────────────────────────
    roots = pebbles(SIZE, 2600, 37, 0.0015, 0.004)
    leaves = clumps(SIZE, 1500, 41, 0.005, 0.014)
    height = np.clip(roots * 0.75 + leaves * 0.5 + fbm(SIZE, 43, 4, 1.7) * 0.2, 0, 1)
    albedo = colorise(height, [0.22, 0.30, 0.16], 0.28, fbm(SIZE, 47, 4, 1.6),
                      speckle=(roots > 0.6) * 0.35, speckle_color=[0.3, 0.24, 0.16])
    rough = 0.88 - 0.12 * leaves
    write_layer(out, 'litter', albedo, height, rough, 2.8)


def rainforest(out):
    print('rainforest')
    # ── deeply weathered red soil, churned by roots ──────────────────────
    soil = fbm(SIZE, 51, 5, 1.8)
    roots = voronoi_cracks(SIZE, 160, 53, width=0.014)
    height = np.clip(soil * 0.75 + roots * 0.3, 0, 1)
    albedo = colorise(height, [0.52, 0.33, 0.20], 0.22, fbm(SIZE, 57, 4, 1.7))
    rough = 0.8 + 0.15 * soil
    write_layer(out, 'ferralsol', albedo, height, rough, 2.6)

    # ── compacted skid trail: the surface a loader leaves behind ──────────
    ruts = 0.5 + 0.5 * np.sin(np.mgrid[0:SIZE, 0:SIZE][0] / SIZE * 8 * np.pi)
    height = np.clip(fbm(SIZE, 101, 4, 2.2) * 0.35 + ruts * 0.3, 0, 1)
    albedo = colorise(height, [0.46, 0.32, 0.21], 0.14, fbm(SIZE, 103, 3, 2.0))
    rough = 0.68 + 0.2 * height
    write_layer(out, 'compacted', albedo, height, rough, 2.2)

    # ── mossy weathered rock ─────────────────────────────────────────────
    blocks = voronoi_cracks(SIZE, 90, 59, width=0.02)
    moss = clumps(SIZE, 800, 61, 0.006, 0.022)
    height = np.clip(fbm(SIZE, 63, 4, 2.1) * 0.6 + moss * 0.35 - blocks * 0.4, 0, 1)
    albedo = colorise(height, [0.42, 0.40, 0.34], 0.2, fbm(SIZE, 67, 3, 1.9),
                      speckle=moss * 0.5, speckle_color=[0.24, 0.33, 0.18])
    rough = 0.65 + 0.28 * (1 - moss)
    write_layer(out, 'rock', albedo, height, rough, 3.4)

    # ── leaf litter and herb layer ───────────────────────────────────────
    leaves = clumps(SIZE, 2600, 71, 0.004, 0.012)
    height = np.clip(leaves * 0.8 + fbm(SIZE, 73, 5, 1.6) * 0.3, 0, 1)
    albedo = colorise(height, [0.24, 0.36, 0.15], 0.3, fbm(SIZE, 79, 4, 1.6),
                      speckle=(leaves > 0.65) * 0.45, speckle_color=[0.45, 0.36, 0.18])
    rough = 0.9 - 0.08 * leaves
    write_layer(out, 'leaflitter', albedo, height, rough, 2.4)


# ════════════════════════════════════════════════════════════════════════════
#  RUSSIA
# ════════════════════════════════════════════════════════════════════════════

def stones_layer(out, name, base, seed, count=1300, rmin=0.0025, rmax=0.009, speck=(0.35, 0.33, 0.30)):
    stones = pebbles(SIZE, count, seed, rmin, rmax)
    matrix = fbm(SIZE, seed + 3, 4, 1.9)
    height = np.clip(stones * 0.85 + matrix * 0.3, 0, 1)
    albedo = colorise(height, base, 0.2, fbm(SIZE, seed + 7, 3, 1.8),
                      speckle=(stones > 0.55) * 0.4, speckle_color=list(speck))
    write_layer(out, name, albedo, height, 0.7 + 0.25 * (1 - stones), 3.4)


def litter_layer(out, name, base, seed, count=2000, speck=(0.4, 0.33, 0.2), r=(0.004, 0.012)):
    leaves = clumps(SIZE, count, seed, r[0], r[1])
    height = np.clip(leaves * 0.8 + fbm(SIZE, seed + 2, 5, 1.6) * 0.3, 0, 1)
    albedo = colorise(height, base, 0.3, fbm(SIZE, seed + 5, 4, 1.6),
                      speckle=(leaves > 0.62) * 0.45, speckle_color=list(speck))
    write_layer(out, name, albedo, height, 0.9 - 0.08 * leaves, 2.4)


def steppe(out):
    print('steppe')
    # pale chestnut sand with a little shell and gravel
    grain = fbm(SIZE, 201, 5, 1.6)
    xs = np.mgrid[0:SIZE, 0:SIZE][1] / SIZE
    zs = np.mgrid[0:SIZE, 0:SIZE][0] / SIZE
    ripples = 0.5 + 0.5 * np.sin((xs * 0.8 + zs * 0.45) * 22 * np.pi + fbm(SIZE, 203, 3, 2.4) * 6)
    height = np.clip(grain * 0.45 + ripples * 0.35, 0, 1)
    albedo = colorise(height, [0.80, 0.71, 0.55], 0.12, fbm(SIZE, 205, 3, 2.0))
    write_layer(out, 'sand', albedo, height, 0.92 + 0.06 * grain, 2.0)
    # trampled, compacted sheep track surface
    cracks = voronoi_cracks(SIZE, 300, 207, width=0.007)
    height = np.clip(fbm(SIZE, 209, 4, 2.0) * 0.45 + 0.3 - cracks * 0.6, 0, 1)
    albedo = colorise(height, [0.68, 0.60, 0.48], 0.12, fbm(SIZE, 211, 3, 2.0),
                      speckle=cracks * 0.4, speckle_color=[0.42, 0.36, 0.28])
    write_layer(out, 'crust', albedo, height, 0.76 + 0.15 * height, 2.4)
    stones_layer(out, 'gravel', [0.56, 0.50, 0.42], 213)
    # feather grass and wormwood: grey-green and straw
    litter_layer(out, 'grass', [0.60, 0.60, 0.40], 215, 1800, speck=(0.55, 0.56, 0.50))


def chernozem(out):
    print('chernozem')
    soil = fbm(SIZE, 301, 5, 1.8)
    crumbs = pebbles(SIZE, 2400, 303, 0.002, 0.006)
    rows = 0.5 + 0.5 * np.sin(np.mgrid[0:SIZE, 0:SIZE][0] / SIZE * 24 * np.pi)
    height = np.clip(soil * 0.45 + crumbs * 0.4 + rows * 0.25, 0, 1)
    albedo = colorise(height, [0.25, 0.20, 0.16], 0.18, fbm(SIZE, 305, 4, 1.7))
    write_layer(out, 'soil', albedo, height, 0.86 + 0.1 * soil, 2.8)
    # dry, cracked surface after a hot summer
    cracks = voronoi_cracks(SIZE, 260, 307, width=0.008)
    height = np.clip(fbm(SIZE, 309, 4, 2.0) * 0.4 + 0.3 - cracks * 0.8, 0, 1)
    albedo = colorise(height, [0.36, 0.30, 0.24], 0.14, fbm(SIZE, 311, 3, 2.0),
                      speckle=cracks * 0.5, speckle_color=[0.16, 0.13, 0.10])
    write_layer(out, 'cracked', albedo, height, 0.74 + 0.15 * height, 2.6)
    stones_layer(out, 'loess', [0.55, 0.47, 0.36], 313, 600)
    litter_layer(out, 'sward', [0.38, 0.46, 0.20], 315, 2400, speck=(0.55, 0.52, 0.28))


def peat(out):
    print('peat')
    fibres = fbm(SIZE, 401, 5, 1.5)
    height = np.clip(fibres * 0.8 + pebbles(SIZE, 600, 403, 0.002, 0.006) * 0.2, 0, 1)
    albedo = colorise(height, [0.32, 0.24, 0.18], 0.2, fbm(SIZE, 405, 4, 1.7))
    write_layer(out, 'peat', albedo, height, 0.8 + 0.12 * fibres, 2.2)
    # burnt peat: black, ashy, cracked
    cracks = voronoi_cracks(SIZE, 220, 407, width=0.01)
    ash = fbm(SIZE, 409, 4, 2.0)
    height = np.clip(ash * 0.5 + 0.25 - cracks * 0.5, 0, 1)
    albedo = colorise(height, [0.17, 0.15, 0.14], 0.25, fbm(SIZE, 411, 3, 2.0),
                      speckle=(ash > 0.7) * 0.5, speckle_color=[0.52, 0.50, 0.47])
    write_layer(out, 'burnt', albedo, height, 0.85, 2.4)
    stones_layer(out, 'sand', [0.62, 0.56, 0.46], 413, 900)
    # sphagnum hummocks: bright yellow-green and red
    moss = clumps(SIZE, 3000, 415, 0.003, 0.009)
    height = np.clip(moss * 0.8 + fbm(SIZE, 417, 5, 1.6) * 0.3, 0, 1)
    albedo = colorise(height, [0.46, 0.52, 0.22], 0.3, fbm(SIZE, 419, 4, 1.6),
                      speckle=(moss > 0.7) * 0.35, speckle_color=[0.55, 0.28, 0.20])
    write_layer(out, 'moss', albedo, height, 0.9, 2.2)


def colchic(out):
    print('colchic')
    soil = fbm(SIZE, 501, 5, 1.8)
    roots = voronoi_cracks(SIZE, 150, 503, width=0.012)
    height = np.clip(soil * 0.75 + roots * 0.3, 0, 1)
    albedo = colorise(height, [0.40, 0.31, 0.22], 0.2, fbm(SIZE, 505, 4, 1.7))
    write_layer(out, 'soil', albedo, height, 0.84 + 0.12 * soil, 2.6)
    ruts = 0.5 + 0.5 * np.sin(np.mgrid[0:SIZE, 0:SIZE][0] / SIZE * 6 * np.pi)
    height = np.clip(fbm(SIZE, 507, 4, 2.2) * 0.35 + ruts * 0.25, 0, 1)
    albedo = colorise(height, [0.46, 0.38, 0.29], 0.14, fbm(SIZE, 509, 3, 2.0))
    write_layer(out, 'path', albedo, height, 0.7 + 0.2 * height, 2.2)
    stones_layer(out, 'flysch', [0.52, 0.50, 0.46], 511, 700, 0.004, 0.014)
    litter_layer(out, 'litter', [0.34, 0.30, 0.16], 513, 2800, speck=(0.24, 0.36, 0.16))


def alpine(out):
    print('alpine')
    stones_layer(out, 'till', [0.66, 0.64, 0.60], 601, 2200, 0.002, 0.008)
    # meltwater silt on the forefield
    silt = fbm(SIZE, 603, 5, 2.2)
    rills = voronoi_cracks(SIZE, 140, 605, width=0.01)
    height = np.clip(silt * 0.6 - rills * 0.3 + 0.2, 0, 1)
    albedo = colorise(height, [0.60, 0.58, 0.54], 0.12, fbm(SIZE, 607, 3, 2.0),
                      speckle=rills * 0.3, speckle_color=[0.42, 0.42, 0.40])
    write_layer(out, 'silt', albedo, height, 0.72, 2.2)
    stones_layer(out, 'scree', [0.60, 0.58, 0.56], 609, 900, 0.006, 0.02, speck=(0.45, 0.43, 0.41))
    litter_layer(out, 'turf', [0.40, 0.48, 0.24], 611, 3000, speck=(0.62, 0.58, 0.30), r=(0.003, 0.009))


def taiga(out):
    print('taiga')
    # needle litter over podzol
    needles = fbm(SIZE, 701, 5, 1.4)
    cones = pebbles(SIZE, 260, 703, 0.004, 0.009)
    height = np.clip(needles * 0.7 + cones * 0.4, 0, 1)
    albedo = colorise(height, [0.42, 0.32, 0.22], 0.2, fbm(SIZE, 705, 4, 1.7),
                      speckle=(cones > 0.5) * 0.4, speckle_color=[0.30, 0.22, 0.14])
    write_layer(out, 'needles', albedo, height, 0.88, 2.4)
    # the bleached sand of a podzol, where litter has burnt off
    grain = fbm(SIZE, 707, 5, 1.7)
    height = np.clip(grain * 0.6, 0, 1)
    albedo = colorise(height, [0.66, 0.62, 0.56], 0.1, fbm(SIZE, 709, 3, 2.0))
    write_layer(out, 'podzol', albedo, height, 0.86, 2.0)
    stones_layer(out, 'rock', [0.46, 0.45, 0.42], 711, 500, 0.006, 0.02, speck=(0.36, 0.40, 0.28))
    litter_layer(out, 'moss', [0.30, 0.40, 0.18], 713, 3200, speck=(0.36, 0.30, 0.22), r=(0.003, 0.01))


def tundra(out):
    print('tundra')
    # wet organic silt
    silt = fbm(SIZE, 801, 5, 2.0)
    height = np.clip(silt * 0.7, 0, 1)
    albedo = colorise(height, [0.38, 0.33, 0.26], 0.18, fbm(SIZE, 803, 3, 2.0))
    write_layer(out, 'silt', albedo, height, 0.7, 2.2)
    # frost polygons: cracked, raised rims
    polys = voronoi_cracks(SIZE, 40, 805, width=0.02)
    height = np.clip(fbm(SIZE, 807, 4, 2.0) * 0.4 + polys * 0.5, 0, 1)
    albedo = colorise(height, [0.46, 0.42, 0.34], 0.15, fbm(SIZE, 809, 3, 2.0),
                      speckle=polys * 0.3, speckle_color=[0.30, 0.34, 0.22])
    write_layer(out, 'polygons', albedo, height, 0.8, 2.6)
    stones_layer(out, 'gravel', [0.52, 0.50, 0.46], 811, 1100)
    # tussock and moss
    tus = clumps(SIZE, 900, 813, 0.008, 0.02)
    height = np.clip(tus * 0.8 + fbm(SIZE, 815, 5, 1.6) * 0.3, 0, 1)
    albedo = colorise(height, [0.46, 0.46, 0.26], 0.3, fbm(SIZE, 817, 4, 1.6),
                      speckle=(tus > 0.6) * 0.4, speckle_color=[0.60, 0.52, 0.32])
    write_layer(out, 'tussock', albedo, height, 0.9, 2.4)


def kola(out):
    print('kola')
    # eroded barren: exposed till with slag-dark grit
    grit = pebbles(SIZE, 2600, 901, 0.0018, 0.006)
    height = np.clip(grit * 0.6 + fbm(SIZE, 903, 4, 1.9) * 0.35, 0, 1)
    albedo = colorise(height, [0.42, 0.39, 0.36], 0.18, fbm(SIZE, 905, 3, 1.8),
                      speckle=(grit > 0.55) * 0.45, speckle_color=[0.22, 0.20, 0.19])
    write_layer(out, 'barren', albedo, height, 0.78, 3.0)
    # crusted, rust-stained surface
    cracks = voronoi_cracks(SIZE, 340, 907, width=0.007)
    height = np.clip(fbm(SIZE, 909, 4, 2.0) * 0.4 + 0.3 - cracks * 0.7, 0, 1)
    albedo = colorise(height, [0.50, 0.40, 0.32], 0.16, fbm(SIZE, 911, 3, 2.0),
                      speckle=cracks * 0.4, speckle_color=[0.30, 0.22, 0.17])
    write_layer(out, 'crust', albedo, height, 0.76, 2.4)
    stones_layer(out, 'granite', [0.55, 0.52, 0.50], 913, 600, 0.006, 0.022, speck=(0.66, 0.60, 0.56))
    # crowberry, lichen and grass
    litter_layer(out, 'heath', [0.34, 0.38, 0.22], 915, 2800, speck=(0.70, 0.70, 0.60), r=(0.003, 0.01))


if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', 'public', 'materials')
    sahel(os.path.join(root, 'sahel'))
    delta(os.path.join(root, 'delta'))
    rainforest(os.path.join(root, 'rainforest'))
    for fn in (steppe, chernozem, peat, colchic, alpine, taiga, tundra, kola):
        fn(os.path.join(root, fn.__name__))
    print('done ->', os.path.normpath(root))
