'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/kitchen.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/kitchen.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const useWebKit=process.env.WEBKIT==='1';

(async()=>{
  const browser=useWebKit?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    let prefix='';
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/kitchen-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [rosa,bao,bistro,market]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('rosa'),heroIndex('bao'),arenaIndex('bistro'),arenaIndex('market')];
    });
    assert.ok([rosa,bao,bistro,market].every(id=>id>=0),'Missing Kitchen data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,bistro],[844,390,true,market],[320,568,true,bistro],
      [568,320,false,market],[1280,720,false,bistro],[390,844,true,market,true],[390,844,false,bistro,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[bao,rosa]:[rosa,bao];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===rosa?'Огненный перец':'Удар воком');
        assert.match(await p.locator('.profile p').textContent(),id===rosa?/17.*27/:/20.*28/);
      }
      await p.waitForFunction(id=>document.querySelector('.profile img')?.src.endsWith('/assets/p'+id+'.webp'),ids[solo?0:1]);
      if (!solo) await shot('team');
      await tap('arena');await tap('stage:'+stage);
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
          for (const [gap,energy] of [[500,59],[300,59],[340,60],[341,60],[344,60],[345,60],[635,60],[636,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) {hero.hp=100;hero.energy=energy;}
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='rosa'?
                gap>=345 && gap<=635?'в зоне взрыва':'':
                gap<=340?'в зоне удара':'';
              if (button(i).classList.contains('direct') ||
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
          const hooks=['kitchenWeather','kitchenImpact','kitchenTell','pepperFlight','chefWok'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='kitchenWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='kitchenImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(pepper|wok)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.kitchenWeather!==1 || calls.pepperFlight!==Number(!!caster.pepper) ||
              (!solo && calls.chefWok!==1) ||
              calls.kitchenTell!==Number(!!caster.pepper || (caster.action==='special' && !caster.struck)))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && pad.matches('.inRange,.healing,.direct'))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.pepper;
          if (r && (Math.max(0,r.end-pepperSpec.radius)<left-.1 ||
              Math.min(1280,r.end+pepperSpec.radius)>left+1280/zoom+.1)) throw Error('Marker outside camera');
          if (caster.hero.id==='rosa') {
            const cue=caster.pepperReady?' · нажми ещё раз':r?.boosted?' · усилен':'';
            if (pad.matches('.repeat')!==caster.pepperReady || pad.matches('.confirmed')!==!!r?.boosted ||
                (cue && pad.getAttribute('aria-label')!==caster.hero.special+cue)) throw Error('Tap cue mismatch');
          }
          if (r && (r.x<left-.1 || r.x>left+1280/zoom+.1)) throw Error('Projectile outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],
            flight:!!r,ready:caster.pepperReady,boosted:r?.boosted,effects,sounds:[...sounds]};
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
        if (solo && !guard) await shot(id===rosa?'ready':'wok-ready');
        await pad.tap();
      };
      const inspect=async(t,frame,hp,event)=>{
        const r=await p.evaluate(n=>advance(n),t);
        assert.equal(r.frame,frame,'Frame at +'+t);
        assert.equal(r.hp,hp,'HP at +'+t);
        if (event) {
          assert.ok(r.effects.includes(event),'Missing rendered '+event);
          assert.ok(r.sounds.includes(event),'Missing sound '+event);
        }
        return r;
      };
      if (!solo || ids[0]===rosa) {
        const again=()=>p.locator('.pad'+ids.indexOf(rosa)+' .special').tap();
        await start(rosa,500);
        await inspect(10,16,100,'pepperWind');
        await inspect(31,17,100);
        await shot('wind');
        assert.ok((await inspect(36,18,100,'pepperThrow')).ready);
        assert.ok((await inspect(59,18,100)).ready);
        await shot('repeat');
        await again();
        assert.ok((await inspect(60,18,100,'pepperBoost')).boosted);
        await inspect(76,18,100);
        await shot('pepper');
        assert.ok((await inspect(97,19,100)).boosted);
        const hit=await inspect(108,19,73,'pepperGold');
        assert.ok(!hit.flight && hit.effects.includes('pepperHit') && hit.sounds.includes('pepperHit'));
        await inspect(125,19,73);
        await shot('blast');
        if (!solo) {
          // The last visible prompt accepts one more tap. One tick later it is gone.
          await start(rosa,490);
          assert.ok((await inspect(96,19,100)).ready);
          await again();
          assert.ok((await inspect(97,19,100)).boosted);
          await inspect(108,19,73,'pepperGold');
          await start(rosa,490);
          assert.equal((await inspect(97,19,100)).ready,false);
          await again();
          await inspect(108,19,83,'pepperBurst');
          await start(rosa,490,true);
          assert.equal((await inspect(108,19,100)).label,'БЛОК');
          await start(rosa,636);
          assert.equal((await inspect(108,19,100,'pepperBurst')).flight,false);
        }
      }
      if (!solo || ids[0]===bao) {
        await start(bao,270);
        await inspect(9,16,100,'wokWind');
        await inspect(17,17,100,'wokStep');
        await shot('step');
        const hit=await inspect(45,18,80,'wokHit');
        assert.ok(hit.effects.includes('wokSwing') && hit.sounds.includes('wokSwing'));
        await inspect(66,18,80);
        await shot('wok');
        await inspect(95,19,80);
        if (!solo) {
          await start(bao,300,true);
          assert.equal((await inspect(45,18,72,'wokBreak')).label,'ПРОБОЙ');
          await shot('break');
          await start(bao,341);
          await inspect(45,18,100,'wokSwing');
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Kitchen',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
