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
    const [zar,veya,sungate,clocktower]=await p.evaluate(()=>[heroIndex('zar'),heroIndex('veya'),arenaIndex('sungate'),arenaIndex('clocktower')]);
    for (const [width,height] of [[390,844],[1280,720],[320,568],[568,320],[844,390]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+zar);await tap('player:1');await tap('hero:'+veya);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p18.webp'));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('sands-team');
      await tap('arena');
      await tap('stage:'+([390,568,1280].includes(width)?sungate:clocktower));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('sands-arena');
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
          for(let i=0;i<ticks;i++) step(1/120,hold && i===68?keys:[{},{}]);
          drawFight();
          return {
            hp:match.f.map(p=>p.hp), effects:match.effects.map(e=>e.type),
            ready:!!document.querySelector('.pad0 .special.repeat'),
            queued:!!document.querySelector('.pad0 .special.confirmed'),
            marked:match.f[0].sandTime>0
          };
        };
      });
      for(const args of [
        [0,21,250,'lift'],[0,41,250,'cut'],[0,75,250,'beat'],[0,100,250,'queued',true],
        [0,130,250,'finish',true],[0,130,400,'reach',true],
        [1,28,400,'cast'],[1,58,400,'mark'],[1,189,400,'clock'],[1,225,400,'burst']
      ]) {
        const result=await p.evaluate(a=>strike(a),args);
        const name=args[3];
        const damage={lift:0,cut:12,beat:12,queued:12,finish:30,reach:18,cast:0,mark:12,clock:12,burst:28}[name];
        assert.deepEqual(result.hp,args[0]?[100-damage,100]:[100,100-damage],name);
        assert.equal(result.ready,name==='beat',name);
        assert.equal(result.queued,name==='queued',name);
        assert.equal(result.marked,name==='mark' || name==='clock',name);
        const fx={lift:'tempoWind',cut:'tempoCut',finish:'tempoFinish',reach:'tempoFinish',
          cast:'sandWind',mark:'sandMark',burst:'sandBurst'}[name];
        if (fx) assert.ok(result.effects.includes(fx),fx);
        await shot('sands-'+name);
      }
      await tap('pause');await tap('home');
      console.log('Sands',width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
