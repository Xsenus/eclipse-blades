// C3. GAME_URL=http://127.0.0.1:4173/ VIEWPORTS=320x568,390x844,844x390,1280x720 node tests/side-story.cjs
// Each saved game runs at the next size. Set one size to run every case there.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/';
const sizes = (process.env.VIEWPORTS || '390x844,320x568,844x390,1280x720').split(',').map(value=>{
  const [width,height] = value.trim().split('x').map(Number);
  assert.ok(width>0 && height>0,'VIEWPORTS must contain dimensions like 390x844');
  return {width,height};
});
const legacy = {started:true,level:2,records:[7,11,3],finals:[]};
const scenarios = [
  ['fresh',null],
  ['chapter 2 locked',{...legacy,chapter:1,resume:{chapter:1,line:3,battle:false}}],
  ['chapter 3 dialogue',{...legacy,chapter:2,resume:{chapter:2,line:2,battle:false}}],
  ['Orren fight',{...legacy,chapter:3,resume:{chapter:3,line:1,battle:true}}],
  ...[[0],[1],[0,1]].map(finals=>['endings '+finals,{...legacy,chapter:4,choiceReady:true,finals}])
];

async function checkStory(page,legacySave) {
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',r=>{
    if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());
  });
  page.setDefaultTimeout(8000);
  const button = id=>page.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]:visible').first();
  const use = id=>button(id)[page.viewportSize().width<1000?'tap':'click']();
  const available = async id=>await button(id).isVisible() && await button(id).isEnabled();
  const progress = ()=>page.evaluate(()=>({
    chapter:save.chapter, resume:save.resume ?? null, level:save.level, records:save.records,
    choiceReady:!!save.choiceReady, finals:save.finals
  }));
  const launched = ()=>page.waitForFunction(()=>view==='fight' && !dialog && match && !match.done);
  async function finish(winner) {
    await launched();
    // Exercise the actual results screen and save path. Skip only combat.
    await page.evaluate(winner=>{
      match.winner=winner;
      match.wins=winner ? [0,2] : [2,0];
      match.done=true;
    },winner);
    await page.waitForSelector('.panel.result');
  }
  async function verifyWharf() {
    await launched();
    const info = await page.evaluate(()=>{
      const arena = arenas[match.arena] ?? arenas.find(a=>a.id===match.arena);
      return [match.mode,...match.f.map(p=>p.hero.name),arena.name ?? arena.title ?? arena];
    });
    assert.deepEqual(info,['story','Рэйна','Сайра','Верфь фонарей']);
  }
  async function readLog() {
    await use('journal');
    assert.match(await page.locator('#screen article p').innerText(),/записала сигнал и оставила маяк/);
    await use('campaign');
    assert.equal(await available('journal'),true);
  }
  async function resumeMain() {
    await use('continue');
    if (legacySave?.choiceReady) {
      assert.ok(await available('final:0') && await available('final:1'));
    } else if (legacySave?.resume?.battle) {
      await launched();
      assert.equal(await page.evaluate(()=>match.f[1].hero.name),'Оррен');
    } else {
      const line = legacySave?.resume?.line ?? 0;
      const chapter = legacySave?.chapter ?? 2;
      const expected = await page.evaluate(([i,n])=>chapters[i].lines[n][2],[chapter,line]);
      assert.equal(await page.locator('#screen article p').innerText(),expected);
    }
  }

  await page.goto(url);
  if (legacySave) {
    // Do this once. A later reload must read the game's own persisted state.
    await page.evaluate(data=>localStorage.setItem('eclipse-v1',JSON.stringify(data)),legacySave);
    await page.reload();
  }
  await use('story');
  assert.equal(await available('journal'),false);
  if (!legacySave) {
    for (let chapter=0;chapter<2;chapter++) {
      assert.equal(await available('sideStory'),false,'must finish chapter 2 first');
      await use('continue');
      await use('battle');
      await finish(0);
      await use('campaign');
    }
  } else if (legacySave.chapter===1) {
    assert.equal(await available('sideStory'),false);
    await resumeMain();
    assert.deepEqual(errors,[]);
    return;
  }
  const before = await progress();
  if (legacySave) {
    assert.deepEqual(before.records,legacySave.records);
    assert.deepEqual(before.finals,legacySave.finals);
  }
  assert.ok(await available('sideStory'),'chapter 2 completed, side story should be playable');
  await use('sideStory');
  const lines = new Set();
  for (let i=0;i<3;i++) {
    if (i) await use('next');
    const line = (await page.locator('#screen article p').innerText()).trim();
    assert.ok(line);
    lines.add(line);
    assert.deepEqual(await progress(),before,'dialogue changed main save');
  }
  assert.equal(lines.size,3);
  await use('battle');
  await verifyWharf();
  assert.deepEqual(await progress(),before,'launch changed main save');
  if (!legacySave) {
    await finish(1);
    assert.equal(await available('journal'),false);
    assert.ok(await available('retry'));
    await use('campaign');
    assert.equal(await available('journal'),false);
    assert.deepEqual(await progress(),before,'loss changed main save');
    await page.reload();
    await use('story');
    assert.equal(await available('journal'),false);
    assert.deepEqual(await progress(),before,'loss changed persisted progress');
    await use('sideStory');
    await use('battle');
    await verifyWharf();
    await finish(1);
    await use('retry');
    await verifyWharf();
    assert.deepEqual(await progress(),before,'retry changed main save');
  }
  await finish(0);
  assert.deepEqual(await progress(),before,'victory changed main save');
  assert.equal(await page.evaluate(()=>save.wharfLog),true);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('eclipse-v1')).wharfLog),true);
  await readLog();
  assert.deepEqual(await progress(),before,'reading the journal changed main save');
  await page.reload();
  await use('story');
  assert.equal(await page.evaluate(()=>save.wharfLog),true);
  assert.deepEqual(await progress(),before,'persisted main progress changed');
  await readLog();
  await resumeMain();
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    for (const [index,[name,save]] of scenarios.entries()) {
      const viewport = sizes[index%sizes.length];
      const phone = viewport.width<1000;
      const page = await browser.newPage({viewport,isMobile:phone,hasTouch:phone});
      console.log(name,viewport);
      try { await checkStory(page,save); }
      finally { await page.close(); }
    }
    console.log('C3 OK');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
