import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp } from '../sim/util.js';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio,new URLSearchParams(location.search).has('light')?1:1.5));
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
    this.sky.scale.setScalar(Math.max(12000,biome.terrain.size*9));
    scene.add(this.sky);
    const u = this.sky.material.uniforms;
    // Midwinter twilight, painted over the sky model: with the sun under the
    // horizon the model turns the whole sky a muddy brown. A real polar noon
    // is deep blue overhead, fading through violet to a pink-orange band low
    // in the sun's direction and a blue band opposite it.
    u.uDusk = { value: 0 };
    u.uSunDir = { value: new THREE.Vector3(0, 0, -1) };
    this.sky.material.fragmentShader = this.sky.material.fragmentShader
      .replace('void main() {', 'uniform float uDusk;\nuniform vec3 uSunDir;\nvoid main() {')
      .replace('gl_FragColor = vec4( retColor, 1.0 );', `
        // The model's power terms go invalid for a few directions when the
        // sun is low, which showed as a line of black dots in the sky. Any
        // pixel that is not a finite, non-negative colour takes its
        // neighbours' place: the horizon colour of the twilight below.
        bool bad = !(all(greaterThanEqual(retColor, vec3(0.0))) && all(lessThan(retColor, vec3(1.0e4))));
        if (uDusk > 0.001 || bad) {
          vec3 dir = normalize(vWorldPosition - cameraPosition);
          float h = clamp(dir.y, 0.0, 1.0);
          vec2 sd = normalize(uSunDir.xz + vec2(1e-4));
          float toward = dot(normalize(dir.xz + vec2(1e-4)), sd) * 0.5 + 0.5;
          vec3 zenith = vec3(0.035, 0.07, 0.16);
          vec3 mid = vec3(0.16, 0.13, 0.26);
          vec3 glow = mix(vec3(0.16, 0.22, 0.34), vec3(0.62, 0.36, 0.26), pow(toward, 2.2));
          vec3 tw = mix(glow, mid, smoothstep(0.0, 0.12, h));
          tw = mix(tw, zenith, smoothstep(0.1, 0.6, h));
          retColor = bad ? tw : mix(retColor, tw, uDusk);
        }
        // Graphics cards may optimise the check above away, and an invalid
        // value here spreads through the reflections built from the sky to
        // every surface that reflects it: the ground went black while the
        // trees, which do not reflect the sky, stayed lit. max() and min()
        // replace an invalid value with the other operand on GPUs, so this
        // holds whatever the compiler does.
        retColor = min(max(retColor, vec3(0.0)), vec3(64.0));
        gl_FragColor = vec4( retColor, 1.0 );`);
    u.turbidity.value = P.sky.turbidity;
    u.rayleigh.value = P.sky.rayleigh;
    u.mieCoefficient.value = P.sky.mie;
    u.mieDirectionalG.value = 0.85;

    this.sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
    this.sun.castShadow = true;
    const res=new URLSearchParams(location.search).has('light')?1024:2048;
    this.sun.shadow.mapSize.set(res,res);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = Math.max(2200,biome.terrain.size*2.4);
    const S = biome.terrain.size * 0.62;
    Object.assign(this.sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S });
    this.sun.shadow.bias = -0.00045;
    this.sun.shadow.normalBias = 0.9;
    this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target);

    // the ground colour of the bounce light follows the site: warm laterite in
    // the Sahel, dark canopy over a forest
    const bounce = new THREE.Color(P.shade ?? 0x9a7648).lerp(new THREE.Color(P.bare ?? 0x9a7648), 0.5);
    this.hemi = new THREE.HemisphereLight(0xbfcfe0, bounce, 0.42);
    scene.add(this.hemi);

    scene.fog = new THREE.FogExp2(P.fog.color, P.fog.density * 0.55);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.rt = null;
    this.dir = new THREE.Vector3();
    if(['sahel','delta','rainforest'].includes(biome.id)){
      new HDRLoader().load('./field/sky.hdr',tex=>{
        this.sky.visible=false;
        tex.mapping=THREE.EquirectangularReflectionMapping;
        this.photo=tex;scene.background=scene.environment=tex;
        scene.backgroundIntensity=2.25;scene.environmentIntensity=.62;
        this.rt?.dispose();this.rt=null;
      },undefined,()=>console.warn('Using dynamic sky'));
    }
  }

  // The sun at a real elevation, which can be below the horizon: in a polar
  // January it never rises. The sky is drawn from the true position, so a
  // sun just under the horizon gives the long pink-and-blue twilight of the
  // Arctic midwinter. The light itself is held a degree or two up, dimmed and
  // blue, since light from under the ground would light the land from below.
  setSun(elevDeg, azimDeg) {
    const theta = THREE.MathUtils.degToRad(azimDeg);
    // The sky model breaks down (invalid numbers) with the sun more than a few
    // degrees down, and the reflections built from it turned the land black.
    // It is given at most 3° below; the twilight painted over it goes deeper.
    this.dir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elevDeg, -3)), theta);
    this.sky.material.uniforms.sunPosition.value.copy(this.dir);
    const lightDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elevDeg, 2.5)), theta);
    this.sun.position.copy(lightDir).multiplyScalar(this.biome.terrain.size);
    this.sun.target.position.set(0, 0, 0);
    // 0 in twilight with the sun 4° down, 1 once it is 6° up
    const day = clamp((elevDeg + 4) / 10, 0, 1);
    this.daylight = day;
    const warm = clamp(1 - elevDeg / 40, 0, 1);
    this.sun.color.setRGB(1, 1 - warm * 0.2, 1 - warm * 0.45);
    this.sun.intensity = (clamp(elevDeg / 26, 0, 1) * 3.4 + 0.35) * Math.pow(day, 1.5);
    // Twilight is dim but legible: snow under a twilight sky is blue-grey, not
    // black. The eye (and a camera) adapts, so the sky's fill light is held up
    // as the sun goes; without it the land went black at Kola.
    this.hemi.intensity = (0.3 + clamp(elevDeg / 60, 0, 1) * 0.45) * (0.55 + 0.45 * day) + 0.45 * (1 - day);
    // twilight light is the blue of the sky, not the sun's
    this.hemi.color.setRGB(0.75 - 0.2 * (1 - day), 0.81 - 0.12 * (1 - day), 0.88);
    // In twilight the sky overhead is deep blue (more Rayleigh, less haze);
    // with daytime values the sky shader turned it a muddy brown. The haze on
    // the land darkens and cools with it, or the far snow glowed against a
    // dark sky.
    const P = this.biome.palette, u = this.sky.material.uniforms, dusk = 1 - day;
    u.uDusk.value = Math.pow(dusk, 1.3);
    u.uSunDir.value.copy(this.dir);
    u.rayleigh.value = P.sky.rayleigh + dusk * 2.6;
    u.turbidity.value = P.sky.turbidity * (1 - dusk * 0.6);
    u.mieCoefficient.value = P.sky.mie * (1 - dusk * 0.7);
    this.fogBase ||= new THREE.Color(P.fog.color);
    this.fogDusk ||= new THREE.Color(0x46536a);
    this.scene.fog.color.copy(this.fogBase).lerp(this.fogDusk, dusk * 0.75);
  }

  updateEnvironment() {
    if(this.photo)return;
    this.envScene.add(this.sky);
    const rt = this.pmrem.fromScene(this.envScene);
    if (this.rt) this.rt.dispose();
    this.rt = rt;
    this.scene.environment = rt.texture;
    this.scene.add(this.sky);
  }
}
