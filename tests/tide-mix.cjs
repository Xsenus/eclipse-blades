// Serve the game over HTTP, then run GAME_URL=http://127.0.0.1:4173/ node tests/tide-mix.cjs
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const events=['geyserWind','geyserBurst','aegisWind','aegisCatch','aegisWave','sunburst',
      'fanWind','fanOpen','fanFinish','ridgeWind','ridgeLaunch','ridgeBreak',
      'diveLift','diveTurn','diveLand','phantomStep','phantomSplit','phantomStrike','dodge',
      'hammerWind','hammerHeat','hammerSlam','hammerBurst','thornDraw','thornLoose','thornBind',
      'tempoWind','tempoCut','tempoCue','tempoFinish','sandWind','sandCast','sandMark','sandBurst','sandCleanse',
      'harpoonWind','harpoonThrow','harpoonHook','harpoonReel','axeWind','axeArmor','axeSlam',
      'slideWind','slideRush','slideHit','slideSlip','mineWind','mineDrop','mineArmed','mineBurst',
      'wheelWind','wheelLift','wheelClear','wheelLand','trumpWind','trumpMark','trumpDrop','trumpHit',
      'gearWind','gearLaunch','gearBoost','gearBreak','pistonWind','pistonBlast','pistonHit','pistonWall',
      'recallWind','recallDash','recallHit','recallBack','chimeWind','chimeRing','chimeBoost','chimeHit',
      'cannonWind','cannonFire','cannonBounce','cannonHit',
      'anchorWind','anchorGuard','anchorReflect','anchorSlam','anchorHit',
      'falconWind','falconLaunch','falconDive','falconHit',
      'clawWind','clawGuard','clawCatch','clawStrike','clawHit',
      'pearlWind','pearlLaunch','pearlPrime','pearlPop','pearlBurst',
      'surgeWind','surgeThrust','surgeWave','surgeCrest','surgeHit',
      'railWind','railAim','railShot','railHit','railCrit',
      'grappleWind','grappleReach','grappleCatch','grappleLift','grappleSlam',
      'wyrmWind','wyrmFirst','wyrmSecond','wyrmThird','wyrmHit',
      'roarWind','roarGuard','roarCatch','roarWave','roarBoost','roarHit',
      'drawWind','drawReady','drawShot','drawGold','drawHit',
      'ramWind','ramRush','ramReady','ramHit','ramBreak',
      'javelinWind','javelinMark','javelinThrow','javelinBolt','javelinCenter','javelinEdge',
      'stompWind','stompFirst','stompReady','stompSecond','stompHit',
      'scarabWind','scarabLaunch','scarabRise','scarabHit','scarabGold',
      'jawsWind','jawsLeap','jawsSnap','jawsHit','jawsFang',
      'graffitiWind','graffitiSpray','graffitiHit','graffitiFade',
      'uppercutWind','uppercutStep','uppercutSwing','uppercutHit','uppercutSky',
      'flockWind','flockLaunch','flockHit','flockHeal',
      'vaultWind','vaultThrow','vaultHit','vaultShatter','vaultSplash',
      'bunnyWind','bunnyGo','bunnyHop','bunnyHit','bunnyGold',
      'springWind','springFire','springReady','springHit','springGold','springBack',
      'pepperWind','pepperThrow','pepperBoost','pepperBurst','pepperGold','pepperHit',
      'wokWind','wokStep','wokSwing','wokHit','wokBreak',
      'prismWind','prismThrow','prismTurn','prismBoost','prismHit','prismReturn',
      'shellWind','shellRoll','shellReady','shellSlip','shellHit','shellGold',
      'pollenWind','pollenLaunch','pollenPrime','pollenBurst','pollenPop','pollenGold','pollenHit',
      'antlerWind','antlerReach','antlerCatch','antlerLift','antlerSlam'];
    const result=await page.evaluate(async names=>{
      const rate=48000;
      const bytes=await (await fetch('assets/battle.mp3')).arrayBuffer();
      const track=await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes);
      unlocked=true;
      save.music=0; // Only the offline mix should play the battle track.

      async function render(timeline,{fx=100,mute=false,cut=false,music=false,local=false,stage}={}) {
        const duration=music?3:stage?1.6:.8;
        audio=new OfflineAudioContext(2,Math.round(rate*duration),rate);
        mixer=createMixer(audio,local);
        // Reuse identical white noise for both volume settings.
        let seed=31;
        const noise=mixer.noise.getChannelData(0);
        for (let i=0;i<noise.length;i++) {
          seed=(Math.imul(1664525,seed)+1013904223)>>>0;
          noise[i]=seed/2147483648-1;
        }
        save.fx=fx;
        save.muted=mute;
        syncMusic();
        if (music && !local) {
          const src=audio.createBufferSource();
          src.buffer=track;
          mixer.music.gain.value=.3;
          src.connect(mixer.music);
          src.start();
        }
        // Exercise the constructor's real round announcement, before app.js
        // assigns the new global match. A previous arena must never bleed in.
        if (stage) {
          const index=arenaIndex(stage);
          if (index<0) throw Error('Missing arena '+stage);
          new Match('versus',[0,1],index,1,sound);
        }
        const pending=[];
        function at(time,play) {
          if (!time) return play();
          pending.push(audio.suspend(time).then(()=>{
            play();
            return audio.resume();
          }));
        }
        for (const [tick,group] of timeline) at(tick/120,()=>group.forEach(sound));
        let stopped;
        if (cut) {
          at(.025,()=>{
            save.muted=true;
            syncMusic();
            stopped=mixer.voices.size===0;
          });
          // Scheduled droplets and echoes must not reappear after unmuting.
          at(.06,()=>{save.muted=false;syncMusic();});
        }
        const rendered=await audio.startRendering();
        await Promise.all(pending);
        let peak=0,tail=0;
        const tailStart=(cut ? .03:duration-.12)*rate;
        for (let ch=0;ch<2;ch++) {
          const samples=rendered.getChannelData(ch);
          for (let i=0;i<samples.length;i++) {
            const value=Math.abs(samples[i]);
            peak=Math.max(peak,value);
            if (i>=tailStart) tail=Math.max(tail,value);
          }
        }
        // Native file playback bypasses the graph. Allow full-scale music at max volume.
        if (music && local) peak+=.3;
        let sidePeak=0;
        if (stage) {
          const l=rendered.getChannelData(0),r=rendered.getChannelData(1);
          for (let i=0;i<l.length;i++) sidePeak=Math.max(sidePeak,Math.abs(l[i]-r[i])/2);
        }
        return {peak,tail,stopped,sidePeak};
      }

      const solo=[];
      for (const name of names) {
        const single=[[0,[name]]];
        const full=await render(single);
        const half=await render(single,{fx:50});
        const cut=await render(single,{cut:true});
        solo.push({name,full,half,cut});
      }
      const muted=await render([[0,names]],{mute:true});
      const zero=await render([[0,names]],{fx:0});
      const intros=[];
      for (const stage of ['saloon','summit','maze','delta','crypt','yard','rooftop','castle','chapel',
        'workshop','railway','bistro','market','geode','terrace','lotus','hive']) {
        const full=await render([],{stage});
        const cut=await render([],{stage,cut:true});
        const local=await render([],{stage,music:true,local:true});
        intros.push({stage,full,cut,local});
      }
      const fights=[];
      for (const [hero,reply,hold=0,variant] of [['neri',{}],['bast',{}],['bast',{heavy:true}],['rin',{}],['golem',{}],['astra',{}],['echo',{}],['magn',{}],['magn',{},36],['iva',{}],['zar',{}],['veya',{}],['veya',{light:true}],
        ['siv',{}],['ulf',{light:true}],['kira',{special:true}],['volt',{}],['lyra',{special:true}],['felix',{}],['ruta',{}],['bron',{}],['aya',{}],['goro',{special:true}],
        ['kess',{}],['brig',{}],['brig',{special:true},0,500],['brig',{special:true},0,480],
        ['yara',{}],['tar',{}],['tar',{special:true}],
        ['mari',{}],['mari',{},0,'manual'],['kai',{}],['kai',{},0,'far'],
        ['vega',{}],['vega',{},0,'far'],['atlas',{block:true}],
        ['lin',{},0,0],['lin',{},0,1],['lin',{},0,2],['shen',{}],['shen',{light:true}],
        ['jess',{}],['jess',{},38],['jess',{},39,'edge'],['jess',{},47,'gold'],['jess',{},90],
        ['hank',{}],['hank',{block:true},0,'edge'],['hank',{block:true}],
        ['rhea',{}],['rhea',{},0,'edge'],['minos',{}],['minos',{},0,'far'],['minos',{},0,'both'],
        ['nefra',{}],['nefra',{},0,'edge'],['nefra',{},0,'gold'],['nefra',{},0,'far'],
        ['sebek',{}],['sebek',{jump:true}],
        ['zoe',{}],['zoe',{jump:true}],['zoe',{},0,'follow'],['roc',{}],['roc',{jump:true}],
        ['eliza',{}],['eliza',{},0,'heal'],['eliza',{},0,'close'],
        ['grim',{}],['grim',{},0,'splash'],
        ['nina',{}],['nina',{},0,'edge'],['nina',{},0,'far'],
        ['otto',{}],['otto',{},0,'edge'],['otto',{},0,'far'],
        ['rosa',{}],['rosa',{},110],['rosa',{},0,60],['rosa',{},0,97],
        ['bao',{}],['bao',{block:true}],
        ['ameta',{}],['ameta',{jump:true}],['ameta',{},0,97],['ameta',{},0,134],
        ['onyx',{}],['onyx',{},0,'edge'],['onyx',{special:true}]]) {
        const reflectionGap=hero==='brig' && variant;
        const manual=variant==='manual',far=variant==='far';
        const timeline=new Map();
        let tick=0;
        // Kira slides under a volley, Lyra clears a ridge. Volt arms a
        // mine under a stationary opponent so the discharge and KO overlap.
        const rival={kira:'tai',lyra:'golem',ruta:'bron',bron:'lyra',goro:'ruta',kess:'aya',brig:reflectionGap?'kess':'goro',
          yara:'brig',tar:reply.special?'yara':'kess',mari:manual?'kai':'tar',kai:'yara',
          vega:far?'atlas':'golem',atlas:'mari',lin:variant===2?'atlas':'golem',shen:'tar',
          jess:'golem',hank:reply.block?'atlas':'tar',rhea:'golem',minos:far?'atlas':'tar',
          nefra:variant?'shen':'golem',sebek:'tar',zoe:variant?'roc':'golem',roc:'zoe',
          eliza:variant?'atlas':'golem',grim:'shen',nina:variant?'atlas':'golem',otto:'shen',
          rosa:'golem',bao:'atlas',ameta:'golem',onyx:reply.special?'tai':'atlas'}[hero];
        const opponent=rival?heroIndex(rival):0;
        const m=new Match('versus',[heroIndex(hero),opponent],0,1,name=>{
          if (!timeline.has(tick)) timeline.set(tick,[]);
          timeline.get(tick).push(name);
        });
        timeline.clear();
        m.intro=0;
        m.f[0].energy=60;
        if (reply.special) m.f[1].energy=60;
        // Use enough runway for the gear to accelerate and aim the piston
        // at a wall, so both follow-up cues can overlap a finishing blow.
        if (hero==='bron') m.f[0].x=850;
        const gap={siv:600,kira:640,volt:240,lyra:620,felix:240,ruta:795,bron:200,
          aya:150,goro:560,kess:710,brig:reflectionGap||195,yara:320,tar:reply.special?525:220,mari:manual?235:620,kai:far?370:275,
          vega:far?940:610,atlas:210,lin:[350,505,870][variant],shen:reply.light?180:210,
          jess:580,hank:variant==='edge'?480:reply.block?730:210,
          rhea:variant==='edge'?850:580,minos:far?520:215,
          nefra:variant==='edge'?348:far?750:variant==='gold'?490:300,sebek:350,
          zoe:variant?185:450,roc:250,
          eliza:variant==='close'?135:variant?385:500,grim:variant?600:500,
          nina:far?650:variant?385:240,otto:far?600:variant?565:300,rosa:490,bao:270,
          ameta:reply.jump||variant?420:120,onyx:reply.special?640:variant?505:260};
        if (hero==='vega' || hero==='lin') m.f[0].x=640-gap[hero]/2;
        m.f[1].x=m.f[0].x+(gap[hero]||170);
        m.f[1].hp=({rin:25,zar:30,veya:28,siv:22,ulf:25,kira:23,volt:22,lyra:24,felix:23,ruta:25,bron:27,aya:30,goro:28,kess:25,brig:reflectionGap?28:24,
          yara:23,tar:reply.special?29:21,mari:manual?22:24,kai:far?12:27,vega:far?15:26,atlas:25,
          lin:[16,21,27][variant],shen:reply.light?29:21,
          jess:variant?27:16,hank:reply.block?27:18,
          rhea:variant==='edge'?16:25,minos:far?17:variant==='both'?30:13,
          nefra:variant && !far?26:16,sebek:reply.jump?29:20,
          zoe:variant?26:19,roc:reply.jump?30:21,
          eliza:variant==='close'?3:16,grim:variant?14:25,
          nina:variant?26:15,otto:variant?27:17,rosa:variant?27:17,bao:reply.block?28:20,
          ameta:reply.jump?22:variant?30:13,onyx:reply.special||variant?26:18})[hero]||10;
        if (hero==='eliza' && variant) m.f[0].hp=75;
        const cleanse=hero==='veya' && reply.light;
        if (cleanse) m.f[0].hp=6;
        for (;tick<240 && !m.outro;tick++) {
          const press=tick<=hold || (hero==='zar' && tick===76) || (manual && tick===30) ||
            (hero==='minos' && variant && tick===60) || ((hero==='rosa' || hero==='ameta') && tick===variant);
          // Aya's return only sounds if her first hit leaves a live opponent.
          const follow=(hero==='siv' && tick>=100) || (hero==='aya' && tick>=114) ||
            (hero==='zoe' && variant==='follow' && tick>=93);
          const input=press?{special:true}:follow?{light:true}:{};
          m.step(1/120,[input,cleanse?(tick>=80?reply:{}):tick && !reply.block?{}:reply]);
        }
        if (hero==='volt' && ![...timeline.values()].some(group=>group.includes('mineArmed') && group.includes('mineBurst')))
          throw Error('Expected immediate discharge at arming');
        if (reflectionGap) {
          const bounce=[...timeline.values()].find(group=>group.includes('cannonBounce'));
          if (!bounce || bounce.includes('anchorReflect')!==(reflectionGap===480))
            throw Error('Expected simultaneous and staggered bounce/reflection mixes');
        }
        if (hero==='tar') {
          const strike=[...timeline.values()].find(group=>group.includes('clawStrike'));
          const caught=[...timeline.values()].some(group=>group.includes('clawCatch'));
          if (!strike?.includes('clawHit') || caught!==!!reply.special)
            throw Error('Expected both direct and empowered claw finishers');
        }
        if (hero==='mari') {
          const prime=[...timeline.values()].find(group=>group.includes('pearlPrime'));
          if (!prime || prime.includes('pearlPop')!==manual || (!manual && prime.includes('pearlBurst')))
            throw Error('Expected queued and delayed pearl detonations');
        }
        if (hero==='kai') {
          const wave=[...timeline.values()].find(group=>group.includes(far?'surgeWave':'surgeCrest'));
          if (!wave?.includes('surgeHit')) throw Error('Expected wave and impact in the same tick');
        }
        if (hero==='vega') {
          const shot=[...timeline.values()].find(group=>group.includes('railShot'));
          if (!shot?.includes(far?'railHit':'railCrit') || shot.includes(far?'railCrit':'railHit'))
            throw Error('Expected just one rail impact cue on the firing tick');
        }
        if (hero==='atlas') {
          const reach=[...timeline.values()].find(group=>group.includes('grappleReach'));
          const slam=[...timeline.values()].find(group=>group.includes('grappleSlam'));
          if (!reach?.includes('grappleCatch') || !slam?.includes('finish'))
            throw Error('Expected a grab through held guard and a finishing slam');
        }
        if (hero==='lin') {
          const jets=['wyrmFirst','wyrmSecond','wyrmThird'];
          const hit=[...timeline.values()].find(group=>group.includes('wyrmHit'));
          const played=[...timeline.values()].flat().filter(name=>jets.includes(name));
          if (!hit?.includes(jets[variant]) || played.join()!==jets.slice(0,variant+1).join())
            throw Error('Expected a finishing hit on each successive fire column');
        }
        if (hero==='shen') {
          const waves=[...timeline.values()].find(group=>group.includes('roarHit'));
          const caught=[...timeline.values()].some(group=>group.includes('roarCatch'));
          if (caught!==!!reply.light || !waves?.includes(caught?'roarBoost':'roarWave') ||
              waves.includes(caught?'roarWave':'roarBoost'))
            throw Error('Expected exactly one roar variant on impact');
        }
        // A tap bypasses the cue, a timed release earns the gold report,
        // and holding through the window must fire a single ordinary shot.
        if (hero==='jess' || hero==='hank') {
          const expected=hero==='jess'
            ? ['drawWind',...(hold>=39?['drawReady']:[]),variant?'drawGold':'drawShot','drawHit']
            : ['ramWind','ramRush',...(reply.block?['ramReady','ramBreak']:['ramHit'])];
          const played=[...timeline.values()].flat().filter(name=>/^(draw|ram)/.test(name));
          const last=timeline.get(tick-1);
          // Jess releases on the visible cue, so the first gold shot lands
          // one tick later. Hank can deal damage on the boost tick itself.
          const ready=hero==='jess'?'drawReady':'ramReady';
          const closestCue=timeline.get(tick-(hero==='jess'?2:1))||[];
          if (played.join()!==expected.join() || !last?.includes(expected.at(-1)) ||
              closestCue.includes(ready)!==(variant==='edge') || !last.includes('finish') ||
              (hero==='jess' && !last.includes(expected.at(-2))))
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='rhea' || hero==='minos') {
          const expected=hero==='rhea'
            ? ['javelinWind','javelinMark','javelinThrow','javelinBolt',variant==='edge'?'javelinEdge':'javelinCenter']
            : ['stompWind','stompFirst',...(far?[]:['stompHit']),...(variant?['stompReady','stompSecond','stompHit']:[])];
          const played=[...timeline.values()].flat().filter(name=>/^(javelin|stomp)/.test(name));
          const last=timeline.get(tick-1);
          if (played.join()!==expected.join() || !last?.includes(expected.at(-1)) ||
              (hero==='rhea' && !last.includes('javelinBolt')))
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='nefra' || hero==='sebek') {
          // Check short, rising and landed scarabs separately. At the first
          // gold distance, the rise, hit and KO all happen on the same tick.
          const expected=hero==='nefra'
            ? ['scarabWind','scarabLaunch',...(variant?['scarabRise']:[]),variant && !far?'scarabGold':'scarabHit']
            : ['jawsWind','jawsLeap','jawsSnap',reply.jump?'jawsFang':'jawsHit'];
          const played=[...timeline.values()].flat().filter(name=>/^(scarab|jaws)/.test(name));
          const last=timeline.get(tick-1)||[];
          if (played.join()!==expected.join() || !last.includes(expected.at(-1)) ||
              last.includes('scarabRise')!==(variant==='edge') || last.includes('jawsSnap')!==(hero==='sebek') ||
              !last.includes('crash') || !last.includes('finish'))
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='zoe' || hero==='roc') {
          // Paint can catch a jumper on landing or fade before a follow-up.
          // Both punches land on the swing tick.
          const paint=hero==='zoe',follow=variant==='follow';
          const hit=paint?'graffitiHit':reply.jump?'uppercutSky':'uppercutHit';
          const expected=paint
            ? ['graffitiWind','graffitiSpray',hit,...(follow?['graffitiFade']:[])]
            : ['uppercutWind','uppercutStep','uppercutSwing',hit];
          const played=[...timeline.values()].flat().filter(name=>/^(graffiti|uppercut)/.test(name));
          const impact=[...timeline.values()].find(group=>group.includes(hit));
          const cue=paint?'graffitiSpray':'uppercutSwing';
          const simultaneous=!paint || !reply.jump;
          if (played.join()!==expected.join() || impact?.includes(cue)!==simultaneous ||
              impact.includes('finish')===follow)
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='eliza' || hero==='grim') {
          // At point blank the wing beats are still playing during healing
          // and KO. A direct stone strike must never layer the ground burst.
          const expected=hero==='eliza'
            ? ['flockWind','flockLaunch','flockHit',...(variant?['flockHeal']:[])]
            : ['vaultWind','vaultThrow',...(variant?['vaultShatter','vaultSplash']:['vaultHit'])];
          const played=[...timeline.values()].flat().filter(name=>/^(flock|vault)/.test(name));
          const last=timeline.get(tick-1)||[];
          if (played.join()!==expected.join() || !expected.slice(2).every(name=>last.includes(name)) ||
              !last.includes('finish')) throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='nina' || hero==='otto') {
          // Near the threshold, the second hop or spring cue overlaps the KO.
          // At the first boosted glove distance the cue, impact, recoil and
          // finish all share one tick.
          const glove=hero==='otto';
          const expected=glove
            ? ['springWind','springFire',...(variant?['springReady','springGold']:['springHit']),'springBack']
            : ['bunnyWind','bunnyGo',...(variant?['bunnyHop','bunnyGold']:['bunnyHit'])];
          const played=[...timeline.values()].flat().filter(name=>/^(spring|bunny)/.test(name));
          const last=timeline.get(tick-1)||[];
          if (played.join()!==expected.join() || !last.includes('finish') || !last.includes(expected.at(-1)) ||
              (glove && (!last.includes(variant?'springGold':'springHit') ||
                last.includes('springReady')!==(variant==='edge'))))
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='rosa' || hero==='bao') {
          // Holding the first tap must not trigger ignition. Pressing on the
          // last visible cue (tick 96, processed at 97) lets the boost ring
          // over the explosion, hit and KO.
          const expected=hero==='rosa'
            ? ['pepperWind','pepperThrow',...(variant?['pepperBoost','pepperGold']:['pepperBurst']),'pepperHit']
            : ['wokWind','wokStep','wokSwing',reply.block?'wokBreak':'wokHit'];
          const played=[...timeline.values()].flat().filter(name=>/^(pepper|wok)/.test(name));
          const last=timeline.get(tick-1)||[];
          if (played.join()!==expected.join() || !expected.slice(-2).every(name=>last.includes(name)) ||
              !last.includes('finish') || (hero==='rosa' && variant && !timeline.get(variant)?.includes('pepperBoost')))
            throw Error('Unexpected '+hero+' finishing sounds: '+played.join());
        }
        if (hero==='ameta') {
          // Near contact shares the throw tick. A jump evades the first pass.
          // With hitstop the second press can overlap the turn or land at
          // the end of the input window just before the returning hit.
          const events=[...timeline.values()].flat().filter(name=>name.startsWith('prism'));
          const expected=['prismWind','prismThrow'];
          if (!reply.jump) expected.push('prismHit');
          if (variant===97) expected.push('prismBoost');
          if (variant || reply.jump) expected.push('prismTurn');
          if (variant===134) expected.push('prismBoost');
          if (variant || reply.jump) expected.push('prismReturn');
          const last=timeline.get(tick-1)||[];
          if (events.join()!==expected.join() || !last.includes(expected.at(-1)) ||
              (!reply.jump && !variant && !last.includes('prismThrow')) ||
              (variant && (!timeline.get(variant)?.includes('prismBoost') ||
                timeline.get(variant).includes('prismTurn')!==(variant===97))))
            throw Error('Unexpected prism overlap: '+events.join());
        }
        if (hero==='onyx') {
          const expected=['shellWind','shellRoll'];
          if (variant || reply.special) expected.push('shellReady');
          if (reply.special) expected.push('shellSlip');
          expected.push(variant || reply.special?'shellGold':'shellHit');
          const events=[...timeline.values()].flat().filter(name=>name.startsWith('shell'));
          const last=timeline.get(tick-1)||[];
          if (events.join()!==expected.join() || !last.includes(expected.at(-1)) ||
              last.includes('shellReady')!==(variant==='edge') || !last.includes('crash'))
            throw Error('Unexpected shell overlap: '+events.join());
        }
        const web=await render(timeline,{music:true});
        const local=await render(timeline,{music:true,local:true});
        fights.push({events:Array.from(timeline.values()).flat(),web:web.peak,local:local.peak});
      }
      // At point blank the cloud primes on launch. The next tick can
      // already add the gold burst, contact and KO over both sounds.
      // At normal range compare manual taps just before and after priming.
      for (const [hero,gap,hp,command,burst,primeAt] of [
        ['mira',115,29,31,'pollenGold',30],
        ['mira',440,22,77,'pollenPop'],
        ['mira',440,22,79,'pollenPop',78],
        ['mira',440,29,110,'pollenGold',78],
        ['mira',440,17,'hold','pollenBurst',78],
        ['mira',440,100,'block','pollenBurst',78],
        ['mira',440,100,'parry','pollenBurst',78],
        ['mira',1000,100,'miss','pollenBurst'],
        ['ruby',175,24,'block'],
        ['ruby',175,100,'parry'],
        ['ruby',175,100,'jump'],
        ['ruby',300,100,'miss']
      ]) {
        const pollen=hero==='mira',ko=hp<100;
        const timeline=new Map();
        let tick=0;
        const m=new Match('versus',[heroIndex(hero),heroIndex(pollen?'atlas':'golem')],0,1,name=>{
          if (!timeline.has(tick)) timeline.set(tick,[]);
          timeline.get(tick).push(name);
        });
        timeline.clear();
        m.intro=0;
        m.f[0].energy=60;
        m.f[0].x=640-gap/2;
        m.f[1].x=640+gap/2;
        m.f[1].hp=hp;
        for (;tick<190 && !m.outro;tick++) {
          const special=!tick || command==='hold' || tick===command;
          const block=command==='block' || (command==='parry' && tick>=(pollen?115:35));
          m.step(1/120,[{special},{block,jump:command==='jump' && tick===20}]);
        }
        const events=[...timeline.values()].flat();
        const played=events.filter(name=>/^(pollen|antler)/.test(name));
        const expected=pollen
          ? ['pollenWind','pollenLaunch',...(primeAt?['pollenPrime']:[]),burst,...(ko?['pollenHit']:[])]
          : ['antlerWind','antlerReach',...(ko?['antlerCatch','antlerLift','antlerSlam']:[])];
        const finish=timeline.get(tick-1)||[];
        if (played.join()!==expected.join() || m.f[1].hp!==(ko?0:100) ||
            (ko && ![expected.at(-1),'crash','finish'].every(name=>finish.includes(name))) ||
            (primeAt && !timeline.get(primeAt)?.includes('pollenPrime')) ||
            (pollen && ko && !finish.includes(burst)) ||
            (Number.isInteger(command) && !timeline.get(command)?.includes(burst)) ||
            (!pollen && (!events.includes('warning') || !events.includes('guardCue'))) ||
            (!pollen && ko && !timeline.get(45)?.includes('antlerCatch')) ||
            (!ko && command!=='miss' && !events.includes(command)))
          throw Error('Unexpected '+hero+' '+command+' sounds: '+events.join());
        const web=await render(timeline,{music:true});
        const local=await render(timeline,{music:true,local:true});
        if (ko) fights.push({events,web:web.peak,local:local.peak});
        else if (!(web.peak>0 && web.peak<1 && local.peak>.3 && local.peak<1))
          throw Error('Unexpected '+hero+' '+command+' mix');
      }
      // On a miss, keep the motion cues but omit the extra impact sound.
      // Holding the initial prism cast never arms a second hit.
      for (const [hero,gap,expected] of [
        ['rosa',675,['pepperWind','pepperThrow','pepperBurst']],
        ['bao',360,['wokWind','wokStep','wokSwing']],
        ['ameta',420,['prismWind','prismThrow','prismHit','prismTurn']],
        ['onyx',900,['shellWind','shellRoll','shellReady']]
      ]) {
        const cues=[];
        const m=new Match('versus',[heroIndex(hero),0],0,1,name=>{
          if (/^(pepper|wok|prism|shell)/.test(name)) cues.push(name);
        });
        m.intro=0;
        m.f[0].energy=60;
        m.f[0].x=640-gap/2;
        m.f[1].x=640+gap/2;
        for (let tick=0;tick<205;tick++) m.step(1/120,[{special:tick===0 || hero==='ameta'},{}]);
        if (cues.join()!==expected.join()) throw Error('Unexpected '+hero+' cues: '+cues.join());
      }
      // Both gloves chime, collide and recoil on one tick. A held block also
      // triggers recoil, while a parry breaks the spring and silences it.
      for (const outcome of ['clash','parry','block']) {
        const clash=outcome==='clash';
        let tick=0;
        const timeline=new Map(),otto=heroIndex('otto');
        const m=new Match('versus',[otto,otto],0,1,name=>{
          if (!timeline.has(tick)) timeline.set(tick,[]);
          timeline.get(tick).push(name);
        });
        timeline.clear();
        m.intro=0;
        m.f[0].energy=m.f[1].energy=60;
        const half=clash?560:300;
        m.f[0].x=640-half;
        m.f[1].x=640+half;
        for (;tick<140;tick++) {
          const reply=clash?{special:tick===0}:{block:outcome==='block' || tick>=68};
          m.step(1/120,[{special:tick===0},reply]);
        }
        const groups=[...timeline.values()];
        const contact=groups.find(group=>group.includes(outcome));
        const count=(names,name)=>names.filter(n=>n===name).length;
        const recoil=clash?2:outcome==='block'?1:0;
        if (!contact || count(contact,'springBack')!==recoil || count(groups.flat(),'springBack')!==recoil ||
            (clash && count(contact,'springReady')!==2))
          throw Error('Unexpected glove '+outcome+': '+groups.flat().join());
        for (const local of [true,false]) {
          const mix=await render(timeline,{music:true,local});
          if (!(mix.peak>0 && mix.peak<1)) throw Error('Glove '+outcome+' mix: '+mix.peak);
        }
      }
      const dodge=await render([[0,['swing']],[9,['phantomStrike','dodge']]],{music:true});
      return {solo,muted,zero,intros,fights,dodge};
    },events);
    for (const {name,full,half,cut} of result.solo) {
      console.log(name,'peak',full.peak.toFixed(4),'tail',full.tail,'after mute',cut.tail);
      assert.ok(full.peak>.02 && full.peak<.7,name);
      assert.ok(Math.abs(half.peak/full.peak-.5)<.002,name);
      assert.equal(full.tail,0,name);
      assert.ok(cut.stopped && cut.peak>0,name);
      assert.equal(cut.tail,0,name);
    }
    for (const {stage,full,cut,local} of result.intros) {
      console.log(stage,'intro peak',full.peak.toFixed(4),'side',full.sidePeak.toFixed(4),'local bound',local.peak.toFixed(4));
      // The original round signal is mono. The arena accents add quiet stereo detail.
      if (stage==='saloon') assert.equal(full.sidePeak,0);
      else assert.ok(full.sidePeak>.001 && full.sidePeak<.1,stage);
      assert.ok(full.peak>0 && full.peak<1 && local.peak<1,stage);
      assert.equal(full.tail,0,stage);
      assert.ok(cut.stopped && cut.peak>0 && !cut.tail,stage);
    }
    assert.equal(result.muted.peak,0);
    assert.equal(result.zero.peak,0);
    assert.ok(result.dodge.peak>0 && result.dodge.peak<1);
    const played=result.fights.flatMap(f=>f.events);
    for (const name of events) if (name!=='dodge') assert.ok(played.includes(name),name);
    for (const {events,web,local} of result.fights) {
      console.log(events.join(' + '),'web peak',web.toFixed(4),'local bound',local.toFixed(4));
      assert.equal(events.at(-1),'finish');
      assert.ok(web>0 && web<1);
      assert.ok(local>.3 && local<1);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
