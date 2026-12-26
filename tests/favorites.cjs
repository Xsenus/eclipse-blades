'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/favorites.cjs
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const wk=process.env.WEBKIT==='1';
(async()=>{
  const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const context=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const p=await context.newPage();
    p.setDefaultTimeout(10000);
    const cdp=wk?null:await p.context().newCDPSession(p);
    const requests=new Set(),errors=[];
    p.on('request',r=>requests.add(new URL(r.url()).pathname.split('/assets/')[1]));
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const prior={muted:true,chapter:2,records:[2,5,9],finals:[0],padMirror:true,
      lastTraining:{player:'ion',enemy:'reina',stage:'maze',drill:'free',right:true}};
    await p.evaluate(old=>localStorage.setItem(slot,JSON.stringify(old)),prior);
    await p.reload();
    const key=id=>p.locator('[data-do="'+id+'"]');
    const tap=id=>key(id).tap();
    const input=p.locator('.finder input');
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(slot)).favorites);
    const index=(kind,id)=>p.evaluate(([kind,id])=>kind==='hero'?heroIndex(id):arenaIndex(id),[kind,id]);
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/favorites-'+name+'.jpg',quality:90});
    };
    const resize=async(width,height,insets={})=>{
      await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const bad=await p.evaluate(({top=0,left=0,right=0,bottom=0})=>{
        const controls=document.querySelectorAll('header button,footer button,.tabs button');
        return [...controls].filter(b=>{
          const r=b.getBoundingClientRect();
          return r.left<left-1||r.right>innerWidth-right+1||r.top<top-1||r.bottom>innerHeight-bottom+1||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))||
            (b.classList.contains('favoriteKey') && (r.width<44||r.height<44));
        }).map(b=>b.dataset.do);
      },wk?{}:insets);
      assert.deepEqual(bad,[],width+'×'+height);
    };
    const open=async kind=>{
      await tap('find:'+kind);
      await input.waitFor();
      assert.equal(await input.inputValue(),'');
      // Every ID exactly once. Both groups are alphabetical in their own right.
      assert.ok(await p.evaluate(kind=>{
        const list=kind==='hero'?heroes:arenas;
        const marked=i=>save.favorites[kind].includes(list[i].id);
        const expected=list.map((item,i)=>i).sort((a,b)=>marked(b)-marked(a)||list[a].name.localeCompare(list[b].name,'ru'));
        const buttons=document.querySelectorAll('.finderResults [data-do^="pick:"]');
        return buttons.length===list.length && expected.every((i,j)=>buttons[j].dataset.do==='pick:'+i);
      },kind));
    };
    const choose=async(kind,id)=>{
      await open(kind);
      await input.fill(id);
      await tap('pick:'+await index(kind,id));
      if (kind==='hero') {
        await p.evaluate(()=>document.fonts.ready);
        assert.ok(await p.locator('.profile').evaluate(el=>{
          const card=el.getBoundingClientRect();
          const text=el.querySelector('div').getBoundingClientRect();
          return text.top>=card.top && text.bottom<=card.bottom;
        }),id+' profile clipped');
      }
    };
    const check=async(kind,id,on)=>{
      const item=key(kind+':'+await index(kind,id));
      assert.equal(await item.getAttribute('aria-pressed'),'true');
      assert.equal(await item.evaluate(el=>el.classList.contains('favorite')),on);
      assert.equal(await key('favorite:'+kind).getAttribute('aria-pressed'),String(on));
    };
    const toggle=async(kind,id,on=true)=>{
      await p.evaluate(()=>{window.oldGrid=$('#catalog');});
      await tap('favorite:'+kind);
      await check(kind,id,on);
      assert.equal((await saved())[kind].includes(id),on);
      assert.ok(await p.evaluate(()=>window.oldGrid===$('#catalog')));
    };
    const portrait={top:44,bottom:34},wide={left:47,right:47,bottom:21};
    await tap('versus');
    await resize(320,568,portrait);
    await check('hero','reina',false);
    await toggle('hero','reina');
    await toggle('hero','reina',false);
    await choose('hero','ameta');
    await toggle('hero','ameta');
    await choose('hero','rhea');
    await toggle('hero','rhea');
    await tap('player:1');
    await check('hero','nox',false);
    await choose('hero','rhea');
    await check('hero','rhea',true);
    await choose('hero','onyx');
    await toggle('hero','onyx');
    await choose('hero','minos');
    await toggle('hero','minos');
    await resize(568,320,wide);
    await resize(375,667);
    await resize(1280,720);
    await resize(390,844);
    await shot('team');
    await tap('shuffle:hero');
    const hero=await p.evaluate(()=>heroes[ids[1]].id);
    assert.notEqual(hero,'minos');
    await check('hero',hero,['rhea','ameta','onyx'].includes(hero));
    await open('hero');
    await shot('heroes');
    await input.fill('МИНОТАВР');
    await input.press('Enter');
    await check('hero','minos',true);
    await tap('arena');
    await toggle('stage','roofs');
    await choose('stage','geode');
    await toggle('stage','geode');
    await choose('stage','terrace');
    await toggle('stage','terrace');
    await shot('stage');
    await resize(320,568,portrait);
    await resize(568,320,wide);
    await resize(844,390,wide);
    await tap('shuffle:stage');
    const stage=await p.evaluate(()=>arenas[arena].id);
    assert.notEqual(stage,'terrace');
    await check('stage',stage,['roofs','geode'].includes(stage));
    await open('stage');
    await shot('arenas');
    await input.press('Escape');
    const before=await saved();
    await p.reload();
    requests.clear();
    // Move saved IDs to the last page without shipping fake art or relying on a specific roster size.
    async function checkLastPage() {
      const last=await p.locator('#catalog .catalogPage').count()-1;
      assert.ok(last>=4);
      assert.equal(await p.locator('#catalog').getAttribute('data-page'),String(last));
    }
    const hidden=await p.evaluate(()=>{
      function moveLast(list,id) {
        const [item]=list.splice(list.findIndex(item=>item.id===id),1);
        while (list.length<60) list.push({...list[0],id:'extra'+list.length});
        list.push(item);
        return item;
      }
      return [moveLast(heroes,'ameta').portrait,moveLast(arenas,'terrace').art];
    });
    assert.deepEqual(await saved(),before);
    await tap('versus');
    await open('hero');
    await input.fill('никого');
    assert.equal(await p.locator('.finderResults button').count(),0);
    await input.fill('');
    assert.equal(await p.locator('.finderResults h3').first().innerText(),'Избранное · 4');
    for (const prefix of ['','thumbs/']) assert.ok(!requests.has(prefix+hidden[0]+'.webp'));
    await p.setViewportSize({width:844,height:202});
    await tap('pick:'+await index('hero','ameta'));
    await resize(844,390,wide);
    await check('hero','ameta',true);
    await checkLastPage();
    await tap('player:1');
    await open('hero');
    await tap('pick:'+await index('hero','onyx'));
    await tap('arena');
    await open('stage');
    for (const prefix of ['','thumbs/']) assert.ok(!requests.has(prefix+hidden[1]+'.webp'));
    await tap('pick:'+await index('stage','terrace'));
    await check('stage','terrace',true);
    await checkLastPage();
    await toggle('stage','terrace',false);
    await tap('battle');
    await p.waitForSelector('.battleTools');
    assert.deepEqual(await p.evaluate(()=>[mode,...match.f.map(f=>f.hero.id),arenas[match.arena].id]),
      ['versus','ameta','onyx','terrace']);
    for(const [k,v] of Object.entries(prior)) assert.deepEqual(await p.evaluate(k=>save[k],k),v,k);
    await p.evaluate(()=>{save.favorites={hero:'bad',stage:['removed',42,'roofs','roofs']};persist();});
    await p.reload();
    assert.deepEqual(await p.evaluate(()=>save.favorites),{hero:[],stage:['roofs']});
    // Change the campaign and the same favorites list from another tab.
    await tap('versus');
    const other=await context.newPage();
    await other.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const newer=await other.evaluate(()=>{
      save.chapter=3;
      save.resume={chapter:3,chapterId:chapters[3].id,line:0,battle:true};
      save.storm.bats=2;
      save.favorites.hero=['minos'];
      persist();
      return JSON.parse(localStorage.getItem(slot));
    });
    await other.close();
    await toggle('hero','reina');
    const merged=await p.evaluate(()=>JSON.parse(localStorage.getItem(slot)));
    assert.deepEqual(merged,{...newer,favorites:{hero:['minos','reina'],stage:['roofs']}});
    await toggle('hero','reina',false);
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem(slot))),newer);
    assert.deepEqual(errors,[]);
    console.log('Favorites OK: touch, viewport, PvP, search, shuffle, legacy saves, last page and deferred images');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
