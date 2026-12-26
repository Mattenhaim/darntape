// Optional agent entry point for the local candidate. Network access
// requires an explicit provider. The browser, demo and tests never use it.
import {provider,MAX_BYTES} from './providers.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/proof.js';
import '../studio/archive.js';
const limit=48*1024*1024;
const ok=(test,msg)=>{if(!test)throw Error(msg);};
export async function recover({source,target,working,reserve=[],previous=null,ranges,budget=limit}){
  ok(['folder','box'].includes(source?.kind),'Choose a folder or Box.');
  ok(Number.isSafeInteger(budget)&&budget>=44&&budget<=limit,'Invalid byte limit.');
  ok(Array.isArray(working)&&Array.isArray(reserve),'Supply explicit lists of files.');
  const selected=[target,...working,...reserve];
  ok(selected.length>=2&&selected.length<=9&&new Set(selected).size===selected.length&&
    selected.every(n=>typeof n==='string'&&/^[^/\\\0]+\.wav$/i.test(n)),'Select unique WAV names.');
  ok(previous===null||source.kind==='box'&&selected.includes(previous)&&selected.length<9,
    'History requires one selected Box file and a free slot.');
  const files=await source.list();
  const required=selected.map(n=>{
    const found=files.filter(f=>f.name===n);
    ok(found.length===1,'Missing or duplicate WAV in the selected folder.');
    return found[0];
  });
  const events=[];
  let spent=0;
  async function read(entry,role) {
    const n=entry.size;
    ok(Number.isSafeInteger(n)&&n>=44&&n<=MAX_BYTES&&spent+n<=budget,'Byte limit exceeded.');
    spent+=n;
    const raw=await entry.read(n);
    ok(raw instanceof Uint8Array&&raw.length===n,'The file size changed during the read.');
    const signal=TapeWav.read(raw);
    events.push({event:'read',role,bytes:n});
    return signal;
  }
  const primary=await read(required[0],'damaged');
  const clips=[];
  let state;
  const evaluate=()=>{
    state=TapeJoin.run(primary,clips,ranges);
    state.requests=state.gaps.map(g=>TapeJoin.request(g,primary.length,clips));
    events.push({event:'search',using:clips.length,state:state.state,restored:state.recovered,
      requests:state.requests.filter(Boolean).map(({start,end})=>[start,end])});
  };
  const needsMore=()=>!['review','intact','complete'].includes(state.state)&&state.requests.some(Boolean);
  const scan=async(names,role)=>{
    if(!needsMore()||!names.length)return;
    // Read every member of an approved tier before deciding, so a
    // conflicting copy in this tier cannot be hidden by the first match.
    for(const name of names)clips.push(await read(required[selected.indexOf(name)],role));
    evaluate();
  };
  evaluate();
  await scan(working,'working');
  await scan(reserve,'reserve');
  if(needsMore()&&previous!==null){
    const current=required[selected.indexOf(previous)];
    ok(typeof current.versions==='function','History is unavailable.');
    const versions=await current.versions();
    const older=versions.find(v=>v.version&&v.version!==current.version);
    events.push({event:'look-up-one-history',available:!!older});
    if(older){
      clips.push(await read(older,'prior'));
      evaluate();
    }
  }
  if(!clips.length)return {state:state.state,events,spent,requests:[],archive:null};
  const receipt=await StitchProof.build(primary,clips,state);
  const archive=new Uint8Array(await StitchProof.zip(receipt,primary,clips,state.output).arrayBuffer());
  const entry=await TapeArchive.open(archive);
  await TapeArchive.confirm(entry,TapeJoin.run(entry.primary,entry.clips,entry.ranges));
  events.push({event:'replay',ok:true});
  return {state:state.state,events,spent,requests:state.requests.filter(Boolean),receipt,archive};
}
async function cli(){
  const {values:v}=parseArgs({options:{
    via:{type:'string',default:'folder'},folder:{type:'string'},target:{type:'string'},
    copy:{type:'string',multiple:true},reserve:{type:'string',multiple:true},
    previous:{type:'string'},out:{type:'string'},budget:{type:'string'}
  }});
  ok(['folder','box'].includes(v.via)&&v.folder&&v.target&&v.out,'Choose a folder, target and output directory.');
  const source=await provider({via:v.via,folder:v.folder,history:!!v.previous});
  const run=await recover({source,target:v.target,working:v.copy||[],reserve:v.reserve||[],
    previous:v.previous??null,budget:v.budget===undefined?limit:Number(v.budget)});
  // A fresh local directory prevents an accidental overwrite. A case
  // contains private normalized audio, even with generic filenames.
  await mkdir(v.out,{mode:0o700});
  if(run.archive)await writeFile(join(v.out,'case.zip'),run.archive,{flag:'wx',mode:0o600});
  const report={state:run.state,bytes:run.spent,events:run.events,requests:run.requests};
  await writeFile(join(v.out,'decisions.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  cli().catch(()=>{console.error('Scan stopped. Check the provider, selected WAVs, read allowance and unused output directory.');process.exitCode=1;});
}
