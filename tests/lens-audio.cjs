'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/lens-audio.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>{save.music=0;save.fx=100;save.muted=false;});
    await p.locator('[data-do="settings"]').first().tap();
    await p.waitForFunction(()=>audio?.state==='running');
    // Unlock on a real touch, then silence even the delayed voices.
    const live=await p.evaluate(async()=>{
      const play=()=>{arenaIntro('lantern');sound('lensWind');sound('lensFlash');sound('lensCore');};
      play();
      const count=mixer.voices.size;
      save.muted=true;syncMusic();play();
      const remaining=mixer.voices.size;
      await audio.close();
      return {count,remaining};
    });
    assert.ok(live.count>0 && live.remaining===0,'Mute during live playback');
    const results=await p.evaluate(async()=>{
      const rate=48000,finn=heroIndex('finn'),enemy=heroIndex('golem');
      if (finn<0 || enemy<0) throw Error('Missing fighters');
      unlocked=true;
      save.music=0;
      // Use the actual command, including the second tap and automatic timeout.
      function shot(gap,fire,reply) {
        const events=[];
        let tick=0;
        const mirror=reply==='mirror';
        const fight=new Match('versus',[finn,mirror?finn:enemy],0,1,name=>events.push([tick,name]));
        events.length=0;
        fight.intro=0;
        fight.f[0].x=640-gap/2;
        fight.f[1].x=640+gap/2;
        fight.f[0].energy=fight.f[1].energy=100;
        fight.f[1].hp=1;
        for (;tick<155 && !fight.outro;tick++) {
          const input={special:tick===0 || tick===fire};
          fight.step(1/120,[input,mirror?input:{block:reply==='block'}]);
        }
        return events;
      }
      async function render(events,{stage,fx=100,cut=false,local=false}={}) {
        audio=new OfflineAudioContext(2,rate*3,rate);
        mixer=createMixer(audio,local);
        // Identical samples for the full and half-volume passes.
        const noise=mixer.noise.getChannelData(0);
        let seed=57;
        for (let i=0;i<noise.length;i++) {
          seed=(Math.imul(1664525,seed)+1013904223)>>>0;
          noise[i]=seed/2147483648-1;
        }
        save.fx=fx;save.muted=false;syncMusic();
        if (stage) {
          const index=arenaIndex(stage);
          if (index<0) throw Error('Missing '+stage);
          new Match('versus',[finn,enemy],index,1,sound);
        }
        // One suspension per tick, even for a flash, centre hit and KO together.
        const pending=[];
        const at=(seconds,callback)=>{
          if (!seconds) return callback();
          pending.push(audio.suspend(seconds).then(()=>{callback();return audio.resume();}));
        };
        for (const t of new Set(events.map(e=>e[0]))) at(t/120,()=>{
          for (const [tick,name] of events) if (tick===t) sound(name);
        });
        if (cut) {
          at(.044,()=>{
            save.muted=true;syncMusic();
            if (mixer.voices.size) throw Error('Voices survived mute');
          });
          at(.085,()=>{save.muted=false;syncMusic();});
        }
        const buffer=await audio.startRendering();
        await Promise.all(pending);
        const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
        let peak=0,side=0,tail=0;
        for (let i=0;i<l.length;i++) {
          const value=Math.max(Math.abs(l[i]),Math.abs(r[i]));
          peak=Math.max(peak,value);
          side=Math.max(side,Math.abs(l[i]-r[i])/2);
          if (i>rate*(cut ? .05:2.8)) tail=Math.max(tail,value);
        }
        // file: mixes the native track separately at up to 30% volume.
        return {peak:local?peak+.3:peak,side,tail};
      }
      const solo=[],bouts=[];
      for (const name of ['lensWind','lensFlash','lensCore','lighthouse','lantern']) {
        const stage=name.startsWith('lens')?null:name;
        const sample=opts=>render(stage?[]:[[0,name]],{stage,...opts});
        solo.push({name,stage,full:await sample(),half:await sample({fx:50}),
          muted:await sample({fx:0}),cut:await sample({cut:true})});
      }
      for (const [kind,events] of [['early',shot(112,6)],['core',shot(510,72)],['edge',shot(595,72)],
        ['blocked',shot(510,72,'block')],['miss',shot(510,null)],['mirror',shot(510,72,'mirror')]]) {
        bouts.push({kind,events,web:await render(events),local:await render(events,{local:true})});
      }
      return {solo,bouts};
    });
    for (const {name,stage,full,half,muted,cut} of results.solo) {
      assert.ok(full.peak>.02 && full.peak<.7 && full.tail===0,name);
      assert.ok(Math.abs(half.peak/full.peak-.5)<.002,name+' FX slider');
      assert.ok(muted.peak===0 && cut.peak>0 && cut.tail===0,name+' mute');
      if (stage) assert.ok(full.side>.001 && full.side<.1,name+' stereo');
      console.log(name,'peak',full.peak.toFixed(4),'side',full.side.toFixed(4));
    }
    for (const {kind,events,web,local} of results.bouts) {
      const cues=events.filter(([,name])=>name.startsWith('lens'));
      const core=kind==='core' || kind==='early';
      const fire=kind==='early'?24:kind==='miss'?114:72;
      const expected=[[0,'lensWind'],kind==='mirror'?[0,'lensWind']:[fire,'lensFlash']];
      if (core) expected.push([fire,'lensCore']);
      assert.deepEqual(cues,expected,kind);
      const contact=events.filter(([tick])=>tick===fire).map(e=>e[1]);
      assert.equal(contact.includes('finish'),core || kind==='edge',kind);
      assert.equal(contact.includes('block'),kind==='blocked',kind);
      assert.equal(contact.includes('clash'),kind==='mirror',kind);
      assert.ok(web.peak>0 && web.peak<1 && local.peak<1 && !web.tail && !local.tail,kind);
      console.log(kind,events,'web',web.peak.toFixed(4),'local bound',local.peak.toFixed(4));
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
