'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem('eclipse-v1',JSON.stringify({storm:{spark:2,surf:2,mirror:1},
      trialRoute:'tide',padStick:true,eco:true,level:0})));
    await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'tide');
    await tap('route:masks');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    for(const [width,height] of [[1280,720],[320,568],[568,320],[844,390],[390,844]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        // Let the resize event recenter the selected route before reading its bounds.
        await new Promise(resolve=>requestAnimationFrame(resolve));
        for(const el of document.querySelectorAll('.routeStrip>button,.routeTabs [aria-pressed=true],.trial,.starCount,footer')) {
          const r=el.getBoundingClientRect();
          if (r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
              el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1) throw Error('Clipped '+el.innerText);
        }
      });
      await shot('masks');
    }
    // Set a reproducible distance, then use real touch. Opponents have
    // exactly the health required to lose to each tested special.
    for (let i=0;i<3;i++) {
      await tap('trial:'+i);await p.waitForSelector('.battleTools');
      assert.equal(await p.evaluate(()=>match.trial.id),['silk','stone','unmask'][i]);
      await p.evaluate(i=>{
        match.intro=0;
        match.f[1].x=match.f[0].x+(i===1?600:400);
        match.f[1].hp=i===1?24:26;
        match.ai=()=>({});
        if (i!==2) return;
        // A premature block, a held block and an unfinished heavy hit all
        // prevent a fresh parry. Reproduce the actual 96-tick approach.
        for(const key of ['block','hold','heavy']) {
          const probe=new Match('versus',ids,arena,0,()=>{});
          probe.intro=0;
          probe.f[1].x=probe.f[0].x+400;
          probe.f[1].energy=60;
          for(let n=0;n<96;n++) {
            const input=key==='hold'?{block:true}:n===91?{[key]:true}:{};
            probe.step(1/120,[input,n===0?{special:true}:{}]);
          }
          const [player,enemy]=probe.f;
          if (!(ridgeArrival(player,enemy.ridge)<parryWindow) || canParryRidge(player,enemy.ridge))
            throw Error('Invalid parry cue during '+key);
        }
        const step=match.step.bind(match);
        match.step=()=>{};
        match.f[0].energy=0;
        match.f[1].energy=60;
        match.ai=()=>match.f[1].energy>=60?{special:true}:{};
        for(let n=0;n<96;n++) step(1/120,[{},{}]);
        drawFight();
        // Pause at the cue until a finger presses the shield.
        match.step=(dt,keys)=>{
          if (!keys[0].block) return;
          match.step=step;
          for(let n=0;n<23;n++) step(dt,keys);
        };
      },i);
      if(i===2) {
        await p.waitForSelector('.ridgeCue .solo .block');
        await shot('cue');
        await p.locator('.solo .block').tap();
        await p.waitForFunction(()=>match.stats[0].parries===1);
        assert.equal(await p.evaluate(()=>match.f[0].energy),100);
        await p.waitForFunction(()=>!game.classList.contains('ridgeCue'));
      }
      await p.locator('.solo .special').tap();
      await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
      assert.ok(await p.evaluate(()=>match.trial.earned(match) && match.winner===0));
      await shot('win'+i);
      await p.evaluate(()=>{match.outro=1/120;});
      await p.waitForSelector('.panel.result');
    }
    await tap('storm');await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'masks');
    assert.equal(await p.locator('.bonus.earned').count(),3);
    assert.deepEqual(await p.evaluate(()=>save.storm),{spark:2,surf:2,mirror:1,silk:2,stone:2,unmask:2});
    assert.deepEqual(errors,[]);
    console.log('Masks route, 3 special KOs, golden cue, parry charge, old stars and reload OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
