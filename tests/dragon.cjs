'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/dragon-'+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [lin,shen,bamboo,palace]=await p.evaluate(()=>[
      heroIndex('lin'),heroIndex('shen'),arenaIndex('bamboo'),arenaIndex('palace')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+lin);
      assert.equal(await p.locator('.profile h3').textContent(),'Змей');
      assert.match(await p.locator('.profile p').textContent(),/столб.*блок/i);
      await tap('player:1');await tap('hero:'+shen);
      assert.equal(await p.locator('.profile h3').textContent(),'Рык');
      assert.match(await p.locator('.profile p').textContent(),/удар.*волн/i);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p38.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?bamboo:palace));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        match.intro=0;
        const [a,b]=match.f;
        for (const [gap,energy,fire,lion] of [[255,59,false,false],[134,60,false,true],[135,60,true,true],
          [300,60,true,true],[301,60,true,false],[380,60,false,false],[385,60,true,false],
          [625,60,true,false],[630,60,false,false],[635,60,true,false],[875,60,true,false],[876,60,false,false]]) {
          a.x=640-gap/2;b.x=640+gap/2;
          a.energy=b.energy=energy;
          drawFight();
          for (const [i,ready,title] of [[0,fire,'Змей'],[1,lion,'Рык']]) {
            const el=document.querySelector('.pad'+i+' .special');
            const label=el.getAttribute('aria-label');
            const cue=i?'в зоне рыка':'столб '+(gap<=375?1:gap<=625?2:3);
            if (el.classList.contains('inRange')!==ready || label!==(ready?title+' · '+cue:title))
              throw Error('Wrong special cue at '+gap+' and '+energy+' energy for '+title+': '+label);
          }
        }
        window.strike=([side,ticks,gap,name])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          const caster=match.f[side],target=match.f[1-side],stats=match.stats[side];
          caster.x=640+(side?1:-1)*gap/2;
          target.x=640+(side?-1:1)*gap/2;
          caster.energy=100;
          if (name==='wall') {target.x=70;caster.x=170;}
          if (name==='right') {target.x=1210;caster.x=1110;}
          const before={...stats};
          const keys=[{},{}];
          if (name==='block') keys[1-side].block=true;
          if (name.startsWith('counter')) keys[1-side].light=true;
          keys[side].special=true;
          step(1/120,keys);
          keys[side].special=false;
          keys[1-side].light=false;
          for (let i=0;i<ticks;i++) {
            if (name==='parry' && i===46) keys[1-side].block=true;
            step(1/120,keys);
          }
          // Observe a single paint without changing the next animation frame.
          const paint=templeWeather,original={},marks=[],zones=[];
          let weatherCalls=0;
          templeWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            weatherCalls++;
            paint(stage,time,dx);
          };
          for (const [method,n] of Object.entries({translate:2,scale:2,rotate:1,ellipse:7,arc:5,lineTo:2})) {
            original[method]=ctx[method];
            ctx[method]=(...args)=>{
              if (!args.slice(0,n).every(Number.isFinite)) throw Error(name+': non-finite '+method);
              if (method==='ellipse') {
                const [x,y,rx,ry]=args;
                if (y===floorY && rx===wyrmSpec.radius && ry===18) marks.push(x);
                if (!x && !y && ry===32 && (rx===roarSpec.range||rx===roarSpec.boostRange)) zones.push(rx);
              }
              return original[method].apply(ctx,args);
            };
          }
          try {drawFight();} finally {
            templeWeather=paint;
            Object.assign(ctx,original);
          }
          if (weatherCalls!==1) throw Error('Missing or duplicate templeWeather');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          function visible(x,margin) {
            if (!Number.isFinite(x+left+zoom) || Math.max(0,x-margin)<left-.1 ||
                Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error(name+' outside camera at '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) visible(f.x,117);
          const r=caster.wyrm;
          const expected=r&&!r.spent?r.xs.slice(r.next):[];
          if (marks.join()!==expected.join()) throw Error(name+' missing or stale flame indicators: '+marks);
          for (const x of marks) visible(x,wyrmSpec.radius);
          const wave=side===1 && caster.action==='special' && !caster.struck;
          const radius=caster.roarBoost?roarSpec.boostRange:roarSpec.range;
          if (zones.length!==Number(wave) || (wave && zones[0]!==radius))
            throw Error(name+' incorrect roar indicator: '+zones);
          if (wave) visible(caster.x,radius);
          return {hp:target.hp,self:caster.hp,frame:pose(caster,match.clock)[0],
            next:r?.next,spent:r?.spent,columns:r?.xs.length,
            hits:stats.hits-before.hits,far:stats.spires-before.spires,
            guard:roarOpen(caster),boost:caster.roarBoost,catches:stats.roarCatches-before.roarCatches,
            lion:stats.lionHits-before.lionHits,label:target.label,fx:match.effects.map(e=>e.type)};
        };
      });
      const scenes=[
        [0,8,350,'wind',100,16,'wyrmWind'],[0,35,870,'marks',100,17,'wyrmWind'],
        [0,42,350,'first',84,18,'wyrmFirst'],[0,42,870,'travel',100,18,'wyrmFirst'],
        [0,65,505,'secondCue',100,18],[0,67,505,'second',79,19,'wyrmSecond'],
        [0,89,870,'thirdCue',100,19],[0,90,870,'third',73,19,'wyrmThird'],
        [0,111,870,'launch',73,19,'wyrmHit'],[0,42,100,'wall',84,18,'wyrmFirst'],
        [0,42,100,'right',84,18,'wyrmFirst'],[0,42,350,'block',100,18,'wyrmFirst'],
        [1,7,210,'ready',100,16,'roarWind'],[1,9,210,'guard',100,17,'roarGuard'],
        [1,50,210,'lastGuard',100,17],[1,57,210,'brace',100,18],
        [1,66,210,'wave',79,18,'roarWave'],[1,101,210,'echo',79,19,'roarHit'],
        [1,14,180,'counterCatch',100,17,'roarCatch'],[1,62,180,'counterWind',100,18,'roarCatch'],
        [1,73,180,'counterWave',71,18,'roarBoost'],[1,66,210,'parry',100,12,'sparks']
      ];
      for (const [side,ticks,gap,name,hp,frame,fx] of scenes) {
        const r=await p.evaluate(a=>strike(a),[side,ticks,gap,name]);
        assert.equal(r.hp,hp,name);
        assert.equal(r.self,100,name);
        assert.equal(r.frame,frame,name);
        assert.equal(r.hits,Number(hp<100),name);
        assert.equal(r.far,Number(hp===73),name);
        assert.equal(r.catches,Number(name.startsWith('counter')),name);
        assert.equal(r.boost,name.startsWith('counter'),name);
        assert.equal(r.lion,Number(hp===71),name);
        assert.equal(r.guard,name==='guard'||name==='lastGuard',name);
        if (name==='travel' || name==='secondCue') assert.equal(r.next,1,name);
        if (name==='thirdCue') assert.equal(r.next,2,name);
        if (name==='first'||name==='second'||name==='block') assert.ok(r.spent,name);
        if (name==='wall'||name==='right'||name==='third') assert.equal(r.columns,undefined,name);
        if (name==='block') assert.equal(r.label,'БЛОК');
        if (name==='parry') assert.equal(r.label,'ПАРИРОВАНИЕ');
        if (fx) assert.ok(r.fx.includes(fx),name+' missing '+fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Dragon',width,height,scenes.length,'scenes OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
