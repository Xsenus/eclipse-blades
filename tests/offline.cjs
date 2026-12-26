'use strict';
// node tests/offline.cjs — a real Pages-style path and a temporary browser profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),prefix='/eclipse-blades/';
const read=name=>fs.readFileSync(path.join(root,name));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png',
  '.ttf':'font/ttf','.webp':'image/webp','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json','.json':'application/json'};
// file: is disabled by policy in some Chromium builds. Exercise the real
// capability gate without relying on browser access to the local filesystem.
for (const protocol of ['file:','https:']) {
  const context={window:{isSecureContext:true},location:{protocol},navigator:{}};
  vm.runInNewContext(read('offline.js').toString(),context);
  assert.equal(context.window.offlineGame.available,false);
}
const original=JSON.parse(read('offline.json'));
for (const file of original.files) assert.equal(hash(read(file.url)),file.hash,'Regenerate offline.json for '+file.url);
const updated=JSON.parse(read('offline.json'));
const data2=Buffer.concat([read('data.js'),Buffer.from('\nconst releaseTwo=true;\n')]);
const app2=Buffer.concat([read('app.js'),Buffer.from('\nwindow.updated=releaseTwo;\n')]);
Object.assign(updated.files.find(f=>f.url==='data.js'),{hash:hash(data2),bytes:data2.length});
Object.assign(updated.files.find(f=>f.url==='app.js'),{hash:hash(app2),bytes:app2.length});
updated.version=hash(JSON.stringify(updated.files));
updated.bytes=updated.files.reduce((sum,f)=>sum+f.bytes,0);

let online=true,revision=1,stall=false,corrupt=false,unavailable=0;
const downloads=[];
const server=http.createServer((req,res)=>{
  if (!online) return req.socket.destroy();
  const url=new URL(req.url,'http://localhost');
  const name=url.pathname.slice(prefix.length)||'index.html';
  const type=types[path.extname(name)];
  if (!url.pathname.startsWith(prefix) || !type || !fs.existsSync(path.join(root,name))) return res.writeHead(404).end();
  const pack=url.searchParams.has('offline-pack');
  if (pack) downloads.push(name);
  if (pack && name==='data.js' && unavailable>0) {
    unavailable--;
    return res.writeHead(503,{'Cache-Control':'no-store'}).end();
  }
  if (pack && stall && name==='assets/a0.webp') return;
  let body=read(name);
  if (revision===2 && name==='offline.json') body=Buffer.from(JSON.stringify(updated));
  if (revision===2 && name==='data.js') body=data2;
  if (revision===2 && name==='app.js') {
    body=Buffer.from(app2);
    if (pack && corrupt) body[0]^=1; // Same length, wrong digest.
  }
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
  res.end(body);
});

(async()=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'eclipse-offline-'));
  const errors=[];
  let browser,p;
  async function start() {
    browser=await chromium.launchPersistentContext(profile,{
      executablePath:process.env.CHROMIUM||'/usr/bin/chromium',
      viewport:{width:320,height:568},deviceScaleFactor:2,isMobile:true,hasTouch:true
    });
    p=browser.pages()[0];
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    await browser.setOffline(!online);
  }
  const button=id=>p.locator('[data-do="offline'+(id?':'+id:'')+'"]');
  const tap=id=>button(id).tap();
  const status=pattern=>p.locator('.packBody').filter({hasText:pattern}).waitFor();
  const copy=()=>p.evaluate(()=>caches.keys());
  try {
    await new Promise(done=>server.listen(Number(process.env.OFFLINE_PORT||0),'127.0.0.1',done));
    const base='http://127.0.0.1:'+server.address().port+prefix;
    await start();
    await p.goto(base);
    assert.deepEqual(await copy(),[]);
    assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
    await p.evaluate(async()=>{
      localStorage.setItem('eclipse-v1',JSON.stringify({chapter:1,music:32}));
      await caches.open('eclipse-offline:'+location.origin+'/other/|files:keep');
    });
    const other=await copy();
    for (const [width,height] of [[320,568],[568,320],[390,844],[844,390]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(async()=>{
        await document.fonts.ready;
        for (const b of document.querySelectorAll('.menu button,.top button,.help')) {
          const r=b.getBoundingClientRect();
          if (r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight ||
              !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            throw Error('Menu blocked: '+b.dataset.do);
        }
      });
      await tap();
      await button('save').waitFor();
      const box=await p.locator('.panel.offline').boundingBox();
      assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height);
      await p.keyboard.press('Escape');
    }
    assert.deepEqual(downloads,[]);
    assert.deepEqual(await copy(),other);
    console.log('Opt-in only, menu and dialog fit 320/568/390/844');

    stall=true;
    await tap();await tap('save');
    await p.waitForFunction(()=>document.querySelector('.packBody progress')?.value>0);
    await tap('cancel');
    await status(/прервана/);
    assert.deepEqual(await copy(),other);
    stall=false;
    downloads.length=0;
    unavailable=1;
    await tap('save');
    await status(/Игра сохранена/);
    // A single transient 503 must not restart the pack or require another tap.
    assert.deepEqual(downloads.slice().sort(),[...original.files.map(f=>f.url),'data.js'].sort());
    console.log('Transient 503 retried just data.js; the first installation completed');
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).scope),base);
    assert.equal((await copy()).length,other.length+2);

    // A new Chromium process, with both the server and the browser offline.
    await browser.close();
    online=false;
    await start();
    await p.goto(base+'?launch=1',{waitUntil:'domcontentloaded'});
    assert.equal(await p.evaluate(()=>save.music),32);
    await p.evaluate(async()=>{
      activate('training');activate('hero:2');activate('arena');activate('stage:'+(arenas.length-1));
      await launch();
    });
    await p.waitForFunction(()=>view==='fight' && match.clock>0);
    assert.ok(await p.evaluate(()=>ready(art[arenas.at(-1).art])));
    const bytes=read('assets/theme.mp3');
    const request=range=>p.evaluate(async range=>{
      const r=await fetch('assets/theme.mp3',{headers:{Range:range}});
      return [r.status,r.headers.get('Content-Range'),Array.from(new Uint8Array(await r.arrayBuffer()))];
    },range);
    assert.deepEqual(await request('bytes=5-12'),[206,'bytes 5-12/'+bytes.length,[...bytes.subarray(5,13)]]);
    assert.deepEqual(await request('bytes=-3'),[206,'bytes '+(bytes.length-3)+'-'+(bytes.length-1)+'/'+bytes.length,[...bytes.subarray(-3)]]);
    assert.equal((await request('bytes='+bytes.length+'-'))[0],416);
    await p.waitForFunction(()=>music.battle.readyState>=1 && music.battle.duration>0);
    console.log('Cancellation, offline browser restart, new fight, audio and Range OK');

    online=true;revision=2;
    await browser.setOffline(false);
    await p.goto(base);
    // Revision 2 requires a new declaration. Going online must not leak
    // either updated script into the running installation.
    await p.waitForSelector('html.packUpdate');
    assert.equal(await p.evaluate(()=>window.updated),undefined);
    const pair=()=>p.evaluate(async()=>Promise.all(['data.js','app.js'].map(async file=>
      (await fetch(file)).headers.get('X-Eclipse-Hash'))));
    const hashes=manifest=>['data.js','app.js'].map(name=>manifest.files.find(f=>f.url===name).hash);
    assert.deepEqual(await pair(),hashes(original));
    for (const connected of [false,true]) {
      online=!connected;
      await browser.setOffline(!online);
      await p.goto(base,{waitUntil:'commit'});
      online=connected;
      await browser.setOffline(!online);
      await p.waitForSelector('.menu');
      assert.deepEqual(await pair(),hashes(original));
      assert.equal(await p.evaluate(()=>window.updated),undefined);
    }
    console.log('Saved build stays coherent through both network transitions');
    // Only app.js and data.js changed. A persistent 503 on the latter must
    // stop after three attempts and leave the active snapshot untouched.
    const working=await copy();
    downloads.length=0;
    unavailable=Infinity;
    await tap();await tap('save');await status(/Загрузка не удалась/);
    assert.deepEqual(downloads.slice().sort(),['app.js','data.js','data.js','data.js']);
    assert.deepEqual(await copy(),working);
    assert.deepEqual(await pair(),hashes(original));
    console.log('Persistent 503 stopped after three requests; previous copy intact');

    unavailable=0;corrupt=true;
    await tap('save');await status(/изменились/);
    assert.equal((await copy()).length,other.length+2);
    online=false;
    await browser.setOffline(true);
    await p.goto(base+'index.html',{waitUntil:'domcontentloaded'});
    assert.equal(await p.evaluate(()=>window.updated),undefined,'Bad update replaced working snapshot');

    online=true;corrupt=false;
    await browser.setOffline(false);
    downloads.length=0;
    await tap();await tap('save');await status(/Игра сохранена/);
    assert.deepEqual(downloads.sort(),['app.js','data.js']);
    await Promise.all([p.waitForEvent('load'),p.locator('.packBody [data-do="close"]').tap()]);
    assert.deepEqual(await pair(),hashes(updated));
    assert.equal(await p.evaluate(()=>window.updated),true);
    assert.equal((await copy()).length,other.length+2);
    online=false;
    await browser.setOffline(true);
    await p.goto(base);
    assert.equal(await p.evaluate(()=>window.updated),true);
    await tap();await tap('remove');await tap('delete');await status(/Копия удалена/);
    assert.deepEqual(await copy(),other);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('eclipse-v1')).music),32);
    assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
    assert.deepEqual(errors,[]);
    console.log('Manual update, integrity failure, offline rollback, incremental save and scoped removal OK');
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
