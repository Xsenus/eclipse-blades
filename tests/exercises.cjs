const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    for(const width of [320,844]) {
      await p.setViewportSize(width===320?{width,height:568}:{width,height:390});
      await tap('training');await tap('arena');await tap('battle');
      await p.waitForSelector('.lesson');
      await tap('pause');await tap('exercises');
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(()=>dialog),'pause');
      await tap('close');
      await p.evaluate(()=>{
        match.lesson=lessons.findIndex(l=>l.goal==='parry');
        match.f[1].x=match.f[0].x+150;
        showLesson();
        for(let i=0;i<280 && match.goal==='parry';i++){
          const ai=match.f[1];
          match.step(1/120,[{block:ai.action==='heavy' && ai.time>=.19},{}]);
        }
      });
      await p.waitForSelector('.panel.challenge');
      if(width===320) await tap('close');
      else {
        await tap('parry');
        await p.evaluate(()=>{
          for(let i=0;i<3000 && match.tries<5;i++) match.step(1/120,[{},{}]);
        });
        await tap('resumeLesson');
      }
      assert.equal(await p.evaluate(()=>match.goal),'power');
      await tap('pause');await tap('home');
      console.log('Return to lesson',width,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
