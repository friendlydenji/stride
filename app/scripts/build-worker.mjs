import {readFile,readdir,mkdir,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=path.join(root,'dist'),assets={};
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.json':'application/json; charset=utf-8'};
async function collect(directory,prefix=''){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  if(entry.name==='server'||entry.name==='.openai'||entry.name.startsWith('.'))continue;
  const relative=prefix+entry.name,absolute=path.join(directory,entry.name);
  if(entry.isDirectory())await collect(absolute,relative+'/');
  else if(entry.isFile()){
   const type=types[path.extname(entry.name)];if(!type)throw Error('Unsupported public asset: '+relative);
   assets['/'+relative]={type,data:(await readFile(absolute)).toString('base64')};
  }
 }
}
await collect(dist);
if(!assets['/index.html']||!assets['/app.mjs'])throw Error('Missing web app assets');
const manifest=JSON.parse(await readFile(path.join(root,'.openai/hosting.json'),'utf8'));
if(manifest.static)throw Error('Worker hosting manifest must omit static');
await mkdir(path.join(dist,'server'),{recursive:true});
await build({entryPoints:[path.join(root,'worker/index.mjs')],outfile:path.join(dist,'server/index.js'),bundle:true,platform:'browser',format:'esm',target:'es2022',define:{__STRIDE_ASSETS__:JSON.stringify(assets)},minify:true,legalComments:'none'});
await mkdir(path.join(dist,'.openai'),{recursive:true});await copyFile(path.join(root,'.openai/hosting.json'),path.join(dist,'.openai/hosting.json'));
console.log('Built Worker with '+Object.keys(assets).length+' embedded static assets and secure, unconfigured-by-default Strava routes.');
