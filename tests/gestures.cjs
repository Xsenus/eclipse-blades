'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/gestures.cjs
// Use captured touch pointers, actual combat counters, and a simulated motor.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const phone={width:390,height:844},wide={width:844,height:390};
    const p=await browser.newPage({viewport:phone,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const cdp=await p.context().newCDPSession(p);
    const errors=[];
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.pulses=[];
      Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{pulses.push(ms);return true;}});
    });
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const option=id=>p.locator('[data-option="'+id+'"]');
    const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const track=p.locator('.joystick');
    // Explicit event timestamps keep the fast/slow cases independent of CI load.
    let timestamp=0;
    function touch(type,...touchPoints) {
      if (type==='touchStart') timestamp=Math.max(Date.now()/1000,timestamp);
      timestamp+=.025;
      return cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
    }
    async function resize(viewport,insets={}) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize(viewport);
      await frames();
    }
    const released=()=>p.waitForFunction(()=>!stick && !fingers.size && !$('.held,.engaged') &&
      !Object.values(inputs[0]).some(Boolean));
    async function points(direction=1) {
      const r=await track.boundingBox();
      const center={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
      return {center,up:{...center,y:center.y-r.height*.72},
        diagonal:{...center,x:center.x+direction*r.height*.7,y:center.y-r.height*.72},
        inside:{...center,x:center.x+direction*(r.width/2-3)},
        outside:{...center,x:center.x+direction*(r.width/2+6)}};
    }
    const launch=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForFunction(()=>view==='fight' && match.intro<=0);
    };
    const buzz=()=>p.evaluate(()=>pulses.slice());
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await tap('settings');
    assert.equal(await option('vibration').isChecked(),false);
    assert.equal(await option('padGestures').isVisible(),false);
    await option('padStick').tap();
    assert.equal(await option('padGestures').isChecked(),false);
    await option('padGestures').tap();
    await option('vibration').tap();
    await option('muted').tap();
    for (const [viewport,insets] of [
      [{width:320,height:568},{top:44,bottom:34}],
      [{width:568,height:320},{left:47,right:47,bottom:21}]
    ]) {
      await resize(viewport,insets);
      assert.ok(await p.evaluate(insets=>{
        const panel=$('.settings'),r=panel.getBoundingClientRect();
        return r.top>=(insets.top||0) && r.bottom<=innerHeight-insets.bottom &&
          panel.scrollHeight<=panel.clientHeight+1 && [...panel.querySelectorAll('input,button')].every(b=>{
            const q=b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
          });
      },insets),'Settings clipped at '+viewport.width);
    }
    await resize(phone);
    await p.evaluate(()=>{
      save.padLayout={portrait:{moveX:.65,moveY:.55},landscape:{moveX:.85,moveY:.35}};
      persist();
    });
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padStick && save.padGestures && save.vibration && save.muted));
    await launch('training');
    // Count the transitions, including any repeated jump after landing.
    await p.evaluate(()=>{
      const set=match.set;
      window.movesSeen=[];
      match.set=function(fighter,action) {
        if (!fighter.side && fighter.action!==action) movesSeen.push(action);
        return set.call(this,fighter,action);
      };
    });
    let {center,up,diagonal,inside,outside}=await points();
    await touch('touchStart',center);
    await touch('touchMove',diagonal);
    await p.waitForFunction(()=>inputs[0].right && match.f[0].y>0);
    await touch('touchMove',center);
    await p.waitForFunction(()=>match.f[0].y===0);
    await touch('touchMove',up);
    await frames();
    assert.equal(await p.evaluate(()=>movesSeen.filter(m=>m==='jump').length),1);
    await touch('touchEnd');
    await released();
    await touch('touchStart',center);
    await touch('touchMove',up);
    await p.waitForFunction(()=>match.f[0].y>0 && !inputs[0].left && !inputs[0].right);
    await touch('touchEnd');
    await p.waitForFunction(()=>match.f[0].y===0);

    await touch('touchStart',center);
    await touch('touchMove',inside);
    timestamp+=.4;
    await touch('touchMove',outside);
    await frames();
    assert.equal(await p.evaluate(()=>movesSeen.includes('dash')),false,'Slow drift caused a dash');
    await touch('touchEnd');
    await touch('touchStart',center);
    await touch('touchMove',outside);
    await p.waitForFunction(()=>match.f[0].heading===1 && match.f[0].cooldown>0);
    await touch('touchMove',center);
    await p.waitForFunction(()=>!match.f[0].cooldown);
    await touch('touchMove',outside);
    await frames();
    assert.equal(await p.evaluate(()=>movesSeen.filter(m=>m==='dash').length),1);
    await touch('touchEnd');
    // Cross the boundary before covering the full flick distance. The second
    // outside sample can still complete a quick swipe from the edge.
    await touch('touchStart',inside);
    await touch('touchMove',outside);
    await frames();
    assert.equal(await p.evaluate(()=>movesSeen.filter(m=>m==='dash').length),1);
    await touch('touchMove',{...outside,x:outside.x+22});
    await touch('touchEnd');
    await frames();
    await p.waitForFunction(()=>movesSeen.filter(m=>m==='dash').length===2,null,{timeout:900});
    assert.equal(await p.evaluate(()=>match.f[0].heading),1);
    await p.waitForFunction(()=>!match.f[0].cooldown);
    assert.deepEqual(await buzz(),[],'Ordinary movement should be silent');

    await released();
    await tap('pause');await tap('settings');
    await option('padMirror').tap();await option('padSize').fill('115');
    await p.locator('.settings .bar.gold').tap();
    await p.locator('.pause .bar.gold').tap();
    await resize(wide,{left:47,right:47,bottom:21});
    ({center,up,outside}=await points(-1));
    assert.ok(center.x>wide.width/2);
    await touch('touchStart',center);
    await touch('touchMove',outside);
    await p.waitForFunction(()=>match.f[0].heading===-1 && match.f[0].cooldown>0);
    await touch('touchEnd');
    await p.waitForFunction(()=>!match.f[0].cooldown);
    // Walk away, then flick after the initial 220 ms. Pin simulation time so
    // the finger lifts before the first step that could consume the dash.
    const walking={...outside,x:outside.x+30};
    await touch('touchStart',center);
    await touch('touchMove',walking);
    await p.waitForFunction(()=>inputs[0].left && !taps[0].left);
    timestamp+=.5;
    await p.evaluate(()=>{
      match.f[0].x=360;
      match.f[1].x=840;
      match.freeze=4;
    });
    await touch('touchMove',outside);
    await touch('touchEnd');
    await released();
    assert.ok(await p.evaluate(()=>taps[0].dash && taps[0].dashDirection===-1));
    await p.evaluate(()=>{match.freeze=0;});
    await p.waitForFunction(()=>match.f[0].cooldown>0);
    assert.equal(await p.evaluate(()=>match.f[0].heading),-1);
    await p.waitForFunction(()=>!match.f[0].cooldown);
    await p.locator('.pad0 .jump').tap();
    await p.waitForFunction(()=>match.f[0].y>0);
    await p.evaluate(()=>{match.freeze=5;});
    const r=await p.locator('.pad0 .block').boundingBox(),guard={id:2,x:r.x+r.width/2,y:r.y+r.height/2};
    await touch('touchStart',center,guard);
    await touch('touchMove',up,guard);
    await p.waitForFunction(()=>taps[0].jump && inputs[0].block);
    await touch('touchCancel');
    await released();
    assert.deepEqual(await p.evaluate(()=>taps[0]),{});
    await touch('touchStart',center);
    await touch('touchMove',up);
    await resize(phone);
    await released();
    await touch('touchCancel');
    assert.deepEqual(await p.evaluate(()=>taps[0]),{});
    console.log('Gestures, one-shot input, speed threshold, custom layout, buttons, multi-touch and rotation OK');

    // Use the game's real hit resolution, including the invulnerability check.
    async function contact(side,action) {
      await p.evaluate(({side,action})=>{
        match.reset(false);
        match.intro=0;
        const target=match.f[side];
        match.set(target,action);
        if (action==='dash') target.invincible=.1;
        match.hit(match.f[1-side],target,moves.light);
      },{side,action});
      await frames();
    }
    for(const action of ['idle','block','dash']) await contact(1,action);
    assert.deepEqual(await buzz(),[],'AI feedback on a human device');
    for(const action of ['idle','block','dash']) await contact(0,action);
    assert.deepEqual(await buzz(),[30,18,10]);
    await tap('pause');
    await contact(0,'idle');
    await tap('close');
    await frames();
    assert.deepEqual(await buzz(),[30,18,10],'Feedback replayed on resume');
    await tap('pause');await tap('home');
    await launch('versus');
    assert.equal(await track.count(),0);
    await contact(1,'block');
    assert.deepEqual(await buzz(),[30,18,10,18]);
    await tap('pause');await tap('settings');
    await option('vibration').tap();
    await p.locator('.settings .bar.gold').tap();
    await p.locator('.pause .bar.gold').tap();
    await contact(0,'idle');
    assert.deepEqual(await buzz(),[30,18,10,18]);
    await p.evaluate(()=>{
      save.vibration=true;
      Object.defineProperty(navigator,'vibrate',{configurable:true,value:()=>{throw Error('denied');}});
    });
    await contact(0,'idle');
    await p.evaluate(()=>Object.defineProperty(navigator,'vibrate',{value:undefined}));
    await contact(0,'idle');
    await tap('pause');await tap('settings');
    assert.equal(await option('vibration').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Silent by default, human feedback only, local PvP, pause, muted audio and missing/denied API OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
