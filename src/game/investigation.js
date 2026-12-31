// Read the same model cells as the map. No field is changed by inspecting it.
export function readPlot(fields,plants,point){
 const col=Math.round(fields.colAt(point.x)),row=Math.round(fields.rowAt(point.z));
 const i=fields.idx(col,row);
 return {i,x:fields.worldX(col),z:fields.worldZ(row),cover:100*plants.total[i],
  moisture:100*fields.moist[i],crust:100*plants.crust[i],soil:fields.soil[i]*100,water:fields.water[i]*1000};
}
export function comparePlots(pair){
 const [a,b]=pair;
 const gap=a.cover-b.cover;
 return Math.abs(gap)<.05?'Tie':gap>0?'A':'B';
}
export function studyCSV(study){
 const lines=['site,year,phase,plot,x_m,z_m,herbs_shrubs_pct,soil_water_pct_capacity,sealed_pct,soil_cm,standing_water_mm,prediction,climate,terrain'];
 for(const row of study.rows)row.pair.forEach((v,j)=>{
   lines.push([study.id,row.year,row.phase,j?'B':'A',...[v.x,v.z,v.cover,v.moisture,v.crust,v.soil,v.water].map(x=>x.toFixed(3)),study.prediction||'',study.scenario||'',study.surface||''].join(','));
 });
 return lines.join('\r\n');
}
