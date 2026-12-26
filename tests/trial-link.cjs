'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url=process.env.GAME_URL||'http://127.0.0.1:4173/';
    const tap=name=>p.locator('[data-do="'+name+'"]').first().tap();
    const state=()=>p.evaluate(()=>[view,route.id,save.trialRoute,save.storm]);
    await p.goto(url+'#trials/fleet');
    await p.waitForSelector('[data-do="route:fleet"][aria-pressed=true]');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    assert.equal(await p.evaluate(()=>location.hash),'');
    await p.evaluate(()=>{save.storm.bigtop=2;activate('route:circus')});
    await p.reload();
    assert.deepEqual(await state(),['home','circus','circus',{bigtop:2}]);
    await p.goto(url+'#trials/fleet');
    await p.waitForSelector('[data-do="route:fleet"][aria-pressed=true]');
    assert.deepEqual(await state(),['storm','fleet','circus',{bigtop:2}]);
    await tap('trial:0');
    await p.waitForSelector('.battleTools');
    assert.deepEqual(await p.evaluate(()=>[match.trial.id,match.f[0].hero.id]),['skip','kess']);
    await tap('pause');await tap('home');
    await p.goto(url+'#trials/fox');
    await p.waitForSelector('[data-do="route:fox"][aria-pressed=true]');
    assert.deepEqual(await state(),['storm','fox','circus',{bigtop:2}]);
    await tap('trial:0');
    await p.waitForSelector('.battleTools');
    assert.deepEqual(await p.evaluate(()=>[match.trial.id,match.f[0].hero.id]),['trail','aya']);
    await tap('pause');await tap('home');
    await p.goto(url+'#trials/steam');
    await p.waitForSelector('[data-do="route:steam"][aria-pressed=true]');
    assert.deepEqual(await state(),['storm','steam','circus',{bigtop:2}]);
    await tap('trial:0');
    await p.waitForSelector('.battleTools');
    await p.evaluate(()=>{location.hash='#trials/circus'});
    await p.waitForFunction(()=>match.clock>.15);
    assert.deepEqual(await p.evaluate(()=>[view,route.id,match.trial.id,match.f[0].hero.id]),
      ['fight','steam','spin','ruta']);
    await p.goto(url+'#trials/unknown');
    await p.reload();
    assert.deepEqual(await state(),['home','circus','circus',{bigtop:2}]);
    assert.deepEqual(errors,[]);
    console.log('Shared link, saved route, locked levels and active fight OK');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
