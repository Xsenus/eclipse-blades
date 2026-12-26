'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/circus-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [lyra,felix,ring,carnival]=await p.evaluate(()=>[heroIndex('lyra'),heroIndex('felix'),arenaIndex('ring'),arenaIndex('carnival')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+lyra);await tap('player:1');await tap('hero:'+felix);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p24.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?ring:carnival));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,gap])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          const caster=match.f[side];
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          drawFight();
          if (caster.trumpX!=null && portraitFight.matches) {
            const lens=fightLens(match,true);
            if (caster.trumpX-trumpSpec.radius<lens.left-.1 || caster.trumpX+trumpSpec.radius>lens.left+1280/lens.zoom+.1)
              throw Error('Lane out of view');
          }
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],y:caster.y,
            target:caster.trumpX,fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,10,550,'coil',100,16,'wheelWind'],[0,25,550,'lift',100,17,'wheelLift'],
        [0,60,550,'turn',100,18],[0,88,550,'kick',100,19],[0,102,550,'land',76,6,'wheelLand'],
        [1,8,240,'bow',100,16,'trumpWind'],[1,18,240,'toss',100,17],
        [1,27,240,'mark',100,17,'trumpMark'],[1,57,240,'ace',100,18],
        [1,82,240,'drop',100,19,'trumpDrop'],[1,93,240,'burst',77,19,'trumpHit']
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        assert.equal(result.frame,frame,name);
        if (!side) assert.equal(result.y>0,ticks>18 && ticks<102,name);
        if (name==='turn') assert.ok(Math.abs(result.y-228)<.001);
        if (side) assert.equal(result.target,ticks>=27 && ticks<93?520:null,name);
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Circus',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
