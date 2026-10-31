import { traceRidge } from '../sim/roads.js';
import * as THREE from 'three';
import { TEX } from './textures.js';

// Objects of known size. Without these a landscape has no scale and reads
// as an abstract surface no matter how good the terrain is.
export function scatterProps(scene, F, biome) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // ── laterite boulders and gravel lag ────────────────────────────────────
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x9c7c58, roughness: 1, flatShading: true,
    bumpMap: TEX.grain, bumpScale: 0.5, envMapIntensity: 0.14,
  });
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, 700);
  rocks.castShadow = true; rocks.receiveShadow = true;
  let n = 0;
  for (let a = 0; a < 6000 && n < 700; a++) {
    const x = (Math.random() - 0.5) * F.SIZE * 0.95;
    const z = (Math.random() - 0.5) * F.SIZE * 0.95;
    const i = F.idx(Math.round(F.colAt(x)), Math.round(F.rowAt(z)));
    if (F.slope[i] < 0.09 && Math.random() < 0.7) continue;
    const s = 0.35 + Math.pow(Math.random(), 2.6) * 4.5;
    dummy.position.set(x, F.groundY(x, z) - s * 0.62, z);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    dummy.scale.set(s, s * (0.5 + Math.random() * 0.4), s * (0.8 + Math.random() * 0.4));
    dummy.updateMatrix();
    rocks.setMatrixAt(n, dummy.matrix);
    color.setHSL(0.07, 0.16 + Math.random() * 0.1, 0.3 + Math.random() * 0.16);
    rocks.setColorAt(n, color);
    n++;
  }
  rocks.count = n;
  scene.add(rocks);

  // ── dead stumps: the woodland this land used to carry ───────────────────
  const stump = new THREE.CylinderGeometry(0.3, 0.62, 1, 7);
  stump.translate(0, 0.42, 0);          // sits into the ground, not on it
  const snags = new THREE.InstancedMesh(stump,
    new THREE.MeshStandardMaterial({ color: 0x6d5c47, roughness: 1, envMapIntensity: 0.1 }), 70);
  snags.castShadow = true;
  let m = 0;
  for (let a = 0; a < 800 && m < 70; a++) {
    const x = (Math.random() - 0.5) * F.SIZE * 0.9;
    const z = (Math.random() - 0.5) * F.SIZE * 0.9;
    dummy.position.set(x, F.groundY(x, z) - 0.55, z);
    dummy.rotation.set((Math.random() - 0.5) * 0.16, Math.random() * 6, 0);
    dummy.scale.set(0.8 + Math.random() * 0.7, 1.4 + Math.random() * 3.2, 0.8 + Math.random() * 0.7);
    dummy.updateMatrix();
    snags.setMatrixAt(m++, dummy.matrix);
  }
  snags.count = m;
  scene.add(snags);

  // ── field station ───────────────────────────────────────────────────────
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0xd6c9ad, roughness: 0.92, envMapIntensity: 0.15 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x8a7256, roughness: 0.7, metalness: 0.35 });
  const post = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 });

  const hut = new THREE.Mesh(new THREE.BoxGeometry(8, 3.1, 5.5), wall);
  hut.position.y = 1.55; hut.castShadow = true; hut.receiveShadow = true; g.add(hut);
  const top = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.25, 6.8), roof);
  top.position.y = 3.3; top.castShadow = true; g.add(top);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3d3128, roughness: 0.95 }));
  door.position.set(0, 1.05, 2.8); g.add(door);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 10, 6), post);
  mast.position.set(6, 5, -2.5); mast.castShadow = true; g.add(mast);
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 12), wall);
  gauge.position.set(-5.5, 0.55, 2.5); gauge.castShadow = true; g.add(gauge);
  for (let i = 0; i < 4; i++) {   // shade structure over the veranda
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 6), post);
    p.position.set(i < 2 ? -4.4 : 4.4, 1.3, i % 2 ? 4.4 : 2.9);
    p.castShadow = true; g.add(p);
  }
  const sx = -F.SIZE * 0.28, sz = -F.SIZE * 0.2;
  g.position.set(sx, F.groundY(sx, sz), sz);
  scene.add(g);

  // the station is staffed: two people, which also gives the buildings a
  // human-height reference standing next to them
  return { rocks, snags, station: g,
           settlements: [{ x: sx + 7, z: sz + 4, residents: 2 }] };
}

// Harmattan dust: a drifting haze layer, only visible in the dry months
export function createDust(scene, F) {
  const count = 2200;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3]     = (Math.random() - 0.5) * F.SIZE;
    pos[i * 3 + 1] = Math.random() * 60 + 4;
    pos[i * 3 + 2] = (Math.random() - 0.5) * F.SIZE;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xd9c49a, size: 1.6, transparent: true, opacity: 0,
    depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return {
    points,
    update(dt, intensity) {
      mat.opacity += (intensity * 0.45 - mat.opacity) * Math.min(1, dt * 0.8);
      const p = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        let x = p.getX(i) + dt * (7 + (i % 5)) ;
        if (x > F.SIZE / 2) x = -F.SIZE / 2;
        p.setX(i, x);
      }
      p.needsUpdate = true;
    },
  };
}

// ════════════════════════════════════════════════════════════════════════════
//  LANDMARKS
//  Every site has structures on it, and they are the fastest way to read scale
//  and to know where you are. They differ by place: a lighthouse and stilt
//  houses on a delta, a borehole and a thorn corral on rangeland, a logging
//  camp in cut-over forest.
// ════════════════════════════════════════════════════════════════════════════

const MAT = {
  white: () => new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.85 }),
  red:   () => new THREE.MeshStandardMaterial({ color: 0xa5402f, roughness: 0.8 }),
  metal: () => new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 0.45, metalness: 0.6 }),
  wood:  () => new THREE.MeshStandardMaterial({ color: 0x6b5540, roughness: 1 }),
  thatch:() => new THREE.MeshStandardMaterial({ color: 0xa08a55, roughness: 1 }),
  rust:  () => new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.9, metalness: 0.3 }),
};

function place(group, mesh, x, y, z) {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildLandmarks(scene, F, biome) {
  const g = new THREE.Group();
  const settlements = [];
  const S = F.SIZE;
  const at = (x, z) => F.groundY(x, z);

  if (biome.id === 'delta') {
    // ── lighthouse on the seaward point ───────────────────────────────────
    const lx = S * 0.36, lz = -S * 0.34;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.1, 26, 14), MAT.white());
    place(g, tower, lx, at(lx, lz) + 13, lz);
    for (let b = 0; b < 3; b++) {                     // painted bands
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.55 - b * 0.28, 2.75 - b * 0.28, 3.4, 14), MAT.red());
      place(g, band, lx, at(lx, lz) + 5 + b * 8.5, lz);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.1, 14), MAT.metal());
    place(g, gallery, lx, at(lx, lz) + 26.6, lz);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffc95e, emissiveIntensity: 1.6, roughness: 0.3 }));
    place(g, lamp, lx, at(lx, lz) + 28.6, lz);
    const beacon = new THREE.PointLight(0xffcf7a, 40, 260, 2);
    beacon.position.set(lx, at(lx, lz) + 28.6, lz);
    g.add(beacon);
    g.userData.beacon = beacon;

    // ── stilt village over the water ──────────────────────────────────────
    for (let h = 0; h < 7; h++) {
      const hx = -S * 0.1 + (Math.random() - 0.5) * S * 0.3;
      const hz = S * 0.18 + (Math.random() - 0.5) * S * 0.25;
      settlements.push({ x: hx, z: hz, residents: 3 });
      const base = at(hx, hz);
      for (let p = 0; p < 4; p++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4, 5), MAT.wood());
        place(g, post, hx + (p % 2 ? 2 : -2), base + 2, hz + (p < 2 ? 2 : -2));
      }
      place(g, new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, 5.4), MAT.wood()), hx, base + 5.2, hz);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.9, 4), MAT.thatch());
      roof.rotation.y = Math.PI / 4;
      place(g, roof, hx, base + 7.3, hz);
    }

    // ── canoes drawn up on the mud ────────────────────────────────────────
    for (let c = 0; c < 9; c++) {
      const cx = (Math.random() - 0.5) * S * 0.7, cz = (Math.random() - 0.5) * S * 0.7;
      const canoe = new THREE.Mesh(new THREE.CapsuleGeometry
        ? new THREE.CylinderGeometry(0.5, 0.35, 6, 6)
        : new THREE.CylinderGeometry(0.5, 0.35, 6, 6), MAT.wood());
      canoe.rotation.set(Math.PI / 2, 0, Math.random() * 3);
      place(g, canoe, cx, at(cx, cz) + 0.4, cz);
    }

    // ── abandoned flare stack: the reason this delta is degraded ──────────
    const fx = -S * 0.3, fz = -S * 0.12;
    place(g, new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 18, 8), MAT.rust()), fx, at(fx, fz) + 9, fz);
    place(g, new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.25, 6, 12), MAT.rust()), fx, at(fx, fz) + 3, fz);
  }

  if (biome.id === 'sahel') {
    // ── borehole and windpump: the reason stock concentrate where they do ─
    const bx = S * 0.12, bz = S * 0.2, by = at(bx, bz);
    for (let l = 0; l < 4; l++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 9, 5), MAT.metal());
      leg.rotation.set((l < 2 ? 1 : -1) * 0.07, 0, (l % 2 ? 1 : -1) * 0.07);
      place(g, leg, bx + (l % 2 ? 1.3 : -1.3), by + 4.5, bz + (l < 2 ? 1.3 : -1.3));
    }
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.22, 14), MAT.metal());
    rotor.rotation.x = Math.PI / 2;
    place(g, rotor, bx, by + 9.6, bz);
    g.userData.rotor = rotor;
    const trough = new THREE.Mesh(new THREE.BoxGeometry(6, 0.7, 1.6), MAT.white());
    place(g, trough, bx + 4, by + 0.35, bz);

    // ── thorn corral: a zeriba, where the herds are penned at night ───────
    const zx = -S * 0.08, zz = S * 0.3, zy = at(zx, zz);
    for (let a = 0; a < 34; a++) {
      const ang = (a / 34) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.7, 5), MAT.wood());
      post.rotation.z = (Math.random() - 0.5) * 0.3;
      place(g, post, zx + Math.cos(ang) * 13, zy + 0.85, zz + Math.sin(ang) * 13);
    }
    for (let h = 0; h < 3; h++) {
      const hx = zx + (Math.random() - 0.5) * 14, hz = zz + (Math.random() - 0.5) * 14;
      settlements.push({ x: hx, z: hz, residents: 5 });
      place(g, new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 2.2, 8), MAT.white()), hx, at(hx, hz) + 1.1, hz);
      place(g, new THREE.Mesh(new THREE.ConeGeometry(3, 1.7, 8), MAT.thatch()), hx, at(hx, hz) + 3.1, hz);
    }
  }

  if (biome.id === 'rainforest') {
    // ── logging camp and the skid trail that opened the block ────────────
    const cx = -S * 0.22, cz = S * 0.26, cy = at(cx, cz);
    settlements.push({ x: cx, z: cz, residents: 4 });
    place(g, new THREE.Mesh(new THREE.BoxGeometry(9, 3, 5), MAT.rust()), cx, cy + 1.5, cz);
    place(g, new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 6), MAT.metal()), cx, cy + 3.2, cz);
    for (let s = 0; s < 14; s++) {                     // stacked logs
      const lx = cx + 9 + (s % 4) * 1.6, lz = cz + Math.floor(s / 4) * 2.2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 7, 8), MAT.wood());
      log.rotation.z = Math.PI / 2;
      place(g, log, lx, at(lx, lz) + 0.75 + Math.floor(s / 4) * 0.1, lz);
    }
    // ── ranger post on the ridge ──────────────────────────────────────────
    const rx = S * 0.25, rz = -S * 0.2, ry = at(rx, rz);
    settlements.push({ x: rx + 6, z: rz + 6, residents: 2 });
    for (let p = 0; p < 4; p++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 7, 5), MAT.wood());
      place(g, post, rx + (p % 2 ? 2 : -2), ry + 3.5, rz + (p < 2 ? 2 : -2));
    }
    place(g, new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 6), MAT.wood()), rx, ry + 8.3, rz);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2, 4), MAT.metal());
    roof.rotation.y = Math.PI / 4;
    place(g, roof, rx, ry + 10.6, rz);
  }

  scene.add(g);
  g.userData.settlements = settlements;
  return g;
}

// Turbines on the crest, where a ridge has been cleared for them
export function ridgeTurbines(scene, F, path, count = 4) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf0efe9, roughness: 0.55, metalness: 0.1 });
  const rotors = [];
  const spacing = Math.max(1, Math.floor(path.length / (count + 1)));
  for (let k = 1; k <= count; k++) {
    const p = path[k * spacing];
    if (!p) break;
    const y = F.groundY(p.x, p.z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 46, 12), white);
    place(g, tower, p.x, y + 23, p.z);
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.4, 2.4), white);
    place(g, nacelle, p.x, y + 46.5, p.z);

    const hub = new THREE.Group();
    hub.position.set(p.x, y + 46.5, p.z);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 26, 0.35), white);
      blade.geometry.translate(0, 13, 0);
      blade.rotation.z = (b / 3) * Math.PI * 2;
      blade.castShadow = true;
      hub.add(blade);
    }
    hub.rotation.y = Math.random() * Math.PI;
    g.add(hub);
    rotors.push(hub);
  }
  scene.add(g);
  return { group: g, rotors };
}
