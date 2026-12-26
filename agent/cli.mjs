import {parseArgs} from 'node:util';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {archive,demo,sha} from './archivist.mjs';
import {provider} from './providers.mjs';
const help=`DarnTape · Personal voice-note recovery
  node agent/cli.mjs --demo [--via github --repo owner/repository]
  node agent/cli.mjs --demo --via box --folder BOX_FOLDER_ID
  node agent/cli.mjs --demo --via custom_api    (set DARN_REVISION)
  node agent/cli.mjs --via box --folder BOX_FOLDER_ID --target note.wav [--history]
  node agent/cli.mjs --via github --repo owner/repository --folder tapes --target note.wav
  node agent/cli.mjs --via folder --folder path --target note.wav
  --out DIR        Private runs directory (default archive)
  --budget N       Max MiB of audio per private scan (1–48)
  --exclude NAME   Leave out one backup, repeat as needed
  --reserve NAME   Only read this backup if a gap needs more evidence (private scans)
A target must be a single WAV filename. No write to a provider. No provider token.
Cloud sources require the matching official connector inside a Fly Sprite.`;
async function immutable(path,bytes) {
  try {await writeFile(path,bytes,{flag:'wx',mode:0o600});}
  catch(e) {if(e.code!=='EEXIST' || !(await readFile(path)).equals(Buffer.from(bytes))) throw e;}
}
async function main() {
  const s={type:'string'},b={type:'boolean'};
  const {values:v}=parseArgs({options:{demo:b,via:s,repo:s,folder:s,history:b,target:s,out:s,
    exclude:{type:'string',multiple:true},reserve:{type:'string',multiple:true},budget:s,help:b}});
  if (v.help||!process.argv.slice(2).length) return console.log(help);
  const via=v.via||'folder';
  if(!['folder','github','box','custom_api'].includes(via)) throw Error('Choose folder, box, github or custom_api.');
  if(via==='custom_api'&&!v.demo) throw Error('The shared example requires --demo.');
  if(via==='github'&&!v.repo) throw Error('Provide --repo owner/repository.');
  if(!v.demo&&(!v.target||!v.folder)) throw Error('Provide --folder and --target.');
  if(v.history&&(via!=='box'||v.demo)) throw Error('Only available for private Box runs.');
  if(v.demo&&v.budget) throw Error('Use --budget with a private scan.');
  if(v.demo&&v.reserve) throw Error('The demo always reserves old-phone.wav. Use --reserve with a private scan.');
  const opts={...v,via};
  const {receipt,bytes}=v.demo?await demo(opts):await archive({source:await provider(opts),target:v.target,
    exclude:v.exclude,reserve:v.reserve,budget:Number(v.budget??48)*1024*1024});
  const json=JSON.stringify(receipt,null,2)+'\n';
  const id=sha(json).slice(0,24);
  const dir=join(resolve(v.out||'archive'),id);
  await mkdir(dir,{recursive:true,mode:0o700});
  await immutable(join(dir,'mended.wav'),bytes);
  await immutable(join(dir,'receipt.json'),json);
  // On repeated runs only the small index changes. Original tapes never do.
  const root=resolve(v.out||'archive');
  const key=sha(JSON.stringify([via,v.repo,v.folder,receipt.inputs[0].name,v.demo])).slice(0,16);
  const pointer=join(root,key+'.json');
  let previous;
  try {previous=JSON.parse(await readFile(pointer,'utf8'));} catch(e) {if(e.code!=='ENOENT') throw e;}
  const recovered=receipt.recovered;
  if(previous?.id!==id) await writeFile(pointer,JSON.stringify({id,recovered,base:receipt.inputs[0].sha256}),{mode:0o600});
  const comparable=previous?.base===receipt.inputs[0].sha256;
  console.log(JSON.stringify({id,via,state:receipt.next,seconds:recovered/receipt.sampleRate,
    missingSeconds:(receipt.missing-recovered)/receipt.sampleRate,
    changeSeconds:comparable?(recovered-previous.recovered)/receipt.sampleRate:null,
    requestIntervals:receipt.gaps.map(g=>Darn.requestWindow(g,receipt.inputs[0].samples)).filter(Boolean)
      .map(({start,end})=>({fromSeconds:start/receipt.sampleRate,toSeconds:end/receipt.sampleRate})),
    referenceMatch:receipt.referenceMatch,outputSHA256:receipt.outputSHA256},null,2));
}
main().catch(e=>{console.error('DarnTape:',e.message);process.exitCode=1;});
