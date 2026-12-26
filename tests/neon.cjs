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
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/neon-'+id+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [kira,volt,neon,reactor]=await p.evaluate(()=>[heroIndex('kira'),heroIndex('volt'),arenaIndex('neon'),arenaIndex('reactor')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');await tap('hero:'+kira);await tap('player:1');await tap('hero:'+volt);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p22.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');await tap('stage:'+([390,568].includes(width)?neon:reactor));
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
          const trap=caster.mine;
          if (trap && portraitFight.matches) {
            const lens=fightLens(match,true);
            if (trap.x-mineSpec.radius<lens.left-.1 || trap.x+mineSpec.radius>lens.left+1280/lens.zoom+.1)
              throw Error('Mine out of view');
          }
          return {hp:match.f[1-side].hp,frame:pose(caster,match.clock)[0],
            armed:trap?.armed,sliding:isSliding(caster),fx:match.effects.map(e=>e.type)};
        };
      });
      for (const [side,ticks,gap,name,hp,frame,fx] of [
        [0,18,545,'ready',100,16,'slideWind'],[0,35,545,'glide',100,17,'slideRush'],
        [0,58,545,'skate',100,18,'slideRush'],[0,72,545,'slash',77,18,'slideHit'],
        [0,98,545,'rise',77,19,'slideHit'],[1,8,250,'prime',100,16,'mineWind'],
        [1,18,250,'wind',100,17],[1,33,250,'release',100,18],
        [1,56,250,'drop',100,19,'mineDrop'],[1,106,520,'trap',100,0,'mineArmed'],
        [1,121,250,'burst',78,0,'mineBurst']
      ]) {
        const result=await p.evaluate(a=>strike(a),[side,ticks,gap]);
        assert.equal(result.hp,hp,name);
        assert.equal(result.frame,frame,name);
        assert.equal(result.sliding,['glide','skate','slash'].includes(name),name);
        assert.equal(result.armed,name==='trap'?true:name==='drop'?false:undefined,name);
        if(fx) assert.ok(result.fx.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Neon',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
