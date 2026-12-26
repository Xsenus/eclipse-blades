'use strict';
// Run node tools/offline.cjs after changing the site, before deploying Pages.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file));
const hash=data=>createHash('sha256').update(data).digest('hex');
const scripts=[...read('index.html').toString().matchAll(/<script\b[^>]*?src=["'](?:\.\/)?([^"']+)["']/g)].map(m=>m[1]);
const assets=fs.readdirSync(path.join(root,'assets'),{recursive:true})
  .filter(file=>/\.(webp|mp3|png|ttf|woff2?)$/i.test(file))
  .map(file=>'assets/'+file.split(path.sep).join('/'));
const files=['index.html','style.css','manifest.webmanifest',...scripts,...assets].sort().map(url=>{
  const data=read(url);
  return {url,bytes:data.length,hash:hash(data)};
});
const version=hash(JSON.stringify(files));
const bytes=files.reduce((sum,file)=>sum+file.bytes,0);
fs.writeFileSync(path.join(root,'offline.json'),JSON.stringify({version,bytes,files},null,2)+'\n');
console.log(files.length,'files,',bytes,'bytes, version',version);
