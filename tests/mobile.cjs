// A4. Chromium's touch dispatcher generates real, simultaneous pointer events.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const phone = {width:390,height:844};
    const small = {width:320,height:568};
    const landscape = {width:844,height:390};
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

    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await launch('training');
    for (const size of [small,landscape,phone]) await checkLayout(size,true);
    await page.locator('.pad0 .dash').tap();
    await page.waitForFunction(()=>match.f[0].cooldown>0 && !$('.speed').querySelector('.lit'));
    await page.waitForFunction(()=>$('.speed').querySelectorAll('.lit').length===3);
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
    assert.ok(await page.evaluate(()=>inputs[0].right && taps[0].right && !taps[0].left),'keyboard still holds right');
    await page.keyboard.up('KeyD');
    await page.evaluate(()=>{match.freeze=0;});
    await released();
    await page.evaluate(()=>{match.f[1].hp=21; match.f[0].energy=60;});
    await page.waitForSelector('.vitals.critical');
    assert.equal(await page.locator('.vitals.charged').count(),1);
    for (const size of [small,landscape,phone]) {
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
