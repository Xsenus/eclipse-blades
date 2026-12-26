'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/prism.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/prism.cjs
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
      if (process.env.SHOTS && [390,844].includes(p.viewportSize().width)) await p.screenshot({path:process.env.SHOTS+'/prism-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [ameta,onyx,geode,terrace]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('ameta'),heroIndex('onyx'),arenaIndex('geode'),arenaIndex('terrace')];
    });
    assert.ok([ameta,onyx,geode,terrace].every(id=>id>=0),'Missing Prism data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,geode],[844,390,true,terrace],[320,568,true,geode],
      [568,320,false,terrace],[1280,720,false,geode],[390,844,true,terrace,true],[390,844,false,geode,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[onyx,ameta]:[ameta,onyx];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('find:hero');await tap('pick:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===ameta?'Призма':'Нефритовый каток');
        assert.match(await p.locator('.profile p').textContent(),id===ameta?/13.*22.*17/:/18.*26/);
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
        let index,side;
        window.setup=([caster,gap,guard=false])=>{
          clearInput();
          match.reset(false);match.intro=match.clock=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          side=caster;index=-1;sounds.length=0;
          match.f[side].energy=100;
          if (guard) keyState(1-side,'block',true);
          drawFight();
        };
        if (!solo) {
          for (const [gap,energy] of [[500,59],[504,60],[505,60],[725,60],[726,60],[865,60],[866,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) {hero.hp=100;hero.energy=energy;}
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='ameta'?
                gap<=725?'на пути призмы':'':
                gap>865?'':gap>=505?'с разгоном':'в зоне удара';
              if (button(i).classList.contains('direct')!==(cue==='с разгоном') ||
                  button(i).classList.contains('inRange')!==!!cue ||
                  button(i).getAttribute('aria-label')!==hero.hero.special+(cue?' · '+cue:''))
                throw Error('Range cue at '+gap+' / '+energy+' for '+hero.hero.id);
            }
          }
        }
        window.advance=until=>{
          while (index<until) {tick();index++;}
          const caster=match.f[side],target=match.f[1-side],pad=button(side);
          const original={},calls={},effects=[];
          const hooks=['crystalWeather','crystalImpact','prismTell','prismFlight','rollingShell','shellTell'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='crystalWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='crystalImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(prism|shell)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.crystalWeather!==1 || calls.prismFlight!==Number(!!caster.prism) ||
              calls.rollingShell!==Number(!!caster.shell && pose(caster,match.clock)[0]===18) ||
              calls.shellTell!==Number(!!caster.shell && !caster.struck) ||
              calls.prismTell!==Number(!!caster.prism || (caster.hero.id==='ameta' && caster.action==='special' && !caster.struck)))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && pad.matches('.inRange,.healing,.direct'))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.prism;
          if (r && (Math.max(0,r.turn-65)<left-.1 ||
              Math.min(1280,r.turn+65)>left+1280/zoom+.1)) throw Error('Marker outside camera');
          if (caster.hero.id==='ameta') {
            const cue=caster.prismReady?' · нажми ещё раз':r?.boosted?' · усилена':'';
            if (pad.matches('.repeat')!==caster.prismReady || pad.matches('.confirmed')!==!!r?.boosted ||
                (cue && pad.getAttribute('aria-label')!==caster.hero.special+cue)) throw Error('Tap cue mismatch');
          }
          if (r && (r.x<left-.1 || r.x>left+1280/zoom+.1)) throw Error('Projectile outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],
            flight:!!r,ready:caster.prismReady,boosted:r?.boosted,effects,sounds:[...sounds]};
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
        if (solo && !guard) await shot(id===ameta?'ready':'shell-ready');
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
      if (!solo || ids[0]===ameta) {
        const again=()=>p.locator('.pad'+ids.indexOf(ameta)+' .special').tap();
        await start(ameta,420);
        await inspect(9,16,100,'prismWind');
        await inspect(20,17,100);
        await shot('wind');
        await inspect(30,18,100,'prismThrow');
        await inspect(60,18,87,'prismHit');
        assert.ok((await inspect(96,19,87)).ready);
        await shot('repeat');
        await again();
        const turn=await inspect(97,19,87,'prismBoost');
        assert.ok(turn.boosted && turn.effects.includes('prismTurn') && turn.sounds.includes('prismTurn'));
        await inspect(107,19,87);
        await shot('gold');
        await inspect(149,19,87);
        await shot('return');
        await inspect(159,null,70,'prismReturn');
        await shot('double');
        assert.ok(!(await inspect(215,null,70)).flight);
        if (!solo) {
          // The first hit freezes seven ticks. Tick 133 is the last visible ×2.
          await start(ameta,420);
          assert.ok((await inspect(133,19,87)).ready);
          await again();
          assert.ok((await inspect(134,19,87,'prismBoost')).boosted);
          await inspect(159,null,70,'prismReturn');
          await start(ameta,420);
          assert.equal((await inspect(134,19,87)).ready,false);
          await again();
          assert.ok(!(await inspect(159,null,87)).boosted);
          await start(ameta,420,true);
          assert.equal((await inspect(60,18,100)).label,'БЛОК');
        }
      }
      if (!solo || ids[0]===onyx) {
        await start(onyx,640);
        await inspect(6,16,100,'shellWind');
        await inspect(17,17,100);
        await inspect(24,18,100,'shellRoll');
        await inspect(49,18,100);
        await shot('roll');
        await inspect(60,18,100,'shellReady');
        await shot('fast');
        await inspect(74,18,74,'shellGold');
        await shot('hit');
        await inspect(105,19,74);
        if (!solo) {
          await start(onyx,260,true);
          assert.equal((await inspect(36,18,100)).label,'БЛОК');
          await start(onyx,260);
          await inspect(36,18,82,'shellHit');
          await start(onyx,505);
          const edge=await inspect(60,18,74,'shellGold');
          assert.ok(edge.sounds.includes('shellReady') && edge.effects.includes('shellReady'));
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Prism',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
