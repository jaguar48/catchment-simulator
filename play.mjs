// Local distribution launcher. Serve compiled scripts and their bundled static resources.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {extname,resolve,sep} from 'node:path';
import {siteEndpoint} from './tools/siteEndpoint.js';
const dir=fileURLToPath(new URL('./dist/',import.meta.url));
const resources=fileURLToPath(new URL('./public/',import.meta.url));
const types={'.webp':'image/webp','.woff2':'font/woff2','.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.glb':'model/gltf-binary','.hdr':'application/octet-stream'};
let route,handler;
siteEndpoint().configurePreviewServer({middlewares:{use(path,fn){route=path;handler=fn;}}});
const server=createServer((req,res)=>{
 try {
   const url=new URL(req.url,'http://localhost');
   if(url.pathname===route)return handler(req,res);
   const root=/^\/(atlas|field|materials|nature|models|land|fonts)\//.test(url.pathname)?resources:dir;
   const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
   if(!file.startsWith(root)||!statSync(file).isFile())throw Error();
   res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});
   createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 } catch {res.writeHead(404);res.end('Missing file');}
});
server.listen(8190,'127.0.0.1',()=>console.log('Open http://127.0.0.1:8190/ in your browser. Press Ctrl+C to stop.'));
