// Standalone Studio player. The worker receives only signal processing and
// no clean audio. The page alone owns test construction and scoring.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {packRun} from './box-player.mjs';
const content=async f=>readFile(new URL('../'+f,import.meta.url));
const text=async f=>(await content(f)).toString('utf8').replace(/\r\n/g,'\n');
const inline=async list=>(await Promise.all(list.map(text))).join('\n');
const raw=async f=>(await content(f)).toString('base64');
const fonts=await buildFonts();
let faces=(await text('site/style.css')).split('\n').filter(s=>s.startsWith('@font-face')).join('\n');
for(const [token,name] of faces.matchAll(/url\((fonts\/[^)]+)\)/g))
  faces=faces.replace(token,()=>'url(data:font/woff2;base64,'+fonts[name]+')');
async function buildFonts() {
  const table={};
  for(const [,name] of (await text('site/style.css')).matchAll(/url\((fonts\/[^)]+)\)/g))table[name]=await raw('site/'+name);
  return table;
}
const common=['site/wav.js','site/mender.js','studio/join.js'];
const worker=await inline([...common,'studio/audition.js','studio/worker.js']);
if(/(?:fetch\(|\bpack\b.*=|TapeCases|BoxReplay|DARN_PACK|StitchProof)/.test(worker))throw Error('Worker should not know the fixtures.');
const pack=await packRun();
const json=JSON.stringify({pack,worker}).replaceAll('<','\\u003c');
const values={
  '%%LOGO%%':'data:image/svg+xml;base64,'+await raw('site/logo.svg'),
  '%%TAPE%%':'data:image/svg+xml;base64,'+await raw('site/tape.svg'),
  '/*STYLES*/':faces+'\n'+await text('studio/studio.css'),
  '/*ENGINE*/':await inline([...common,'site/sweater.js','studio/proof.js','studio/archive.js','studio/cases.js','box/replay.js','studio/runtime.js']),
  '/*PACK*/':'const build='+json+';',
  '/*UI*/':await inline(['studio/studio.js','studio/flow.js','studio/dialogs.js','studio/files.js','studio/init.js'])
};
let html=await text('studio/index.html');
for(const [key,value] of Object.entries(values)){
  if(!html.includes(key))throw Error('Missing marker '+key);
  html=html.replaceAll(key,()=>value);
}
const licenses=await inline(['dm-sans','fraunces','caveat'].map(n=>'site/fonts/'+n+'-LICENSE.txt'));
html=html.replace('</body>',()=>'\n<!-- Typeface notices\n'+licenses.replaceAll('--','- -')+'\n-->\n</body>');
if(/(?:href|src)=["'](?!data:)|url\(fonts\/|\bfetch\(/.test(html))throw Error('Standalone document references a network resource.');
const file=resolve(process.argv[2]||'dist/DarnTape-Studio.html');
await mkdir(dirname(file),{recursive:true});
await writeFile(file,html);
console.log('Wrote',file,'bytes',Buffer.byteLength(html));
