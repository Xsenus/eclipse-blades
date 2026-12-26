// Second release to first submitted dash frame. A long frame can consume an
// entire dash before paint. Include its displaced frame in the distribution,
// report the missing animation separately, and never retry a failed sample.
// WEBKIT=1 selects WebKit. No synthetic timestamps or forced simulation steps.
'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
// TAP_INTERVAL=180, 240 or 320 checks the chosen window against actual event timestamps.
const interval=Number(process.env.TAP_INTERVAL||240);
assert.ok([180,240,320].includes(interval));
const count=Number(process.env.SAMPLES||30);
assert.ok(Number.isInteger(count) && count>=5 && count<=200);
async function check(browser,width,height,eco) {
  const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width,height}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.evaluate(async ({eco,interval})=>{
      Object.assign(save,{padStick:false,doubleTap:true,tapInterval:interval,dashBuffer:false,eco,muted:true});
      applyPadOptions();
      mode='training';
      ids=['lin','shen'].map(heroIndex);
      arena=arenaIndex('bamboo');
      await launch();
      match.intro=0;
      const draw=drawFight,set=match.set;
      let probe,lastDraw;
      // Classify out-of-window input independently of arrowTap.repeat. A
      // dropped valid gesture must still fail, not count as a slow tap.
      for (const type of ['pointerdown','pointerup','pointercancel']) {
        game.addEventListener(type,event=>{
          if (!probe || !event.isTrusted || event.pointerType!=='touch') return;
          const contacts=probe.contacts;
          contacts.push([type,event.timeStamp]);
          if (contacts.length!==4) return;
          const [[,a],[,b],[,c],[,d]]=contacts;
          probe.release=d;
          probe.tapMs=[b-a,c-b,d-c];
          probe.outside=b-a>170 || c-b>interval || d-c>170;
        },true);
      }
      // Observe the real transition, including one that begins and ends
      // inside animate()'s catch-up loop. Do not time the simulation step.
      match.set=function(hero,action) {
        const result=set.apply(this,arguments);
        if (probe?.release!=null && hero===this.f[0] && action==='dash') {
          probe.startX=hero.x;
          probe.heading=hero.heading;
        }
        return result;
      };
      drawFight=()=>{
        draw();
        const previous=lastDraw;
        lastDraw=performance.now();
        if (probe?.startX==null || probe.elapsed!=null) return;
        probe.elapsed=lastDraw-probe.release;
        probe.frameMs=lastDraw-previous;
        const hero=match.f[0];
        probe.skipped=hero.action!=='dash';
        probe.dx=hero.x-probe.startX;
      };
      window.prepare=()=>{
        clearInput();
        match.reset(false);
        match.intro=0;
        window.probe=probe={contacts:[]};
      };
    },{eco,interval});
    await page.waitForFunction(()=>match.clock>.5);
    const times=[];
    let skipped=0,outside=0,longFrames=0,slowResponses=0;
    const keys=await Promise.all(['right','left'].map(k=>page.locator('.pad0 .'+k).boundingBox()));
    for (let i=0;i<count+2;i++) {
      const r=keys[i%2];
      await page.evaluate(()=>{prepare();return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));});
      for (let j=0;j<2;j++) await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
      try {
        await page.waitForFunction(()=>window.probe.outside || window.probe.elapsed!=null,null,{timeout:2500});
      } catch (error) {
        console.error(width,height,eco,i,await page.evaluate(()=>{
          const {action,heading,x}=match.f[0];
          const reason=window.probe.release==null?'Missing pointer event':
            window.probe.startX==null?'No dash after valid taps':'No submitted frame after dash';
          return {reason,...window.probe,action,heading,x};
        }));
        throw error;
      }
      const sample=await page.evaluate(()=>window.probe);
      const {contacts,heading,dx,elapsed}=sample;
      assert.deepEqual(contacts.map(e=>e[0]),['pointerdown','pointerup','pointerdown','pointerup']);
      assert.ok(contacts.every((e,j)=>!j || e[1]>=contacts[j-1][1]),'Non-monotonic contacts');
      const flags=[];
      if (sample.outside) flags.push('tap outside 170/'+interval+'/170 ms');
      if (sample.skipped) flags.push('dash animation skipped');
      if (sample.frameMs>200) flags.push('paint gap >200 ms');
      if (elapsed>200) flags.push('response >200 ms');
      if (flags.length) console.error(width,height,eco?'eco':'normal',i<2?'warmup':'sample',i<2?i+1:i-1,
        flags.join(', '),sample);
      if (sample.outside || sample.skipped) process.exitCode=1;
      if (sample.outside) {
        if (i>=2) outside++;
        continue;
      }
      assert.equal(heading,i%2?-1:1,'Dash heading');
      assert.ok(Number.isFinite(sample.frameMs) && sample.frameMs>=0,'Monotonic draw timestamp');
      assert.ok(!sample.skipped || dx*heading>0,'No submitted displacement after dash');
      assert.ok(Number.isFinite(elapsed) && elapsed>=0,'Monotonic touch timestamp');
      if (i>=2) {
        times.push(elapsed);
        if (sample.skipped) skipped++;
        if (sample.frameMs>200) longFrames++;
        if (elapsed>200) slowResponses++;
      }
    }
    assert.deepEqual(errors,[]);
    times.sort((a,b)=>a-b);
    const n=times.length;
    assert.equal(n+outside,count);
    const median=n?(times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2:null;
    const pct=q=>n?times[Math.ceil(n*q)-1].toFixed(1):'n/a';
    console.log(width+'×'+height,eco?'eco':'normal',n,'dashes, ms p50',median?.toFixed(1)??'n/a',
      'p95',pct(.95),'max',pct(1),'skipped animations',skipped,'outside tap window',outside,
      'paint gaps >200 ms',longFrames,'responses >200 ms',slowResponses);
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
