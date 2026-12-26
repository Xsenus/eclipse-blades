'use strict';
// GAME_URL=http://127.0.0.1:4173/ [SHOTS=dir] [WEBKIT=1] node tests/record-arena.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const cdp=wk?null:await p.context().newCDPSession(p);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const select=async(kind,index)=>{
      await tap('find:'+kind);
      await tap('pick:'+index);
    };
    const shot=async key=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/tapes-'+key+'.jpg',quality:93,scale:'css'});
    };
    const url=process.env.GAME_URL||'http://127.0.0.1:4173/';
    await p.goto(url);
    const [ameta,onyx,geode]=await p.evaluate(()=>[heroIndex('ameta'),heroIndex('onyx'),arenaIndex('geode')]);
    await tap('training');
    await select('hero',ameta);
    await tap('player:1');await select('hero',onyx);
    await tap('arena');await select('stage',geode);
    for (const [width,height] of [[320,568],[568,320],[375,667],[667,375],[844,390],[390,844]]) {
      const safe=wk?{}:width<height?{top:44,bottom:34}:{left:47,right:47,bottom:21};
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets:safe});
      await p.setViewportSize({width,height});
      const issues=await p.evaluate(async({left=0,right=0,bottom=0})=>{
        await document.fonts.ready;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        return [...document.querySelectorAll('footer button')].filter(b=>{
          const r=b.getBoundingClientRect();
          return r.left<left-1 || r.right>innerWidth-right+1 || r.bottom>innerHeight-bottom+1 ||
            r.width<44 || r.height<44 || b.scrollWidth>b.clientWidth+1 ||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(b=>b.dataset.do);
      },safe);
      assert.deepEqual(issues,[],width+'×'+height+' '+issues.join(','));
      if (width===844 || width===390) await shot('arena-'+width);
    }
    const choice=()=>p.evaluate(()=>[view,mode,...ids,arena,save.lastTraining]);
    await tap('arenaRecord');
    assert.deepEqual(await p.locator('.recDuel b').allTextContents(),['Амета','Оникс']);
    await tap('close');
    assert.deepEqual(await choice(),['stages','training',ameta,onyx,geode,undefined]);
    await tap('arenaRecord');await tap('recordSlot:1');await tap('newRecord');
    await p.locator('.recBar').waitFor();
    assert.deepEqual(await choice(),['fight','training',ameta,onyx,geode,undefined]);
    await p.locator('.pad0 .special').tap();
    await p.waitForFunction(()=>match.f[0].prismReady);
    await p.locator('.pad0 .special').tap();
    await p.waitForFunction(()=>match.f[0].prism?.boosted);
    await p.waitForFunction(()=>match.recordPhase==='ready');
    assert.deepEqual(await p.evaluate(()=>[match.recordSlot,save.recordSlot,save.lastTraining,
      save.recordTape2.filter((v,i,t)=>v&128 && !(t[i-1]&128)).length]),[1,1,
      {player:'ameta',enemy:'onyx',stage:'geode',drill:'recording',recordSlot:1},2]);
    await p.reload();await tap('training');await tap('trainingReplay');
    await p.waitForFunction(()=>match?.recordPhase==='play' && match.f[1].shell);
    assert.deepEqual(await p.evaluate(()=>[match.recordSlot,...match.ids,match.arena]),[1,ameta,onyx,geode]);
    await tap('pause');await tap('home');await tap('versus');await tap('arena');
    assert.equal(await p.locator('[data-do="arenaRecord"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log(wk?'WebKit':'Chromium','arena shortcut, 6 sizes, double prism, Onyx replay and PvP isolation OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
