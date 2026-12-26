'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (!r.ok() && r.url().includes('/assets/')) errors.push(r.url());});
    p.setDefaultTimeout(15000);
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+name+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    const ready=async()=>{
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all(Array.from(document.images,i=>i.decode()));
        for(const el of document.querySelectorAll('.trial,.panel.result,header,footer,.menu button')) {
          const rect=el.getBoundingClientRect();
          if (rect.left<0 || rect.top<0 || rect.right>innerWidth+1 || rect.bottom>innerHeight+1 || el.scrollHeight>el.clientHeight+1)
            throw Error('Clipped '+innerWidth+' '+el.className+' '+el.innerText);
        }
      });
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const resume={chapter:2,line:1,battle:false};
    await p.evaluate(r=>localStorage.setItem('eclipse-v1',JSON.stringify({resume:r,chapter:2,records:[2,3,4]})),resume);
    await p.reload();
    for(const [width,height] of [[320,568],[568,320],[844,390],[1280,720],[390,844]]) {
      await p.setViewportSize({width,height});
      await ready();await shot('menu');
      await tap('storm');
      await tap('route:storm');
      await ready();await shot('route');
      assert.equal(await p.locator('.trial:disabled').count(),2);
      await p.evaluate(()=>activate('trial:2'));
      assert.equal(await p.evaluate(()=>view),'storm');
      await tap('home');
    }
    const battle=async i=>{
      await p.waitForSelector('.battleTools');
      assert.deepEqual(await p.evaluate(()=>[match.trial.id,match.f[0].hero.id,match.f[1].hero.id,arenas[arena].id,match.time,match.f[0].energy,match.targetWins]),[
        ['spark','raik','orren','forge',45,60,1],
        ['breeze','lumi','tai','heights',45,60,1],
        ['eye','raik','lumi','wharf',45,60,1]
      ][i]);
    };
    const finish=async (hp,remaining=20)=>{
      // Exercise the actual timeout/KO and result paths, skipping the wait after KO.
      await p.evaluate(([hp,remaining])=>{
        match.intro=match.freeze=0;
        match.f[0].hp=hp;
        match.f[1].hp=hp?0:100;
        match.time=remaining;
        match.step(1/120,[{},{}]);
        match.outro=1/120;
      },[hp,remaining]);
      await p.waitForSelector('.panel.result');
      await p.waitForFunction(()=>document.querySelector('.panel.result').getAnimations().length===0);
      await ready();
    };
    await tap('storm');await tap('level');await tap('trial:0');await battle(0);
    await tap('pause');await tap('storm');await tap('trial:0');await battle(0);
    await finish(0);await tap('storm');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    await tap('trial:0');await battle(0);
    await p.evaluate(()=>{
      match.intro=0;
      match.ai=()=>({});
      match.f[0].x=505;match.f[1].x=775;
    });
    await p.locator('.pad0 .special').tap();
    await p.waitForFunction(()=>match.f[1].hp<100);
    await shot('trial');
    // Leave in the two-second victory animation, before the result panel.
    await p.evaluate(()=>{match.f[1].hp=0;});
    await p.waitForFunction(()=>match.winner===0 && match.outro>0);
    await tap('pause');await tap('storm');
    assert.equal(await p.locator('.trial:disabled').count(),1,'win lost during victory animation');
    await p.reload();await tap('storm');
    assert.equal(await p.locator('.bonus.earned').count(),1);
    await tap('trial:0');await battle(0);
    await p.evaluate(()=>{match.intro=0;match.ai=()=>({});});
    await p.locator('.pad0 .special').tap();
    await p.waitForFunction(()=>match.stats[0].specials===1);
    await finish(90);await shot('earned');
    await tap('trial:1');await battle(1);await finish(49);
    await tap('trial:2');await battle(2);await finish(19,14);
    await tap('storm');
    assert.deepEqual(await p.evaluate(()=>save.storm),{spark:2,breeze:1,eye:1});
    await p.reload();await tap('storm');
    assert.equal(await p.locator('.trial:disabled').count(),0);
    await tap('trial:0');await battle(0);await finish(90);
    await tap('trial:1');await battle(1);await finish(50);
    await tap('trial:2');await battle(2);await finish(70,16);
    await tap('storm');await shot('cleared');
    const save=await p.evaluate(()=>JSON.parse(localStorage.getItem('eclipse-v1')));
    assert.deepEqual(save.storm,{spark:2,breeze:2,eye:2});
    assert.deepEqual(save.records,[2,3,4]);
    assert.deepEqual(save.resume,resume);
    assert.equal(await p.locator('.bonus.earned').count(),3);
    assert.deepEqual(errors,[]);
    console.log('Mobile route, combat, pause, loss, stars, retry, reload and old save OK');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
