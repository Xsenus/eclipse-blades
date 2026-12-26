'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/catalog-jump.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const cdp=wk?null:await p.context().newCDPSession(p);
    const requests=new Set(),errors=[];
    p.setDefaultTimeout(6000);
    p.on('request',r=>requests.add(r.url().split('/assets/')[1]));
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator('[data-do="'+id+'"]').tap();
    const ready=n=>p.waitForFunction(n=>{
      const strip=$('#catalog'),page=strip?.children[n];
      return page && Number(strip.dataset.page)===n && Math.abs(strip.scrollLeft-page.offsetLeft)<1.1 &&
        [...page.children].every(card=>card.querySelector('img')?.naturalWidth);
    },n);
    const shot=async name=>{
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/pages-'+name+'.png',scale:'css'});
    };
    const size=async(width,height)=>{
      const insets=wk?{}:width<height?{top:44,bottom:34}:{left:47,right:47,bottom:21};
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const invalid=await p.evaluate(({left=0,right=0,top=0,bottom=0})=>{
        const controls=document.querySelectorAll(dialog?'.pagePicker button':'.catalogNav button');
        return [...controls].filter(el=>{
          const r=el.getBoundingClientRect();
          return r.width<44 || r.height<44 || r.left<left-1 || r.right>innerWidth-right+1 ||
            r.top<top-1 || r.bottom>innerHeight-bottom+1 || el.scrollWidth>el.clientWidth+1 ||
            !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(el=>[el.dataset.do,el.getBoundingClientRect().toJSON()]);
      },insets);
      assert.deepEqual(invalid,[]);
    };
    // Include both sides of the old 15-card boundary, and a future partial page.
    const sizes=await p.evaluate(()=>[49,51,53,55,56,57,61].map(n=>{
      const fixture=Array.from({length:n},(_,i)=>heroes[i%heroes.length]);
      const div=document.createElement('div');
      div.innerHTML=catalog(fixture,'hero',0);
      return [...div.firstElementChild.children].map(page=>page.childElementCount);
    }));
    assert.deepEqual(sizes,[[10,10,10,10,9],[11,10,10,10,10],[11,11,11,10,10],[11,11,11,11,11],[12,11,11,11,11],[12,12,11,11,11],[11,10,10,10,10,10]]);
    async function jump(kind) {
      await ready(0);
      const pages=await p.evaluate(()=>[...$('#catalog').children].map(page=>
        [...page.children].map(el=>el.dataset.preview+'.webp')));
      assert.ok(pages.flat().length>=57);
      assert.ok(pages.every(page=>page.length<=12));
      const last=pages.length-1;
      const offscreen=pages.slice(1,-1).flat();
      const selected=await p.evaluate(()=>[...ids,selecting,arena]);
      const unloaded=()=>assert.deepEqual(offscreen.filter(path=>requests.has(path)),[]);
      await size(320,568);
      unloaded();
      await shot(kind+'-catalog');
      await tap('openPages');
      await p.locator('.pagePicker').waitFor();
      await p.evaluate(()=>Promise.all($('.pagePicker').getAnimations().map(a=>a.finished)));
      await size(320,568);
      assert.equal(await p.locator('.pageLinks button').count(),pages.length);
      assert.equal(await p.locator('.pageLinks button[aria-current=page]').getAttribute('data-do'),'jumpPage:0');
      await shot(kind+'-portrait');
      await size(568,320);
      await shot(kind+'-wide');
      unloaded();
      await tap('jumpPage:'+last);await ready(last);
      unloaded();
      assert.deepEqual(await p.evaluate(()=>[...ids,selecting,arena]),selected);
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),kind+':'+pages.slice(0,-1).flat().length);
      await size(320,568);await ready(last);
      await shot(kind+'-last-compact');
      await size(390,844);await ready(last);
      await shot(kind+'-last');
      await tap('openPages');
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'openPages');
      await p.keyboard.press('Enter');
      await p.keyboard.press('ArrowUp');
      await p.keyboard.press('Enter');
      await ready(last-1);
      await p.keyboard.press('PageDown');await ready(last);
      await size(844,390);await ready(last);
      const index=pages.flat().length-1;
      await tap(kind+':'+index);await ready(last);
      assert.equal(await p.locator('#catalog .picked').getAttribute('data-do'),kind+':'+index);
      console.log(kind,pages.map(page=>page.length),'jumped directly to',last+1);
    }
    await tap('versus');await tap('player:1');
    await jump('hero');
    await tap('arena');
    await jump('stage');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
