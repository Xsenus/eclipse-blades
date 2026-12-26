'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/nocturne.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/nocturne.cjs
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
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/nocturne-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [eliza,grim,castle,chapel]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('eliza'),heroIndex('grim'),arenaIndex('castle'),arenaIndex('chapel')];
    });
    assert.ok([eliza,grim,castle,chapel].every(id=>id>=0),'Missing Nocturne data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,castle],[844,390,true,chapel],[320,568,true,castle],
      [568,320,false,chapel],[1280,720,false,castle],[390,844,true,chapel,true],[390,844,false,castle,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[grim,eliza]:[eliza,grim];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===eliza?'Ночной рой':'Каменный свод');
        assert.match(await p.locator('.profile p').textContent(),id===eliza?/16.*8/:/25.*14/);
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
        let index,side,healedBefore;
        window.setup=([caster,gap,guard=false])=>{
          clearInput();
          match.reset(false);match.intro=match.clock=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          side=caster;healedBefore=match.stats[side].drained;index=-1;sounds.length=0;
          match.f[side].energy=100;
          if (match.f[side].hero.id==='eliza') match.f[side].hp=75;
          if (guard) keyState(1-side,'block',true);
          drawFight();
        };
        if (!solo) {
          for (const [gap,energy] of [[500,59],[353,60],[354,60],[549,60],[550,60],[655,60],[656,60],[854,60],[855,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) {hero.hp=100;hero.energy=energy;}
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='eliza'?
                gap<=854?'в зоне роя':'':gap>=354 && gap<=549?'прямой удар':gap>=550 && gap<=655?'осколки':'';
              if (button(i).classList.contains('direct')!==(cue==='прямой удар') ||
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
          const hooks=['nocturneWeather','nocturneImpact','nocturneTell','flockFlight','vaultFlight'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='nocturneWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='nocturneImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(flock|vault)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.nocturneWeather!==1 || calls.flockFlight!==Number(!!caster.flock) ||
              calls.vaultFlight!==Number(!!caster.rock) ||
              calls.nocturneTell!==Number(!!caster.rock || (caster.action==='special' && !caster.struck)))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && pad.matches('.inRange,.healing,.direct'))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.rock || caster.flock;
          if (r && (r.x<left-.1 || r.x>left+1280/zoom+.1)) throw Error('Projectile outside camera');
          if (caster.rock && (Math.max(0,r.end-145)<left-.1 || Math.min(1280,r.end+145)>left+1280/zoom+.1))
            throw Error('Landing zone outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],
            health:caster.hp,flight:!!r,drained:match.stats[side].drained-healedBefore,effects,sounds:[...sounds]};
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
        if (id===eliza && gap<=854) {
          assert.match(await pad.getAttribute('aria-label'),/лечение/);
          assert.equal(await pad.evaluate(b=>getComputedStyle(b,'::before').content),'"+"');
        }
        if (solo && !guard) await shot(id===eliza?'ready':gap===500?'direct-ready':'shards-ready');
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
      if (!solo || ids[0]===eliza) {
        await start(eliza,500);
        await inspect(10,16,100,'flockWind');
        await inspect(24,17,100);
        await shot('summon');
        assert.ok((await inspect(36,18,100,'flockLaunch')).flight);
        await inspect(59,18,100);
        await shot('swarm');
        const hit=await inspect(82,19,84,'flockHit');
        assert.ok(!hit.flight && hit.effects.includes('flockHeal') && hit.sounds.includes('flockHeal'));
        assert.deepEqual([hit.drained,hit.health],[8,83]);
        await shot('heal');
        if (!solo) {
          await start(eliza,500,true);
          const guard=await inspect(82,19,100);
          assert.deepEqual([guard.flight,guard.drained,guard.health,guard.label],[false,0,75,'БЛОК']);
          await start(eliza,855);
          assert.equal((await inspect(126,0,100)).flight,false);
        }
      }
      if (!solo || ids[0]===grim) {
        await start(grim,500);
        await inspect(10,16,100,'vaultWind');
        await inspect(34,17,100);
        await shot('aim');
        assert.ok((await inspect(51,18,100,'vaultThrow')).flight);
        await inspect(79,18,100);
        await shot('arc');
        const hit=await inspect(109,19,75,'vaultHit');
        assert.ok(!hit.flight && !hit.sounds.includes('vaultShatter'));
        await shot('direct');
        await start(grim,600);
        assert.ok((await inspect(116,0,100)).flight);
        const shards=await inspect(117,0,86,'vaultShatter');
        assert.ok(!shards.flight && shards.effects.includes('vaultSplash') && shards.sounds.includes('vaultSplash'));
        await inspect(131,0,86);
        await shot('shards');
        if (!solo) {
          await start(grim,500,true);
          assert.equal((await inspect(109,19,100)).label,'БЛОК');
          await start(grim,656);
          assert.equal((await inspect(117,0,100,'vaultShatter')).flight,false);
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Nocturne',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
