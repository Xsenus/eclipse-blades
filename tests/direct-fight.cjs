'use strict';
// Compare a cold chapter-1 checkpoint with and without the known thumbnail widths.
// GAME_URL=http://127.0.0.1:4173/ RUNS=3 node tests/direct-fight.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.GAME_URL || 'http://127.0.0.1:4173/';
const runs=Number(process.env.RUNS || 1);
assert.ok(Number.isInteger(runs) && runs>0);
const errors=[];
async function open(browser,deviceScaleFactor) {
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor,isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);
  return p;
}
async function measure(browser,known,dpr=2) {
  const p=await open(browser,dpr);
  try {
    await p.evaluate(async known=>{
      // No visit to the character picker. This is the first battle after a reload.
      if (!known) portraitSizes.clear();
      save.started=true;
      save.resume={chapter:0,line:0,battle:true};
      activate('story');
      await document.fonts.ready;
      await Promise.all([...document.images].map(im=>im.decode()));
    },known);
    if (process.env.SLOW) {
      const cdp=await p.context().newCDPSession(p);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:1500000,uploadThroughput:500000});
    }
    const sample=await p.evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      performance.clearResourceTimings();
      const start=performance.now();
      activate('continue');
      if (view!=='loading') throw Error('Did not resume chapter 1 at the checkpoint');
      while (view==='loading' && !dialog && performance.now()-start<12000) await frame();
      if (view!=='fight' || match.mode!=='story') throw Error('Direct fight failed');
      await frame();
      const ms=performance.now()-start;
      const files=performance.getEntriesByType('resource').filter(r=>/\/[afp]\d+\.webp$/.test(r.name));
      const portraits=files.filter(r=>/\/p\d+\.webp$/.test(r.name));
      const bytes=rows=>rows.reduce((n,row)=>n+row.encodedBodySize,0);
      const pair=match.f.map(p=>fightPortrait(p.hero));
      await launch();
      if (match.f.some((p,i)=>fightPortrait(p.hero)!==pair[i])) throw Error('Lost portrait on rematch');
      return {ms,bytes:bytes(files),portraits:bytes(portraits),paths:portraits.map(r=>r.name.split('/assets/')[1]).sort()};
    });
    const prefix=known && dpr===2?'thumbs/':'';
    assert.deepEqual(sample.paths,[prefix+'p0.webp',prefix+'p1.webp']);
    assert.ok(sample.portraits>0);
    await p.setViewportSize({width:844,height:390});
    await p.evaluate(()=>{
      resize();
      for (const f of match.f) {
        if (fightPortrait(f.hero).naturalWidth<canvas.width*189/1280*504/500) throw Error('Upscaled banner after rotation');
        f.action='special';f.time=.25;
      }
      drawFight();
    });
    return sample;
  } finally {await p.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const pair=[[],[]];
    for(let i=0;i<runs;i++) for(const known of i%2?[1,0]:[0,1])
      pair[known].push(await measure(browser,known));
    const median=rows=>rows.map(r=>Math.round(r.ms)).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
    const [full,small]=pair.map(rows=>rows[0]);
    assert.ok(small.portraits<full.portraits);
    assert.equal(full.bytes-small.bytes,full.portraits-small.portraits);
    console.table(pair.map(rows=>({files:rows[0].paths.join(', '),portraits:rows[0].portraits,
      fightWebP:rows[0].bytes,medianMs:median(rows),runs})));
    await measure(browser,true,3);
    const p=await open(browser,2);
    await p.evaluate(async()=>{
      for (const {portrait} of heroes) {
        if (!portraitSizes.has(portrait)) continue;
        const image=new Image();
        image.src='assets/thumbs/'+portrait+'.webp';
        await image.decode();
        if (image.naturalWidth!==portraitSizes.get(portrait) || image.naturalHeight!==image.naturalWidth)
          throw Error('Update preview dimensions for '+portrait);
      }
      // A future hero with no known dimensions always gets the full artwork.
      const unknown=heroes[ids[0]].portrait;
      portraitSizes.delete(unknown);
      if (!fighterArtKeys().includes(unknown)) throw Error('Guessed an unknown portrait size');
      activate('storm');
      const t=route.stages[0];
      ids=[heroIndex(t.player),heroIndex(t.enemy)];
      const rival=heroes[ids[1]].portrait;
      if (!fighterArtKeys().includes(rival)) throw Error('Did not reuse rival card');
    });
    assert.deepEqual(errors,[]);
    console.log('Preview sizes, DPR 2 and 3, rotation, trial card and rematch OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
