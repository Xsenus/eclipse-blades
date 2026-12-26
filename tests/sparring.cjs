'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/sparring.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
    const cdp=await p.context().newCDPSession(p);
    const errors=[];
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const point=async(selector,id)=>{
      const r=await p.locator(selector).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    const set=async(mode,range)=>{
      await tap('sparSettings');
      await tap('sparMode:'+mode);
      if (range) await tap('sparRange:'+range);
      await tap('sparStart');
      assert.ok(await p.evaluate(mode=>match===window.original && match.sparMode===mode &&
        match.practice && match.drill==='sparring' && !dialog,mode));
    };
    const check=async(insets)=>{
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const issues=await p.evaluate(({top=0,left=0,bottom=0,right=0})=>{
        const bad=[];
        const panel=$('.panel');
        if (panel && panel.scrollHeight>panel.clientHeight+1) bad.push(dialog+' scroll');
        for (const b of document.querySelectorAll(dialog?'.panel button':'.sparBar button,.battleTools button,.padkey')) {
          const r=b.getBoundingClientRect();
          if (b.offsetWidth<44 || b.offsetHeight<44 || r.left<left || r.top<top ||
              r.right>innerWidth-right || r.bottom>innerHeight-bottom ||
              !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            bad.push([b.dataset.do||b.dataset.control,r.toJSON()]);
        }
        if (!panel && portraitFight.matches) {
          const r=$('.sparBar').getBoundingClientRect();
          if (r.top<canvas.getBoundingClientRect().bottom ||
              [...document.querySelectorAll('.padkey')].some(el=>r.bottom>el.getBoundingClientRect().top))
            bad.push('Toolbar overlaps the arena or pads');
        }
        return bad;
      },insets);
      assert.deepEqual(issues,[]);
    };
    await tap('training');await tap('arena');await tap('battle');
    await p.waitForSelector('.lesson');
    await p.evaluate(()=>{window.original=match;});
    await tap('pause');await tap('exercises');await tap('sparring');
    await tap('sparMode:heavy');
    for (const expected of ['exercises','pause']) {
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(()=>dialog),expected);
    }
    await tap('sparring');await tap('sparStart');
    assert.equal(await p.evaluate(()=>match.sparMode),'idle');
    for (const [width,height,insets={}] of [
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],[844,390],[390,844]
    ]) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await tap('pause');await check(insets);
      await tap('exercises');await check(insets);
      await tap('sparring');await check(insets);
      await tap('sparStart');await check(insets);
      const move=await point('.pad0 .right',1);
      await touch('touchStart',move);
      await touch('touchStart',move,await point('.pad0 .light',2));
      assert.ok(await p.evaluate(()=>inputs[0].right && inputs[0].light));
      await touch('touchCancel');
      await tap('sparReset');
      await p.locator('.pad0 .special').tap();
      await p.waitForFunction(()=>match.f[0].energy<65);
      await touch('touchStart',move);
      await touch('touchStart',move,await point('[data-do=sparEnergy]',2));
      await touch('touchEnd');
      assert.ok(await p.evaluate(()=>match.f[0].energy===100 && !fingers.size &&
        !Object.values(inputs[0]).some(Boolean)),'Second thumb refills energy at '+width);
      await tap('sparReset');
      assert.ok(await p.evaluate(()=>match.f.every(f=>f.energy===100 && f.hp===100 && f.action==='idle') &&
        !match.bolts.length && !match.effects.length && !match.freeze && match.f[0].x===560 && match.f[1].x===720));
      console.log('Sparring targets and multi-touch OK',width,height);
    }

    // Exercise the live simulation at its usual fixed step without waiting on rendering.
    assert.ok(await p.evaluate(()=>{
      for (let i=0;i<240;i++) match.step(1/120,[{},{}]);
      return match.f[1].action==='idle' && match.f[1].x===720;
    }));
    await tap('sparSettings');
    await p.evaluate(()=>{match.f[0].x=530;match.f[0].energy=10;});
    await tap('sparMode:block');await tap('sparStart');
    assert.ok(await p.evaluate(()=>{
      const [player,dummy]=match.f;
      if (player.x!==530 || player.energy>50) return false;
      for (let i=0;i<60;i++) match.step(1/120,[{light:i===0},{}]);
      if (dummy.action!=='block' || dummy.hp!==100 || match.stats[1].parries || dummy.label!=='БЛОК') return false;
      for (let i=0;i<65;i++) match.step(1/120,[{heavy:i===0},{}]);
      return dummy.hp<100;
    }),'Guard absorbs a light hit without parrying and yields to heavy attacks');
    await set('jump','far');
    assert.ok(await p.evaluate(()=>{
      let jumps=0;
      for (let i=0;i<420;i++) {
        const y=match.f[1].y;
        match.step(1/120,[{},{}]);
        if (!y && match.f[1].y>0) jumps++;
      }
      return jumps>=2 && match.f[1].x-match.f[0].x===540;
    }));
    await set('light');
    await tap('sparReset');
    assert.ok(await p.evaluate(()=>{
      const before=match.stats[1].hits;
      for (let i=0;i<640;i++) match.step(1/120,[{},{}]);
      return match.stats[1].hits>=before+2;
    }),'The dummy approaches from far away, then repeats light attacks');
    await set('heavy','near');
    assert.ok(await p.evaluate(()=>{
      const before=match.stats[0].parries;
      const dummy=match.f[1];
      for (let i=0;i<780;i++) match.step(1/120,[{block:dummy.action==='heavy' && dummy.time>=.19},{}]);
      return match.stats[0].parries>=before+2 && !match.done;
    }),'Multiple heavy attacks can be parried in a row');
    await set('ai','far');
    assert.ok(await p.evaluate(()=>{
      const [a,b]=match.f;
      b.think=b.energy=0;
      const intent=match.ai(b,a,1/120,()=>.99);
      return intent.left && b.think>0 && b.intent===intent && match.time===75;
    }),'Normal duel AI runs with the training clock');
    await tap('sparSettings');await tap('sparMode:idle');await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(()=>!dialog && match.sparMode==='ai'));
    await tap('pause');await tap('exercises');await tap('free');
    await p.waitForSelector('.lesson [data-do=exercises]');
    assert.equal(await p.locator('.sparBar').count(),0);
    await tap('pause');await tap('home');
    await tap('duel');await tap('arena');await tap('battle');await tap('pause');
    assert.equal(await p.locator('.sparBar,[data-do=sparring]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('All six sparring modes, return to training and duel isolation OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
