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


if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', 'public', 'materials')
    sahel(os.path.join(root, 'sahel'))
    delta(os.path.join(root, 'delta'))
    rainforest(os.path.join(root, 'rainforest'))
    print('done ->', os.path.normpath(root))
