'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/slide-pad.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
    const cdp=await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    async function size(width,height,insets={}) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frames();
    }
    async function finger(key,id=1,side=0,offset=0) {
      const r=await p.locator(key==='pause'?'[data-do=pause]':'.pad'+side+' .'+key).boundingBox();
      return {id,x:r.x+r.width*(.5+offset),y:r.y+r.height/2};
    }
    async function touch(type,...touchPoints) {
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      // Chrome may acknowledge a move or cancellation before the page handles it.
      await frames();
    }
    const start=(...pts)=>touch('touchStart',...pts);
    const move=(...pts)=>touch('touchMove',...pts);
    async function held(...expected) {
      const {keys,lights}=await p.evaluate(()=>({
        keys:inputs.flatMap((s,i)=>Object.keys(s).filter(k=>s[k]).map(k=>i+k)).sort(),
        lights:[...document.querySelectorAll('#pads .held')].map(b=>b.dataset.side+b.dataset.control).sort()
      }));
      assert.deepEqual(keys,expected.sort());
      assert.deepEqual(lights,keys);
    }
    async function stop(type='touchCancel') {
      await touch(type);
      await held();
      assert.ok(await p.evaluate(()=>!stick && !fingers.size));
    }
    // Only freeze between browser commands. Run ordinary 120 Hz game ticks for
    // charge, edge, attack queue and harpoon assertions, irrespective of host FPS.
    const steps=n=>p.evaluate(n=>{
      match.freeze=0;
      for (let i=0;i<n;i++) fightStep();
      match.freeze=60;
      drawFight();
    },n);
    const launch=(hero='reina',mode='training')=>p.evaluate(async([hero,mode])=>{
      home();activate(mode);activate('hero:'+heroIndex(hero));activate('arena');
      await launch();
      if (mode==='training') {activate('pause');activate('sparring');activate('sparStart');}
      match.intro=0;match.freeze=60;
      match.f[0].x=250;
      match.f[1].x=hero==='siv'?860:hero==='zar'?650:1100;
    },[hero,mode]);

    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({
      muted:true,padMirror:true,padStick:true,padGestures:true,padSize:110,
      padLayout:{portrait:{attackX:.72,attackY:.6},landscape:{moveX:.3,attackY:.4}}
    })));
    await p.reload();
    await launch();
    await start(await finger('light'));await move(await finger('heavy'));await held('0light');await stop();
    await tap('pause');await tap('settings');await tap('attackBuffer');
    const option=p.locator('[data-option=padSlide]');
    assert.equal(await option.isChecked(),false);
    await p.locator('.slideOption').tap();
    assert.ok(await option.isChecked());
    await tap('close');await tap('close');
    assert.equal(await p.evaluate(()=>dialog),'pause');
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padSlide===true && save.padMirror && save.padStick && save.padGestures));
    await launch();
    for (const [w,h,insets] of [[320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [390,844],[844,390]]) {
      await size(w,h,insets);
      const light=await finger('light',2),heavy=await finger('heavy',2);
      const stick=await finger('joystick',1,0,.32);
      assert.ok(stick.x>light.x,'Mirrored layout');
      await start(stick,light);await held('0right','0light');
      await move(stick,{...light,x:(light.x+heavy.x)/2});await held('0right','0light');
      await move(stick,await finger('heavy',2,0,.43));await held('0right','0light');
      await move(stick,heavy);await held('0right','0heavy');
      await move(stick,await finger('block',2));await held('0right','0block');
      await move(stick,await finger('special',2));await held('0right','0special');
      await move(stick,await finger('dash',2));await held('0right','0special');
      await stop();
      assert.ok(await p.evaluate(()=>!hasTaps()));
      console.log('Slide, rim, gap, mirrored stick and cancel OK',w,h);
    }
    await start(await finger('light'),await finger('light',2));
    await move(await finger('block'),await finger('light',2));await held('0block','0light');
    await stop();
    await p.keyboard.down('KeyF');
    await start(await finger('light'));await move(await finger('heavy'));await held('0light','0heavy');
    await p.keyboard.up('KeyF');await held('0heavy');await stop();
    await start(await finger('light'));await move(await finger('block'));
    await start(await finger('block'),await finger('pause',2));
    await p.waitForSelector('.panel.pause');await stop('touchEnd');await tap('close');
    await start(await finger('light'));await move(await finger('heavy'));await held('0heavy');
    await size(390,844);await held();await stop('touchEnd');

    await launch();
    await start(await finger('light'));await steps(26);
    await move(await finger('heavy'));await steps(1);
    assert.equal(await p.evaluate(()=>match.f[0].buffer),'heavy');
    await move(await finger('block'));await steps(16);
    assert.ok(await p.evaluate(()=>match.f[0].action==='block' && !match.f[0].buffer && !$('.queued')));
    await move(await finger('special'));await steps(1);
    assert.ok(await p.evaluate(()=>match.f[0].action==='special' && match.f[0].energy===40));
    await stop('touchEnd');
    console.log('Independent owners, pause, rotation and blocking a queued strike OK');

    await launch('magn');
    await start(await finger('special'));await steps(12);
    await move(await finger('block'));await steps(30);
    assert.ok(await p.evaluate(()=>!match.f[0].hammerHold && !match.f[0].hammerCharged));
    await stop();
    await launch('magn');
    await start(await finger('block'));await move(await finger('special'));await steps(42);
    assert.ok(await p.evaluate(()=>match.f[0].hammerCharged));await stop();
    await launch('zar');
    await start(await finger('special'));await steps(65);
    await move(await finger('block',1,0,-.43));await held('0special');
    assert.ok(await p.evaluate(()=>match.f[0].tempoReady && !match.f[0].tempoQueued));
    await move(await finger('block'));await held('0block');
    await move(await finger('special'));await steps(1);
    assert.ok(await p.evaluate(()=>match.f[0].tempoQueued));
    await stop('touchEnd');await steps(62);
    assert.equal(await p.evaluate(()=>match.stats[0].tempoFinish),1);
    await launch('siv');
    await start(await finger('special'));await steps(72);
    assert.ok(await p.evaluate(()=>match.f[0].harpoon?.hooked));
    await move(await finger('light'));await steps(1);await stop('touchEnd');await steps(65);
    assert.equal(await p.evaluate(()=>match.stats[0].hookHits),1);
    console.log('Magn charge and release, Zar second edge and Siv reel OK');

    // With ordinary, unmirrored buttons and energy saving, let the real game
    // clock carry one continuous touch from guard to a hit and back to guard.
    await p.evaluate(()=>{
      save.padStick=save.padMirror=false;
      save.padLayout={};save.padSize=100;save.eco=true;
      persist();
    });
    await p.reload();
    await tap('training');await tap('arena');await tap('battle');
    await tap('pause');await tap('sparring');await tap('sparStart');
    await start(await finger('block'));
    await p.waitForFunction(()=>match.f[0].action==='block');
    await move(await finger('light'));
    await p.waitForFunction(()=>match.stats[0].hits>0);
    await move(await finger('block'));
    await p.waitForFunction(()=>match.f[0].action==='block');
    await stop('touchEnd');
    await p.waitForFunction(()=>match.f[0].action==='idle');
    console.log('Live guard → hit → guard on the default pad at 30 FPS OK');

    await launch('reina','versus');
    for (const [w,h] of [[320,568],[568,320],[390,844],[844,390]]) {
      await size(w,h);
      const a=await finger('block'),b=await finger('heavy',2,1);
      await start(a,b);await held('0block','1heavy');
      await move(await finger('light',1,1),await finger('special',2,0));await held('0block','1heavy');
      await move(await finger('special'),await finger('block',2,1));await held('0special','1block');
      await stop();
    }
    await tap('pause');await tap('settings');await tap('attackBuffer');
    await option.tap();await p.reload();
    assert.equal(await p.evaluate(()=>save.padSlide),false);
    assert.deepEqual(errors,[]);
    console.log('Two-player isolation, independent slides and disabling OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
