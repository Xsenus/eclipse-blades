'use strict';
// [GAME_URL=http://127.0.0.1:4173/] [WEBKIT=1] [SHOTS=dir] node tests/record-book.cjs
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1',engine=wk?'webkit':'chromium';
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    p.setDefaultTimeout(14000);
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const key=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first();
    const tap=id=>key(id).tap();
    const pad=action=>p.locator('.pad0 [data-control="'+action+'"]').tap();
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(slot)||'{}'));
    const write=value=>p.evaluate(value=>localStorage.setItem(slot,JSON.stringify(value)),value);
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,'record-book-'+engine+'-'+name+'.png'),scale:'css'});
    };
    // Taps go through the phone controls. Keep the real simulation on manual
    // steps so the test can inspect the last incomplete tick, even under load.
    const load=async first=>{
      if (first) await p.goto(base+'#training/record');
      else await p.reload();
      await p.evaluate(()=>{
        const step=fightStep;
        fightStep=()=>{};
        window.advance=n=>{for (let i=0;i<n;i++) step();};
      });
    };
    const sizes=[[320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [390,844,{top:47,bottom:34}],[844,390,{left:47,right:47,bottom:21}]];
    async function check([width,height,insets]) {
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      const issues=await p.evaluate(async({left=0,right=0,top=0,bottom=0})=>{
        await document.fonts.ready;
        const panel=$('.recorder'),root=panel||$('.recInput');
        if (panel) await Promise.all(panel.getAnimations().map(a=>a.finished));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const bad=[];
        if (panel && (panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1)) bad.push('panel scroll');
        for (const button of root.querySelectorAll('button')) {
          if (!button.offsetWidth) continue;
          const r=button.getBoundingClientRect();
          if (r.width<44 || r.height<44 || r.left<left-1 || r.right>innerWidth-right+1 ||
              r.top<top-1 || r.bottom>innerHeight-bottom+1 || button.scrollWidth>button.clientWidth+1 ||
              button.scrollHeight>button.clientHeight+1 ||
              !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            bad.push([button.dataset.do,r.toJSON(),button.scrollWidth,button.scrollHeight]);
        }
        return bad;
      },wk?{}:insets);
      assert.deepEqual(issues,[],width+'×'+height+' '+JSON.stringify(issues));
    }
    async function menu(index,playable) {
      await p.locator('.recorder').waitFor();
      const pressed=await p.locator('.recorder [data-do^="recordSlot:"]').evaluateAll(buttons=>
        buttons.map(b=>[b.dataset.do,b.getAttribute('aria-pressed')]));
      assert.deepEqual(pressed,[0,1,2].map(i=>['recordSlot:'+i,String(i===index)]));
      assert.ok(await key('newRecord').isVisible());
      assert.equal(await key('playRecord').isVisible(),playable);
    }
    async function hud(index,phase) {
      const button=p.locator('.recInput [data-do="recording"]');
      await button.waitFor();
      assert.equal(await button.getAttribute('data-slot'),String(index+1));
      assert.deepEqual(await p.evaluate(()=>[match.recordSlot,match.recordPhase]),[index,phase]);
    }
    const book=s=>({slot:s.recordSlot,last:s.lastTraining,tapes:[s.recordTape,s.recordTape2,s.recordTape3]});
    async function playback(index,tape,action) {
      await hud(index,'ready');
      const s=await saved();
      assert.equal(s.recordSlot,index);
      assert.equal(s.lastTraining.recordSlot??0,index);
      assert.equal(s.lastTraining.drill,'recording');
      assert.deepEqual(await p.evaluate(()=>match.recordTape),tape);
      assert.deepEqual(await p.evaluate(()=>{
        advance(121);
        return [match.recordPhase,match.recordLast,match.f[1].action];
      }),['play',tape[0],action]);
    }
    async function capture(index,action,mask,finish=true) {
      const before=book(await saved());
      await tap('recordSlot:'+index);
      await tap('newRecord');
      await hud(index,'wait');
      await pad(action);
      // Record distinct patterns so all three preview icons and the
      // timeline can be verified in the narrowest phone layouts.
      const sequence=!finish?[]:index===1?
        [[78,'light',32],[194,'special',128]]:
        [[96,'jump',4],[152,'light',32],[268,'heavy',64],[390,'special',128]];
      const until=tick=>p.evaluate(tick=>{
        // Hitstop consumes wall time, never a tape entry.
        for(let n=0;n<600 && match.recordTick<tick;n++) advance(1);
        return match.recordTick;
      },tick);
      for (const [tick,next] of sequence) {
        assert.equal(await until(tick),tick);
        await pad(next);
      }
      assert.equal(await until(479),479);
      await hud(index,'capture');
      const pending=await p.evaluate(()=>match.recordTape);
      assert.equal(pending.length,479);
      assert.equal(pending[0],mask);
      for (const [tick,,value] of sequence) assert.equal(pending[tick],value);
      assert.deepEqual(book(await saved()),before,'a partial take must not replace the replay shortcut');
      if (!finish) return;
      await p.evaluate(()=>advance(1));
      const savedBook=book(await saved()),tape=savedBook.tapes[index];
      assert.equal(tape.length,480);
      assert.deepEqual(tape.slice(0,479),pending);
      for(let i=0;i<3;i++) if(i!==index) assert.deepEqual(savedBook.tapes[i],before.tapes[i]);
      await playback(index,tape,action);
      return tape;
    }
    await load(true);
    await menu(0,false);
    assert.equal(await p.evaluate(()=>location.hash),'');
    await check(sizes[0]);await shot('empty');
    await tap('recordSlot:2');await menu(2,false);
    await check(sizes[1]);await menu(2,false);
    await tap('newRecord');await hud(2,'wait');
    await check(sizes[1]);
    await pad('light');await p.evaluate(()=>advance(1));
    await load();await tap('training');
    assert.equal(await key('trainingReplay').count(),0);

    // A single old recording has no slot fields. Its exercise, side and
    // unrelated campaign progress must survive upgrades and new takes.
    const first=Array(480).fill(0);
    first[0]=4;first[60]=64;first[142]=16;
    const old={muted:true,chapter:2,records:[1,4,7],storm:{facet:2},trialRoute:'prism',
      recordTape:first,lastTraining:{player:'bao',enemy:'shen',stage:'market',drill:'recording',right:true}};
    await write(old);await load();await tap('training');await tap('trainingReplay');
    await playback(0,first,'jump');
    assert.ok(await p.evaluate(()=>match.trainingRight));
    await tap('recording');await menu(0,true);
    assert.equal(await p.locator('.recMode').count(),0);
    for (const size of sizes) {await check(size);await menu(0,true);}
    const previous=book(await saved());
    await tap('recordSlot:1');await menu(1,false);
    await tap('close');await hud(0,'play');
    assert.deepEqual(book(await saved()),previous);
    await tap('pause');await tap('retry');await playback(0,first,'jump');
    await tap('recording');
    const second=await capture(1,'light',32);
    await check(sizes[0]);await shot('play');
    await tap('recording');await menu(1,true);
    await check(sizes[0]);
    await tap('recordMode:cycle');
    assert.equal(await key('recordMode:cycle').getAttribute('aria-pressed'),'true');
    await tap('recordMode:one');
    assert.equal(await key('recordMode:one').getAttribute('aria-pressed'),'true');
    const third=await capture(2,'heavy',64);
    await tap('recording');await menu(2,true);
    assert.deepEqual(await p.locator('.recSlots button').evaluateAll(buttons=>
      buttons.map(b=>b.querySelectorAll('svg').length)),[3,3,3]);
    assert.equal(await p.locator('.recScale span').textContent(),'Нажатий · 5');
    for (const size of sizes) {
      await check(size);
      assert.equal(await p.locator('.recMode button').count(),2);
      await shot('full-'+size[0]);
    }
    await tap('recordSlot:1');await tap('playRecord');await playback(1,second,'light');
    await tap('recording');
    await capture(2,'jump',4,false);
    await load();await tap('training');await tap('trainingReplay');
    await playback(1,second,'light');
    assert.deepEqual(await p.evaluate(()=>[match.trainingRight,save.recordTape,save.recordTape3]),[true,first,third]);

    // A corrupt active tape must not silently play another slot. The editor
    // can still play a good one, even from a cold direct link.
    const broken=await saved();
    broken.recordTape2[27]=1024;
    await write(broken);await load();await tap('training');
    assert.equal(await key('trainingReplay').count(),0);
    await tap('home');await p.goto(base+'#training/record');
    await menu(0,true);
    await tap('recordSlot:1');await menu(1,false);
    await tap('recordSlot:2');await menu(2,true);
    await tap('playRecord');await playback(2,third,'heavy');
    await load();await tap('training');await tap('trainingReplay');
    await playback(2,third,'heavy');
    const final=await saved();
    for (const part of ['chapter','records','storm','trialRoute','recordTape']) assert.deepEqual(final[part],old[part]);
    assert.deepEqual(errors,[]);
    console.log(engine,'three slots, legacy replay, 479/480 ticks, cancellation, corrupt tape, side and 4 layouts OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
