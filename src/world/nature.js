import {stand} from './stand.js';
import * as T from 'three';
import {fbm,clamp} from '../sim/util.js';

// Render assets never consume random values from the model.
function stream(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
const base='./nature/';
const texCache=new Map();
async function texture(file){
 if(!texCache.has(file))texCache.set(file,new T.TextureLoader().loadAsync(base+file).then(t=>{
   t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
 }));
 return texCache.get(file);
}
function geometry(data) {
 const [n,count]=data, g=new T.BufferGeometry();
 const attrs=new T.InterleavedBuffer(data.subarray(2,2+n*8),8);
 for(const [name,k,offset] of [['position',3,0],['normal',3,3],['uv',2,6]])
   g.setAttribute(name,new T.InterleavedBufferAttribute(attrs,k,offset));
 g.setIndex(new T.BufferAttribute(Uint16Array.from(data.subarray(2+8*n)),1));
 if(g.index.count!==count)throw Error('Invalid nature geometry');
 return g;
}
function sprays(data,name){
 const g=new T.BufferGeometry(),random=stream(328),idx=[],pos=[],norm=[],uv=[],rgb=[];
 const big=name==='jacaranda_tree',broad=name==='island_tree_01';
 const unit=big?.88:broad?.16:.22;
 for(let k=0;k<(big?5300:2800);k++){
   const x=data[k*3],y=data[k*3+1],z=data[k*3+2];
   const a=random()*6.283, tilt=random()*2.2-.4, w=unit*(.47+.53*random()), h=w*(broad?1.15:.92);
   const c=Math.cos(a),s=Math.sin(a),dy=Math.sin(tilt),dz=Math.cos(tilt);
   const n=new T.Vector3(c*.34,.45+random()*.5,s*.34).normalize();
   const i=k*4;
   idx.push(i,i+1,i+2,i+2,i+3,i);
   const mult=.6+.53*random()+.15*y/(big?19:4);
   const u=broad?Math.floor(random()*5)/5:0;
   const v=broad?Math.floor(random()*2)/2:big?Math.floor(random()*2)/2:0;
   for(const [l,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     pos.push(x+c*w*l-s*dz*h*t,y+dy*h*t,z+s*w*l+c*dz*h*t);
     norm.push(...n);
     uv.push(u+(l+1)*(broad?.1:big?.5:.25),v+(1-t)*(broad||big?.25:.5));
     const m=mult*(1+t*.12);
     rgb.push(m,m,m);
   }
 }
 for(const [a,b,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',rgb,3]])
   g.setAttribute(a,new T.Float32BufferAttribute(b,n));
 g.setIndex(idx);return g;
}
const wind={value:0};
function material(map,cut,leaf){
 const m=new T.MeshStandardMaterial({map,roughness:.89,metalness:0,alphaTest:cut?.39:0,side:T.DoubleSide,
   vertexColors:!!leaf,envMapIntensity:cut?.72:.45});
 if(cut){
  m.shadowSide=T.DoubleSide;
  m.onBeforeCompile=sh=>{
   sh.uniforms.windTime=wind;
   sh.vertexShader='uniform float windTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float sway=sin(1.4*windTime+instanceMatrix[3].x+.63*position.y)+.45*sin(2.8*windTime+position.z*1.5);
    transformed.x+=sway*max(position.y,0.)*${leaf?'.0038':'.055'};
   `);
   sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>',`
     #include <normal_fragment_begin>
     if(!gl_FrontFacing) normal=-normal;
   `).replace('#include <opaque_fragment>',`
     outgoingLight+=diffuseColor.rgb*${leaf?'.21':'.11'};
     #include <opaque_fragment>
   `);
  };
  m.customProgramCacheKey=()=>leaf?'leaf2':'grass2';
 }
 return m;
}

class Batch {
 constructor(scene,geo,mat,cap,shadow){
  this.mesh=new T.InstancedMesh(geo,mat,cap);
  this.mesh.count=0;this.mesh.receiveShadow=true;this.mesh.castShadow=shadow;
  this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(this.mesh);
 }
 push(d,color){
   const m=this.mesh;
   if(m.count>=m.instanceMatrix.count)return;
   d.updateMatrix();m.setMatrixAt(m.count,d.matrix);m.setColorAt(m.count++,color);
 }
 flush(){
  const m=this.mesh;m.instanceMatrix.needsUpdate=true;
  if(m.instanceColor)m.instanceColor.needsUpdate=true;
 }
}

export class Nature{
 constructor(scene,F,plants,light){
  Object.assign(this,{scene,F,plants,light});
  this.pools={};this.temp=new T.Object3D();this.color=new T.Color();
  this.zone=F.biome.id;this.near=new Set();
  const range=light?26:38;
  this.offsets=[];
  for(let x=-range;x<=range;x++)for(let z=-range;z<=range;z++)
    if(x*x+z*z<=range*range)this.offsets.push({x,z,d:x*x+z*z});
  this.offsets.sort((a,b)=>a.d-b.d);
  this.type=this.zone==='sahel'?'tree_small_02':this.zone==='delta'?'island_tree_01':'jacaranda_tree';
 }
 async load(baking=false){
  const manifest=await (await fetch(base+'manifest.json')).json();
  const caps={[this.type]:this.light?9:22,grass_bermuda_01:8000,grass_medium_01:360,
    rock_07:290,dry_branches_medium_01:38,shrub_02:70,tree_stump_01:14,fern_02:210};
  await Promise.all(Object.keys(caps).map(async id=>{
   if(id==='fern_02'&&this.zone==='sahel')return;
   this.pools[id]=await Promise.all(manifest[id].map(async spec=>{
     const [data,map]=await Promise.all([fetch(base+spec.file).then(r=>r.arrayBuffer()).then(b=>new Float32Array(b)),texture(spec.image)]);
     const g=spec.leaf?sprays(data,id):geometry(data);
     return new Batch(this.scene,g,material(map,spec.cut||spec.leaf,spec.leaf),caps[id],id!=='grass_bermuda_01');
   }));
  }));
  if(!baking)this.forest=await stand(this.scene,this.zone,this.plants.maxTrees);
  if(!baking)this.scrub=await stand(this.scene,'understory',this.light?21000:43000);
  if(this.zone==='delta'&&!baking){
    const bark=this.pools[this.type][0].mesh.material;
    this.roots=new Batch(this.scene,new T.CylinderGeometry(.64,1,1,7),bark,22*12*3,true);
  }
  this.ready=true;
 }
 trees(camera,dry) {
  const near=this.near;near.clear();
  if(!this.ready)return;
  const list=this.pools[this.type],p=camera.position,d=this.temp;
  for(const batch of list)batch.mesh.count=0;
  if(this.roots)this.roots.mesh.count=0;
  const eligible=[];
  for(const t of this.plants.trees){
   const h=t.sp.height*t.size;
   const y=this.F.groundY(t.x,t.z);
   const dist=Math.hypot(p.x-t.x,p.z-t.z,p.y-y-h*.48);
   if(dist<Math.max(54,h*3.1)&&h>1)eligible.push({dist,t,y,h});
  }
  eligible.sort((a,b)=>a.dist-b.dist);
  for(const {t,h,y} of eligible.slice(0,this.light?9:22)){
   near.add(t);
   if(this.roots){
     const up=new T.Vector3(0,1,0),delta=new T.Vector3(),rnd=stream(Math.floor(t.rot*11000));
     for(let i=0;i<12;i++){
       const a=t.rot+i*2.40,R=h*(.085+rnd()*.137),start=h*(.18+.24*rnd());
       let prev=new T.Vector3(t.x,y+start,t.z);
       for(let j=1;j<=3;j++){
         const u=j/3,angle=a+.36*u,reach=R*(1-(1-u)**2);
         const x=t.x+Math.sin(angle)*reach,z=t.z+Math.cos(angle)*reach;
         const next=new T.Vector3(x,this.F.groundY(x,z)+start*(1-u**1.57)-.11*u,z);
         delta.subVectors(prev,next);
         d.position.lerpVectors(prev,next,.5);
         const width=h*.013*(1.33-.67*u);
         d.scale.set(width,delta.length()+width,width);
         d.quaternion.setFromUnitVectors(up,delta.normalize());
         this.roots.push(d,this.color.setRGB(.72,.58,.45));
         prev=next;
       }
     }
   }
   const scale=h/(this.type==='tree_small_02'?4.39:this.type==='island_tree_01'?3.56:19.27);
   const width=scale*t.crownVar*(t.sp.crown==='flat'?1.18:.88);
   d.scale.set(width,scale,width);d.position.set(t.x,y-.045,t.z);d.rotation.set(t.tilt*.45,t.rot,0);
   this.color.setRGB(.93,.87,.78);
   for(const b of list){
     if(b.mesh.material.vertexColors){
       if(t.sp.reversePhenology&&!dry)continue;
       const life=.78+.23*t.vigour;
       this.color.setRGB(life*(dry?1.22:.83),life*.97,life*(dry?.62:.93));
     }else this.color.setRGB(.95,.9,.83);
     b.push(d,this.color);
   }
  }
  for(const b of list)b.flush();
  this.roots?.flush();
  this.forest.reset();
  for(const t of this.plants.trees){
    if(near.has(t) || (t.sp.reversePhenology&&!dry))continue;
    const h=t.sp.height*t.size;
    if(h<.8 || (h<2 && Math.hypot(t.x-p.x,t.z-p.z)<45))continue;
    const width=h*t.crownVar*(t.sp.crown==='flat'?1.18:.88);
    this.forest.add(t.x,this.F.groundY(t.x,t.z)-.025,t.z,h,width,Math.floor(Math.abs(t.rot)*8),.62+.41*t.vigour+t.tone*.16,dry);
    near.add(t);
  }
  this.forest.flush();
 }
 update(camera,time,force=false){
  wind.value=time;
  if(!this.ready)return;
  const p=camera.position, F=this.F, d=this.temp, dry=this.zone==='sahel',rainforest=this.zone==='rainforest';
  if(!force&&this.prev&&this.prev.distanceTo(p)<3)return;
  this.prev=p.clone();
  const all=Object.entries(this.pools).filter(([id])=>id!==this.type).flatMap(([,a])=>a);
  for(const b of all)b.mesh.count=0;
  if(p.y-F.groundY(p.x,p.z)<54){
   const radius=this.light?25:37,x0=Math.round(p.x),z0=Math.round(p.z);
   for(const cell of this.offsets){
    const x=x0+cell.x,z=z0+cell.z;
    if(Math.max(Math.abs(x),Math.abs(z))>F.SIZE*.49)continue;
    const dist=Math.hypot(x-p.x,z-p.z);if(dist>radius)continue;
    const rnd=stream(Math.imul(x,8383289)^Math.imul(z,148930123));
    const i=F.idx(Math.round(F.colAt(x)),Math.round(F.rowAt(z)));
    if(F.water[i]>.04)continue;
    if(this.exclusions?.some(a=>Math.abs(a.x-x)<4.2&&Math.abs(a.z-z)<4.5))continue;
    const mass=fbm(x*.21+31,z*.21+8,3), cover=this.plants.total[i];
    
    const density=clamp((mass-.37)*2.65+cover*1.6+(dry?.09:rainforest?.43:.18),0,1);
    const place=(id,size,c,spread=1,ox=0,oz=0)=>{
      const arr=this.pools[id],batch=arr[Math.floor(rnd()*arr.length)];
      const px=x+ox+(rnd()-.5)*spread, pz=z+oz+(rnd()-.5)*spread;
      d.position.set(px,F.groundY(px,pz)-.015,pz);
      d.rotation.set(0,6.28*rnd(),0);d.scale.setScalar(size);
      batch.push(d,c);
    };
    if(dist<11&&rnd()<.25){
      const size=.06+.46*rnd();
      for(let a=0;a<3;a++)place('rock_07',size*(.35+rnd()),this.color.setRGB(.91,.72,.53),.8);
    }
    if(rnd()<.024)place('rock_07',.4+3*rnd(),this.color.setRGB(.85,.76,.61));
    if(rnd()<.018)place('dry_branches_medium_01',.65+1.48*rnd(),this.color.setScalar(.8));
    if(rnd()<.004)place('tree_stump_01',.55+rnd(),this.color.setScalar(.74));
    if(density<.06)continue;
    if(rnd()<density*(rainforest?.12:.048))place('shrub_02',(rainforest?.48:.26)+rnd()*.89,this.color.setRGB(dry?1.15:.74,dry?.69:.85,.57));
    if(rainforest&&rnd()<density*.32)place('fern_02',1.45+rnd()*2.26,this.color.setScalar(.87));
    if(rnd()<density*.47)place('grass_medium_01',1.5+2.1*rnd(),this.color.setRGB(dry?2.12:1,dry?.79:1,.65));
    const count=(dist<15?20:6)*density;
    const centreX=rnd()-.5, centreZ=rnd()-.5;
    for(let k=0;k<count;k++){
     const lum=.54+.65*rnd();
     this.color.setRGB(lum*(dry?2.2:.87),lum*(dry?1.16:1.08),lum*(dry?.53:.82));
     place('grass_bermuda_01',(2.4+3.7*rnd())*(.53+density*.8),this.color,.58,centreX,centreZ);
    }
   }
  }
  for(const b of all)b.flush();
  this.understory(p);
 }
 // Group blades and ferns into patches beyond the individual mesh range.
 // Each cell keeps its random stream as the camera crosses tile boundaries.
 understory(p){
  const f=this.F,plants=this.plants,forest=this.zone==='rainforest',arid=this.zone==='sahel';
  const scrub=this.scrub;
  scrub.reset();
  const height=p.y-f.groundY(p.x,p.z);
  if(height<190){
    const step=4,range=this.light?21:30;
    const u=Math.round(p.x/step),v=Math.round(p.z/step);
    for(let i=u-range;i<=u+range;i++)for(let j=v-range;j<=v+range;j++){
      const x=i*step,z=j*step;
      const dist=Math.hypot(x-p.x,z-p.z);
      if(dist>step*range||Math.max(Math.abs(x),Math.abs(z))>f.SIZE*.49)continue;
      const r=stream(Math.imul(i,137053487)^Math.imul(j,1799137));
      const index=f.idx(Math.round(f.colAt(x)),Math.round(f.rowAt(z)));
      if(f.water[index]>.03)continue;
      const cover=plants.total[index],m=fbm(x*.064+17,z*.064,3);
      const density=clamp((m-.45)*2.6+cover+(forest?.89:arid?-.02:.21),0,1);
      const count=Math.floor(density*(forest?19:arid?5:8)+r());
      for(let k=0;k<count;k++){
        const px=x+step*(r()-.5),pz=z+step*(r()-.5);
        const kind=forest?(r()<.92?1:2):(r()<.21?0:2);
        const size=(.56+.94*r())*(forest?2.34:arid?.53:1.1);
        const brightness=(.52+.48*r())*(forest?1.22:arid?1.47:1.);
        if(Math.hypot(px-p.x,pz-p.z)<(forest?4:9))continue;
        if(this.exclusions?.some(a=>Math.abs(a.x-px)<5&&Math.abs(a.z-pz)<5))continue;
        scrub.add(px,f.groundY(px,pz)-.08*size,pz,size,size*1.05,kind+2,brightness,arid);
      }
    }
  }
  scrub.flush();
 }
}
