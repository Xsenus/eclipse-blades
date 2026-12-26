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
    await p.evaluate(()=>localStorage.setItem('eclipse-v1',JSON.stringify({storm:{spark:2,surf:2,mirror:1,silk:2,flight:2},
      trialRoute:'sky',padStick:true,eco:true,level:0})));
    await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'sky');
    await tap('route:ember');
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
      await shot('ember-path');
    }
    for (let i=0;i<3;i++) {
      await tap('trial:'+i);await p.waitForSelector('.battleTools');
      assert.deepEqual(await p.evaluate(()=>[match.trial.id,...match.f.map(f=>f.hero.id),arenas[match.arena].id]),[
        ['kiln','magn','orren','caldera'],['graft','iva','astra','grove'],['wild','iva','magn','grove']
      ][i]);
      await p.evaluate(i=>{
        match.intro=0;
        const [a,b]=match.f;
        a.x=440;
        b.x=a.x+[300,600,200][i];
        b.hp=[32,15,34][i];
        // A bound opponent can still guard. Test the suggested guard break.
        match.ai=()=>({block:i===2 && b.rootTime>0});
      },i);
      const special=p.locator('.solo .special');
      if (i===0) {
        const cdp=await p.context().newCDPSession(p);
        const {x,y,width,height}=await special.boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2,id:77}]});
        await p.waitForFunction(()=>match.f[0].hammerCharged);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await cdp.detach();
      } else {
        await special.tap();
        if (i===2) {
          await p.waitForFunction(()=>match.f[1].action==='block' && match.f[0].action!=='special');
          await p.locator('.solo .heavy').tap();
        }
      }
      await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
      assert.ok(await p.evaluate(()=>match.trial.earned(match) && match.winner===0));
      await shot('ember-path-win'+i);
      await p.evaluate(()=>{match.outro=1/120;});
      await p.waitForSelector('.panel.result');
    }
    await tap('storm');await p.reload();await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'ember');
    assert.equal(await p.locator('.bonus.earned').count(),3);
    assert.deepEqual(await p.evaluate(()=>save.storm),{spark:2,surf:2,mirror:1,silk:2,flight:2,kiln:2,graft:2,wild:2});
    assert.deepEqual(errors,[]);
    console.log('Ember route, charged KO, arrow KO, melee follow-up, old stars and reload OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
