'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/eco.cjs
// Supply display timestamps only. Use the real event handlers, simulation,
// Canvas renderer and local storage on both sides of a page reload.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({
      viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const frames=new Map();
      let id=0,now=0;
      window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
      window.cancelAnimationFrame=id=>frames.delete(id);
      window.tick=ms=>{
        now+=ms;
        const batch=[...frames.values()];
        frames.clear();
        for (const frame of batch) frame(now);
      };
    });
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const run=hz=>page.evaluate(async hz=>{
      activate('versus');
      activate('arena');
      await launch();
      match.intro=0;
      match.f[1].x=match.f[0].x+170;
      tick(0);
      let paints=0;
      const original=drawFight;
      drawFight=()=>{paints++;original();};
      // A tap shorter than one display frame must start the move immediately,
      // even if this animation tick is not scheduled to paint.
      keyState(0,'light',true);
      keyState(0,'light',false);
      tick(1000/hz+.1);
      const first={action:match.f[0].action,paints};
      for(let i=1;i<hz;i++) tick(1000/hz);
      drawFight=original;
      return {first,paints,clock:match.clock,hp:match.f[1].hp,time:match.time,
        width:canvas.width,height:canvas.height};
    },hz);
    const regular=await run(60);
    assert.equal(regular.paints,60);
    assert.equal(regular.hp,92);
    assert.ok(Math.abs(regular.clock-1)<1e-6);
    await page.evaluate(()=>{home();activate('settings');});
    const option=page.locator('[data-option="eco"]');
    assert.equal(await option.isChecked(),false);
    await option.tap();
    await page.reload();
    assert.equal(await page.evaluate(()=>save.eco),true);

    for (const hz of [24,30,60,90,120]) {
      const sample=await run(hz);
      const paints=Math.min(30,hz);
      assert.deepEqual(sample,{...regular,paints,first:{action:'light',paints:hz<=30?1:0}});
      console.log(hz+' Hz:',paints,'paints, identical time, damage and resolution');
    }
    // At 60 Hz, the first dash gets the next frame without raising the
    // 30-paint budget. A held dash must not keep advancing frame deadlines.
    for (const side of [0,1]) {
      const dash=await page.evaluate(side=>{
        match.reset(false);match.intro=0;
        nextPaint=null;tick(0);
        let paints=0;
        const draw=drawFight;
        drawFight=()=>{paints++;draw();};
        keyState(side,'dash',true);
        tick(1000/60);
        const first=[match.f[side].action,paints];
        for (let i=1;i<60;i++) tick(1000/60);
        keyState(side,'dash',false);
        drawFight=draw;
        return {first,paints};
      },side);
      assert.deepEqual(dash,{first:['dash',1],paints:30});
    }
    console.log('Early dash paint on both sides, 30 paints per second');
    const resumed=await page.evaluate(()=>{
      activate('pause');
      const clock=match.clock;
      tick(10000);
      activate('settings');
      $('[data-option="eco"]').click();
      activate('close');
      activate('close');
      tick(10000);
      if (match.clock!==clock || dialog) throw Error('Pause skipped or time jumped');
      tick(17);
      return match.clock>clock;
    });
    assert.ok(resumed);
    assert.equal((await run(60)).paints,60);
    assert.deepEqual(errors,[]);
    console.log('Settings, reload, short taps and pause/resume OK');
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
