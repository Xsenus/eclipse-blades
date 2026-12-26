'use strict';
// node tests/install.cjs (local Pages-style subpath), or GAME_URL=https://host/eclipse-blades/ node tests/install.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const prefix='/eclipse-blades/';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png',
  '.ttf':'font/ttf','.webp':'image/webp','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const name=pathname.slice(prefix.length)||'index.html';
  const type=types[path.extname(name)];
  if (!pathname.startsWith(prefix)||!type) return res.writeHead(404).end();
  fs.readFile(path.join(__dirname,'..',name),(error,body)=>{
    if (error) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':type});
    res.end(body);
  });
});
(async()=>{
  let context;
  try {
    if (!process.env.GAME_URL) await new Promise(done=>server.listen(0,'127.0.0.1',done));
    const base=new URL(process.env.GAME_URL || 'http://127.0.0.1:'+server.address().port+prefix).href;
    // A temporary, non-incognito profile lets Chromium evaluate installation criteria.
    context=await chromium.launchPersistentContext('',{
      headless:true,executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
      viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true
    });
    const page=context.pages()[0],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if (r.status()>=400) errors.push(r.url()+' '+r.status());});
    const cdp=await context.newCDPSession(page);
    await cdp.send('Page.enable');
    await page.goto(base);
    const {url,errors:issues,manifest,data}=await cdp.send('Page.getAppManifest');
    assert.deepEqual(issues,[]);
    assert.equal(url,new URL('manifest.webmanifest',base).href);
    for (const field of ['id','scope','startUrl']) assert.equal(manifest[field],base,field);
    assert.equal(manifest.display,'kStandalone');
    assert.equal(manifest.orientation,'ANY');
    assert.equal(manifest.name,'Клинки затмения');
    const {installabilityErrors}=await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors,[]);
    const config=JSON.parse(data);
    assert.ok(config.icons.some(icon=>icon.purpose.split(' ').includes('maskable')));
    const icons=await page.evaluate(async ({config,url})=>{
      const items=config.icons.map(icon=>[new URL(icon.src,url).href,icon.sizes]);
      for (const rel of ['apple-touch-icon','icon']) {
        const link=document.querySelector('link[rel="'+rel+'"]');
        items.push([link.href,link.sizes.value]);
      }
      return Promise.all(items.map(async ([src,size])=>{
        const img=new Image();
        img.src=src;
        await img.decode();
        if (size!==img.naturalWidth+'x'+img.naturalHeight) throw Error('Wrong icon size '+src);
        return img.naturalWidth;
      }));
    },{config,url});
    assert.deepEqual(icons.sort((a,b)=>a-b),[32,180,192,512]);
    console.log(manifest.startUrl,'installability OK',icons);

    await page.goto(manifest.startUrl);
    for (const [width,height] of [[320,568],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      const sizes=await page.evaluate(async()=>{
        await document.fonts.ready;
        return [...document.querySelectorAll('.menu nav button')].map(button=>{
          const text=button.querySelector('span');
          const r=button.getBoundingClientRect(),t=text.getBoundingClientRect();
          const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if (!button.contains(target)||t.left<0||t.right>innerWidth||t.top<0||t.bottom>innerHeight||
            t.width>r.width||t.height>r.height) throw Error('Menu item clipped or blocked: '+button.innerText);
          return parseFloat(getComputedStyle(text).fontSize);
        });
      });
      assert.ok(sizes.length>=5);
      console.log(width+'×'+height,'menu OK, smallest label',Math.min(...sizes).toFixed(1),'px');
    }
    const tap=id=>page.locator('[data-do="'+id+'"]').first().tap();
    await tap('training');
    await tap('arena');
    await tap('battle');
    await page.waitForSelector('.battleTools');
    await page.locator('.pad0 .jump').tap();
    await page.waitForFunction(()=>match.f[0].y>0);
    await tap('pause');
    await page.waitForSelector('.panel.pause');
    assert.deepEqual(errors,[]);
    console.log('Launch, jump and pause OK');
  } finally {
    await context?.close();
    if (server.listening) server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
