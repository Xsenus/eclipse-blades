'use strict';
// [GAME_URL=http://127.0.0.1:4173/] [WEBKIT=1] [SHOTS=dir] node tests/record-loop.cjs
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1',engine=wk?'webkit':'chromium';
const base=process.env.GAME_URL || 'http://127.0.0.1:4173/';
const tapes=[1,4,32].map(mask=>[mask,...Array(479).fill(0)]);
const cues=['Вправо','Прыжок','Удар'],actions=['walk','jump','light'];

(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const button=id=>page.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first();
    const tap=id=>button(id).tap();
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(slot)));
    const shot=async name=>{
      if (process.env.SHOTS) await page.screenshot({path:join(process.env.SHOTS,'record-loop-'+engine+'-'+name+'.png'),scale:'css'});
    };
    // Keep the app's touch handlers and fightStep. Advance only on demand so a
    // slow browser cannot cross the last tail tick before the assertion.
    const manual=()=>page.evaluate(()=>{
      const step=fightStep;
      fightStep=()=>{};
      window.advance=n=>{for (let i=0;i<n;i++) step();};
      const write=Storage.prototype.setItem;
      window.saveWrites=0;
      Storage.prototype.setItem=function(key,value){
        if (key===slot) window.saveWrites++;
        return write.call(this,key,value);
      };
    });
    const open=async data=>{
      await page.evaluate(data=>localStorage.setItem(slot,JSON.stringify({muted:true,...data})),data);
      await page.reload();
      await page.goto(base+'#training/record');
      await page.locator('.recorder').waitFor();
      await manual();
    };
    const mode=async expected=>{
      for (const name of ['one','cycle']) {
        const control=button('recordMode:'+name);
        assert.equal(await control.isVisible(),!!expected,name+' visibility');
        if (expected) assert.equal(await control.getAttribute('aria-pressed'),String(expected===name));
      }
    };
    const ready=async (index,loop)=>{
      await page.locator('.recInput [data-do="recording"]').waitFor();
      const state=await page.evaluate(()=>{
        showLesson();
        return [match.recordSlot,match.recordLoop,match.recordPhase,match.recordTick,
          match.recordTape,$('.recInput [data-do="recording"]').dataset.slot,$('.recNext')?.getAttribute('aria-label')];
      });
      assert.deepEqual(state,[index,loop,'ready',0,tapes[index],String(index+1),'Дальше · '+cues[index]]);
    };
    const shortcut=async (start,loop)=>{
      const s=await saved();
      assert.equal(s.recordSlot,start);
      assert.equal(s.lastTraining.drill,'recording');
      assert.equal(s.lastTraining.recordSlot??0,start);
      assert.equal(s.lastTraining.recordLoop===true,loop);
    };
    const replay=async (start,loop)=>{
      await page.reload();
      await manual();
      await tap('training');
      await tap('trainingReplay');
      await ready(start,loop);
      await shortcut(start,loop);
    };
    const next=async (from,to)=>{
      const before=await saved();
      const result=await page.evaluate(()=>{
        const writes=window.saveWrites;
        advance(121);
        const first=[match.recordPhase,match.recordLast,match.f[1].action];
        // A hit can pause both the strike and the tape.
        for (let i=0;i<700 && match.recordPhase==='play';i++) advance(1);
        advance(119);
        showLesson();
        const tail=[match.recordSlot,match.recordPhase,match.recordTick,!!$('.recNext')];
        advance(1);
        return {first,tail,writes:window.saveWrites-writes};
      });
      assert.deepEqual(result.first,['play',tapes[from][0],actions[from]]);
      assert.deepEqual(result.tail,[from,'tail',119,false]);
      assert.equal(result.writes,0,'the next tape must not write a checkpoint');
      assert.deepEqual(await saved(),before);
      await ready(to,from!==to);
    };

    await page.goto(base);
    await open({recordTape:tapes[0]});
    await mode(null);
    const broken=tapes[1].slice();
    broken[42]=1024;
    for (const middle of [undefined,broken]) {
      await open({recordTape:tapes[0],recordTape2:middle,recordTape3:tapes[2]});
      await mode('one');
      await tap('recordSlot:1');
      await mode(null);
      assert.ok(!await button('playRecord').isVisible());
      await tap('recordSlot:0');
      await tap('recordMode:cycle');
      await mode('cycle');
      await tap('playRecord');
      await ready(0,true);
      await shortcut(0,true);
      await next(0,2);
      // Changing both drafts then dismissing the menu leaves the active
      // exercise and the original shortcut untouched.
      const before=await saved();
      await tap('recording');
      await mode('cycle');
      await tap('recordSlot:0');
      await tap('recordMode:one');
      await mode('one');
      await tap('close');
      await ready(2,true);
      assert.deepEqual(await saved(),before);
      await next(2,0);
      await next(0,2);
      await replay(0,true);
      await next(0,2);
    }

    await open({recordTape:tapes[0],recordTape2:tapes[1],recordTape3:tapes[2]});
    await tap('recordSlot:1');
    await mode('one');
    await tap('recordMode:cycle');
    await mode('cycle');
    await shot('cycle');
    await tap('playRecord');
    await ready(1,true);
    await shortcut(1,true);
    await next(1,2);
    await next(2,0);
    await shot('wrapped');
    await replay(1,true);
    await next(1,2);
    await tap('recording');
    await tap('recordMode:one');
    await tap('playRecord');
    await ready(2,false);
    await shortcut(2,false);
    await next(2,2);
    await replay(2,false);
    await next(2,2);
    assert.deepEqual(errors,[]);
    console.log(engine,'two or three tapes, missing/corrupt slot, cues, cancellation, no writes in loop, reload and single OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
