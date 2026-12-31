// The regional grid is sampled over a larger footprint, never stretched.
export function district(base,patch){
 const size=base.terrain.size*4;
 let site=base.site;
 if(patch)site={...site,dem:patch};
 const capacity=size*size/10000;
 const maxStemsPerHa=Math.min(base.maxStemsPerHa??120,45000/capacity);
 const objectives=base.objectives?.map(o=>{
   const key=o.id==='trees'?'matureTrees':o.id;
   if(!['matureTrees','hostTrees','shadeTolerant'].includes(key))
     return o.baseline===undefined?o:{...o,basis:'Teaching target carried over from Field mode.'};
   const original=o.target??Math.round(1/o.progress({matureTrees:1}));
   const ratio=o.id==='trees'?1:maxStemsPerHa/(base.maxStemsPerHa??120);
   const target=Math.max(1,Math.min(36000,Math.round(original*16*ratio)));
   const kind=key==='hostTrees'?'mature host trees':key==='shadeTolerant'?'shade-tolerant hardwoods':'mature trees';
   return {id:o.id,stat:key,impact:o.impact,target,hold:o.hold,
     label:'Maintain '+target.toLocaleString('en')+' '+kind,
     basis:'Landscape teaching target, adjusted for area and model capacity.',
     test:s=>s[key]>=target,progress:s=>s[key]/target};
 });
 return {...base,objectives,site,terrain:{...base.terrain,size},extent:16,
   surveyedSurface:!!patch,outer:null,
   runId:(base.atlasId||base.id)+'-wide',
   // Bound individual agents on large landscapes, especially dense forests.
   maxStemsPerHa,
   remnantStemsPerHa:Math.min(base.remnantStemsPerHa??1.2,26000/capacity)};
}
export function wideCampaign(base){
 if(!base.outer)return district(base,null);
 const o=base.outer,m=113,heights=[];
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){
   const x=(.5+(i/112-.5)*4/7)*(o.width-1);
   const y=(.5+(j/112-.5)*4/7)*(o.height-1);
   const u=Math.floor(x),v=Math.floor(y);
   const row=k=>o.data[k*o.width+u]*(1-x+u)+o.data[k*o.width+u+1]*(x-u);
   heights.push(row(v)*(1-y+v)+row(v+1)*(y-v));
 }
 const meanElevation=heights.reduce((a,b)=>a+b,0)/heights.length;
 return district(base,{data:heights,width:m,height:m,sizeMetres:base.terrain.size*4,meanElevation});
}
export function wideAtlas(base,heights){
 if(!heights||heights.length!==121*121||!heights.every(Number.isFinite))throw Error('Missing regional elevation data');
 if(Math.max(...heights)-Math.min(...heights)<4){
   const b=district(base,null);b.site={...base.site,dem:undefined};
   b.blurb=b.blurb.replace('Terrain from elevation tiles.','Generated terrain.');
   return b;
 }
 const offset=heights.reduce((a,b)=>a+b,0)/heights.length/10;
 const patch={data:heights.map(h=>h/10-offset),meanElevation:0,width:121,height:121,sizeMetres:3600};
 const b=district(base,patch);
 b.site.elevationOrigin=offset;
 b.terrain.baseElevation=0;
 b.blurb=b.blurb.replace('Generated terrain.','Terrain from elevation tiles.');
 return b;
}
