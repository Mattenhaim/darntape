import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {extname,resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {demo,demoNames} from './archivist.mjs';
import {previewReply,replyName} from './reply.mjs';

const site=fileURLToPath(new URL('../site/',import.meta.url));
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.wav':'audio/wav','.woff2':'font/woff2',
 '.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.png':'image/png'};
const assets=new Set(['index.html','style.css','app.js','wav.js','mender.js','sweater.js','worker.js',
 'tape.svg','logo.svg','tapes/digests.json',...demoNames.map(n=>'tapes/'+n),
 'fonts/caveat-latin-700-normal.woff2','fonts/dm-sans-latin-wght-normal.woff2',
 'fonts/fraunces-latin-full-normal.woff2','fonts/fraunces-latin-full-italic.woff2',
 ...['caveat','dm-sans','fraunces'].map(n=>'fonts/'+n+'-LICENSE.txt')]);
const secure={
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; connect-src 'self'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'"
};
export function application({via='folder',folder,repo,cacheDir,execute=demo,revision=process.env.DARN_REVISION}={}) {
  if(!['box','github','folder','custom_api'].includes(via)) throw Error('Unknown source.');
  const preview=via==='custom_api'?previewReply(revision,cacheDir):null;
  // Finite keyspace. Coalesce concurrent runs and bound retry volume.
  const runs=new Map(); let failedUntil=0;
  function perform(mask) {
    if(runs.has(mask)) return runs.get(mask);
    if(Date.now()<failedUntil) throw Error('Cooling down.');
    const exclude=demoNames.slice(1).filter((n,i)=>!(mask&(1<<i)));
    const generation=execute({via,folder,repo,cacheDir,exclude,revision})
      .then(({receipt})=>({receipt,scannedAt:new Date().toISOString(),mask}))
      .catch(e=>{runs.delete(mask);failedUntil=Date.now()+30000;throw e;});
    runs.set(mask,generation);
    return generation;
  }
  return createServer(async (req,res)=>{
    const send=(code,body,type='text/plain; charset=utf-8',cache='no-store')=>{
      let bytes=Buffer.isBuffer(body)?body:Buffer.from(body);
      const headers={...secure,'Cache-Control':cache,'Content-Type':type};
      if(bytes.length>900 && /^(text|application|image\/svg)/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding']||'')) {
        headers['Content-Encoding']='gzip';headers.Vary='Accept-Encoding';bytes=gzipSync(bytes);
      }
      res.writeHead(code,{...headers,'Content-Length':bytes.length});
      res.end(req.method==='HEAD'?undefined:bytes);
    };
    const json=(code,value)=>send(code,JSON.stringify(value),types['.json']);
    if(!['GET','HEAD'].includes(req.method) || req.headers['transfer-encoding'] || +req.headers['content-length']>0)
      return send(405,'Read only');
    if(req.url==='/api/health') return json(200,{service:'darntape',source:via,cached:runs.size});
    const job=/^\/api\/mend\/(\d|1[0-5])$/.exec(req.url);
    if(job) {
      try {return json(200,await perform(+job[1]));}
      catch {return json(503,{error:'Archive unavailable. No private data returned.'});}
    }
    // Intentionally no directory walk, wildcard static mount or upload route.
    const file=req.url==='/'?'index.html':req.url.slice(1);
    if(!assets.has(file)) return send(404,'Not found');
    if(preview&&file==='tapes/'+replyName) {
      try{return send(200,await preview(),types['.wav'],'public, max-age=86400');}
      catch{return send(503,'The shared clip is unavailable.');}
    }
    try {
      const path=join(site,file);
      if(!(await stat(path)).isFile()) return send(404,'Missing asset');
      return send(200,await readFile(path),types[extname(path)],file.match(/^(fonts|tapes)\//)?'public, max-age=86400':'no-cache');
    } catch {return send(404,'Missing asset');}
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const {PORT='8080',HOST='127.0.0.1',DARN_SOURCE:via='folder',DARN_BOX_FOLDER:folder,DARN_REPO:repo}=process.env;
  const cacheDir=via==='folder'?null:resolve('archive','.demo-cache');
  application({via,folder,repo,cacheDir}).listen(+PORT,HOST,()=>console.log('DarnTape listening on '+HOST+':'+PORT+' · '+via));
}
