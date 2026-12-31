import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIOMES,RUSSIA_ORDER} from '../src/config/biomes.js';
import {SPECIES_SETS} from '../src/config/species.js';
import {landscape} from '../src/config/land.js';
import {Fields} from '../src/sim/fields.js';
import {Ecology,SEC_PER_YEAR} from '../src/sim/ecology.js';
import {Counterfactual} from '../src/sim/counterfactual.js';
import {traceRidge,cutHaulRoad,findRidgeStart} from '../src/sim/roads.js';
import {CameraRig} from '../src/core/cameraRig.js';
import {Vector3} from 'three';

globalThis.addEventListener=()=>{};
const canvas={style:{},addEventListener(){},getRootNode(){return this;},removeEventListener(){}};
for(const id of Object.keys(BIOMES)){
 const base=landscape(BIOMES[id],JSON.parse(readFileSync('public/land/'+id+'.json')));
 test(id+' keeps the terrain visible after full zoom and orientation changes',()=>{
   const f=new Fields(base,48);
   globalThis.innerWidth=1280;globalThis.innerHeight=720;
   const rig=new CameraRig({domElement:canvas},f);
   rig.overview();
   for(const [w,h] of [[1280,720],[390,850],[820,390]]){
     globalThis.innerWidth=w;globalThis.innerHeight=h;
     rig.resize();rig.update(.1);rig.camera.updateMatrixWorld();
     for(let j=0;j<f.N;j++)for(let i=0;i<f.N;i++){
       const p=new Vector3(f.worldX(i),f.h[f.idx(i,j)],f.worldZ(j)).project(rig.camera);
       assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1&&p.z<1&&p.z>-1);
     }
   }
 });
 for(const scenario of RUSSIA_ORDER.includes(id)?['past','today','future']:['today']){
 test(id+' '+scenario+' paired simulation for one year',()=>{
   const b={...base,scenario},s=SPECIES_SETS[b.speciesSet],f=new Fields(b,28);
   const ref=new Counterfactual(b,s,f),e=new Ecology(f,b,s,b.site);
   const models=[e,ref.eco];
   for(const m of models)m.step(.001,0);
   if(b.ridgeRoad){
     const a=findRidgeStart(f),ridge=traceRidge(f,a.x,a.z,110);
     ref.fields.randomState=f.randomState;
     for(const m of models){cutHaulRoad(m.F,m.plants,ridge,b.ridgeRoad.halfWidth??4.5);m.hydro.reorder();}
   }
   const dt=SEC_PER_YEAR/120;
   for(let i=0;i<120;i++)for(const m of models){
      m.step(dt,(i+.5)*dt);
      if((i+1)%8===0&&m.terrainDirty){m.F.computeFlow();m.hydro.reorder();m.terrainDirty=false;}
   }
   assert.ok(Number.isFinite(e.stats.cover)&&Number.isFinite(e.stats.loss)&&f.h.every(Number.isFinite));
   assert.equal(e.stats.cover,ref.stats.cover);
   assert.equal(e.stats.loss,ref.stats.loss);
   assert.equal(f.randomState,ref.fields.randomState);
   if(b.site.warming)assert.equal(e.climate.scenario.id,scenario);
 });
 }
}
