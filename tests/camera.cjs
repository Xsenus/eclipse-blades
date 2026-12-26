// Inspect the actual world transform, including the canvas pixel budget, on rotation.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await page.evaluate(async()=>{
      activate('training');
      activate('arena');
      await launch();
      match.step=()=>{};
    });
    for (const [width,height] of [[390,844],[320,568],[844,390],[768,1024],[412,915]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const portrait=width<height;
      for (const scene of ['near','distant','air','wall','label']) {
        const sample=await page.evaluate(scene=>{
          match.reset(false);
          const [a,b]=match.f;
          a.x=560;b.x=720;
          if (scene==='distant') {a.x=70;b.x=1210;}
          if (scene==='air') {a.y=216;a.action='jump';}
          if (scene==='wall') {a.x=1040;b.x=1210;}
          if (scene==='label') {
            a.action='special';a.time=.22;
            match.say(b,'ПАРИРОВАНИЕ!');
          }
          match.focus=(a.x+b.x)/2;
          const original=fighterArt;
          let transform;
          fighterArt=(...args)=>{
            transform=ctx.getTransform();
            original(...args);
          };
          try { drawFight(); } finally { fighterArt=original; }
          const {a:sx,d:sy,e:x,f:y}=transform;
          const rect=canvas.getBoundingClientRect();
          return {
            zoom:sx*1280/canvas.width,stretch:Math.abs(sx-sy),pixels:canvas.width*canvas.height,
            top:y+sy*(floorY-a.y-255),left:x+sx*(a.x-63),right:x+sx*(b.x+63),
            width:canvas.width,height:canvas.height,visibleHeight:rect.height,
            banner:$('.duelBanner').getBoundingClientRect().bottom-rect.top,
            lesson:$('.lesson').getBoundingClientRect().top-rect.bottom
          };
        },scene);
        assert.ok(sample.pixels<=1600*900);
        assert.ok(sample.stretch<.0001 && sample.top>0 && sample.left>0 && sample.right<sample.width);
        if (portrait) {
          assert.ok(sample.visibleHeight>width*.68 && sample.banner<1 && sample.lesson>=0);
          if (scene==='near') assert.ok(sample.zoom>2);
          if (scene==='distant') assert.ok(Math.abs(sample.zoom-1)<.0001);
        } else {
          assert.equal(sample.width*9,sample.height*16);
          assert.equal(sample.zoom,1);
        }
        if (process.env.SHOTS) await page.screenshot({scale:'css',path:process.env.SHOTS+'/camera-'+width+'-'+scene+'.png'});
      }
      console.log(width+'×'+height+' OK');
    }
    await page.evaluate(()=>{
      // Check detached hazards on either side, including targets that riders leave behind.
      for (const x of [145,1135]) {
        const center=1280-x;
        for (const patch of [
          {dive:{x}},{phantomX:x},{phantom:{x}},{crescent:{x}},{beacon:{x}},{ridge:{x}},
          {geyserX:x},{bolts:[{x}]},{effects:[{type:'phantomStrike',x}]}
        ]) {
          const {bolts,effects,...special}=patch;
          const f=[{x:center,...special},{x:center+(x<640?-160:160)}];
          const lens=fightLens({f,clock:0,bolts,effects},true);
          if (lens.left>x-50 || lens.left+1280/lens.zoom<x+50) throw Error(JSON.stringify(patch));
        }
      }
      // A rapid retreat must fit instantly. Zooming back in takes time, independent of repaint rate.
      const eased=hz=>{
        const state={f:[{x:550},{x:710}],clock:0};
        const lens=()=>fightLens(state,true);
        const near=lens().zoom;
        state.f[0].x=70;state.f[1].x=1210;state.clock+=1/hz;
        if (lens().zoom!==1) throw Error('Retreat cropped');
        state.f[0].x=550;state.f[1].x=710;
        for (let i=0;i<hz/2;i++) { state.clock+=1/hz; lens(); }
        const {zoom}=lens();
        if (zoom<=1 || zoom>=near || Math.abs(lens().zoom-zoom)>1e-8) throw Error('Unstable zoom');
        return zoom;
      };
      if (Math.abs(eased(30)-eased(60))>1e-8) throw Error('Frame-dependent camera');
      adjustResolution(0);
      for (let i=0;i<5;i++) adjustResolution(.06);
      if (canvas.width*canvas.height>960*540) throw Error('Slow frame budget exceeded');
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>reduceWharfMotion.matches);
    assert.deepEqual(await page.evaluate(()=>fightLens(match,true)),{left:0,zoom:1});
    assert.deepEqual(errors,[]);
    console.log('Threats, easing, paused frames, resolution fallback and reduced motion OK');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
