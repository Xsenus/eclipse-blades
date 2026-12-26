'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const wk=process.env.WEBKIT==='1';
(async()=>{
 const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:4173/')+'#training/record');
  await p.locator('[data-do=newRecord]').tap();
  await p.locator('.recBar').waitFor();
  await p.evaluate(()=>{
    const tick=fightStep;
    fightStep=()=>{};
    window.runUntil=(phase,n)=>{
      for(let i=0;i<1500;i++){
        tick();
        if(match.recordPhase===phase && match.recordTick>=n) {
          drawFight();showRecording(document.querySelector('.lesson'));
          return;
        }
      }
      throw Error('Did not reach '+phase+' from '+match.recordPhase);
    };
  });
  await p.locator('.pad0 .light').tap();
  const run=(phase,n=0)=>p.evaluate(a=>runUntil(...a),[phase,n]);
  const label=p.locator('.recStatus strong');
  await run('tail');
  assert.equal(await label.textContent(),'Защита 0/1');
  const client=wk?null:await p.context().newCDPSession(p);
  const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  const shield=p.locator('.pad0 .block');
  const finger=async()=>{
   const box=await shield.boundingBox();
   return {x:box.x+box.width/2,y:box.y+box.height/2,id:1};
  };
  for(const [width,height] of [[390,844],[844,390],[320,568],[568,320]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   await run('ready',118);
   assert.equal(await label.textContent(),'Приготовься');
   assert.deepEqual(await p.evaluate(()=>match.recordDefense),{parries:0,blocks:0,hits:0});
   if(wk){
    await shield.tap();
    await p.keyboard.down('s');
   }else{
    await touch('touchStart',await finger());
    assert.ok(await p.evaluate(()=>inputs[0].block));
   }
   await run('tail');
   if(wk)await p.keyboard.up('s');
   else{
    await touch(width>height?'touchCancel':'touchEnd');
    assert.ok(await p.evaluate(()=>!inputs[0].block));
   }
   assert.equal(await label.textContent(),'Защита 1/1');
   assert.equal(await p.locator('.recInput div').textContent(),'Парировано 1');
   const bad=await p.evaluate(()=>[...document.querySelectorAll('.recStatus,.recInput,.recInput div')].some(b=>
     b.scrollWidth>b.clientWidth+1||b.getBoundingClientRect().right>innerWidth+1));
   assert.equal(bad,false,'Clipping at '+width);
   if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/defense-'+(wk?'wk-':'')+width+'.jpg',quality:92,scale:'css'});
  }
  await run('ready');
  assert.deepEqual(await p.evaluate(()=>match.recordDefense),{parries:0,blocks:0,hits:0});
  await run('tail');
  assert.equal(await label.textContent(),'Защита 0/1','Shield stuck on next repeat');
  assert.deepEqual(errors,[]);
  console.log('Hit, parry, next repeat and four layouts OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
