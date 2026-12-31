import * as THREE from 'three';
import { clamp, lerp } from '../sim/util.js';
import { TEX } from './textures.js';
import { SEA_COLOUR } from './horizon.js';

// Ephemeral water. In a dryland this is mostly absent, which is the point:
// it appears in the wadi and behind bunds for days after a storm, then goes.
export class WaterSheet {
  constructor(scene, fields, seaLevel = null, colours = null) {
    this.F = fields;
    // Below sea level the water is the sea, not runoff: it sits at sea level,
    // level with the sea beyond the edge, in the same colour and nearly opaque.
    this.seaLevel = seaLevel;
    this.sea = new THREE.Color(SEA_COLOUR);
    // a site's own water colour (linear RGB), shallow and deep; without one,
    // silty runoff
    this.shallow = colours?.shallow || [0.44, 0.38, 0.26];
    this.deep = colours?.deep || [0.40, 0.36, 0.23];
    const N = fields.N;
    this.smooth = new Float32Array(N * N);
    this.geo = new THREE.PlaneGeometry(fields.SIZE, fields.SIZE, N - 1, N - 1);
    this.geo.rotateX(-Math.PI / 2);
    this.pos = this.geo.attributes.position;
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * N * 4), 4));
    this.col = this.geo.attributes.color;

    this.mat = new THREE.MeshStandardMaterial({
      vertexColors: true, transparent: true, depthWrite: false,
      roughness: 0.85, metalness: 0.0, envMapIntensity: 0.15,
      normalMap: TEX.waterN, normalScale: new THREE.Vector2(0.85, 0.85),
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    scene.add(this.mesh);
    // set by the caller: 0..1, how frozen standing water is, and the snow on it
    this.ice = 0; this.snow = 0;
  }

  refresh(time) {
    const F = this.F, N = F.N;

    // A single wet cell on a 5 m grid renders as a hard-edged shard, which is
    // what made the water look like floating slabs. Blur the depth field first
    // so only genuinely ponded or flowing ground carries a surface, and its
    // edges fall off across several cells instead of one.
    const s = this.smooth;
    for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
      const i = F.idx(c, r);
      s[i] = (F.water[i] * 4
            + F.water[F.idx(c - 1, r)] + F.water[F.idx(c + 1, r)]
            + F.water[F.idx(c, r - 1)] + F.water[F.idx(c, r + 1)]
            + (F.water[F.idx(c - 1, r - 1)] + F.water[F.idx(c + 1, r - 1)]
             + F.water[F.idx(c - 1, r + 1)] + F.water[F.idx(c + 1, r + 1)]) * 0.5) / 10;
    }

    // 20 mm: below this the ground is damp rather than under water, and damp
    // ground is already handled by the wetness field darkening the terrain.
    // Drawing a surface over millimetre sheet flow is what made whole
    // hillslopes look flooded.
    const MIN = 0.020;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = r * N + c, i = F.idx(c, r);
      const d = s[i];
      if (this.seaLevel != null && F.h[i] < this.seaLevel + 0.2) {
        // the sea itself is the horizon's sea surface; nothing to draw here
        this.pos.setY(v, Math.min(F.h[i], this.seaLevel));
        this.col.setXYZW(v, 0, 0, 0, 0);
      } else if (d > MIN && this.ice > 0.5) {
        // frozen: a flat sheet, grey-blue clear ice, white where snow lies on it
        this.pos.setY(v, F.h[i] + 0.02 + Math.min(d * 1.6, 1.6));
        const sn = clamp(this.snow * 1.2, 0, 1);
        this.col.setXYZW(v, lerp(0.58, 0.86, sn), lerp(0.64, 0.88, sn), lerp(0.7, 0.91, sn),
                            clamp((d - MIN) * 22, 0, 0.92));
      } else if (d > MIN) {
        const ripple = Math.sin(c * 0.5 + time * 2.2) * Math.cos(r * 0.4 - time * 1.7) * 0.04;
        // sits just on the surface: a big offset is what made it look like ice
        this.pos.setY(v, F.h[i] + 0.02 + Math.min(d * 1.6, 1.6) + ripple);
        const deep = clamp((d - MIN) * 2.2, 0, 1);
        // silty runoff: brown and opaque-ish when shallow, darker as it settles
        // tropical creek and flood water carries silt: brown-olive when deep,
        // not the near-black slate that turned a tidal flat into a dark slab
        const A = this.shallow, Z = this.deep;
        this.col.setXYZW(v, lerp(A[0], Z[0], deep), lerp(A[1], Z[1], deep),
                            lerp(A[2], Z[2], deep), clamp((d - MIN) * 22, 0, 0.72 + 0.14 * deep));
      } else {
        // hold the dry vertices ON the terrain with zero alpha, so there are no
        // steep skirts dropping away below ground to catch the light
        this.pos.setY(v, F.h[i]);
        this.col.setXYZW(v, 0, 0, 0, 0);
      }
    }
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
    this.geo.computeVertexNormals();
    TEX.waterN.offset.set(time * 0.012, time * 0.007);
  }
}
