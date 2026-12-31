import * as T from 'three';
import {joint,finish,sphere,panel,tube,fieldworker} from './ranger.js';

// Forms stand for a sample of a herd. Positions come from the grazing model.
function animal(kind){
 const cattle=kind==='cattle', goat=kind==='goat',oryx=kind==='oryx';
 const tan=cattle?0x945332:goat?0xb6a487:oryx?0xb3aba0:0xb77b42;
 const pale=0xe0d4b8,black=0x302721,root=new T.Group();
 const f=cattle?1.28:goat?.72:oryx?1.15:.87;
 root.scale.setScalar(f);
 const body=joint(root,0,.77);
 sphere(body,tan,0,.025,0,.206,cattle?.29:.222,.505);
 sphere(body,pale,0,-.045,0,.185,cattle?.236:.194,.435);
 sphere(body,tan,0,.013,.329,.195,.235,.214);
 if(cattle)sphere(body,tan,0,.218,-.306,.196,.17,.205);
 for(const s of [-1,1]){
  if(!cattle&&!goat)tube(body,black,.022,[.15*s,-.08,-.32],[.184*s,-.092,0],[.148*s,-.092,.33]);
  for(const a of [-1,1]){
   const back=a===1,x=.118*s,z=.325*a;
   sphere(body,tan,x,-.058,z,.091,.219,.135,back?-.35:.12);
   const leg=joint(body,x,-.205,z);
   const knee=back?.076:-.019;
   tube(leg,tan,cattle?.045:.031,[0,.03,0],[0,-.207,knee],[0,-.30,knee*.72]);
   tube(leg,pale,cattle?.032:.023,[0,-.277,knee*.85],[0,-.449,.018],[0,-.51,0]);
   sphere(leg,black,0,-.521,-.014,.036,.04,.059);
  }
 }
 const neck=joint(body,0,.088,-.36);neck.name="neck";
 sphere(neck,tan,0,.127,-.105,cattle?.143:.09,.272,cattle?.157:.115,-.63);
 const head=joint(neck,0,.313,-.238);
 sphere(head,tan,0,0,-.04,.098,.121,.153,-.32);
 sphere(head,pale,0,-.067,-.153,.073,.077,.112,-.46);
 sphere(head,black,0,-.091,-.226,.068,.048,.054);
 for(const s of [-1,1]){
   sphere(head,tan,s*.122,.076,.021,.041,.098,.03,.2,0,-s*.95);
   sphere(head,black,s*.082,.009,-.106,.017,.019,.015);
   const length=oryx?.76:cattle?.19:goat?.22:.34;
   const p=new T.CatmullRomCurve3([new T.Vector3(s*.054,.08,-.012),new T.Vector3(s*(cattle?.19:.08),.08+length*.52,length*.21),new T.Vector3(s*(cattle?.24:.116),.08+length,length*.39)]);
   for(let j=0;j<9;j++){
    const a=p.getPoint(j/9),b=p.getPoint((j+1)/9),v=b.clone().sub(a);
    const geo=new T.CylinderGeometry(.003+.0026*(8-j),.003+.0026*(9-j),v.length()*1.12,9);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    panel(head,cattle?pale:black,geo,...a.lerp(b,.5).toArray());
   }
 }
 tube(body,black,.014,[0,.118,.486],[0,.03,.543],[0,cattle?-.32:-.11,.58]);
 finish(root);return root;
}

function swallow(){
 const o=new T.Group();
 sphere(o,0x223447,0,0,0,.031,.03,.103);
 sphere(o,0xf3e2c4,0,-.013,-.016,.029,.023,.077);
 sphere(o,0x262826,0,.013,-.077,.029,.029,.041);
 for(const s of [-1,1]){
   const wing=joint(o,.017*s,.003,0);
   const fan=[0,0,-.046,.103*s,.018,-.053,.222*s,-.014,.048,.104*s,-.003,.025,0,0,.05];
   const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(fan,3));geom.setIndex([0,1,3,1,2,3,0,3,4]);geom.computeVertexNormals();panel(wing,0x1e2c3c,geom);
   sphere(o,0x212f3c,.019*s,0,.107,.011,.006,.068,0,s*.24);
 }
 finish(o);return o;
}

export function livingScene(scene,F,eco,rig,station){
 const ranger=fieldworker(scene,eco.cold);
 const models=new Map(),groups=new Map();
 const birds=Array.from({length:9},()=>{const o=swallow();scene.add(o);return o;});
 let t=0,next=0,flock=null;
 function refresh(){
   const herds=[...eco.grazing.wildlife,...eco.grazing.herds];
   for(const [h,g] of groups)if(!herds.includes(h)){scene.remove(g);groups.delete(h);}
   for(const h of herds){
     let g=groups.get(h);
     if(!g){
       if(!models.has(h.kindId))models.set(h.kindId,animal(h.kindId));
       g=joint(scene,h.x,0,h.z);groups.set(h,g);
       for(let i=0;i<Math.min(6,Math.ceil(h.head));i++){
         const o=models.get(h.kindId).clone();o.position.set((i%3-1)*2.45,0,Math.floor(i/3)*3+Math.sin(i));o.rotation.y=i*2.39;
         o.scale.multiplyScalar(i===3?.73:1+.06*Math.sin(i));g.add(o);
       }
     }
     g.position.set(h.x,0,h.z);
     g.children.forEach((o,i)=>{
       const x=h.x+o.position.x,z=h.z+o.position.z;
       o.position.y=F.groundY(x,z);
       o.visible=i<Math.round(h.head)&&F.sample(F.water,x,z)<.28&&Math.max(Math.abs(x),Math.abs(z))<F.SIZE/2;
     });
   }
   // Insect-eating birds hunt above vegetated or damp patches near the observer.
   const p=rig.walking?rig.player:rig.orbit.target;
   if(!flock||Math.hypot(flock.x-p.x,flock.z-p.z)>85||t>next){
     let score=-1;
     for(let i=0;i<36;i++){
       const x=p.x+Math.cos(i*2.4)*(5+i*.87),z=p.z+Math.sin(i*2.4)*(5+i*.87);
       if(Math.max(Math.abs(x),Math.abs(z))>F.SIZE*.48)continue;
       const v=F.sample(eco.plants.total,x,z)+.4*F.sample(F.moist,x,z)+.24*F.sample(F.shade,x,z);
       if(v>score){flock={x,z,score:v};score=v;}
     }
     next=t+15;
   }
 }
 refresh();
 return {refresh,update(dt){
   t+=dt;
   const o=ranger.root;
   if(rig.walking){
     o.visible=!rig.firstPerson;o.position.copy(rig.player);o.rotation.y=rig.look.yaw;
     if(rig.move.b)o.rotation.y+=Math.PI;
     if(rig.move.l!==rig.move.r&&!rig.move.f&&!rig.move.b)o.rotation.y+=rig.move.l?Math.PI/2:-Math.PI/2;
   }else{
     o.visible=true;
     const x=station.x+1.8,z=station.z+5.8;
     o.position.set(x,F.groundY(x,z),z);o.rotation.y=-2.52;
   }
   ranger.pose(dt,t,rig.walking?rig.speed:0);
   for(const g of groups.values()){
     g.visible=Math.hypot(g.position.x-rig.camera.position.x,g.position.z-rig.camera.position.z)<370;
     if(g.visible)g.children.forEach((a,i)=>{a.getObjectByName("neck").rotation.x=-.32-.42*Math.sin(.81*t+2*i);});
   }
   birds.forEach((b,i)=>{
     b.visible=!!flock&&(!eco.cold||eco.airT>6)&&i<Math.floor(flock.score*11);
     if(!b.visible)return;
     const a=t*(.48+i*.019)+i*2.4,r=8+1.6*i;
     const x=flock.x+Math.sin(a)*r,z=flock.z+Math.cos(a)*r;
     b.position.set(x,F.groundY(x,z)+4+.64*i+1.4*Math.sin(a*2),z);
     b.rotation.set(.12*Math.sin(a*2),a-Math.PI/2,-.27,'YXZ');
     const beat=Math.cos(t*2.17+i)>.08?Math.sin(35*t+i)*.74:.17;
     b.children[0].rotation.z=-beat;b.children[1].rotation.z=beat;
   });
 }};
}
