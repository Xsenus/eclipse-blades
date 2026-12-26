'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/stick-zone.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
    const cdp=await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(7000);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const zone=value=>p.locator('[data-zone="'+value+'"]');
    const option=id=>p.locator('[data-option="'+id+'"]');
    const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frames();
    };
    async function touch(type,...touchPoints) {
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await frames();
    }
    const safe=async insets=>{
      await p.locator('.panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      const issues=await p.evaluate(({left=0,right=0,top=0,bottom=0})=>{
        const panel=$('.panel'),bad=[];
        if(panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1) bad.push('overflow');
        for(const b of panel.querySelectorAll('button,.joystick')) {
          const r=b.getBoundingClientRect();
          if (r.x<left || r.y<top || r.right>innerWidth-right || r.bottom>innerHeight-bottom ||
            r.width<44 || r.height<44 || !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) bad.push(b.outerHTML.slice(0,65));
        }
        return bad;
      },insets);
      assert.deepEqual(issues,[]);
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({padSize:115,muted:true,eco:true,padZone:'invalid'})));
    await p.reload();
    await tap('settings');
    assert.equal(await p.locator('[data-do=stickOptions]').count(),0);
    await option('padStick').tap();await option('padMirror').tap();
    for(const screen of screens) {
      await resize(screen);await safe(screen[2]);
    }
    await tap('stickOptions');
    assert.equal(await zone(1).getAttribute('aria-pressed'),'true');
    const sample=p.locator('.stickDemo .joystick');
    const previewWidths=[];
    for(const screen of screens) {
      await resize(screen);await safe(screen[2]);
      const r=await sample.boundingBox();
      previewWidths.push(r.width);
      // A diagonal slide above the steering area must not preview a step.
      const center={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
      await touch('touchStart',center);
      await touch('touchMove',{...center,x:center.x+20,y:center.y-r.height*.4});
      assert.equal(await p.locator('.stickDemo .right.held').count(),0);
      await touch('touchCancel');
      const base=Math.min(11,Math.max(6,r.width*.075));
      for(const factor of [1,.5,1.6]) {
        await zone(factor).tap();
        assert.equal(await zone(factor).locator('small').textContent(),'≈ '+Math.round(base*factor)+' px');
        const at=dx=>({id:1,x:r.x+r.width/2+dx,y:r.y+r.height/2});
        await touch('touchStart',at(base*.73));
        assert.equal(await p.locator('.stickDemo .right.held').count(),factor===.5?1:0);
        await touch('touchMove',at(-base*2));
        assert.equal(await p.locator('.stickDemo .left.held').count(),1);
        await touch('touchCancel');
        assert.ok(await p.evaluate(()=>!stick && !fingers.size && !hasTaps() && !$('.engaged,.held')));
      }
      console.log('Settings, safe areas and live preview OK',screen[0],screen[1]);
    }
    await zone(.5).tap();
    await tap('close');
    await option('padFloating').tap();await option('padGestures').tap();
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padZone===.5 && save.padMirror && save.padFloating && save.eco));
    await tap('training');await tap('arena');await tap('battle');
    await p.waitForFunction(()=>view==='fight' && match.intro<=0);
    for(const [index,screen] of screens.entries()) {
      await resize(screen);
      const r=await p.locator('#pads .joystick').boundingBox();
      assert.ok(Math.abs(r.width-previewWidths[index])<.05,'Subpixel CSS grid rounding');
      const dead=Math.min(11,Math.max(6,r.width*.075))*.5;
      const x=r.x+r.width*.67,y=r.y+r.height/2;
      assert.ok(x>screen[0]/2);
      const at=dx=>({id:1,x:x+dx,y});
      await touch('touchStart',at(0));
      await touch('touchMove',at(-dead*.74));
      assert.ok(await p.evaluate(()=>!inputs[0].left && !inputs[0].right));
      await touch('touchMove',at(-dead*1.35));
      await p.waitForFunction(()=>inputs[0].left && match.f[0].action==='walk');
      await touch('touchMove',at(-dead*.8));
      assert.ok(await p.evaluate(()=>inputs[0].left),'release hysteresis');
      await touch('touchMove',at(0));
      assert.ok(await p.evaluate(()=>!inputs[0].left));
      await touch('touchEnd');
    }
    await tap('pause');await tap('settings');await tap('stickOptions');
    await zone(1.6).tap();
    await tap('close');await tap('close');
    assert.equal(await p.evaluate(()=>dialog),'pause');
    await tap('close');
    const r=await p.locator('#pads .joystick').boundingBox();
    const origin={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
    await touch('touchStart',origin);
    await touch('touchMove',{...origin,x:origin.x+11});
    assert.ok(await p.evaluate(()=>!inputs[0].right));
    await touch('touchCancel');
    // Compare display deadlines without machine load: allow an early first
    // stride every frame and ensure the budget stays at 30 submissions per s.
    const timings=await p.evaluate(()=>{
      const saved=nextPaint;
      const stats=[];
      for(const hz of [60,90,120]){
        const run=early=>{
          nextPaint=null;
          paintDue(0);
          const frames=[];
          for(let i=1;i<=hz*10;i++) {
            const t=1000*i/hz;
            if(paintDue(t,early)) frames.push(t);
          }
          return [frames[0],frames.length];
        };
        stats.push([hz,run(false),run(true)]);
      }
      nextPaint=saved;
      return stats;
    });
    for(const [hz,[old,count],[first,total]] of timings) {
      assert.ok(first<old && count===300 && total===300);
      console.log(hz+' Hz: first eligible paint '+old.toFixed(1)+' → '+first.toFixed(1)+' ms, '+total+' paints in 10 s');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
