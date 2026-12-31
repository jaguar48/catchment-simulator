import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Static panels share one vertex-coloured draw per joint.
const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide});
const bark=0x402922,dark=0x222829,sole=0x181a17,boot=0x503d30,canvas=0x626342,field=0xb27338,edge=0x393b29;
export function joint(parent,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o;
}
export function panel(o,c,geo,x=0,y=0,z=0,rx=0,ry=0,rz=0){
 const a=geo.index?geo.toNonIndexed():geo;
 a.deleteAttribute('uv');a.rotateX(rx);a.rotateY(ry);a.rotateZ(rz);a.translate(x,y,z);
 const rgb=new T.Color(c),v=new Float32Array(a.attributes.position.count*3);
 for(let i=0;i<v.length;i+=3)rgb.toArray(v,i);
 a.setAttribute('color',new T.BufferAttribute(v,3));
 (o.userData.parts??=[]).push(a);
}
export function sphere(o,c,x,y,z,a,b,d,...angles){
 panel(o,c,new T.SphereGeometry(1,16,12).scale(a,b,d),x,y,z,...angles);
}
function box(o,c,x,y,z,a,b,d,r=.008,...angles){
 panel(o,c,new RoundedBoxGeometry(a,b,d,2,r),x,y,z,...angles);
}
export function tube(o,c,r,...points){
 panel(o,c,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),14,r,6,false));
}
function shape(o,c,rows){
 const pts=[],indices=[],n=20;
 rows.forEach(([y,a,b,z=0],j)=>{
   for(let i=0;i<n;i++){
     const t=2*Math.PI*i/n,k=j*n+i,l=j*n+(i+1)%n;
     pts.push(a*Math.sin(t),y,z+b*Math.cos(t));
     if(j)indices.push(k-n,l-n,l,k-n,l,k);
   }
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(indices);g.computeVertexNormals();panel(o,c,g);
}
export function finish(root){
 for(const o of [root,...root.children]){
   if(!o.isGroup)continue;
   if(o!==root)finish(o);
   const parts=o.userData.parts;
   if(!parts)continue;
   const mesh=new T.Mesh(mergeGeometries(parts),cloth);
   mesh.castShadow=mesh.receiveShadow=true;o.add(mesh);
   delete o.userData.parts;
 }
}
export function fieldworker(scene,cold){
 const root=joint(scene),body=joint(root,0,.938),head=joint(body,0,.64);
 const coat=cold?0xb85326:0x927849;
 shape(body,coat,[[-.04,.158,.114],[.08,.173,.122],[.17,.149,.107],[.32,.176,.122],[.465,.202,.131],[.508,.214,.116],[.558,.158,.10],[.598,.078,.067]]);
 sphere(body,canvas,0,.01,0,.173,.126,.115);
 shape(body,dark,[[.064,.174,.126],[.112,.17,.123]]);
 shape(body,edge,[[.54,.112,.096],[.61,.099,.09]]);
 sphere(head,bark,0,.049,0,.069,.129,.065);
 sphere(head,bark,0,.115,-.01,.092,.121,.099);
 sphere(head,0x231e1b,0,.152,.017,.097,.106,.101);
 sphere(head,bark,0,.10,-.109,.017,.027,.018);
 // Wide brim, sweatband and crown
 sphere(head,0x80613e,0,.178,-.012,.182,.014,.202,.035);
 shape(head,0xad915e,[[.17,.115,.125],[.193,.113,.12],[.261,.097,.102],[.273,.088,.097],[.268,.001,.001]]);
 shape(head,0x463927,[[.184,.115,.126],[.21,.112,.119]]);
 box(body,edge,0,.319,.175,.326,.48,.21,.065);
 box(body,0x555537,0,.347,.213,.308,.405,.174,.047);
 box(body,0x393b2e,0,.289,.309,.239,.247,.04,.02);
 box(body,0x9a5028,0,.316,.331,.218,.185,.038,.017);
 box(body,0xc6af74,0,.382,.354,.106,.021,.004);
 box(body,0x666846,0,.522,.227,.333,.109,.193,.04);
 tube(body,dark,.012,[-.05,.54,.208],[0,.615,.208],[.05,.54,.208]);
 const limbs=[];
 for(const s of [-1,1]){
   sphere(head,bark,s*.09,.108,0,.016,.031,.018);
   sphere(head,0x191e1b,s*.046,.132,-.093,.042,.024,.014);
   tube(body,edge,.026,[.138*s,.41,.178],[.147*s,.56,.056],[.132*s,.535,-.086],[.121*s,.31,-.123],[.171*s,.20,.043]);
   box(body,dark,.093*s,.31,.352,.022,.39,.015);
   box(body,0x111817,.093*s,.299,.366,.034,.046,.016);
   box(body,canvas,.184*s,.197,.19,.096,.157,.12,.025);
   sphere(body,0x65777b,.183*s,.286,.19,.044,.084,.047);
   box(body,dark,.183*s,.346,.19,.039,.03,.04);
   const thigh=joint(body,.09*s,0),shin=joint(thigh,0,-.422);
   shape(thigh,canvas,[[.076,.067,.078],[-.049,.096,.109],[-.2,.083,.086],[-.327,.069,.076],[-.382,.074,.072,-.013],[-.449,.063,.065]]);
   box(thigh,0x51543b,.079*s,-.215,.004,.042,.144,.134,.021);
   box(thigh,0x787652,.101*s,-.176,.004,.017,.052,.139);
   sphere(shin,canvas,0,0,-.008,.067,.078,.07);
   shape(shin,canvas,[[0,.063,.064],[-.117,.07,.075,.018],[-.239,.058,.063,.011],[-.317,.065,.059],[-.346,.052,.056]]);
   box(shin,boot,0,-.373,0,.118,.153,.139,.031);
   box(shin,boot,0,-.436,-.05,.126,.099,.245,.041);
   box(shin,sole,0,-.483,-.05,.13,.039,.25,.018);
   const arm=joint(body,s*.194,.486,0),elbow=joint(arm,.026*s,-.302,0);
   sphere(arm,coat,s*.011,-.118,0,.077,.19,.083);
   sphere(arm,coat,.023*s,-.262,0,.066,.092,.066);
   box(arm,field,.077*s,-.108,0,.019,.09,.096);
   sphere(elbow,coat,0,-.07,0,.061,.131,.066);
   sphere(elbow,cold?coat:bark,0,-.193,0,.044,.11,.047);
   sphere(elbow,dark,0,-.303,-.015,.039,.089,.051);
   sphere(elbow,dark,-s*.029,-.286,-.051,.02,.048,.018);
   limbs.push({s,thigh,shin,arm,elbow});
 }
 finish(root);
 let phase=0,swing=0;
 return {root,pose(dt,time,speed){
   phase+=dt*Math.min(15,speed*4.25);swing+=(Math.min(1,speed/1.4)-swing)*Math.min(1,dt*11);
   body.position.y=.931+.004*Math.sin(time*2.2)+swing*.032*Math.abs(Math.cos(phase));
   body.rotation.y=.092*swing*Math.sin(phase);body.rotation.x=-.055-.08*swing;
   head.rotation.y=.12*Math.sin(time*.78)-body.rotation.y;
   for(const {s,thigh,shin,arm,elbow} of limbs){
     const stride=s*Math.sin(phase)*swing;
     thigh.rotation.x=.06+.5*stride;shin.rotation.x=-.08-.69*swing*Math.max(0,s*Math.cos(phase));
     arm.rotation.x=-.14-.4*stride;elbow.rotation.x=.34+.23*swing;
   }
 }};
}
