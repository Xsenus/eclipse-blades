// A4. Chromium's touch dispatcher generates real, simultaneous pointer events.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const phone = {width:390,height:844};
    const small = {width:320,height:568};
    const landscape = {width:844,height:390};
    const sizes = [small,{width:568,height:320},landscape,{width:1280,height:720},phone];
    const page = await browser.newPage({viewport:phone,isMobile:true,hasTouch:true});
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',r=>{
      if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());
    });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const tap = id=>page.locator('[data-do="'+id+'"]').first().tap();
    async function point(selector,id) {
      const b = await page.locator(selector).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id};
    }
    async function launch(mode) {
      await tap(mode);
      await tap('arena');
      await tap('battle');
      await page.waitForSelector('.battleTools');
      await page.waitForFunction(()=>match.intro<=0);
    }
    async function checkLayout(size,solo) {
      await page.setViewportSize(size);
      const portrait = size.height>size.width;
      await page.locator('.duelBanner').waitFor({state:portrait?'visible':'hidden'});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const issues = await page.evaluate(({portrait,solo})=>{
        const problems = [];
        const rect = el=>el.getBoundingClientRect();
        const arena = rect(canvas);
        const lesson = document.querySelector('.lesson');
        const pad = document.querySelector('.pad');
        if (solo) {
          const movement = ['left','right','jump','dash'];
          const half = innerWidth/2;
          for (const key of pad.querySelectorAll('.padkey')) {
            const r = rect(key);
            const onLeft = movement.includes(key.dataset.control)!==!!save.padMirror;
            if (onLeft ? r.right>half : r.left<half) problems.push('wrong group '+key.className);
          }
          if (rect($('.left')).left>=rect($('.right')).left) problems.push('arrows reversed');
        } else if (document.querySelectorAll('.double .padkey').length!==16 || $('.solo')) {
          problems.push('missing versus controls');
        }
        if (portrait) {
          if (rect($('.duelBanner')).bottom>arena.top+1) problems.push('banner covers arena');
          if (rect(pad).top<arena.bottom-1) problems.push('controls cover arena');
          if (lesson && (rect(lesson).bottom>rect(pad).top || rect(lesson).top<arena.bottom)) problems.push('lesson overlap');
          for (const el of document.querySelectorAll('.meters b')) {
            if (parseFloat(getComputedStyle(el).fontSize)<14) problems.push('small digits');
          }
          if (!match.f.every((p,i)=>{
            const panel = document.querySelectorAll('.vitals')[i];
            return +panel.querySelector('.hp b').textContent===p.hp &&
              +panel.querySelector('.energy b').textContent===Math.floor(p.energy);
          })) problems.push('stale meters');
        }
        for (const el of document.querySelectorAll('.padkey,[data-do=pause]')) {
          const r = rect(el);
          if (solo && (r.width<44 || r.height<44)) problems.push('small target '+el.className);
          if (r.left<0 || r.right>innerWidth || r.bottom>innerHeight ||
              !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) problems.push('blocked '+el.className);
        }
        return problems;
      },{portrait,solo});
      assert.deepEqual(issues,[],size.width+' '+(solo?'training':'versus')+' '+issues.join(', '));
    }
    const released = ()=>page.waitForFunction(()=>!fingers.size && !$('.padkey.held') &&
      inputs.every(input=>!Object.values(input).some(Boolean)));

    async function swipeToDash(direction) {
      await checkLayout(landscape,true);
      await page.evaluate(()=>{match.freeze=10;});
      const start=await point('.solo .'+direction,1);
      const end=await point('.solo .dash',1);
      await touch('touchStart',start);
      // Sample the whole straight path to catch direction changes mid-swipe.
      for (let i=1;i<=8;i++) await touch('touchMove',{
        id:1,x:start.x+(end.x-start.x)*i/8,y:start.y+(end.y-start.y)*i/8
      });
      await page.waitForFunction(()=>inputs[0].dash);
      assert.ok(await page.evaluate(dir=>inputs[0][dir],direction),'reversed '+direction+' swipe');
      await touch('touchCancel');
      await released();
      await page.evaluate(()=>{match.freeze=0;});
    }
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await launch('training');
    await swipeToDash('left');
    for (const size of sizes) await checkLayout(size,true);
    await page.locator('.pad0 .dash').tap();
    await page.waitForFunction(()=>match.f[0].cooldown>0 && !$('.speed').querySelector('.lit'));
    await page.waitForFunction(()=>$('.speed').querySelectorAll('.lit').length===3);
    const defaultSize = (await page.locator('.solo .left').boundingBox()).width;
    await tap('pause');
    await tap('settings');
    await page.locator('[data-option=padSize]').fill('85');
    assert.ok((await page.locator('.solo .left').boundingBox()).width<defaultSize);
    await page.locator('[data-option=padSize]').fill('115');
    await page.locator('[data-option=padMirror]').tap();
    for (const size of sizes) {
      await page.setViewportSize(size);
      const panel = await page.locator('.panel.settings').boundingBox();
      assert.ok(panel.y>=0 && panel.y+panel.height<=size.height,'settings clipped at '+size.width);
    }
    await page.locator('.settings .bar.gold').tap();
    await page.locator('.pause .bar.gold').tap();
    assert.ok((await page.locator('.solo .left').boundingBox()).width>defaultSize);
    await page.reload();
    await launch('training');
    assert.ok(await page.evaluate(()=>save.padMirror && save.padSize===115),'settings lost after reload');
    for (const size of sizes) await checkLayout(size,true);

    await swipeToDash('right');
    // Emulate a notch and the home indicator in both orientations.
    for (const [size,insets] of [[small,{top:44,bottom:34}],[landscape,{left:47,right:47,bottom:21}]]) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await checkLayout(size,true);
      assert.ok(await page.evaluate(({left=0,right=0,top=0,bottom=0})=>
        [...document.querySelectorAll('.solo .padkey,[data-do=pause]')].every(button=>{
          const r = button.getBoundingClientRect();
          return r.left>=left && r.right<=innerWidth-right && r.top>=top && r.bottom<=innerHeight-bottom;
        }),insets),'button in unsafe area');
    }
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{}});
    await checkLayout(phone,true);

    // One thumb retains its direction while jumping or dashing. The other can hold guard.
    await page.evaluate(()=>{match.freeze=10;});
    const arrow = await point('.solo .right',1);
    const guard = await point('.solo .block',2);
    for (const action of ['jump','dash']) {
      const target = await point('.solo .'+action,1);
      await touch('touchStart',arrow,guard);
      await touch('touchMove',target,guard);
      await page.waitForFunction(key=>inputs[0].right && inputs[0][key] && inputs[0].block,action);
      if (action==='dash') {
        await touch('touchMove',arrow,guard);
        await page.waitForFunction(()=>inputs[0].right && !inputs[0].dash && inputs[0].block);
      }
      await touch('touchCancel');
      await released();
      assert.deepEqual(await page.evaluate(()=>taps[0]),{});
    }
    await page.evaluate(()=>{match.freeze=0;});
    await touch('touchStart',arrow);
    await touch('touchMove',await point('.solo .jump',1));
    await page.waitForFunction(()=>match.f[0].y>1 && inputs[0].right);
    await touch('touchEnd');
    await released();
    await page.keyboard.press('Escape');
    await tap('home');

    await launch('versus');
    // Hit stop keeps taps pending until the next actionable tick.
    await page.evaluate(()=>{match.freeze=10;});
    const start = await point('.pad0 .left',1);
    const end = await point('.pad0 .right',1);
    await touch('touchStart',start);
    await touch('touchMove',end);
    await page.waitForFunction(()=>inputs[0].right && !inputs[0].left);
    await touch('touchCancel');
    await released();
    assert.deepEqual(await page.evaluate(()=>taps[0]),{},'cancelled swipe left a pending tap');

    const other = {...start,id:2,y:start.y+8};
    await page.keyboard.down('KeyD');
    await touch('touchStart',start,other);
    await touch('touchMove',end,other);
    await page.waitForFunction(()=>fingers.size===2 && [...fingers.values()].some(pair=>pair[1]==='right'));
    assert.ok(await page.evaluate(()=>inputs[0].left && taps[0].left),'second finger still holds left');
    await touch('touchCancel');
    // CDP may acknowledge cancellation before both pointercancel handlers ran.
    await page.waitForFunction(()=>!fingers.size);
    assert.ok(await page.evaluate(()=>inputs[0].right && taps[0].right && !taps[0].left),'keyboard still holds right');
    await page.keyboard.up('KeyD');
    await page.evaluate(()=>{match.freeze=0;});
    await released();
    await page.evaluate(()=>{match.f[1].hp=21; match.f[0].energy=60;});
    await page.waitForSelector('.vitals.critical');
    assert.equal(await page.locator('.vitals.charged').count(),1);
    for (const size of sizes) {
      await checkLayout(size,false);
      const right = await point('.pad0 .right',1);
      const left = await point('.pad0 .left',1);
      const second = await point('.pad1 .left',2);
      await touch('touchStart',right,second);
      await page.waitForFunction(()=>fingers.size===2 && inputs[0].right && inputs[1].left);
      await touch('touchMove',left,second);
      await page.waitForFunction(()=>inputs[0].left && !inputs[0].right && inputs[1].left);
      await touch('touchCancel');
      await released();
      await touch('touchStart',right);
      await touch('touchStart',right,await point('[data-do=pause]',2));
      await page.waitForSelector('.panel.pause');
      await touch('touchEnd');
      await released();
      await tap('close');
      await released();
      console.log(size.width+'×'+size.height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
