'use strict';
// Drive actual game frames with known timestamps, independent of host load.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[],requests=new Set();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.add(new URL(r.url()).pathname.split('/assets/')[1]));
    await page.addInitScript(()=>{
      const queued=new Map();
      let id=0,now=0;
      window.requestAnimationFrame=fn=>{queued.set(++id,fn);return id;};
      window.cancelAnimationFrame=id=>queued.delete(id);
      window.tick=ms=>{
        now+=ms;
        const work=[...queued.values()];
        queued.clear();
        for (const fn of work) fn(now);
        if (!work.length) throw Error('No scheduled frame');
      };
    });
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const start=()=>page.evaluate(async()=>{
      activate('versus');
      await Promise.all([...document.querySelectorAll('.faces img')].map(img=>img.decode()));
      activate('arena');
      const paint=drawFight;
      let paints=0;
      drawFight=()=>{paints++;paint();};
      await launch();
      tick(0);
      if (paints!==1) throw Error('Opening frame painted '+paints+' times');
      drawFight=paint;
      match.intro=0;
      return match.f.map(p=>[p.hero.portrait,fightPortrait(p.hero).naturalWidth]);
    });
    const frames=(count,ms)=>page.evaluate(([count,ms])=>{
      for (let n=0;n<count;n++) tick(ms);
      return [canvas.width,canvas.height,game.classList.contains('reduced')];
    },[count,ms]);
    const rotate=async(width,height)=>{
      await page.setViewportSize({width,height});
      // Mobile WebKit may dispatch the media query change after resize.
      await page.waitForFunction(portrait=>portraitFight.matches===portrait &&
        fieldLayout===(portrait?'portrait':'wide'),width<height,{polling:10,timeout:3000});
    };
    const native=[1392,783,false],balanced=[1120,630,false];
    const portraits=await start();
    for (const [id,size] of portraits) {
      assert.ok(size>=189*1392/1280*504/500 && size<504);
      assert.ok(requests.has('thumbs/'+id+'.webp'));
    }
    // The profile screen may upgrade the first portrait. The other stays small.
    assert.ok(!requests.has(portraits[1][0]+'.webp'));
    assert.deepEqual(await frames(1,90),native);
    assert.deepEqual(await frames(10,1000/60),native);
    assert.deepEqual(await frames(2,1000/30),native);
    await page.evaluate(()=>{
      match.f[1].x=match.f[0].x+170;
      keyState(0,'light',true);
      keyState(0,'light',false);
    });
    assert.deepEqual(await frames(1,1000/30),balanced);
    assert.equal(await page.evaluate(()=>match.f[0].action),'light');
    assert.deepEqual(await frames(18,1000/60),balanced);
    assert.equal(await page.evaluate(()=>match.f[1].hp),92);
    await page.evaluate(()=>{
      match.f[0].action='special';
      match.f[0].time=.24;
      drawFight();
    });
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/adaptive.png',scale:'css'});
    await rotate(390,844);
    assert.equal(await page.evaluate(()=>canvas.width),784);
    await rotate(844,390);
    assert.deepEqual(await frames(1,17),balanced);
    // Two isolated long frames and a recovery must not reduce the field.
    assert.deepEqual(await frames(2,33),balanced);
    assert.deepEqual(await frames(10,17),balanced);
    assert.deepEqual(await frames(8,33),balanced);
    assert.deepEqual(await frames(1,33),[960,540,true]);
    assert.deepEqual(await frames(14,17),[960,540,true]);
    assert.equal(await page.evaluate(()=>sceneryStep()),3);
    assert.equal(await page.evaluate(()=>save.lightGraphics===true),false);
    await page.evaluate(async()=>{await launch();tick(0);});
    assert.deepEqual(await frames(1,17),native);
    assert.equal(await page.evaluate(()=>sceneryStep()),1);
    assert.deepEqual(await frames(2,100),native);
    assert.deepEqual(await frames(1,100),[960,540,true]);
    assert.deepEqual(await frames(2,100),[960,540,true]);
    await page.evaluate(async()=>{await launch();tick(0);});
    assert.deepEqual(await frames(1,17),native);
    await page.evaluate(()=>{save.eco=true;});
    assert.deepEqual(await frames(12,1000/30),native);
    // Portrait is already narrower than 960. Both tiers must still reduce
    // actual pixel work without resizing HUD, inputs or the visible stage.
    const layout=()=>page.evaluate(()=>['#battle','.duelBanner','.pad0 .light'].map(selector=>{
      const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
      return [x,y,width,height];
    }));
    const shot=async name=>{
      if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/adaptive-portrait-'+name+'.png',scale:'css'});
    };
    await rotate(390,844);
    await page.evaluate(async()=>{
      save.eco=false;
      await launch();
      match.intro=0;
      match.f[1].x=match.f[0].x+170;
      tick(0);
    });
    const boxes=await layout();
    const full=await frames(1,90);
    assert.equal(full[0],784);
    assert.equal(await page.evaluate(()=>sceneryStep()),1);
    assert.deepEqual(await frames(8,17),full);
    assert.deepEqual(await frames(2,33),full);
    await shot('full');
    const [x,y,w,h]=boxes[2];
    await page.touchscreen.tap(x+w/2,y+h/2);
    const middle=await frames(1,33);
    assert.equal(middle[0],672);
    assert.equal(middle[2],false);
    assert.equal(await page.evaluate(()=>match.f[0].action),'light');
    assert.deepEqual(await layout(),boxes);
    await shot('balanced');
    assert.deepEqual(await frames(8,33),middle);
    const low=await frames(1,33);
    assert.equal(low[0],560);
    assert.equal(low[2],true);
    assert.ok(low[0]*low[1]<full[0]*full[1]*.52);
    assert.deepEqual(await layout(),boxes);
    await shot('reduced');
    assert.deepEqual(await page.evaluate(()=>[match.f[1].hp,sceneryStep(),!!save.lightGraphics]),[92,3,false]);
    assert.deepEqual(await frames(12,17),low);
    await rotate(844,390);
    assert.deepEqual(await frames(1,17),native);
    await rotate(390,844);
    assert.deepEqual(await frames(1,17),low);
    // Rematch restores native. Manual light graphics starts at the lowest
    // tier directly, whereas the 30 FPS cap alone must not force it.
    await page.evaluate(async()=>{save.eco=true;await launch();tick(0);});
    assert.deepEqual(await frames(15,1000/30),full);
    assert.deepEqual(await frames(5,80),low);
    await page.evaluate(async()=>{save.lightGraphics=true;await launch();tick(0);});
    assert.deepEqual(await frames(1,17),low);
    // Resizing the same portrait should recompute from the new viewport,
    // never compound the reduction. Include a width below the native floor.
    for (const [width,height,expected] of [[320,568,512],[430,932,608],[390,844,560]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>canvas.width===w,expected,{polling:10,timeout:3000});
      const [w,h]=await frames(1,17);
      assert.ok(w>=width && w*h<=960*540);
    }
    await page.evaluate(()=>{save.eco=false;save.lightGraphics=false;});
    // A larger display needs the full portrait for a crisp, wider banner.
    await page.evaluate(()=>home());
    await page.setViewportSize({width:915,height:440});
    const larger=await start();
    assert.ok(larger.every(([,size])=>size===504));
    assert.deepEqual(errors,[]);
    console.log('Wide and portrait tiers, rematch, rotation, tap, HUD and 30 Hz OK', {full,middle,low});
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
