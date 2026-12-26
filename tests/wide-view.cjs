'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=3 node tests/wide-view.cjs
// PRISM=1 adds both crystal arenas. WIDE_STAGE=geode times that arena.
// RUNS=0 checks the projection, memory lifetime and fallback without timings.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const runs=Number(process.env.RUNS??0);
const benchmark=process.env.WIDE_STAGE || 'canopy';
assert.ok(Number.isInteger(runs) && runs>=0);
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function check(browser,id,dpr) {
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const result=await page.evaluate(async id=>{
      await document.fonts.ready;
      activate('versus');
      ids=[heroIndex('yara'),heroIndex('brig')];
      arena=arenaIndex(id);
      if (arenas[arena]?.id!==id) throw Error('Unknown stage '+id);
      activate('arena');
      await launch();
      const cached=drawPanorama,direct=(stage,bg,dx)=>paintPanorama(ctx,stage,bg,dx);
      const draw=()=>drawMatch(match,false);
      const paint=paintPanorama;
      let projections=0;
      paintPanorama=(...args)=>{projections++;paint(...args);};
      window.series=(fast,scene,count)=>{
        releasePanorama();
        drawPanorama=fast?cached:direct;
        match=new Match('versus',ids,arena,1,()=>{});
        for(let i=0;i<216;i++) match.step(1/120,[{},{}]);
        match.intro=0;
        match.f[0].energy=100;
        projections=0;
        for(let i=0;i<count;i++) {
          for(let tick=0;tick<2;tick++) {
            const move=scene==='pan'?{right:true}:{special:scene==='strike' && !i && !tick};
            match.step(1/120,[move,{}]);
          }
          draw();
          // Flush every frame so an opaque full-canvas draw cannot cause the
          // browser to skip the previous frames when it submits a batch.
          ctx.getImageData(0,0,1,1);
        }
        drawPanorama=cached;
        return [projections,match.f[1].hp];
      };
      const [moving]=window.series(true,'pan',20);
      const [held]=window.series(true,'hold',40);
      if (moving!==20 || held>=40 || !wideView?.valid || stillView) throw Error('Unexpected projection reuse');
      const surface=wideView.surface.canvas;
      const bytes=surface.width*surface.height*4;
      if (surface.width!==canvas.width || surface.height!==canvas.height) throw Error('Changed density');
      // Direct painting bypasses camera invalidation. It must bypass
      // the associated light tiles as well when we change the projection.
      const cachedLight=stageLight,directLight=(x,y,r,color,dx=0)=>glow(x-dx,y,r,color);
      function capture(path) {
        drawPanorama=path;
        stageLight=path===direct?directLight:cachedLight;
        ctx.resetTransform();
        ctx.fillStyle='#384651';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        draw();
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      }
      let max=0,total=0,count=0;
      function compare() {
        const a=capture(direct),b=capture(cached);
        for(let i=0;i<a.length;i++) {
          const delta=Math.abs(a[i]-b[i]);
          max=Math.max(max,delta);
          total+=delta;
        }
        count+=a.length;
      }
      compare();
      // Use a known exact starting projection for the accumulated drift test.
      match.focus+=1;
      for(let i=0;i<5;i++) draw();
      const last=wideView.matrix;
      match.focus+=.01;
      compare();
      if (wideView.matrix!==last || !wideView.valid) throw Error('Subpixel drift missed');
      for(let i=0;i<10;i++) match.focus+=.01;
      compare();
      if (wideView.valid) throw Error('Cumulative parallax drift');
      for(let i=0;i<5;i++) draw();
      match.zoom+=.1;
      compare();
      if (wideView.valid) throw Error('Stale zoom');
      for(let i=0;i<5;i++) draw();
      if (wideView.surface.canvas!==surface) throw Error('Reallocated during pan');
      surface.dispatchEvent(new Event('contextlost'));
      if (wideView.valid) throw Error('Lost context still valid');
      compare();
      releasePanorama();
      if (surface.width) throw Error('Retained projection');
      const get=HTMLCanvasElement.prototype.getContext;
      try {
        HTMLCanvasElement.prototype.getContext=()=>null;
        for(let i=0;i<6;i++) draw();
        if (wideView.surface!==null || wideView.valid) throw Error('Missing direct fallback');
        compare();
      } finally {HTMLCanvasElement.prototype.getContext=get;}
      return {bytes,max,mean:total/count,held,moving};
    },id);
    console.log(id,'DPR',dpr,result);
    assert.ok(result.bytes<=1600*900*4 && result.max<=12 && result.mean<.05);
    if (runs && id===benchmark) {
      const client=await page.context().newCDPSession(page);
      await client.send('Performance.enable',{timeDomain:'threadTicks'});
      const cpu=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
      for(const [scene,count] of [['strike',120],['hold',60],['pan',30]]) {
        const rows=[[],[]],draws=[];
        for(let i=0;i<=runs;i++) for(const fast of i%2?[1,0]:[0,1]) {
          const start=await cpu();
          const [scaled,hp]=await page.evaluate(args=>window.series(...args),[fast,scene,count]);
          const elapsed=await cpu()-start;
          assert.equal(hp,scene==='strike'?77:100);
          if (i) rows[fast].push(elapsed*1000/count);
          draws[fast]=scaled;
        }
        const [before,after]=rows.map(median);
        console.log(scene,runs,'pairs, median CPU ms/frame',before.toFixed(3),'→',after.toFixed(3),'projections',draws);
      }
    }
    await page.evaluate(()=>{
      window.series(true,'hold',40);
      window.oldLayer=wideView.surface.canvas;
      for(let i=0;i<5;i++) adjustResolution(.1);
      drawFight();
      if (window.oldLayer.width || wideView.w!==960) throw Error('Stale resolution');
      for(let i=0;i<4;i++) drawFight();
      window.oldLayer=wideView.surface.canvas;
    });
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{
      resize();
      drawFight();
      if (window.oldLayer.width || wideView) throw Error('Retained layer on rotation');
    });
    await page.setViewportSize({width:844,height:390});
    await page.evaluate(()=>{
      resize();
      window.series(true,'hold',40);
      const capped=wideView.surface.canvas;
      canvas.width=1920;
      canvas.height=1080;
      for(let i=0;i<5;i++) drawFight();
      if (capped.width || wideView) throw Error('Oversized phone cache');
      resize();
      window.series(true,'hold',40);
      const active=wideView.surface.canvas;
      home();
      if (active.width || wideView || stillView) throw Error('Retained layer on exit');
    });
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const stages=new Set([benchmark,'canopy','roofs']);
    if (process.env.PRISM==='1') stages.add('geode').add('terrace');
    if (process.env.KITCHEN==='1') stages.add('bistro').add('market');
    if (process.env.TOYBOX==='1') stages.add('workshop').add('railway');
    if (process.env.NOCTURNE==='1') stages.add('castle').add('chapel');
    if (process.env.STREET==='1') stages.add('yard').add('rooftop');
    if (process.env.NILE==='1') stages.add('delta').add('crypt');
    if (process.env.OLYMPUS==='1') stages.add('summit').add('maze');
    if (process.env.WEST==='1') stages.add('canyon').add('saloon');
    if (process.env.DRAGON==='1') stages.add('bamboo').add('palace');
    if (process.env.ORBIT==='1') stages.add('launch').add('lunar');
    if (process.env.DEPTHS==='1') stages.add('reef').add('abyss');
    for (const id of stages) await check(browser,id,id==='roofs'?3:2);
    const desktop=await browser.newPage({viewport:{width:1600,height:900}});
    await desktop.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await desktop.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await desktop.evaluate(async()=>{
      activate('versus');
      activate('arena');
      await launch();
      for(let i=0;i<6;i++) drawFight();
      if (phoneBattle.matches || wideView || stillView) throw Error('Unexpected desktop cache');
    });
    await desktop.close();
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
