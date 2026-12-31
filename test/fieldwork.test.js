import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIOMES} from '../src/config/biomes.js';
import {SPECIES_SETS} from '../src/config/species.js';
import {landscape} from '../src/config/land.js';
import {Fields} from '../src/sim/fields.js';
import {Ecology,SEC_PER_YEAR} from '../src/sim/ecology.js';
import {Counterfactual} from '../src/sim/counterfactual.js';
import {frameDistance,aerialDensity,cloudOpacity} from '../src/core/visibility.js';
import {readPlot,studyCSV,comparePlots} from '../src/game/investigation.js';

test('overview preserves site contrast and fits both axes on wide and tall displays',()=>{
 for(const a of [.38,1,1.8,3.2]){
   const d=frameDistance(820,190,a,54);
   assert.ok((d-190)*Math.tan(27*Math.PI/180)*Math.min(1,a)>410);
   assert.ok(Math.exp(-((aerialDensity(.001,d)*d)**2))>.92);
   assert.equal(cloudOpacity(d,680,820),0);
 }
});
for(const id of Object.keys(BIOMES))test(id+' uses the bundled elevation surface without a second erosion pass',()=>{
 const b=landscape(BIOMES[id],JSON.parse(readFileSync('public/land/'+id+'.json')));
 const f=new Fields(b,41);
 assert.equal(f.gen._source,'dem');
 assert.ok(f.h.every((z,i)=>Math.abs(z-b.site.dem.data[i])<.002));
 assert.equal(b.outer.sizeMetres,7*f.SIZE);
});
test('no intervention leaves year-one untreated and player plots identical',()=>{
 const b=BIOMES.sahel,f=new Fields(b,32),s=SPECIES_SETS[b.speciesSet];
 const u=new Counterfactual(b,s,f),e=new Ecology(f,b,s);
 e.step(.001,0);u.step(.001,0);
 const dt=SEC_PER_YEAR/120;
 for(let i=0;i<120;i++){e.step(dt,(i+.5)*dt);u.step(dt,(i+.5)*dt);}
 assert.equal(e.stats.cover,u.stats.cover);
 assert.equal(e.stats.loss,u.stats.loss);
 assert.equal(f.randomState,u.fields.randomState);
 assert.ok(e.plants.total.every((v,i)=>v===u.eco.plants.total[i]));
});
test('plot measurements keep units, positions and paired year records',()=>{
 const b=BIOMES.sahel,f=new Fields(b,32),e=new Ecology(f,b,SPECIES_SETS[b.speciesSet]);
 const points=[{x:0,z:0},{x:120,z:120}];
 const i=readPlot(f,e.plants,points[0]).i;
 f.water[i]=.013;f.soil[i]=.32;e.plants.total[i]=.86;
 const pair=points.map(p=>readPlot(f,e.plants,p));
 assert.equal(Math.round(pair[0].soil),32);assert.equal(Math.round(pair[0].water),13);
 assert.equal(comparePlots(pair),'A');assert.equal(comparePlots([pair[0],pair[0]]),'Tie');
 const csv=studyCSV({id:'sahel',prediction:'B',rows:[{year:0,phase:'start',pair},{year:1,phase:'end',pair}]});
 assert.equal(csv.split('\r\n').length,5);assert.ok(csv.includes('sahel,1,end,B,'));
});
