'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/toybox.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/toybox.cjs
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
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/toybox-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [nina,otto,workshop,railway]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('nina'),heroIndex('otto'),arenaIndex('workshop'),arenaIndex('railway')];
    });
    assert.ok([nina,otto,workshop,railway].every(id=>id>=0),'Missing Toybox data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,workshop],[844,390,true,railway],[320,568,true,workshop],
      [568,320,false,railway],[1280,720,false,workshop],[390,844,true,railway,true],[390,844,false,workshop,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[otto,nina]:[nina,otto];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===nina?'Заводной заяц':'Пружинный кулак');
        assert.match(await p.locator('.profile p').textContent(),id===nina?/15.*26/:/17.*27/);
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
          for (const [gap,energy] of [[500,59],[384,60],[385,60],[564,60],[565,60],[685,60],[686,60],[844,60],[845,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) {hero.hp=100;hero.energy=energy;}
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='nina'?
                gap<=384?'первый прыжок':gap<=844?'второй прыжок':'':
                gap<=564?'в зоне удара':gap<=685?'на кончике':'';
              if (button(i).classList.contains('direct')!==(cue==='второй прыжок' || cue==='на кончике') ||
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
          const hooks=['toyboxWeather','toyboxImpact','toyboxTell','bunnyFlight','springFlight'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='toyboxWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='toyboxImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(bunny|spring)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.toyboxWeather!==1 || calls.bunnyFlight!==Number(!!caster.bunny) ||
              calls.springFlight!==Number(!!caster.spring) ||
              calls.toyboxTell!==Number((caster.action==='special' && !caster.struck)))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && pad.matches('.inRange,.healing,.direct'))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.spring || caster.bunny;
          if (r && (r.x<left-.1 || r.x>left+1280/zoom+.1)) throw Error('Projectile outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],
            flight:!!r,phase:r?.phase,returning:r?.returning,boosted:r?.boosted,effects,sounds:[...sounds]};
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
        if (solo && !guard) await shot(id===nina?'ready':gap===600?'tip-ready':'close-ready');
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
      if (!solo || ids[0]===nina) {
        await start(nina,650);
        await inspect(10,16,100,'bunnyWind');
        await inspect(24,17,100);
        await shot('key');
        assert.equal((await inspect(36,18,100,'bunnyGo')).phase,1);
        await inspect(54,18,100);
        await shot('hop');
        assert.equal((await inspect(72,19,100,'bunnyHop')).phase,2);
        await inspect(94,19,100);
        await shot('leap');
        assert.equal((await inspect(104,0,74,'bunnyGold')).flight,false);
        await shot('gold');
        await start(nina,240);
        assert.equal((await inspect(53,18,85,'bunnyHit')).flight,false);
        if (!solo) {
          await start(nina,240,true);
          assert.equal((await inspect(53,18,100)).label,'БЛОК');
          await start(nina,845);
          assert.equal((await inspect(126,0,100)).flight,false);
        }
      }
      if (!solo || ids[0]===otto) {
        await start(otto,600);
        await inspect(10,16,100,'springWind');
        await inspect(33,17,100);
        await shot('aim');
        assert.equal((await inspect(39,18,100,'springFire')).returning,false);
        await inspect(58,18,100);
        await shot('spring');
        assert.ok((await inspect(68,18,100,'springReady')).boosted);
        await shot('tip');
        const hit=await inspect(71,18,73,'springGold');
        assert.ok(hit.returning && hit.sounds.includes('springBack'));
        await shot('impact');
        assert.equal((await inspect(110,19,73)).flight,false);
        await start(otto,300);
        assert.ok((await inspect(51,18,83,'springHit')).returning);
        assert.equal((await inspect(80,19,83)).flight,false);
        if (!solo) {
          await start(otto,600,true);
          assert.equal((await inspect(71,18,100)).label,'БЛОК');
          await start(otto,686);
          assert.equal((await inspect(104,19,100)).flight,false);
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Toybox',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
