'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/panorama.cjs
// RUNS=0 checks correctness and memory lifetime without collecting timings.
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
    // A translucent panorama and a two-part opaque one exercise both paths.
    for (const stage of ['roofs','express','shrine','falls']) {
      const result=await page.evaluate(async id=>{
        await document.fonts.ready;
        activate('versus');
        arena=arenaIndex(id);
        activate('arena');
        await launch();
        const direct=(s,bg,dx)=>paintPanorama(ctx,s,bg,dx),cached=drawPanorama;
        const paint=paintPanorama,atmosphere=weather;
        let scales=0,effects=0;
        paintPanorama=(...args)=>{scales++;paint(...args);};
        weather=(...args)=>{effects++;atmosphere(...args);};
        window.series=(fast,count)=>{
          releasePanorama();
          drawPanorama=fast?cached:direct;
          match=new Match('versus',ids,arena,1,()=>{});
          for(let i=0;i<count;i++) {
            for(let tick=0;tick<2;tick++) match.step(1/120,[{},{}]);
            drawMatch(match,false,true);
          }
          ctx.getImageData(0,0,1,1);
          drawPanorama=cached;
        };
        window.series(true,24);
        paintPanorama=paint;
        weather=atmosphere;
        if (scales!==4 || effects!==24) throw Error('Expected four projections and 24 weather frames');
        const layer=stillView.surface.canvas;
        if (layer.width!==canvas.width || layer.height!==canvas.height) throw Error('Changed pixel density');
        const draw=()=>drawMatch(match,false,true);
        function capture(path) {
          drawPanorama=path;
          ctx.resetTransform();
          ctx.fillStyle='#394123';
          ctx.fillRect(0,0,canvas.width,canvas.height);
          draw();
          return ctx.getImageData(0,0,canvas.width,canvas.height).data;
        }
        let max=0,changed=0;
        function compare() {
          const a=capture(direct),b=capture(cached);
          for(let i=0;i<a.length;i++) if (a[i]!==b[i]) {
            changed++;
            max=Math.max(max,Math.abs(a[i]-b[i]));
          }
        }
        compare();
        match.f[0].action='special';
        match.f[0].time=.01;
        compare();
        if (!stillView.valid) throw Error('Charging interrupted a stationary projection');
        // A settling camera may reuse subpixel drift only until its total
        // displacement from the painted projection exceeds the bound.
        const m=stillView.matrix,offset=stillView.dx;
        for(const [pixels,expected] of [[1/256,true],[1/128,true],[3/256,false]]) {
          if (holdsProjection(stillView,m,offset+pixels/m.a)!==expected)
            throw Error('Incorrect portrait projection tolerance');
        }
        match.focus+=40;
        compare();
        if (stillView.valid) throw Error('Reused stale parallax');
        for(let i=0;i<4;i++) draw();
        compare();
        if (!stillView.valid || stillView.surface.canvas!==layer) throw Error('Did not reuse surface');
        layer.dispatchEvent(new Event('contextlost'));
        if (stillView.valid) throw Error('Using lost context');
        draw();
        match.f[0].x+=100;
        match.clock+=.12;
        draw();
        if (stillView.valid) throw Error('Reused stale camera position');
        for(let i=0;i<4;i++) draw();
        compare();
        const bytes=layer.width*layer.height*4;
        // A browser that cannot allocate another canvas must still show the arena.
        releasePanorama();
        const get=HTMLCanvasElement.prototype.getContext;
        try {
          HTMLCanvasElement.prototype.getContext=()=>null;
          for (let i=0;i<4;i++) draw();
          if (stillView.surface!==null || stillView.valid) throw Error('Missing fallback');
          compare();
        } finally {HTMLCanvasElement.prototype.getContext=get;}
        return {max,changed,bytes};
      },stage);
      console.log(stage,'DPR',dpr,result);
      // Blending the native pixels via an intermediate transparent surface may round a few channels differently.
      assert.ok(result.max<=12 && result.changed<result.bytes*.01,'Unexpected pixel changes');
      assert.ok(result.bytes<=1600*900*4);
      if (runs) {
        const rows=[[],[]],frames=24;
        for(let i=0;i<=runs;i++) for(const fast of i%2?[1,0]:[0,1]) {
          const start=await cpu();
          await page.evaluate(args=>window.series(...args),[fast,frames]);
          const elapsed=await cpu()-start;
          if (i) rows[fast].push(elapsed*1000/frames);
        }
        const [before,after]=rows.map(median);
        console.log(runs,'pairs, first 24 intro frames, median CPU ms/frame',before.toFixed(3),'→',after.toFixed(3));
      }
      await page.evaluate(()=>{
        window.series(true,8);
        window.held=stillView.surface.canvas;
      });
      await page.setViewportSize({width:844,height:390});
      await page.evaluate(()=>{
        resize();drawFight();
        if (stillView || window.held.width) throw Error('Buffer retained in landscape');
      });
      await page.setViewportSize({width:390,height:844});
      await page.evaluate(()=>{
        resize();
        window.series(true,8);
        const layer=stillView.surface.canvas;
        home();
        if (stillView || layer.width) throw Error('Buffer retained on exit');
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
