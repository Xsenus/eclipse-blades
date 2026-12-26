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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/fox-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [aya,goro,shrine,falls]=await p.evaluate(()=>[heroIndex('aya'),heroIndex('goro'),arenaIndex('shrine'),arenaIndex('falls')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+aya);await tap('player:1');await tap('hero:'+goro);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p28.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?shrine:falls));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,gap])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          // The return to the left wall used to put Aya outside the camera.
          const center=side?640:355;
          match.f[0].x=center-gap/2;match.f[1].x=center+gap/2;
          const caster=match.f[side];
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          const paint=forestWeather;
          let calls=0;
          forestWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            calls++;
            paint(stage,time,dx);
          };
          try {drawFight();} finally {forestWeather=paint;}
          if (calls!==1) throw Error('Missing or duplicate forestWeather');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          function visible(x,margin) {
            if (Math.max(0,x-margin)<left-.1 || Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error('Out of view at tick '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) visible(f.x,117);
          if (caster.recall) visible(caster.recall.x,117);
          for (const wave of caster.chimes) if (wave.dir<0) visible(wave.x,chimeSpec.radius);
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            x:caster.x,waves:caster.chimes.length,fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,7,570,'wind',100,16,'recallWind'],[0,24,570,'dash',100,17,'recallDash'],
        [0,56,570,'hit',78,18,'recallHit'],[0,90,570,'retreat',78,19],
        [0,113,570,'back',78,0,'recallBack'],[0,140,570,'idle',78,0],
        [1,9,225,'brace',100,16,'chimeWind'],[1,30,225,'lift',100,17],
        [1,50,225,'ring',100,18,'chimeRing'],[1,69,225,'wave',100,19],
        [1,75,225,'chime',81,19,'chimeHit'],[1,105,560,'far',100,0],
        [1,115,560,'contact',81,0,'chimeHit']
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        if (frame!=null) assert.equal(result.frame,frame,name);
        if (name==='back' || name==='idle') assert.equal(result.x,70);
        if (name==='wave') assert.equal(result.waves,2);
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Fox',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
