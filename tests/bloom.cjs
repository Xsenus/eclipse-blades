'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/bloom.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/bloom.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const useWebKit=process.env.WEBKIT==='1';

(async()=>{
  const browser=useWebKit?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    let prefix='';
    const shot=async name=>{
      if (process.env.SHOTS && [390,844].includes(p.viewportSize().width)) await p.screenshot({path:process.env.SHOTS+'/bloom-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [mira,ruby,lotus,hive]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('mira'),heroIndex('ruby'),arenaIndex('lotus'),arenaIndex('hive')];
    });
    assert.ok([mira,ruby,lotus,hive].every(id=>id>=0),'Missing Bloom data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,lotus],[844,390,true,hive],[320,568,true,lotus],
      [568,320,false,hive],[1280,720,false,lotus],[390,844,true,hive,true],[390,844,false,lotus,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[ruby,mira]:[mira,ruby];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('find:hero');await tap('pick:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===mira?'Золотая пыльца':'Бросок рогами');
        assert.match(await p.locator('.profile p').textContent(),id===mira?/17.*22.*29/:/24/);
      }
      await p.waitForFunction(id=>document.querySelector('.profile img')?.src.endsWith('/assets/p'+id+'.webp'),ids[solo?0:1]);
      if (!solo) await shot('team');
      await tap('arena');await tap('find:stage');await tap('pick:'+stage);
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      if (!solo) await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(({ids,stage,solo})=>{
        if (match.arena!==stage || match.ids[0]!==ids[0] || (!solo && match.ids[1]!==ids[1]))
          throw Error('Selection lost');
        // Stop only automatic ticks. Real touchscreen taps go through both the
        // DOM adapter and the 120 Hz fightStep, including their release latch.
        const tick=fightStep;
        fightStep=()=>{};
        const sounds=[],sound=match.sound;
        match.sound=function(name){sounds.push(name);sound.call(this,name);};
        if (solo) match.ai=()=>({});
        const button=side=>document.querySelector('.pad'+side+' .special');
        let index,side,manualBefore;
        window.setup=([caster,gap,guard=false])=>{
          clearInput();
          match.reset(false);match.intro=match.clock=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          side=caster;manualBefore=match.stats[side].manualPollens;index=-1;sounds.length=0;
          match.f[side].energy=100;
          if (guard) keyState(1-side,'block',true);
          drawFight();
        };
        if (!solo) {
          for (const [gap,energy] of [[175,59],[175,60],[245,60],[246,60],[870,60],[871,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) {hero.hp=100;hero.energy=energy;}
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='mira'?
                gap<=870?'на пути пыльцы':'':
                gap<=245?'можно перебросить':'';
              if (button(i).classList.contains('inRange')!==!!cue ||
                  button(i).getAttribute('aria-label')!==hero.hero.special+(cue?' · '+cue:''))
                throw Error('Range cue at '+gap+' / '+energy+' for '+hero.hero.id);
            }
          }
        }
        window.advance=until=>{
          while (index<until) {tick();index++;}
          const caster=match.f[side],target=match.f[1-side],pad=button(side);
          const original={},calls={},effects=[];
          const hooks=['gardenWeather','gardenImpact','pollenRange','pollenFlight','antlerTell','antlerThrow'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='gardenWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='gardenImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(pollen|antler)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          const r=caster.pollen;
          if (calls.gardenWeather!==1 || calls.pollenFlight!==Number(!!r) ||
              calls.pollenRange!==Number(!!r) || calls.antlerThrow!==Number(!!caster.grapple) ||
              calls.antlerTell!==Number(caster.hero.id==='ruby' && caster.action==='special' && !caster.struck))
            throw Error('Missing layer '+JSON.stringify(calls));
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          if (r && (Math.max(0,r.x-pollenSpec.radius)<left-.1 ||
              Math.min(1280,r.x+pollenSpec.radius)>left+1280/zoom+.1)) throw Error('Blast outside camera');
          if (r) {
            const delta=Math.abs(target.x-r.x);
            const fill=getComputedStyle(pad).backgroundColor;
            if (delta<=pollenSpec.core && fill!=='rgb(255, 202, 53)')
              throw Error('Core cue should turn gold on the current frame, got '+fill);
            if (delta>pollenSpec.core && delta<=pollenSpec.radius && fill!=='rgb(120, 255, 235)')
              throw Error('Outer cue should turn turquoise immediately, got '+fill);
            if (pad.matches('.pollenWait')!==(delta>pollenSpec.radius) ||
                pad.matches('.pollenNear')!==(delta>pollenSpec.core && delta<=pollenSpec.radius) ||
                pad.matches('.pollenCore')!==(delta<=pollenSpec.core) || !pad.matches('.repeat'))
              throw Error('Wrong pollen hint '+delta);
          } else if (pad.matches('.repeat,.pollenWait,.pollenNear,.pollenCore')) throw Error('Stale pollen cue');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],effects,sounds:[...sounds],
            flipped:caster.side===0?caster.x>target.x:caster.x<target.x,altitude:target.y,
            center:pad.matches('.pollenCore'),manual:match.stats[side].manualPollens-manualBefore};
        };
        window.restoreTicks=()=>{fightStep=tick;};
      },{ids,stage,solo});

      // Only compare the scenery layer. Neither animated poses nor hit shake
      // may disguise a missing motion preference or an entirely static arena.
      if (!solo && (width===390 || width===844)) {
        for (const reduced of [false,true]) {
          await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
          await p.waitForFunction(flag=>reduceWharfMotion.matches===flag,reduced);
          const changed=await p.evaluate(()=>{
            const sample=t=>{
              ctx.save();ctx.setTransform(.25,0,0,.25,0,0);
              ctx.clearRect(0,0,1280,720);
              weather(arenas[match.arena].id,t,0);
              ctx.restore();
              return ctx.getImageData(0,0,320,180).data;
            };
            const a=sample(.37),b=sample(2.83);
            drawFight();
            return a.some((v,i)=>Math.abs(v-b[i])>2);
          });
          assert.equal(changed,!reduced,'Weather motion at '+width);
        }
        await p.emulateMedia({reducedMotion:'no-preference'});
      }
      const start=async(id,gap,guard=false)=>{
        const side=ids.indexOf(id);
        await p.evaluate(a=>setup(a),[side,gap,guard]);
        const pad=p.locator('.pad'+side+' .special');
        if (solo && !guard) await shot(id===mira?'ready':'antler-ready');
        await pad.tap();
      };
      const inspect=async(t,frame,hp,event)=>{
        const r=await p.evaluate(n=>advance(n),t);
        if (frame!=null) assert.equal(r.frame,frame,'Frame at +'+t);
        assert.equal(r.hp,hp,'HP at +'+t);
        if (event) {
          assert.ok(r.effects.includes(event),'Missing rendered '+event);
          assert.ok(r.sounds.includes(event),'Missing sound '+event);
        }
        return r;
      };
      if (!solo || ids[0]===mira) {
        const again=()=>p.locator('.pad'+ids.indexOf(mira)+' .special').tap();
        await start(mira,440);
        await inspect(9,16,100,'pollenWind');
        await inspect(20,17,100);
        await shot('wind');
        await inspect(30,18,100,'pollenLaunch');
        await inspect(60,19,100);
        await shot('flight');
        await inspect(78,19,100,'pollenPrime');
        assert.equal((await inspect(99,null,100)).center,false);
        assert.equal((await inspect(110,null,100)).center,true);
        await shot('gold');
        await again();
        assert.equal((await inspect(111,null,71,'pollenGold')).manual,1);
        await inspect(124,null,71);
        await shot('burst');
        await start(mira,440);
        await inspect(125,null,100);
        assert.equal((await inspect(126,null,83,'pollenBurst')).manual,0);
        await start(mira,440);
        await inspect(78,19,100);
        await again();
        await inspect(79,19,78,'pollenPop');
      }
      if (!solo || ids[0]===ruby) {
        await start(ruby,175);
        await inspect(8,16,100,'antlerWind');
        await inspect(30,17,100);
        await shot('tell');
        await inspect(45,18,100,'antlerCatch');
        const peak=await inspect(75,18,100,'antlerLift');
        assert.equal(peak.altitude,215);
        await shot('lift');
        await inspect(104,18,100);
        const slam=await inspect(105,19,76,'antlerSlam');
        assert.ok(slam.flipped);
        assert.equal(slam.altitude,0);
        await shot('slam');
        await start(ruby,246);
        await inspect(108,19,100);
        if (!solo) {
          await start(ruby,245,true);
          await inspect(105,19,76,'antlerSlam');
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Bloom',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
