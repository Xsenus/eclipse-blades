'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/hit-flash.cjs
// Only the filter bounds differ. Both paths draw the same hit with brightness(2.8).
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const runs=Number(process.env.RUNS??0);
assert.ok(Number.isInteger(runs) && runs>=0);
const median=rows=>rows.sort((a,b)=>a-b)[Math.floor(rows.length/2)];

async function check(browser,width,height,dpr) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const count=runs && width===390 ? 12:0;
    const pixels=await page.evaluate(async count=>{
      await document.fonts.ready;
      activate('versus');
      ids=['lyra','golem'].map(heroIndex);
      arena=arenaIndex('ring');
      activate('arena');
      await launch();
      const portrait=portraitFight.matches;
      function sample(ticks) {
        const m=new Match('versus',ids,arena,1,()=>{});
        m.intro=0;
        m.f[1].x=m.f[0].x+620;
        for (const f of m.f) f.energy=60;
        for (let i=0;i<ticks;i++) {
          m.step(1/120,i?[{},{}]:[{special:true},{special:true}]);
          if (i%2===0) fightLens(m,portrait);
        }
        return m;
      }
      match=sample(106);
      const target=match.f[1];
      if (target.hp!==76 || match.stats[0].vaults!==1 || target.flash<=0) throw Error('Expected a hit after the vault');
      const optimized=clipHitFlash,direct=()=>{};
      const draw=()=>drawMatch(match,false,portrait);
      function capture(clip) {
        clipHitFlash=clip;
        ctx.resetTransform();
        ctx.fillStyle='#394123';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        draw();
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      }
      let max=0,changed=0,total=0;
      function compare() {
        const before=capture(direct),after=capture(optimized);
        for (let i=0;i<before.length;i++) {
          const d=Math.abs(before[i]-after[i]);
          max=Math.max(max,d);
          changed+=d!==0;
          total+=d;
        }
      }
      compare();
      const flash=target.flash,bright=capture(optimized);
      target.flash=0;
      const plain=capture(optimized);
      target.flash=flash;
      if (!bright.some((v,i)=>v>plain[i]+50)) throw Error('Missing hit flash');
      if (ctx.filter!=='none') throw Error('Leaked filter');
      // The filter must follow rotation and both facings even at a corner.
      const {dir,time,x}=target;
      target.time=.12;
      target.dir=1;
      target.x=70;
      compare();
      target.dir=-1;
      target.x=1210;
      compare();
      Object.assign(target,{dir,time,x});
      portraitCameras.delete(match);
      draw();
      // Precompute the 12 poses from contact to recovery. Each timing
      // includes rendering the entire frame but excludes simulation time.
      const frames=Array.from({length:count},(_,i)=>sample(103+i*2));
      if (frames.some(m=>m.f[1].flash<=0 || m.f[1].action!=='hurt')) throw Error('Expired flash');
      window.batch=fast=>{
        clipHitFlash=fast?optimized:direct;
        for (let i=0;i<count;i++) drawMatch(frames[i],false,portrait);
        ctx.getImageData(0,0,1,1);
        clipHitFlash=optimized;
      };
      return {width:canvas.width,height:canvas.height,max,changed,total};
    },count);
    console.log(width+'×'+height,'DPR',dpr,pixels);
    // Rasterization can round a handful of edge samples differently.
    assert.ok(pixels.max<12 && pixels.total<8000,'Changed flash pixels');
    if (count) {
      const client=await page.context().newCDPSession(page);
      await client.send('Performance.enable',{timeDomain:'threadTicks'});
      const cpu=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
      const samples=[[],[]];
      for (let i=0;i<=runs;i++) for (const fast of i%2?[1,0]:[0,1]) {
        const start=await cpu();
        await page.evaluate(flag=>window.batch(flag),fast);
        const elapsed=await cpu()-start;
        if (i) samples[fast].push(1000*elapsed/count);
      }
      const [before,after]=samples.map(median);
      console.log(runs,'pairs, median CPU ms per hit frame',before.toFixed(3),'→',after.toFixed(3));
    }
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    for (const dims of [[390,844,2],[390,844,3],[320,568,2],[844,390,2]])
      await check(browser,...dims);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
