import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {geoContains} from 'd3-geo';
import {profile,atlasBiome,models} from '../src/config/atlas.js';
import {SPECIES_SETS} from '../src/config/species.js';
import {Fields} from '../src/sim/fields.js';
import {Ecology} from '../src/sim/ecology.js';
import {resolveSite} from '../src/config/resolveSite.js';
const read=key=>JSON.parse(fs.readFileSync('public/atlas/'+key+'.json'));
const sites=read('sites'),bounds=read('borders');
test('country catalog and monthly climate records',()=>{
 const keys=new Set();let count=0,view=0;
 for(const c of sites){
   assert.ok(geoContains(bounds[c.id],[c.points[0].lon,c.points[0].lat]),c.id);keys.add(c.id);
   c.points.forEach((p,i)=>{
    count++;
    for(const series of [p.r,p.t])assert.ok(series.length===12&&series.every(Number.isFinite));
    assert.ok(p.r.every(x=>x>=0));
    if(p.h)assert.ok(p.h.length===961&&p.h.every(Number.isFinite));
    if(profile(p).warm<3){assert.ok(p.h);view++;return;}
    const b=atlasBiome(c,i);
    assert.equal(resolveSite(b.site).name,b.name);
    assert.ok(b.treatments.length&&b.objectives.length);
    assert.equal(b.atlasId,c.id+'-'+i);
   });
 }
 assert.deepEqual([keys.size,count,view],[242,255,4]);
});
test('globe hit testing and district identities',()=>{
 const nigeria=sites.find(c=>c.id==='NGA');
 for(const p of nigeria.points)assert.ok(geoContains(bounds.NGA,[p.lon,p.lat]));
 assert.equal(nigeria.points[1].name,'Nanka');
 assert.equal(nigeria.points[2].name,'Utuh');
 assert.notDeepEqual(nigeria.points[1].h,nigeria.points[2].h);
});
for(const key of Object.keys(models))test('atlas model '+key+' starts and advances',()=>{
 const c=sites.find(c=>c.points.some(p=>profile(p).model===key&&profile(p).warm>=3&&p.h));
 const b=atlasBiome(c,c.points.findIndex(p=>profile(p).model===key&&profile(p).warm>=3&&p.h));
 const f=new Fields(b,32),e=new Ecology(f,b,SPECIES_SETS[b.speciesSet]);
 assert.equal(f.gen._source,'dem');
 for(let i=0;i<12;i++)e.step(.25,i*.25+.125);
 assert.ok(Number.isFinite(e.stats.cover)&&Number.isFinite(e.stats.loss));
});
