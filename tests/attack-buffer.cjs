'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/attack-buffer.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
    const cdp=await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    async function finger(name,id) {
      const r=await p.locator(name).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    }
    const resize=async(width,height,insets={})=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    // Existing saves keep normal timings and their other control preferences.
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({muted:true,padStick:true,padSize:110})));
    await p.reload();
    assert.equal(await p.evaluate(()=>save.attackBuffer),190);
    await tap('settings');
    for (const [width,height,insets={},ms] of [
      [320,568,{top:44,bottom:34},0],[568,320,{left:47,right:47,bottom:21},120],
      [844,390,{},190],[390,844,{},120]
    ]) {
      await resize(width,height,insets);
      for (const action of ['attackBuffer','buffer:'+ms]) {
        await p.locator('.panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
        const visible=await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
          const panel=$('.panel'),r=panel.getBoundingClientRect();
          return r.top>=top && r.left>=left && r.right<=innerWidth-right && r.bottom<=innerHeight-bottom &&
            panel.scrollHeight<=panel.clientHeight+1 &&
            [...panel.querySelectorAll('button')].every(b=>{
              const q=b.getBoundingClientRect();
              return b.offsetHeight>=44 && b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
            });
        },insets);
        assert.ok(visible,'Clipped '+action+' at '+width);
        await tap(action);
      }
      assert.equal(await p.evaluate(()=>save.attackBuffer),ms);
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.attackBuffer===120 && save.padStick && save.padSize===110));
    console.log('Settings, safe areas, previous saves and reload OK');

    await tap('training');await tap('arena');await tap('battle');
    await tap('pause');await tap('settings');await tap('attackBuffer');
    for (const expected of ['settings','pause']) {
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(()=>dialog),expected);
    }
    await tap('sparring');await tap('sparStart');
    // Freeze only between browser tasks. Each assertion advances the real
    // player input adapter and Match.step by explicit 120 Hz ticks.
    await p.evaluate(()=>{
      window.steps=n=>{
        match.freeze=0;
        for (let i=0;i<n;i++) fightStep();
        match.freeze=60;
      };
      window.setup=(ms=100,action='light')=>{
        clearInput();
        match.reset(false);
        match.intro=0;
        const [a,b]=match.f;
        a.x=80;b.x=1200;
        for (const f of match.mode==='versus'?[a,b]:[a]) {
          f.energy=100;
          match.startAttack(f,action);
          f.time=attackFor(f).end-ms/1000;
          f.struck=true;
        }
        match.freeze=60;
        drawFight();
      };
      setup();
    });
    const queued=()=>p.evaluate(()=>{
      steps(1);
      drawFight();
      return [...document.querySelectorAll('.padkey.queued')].map(el=>el.dataset.control);
    });
    await p.locator('.pad0 .heavy').tap();
    assert.deepEqual(await queued(),['heavy']);
    assert.ok(await p.evaluate(()=>match.f[0].action==='light' && match.f[0].energy===100));
    if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/queued.png'});
    await p.locator('.pad0 .light').tap();
    assert.deepEqual(await queued(),['light']);
    assert.equal(await p.evaluate(()=>{steps(14);return match.f[0].action;}),'second');
    assert.equal(await p.evaluate(()=>{steps(80);return match.f[0].action;}),'idle');
    for (const cancel of ['pause','rotation','pointercancel','block']) {
      await p.evaluate(()=>setup());
      const held=await finger('.pad0 .heavy',1);
      await touch('touchStart',held);
      await p.waitForFunction(()=>inputs[0].heavy);
      assert.deepEqual(await queued(),['heavy']);
      if (cancel==='pointercancel') await touch('touchCancel');
      else {
        await touch('touchEnd');
        if (cancel==='pause') {await tap('pause');await tap('close');}
        if (cancel==='rotation') await resize(568,320);
        if (cancel==='block') await p.locator('.pad0 .block').tap();
      }
      // CDP can acknowledge touchCancel before the page sees pointercancel.
      await p.waitForFunction(()=>!fingers.size);
      assert.deepEqual(await queued(),[],cancel);
      assert.equal(await p.evaluate(()=>{steps(14);return match.f[0].action;}),'idle',cancel);
    }
    console.log('One visible slot, replacement, pause, rotation, pointercancel and block OK');

    const tested=await p.evaluate(()=>{
      function press(key,down=false) {
        keyState(0,key,true);
        if (!down) keyState(0,key,false);
      }
      function check(ok,name) {if (!ok) throw Error(name);}
      for (const ms of [0,120,190]) {
        save.attackBuffer=ms;
        for (const key of ['light','heavy','special']) {
          for (const remaining of [5,80,120,121,160,190,191,205]) {
            setup(remaining);
            press(key);
            steps(Math.ceil(remaining*.12)+2);
            const expected=remaining<=ms ? key==='light'?'second':key : 'idle';
            check(match.f[0].action===expected,[ms,key,remaining,match.f[0].action,expected]);
            check((match.f[0].energy<60)===(expected==='special'),'Only a performed cast spends energy');
          }
        }
      }
      save.attackBuffer=120;
      setup(180);
      press('heavy',true);
      steps(17);
      keyState(0,'heavy',false);
      steps(12);
      check(match.f[0].action==='idle','An early hold released before recovery cannot auto-queue');
      setup(180);
      press('heavy',true);
      steps(28);
      check(match.f[0].action==='heavy','A sustained hold repeats normally');
      setup();
      match.f[0].energy=1;
      press('special');steps(15);
      check(match.f[0].action==='idle' && match.f[0].energy<10,'No free special');
      setup();
      press('heavy');steps(1);
      match.f[1].x=match.f[0].x+170;
      match.startAttack(match.f[1],'light');
      match.f[1].time=moves.light.wind;
      steps(1);
      check(match.f[0].action==='hurt' && !match.f[0].buffer,'Hit cancels queue');
      setup(110);
      press('heavy');steps(1);
      press('block',true);steps(14);
      check(match.f[0].action==='block','Guard beats the queued attack');
      for (const hero of heroes) {
        setup();
        const f=match.f[0];
        f.hero=hero;
        press('special');steps(15);
        check(f.action==='special' && f.energy<60,hero.id+' queued special');
        f.time=attackFor(f).end-.1;f.struck=true;
        press('heavy');steps(15);
        check(f.action==='heavy',hero.id+' heavy after special');
      }
      setup();
      const magn=match.f[0];
      magn.hero=heroes[heroIndex('magn')];
      press('special',true);steps(55);
      check(magn.hammerCharged,'Magn charges only with a sustained press');
      setup();
      const zar=match.f[0];
      zar.hero=heroes[heroIndex('zar')];
      press('special',true);steps(75);
      check(zar.tempoReady && !zar.tempoQueued,'Holding cannot auto-confirm Zar');
      keyState(0,'special',false);press('special');steps(1);
      check(zar.tempoQueued && !zar.buffer,'Zar confirms with a real second press');
      if (heroIndex('siv')>=0) {
        for (const [ms,hold,expect] of [[190,false,1],[120,false,0],[0,false,0],[0,true,1]]) {
          save.attackBuffer=ms;
          setup();
          const [siv,enemy]=match.f;
          siv.hero=heroes[heroIndex('siv')];
          enemy.x=siv.x+610;
          match.startAttack(siv,'special');
          for (let i=0;i<120 && !siv.harpoon?.hooked;i++) steps(1);
          check(siv.harpoon?.hooked && siv.time<harpoonSpec.end-.19,'Siv reel reached before ordinary recovery');
          const before=match.stats[0].hookHits;
          press('light',hold);steps(65);
          check(match.stats[0].hookHits-before===expect,'Siv follow-up '+ms+' hold='+hold);
        }
        for (const ms of [0,120,190]) {
          save.attackBuffer=ms;
          setup();
          const [siv,enemy]=match.f;
          siv.hero=heroes[heroIndex('siv')];
          enemy.x=siv.x+230;
          match.startAttack(siv,'special');
          for (let i=0;i<120 && !siv.hookTime;i++) steps(1);
          check(siv.hookTime && siv.time<harpoonSpec.end-.19,'Short reel ends before the buffer opens');
          for (let i=0;i<60;i++) {
            updatePadCues(combatPads[0],0);
            const ready=siv.action==='idle' || (ms>0 && harpoonSpec.end-siv.time<=ms/1000+1e-9);
            check(document.querySelector('.pad0').classList.contains('reeled')===ready,'Prompt timing '+ms);
            if (ready) break;
            steps(1);
          }
          const hits=match.stats[0].hookHits;
          press('light');steps(50);
          check(match.stats[0].hookHits===hits+1,'Tap the first highlighted frame '+ms);

          // The last lit tick must still leave time for the attack to land.
          for (const ticks of [16,15]) {
            setup();
            const [hook,opponent]=match.f;
            hook.hero=heroes[heroIndex('siv')];
            opponent.x=hook.x+600;
            match.startAttack(hook,'special');
            for (let i=0;i<180 && (!hook.hookTime || hook.hookTime>(ticks+.5)/120);i++) steps(1);
            updatePadCues(combatPads[0],0);
            check(document.querySelector('.pad0').classList.contains('reeled')===(ticks===16),'Prompt end '+ticks);
            const previous=match.stats[0].hookHits;
            press('light');steps(20);
            check(match.stats[0].hookHits===previous+Number(ticks===16),'Last link tick '+ticks);
          }

          setup();
          const caster=match.f[0];
          caster.hero=heroes[heroIndex('siv')];
          match.startAttack(caster,'special');
          steps(89);
          check(!caster.harpoon && caster.energy<60 && caster.action==='special','Miss with 108 ms remaining');
          press('special');steps(1);
          check((caster.buffer==='special')===(ms>0),'Second throw queued '+ms);
          steps(14);
          check(caster.action===(ms ? 'special':'idle') && (caster.energy<10)===(ms>0),'Pay on second throw '+ms);
        }
      }
      setup();
      save.attackBuffer=120;
      return heroes.length;
    });
    console.log('All three windows, edge timing, interruptions, Magn, Zar and '+tested+' fighters OK');
    await tap('pause');await tap('home');await tap('versus');await tap('arena');await tap('battle');
    await p.waitForSelector('#pads.double');
    for (const [width,height] of [[320,568],[568,320],[390,844],[844,390]]) {
      await resize(width,height);
      await p.evaluate(()=>setup());
      await touch('touchStart',await finger('.pad0 .heavy',1),await finger('.pad1 .special',2));
      await p.waitForFunction(()=>fingers.size===2);
      await touch('touchEnd');
      await p.waitForFunction(()=>!fingers.size);
      assert.deepEqual(await queued(),['heavy','special']);
      assert.deepEqual(await p.evaluate(()=>{steps(15);return match.f.map(f=>f.action);}),['heavy','special']);
    }
    assert.deepEqual(errors,[]);
    console.log('PvP independent simultaneous touch queues OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
