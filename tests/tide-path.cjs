'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'depths');
    await p.evaluate(()=>localStorage.setItem('eclipse-v1',JSON.stringify({storm:{spark:2,breeze:1},padStick:true,level:0})));
    await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'storm');
    await tap('route:tide');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    for (const [width,height] of [[1280,720],[320,568],[568,320],[844,390],[390,844]]) {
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
      await shot('tide');
    }
    for(let i=0;i<3;i++) {
      await tap('trial:'+i);
      await p.waitForSelector('.battleTools');
      assert.equal(await p.evaluate(()=>match.trial.id),['surf','mirror','zenith'][i]);
      // Keep the physics and the touch button, control the opponent for repeatable timing.
      await p.evaluate(i=>{
        match.intro=0;
        if (i===1) match.f[1].x=match.f[0].x+170;
        match.ai=()=>i===1 && match.f[0].action==='special' && !match.f[0].caught ? {light:true}:{};
      },i);
      await p.locator('.solo .special').tap();
      await p.waitForFunction(()=>match.f[1].hp<100);
      assert.equal(await p.evaluate(()=>match.f[1].hp),i===1?72:77);
      await shot('skill'+i);
      if (i===2) {
        assert.equal(await p.evaluate(()=>match.trial.earned(match)),false);
        // Fast-forward neutral combat by 13 s to test the double regeneration rate.
        await p.evaluate(()=>{for(let n=0;n<1560;n++) match.step(1/120,[{},{}]);});
        assert.ok(await p.evaluate(()=>match.f[0].energy>=60 && match.f[0].energy<80));
        await p.locator('.solo .special').tap();
        await p.waitForFunction(()=>match.stats[0].geysers===2);
      }
      assert.ok(await p.evaluate(()=>match.trial.earned(match)));
      await p.evaluate(()=>{match.f[1].hp=0;});
      await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
      await p.evaluate(()=>{match.outro=1/120;});
      await p.waitForSelector('.panel.result');
    }
    await tap('storm');
    assert.equal(await p.locator('.bonus.earned').count(),3);
    await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'tide');
    assert.equal(await p.locator('.bonus.earned').count(),3);
    await tap('route:storm');
    assert.equal(await p.locator('.bonus.earned').count(),1);
    assert.deepEqual(await p.evaluate(()=>save.storm),{spark:2,breeze:1,surf:2,mirror:2,zenith:2});
    assert.deepEqual(errors,[]);
    console.log('Both paths, joystick, 3 specials, boosted energy, 3 stars and old progress OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
