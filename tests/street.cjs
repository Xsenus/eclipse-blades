'use strict';
// GAME_URL=http://127.0.0.1:4173/ SHOTS=dir node tests/street.cjs
// With WebKit dependencies supplied via LD_LIBRARY_PATH:
// PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 WEBKIT=1 node tests/street.cjs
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
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/street-'+
        (useWebKit?'webkit-':'chromium-')+prefix+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [zoe,roc,yard,rooftop]=await p.evaluate(()=>{
      save.muted=true;save.shake=false;
      return [heroIndex('zoe'),heroIndex('roc'),arenaIndex('yard'),arenaIndex('rooftop')];
    });
    assert.ok([zoe,roc,yard,rooftop].every(id=>id>=0),'Missing Street data');
    for (const [width,height,reverse,stage,solo=false] of [
      [390,844,false,yard],[844,390,true,rooftop],[320,568,true,yard],
      [568,320,false,rooftop],[1280,720,false,yard],[390,844,true,rooftop,true],[390,844,false,yard,true]
    ]) {
      prefix=solo?'solo-':'';
      await p.setViewportSize({width,height});
      await tap(solo?'training':'versus');
      const ids=reverse?[roc,zoe]:[zoe,roc];
      for (const [i,id] of ids.entries()) {
        if (i && solo) break;
        if (i) await tap('player:1');
        await tap('hero:'+id);
        assert.equal(await p.locator('.profile h3').textContent(),id===zoe?'Граффити':'Апперкот');
        assert.match(await p.locator('.profile p').textContent(),id===zoe?/19.*1,25/:/21.*30/);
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
          for (const [gap,energy] of [[200,59],[215,60],[340,60],[341,60],[580,60],[581,60]]) {
            window.setup([0,gap]);
            for (const hero of match.f) hero.energy=energy;
            drawFight();
            for (const [i,hero] of match.f.entries()) {
              const cue=energy<60?'':hero.hero.id==='zoe'?
                gap<=580?'в зоне краски':'':gap<=340?'в зоне удара':'';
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
          const hooks=['streetWeather','streetImpact','streetTell','paintStrip','paintStatus'];
          for (const name of hooks) {
            original[name]=window[name];calls[name]=0;
            if (typeof original[name]!=='function') throw Error('Missing '+name);
            window[name]=(...args)=>{
              calls[name]++;
              if (name==='streetWeather' && (args[0]!==arenas[stage].id ||
                args[1]!==match.clock || !Number.isFinite(args[2]))) throw Error('Weather clock or stage');
              if (name==='streetImpact') effects.push(args[0].type);
              return original[name](...args);
            };
          }
          try {drawFight();} finally {Object.assign(window,original);}
          const expected=match.effects.map(e=>e.type).filter(t=>/^(graffiti|uppercut)/.test(t));
          if (effects.join()!==expected.join()) throw Error('Missing impacts '+effects+' vs '+expected);
          if (calls.streetWeather!==1 || calls.paintStrip!==Number(!!caster.paint) ||
              calls.paintStatus!==Number(target.paintTime>0) ||
              calls.streetTell!==Number(caster.action==='special' && !caster.struck))
            throw Error('Missing or stale layer '+JSON.stringify(calls));
          if (caster.action==='special' && pad.classList.contains('inRange'))
            throw Error('Stale range hint');
          const {left,zoom}=fightLens(match,portraitFight.matches);
          for (const f of match.f) if (!Number.isFinite(f.x+left+zoom) || Math.max(0,f.x-117)<left-.1 ||
              Math.min(1280,f.x+117)>left+1280/zoom+.1) throw Error('Fighter outside camera');
          const r=caster.paint;
          if (r && !r.spent && [r.start,r.end].some(x=>x<left-.1 || x>left+1280/zoom+.1))
            throw Error('Live paint outside camera');
          return {hp:target.hp,label:target.label,frame:pose(caster,match.clock)[0],
            vy:target.vy,paint:target.paintTime,spent:r?.spent,effects,sounds:[...sounds]};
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
      if (!solo || ids[0]===zoe) {
        await start(zoe,450);
        await inspect(10,16,100,'graffitiWind');
        await inspect(24,17,100);
        await shot('aim');
        const hit=await inspect(39,18,81,'graffitiSpray');
        assert.ok(hit.effects.includes('graffitiHit') && hit.spent && hit.paint===1.25);
        await inspect(57,18,81,'graffitiHit');
        await shot('spray');
        const slow=await inspect(83,19,81,'graffitiFade');
        assert.ok(slow.paint>0 && !slow.spent);
        if (!solo) {
          await start(zoe,450,true);
          const guard=await inspect(39,18,100);
          assert.ok(guard.spent && !guard.paint && guard.label==='БЛОК');
          await start(zoe,590);
          assert.equal((await inspect(50,18,100)).spent,false);
          await shot('strip');
        }
      }
      if (!solo || ids[0]===roc) {
        await start(roc,250);
        await inspect(10,16,100,'uppercutWind');
        await inspect(18,17,100,'uppercutStep');
        await shot('step');
        const swing=await inspect(48,18,79,'uppercutSwing');
        assert.equal(swing.vy,570);
        await inspect(65,18,79,'uppercutHit');
        await shot('punch');
        await inspect(90,19,79);
        if (!solo) {
          await start(roc,250,true);
          assert.equal((await inspect(48,18,100)).label,'БЛОК');
          await start(roc,250);
          await p.locator('.pad'+ids.indexOf(zoe)+' .jump').tap();
          assert.equal((await inspect(48,18,70,'uppercutSky')).vy,720);
          await inspect(64,18,70);
          await shot('sky');
          if (width>height) {
            // Verify the projected top of the entire sprite at the apex.
            const top=await p.evaluate(()=>{
              const actual=fighterArt;
              let y;
              fighterArt=(p,...args)=>{
                if (p.hp===70) {
                  const m=ctx.getTransform();
                  y=((floorY-p.y-234)*m.d+m.f)*720/canvas.height;
                }
                actual(p,...args);
              };
              try {advance(95);} finally {fighterArt=actual;}
              return y;
            });
            assert.ok(top>=119.9,'Head under the health bars at '+top);
            await shot('apex');
          }
        }
      }
      await p.evaluate(()=>restoreTicks());
      await tap('pause');await tap('home');
      console.log('Street',width,height,solo?'training':'PvP','OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
