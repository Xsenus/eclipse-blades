'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const results=await p.evaluate(()=>{
      mode='storm';
      return neonLevels.map(trial=>{
        const wins=[];
        for (let seed=1;seed<=20;seed++) {
          // Reset only the AI's random stream. Keep the normal novice decisions.
          let choice=seed;
          const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
          match=new Match('storm',[heroIndex(trial.player),heroIndex(trial.enemy)],
            arenaIndex(trial.stage),0,()=>{},null,trial);
          const ai=match.ai.bind(match);
          match.ai=(a,b,dt)=>ai(a,b,dt,rng);
          clearInput();
          for (let i=0;i<300 && match.intro>0;i++) fightStep();
          const [player,enemy]=match.f;
          const scenario=trial.id+' seed '+seed;
          if (match.intro>0 || !match.f.every(f=>f.hp===100 && f.energy===60))
            throw Error('Expected full health and 60 energy at the start of '+scenario);
          if (enemy.x-player.x!==trial.startGap) throw Error('Wrong starting range for '+scenario);

          // Tap special for eight ticks, release, then hold light through the round.
          for (let i=0;i<12000 && !match.outro;i++) {
            if (i===0) keyState(0,'special',true);
            if (i===8) keyState(0,'special',false);
            if (i===9) keyState(0,'light',true);
            fightStep();
          }
          if (!match.outro) throw Error('Unfinished round '+scenario);
          if (match.winner===0 && trial.earned(match)) {
            wins.push({seed,hp:player.hp,seconds:Math.round((stormRules.time-match.time)*10)/10,
              report:trial.report(match)});
          }
        }
        return {id:trial.id,starWins:wins.length,first:wins[0]};
      });
    });
    assert.deepEqual(results.map(r=>r.id),['skid','circuit','under']);
    for (const {id,starWins,first} of results) {
      assert.ok(starWins>0,id+' needs a win with its bonus star on at least one of seeds 1–20');
      assert.ok(first.hp>0 && first.hp<=100,id+' winner must still have health');
      console.log(id,starWins+'/20 wins with a star',first);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
