'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/repeat-gestures.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const cdp=await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const screens=[[320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [390,844,{top:47,bottom:34}],[844,390,{left:47,right:47,bottom:21}]];
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    };
    let timestamp=0;
    const touch=(type,...touchPoints)=>{
      if (type==='touchStart') timestamp=Math.max(timestamp,Date.now()/1000);
      timestamp+=.025;
      return cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
    };
    const track=p.locator('.joystick');
    const ready=()=>p.waitForSelector('.joystick[data-repeat=ready]');
    const centerOf=async(locator,id,ratio=.5)=>{
      const r=await locator.boundingBox();
      return {x:r.x+r.width*ratio,y:r.y+r.height/2,id};
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({padStick:true,padSize:115,muted:true})));
    await p.reload();
    await tap('settings');await tap('stickOptions');
    const option=p.locator('[data-option=padRepeat]');
    assert.equal(await option.count(),0);
    await tap('close');
    await p.locator('[data-option=padGestures]').tap();await tap('stickOptions');
    assert.equal(await option.isChecked(),false);
    await option.tap();
    for (const screen of screens) {
      await resize(screen);
      assert.deepEqual(await p.evaluate(({left=0,right=0,top=0,bottom=0})=>{
        const panel=$('.stickOptions'),bad=[];
        if (panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1)
          bad.push([panel.scrollWidth,panel.clientWidth,panel.scrollHeight,panel.clientHeight]);
        for (const el of panel.querySelectorAll('.joystick,button,input')) {
          const r=el.getBoundingClientRect();
          if (r.x<left || r.y<top || r.right>innerWidth-right || r.bottom>innerHeight-bottom ||
            !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) bad.push(el.className);
        }
        return bad;
      },screen[2]),[],String(screen[0]));
    }
    const sample=await centerOf(track,1);
    await touch('touchStart',sample);
    await touch('touchMove',{...sample,y:sample.y-60});
    await p.waitForSelector('.joystick[data-repeat=spent]');
    assert.match(await p.locator('.stickDemo output').textContent(),/Прыжок/);
    await touch('touchMove',sample);await ready();
    assert.equal(await p.locator('.stickDemo output').textContent(),'Жест готов');
    await touch('touchEnd');
    // One upward move from the bottom of the fixed stick can both jump
    // and end inside the neutral zone. There may be no further move.
    const demoHeight=(await track.boundingBox()).height;
    await touch('touchStart',{...sample,y:sample.y+demoHeight*.4});
    await touch('touchMove',{...sample,y:sample.y-demoHeight*.16});
    await p.waitForFunction(()=>['waiting','spent'].includes(document.querySelector('.joystick').dataset.repeat)
      || document.querySelector('.stickDemo output').textContent()==='Жест готов');
    assert.notEqual(await track.getAttribute('data-repeat'),'spent');
    await ready();
    assert.equal(await p.locator('.stickDemo output').textContent(),'Жест готов');
    await touch('touchMove',{...sample,y:sample.y-demoHeight});
    await p.waitForSelector('.joystick[data-repeat=spent]');
    await touch('touchEnd');
    await p.reload();
    assert.equal(await p.evaluate(()=>save.padRepeat),true);
    await tap('training');await tap('arena');await tap('battle');
    await p.waitForFunction(()=>view==='fight' && match.intro<=0);
    await tap('pause');await tap('sparring');await tap('sparStart');
    const steps=n=>p.evaluate(n=>{
      match.freeze=0;
      for (let i=0;i<n;i++) fightStep();
      match.freeze=60;
      const a=match.f[0];
      return {action:a.action,y:a.y,heading:a.heading};
    },n);
    for (const [i,screen] of screens.entries()) {
      await resize(screen);
      await p.evaluate(i=>{
        clearInput();save.padFloating=i>=2;save.padMirror=!!(i%2);save.dashBuffer=!!(i%2);
        applyPadOptions();match.reset(false);match.intro=0;match.freeze=60;
        match.f[0].x=640;match.f[1].x=1150;
      },i);
      const sign=i%2?-1:1;
      const center=await centerOf(track,1,i<2 ? .5 : .5-sign*.18);
      const {width,height}=await track.boundingBox();
      if (i<2) {
        // At the small setting, 6 px is enough to aim a diagonal jump.
        // The repeat timer must respect the same threshold as steering.
        await p.evaluate(()=>save.padZone=.5);
        await touch('touchStart',{...center,y:center.y+height*.4});
        await touch('touchMove',{...center,x:center.x+sign*6,y:center.y-height*.16});
        await p.waitForFunction(()=>taps[0].jump);
        assert.equal(await p.evaluate(sign=>taps[0][sign>0?'right':'left'],sign),true);
        assert.equal(await track.getAttribute('data-repeat'),'spent');
        await touch('touchEnd');
        await p.evaluate(()=>{clearInput();save.padZone=1;});
      }
      const up={...center,y:center.y-height*.75};
      const side={...center,x:center.x+sign*(width/2+10)};
      const block=await centerOf(p.locator('.solo .block'),2);
      await touch('touchStart',center);
      await touch('touchMove',up);
      await p.waitForSelector('.joystick[data-repeat=spent]');
      assert.ok((await steps(1)).y>0);
      // Cross the anchor twice in a single task so CI scheduling cannot
      // accidentally turn a short movement into a legitimate 100 ms hold.
      assert.equal(await p.evaluate(()=>{
        const event={clientX:stick.center,clientY:stick.swipe.centerY,timeStamp:performance.now()};
        moveStick(event);
        if (stick.track.dataset.repeat!=='waiting') return false;
        moveStick({...event,clientY:event.clientY-55});
        return !taps[0].jump && stick.track.dataset.repeat==='spent';
      }),true);
      await touch('touchMove',center);await ready();
      await steps(130);
      await touch('touchMove',up);
      await p.waitForSelector('.joystick[data-repeat=spent]');
      assert.ok((await steps(1)).y>0,'second jump');
      await touch('touchMove',center);await ready();
      await steps(130);
      await touch('touchMove',side);
      await p.waitForSelector('.joystick[data-repeat=spent]');
      let result=await steps(1);
      assert.equal(result.action,'dash');assert.equal(result.heading,sign);
      await steps(130);
      await touch('touchMove',{...side,x:side.x+sign*7});
      assert.notEqual((await steps(1)).action,'dash');
      await touch('touchMove',center);await ready();
      await touch('touchMove',side);
      await p.waitForSelector('.joystick[data-repeat=spent]');
      result=await steps(1);
      assert.equal(result.action,'dash');assert.equal(result.heading,sign);
      await touch('touchStart',side,block);
      await touch('touchMove',center,block);await ready();
      assert.ok(await p.evaluate(()=>inputs[0].block && fingers.size===2));
      await touch('touchMove',up,block);
      await p.waitForSelector('.joystick[data-repeat=spent]');
      await touch('touchMove',center,block);
      if (i===0) await resize(screens[1]);
      await touch('touchCancel');
      await p.waitForTimeout(130);
      assert.ok(await p.evaluate(()=>!taps[0].jump));
      assert.ok(await p.evaluate(()=>!stick && !fingers.size && !$('.joystick[data-repeat]')));
      console.log(screen[0],'repeat jump and dash, multitouch and cancel OK');
    }
    await tap('pause');await tap('home');await tap('versus');await tap('arena');await tap('battle');
    await p.waitForFunction(()=>view==='fight');
    assert.equal(await p.locator('.joystick:visible').count(),0);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
