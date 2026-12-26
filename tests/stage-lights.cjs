'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/stage-lights.cjs
// LANDSCAPE_ONLY=1 limits the run to 844×390 at both pixel densities.
// RUNS=0 runs just the pixel, animation, fallback and release checks.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const runs=Number(process.env.RUNS??0);
assert.ok(Number.isInteger(runs) && runs>=0);
const median=rows=>rows.sort((a,b)=>a-b)[Math.floor(rows.length/2)];
async function check(browser,dpr,portrait) {
  const viewport=portrait?{width:390,height:844}:{width:844,height:390};
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const client=await page.context().newCDPSession(page);
    if (runs) await client.send('Performance.enable',{timeDomain:'threadTicks'});
    const cpu=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
    const stages=portrait?['clouds','wolfhall','forge','sun','prism','sungate','launch','lunar','lighthouse','lantern']:['lighthouse','lantern','launch','lunar','canopy','cenote','clouds','wolfhall','forge'];
    for (const stage of stages) {
      const result=await page.evaluate(async ({id,portrait})=>{
        await document.fonts.ready;
        activate('versus');
        arena=arenaIndex(id);
        activate('arena');
        await launch();
        match.intro=0;
        const draw=window.drawStage=()=>drawMatch(match,false,portrait);
        window.projection=()=>portrait?stillView:wideView;
        const direct=(x,y,r,color,dx=0)=>glow(x-dx,y,r,color);
        match.focus+=12;
        const fast=stageLight,atmosphere=weather;
        let matrix,offset;
        weather=(s,t,dx)=>{matrix=ctx.getTransform();offset=dx;atmosphere(s,t,dx);};
        for(let i=0;i<6;i++) draw();
        weather=atmosphere;
        if (!portrait) {
          const lights=wideView.lights.size;
          for(let i=0;i<5;i++) {
            match.focus+=.001;
            draw();
          }
          if (!wideView.valid || wideView.lights.size!==lights)
            throw Error('Subpixel camera drift allocated another light');
        }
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
          const a=capture(direct),b=capture(fast);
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
          stageLight=cached?fast:direct;
          ctx.setTransform(matrix);
          // Include the intermittent forge flash even when both large
          // furnace glows exceed the pixel budget on dense displays.
          const start=id==='forge'?5:2;
          for(let i=0;i<n;i++) atmosphere(id,start+i/60,offset);
          ctx.getImageData(0,0,1,1);
          stageLight=fast;
        };
        window.layers=()=>Array.from(window.projection().lights.values(),tile=>tile.layer);
        return {max,bytes:window.layers().reduce((n,l)=>n+l.width*l.height*4,0)};
      },{id:stage,portrait});
      console.log(stage,viewport.width,'DPR',dpr,result);
      // The intermediate alpha blend can round individual channels differently.
      assert.ok(result.max<=5 && result.bytes<=1024*1024);
      if (stage==='clouds' || stage==='wolfhall' || !portrait) assert.ok(result.bytes>0);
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
        const layers=window.layers(),draw=window.drawStage;
        match.focus+=40;
        draw();
        if (window.projection().valid || layers.some(l=>l.width)) throw Error('Stale light after camera move');
        match.focus-=40;
        for(let i=0;i<6;i++) draw();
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
            if (calls!==2 || !window.projection().valid || window.layers().length) throw Error('No low-memory fallback');
          } finally {HTMLCanvasElement.prototype.getContext=get;}
          releasePanorama();
          for(let i=0;i<5;i++) draw();
        }
        const active=window.layers();
        home();
        if (stillView || wideView || active.some(l=>l.width)) throw Error('Light retained on exit');
      });
    }
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    for (const dpr of [2,3]) {
      if (process.env.LANDSCAPE_ONLY!=='1') await check(browser,dpr,true);
      await check(browser,dpr,false);
    }
  }
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
