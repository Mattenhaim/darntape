// Build the standalone judge's player from verified, checked-in material.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {dirname,resolve} from 'node:path';
import {verifyBox} from './verify-box.mjs';
import {manifest,demoNames} from '../agent/archivist.mjs';

const bytes=f=>readFile(new URL('../'+f,import.meta.url));
const text=async f=>(await bytes(f)).toString('utf8').replace(/\r\n/g,'\n');
const svg=async f=>'data:image/svg+xml;base64,'+Buffer.from(await text('site/'+f)).toString('base64');
const literal=x=>JSON.stringify(x).replace(/</g,'\\u003c');
export async function packRun() {
  const {report}=await verifyBox();
  const {runs:original}=JSON.parse(await text('docs/evidence/matrix.json'));
  const tapes={};
  for(const name of demoNames)tapes[name]=(await bytes('site/tapes/'+name)).toString('base64');
  return {manifest,report,original,tapes};
}
export async function buildPlayer() {
  const pack=await packRun();
  let css=(await text('site/style.css')).split('\n').filter(x=>x.startsWith('@font-face')).join('\n')+'\n';
  for(const [token,f] of css.matchAll(/url\((fonts\/[\w.-]+\.woff2)\)/g)) {
    css=css.replace(token,'url(data:font/woff2;base64,'+(await bytes('site/'+f)).toString('base64')+')');
  }
  if(css.includes('url(fonts/')||css.split('data:font/woff2').length!==5)throw Error('Missing embedded fonts.');
  css+=await text('box/player.css');
  const engine=await Promise.all(['site/wav.js','site/mender.js','box/replay.js'].map(text));
  const licenses=await Promise.all(['dm-sans','fraunces','caveat'].map(f=>text('site/fonts/'+f+'-LICENSE.txt')));
  const content={
    '%%LOGO%%':await svg('logo.svg'),'%%ART%%':await svg('tape.svg'),
    '/*STYLE*/':css,'/*ENGINE*/':engine.join('\n'),
    '/*DATA*/':'const pack='+literal(pack)+';','/*BEHAVIOUR*/':await text('box/player.js')
  };
  let html=await text('box/player.html');
  for(const [key,val] of Object.entries(content)) {
    if(!html.includes(key))throw Error('Missing template marker '+key);
    html=html.replaceAll(key,()=>val);
  }
  if(/(?:href|src)=["'](?:https?:|\/\/)|@import\s|<\/script.*<\/script/i.test(html))throw Error('External dependency or broken script boundary.');
  const fonts=licenses.join('\n\n').replaceAll('--','- -');
  return html.replace('</body>',()=>'\n<!-- Bundled typeface notices\n'+fonts+'\n-->\n</body>');
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const output=resolve(process.argv[2]||'dist/DarnTape-Box.html');
  const html=await buildPlayer();
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,html);
  console.log('Built',output,Buffer.byteLength(html),'bytes');
}
