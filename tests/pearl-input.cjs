'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/pearl-input.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    await tap('training');
    await tap('hero:'+await p.evaluate(()=>heroIndex('mari')));
    await tap('arena');
    await tap('battle');
    await p.waitForSelector('.battleTools');
    await p.evaluate(()=>{
      // Keep all DOM input live, but run the real fightStep only on demand.
      const tick=fightStep;
      fightStep=()=>{};
      window.advance=n=>{
        for (let i=0;i<n;i++) tick();
        drawFight();
        return match.f[0];
      };
      window.startPearl=gap=>{
        clearInput();
        match.reset(false);
        match.intro=0;
        match.lesson=lessons.length;
        match.drill='sparring';
        match.sparMode='idle';
        match.f[0].x=375;
        match.f[1].x=375+gap;
        match.f[0].energy=60;
        save.attackBuffer=190;
      };
    });
    const begin=async(gap=520)=>{
      await p.evaluate(gap=>startPearl(gap),gap);
      await p.keyboard.press('KeyF');
      await p.evaluate(()=>advance(25));
      await p.keyboard.down('KeyH');
      assert.equal(await p.evaluate(()=>advance(1).buffer),'special');
      assert.deepEqual(await p.evaluate(()=>{
        const a=advance(14);
        return [a.action,a.time,a.pearlDown,!!inputs[0].special];
      }),['special',0,true,true],'The held key must stay latched until the buffered cast starts');
    };
    const result=()=>p.evaluate(()=>{
      advance(110);
      return [match.f[1].hp,match.f[0].pearl,match.f[0].pearlQueued];
    });
    await begin();
    assert.equal(await p.evaluate(()=>advance(1).pearlQueued),false,'A hold cannot request a close burst');
    assert.deepEqual(await result(),[76,null,false]);
    await p.keyboard.up('KeyH');

    // Release the held key and tap on glass before another simulation tick.
    // This must still count as a second edge during wind-up and in flight.
    const button=p.locator('.solo .special');
    for (const time of [4,30]) {
      await begin(275);
      await p.evaluate(time=>advance(time),time);
      await p.keyboard.up('KeyH');
      await button.tap();
      assert.equal(await p.evaluate(()=>advance(1).pearlQueued),true);
      assert.deepEqual(await result(),[78,null,false]);
    }

    for (const reset of ['pause','rotate']) {
      await begin();
      await p.evaluate(()=>advance(31));
      if (reset==='pause') {
        await p.keyboard.press('Escape');
        await p.waitForSelector('.panel.pause');
        await tap('close');
      } else {
        await p.setViewportSize({width:844,height:390});
        await p.waitForFunction(()=>!tallScreen.matches && !inputs[0].special);
      }
      assert.deepEqual(await p.evaluate(()=>{
        const a=match.f[0];
        return [!!inputs[0].special,!!taps[0].special,a.pearlDown,a.pearlQueued,!!a.pearl];
      }),[false,false,false,false,true],reset+' must release the key without popping or deleting the pearl');
      await p.keyboard.up('KeyH');
      assert.deepEqual(await result(),[76,null,false]);
    }
    assert.deepEqual(errors,[]);
    console.log('Mari buffered hold, real second tap, pause and rotation OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
