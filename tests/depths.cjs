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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/depths-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [mari,kai,reef,abyss]=await p.evaluate(()=>[heroIndex('mari'),heroIndex('kai'),arenaIndex('reef'),arenaIndex('abyss')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+mari);await tap('player:1');await tap('hero:'+kai);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p34.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?reef:abyss));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        // Canvas silently discards NaNs. Check both the position of a marker
        // and the actual ellipse so a missing target coordinate cannot pass.
        for (const name of ['translate','ellipse']) {
          const original=ctx[name].bind(ctx);
          ctx[name]=(...args)=>{
            if (!args.slice(0,name==='translate'?2:7).every(Number.isFinite))
              throw Error('Non-finite '+name+' during '+match.f[0].hero.id+' fight');
            return original(...args);
          };
        }
        window.strike=([side,ticks,gap])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          const center=640;
          match.f[0].x=center-gap/2;match.f[1].x=center+gap/2;
          const caster=match.f[side];
          const before=match.stats[side].manualPearls;
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,gap===235 && i===30?keys:[{},{}]);
          const paint=depthsWeather;
          let calls=0;
          depthsWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            calls++;
            paint(stage,time,dx);
          };
          try {drawFight();} finally {depthsWeather=paint;}
          if (calls!==1) throw Error('Missing or duplicate depthsWeather');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          function visible(x,margin) {
            if (Math.max(0,x-margin)<left-.1 || Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error('Out of view at tick '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) visible(f.x,117);
          // The warning ring must already be in view during the wind-up,
          // even with the two fighters almost touching.
          if (side===0 && ticks<30)
            visible(Math.min(caster.x+pearlSpec.reach,1245),pearlSpec.radius);
          if (caster.pearl) {
            visible(caster.pearl.x,pearlSpec.radius);
            if (!caster.pearlQueued) visible(caster.pearl.end,pearlSpec.radius);
          }
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            hpSelf:caster.hp,boost:caster.surgeBoost,queued:caster.pearlQueued,
            manual:match.stats[side].manualPearls-before,
            cue:document.querySelector('.pad0 .special').getAttribute('aria-label'),
            fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,8,100,'close',100,16,'pearlWind'],[0,7,620,'wind',100,16,'pearlWind'],[0,30,620,'release',100,17,'pearlLaunch'],
        [0,47,620,'prime',100,18,'pearlPrime'],[0,72,620,'signal',100,19],
        [0,90,620,'flight',100,0],[0,101,620,'last',100,0],
        [0,102,620,'burst',76,0,'pearlBurst'],[0,123,620,'light',76,0],
        [0,32,235,'queue',100,17],[0,46,235,'ready',100,17],
        [0,47,235,'early',78,18,'pearlPop'],[0,65,235,'pop',78,18],
        [1,9,275,'aim',100,16,'surgeWind'],[1,38,275,'dash',100,16],
        [1,39,275,'stab',90,17,'surgeThrust'],[1,68,275,'lift',90,18],
        [1,82,275,'wave',73,19,'surgeCrest'],[1,105,275,'foam',73,19,'surgeHit'],
        [1,75,370,'splash',88,19,'surgeWave'],[1,124,275,'recover',73,16]
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        if (frame!=null) assert.equal(result.frame,frame,name);
        assert.equal(result.hpSelf,100,name);
        if (side===0) {
          if (result.queued) assert.equal(result.cue,'Подрыв принят');
          else if (hp===100) assert.equal(result.cue,'Взорвать жемчужину');
          else assert.equal(result.cue,'Жемчужина');
          assert.equal(result.queued,name==='queue'||name==='ready',name);
          assert.equal(result.manual,Number(gap===235 && hp===78));
        } else assert.equal(result.boost,gap===275 && ticks>=39,name);
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Depths',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
