// Run with the game served over HTTP. Use real touchscreen hit testing.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const phone = {width:390,height:844};
    const page = await browser.newPage({viewport:phone, hasTouch:true, isMobile:true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const tap = id => page.locator('[data-do="'+id+'"]').first().tap();
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    for (const mode of ['story','duel','versus','training','survival']) {
      await tap(mode);
      if (mode==='story') await tap('continue');
      else if (mode!=='survival') await tap('arena');
      await tap(mode==='survival'?'run':'battle');
      await page.waitForSelector('.battleTools');
      await page.keyboard.down('KeyD');
      for (const size of [phone,{width:844,height:390}]) {
        await page.setViewportSize(size);
        const box = await page.locator('[data-do=pause]').boundingBox();
        await page.touchscreen.tap(box.x+box.width/2, box.y+box.height/2);
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate('dialog'),'pause',mode+' '+size.width);
        const paused = await page.evaluate('match.clock');
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate('match.clock'), paused);
        await page.keyboard.up('KeyD');
        await tap('close');
        await page.waitForFunction(t=>match.clock>t,paused);
        assert.equal(await page.evaluate('!!inputs[0].right'),false);
      }
      await page.keyboard.press('Escape');
      await tap('home');
      await page.setViewportSize(phone);
      console.log(mode, 'OK');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error); process.exitCode=1;});
