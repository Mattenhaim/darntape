// The agent asks only for the missing, bounded interval. Fly supplies a
// link locator via the official Custom API connector's URL-path mode.
// A GitHub unlisted link is public to anyone with its URL. This adapter
// deliberately accepts just the pinned synthetic Hack-mas example.
import {discover,transport,local} from './providers.mjs';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';

export const replyName='old-phone.wav';
export const replySize=124844;
export const replyHash='1c52cd4a950390644a2d4e5dd34928f878063dbf04c32d615ac6f2f4e5180ec7';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const valid=bytes=>bytes?.length===replySize&&hash(bytes)===replyHash;
const fail=()=>{throw Error('Unverified DarnTape excerpt. The archive stays unchanged.')};
export async function fetchReply(revision,net) {
  if(!/^[0-9a-f]{40}$/.test(revision))throw Error('The shared reply needs a pinned revision.');
  const gateway=net??transport('custom_api',await discover('custom_api','darntape-reply'));
  const result=await gateway.json('/'+revision);
  const item=result?.files?.['DarnTape-reply.json'];
  if(item?.truncated||typeof item?.content!=='string'||item.content.length>170000)fail();
  let payload;
  try{payload=JSON.parse(item.content);}catch{fail();}
  if(payload?.format!=='darntape/reply/1'||payload.name!==replyName||payload.sha256!==replyHash||
     typeof payload.wav!=='string'||payload.wav.length!==4*Math.ceil(replySize/3))fail();
  const bytes=Buffer.from(payload.wav,'base64');
  if(!valid(bytes)||bytes.toString('base64')!==payload.wav)fail();
  return bytes;
}
export function replySource(folder,revision,net) {
  const localSources=local(folder);
  return {kind:'custom_api',async list(){
    const home=(await localSources.list()).filter(f=>f.name!==replyName).map(f=>({...f,via:'folder'}));
    // This virtual file must be fetched through the connector or verified
    // cache. Deliberately discard any bundled copy with the same name.
    home.push({name:replyName,size:replySize,via:'custom_api',read:limit=>{
      if(limit<replySize)throw Error('Excerpt exceeds budget.');
      return fetchReply(revision,net);
    }});
    return home;
  }};
}
// Supply a preview to the browser even when this particular file is absent
// from the Sprite disk at deployment. Cache only content that matched the pin.
export function previewReply(revision,cacheDir,net) {
  let active;
  async function fetchVerified(){
    const path=cacheDir?join(cacheDir,'custom_api-'+replyHash+'.wav'):null;
    if(path){
      try{const bytes=await readFile(path);if(valid(bytes))return bytes;}catch(e){if(e.code!=='ENOENT')throw e;}
    }
    const bytes=await fetchReply(revision,net);
    if(path){
      await mkdir(cacheDir,{recursive:true,mode:0o700});
      await writeFile(path,bytes,{mode:0o600});
    }
    return bytes;
  }
  let retryAfter=0;
  return ()=>{
    if(retryAfter>Date.now())throw Error('Excerpt unavailable.');
    if(!active)active=fetchVerified().catch(e=>{active=null;retryAfter=Date.now()+30000;throw e;});
    return active;
  };
}
