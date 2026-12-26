'use strict';
// SHOTS=path [WEBKIT=1] [GAME_URL=...] node tests/field-size.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(7000);
    const tap=id=>p.locator('[data-do="'+id+'"]').last().tap();
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await tap('settings');
    assert.equal(await p.locator('#fieldSize').count(),0);
    await tap('close');
    await tap('versus');await tap('arena');await tap('battle');
    await p.waitForSelector('#pads');
    // Feed three severe stalls even on a fast machine.
    await p.evaluate(()=>{
      adjustResolution(0);
      for(let i=0;i<3;i++) adjustResolution(.08);
    });
    await tap('pause');await tap('settings');
    const clock=await p.evaluate(()=>match.clock);
    assert.equal(await p.locator('#fieldSize').innerText(),'Авто · 960×540');
    const light=p.locator('[data-option="lightGraphics"]');
    assert.equal(await light.isChecked(),false);
    for (const [width,height] of [[844,390],[390,844],[320,568],[568,320]]) {
      await p.setViewportSize({width,height});
      await p.waitForFunction(w=>innerWidth===w && fieldLayout===(w<innerHeight?'portrait':'wide'),width);
      await p.waitForFunction(()=>$('#fieldSize').innerText==='Авто · '+canvas.width+'×'+canvas.height);
      for(const manual of [true,false]) {
        await light.tap();
        assert.equal(await light.isChecked(),manual);
        const state=await p.evaluate(()=>{
          const label=$('#fieldSize'),bar=$('.graphicsOptions');
          const r=label.getBoundingClientRect();
          return {actual:label.innerText,size:canvas.width+'×'+canvas.height,
            fits:bar.scrollWidth<=bar.clientWidth+1 && r.left>=0 && r.right<=innerWidth &&
              r.top>=0 && r.bottom<=innerHeight && r.right<bar.querySelector('input').getBoundingClientRect().left,
            clock:match.clock};
        });
        assert.equal(state.actual,(manual?'Вкл':'Авто')+' · '+state.size);
        assert.ok(state.fits,'Label clipped at '+width);
        assert.equal(state.clock,clock);
        if(process.env.SHOTS && !manual) await p.screenshot({scale:'css',
          path:process.env.SHOTS+'/'+(wk?'wk-':'')+'settings-'+width+'.png'});
      }
    }
    // Keep the manual override active across a rotation without re-tapping.
    await light.tap();
    await p.setViewportSize({width:390,height:844});
    await p.waitForFunction(()=>fieldLayout==='portrait' && canvas.width===560 &&
      $('#fieldSize').innerText==='Вкл · '+canvas.width+'×'+canvas.height);
    assert.ok(await light.isChecked());
    assert.equal(await p.evaluate(()=>match.clock),clock);
    await light.tap();
    await tap('close');await tap('close');
    await p.waitForFunction(t=>match.clock>t,clock);
    assert.deepEqual(errors,[]);
    console.log('Pause, automatic fallback, manual switch, four viewports and resume OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
