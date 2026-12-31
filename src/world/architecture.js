import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

let palette;
function materials(){
 if(palette)return palette;
 const finish=(name,color,u,v,metalness=0)=>{
   const map=new T.TextureLoader().load('./field/'+name+'_diff.jpg');
   map.colorSpace=T.SRGBColorSpace;
   map.wrapS=map.wrapT=T.RepeatWrapping;
   map.repeat.set(u,v);map.anisotropy=4;
   return new T.MeshStandardMaterial({map,color,metalness,roughness:metalness?.54:.92,
     bumpMap:map,bumpScale:.025,side:T.DoubleSide});
 };
 const plain=color=>new T.MeshStandardMaterial({color,roughness:.78});
 palette={
  lime:finish('dry_mud_field_001',0xffe8c1,2,1),
  clay:finish('red_sand',0xf4c495,5,1),
  stone:finish('rock_ground',0x98836a,4,1),
  wood:finish('fever_tree_bark',0xb38a5e,1,2),
  reed:finish('fever_tree_bark',0xf8c77f,10,1),
  roof:finish('dry_mud_field_001',0x879999,2,2,.32),
  oxide:finish('dry_mud_field_001',0xb65e3a,2,2,.24),
  frame:plain(0x433020),teal:plain(0x315854),trim:plain(0xb7a27a),
  shade:plain(0x140f0a),iron:plain(0x4f5049)
 };
 return palette;
}

// Combine the fixed components by finish to keep draw calls independent of board count.
export function shelter(parent,x,y,z,{lift=0,angle=0,round=false,rust=false}={}){
 const group=new T.Group(),parts=new Map(),m=materials();
 group.position.set(x,y,z);group.rotation.y=angle;parent.add(group);
 function add(k,geo,x,y,z,rx=0,ry=0,rz=0){
   geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y+lift,z);
   if(!parts.has(k))parts.set(k,[]);
   parts.get(k).push(geo);
 }
 const box=(k,w,h,d,...p)=>add(k,new T.BoxGeometry(w,h,d),...p);
 const cyl=(k,a,b,h,...p)=>add(k,new T.CylinderGeometry(a,b,h,40),...p);
 if(round){
   cyl('clay',2.38,2.59,2.7,0,1,0);
   cyl('stone',2.56,2.59,.52,0,-.06,0);
   for(let i=0;i<8;i++){
     const rad=2.99-i*.36;
     cyl('reed',rad-.43,rad,.32,0,2.46+i*.204,0,0,i*.35);
   }
   cyl('wood',.035,.105,.54,0,4.04,0);
   for(let j=0;j<24;j++){
     const a=Math.PI*j/12;
     box('wood',.095,.12,.48,Math.sin(a)*2.52,2.25,Math.cos(a)*2.52,0,a);
   }
 }else{
   if(lift){
     for(const ax of [-3,0,3])for(const az of [-2.1,2.1,3.84]){
       cyl('wood',.115,.16,lift+2,ax,-lift/2-1,az);
       if(az===3.84&&ax!==0)box('wood',.105,lift*1.08,.11,ax,-lift*.47,2.95,-Math.atan(1.8/lift));
     }
     for(let i=0;i<26;i++)box('wood',7,.16,.254,0,-.09,-2.46+i*.26);
     for(let i=0;i<12;i++)box('wood',6.6,.227,4.68,0,.118+.231*i,0);
     for(const ax of [-.52,.52])box('wood',.092,lift*1.26,.09,ax,-lift*.46,4.48,-.32);
     for(let j=0;j<lift/.29;j++)box('wood',1.21,.08,.16,0,-j*.29,4.05+j*.096);
   }else{
     box('stone',7.05,1.3,6.6,0,-.63,.76);
     box('lime',6.6,2.8,4.68,0,1.4,0);
     box('stone',6.69,.32,4.74,0,.16,0);
     for(let i=0;i<2;i++)box('stone',2.1,.18,.54,0,-.09-i*.16,4.23+i*.39);
   }
   for(const sign of [-1,1]){
     for(const sx of [-3.24,3.24])box('frame',.16,2.89,.16,sx,1.42,sign*2.31);
     box('frame',7.28,.18,.19,0,2.8,sign*2.4);
     for(let j=0;j<13;j++){
       const d=4.71*(1-j/13);
       box('wood',.13,.11,d,3.2*sign,2.83+j*.096,0);
     }
     const pitch=sign*.475;
     box(rust?'oxide':'roof',7.74,.096,3.26,0,3.375,sign*1.44,pitch);
     for(let i=-24;i<=24;i++)box('iron',.027,.047,3.26,i*.158,3.435,sign*1.47,pitch);
     box('frame',7.78,.148,.098,0,2.6,sign*2.86);
     const wx=sign*1.99;
     box('shade',1.24,1.22,.08,wx,1.53,2.37);
     box('trim',1.46,.11,.21,wx,.915,2.45);
     for(let i=-1;i<=1;i++)box('frame',.055,1.26,.08,wx+.61*i,1.53,2.435);
     for(let j=0;j<7;j++)box('teal',1.18,.082,.128,wx,1.04+j*.17,2.46,.31);
     for(const ax of [-1,1])box('wood',.125,2.57,.125,ax*1.05*sign+sign*2.13,1.27,3.84);
     box('wood',2.05,.1,.1,sign*2.12,.86,3.84);
   }
   box('iron',7.84,.16,.19,0,4.13,0);
   box('frame',7.36,.16,.17,0,2.3,3.84);
   box(rust?'oxide':'roof',7.55,.077,1.91,0,2.46,3.45,.19);
   for(let i=-20;i<=20;i++)box('iron',.025,.053,1.9,i*.184,2.51,3.46,.19);
 }
 const front=round?2.59:2.405;
 box('shade',1.18,2.2,.1,0,1.1,front);
 for(let i=0;i<7;i++)box('teal',.14,2.09,.067,i*.147-.44,1.05,front+.082);
 for(const h of [.27,1.83])box('frame',1.03,.095,.05,0,h,front+.125);
 box('trim',.09,.17,.079,.38,1.02,front+.14);
 for(const [k,geos] of parts){
   const mesh=new T.Mesh(mergeGeometries(geos),m[k]);
   mesh.castShadow=mesh.receiveShadow=true;
   group.add(mesh);
   for(const geo of geos)geo.dispose();
 }
 return group;
}
