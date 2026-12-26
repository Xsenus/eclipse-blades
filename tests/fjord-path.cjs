'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem('eclipse-v1',JSON.stringify({storm:{spark:2,surf:2,mirror:1,silk:2,flight:2,kiln:2,rhythm:2,grains:2,escape:2},
      trialRoute:'sands',padStick:true,eco:true,level:0})));
    await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'sands');
    await tap('route:north');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    for(const [width,height] of [[1280,720],[320,568],[568,320],[844,390],[390,844]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        // Let the resize event recenter the selected route before reading its bounds.
        await new Promise(resolve=>requestAnimationFrame(resolve));
        for(const el of document.querySelectorAll('.routeStrip>button,.routeTabs [aria-pressed=true],.trial,.starCount,footer')) {
          const r=el.getBoundingClientRect();
          if (r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
              el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1) throw Error('Clipped '+el.innerText);
        }
      });
      await shot('north-path');
    }
    for (let i=0;i<3;i++) {
      await tap('trial:'+i);await p.waitForSelector('.battleTools');
      assert.deepEqual(await p.evaluate(()=>[match.trial.id,...match.f.map(f=>f.hero.id),arenas[match.arena].id]),[
        ['tow','siv','magn','fjord'],['cleave','ulf','bast','wolfhall'],['haul','siv','ulf','fjord']
      ][i]);
      await p.evaluate(i=>{
        const [a,b]=match.f;
        if (b.x-a.x!==[595,215,610][i]) throw Error('Unexpected starting range');
        match.intro=0;
        b.hp=[22,25,22][i];
        match.ai=()=>({});
      },i);
      const light=await p.locator('.solo .light').boundingBox();
      await p.locator('.solo .special').tap();
      if (i!==1) {
        await p.waitForFunction(()=>!!document.querySelector('.solo.reeled'));
        await p.touchscreen.tap(light.x+light.width/2,light.y+light.height/2);
      }
      await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
      assert.ok(await p.evaluate(()=>match.trial.earned(match) && match.winner===0));
      await shot('north-path-win'+i);
      await p.evaluate(()=>{match.outro=1/120;});
      await p.waitForSelector('.panel.result');
    }
    await tap('storm');await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'north');
    assert.equal(await p.locator('.bonus.earned').count(),3);
    assert.deepEqual(await p.evaluate(()=>save.storm),{spark:2,surf:2,mirror:1,silk:2,flight:2,kiln:2,rhythm:2,grains:2,escape:2,tow:2,cleave:2,haul:2});
    assert.deepEqual(errors,[]);
    console.log('North route, harpoon, axe and follow-up, old stars and reload OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
