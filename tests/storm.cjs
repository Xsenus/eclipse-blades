// View the two new specials at exact simulation steps on every form factor.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    p.setDefaultTimeout(10000);
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+name+'-'+p.viewportSize().width+'.jpg',quality:90});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [raik,lumi,forge,heights]=await p.evaluate(()=>[heroIndex('raik'),heroIndex('lumi'),arenaIndex('forge'),arenaIndex('heights')]);
    for (const [width,height] of [[390,844],[1280,720],[320,568],[844,390]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      const storm=width===390 || width===1280;
      await tap('hero:'+raik);
      await tap('player:1');
      await tap('hero:'+lumi);
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('profile');
      await tap('arena');
      await tap('stage:'+(storm?forge:heights));
      await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
      await shot('map');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        // Keep the real render, audio and physics; manually advance the match.
        const advance=match.step.bind(match);
        match.step=()=>{};
        match.intro=0;
        window.seekStorm=(side,ticks,dist)=>{
          match.reset(false);match.intro=0;
          match.f[0].x=640-dist/2;match.f[1].x=640+dist/2;
          match.f[side].energy=100;
          const keys=[{},{}];keys[side].special=true;
          advance(1/120,keys);
          for(let i=0;i<ticks;i++) advance(1/120,[{},{}]);
          drawFight();
        };
      });
      for (const [side,ticks,d,name] of [[0,45,285,'tell'],[0,60,285,'impact'],[1,85,600,'blade'],[1,160,600,'return']]) {
        await p.evaluate(args=>seekStorm(...args),[side,ticks,d]);
        await shot(name);
        if (name==='impact') assert.equal(await p.evaluate(()=>match.f[1].hp),78);
        if (name==='return') assert.ok(await p.evaluate(()=>match.f[1].crescent?.returning));
      }
      await tap('pause');await tap('home');
      console.log(width,height,'OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
