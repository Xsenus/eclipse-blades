'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/training-side.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    p.setDefaultTimeout(10000);
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const pad=action=>p.locator('.pad0 .'+action);
    const side=p.locator('.pause [data-do="trainingSide"]');
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/training-side-'+name+'.jpg',quality:93});
    };
    const positions=async(player,trainer)=>{
      await p.waitForSelector('.battleTools');
      const dir=Math.sign(trainer-player);
      assert.deepEqual(await p.evaluate(()=>match.f.map(f=>[f.side,f.hero.id,f.x,f.dir])),
        [[0,'reina',player,dir],[1,'ion',trainer,-dir]]);
    };
    const exercise=async id=>{await tap('pause');await tap('exercises');await tap(id);};
    await p.evaluate(()=>{save.muted=true;save.padMirror=true;applyPadOptions();persist();});
    await tap('training');await tap('arena');await tap('battle');
    await positions(340,705);
    // Keep this part in the walk lesson even on a slow browser. The next
    // lesson would move the trainer before the spawn check after the pause.
    await p.evaluate(()=>{
      const tick=fightStep;
      window.resumeSteps=()=>{fightStep=tick;};
      fightStep=()=>{
        if (Math.abs(match.f[1].x-match.f[0].x)>260) tick();
      };
    });
    for (const [width,height,insets] of [[320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [1280,720,{}],[390,844,{top:47,bottom:34}],[844,390,{left:47,right:47,bottom:21}]]) {
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      const movement=await pad('left').boundingBox();
      await tap('pause');
      await side.waitFor();
      await p.evaluate(()=>Promise.all($('.pause').getAnimations().map(a=>a.finished)));
      const issues=await p.evaluate(({top=0,left=0,right=0,bottom=0})=>{
        const bad=[],panel=$('.pause');
        if (panel.scrollHeight>panel.clientHeight+1) bad.push('scroll');
        for (const b of panel.querySelectorAll('button')) {
          const r=b.getBoundingClientRect();
          if (r.left<left||r.top<top||r.right>innerWidth-right||r.bottom>innerHeight-bottom||
            b.offsetWidth<44||b.offsetHeight<44||b.scrollWidth>b.clientWidth+1||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) bad.push(b.dataset.do);
        }
        return bad;
      },wk?{}:insets);
      assert.deepEqual(issues,[],width+'×'+height);
      assert.match(await side.innerText(),/Встать справа/);
      await shot(width+'-pause');
      await side.tap();
      await positions(940,575);
      assert.deepEqual(await pad('left').boundingBox(),movement,'Control layout stays put');
      assert.ok(await p.evaluate(()=>save.padMirror && save.lastTraining.right));
      await shot(width+'-right');
      await pad('left').tap();
      await p.waitForFunction(()=>match.f[0].x<940);
      if (cdp) {
        // Slide across the arrows, then pause with the other thumb still down.
        const touch=async(type,...actions)=>{
          const touchPoints=await Promise.all(actions.map(async(a,id)=>{
            const b=await (a==='pause'?p.locator('[data-do=pause]'):pad(a)).boundingBox();
            return {id:id+1,x:b.x+b.width/2,y:b.y+b.height/2};
          }));
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        };
        await touch('touchStart','left');
        await touch('touchMove','right');
        assert.ok(await p.evaluate(()=>inputs[0].right && !inputs[0].left));
        await touch('touchStart','right','pause');
        await touch('touchEnd');
      } else await tap('pause');
      await side.waitFor();
      assert.match(await side.innerText(),/Встать слева/);
      await side.tap();
      await positions(340,705);
      assert.ok(await p.evaluate(()=>!fingers.size && !Object.values(inputs[0]).some(Boolean) &&
        !Object.values(taps[0]).some(Boolean) && !save.lastTraining.right));
    }
    // A completed step survives a side change. A cross-up uses the actual positions.
    await p.evaluate(()=>{
      resumeSteps();
      for (let i=0;i<100 && match.goal==='walk';i++) match.step(1/120,[{right:true},{}]);
      showLesson();
    });
    await tap('pause');await side.tap();
    assert.ok(await p.evaluate(()=>match.goal==='light' && match.f[0].x>match.f[1].x));
    await exercise('free');
    await positions(940,790);
    await p.evaluate(()=>{match.f[0].x=450;match.f[1].x=760;});
    await tap('pause');
    assert.match(await side.innerText(),/справа/);
    await side.tap();
    await positions(940,790);
    await exercise('series');
    assert.ok(await p.evaluate(()=>{
      for (let i=0;i<650 && !match.tries;i++) match.step(1/120,[{block:match.seriesStage==='ready'},{}]);
      for (let i=0;i<200 && match.seriesStage==='result';i++) match.step(1/120,[{},{}]);
      return match.seriesStage==='wait' && match.f[0].x===715 && match.f[1].x===565 && match.successes===1;
    }),'Automatic next attempt stays mirrored');
    await tap('pause');await side.tap();
    await positions(565,715);
    assert.deepEqual(await p.evaluate(()=>[match.drill,match.tries,match.successes]),['series',1,1]);
    await exercise('parry');
    await tap('pause');await side.tap();
    assert.ok(await p.evaluate(()=>{
      const enemy=match.f[1];
      for (let i=0;i<340 && !match.tries;i++)
        match.step(1/120,[{block:enemy.action==='heavy' && enemy.time>=.19},{}]);
      return match.successes===1 && match.trainingRight;
    }));
    await tap('pause');await tap('sparring');await tap('sparMode:block');await tap('sparRange:far');await tap('sparStart');
    await positions(910,370);
    await tap('sparReset');
    await positions(910,370);
    await tap('pause');await tap('retry');
    await p.waitForSelector('.sparBar');
    await positions(910,370);
    await p.reload();await tap('training');await tap('trainingReplay');
    await p.waitForSelector('.sparBar');
    await positions(910,370);
    assert.deepEqual(await p.evaluate(()=>[match.sparMode,match.sparRange]),['block','far']);
    await tap('sparSettings');await tap('sparMode:ai');await tap('sparStart');
    assert.ok(await p.evaluate(()=>{
      const [a,b]=match.f;
      b.think=b.energy=0;
      match.placeTraining(370,910);
      return match.ai(b,a,1/120,()=>.99).right && b.side===1;
    }),'The AI approaches from the left');
    await tap('pause');await side.tap();
    assert.ok(await p.evaluate(()=>!match.trainingRight && match.sparMode==='ai' && match.f[0].x<match.f[1].x));
    await tap('pause');await side.tap();
    await exercise('retry');
    await positions(940,575);
    assert.ok(await p.evaluate(()=>match.goal==='walk' && save.lastTraining.right));
    await tap('pause');await tap('home');
    await tap('training');await tap('arena');await tap('battle');
    await positions(340,705);
    await tap('pause');await tap('home');
    await tap('duel');await tap('arena');await tap('battle');await tap('pause');
    assert.equal(await side.count(),0);
    assert.deepEqual(errors,[]);
    console.log('Training sides OK: controls, lessons, series, parry, sparring, AI, reset, replay and duel isolation');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
