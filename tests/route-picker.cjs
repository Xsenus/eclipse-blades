'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/route-picker.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568},deviceScaleFactor:2});
    p.setDefaultTimeout(10000);
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[],images=new Set(),url=process.env.GAME_URL||'http://127.0.0.1:4173/';
    p.on('pageerror',err=>errors.push(err.message));
    p.on('request',r=>{if (r.url().endsWith('.webp')) images.add(r.url());});
    const control=id=>p.locator('[data-do="'+id+'"]');
    const tap=id=>control(id).first().tap();
    const field=p.locator('.routePicker input');
    const active=()=>p.evaluate(()=>document.activeElement.dataset.do);
    const state=()=>p.evaluate(()=>[view,route.id,save.trialRoute,save.storm]);
    const shot=async label=>{
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/routes-'+label+'.png',scale:'css'});
    };
    async function size(width,height) {
      const insets=wk?{}:width<height?{top:44,bottom:34}:{left:47,right:47,bottom:21};
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(async()=>{
        await document.fonts.ready;
        if (dialog) await Promise.all($('.routePicker').getAnimations().map(a=>a.finished));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      });
      const bad=await p.evaluate(({left=0,right=0,top=0,bottom=0})=>{
        const selector=dialog?'.routePicker input,.routePicker .round,#routeMatches button:first-child':'footer button';
        return [...document.querySelectorAll(selector)].filter(el=>{
          const r=el.getBoundingClientRect();
          return r.width<44 || r.height<44 || r.left<left-1 || r.right>innerWidth-right+1 ||
            r.top<top-1 || r.bottom>innerHeight-bottom+1 || el.scrollWidth>el.clientWidth+1 ||
            !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(el=>[el.dataset.do||el.tagName,el.getBoundingClientRect().toJSON()]);
      },insets);
      assert.deepEqual(bad,[],width+'×'+height+' '+JSON.stringify(bad));
    }
    const grades={spark:2,breeze:1,surf:2,mirror:2,zenith:2};
    await p.goto(url);
    await p.evaluate(storm=>{
      save.muted=true;save.storm=storm;save.trialRoute='masks';persist();
    },grades);
    await p.goto(url+'#trials/prism');
    await p.waitForSelector('.routeKey');
    await size(320,568);
    await shot('menu');
    const old=await state();
    const before=[...images];
    await tap('findRoute');
    await size(320,568);
    await shot('portrait');
    assert.deepEqual(old,['storm','prism','masks',grades]);
    assert.equal(await field.inputValue(),'');
    assert.ok(await field.evaluate(el=>el===document.activeElement));
    const list=p.locator('#routeMatches button');
    const count=await p.evaluate(()=>trialRoutes.length);
    assert.ok(count>=25);
    assert.equal(await list.count(),count);
    assert.equal(await list.first().getAttribute('data-do'),'pickRoute:prism');
    assert.equal(await list.nth(1).getAttribute('data-do'),'pickRoute:storm');
    assert.match(await control('pickRoute:storm').getAttribute('aria-label'),/пройдено 2 из 3, звёзд 1 из 3/);
    assert.equal(await control('pickRoute:tide').locator('.routeScore').innerText(),'3/3');
    assert.deepEqual(await p.evaluate(()=>{
      const input=$('.routePicker input');
      return trialRoutes.filter(r=>{
        input.value=r.title.toUpperCase().replaceAll('Ё','Е');
        input.dispatchEvent(new Event('input'));
        return $('#routeMatches button')?.dataset.do!=='pickRoute:'+r.id;
      }).map(r=>r.id);
    }),[]);
    assert.deepEqual([...images],before,'search should not fetch art for other series');
    for (const query of ['КРИСТАЛЛ','Сердце Кристалла','Амета','Оникс','Аметистовый грот','Нефритовые террасы']) {
      await field.fill(query);
      assert.equal(await list.first().getAttribute('data-do'),'pickRoute:prism',query);
    }
    for (const query of ['Сад великанов','Мирабель','Рубин','Озеро лотосов','Золотой улей']) {
      await field.fill(query);
      assert.equal(await list.first().getAttribute('data-do'),'pickRoute:bloom',query);
    }
    await field.fill('нет совпадений');
    await field.press('Enter');
    assert.equal(await list.count(),0);
    await field.fill('Прилив');
    assert.equal(await list.first().getAttribute('data-do'),'pickRoute:tide');
    await field.fill('ШЕЛКОВЫЙ след');
    assert.equal(await list.first().getAttribute('data-do'),'pickRoute:masks');
    await field.fill('Вега');
    assert.equal(await control('pickRoute:orbit').count(),1);
    await field.fill('Вершина Олимпа');
    assert.match(await control('pickRoute:olympus').innerText(),/Вершина Олимпа/);
    await field.fill('ЗВЕЗДНЫЙ рубеж');
    await size(568,320);
    await shot('wide');
    assert.equal(await field.inputValue(),'ЗВЕЗДНЫЙ рубеж');
    await field.press('Escape');
    assert.deepEqual(await state(),old);
    assert.equal(await active(),'findRoute');
    await size(568,320);
    await shot('wide-menu');
    await tap('findRoute');
    await field.fill('орбита');
    await size(844,202);
    await field.press('Enter');
    assert.deepEqual(await state(),['storm','orbit','orbit',grades]);
    assert.equal(await active(),'route:orbit');
    await size(844,390);
    await tap('findRoute');
    await size(390,844);
    await shot('tall');
    await tap('pickRoute:storm');
    assert.deepEqual(await state(),['storm','storm','storm',grades]);
    assert.equal(await p.locator('.trial.current').getAttribute('data-do'),'trial:2');
    await p.reload();await tap('storm');
    assert.deepEqual(await state(),['storm','storm','storm',grades]);
    await tap('findRoute');await tap('close');
    await tap('findRoute');await field.fill('Битва поваров');await tap('pickRoute:kitchen');
    assert.equal(await p.locator('.trial:disabled').count(),2);
    await tap('trial:0');await p.waitForSelector('.battleTools');
    assert.equal(await p.evaluate(()=>match.trial.id),'spice');
    assert.deepEqual(errors,[]);
    console.log(wk?'WebKit':'Chromium',count,'series, progress, search, rotation, saved route and battle OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
