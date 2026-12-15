import {readFile, readdir, writeFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const {version} = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const entries = (await readdir(dist, {withFileTypes: true})).filter(entry => entry.isFile()).map(entry=>entry.name);
const references = /((?:\.\.\/dist\/|\.\/)[\w-]+\.(?:mjs|css))(?:\?v=[\d.]+)?(?=["'])/g;
for (const name of ['dist/index.html','native/entry.mjs',...entries.filter(file=>file.endsWith('.mjs')).map(file=>'dist/'+file)]) {
  const file = new URL(name, root);
  const source = await readFile(file, 'utf8');
  const updated = source.replace(references, '$1?v='+version);
  if (updated !== source) await writeFile(file, updated);
}

const files = entries.filter(name=>/\.(?:mjs|css|webmanifest|svg)$/.test(name)).sort();
const icons = (await readdir(new URL('icons/',dist))).filter(name=>name.endsWith('.png')).sort();
const fonts=(await readdir(new URL('fonts/',dist))).filter(name=>name.endsWith('.woff2')).sort();
const shell = ['./','./index.html',...files.map(name=>'./'+name+(/\.(mjs|css)$/.test(name)?'?v='+version:'')),...icons.map(name=>'./icons/'+name),...fonts.map(name=>'./fonts/'+name)];
const sw = new URL('sw.js', dist);
const source = await readFile(sw, 'utf8');
const updated = source.replace(/^const CACHE=.*\nconst SHELL=.*$/m,
  'const CACHE='+JSON.stringify('stride-shell-'+version)+';\nconst SHELL='+JSON.stringify(shell)+';');
if (updated !== source) await writeFile(sw, updated);
