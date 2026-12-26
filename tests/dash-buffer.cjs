'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/dash-buffer.cjs
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const cdp=await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    p.setDefaultTimeout(8000);
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frame();
    };
    const shot=async name=>{
      if(process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,name+'.jpg'),quality:95});
    };
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const option=name=>p.locator('[data-option="'+name+'"]');
    const pad=name=>p.locator('.pad0 .'+name);
    const finger=async(name,id=1)=>{
      const r=await pad(name).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    let timestamp=0;
    async function touch(type,...touchPoints) {
      if (type==='touchStart') timestamp=Math.max(timestamp,Date.now()/1000);
      timestamp+=.025;
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
      await frame();
    }
    const launch=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForFunction(()=>view==='fight' && match!==null);
      if (mode==='training') {await tap('pause');await tap('sparring');await tap('sparStart');}
      await p.evaluate(()=>{match.intro=0;match.freeze=60;});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({muted:true,padSize:105,padSlide:true,attackBuffer:120})));
    await p.reload();
    await tap('settings');await tap('attackBuffer');
    assert.ok(!await option('dashBuffer').isChecked());
    await option('dashBuffer').tap();
    await p.locator('.panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    for (const screen of screens) {
      await resize(screen);
      assert.ok(await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
        const panel=$('.panel'),r=panel.getBoundingClientRect();
        return r.top>=top && r.bottom<=innerHeight-bottom && r.left>=left && r.right<=innerWidth-right &&
          panel.scrollHeight<=panel.clientHeight+1 && [...panel.querySelectorAll('button,label,input')].every(b=>{
            const q=b.getBoundingClientRect();
            return (b.tagName==='INPUT'||q.height>=44) && b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
          });
      },screen[2]),'Controls clipped at '+screen[0]);
      await shot('settings-'+screen[0]);
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.dashBuffer && save.padSize===105 && save.padSlide && save.attackBuffer===120));
    await launch('training');
    // Pin the state between touch events and advance the real input adapter
    // and combat clock in 120 Hz steps, independent of browser rendering speed.
    await p.evaluate(()=>{
      window.setup=(cooldown=.12,action='',recovery=.1,id)=>{
        clearInput();
        match.reset(false);
        match.intro=0;match.freeze=60;
        if (id!=null) match.f[0]=fighter(id,0);
        const [a,b]=match.f;
        a.x=426;b.x=854;
        if (action) {
          match.set(a,action);
          a.struck=true;
          a.time=attackFor(a).end-recovery;
        }
        a.cooldown=cooldown;
        return a;
      };
      window.steps=n=>{
        match.freeze=0;
        for (let i=0;i<n;i++) fightStep();
        match.freeze=60;
      };
    });
    const check=async(ticks=1)=>p.evaluate(n=>{
      steps(n);
      drawFight();
      const a=match.f[0];
      return {action:a.action,heading:a.heading,queued:a.nextDash||0,
        cues:[...document.querySelectorAll('.padkey.queued')].map(el=>el.dataset.control)};
    },ticks);

    for (const screen of screens) {
      await resize(screen);
      await p.evaluate(()=>{setup(.12,'light',.09);});
      const left=await finger('left'),dash=await finger('dash',2);
      await touch('touchStart',left);
      await touch('touchStart',left,dash);
      await touch('touchEnd');
      const state=await check();
      assert.deepEqual(state.cues,['dash']);
      assert.equal(state.queued,-1);
      assert.ok(await p.evaluate(()=>getComputedStyle($('.dash.queued svg')).transform.startsWith('matrix(-1,')));
      await shot('queued-'+screen[0]);
      await touch('touchStart',await finger('right'));
      const active=await check(15);
      assert.deepEqual(active,{action:'dash',heading:-1,queued:0,cues:[]});
      await touch('touchEnd');
      console.log('Multitouch, direction lock, cue and safe areas OK',screen[0],screen[1]);
    }

    // A held jump is not a new jump edge. Keep one finger on jump and
    // dash with a second finger after leaving the ground.
    await p.evaluate(()=>{setup(0);});
    const jump=await finger('jump');
    await touch('touchStart',jump);
    assert.equal((await check(4)).action,'jump');
    await touch('touchStart',jump,await finger('dash',2));
    assert.equal((await check()).action,'dash');
    await touch('touchEnd');

    // Slide from a direction to dash and back to another direction. The
    // captured pointer still owns cancellation even after changing arrows.
    async function slideBack() {
      for (const end of ['touchEnd','touchCancel']) {
        await p.evaluate(()=>{setup(.1);});
        await touch('touchStart',await finger('left'));
        await touch('touchMove',await finger('dash'));
        assert.equal((await check()).queued,-1);
        await touch('touchMove',await finger('right'));
        assert.equal((await check()).queued,-1);
        assert.ok(await p.evaluate(()=>inputs[0].right && !inputs[0].dash));
        await touch(end);
        const state=await check(12);
        assert.equal(state.action,end==='touchEnd'?'dash':'idle');
        if (end==='touchEnd') assert.equal(state.heading,-1);
      }
    }
    await slideBack();
    await tap('pause');await tap('settings');
    await option('padStick').tap();
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    await slideBack();
    console.log('Held jump into air dash, return to arrows and non-gesture stick, pointer cancellation OK');

    for (const cancel of ['block','pointercancel','pause','rotate']) {
      await p.evaluate(()=>{setup();});
      const dash=await finger('dash');
      await touch('touchStart',dash);
      assert.deepEqual((await check()).cues,['dash']);
      if (cancel==='block') await touch('touchStart',dash,await finger('block',2));
      await touch(cancel==='pointercancel'?'touchCancel':'touchEnd');
      if (cancel==='pause') {await tap('pause');await tap('close');}
      if (cancel==='rotate') await resize(screens[2]);
      const state=await check(20);
      assert.deepEqual(state.cues,[],cancel);
      assert.equal(state.action,'idle',cancel);
    }
    await tap('pause');await tap('settings');
    for (const key of ['padMirror','padGestures','padFloating']) await option(key).tap();
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    const stick=await finger('joystick'),box=await pad('joystick').boundingBox();
    assert.ok(stick.x>844/2);
    for (const end of ['touchCancel','touchEnd']) {
      await p.evaluate(()=>{setup(.09);});
      await touch('touchStart',stick);
      await touch('touchMove',{...stick,x:stick.x-box.height});
      assert.equal((await check()).queued,-1);
      await touch(end);
      const state=await check(12);
      assert.equal(state.action,end==='touchEnd'?'dash':'idle');
      if(end==='touchEnd') assert.equal(state.heading,-1);
    }
    console.log('Pause, rotation, shield, cancelled pointers and mirrored floating stick gestures OK');

    const fighters=await p.evaluate(()=>{
      const verify=(ok,msg)=>{if(!ok)throw Error(msg);};
      const press=(key,hold=false)=>{keyState(0,key,true);if(!hold)keyState(0,key,false);};
      // A real cooldown and a real attack use slightly different rounding
      // rules. Check every tick, including exactly 150 ms and just outside it.
      for (const action of ['','light','second','third','heavy','finisher','air']) {
        for (const [cd,remaining] of [[0,.15],[.15,.07],[.09,.142],[.008,.009]]) {
          const a=setup(cd,action,remaining);
          a.dir=-1;
          press('dash',true);
          a.dir=1;
          for (let n=0;n<20;n++) {
            const attack=attackFor(a);
            const ready=a.cooldown<=1/120 && (!attack || a.time+1/120>=attack.end);
            steps(1);
            verify((a.action==='dash')===ready,'Wrong tick '+[action,cd,remaining,n]);
            if (ready) break;
            verify(!a.invincible && a.buffer!=='dash','Early protection');
          }
          verify(a.heading===-1 && a.cooldown===.86 && !a.nextDash,'Wrong heading or timer');
          steps(130);
          verify(!a.cooldown && a.action==='idle','Repeated held dash');
        }
      }
      for(const [cd,remaining] of [[.151,.08],[.1,.151],[.8,.05]]) {
        const a=setup(cd,'heavy',remaining);
        press('dash',true);steps(110);
        verify(!a.cooldown && !a.nextDash,'Early input leaked');
      }
      for(const status of ['stun','rootTime']) {
        const a=setup(.08);
        a[status]=.04;
        press('dash',true);steps(18);
        verify(!a.cooldown && !a.nextDash,status);
      }
      let a=setup(.1,'heavy');
      press('dash');steps(2);
      match.hit(match.f[1],a,moves.light);
      steps(1);
      verify(!a.nextDash && a.stun>0,'Interrupted dash');
      press('dash',true);steps(40);
      verify(!a.cooldown && a.action==='idle','Dash escaped hitstun');
      a=setup(.12);
      press('dash',true);steps(1);
      match.reset(false);steps(24);
      verify(!match.f[0].cooldown,'Old-round input survived');
      a=setup(0,'light');
      press('heavy');steps(1);
      verify(a.buffer==='heavy','Strike missing');
      press('dash');steps(1);
      verify(!a.buffer && a.nextDash,'Dash did not replace strike');
      press('special');steps(14);
      verify(a.action==='special' && !a.nextDash && a.energy<60,'Special did not replace dash');
      a=setup(0,'special');
      press('dash',true);steps(20);
      verify(!a.cooldown && !a.nextDash,'Buffered through a special');
      // A held special must not be rearmed by the dash's priority filter.
      for (const hero of ['magn','zar']) {
        a=setup(0,'',0,heroIndex(hero));
        match.f[1].x=1200;
        a.energy=100;
        press('special',true);
        steps(1);
        for(let i=0;i<240 && a.action==='special';i++) steps(1);
        verify(a.action==='idle' && (a.hammerLatched || a.tempoDown),'Missing latch '+hero);
        a.cooldown=.08;a.energy=100;
        press('dash');steps(12);
        verify(a.action==='dash' && (a.hammerLatched || a.tempoDown),'Lost latch '+hero);
        steps(26);
        verify(a.action==='idle' && a.energy===100,'Recast without release '+hero);
      }
      for (let id=0;id<heroes.length;id++) {
        a=setup(.08,'light',.1,id);
        save.attackBuffer=0;
        press('dash');steps(15);
        verify(a.action==='dash',a.hero.id);
      }
      a=setup(.12);
      press('dash');steps(1);press('jump');steps(20);
      verify(a.action==='jump' && !a.cooldown && !a.nextDash,'Jump failed to cancel a dash');
      // Holding jump through the landing must not count as another tap.
      for (const action of ['air','']) {
        a=setup(action?0:.1,action);
        a.y=13;a.vy=-480;
        press('jump',true);steps(1);
        press('left',true);press('dash');steps(4);
        verify(!a.y && a.nextDash===-1,'Lost dash on landing '+action);
        steps(10);
        verify(a.action==='dash' && a.heading===-1,'Held jump overrode dash '+action);
      }
      save.dashBuffer=false;
      a=setup(0,'light',.17);
      press('dash');steps(23);
      verify(a.action==='dash','Legacy attack buffer changed');
      a=setup(.1);
      press('dash');steps(20);
      verify(!a.cooldown && a.action==='idle','Disabled mode changed cooldown input');
      save.dashBuffer=true;
      save.attackBuffer=120;
      return heroes.length;
    });
    console.log('Exact timing, interruptions, holds, round reset and attack priority OK for',fighters,'fighters');
    await tap('pause');await tap('home');
    await launch('versus');
    await p.evaluate(()=>{setup(.08);match.f[1].cooldown=.08;});
    for (const side of [0,1]) await p.locator('.pad'+side+' .dash').tap();
    await check(16);
    assert.ok(await p.evaluate(()=>match.f.every(a=>!a.cooldown && !a.nextDash && a.action==='idle')));
    assert.deepEqual(errors,[]);
    console.log('Solo-only setting, legacy cooldown behaviour in PvP OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
