// Deliberately skip an entire dash between frames. The visual cue must not
// change distance, cooldown, invulnerability or the simulation clock.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const page=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.evaluate(async()=>{
      mode='training';ids=['jess','hank'].map(heroIndex);arena=arenaIndex('canyon');
      await launch();
    });
    for(const reduced of [false,true]) {
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
      for (const dir of [-1,1]) {
        const play=regular=>page.evaluate(({dir,regular})=>{
          match.reset(false);clearInput();
          match.intro=0;match.clock=0;match.shake=0;save.eco=false;
          const player=match.f[0];
          player.x=500;match.f[1].x=1100;
          last=null;acc=0;animate(0);
          taps[0]={dash:true,dashDirection:dir};
          if (regular) for (let t=1;t<21;t++) animate(t*1000/60);
          animate(350);
          const trace=unseenDashes.get(player);
          const sample={x:player.x,clock:match.clock,action:player.action,
            cooldown:player.cooldown,guard:player.invincible,visible:trace?.shown!=null};
          animate(510);
          if (unseenDashes.has(player)) throw Error('Stale dash path');
          return sample;
        },{dir,regular});
        const smooth=await play(true),late=await play(false);
        assert.equal(smooth.visible,false);
        assert.ok(Math.abs(late.clock-.35)<1e-9);
        assert.ok((late.x-500)*dir>180);
        assert.deepEqual(late,{...smooth,visible:!reduced});
        console.log('350 ms frame, direction',dir,'reduce',reduced,'trace',late.visible,'distance',late.x-500);
      }
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
