'use strict';
// [GAME_URL=...] [WEBKIT=1] [SHOTS=dir] node tests/catalog-recent.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const wk=process.env.WEBKIT==='1',engine=wk?'webkit':'chromium';

(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const cdp=wk?null:await p.context().newCDPSession(p);
    const errors=[],images=new Set();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if (r.url().endsWith('.webp')) images.add(r.url());});
    p.on('response',r=>{if(r.status()>=400 && r.url().endsWith('.webp')) errors.push(r.url());});
    p.setDefaultTimeout(10000);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const last=await p.evaluate(()=>{
      const latest=trialRoutes.at(-1);
      const pair=key=>[...new Set(latest.stages.map(t=>t[key]))];
      const hero=pair('player'),stage=pair('stage');
      // Push the newest entries below almost a full catalog of favourites.
      const older=(items,pair)=>items.map(e=>e.id).filter(id=>!pair.includes(id));
      save.favorites={hero:older(heroes,hero),stage:older(arenas,stage)};
      save.muted=true;save.trialRoute='storm';save.storm={spark:2,facet:1};persist();
      return {hero:hero.map(heroIndex),stage:stage.map(arenaIndex),title:latest.title,
        series:trialRoutes.map(r=>r.id).reverse(),counts:[heroes.length,arenas.length,trialRoutes.length],
        trials:trialRoutes.flatMap(r=>r.stages).length};
    });
    assert.ok(last.counts[0]>=58 && last.counts[1]>=59 && last.counts[2]>=26 && last.trials>=78);
    const original=await p.evaluate(()=>[save.favorites,save.storm]);
    await p.reload();
    const key=id=>p.locator('[data-do="'+id+'"]');
    const tap=id=>key(id).tap();
    const input=p.locator('.finder input');
    const rows=p.locator('.finderResults button');
    const order=()=>rows.evaluateAll(nodes=>nodes.map(el=>el.dataset.do));
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+engine+'-recent-'+name+'.png',scale:'css'});
    };
    const sizes=[[320,568],[568,320],[390,844],[844,390],[1280,720],[568,202]];
    async function layout([width,height],name) {
      const insets=wk?{}:width<height?{top:44,bottom:34}:{left:47,right:47,bottom:21};
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      const bad=await p.evaluate(async({top=0,bottom=0,left=0,right=0})=>{
        await document.fonts.ready;
        await Promise.allSettled($(dialog?'.finder':'#catalog').getAnimations({subtree:true}).map(a=>a.finished));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const issues=[];
        function target(el,minimum=44) {
          const r=el.getBoundingClientRect();
          if (r.left<left-1 || r.right>innerWidth-right+1 || r.top<top-1 || r.bottom>innerHeight-bottom+1 ||
              r.width<minimum || r.height<minimum || el.scrollWidth>el.clientWidth+1 ||
              !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            issues.push([el.dataset.do||el.tagName,r.toJSON()]);
        }
        if (dialog) {
          for (const el of document.querySelectorAll('.finder .recentSort,.finder .round,.finder input')) target(el);
          const h=$('.finder h2'),counter=$('.finder [role=status]');
          if (h.offsetHeight && h.getBoundingClientRect().bottom>counter.getBoundingClientRect().top) issues.push('title');
          const list=$('.finderResults');
          if (list.scrollWidth>list.clientWidth+1 || list.scrollTop!==0) issues.push('results');
          target(list.querySelector('button'));
        } else {
          const strip=$('#catalog');
          if (+strip.dataset.page!==strip.childElementCount-1) issues.push('last page');
          for (const card of strip.lastElementChild.children) target(card,32);
        }
        return issues;
      },insets);
      assert.deepEqual(bad,[],name+' '+width+'×'+height+' '+JSON.stringify(bad));
      if (name && width!==1280) await shot(name+'-'+width+'x'+height);
    }
    async function recent(kind,count) {
      await tap(kind==='series'?'findRoute':'find:'+kind);
      const before=await order();
      const expected=kind==='series'?last.series.map(id=>'pickRoute:'+id):last[kind].map(i=>'pick:'+i);
      assert.equal(before.length,count);
      assert.ok(before.indexOf(expected[0])>0);
      assert.equal(await key('sortRecent').getAttribute('aria-pressed'),'false');
      await tap('sortRecent');
      assert.equal(await key('sortRecent').getAttribute('aria-pressed'),'true');
      const after=await order();
      assert.equal(new Set(after).size,count);
      assert.deepEqual(after.slice(0,expected.length),expected);
      if (kind!=='series') assert.equal(await p.locator('.finderResults h3').first().textContent(),last.title);
      return before;
    }
    await tap('versus');
    for (const [i,kind] of ['hero','stage'].entries()) {
      if (i) await tap('arena');
      const initial=await recent(kind,last.counts[i]);
      for (const size of sizes) await layout(size,kind);
      await layout(sizes[0]);
      assert.deepEqual(await p.evaluate(()=>[save.favorites,save.storm]),original);
      for (const n of last[kind]) {
        const prefix=kind==='hero'?'p':'a';
        assert.ok(![...images].some(url=>url.endsWith('/'+prefix+n+'.webp')),'Finder requested unseen art');
      }
      await input.fill(kind==='hero'?'РЕЯ':'Лабиринт');
      const filtered=await order();
      assert.ok(filtered.length>0);
      await tap('sortRecent');
      assert.deepEqual(await order(),filtered);
      await input.fill('');
      assert.deepEqual(await order(),initial);
      await tap('sortRecent');
      await tap('pick:'+last[kind][0]);
      assert.equal(await key(kind+':'+last[kind][0]).getAttribute('aria-pressed'),'true');
      if (!i) await tap('player:1');
      await recent(kind,last.counts[i]);
      await tap('pick:'+last[kind][1]);
      assert.equal(await key(kind+':'+last[kind][1]).getAttribute('aria-pressed'),'true');
      // A returning fighter (Kira in Signal) lives on an earlier page.
      // Return to player one to verify the newest fighter's page after rotation.
      if (kind==='hero') await tap('player:0');
      await p.waitForFunction(()=>[...$('#catalog').lastElementChild.children].every(c=>c.querySelector('img')?.naturalWidth));
      for (const size of sizes.slice(0,-1)) await layout(size,kind+'-last');
      await layout(sizes[0]);
    }
    assert.deepEqual(await p.evaluate(()=>[...ids,arena]),[...last.hero,last.stage[1]]);
    // Exact stage ID wins over a newer name containing it.
    await tap('find:stage');
    await tap('sortRecent');
    await input.fill('SUN');
    await input.press('Enter');
    assert.equal(await p.evaluate(()=>arenas[arena].id),'sun');
    await tap('select');await tap('home');await tap('storm');
    assert.equal(await p.evaluate(()=>route.id),'storm');
    const before=await recent('series',last.counts[2]);
    for (const size of sizes) await layout(size,'series');
    await layout(sizes[0]);
    await tap('sortRecent');
    assert.deepEqual(await order(),before);
    await tap('sortRecent');
    await input.press('Enter');
    assert.equal(await p.evaluate(()=>route.id),last.series[0]);
    assert.deepEqual(await p.evaluate(()=>[save.favorites,save.storm]),original);
    assert.deepEqual(errors,[]);
    console.log(engine,last.counts,'newest first, favourites, series, last page, rotation and compact layout OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
