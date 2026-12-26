'use strict';
// Real picker UI and two tabs with a shared SDK profile. All requests are local.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = new URL(process.env.GAME_URL || 'http://127.0.0.1:18946/');

function fakeYandex() {
  window.YaGames = { async init() {
    return {
      async getPlayer() { return {
        getUniqueID(){ return '101'; },
        async getData(){ return {eclipseProgress:await window.profileRead()}; },
        async setData(data){ await window.profileWrite(data.eclipseProgress); }
      }; }
    };
  } };
}
function fakeVk() {
  window.vkBridge = {
    subscribe(){},
    async send(name, params) {
      if (name==='VKWebAppInit') return {result:true};
      if (name==='VKWebAppStorageGet') return {keys:[{key:params.keys[0],value:await window.profileRead()}]};
      if (name==='VKWebAppStorageSet') {
        await window.profileWrite(params.value);
        return {result:true};
      }
      throw Error(name);
    }
  };
}
async function check(browser, platform) {
  const yandex = platform==='yandex';
  const url = new URL(yandex ? 'yandex/' : 'vk/?vk_client='+platform+'&vk_user_id=101',root);
  const errors = [];
  let snapshot = {chapter:2,started:true,muted:false}, offline = false;
  let delayWrite = false, releaseWrite, requests = 0;
  const writes = [];
  const context = await browser.newContext({viewport:{width:1280,height:720}});
  context.setDefaultTimeout(24000);
  await context.exposeFunction('profileRead', () => {
    if (offline) throw Error('simulated load failure');
    return JSON.stringify(snapshot);
  });
  await context.exposeFunction('profileWrite', async value => {
    requests++;
    if (delayWrite) {
      delayWrite = false;
      await new Promise(resolve=>{ releaseWrite=resolve; });
    }
    snapshot = JSON.parse(value);
    writes.push(snapshot);
  });
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin !== root.origin) {
      errors.push(target.href);
      return route.abort();
    }
    if (target.pathname==='/sdk.js' || target.pathname.includes('vk-bridge-')) {
      return route.fulfill({contentType:'text/javascript',body:'('+(yandex?fakeYandex:fakeVk).toString()+')();'});
    }
    return route.continue();
  });
  const open = async () => {
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    await page.goto(url.href);
    await page.getByRole('button',{name:'Кампания',exact:true}).waitFor();
    return page;
  };
  const waitFor = async predicate => {
    const start=Date.now();
    while (!predicate() && Date.now()-start<15000) await new Promise(resolve=>setTimeout(resolve,100));
    assert.ok(predicate(),platform+' '+JSON.stringify(writes));
  };
  try {
    const picker = await open();
    await picker.getByRole('button',{name:'Дуэль с ИИ',exact:true}).click();
    const star = picker.locator('[data-do="favorite:hero"]');
    await star.waitFor();
    offline = true;
    const sleeping = await open();
    offline = false;
    // A second tab loads a newer chapter from another device and changes a
    // setting. The first tab must apply its favorite to that shared checkpoint.
    snapshot = {...snapshot,chapter:3};
    const other = await open();
    await other.getByRole('button',{name:'Выключить звук'}).click();
    await waitFor(()=>snapshot.muted);
    await picker.bringToFront();
    await star.click();
    await waitFor(()=>snapshot.favorites?.hero?.length===1);
    assert.equal(snapshot.chapter,3);
    assert.equal(snapshot.muted,true);
    await other.close();
    await picker.close();

    const before = writes.length;
    offline = true;
    const interrupted = await open();
    await interrupted.getByRole('button',{name:'Включить звук'}).click();
    await interrupted.close();
    assert.equal(writes.length,before);
    offline = false;
    const retry = await open();
    await retry.getByRole('button',{name:'Выключить звук'}).waitFor();
    await waitFor(()=>snapshot.muted===false);
    assert.equal(snapshot.chapter,3);
    assert.equal(snapshot.favorites.hero.length,1);
    await retry.evaluate(()=>localStorage.clear());
    await retry.close();
    const fresh = await open();
    await fresh.getByRole('button',{name:'Выключить звук'}).waitFor();
    await fresh.getByRole('button',{name:'Дуэль с ИИ',exact:true}).click();
    assert.equal(await fresh.locator('[data-do="favorite:hero"]').getAttribute('aria-pressed'),'true');
    // This tab failed its startup read at chapter 2. Its in-memory profile
    // predates both the new chapter and the favorite saved by other tabs.
    await fresh.close();
    await sleeping.bringToFront();
    await sleeping.getByRole('button',{name:'Выключить звук'}).click();
    await sleeping.close();
    const recovered = await open();
    await recovered.getByRole('button',{name:'Включить звук'}).waitFor();
    await waitFor(()=>snapshot.muted===true);
    assert.equal(snapshot.chapter,3);
    assert.equal(snapshot.favorites.hero.length,1);
    if (yandex) {
      // Hold a real Web Lock across two tabs, beyond the 5.5s read deadline.
      const next = await open();
      const start = requests;
      delayWrite = true;
      await recovered.bringToFront();
      await recovered.getByRole('button',{name:'Включить звук'}).click();
      await waitFor(()=>releaseWrite);
      await next.bringToFront();
      await next.getByRole('button',{name:'Дуэль с ИИ',exact:true}).click();
      await next.locator('[data-do="favorite:hero"]').click();
      await next.waitForTimeout(6100);
      assert.equal(requests,start+1);
      releaseWrite();
      await waitFor(()=>snapshot.favorites.hero.length===0);
      assert.equal(snapshot.chapter,3);
      assert.equal(snapshot.muted,false);
      assert.equal(requests,start+2);
    }
    assert.deepEqual(errors,[]);
    console.log(platform, 'chapter',snapshot.chapter,'favorites',snapshot.favorites.hero,
      'writes',writes.length,'stale settings, favorites, offline replay and fresh cloud load OK');
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try { for (const platform of ['yandex','vk','ok']) await check(browser,platform); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
