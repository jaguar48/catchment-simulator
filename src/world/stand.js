import * as T from 'three';

// Per-instance projection. The camera elevation selects a matching crown view.
export async function stand(scene,id,capacity){
 const map=await new T.TextureLoader().loadAsync('./nature/'+id+'.webp');
 map.colorSpace=T.SRGBColorSpace;
 const mat=new T.MeshBasicMaterial({map,alphaTest:.14,side:T.DoubleSide});
 mat.onBeforeCompile=sh=>{
   sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',`
    vec3 foot=instanceMatrix[3].xyz;
    float h=instanceMatrix[1].y;
    vec3 centre=foot+vec3(0.,h*.5,0.);
    vec3 eye=normalize(cameraPosition-centre);
    float elev=asin(clamp(eye.y,0.,1.));
    vec3 right=normalize(vec3(eye.z+.00001,0.,-eye.x));
    float pitch=max(elev,0.);
    vec3 up=vec3(0.,cos(pitch),0.)-normalize(vec3(eye.x+.00001,0.,eye.z))*sin(pitch);
    float index=mod(floor(instanceMatrix[2].z),3.);
    float row=clamp(floor(elev/0.70686+.5),0.,2.);
    vMapUv=(vec2(index,row)+mix(vec2(.006),vec2(.994),uv))/3.;
    vec3 P=centre+1.7*(right*position.x*instanceMatrix[0].x+up*position.y*h);
    vec4 mvPosition=viewMatrix*vec4(P,1.);
    gl_Position=projectionMatrix*mvPosition;
   `);
 };
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(),mat,capacity);
 mesh.frustumCulled=false;
 mesh.count=0;scene.add(mesh);
 const matrix=new T.Matrix4(),tone=new T.Color();
 return {
   reset(){mesh.count=0;},
   add(x,y,z,h,width,variant,c,dry){
     if(mesh.count>=capacity)return;
     matrix.makeScale(width,h,variant+1).setPosition(x,y,z);
     mesh.setMatrixAt(mesh.count,matrix);
     mesh.setColorAt(mesh.count++,tone.setRGB(c*(dry?1.18:.87),c,dry?c*.69:c*.9));
   },
   flush(){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 };
}
