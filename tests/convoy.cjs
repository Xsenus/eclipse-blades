'use strict';
// SHOTS=path [WEBKIT=1] [GAME_URL=...] node tests/convoy.cjs
// Only the clock and AI seed are controlled. Touch the regular buttons,
// start every encounter with full HP and let the app persist the result.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if (!r.ok() && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=name=>page.locator('[data-do="'+name+'"]').last().tap();
    const shot=async name=>{
      if (!process.env.SHOTS) return;
      await page.evaluate(async()=>{
        const track=document.querySelector('.convoyTrack');
        if (track) await Promise.allSettled(track.getAnimations({subtree:true}).map(a=>a.finished));
      });
      const file=(wk?'wk-':'')+name+'-'+page.viewportSize().width;
      await page.screenshot({path:process.env.SHOTS+'/'+file+'.jpg',quality:94,scale:'css'});
    };
    const rotate=async(width,height)=>{
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    };
    const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
    await page.goto(base+'#trials/convoy');
    await page.waitForSelector('.trials');
    assert.equal(await page.locator('.trial:disabled').count(),2);
    for (let i=0;i<2 && await page.evaluate(()=>save.level!==0);i++) await tap('level');
    await page.evaluate(async()=>{
      await Promise.all([...document.images].map(img=>img.decode()));
      const step=fightStep;
      fightStep=()=>{};
      window.advance=n=>{
        for(let i=0;i<n && !match.done;i++) step();
        drawFight();
      };
      window.startRound=()=>{
        let seed=1;
        const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
        const ai=match.ai.bind(match);
        match.ai=(p,o,dt)=>ai(p,o,dt,rng);
        while(match.intro>.3+1e-9) step();
        drawFight();
        if(!canPrimeSpecial() || match.level!==0 || match.f.some(f=>f.hp!==100)) throw Error('Invalid opening');
      };
      window.openRound=()=>{
        while (match.intro>0) step();
        if (!taps[0].special) throw Error('Opening touch missing');
        advance(1);
        if (match.f[0].action!=='special') throw Error('Missed opening');
      };
    });
    for (const [w,h] of [[320,568],[568,320],[844,390],[390,844]]) {
      await rotate(w,h);
      const clipped=await page.evaluate(()=>[...document.querySelectorAll('.trial strong,.trial .tip,.trial .bonus')]
        .filter(e=>e.scrollWidth>e.clientWidth+1 || e.scrollHeight>e.clientHeight+1).map(e=>e.textContent));
      assert.deepEqual(clipped,[],'Card overflow '+w+' '+clipped);
      await shot('series');
    }
    const special=page.locator('.pad0 .special');
    const tick=n=>page.evaluate(n=>advance(n),n);
    const cue=cls=>page.waitForSelector('.pad0 .special.'+cls);
    const touch=wk?null:await page.context().newCDPSession(page);
    for (const [i,id] of ['flare','broadside','channel'].entries()) {
      await tap('trial:'+i);
      await page.waitForFunction(id=>!dialog && view==='fight' && match.trial?.id===id,id);
      await page.evaluate(()=>startRound());
      await special.tap();
      await page.evaluate(()=>openRound());
      const goal=page.locator('.trialGoal.convoy');
      assert.equal(await page.locator('.escort').count(),0);
      if (id==='flare') {
        await tick(62);await shot('sweep');await tick(54);
      } else if (id==='broadside') {
        await tick(70);await shot('cannon');await tick(47);
      } else {
        await tick(54);await cue('lensCore');await shot('gold');
        await special.tap();await tick(2);
      }
      assert.equal(await page.locator('.pad0.escort').count(),1);
      assert.equal(await page.evaluate(()=>match.trial.earned(match)),false);
      assert.match(await goal.locator('span').innerText(),new RegExp('0/'+(i+1)));
      assert.equal(await goal.locator('.lit').count(),1);
      await shot(id);
      await rotate(...(i===1?[390,844]:[844,390]));
      await shot(id);
      await page.evaluate(()=>{
        const a=$('.trialGoal span').getBoundingClientRect(),b=$('.battleTools').getBoundingClientRect();
        if(a.width<=0 || a.top<b.bottom-1 || a.right>innerWidth || a.left<0) throw Error('Obscured cue');
      });
      const light=page.locator('.pad0 .light');
      if (wk) {
        await light.tap();await page.keyboard.down('f');
      } else {
        const b=await light.boundingBox();
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
      }
      await page.evaluate(()=>{
        for(let i=0;i<40 && !match.trial.earned(match);i++) advance(60);
      });
      assert.equal(await page.locator('.pad0.escort').count(),0);
      assert.match(await goal.locator('span').innerText(),/Конвой прошёл/);
      assert.equal(await goal.locator('.lit').count(),i+2);
      await shot(id+'-done');
      await tick(11000);
      if (wk) await page.keyboard.up('f');
      else await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForSelector('.panel .bonus.earned');
      assert.equal(await page.evaluate(id=>save.storm[id],id),2);
      console.log(id,await page.locator('.panel p').last().innerText());
    }
    await tap('storm');await rotate(390,844);await shot('clear');
    await page.reload();await tap('storm');
    assert.deepEqual(await page.evaluate(()=>[route.id,...route.stages.map(grade)]),['convoy',2,2,2]);
    assert.deepEqual(errors,[]);
    console.log('All three stars after reload');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
