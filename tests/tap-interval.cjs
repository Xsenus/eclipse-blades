'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/tap-interval.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const old={muted:true,records:[3,9,8],padMirror:true,padSize:115,attackBuffer:120,jumpBuffer:true};
    await p.evaluate(s=>localStorage.setItem(slot,JSON.stringify(s)),old);
    await p.reload();
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const toggle=p.locator('[data-option=doubleTap]');
    const preset=ms=>p.locator('[data-interval="'+ms+'"]');
    const shot=async name=>{
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/tap-'+name+'.jpg',quality:92});
    };
    const double=async selector=>{
      const r=await p.locator(selector).boundingBox();
      for (let i=0;i<2;i++) await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
    };
    const check=async(insets,width)=>{
      await p.evaluate(async()=>{
        await Promise.all($('.panel').getAnimations().map(a=>a.finished));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      });
      assert.deepEqual(await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
        const bad=[],panel=$('.panel');
        if (panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1) bad.push('scroll');
        for (const el of panel.querySelectorAll('button,input,.doubleTapOption')) {
          const r=el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.left<left-1||r.top<top-1||r.right>innerWidth-right+1||r.bottom>innerHeight-bottom+1||
            !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))||
            (el.matches('button') && (el.scrollWidth>el.clientWidth+1 || r.height<44 || r.width<44)))
            bad.push(el.dataset.do||el.dataset.interval||el.className);
        }
        return bad;
      },wk?{}:insets),[],String(width));
    };
    await tap('settings');
    assert.equal(await toggle.isChecked(),false);
    await tap('tapOptions');
    assert.equal(await preset(240).getAttribute('aria-pressed'),'true');
    await preset(180).tap();
    await p.keyboard.press('Escape');
    assert.equal(await toggle.isChecked(),false);
    await toggle.tap();
    await tap('tapOptions');
    for(const ms of [180,240,320]) {
      await preset(ms).tap();
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(slot)).tapInterval),ms);
      assert.equal(await preset(ms).getAttribute('aria-pressed'),'true');
    }
    await double('.tapDemo');
    assert.match(await p.locator('.tapDemo output').innerText(),/Рывок!/);
    await shot('demo');
    await preset(240).tap();
    // Simulate a 280 ms gap with fixed timestamps on both browser engines.
    // Verify it survives the timeout and the second tap starts a fresh pair.
    const probe=await p.evaluate(()=>{
      const demo=$('.tapDemo'),t=Math.floor(performance.now())-400;
      window.tryTap=offset=>{
        for (const [type,stamp] of [['keydown',offset],['keyup',offset+40]])
          demo['on'+type]({type,key:'Enter',timeStamp:t+stamp,preventDefault(){}});
        return demo.querySelector('output').textContent;
      };
      tryTap(0);
      return tryTap(320);
    });
    assert.equal(probe,'Поздно · 280 мс');
    await p.waitForFunction(()=>!$('.tapDemo').classList.contains('tapReady'));
    assert.equal(await p.locator('.tapDemo output').innerText(),probe);
    assert.equal(await p.evaluate(()=>tryTap(570)),'Рывок! Пауза 210 мс');
    await preset(320).tap();
    assert.equal(await p.evaluate(()=>{tryTap(700);return tryTap(1020);}), 'Рывок! Пауза 280 мс');
    for (const [width,height,insets] of [[320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]]) {
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await check(insets,width);
      await shot(width+'-interval');
      await p.locator('.tapOptions .bar.gold').tap();
      await check(insets,width);
      await shot(width+'-settings');
      await tap('tapOptions');
    }
    await tap('close');
    await p.locator('[data-option=padStick]').tap();
    assert.equal(await p.locator('[data-do=tapOptions]').count(),0);
    await p.locator('[data-option=padStick]').tap();
    await p.reload();
    assert.ok(await p.evaluate(()=>save.doubleTap && save.tapInterval===320 && !save.padStick));
    for (const [k,v] of Object.entries(old)) assert.deepEqual(await p.evaluate(k=>save[k],k),v);
    await tap('training');await tap('arena');await tap('battle');
    await p.waitForSelector('.pad0 .left');
    await p.evaluate(()=>{match.freeze=120;});
    await double('.pad0 .left');
    assert.deepEqual(await p.evaluate(()=>[taps[0].dash,taps[0].dashDirection]),[true,-1]);

    if (cdp) {
      const r=await p.locator('.pad0 .right').boundingBox();
      const finger={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
      const press=async timestamp=>{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger],timestamp});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[],timestamp:timestamp+.04});
      };
      for (const ms of [180,240,320]) {
        for (const gap of [150,210,285,330]) {
          await p.evaluate(ms=>{clearInput();save.tapInterval=ms;},ms);
          const start=Date.now()/1000;
          await press(start);
          await press(start+.04+gap/1000);
          assert.equal(await p.evaluate(()=>!!taps[0].dash),gap<=ms,'Touch gap '+gap+' ms, preset '+ms);
        }
      }
    }
    // Measure boundary values with explicit event times, independent of display refresh.
    for (const motion of ['no-preference','reduce']) {
      await p.emulateMedia({reducedMotion:motion});
      for (const ms of [180,240,320]) {
        const observed=await p.evaluate(ms=>{
          save.tapInterval=ms;
          const arrow=$('.pad0 .right'),r=arrow.getBoundingClientRect();
          const time=Math.ceil(performance.now())+1;
          const e={pointerId:3,pointerType:'touch',clientX:r.x+r.width/2,clientY:r.y+r.height/2};
          function press(start,hold,type='pointerup',shift=0) {
            startArrowTap({...e,timeStamp:start},arrow);
            if (arrowTap) endArrowTap({...e,type,clientX:e.clientX+shift,timeStamp:start+hold});
          }
          function pair(gap,first=30,second=30,type,shift) {
            clearInput();
            press(time,first);
            press(time+first+gap,second,type,shift);
            return !!taps[0].dash;
          }
          const outcomes=[pair(ms,170,170),pair(ms+1),pair(ms-1),pair(260),pair(100,171),
            pair(100,20,171),pair(100,20,30,'pointercancel'),pair(100,30,30,'pointerup',13)];
          clearInput();
          press(time,20);
          const style=getComputedStyle(arrow);
          return {outcomes,duration:Math.round(parseFloat(style.animationDuration)*1000),animation:style.animationName};
        },ms);
        assert.deepEqual(observed.outcomes,[true,false,true,ms===320,false,false,false,false],String(ms));
        assert.equal(observed.duration,ms);
        assert.equal(observed.animation,motion==='reduce'?'arrowStill':'arrowReady');
        await p.waitForFunction(()=>!$('.pad0 .right').classList.contains('tapReady'));
      }
    }
    await tap('pause');await tap('settings');await tap('tapOptions');
    await tap('close');await tap('close');
    assert.equal(await p.evaluate(()=>dialog),'pause');
    await p.evaluate(()=>{save.tapInterval='320';persist();});
    await p.reload();
    assert.equal(await p.evaluate(()=>save.tapInterval),240);
    assert.deepEqual(errors,[]);
    console.log('Tap interval OK: presets, practice pad, 170 ms holds, exact boundaries, cue, reduced motion and saves');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
