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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/fleet-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [kess,brig,flagship,haven]=await p.evaluate(()=>[heroIndex('kess'),heroIndex('brig'),arenaIndex('flagship'),arenaIndex('haven')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+kess);await tap('player:1');await tap('hero:'+brig);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p30.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?flagship:haven));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,gap])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          const center=640;
          match.f[0].x=center-gap/2;match.f[1].x=center+gap/2;
          const caster=match.f[side];
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          if (gap===500) {
            match.f[0].energy=100;
            keys[0].special=true;
          }
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          const paint=fleetWeather;
          let calls=0;
          fleetWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            calls++;
            paint(stage,time,dx);
          };
          try {drawFight();} finally {fleetWeather=paint;}
          if (calls!==1) throw Error('Missing or duplicate fleetWeather');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          function visible(x,margin) {
            if (Math.max(0,x-margin)<left-.1 || Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error('Out of view at tick '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) visible(f.x,117);
          for (const f of match.f) if (f.ball) visible(f.ball.x,cannonSpec.radius);
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            hpSelf:caster.hp,guard:anchorOpen(caster),reflected:caster.ball?.reflected,
            bounced:caster.ball?.bounced,fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,7,710,'wind',100,16,'cannonWind'],[0,24,710,'aim',100,17],
        [0,30,710,'fire',100,18,'cannonFire'],[0,38,710,'muzzle',100,18,'cannonFire'],[0,55,710,'flight',100,19],
        [0,68,710,'bounce',100,19,'cannonBounce'],[0,96,710,'arc',100,0],
        [0,105,710,'hit',75,0,'cannonHit'],[0,55,300,'near',85,19,'cannonHit'],
        [1,8,220,'brace',100,16,'anchorWind'],[1,30,220,'guard',100,17,'anchorGuard'],
        [1,81,220,'slam',76,18,'anchorSlam'],[1,91,220,'strike',76,18,'anchorHit'],
        [1,125,220,'recover',76,19],[1,71,500,'reflect',100,17,'anchorReflect'],
        [1,89,500,'return',100,18],[1,104,500,'counter',72,18,'cannonHit']
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        if (frame!=null) assert.equal(result.frame,frame,name);
        assert.equal(result.hpSelf,100,name);
        if (name==='guard') assert.ok(result.guard);
        if (name==='bounce') assert.ok(result.bounced);
        if (name==='reflect' || name==='return') assert.ok(!result.guard && result.reflected);
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Fleet',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
