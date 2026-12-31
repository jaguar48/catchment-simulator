import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {BIOMES,ALL_LEVELS} from '../src/config/biomes.js';
import {SPECIES_SETS} from '../src/config/species.js';
import {resolveSite} from '../src/config/resolveSite.js';
import {landscape} from '../src/config/land.js';
import {wideCampaign,wideAtlas} from '../src/config/extent.js';
import {Fields} from '../src/sim/fields.js';
import {Ecology} from '../src/sim/ecology.js';
import {diversity} from '../src/sim/diversity.js';
import {applyTreatment} from '../src/game/treatments.js';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
test('all regional surfaces load with explicit flat terrain fallback',()=>{
 const dir='public/atlas/regions/',names=readdirSync(dir);
 assert.equal(names.length,255);
 const flat=names.filter(name=>!wideAtlas({site:{},terrain:{size:900},blurb:''},read(dir+name)).surveyedSurface);
 assert.equal(flat.length,3);
});
test('equal abundance and dominance give distinct effective species counts',()=>{
 const herbs=[{id:'a'},{id:'b'}],woody=[{id:'t'}];
 const p={herbs,woody,species:[...herbs,...woody],trees:[{sp:woody[0],size:.5}],cover:new Map([['a',[.4]],['b',[.4]]])};
 assert.equal(diversity(p).rich,3);
 assert.equal(diversity(p).effective,2);
 p.cover.set('b',[0]);assert.equal(diversity(p).effective,1);
 p.cover.set('a',[0]);assert.equal(diversity(p).effective,0);
});
for(const id of ALL_LEVELS)test(id+' can fence beyond original area',()=>{
 const b=wideCampaign(landscape(BIOMES[id],read('public/land/'+id+'.json')));
 const f=new Fields(b,40),sp=SPECIES_SETS[b.speciesSet],eco=new Ecology(f,b,sp,resolveSite(b.site));
 assert.equal(f.SIZE,BIOMES[id].terrain.size*4);
 for(const o of b.objectives.filter(o=>["hostTrees","matureTrees","shadeTolerant"].includes(o.stat))){assert.ok(o.target<=eco.plants.maxTrees);assert.ok(o.test({[o.stat]:o.target}));assert.equal(o.progress({[o.stat]:o.target}),1);}
 f.fenced.fill(0);
 applyTreatment('fence',[{x:900,z:-100},{x:1100,z:-100},{x:1100,z:100},{x:900,z:100}],f,eco,sp);
 assert.ok(f.fenced.some(Boolean));
 f.fenced.forEach((v,i)=>{if(v)assert.ok(f.worldX(i%f.N)>=900)});
});

import {CameraRig} from '../src/core/cameraRig.js';
import {Vector3} from 'three';
globalThis.addEventListener=()=>{};
const canvas={style:{},addEventListener(){},getRootNode(){return this;},removeEventListener(){}};
for(const id of ALL_LEVELS){
 const base=wideCampaign(landscape(BIOMES[id],read('public/land/'+id+'.json')));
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
}
