'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/leaves.cjs
// Compare the forest weather pass only. RUNS=0 skips CPU timing.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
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
    const client=await page.context().newCDPSession(page);
    if (runs) await client.send('Performance.enable',{timeDomain:'threadTicks'});
    const cpu=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
    for (const stage of ['shrine','falls']) {
      await page.emulateMedia({reducedMotion:'no-preference'});
      const result=await page.evaluate(async ({id,portrait})=>{
        await document.fonts.ready;
        activate('versus');
        ids=(id==='shrine'?['aya','ulf']:['goro','ruta']).map(heroIndex);
        arena=arenaIndex(id);
        activate('arena');
        await launch();
        match.intro=0;
        const cached=stageLight,pass=forestWeather;
        let matrix,offset;
        forestWeather=(s,t,dx)=>{matrix=ctx.getTransform();offset=dx;pass(s,t,dx);};
        const draw=()=>drawMatch(match,false,portrait);
        for(let i=0;i<6;i++) draw();
        forestWeather=pass;
        // Keep the original 24 vector transforms as a reference. On falls
        // only the stationary light changes, so use the same waterfall code.
        function reference(stage,t,dx) {
          if(stage==='falls') return pass(stage,t,dx);
          ctx.save();ctx.translate(-dx,0);
          for(let i=0;i<24;i++) {
            const v=i*2.64+t*(.97+i%3*.35);
            const y=(i*179+t*(49+i%8*7))%652-58;
            const x=(i*437+83*t+32*Math.cos(v))%1710-246;
            ctx.save();ctx.translate(x,y);ctx.rotate(v);
            ctx.scale(.37+.57*Math.abs(Math.sin(v)),.85);
            ctx.fillStyle=i%3===0?'#ffb354db':i%3===1?'#f04129bc':'#ff7829b3';
            ctx.fill(mapleLeaf);ctx.restore();
          }
          ctx.globalAlpha=.6+.23*Math.sin(t*3);
          for(const x of [312,658,975]) glow(x,438,35,'#ff944e99');
          ctx.restore();
        }
        function capture(fast,t) {
          stageLight=fast?cached:glow;
          ctx.resetTransform();
          ctx.fillStyle='#395237';
          ctx.fillRect(0,0,canvas.width,canvas.height);
          ctx.setTransform(matrix);
          (fast?pass:reference)(id,t,offset);
          return ctx.getImageData(0,0,canvas.width,canvas.height).data;
        }
        let max=0,above=0,previous;
        for(const t of [.05,.6,1.2,3.9,12.5]) {
          const a=capture(false,t),b=capture(true,t);
          let changed=false;
          for(let i=0;i<a.length;i++) {
            const error=Math.abs(a[i]-b[i]);
            max=Math.max(max,error);
            if (error>4) above++;
            if (previous && previous[i]!==b[i]) changed=true;
          }
          if (previous && !changed) throw Error('Animation stopped');
          previous=b;
        }
        window.series=(fast,n)=>{
          const weather=fast?pass:reference;
          stageLight=fast?cached:glow;
          ctx.setTransform(matrix);
          for(let i=0;i<n;i++) weather(id,i/60,offset);
          ctx.getImageData(0,0,1,1);
          stageLight=cached;
        };
        window.layers=()=>Array.from(stillView?.lights?.values()||[],tile=>tile.layer);
        window.project=draw;
        return {max,above,bytes:window.layers().reduce((n,l)=>n+l.width*l.height*4,0)};
      },{id:stage,portrait:width<height});
      console.log(stage,width+'×'+height,'DPR',dpr,result);
      assert.ok(result.max<=12 && result.above<20,'Unexpected pixel difference');
      if (width<height) assert.ok(result.bytes>0 && result.bytes<=1024*1024);
      else assert.equal(result.bytes,0);
      if (runs && (width<height || stage==='shrine')) {
        const rows=[[],[]],frames=240;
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
        const layers=window.layers();
        match.focus+=80;
        window.project();
        if (layers.some(l=>l.width)) throw Error('Stale light after camera move');
        for(let i=0;i<5;i++) window.project();
        const active=window.layers();
        home();
        if (stillView || active.some(l=>l.width)) throw Error('Light retained on exit');
      });
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.evaluate(id=>{
        ctx.resetTransform();
        ctx.fillStyle='#000';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        forestWeather(id,.7,0);
        if (!reduceWharfMotion.matches || ctx.getImageData(0,0,canvas.width,canvas.height).data.some((n,i)=>i%4!==3 && n))
          throw Error('Forest weather still drawn under reduced motion');
      },stage);
    }
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {for (const dims of [[390,844,2],[390,844,3],[844,390,2]]) await check(browser,...dims);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
