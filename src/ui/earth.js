import * as T from 'three';
import {geoOrthographic,geoPath,geoContains,geoDistance} from 'd3-geo';
import {atlasData,models,profile} from '../config/atlas.js';
import './earth.css';
import {reliefView} from './relief.js';

const campaigns={NGA:[['delta','Bonny'],['rainforest','Oban Hills']],NER:[['sahel','Tahoua']],RUS:[['sochi','Sochi'],['elbrus','Elbrus'],['kuban','Kuban'],['kalmykia','Kalmykia'],['meshchera','Meshchera'],['taiga','Taiga'],['kola','Kola'],['kolyma','Kolyma']]};
const coord=(v,a,b)=>Math.abs(v).toFixed(2)+'°'+(v<0?b:a);
const wrap=x=>(x%360+540)%360-180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmt=v=>Math.round(v).toLocaleString('en');

export async function openEarth(initial='NGA-0'){
 if(document.getElementById('earth'))return;
 const root=document.createElement('dialog');root.id='earth';document.body.append(root);
 root.innerHTML=`<header><button id="exitEarth">← Campaigns</button><b>Catchment <span>/</span> Earth</b><button id="pinEarth">Pin a location ↗</button></header>
 <main><div id="globe"><canvas id="planet"></canvas>
 <canvas id="edges" tabindex="0" aria-label="Earth. Drag or use arrow keys to rotate. Use plus and minus to zoom, or choose a country by name."></canvas>
 <div id="globeTools"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button><button aria-label="Recenter selected plot">◎</button></div>
 <div id="earthHelp">Drag to rotate · Select a country</div></div>
 <aside><label for="nation" id="atlasLabel">Loading landscapes…</label>
 <select id="nation" disabled></select><section id="plotInfo"></section></aside></main>`;
 root.showModal();
 const $=id=>root.querySelector('#'+id);
 let release=()=>{};
 root.onclose=()=>{release();root.remove();if(location.search.includes('earth='))history.replaceState(null,'','./');};
 $('exitEarth').onclick=()=>root.close();
 if(import.meta.env?.MODE==='static')$('pinEarth').style.display='none';
 $('pinEarth').onclick=async()=>{root.close();(await import('./worldMap.js')).openWorldMap();};
 let countries,borders;
 try{[countries,borders]=await Promise.all([atlasData(),atlasData('borders')]);}
 catch{ $('atlasLabel').textContent='World data unavailable. Keep the public folder with the launcher.';return; }
 if(!root.open)return;
 countries.sort((a,b)=>a.name.localeCompare(b.name,'en'));
 const drop=$('nation'),stage=$('globe'),canvas=$('edges'),g=canvas.getContext('2d');
 for(const c of countries)drop.add(new Option(c.name,c.id));
 drop.disabled=false;$('atlasLabel').textContent=countries.length+' countries and territories';
 const pr=geoOrthographic().clipAngle(90).precision(.5),path=geoPath(pr,g);
 let lng=0,lat=0,zoom=1,w,h,r,country,point,drag,raf=0,renderer,mat,map,quad;
 let terrain=null,angle=.6,tilt=.98,viewZoom=1;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2);camera.position.z=1;
 try{
 renderer=new T.WebGLRenderer({canvas:$('planet'),alpha:true});
 map=new T.TextureLoader().load('./atlas/earth.jpg',draw);
 map.wrapS=T.RepeatWrapping;
 mat=new T.ShaderMaterial({uniforms:{tex:{value:map},rot:{value:new T.Vector2()},size:{value:new T.Vector2()}},
 vertexShader:'varying vec2 v; void main(){v=uv*2.-1.;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`varying vec2 v;uniform vec2 rot,size;uniform sampler2D tex;
 void main(){
   vec2 p=v*size;float d=dot(p,p);if(d>1.)discard;
   float z=sqrt(max(0.,1.-d)),c=cos(rot.y),s=sin(rot.y);
   float lon=atan(p.x,z*c-p.y*s)+rot.x,lat=asin(clamp(p.y*c+z*s,-1.,1.));
   vec3 t=texture2D(tex,vec2(.5+lon/6.2831853,.5+lat/3.14159265)).rgb;
   float sun=clamp(.79+.24*z+.17*p.y-.19*p.x,.37,1.12);
   vec3 tone=mix(t*vec3(.94,1.,.97)*sun,vec3(.5,.85,1.),.47*pow(1.-z,3.));
   gl_FragColor=vec4(tone,1.);
 }`});
 quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);scene.add(quad);
 }catch{renderer=null;}
 function draw(){
  if(raf||!root.open)return;
  raf=requestAnimationFrame(()=>{
    raf=0;r=Math.min(w,h)*.44*zoom;
    if(terrain){
      g.clearRect(0,0,w,h);terrain.draw(renderer,w,h,angle,tilt,viewZoom);return;
    }
    pr.translate([w/2,h/2]).scale(r).rotate([-lng,-lat]);
    if(renderer){
      mat.uniforms.rot.value.set(lng*Math.PI/180,lat*Math.PI/180);
      mat.uniforms.size.value.set(w/2/r,h/2/r);renderer.render(scene,camera);
    }
    g.clearRect(0,0,w,h);
    const shape=(obj,fill,stroke,width)=>{g.beginPath();path(obj);if(fill){g.fillStyle=fill;g.fill();}g.strokeStyle=stroke;g.lineWidth=width;g.stroke();};
    shape({type:'Sphere'},renderer?null:'#174965','#b3ebff99',1.25);
    for(const c of countries)shape(borders[c.id],renderer?null:'#508277','#172c35a8',.7);
    shape(borders[country.id],'#ffce5260','#ffe592',2);
    const pos=[point.lon,point.lat];
    if(geoDistance(pos,[lng,lat])<Math.PI/2){
      const [x,y]=pr(pos);g.beginPath();g.arc(x,y,6,0,7);g.fillStyle='#bd421c';g.fill();g.strokeStyle='white';g.lineWidth=2;g.stroke();
    }
  });
 }
 const observer=new ResizeObserver(()=>{
   w=stage.clientWidth;h=stage.clientHeight;
   const ratio=Math.min(2,devicePixelRatio);
   canvas.width=w*ratio;canvas.height=h*ratio;g.setTransform(ratio,0,0,ratio,0,0);
   renderer?.setPixelRatio(ratio);renderer?.setSize(w,h,false);draw();
 });
 function center(){lng=point.lon;lat=point.lat;draw();}
 let large=document.querySelector('#extentMode')?.value!=='';
 function select(id,i=0){
   country=countries.find(c=>c.id===id)||countries.find(c=>c.id==='NGA');
   if(!country.points[i])i=0;
   terrain?.dispose();terrain=null;
   $('earthHelp').textContent='Drag to rotate · Select a country';
   point=country.points[i];drop.value=country.id;
   const {mean,annual,rain,relief,warm,model}=profile(point);
   const [label,q]=models[model],cold=warm<3;
   const extent=large?'&wide':'';
   const url='?country='+country.id+'&plot='+i+extent+(document.querySelector('#lightMode')?.checked?'&light':'');
   $('plotInfo').innerHTML=`<div class="geo-line">${country.region} · ${coord(point.lat,'N','S')} ${coord(point.lon,'E','W')}</div>
   ${country.points.length>1?'<select id="plotPick" aria-label="Study plot"></select>':''}
   <h2>${cold?'Frozen landscape':label+' exercise'}</h2>
   <p>${cold?'The warmest month stays below the plant growth threshold for this exercise. Compare its climate with another location.':q}</p>
   <div class="earthStats"><div><strong>${fmt(annual)}</strong>mm / year</div><div><strong>${mean.toFixed(1)}°</strong>Mean °C</div><div><strong>${point.h?fmt(relief)+' m':'—'}</strong>Relief</div></div>
   <div class="rainChart" aria-label="Monthly precipitation in millimetres">${rain.map((x,j)=>`<div title="${x} mm"><i style="height:${Math.max(1,48*x/Math.max(1,...rain))}px"></i>${'JFMAMJJASOND'[j]}</div>`).join('')}</div>
   <small>${point.r?'NASA POWER · 2001–2025':'Estimated climate'} · Monthly rain</small>
   <p class="sources">${point.h?'Relief preview · central 900 m':'Limited terrain detail'}. This plot represents one location. Plants and buildings are examples from the selected model.</p>
   <div class="earthActions">${point.h&&renderer?'<button id="viewLand">3D relief</button>':''}<button id="saveClimate">Climate CSV ↓</button></div>
   ${cold?'':`<select id="chooseSize" aria-label="Restoration area"><option value="wide">Landscape · 1,296 ha</option><option value="">Field · 81 ha</option></select><a class="earthGo"  href="${url}">Enter 3D landscape <span>→</span></a>`}
   ${campaigns[id]?`<div class="earthCampaigns"><small>Guided campaigns</small>${campaigns[id].map(([k,n])=>`<a href="?level=${k}${extent}">${n}</a>`).join('')}</div>`:''}`;
   if(!cold){
     $('chooseSize').value=large?'wide':'';
     $('chooseSize').onchange=e=>{large=!!e.target.value;select(id,i);};
   }
   $('saveClimate').onclick=()=>{
     const rows=['plot,lat,lon,month,rain_mm,temp_c,period,source'];
     rain.forEach((x,j)=>rows.push([country.id+'-'+i,point.lat,point.lon,j+1,x,point.t[j],'2001-2025','NASA POWER'].join(',')));
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv'}));
     a.download=country.id+'-'+i+'-climate.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
   };
   if($('viewLand'))$('viewLand').onclick=()=>{
     if(terrain){terrain.dispose();terrain=null;}
     else{terrain=reliefView(point);angle=.6;tilt=.98;viewZoom=1;}
     $('viewLand').textContent=terrain?'Back to globe':'3D relief';
     $('earthHelp').textContent=terrain?'900 m across · Heights ×'+terrain.gain.toFixed(1)+' · Drag to rotate':'Drag to rotate · Select a country';
     if(innerWidth<721)root.scrollTop=0;
     draw();
   };
   if($('plotPick')){
     country.points.forEach((p,j)=>$('plotPick').add(new Option(p.name,j)));
     $('plotPick').value=i;$('plotPick').onchange=e=>select(id,Number(e.target.value));
   }
   center();
 }
 drop.onchange=()=>select(drop.value);
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,lng,lat,angle,tilt];};
 canvas.onpointermove=e=>{
   if(!drag)return;
   if(terrain){angle=drag[4]-(e.clientX-drag[0])*.01;tilt=clamp(drag[5]-(e.clientY-drag[1])*.007,.05,1.48);draw();return;}
   lng=wrap(drag[2]-(e.clientX-drag[0])*67/r);
   lat=clamp(drag[3]+(e.clientY-drag[1])*67/r,-90,90);draw();
 };
 canvas.onpointercancel=()=>drag=null;
 canvas.onpointerup=e=>{
   const a=drag;drag=null;if(terrain||!a||Math.hypot(e.clientX-a[0],e.clientY-a[1])>5)return;
   const x=e.offsetX,y=e.offsetY;if(Math.hypot(x-w/2,y-h/2)>r)return;
   const pos=pr.invert([x,y]);
   const c=countries.find(c=>geoContains(borders[c.id],pos));
   if(c)select(c.id);else $('earthHelp').textContent='Choose land or use the country list';
 };
 const scale=k=>{if(terrain){viewZoom=clamp(viewZoom*k,.7,4);draw();return;}zoom=clamp(zoom*k,1,26);draw();};
 canvas.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.25:.8);};
 canvas.onkeydown=e=>{
   if(e.key==='+'||e.key==='=')scale(1.4);
   else if(e.key==='-')scale(1/1.4);
   else if(e.key.startsWith('Arrow')){
     if(terrain){
       angle+=((e.key==='ArrowRight')-(e.key==='ArrowLeft'))*.2;
       tilt=clamp(tilt+((e.key==='ArrowDown')-(e.key==='ArrowUp'))*.12,.05,1.48);
       e.preventDefault();draw();return;
     }
     lng=wrap(lng+((e.key==='ArrowRight')-(e.key==='ArrowLeft'))*12/zoom);
     lat=clamp(lat+((e.key==='ArrowUp')-(e.key==='ArrowDown'))*12/zoom,-90,90);draw();
   }else return;e.preventDefault();
 };
 const btns=$('globeTools').children;
 btns[0].onclick=()=>scale(1.55);btns[1].onclick=()=>scale(1/1.55);
 btns[2].onclick=()=>{angle=.6;tilt=.98;viewZoom=1;zoom=1;center();};
 const [code,index]=initial.split('-');
 select(code,Number(index)||0);observer.observe(stage);
 release=()=>{terrain?.dispose();observer.disconnect();cancelAnimationFrame(raf);quad?.geometry.dispose();mat?.dispose();map?.dispose();renderer?.dispose();};
}
