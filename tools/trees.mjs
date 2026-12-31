// Original, metre-scale tree meshes. Build from the same growth traits as the simulation.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { SPECIES_SETS } from '../src/config/species.js';
import { mkdirSync,writeFileSync } from 'node:fs';
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
};
const v=(...args)=>new T.Vector3(...args);
const up=v(0,1,0), radial=(a,r,y=0)=>v(r*Math.cos(a),y,r*Math.sin(a));
const plus=(a,b)=>a.clone().add(b);

function tree(s,lod) {
 let state=[...s.id].reduce((n,c)=>n*31+c.charCodeAt(0),19);
 const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 const pos=[],norm=[],col=[],uv=[];
 const H=s.height, wide=s.crown==='flat', dry=H<=11&&s.hue<.25, mangrove=s.id==='rhizophora';
 const R=H*s.crownRatio*.22;
 const bark=new T.Color(dry?0x73533b:0x574233);
 function vert(p,n,c,k,u=.25,w=.5) {uv.push(u,w);pos.push(...p);norm.push(...n);col.push(c.r*k,c.g*k,c.b*k);}
 function branch(a,b,r,t,n=5){
   const axis=b.clone().sub(a).normalize(), right=axis.clone().cross(v(.6,0,.8)).normalize();
   const normal=j=>right.clone().applyAxisAngle(axis,j*2*Math.PI/n);
   for(let j=0;j<n;j++){
     const u=normal(j),w=normal(j+1),k=.64+rand()*.6;
     const A=a.clone().addScaledVector(u,r),B=a.clone().addScaledVector(w,r),
       C=b.clone().addScaledVector(w,t),D=b.clone().addScaledVector(u,t);
     const lo=.005+.49*j/n, hi=.005+.49*(j+1)/n;
     for(const [p,m,x,y] of [[A,u,lo,0],[B,w,hi,0],[C,w,hi,1],[C,w,hi,1],[D,u,lo,1],[A,u,lo,0]])
       vert(p,m,bark,k*3.5,x,y);
   }
 }
 function spray(p,r){
   const c=new T.Color().setHSL(s.hue+(rand()-.5)*.045,dry?.55:.59,.063+rand()*.058);
   const d=wide?.5:.92;
   const rot=rand()*6.28;
   const layers=lod===2?3:lod===1?4:8;
   for(let j=0;j<layers;j++){
     const angle=rot+j*2.4;
     const side=radial(angle,r*1.22);
     const offset=radial(angle+Math.PI*.5,r*(rand()-.5)*.6,r*(rand()-.5)*d*.6);
     const rise=radial(angle+Math.PI*.5,r*Math.cos(j*1.28),d*r*(.24+Math.abs(Math.sin(j*1.28))));
     const face=side.clone().cross(rise).normalize();
     if(face.y<0)face.negate();
     for(const [x,y] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]]){
       const q=plus(p,offset).addScaledVector(side,x).addScaledVector(rise,y);
       const n=face.clone().lerp(up,.58).normalize();
       vert(q,n,c,(1.46+y*.43)*(1+offset.y/r),.75+x*.248,.5+y*.498);
     }
   }
 }
 const girth=H*(dry?.019:.012), fork=wide?.39:.32;
 const root=v(0,-H*.055,0), joint=v(H*.016,H*fork*.46,H*.012), trunk=v(-H*.013,H*fork,0);
 branch(root,joint,girth*1.6,girth,lod?5:10);branch(joint,trunk,girth,girth*.81,lod?5:10);
 if(!lod)for(let j=0;j<10;j++){
   const a=j*2.4, bend=radial(a,H*(mangrove?.105:.036),H*(mangrove?.15:.045));
   branch(v(0,H*(mangrove?.27:.085),0),bend,girth*.68,girth*.38);
   branch(bend,radial(a+.16,H*(mangrove?.18:.083),-H*.055),girth*.38,girth*.19);
 }
 const count=lod===2?6:11;
 for(let j=0;j<count;j++){
   const a=j*2.399, reach=Math.sqrt((j+.5)/count);
   const end=radial(a,reach*R*.76,H*(.84-reach*reach*(wide?.105:.29)+rand()*.055));
   const mid=plus(trunk,radial(a+.3,reach*R*.4,(end.y-trunk.y)*(.34+rand()*.25)));
   if(lod<2){branch(trunk,mid,girth*.66,girth*.39);branch(mid,end,girth*.42,girth*.17);}
   if(lod===2){spray(end,R*.51);continue;}
   for(let k=0;k<(lod?3:6);k++){
     const q=plus(end,radial(a+k*2.4,R*(.12+rand()*.12),H*(rand()-.48)*(wide?.086:.17)));
     if(!lod)branch(end,q,girth*.18,girth*.04,3);
     spray(q,R*(lod?.35:.16+rand()*.13));
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 for(const [key,data] of Object.entries({position:pos,normal:norm,color:col}))g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.91}));
 mesh.name=s.id+'_LOD'+lod;
 return mesh;
}
mkdirSync('public/models',{recursive:true});
for(const s of Object.values(SPECIES_SETS).flat().filter(s=>s.model)){
 const scene=new T.Scene();
 for(let i=0;i<3;i++)scene.add(tree(s,i));
 writeFileSync('public/models/'+s.id+'.glb',new Uint8Array(await new GLTFExporter().parseAsync(scene,{binary:true})));
}
