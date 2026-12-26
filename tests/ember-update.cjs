'use strict';
// Upgrade an installed build using the actual manifests of both releases.
// FROM_SMOOTH=1 installs the convoy over the mobile graphics release.
// FROM_SIGNAL=1 checks the mobile rendering update with all three recordings.
// FROM_BLOOM=1 checks the update from the defense counter to Finn and the lighthouse.
// FROM_TAPES=1 carries all three recordings and the playback order into Bloom.
// FROM_PRISM=1 upgrades the single recording to the three-slot release.
// Use FROM_<ID>=1 for another entry below. The default starts with SKY.
// Requires Git history. The server only serves resources listed by the game.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),prefix='/eclipse-blades/';
const upgrades=[
  ['smooth','e2e74c425e3edc1187a47449e1e15832cf44698f',58,{spark:2,bud:1,fog:2,wick:2,dawn:1},'convoy','finn','lighthouse'],
  ['signal','68c0e4776b1bf724acfedf7882fc11830740c7fa',58,{spark:2,bud:2,horn:1,fog:2,wick:2,dawn:1},'signal','finn','lighthouse'],
  ['bloom','923fd9dd08ad7d422c322b5a7c386ee7b0184852',57,{spark:2,quick:2,charge:1,facet:2,gleam:1,bud:2,horn:2,blossom:1},'signal','finn','lighthouse'],
  ['tapes','39dd39792d4a5f5d1c9244662cf7f4b3b9bae4fc',55,{spark:2,spice:2,stir:2,heat:1,facet:2,tumble:2,gleam:1},'bloom','mira','lotus'],
  ['prism','bbeff3eeb20c7195365cb18281b55f38fa547504',55,{spark:2,spice:2,stir:2,heat:1,facet:2,tumble:2,gleam:1},'prism','ameta','geode'],
  ['guide','7c8d39766e8bdfd19f08fc79a1c2a19a9352c5f8',53,{spark:2,leap:2,spice:2,stir:2,heat:1},'prism','ameta','geode'],
  ['kitchen','9e545b7fd6f79fb8f26d85e3ff7464ecf144b011',53,{spark:2,leap:2,spice:2,stir:2,heat:1},'kitchen','rosa','bistro'],
  ['toybox','7d12ff502fdc637b39e70c144b34bce5bb9079dd',51,{spark:2,bigtop:2,aftershock:2,mural:2,boxing:2,followup:1,bats:2,ruins:2,drain:1,windup:2,punch:2,leap:1},'kitchen','rosa','bistro'],
  ['nocturne','b9dea102ddc6de7d41d493b2c177afcb47393a4c',49,{spark:2,bigtop:2,aftershock:2,mural:2,boxing:2,followup:1,bats:2,ruins:2,drain:1},'toybox','nina','workshop'],
  ['street','4461c5cfdcaa6cd7b00adecbeef9285631f3387d',47,{spark:2,bigtop:2,trail:2,skip:2,aftershock:2,beetle:2,bite:2,sunrise:1,mural:2,boxing:2,followup:1},'nocturne','eliza','castle'],
  ['nile','cb1f4b9a28805c2947b9cf85602b5b2401a91d03',45,{spark:2,bigtop:2,trail:2,skip:2,aftershock:2,beetle:2,bite:2,sunrise:1},'street','zoe','yard'],
  ['olympus','f74c27998aea070fbec378738fd903dae811d691',43,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,glimmer:2,breaker:2,bubble:2,bullseye:2,takedown:2,horizon:2,jade:2,lion:2,spire:2,quick:2,charge:2,stampede:2,bolt:2,aftershock:1},'olympus','rhea','summit'],
  ['west','6c6bfa674a607a258723dc108a4204ea1c2fd717',41,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,glimmer:2,breaker:2,bubble:2,bullseye:2,takedown:2,horizon:2,jade:2,lion:2,spire:2,quick:2,charge:2,stampede:1},'olympus','rhea','summit'],
  ['dragon','94e652c1c691a98b7b8f777659200b6745e26a9a',39,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,glimmer:2,breaker:2,bubble:2,bullseye:2,takedown:2,horizon:2,jade:2,lion:2,spire:1},'west','jess','canyon'],
  ['orbit','5e295d05ff69f99d2ab0b5e6f2365705440080f6',37,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,glimmer:2,breaker:2,bubble:2,bullseye:2,takedown:2,horizon:1},'dragon','lin','bamboo'],
  ['depths','9120df20304099d00b6797fc70e2d3dbccc96325',35,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,glimmer:2,breaker:2,bubble:1},'orbit','vega','launch'],
  ['hunt','3dac7d6f965fcbdb20157914a677ddb46cd8904c',33,{spark:2,bigtop:2,trail:2,skip:2,swoop:2,talon:2,ambush:1},'depths','mari','reef'],
  ['fleet','d4281f7b0a52d5455babd06d2fdf5e2ac8fc279d',31,{spark:2,bigtop:2,spin:2,trail:2,skip:2,breakwater:1},'hunt','yara','canopy'],
  ['fox','61f1ef2ad7077e21df327bedc2990a4708e33b9e',29,{spark:2,bigtop:2,spin:2,trail:2,bell:1},'fleet','kess','flagship'],
  ['steam','ad5896d6370243c2e47e807e2c2d101709db7665',27,{spark:2,bigtop:2,spin:2,buffer:1},'fox','aya','shrine'],
  ['circus','68ee85d09f904a00c409f1320a215c972b1a5014',25,{spark:2,skid:2,bigtop:2,ace:1},'steam','ruta','depot'],
  ['neon','5fcb0de60a740d579a8509db70869473c57679d4',23,{spark:2,tow:2,skid:2,circuit:1},'circus','lyra','ring'],
  ['north','91af89deca891104a7c70ddb8c8a42cca3c8a67e',21,{spark:2,rhythm:2,tow:2,cleave:1},'neon','kira','neon'],
  ['sands','95a7ac6ba16dbfb4a88821367d7f669072838819',19,{spark:2,kiln:2,rhythm:2,grains:1},'north','siv','fjord'],
  ['ember','1fd1d463efae687d31ff3f8fc2385d8f79283830',17,{flight:2,kiln:2,graft:1},'sands','zar','sungate'],
  ['sky','33f582c80bafb4b573dcf82e6f11fcc4058a8526',15,{spark:2,flight:2,glass:1},'ember','magn','caldera']
];
const [selected,previous,count,progress,next,hero,stage]=upgrades.find(([id])=>
  process.env['FROM_'+id.toUpperCase()]==='1') || upgrades.at(-1);
const cycle=['tapes','bloom','signal','smooth'].includes(selected);
const priorRoute=selected==='smooth'?'signal':selected==='tapes'?'prism':selected==='guide'?'kitchen':selected;
const slots=cycle || selected==='prism';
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
    // Some builds have the same roster. Check the script the worker served.
    const reloadPack=async pack=>{
      if (!slots) return p.reload();
      const [app]=await Promise.all([
        p.waitForResponse(r=>new URL(r.url()).pathname===prefix+'app.js'),p.reload()
      ]);
      assert.ok(app.fromServiceWorker());
      assert.equal(app.headers()['x-eclipse-hash'],pack.files.find(f=>f.url==='app.js').hash);
    };
    const install=async label=>{
      await tap('offline');
      const button=p.locator('[data-do="offline:save"]');
      await button.waitFor();
      assert.equal((await button.innerText()).toLowerCase(),label);
      await button.tap();
      await p.locator('.packBody').filter({hasText:'Игра сохранена'}).waitFor();
    };
    await p.goto('http://127.0.0.1:'+server.address().port+prefix);
    await p.evaluate(({selected,progress})=>{
      save.storm=progress;
      save.trialRoute=selected;
      save.padStick=true;
      save.padSlide=true;
      if (selected==='olympus') save.jumpBuffer=true;
      if (selected==='prism') {
        save.started=true;
        save.chapter=2;
        save.resume={chapter:2,chapterId:chapters[2].id,line:2,battle:false};
        save.records=[3,6,4];
      }
      persist();
    },{selected:priorRoute,progress});
    // The previous release can already record a take. Make it with touch
    // before installing, then compare every step after the offline upgrade.
    let original,recordings;
    const story=()=>p.evaluate(()=>[save.started,save.chapterId,save.resume,save.records]);
    const checkpoint=slots && await story();
    if (selected==='guide' || slots) {
      await p.evaluate(()=>{location.hash='#training/record';});
      await tap('newRecord');
      await p.locator('.pad0 .light').tap();
      await p.waitForFunction(()=>save.recordTape?.length===480);
      if (cycle) {
        for (const [i,key] of [[1,'heavy'],[2,'special']]) {
          await tap('recording');await tap('recordSlot:'+i);
          await tap('newRecord');
          await p.waitForFunction(()=>match.recordPhase==='wait' && !dialog);
          await p.locator('.pad0 .'+key).tap();
          await p.waitForFunction(i=>recordingAt(save,i)?.length===480,i);
          assert.equal(await p.evaluate(([i,k])=>!!recordingInput(recordingAt(save,i)[0])[k],[i,key]),true);
        }
        await tap('recording');await tap('recordMode:cycle');await tap('playRecord');
        await p.waitForFunction(()=>match.recordLoop && match.recordSlot===2 && !dialog);
        recordings=await p.evaluate(()=>[save.recordTape,save.recordTape2,save.recordTape3]);
      }
      original=await p.evaluate(()=>[save.recordTape,save.lastTraining]);
      assert.equal(await p.evaluate(()=>recordingInput(save.recordTape[0]).light),true);
      await tap('pause');await tap('home');
    }
    await install('сохранить');
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(downloads.length,previousPack.files.length);
    downloads.length=0;
    revision=currentPack;
    await reloadPack(previousPack);
    await p.waitForSelector('html.packUpdate');
    assert.equal(await p.evaluate(()=>heroes.length),count);
    assert.deepEqual(downloads,[]);
    await install('обновить');
    assert.deepEqual(downloads.sort(),changes.map(f=>f.url).sort());
    await Promise.all([p.waitForEvent('load'),p.locator('.packBody [data-do="close"]').tap()]);
    online=false;
    await p.context().setOffline(true);
    await reloadPack(currentPack);
    await tap('storm');
    assert.deepEqual(await p.evaluate(()=>[route.id,save.storm,save.padStick,save.padSlide]),[priorRoute,progress,true,true]);
    if (slots) assert.match(await p.locator('.starCount').innerText(),/2\s*\/\s*3/);
    if (selected==='olympus') {
      assert.equal(await p.evaluate(()=>save.jumpBuffer),true);
      await tap('home');
      await tap('training');
      for (const [kind,query] of [['hero','громовержец'],['stage','вершина']]) {
        if (kind==='stage') await tap('arena');
        await tap('find:'+kind);
        await p.locator('.finder input').fill(query);
        await p.locator('.finderResults button').tap();
      }
      await tap('battle');
    } else {
      await tap('route:'+next);
      await tap('trial:0');
    }
    await p.waitForFunction(()=>view==='fight' && match.clock>0);
    assert.deepEqual(await p.evaluate(()=>[match.f[0].hero.id,arenas[match.arena].id,ready(art[match.f[0].hero.sheet]),ready(art[arenas[match.arena].art])]),
      [hero,stage,true,true]);
    if (priorRoute==='kitchen' || slots) {
      await tap('pause');await tap('home');
      if (original) {
        assert.deepEqual(await p.evaluate(()=>[save.recordTape,save.lastTraining]),original);
      } else {
        await p.evaluate(()=>{location.hash='#training/record';});
        await tap('newRecord');
        await p.locator('.pad0 .light').tap();
        await p.waitForFunction(()=>save.recordTape?.length===480);
      }
      await reloadPack(currentPack);
      await tap('training');await tap('trainingReplay');
      await p.waitForFunction(()=>match?.recordPhase==='play' && match.f[0].hp<100);
      assert.deepEqual(await p.evaluate(()=>[match.f[1].hero.id,save.storm,save.padStick,save.padSlide]),['shen',progress,true,true]);
      console.log(original?'Pre-upgrade recording preserved and replayed offline':'Recorded and replayed after an offline reload');
      if (cycle) {
        for (const i of [2,0,1,2]) {
          await p.waitForFunction(i=>match.recordPhase==='play' && match.recordSlot===i,i);
          assert.deepEqual(await p.evaluate(()=>[match.recordLoop,match.recordTape]),[true,recordings[i]]);
        }
        assert.deepEqual(await p.evaluate(()=>[save.recordTape,save.recordTape2,save.recordTape3]),recordings);
        assert.deepEqual(await p.evaluate(()=>[navigator.onLine,save.recordSlot,save.lastTraining,save.trialRoute]),
          [false,2,original[1],next]);
        assert.deepEqual(await story(),checkpoint);
        console.log('All three recordings preserved and replayed offline in order 3, 1, 2, 3. Campaign intact.');
      } else if (slots) {
        const [first,{player,enemy,stage}]=original;
        const setup=()=>p.evaluate(()=>[match.f[0].hero.id,match.f[1].hero.id,arenas[match.arena].id]);
        assert.deepEqual(await setup(),[player,enemy,stage]);
        assert.deepEqual(await p.evaluate(()=>[match.recordSlot,match.recordTape,!!save.recordTape2]),[0,first,false]);
        await tap('recording');
        await tap('recordSlot:1');
        await tap('newRecord');
        await p.waitForFunction(()=>match.recordPhase==='wait' && !dialog);
        await p.locator('.pad0 .heavy').tap();
        await p.waitForFunction(()=>save.recordTape2?.length===480);
        const second=await p.evaluate(()=>save.recordTape2);
        assert.notDeepEqual(second,first);
        assert.equal(await p.evaluate(()=>recordingInput(save.recordTape2[0]).heavy),true);
        assert.deepEqual(await p.evaluate(()=>[save.recordSlot,save.lastTraining.recordSlot,save.recordTape]),[1,1,first]);
        await reloadPack(currentPack);
        await tap('training');await tap('trainingReplay');
        await p.waitForFunction(()=>match?.recordPhase==='play' && match.f[0].hp<100);
        assert.deepEqual(await setup(),[player,enemy,stage]);
        assert.deepEqual(await p.evaluate(()=>[navigator.onLine,save.recordSlot,match.recordSlot,save.recordTape,
          save.recordTape2,match.recordTape,save.storm,save.trialRoute]),[false,1,1,first,second,second,progress,priorRoute]);
        assert.deepEqual(await story(),checkpoint);
        console.log('Offline second take replayed with the original fighters. First take, stars and campaign intact.');
      }
    }
    assert.deepEqual(errors,[]);
    console.log(selected+' → current, old stars, joystick and offline fight OK.',
      downloads.length,'updated files,',changes.reduce((sum,file)=>sum+file.bytes,0),'bytes');
  } finally {
    await b.close();
    server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
