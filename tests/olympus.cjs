'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/olympus.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/olympus.cjs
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
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/olympus-'+
        (useWebKit?'webkit-':'chromium-')+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [rhea,minos,summit,maze]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('rhea'),heroIndex('minos'),arenaIndex('summit'),arenaIndex('maze')];
    });
    assert.ok([rhea,minos,summit,maze].every(id=>id>=0),'Missing Olympus data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,summit],[844,390,true,maze],[320,568,true,summit],
      [568,320,false,maze],[1280,720,false,summit],[390,844,true,maze,true]
    ]) {
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[minos,rhea]:[rhea,minos];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===rhea?'Громовержец':'Топот');
        assert.match(await p.locator('.profile p').textContent(),id===rhea?/25.*16/:/×2/);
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
          for (const [gap,energy] of [[215,59],[215,60],[260,60],[261,60],[620,60],[621,60],[818,60],[819,60],[895,60],[896,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) hero.energy=energy;
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='rhea'?
                gap<=818?'центр метки':gap<=895?'край метки':'':
                gap<=260?'вблизи':gap<=620?'в зоне волны':'';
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
          const hooks=['olympusWeather','olympusImpact','thunderMark','stompTell','stompFront'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='olympusWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='olympusImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(stomp|javelin)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.olympusWeather!==1 || calls.thunderMark!==Number(caster.javelinX!=null) ||
              calls.stompFront!==Number(!!caster.aftershock)) throw Error('Missing or stale layer '+JSON.stringify(calls));
          if ((caster.tempoReady || (caster.tempoQueued && !caster.struck)) && !calls.stompTell)
            throw Error('Missing stomp telegraph');
          if (pad.classList.contains('inRange') && caster.action==='special') throw Error('Stale range hint');
          if (pad.classList.contains('repeat')!==caster.tempoReady ||
              pad.classList.contains('confirmed')!==!!(caster.tempoQueued && !caster.struck))
            throw Error('Repeat state out of sync');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],mark:caster.javelinX,
            wave:caster.aftershock?.x??null,ready:caster.tempoReady,confirmed:pad.classList.contains('confirmed'),
            hint:pad.getAttribute('aria-label'),effects,sounds:[...sounds]};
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
      if (!solo) {
        await start(rhea,580);
        assert.equal((await inspect(8,16,100,'javelinWind')).mark,null);
        const mark=(await inspect(22,17,100,'javelinMark')).mark;
        assert.equal(mark,reverse?350:930);
        assert.equal((await inspect(34,18,100,'javelinThrow')).mark,mark);
        await shot('spear');
        assert.equal((await inspect(74,18,100)).mark,mark);
        const bolt=await inspect(100,19,75,'javelinCenter');
        assert.equal(bolt.mark,null);assert.ok(bolt.effects.includes('javelinBolt'));
        await shot('bolt');
        await start(rhea,850);
        await inspect(100,19,84,'javelinEdge');
        await start(rhea,580,true);
        assert.equal((await inspect(100,19,100,'javelinBolt')).label,'БЛОК');
        await start(minos,215);
        await inspect(54,17,87,'stompHit');
        await start(minos,215,true);
        assert.equal((await inspect(55,17,100,'stompFirst')).label,'БЛОК');
        await start(minos,520);
        assert.ok((await inspect(95,17,100)).ready);
        const expired=await inspect(96,17,100);
        assert.ok(!expired.ready && !expired.confirmed);
        assert.equal(expired.hint,'Топот');
        // A tap on the final visible cue enters the next, still legal step.
        await start(minos,520,true);
        assert.ok((await inspect(95,17,100)).ready);
        await p.locator('.pad'+ids.indexOf(minos)+' .special').tap();
        assert.ok((await inspect(102,18,100)).confirmed);
        const guarded=await inspect(144,19,100);
        assert.equal(guarded.label,'БЛОК');
        assert.equal(guarded.wave,null);
        assert.ok(!guarded.sounds.includes('stompHit'));
      }
      await start(minos,520);
      await inspect(13,16,100,'stompWind');
      await inspect(39,17,100,'stompFirst');
      const ready=await inspect(59,17,100,'stompReady');
      assert.ok(ready.ready && !ready.confirmed);assert.match(ready.hint,/нажми ещё раз/);
      await shot(solo?'solo-ready':'ready');
      await p.locator('.pad'+ids.indexOf(minos)+' .special').tap();
      const confirmed=await inspect(65,18,100);
      assert.ok(!confirmed.ready && confirmed.confirmed && confirmed.wave===null);
      assert.match(confirmed.hint,/волна готова/);
      if (!solo) await shot('confirmed');
      const first=await inspect(116,19,100,'stompSecond');
      assert.ok(!first.confirmed && !first.ready && Number.isFinite(first.wave));
      assert.equal(first.hint,'Топот');
      const next=await inspect(132,19,100);
      assert.ok(Number.isFinite(next.wave) && (next.wave-first.wave)*(reverse?1:-1)>0);
      await shot(solo?'solo-wave':'wave');
      const impact=await inspect(144,19,83,'stompHit');
      assert.equal(impact.wave,null);
      assert.equal(impact.sounds.filter(s=>s==='stompSecond').length,1);
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Olympus',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
