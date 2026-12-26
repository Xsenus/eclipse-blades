'use strict';
// Record only real game frames. Assets and opponents are selected in the game UI.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=new URL(process.env.GAME_URL);
const dir=path.resolve(process.env.PROMO);
fs.mkdirSync(dir,{recursive:true});
const variants=[['desktop',1280,720],['phone',720,1280],['vk',1200,600]];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    for(const [name,width,height] of variants){
      if(process.env.FORMAT && name!==process.env.FORMAT) continue;
      const isMobile=name==='phone',viewport={width,height}, record=name!=='vk';
      const errors=[];
      const context=await browser.newContext({viewport,isMobile,hasTouch:isMobile,deviceScaleFactor:1,
        recordVideo:record ? {dir,size:viewport}:undefined});
      const started=Date.now();
      const page=await context.newPage();
      const actions=[];
      const shot=async tag=>{await page.screenshot({path:path.join(dir,name+'-'+tag+'.jpg'),quality:94});actions.push([tag,Date.now()-started])};
      page.setDefaultTimeout(20000);
      page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
      page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
      try{
        await page.goto(root.href);
        await page.getByRole('button',{name:'Выключить звук',exact:true}).click();
        await page.evaluate(()=>document.fonts.ready);
        await shot('menu');
        const hit=async key=>{
          const button=page.locator('.pad0 .'+key);
          if(await page.locator('#screen[inert]').count())return;
          if(isMobile&&await button.isVisible())await button.tap({timeout:1600}).catch(async error=>{
            if(!await page.locator('#screen[inert]').count())throw error;
          });
          else await page.keyboard.press({special:'h',light:'f',heavy:'g',dash:'r',jump:'w'}[key]);
        };
        for(const [idx,series] of ['nocturne','street','nile'].entries()){
          await page.goto(new URL('#trials/'+series,root).href);
          await page.locator('[data-do="trial:0"]').waitFor();
          await page.waitForTimeout(650);
          if(!idx)await shot('trials');
          await page.locator('[data-do="trial:0"]').click();
          await page.locator('.battleTools').waitFor();
          actions.push(['intro-'+series,Date.now()-started]);
          await page.waitForTimeout(1600);
          await hit('special');
          await page.waitForTimeout(320);
          await shot(series+'-cast');
          await page.waitForTimeout(660);
          await hit('special');
          await page.waitForTimeout(280);
          await shot(series+'-clash');
          await page.keyboard.down('d');
          await page.keyboard.down('f');
          await page.waitForTimeout(940);
          await page.keyboard.up('d');
          await page.waitForTimeout(600);
          await page.keyboard.up('f');
          await hit('heavy');
          await page.waitForTimeout(350);
          await shot(series+'-hit');
          if(!idx&&record){
            for(let k=0;k<4&&!await page.locator('#screen[inert]').count();k++){
              await hit('special');await page.waitForTimeout(510);
              await page.keyboard.down('d');await page.keyboard.down('f');
              await page.waitForTimeout(420);
              await page.keyboard.up('d');await page.waitForTimeout(460);
              await page.keyboard.up('f');await hit('heavy');await page.waitForTimeout(480);
              await hit('dash');await page.waitForTimeout(310);
            }
            await page.waitForTimeout(1300);
          }
          actions.push(['end-'+series,Date.now()-started]);
          if(idx<2)await page.reload();
        }
      } finally{
        const video=page.video();
        await context.close();
        if(record){
          await video.saveAs(path.join(dir,name+'.webm'));
          await video.delete();
        }
        fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify({name,width,height,actions,errors},null,2));
      }
      console.log(name,actions,errors);
      assert.deepEqual(errors,[]);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
