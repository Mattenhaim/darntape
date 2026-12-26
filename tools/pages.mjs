// Produce the independent static host. Preserve the original asset paths
// for old bookmarks and cached versions of the film and demo.
import {cp,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const dest=new URL('dist/pages/',root);
await mkdir(dest,{recursive:true});
await cp(new URL('site/',root),dest,{recursive:true});
execFileSync(process.execPath,[fileURLToPath(new URL('tools/portable.mjs',root)),
  fileURLToPath(new URL('index.html',dest)),'--pages'],{stdio:'inherit'});
await writeFile(new URL('.nojekyll',dest),'');
