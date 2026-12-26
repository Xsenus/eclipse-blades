'use strict';
// GAME_URL=http://127.0.0.1:4173/ [WEBKIT=1] [SHOTS=dir] node tests/finder.cjs
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const useWebKit=process.env.WEBKIT==='1';

async function check(browser,width,height) {
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  try {
    p.setDefaultTimeout(8000);
    const requests=new Set(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>requests.add(new URL(r.url()).pathname.split('/assets/')[1]));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const lists=await p.evaluate(()=>{
      save.muted=true;
      const describe=list=>list.map(({id,name,portrait,art},i)=>({id,name,i,image:portrait||art}));
      return {hero:describe(heroes),stage:describe(arenas)};
    });
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/finder-'+
        (useWebKit?'webkit-':'chromium-')+width+'-'+name+'.jpg',quality:92});
    };
    const key=id=>p.locator('[data-do="'+id+'"]');
    const panel=p.locator('.finder'),input=panel.locator('input[type=search]');
    const picks=panel.locator('[data-do^="pick:"]');
    const results=()=>picks.evaluateAll(rows=>rows.map(el=>Number(el.dataset.do.slice(5))));
    const choices=()=>p.evaluate(()=>[...ids,selecting,arena]);
    const query=async(text,...matches)=>{
      await input.fill(text);
      assert.deepEqual(await results(),matches,text);
      assert.equal(parseInt(await panel.locator('[role=status]').innerText(),10),matches.length);
    };
    const open=async(kind,first=false)=>{
      await key('find:'+kind).tap();
      await input.waitFor();
      assert.equal(await input.inputValue(),'');
      const list=lists[kind];
      const sorted=list.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'));
      assert.deepEqual(await results(),sorted.map(item=>item.i));
      const selected=await p.evaluate(kind=>kind==='hero'?ids[selecting]:arena,kind);
      assert.equal(await panel.locator('[aria-pressed=true][data-do^="pick:"]').getAttribute('data-do'),'pick:'+selected);
      if (!first) return;
      await panel.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      assert.ok(await panel.evaluate(el=>{
        const box=el.getBoundingClientRect(),list=el.querySelector('.finderResults');
        return box.x>=-1 && box.y>=-1 && box.right<=innerWidth+1 && box.bottom<=innerHeight+1 &&
          list.scrollWidth<=list.clientWidth+1 && list.clientHeight>0 &&
          [...el.querySelectorAll('input,[data-do="close"]')].every(b=>{
            const r=b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          });
      }),'Clipped '+kind+' finder at '+width);
      await shot(kind);
      // The catalog can fetch its visible previews, the current portrait
      // and the chosen team. Opening the text list must not fetch all pages.
      const later=list.filter(item=>item.i!==selected && item.i>=15);
      assert.ok(later.length && later.every(({image})=>!requests.has(image+'.webp') &&
        !requests.has('thumbs/'+image+'.webp')),'Unseen '+kind+' images requested');
    };
    const picked=async(kind,id)=>{
      await panel.waitFor({state:'hidden'});
      const button=key(kind+':'+id);
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      assert.ok(await button.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),'Selected card not on screen');
    };

    const hero=id=>lists.hero.find(item=>item.id===id).i;
    const stage=id=>lists.stage.find(item=>item.id===id).i;
    await key('versus').tap();
    const before=await choices();
    await open('hero',true);
    await query('Мирабель',hero('mira'));
    await query('MIRA',hero('mira'));
    await query('Рубин',hero('ruby'));
    await query('ТЯЖЕЛЫЙ РОБОТ',hero('atlas'));
    await query('тяжёлый робот',hero('atlas'));
    await query('гРоМоВеРжЕц',hero('rhea'));
    await query('нет такого героя');
    assert.ok(await panel.locator('.finderResults p').isVisible());
    await input.press('Enter');
    assert.ok(await panel.isVisible());
    await input.press('Escape');
    await panel.waitFor({state:'hidden'});
    assert.deepEqual(await choices(),before);
    await open('hero');
    await query('rHeA',hero('rhea'));
    await query('рЕя',hero('rhea'));
    await query('  ГрОМ   КОПЕЙЩИЦА ',hero('rhea'));
    await key('pick:'+hero('rhea')).tap();
    await picked('hero',hero('rhea'));
    await key('player:1').tap();
    await open('hero');
    await query('Минотавр',hero('minos'));
    await query('ТоПоТ',hero('minos'));
    await input.press('Enter');
    await picked('hero',hero('minos'));

    await key('arena').tap();
    const pair=await choices();
    await open('stage',true);
    await query('suN',stage('sun'),stage('sungate'));
    await query('hive',stage('hive'),stage('archive'));
    await query('Озеро лотосов',stage('lotus'));
    await query('Звездная',stage('grove'),stage('carnival'));
    await shot('filtered');
    await query('MaZe',stage('maze'));
    await input.press('ArrowDown');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'pick:'+stage('maze'));
    await panel.locator('[data-do=close]').tap();
    await panel.waitFor({state:'hidden'});
    assert.deepEqual(await choices(),pair);
    await open('stage');
    await query('Лабиринт',stage('maze'));
    if (width>height) {
      // Keep the first result tappable when the field has very little space.
      await p.setViewportSize({width,height:202});
      await p.waitForFunction(()=>{
        const result=document.querySelector('.finderResults button').getBoundingClientRect();
        return result.top>0 && result.bottom<=innerHeight;
      });
      assert.equal(await input.inputValue(),'Лабиринт');
      await shot('compact');
    }
    await key('pick:'+stage('maze')).tap();
    if (width>height) await p.setViewportSize({width,height});
    await picked('stage',stage('maze'));
    await key('battle').tap();
    await p.waitForSelector('.battleTools');
    assert.deepEqual(await p.evaluate(()=>[mode,...match.f.map(f=>f.hero.id),arenas[match.arena].id]),
      ['versus','rhea','minos','maze']);
    await shot('fight');
    assert.deepEqual(errors,[]);
    console.log(width,height,'hero and arena search, cancel, touch, keyboard and PvP OK');
  } finally {await p.close();}
}

(async()=>{
  const browser=useWebKit?await webkit.launch():
    await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    for (const [w,h] of [[320,568],[844,390]]) await check(browser,w,h);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
