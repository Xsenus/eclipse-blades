'use strict';
// Count actual Canvas draws at controlled timestamps, without changing the game loop.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      let id=0,time=10800000;
      const queue=new Map();
      window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
      window.cancelAnimationFrame=token=>queue.delete(token);
      window.tick=hz=>{
        time+=1000/hz;
        const current=[...queue.values()];
        queue.clear();
        for (const fn of current) fn(time);
      };
    });
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    // matches changes synchronously. The browser delivers its change event
    // separately, so wait for the listener before sampling canvas pixels.
    await p.evaluate(()=>{
      window.motionFlag=reduceWharfMotion.matches;
      reduceWharfMotion.addEventListener('change',e=>window.motionFlag=e.matches);
    });
    const motion=async reduced=>{
      await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
      await p.waitForFunction(flag=>window.motionFlag===flag &&
        (flag || pendingDraw!==null),reduced,{polling:25,timeout:10000});
    };
    assert.equal(await p.evaluate(()=>pendingDraw),null);
    await motion(false);
    for (const hz of [60,90,120]) {
      const counts=await p.evaluate(hz=>{
        const results=[];
        const clear=fx.clearRect,fill=fx.fillRect;
        let paints=0,sparks=0;
        fx.clearRect=function(...a){paints++;clear.apply(this,a);};
        fx.fillRect=function(x,...a){
          if (x<0 || x>=effects.width) throw Error('Offscreen ember');
          sparks++;fill.call(this,x,...a);
        };
        for (const [light,eco] of [[false,false],[true,false],[false,true]]) {
          save.lightGraphics=light;save.eco=eco;nextPaint=null;
          paints=sparks=0;
          for (let i=0;i<hz;i++) tick(hz);
          results.push([paints,sparks]);
        }
        fx.clearRect=clear;fx.fillRect=fill;
        return results;
      },hz);
      assert.deepEqual(counts,[[hz,65*hz],[30,780],[30,1950]]);
      console.log(hz,'Hz auto/light/30',counts);
    }
    await motion(true);
    const stopped=await p.evaluate(()=>{
      tick(60);tick(60);
      const empty=!fx.getImageData(0,0,effects.width,effects.height).data.some(a=>a);
      return [empty,pendingDraw];
    });
    assert.deepEqual(stopped,[true,null]);
    await p.evaluate(async()=>{
      save.eco=false;save.lightGraphics=true;
      activate('versus');activate('arena');await launch();match.intro=0;
      const draw=drawFight;
      let count=0;
      drawFight=()=>{count++;draw();};
      for(let i=0;i<10;i++) tick(60);
      if (count!==10 || match.clock<=0) throw Error('Lost a combat frame');
      drawFight=draw;
      home();tick(60);
    });
    assert.equal(await p.evaluate(()=>pendingDraw),null);
    await motion(false);
    assert.deepEqual(errors,[]);
    console.log('Reduced motion, live restart and 60 Hz fight OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
