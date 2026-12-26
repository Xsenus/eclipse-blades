'use strict';
// Upgrade an installed build using the actual manifests of both releases.
// Use FROM_NORTH=1, FROM_SANDS=1 or FROM_EMBER=1 to exercise the next release in the same harness.
// Requires Git history. The server only serves resources listed by the game.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),prefix='/eclipse-blades/';
const fromNorth=process.env.FROM_NORTH==='1';
const fromSands=process.env.FROM_SANDS==='1';
const fromEmber=process.env.FROM_EMBER==='1';
const previous=fromNorth?'91af89deca891104a7c70ddb8c8a42cca3c8a67e':fromSands?'95a7ac6ba16dbfb4a88821367d7f669072838819':fromEmber?'1fd1d463efae687d31ff3f8fc2385d8f79283830':'33f582c80bafb4b573dcf82e6f11fcc4058a8526';
const before=file=>execFileSync('git',['show',previous+':'+file],{cwd:root,maxBuffer:16*1024*1024});
const after=file=>fs.readFileSync(path.join(root,file));
const previousPack=JSON.parse(before('offline.json')),currentPack=JSON.parse(after('offline.json'));
const prior=new Map(previousPack.files.map(f=>[f.url,f.hash]));
const changes=currentPack.files.filter(f=>prior.get(f.url)!==f.hash);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf',
  '.webp':'image/webp','.mp3':'audio/mpeg','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json'};
let revision=previousPack,online=true;
const downloads=[];
const server=http.createServer((req,res)=>{
  if (!online) return req.socket.destroy();
  const url=new URL(req.url,'http://localhost');
  const file=url.pathname.slice(prefix.length)||'index.html';
  if (!url.pathname.startsWith(prefix) || !['offline.json','offline-sw.js'].includes(file)
    && !revision.files.some(f=>f.url===file)) return res.writeHead(404).end();
  if (url.searchParams.has('offline-pack')) downloads.push(file);
  const body=revision===previousPack ? before(file):after(file);
  res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});
  res.end(body);
});
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const install=async label=>{
      await tap('offline');
      const button=p.locator('[data-do="offline:save"]');
      await button.waitFor();
      assert.equal((await button.innerText()).toLowerCase(),label);
      await button.tap();
      await p.locator('.packBody').filter({hasText:'Игра сохранена'}).waitFor();
    };
    await p.goto('http://127.0.0.1:'+server.address().port+prefix);
    const selected=fromNorth?'north':fromSands?'sands':fromEmber?'ember':'sky';
    const progress=fromNorth?{spark:2,rhythm:2,tow:2,cleave:1}:fromSands?{spark:2,kiln:2,rhythm:2,grains:1}:fromEmber?{flight:2,kiln:2,graft:1}:{spark:2,flight:2,glass:1};
    await p.evaluate(({selected,progress})=>{
      save.storm=progress;
      save.trialRoute=selected;
      save.padStick=true;
      persist();
    },{selected,progress});
    await install('сохранить');
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(downloads.length,previousPack.files.length);
    downloads.length=0;
    revision=currentPack;
    await p.reload();
    await p.waitForSelector('html.packUpdate');
    assert.equal(await p.evaluate(()=>heroes.length),fromNorth?21:fromSands?19:fromEmber?17:15);
    assert.deepEqual(downloads,[]);
    await install('обновить');
    assert.deepEqual(downloads.sort(),changes.map(f=>f.url).sort());
    await Promise.all([p.waitForEvent('load'),p.locator('.packBody [data-do="close"]').tap()]);
    online=false;
    await p.context().setOffline(true);
    await p.reload();
    await tap('storm');
    assert.deepEqual(await p.evaluate(()=>[route.id,save.storm,save.padStick]),[selected,progress,true]);
    await tap(fromNorth?'route:neon':fromSands?'route:north':fromEmber?'route:sands':'route:ember');
    await tap('trial:0');
    await p.waitForFunction(()=>view==='fight' && match.clock>0);
    assert.deepEqual(await p.evaluate(()=>[match.f[0].hero.id,arenas[match.arena].id,ready(art[match.f[0].hero.sheet]),ready(art[arenas[match.arena].art])]),
      fromNorth?['kira','neon',true,true]:fromSands?['siv','fjord',true,true]:fromEmber?['zar','sungate',true,true]:['magn','caldera',true,true]);
    assert.deepEqual(errors,[]);
    console.log(selected+' → current, old stars, joystick and offline fight OK.',
      downloads.length,'updated files,',changes.reduce((sum,file)=>sum+file.bytes,0),'bytes');
  } finally {
    await b.close();
    server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
