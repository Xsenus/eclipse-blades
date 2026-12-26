'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/west.cjs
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
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/west-'+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [jess,hank,canyon,saloon]=await p.evaluate(()=>[
      heroIndex('jess'),heroIndex('hank'),arenaIndex('canyon'),arenaIndex('saloon')]);
    for (const [width,height,reverse,stage] of [[390,844,false,canyon],[844,390,true,saloon],
      [320,568,true,canyon],[568,320,false,saloon],[1280,720,true,canyon]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      const ids=reverse?[hank,jess]:[jess,hank];
      for (const [i,id] of ids.entries()) {
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===jess?'Дуэль':'Таран');
        assert.match(await p.locator('.profile p').textContent(),id===jess?/отпусти.*27.*16/i:/разбега.*блок/i);
      }
      await p.waitForFunction(id=>document.querySelector('.profile img')?.src.endsWith('/assets/p'+id+'.webp'),ids[1]);
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+stage);
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(({ids,stage})=>{
        if (match.arena!==stage || match.ids.join()!==ids.join()) throw Error('Selection lost');
        // Freeze automatic stepping. Exercise the actual Match with fixed 120 Hz inputs.
        const step=match.step.bind(match),tick=fightStep;
        fightStep=()=>{};
        match.intro=0;
        const ramSide=match.f.findIndex(f=>f.hero.id==='hank');
        const button=side=>document.querySelector('.pad'+side+' .special');
        for (const [gap,energy] of [[730,59],[210,60],[479,60],[480,60],[760,60],[761,60]]) {
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          match.f[ramSide].energy=energy;
          drawFight();
          const ready=energy>=60 && gap<=760;
          const cue=!ready?'':gap>=480?' · с разгоном':' · вблизи';
          const pad=button(ramSide),label=pad.getAttribute('aria-label');
          if (label!=='Таран'+cue || pad.classList.contains('inRange')!==ready)
            throw Error('Ram cue at '+gap+'/'+energy+': '+label);
        }
        // Keep the DOM input pipeline live for a real, sub-frame touchscreen tap.
        match.f[0].x=350;match.f[1].x=930;
        match.f[1-ramSide].energy=100;
        window.testTap=()=>{
          for(let n=0;n<28;n++) tick();
          fightStep=tick;
          if (match.f[ramSide].hp!==84) throw Error('Quick tap lost or charged');
          match.step=()=>{};
        };
        window.strike=([name,gap,ticks,release,block])=>{
          const side=release===0?ramSide:1-ramSide;
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          const caster=match.f[side],target=match.f[1-side],stats=match.stats[side],before={...stats};
          caster.energy=100;
          const keys=[{},{}];
          keys[1-side].block=!!block;
          for (let t=0;t<=ticks;t++) {
            keys[side].special=t<(release||1);
            step(1/120,keys);
          }
          // Check actual rendering of the new effects and weather, including a
          // second paint while paused. Catch non-finite geometry in either facing.
          const paint=westWeather,impact=westImpact,sight=drawSight,track=ramTrack;
          const original={},effects=[];
          let paints=0,sights=0,tracks=0;
          westWeather=(id,time,dx)=>{
            if (id!==arenas[stage].id || time!==match.clock || !Number.isFinite(dx))
              throw Error(name+' weather out of sync');
            paints++;
            paint(id,time,dx);
          };
          westImpact=(e,u,c)=>{effects.push(e.type);impact(e,u,c);};
          drawSight=(...args)=>{sights++;sight(...args);};
          ramTrack=(...args)=>{tracks++;track(...args);};
          for (const [method,n] of Object.entries({translate:2,scale:2,rotate:1,ellipse:7,arc:5,lineTo:2,moveTo:2})) {
            original[method]=ctx[method];
            ctx[method]=(...args)=>{
              if (!args.slice(0,n).every(Number.isFinite)) throw Error(name+': non-finite '+method);
              return original[method].apply(ctx,args);
            };
          }
          try {
            drawFight();
            if (paints!==1) throw Error(name+' missing weather');
            const expected=match.effects.map(e=>e.type).filter(t=>/^(draw|ram)/.test(t));
            if (effects.join()!==expected.join()) throw Error(name+' missing impact: '+effects+' vs '+expected);
            drawFight();
            if (paints!==2) throw Error(name+' missing weather repaint');
          } finally {
            westWeather=paint;westImpact=impact;drawSight=sight;ramTrack=track;
            Object.assign(ctx,original);
          }
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) {
            if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
                Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error(name+' fighter outside camera');
          }
          const pad=button(1-ramSide);
          return {hp:target.hp,self:caster.hp,frame:pose(caster,match.clock)[0],label:target.label,
            ignited:pad.classList.contains('ignited'),cue:pad.getAttribute('aria-label'),
            sights,tracks,effects,hits:stats.hits-before.hits,perfect:stats.perfectDraws-before.perfectDraws,
            boost:stats.bullRushes-before.bullRushes};
        };
      },{ids,stage});
      await p.locator('.pad'+ids.indexOf(jess)+' .special').tap();
      await p.evaluate(()=>testTap());
      // Ticks after press, release tick (0 = Hank, 99 = held), remaining HP, pose, effect.
      const scenes=[
        ['wind',580,7,99,100,16,'drawWind'],['aim',580,18,99,100,17,'drawWind'],
        ['tap',580,27,1,84,18,'drawShot'],['recoil',580,56,1,84,19,'drawHit'],
        ['before',580,38,99,100,18],['early',580,38,38,84,18,'drawShot'],
        ['ready',580,39,99,100,18,'drawReady'],['gold',580,48,48,73,18,'drawGold'],
        ['last',580,64,99,100,18],['late',580,66,66,84,18,'drawShot'],
        ['releaseBefore',580,39,39,84,18,'drawShot'],['releaseOpen',580,40,40,73,18,'drawGold'],
        ['releaseClose',580,65,65,73,18,'drawGold'],
        ['after',580,65,99,100,18],['auto',580,78,99,84,18,'drawShot'],
        ['block',580,48,48,100,18,'drawGold','БЛОК'],['miss',1081,48,48,100,18,'drawGold'],
        ['brace',730,19,0,100,16,'ramWind'],['rush',730,33,0,100,17,'ramRush'],
        ['stride',730,45,0,100,18,'ramRush'],['boost',730,62,0,100,17,'ramReady'],
        ['near',210,35,0,82,19,'ramHit'],['guard',210,35,0,100,19,'ramRush','БЛОК'],
        ['short',479,62,0,82,19,'ramHit'],['threshold',480,62,0,73,19,'ramBreak'],
        ['break',730,87,0,73,19,'ramBreak','ПРОБОЙ'],['far',730,87,0,73,19,'ramBreak']
      ];
      for (const [name,gap,ticks,release,hp,frame,fx,label] of scenes) {
        const r=await p.evaluate(a=>strike(a),[name,gap,ticks,release,!!label]);
        assert.equal(r.hp,hp,name);
        assert.equal(r.self,100,name);
        assert.equal(r.frame,frame,name);
        assert.equal(r.hits,Number(hp<100),name);
        assert.equal(r.perfect,Number(release>0 && hp===73),name);
        assert.equal(r.boost,Number(!release && hp===73),name);
        const active=name==='ready'||name==='last';
        assert.equal(r.ignited,active,name);
        assert.equal(r.cue,active?'Отпусти для точного выстрела':'Дуэль',name);
        assert.equal(r.sights,release && ticks<Math.max(27,Math.min(78,release))?2:0,name);
        assert.equal(r.tracks,!release && frame!==19?2:0,name);
        if (label) assert.equal(r.label,label,name);
        if (fx) assert.ok(r.effects.includes(fx),name+' missing '+fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('West',width,height,scenes.length,'scenes OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
