'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/nile.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/nile.cjs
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
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/nile-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [nefra,sebek,delta,crypt]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('nefra'),heroIndex('sebek'),arenaIndex('delta'),arenaIndex('crypt')];
    });
    assert.ok([nefra,sebek,delta,crypt].every(id=>id>=0),'Missing Nile data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,delta],[844,390,true,crypt],[320,568,true,delta],
      [568,320,false,crypt],[1280,720,false,delta],[390,844,true,crypt,true],[390,844,false,delta,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[sebek,nefra]:[nefra,sebek];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===nefra?'Скарабей':'Мёртвая хватка');
        assert.match(await p.locator('.profile p').textContent(),id===nefra?/26.*16/:/20.*29/);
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
          for (const [gap,energy] of [[390,59],[215,60],[347,60],[348,60],[520,60],[521,60],[528,60],[529,60],[828,60],[829,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) hero.energy=energy;
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='nefra'?
                gap>=348 && gap<=528?'на взлёте':gap<=828?'в полёте':'':
                gap<=520?'в зоне укуса':'';
              if (button(i).classList.contains('sunrise')!==(cue==='на взлёте')) throw Error('Gold hint');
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
          const hooks=['nileWeather','nileImpact','nileTell','scarabFlight'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='nileWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='nileImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(scarab|jaws)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.nileWeather!==1 || calls.scarabFlight!==Number(!!caster.scarab) ||
              calls.nileTell!==Number(caster.action==='special' && !caster.struck))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && (pad.classList.contains('inRange') || pad.classList.contains('sunrise')))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.scarab;
          if (r && (r.x<left || r.x>left+1280/zoom)) throw Error('Scarab outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],y:caster.y,
            travel:r?.travel,rising:r?.rising,effects,sounds:[...sounds]};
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
        await p.locator('.pad'+side+' .special').tap();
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
      if (!solo || ids[0]===nefra) {
        await start(nefra,490);
        await inspect(8,16,100,'scarabWind');
        const track=await p.evaluate(()=>{
          const original=line;
          let bounds;
          line=(...args)=>{
            if (args[5]==='#ffce48') bounds=[args[0],args[2]];
            original(...args);
          };
          try { drawFight(); } finally { line=original; }
          return bounds;
        });
        assert.deepEqual(track,[348,528],'Floor strip marks target distance');
        await inspect(18,17,100);
        await shot('aim');
        const launch=await inspect(30,18,100,'scarabLaunch');
        assert.equal(launch.travel,60);
        const low=await inspect(49,18,100);
        assert.ok(!low.rising && low.travel>launch.travel);
        const rise=await inspect(62,19,100,'scarabRise');
        assert.ok(rise.rising);
        await inspect(75,19,100);
        await shot('scarab');
        await inspect(81,19,74,'scarabGold');
        await shot('gold');
        if (!solo) {
          await start(nefra,255);
          await inspect(50,18,84,'scarabHit');
          await start(nefra,490,true);
          assert.equal((await inspect(81,19,100)).label,'БЛОК');
        }
      }
      if (!solo || ids[0]===sebek) {
        await start(sebek,350);
        await inspect(10,16,100,'jawsWind');
        await inspect(18,17,100,'jawsLeap');
        const apex=await inspect(48,18,100);
        assert.equal(apex.y,130);
        await shot('leap');
        const hit=await inspect(66,19,80,'jawsSnap');
        assert.ok(hit.y<apex.y && hit.effects.includes('jawsHit'));
        await shot('bite');
        if (!solo) {
          await start(sebek,350,true);
          assert.equal((await inspect(66,19,100,'jawsSnap')).label,'БЛОК');
          await start(sebek,350);
          await p.locator('.pad'+ids.indexOf(nefra)+' .jump').tap();
          await inspect(66,19,71,'jawsFang');
          await shot('fang');
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Nile',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
