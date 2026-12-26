'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const series=['bloom','prism','kitchen','toybox','nocturne','street','nile','olympus','west','dragon','orbit','depths','hunt','fleet','fox','steam','circus'].find(id=>process.env[id.toUpperCase()]==='1') || 'neon';
const previous={bloom:'prism',prism:'kitchen',kitchen:'toybox',toybox:'nocturne',nocturne:'street',street:'nile',nile:'olympus',olympus:'west',west:'dragon',dragon:'orbit',orbit:'depths',depths:'hunt',hunt:'fleet',fleet:'fox',fox:'steam',steam:'circus',circus:'neon',neon:'north'}[series];
const prime=series!=='neon';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const errors=[];
    const touch=await p.context().newCDPSession(p);
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async id=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+id+'-'+p.viewportSize().width+'.jpg',quality:94});
    };
    const old={spark:2,surf:2,mirror:1,silk:2,flight:2,kiln:2,rhythm:2,grains:2,escape:2,tow:2,cleave:2,haul:2};
    if (prime) Object.assign(old,{skid:2,circuit:2,under:2});
    if (['steam','fox','fleet','hunt','depths','orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{bigtop:2,ace:2,vault:2});
    if (['fox','fleet','hunt','depths','orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{spin:2,buffer:2,fullsteam:2});
    if (['fleet','hunt','depths','orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{trail:2,bell:2,resonance:2});
    if (['hunt','depths','orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{skip:2,breakwater:2,returnfire:2});
    if (series==='depths' || ['orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{swoop:2,talon:2,ambush:2});
    if (['orbit','dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{glimmer:2,breaker:2,bubble:2});
    if (['dragon','west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{bullseye:2,takedown:2,horizon:2});
    if (['west','olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{jade:2,lion:2,spire:2});
    if (['olympus','nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{quick:2,charge:2,stampede:2});
    if (['nile','street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{bolt:2,tremor:2,aftershock:2});
    if (['street','nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{beetle:2,bite:2,sunrise:2});
    if (['nocturne','toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{mural:2,boxing:2,followup:2});
    if (['toybox','kitchen','prism','bloom'].includes(series)) Object.assign(old,{bats:2,ruins:2,drain:2});
    if (['kitchen','prism','bloom'].includes(series)) Object.assign(old,{windup:2,punch:2,leap:2});
    if (['prism','bloom'].includes(series)) Object.assign(old,{spice:2,stir:2,heat:2});
    if (series==='bloom') Object.assign(old,{facet:2,tumble:2,gleam:2});
    const trials=series==='bloom'?[
      ['bud','mira','atlas','lotus',400,'pollens',17],
      ['horn','ruby','golem','hive',175,'antlers',24],
      ['blossom','mira','ruby','lotus',440,'manualPollens',29]
    ]:series==='prism'?[
      ['facet','ameta','golem','geode',420,'prisms',13],
      ['tumble','onyx','tai','terrace',640,'fastShells',26],
      ['gleam','ameta','atlas','geode',480,'doublePrisms',30]
    ]:series==='kitchen'?[
      ['spice','rosa','golem','bistro',490,'peppers',17],
      ['stir','bao','shen','market',270,'woks',20],
      ['heat','rosa','atlas','bistro',500,'hotPeppers',27]
    ]:series==='toybox'?[
      ['windup','nina','golem','workshop',240,'bunnies',15],
      ['punch','otto','shen','railway',600,'springs',27],
      ['leap','nina','atlas','workshop',650,'longHops',26]
    ]:series==='nocturne'?[
      ['bats','eliza','golem','castle',500,'flocks',16],
      ['ruins','grim','shen','chapel',600,'rocks',14],
      ['drain','eliza','atlas','castle',385,'drained',16]
    ]:series==='street'?[
      ['mural','zoe','golem','yard',450,'paints',19],
      ['boxing','roc','lyra','rooftop',250,'uppercuts',30],
      ['followup','zoe','roc','yard',185,'paintHits',26]
    ]:series==='nile'?[
      ['beetle','nefra','golem','delta',255,'scarabs',16],
      ['bite','sebek','tar','crypt',350,'bites',20],
      ['sunrise','nefra','shen','delta',490,'sunHits',26]
    ]:series==='olympus'?[
      ['bolt','rhea','golem','summit',850,'javelins',16],
      ['tremor','minos','tar','maze',215,'stomps',13],
      ['aftershock','minos','atlas','summit',520,'aftershocks',17]
    ]:series==='west'?[
      ['quick','jess','golem','canyon',580,'draws',16],
      ['charge','hank','tar','saloon',210,'rams',18],
      ['stampede','hank','atlas','canyon',730,'bullRushes',27]
    ]:series==='dragon'?[
      ['jade','lin','golem','bamboo',350,'wyrms',16],
      ['lion','shen','tar','palace',210,'roars',21],
      ['spire','lin','atlas','bamboo',870,'spires',27]
    ]:series==='orbit'?[
      ['bullseye','vega','golem','launch',610,'bullseyes',26],
      ['takedown','atlas','tar','lunar',210,'grapples',25],
      ['horizon','vega','atlas','launch',940,'longShots',15]
    ]:series==='depths'?[
      ['glimmer','mari','golem','reef',620,'autoPearls',24],
      ['breaker','kai','yara','abyss',275,'surges',27],
      ['bubble','mari','kai','reef',235,'manualPearls',22]
    ]:series==='hunt'?[
      ['swoop','yara','brig','canopy',320,'falcons',23],
      ['talon','tar','kess','cenote',220,'claws',21],
      ['ambush','tar','yara','canopy',525,'pounces',29]
    ]:series==='fleet'?[
      ['skip','kess','aya','flagship',710,'bounces',25],
      ['breakwater','brig','goro','haven',220,'anchors',24],
      ['returnfire','brig','kess','flagship',500,'returns',28]
    ]:series==='fox'?[
      ['trail','aya','ulf','shrine',570,'recalls',22],
      ['bell','goro','iva','falls',225,'chimes',19],
      ['resonance','goro','ruta','shrine',560,'resonances',28]
    ]:series==='steam'?[
      ['spin','ruta','bron','depot',310,'gears',15],
      ['buffer','bron','lyra','express',200,'walls',27],
      ['fullsteam','ruta','kira','express',900,'boosts',25]
    ]:series==='circus'?[
      ['bigtop','lyra','volt','ring',550,'wheels',24],
      ['ace','felix','kira','carnival',240,'trumps',23],
      ['vault','lyra','golem','ring',620,'vaults',24]
    ]:[
      ['skid','kira','ulf','neon',545,'slides',23],
      ['circuit','volt','orren','reactor',250,'mines',22],
      ['under','kira','tai','neon',640,'slips',23]
    ];
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(({storm,previous})=>localStorage.setItem('eclipse-v1',JSON.stringify({
      storm,trialRoute:previous,padStick:true,eco:true,level:0,attackBuffer:190
    })),{storm:old,previous});
    await p.reload();
    await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),previous);
    await tap('route:'+series);
    assert.equal(await p.locator('.trial:disabled').count(),2);
    for (const [width,height] of [[1280,720],[320,568],[568,320],[844,390],[390,844]]) {
      await p.setViewportSize({width,height});
      await tap('route:'+previous);
      await tap('route:'+series);
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        // Let the resize event recenter the selected route before reading its bounds.
        await new Promise(resolve=>requestAnimationFrame(resolve));
        for (const el of document.querySelectorAll('.routeStrip>button,.routeTabs [aria-pressed=true],.trial,.starCount,footer')) {
          const r=el.getBoundingClientRect();
          if (r.left<0 || r.top<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
              el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)
            throw Error('Clipped at '+innerWidth+'px '+el.innerText);
        }
      });
      await shot(series+'-path');
      for (const [i,trial] of trials.entries()) {
        await tap('trial:'+i);
        await p.waitForSelector('.battleTools');
        assert.deepEqual(await p.evaluate(()=>[match.trial.id,...match.f.map(f=>f.hero.id),
          arenas[match.arena].id,match.f[1].x-match.f[0].x]),trial.slice(0,5));
        if (trial[0]==='buffer') assert.deepEqual(await p.evaluate(()=>match.f.map(f=>f.x)),[850,1050]);
        await p.evaluate(({hp,prime})=>{
          // Freeze the clock at the cue until the tap has ended, or until
          // the first active touch for Neon's simultaneous opening volley.
          match.intro=prime ? .3:0;
          match.f[1].hp=hp;
          if (!match.trial.openingCast) match.ai=()=>({});
          if (match.trial.id==='gleam') {
            // Atlas can parry the return after the scripted opening. Replay
            // the first novice seed from neon-stars in every orientation.
            let seed=1;
            const ai=match.ai.bind(match);
            const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
            match.ai=(a,b,dt)=>ai(a,b,dt,rng);
          }
          const step=match.step.bind(match);
          let started=false;
          match.step=(dt,keys)=>{
            if (match.outro) return;
            if (prime ? match.testReady:keys[0].special) started=true;
            if (!started) return;
            const first=prime && match.intro<=0 && !match.testFirst;
            // Stop at launch so even a slow browser can send the second touch.
            const wave=match.trial.id==='aftershock';
            const heat=match.trial.id==='heat';
            const gleam=match.trial.id==='gleam';
            const blossom=match.trial.id==='blossom';
            const flower=match.f[0].pollen;
            const centered=flower && Math.abs(flower.x-match.f[1].x)<=pollenSpec.core;
            const second=(blossom ? centered : gleam ? match.f[0].prismReady : heat ? match.f[0].pepperReady : wave ? match.f[0].tempoReady : match.trial.id==='bubble' && match.f[0].pearl) && !match.testSecond;
            if (second && !keys[0].special) return;
            // A second button during the countdown cancels a queued special.
            // Wait for the actual paint before holding the normal attack.
            if (match.trial.id==='followup' && match.stats[0].paints && !inputs[0].light) return;
            step(dt,keys);
            if (first) match.testFirst=[!!keys[0].special,!!inputs[0].special,match.f[0].action];
            if (second) match.testSecond=[blossom ? match.stats[0].manualPollens===1 : gleam ? !!match.f[0].prism?.boosted : heat ? !!match.f[0].pepper?.boosted : wave ? match.f[0].tempoQueued : match.f[0].pearlQueued,match.stats[0].specials];
          };
          drawFight();
        },{hp:trial[6],prime});
        if (prime) await p.waitForSelector('.solo .special.opening');
        await p.locator('.solo .special').tap();
        if (prime) {
          await p.waitForSelector('.solo .special.opening.queued');
          assert.deepEqual(await p.evaluate(()=>[match.intro,!!inputs[0].special,
            !!taps[0].special,match.f[0].action]),[.3,false,true,'idle']);
          if (i===0) await shot(series+'-path-cue');
          await p.evaluate(()=>{match.testReady=true;});
        }
        if (trial[0]==='followup') {
          await p.waitForFunction(()=>match.stats[0].paints>0);
          assert.equal(await p.evaluate(()=>match.trial.earned(match)),false);
          const r=await p.locator('.solo .light').boundingBox();
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',
            touchPoints:[{id:1,x:r.x+r.width/2,y:r.y+r.height/2}]});
          await p.waitForFunction(()=>match.outro>0);
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
        if (trial[0]==='aftershock' || trial[0]==='heat' || trial[0]==='gleam' || trial[0]==='blossom') {
          await p.waitForSelector(trial[0]==='blossom'?'.solo .special.pollenCore':'.solo .special.repeat');
          await shot(series+'-repeat');
          await p.locator('.solo .special').tap();
          await p.waitForFunction(()=>!!match.testSecond);
          assert.deepEqual(await p.evaluate(()=>match.testSecond),[true,1]);
        }
        if (trial[0]==='bubble') {
          await p.waitForFunction(()=>!!match.f[0].pearl);
          await shot(series+'-path-pearl');
          await p.locator('.solo .special').tap();
          await p.waitForFunction(()=>!!match.testSecond);
          assert.deepEqual(await p.evaluate(()=>match.testSecond),[true,1]);
        }
        await p.waitForFunction(()=>match.outro>0 && save.storm[match.trial.id]===2);
        if (prime) assert.deepEqual(await p.evaluate(()=>match.testFirst),[true,false,'special']);
        assert.deepEqual(await p.evaluate(stat=>[match.winner,match.trial.earned(match),match.stats[0][stat],
          match.stats[0].specials,match.f[0].hp],trial[5]),trial[0]==='drain'?[0,true,8,1,83]:[0,true,1,1,100]);
        if (trial[0]==='resonance') assert.deepEqual(await p.evaluate(()=>[
          match.stats[0].absorbs,match.stats[0].chimes,match.stats[1].specials,match.stats[1].gears]),[1,1,1,0]);
        if (trial[0]==='returnfire') assert.deepEqual(await p.evaluate(()=>[
          match.stats[0].reflects,match.stats[0].anchors,match.stats[1].specials,match.stats[1].cannons]),[1,0,1,0]);
        if (trial[0]==='ambush') assert.deepEqual(await p.evaluate(()=>[
          match.stats[0].swats,match.stats[0].claws,match.stats[1].specials,match.stats[1].falcons]),[1,1,1,0]);
        if (trial[0]==='breaker') assert.deepEqual(await p.evaluate(()=>[
          match.stats[0].thrusts,match.stats[0].waves,match.stats[0].hits]),[1,1,2]);
        await shot(series+'-path-win'+i);
        await p.evaluate(()=>{delete match.step;match.outro=1/120;});
        await p.waitForSelector('.panel.result .bonus.earned');
        await tap('storm');
        if (width===1280) assert.equal(await p.locator('.trial:disabled').count(),Math.max(0,1-i));
      }
      assert.equal(await p.locator('.trial .bonus.earned').count(),3);
      console.log(series,'touch and stars OK',width,height);
    }
    await p.reload();
    await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),series);
    assert.equal(await p.locator('.trial .bonus.earned').count(),3);
    assert.deepEqual(await p.evaluate(()=>save.storm),{...old,...Object.fromEntries(trials.map(([id])=>[id,2]))});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
