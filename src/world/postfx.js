import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

// ════════════════════════════════════════════════════════════════════════════
//  POST PROCESSING
//  Ground-truth ambient occlusion is the single cheapest thing that stops
//  objects looking pasted onto the terrain. Without it a boulder sits on the
//  surface; with it, it sits in the surface, because the contact darkens.
//  Anti-aliasing has to be re-added here, since the composer bypasses the
//  renderer's own MSAA.
// ════════════════════════════════════════════════════════════════════════════

export class PostFX {
  constructor(renderer, scene, camera, worldSize) {
    this.renderer = renderer;
    this.enabled = new URLSearchParams(location.search).has('ao');
    this.available = true;

    try {
      this.composer = new EffectComposer(renderer);
      this.composer.setPixelRatio(Math.min(devicePixelRatio, 2));
      this.composer.setSize(innerWidth, innerHeight);

      this.renderPass = new RenderPass(scene, camera);
      this.composer.addPass(this.renderPass);

      this.gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
      // radius is in world units, so it scales with the size of the site
      this.gtao.updateGtaoMaterial({
        radius: Math.max(1.2, worldSize * 0.004),
        distanceExponent: 1.0,
        thickness: 1.0,
        scale: 1.0,
        samples: 16,
        screenSpaceRadius: false,
      });
      this.gtao.blendIntensity = 0.85;
      // The occlusion pass draws the scene again with an opaque material, so a
      // soft smoke puff or the cloud deck would come out as a solid grey tile.
      // Leave anything see-through out of it, including cut-out leaf cards:
      // drawn opaque, each card shaded a whole square round every crown.
      const hide = this.gtao._overrideVisibility.bind(this.gtao);
      this.gtao._overrideVisibility = () => {
        hide();
        const cache = this.gtao._visibilityCache;
        scene.traverse(o => {
          const m = o.material && !Array.isArray(o.material) ? o.material : null;
          if (o.visible && (o.isSprite || o.userData.noAO || (m && (m.transparent || m.alphaTest > 0 || m.alphaHash)))) {
            o.visible = false; cache.push(o);
          }
        });
      };
      // The occlusion is multiplied over the picture. An invalid value in it
      // (which some graphics cards produce) would turn that patch of ground
      // black, so it is made safe, and never darkens more than ambient
      // occlusion plausibly can.
      this.gtao.blendMaterial.fragmentShader = this.gtao.blendMaterial.fragmentShader.replace(
        'gl_FragColor = vec4(mix(vec3(1.), texel.rgb, intensity), texel.a);',
        `vec3 ao = 1.0 - min(max(1.0 - texel.rgb, vec3(0.0)), vec3(1.0));
         ao = max(ao, vec3(0.4));
         gl_FragColor = vec4(mix(vec3(1.), ao, intensity), 1.0);`);
      this.gtao.blendMaterial.needsUpdate = true;
      this.composer.addPass(this.gtao);

      this.smaa = new SMAAPass();
      this.composer.addPass(this.smaa);

      this.composer.addPass(new OutputPass());
    } catch (err) {
      // any failure here falls back to straight forward rendering
      console.warn('Post-processing unavailable, falling back:', err);
      this.available = false;
      this.enabled = false;
    }
  }

  setCamera(camera) {
    if (!this.available) return;
    this.renderPass.camera = camera;
    this.gtao.camera = camera;
  }

  resize() {
    if (!this.available) return;
    this.composer.setSize(innerWidth, innerHeight);
    this.gtao.setSize(innerWidth, innerHeight);
  }

  toggle() {
    if (!this.available) return false;
    this.enabled = !this.enabled;
    return this.enabled;
  }

  render(scene, camera) {
    if (this.available && this.enabled) this.composer.render();
    else this.renderer.render(scene, camera);
  }
}
