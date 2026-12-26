'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const touch=await p.context().newCDPSession(p);
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const button=p.locator('.pad0 .special');
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await tap('storm');
    await tap('route:neon');
    await tap('trial:0');
    await p.waitForSelector('.battleTools');
    // Freeze only the simulation between taps. Resume the real match on demand.
    await p.evaluate(()=>{
      match.step=()=>{};
      window.prepare=([intro,buffer,energy])=>{
        clearInput();
        match.reset(false);
        match.intro=intro;
        match.f[0].energy=energy;
        save.attackBuffer=buffer;
        drawFight();
      };
      window.go=()=>{
        delete match.step;
        match.freeze=0;
        while (match.intro>0) fightStep();
        fightStep();
        match.step=()=>{};
        drawFight();
        return match.f[0].action;
      };
    });
    for (const [time,ms,energy,open] of [[.61,190,60,false],[.60,190,60,true],[.40,120,60,true],
      [.3,0,60,false],[.1,120,59,false],[1/120,190,60,true]]) {
      await p.evaluate(a=>prepare(a),[time,ms,energy]);
      assert.equal(await button.evaluate(el=>el.classList.contains('opening')),open);
      await button.tap();
      const queued=await p.evaluate(()=>{drawFight();return !!document.querySelector('.special.queued');});
      assert.equal(queued,open);
      assert.equal(await p.evaluate(()=>go()),open?'special':'idle');
      assert.equal(await p.locator('.special.queued,.special.opening').count(),0);
    }
    for (const cancel of ['block','jump','light','pause','cancel','rotate']) {
      await p.evaluate(()=>prepare([.5,190,60]));
      if (cancel==='cancel') {
        const box=await button.boundingBox();
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
        await p.waitForSelector('.special.queued');
        await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
      } else {
        await button.tap();
        await p.waitForSelector('.special.queued');
        if (cancel==='rotate') await p.setViewportSize({width:844,height:390});
        else if (cancel==='pause') {await tap('pause');await tap('close');}
        else await p.locator('.pad0 .'+cancel).tap();
      }
      await p.waitForSelector('.special.queued',{state:'detached',timeout:2500});
      assert.equal(await p.evaluate(()=>go()),'idle',cancel);
    }
    for (const shieldFirst of [true,false]) {
      await p.evaluate(()=>prepare([.45,190,60]));
      const points=[];
      for (const key of shieldFirst?['block','special']:['special','block']) {
        const r=await p.locator('.pad0 .'+key).boundingBox();
        points.push({id:points.length+1,x:r.x+r.width/2,y:r.y+r.height/2});
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
      }
      await p.waitForFunction(()=>inputs[0].block && inputs[0].special);
      assert.equal(await p.evaluate(()=>!!taps[0].special),false);
      assert.equal(await p.evaluate(()=>go()),'block');
      // Removing the shield alone must not restore the cancelled special.
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[points[shieldFirst?0:1]]});
      await p.waitForFunction(()=>!inputs[0].block && inputs[0].special);
      assert.equal(await p.evaluate(()=>go()),'idle');
      assert.ok(await p.evaluate(()=>match.f[0].energy>=60));
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await p.waitForFunction(()=>!inputs[0].special);
      await p.evaluate(()=>{match.freeze=60;});
      await button.tap();
      assert.equal(await p.evaluate(()=>go()),'special');
    }
    await p.evaluate(()=>{mode='versus';prepare([.4,190,60]);});
    await button.tap();
    assert.equal(await p.evaluate(()=>go()),'idle');
    assert.deepEqual(errors,[]);
    console.log('Trial opening cue, tap and release, settings, energy, cancellation and mode isolation OK');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
