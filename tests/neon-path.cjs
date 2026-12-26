'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const circus=process.env.CIRCUS==='1';
const series=circus?'circus':'neon',previous=circus?'neon':'north';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    const old={spark:2,surf:2,mirror:1,silk:2,flight:2,kiln:2,rhythm:2,grains:2,escape:2,tow:2,cleave:2,haul:2};
    if (circus) Object.assign(old,{skid:2,circuit:2,under:2});
    const trials=circus?[
      ['bigtop','lyra','volt','ring',550,'wheels'],
      ['ace','felix','kira','carnival',240,'trumps'],
      ['vault','lyra','golem','ring',620,'vaults']
    ]:[
      ['skid','kira','ulf','neon',545,'slides'],
      ['circuit','volt','orren','reactor',250,'mines'],
      ['under','kira','tai','neon',640,'slips']
    ];
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(({storm,previous})=>localStorage.setItem('eclipse-v1',JSON.stringify({
      storm,trialRoute:previous,padStick:true,eco:true,level:0,attackBuffer:190
    })),{storm:old,previous});
    await p.reload();
    await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),previous);
    await tap('route:'+series);
    assert.equal(await p.locator('.trial:disabled').count(),2);
    for (const [width,height] of [[1280,720],[320,568],[568,320],[844,390],[390,844]]) {
      await p.setViewportSize({width,height});
      await tap('route:'+previous);
      await tap('route:'+series);
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        for (const el of document.querySelectorAll('.routeTabs button,.trial,.starCount,footer')) {
          const r=el.getBoundingClientRect();
          if (r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
              el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)
            throw Error('Clipped at '+innerWidth+'px '+el.innerText);
        }
      });
      await shot(series+'-path');
      for (const [i,trial] of trials.entries()) {
        await tap('trial:'+i);
        await p.waitForSelector('.battleTools');
        assert.deepEqual(await p.evaluate(()=>[match.trial.id,...match.f.map(f=>f.hero.id),
          arenas[match.arena].id,match.f[1].x-match.f[0].x]),trial.slice(0,5));
        await p.evaluate(({i,circus})=>{
          // Freeze the clock at the cue until the tap has ended, or until
          // the first active touch for Neon's simultaneous opening volley.
          match.intro=circus ? .3:0;
          match.f[1].hp=(circus?[24,23,24]:[23,22,23])[i];
          if (i<2) match.ai=()=>({});
          const step=match.step.bind(match);
          let started=false;
          match.step=(dt,keys)=>{
            if (match.outro) return;
            if (circus ? match.testReady:keys[0].special) started=true;
            if (!started) return;
            const first=circus && match.intro<=0 && !match.testFirst;
            step(dt,keys);
            if (first) match.testFirst=[!!keys[0].special,!!inputs[0].special,match.f[0].action];
          };
          drawFight();
        },{i,circus});
        if (circus) await p.waitForSelector('.solo .special.opening');
        await p.locator('.solo .special').tap();
        if (circus) {
          await p.waitForSelector('.solo .special.opening.queued');
          assert.deepEqual(await p.evaluate(()=>[match.intro,!!inputs[0].special,
            !!taps[0].special,match.f[0].action]),[.3,false,true,'idle']);
          if (i===0) await shot('circus-path-cue');
          await p.evaluate(()=>{match.testReady=true;});
        }
        await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
        if (circus) assert.deepEqual(await p.evaluate(()=>match.testFirst),[true,false,'special']);
        assert.deepEqual(await p.evaluate(stat=>[match.winner,match.trial.earned(match),match.stats[0][stat],
          match.stats[0].specials,match.f[0].hp],trial[5]),[0,true,1,1,100]);
        await shot(series+'-path-win'+i);
        await p.evaluate(()=>{delete match.step;match.outro=1/120;});
        await p.waitForSelector('.panel.result .bonus.earned');
        await tap('storm');
        if (width===1280) assert.equal(await p.locator('.trial:disabled').count(),Math.max(0,1-i));
      }
      assert.equal(await p.locator('.trial .bonus.earned').count(),3);
      console.log(series,'touch and stars OK',width,height);
    }
    await p.reload();
    await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),series);
    assert.equal(await p.locator('.trial .bonus.earned').count(),3);
    assert.deepEqual(await p.evaluate(()=>save.storm),{...old,...Object.fromEntries(trials.map(([id])=>[id,2]))});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
