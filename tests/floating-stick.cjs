'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/floating-stick.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(e.message));
    const cdp=await p.context().newCDPSession(p);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const option=id=>p.locator('[data-option="'+id+'"]');
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,name+'.jpg'),quality:95});
    };
    async function resize([width,height,insets]) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frame();
    }
    const track=p.locator('.joystick');
    const point=async(selector,id=2)=>{
      const r=await p.locator(selector).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    let timestamp=0;
    async function touch(type,...touchPoints) {
      if (type==='touchStart') timestamp=Math.max(timestamp,Date.now()/1000);
      timestamp+=.025;
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
      await frame();
    }
    const released=async()=>{
      await p.waitForFunction(()=>!stick && !fingers.size && !$('.held,.engaged') &&
        !Object.values(inputs[0]).some(Boolean));
      assert.ok(await track.evaluate(t=>!t.style.getPropertyValue('--origin-x') &&
        !t.style.getPropertyValue('--origin-y') && !t.style.getPropertyValue('--offset')));
    };
    const neutral=()=>p.evaluate(()=>!inputs[0].left && !inputs[0].right);
    const checkCap=async(origin,insets)=>{
      assert.ok(await track.evaluate((t,{origin,insets:{left=0,right=0,top=0,bottom=0}})=>{
        const r=t.getBoundingClientRect(),cap=t.querySelector('i').getBoundingClientRect();
        const marker=getComputedStyle(t,'::after');
        return Math.abs(stick.center-origin.x)<1 && Math.abs(r.left+t.clientLeft+parseFloat(marker.left)-origin.x)<1 &&
          Math.abs(r.top+t.clientTop+parseFloat(marker.top)-origin.y)<1 &&
          cap.left>=r.left && cap.right<=r.right && cap.top>=r.top && cap.bottom<=r.bottom &&
          r.left>=left && r.right<=innerWidth-right && r.top>=top && r.bottom<=innerHeight-bottom;
      },{origin,insets}),'Cap escaped its track or neutral marker drifted');
    };
    const launch=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForFunction(()=>view==='fight' && match.intro<=0);
    };

    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await tap('settings');
    assert.ok(!await option('padFloating').isVisible());
    await option('padStick').tap();
    assert.ok(!await option('padFloating').isChecked());
    // An existing custom layout with the old fixed stick must stay fixed.
    await p.evaluate(()=>{
      save.padLayout={portrait:{moveX:.4,moveY:.35},landscape:{moveX:.4,moveY:.35}};
      persist();
    });
    await p.reload();
    await launch('training');
    const r=await track.boundingBox();
    await touch('touchStart',{id:1,x:r.x+r.width*.25,y:r.y+r.height/2});
    assert.ok(await p.evaluate(()=>inputs[0].left && !game.hasAttribute('data-floating')));
    await shot('fixed');
    await touch('touchCancel');
    await released();
    await tap('pause');await tap('settings');
    await option('padFloating').tap();
    await option('padGestures').tap();
    await option('padStick').tap();
    assert.ok(!await option('padFloating').isVisible());
    await option('padStick').tap();
    assert.ok(await option('padFloating').isChecked());
    for (const screen of screens) {
      await resize(screen);
      assert.ok(await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
        const panel=$('.settings'),r=panel.getBoundingClientRect();
        return r.left>=left && r.right<=innerWidth-right && r.top>=top && r.bottom<=innerHeight-bottom &&
          panel.scrollHeight<=panel.clientHeight+1 && [...panel.querySelectorAll('input,button')].every(b=>{
            const q=b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
          });
      },screen[2]),'Settings clipped at '+screen[0]);
      await shot('settings-'+screen[0]);
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padStick && save.padFloating && save.padGestures && save.padLayout.portrait.moveX===.4));
    await launch('training');
    await tap('pause');await tap('sparring');await tap('sparStart');
    await p.evaluate(()=>{match.freeze=60;});
    await shot('floating-idle');
    for (const screen of screens) {
      await resize(screen);
      const r=await track.boundingBox(),h=r.height;
      const origin={id:1,x:r.x+r.width*.30,y:r.y+h*.55};
      const guard=await point('.pad0 .block');
      await touch('touchStart',origin);
      await checkCap(origin,screen[2]);
      assert.ok(await neutral());
      await touch('touchMove',{...origin,x:origin.x+3});
      assert.ok(await neutral(),'Minor thumb drift caused movement');
      await touch('touchMove',{...origin,x:origin.x+h*.46});
      assert.ok(await p.evaluate(()=>inputs[0].right && !inputs[0].left && !taps[0].dash));
      await checkCap(origin,screen[2]);
      await shot('floating-'+screen[0]);
      await touch('touchStart',{...origin,x:origin.x+h*.46},guard);
      await touch('touchMove',{...origin,x:origin.x-h*.4},guard);
      assert.ok(await p.evaluate(()=>inputs[0].left && !inputs[0].right && inputs[0].block));
      await touch('touchCancel');
      await released();
      for(const x of [r.x+2,r.x+r.width-2]) {
        const edge={id:1,x,y:r.y+h/2};
        await touch('touchStart',edge);
        assert.ok(await neutral());
        await checkCap(edge,screen[2]);
        await touch('touchCancel');
      }
      console.log('Floating origin, rim, safe area, reversal and block OK',screen[0],screen[1]);
    }

    await tap('pause');await tap('settings');
    await option('padMirror').tap();await option('padSize').fill('115');
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    await resize(screens[2]);
    const box=await track.boundingBox(),h=box.height;
    const start={id:1,x:box.x+.7*box.width,y:box.y+.5*h};
    const walk={...start,x:start.x-.55*h},dash={...start,x:start.x-h};
    assert.ok(start.x>844/2);
    await touch('touchStart',start);
    await touch('touchMove',walk);
    await shot('mirrored');
    await touch('touchMove',{...start,x:start.x-.74*h});
    timestamp+=.4;
    await touch('touchMove',dash);
    assert.ok(await p.evaluate(()=>inputs[0].left && !taps[0].dash));
    await touch('touchCancel');
    await touch('touchStart',start);
    await touch('touchMove',dash);
    assert.ok(await p.evaluate(()=>taps[0].dash && taps[0].dashDirection===-1));
    await touch('touchCancel');
    await released();
    assert.deepEqual(await p.evaluate(()=>taps[0]),{});
    await touch('touchStart',start);
    await touch('touchMove',{...walk,y:start.y-h*.75});
    assert.ok(await p.evaluate(()=>taps[0].jump && inputs[0].left && !taps[0].dash));
    await p.evaluate(()=>{match.freeze=0;});
    await p.waitForFunction(()=>match.f[0].y>0);
    await touch('touchStart',walk,await point('[data-do=pause]'));
    await touch('touchEnd');
    await released();
    await tap('close');
    await touch('touchStart',start);
    await touch('touchMove',walk);
    await resize(screens[3]);
    await released();
    await touch('touchCancel');
    // With gestures off, crossing the track only steers. The thumb can then
    // slide onto the actual jump/dash button without dropping direction.
    await tap('pause');await tap('settings');
    await option('padGestures').tap();await option('padSize').fill('85');
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    await p.evaluate(()=>{match.freeze=30;});
    const from=await point('.pad0 .right',1),to=await point('.pad0 .left',1);
    for (const key of ['jump','dash']) {
      await touch('touchStart',from);
      await touch('touchMove',to);
      assert.ok(await p.evaluate(()=>inputs[0].left && !taps[0].dash && !taps[0].jump));
      await touch('touchMove',await point('.pad0 .'+key,1));
      assert.ok(await p.evaluate(key=>inputs[0].left && inputs[0][key],key));
      await touch('touchCancel');
      await released();
    }
    await tap('pause');await tap('home');
    await launch('versus');
    assert.equal(await track.count(),0);
    assert.deepEqual(errors,[]);
    console.log('Fixed default, persistence, mirror, gestures, pause, rotation and PvP OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
