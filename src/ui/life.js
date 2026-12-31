export function mountLife(eco,rig,state,openMap){
 const F=eco.F;
 const dialog=document.createElement('dialog');
 dialog.id='life';document.body.appendChild(dialog);
 const btn=document.getElementById('lifeBtn');
 let held=false;
 dialog.onclose=()=>{if(!held&&state.phase==='season')state.held=false;};
 function fly(x,z,d=10){
   dialog.close();openMap();
   if(rig.walking)rig.exitWalk();
   rig.flyTo([x+d*.55,d*.55,z+d],[x,0,z],850);
   rig.fly.toT.y+=1;
   const {to,toT}=rig.fly;
   to.y=Math.max(F.groundY(to.x,to.z)+2,toT.y+d*.48);
 }
 function show(){
   const s=eco.stats,{ground,trees,rich,pool,effective}=s.diversity;
   const h=eco.grazing;
   const herds=[...h.wildlife,...h.herds];
   const a=[...ground,...trees];
   dialog.innerHTML=`<header><div><small>FIELD RECORD · YEAR ${state.year+1}</small><h2>Life on the land</h2></div><button id="closeLife" aria-label="Close">×</button></header>
   <p>${(F.SIZE**2/10000).toLocaleString('en')} ha · Simulation cells about ${F.CELL.toFixed(1)} m across. These are modelled populations, not a local species survey.</p>
   <div class="lifeGrid"><span><b>${rich} / ${pool}</b>Plant richness</span><span><b>${effective.toFixed(2)}</b>Effective diversity</span><span><b>${Math.round(s.bio*100)} / 100</b>Habitat score</span></div>
   <h3>Vegetation</h3><p>Select a plant to visit a patch. Richness counts grasses and shrubs above 1% mean cover and trees above 30% of their growth size.</p>
   ${a.map(({s:p,value},i)=>`<button class="speciesRow" data-row="${i}" ${value?'':'disabled'}><span></span><strong>${p.form==='tree'?value+' stems':(value*100).toFixed(2)+'%'}</strong></button>`).join('')}
   <p>Effective diversity is the inverse Simpson index for ground cover. A value of 2 means the mix is as diverse as two equally abundant ground species. Zero means no ground cover.</p>
   <h3>Grazing animals</h3><p>${s.stock} livestock · ${h.noWildlife?'Wild herds excluded by this scenario':s.wild+' wild grazers'}. Each visible group represents a sample of its herd. Flying birds illustrate habitat use and do not count towards the score.</p>
   <div class="herdLinks">${herds.map((g,i)=>`<button data-herd="${i}">${g.kind.name} · ${Math.round(g.head)} ↗</button>`).join('')}</div>
   <details><summary>How the habitat score works</summary><p>Plant richness contributes up to 45 points, ground cover 30, canopy structure 15 and wild grazers 10. This teaching score combines different processes and can rise even when one plant dominates.</p></details>`;
   dialog.querySelector('#closeLife').onclick=()=>dialog.close();
   dialog.querySelectorAll('[data-row]').forEach((b,i)=>{
     const {s:p,peak}=a[i];
     b.querySelector('span').textContent=p.name;
     b.title=p.latin||p.name;
     b.onclick=()=>{
       if(p.form!=='tree'){fly(F.worldX(peak%F.N),F.worldZ(Math.floor(peak/F.N)),6);return;}
       let chosen=null;
       for(const t of eco.plants.trees)if(t.sp.id===p.id&&(!chosen||chosen.size<t.size))chosen=t;
       if(chosen)fly(chosen.x,chosen.z,Math.max(7,chosen.size*p.height*1.2));
     };
   });
   dialog.querySelectorAll('[data-herd]').forEach((b,i)=>b.onclick=()=>fly(herds[i].x,herds[i].z,8));
   held=state.held;state.held=true;dialog.showModal();dialog.scrollTop=0;
 }
 btn.onclick=show;
 const meter=document.querySelector('[data-key="bio"]');
 meter.setAttribute('role','button');meter.tabIndex=0;meter.style.cursor='pointer';meter.onclick=show;
 meter.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();show();}};
}
