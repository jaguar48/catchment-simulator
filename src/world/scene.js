import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp } from '../sim/util.js';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);
  return renderer;
}

export class SkyRig {
  constructor(scene, renderer, biome) {
    this.scene = scene;
    this.biome = biome;
    const P = biome.palette;
    renderer.toneMappingExposure = P.exposure;

    this.sky = new Sky();
    this.sky.scale.setScalar(12000);
    scene.add(this.sky);
    const u = this.sky.material.uniforms;
    u.turbidity.value = P.sky.turbidity;
    u.rayleigh.value = P.sky.rayleigh;
    u.mieCoefficient.value = P.sky.mie;
    u.mieDirectionalG.value = 0.85;

    this.sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 2200;
    const S = biome.terrain.size * 0.62;
    Object.assign(this.sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S });
    this.sun.shadow.bias = -0.00045;
    this.sun.shadow.normalBias = 0.9;
    this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target);

    // dryland ambient bounces warm off the ground, not cool off the sky
    this.hemi = new THREE.HemisphereLight(0xbfcfe0, 0x9a7648, 0.42);
    scene.add(this.hemi);

    scene.fog = new THREE.FogExp2(P.fog.color, P.fog.density * 0.55);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.rt = null;
    this.dir = new THREE.Vector3();
  }

  setSun(elevDeg, azimDeg) {
    const phi = THREE.MathUtils.degToRad(90 - elevDeg);
    const theta = THREE.MathUtils.degToRad(azimDeg);
    this.dir.setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(this.dir);
    this.sun.position.copy(this.dir).multiplyScalar(this.biome.terrain.size);
    this.sun.target.position.set(0, 0, 0);
    const warm = clamp(1 - elevDeg / 40, 0, 1);
    this.sun.color.setRGB(1, 1 - warm * 0.18, 1 - warm * 0.4);
    this.sun.intensity = clamp(elevDeg / 26, 0, 1) * 3.4 + 0.35;
    this.hemi.intensity = 0.3 + clamp(elevDeg / 60, 0, 1) * 0.45;
  }

  updateEnvironment() {
    this.envScene.add(this.sky);
    const rt = this.pmrem.fromScene(this.envScene);
    if (this.rt) this.rt.dispose();
    this.rt = rt;
    this.scene.environment = rt.texture;
    this.scene.add(this.sky);
  }
}
