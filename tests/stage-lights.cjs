'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/stage-lights.cjs
// RUNS=0 runs just the pixel, animation, fallback and release checks.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const runs=Number(process.env.RUNS??0);
assert.ok(Number.isInteger(runs) && runs>=0);
const median=rows=>rows.sort((a,b)=>a-b)[Math.floor(rows.length/2)];
async function check(browser,dpr) {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const client=await page.context().newCDPSession(page);
    if (runs) await client.send('Performance.enable',{timeDomain:'threadTicks'});
    const cpu=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
    for (const stage of ['clouds','wolfhall','forge','sun','prism','sungate']) {
      const result=await page.evaluate(async id=>{
        await document.fonts.ready;
        activate('versus');
        arena=arenaIndex(id);
        activate('arena');
        await launch();
        match.intro=0;
        const draw=()=>drawMatch(match,false,true);
        const fast=stageLight,atmosphere=weather;
        let matrix,offset;
        weather=(s,t,dx)=>{matrix=ctx.getTransform();offset=dx;atmosphere(s,t,dx);};
        for(let i=0;i<6;i++) draw();
        weather=atmosphere;
        function capture(path) {
          stageLight=path;
          ctx.resetTransform();
          ctx.fillStyle='#395237';
          ctx.fillRect(0,0,canvas.width,canvas.height);
          draw();
          return ctx.getImageData(0,0,canvas.width,canvas.height).data;
        }
        let max=0,previous;
        for(const t of [.5,2.7,6.1]) {
          match.clock=t;
          const a=capture(glow),b=capture(fast);
          let changed=false;
          for(let i=0;i<a.length;i++) {
            max=Math.max(max,Math.abs(a[i]-b[i]));
            if (previous && b[i]!==previous[i]) changed=true;
          }
          if (previous && !changed) throw Error('Animation stopped');
          previous=b;
        }
        // Execute only the weather pass, using the live projection and the
        // same animated frames in both paths. Read back to flush pending work.
        window.series=(cached,n)=>{
          stageLight=cached?fast:glow;
          ctx.setTransform(matrix);
          for(let i=0;i<n;i++) atmosphere(id,2+i/60,offset);
          ctx.getImageData(0,0,1,1);
          stageLight=fast;
        };
        window.layers=()=>Array.from(stillView.lights.values(),tile=>tile.layer);
        return {max,bytes:window.layers().reduce((n,l)=>n+l.width*l.height*4,0)};
      },stage);
      console.log(stage,'DPR',dpr,result);
      // The intermediate alpha blend can round individual channels differently.
      assert.ok(result.max<=5 && result.bytes<=1024*1024);
      if (stage==='clouds' || stage==='wolfhall') assert.ok(result.bytes>0);
      if (runs && result.bytes) {
        const rows=[[],[]],frames=100;
        for(let i=0;i<=runs;i++) for(const fast of i%2?[1,0]:[0,1]) {
          const start=await cpu();
          await page.evaluate(args=>window.series(...args),[fast,frames]);
          const elapsed=await cpu()-start;
          if (i) rows[fast].push(elapsed*1000/frames);
        }
        const [before,after]=rows.map(median);
        console.log(runs,'pairs, weather median CPU ms/frame',before.toFixed(3),'→',after.toFixed(3));
      }
      await page.evaluate(()=>{
        const layers=window.layers(),draw=()=>drawMatch(match,false,true);
        match.focus+=40;
        draw();
        if (stillView.valid || layers.some(l=>l.width)) throw Error('Stale light after camera move');
        match.focus-=40;
        for(let i=0;i<5;i++) draw();
        const rebuilt=window.layers();
        if (rebuilt.length!==layers.length) throw Error('Light missing after camera move');
        if (rebuilt.length) {
          rebuilt[0].dispatchEvent(new Event('contextlost'));
          draw();
          if (rebuilt.some(l=>l.width) || window.layers().length) throw Error('Lost light still in use');
          releasePanorama();
          for(let i=0;i<3;i++) draw();
          const get=HTMLCanvasElement.prototype.getContext;
          let calls=0;
          try {
            HTMLCanvasElement.prototype.getContext=function(...args) {
              return ++calls===1?get.apply(this,args):null;
            };
            for(let i=0;i<4;i++) draw();
            if (calls!==2 || !stillView.valid || window.layers().length) throw Error('No low-memory fallback');
          } finally {HTMLCanvasElement.prototype.getContext=get;}
          releasePanorama();
          for(let i=0;i<5;i++) draw();
        }
        const active=window.layers();
        home();
        if (stillView || active.some(l=>l.width)) throw Error('Light retained on exit');
      });
    }
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {for (const dpr of [2,3]) await check(browser,dpr);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
