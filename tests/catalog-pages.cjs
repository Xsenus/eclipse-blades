'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/catalog-pages.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true});
    const cdp=await p.context().newCDPSession(p);
    const errors=[],requests=new Set();
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>requests.add(r.url().split('/assets/')[1]));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const ready=n=>p.waitForFunction(n=>{
      const track=$('#catalog'),page=track?.children[n];
      return page && Number(track.dataset.page)===n && Math.abs(track.scrollLeft-page.offsetLeft)<1.1 &&
        [...page.children].every(button=>button.querySelector('img')?.naturalWidth);
    },n);
    async function resize(width,height,insets={}) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    }
    async function check(insets) {
      const bad=await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
        const track=$('#catalog');
        const page=track.children[track.dataset.page];
        const controls=[...page.children,...document.querySelectorAll('header button,footer button,.tabs button')];
        return controls.filter(el=>{
          const r=el.getBoundingClientRect();
          return r.left<left-1 || r.right>innerWidth-right+1 || r.top<top-1 || r.bottom>innerHeight-bottom+1 ||
            el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1 ||
            (el.parentNode===page && (r.width<44 || r.height<44)) ||
            !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(el=>[el.dataset.do,el.getBoundingClientRect().toJSON()]);
      },insets);
      assert.deepEqual(bad,[]);
    }
    async function swipe(forward) {
      const r=await p.locator('#catalog').boundingBox();
      const send=(type,fraction)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:
        fraction==null?[]:[{id:3,x:r.x+r.width*(forward?1-fraction:fraction),y:r.y+.44*r.height}]});
      await send('touchStart',.09);
      for(let i=1;i<=8;i++) await send('touchMove',.09+.1*i);
      await send('touchEnd');
    }

    const portrait={top:44,bottom:34},wide={left:47,right:47,bottom:21};
    const [last,stageLast,laterHeroes,laterStages]=await p.evaluate(()=>[
      heroes.length-1,arenas.length-1,
      heroes.slice(12).map(h=>'thumbs/'+h.portrait+'.webp'),
      arenas.slice(12).map(a=>a.thumb+'.webp')
    ]);
    await resize(320,568,portrait);
    await tap('training');await ready(0);await check(portrait);
    assert.ok(laterHeroes.length && laterHeroes.every(path=>!requests.has(path)));
    const initial=await p.evaluate(()=>ids.slice());
    await swipe(true);await ready(1);await check(portrait);
    assert.deepEqual(await p.evaluate(()=>ids.slice()),initial);
    const lastPage=await p.locator('#catalog .catalogPage').count()-1;
    assert.ok(lastPage>=2);
    const finalBatch=await p.evaluate(()=>[...$('#catalog').lastElementChild.children].map(el=>el.dataset.preview+'.webp'));
    assert.ok(finalBatch.length>=6 && finalBatch.every(path=>!requests.has(path)));
    for(let i=2;i<=lastPage;i++) {await swipe(true);await ready(i);await check(portrait);}
    assert.ok(finalBatch.every(path=>requests.has(path)));
    for(let i=lastPage-1;i>0;i--) {await swipe(false);await ready(i);}
    await swipe(false);await ready(0);
    await tap('page:1');await ready(1);
    await tap('page:-1');await ready(0);
    await p.locator('[data-do="hero:0"]').focus();
    await p.keyboard.press('PageDown');await ready(1);
    const secondPageStart=await p.locator('#catalog .catalogPage').first().locator('button').count();
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'hero:'+secondPageStart);
    await p.keyboard.press('PageUp');await ready(0);
    // Existing scripts and assistive technologies can reach cards by stable ID.
    await tap('hero:'+last);
    await resize(568,320,wide);await ready(lastPage);await check(wide);
    for (const [direction,page,expected] of [[-1,0,0],[1,lastPage,last]]) {
      await p.locator('[data-do="page:'+direction+'"]').focus();
      while (Number(await p.locator('#catalog').getAttribute('data-page'))!==page) {
        const from=Number(await p.locator('#catalog').getAttribute('data-page'));
        await p.keyboard.press('Enter');
        await ready(from+direction);
      }
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'hero:'+expected);
    }
    assert.equal(await p.locator('.faces .picked').getAttribute('aria-pressed'),'true');
    await tap('player:1');await ready(0);await check(wide);
    await tap('hero:'+(last-1));await ready(lastPage);
    await tap('player:0');await ready(lastPage);
    assert.deepEqual(await p.evaluate(()=>ids.slice()),[last,last-1]);
    await tap('arena');await ready(0);await check(wide);
    assert.ok(laterStages.length && laterStages.every(path=>!requests.has(path)));
    await swipe(true);await ready(1);await check(wide);
    assert.equal(await p.evaluate(()=>arena),0);
    // Enter on a page arrow should move focus into the grid. If it falls
    // back to the body, a second Enter activates the gold fight button.
    const endStage=await p.locator('#catalog .catalogPage').count()-1;
    const firstOnLast=await p.evaluate(()=>Number($('#catalog').lastElementChild.firstElementChild.dataset.do.split(':')[1]));
    for (const [direction,page,expected] of [[-1,0,0],[1,endStage,firstOnLast]]) {
      await p.locator('[data-do="page:'+direction+'"]').focus();
      for(let i=direction<0?0:1; i<=page; i++) {
        await p.keyboard.press('Enter');
        await ready(i);
      }
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'stage:'+expected);
      assert.equal(await p.evaluate(()=>arena),0);
    }
    await p.keyboard.press('Enter');
    await ready(endStage);
    assert.deepEqual(await p.evaluate(()=>[view,arena]),['stages',firstOnLast]);
    // Replay a compositor overshoot to the opposite end of a three-page
    // strip. Native flings can jump a page despite scroll-snap-stop:always.
    for (const [from,to] of [[endStage,0],[0,endStage]]) {
      await p.evaluate(from=>{
        const strip=$('#catalog');
        strip.dispatchEvent(new Event('scrollend'));
        strip.scrollLeft=strip.children[from].offsetLeft;
      },from);
      await ready(from);
      await p.evaluate(to=>{
        const strip=$('#catalog');
        const start=new Event('touchstart');
        Object.defineProperty(start,'touches',{value:[{}]});
        strip.dispatchEvent(start);
        strip.scrollLeft=strip.children[to].offsetLeft;
      },to);
      await ready(from+Math.sign(to-from));
    }
    await p.evaluate(()=>$('#catalog').dispatchEvent(new Event('scrollend')));
    await tap('stage:'+stageLast);
    await resize(320,568,portrait);await ready(endStage);await check(portrait);
    assert.equal(await p.locator('.chosenArena b').innerText(),await p.locator('.maps .picked').innerText());
    await tap('select');await ready(lastPage);await tap('arena');await ready(endStage);
    await tap('battle');
    await p.waitForSelector('.battleTools');
    assert.deepEqual(await p.evaluate(()=>[match.practice,...match.ids,match.arena]),[true,last,last-1,stageLast]);
    assert.deepEqual(errors,[]);
    console.log('Deferred thumbnails, native swipes, keyboard, direct taps, rotation and training OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
