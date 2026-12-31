// Exponential fog attenuates contrast by exp(-(density*distance)^2).
// Limit attenuation against the orbit target, preserving haze on the horizon.
export function aerialDensity(base,range){
 return base / Math.hypot(1,base*range/.28);
}
export function frameDistance(size,relief,aspect,fov=54){
 const tangent=Math.tan(fov*Math.PI/360);
 return size*.58/(tangent*Math.min(1,aspect))+relief+.08*size;
}
export function cloudOpacity(altitude,deck,width){
 const t=Math.max(0,Math.min(1,(deck-altitude)/(.23*width)));
 return .72*t*t*(3-2*t);
}
