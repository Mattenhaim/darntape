// Build one double-clickable read-only demo, including a Blob-backed worker.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {verify} from './verify.mjs';
const base=new URL('../site/',import.meta.url);
const web=process.argv.includes('--pages');
const text=f=>readFile(new URL(f,base),'utf8');
const data=async f=>(await readFile(new URL(f,base))).toString('base64');
let html=await text('index.html');
let css=await text('style.css');
for(const [,font] of css.matchAll(/url\((fonts\/[^)]+\.woff2)\)/g)) {
  css=css.replace('url('+font+')','url(data:font/woff2;base64,'+await data(font)+')');
}
const manifest=JSON.parse(await text('tapes/digests.json'));
const record=async name=>JSON.parse(await text('../docs/evidence/'+name+'.json'));
const db=await record('matrix'),receipts={11:await record('run-11'),15:await record('run-15')};
for(const r of Object.values(receipts))await verify(r);
const pack={web,db,receipts};
for(const name of ['digests.json',...Object.keys(manifest.sources)])pack['tapes/'+name]=await data('tapes/'+name);
const code={};
for(const file of ['wav.js','mender.js','worker.js','sweater.js','app.js','witness.js'])code[file]=await text(file);
pack.worker=code['wav.js']+'\n'+code['mender.js']+'\n'+code['worker.js'];
const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src 'unsafe-inline'; media-src blob:; worker-src blob:"+(web?" 'self'":"")+"; connect-src 'none'; base-uri 'none'; form-action 'none'";
html=html.replace('<head>','<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>');
for(const file of ['tape.svg','logo.svg']) html=html.replaceAll('"'+file+'"','"data:image/svg+xml;base64,'+await data(file)+'"');
for(const file of ['wav.js','mender.js','sweater.js','app.js'])html=html.replace('<script src="'+file+'"></script>',()=>'<script>'+
  (file==='app.js'?code['witness.js']+'\nglobalThis.DARN_PACK='+JSON.stringify(pack).replaceAll('<','\\u003c')+';\n':'')+
  code[file].replace(/<\/script/gi,'<\\/script')+'</script>');
for(const family of ['dm-sans','fraunces','caveat']) {
  const license=await text('fonts/'+family+'-LICENSE.txt');
  html+='\n<!-- '+family+'\n'+license.replaceAll('--','- -')+' -->';
}
const out=resolve(process.argv.slice(2).find(s=>!s.startsWith('--'))||(web?'dist/pages/index.html':'dist/DarnTape.html'));
await mkdir(dirname(out),{recursive:true});
await writeFile(out,html);
if(web){
  const hash=createHash('sha256').update(html).digest('hex');
  const sw=(await text('../tools/offline-cache.js')).replace('__PAGE_SHA256__',hash);
  await writeFile(resolve(dirname(out),'sw.js'),sw);
}
console.log('Built the portable player, '+Buffer.byteLength(html)+' bytes.');
