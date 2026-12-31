const C="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",S="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";function g(e,o){return new Promise((n,a)=>{const i=e==="script"?`script[src="${o.src}"]`:`link[href="${o.href}"]`;if(document.querySelector(i))return n();const r=document.createElement(e);Object.assign(r,o),r.onload=n,r.onerror=()=>a(new Error(`failed to load ${o.src||o.href}`)),document.head.appendChild(r)})}async function E(){return await g("link",{rel:"stylesheet",href:C}),await g("script",{src:S}),window.L}function y(e){return Math.round(e.monthlyRain.reduce((o,n)=>o+n,0))}async function q(){const e=document.createElement("div");e.id="worldmap",e.innerHTML=`
    <style>
      #worldmap{position:fixed;inset:0;z-index:5000;background:#0F0C08;display:flex;flex-direction:column;
        font-family:'Space Grotesk',system-ui,sans-serif;color:var(--marl,#EDE4D0)}
      #worldmap header{display:flex;align-items:flex-end;gap:var(--s4,16px);
        padding:18px 24px 14px;border-bottom:1px solid rgba(237,228,208,0.16)}
      #worldmap .wm-eyebrow{font-family:'JetBrains Mono',monospace;font-size:10px;
        letter-spacing:0.28em;text-transform:uppercase;color:var(--water,#5AB0CC);display:block}
      #worldmap header h2{margin:4px 0 0;font-family:'Fraunces',Georgia,serif;
        font-variation-settings:'SOFT' 0,'WONK' 1,'opsz' 60;
        font-size:28px;font-weight:500;letter-spacing:-0.02em;line-height:1}
      #worldmap header p{margin:5px 0 0;font-size:12.5px;color:#A79D8D;max-width:52ch}
      #worldmap .wm-back{margin-left:auto;background:none;border:1px solid rgba(237,228,208,0.22);
        color:var(--marl,#EDE4D0);padding:9px 18px;border-radius:2px;cursor:pointer;
        font:inherit;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;
        transition:background .22s,border-color .22s}
      #worldmap .wm-back:hover{background:rgba(237,228,208,0.07);border-color:rgba(237,228,208,0.4)}
      #wm-map{flex:1;min-height:0;filter:saturate(.55) contrast(.94) brightness(.82)}
      #wm-panel{position:absolute;right:24px;bottom:24px;width:312px;
        background:rgba(18,15,10,0.93);border:1px solid rgba(237,228,208,0.18);
        border-radius:3px;padding:20px;backdrop-filter:blur(10px);display:none;z-index:6000;
        box-shadow:0 18px 48px rgba(0,0,0,.55)}
      #wm-panel.show{display:block}
      #wm-panel::before{content:'';position:absolute;left:0;top:0;bottom:0;width:2px;
        background:var(--wm-band,#D2903A)}
      #wm-panel h3{margin:0;font-family:'JetBrains Mono',monospace;font-size:10px;
        letter-spacing:0.24em;text-transform:uppercase;color:#6E675C;font-weight:500}
      #wm-panel .wm-coord{font-family:'Fraunces',Georgia,serif;
        font-variation-settings:'opsz' 40;font-size:19px;margin:3px 0 14px;letter-spacing:-0.01em}
      #wm-panel .wm-row{display:flex;justify-content:space-between;align-items:baseline;
        font-size:12.5px;padding:5px 0;color:#A79D8D;
        border-bottom:1px solid rgba(237,228,208,0.07)}
      #wm-panel .wm-row span:last-child{color:var(--marl,#EDE4D0);
        font-family:'JetBrains Mono',monospace;font-size:12px;font-variant-numeric:tabular-nums}
      #wm-panel .wm-arch{margin:14px 0 0;padding:8px 11px;
        background:rgba(237,228,208,0.05);border-left:2px solid var(--wm-band,#D2903A);
        font-size:11.5px;color:#BCB2A0;line-height:1.5}
      #wm-panel button.wm-go{width:100%;margin-top:14px;background:var(--wm-band,#D2903A);
        border:0;color:#14110B;padding:12px;border-radius:2px;cursor:pointer;font:inherit;
        font-size:11.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;
        transition:opacity .22s}
      #wm-panel button.wm-go:hover:not(:disabled){opacity:.86}
      #wm-panel button.wm-go:disabled{opacity:.32;cursor:default}
      #wm-hint{position:absolute;left:24px;bottom:24px;max-width:300px;
        background:rgba(18,15,10,0.9);border:1px solid rgba(237,228,208,0.14);
        border-radius:3px;padding:10px 14px;font-size:11.5px;color:#A79D8D;z-index:6000;
        line-height:1.5}
      @media (max-width:720px){
        #wm-panel{right:12px;left:12px;bottom:12px;width:auto}
        #wm-hint{display:none}
      }
    </style>
    <header>
      <div>
        <span class="wm-eyebrow">Site selection</span>
        <h2>Anywhere on Earth</h2>
        <p>Click any land point. Terrain, soil, rainfall and species are read from that coordinate.</p>
      </div>
      <button class="wm-back">Back</button>
    </header>
    <div id="wm-map"></div>
    <div id="wm-hint">Click a point to preview it.</div>
    <div id="wm-panel">
      <h3 id="wm-name">Selected point</h3>
      <div class="wm-coord" id="wm-coord">—</div>
      <div class="wm-row"><span>Annual rainfall</span><span id="wm-rain">—</span></div>
      <div class="wm-row"><span>Mean temp</span><span id="wm-temp">—</span></div>
      <div class="wm-row"><span>Storm intensity</span><span id="wm-storm">—</span></div>
      <div class="wm-row"><span>Infiltration</span><span id="wm-inf">—</span></div>
      <div class="wm-row"><span>Ground cover</span><span id="wm-cover">—</span></div>
      <div class="wm-arch" id="wm-arch">—</div>
      <button class="wm-go" id="wm-go" disabled>Restore this ground</button>
    </div>
  `,document.body.appendChild(e);const o=()=>e.remove();e.querySelector(".wm-back").addEventListener("click",o);let n;try{n=await E()}catch(w){e.querySelector("#wm-hint").textContent="Map failed to load (offline?). "+w.message;return}const a=n.map("wm-map",{worldCopyJump:!0,minZoom:2}).setView([12,8],3);n.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap",maxZoom:12}).addTo(a);let i=null,r=null;const m=e.querySelector("#wm-panel"),d=e.querySelector("#wm-go");a.on("click",async w=>{const{lat:p,lng:c}=w.latlng;i&&i.remove(),i=n.marker([p,c]).addTo(a),e.querySelector("#wm-hint").textContent="Loading descriptor…",d.disabled=!0;try{const s=await fetch(`/catchment/api/site?lat=${p}&lon=${c}`);if(!s.ok)throw new Error(`endpoint returned ${s.status}`);const x=await s.text();if(/^\s*</.test(x))throw new Error('the site service is not answering. It runs with "npm run dev" or "npm run preview"; a statically hosted build has no server to answer it.');let t;try{t=JSON.parse(x)}catch{throw new Error("the site service returned something that is not JSON")}if(t.error)throw new Error(t.error);r={lat:p,lon:c},e.querySelector("#wm-name").textContent="Selected point",e.querySelector("#wm-coord").textContent=`${p.toFixed(3)}, ${c.toFixed(3)}`,e.querySelector("#wm-rain").textContent=`${y(t)} mm/yr`;const v=Math.round(t.monthlyTemp.reduce((u,h)=>u+h,0)/12);e.querySelector("#wm-temp").textContent=`${v} °C`,e.querySelector("#wm-storm").textContent=`${t.stormIntensity} mm/h`,e.querySelector("#wm-inf").textContent=t.infiltrationClass,e.querySelector("#wm-cover").textContent=t.landCover||"unknown";const f=t.monthlyPET.reduce((u,h)=>u+h,0),l=f>0?y(t)/f:1,b=l<.05?["#B4472B","hyper-arid"]:l<.2?["#D2903A","arid"]:l<.5?["#8E9A4B","semi-arid"]:l<.65?["#5F9257","dry subhumid"]:["#3F8A6E","humid"];m.style.setProperty("--wm-band",b[0]);const k=t.source&&t.source.startsWith("SYNTHETIC");e.querySelector("#wm-arch").innerHTML=`<b>${b[1]}</b> · aridity index ${l.toFixed(2)}<br>Runs the ${t.archetype} archetype`+(k?" · climate is synthetic, not measured":""),m.classList.add("show"),t.playable===!1?(e.querySelector("#wm-hint").textContent=`That point is ${t.landCover}. Pick land with something growing on it.`,d.disabled=!0):(e.querySelector("#wm-hint").textContent="Click elsewhere to pick a different point.",d.disabled=!1)}catch(s){e.querySelector("#wm-hint").textContent="Could not load that point: "+s.message,m.classList.remove("show")}}),d.addEventListener("click",()=>{r&&(location.search=`?lat=${r.lat.toFixed(4)}&lon=${r.lon.toFixed(4)}`)})}export{q as openWorldMap};
