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
    const [magn,iva,caldera,grove]=await p.evaluate(()=>[heroIndex('magn'),heroIndex('iva'),arenaIndex('caldera'),arenaIndex('grove')]);
    for (const [width,height] of [[390,844],[1280,720],[320,568],[568,320],[844,390]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+magn);await tap('player:1');await tap('hero:'+iva);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p16.webp'));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('ember-team');
      await tap('arena');
      await tap('stage:'+([390,568,1280].includes(width)?caldera:grove));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('ember-arena');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,dist,name,hold])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-dist/2;match.f[1].x=640+dist/2;
          match.f[side].energy=100;
          const keys=side?[{},{special:true}]:[{special:true},{}];
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,i<hold?keys:[{},{}]);
          drawFight();
          return {
            hp:match.f.map(p=>p.hp), effects:match.effects.map(e=>e.type),
            charging:document.querySelector('.pad0 .special').style.getPropertyValue('--heat'),
            ignited:!!document.querySelector('.pad0 .special.ignited'),
            rooted:!!document.querySelector('.pad0.bound'),flying:!!match.f[1].thorn
          };
        };
      });
      for(const args of [
        [0,22,225,'wind',36],[0,60,300,'fire',36],[0,89,300,'burst',36],[0,54,225,'slam',0],
        [1,28,600,'aim',0],[1,60,600,'arrow',0],[1,114,600,'bind',0],[1,240,600,'free',0]
      ]) {
        const result=await p.evaluate(a=>strike(a),args);
        const name=args[3];
        assert.deepEqual(result.hp,[['bind','free'].includes(name)?85:100,name==='burst'?68:name==='slam'?80:100],name);
        assert.equal(result.ignited,name==='fire',name);
        assert.equal(result.rooted,name==='bind',name);
        assert.equal(result.flying,name==='arrow',name);
        assert.equal(!!result.charging,['wind','fire'].includes(name),name);
        const fx={wind:'hammerWind',fire:'hammerHeat',burst:'hammerBurst',slam:'hammerSlam',
          aim:'thornDraw',arrow:'thornLoose',bind:'thornBind'}[name];
        if (fx) assert.ok(result.effects.includes(fx),fx);
        await shot('ember-'+name);
      }
      if (width===390) {
        // A bind stops only specials that move the fighter.
        const blocked=await p.evaluate(()=>{
          const button=document.querySelector('.pad0 .special');
          const crossed=()=>getComputedStyle(button,'::after').content!=='none';
          return ['reina','vespa','astra','bast','magn'].map(id=>{
            const p=match.f[0];
            p.hero=heroes[heroIndex(id)];
            p.rootTime=1;
            updatePadCues(combatPads[0],0);
            const active=crossed();
            p.rootTime=0;
            updatePadCues(combatPads[0],0);
            return [active,crossed()];
          });
        });
        assert.deepEqual(blocked,[[true,false],[true,false],[true,false],[false,false],[false,false]]);
      }
      await tap('pause');await tap('home');
      console.log('Ember',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
