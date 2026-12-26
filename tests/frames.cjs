'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/frames.cjs
// Fake frame timestamps, not combat or rendering. Two idle human players avoid AI,
// hit stop and premature KOs. The measured delay is game time, not a benchmark.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1/120+1e-6,`Expected ${b} ± one step, got ${a}`);

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const pending=new Map();
      let id=0,now=5000;
      window.requestAnimationFrame=fn=>{pending.set(++id,fn);return id;};
      window.cancelAnimationFrame=id=>pending.delete(id);
      window.advanceFrames=(count,ms)=>{
        for (let n=0;n<count;n++) {
          now+=ms;
          const callbacks=[...pending.values()];
          pending.clear();
          if (!callbacks.length && !dialog) throw Error('The animation loop stopped');
          for (const fn of callbacks) fn(now);
        }
      };
    });
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const choose=id=>page.evaluate(id=>document.querySelector('[data-do="'+id+'"]').click(),id);
    const ready=()=>page.waitForFunction(()=>view==='fight' && !dialog && match.clock===0,null,{polling:20,timeout:8000});
    const advance=(count=0,ms=100)=>page.evaluate(([count,ms])=>{
      window.advanceFrames(count,ms);
      return {clock:match.clock,time:match.time,round:match.round,outro:match.outro,
        winner:match.winner,dialog,resolution:[canvas.width,canvas.height,game.classList.contains('reduced')]};
    },[count,ms]);
    const full=[1600,900,false],reduced=[960,540,true];
    await choose('versus');
    await choose('arena');
    await choose('battle');
    await ready();
    const first=await advance(1);
    assert.equal(first.clock,0);
    assert.equal(first.time,75);
    assert.deepEqual(first.resolution,full);
    assert.deepEqual((await advance(4)).resolution,full);
    assert.deepEqual((await advance(1)).resolution,reduced);
    const before=await advance(95);
    near(before.clock,10);
    near(before.time,75+1.8-10);

    await page.keyboard.press('Escape');
    const paused=await advance(50);
    assert.equal(paused.dialog,'pause');
    assert.equal(await page.evaluate(()=>pendingDraw),null);
    assert.equal(paused.time,before.time);
    assert.equal(paused.clock,before.clock);
    await page.keyboard.press('Escape');
    const resumed=await advance(1,30000);
    assert.equal(resumed.dialog,'');
    assert.equal(resumed.time,before.time);
    assert.equal(resumed.clock,before.clock);
    assert.deepEqual(resumed.resolution,reduced);
    const next=await advance(1);
    near(next.clock-before.clock,.1);
    near(before.time-next.time,.1);

    // Count only active frames. Rounding to 120 Hz may put timeout in frame 769.
    for (let i=0;i<6;i++) await advance(100);
    const last=await advance(66);
    near(last.clock,76.7);
    near(last.time,.1);
    assert.equal(last.outro,0);
    let end=await advance(1);
    if (!end.outro) end=await advance(1);
    assert.equal(end.time,0);
    assert.equal(end.winner,-1);
    assert.equal(end.round,1);
    assert.ok(end.outro>0 && end.clock>=76.8-1e-6 && end.clock<=76.9+1e-6);
    console.log('10 FPS, 1.8 s intro + 75 s round. Timeout at',end.clock.toFixed(1),'s. Pause and resume OK');

    await page.keyboard.press('Escape');
    await choose('retry');
    await ready();
    assert.deepEqual((await advance(1)).resolution,full);
    await advance(4);
    await advance(1,16);
    assert.deepEqual((await advance(4)).resolution,full);
    assert.deepEqual((await advance(1)).resolution,reduced);
    assert.deepEqual(errors,[]);
    console.log('1600×900 → 960×540 after five slow frames. Restart and counter reset OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
