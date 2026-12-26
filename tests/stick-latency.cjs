'use strict';
// NOCTURNE=1 tests Grim against Eliza in the chapel with the floating stick.
// ORBIT=1 tests Vega at the launch pad with repeat gestures.
// DEPTHS=1 tests Mari at the reef with the floating stick and dash buffer.
// HUNT=1 tests Yara in the canopy with the floating stick and dash buffer.
// FLEET=1 tests Kess on the flagship with floating stick and dash buffer.
// FOX=1 runs Aya and Goro on Lantern Bridge with the solo dash buffer enabled.
// From the browser timestamp on a floating-stick move until Canvas commands
// for the first step have been submitted. Excludes hardware sensing and display.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const count=Number(process.env.SAMPLES||30);
assert.ok(Number.isInteger(count) && count>=10 && count<=200);
async function check(browser,width,height,eco) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.evaluate(async ({eco,fox,fleet,hunt,depths,orbit,nocturne})=>{
      Object.assign(save,{padStick:true,padFloating:true,padGestures:true,padRepeat:orbit||nocturne,dashBuffer:nocturne||fox||fleet||hunt||depths||orbit,eco});
      applyPadOptions();
      mode='training';
      ids=(nocturne?['grim','eliza']:orbit?['vega','atlas']:depths?['mari','kai']:hunt?['yara','tar']:fleet?['kess','brig']:fox?['aya','goro']:['ruta','bron']).map(heroIndex);
      arena=arenaIndex(nocturne?'chapel':orbit?'launch':depths?'reef':hunt?'canopy':fleet?'flagship':fox?'shrine':'depot');
      await launch();
      match.intro=0;
      const hero=match.f[0],draw=drawFight;
      let record;
      game.addEventListener('pointermove',event=>{
        if (!record || record.start!=null || !event.isTrusted || event.pointerId!==stick?.id) return;
        record.start=event.timeStamp;
        record.x=hero.x;
      },true);
      drawFight=()=>{
        draw();
        if (!record || record.start==null || hero.action!=='walk' || (hero.x-record.x)*record.sign<=0) return;
        record.done(performance.now()-record.start);
        record=null;
      };
      window.arm=sign=>{
        window.measurement=new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Lost stick move')),2500);
          record={sign,done:value=>{clearTimeout(timer);resolve(value);}};
        });
      };
    },{eco,nocturne:process.env.NOCTURNE==='1',orbit:process.env.ORBIT==='1',depths:process.env.DEPTHS==='1',hunt:process.env.HUNT==='1',fleet:process.env.FLEET==='1',fox:process.env.FOX==='1'});
    const session=await page.context().newCDPSession(page);
    const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    const box=await page.locator('.joystick').boundingBox();
    const times=[];
    for (let i=0;i<count+2;i++) {
      const sign=i%2?-1:1;
      const x=box.x+box.width*(sign>0 ? .32:.68),y=box.y+box.height/2;
      await page.waitForFunction(()=>match.f[0].action==='idle' && !stick);
      await touch('touchStart',[{x,y,id:1}]);
      await page.evaluate(sign=>arm(sign),sign);
      await touch('touchMove',[{x:x+sign*25,y,id:1}]);
      const delay=await page.evaluate(()=>measurement);
      assert.ok(delay>=0 && Number.isFinite(delay),'Expected a monotonic pointer timestamp');
      await touch('touchEnd',[]);
      if (i>=2) times.push(delay);
    }
    assert.deepEqual(errors,[]);
    times.sort((a,b)=>a-b);
    const median=(times[Math.floor((count-1)/2)]+times[Math.floor(count/2)])/2;
    const pct=q=>times[Math.ceil(q*count)-1].toFixed(1);
    console.log(width+'×'+height,eco?'eco':'normal',count,'moves, ms p50',median.toFixed(1),'p95',pct(.95),'max',pct(1));
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    for (const [width,height] of [[390,844],[844,390]])
      for (const eco of [false,true]) await check(browser,width,height,eco);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
