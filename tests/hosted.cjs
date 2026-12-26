'use strict';
// The origin contains unpacked yandex/, vk/ and android/ builds from release.py.
// SDK calls stay in this browser and only touch the in-memory test profile.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const root = new URL(process.env.GAME_URL || 'http://127.0.0.1:18946/');
const fakeYa = () => {
  window.YaGames = {async init(){
    const log=window.sdkLog, events=window.sdkEvents;
    log.push('init');
    return {
      on(k, listener){events[k]=listener;},
      features:{
        LoadingAPI:{ready(){log.push('ready');}},
        GameplayAPI:{start(){log.push('play');},stop(){log.push('stop');}}
      },
      async getPlayer(){return {
        getUniqueID(){return 'anonymous-session-101';},
        async getData(){log.push('load');return JSON.parse(sessionStorage.getItem('cloud')||'{}');},
        async setData(data){log.push('save');sessionStorage.setItem('cloud',JSON.stringify(data));}
      };}
    };
  }};
};
const fakeBridge = () => {
  window.vkBridge = {
    subscribe(fn){window.sdkEvents.bridge=type=>fn({detail:{type}});},
    async send(method, params){
      const log=window.sdkLog;
      if(method==='VKWebAppInit'){log.push('init');return {result:true};}
      if(method==='VKWebAppStorageGet'){
        log.push('load');
        const key=params.keys[0];
        return {keys:[{key,value:sessionStorage.getItem(key)||''}]};
      }
      if(method==='VKWebAppStorageSet'){
        log.push('save');
        sessionStorage.setItem(params.key,params.value);
        return {result:true};
      }
      throw Error('Unsupported call '+method);
    }
  };
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    for(const target of ['yandex','vk','ok','android']){
      const client=target==='ok'?'vk':target;
      const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(18000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      await page.addInitScript(()=>{window.sdkLog=[];window.sdkEvents={};});
      await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin!==root.origin){errors.push(url.href);return route.abort();}
        if(url.pathname==='/sdk.js' || url.pathname.includes('vk-bridge-')){
          const fn=client==='yandex'?fakeYa:fakeBridge;
          return route.fulfill({contentType:'text/javascript',body:'('+fn.toString()+')();'});
        }
        return route.continue();
      });
      const url=new URL(client+'/',root);
      if(client==='vk')url.search='?vk_client='+target+'&vk_user_id=101';
      await page.goto(url.href);
      const sound=page.getByRole('button',{name:'Выключить звук'});
      await sound.tap();
      if(client!=='android'){
        await page.waitForFunction(()=>window.sdkLog.includes('save'));
        const key=target==='yandex'?'cloud':'eclipse_'+target;
        const raw=await page.evaluate(k=>sessionStorage.getItem(k),key);
        const state=JSON.parse(target==='yandex'?JSON.parse(raw).eclipseProgress:raw);
        assert.equal(state.muted,true);
        await page.evaluate(()=>localStorage.clear());
      }
      await page.reload();
      await page.getByRole('button',{name:'Включить звук'}).waitFor();
      await page.goto(url.href+'#trials/nocturne');
      await page.locator('[data-do="trial:0"]').tap();
      await page.locator('.battleTools').waitFor();
      if(client==='yandex')await page.evaluate(()=>window.sdkEvents.game_api_pause());
      else if(client==='vk')await page.evaluate(()=>window.sdkEvents.bridge('VKWebAppViewHide'));
      else await page.keyboard.press('Escape');
      await page.getByRole('button',{name:'Продолжить',exact:true,includeHidden:true}).waitFor({state:'attached'});
      if(client==='yandex')await page.evaluate(()=>window.sdkEvents.game_api_resume());
      else if(client==='vk')await page.evaluate(()=>window.sdkEvents.bridge('VKWebAppViewRestore'));
      await page.getByRole('button',{name:'Продолжить',exact:true}).tap();
      const log=await page.evaluate(()=>window.sdkLog);
      assert.deepEqual(errors,[]);
      if(client==='yandex')assert.deepEqual(log.slice(0,6),['init','load','ready','play','stop','play']);
      console.log(target,log,'saved, restored and resumed');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
