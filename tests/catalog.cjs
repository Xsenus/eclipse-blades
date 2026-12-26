const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true});
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(6000);
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await tap('duel'); await tap('arena');
    await p.evaluate(async()=>{
      for(const page of $('.maps').children) {
        $('.maps').scrollLeft=page.offsetLeft;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      }
      const cards=[...document.querySelectorAll('.maps img')];
      if(cards.length!==arenas.length) throw Error('Missing page previews');
      await Promise.all(cards.map(img=>img.decode()));
      const requests=performance.getEntriesByType('resource').map(e=>e.name);
      for (const [i,stage] of arenas.entries()) {
        if (stage.thumb && i!==arena && requests.some(url=>url.endsWith('/assets/'+stage.art+'.webp')))
          throw Error('Full background requested before selection: '+stage.id);
        if (!cards[i].src.endsWith('/assets/'+(stage.thumb||stage.art)+'.webp'))
          throw Error('Wrong preview: '+stage.id);
      }
      home();
    });
    await p.evaluate(async()=>{
      for(const list of [heroes,arenas,chapters]) {
        if (new Set(list.map(o=>o.id)).size!==list.length) throw Error('Duplicate id');
      }
      const keys=[...heroes.map(h=>'thumbs/'+h.portrait),...arenas.map(a=>a.art),...heroes.flatMap(h=>[h.portrait,h.sheet]),...chapters.map(c=>c.cover)];
      await Promise.all(keys.map(k=>loadArt(k).decode()));
      for(const h of heroes) {
        const sheet=art[h.sheet];
        const count=['slide','mine','wheel','trump','gear','piston','recall','chime','cannon','anchor','falcon','claw','pearl','surge','rail','grapple','wyrm','roar','draw','ram','javelin','stomp','scarab','jaws','graffiti','uppercut','flock','vaultFall','bunny','spring','pepper','wok','prism','shell','pollen','antler','lens'].includes(h.ability)?20:16;
        if(sheet.width!==1536 || sheet.height!==count/4*384 || hands[h.id]?.length!==count) throw Error(h.id);
      }
      for(const c of chapters) if(heroIndex(c.enemy)<0 || arenaIndex(c.stage)<0) throw Error(c.id);
      window.realHeroes=heroes.slice();
      window.realArenas=arenas.slice();
    });
    const largest=await p.evaluate(()=>Math.max(realHeroes.length,realArenas.length));
    assert.ok(await p.evaluate(()=>realHeroes.length>=58 && realArenas.length>=59));
    for(const [width,height] of [[1280,720],[320,568],[568,320],[390,844],[844,390]]) {
      await p.setViewportSize({width,height});
      for(let n=6;n<=largest+1;n++) {
        await p.evaluate(n=>{
          for(const [list,source] of [[heroes,realHeroes],[arenas,realArenas]]) {
            list.splice(0,list.length,...source.slice(0,n));
            while(list.length<n) list.push({...source[0],id:'fixture'+list.length});
          }
          activate('duel');
        },n);
        for(const type of ['hero','stage']) {
          const get=i=>p.locator('[data-do="'+type+':'+i+'"]');
          const last=get(n-1);
          const cols=await last.evaluate(el=>getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length);
          await get(n-1-cols).focus();
          await p.keyboard.press('ArrowDown');
          assert(await last.evaluate(el=>el===document.activeElement));
          const box=await last.boundingBox();
          assert(box.width>32 && box.height>32 && box.y>=0 && box.x>=-1 &&
            box.y+box.height<=height+1 && box.x+box.width<=width+1,
            JSON.stringify({n,width,height,type,box}));
          await last.tap();
          assert(await last.evaluate(el=>el.classList.contains('picked')));
          if(n>=11) {
            const random=await p.locator('[data-do="shuffle:'+type+'"]').boundingBox();
            assert.ok(random && random.x>=0 && random.x+random.width<=width && random.y>=0 && random.y+random.height<=height);
            await tap('shuffle:'+type);
            const id=await p.evaluate(kind=>kind==='hero'?ids[selecting]:arena,type);
            assert.ok(id>=0 && id<n-1);
            assert.ok(await get(id).evaluate(el=>el.classList.contains('picked')));
          }
          if(type==='hero') await tap('arena');
        }
      }
      console.log('6–'+(largest+1),width,'OK');
    }
    for(const finals of [[],[0],[0,1]]) {
      const old={chapter:finals.length?4:3,started:true,records:[1,4,8],finals,choiceReady:!!finals.length};
      if (!finals.length) old.resume={chapter:3,line:2,battle:false};
      await p.evaluate(v=>localStorage.setItem('eclipse-v1',JSON.stringify(v)),old);
      await p.reload();
      await tap('story'); await tap('chapter:0'); await tap('campaign'); await tap('continue');
      assert.equal(await p.evaluate('save.chapter'),old.chapter);
      assert.deepEqual(await p.evaluate('save.records'),old.records);
      assert.deepEqual(await p.evaluate('save.finals'),finals);
      if(finals.length) await p.waitForSelector('[data-do="final:0"]');
      else {
        assert.equal(await p.evaluate('sceneLine'),2);
        assert.equal(await p.evaluate('heroes[ids[1]].id'),'orren');
        await tap('battle');await p.waitForSelector('.battleTools');
        assert.equal(await p.evaluate('save.resume.chapterId'),'orders');
        await p.reload();await tap('story');await tap('continue');await p.waitForSelector('.battleTools');
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Old saves and checkpoints OK');
  } finally {await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
