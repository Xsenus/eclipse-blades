'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/light-graphics.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage({
      viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // Step the simulation explicitly to avoid triggering automatic fallback under host load.
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await page.evaluate(()=>activate('settings'));
    const light=page.locator('[data-option="lightGraphics"]');
    const eco=page.locator('[data-option="eco"]');
    assert.equal(await light.isChecked(),false);
    for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>{
        const row=$('.graphicsOptions'),box=row.getBoundingClientRect();
        if (row.scrollWidth>row.clientWidth+1 || box.left<0 || box.right>innerWidth ||
            box.top<0 || box.bottom>innerHeight) throw Error('Graphics settings overflow');
        for (const input of row.querySelectorAll('input')) {
          const r=input.getBoundingClientRect();
          if (document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==input)
            throw Error('Graphics settings overlap');
        }
      });
      await light.tap();
      assert.equal(await light.isChecked(),true);
      assert.equal(await eco.isChecked(),false);
      if (width!==844) await light.tap();
    }
    await page.reload();
    assert.equal(await page.evaluate(()=>save.lightGraphics),true);
    const start=mode=>page.evaluate(async mode=>{
      home();
      activate(mode);
      activate('arena');
      arena=arenaIndex('roofs');
      await launch();
      match.intro=0;
      match.f[1].x=match.f[0].x+170;
      drawFight();
    },mode);
    const size=()=>page.evaluate(()=>[canvas.width,canvas.height,game.classList.contains('reduced')]);
    const cadence=()=>page.evaluate(()=>{nextPaint=null;return [0,16,34].map(t=>paintDue(t));});
    await start('versus');
    assert.deepEqual(await size(),[960,540,true]);
    assert.deepEqual(await cadence(),[true,true,true]);
    await page.locator('.pad1 .light').tap();
    const clock=await page.evaluate(()=>{
      for (let i=0;i<20;i++) fightStep();
      if (match.f[0].hp!==92) throw Error('Second player tap lost');
      activate('pause');
      activate('settings');
      return match.clock;
    });
    await eco.tap();
    assert.deepEqual(await size(),[960,540,true]);
    assert.deepEqual(await cadence(),[true,false,true]);
    await light.tap();
    assert.deepEqual(await size(),[1392,783,false]);
    assert.deepEqual(await cadence(),[true,false,true]);
    await light.tap();
    assert.deepEqual(await size(),[960,540,true]);
    assert.equal(await page.evaluate(()=>{
      activate('close');activate('close');
      if(dialog || match.f[0].hp!==92) throw Error('Pause state lost');
      return match.clock;
    }),clock);
    console.log('Settings, reload, PvP, pause and 30 FPS OK');
    await start('training');
    // Compare the full foreground at fixed resolution. Suppress only the
    // background, whose density is deliberately different between modes.
    const rain=await page.evaluate(()=>{
      if(!match.practice) throw Error('Training did not start');
      const source=weather;
      const counts=[];
      for (const enabled of [false,true]) {
        save.lightGraphics=enabled;
        let lines=0;
        ctx.lineTo=()=>lines++;
        source('roofs',.5,0);
        delete ctx.lineTo;
        counts.push(lines);
      }
      match.f[0].action='special';
      match.f[0].time=.18;
      match.effect('hit',match.f[1]);
      weather=()=>{
        ctx.fillStyle='#142035';
        ctx.fillRect(-10,-10,1300,740);
      };
      const snapshot=enabled=>{
        save.lightGraphics=enabled;
        drawMatch(match,false);
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const a=snapshot(false),b=snapshot(true);
      weather=source;
      if (!a.every((n,i)=>n===b[i])) throw Error('Combat graphics changed');
      return counts;
    });
    assert.deepEqual(rain,[95,38]);
    for(const [width,height] of [[320,568],[390,844],[568,320]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>{resize();drawFight();showLesson();});
      const [w,h,reduced]=await size();
      assert.ok(reduced && w*h<=960*540 && w>0 && h>0);
      assert.ok(await page.locator('.lesson').isVisible());
    }
    assert.deepEqual(errors,[]);
    console.log('Training, rotation, pixel budget, 95 → 38 rain streaks and identical combat layer OK');
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
