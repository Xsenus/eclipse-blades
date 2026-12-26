'use strict';
// Selected panoramas should be ready before the fight, but a swipe, a failed
// speculative fetch or a change of mind must never break the selection.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=process.env.WEBKIT==='1'?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const log=await p.evaluate(async()=>{
      const calls=[],fetchImage=window.fetch;
      let fail=false;
      window.fetch=(url,...rest)=>{
        if (/^assets\/a\d+\.webp$/.test(url)) {
          calls.push(url);
          if (fail) return Promise.resolve(new Response(null,{status:503}));
        }
        return fetchImage(url,...rest);
      };
      const wait=()=>new Promise(resolve=>setTimeout(resolve,450));
      const network=value=>Object.defineProperty(navigator,'connection',{value,configurable:true});
      activate('versus');
      activate('arena');
      await wait();
      for (const type of [{saveData:true},{effectiveType:'slow-2g'},{effectiveType:'3g'}]) {
        network(type);
        activate('stage:2');
        await wait();
      }
      network({effectiveType:'4g'});
      activate('stage:1');
      activate('select');
      await wait();
      if (calls.length) throw Error('Unexpected speculation '+calls);
      activate('arena');
      for (const i of [2,3,1,4]) activate('stage:'+i);
      await wait();
      const old=art[arenas[4].art];
      await old.decode();
      activate('stage:3');
      if (old.width || art[arenas[4].art]) throw Error('Previous panorama was not released');
      fail=true;
      await wait();
      if (art[arenas[3].art]) throw Error('Failed load is still cached');
      fail=false;
      await launch();
      if (dialog || view!=='fight' || match.arena!==3) throw Error('Launch did not retry');
      home();
      activate('versus');
      activate('arena');
      activate('stage:2');
      await wait();
      const prepared=art[arenas[2].art];
      await prepared.decode();
      const layer=prepared.layer;
      if (!layer?.width) throw Error('Margins not prepared with the selected arena');
      await launch();
      if (backdrop.firstElementChild!==layer) throw Error('Rebuilt margins at launch');
      if (view!=='fight' || art[arenas[2].art]!==prepared) throw Error('Discarded prepared map');
      return calls;
    });
    assert.deepEqual(log,[4,3,3,2].map(i=>'assets/a'+i+'.webp'));
    assert.deepEqual(errors,[]);
    console.log('Preload, connection, cancellation, retry and reuse OK');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
