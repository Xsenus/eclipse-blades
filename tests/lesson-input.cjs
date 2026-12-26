'use strict';
// Check the real training overlay for the three input methods, including
// a switch during a lesson without replacing the current fight.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    for (const touch of [true,false]) {
      const p=await browser.newPage({isMobile:touch,hasTouch:touch,
        viewport:touch?{width:320,height:568}:{width:1280,height:720}});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
      const pick=async id=>{
        const el=p.locator('[data-do="'+id+'"]').first();
        await (touch?el.tap():el.click());
      };
      await pick('training');await pick('hero:'+await p.evaluate(()=>heroIndex('rosa')));
      await pick('arena');await pick('stage:'+await p.evaluate(()=>arenaIndex('bistro')));
      await pick('battle');await p.waitForSelector('.lesson kbd');
      await p.evaluate(()=>{match.freeze=1000;});
      const lesson=p.locator('.lesson');
      for (const [w,h] of touch?[[320,568],[568,320],[390,844],[844,390]]:[[1280,720]]) {
        await p.setViewportSize({width:w,height:h});
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        for (const stick of [false,true]) {
          await p.evaluate(stick=>{save.padStick=stick;applyPadOptions();},stick);
          assert.match(await lesson.innerText(),!touch?/Подойди/:stick?/джойстик/:/стрелку/);
          assert.equal(await lesson.locator('kbd small:visible').count(),touch?0:2);
          assert.equal(await lesson.locator('kbd svg:visible').count(),2);
          assert.deepEqual(await lesson.locator('kbd').evaluateAll(all=>all.map(e=>e.getAttribute('aria-label'))),['Влево','Вправо']);
          if (!touch) assert.deepEqual(await lesson.locator('kbd small').allTextContents(),['A','D']);
          if (process.env.SHOTS && touch && w===390) await p.screenshot({
            path:process.env.SHOTS+'/walk-'+(stick?'stick':'arrows')+'.jpg',quality:94});
          const r=await lesson.boundingBox();
          assert.ok(r.x>=0 && r.x+r.width<=w+1 && r.y>=0 && r.y+r.height<=h+1);
        }
      }
      await p.evaluate(()=>{match.lesson=lessons.length-1;showLesson();});
      assert.match(await lesson.innerText(),/×2/);
      assert.equal(await lesson.locator('kbd small:visible').count(),touch?0:1);
      assert.deepEqual(errors,[]);
      await p.close();
      console.log(touch?'Touch arrows and joystick':'Keyboard','OK');
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
