// Serve the repository over HTTP before running node tests/wharf.cjs.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  const errors=[];
  async function setup(native=false,missing='') {
    const page=await browser.newPage();
    if (missing) await page.route('**/assets/'+missing,r=>r.fulfill({status:404}));
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const start=AudioBufferSourceNode.prototype.start;
      const stop=AudioBufferSourceNode.prototype.stop;
      window.loops=[];
      window.live=()=>loops.filter(item=>!item.stopped);
      AudioBufferSourceNode.prototype.start=function(when,offset,...rest) {
        if (this.loop && this.context instanceof AudioContext) loops.push({node:this,when,offset});
        return start.call(this,when,offset,...rest);
      };
      AudioBufferSourceNode.prototype.stop=function(...args) {
        const entry=loops.find(item=>item.node===this);
        if (entry) entry.stopped=true;
        return stop.apply(this,args);
      };
      window.files={};
      window.Audio=class extends Audio {
        constructor(url) { super(window.localURLs?.[url] || url); files[url]=this; }
        play() {
          if (this.src.startsWith('blob:') && !this.refusedOnce) {
            this.refusedOnce=true;
            return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
          }
          return super.play();
        }
      };
    });
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await page.keyboard.press('Space');
    const started=await page.evaluate(async native=>{
      if (native) {
        // The test HTTP server may not support seeking. Use local, seekable blobs.
        mixer.local=true;
        window.localURLs={};
        for (const url of ['assets/wharf.mp3','assets/wharf-metal.mp3']) {
          localURLs[url]=URL.createObjectURL(await (await fetch(url)).blob());
        }
      }
      arena=arenas.findIndex(a=>a.id==='wharf');
      ids=['reina','saira'].map(id=>heroes.findIndex(h=>h.id===id));
      if (arena<0 || ids.includes(-1)) return false;
      mode='versus';
      await launch();
      return true;
    },native);
    assert.ok(started,'Wharf, Reina and Saira must be in the game');
    return page;
  }
  try {
    const page=await setup();
    await page.waitForFunction(()=>live().length===1 && music.battle.paused && music.theme.paused);
    // Reach the deciding round via the actual reset and animation loop.
    await page.evaluate(()=>{match.wins=[1,1]; match.intro=0; match.outro=.001;});
    await page.waitForFunction(()=>live().length===2);
    const joins=await page.evaluate(async()=>{
      const [base,metal]=live();
      const seams=[];
      for (const item of [base,metal]) {
        const buffer=item.node.buffer;
        const seconds=Math.round(buffer.duration);
        const frames=48000*seconds;
        const ctx=new OfflineAudioContext(2,3*frames+1,48000);
        const src=ctx.createBufferSource();
        src.buffer=buffer;
        src.loop=true;
        src.playbackRate.value=buffer.duration/seconds;
        src.connect(ctx.destination);
        src.start();
        const rendered=await ctx.startRendering();
        const jumps=[];
        for (const end of [frames,2*frames,3*frames]) {
          const diff=[0,1].map(ch=>rendered.getChannelData(ch)).map(x=>Math.abs(x[end]-x[end-1]));
          jumps.push(Math.max(...diff));
        }
        seams.push({seconds,jumps});
      }
      return {seams,bars:(metal.when-base.when)/2,count:loops.length};
    });
    console.log(JSON.stringify(joins));
    assert.equal(joins.count,2);
    assert.ok(Math.abs(joins.bars-Math.round(joins.bars))<1e-6);
    assert.ok(joins.bars>.999);
    assert.deepEqual(joins.seams.map(x=>x.seconds),[96,16]);
    for (const seam of joins.seams) assert.ok(seam.jumps.every(x=>x<.02));

    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>live().length),0);
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>live().length===2 && live()[0].offset>0));
    await page.evaluate(()=>{save.muted=true; syncMusic();});
    assert.equal(await page.evaluate(()=>live().length),0);
    await page.evaluate(()=>{save.muted=false; syncMusic(); syncMusic();});
    assert.equal(await page.evaluate(()=>live().length),2);
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await page.evaluate(()=>live().length),0);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>live().length),2);
    await page.evaluate(()=>launch());
    await page.waitForFunction(()=>live().length===1);
    await page.evaluate(async()=>{
      mode='survival';
      run={wins:2,hp:100,energy:40,order:[]};
      arena=arenas.findIndex(a=>a.id!=='wharf');
      await launch();
    });
    await page.waitForFunction(()=>!live().length && !music.battle.paused && music.theme.paused);
    await page.evaluate(async()=>{arena=arenas.findIndex(a=>a.id==='wharf');await launch();});
    await page.waitForFunction(()=>live().length===1 && music.battle.paused && music.theme.paused);
    await page.evaluate(()=>{match.wins=[1,1];syncMusic();});
    assert.equal(await page.evaluate(()=>live().length),1);
    await page.evaluate(()=>home());
    await page.waitForFunction(()=>!live().length && !music.theme.paused);
    const peak=await page.evaluate(async()=>{
      audio=new OfflineAudioContext(2,72000,48000);
      mixer=createMixer(audio);
      save.fx=save.music=100;
      syncMusic();
      for (const [i,level] of [1.3,1].entries()) {
        const source=audio.createBufferSource();
        source.buffer=loops[i].node.buffer;
        const gain=audio.createGain();
        gain.gain.value=level;
        source.connect(gain).connect(mixer.music);
        source.start();
      }
      ['power','crash','finish'].forEach(sound);
      const result=await audio.startRendering();
      let peak=0;
      for (const ch of [0,1]) for (const sample of result.getChannelData(ch)) peak=Math.max(peak,Math.abs(sample));
      return peak;
    });
    console.log('Wharf + percussion + KO at full volume',peak.toFixed(4));
    assert.ok(peak>0 && peak<1);
    await page.close();

    const file=await setup(true);
    await file.waitForFunction(()=>files['assets/wharf.mp3']?.blocked);
    await file.keyboard.press('Space');
    await file.waitForFunction(()=>files['assets/wharf.mp3']?.currentTime>0);
    await file.evaluate(()=>{match.wins=[1,1];syncMusic();});
    await file.waitForFunction(()=>files['assets/wharf-metal.mp3']?.blocked);
    await file.keyboard.press('Space');
    await file.waitForFunction(()=>{
      const metal=files['assets/wharf-metal.mp3'];
      return !metal.paused && metal.currentTime>.08;
    });
    await file.evaluate(async()=>{
      const base=files['assets/wharf.mp3'], metal=files['assets/wharf-metal.mp3'];
      await new Promise(done=>{
        metal.addEventListener('seeked',done,{once:true});
        metal.currentTime+=.5;
      });
      base.dispatchEvent(new Event('timeupdate'));
    });
    // The timeupdate handler can initiate a second, asynchronous seek.
    // Require convergence to the original 80 ms tolerance during playback.
    await file.waitForFunction(()=>{
      const base=files['assets/wharf.mp3'],metal=files['assets/wharf-metal.mp3'];
      const beats=(base.currentTime-metal.currentTime)/2;
      return !metal.seeking && metal.readyState>=2 && !metal.paused &&
        2*Math.abs(beats-Math.round(beats))<.08;
    },null,{polling:25,timeout:1500});
    await file.keyboard.press('Escape');
    assert.ok(await file.evaluate(()=>Object.values(files).every(track=>track.paused)));
    await file.keyboard.press('Escape');
    await file.waitForFunction(()=>!files['assets/wharf-metal.mp3'].paused);
    await file.close();
    const fallback=await setup(false,'wharf.mp3');
    await fallback.waitForFunction(()=>view==='fight' && !music.battle.paused && !live().length);
    await fallback.close();
    const solo=await setup(false,'wharf-metal.mp3');
    await solo.waitForFunction(()=>live().length===1);
    const missing=solo.waitForResponse(r=>r.url().endsWith('/wharf-metal.mp3') && r.status()===404);
    await solo.evaluate(()=>{match.wins=[1,1];syncMusic();});
    await missing;
    await solo.waitForFunction(()=>match.intro<=0);
    assert.ok(await solo.evaluate(()=>music.theme.paused && music.battle.paused && live().length===1 && loops.length===1));
    await solo.close();
    assert.deepEqual(errors,[]);
    console.log('Wharf OK');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
