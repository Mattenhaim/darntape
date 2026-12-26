import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=mkdtempSync(join(tmpdir(),'darntape-companion-'));
after(()=>rmSync(dist,{force:true,recursive:true}));
execFileSync(process.execPath,[join(root,'tools/companion.mjs'),dist]);
const published=join(dist,'public');
const read=p=>readFileSync(join(published,p),'utf8');
const names=['box','studio'];
const files=names.flatMap(n=>['index.html','watch/index.html','demo.mp4','poster.jpg','en.vtt','zh.vtt'].map(f=>n+'/'+f));
files.push('studio/DarnTape-1s.zip');

test('the companion only adds two directories, with the reviewed media and case',()=>{
  const tree=readdirSync(published,{recursive:true,withFileTypes:true})
    .filter(d=>d.isFile()).map(d=>join(d.parentPath,d.name).slice(published.length+1).replaceAll('\\','/'));
  assert.deepEqual(tree.sort(),files.sort());
  for(const [dest,src] of [
    ['box/demo.mp4','docs/box/DarnTape-Box.mp4'],
    ['studio/demo.mp4','review/studio/one-second.mp4'],
    ['studio/DarnTape-1s.zip','review/studio/DarnTape-1s.zip']
  ])assert.deepEqual(readFileSync(join(published,dest)),readFileSync(join(root,src)));
});

test('players work without network APIs and the online exercise is opt-in',()=>{
  for(const name of ['Box','Studio']){
    const local=readFileSync(join(dist,'DarnTape-'+name+'.html'),'utf8');
    const web=read(name.toLowerCase()+'/index.html');
    for(const doc of [web,local]){
      assert.match(doc,/connect-src 'none'/);
      assert.doesNotMatch(doc,/serviceWorker|\bfetch\s*\(|XMLHttpRequest|\.sprites\.app|<script[^>]+src=/);
    }
    assert.doesNotMatch(local,/href="(?!data:)|src="(?!data:)/);
    assert.match(web,/href="\.\.\/"/);
    assert.match(web,/href="watch\/"/);
    assert.match(web,/releases\/download\/studio-2026\/DarnTape-Companion\.zip/);
  }
  assert.match(read('studio/index.html'),/get\('case'\)==='reply'\)chooseVariant\('bridge'\)/);
  assert.match(read('box/index.html'),/href="\.\.\/studio\/\?case=reply"/);
  assert.match(read('studio/index.html'),/href="\.\.\/box\/"/);
});

test('films have local media, bilingual captions in range and links back to the exercise',()=>{
  const time=t=>t.split(':').reduce((v,n)=>v*60+Number(n),0);
  for(const slug of names){
    const film=read(slug+'/watch/index.html');
    assert.match(film,/playsinline controls poster="\.\.\/poster.jpg" src="\.\.\/demo.mp4"/);
    assert.ok(film.includes(slug==='studio'?'href="../?case=reply"':'href="../"'));
    assert.doesNotMatch(film,/%%[A-Z_]+%%|autoplay|\.sprites\.app/);
    const cues=['en','zh'].map(lang=>{
      assert.ok(film.includes('src="../'+lang+'.vtt" srclang="'+lang+'"'));
      const text=read(slug+'/'+lang+'.vtt');
      assert.ok(text.startsWith('WEBVTT'));
      const list=[...text.matchAll(/^([\d:.]+) --> ([\d:.]+)$/gm)].map(([,a,b])=>[time(a),time(b)]);
      assert.ok(list.length>=5);
      let previous=0;
      for(const [from,to] of list){
        assert.ok(from>=previous && to>from && to<=(slug==='box'?28:17));
        previous=to;
      }
      return list;
    });
    assert.deepEqual(...cues);
  }
});
