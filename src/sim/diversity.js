// Ground cover fractions and tree counts have different units. Only compare
// abundance within a layer. Include species below the reporting threshold
// in the cover distribution to avoid discontinuities in the diversity index.
export function diversity(plants){
 const ground=[],trees=[],stems=new Map();
 for(const t of plants.trees)if(t.size>.3)stems.set(t.sp.id,(stems.get(t.sp.id)||0)+1);
 let total=0,rich=0;
 for(const s of plants.herbs){
   const a=plants.cover.get(s.id);
   let sum=0,peak=0;
   for(let i=0;i<a.length;i++){sum+=a[i];if(a[i]>a[peak])peak=i;}
   const value=sum/a.length;
   ground.push({s,value,peak});total+=value;
   if(value>.01)rich++;
 }
 for(const s of plants.woody){
   const value=stems.get(s.id)||0;
   trees.push({s,value});if(value)rich++;
 }
 let concentration=0;
 if(total)for(const entry of ground)concentration+=(entry.value/total)**2;
 return {ground,trees,rich,pool:plants.species.length,
   effective:concentration?1/concentration:0};
}
