import { resolveSite } from './resolveSite.js';
import { validateDem } from '../sim/demTerrain.js';

// Keep the physical elevation differences. The local origin prevents loss
// of precision and puts the camera and directional shadow near the ground.
export function landscape(b, payload) {
  const station=resolveSite(b.site);
  // Cherskiy's station coordinate lands on a constant zero patch of river.
  const site=b.id==='kolyma'?{...station,lat:68.73,lon:161.32}:station;
  if(payload.lat!==site.lat || payload.lon!==site.lon) throw Error('Mismatched site coordinates');
  const dem=validateDem(payload.dem), outer=validateDem(payload.outer);
  if(!dem || !outer || dem.sizeMetres!==b.terrain.size || outer.sizeMetres!==7*dem.sizeMetres)
    throw Error('Incorrect landscape dimensions');
  const origin=b.terrain.tidal ? -b.terrain.tidal.meanLevel : b.terrain.sea ? -b.terrain.sea.level+.35 : dem.meanElevation;
  const local=d=>({...d,meanElevation:d.meanElevation-origin,data:d.data.map(h=>h-origin)});
  return {...b,outer:local(outer),terrain:{...b.terrain,baseElevation:dem.meanElevation-origin},
    site:{...site,dem:local(dem),elevationOrigin:origin}, surveyedSurface:true};
}
