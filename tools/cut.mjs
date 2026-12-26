// Authoring utility. The clean source is deliberately not part of the app.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import '../site/wav.js';
const {read,write,RATE}=globalThis.TapeWav;
const input=read(readFileSync(process.argv[2]));
if(input.length!==RATE*20) throw Error('Use the 20-second, 16 kHz mono reference.');
const damaged=input.slice();
const hash=b=>createHash('sha256').update(b).digest('hex');
const cuts=[[2.8,5],[8.5,11.2],[14,16.1]];
for (const [a,b] of cuts) {
  let start=Math.round(a*RATE),end=Math.round(b*RATE);
  while (!input[start-1] || !input[end]) {start++;end++;}
  damaged.fill(0,start,end);
}
const clips={
  'mom.wav':damaged,
  'laptop.wav':input.slice(9757,132008),
  'inbox.wav':input.slice(99237,223172),
  'old-phone.wav':input.slice(182317,313886),
  'party.wav':input.slice(15781,109360).reverse(),
};
const digests={};
for (const [name,pcm] of Object.entries(clips)) {
  const bytes=write(pcm);
  digests[name]=hash(bytes);
  writeFileSync(new URL('../site/tapes/'+name,import.meta.url),bytes);
}
writeFileSync(new URL('../site/tapes/digests.json',import.meta.url), JSON.stringify({sources:digests,heldOut:hash(write(input))},null,2)+'\n');
console.log('Wrote five damaged or partial tapes. Original withheld.');
