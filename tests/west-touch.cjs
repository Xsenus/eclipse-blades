'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const page=await b.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
    await page.goto((process.env.GAME_URL||'http://127.0.0.1:4173/')+'#trials/west');
    const client=await page.context().newCDPSession(page);
    const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
    await page.locator('[data-do="trial:0"]').tap();
    await page.waitForSelector('.battleTools');
    await page.evaluate(()=>{
      const step=fightStep;
      fightStep=()=>{};
      window.tick=n=>{for(let i=0;i<n;i++)step();drawFight();};
      match.ai=()=>({});
    });
    for (const [w,h] of [[320,568],[568,320],[390,844],[844,390]]) {
      await page.setViewportSize({width:w,height:h});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const rect=await page.locator('.pad0 .special').boundingBox();
      const tip={x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1};
      const finger={...tip,x:tip.x+3,id:2};
      // Hold through the automatic shot. A light attack during recovery
      // must not be interpreted as lifting the finger from the lightning key.
      await page.evaluate(()=>{clearInput();match.reset(false);match.intro=0;match.f[0].energy=100;});
      await touch('touchStart',tip);
      const combo=await page.evaluate(()=>{
        tick(123);
        match.f[0].energy=100;
        keyState(0,'light',true);tick(1);keyState(0,'light',false);tick(24);
        const action=match.f[0].action;
        tick(200);
        return [action,match.stats[0].specials,match.stats[0].draws,!!inputs[0].special];
      });
      await touch('touchEnd');
      assert.deepEqual(combo,['light',1,1,true]);
      for (const [ticks,multi,damage] of [[12,false,16],[39,false,16],[40,false,27],[52,true,27],[65,false,27],[66,false,16],[90,false,16]]) {
        await page.evaluate(()=>{clearInput();match.reset(false);match.intro=0;match.f[0].energy=100;save.dashBuffer=true;});
        await touch('touchStart',tip);
        await page.evaluate(()=>tick(6));
        if (multi) {
          await touch('touchStart',tip,finger);
          await touch('touchEnd',tip);
        }
        await page.evaluate(n=>tick(n-6),ticks);
        assert.equal(await page.locator('.pad0 .special').evaluate(b=>b.classList.contains('goldShot')),damage===27);
        await touch('touchEnd');
        assert.deepEqual(await page.evaluate(()=>{tick(120);return [match.f[1].hp,match.stats[0].draws,!!inputs[0].special,fingers.size];}),[100-damage,1,false,0]);
      }
      console.log(w,h,'quick, two-finger gold release and auto-shot OK');
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
