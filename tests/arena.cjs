// C2. Verify the wharf in Chromium with touch, keyboard and reduced motion.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    p.setDefaultTimeout(8000);
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const home=async()=>{await p.keyboard.press('Escape');await tap('home');};
    const id=await p.evaluate(()=>arenaIndex('wharf'));
    assert.ok(id>=0);
    for (const [mode,width,height] of [['duel',320,568],['versus',390,844],['training',844,390]]) {
      await p.setViewportSize({width,height});
      await tap(mode);
      await tap('arena');
      await tap('stage:'+id);
      assert.equal(await p.locator('.maps .picked').innerText(),'Верфь фонарей');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      assert.ok(await p.evaluate(()=>arenas[match.arena].id==='wharf' && ready(art[arenas[match.arena].art])));
      if (mode==='training') {
        assert.equal(await p.evaluate(()=>{match.round=3;return wharfPhase(match);}),0);
      } else {
        // End the first round via the normal KO check.
        await p.evaluate(()=>{match.intro=0;match.f[1].hp=0;});
        await p.waitForFunction(()=>match.round===2 && wharfPhase(match)>0);
        assert.equal(await p.evaluate(()=>match.wins[0]),1);
      }
      console.log(mode,width+'×'+height,'OK');
      await home();
    }

    await p.setViewportSize({width:1280,height:720});
    await tap('survival');
    await tap('run');
    await p.waitForSelector('.battleTools');
    const count=await p.evaluate(()=>arenas.length);
    for (let i=1;i<count && await p.evaluate(()=>match.arena)!==id;i++) {
      await p.evaluate(()=>{match.winner=0;match.wins=[1,0];match.done=true;});
      await tap('advance');
      await p.waitForFunction(n=>view==='fight' && !match.done && match.round===n,i+1);
    }
    assert.ok(await p.evaluate(()=>match.round>1 && arenas[match.arena].id==='wharf' && wharfPhase(match)===0));
    await home();

    // Resolve the same hits on the roofs and on both phases of the wharf.
    // The survival opponent is random. Explicitly load Nox for the fixture.
    await p.evaluate(()=>Promise.all(['sheet','portrait'].map(k=>loadArt(heroes[heroIndex('nox')][k]).decode())));
    const fights=await p.evaluate(id=>{
      const tryHit=(arena,round)=>{
        const m=new Match('versus',[heroIndex('reina'),heroIndex('nox')],arena,1,()=>{});
        m.intro=0;
        m.round=round;
        m.f[1].x=m.f[0].x+160;
        if (arena===id) {
          drawMatch(m,false);
          m.clock+=8;
          drawMatch(m,false);
        }
        for (let i=0;i<60;i++) m.step(1/120,[{light:i===0},{}]);
        return m.f.map(p=>[p.x,p.y,p.hp,p.energy]);
      };
      return [tryHit(arenaIndex('roofs'),1),tryHit(id,1),tryHit(id,2)];
    },id);
    assert.ok(fights[0][1][2]<100);
    assert.deepEqual(fights[1],fights[0]);
    assert.deepEqual(fights[2],fights[0]);

    for (const reduced of [false,true]) {
      await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
      await p.waitForFunction(flag=>reduceWharfMotion.matches===flag,reduced);
      const diff=await p.evaluate(id=>{
        // Isolate the scenery from moving characters, HUD and camera.
        const game=new Match('story',[heroIndex('reina'),heroIndex('nox')],id,1,()=>{});
        const sample=(round,t)=>{
          game.round=round;
          game.clock=t;
          ctx.save();
          ctx.setTransform(canvas.width/1280,0,0,canvas.height/720,0,0);
          wharfBackdrop(art[arenas[id].art],game,0);
          ctx.restore();
          return ctx.getImageData(0,0,canvas.width,canvas.height).data;
        };
        const before=sample(1,1),late=sample(1,9);
        sample(2,10);
        const open=sample(2,18),later=sample(2,20);
        const changed=(a,b,y0,y1)=>{
          const start=Math.floor(y0*canvas.height/720)*canvas.width*4;
          const end=Math.floor(y1*canvas.height/720)*canvas.width*4;
          let count=0;
          for (let i=start;i<end;i+=4) if (Math.abs(a[i]-b[i])>2) count++;
          return count;
        };
        return {water:changed(before,late,362,518),sky:changed(open,later,0,340),
          opening:changed(before,open,0,340),deck:changed(before,open,530,720)};
      },id);
      assert.ok(diff.opening>500 && diff.deck===0);
      assert.equal(diff.water===0,reduced);
      assert.equal(diff.sky===0,reduced);
      console.log(reduced?'static':'animated',diff);
    }

    // Compare peaks on the actual effects bus, without playback or music.
    const peaks=await p.evaluate(async()=>{
      const actualAudio=audio,actualMixer=mixer;
      try {
        const peak=async(fn,gain=.6)=>{
          audio=new OfflineAudioContext(2,48000,48000);
          mixer=createMixer(audio,false);
          mixer.fx.gain.value=gain;
          fn();
          const out=await audio.startRendering();
          let value=0;
          for (let c=0;c<2;c++) for (const v of out.getChannelData(c)) value=Math.max(value,Math.abs(v));
          return value;
        };
        const water=()=>wharfAmbience(3.69,3.71), mast=()=>wharfAmbience(7.39,7.41);
        return {water:await peak(water),mast:await peak(mast),warning:await peak(()=>sound('warning')),
          mute:await peak(water,0),held:await peak(()=>wharfAmbience(3.8,3.8))};
      } finally {audio=actualAudio;mixer=actualMixer;}
    });
    console.log('FX peaks',peaks);
    assert.ok(peaks.water>0 && peaks.mast>0 && Math.max(peaks.water,peaks.mast)<peaks.warning/2);
    assert.equal(peaks.mute,0);
    assert.equal(peaks.held,0);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
