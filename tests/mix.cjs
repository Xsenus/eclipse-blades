// Serve the repo over HTTP. Run with GAME_URL=http://127.0.0.1:4173/ node tests/mix.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({hasTouch:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const tap=id=>page.locator('[data-do="'+id+'"]').first().tap();
    assert.equal(await page.evaluate(()=>!!audio),false);
    await tap('versus');
    await page.waitForFunction(()=>music.theme.currentTime>0 && audio.state==='running');
    await tap('arena');
    await tap('battle');
    await page.waitForFunction(()=>music.theme.paused && music.battle.currentTime>0);
    const fightVolume=await page.evaluate(()=>mixer.music.gain.value);
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>mixer.music.gain.value)<fightVolume);
    await tap('settings');
    await page.locator('[data-option="muted"]').click();
    assert.ok(await page.evaluate(()=>music.battle.paused && !mixer.fx.gain.value &&
      !mixer.music.gain.value && !mixer.voices.size));
    await page.locator('[data-option="muted"]').click();
    await tap('close');
    await tap('close');
    await page.waitForFunction(()=>!music.battle.paused && !dialog);
    assert.equal(await page.evaluate(()=>mixer.music.gain.value),fightVolume);
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.ok(await page.evaluate(()=>music.battle.paused && !mixer.fx.gain.value));
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(()=>!music.battle.paused && dialog==='pause');
    await tap('home');

    // Collect the events from the actual contact step. Render the same events
    // with both channels of the real battle track, outside the real-time clock.
    const result=await page.evaluate(async()=>{
      const events=[];
      const fight=new Match('versus',[0,1],0,1,name=>events.push(name));
      fight.intro=0;
      fight.f[0].energy=100;
      fight.f[1].hp=10;
      for (let step=0;step<=42;step++) {
        events.length=0;
        fight.step(1/120,[{special:step===0},{}]);
      }
      const clash=[];
      const mirror=new Match('versus',[0,0],0,1,name=>clash.push(name));
      mirror.intro=0;
      mirror.f[1].x=mirror.f[0].x+150;
      for (let i=0;i<20;i++) mirror.step(1/120,[{light:i===0},{light:i===0}]);

      const bytes=await (await fetch('assets/battle.mp3')).arrayBuffer();
      const track=await audio.decodeAudioData(bytes);
      const renders=[];
      for (const [musicLevel,local] of [[0,false],[100,false],[100,true]]) for (const fx of [0,75,100]) {
        save.music=musicLevel;
        save.fx=fx;
        audio=new OfflineAudioContext(2,72000,48000);
        // Keep the noise sample identical when comparing the slider positions.
        const random=Math.random;
        let seed=1;
        Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
        mixer=createMixer(audio,local);
        Math.random=random;
        syncMusic();
        if (!local) {
          const src=audio.createBufferSource();
          src.buffer=track;
          src.connect(mixer.music);
          src.start();
        }
        events.forEach(sound);
        const output=await audio.startRendering();
        let peak=0;
        for (let ch=0;ch<2;ch++) {
          for (const sample of output.getChannelData(ch)) peak=Math.max(peak,Math.abs(sample));
        }
        // In local-file mode the browser plays a native element outside Web Audio.
        // Bound the sum assuming its sample peak is full scale at the loudest FX sample.
        if (local) peak+=music.theme.volume;
        renders.push({musicLevel,local,fx,peak});
      }
      return {events,clash,renders};
    });
    assert.deepEqual(result.events,['power','crash','finish']);
    assert.ok(result.clash.includes('clash') && !result.clash.includes('parry'));
    for (const {musicLevel,local,fx,peak} of result.renders) {
      console.log('Music',musicLevel,'FX',fx,local?'local bound':'peak',peak.toFixed(4));
      assert.ok(peak<1);
      if (musicLevel || fx) assert.ok(peak>0);
      else assert.equal(peak,0);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error); process.exitCode=1;});
