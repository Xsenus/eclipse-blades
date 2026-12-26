'use strict';
// Verify decoded pixels, rematch reuse, late completions and the two fallbacks.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[],requests=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if (/\/f\d+\.webp$/.test(r.url())) requests.push(r.url());});
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const size=await p.evaluate(async()=>{
      activate('versus');
      activate('arena');
      await Promise.all(fighterArtKeys().map(key=>loadArt(key).decode()));
      await launch();
      const first=match.f.map(p=>sheetImage(p.hero));
      await launch();
      return first.map((image,i)=>[image.width,image.height,image instanceof ImageBitmap,image===sheetImage(match.f[i].hero)]);
    });
    assert.deepEqual(size,Array(2).fill([1536,1536,true,true]));
    assert.equal(requests.length,2);
    await p.evaluate(async()=>{
      const hero=match.f[0].hero;
      const sheet=sheetImage(hero);
      const original=new Image();
      original.src='assets/'+hero.sheet+'.webp';
      await original.decode();
      const c=document.createElement('canvas');
      c.width=sheet.width;
      c.height=sheet.height;
      const g=c.getContext('2d',{willReadFrequently:true});
      function pixels(image) {
        g.clearRect(0,0,c.width,c.height);
        g.drawImage(image,0,0);
        return g.getImageData(0,0,c.width,c.height).data;
      }
      const a=pixels(original),b=pixels(sheet);
      if (a.some((v,i)=>v!==b[i])) throw Error('Sprite pixels changed');

      home();
      keepArt(new Set());
      if (sheet.width) throw Error('Previous pair still allocated');
      const decode=window.createImageBitmap;
      let release,started;
      const wait=new Promise(resolve=>release=resolve);
      const result=new Promise(resolve=>started=resolve);
      window.createImageBitmap=async blob=>{
        const image=await decode(blob);
        started(image);
        await wait;
        return image;
      };
      const pending=loadArt(hero.sheet).decode();
      const late=await result;
      keepArt(new Set());
      window.createImageBitmap=decode;
      const newer=loadArt(hero.sheet);
      release();
      await Promise.all([pending,newer.decode()]);
      if (late.width || !ready(newer) || art[hero.sheet]!==newer) throw Error('Stale bitmap escaped');
      keepArt(new Set());
      for (const fallback of [undefined,async()=>{throw Error('WebP unsupported by bitmap decoder');}]) {
        window.createImageBitmap=fallback;
        activate('versus');
        activate('arena');
        await launch();
        if (view!=='fight' || !match.f.every(p=>sheetImage(p.hero) instanceof HTMLImageElement))
          throw Error('Could not start with image fallback');
        drawFight();
        home();
        keepArt(new Set());
      }
      window.createImageBitmap=decode;
      const request=window.fetch;
      window.fetch=(url,options)=>url==='assets/'+hero.sheet+'.webp' ?
        Promise.resolve(new Response(null,{status:503})) : request(url,options);
      activate('versus');
      activate('arena');
      await launch();
      if (dialog!=='error') throw Error('No error for a missing sheet');
      window.fetch=request;
      await launch();
      if (view!=='fight' || !ready(art[hero.sheet])) throw Error('Failed sheet was not retried');
    });
    assert.deepEqual(errors,[]);
    console.log('Identical 1536×1536 sprites, one fetch per sheet, rematch, release, stale bitmap fallbacks and retry OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
