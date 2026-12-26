'use strict';
// Serve a local build under a simulated domain with the shared account script.
// Every URL is intercepted. No requests can reach the public game or live API.
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const assert=require('node:assert/strict');
const base='https://eclipse.xsenplay.ru/';
const sync=readFileSync(process.env.XSEN_SYNC);
const dir=resolve(process.env.XSEN_BUILD);
const index=readFileSync(join(dir,'index.html'),'utf8').replace('<script type="module" crossorigin src="','<script defer src="/xplay/sync.js" data-entry="');
assert.ok(index.includes('data-entry="./assets/'));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  const account={id:1000,handle:'QA'};
  let revision=0,payload={};
  try {
    for(const [width,height,connected] of [[1366,768,false],[390,844,true],[320,568,true]]){
      const c=await browser.newContext({viewport:{width,height},hasTouch:width<650,isMobile:width<650,
        reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'});
      const p=await c.newPage();
      p.setDefaultTimeout(22000);
      const errors=[];
      p.on('requestfailed',r=>{if(r.failure().errorText!=='net::ERR_ABORTED')errors.push([r.failure().errorText,r.url()]);});
      p.on('pageerror',e=>errors.push(e.message.slice(0,210)));
      p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
      await c.route('**/*',async route=>{
        const req=route.request(), u=new URL(req.url());
        if(u.hostname==='xsenplay.ru'&&u.pathname.startsWith('/xp-api/')){
          if(u.pathname.endsWith('/save')){
            const body=req.postDataJSON();
            assert.equal(body.revision,revision);
            assert.equal(connected,true);
            assert.equal(body.id,account.id);
            assert.deepEqual(Object.keys(body.payload),['eclipse-v1']);
            payload=body.payload;
            revision++;
          }
          return route.fulfill({json:{account:connected?account:null,revision,payload,keys:['eclipse-v1']},
            headers:{'Access-Control-Allow-Origin':new URL(base).origin,'Access-Control-Allow-Credentials':'true'}});
        }
        if(u.origin===new URL(base).origin){
          if(u.pathname==='/xplay/sync.js')return route.fulfill({contentType:'text/javascript',body:sync});
          if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:index});
          if(/^\/(assets\/[\w.\/-]+|manifest.webmanifest)$/.test(u.pathname)&&!u.pathname.includes('..')){
            return route.fulfill({path:join(dir,u.pathname.slice(1))});
          }
        }
        errors.push('Unexpected request '+u.href);
        return route.abort();
      });
      await p.goto(base);
      const button=name=>p.getByRole('button',{name,exact:true});
      await button('Кампания').waitFor();
      if(width===320) await button('Включить звук').waitFor();
      else await button('Выключить звук').click();
      await p.waitForTimeout(1300);
      if(connected)assert.equal(JSON.parse(payload['eclipse-v1']).muted,true);
      await p.reload();
      await button('Включить звук').waitFor();
      await p.goto(base+'#trials/nocturne');
      await p.getByRole('button',{name:/На закате/}).click();
      await p.locator('.battleTools').waitFor();
      await p.waitForTimeout(1800);
      await p.keyboard.press('h');
      await p.waitForTimeout(900);
      await p.keyboard.press('Escape');
      await button('Продолжить').waitFor();
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if(width===390&&process.env.PROMO)await p.screenshot({path:join(process.env.PROMO,'phone-pause.jpg'),quality:94});
      await button('Продолжить').click();
      await p.keyboard.press('Escape');
      await p.locator('#overlay').getByRole('button',{name:'Главное меню',exact:true}).click();
      await button('Кампания').waitFor();
      assert.deepEqual(errors,[]);
      console.log({width,height,revision,errors});
      await c.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
