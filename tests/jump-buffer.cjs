'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/jump-buffer.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const useWebKit=process.env.WEBKIT==='1';
const {join}=require('node:path');

(async()=>{
  const browser=useWebKit?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const cdp=useWebKit?null:await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    const sizes=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const resize=async([width,height,insets])=>{
      if (cdp) await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frames();
    };
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,'jump-'+name+'.jpg'),quality:94});
    };
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const pad=name=>p.locator('.pad0 .'+name);
    const option=name=>p.locator('[data-option="'+name+'"]');
    const finger=async(name,id=1)=>{
      const r=await pad(name).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    const touch=async(type,...touchPoints)=>{
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await frames();
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({muted:true,attackBuffer:0,dashBuffer:true,eco:true})));
    await p.reload();
    await tap('settings');await tap('attackBuffer');
    assert.equal(await option('jumpBuffer').isChecked(),false);
    await option('jumpBuffer').tap();
    await p.locator('.panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    for (const screen of sizes) {
      await resize(screen);
      assert.ok(await p.evaluate(()=>{
        const panel=$('.attackBuffer');
        return panel.scrollHeight<=panel.clientHeight+1 && panel.scrollWidth<=panel.clientWidth+1 &&
          [...panel.querySelectorAll('button,label')].every(el=>{
            const r=el.getBoundingClientRect();
            return r.height>=44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          });
      }),'Clipped controls at '+screen[0]);
      await shot('settings-'+screen[0]);
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.jumpBuffer && save.dashBuffer && save.eco && !save.attackBuffer));
    const start=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForSelector('.battleTools');
    };
    await start('training');
    await tap('pause');await tap('sparring');await tap('sparStart');
    // Hold the automatic clock between touches. Run the real input adapter
    // and physics on fixed ticks, including hitstop where a test requests it.
    await p.evaluate(()=>{
      const step=fightStep;
      fightStep=()=>{};
      window.advance=n=>{for(let i=0;i<n;i++) step();};
      window.press=(key,hold=false)=>{keyState(0,key,true);if (!hold) keyState(0,key,false);};
      window.prepare=(action='',remaining=.1,id)=>{
        clearInput();match.reset(false);match.intro=0;
        if (id!=null) match.f[0]=fighter(id,0);
        const [a,b]=match.f;a.x=260;b.x=1050;
        if (action) {
          match.set(a,action);
          a.struck=true;
          a.time=attackFor(a).end-remaining;
        }
        return a;
      };
      // Measure the actual flight instead of duplicating the gravity constant.
      const a=prepare();press('jump');advance(1);
      let flight=0;
      while(a.y && flight<200) {advance(1);flight++;}
      if (flight<=18 || flight>=200) throw Error('Invalid jump');
      window.descend=ticks=>{
        const f=prepare();press('jump');advance(1+flight-ticks);
        if (f.vy>=0) throw Error('Expected falling fighter');
        drawFight();
        return f;
      };
    });
    const check=(n=1)=>p.evaluate(n=>{
      advance(n);drawFight();
      const a=match.f[0];
      return {action:a.action,jumped:a.vy>0,queued:!!a.nextJump,
        cue:!!document.querySelector('.pad0 .jump.queued')};
    },n);
    const queued={action:'jump',jumped:false,queued:true,cue:true};
    const takeoff={action:'jump',jumped:true,queued:false,cue:false};
    const idle={action:'idle',jumped:false,queued:false,cue:false};
    for (const size of sizes) {
      await resize(size);
      await p.evaluate(()=>descend(18));
      await pad('jump').tap();
      assert.deepEqual(await check(),queued);
      await shot('queued-'+size[0]);
      assert.deepEqual(await check(16),queued);
      assert.deepEqual(await check(),takeoff);
      assert.deepEqual(await check(125),idle);
    }
    // Reject a jump that's too early without dropping a buffered air attack.
    const early=await p.evaluate(()=>{
      const a=descend(32);
      save.attackBuffer=190;
      match.set(a,'air');a.struck=true;a.time=moves.air.end-.12;
      press('light');advance(1);
      if (a.buffer!=='light') throw Error('Air attack missing before jump tap');
      press('jump');
      const pending=[a.buffer,!!a.nextJump];
      advance(15);
      save.attackBuffer=0;
      return [...pending,a.action];
    });
    const slides=[];
    if (cdp) {
      // Re-entering the arrow releases a virtual key, not the touch.
      for (const end of ['touchEnd','touchCancel']) {
        await p.evaluate(()=>prepare('heavy',.13));
        const arrow=await finger('right');
        await touch('touchStart',arrow);
        await touch('touchMove',await finger('jump'));
        assert.deepEqual(await check(),{...queued,action:'heavy'});
        await touch('touchMove',arrow);
        const afterSlide=await check();
        await touch(end);
        const result=await check(14);
        slides.push([afterSlide.queued,afterSlide.cue,result.jumped]);
      }
    }
    assert.deepEqual({early,slides},{early:['light',false,'air'],
      slides:cdp?[[true,true,true],[true,true,false]]:[]});
    console.log('Early jump preserves air attack and slide back preserves queued jump');
    await p.evaluate(()=>prepare('heavy',.13));
    await pad('jump').tap();
    assert.deepEqual(await check(14),{...queued,action:'heavy'});
    assert.deepEqual(await check(2),takeoff);
    // WebKit has taps, but Playwright only exposes separate touch-down,
    // hold, swipe, cancellation and safe area overrides through Chromium CDP.
    if (cdp) {
      await p.evaluate(()=>descend(16));
      await touch('touchStart',await finger('jump'));
      await touch('touchCancel');
      assert.deepEqual(await check(16),idle,'Pointer cancelled before the next simulation tick');
    }
    await p.evaluate(()=>descend(19));
    if (cdp) await touch('touchStart',await finger('jump'));
    else await pad('jump').tap();
    assert.deepEqual(await check(19),idle,'Too early by one tick');
    if (cdp) {
      await touch('touchEnd');
      await touch('touchStart',await finger('jump'));
      assert.deepEqual(await check(),takeoff);
      assert.deepEqual(await check(220),idle,'A hold must never repeat');
      await touch('touchEnd');
      console.log('Safe areas, 150 ms landing boundary, feedback and held jump OK');
    }
    for (const why of ['block','cancel','damage','pause','rotate']) {
      if (why==='cancel' && !cdp) continue;
      await p.evaluate(()=>descend(16));
      const jump=await finger('jump');
      if (cdp) await touch('touchStart',jump);
      else await pad('jump').tap();
      assert.deepEqual(await check(),queued);
      if (why==='block') {
        if (cdp) await touch('touchStart',jump,await finger('block',2));
        else await pad('block').tap();
      }
      if (cdp) await touch(why==='cancel'?'touchCancel':'touchEnd');
      if (why==='damage') await p.evaluate(()=>match.hit(match.f[1],match.f[0],moves.light));
      if (why==='pause') {await tap('pause');await tap('close');}
      if (why==='rotate') await resize(sizes[2]);
      assert.deepEqual(await check(48),idle,why);
    }
    console.log('Jump taps, layout, landing boundary, block, damage, pause and rotation OK');
    if (cdp) {
      await tap('pause');await tap('settings');
      for(const name of ['padStick','padMirror','padGestures','padFloating']) await option(name).tap();
      await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
      const center=await finger('joystick'),r=await pad('joystick').boundingBox();
      const up={...center,y:center.y-r.height*.8};
      assert.ok(center.x>p.viewportSize().width/2);
      for (const end of ['touchCancel','touchEnd']) {
        await p.evaluate(()=>descend(16));
        await touch('touchStart',center);await touch('touchMove',up);
        assert.deepEqual(await check(4),queued);
        await touch(end);
        assert.deepEqual(await check(12),end==='touchCancel'?idle:takeoff);
      }
      console.log('Pointer cancellation, multitouch and mirrored floating stick OK');
    }

    const count=await p.evaluate(()=>{
      const verify=(ok,msg)=>{if (!ok) throw Error(msg);};
      for (const action of ['light','heavy','second','third','finisher','air','special']) {
        const a=prepare(action,.15);
        press('jump',true);
        for(let i=0;i<20;i++) {
          const ready=a.time+1/120>=attackFor(a).end;
          advance(1);
          verify((a.vy>0)===ready,action+' incorrect recovery tick '+i);
          if (ready) break;
        }
        verify(a.vy>0 && !a.nextJump,action+' failed to jump');
        advance(150);
        verify(!a.y && !a.buffer,action+' repeated');
        const early=prepare(action,.151);
        press('jump',true);advance(35);
        verify(!early.y && !early.nextJump,action+' accepted early jump');
      }
      for (let id=0;id<heroes.length;id++) {
        const a=prepare('',0,id);
        a.energy=100;
        press('special');advance(1);
        // Let throws, charging moves and multi-phase attacks reach their
        // actual recovery. No substitutions for the hero's combat state.
        for(let i=0;i<320;i++) {
          const move=attackFor(a);
          if (!move || (move.end-a.time<=.13 && a.time>=move.wind)) break;
          advance(1);
        }
        verify(attackFor(a),'Missing recovery for '+a.hero.id);
        press('jump');advance(40);
        verify(a.action==='jump' && a.vy>0 && !a.nextJump,a.hero.id);
      }
      let a=prepare('light',.1);
      match.freeze=.08;
      press('jump');advance(10);
      verify(a.nextJump && !a.y,'Hitstop spent the jump');
      advance(15);verify(a.vy>0,'Hitstop lost the jump');
      for (const status of ['stun','rootTime']) {
        a=prepare('light',.1);press('jump');advance(1);a[status]=.04;advance(28);
        verify(!a.nextJump && !a.y,status+' failed to interrupt');
      }
      a=prepare('heavy',.1);press('jump');advance(1);press('dash');advance(14);
      verify(a.action==='dash' && !a.nextJump,'Dash should replace jump');
      a=prepare('heavy',.1);press('dash');advance(1);press('jump');advance(14);
      verify(a.action==='jump' && !a.cooldown,'Jump should replace dash');
      save.attackBuffer=190;
      a=prepare('heavy',.1);press('jump');advance(1);press('light');advance(14);
      verify(a.action==='light' && !a.nextJump,'Strike should replace jump');
      a=prepare('heavy',.1);press('light');advance(1);press('jump');advance(14);
      verify(a.action==='jump' && !a.buffer,'Jump should replace strike');
      a=prepare('heavy',.1);press('jump',true);advance(1);match.reset(false);match.intro=0;advance(24);
      verify(!match.f[0].y,'New round inherited jump');
      // The original held jump cannot leak back into the generic attack
      // queue while another strike stays held, including during recovery.
      a=prepare('light',.2);press('jump',true);press('heavy',true);
      advance(8);keyState(0,'heavy',false);advance(25);
      verify(!a.y && !a.nextJump && !a.buffer,'Held input leaked during recovery');
      save.jumpBuffer=false;
      a=descend(10);press('jump');advance(12);
      verify(!a.y && !a.nextJump,'Changed default landing');
      a=prepare('light',.17);press('jump');advance(25);
      verify(a.vy>0,'Changed legacy attack buffer');
      save.jumpBuffer=true;
      return heroes.length;
    });
    console.log('Recovery ticks, interruptions, priority and legacy defaults OK for',count,'fighters');
    await tap('pause');await tap('home');await start('versus');
    await p.evaluate(()=>{
      prepare();
      for (const a of match.f) {a.y=55;a.vy=-480;match.set(a,'jump');}
    });
    for (const side of [0,1]) await p.locator('.pad'+side+' .jump').tap();
    assert.ok(await p.evaluate(()=>{advance(20);return match.f.every(a=>!a.y && !a.nextJump);}));
    assert.deepEqual(errors,[]);
    console.log('Legacy PvP inputs OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
