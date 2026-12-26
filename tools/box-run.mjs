// This runner needs only the agent code, PCM engine and published hashes.
// It cannot fall back to the demo files, to the gist, or to a user token.
import {readdir} from 'node:fs/promises';
import {tapeDir} from '../agent/archivist.mjs';
import {recoverFromBox} from '../agent/box-recovery.mjs';
const startedAt=new Date().toISOString();
try {
  const count=(await readdir(tapeDir)).filter(n=>/\.wav$/i.test(n)).length;
  if(process.argv.includes('--require-empty')&&count)throw Error('Remove local example WAVs from the test bundle.');
  const result=await recoverFromBox(process.env.DARN_BOX_FOLDER||'');
  process.stdout.write(JSON.stringify({...result,startedAt,finishedAt:new Date().toISOString(),bundledWavs:count})+'\n');
}catch(error){
  // Keep private paths, provider IDs and credentials out of terminal output.
  const safe=error.message?.match(/^(?:Connector request failed \(HTTP \d+\)\.|Expected the numeric ID of a private Box subfolder\.|Expected only the five DarnTape WAVs in this folder\.|The reserve copy has an unexpected length\.|Unexpected Box request or exhausted request budget\.|Remove local example WAVs from the test bundle\.|Run inside a Sprite with sprite-env, or use the local demo\.|Grant this Sprite access to the box connector first\.|Demo audio did not match its published checksum\.|Unexpected Sprites gateway address\.|Connector response over the size limit\.)$/);
  console.error('Box scan stopped.',safe?safe[0]:error.code==='ERR_ASSERTION'?'A repair invariant failed.':'Check the dedicated folder, connector grant and network.');
  process.exitCode=1;
}
