import * as T from 'three';

// A north-up, rotatable terrain block with a labelled vertical scale.
export function reliefView(point){
 const h=point.h,lo=Math.min(...h),hi=Math.max(...h);
 const gain=Math.max(1,Math.min(15,1900/(hi-lo)));
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,7000);
 const ground=new T.PlaneGeometry(900,900,30,30);ground.rotateX(-Math.PI/2);
 const pos=ground.attributes.position,colors=[],walls=[];
 const palette=(Math.max(...point.t)<3?['#698597','#9abaca','#d3e4eb','#f9ffff']:['#123e44','#488069','#b4b074','#e0c594','#fff4dd']).map(v=>new T.Color(v));
 for(let i=0;i<h.length;i++){
   pos.setY(i,(h[i]-(hi+lo)/2)*gain/10);
   const x=(h[i]-lo)/(hi-lo)*(palette.length-1),k=Math.min(palette.length-2,Math.floor(x));
   colors.push(...palette[k].clone().lerp(palette[k+1],x-k).toArray());
 }
 ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));ground.computeVertexNormals();
 const bottom=-(hi-lo)*gain/20-42;
 for(let j=0;j<30;j++)for(const [a,b] of [[j,j+1],[930+j,931+j],[j*31,j*31+31],[30+j*31,61+j*31]]){
    const u=new T.Vector3().fromBufferAttribute(pos,a),v=new T.Vector3().fromBufferAttribute(pos,b);
    const m=u.clone().setY(bottom),n=v.clone().setY(bottom);
    for(const p of [u,m,v,m,n,v])walls.push(...p.toArray());
 }
 const sides=new T.BufferGeometry();sides.setAttribute('position',new T.Float32BufferAttribute(walls,3));sides.computeVertexNormals();
 const objects=[new T.Mesh(ground,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})),
  new T.Mesh(sides,new T.MeshBasicMaterial({color:0x28434a,side:T.DoubleSide}))];
 const sun=new T.DirectionalLight(0xfff3dd,2.1);sun.position.set(-1,1,.3);
 scene.add(...objects,sun,new T.HemisphereLight(0xeafaff,0x9bada4,1.7));
 return {gain,draw(renderer,w,h,angle,tilt,zoom){
   const span=(760+Math.max(0,-bottom-200)*.6)/zoom;
   camera.right=span*Math.max(1,w/h);camera.left=-camera.right;
   camera.top=span*Math.max(1,h/w);camera.bottom=-camera.top;
   camera.position.setFromSphericalCoords(3200,tilt,angle);
   camera.lookAt(0,0,0);camera.updateProjectionMatrix();renderer.render(scene,camera);
 },dispose(){for(const mesh of objects){mesh.geometry.dispose();mesh.material.dispose();}}};
}
