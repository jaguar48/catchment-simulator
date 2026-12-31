import fs from 'node:fs';
import {MeshoptSimplifier as M} from 'meshoptimizer';
import {execFileSync} from 'node:child_process';
await M.ready;
const path=process.argv[2]||'/tmp/assets', out='public/nature/';
const files=['rock_07','tree_stump_01','dry_branches_medium_01','grass_medium_01','grass_bermuda_01','fern_02','shrub_02','tree_small_02','island_tree_01','jacaranda_tree'];
const manifest={};
let seed=842;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const id of files){
 const dir=path+'/'+id+'/',g=JSON.parse(fs.readFileSync(dir+id+'.gltf')),buf=fs.readFileSync(dir+id+'.bin');
 const isTree=id.includes('tree')&&!id.includes('stump');
 const parts=manifest[id]=[];
 const read=k=>{
   const a=g.accessors[k],v=g.bufferViews[a.bufferView], C=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
   return new C(buf.buffer,buf.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC2:2,VEC3:3,SCALAR:1})[a.type]);
 };
 const meshes=id==='grass_bermuda_01'?[0,3,6,8]:id==='grass_medium_01'?[0,4,5]:id==='fern_02'?[2,3]:[0];
 for(const m of meshes)for(const p of g.meshes[m].primitives){
   const mat=g.materials[p.material],leaf=mat.name.includes('leaves');
   const a=mat.pbrMetallicRoughness.baseColorTexture;
   const img=g.images[g.textures[a.index].source].uri;
   const image=id+'-'+p.material+'.webp';
   const mask=dir+'textures/'+(leaf?'leaves_alpha':'alpha')+'.jpg';
   if(!fs.existsSync(out+image))execFileSync('magick',[dir+img,...fs.existsSync(mask)?[mask,'-alpha','off','-compose','CopyOpacity','-composite']:[],'-quality','89',out+image]);
   const pos=read(p.attributes.POSITION),uv=read(p.attributes.TEXCOORD_0),nor=read(p.attributes.NORMAL);
   const ind=new Uint32Array(read(p.indices));
   const trans=a.extensions?.KHR_texture_transform||{},scale=trans.scale||[1,1],offset=trans.offset||[0,0];
   if(leaf){
     // Sample actual crown locations for the leaf sprays. Preserve a dense
     // layer near the viewer and a smaller set near the canopy perimeter.
     const arr=[];
     for(let i=0;i<6400;i++){
       const j=ind[Math.floor(rnd()*ind.length)]*3;
       arr.push(pos[j],pos[j+1],pos[j+2]);
     }
     const file=id+'.buds';
     fs.writeFileSync(out+file,new Uint8Array(new Float32Array(arr).buffer));
     parts.push({file,leaf:true,image});continue;
   }
   const limit=isTree?(mat.name.includes('branch')?9200:3600):id.includes('grass')?2000:id.includes('shrub')?1900:id.includes('fern')?800:1100;
   const indices=ind.length>limit*3?M.simplify(ind,pos,3,limit*3,.5,['Prune','Permissive'])[0]:ind;
   const [remap,n]=M.compactMesh(indices);
   const dest=new Float32Array(2+n*8+indices.length);
   dest[0]=n;dest[1]=indices.length;
   for(let i=0;i<remap.length;i++){
      const j=remap[i]; if(j>=n)continue;
      dest.set([pos[i*3],pos[i*3+1],pos[i*3+2],nor[i*3],nor[i*3+1],nor[i*3+2],uv[i*2]*scale[0]+offset[0],uv[i*2+1]*scale[1]+offset[1]],2+j*8);
   }
   dest.set(indices,2+n*8);
   const file=id+'-'+m+'-'+p.material+'.mesh';
   fs.writeFileSync(out+file,new Uint8Array(dest.buffer));
   parts.push({file,image,cut:fs.existsSync(mask)});
   console.log(file,indices.length/3,n);
 }
}
fs.writeFileSync(out+'manifest.json',JSON.stringify(manifest));
