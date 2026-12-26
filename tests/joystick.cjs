// Optional one-player joystick. Chromium dispatches real captured touch pointers.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const portrait={width:390,height:844},wide={width:844,height:390};
    const p=await browser.newPage({viewport:portrait,isMobile:true,hasTouch:true});
    p.setDefaultTimeout(7000);
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const option=key=>p.locator('[data-option="'+key+'"]');
    const track=p.locator('.joystick'),knob=track.locator('i');
    const point=async(selector,id=1)=>{
      const b=await p.locator(selector).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id};
    };
    async function launch(mode) {
      await tap(mode);
      await tap('arena');
      await tap('battle');
      await p.waitForSelector('.battleTools');
      await p.waitForFunction(()=>match.intro<=0);
    }
    async function released() {
      await p.waitForFunction(()=>!stick && !fingers.size && !$('.held,.engaged') &&
        inputs.every(side=>!Object.values(side).some(Boolean)));
      if (await knob.isVisible()) {
        await p.waitForFunction(()=>{
          const center=el=>{const r=el.getBoundingClientRect();return r.left+r.width/2;};
          return Math.abs(center($('.joystick'))-center($('.joystick i')))<1;
        });
      }
    }
    async function layout(size,insets={}) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize(size);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const b=await track.boundingBox();
      assert.ok(b.width>2*b.height && b.height>=44);
      const mirrored=await p.evaluate(()=>!!save.padMirror);
      assert.ok(mirrored ? b.x>size.width/2 : b.x+b.width<size.width/2);
      assert.ok(b.x>=(insets.left||0) && b.x+b.width<=size.width-(insets.right||0));
      assert.ok(b.y+b.height<=size.height-(insets.bottom||0));
      assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.solo .padkey')].every(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })));
    }

    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await tap('settings');
    assert.equal(await option('padStick').isChecked(),false);
    await p.setViewportSize({width:568,height:320});
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:47,right:47,bottom:21}});
    await p.locator('.panel.settings').evaluate(panel=>Promise.all(panel.getAnimations().map(a=>a.finished)));
    for (const enabled of [false,true]) {
      if (enabled) await option('padStick').tap();
      const panel=await p.locator('.panel.settings').boundingBox();
      assert.ok(panel.y>=0 && panel.y+panel.height<=299,'settings clipped by home indicator');
    }
    await p.locator('.settings .bar.gold').tap();
    await p.reload();
    await launch('training');
    await knob.waitFor();
    await layout({width:320,height:568},{top:44,bottom:34});
    await layout({width:568,height:320},{left:44,right:44,bottom:21});
    await layout({width:1280,height:720});
    await layout(portrait);
    const center=await point('.joystick'),right=await point('.solo .right'),left=await point('.solo .left');
    const attack=await point('.solo .light',2);
    const startX=await p.evaluate(()=>match.f[0].x);
    await touch('touchStart',{...center,x:center.x+3});
    assert.ok(await p.evaluate(()=>stick && !inputs[0].left && !inputs[0].right),'dead zone');
    await touch('touchMove',right);
    await p.waitForFunction(x=>inputs[0].right && match.f[0].x>x+15,startX);
    await touch('touchStart',right,attack);
    await p.waitForFunction(()=>inputs[0].light && inputs[0].right);
    await touch('touchMove',left,attack);
    await p.waitForFunction(()=>inputs[0].left && !inputs[0].right && inputs[0].light);
    await touch('touchMove',center,attack);
    await p.waitForFunction(()=>!inputs[0].left && !inputs[0].right && inputs[0].light);
    await touch('touchEnd');
    await released();

    // A direction change during hit stop must not leave a stale tap or release a held key.
    await p.evaluate(()=>{match.freeze=10;});
    await touch('touchStart',left);
    await touch('touchStart',left,{...right,id:2});
    assert.ok(await p.evaluate(()=>inputs[0].left && !inputs[0].right),'second thumb stole stick');
    await touch('touchMove',{...right,x:right.x+80},{...right,id:2});
    await p.waitForFunction(()=>inputs[0].right && !inputs[0].left);
    await touch('touchCancel');
    await released();
    assert.deepEqual(await p.evaluate(()=>taps[0]),{});

    await p.keyboard.down('KeyD');
    await touch('touchStart',right);
    await touch('touchMove',left);
    await p.waitForFunction(()=>inputs[0].left && inputs[0].right);
    await touch('touchCancel');
    // CDP may acknowledge cancellation before both pointercancel handlers ran.
    await p.waitForFunction(()=>!fingers.size);
    assert.ok(await p.evaluate(()=>inputs[0].right && taps[0].right && !taps[0].left));
    await p.keyboard.up('KeyD');
    await released();
    await touch('touchStart',left);
    await touch('touchStart',left,await point('[data-do=pause]',2));
    await p.waitForSelector('.panel.pause');
    await touch('touchEnd');
    await released();

    const previous=(await track.boundingBox()).width;
    await tap('settings');
    await option('padStick').tap();
    assert.equal(await knob.isVisible(),false);
    await option('padStick').tap();
    await option('padSize').fill('85');
    assert.ok((await track.boundingBox()).width<previous);
    await option('padSize').fill('115');
    await option('padMirror').tap();
    await p.locator('.settings .bar.gold').tap();
    await p.locator('.pause .bar.gold').tap();
    assert.ok((await track.boundingBox()).width>previous);
    await layout(portrait);
    await touch('touchStart',await point('.solo .left'));
    await layout(wide,{left:47,right:47,bottom:21});
    await released();
    await touch('touchCancel');

    for (const [direction,action] of [['left','jump'],['right','dash']]) {
      const from=await point('.solo .'+direction),to=await point('.solo .'+action);
      const guard=await point('.solo .block',2);
      await touch('touchStart',from,guard);
      for (let i=1;i<=8;i++) {
        await touch('touchMove',{id:1,x:from.x+(to.x-from.x)*i/8,y:from.y+(to.y-from.y)*i/8},guard);
      }
      await p.waitForFunction(([dir,key])=>inputs[0][dir] && inputs[0][key] && inputs[0].block,[direction,action]);
      await touch('touchCancel');
      await released();
      assert.deepEqual(await p.evaluate(()=>taps[0]),{});
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padStick && save.padMirror && save.padSize===115));
    await launch('versus');
    assert.equal(await track.count(),0);
    assert.equal(await p.locator('.double .padkey').count(),16);
    assert.deepEqual(errors,[]);
    console.log('Joystick OK: touch, hold, reverse, combos, cancel, rotate, mirrored layout, safe area, PvP');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
