'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const series=['convoy','signal','bloom','prism','kitchen','toybox','nocturne','street','nile','olympus','west','dragon','orbit','depths','hunt','fleet','fox','steam','circus'].find(id=>process.env[id.toUpperCase()]==='1') || 'neon';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const results=await p.evaluate(series=>{
      mode='storm';
      const prime=series!=='neon';
      return trialRoutes.find(r=>r.id===series).stages.map(trial=>{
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
          const scenario=trial.id+' seed '+seed;
          if (prime) {
            for (let i=0;i<300 && match.intro>.3+1e-9;i++) fightStep();
            if (!canPrimeSpecial() || Math.abs(match.intro-.3)>1e-9)
              throw Error('Missing opening cue for '+scenario);
            keyState(0,'special',true);
            for (let i=0;i<8;i++) fightStep();
            keyState(0,'special',false);
            if (!taps[0].special || inputs[0].special || match.intro<=0)
              throw Error('Tap was not queued on release for '+scenario);
          }
          for (let i=0;i<300 && match.intro>0;i++) fightStep();
          const [player,enemy]=match.f;
          if (match.intro>0 || player.hp!==(trial.startHP??100) || enemy.hp!==100 || !match.f.every(f=>f.energy===60))
            throw Error('Expected initial health and 60 energy at the start of '+scenario);
          if (enemy.x-player.x!==trial.startGap) throw Error('Wrong starting range for '+scenario);
          if (trial.id==='buffer' && (player.x!==850 || enemy.x!==1050))
            throw Error('Expected the fighters by the right wall for '+scenario);

          // Neon taps on frame one. Other routes already released during the cue.
          for (let i=0;i<12000 && !match.outro;i++) {
            if (!prime && i===0) keyState(0,'special',true);
            if (!prime && i===8) keyState(0,'special',false);
            if (i===9) keyState(0,'light',true);
            if ((trial.id==='heat' || trial.id==='aftershock') && (i===60 || i===68)) keyState(0,'special',i===60);
            if (trial.id==='channel' && (i===54 || i===62)) keyState(0,'special',i===54);
            if (trial.id==='dawn' && (i===72 || i===80)) keyState(0,'special',i===72);
            if (trial.id==='blossom' && (i===110 || i===118)) keyState(0,'special',i===110);
            if (trial.id==='gleam' && (i===96 || i===104)) keyState(0,'special',i===96);
            if (trial.id==='bubble' && (i===30 || i===38)) keyState(0,'special',i===30);
            fightStep();
            if (prime && i===0 && (player.action!=='special' || inputs[0].special || taps[0].special))
              throw Error('First tick did not consume the queued tap for '+scenario);
          }
          if (!match.outro) throw Error('Unfinished round '+scenario);
          if (match.winner===0 && trial.earned(match)) {
            if (trial.id==='resonance' && (!match.stats[0].absorbs || !match.stats[0].resonances))
              throw Error('Expected absorption and a boosted hit in '+scenario);
            if (trial.id==='returnfire' && (!match.stats[0].reflects || !match.stats[0].returns))
              throw Error('Expected a reflection and a returned hit in '+scenario);
            if (trial.id==='ambush' && (!match.stats[0].swats || !match.stats[0].pounces))
              throw Error('Expected an interception and a powered claw hit in '+scenario);
            if (trial.id==='breaker' && (!match.stats[0].thrusts || !match.stats[0].waves))
              throw Error('Expected a thrust and a powered wave in '+scenario);
            wins.push({seed,hp:player.hp,seconds:Math.round((stormRules.time-match.time)*10)/10,
              report:trial.report(match)});
          }
        }
        return {id:trial.id,starWins:wins.length,first:wins[0]};
      });
    },series);
    const ids={convoy:['flare','broadside','channel'],signal:['fog','wick','dawn'],bloom:['bud','horn','blossom'],prism:['facet','tumble','gleam'],kitchen:['spice','stir','heat'],toybox:['windup','punch','leap'],nocturne:['bats','ruins','drain'],street:['mural','boxing','followup'],nile:['beetle','bite','sunrise'],olympus:['bolt','tremor','aftershock'],west:['quick','charge','stampede'],dragon:['jade','lion','spire'],orbit:['bullseye','takedown','horizon'],depths:['glimmer','breaker','bubble'],hunt:['swoop','talon','ambush'],fleet:['skip','breakwater','returnfire'],
      fox:['trail','bell','resonance'],steam:['spin','buffer','fullsteam'],
      circus:['bigtop','ace','vault'],neon:['skid','circuit','under']};
    assert.deepEqual(results.map(r=>r.id),ids[series]);
    for (const {id,starWins,first} of results) {
      const minimum=['steam','fox','fleet','hunt','depths','orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom','signal','convoy'].includes(series)?3:1;
      assert.ok(starWins>=minimum,id+' needs at least '+minimum+' wins with a star on seeds 1–20');
      assert.ok(first.hp>0 && first.hp<=100,id+' winner must still have health');
      console.log(id,starWins+'/20 wins with a star',first);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
