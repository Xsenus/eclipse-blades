'use strict';
// Render the game's original artwork in each catalog viewport without text or UI.
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const source=path.resolve(__dirname,'../assets'), dir=path.resolve(process.env.PROMO);
fs.mkdirSync(dir,{recursive:true});
const shots=[
  ['cover',800,470,'cover.webp','right center'],
  ['snippet-1120',1120,630,'cover.webp','center'],
  ['social',1200,630,'cover.webp','center 38%'],
  ['hero-desktop',1560,520,'cover.webp','center 36%'],
  ['hero-mobile',1400,1400,'cover.webp','right center'],
  ...[576,278,150].map((n,i)=>[['universal','catalog','small'][i]+'-'+n,n,n,'icons/reina-512.png','center'])
];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const page=await browser.newPage({deviceScaleFactor:1});
    for(const [slot,width,height,name,position] of shots){
      await page.setViewportSize({width,height});
      await page.goto(pathToFileURL(path.join(source,name)).href);
      await page.evaluate(async position=>{
        const photo=document.images[0];
        await photo.decode();
        document.body.style.cssText='margin:0;padding:0';
        photo.style.cssText='display:block;width:100vw;height:100vh;object-fit:cover';
        photo.style.objectPosition=position;
      },position);
      const file=path.join(dir,slot+'.png');
      await page.screenshot({path:file});
      console.log(slot,width,height,fs.statSync(file).size);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
