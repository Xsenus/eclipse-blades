'use strict';
// GAME_URL=http://127.0.0.1:4173/ RUNS=5 node tests/hud-shade.cjs
// RUNS=0 for correctness alone. Timings are informational, not FPS targets.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const runs=Number(process.env.RUNS??0);
assert.ok(Number.isInteger(runs) && runs>=0);
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function check(browser,dpr) {
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    const pixels=await page.evaluate(async()=>{
      await document.fonts.ready;
      activate('versus');
      activate('arena');
      await launch();
      match.intro=0;
      const original=shadeMeters;
      function capture(paint) {
        shadeMeters=paint;
        ctx.resetTransform();
        ctx.fillStyle='#394123';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        drawMatch(match,false);
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      }
      function compare() {
        const direct=capture(paintMeterShade),fast=capture(original);
        const limit=canvas.width*meterLayer.height*4;
        let max=0;
        for (let i=0;i<direct.length;i++) {
          if (direct[i]===fast[i]) continue;
          if (i>=limit) throw Error('Pixels changed below HUD shade');
          max=Math.max(max,Math.abs(direct[i]-fast[i]));
        }
        return max;
      }
      const native=meterLayer;
      const initial=compare();
      match.f[0].hp=19;match.f[1].energy=86;match.time=7;
      const changed=compare();
      if (meterLayer!==native) throw Error('Redrew static shade on meter update');
      native.dispatchEvent(new Event('contextlost'));
      drawMatch(match,false);
      if (!meterLayer || meterLayer===native) throw Error('Lost shade was not rebuilt');
      for (let i=0;i<5;i++) adjustResolution(.1);
      const reduced=compare();
      if (meterLayer===native || meterLayer.width!==960 || meterLayer.height!==120)
        throw Error('Shade out of sync with adaptive resolution');
      adjustResolution(0);
      drawMatch(match,false);
      if (meterLayer.width!==native.width) throw Error('Native size not restored');
      window.batch=(fast,hudOnly,count)=>{
        shadeMeters=fast?original:paintMeterShade;
        for (let i=0;i<count;i++) {
          match.clock=i/60;
          match.time=75-i/60;
          match.f[0].energy=40+i/25;
          match.f[1].energy=57+i/25;
          match.f[0].trailHp=100-i*.7;
          if (hudOnly) hud(match,false,null,720);
          else drawMatch(match,false);
        }
        // Include the cost of completing pending canvas work, once per batch.
        ctx.getImageData(0,0,1,1);
        shadeMeters=original;
      };
      return {width:canvas.width,maxChannelError:Math.max(initial,changed,reduced)};
    });
    // Alpha composition via the intermediate buffer can round channels differently.
    assert.ok(pixels.maxChannelError<=3,JSON.stringify(pixels));
    console.log('DPR',dpr,pixels);
    if (runs) {
      const cdp=await page.context().newCDPSession(page);
      await cdp.send('Performance.enable',{timeDomain:'threadTicks'});
      const cpu=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
      for (const hudOnly of [true,false]) {
        const samples=[[],[]],count=hudOnly?100:24;
        for (let i=0;i<=runs;i++) for (const fast of i%2?[1,0]:[0,1]) {
          const start=await cpu();
          await page.evaluate(args=>window.batch(...args),[fast,hudOnly,count]);
          const elapsed=await cpu()-start;
          if (i) samples[fast].push(1000*elapsed/count);
        }
        const [before,after]=samples.map(median);
        console.log(hudOnly?'HUD':'Frame',runs,'pairs, median CPU ms per draw',before.toFixed(3),'→',after.toFixed(3));
      }
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{
      shadeMeters=()=>{throw Error('Portrait mode used the landscape shade');};
      resize();
      drawFight();
    });
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {for (const dpr of [2,3]) await check(browser,dpr);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
