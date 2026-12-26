'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/previews.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({
      viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2
    });
    page.setDefaultTimeout(8000);
    const assets=new Set(),errors=[];
    page.on('request',r=>assets.add(new URL(r.url()).pathname.split('/assets/')[1]));
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await page.evaluate(async()=>{await document.fonts.ready;});
    assert.ok(assets.has('cover-phone.webp') && !assets.has('cover.webp'));
    assert.ok(assets.has('inter-ui.ttf') && !assets.has('inter.ttf'));

    // In the same event turn, so this also works on a slow CI runner.
    const portraits=await page.evaluate(()=>{
      activate('versus');
      for (let i=1;i<heroes.length;i++) activate('hero:'+i);
      return heroes.map(h=>h.portrait+'.webp');
    });
    await page.waitForFunction(last=>{
      const img=document.querySelector('.profile img');
      return img.src.endsWith('/assets/'+last) && img.complete && img.naturalWidth>0;
    },portraits.at(-1));
    assert.deepEqual(portraits.filter(p=>assets.has(p)),[portraits.at(-1)]);
    await page.waitForFunction(()=>pendingDraw===null);

    const maps=await page.evaluate(async()=>{
      activate('arena');
      for (let i=1;i<arenas.length;i++) activate('stage:'+i);
      await Promise.all([...document.querySelectorAll('.maps img')].map(img=>img.decode()));
      return arenas.map(a=>({thumb:a.thumb+'.webp',full:a.art+'.webp'}));
    });
    for (const {thumb,full} of maps) {
      assert.ok(assets.has(thumb),thumb);
      if (full!==maps.at(-1).full) assert.ok(!assets.has(full),full);
    }
    await page.waitForFunction(()=>fighterArtKeys().every(key=>art[key] && ready(art[key])));
    await page.waitForFunction(()=>art[arenas[arena].art] && ready(art[arenas[arena].art]));
    assert.deepEqual(maps.filter(m=>assets.has(m.full)),[maps.at(-1)]);
    await page.evaluate(()=>launch());
    await page.waitForFunction(()=>view==='fight' && match.clock>0 && ready(art[arenas[arena].art]));
    assert.deepEqual(maps.filter(m=>assets.has(m.full)),[maps.at(-1)]);

    // Losing visibility stops scheduled rendering and keeps the match paused.
    const paused=await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      return {dialog,clock:match.clock,pendingDraw};
    });
    assert.equal(paused.pendingDraw,null);
    assert.equal(paused.dialog,'pause');
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await page.evaluate(()=>match.clock),paused.clock);
    await page.keyboard.press('Escape');
    await page.waitForFunction(clock=>!dialog && match.clock>clock,paused.clock);
    // Traverse the entire catalog without retaining every decoded atlas.
    const cache=await page.evaluate(async()=>{
      let peak=0;
      const seen=new Set();
      mode='versus';
      for (let i=0;i<arenas.length;i++) {
        ids=[i%heroes.length,(i+1)%heroes.length];
        arena=i;
        await launch();
        if (view!=='fight') throw Error('Failed to load '+arenas[i].name);
        const images=Object.entries(art);
        for(const [key] of images) seen.add(key);
        peak=Math.max(peak,images.length);
        if(!images.every(([,image])=>ready(image))) throw Error('Incomplete image');
      }
      const current={...art};
      await launch();
      return {peak,seen:seen.size,reused:Object.keys(current).every(k=>current[k]===art[k])};
    });
    assert.equal(cache.peak,5);
    assert.ok(cache.seen>cache.peak);
    assert.equal(cache.reused,true);
    console.log('Battle cache',cache);
    assert.deepEqual(errors,[]);
    console.log('Mobile font, fast selection, full fight art, background pause and resume OK');
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
