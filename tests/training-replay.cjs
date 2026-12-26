'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/training-replay.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    p.setDefaultTimeout(9000);
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const pick=async(kind,id)=>{
      await tap('find:'+kind);
      const input=p.locator('.finder input');
      await input.fill(id);
      await input.press('Enter');
    };
    const replay=p.locator('[data-do="trainingReplay"]');
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(slot)).lastTraining||null);
    const reload=async()=>{
      await p.reload();
      await tap('training');
    };
    const play=async()=>{
      await replay.tap();
      await p.waitForSelector('.battleTools');
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const legacy={muted:true,level:1,records:[3,7,8],finals:[0],chapter:2,started:true,
      resume:{chapter:2,line:0,battle:false},storm:{spark:2},jumpBuffer:true};
    await p.evaluate(old=>localStorage.setItem(slot,JSON.stringify(old)),legacy);
    await reload();
    assert.equal(await replay.count(),0);
    await pick('hero','felix');
    await tap('player:1');
    await pick('hero','jess');
    await tap('arena');
    await pick('stage','neon');
    assert.equal(await saved(),null);
    await tap('battle');
    await p.waitForSelector('.battleTools');
    const pair={player:'felix',enemy:'jess',stage:'neon'};
    assert.deepEqual(await saved(),{...pair,drill:'lessons'});
    await tap('pause');
    await tap('sparring');
    await tap('sparMode:block');
    await tap('sparRange:far');
    await tap('sparStart');
    await tap('sparSettings');
    await tap('sparMode:ai');
    await tap('sparRange:near');
    const spar={...pair,drill:'sparring',sparMode:'block',sparRange:'far'};
    assert.deepEqual(await saved(),spar,'Unapplied settings');
    await reload();
    assert.match(await replay.getAttribute('aria-label'),/Феликс · Джесси · Неоновый проспект · Спарринг · Блок издали/);
    for (const [width,height,insets] of [[320,568,{top:44,bottom:34}],[390,844,{top:47,bottom:34}],
      [390,370,{}],[1280,720,{}],[844,390,{left:47,right:47,bottom:21}],[568,320,{left:47,right:47,bottom:21}]]) {
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const issues=await p.evaluate(({left=0,top=0,right=0,bottom=0})=>{
        const bad=[];
        for (const b of document.querySelectorAll('.trainingFooter button,.tabs button,header button')) {
          const r=b.getBoundingClientRect();
          if (r.left<left-1||r.top<top-1||r.right>innerWidth-right+1||r.bottom>innerHeight-bottom+1||
             (b.closest('footer')&&(b.offsetHeight<44||b.offsetWidth<44))||
             !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) bad.push(b.dataset.do);
        }
        for (const el of document.querySelectorAll('.trainingReplay,.trainingReplay :is(small,span),.trainingFooter .bar'))
          if (el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1) bad.push(el.textContent);
        return bad;
      },wk?{}:insets);
      assert.deepEqual(issues,[],width+'×'+height);
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/training-replay-'+width+'x'+height+'.jpg',scale:'css',quality:92});
    }
    await tap('home');
    await tap('duel');
    assert.equal(await replay.count(),0);
    await tap('home');
    await tap('training');
    // Neither changing the draft nor cancelling a normal load replaces the shortcut.
    await pick('hero','rhea');
    await tap('arena');
    await pick('stage','maze');
    await p.evaluate(async()=>{const pending=launch();home();await pending;});
    assert.deepEqual(await saved(),spar);
    await tap('training');
    const missingArt=()=>p.evaluate(()=>{
      const previous=loadArt;
      loadArt=()=>({decode:()=>Promise.reject(Error('Synthetic missing art'))});
      window.restoreArt=()=>{loadArt=previous;};
    });
    await missingArt();
    await p.evaluate(()=>launch());
    await p.evaluate(()=>window.restoreArt());
    assert.equal(await p.evaluate(()=>dialog),'error');
    assert.deepEqual(await saved(),spar);
    await reload();
    // Simulate reordering both catalogs in a later release.
    await p.evaluate(()=>{heroes.reverse();arenas.reverse();select();});
    await missingArt();
    await replay.tap();
    await p.waitForSelector('.panel [data-do="trainingReplay"]');
    await p.evaluate(()=>window.restoreArt());
    await play();
    await p.waitForSelector('.sparBar');
    assert.deepEqual(await p.evaluate(()=>[match.practice,...match.f.map(f=>f.hero.id),arenas[match.arena].id,
      match.sparMode,match.sparRange,match.f[1].x-match.f[0].x,...match.f.map(f=>f.hp),...match.f.map(f=>f.energy)]),
      [true,'felix','jess','neon','block','far',540,100,100,100,100]);
    await tap('sparSettings');
    await tap('sparMode:ai');
    await tap('sparStart');
    assert.deepEqual(await saved(),{...spar,sparMode:'ai',level:1});
    await p.evaluate(()=>{save.level=2;persist();});
    await reload();
    await play();
    assert.deepEqual(await p.evaluate(()=>[match.level,save.level,match.sparMode]),[1,2,'ai']);
    for (const drill of ['series','parry','free']) {
      await tap('pause');
      await tap('exercises');
      await tap(drill);
      assert.deepEqual(await saved(),{...pair,drill});
      await reload();
      await play();
      assert.deepEqual(await p.evaluate(()=>[match.drill,match.lesson===lessons.length,match.tries,match.successes]),
        [drill==='free'?null:drill,true,0,0]);
    }
    const {level,...prior}=legacy;
    for (const [key,value] of Object.entries(prior)) assert.deepEqual(await p.evaluate(k=>save[k],key),value,key);
    await p.evaluate(()=>{save.lastTraining.player='retired';persist();});
    await reload();
    assert.equal(await replay.count(),0);
    await tap('arena');
    await tap('battle');
    await p.waitForSelector('.battleTools');
    assert.equal((await saved()).drill,'lessons');
    assert.deepEqual(errors,[]);
    console.log('Training replay OK: safe areas, finder, drafts, load errors, reordered catalogs, drills and AI');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
