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
    const [rin,golem,festival,jade]=await p.evaluate(()=>[heroIndex('rin'),heroIndex('golem'),arenaIndex('festival'),arenaIndex('jade')]);
    for (const [width,height] of [[390,844],[1280,720],[320,568],[568,320],[844,390]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+rin);await tap('player:1');await tap('hero:'+golem);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p12.webp'));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('team');
      await tap('arena');
      await tap('stage:'+([390,568,1280].includes(width)?festival:jade));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('arena');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        window.strike=([side,ticks,dist])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-dist/2;match.f[1].x=640+dist/2;
          match.f[side].energy=100;
          const keys=side?[{},{special:true}]:[{special:true},{}];
          step(1/120,keys);
          for(let i=0;i<ticks;i++) step(1/120,[{},{}]);
          drawFight();
          return [match.f[0].hp,match.f[1].hp,!!match.f[1].ridge,match.effects.map(e=>e.type)];
        };
      });
      for(const args of [[0,23,400,'dash'],[0,43,400,'open'],[0,91,400,'finish'],[1,49,600,'charge'],[1,100,600,'ridge'],[1,143,600,'break']]){
        const [hp0,hp1,ridge,effects]=await p.evaluate(a=>strike(a),args);
        const name=args[3];
        assert.equal(hp0,name==='break'?76:100);
        assert.equal(hp1,name==='open'?90:name==='finish'?74:100);
        assert.equal(ridge,name==='ridge');
        const fx={open:'fanOpen',finish:'fanFinish',break:'ridgeBreak'}[name];
        if (fx) assert.ok(effects.includes(fx),fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Masks',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
