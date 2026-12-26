'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
    const cdp=await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    await tap('training');
    await tap('hero:'+await p.evaluate(()=>heroIndex('zar')));
    await tap('player:1');
    await tap('hero:'+await p.evaluate(()=>heroIndex('veya')));
    await tap('arena');
    await tap('stage:'+await p.evaluate(()=>arenaIndex('clocktower')));
    await tap('battle');
    await p.waitForSelector('.battleTools');
    await p.evaluate(()=>{
      match.lesson=lessons.length-1;
      showLesson();
    });
    assert.match(await p.locator('.lesson').innerText(),/×2/);
    await tap('pause');await tap('sparring');
    if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/sparring.jpg',quality:94,animations:'disabled'});
    await tap('sparStart');
    const button=p.locator('.solo .special');
    const r=await button.boundingBox();
    const finger={x:r.x+r.width/2,y:r.y+r.height/2,id:42};
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    for (const pause of [false,true]) {
      await tap('sparReset');
      const hits=await p.evaluate(()=>match.stats[0].tempoFinish);
      await p.evaluate(()=>{
        match.f[0].x=440;
        match.f[1].x=840;
        match.f[0].sandTime=1.35;
      });
      await p.keyboard.down('KeyH');
      await touch('touchStart',finger);
      await p.waitForFunction(()=>match.f[0].tempoReady);
      // Freeze the simulation while allowing real keyboard/touch transitions.
      await p.evaluate(()=>{match.freeze=8;drawFight();});
      if (!pause && process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/two-cues.jpg',quality:94});
      await p.keyboard.up('KeyH');
      assert.ok(await p.evaluate(()=>match.f[0].tempoDown && inputs[0].special));
      if (pause) {
        await p.keyboard.press('Escape');
        await p.waitForSelector('.panel.pause');
        await touch('touchEnd');
        assert.equal(await p.evaluate(()=>dialog),'pause');
        await tap('close');
      } else {
        await touch('touchEnd');
      }
      assert.ok(await p.evaluate(()=>!match.f[0].tempoDown && !inputs[0].special));
      await button.tap();
      await p.evaluate(()=>{match.freeze=0;});
      await p.waitForFunction(()=>match.f[0].tempoQueued);
      await p.waitForFunction(hits=>match.stats[0].tempoFinish>hits,hits);
      assert.ok(await p.evaluate(()=>match.f[1].hp===82 && match.f[0].sandTime===0));
    }
    assert.deepEqual(errors,[]);
    console.log('Zar lesson, mixed input, last release and second tap on the same tick, pause, mark and longer slash OK');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
