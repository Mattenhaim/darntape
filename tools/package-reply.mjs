// Only the bundled synthetic reply is allowed. This tool never publishes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {replyName,replySize,replyHash} from '../agent/reply.mjs';
const bytes=await readFile(new URL('../site/tapes/'+replyName,import.meta.url));
const digest=createHash('sha256').update(bytes).digest('hex');
if(bytes.length!==replySize||digest!==replyHash)throw Error('This tool only accepts the synthetic example.');
const payload={format:'darntape/reply/1',name:replyName,sha256:digest,wav:bytes.toString('base64')};
await mkdir('dist',{recursive:true});
await writeFile('dist/DarnTape-reply.json',JSON.stringify(payload)+'\n');
console.log('Wrote the 3.9-second example to dist/DarnTape-reply.json. No upload performed.');
