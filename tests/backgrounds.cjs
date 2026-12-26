'use strict';
// Cold launch, overlap, retry and cancellation of full-size battle backgrounds.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[],requests=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>requests.push(r.url()));
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const path=await p.evaluate(async()=>{
      activate('versus');
      activate('arena');
      const name=arenas[arena].art;
      const url='assets/'+name+'.webp';
      const request=window.fetch;
      let resume;
      const slow=new Promise(resolve=>resume=resolve);
      window.fetch=async(key,opts)=>{
        if (key===url) await slow;
        return request(key,opts);
      };
      const first=launch(),second=launch();
      if (view!=='loading' || !canvas.hidden) throw Error('Displayed a partial fight');
      resume();
      await Promise.all([first,second]);
      window.fetch=request;
      const bg=battleImage(name),layer=backdrop.firstElementChild;
      if (view!=='fight' || !(bg instanceof ImageBitmap) || !(layer instanceof HTMLCanvasElement) ||
          layer.width!==Math.ceil(bg.width/24) || layer.height!==Math.ceil(bg.height/24)) throw Error('Arena did not share the download');
      await launch();
      if (battleImage(name)!==bg || backdrop.firstElementChild!==layer) throw Error('Rematch decoded a second arena');
      return url;
    });
    assert.equal(requests.filter(url=>url.endsWith('/'+path)).length,1);
    await p.evaluate(async path=>{
      const bg=battleImage(arenas[arena].art),layer=backdrop.firstElementChild;
      const original=new Image();
      original.src=path;
      await original.decode();
      const c=document.createElement('canvas');
      c.width=original.naturalWidth;
      c.height=original.naturalHeight;
      const g=c.getContext('2d',{willReadFrequently:true});
      function pixels(image) {
        g.clearRect(0,0,c.width,c.height);
        g.drawImage(image,0,0);
        return g.getImageData(0,0,c.width,c.height).data;
      }
      const a=pixels(original),b=pixels(bg);
      if (a.some((v,i)=>v!==b[i])) throw Error('Arena pixels changed');
      const reduced=layer.getContext('2d').getImageData(0,0,layer.width,layer.height);
      if (!reduced.data.some(v=>v>0)) throw Error('Margin layer is blank');

      const request=window.fetch;
      let resume,signal;
      const slow=new Promise(resolve=>resume=resolve);
      arena=(arena+1)%arenas.length;
      const next=arenas[arena].art,url='assets/'+next+'.webp';
      window.fetch=async(key,opts)=>{
        if (key===url) {
          signal=opts.signal;
          await slow;
        }
        return request(key,opts);
      };
      const pending=launch();
      if (bg.width || layer.width) throw Error('Old bitmap or margin layer still live');
      back();
      if (!signal.aborted) throw Error('Loading continued after exit');
      resume();
      await pending;
      if (view!=='home' || dialog || art[next]) throw Error('Late arena reappeared');

      for (const response of [new Response(null,{status:503}),new Response('invalid WebP')]) {
        window.fetch=(key,opts)=>key===url ? Promise.resolve(response):request(key,opts);
        await launch();
        if (dialog!=='error' || art[next]) throw Error('Failed arena retained');
      }
      window.fetch=request;
      await launch();
      if (view!=='fight' || !ready(art[next])) throw Error('Retry failed');
    },path);
    assert.deepEqual(errors,[]);
    console.log('Arena pixels, single fetch, overlapping launches, rematch, release, cancellation and retry OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
