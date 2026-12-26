'use strict';
// Run from the checkout used to deploy. By default compare with ./offline.json
// if present. OFFLINE_MANIFEST can name a different expected catalogue.
// OFFLINE_TAPES=1 also records and replays two training slots without a network.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const net=require('node:net');
const root=new URL(process.env.GAME_URL || 'http://127.0.0.1:4173/');
root.search=root.hash='';
root.pathname=root.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
const base=root.href;
const hero=process.env.OFFLINE_HERO || 'astra';
const stage=process.env.OFFLINE_ARENA || 'clouds';
const catalogue=process.env.OFFLINE_MANIFEST || (fs.existsSync('offline.json')?'offline.json':null);
const expected=catalogue?JSON.parse(fs.readFileSync(catalogue,'utf8')).version:null;
const errors=[];
const log=(...items)=>console.log(new Date().toISOString(),...items);

(async()=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'eclipse-public-'));
  let browser,page;
  // Chromium may run worker fetches and automatic update checks outside the
  // page's CDP target. An isolated loopback proxy rejects those too.
  const disconnected=net.createServer(socket=>socket.destroy());
  const start=async offline=>{
    if (offline) await new Promise(done=>disconnected.listen(0,'127.0.0.1',done));
    browser=await chromium.launchPersistentContext(profile,{
      executablePath:process.env.CHROMIUM || '/usr/bin/chromium',
      viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,
      proxy:offline ? {server:'http://127.0.0.1:'+disconnected.address().port,bypass:'<-loopback>'}:undefined
    });
    if (offline) await browser.setOffline(true);
    // Chromium can restore several tabs from the persistent profile. The
    // first one can be throttled to 1 Hz, skipping the entire opening cue.
    page=await browser.newPage();
    await page.bringToFront();
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{
      if (r.url().startsWith(base) && r.status()>=400 && !r.url().endsWith('favicon.ico'))
        errors.push(r.status()+' '+r.url());
    });
  };
  const tap=id=>page.locator('[data-do="'+id+'"]').first().tap();
  const savedVersion=()=>page.evaluate(async base=>{
    const prefix='eclipse-offline:'+base+'|';
    const state=await caches.match(base+'offline.json',{cacheName:prefix+'state'});
    if (!state) throw Error('Missing active snapshot');
    const info=await state.json();
    if (!info.name.startsWith(prefix+'files:')) throw Error('Wrong cache scope');
    const files=await caches.open(info.name);
    return {version:info.version,bytes:info.bytes,count:(await files.keys()).length,
      scope:(await navigator.serviceWorker.getRegistration())?.scope};
  },base);
  try {
    await start(false);
    log('Opening',base,'in an empty profile');
    const initial=await page.goto(base,{timeout:60000});
    assert.ok(initial.ok(),initial.statusText());
    assert.equal(page.url(),base,'Use the canonical Pages root as GAME_URL');
    assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
    const [catalogue]=await Promise.all([page.waitForResponse(base+'offline.json'),tap('offline')]);
    const manifest=await catalogue.json();
    const version=createHash('sha256').update(JSON.stringify(manifest.files)).digest('hex');
    assert.equal(version,manifest.version,'Invalid catalogue digest');
    if (expected) assert.equal(version,expected,'Unexpected deployed version');
    const info={version,bytes:manifest.bytes,count:manifest.files.length,scope:base};
    log('Saving',info);
    await tap('offline:save');
    await page.locator('.packBody').filter({hasText:/Игра сохранена|проверить снова|не удалась|не хватает памяти|изменились/i})
      .waitFor({timeout:180000});
    const message=await page.locator('.packBody').innerText();
    assert.match(message,/Игра сохранена/);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.deepEqual(await savedVersion(),info);
    await browser.close();
    log('Closed Chromium. Reopening with networking disabled');

    await start(true);
    const responses=new Map();
    page.on('response',r=>responses.set(r.url(),r));
    const launch=await page.goto(base,{waitUntil:'domcontentloaded',timeout:40000});
    assert.equal(launch.fromServiceWorker(),true,'Cold launch missed the worker');
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.deepEqual(await savedVersion(),info);
    const chosen=await page.evaluate(({hero,stage})=>{
      const h=heroIndex(hero),a=arenaIndex(stage);
      if (h<0 || a<0 || heroes[h].id!==hero || arenas[a].id!==stage)
        throw Error('Missing '+hero+' or '+stage+' in offline release');
      return {h,a,sheet:heroes[h].sheet,art:arenas[a].art};
    },{hero,stage});
    log('Cold root and catalogue verified. Starting',hero,stage);
    await tap('training');
    await tap('hero:'+chosen.h);
    await tap('arena');
    await tap('stage:'+chosen.a);
    await tap('battle');
    await page.waitForFunction(()=>view==='fight' && !dialog && match.clock>0);
    log('Fight running');
    // A dash leaves the player in a different position, even if background
    // timer throttling skips every intermediate frame of the animation.
    const startX=await page.evaluate(()=>match.f[0].x);
    await page.locator('.pad0 .dash').tap();
    await page.waitForFunction(x=>match.f[0].x>x+1,startX);
    const fight=await page.evaluate(()=>({
      hero:match.f[0].hero.id,stage:arenas[match.arena].id,
      loaded:ready(art[match.f[0].hero.sheet]) && ready(art[arenas[match.arena].art])
    }));
    assert.deepEqual(fight,{hero,stage,loaded:true});
    log('Checking response digests');
    for (const file of ['index.html','app.js','assets/'+chosen.sheet+'.webp','assets/'+chosen.art+'.webp']) {
      const response=file==='index.html'?launch:responses.get(base+file);
      assert.ok(response?.fromServiceWorker(),'Missing SW response for '+file);
      assert.equal(response.headers()['x-eclipse-hash'],manifest.files.find(f=>f.url===file).hash,file);
    }
    assert.deepEqual(errors,[]);
    log('Offline root, saved version, fresh fight and dash OK',fight,version);
    if (process.env.OFFLINE_TAPES==='1') {
      const setup=()=>page.evaluate(()=>[match.f[0].hero.id,match.f[1].hero.id,arenas[match.arena].id]);
      const fighters=await setup();
      const take=async (field,first,next)=>{
        await tap('newRecord');
        await page.waitForFunction(()=>match.recordPhase==='wait' && !dialog);
        const press=key=>page.locator('.pad0 [data-control="'+key+'"]').tap();
        await press(first);
        // Let the first strike recover. A tap in recovery can be filtered out.
        await page.waitForFunction(()=>match.recordPhase==='capture' && match.recordTick>=120);
        await press(next);
        await page.waitForFunction(key=>save[key]?.length===480,field);
        return page.evaluate(([key,a,b])=>{
          const t=save[key];
          if (!recordingInput(t[0])[a] || !t.slice(1).some(mask=>recordingInput(mask)[b]))
            throw Error('Missing touch in '+key);
          return t;
        },[field,first,next]);
      };
      await tap('pause');await tap('exercises');await tap('recording');
      const first=await take('recordTape','light','heavy');
      await tap('recording');await tap('recordSlot:1');
      const second=await take('recordTape2','heavy','light');
      assert.notDeepEqual(first,second);
      const verify=async index=>{
        await page.waitForFunction(()=>match?.recordPhase==='play' && match.f[0].hp<100);
        assert.deepEqual(await setup(),fighters);
        assert.deepEqual(await page.evaluate(()=>[navigator.onLine,save.recordSlot,match.recordSlot,save.recordTape,
          save.recordTape2,match.recordTape]),[false,index,index,first,second,index===0?first:second]);
      };
      const resume=async index=>{
        const response=await page.reload();
        assert.ok(response.fromServiceWorker());
        await tap('training');await tap('trainingReplay');
        await verify(index);
      };
      await resume(1);
      await tap('recording');await tap('recordSlot:0');await tap('playRecord');
      await verify(0);
      await resume(0);
      assert.deepEqual(await savedVersion(),info);
      assert.deepEqual(errors,[]);
      log('Offline command slots 1 and 2, switching back and reload OK',fighters);
    }
  } catch (error) {
    if (page && !page.isClosed()) console.error('Last state:',await page.evaluate(()=>({view,dialog,hidden:document.hidden,clock:match?.clock,intro:match?.intro,hero:match?.f[0].hero.id,action:match?.f[0].action,overlay:overlay.textContent})).catch(()=>''),errors);
    throw error;
  } finally {
    await browser?.close();
    if (disconnected.listening) disconnected.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
