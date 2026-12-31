"""Extract north-up Copernicus GLO-30 windows from local source tiles. Requires GDAL and NumPy."""
from osgeo import gdal
import numpy as np,sys,os,math,json
os.makedirs('public/land',exist_ok=True)
for id,lat,lon,s in [('sahel',14.89,5.27,900),('delta',4.45,7.17,820),('rainforest',5.52,8.58,700),
 ('sochi',43.58,39.72,700),('elbrus',43.26,42.51,900),('kuban',45.04,38.98,800),
 ('kalmykia',46.31,44.26,900),('meshchera',55.58,39.54,700),('taiga',56.01,92.85,800),
 ('kola',67.94,32.93,800),('kolyma',68.73,161.32,800)]:
 name='N%02d_00_E%03d'%(lat,lon)
 if len(sys.argv)>2 and id not in sys.argv[2:]: continue
 tiles=[name]+{'kuban':['N45_00_E039'],'taiga':['N55_00_E092']}.get(id,[])
 paths=[os.path.join(sys.argv[1],t+'.tif') for t in tiles]
 assert all(os.path.exists(path) for path in paths),tiles
 src=gdal.BuildVRT('',paths)
 def crop(size,n):
  d=size/2*n/(n-1)
  a=d/110600; b=d/(111320*math.cos(math.radians(lat)))
  m=gdal.Warp('',src,format='MEM',dstNodata=-9999,outputBounds=(lon-b,lat-a,lon+b,lat+a),width=n,height=n,resampleAlg='bilinear').ReadAsArray()
  assert np.all(np.isfinite(m)) and np.min(m)>-450
  print(id,n,np.percentile(m,[0,10,25,50,75,90,100]))
  return dict(width=n,height=n,data=np.round(m.flatten().astype(float),2).tolist(),sizeMetres=size)
 with open('public/land/'+id+'.json','w') as f:json.dump(dict(lat=lat,lon=lon,dem=crop(s,41),outer=crop(7*s,193)),f,separators=(',',':'))
