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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/hunt-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [yara,tar,canopy,cenote]=await p.evaluate(()=>[heroIndex('yara'),heroIndex('tar'),arenaIndex('canopy'),arenaIndex('cenote')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+yara);await tap('player:1');await tap('hero:'+tar);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p32.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?canopy:cenote));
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
          const previousSwats=match.stats[side].swats;
          caster.energy=100;
          const keys=[{},{}];keys[side].special=true;
          if (gap===525) {
            match.f[0].energy=100;
            keys[0].special=true;
          }
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          const paint=huntWeather;
          let calls=0;
          huntWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            calls++;
            paint(stage,time,dx);
          };
          try {drawFight();} finally {huntWeather=paint;}
          if (calls!==1) throw Error('Missing or duplicate huntWeather');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          function visible(x,margin) {
            if (Math.max(0,x-margin)<left-.1 || Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error('Out of view at tick '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) visible(f.x,117);
          for (const f of match.f) if (f.falcon) {
            visible(f.falcon.x,70);
            visible(f.falcon.mark,falconSpec.radius);
          }
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            hpSelf:caster.hp,guard:clawOpen(caster),boost:caster.clawBoost,
            returning:caster.falcon?.returning,swats:match.stats[side].swats-previousSwats,
            fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,7,320,'wind',100,16,'falconWind'],[0,21,320,'release',100,17,'falconLaunch'],
        [0,32,320,'flight',100,17],[0,48,320,'rise',100,18],
        [0,51,320,'turn',100,18,'falconDive'],[0,67,320,'dive',100,19],
        [0,75,320,'talons',77,19,'falconHit'],[0,97,320,'return',77,0],
        [1,8,220,'ready',100,16,'clawWind'],[1,30,220,'guard',100,17,'clawGuard'],
        [1,69,220,'strike',79,18,'clawStrike'],[1,79,220,'up',79,18,'clawHit'],
        [1,115,220,'recover',79,16],[1,62,525,'brace',100,17],[1,63,525,'catch',100,19,'clawCatch'],
        [1,81,525,'pounce',100,19],[1,93,525,'boost',71,18,'clawHit']
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        if (frame!=null) assert.equal(result.frame,frame,name);
        assert.equal(result.hpSelf,100,name);
        if (name==='guard') assert.ok(result.guard);
        if (name==='turn' || name==='dive') assert.ok(result.returning);
        if (name==='flight') assert.equal(result.returning,false);
        if (name==='catch' || name==='pounce') {
          assert.ok(!result.guard && result.boost);
          assert.equal(result.swats,1);
        }
        if (fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Hunt',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
