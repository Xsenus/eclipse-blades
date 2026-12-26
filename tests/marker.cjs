// The warning must be visible near both upper corners of the damage area.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const page=await browser.newPage();
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    for (const side of [0,1]) {
      const visible=await page.evaluate(side=>{
        const b=fighter(heroIndex('saira'),side);
        b.beacon={x:510,elapsed:.25,pulses:1};
        const {radius,height}=beaconSpec;
        ctx.save();
        ctx.resetTransform();
        ctx.fillStyle='black';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        drawBeacon(b,!!side);
        ctx.restore();
        const bright=(x,y)=>Math.max(...ctx.getImageData(x,y,1,1).data.slice(0,3))>150;
        return [-1,1].every(dir=>bright(510+dir*(radius-2),floorY-height) &&
          bright(510+dir*radius,floorY-height+5) && !bright(510+dir*radius,floorY-height-6));
      },side);
      assert.ok(visible);
    }
    console.log('Both upper corners visible for each player');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
