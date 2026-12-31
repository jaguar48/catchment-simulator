import {mountLife} from './life.js';
import * as T from 'three';
import {readPlot,comparePlots,studyCSV} from '../game/investigation.js';
import {OVERLAYS} from './analysis.js';

export function mountInvestigation({rig,scene,fields:F,eco,state,perim,terrain,analysis,props,hud}){
 const el=id=>document.getElementById(id);
 const bar=document.createElement('nav');
 bar.id='fieldbar';
 bar.setAttribute('aria-label','Explore the site');
 bar.innerHTML=`<button id="fitSite" title="Show the whole site (O)">Whole site</button>
   <button id="visitBase">Station</button>
   <button id="fieldWalk">Walk</button><button hidden id="eyes">First person</button>
   <select aria-label="Landscape layer" id="fieldLayer">${OVERLAYS.map(o=>`<option value="${o.id}">${o.name}</option>`).join('')}</select>
   <button id="studyBtn">Plots</button><button id="lifeBtn">Biodiversity</button>
   <button id="fieldHUD">Focus</button>`;
 const card=document.createElement('section');
 card.id='studyCard';card.className='hud-card';card.hidden=true;
 card.innerHTML=`<header><strong>Compare two plots</strong><button id="studyClose" aria-label="Close study">×</button></header>
 <div id="studyText" aria-live="polite"></div><div id="studyTable"></div>
 <div id="choices"><p>Which plot will have more herb and shrub cover at year end? A gap under 0.05 percentage points counts as a tie.</p>
 <button data-pick="A">Plot A</button><button data-pick="B">Plot B</button><button data-pick="Tie">Tie</button></div>
 <footer><button id="studyReset">Reset</button><button id="studyCSV">Save CSV</button></footer>`;
 const pad=document.createElement('div');pad.id='walkPad';
 for(const [key,label,symbol] of [['l','Left','←'],['f','Forward','↑'],['b','Back','↓'],['r','Right','→']]){
   const b=document.createElement('button');b.textContent=symbol;b.setAttribute('aria-label',label);
   b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);rig.move[key]=true;};
   b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>rig.move[key]=false;
   pad.append(b);
 }
 document.body.append(bar,card,pad);
 const blank=()=>({id:F.biome.runId||F.biome.atlasId||F.biome.id,points:[],rows:[],scenario:F.biome.scenario||'local',
   surface:F.biome.atlasId&&F.biome.surveyedSurface?'Terrarium':F.biome.surveyedSurface?'GLO-30':F.gen._source==='dem'?'pin':'generated'});
 let study=blank();
 const pins=[];
 const boundary=new T.LineLoop(new T.BufferGeometry(),new T.LineDashedMaterial({color:0xfff9d6,dashSize:F.SIZE/70,gapSize:F.SIZE/180,transparent:true,opacity:.88,depthTest:false,depthWrite:false}));
 boundary.renderOrder=90;boundary.frustumCulled=false;
 scene.add(boundary);
 function markEdges(){
   const points=[];
   for(let edge=0;edge<4;edge++)for(let j=0;j<96;j++){
     const h=F.SIZE*.499,v=(j/48-1)*h;
     const [x,z]=[[v,-h],[h,v],[-v,h],[-h,-v]][edge];
     points.push(new T.Vector3(x,F.groundY(x,z)+.4,z));
   }
   boundary.geometry.setFromPoints(points);
   boundary.computeLineDistances();
 }
 markEdges();
 function pin(p,label){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
   const g=canvas.getContext('2d');
   g.fillStyle=label==='A'?'#005f52':'#a74a18';
   g.strokeStyle='white';g.lineWidth=5;g.beginPath();g.arc(48,48,43,0,Math.PI*2);g.fill();g.stroke();
   g.fillStyle='white';g.font='bold 52px sans-serif';g.textAlign='center';g.fillText(label,48,66);
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   const sprite=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,sizeAttenuation:false,fog:false}));
   sprite.center.set(.5,0);sprite.position.set(p.x,F.groundY(p.x,p.z)+.3,p.z);
   sprite.scale.setScalar(.051);sprite.renderOrder=100;scene.add(sprite);pins.push(sprite);
 }
 const pair=()=>study.points.map(p=>readPlot(F,eco.plants,p));
 function show(){
   const data=pair(),done=data.length===2,first=study.rows[0],last=study.rows[1]||first;
   el('choices').hidden=!done||!!study.prediction;
   el('studyCSV').disabled=!done;
   el('studyText').textContent=!data.length?'Tap the ground to mark plot A. Try a stream bank or a slope.':
     !done?'Tap a different patch for plot B. Look for a contrast in soil water.':
     !study.prediction?'These are simulated cells, each '+F.CELL.toFixed(1)+' m across. Soil water is a share of root-zone capacity.':
     last.phase==='end'?`Year ${last.year} · You predicted ${study.prediction}. Result: ${comparePlots(last.pair)}. Compare the changes with the rainfall report. What else could explain them?`:
     `Prediction saved for year ${first.year+1}. Close this panel to work on the land, then open Compare plots after the report.`;
   const rows=[['Ground cover (%)','cover'],['Soil water (%)','moisture'],['Sealed soil (%)','crust'],['Soil depth (cm)','soil'],['Surface water (mm)','water']];
   const table=(a,k,j)=>a? a[j][k].toFixed(1):'–';
   el('studyTable').innerHTML=data.length?`<table><thead><tr><th>Live model</th><th>A</th><th>B</th></tr></thead><tbody>${rows.map(([name,k])=>`<tr><th>${name}</th><td>${table(data,k,0)}</td><td>${data[1]?table(data,k,1):'–'}</td></tr>`).join('')}
    ${done?`<tr><th>Initial cover (%)</th><td>${table(first.pair,'cover',0)}</td><td>${table(first.pair,'cover',1)}</td></tr>`:''}</tbody></table>`:'';
 }
 function pick(point){
   if(study.points.length>=2)return;
   const p=readPlot(F,eco.plants,point);
   if(study.points[0]?.i===p.i){el('studyText').textContent='That is the same model cell. Choose a different patch.';return;}
   study.points.push(p);pin(p,study.points.length===1?'A':'B');
   if(study.points.length===2)study.rows.push({phase:'start',year:state.year,pair:pair()});
   show();
 }
 function close(){
   card.hidden=true;perim.inspect=null;document.body.classList.remove('studying');
   pins.forEach(p=>p.visible=false);
 }
 function reset(){
   for(const p of pins){scene.remove(p);p.material.map.dispose();p.material.dispose();}
   pins.length=0;study=blank();show();
 }
 function focus(on){
   perim.viewOnly=on;
   document.body.classList.toggle('fieldFocus',on);
   el('fieldHUD').textContent=on?'Controls':'Focus';
 }
 mountLife(eco,rig,state,()=>{close();focus(true);});
 function overhead(){
   close();rig.overview();markEdges();focus(true);
 }
 el('fitSite').onclick=overhead;
 el('visitBase').onclick=()=>{
   close();if(rig.walking)rig.exitWalk();
   const {x,y,z}=props.station.position;
   rig.flyTo([x+9,5,z+14],[x,0,z],850);
   rig.fly.to.y=Math.max(y+3.6,F.groundY(x+9,z+14)+2);
   rig.fly.toT.y=y+(F.biome.id==='delta'?3.3:1.75);
   if(F.biome.id==='delta')rig.fly.to.y+=1.8;
   focus(true);
 };
 el('eyes').onclick=()=>{
    rig.firstPerson=!rig.firstPerson;el('eyes').textContent=rig.firstPerson?'Third person':'First person';
 };
 el('fieldWalk').onclick=()=>{
   close();
   if(rig.walking)rig.exitWalk();else{rig.enterWalk();focus(true);}
 };
 el('fieldHUD').onclick=()=>{close();focus(!document.body.classList.contains('fieldFocus'));};
 el('fieldLayer').onchange=e=>{
    const o=analysis.cycleOverlay(Number(e.target.value)-analysis.overlay);
    terrain.setOverlay(o.id);if(o.id)terrain.updateData(eco);
 };
 el('studyBtn').onclick=()=>{
   if(!card.hidden){close();return;}
   if(rig.walking)rig.exitWalk();
   card.hidden=false;perim.inspect=pick;document.body.classList.add('studying');
   pins.forEach(p=>p.visible=true);show();
 };
 el('studyReset').onclick=reset;el('studyClose').onclick=close;
 for(const b of card.querySelectorAll('[data-pick]'))b.onclick=()=>{
   study.prediction=b.dataset.pick;
   study.rows=[{phase:'start',year:state.year,pair:pair()}];show();
 };
 el('studyCSV').onclick=()=>{
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([studyCSV(study)],{type:'text/csv'}));
   a.download='Catchment-'+study.id+'-plots.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
 return {
   close,reset,overhead,plan(){close();focus(false);},
   exit(){if(!card.hidden){close();return true;}if(document.body.classList.contains('fieldFocus')){focus(false);return true;}return false;},
   year(){
     if(study.prediction)study.rows.push({phase:'end',year:state.year,pair:pair()});
     if(!card.hidden)show();
   },
   update(range,slow){
     boundary.visible=state.running&&!rig.walking&&range>F.SIZE*.52&&!document.body.classList.contains('cinema');
     pins.forEach(p=>p.visible=!card.hidden&&!document.body.classList.contains("cinema"));
     if(slow){
       el('eyes').hidden=!rig.walking;
       el('fieldWalk').textContent=rig.walking?'Exit walk':'Walk';
       el('fieldLayer').value=String(analysis.overlay);
       if(!card.hidden)show();
     }
   }
 };
}
