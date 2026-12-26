'use strict';
// [SHOTS=directory] [WEBKIT=1] [GAME_URL=...] node tests/recording.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>errors.push(e.message));
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const pad=key=>p.locator('.pad0 [data-control="'+key+'"]').tap();
    const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
    const snap=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/record-'+name+'.jpg',quality:94,scale:'css'});
    };
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const check=async(width,height)=>{
      await p.setViewportSize({width,height});await frame();
      const issues=await p.evaluate(()=>{
        const panel=$('.panel'),bar=$('.recBar'),bad=[];
        if (panel && (panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1)) bad.push('panel scroll');
        for (const b of document.querySelectorAll(dialog?'.panel button':'.recBar button,.battleTools button,.padkey')) {
          if (!b.offsetWidth) continue;
          const r=b.getBoundingClientRect();
          if (b.offsetWidth<44 || b.offsetHeight<44 || r.left<0 || r.top<0 || r.right>innerWidth+1 ||
              r.bottom>innerHeight+1 || !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            bad.push(b.dataset.do||b.dataset.control);
        }
        if (!panel && bar) {
          const status=$('.recStatus'),rect=bar.getBoundingClientRect();
          if (status.scrollWidth>status.clientWidth+1 || rect.width>innerWidth) bad.push('status');
          if (portraitFight.matches && (rect.top<canvas.getBoundingClientRect().bottom ||
              [...document.querySelectorAll('.padkey')].some(el=>el.offsetWidth && el.getBoundingClientRect().top<rect.bottom)))
            bad.push('overlap');
        }
        return bad;
      });
      assert.deepEqual(issues,[],width+'×'+height+' '+issues.join(', '));
    };
    await p.goto(base+'#training/record');
    await p.locator('.recorder').waitFor();
    assert.equal(await p.evaluate(()=>location.hash),'');
    await p.evaluate(()=>{save.storm.spice=2;save.trialRoute='kitchen';persist();});
    await p.waitForTimeout(280);
    await check(390,844);await snap('intro');
    await tap('newRecord');await p.locator('.recBar').waitFor();
    assert.deepEqual(await p.evaluate(()=>[match.recordPhase,match.f[0].hero.id,match.f[1].hero.id,save.lastTraining]),['wait','bao','shen',undefined]);
    const sizes=[[320,568],[568,320],[844,390],[390,844]];
    for (const [w,h] of sizes) await check(w,h);
    await pad('light');
    await p.waitForFunction(()=>match.recordTick>=30);
    await pad('light');
    await p.waitForFunction(()=>match.recordTrail==='44');
    // Touch delivery on a loaded browser can miss the 710 ms combo window.
    // Both commands must be recorded; at least the first must connect.
    await p.waitForFunction(()=>match.f[1].hp<100);
    await snap('pair');
    await tap('pause');
    const partial=()=>p.evaluate(()=>[match.recordTick,!!save.recordTape]);
    const stopped=await partial();
    await p.waitForTimeout(150);
    assert.deepEqual(await partial(),stopped);
    assert.equal(stopped[1],false);
    await tap('close');
    await check(844,390);
    await p.waitForFunction(()=>match.recordPhase==='play' && match.f[0].hp<100);
    assert.equal(await p.evaluate(()=>match.recordTrail[0]),'4');
    await snap('defend');
    const tape=await p.evaluate(()=>JSON.parse(localStorage.getItem(slot)).recordTape);
    assert.equal(tape.length,480);
    assert.deepEqual(await p.evaluate(()=>save.lastTraining),{player:'bao',enemy:'shen',stage:'market',drill:'recording'});
    await tap('recording');await p.waitForTimeout(270);
    for (const [w,h] of sizes) await check(w,h);
    await tap('newRecord');await pad('heavy');
    await p.waitForFunction(()=>match.recordPhase==='capture');
    await tap('pause');await tap('retry');
    assert.equal(await p.evaluate(()=>match.recordPhase),'wait');
    await tap('recording');await tap('playRecord');
    assert.deepEqual(await p.evaluate(()=>match.recordTape),tape);
    await tap('pause');await tap('trainingSide');
    assert.equal(await p.evaluate(()=>match.trainingRight),true);
    await p.reload();await tap('training');await tap('trainingReplay');
    await p.locator('.recBar').waitFor();
    assert.deepEqual(await p.evaluate(()=>[match.recordTape,match.trainingRight,save.storm.spice,save.trialRoute]),[tape,true,2,'kitchen']);
    await tap('pause');await tap('exercises');await tap('recording');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>dialog),'exercises');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>dialog),'pause');
    await tap('exercises');await tap('free');await frame();
    assert.equal(await p.locator('.recBar').count(),0);
    await tap('pause');await tap('exercises');await tap('recording');await tap('playRecord');
    await p.evaluate(()=>{save.recordTape=[1,2,3];persist();});
    await p.reload();await tap('training');
    assert.equal(await p.locator('.trainingReplay').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Record and mirror, 4 layouts, pause, retry, side, reload, training shortcut and invalid save OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
