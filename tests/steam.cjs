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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/steam-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [ruta,bron,depot,express]=await p.evaluate(()=>[heroIndex('ruta'),heroIndex('bron'),arenaIndex('depot'),arenaIndex('express')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+ruta);await tap('player:1');await tap('hero:'+bron);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p26.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?depot:express));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,gap])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          // Right-hand attacker hits the left wall on the shorter setup.
          const center=side && gap===200?330:640;
          match.f[0].x=center-gap/2;match.f[1].x=center+gap/2;
          const caster=match.f[side];
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          drawFight();
          if (caster.gear && portraitFight.matches) {
            const {left,zoom}=fightLens(match,true);
            if (caster.gear.x-gearSpec.radius<left-.1 || caster.gear.x+gearSpec.radius>left+1280/zoom+.1)
              throw Error('Gear out of view');
          }
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            x:match.f[1-side].x,gear:caster.gear,fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,10,600,'wind',100,16,'gearWind'],[0,29,600,'sweep',100,17],
        [0,41,600,'release',100,18,'gearLaunch'],[0,68,600,'roll',100,19],
        [0,84,310,'contact',85,19,'gearBreak'],[0,107,600,'boost',100,null,'gearBoost'],
        [0,119,600,'burst',75,null,'gearBreak'],
        [1,9,200,'brace',100,16,'pistonWind'],[1,30,200,'charge',100,17],
        [1,45,200,'hit',82,18,'pistonHit'],[1,62,200,'flight',82,18,'pistonBlast'],
        [1,69,200,'wall',73,18,'pistonWall'],[1,85,240,'recover',82,19]
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        if (frame!=null) assert.equal(result.frame,frame,name);
        if (name==='roll' || name==='boost') assert.equal(result.gear.boosted,name==='boost');
        if (name==='wall') assert.equal(result.x,70);
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Steam',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
