import {BIOMES} from './biomes.js';
import {scaledObjectives,gateTreatments} from './siteScaling.js';
import {syntheticSite} from './syntheticSite.js';
import {genericPressure} from './pressures.js';

export const models={
 sahel:['Seasonal grassland','Can ground cover recover before the next dry season?'],
 rainforest:['Warm forest','How does clearing change runoff on the steepest ground?'],
 kalmykia:['Open steppe','How does grazing pressure change grass recovery?'],
 kolyma:['Cold lowland','How does snowmelt affect the growing season?'],
 taiga:['Cool forest','Can a mix of trees withstand a pest outbreak?'],
 elbrus:['Highland pasture','Where would slowing runoff protect the most soil?']
};
export const total=a=>a.reduce((x,y)=>x+y,0);
export function profile(p){
 const fallback=p.r?null:syntheticSite(p.lat,p.lon);
 const rain=p.r||fallback.monthlyRain,temp=p.t||fallback.monthlyTemp;
 const mean=total(temp)/12,annual=total(rain),warm=Math.max(...temp);
 const relief=p.h?(Math.max(...p.h)-Math.min(...p.h))/10:0;
 const model=warm<12?'kolyma':relief>175&&mean<14?'elbrus':
  mean<15?(annual<450?'kalmykia':'taiga'):annual>=1250?'rainforest':'sahel';
 return {rain,temp,annual,mean,warm,relief,model};
}
export function atlasBiome(country,index){
 const p=country.points[index];
 if(!p) throw Error('Plot unavailable');
 const {model,rain,temp,warm,annual}=profile(p);
 if(warm<3)throw Error('This frozen site is available for climate study only.');
 const base=BIOMES[model],terrain={...base.terrain,size:900};
 const site={name:country.name+' · '+p.name,lat:p.lat,lon:p.lon,
   monthlyRain:rain,monthlyTemp:temp,monthlyPET:temp.map(t=>Math.max(20,8+5.2*t)),
   infiltrationClass:Math.min(.6,.12+annual/6000),stormIntensity:Math.abs(p.lat)<23?26:16,
   soilTexture:'Scenario soil',landCover:models[model][0],archetype:model,
   source:p.r?'NASA POWER monthly climatology, 2001–2025':'Synthetic climate',_origin:'descriptor'};
 if(p.h){
   const centre=total(p.h)/p.h.length/10;
   site.dem={width:31,height:31,sizeMetres:900,meanElevation:0,data:p.h.map(x=>x/10-centre)};
   site.elevationOrigin=centre;terrain.baseElevation=0;
 }
 const tropical=['sahel','rainforest'].includes(model);
 const pressure=tropical?genericPressure(model):{...base.pressure,note:'This pressure is part of the exercise. Its presence at the selected location has not been verified.'};
 return {...base,site,terrain,pressure,atlasId:country.id+'-'+index,
   name:site.name,subtitle:models[model][0]+' · Field experiment',
   blurb:models[model][1]+' '+site.source+'. '+(p.h?'Terrain from elevation tiles.':'Generated terrain.')+' Plants, buildings and land use follow a teaching scenario.',
   scenario:'today',region:'atlas',surveyedSurface:!!p.h,ridgeRoad:null,glacier:null,
   objectives:tropical?scaledObjectives(site):base.objectives,
   treatments:tropical?gateTreatments(base.treatments,site).treatments:base.treatments};
}
export async function atlasData(file='sites'){
 const r=await fetch('./atlas/'+file+'.json');
 if(!r.ok)throw Error('Could not read the bundled world data.');
 return r.json();
}
