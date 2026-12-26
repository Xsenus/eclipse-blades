// Time from the second finger release until the first submitted dash frame.
// WEBKIT=1 selects WebKit. No synthetic timestamps or forced simulation steps.
'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const count=Number(process.env.SAMPLES||30);
assert.ok(Number.isInteger(count) && count>=5 && count<=200);
async function check(browser,width,height,eco) {
  const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width,height}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.evaluate(async eco=>{
      Object.assign(save,{padStick:false,doubleTap:true,dashBuffer:false,eco,muted:true});
      applyPadOptions();
      mode='training';
      ids=['lin','shen'].map(heroIndex);
      arena=arenaIndex('bamboo');
      await launch();
      match.intro=0;
      const draw=drawFight;
      let direction,release;
      // Capture both tap durations and the gap on failure. An overloaded
      // browser can deliver a hold instead of a short Playwright tap.
      for (const type of ['pointerdown','pointerup','pointercancel']) {
        game.addEventListener(type,event=>window.contacts?.push([type,event.timeStamp]),true);
      }
      game.addEventListener('pointerup',event=>{
        if (event.isTrusted && event.pointerType==='touch' && arrowTap?.repeat) release=event.timeStamp;
      },true);
      drawFight=()=>{
        draw();
        const hero=match.f[0];
        if (release!=null && hero.action==='dash' && hero.heading===direction) {
          window.elapsed=performance.now()-release;
          release=null;
        }
      };
      window.prepare=sign=>{
        clearInput();
        match.reset(false);
        match.intro=0;
        direction=sign;
        window.contacts=[];
        release=window.elapsed=null;
      };
    },eco);
    await page.waitForFunction(()=>match.clock>.5);
    const times=[];
    const keys=await Promise.all(['right','left'].map(k=>page.locator('.pad0 .'+k).boundingBox()));
    for (let i=0;i<count+2;i++) {
      const r=keys[i%2];
      await page.evaluate(sign=>{prepare(sign);return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));},i%2?-1:1);
      for (let j=0;j<2;j++) await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
      try {
        await page.waitForFunction(()=>window.elapsed!=null,null,{timeout:2500});
      } catch (error) {
        console.error(width,height,eco,i,await page.evaluate(()=>{
          const {action,heading,x}=match.f[0];
          return {contacts:window.contacts,action,heading,x};
        }));
        throw error;
      }
      const elapsed=await page.evaluate(()=>window.elapsed);
      assert.ok(Number.isFinite(elapsed) && elapsed>=0,'Monotonic touch timestamp');
      if (i>=2) times.push(elapsed);
    }
    assert.deepEqual(errors,[]);
    times.sort((a,b)=>a-b);
    const median=(times[Math.floor((count-1)/2)]+times[Math.floor(count/2)])/2;
    const pct=q=>times[Math.ceil(count*q)-1].toFixed(1);
    console.log(width+'×'+height,eco?'eco':'normal',count,'dashes, ms p50',median.toFixed(1),'p95',pct(.95),'max',pct(1));
  } finally {await page.close();}
}
(async()=>{
  const browser=process.env.WEBKIT==='1'?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    for (const [width,height] of [[390,844],[844,390]])
      for (const eco of [false,true]) await check(browser,width,height,eco);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
