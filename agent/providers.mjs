import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir, readFile, stat} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

export const MAX_BYTES=12*1024*1024;
export const privateFolder=/^[1-9][0-9]{0,24}$/;
const cleanPart=s=>/^[a-zA-Z0-9._-]{1,100}$/.test(s) && !['.','..'].includes(s);
const httpError=(code)=>Object.assign(new Error('Connector request failed (HTTP '+code+').'),{status:code});

export function verifyGateway(service,base) {
  if (!['github','box','custom_api'].includes(service)) throw Error('Unsupported connector.');
  const u=new URL(base);
  const prefix='/v1/gateway/'+service+'/';
  const id=u.pathname.slice(prefix.length).replace(/\/$/,'');
  if(u.origin!=='http://sprite.internal' || u.username || u.password || u.search || u.hash ||
      !u.pathname.startsWith(prefix) || !cleanPart(id)) throw Error('Unexpected Sprites gateway address.');
  return u.origin+prefix+id;
}
export async function discover(service,query=service) {
  if(!['github','box','custom_api'].includes(service)) throw Error('Unsupported connector.');
  if(query!==service && !(service==='custom_api'&&query==='darntape-reply'))throw Error('Unexpected connector name.');
  let match;
  try {
    const {stdout}=await promisify(execFile)('sprite-env',['connectors','find',query],
      {timeout:10000,maxBuffer:1024*1024});
    match=JSON.parse(stdout);
  } catch { throw Error('Run inside a Sprite with sprite-env, or use the local demo.'); }
  if(match.match!=='connected') throw Error('Grant this Sprite access to the '+service+' connector first.');
  return verifyGateway(service,match.connector.gateway_base_url);
}
async function bounded(response,max) {
  if (Number(response.headers.get('content-length'))>max) {
    await response.body?.cancel(); throw Error('Connector response over the size limit.');
  }
  const parts=[];let n=0;
  for await (const chunk of response.body) {
    n+=chunk.byteLength;
    if (n>max) throw Error('Connector response over the size limit.');
    parts.push(chunk);
  }
  return Buffer.concat(parts,n);
}
// The provider's own credential never enters this process. Redirects (even
// signed ones) are refused. The gateway must return bytes itself.
export function transport(service,base,request=fetch) {
  const gateway=verifyGateway(service,base);
  async function read(path,accept,max) {
    if(!path.startsWith('/') || /[\\\r\n#]/.test(path) || !new URL(gateway+path).href.startsWith(gateway+'/'))
      throw Error('Invalid gateway path.');
    for(let attempt=0;attempt<3;attempt++) {
      const response=await request(gateway+path,{method:'GET',redirect:'manual',
        headers:{accept},signal:AbortSignal.timeout(18000)});
      if(response.status===200) return bounded(response,max);
      await response.body?.cancel();
      if([202,429,502,503].includes(response.status) && attempt<2) {
        const seconds=Number(response.headers.get('retry-after')) || 1;
        if(seconds>5) throw httpError(response.status);
        await delay(Math.max(300,seconds*1000));continue;
      }
      throw httpError(response.status);
    }
  }
  return {
    json: async path=>JSON.parse((await read(path,'application/json',2*1024*1024)).toString('utf8')),
    audio: (path,limit=MAX_BYTES)=>read(path,service==='github'?'application/vnd.github.raw+json':'application/octet-stream',Math.min(MAX_BYTES,limit))
  };
}
export function local(path) {
  return {
    kind:'folder',async list() {
      const files=(await readdir(path,{withFileTypes:true})).filter(f=>f.isFile() && /\.wav$/i.test(f.name));
      if(files.length>128) throw Error('Use a smaller folder.');
      return Promise.all(files.map(async f=>{
        const file=join(path,f.name),meta=await stat(file);
        return {name:f.name,size:meta.size,version:null,read:async limit=>{
          if((await stat(file)).size>limit) throw Error('Recording over budget.');
          return readFile(file);
        }};
      }));
    }
  };
}
export function github(repo,folder,net) {
  const parts=repo.split('/');
  if(parts.length!==2 || !parts.every(cleanPart) || !folder.split('/').every(cleanPart)) throw Error('Expected owner/repo and a relative folder.');
  const prefix='/repos/'+repo+'/contents/'+folder;
  return {
    kind:'github', namespace:repo+'/'+folder,
    async list() {
      const entries=await net.json(prefix);
      if(!Array.isArray(entries)||entries.length>128) throw Error('Use a GitHub folder with at most 128 entries.');
      return entries.filter(f=>f.type==='file' && cleanPart(f.name) && /\.wav$/i.test(f.name)).map(f=>{
        if(!/^[0-9a-f]{40,64}$/.test(f.sha)) throw Error('Bad blob identifier.');
        return {name:f.name,size:f.size,version:f.sha,read:limit=>net.audio(prefix+'/'+f.name,limit)};
      });
    }
  };
}
export function box(folder,net,history=false) {
  if(!privateFolder.test(folder)) throw Error('Use a dedicated Box subfolder ID, never the root.');
  const entry=(f,revision)=>{
    if(!privateFolder.test(String(f.id)) || (revision && !privateFolder.test(String(revision.id)))) throw Error('Invalid Box file ID.');
    const name=revision?'version-'+revision.id+'-'+f.name:f.name;
    const v=revision?.id || f.file_version?.id;
    if(v && !privateFolder.test(String(v))) throw Error('Invalid Box version.');
    const suffix=revision?'?version='+revision.id:'';
    return {name,size:revision?.size??f.size,version:v?String(v):null,
      read:limit=>net.audio('/2.0/files/'+f.id+'/content'+suffix,limit),
      ...(history && !revision?{versions:async()=>{
        const rows=await net.json('/2.0/files/'+f.id+'/versions?limit=8&fields=id,size,trashed_at');
        return rows.entries.filter(r=>!r.trashed_at).slice(0,8).map(r=>entry(f,r));
      }}:{})};
  };
  return {
    kind:'box', namespace:folder,
    async list() {
      const rows=await net.json('/2.0/folders/'+folder+'/items?limit=129&fields=type,id,name,size,file_version');
      if(!Array.isArray(rows.entries)||rows.total_count>128||rows.entries.length>128) throw Error('Choose a dedicated Box folder with at most 128 items.');
      return rows.entries.filter(f=>f.type==='file' && typeof f.name==='string' && /\.wav$/i.test(f.name)).map(f=>entry(f));
    }
  };
}
export async function provider({via,folder,repo,history=false}) {
  if(via==='folder') return local(folder);
  const net=transport(via,await discover(via));
  return via==='github'?github(repo,folder,net):box(folder,net,history);
}
