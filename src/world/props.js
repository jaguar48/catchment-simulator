import {shelter} from './architecture.js';
import { traceRidge } from '../sim/roads.js';
import * as THREE from 'three';
import { softDot } from './softDot.js';
import { TEX } from './textures.js';
import { logHouse, farmShed, grainElevator, smelter, chimney, fieldStation, SURFACES } from './buildings.js';
import { addSnow } from './treeShapes.js';

// every solid prop takes snow on its upward faces in winter
const snowAll = root => root.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => addSnow(m)); });

import { beltPoints } from './fieldPlots.js';

// What lies about on the ground differs by site. Chernozem and peat have no
// stones in them, a mangrove delta is mud, and the Kalmyk steppe never had
// trees to leave stumps. Where there is rock it is the site's own: laterite
// in West Africa, granite and gneiss in the north, limestone at Sochi.
// rocks: share of the default scatter; stumps: how many, or 'belt' for the
// line of a shelterbelt that was cut out; tint: the rock colour.
const GROUND_PROPS = {
  delta:     { rocks: 0, stumps: 70 },
  kuban:     { rocks: 0, stumps: 'belt' },
  meshchera: { rocks: 0, stumps: 90 },
  kalmykia:  { rocks: 0.15, stumps: 0, tint: 0x8a7a66 },
  sochi:     { tint: 0x8f897c },
  elbrus:    { tint: 0x6f6b66 },
  taiga:     { rocks: 0.5, tint: 0x6e6a62 },
  kola:      { tint: 0x75726d },
  kolyma:    { rocks: 0.6, tint: 0x6c6862 },
};

// Objects of known size. Without these a landscape has no scale and reads
// as an abstract surface no matter how good the terrain is.
export function scatterProps(scene, F, biome) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // ── laterite boulders and gravel lag ────────────────────────────────────
  const GP = GROUND_PROPS[biome.id] || {};
  const rockMax = Math.round(700 * (GP.rocks ?? 1));
  const tint = GP.tint != null ? new THREE.Color(GP.tint) : null;
  const tintHSL = tint ? tint.getHSL({}) : null;
  const rockMat = new THREE.MeshStandardMaterial({
    color: tint ? 0xffffff : 0x9c7c58, roughness: 1, flatShading: true,
    bumpMap: TEX.grain, bumpScale: 0.5, envMapIntensity: 0.14,
  });
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, Math.max(1, rockMax));
  rocks.castShadow = true; rocks.receiveShadow = true;
  let n = 0;
  for (let a = 0; a < 6000 && n < rockMax; a++) {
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
    if (tintHSL) color.setHSL(tintHSL.h, tintHSL.s * (0.7 + Math.random() * 0.6), tintHSL.l * (0.8 + Math.random() * 0.45));
    else color.setHSL(0.07, 0.16 + Math.random() * 0.1, 0.3 + Math.random() * 0.16);
    rocks.setColorAt(n, color);
    n++;
  }
  rocks.count = n;
  scene.add(rocks);

  // ── dead stumps: the woodland this land used to carry ───────────────────
  const stump = new THREE.CylinderGeometry(0.3, 0.62, 1, 7);
  stump.translate(0, 0.42, 0);          // sits into the ground, not on it
  const stumpMax = GP.stumps === 'belt' ? 220 : (GP.stumps ?? 70);
  const snags = new THREE.InstancedMesh(stump,
    new THREE.MeshStandardMaterial({ color: 0x6d5c47, roughness: 1, envMapIntensity: 0.1 }), Math.max(1, stumpMax));
  snags.castShadow = true;
  let m = 0;
  if (GP.stumps === 'belt') {
    // the shelterbelt that ran through this block, cut for firewood in the
    // 1990s: low sawn stumps in rows, on the line where the belts outside
    // the site still stand
    for (const p of beltPoints(F.SIZE * 0.47, 6)) {
      if (m >= stumpMax || !p.main || p.k > 0.55) continue;
      dummy.position.set(p.x, F.groundY(p.x, p.z) - 0.3, p.z);
      dummy.rotation.set((p.k - 0.25) * 0.1, p.k * 30, 0);
      const w = 0.7 + p.k * 1.1;
      dummy.scale.set(w, 0.55 + p.k * 0.6, w);
      dummy.updateMatrix();
      snags.setMatrixAt(m++, dummy.matrix);
    }
  }
  for (let a = 0; a < 800 && m < stumpMax && GP.stumps !== 'belt'; a++) {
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
  const local=['sahel','delta','rainforest'].includes(biome.id);
  const g=local?new THREE.Group():fieldStation();
  let sx=-F.SIZE*.28,sz=-F.SIZE*.2;
  {
    let best=Infinity;
    for(let a=-10;a<=Math.ceil(F.SIZE*.61/9);a++)for(let b=-12;b<=Math.ceil(F.SIZE*.55/9);b++){
      const x=-F.SIZE*.28+9*a,z=-F.SIZE*.2+9*b;
      const hs=[-5,0,5].flatMap(i=>[-4,0,5].map(j=>F.groundY(x+i,z+j)));
      const flood=biome.terrain.tidal?Math.max(0,biome.terrain.tidal.meanLevel+1.3-Math.min(...hs)):biome.terrain.sea?Math.max(0,biome.terrain.sea.level+2-Math.min(...hs)):0;
      const score=Math.max(...hs)-Math.min(...hs)+flood*3+.016*Math.hypot(a,b);
      if(score<best){best=score;sx=x;sz=z;}
    }
  }
  if(local){
    shelter(g,0,0,0,{lift:biome.id==='delta'?1.8:0,rust:biome.id==='sahel'});
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.04,.065,7,10),new THREE.MeshStandardMaterial({color:0x878986}));
    pole.position.set(-4.7,3,3.3);g.add(pole);
    const vane=new THREE.Mesh(new THREE.BoxGeometry(1.35,.6,.04),new THREE.MeshStandardMaterial({color:0xcf702e}));
    vane.position.set(-4.04,5.98,3.3);g.add(vane);
  }
  g.position.set(sx, F.groundY(sx, sz), sz);
  scene.add(g);
  snowAll(rocks); snowAll(snags); snowAll(g);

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
    color: 0xd9c49a, size: 2.4, transparent: true, opacity: 0, map: softDot(),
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
  white: SURFACES.white,
  red:   () => new THREE.MeshStandardMaterial({ color: 0xa5402f, roughness: 0.8 }),
  metal: SURFACES.metal,
  wood:  SURFACES.wood,
  thatch: SURFACES.thatch,
  rust:  SURFACES.rust,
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
      const hx = -S*.1+(h-3)*15;
      const hz = S*.18+Math.sin(h*1.5)*7;
      settlements.push({x:hx,z:hz,residents:3});
      shelter(g,hx,at(hx,hz),hz,{lift:3.25,angle:.38*Math.cos(h),rust:h%3!==1});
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
    const rotor = new THREE.Group();
    const bladeMat=MAT.metal();
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      const blade=new THREE.Mesh(new THREE.BoxGeometry(.39,1.86,.055),bladeMat);
      blade.rotation.set(.18,.39,-a,'ZXY');
      place(rotor,blade,1.57*Math.sin(a),1.57*Math.cos(a),0);
    }
    for(const r of [.6,2.4])place(rotor,new THREE.Mesh(new THREE.TorusGeometry(r,.052,6,40),bladeMat),0,0,0);
    const axle=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,1.14,12),MAT.rust());
    axle.rotation.x=Math.PI/2;place(rotor,axle,0,0,0);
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
      const angle=h*2.094;
      const hx=zx+Math.sin(angle)*6.4,hz=zz+Math.cos(angle)*6.4;
      settlements.push({x:hx,z:hz,residents:5});
      shelter(g,hx,at(hx,hz),hz,{round:true,angle:angle+Math.PI});
    }
  }

  if (biome.id === 'rainforest') {
    // ── logging camp and the skid trail that opened the block ────────────
    const cx = -S * 0.22, cz = S * 0.26, cy = at(cx, cz);
    settlements.push({ x: cx, z: cz, residents: 4 });
    shelter(g,cx,cy,cz,{rust:true});
    for (let s = 0; s < 14; s++) {                     // stacked logs
      const lx = cx + 9 + (s % 4) * 1.6, lz = cz + Math.floor(s / 4) * 2.2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 7, 8), MAT.wood());
      log.rotation.z = Math.PI / 2;
      place(g, log, lx, at(lx, lz) + 0.75 + Math.floor(s / 4) * 0.1, lz);
    }
    // ── ranger post on the ridge ──────────────────────────────────────────
    const rx = S * 0.25, rz = -S * 0.2, ry = at(rx, rz);
    settlements.push({ x: rx + 6, z: rz + 6, residents: 2 });
    shelter(g,rx,ry,rz,{lift:6});
  }

  scene.add(g);
  // ── Russia ──────────────────────────────────────────────────────────────
  // a building is seated at the lowest ground under its footprint, with its
  // footing taking up the slope
  const seat = (obj, x, z, rot = 0, r = 4) => {
    let y = Infinity;
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) y = Math.min(y, at(x + dx, z + dz));
    obj.position.set(x, y, z); obj.rotation.y = rot;
    g.add(obj);
    return obj;
  };
  const ticks = [];
  const izba = (x, z, rot = 0, opts = {}) => {
    seat(logHouse(opts), x, z, rot, 4);
    settlements.push({ x, z, residents: 2 });
  };
  if (biome.id === 'kola') {
    // the smelter on the edge of the site, where the plume comes from
    const sx = (biome.pressure?.smelter?.x ?? -0.3) * S, sz = (biome.pressure?.smelter?.z ?? 0.1) * S;
    const cx = Math.max(-S * 0.42, sx - S * 0.12);
    const plant = seat(smelter(), cx, sz, 0.3, 20);
    ticks.push(plant);
    // thinner after the emission cuts, but still a plume you can see
    g.userData.setSmoke = v => plant.userData.setLevel(0.35 + 0.65 * Math.max(0, Math.min(1.2, v)));
  }
  if (biome.id === 'kuban') {
    // a grain elevator: the reason this field is ploughed to the edge
    seat(grainElevator(), S * 0.34, -S * 0.3, 0.2, 14);
  }
  if (biome.id === 'meshchera') {
    // the peat-fired power station's chimney on the horizon
    ticks.push(seat(chimney(), S * 0.44, S * 0.36, 0, 4));
    izba(-S * 0.22, -S * 0.3, 0.3, { roofColor: 0x7a4a33 });
  }
  if (biome.id === 'taiga') { izba(-S * 0.3, S * 0.28, 0.6); izba(-S * 0.27, S * 0.32, 1.2, { roofColor: 0x6e5a48, shutter: 0x4d7a4a }); }
  if (biome.id === 'kolyma') {
    // the research station, and the park's fence posts along one side
    izba(S * 0.3, -S * 0.32, 0.2, { roofColor: 0x7d7f7a }); izba(S * 0.34, -S * 0.3, 0.9, { roofColor: 0x8a5a3a });
    const post = MAT.wood();
    for (let k = 0; k < 40; k++) {
      const x = -S * 0.45 + k * S * 0.0225, z = S * 0.42;
      place(g, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.8, 5), post), x, at(x, z) + 0.9, z);
    }
  }
  if (biome.id === 'kalmykia') {
    // a sheep farm on the open steppe
    const fx = S * 0.2, fz = S * 0.25, fy = at(fx, fz);
    seat(farmShed(), fx, fz, 0, 8);
    const post = MAT.wood();
    for (let a = 0; a < 30; a++) {
      const ang = (a / 30) * Math.PI * 2;
      place(g, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 5), post),
        fx + 22 + Math.cos(ang) * 14, fy + 0.7, fz + Math.sin(ang) * 14);
    }
    settlements.push({ x: fx, z: fz, residents: 4 });
  }
  if (biome.id === 'elbrus') { izba(S * 0.32, S * 0.3, 0.4, { roofColor: 0x5a6a7a }); }
  g.userData.tick = t => ticks.forEach(o => o.userData.tick?.(t));
  snowAll(g);

  g.userData.settlements = settlements;
  return g;
}

// Log landings along a haul road: the cleared yards where felled trunks are
// stacked, butts out, waiting for the trucks. Each is a few stacks of logs in
// two or three layers, with loose logs and a little bark litter about.
export function logLandings(scene, F, path, count = 3) {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b5644, roughness: 0.95, map: TEX.bark || null });
  const cut = new THREE.MeshStandardMaterial({ color: 0xc9a27a, roughness: 0.9 });
  const spacing = Math.max(1, Math.floor(path.length / (count + 1)));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 1; k <= count; k++) {
    const p = path[k * spacing];
    if (!p) break;
    const q = path[Math.min(path.length - 1, k * spacing + 2)] || p;
    const ang = Math.atan2(q.z - p.z, q.x - p.x) + Math.PI / 2;
    const stacks = 2 + ((rnd() * 2) | 0);
    for (let s = 0; s < stacks; s++) {
      const ox = p.x + Math.cos(ang) * (9 + s * 7) , oz = p.z + Math.sin(ang) * (9 + s * 7);
      const y0 = F.groundY(ox, oz);
      const layers = 2 + ((rnd() * 2) | 0);
      for (let l = 0; l < layers; l++) {
        const n = 5 - l;
        for (let i = 0; i < n; i++) {
          // tropical hardwood logs: 0.6 to 1.1 m across, 9 to 13 m long
          const r = 0.3 + rnd() * 0.25, len = 9 + rnd() * 4;
          const log = new THREE.Group();
          const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, len, 10), bark);
          const endA = new THREE.Mesh(new THREE.CircleGeometry(r, 10), cut);
          endA.position.y = len / 2 + 0.01; endA.rotation.x = -Math.PI / 2;
          body.castShadow = true;
          log.add(body, endA);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = ang;
          const off = (i - (n - 1) / 2) * 1.15;
          log.position.set(ox + Math.cos(ang + Math.PI / 2) * off, y0 + r + l * 0.95, oz + Math.sin(ang + Math.PI / 2) * off);
          g.add(log);
        }
      }
    }
  }
  scene.add(g);
  return { group: g, rotors: [] };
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
