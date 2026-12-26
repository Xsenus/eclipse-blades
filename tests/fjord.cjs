'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [siv,ulf,fjord,wolfhall]=await p.evaluate(()=>[heroIndex('siv'),heroIndex('ulf'),arenaIndex('fjord'),arenaIndex('wolfhall')]);
    for (const [width,height] of [[390,844],[1280,720],[320,568],[568,320],[844,390]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+siv);await tap('player:1');await tap('hero:'+ulf);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p20.webp'));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('fjord-team');
      await tap('arena');
      await tap('stage:'+(width===390 || width===568 ? fjord:wolfhall));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('fjord-arena');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,gap,phase])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          match.f[side].energy=100;
          const keys=[{},{}];
          keys[side].special=true;
          if (gap===170) keys[0].light=true;
          step(1/120,keys);
          for(let i=0;i<ticks;i++)
            step(1/120,phase==='chain' && i>=90?[{light:true},{}]:[{},{}]);
          drawFight();
          return {
            hp:match.f.map(p=>p.hp), effects:match.effects.map(e=>e.type),
            follow:!!document.querySelector('.pad0.reeled'),
            armor:axeArmored(match.f[1]),cable:match.f[0].harpoon?.hooked
          };
        };
      });
      for(const args of [
        [0,21,600,'lift',100,'harpoonWind'],[0,57,600,'flight',100,'harpoonThrow'],
        [0,76,600,'hook',86,'harpoonHook'],[0,85,600,'pull',86,'harpoonHook'],
        [0,106,600,'close',86,'harpoonReel'],[0,126,600,'chain',78,'harpoonReel'],
        [1,40,210,'guard',100,'axeWind'],[1,24,170,'crack',100,'axeArmor'],
        [1,73,210,'swing',100],[1,93,170,'slam',75,'axeSlam']
      ]) {
        const result=await p.evaluate(a=>strike(a),args);
        const [side,,gap,name,hp,fx]=args;
        assert.deepEqual(result.hp,side?[hp,gap===170?92:100]:[100,hp],name);
        assert.equal(result.follow,name==='close',name);
        assert.equal(result.armor,name==='guard',name);
        assert.equal(result.cable,name==='flight'?false:['hook','pull'].includes(name)?true:undefined,name);
        if (fx) assert.ok(result.effects.includes(fx),fx);
        await shot('fjord-'+name);
      }
      await tap('pause');await tap('home');
      console.log('Fjord',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
