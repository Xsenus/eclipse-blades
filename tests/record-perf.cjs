'use strict';
// Real-time playback. Do not accelerate the 120 Hz simulation. Use a separate
// storage profile per screen to avoid measuring other sessions or player saves.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const report=[];
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    for (const [width,height] of [[390,844],[844,390]]) {
      const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(base);
      await p.evaluate(()=>{
        save.muted=true;
        const patterns=[['light','light','heavy'],['heavy','block','light'],['special','jump','block']];
        patterns.forEach((keys,i)=>{
          const tape=Array(recordingTicks).fill(0);
          keys.forEach((key,j)=>{tape[[0,54,204][j]]=recordingMask({[key]:true});});
          if (!storeRecording(save,i,tape)) throw Error('Fixture rejected');
        });
        save.recordSlot=0;
        persist();
        location.hash='#training/record';
      });
      const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
      await tap('recordMode:cycle');
      await p.evaluate(()=>{
        const draw=drawFight;
        const starts=[],slots=[],switches=[],marked=new Set();
        window.sample={starts,slots,switches};
        drawFight=()=>{
          const time=performance.now();
          draw();
          if (match.recordPhase && slots.length<4) {
            starts.push(time);
            const id=match.recordSlot;
            if (id!==slots.at(-1)) {
              if (slots.length) switches.push(time-starts.at(-2));
              slots.push(id);
            }
            if (document.querySelector('.recNext')) marked.add(id);
            if (slots.length===4) sample.marked=Array.from(marked);
          }
        };
      });
      await tap('playRecord');
      await p.waitForFunction(()=>sample.slots.length===4,null,{timeout:40000});
      const {slots,starts,switches,marked}=await p.evaluate(()=>sample);
      assert.deepEqual(slots,[0,1,2,0]);
      assert.deepEqual(marked,[0,1,2]);
      assert.deepEqual(errors,[]);
      const intervals=starts.slice(1).map((t,i)=>t-starts[i]);
      const ordered=intervals.slice().sort((a,b)=>a-b);
      const at=q=>Number(ordered[Math.ceil(q*ordered.length)-1].toFixed(1));
      const summary={width,height,n:ordered.length,median:at(.5),p95:at(.95),max:at(1),
        over50:ordered.filter(n=>n>50).length,switches:switches.map(n=>Number(n.toFixed(1)))};
      console.log(JSON.stringify(summary));
      report.push({summary,intervals});
      await p.close();
    }
    if (process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(report));
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
