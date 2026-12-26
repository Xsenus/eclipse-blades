'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/double-tap.cjs
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const cdp=await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    p.setDefaultTimeout(8000);
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frame();
    };
    const shot=async name=>{
      if(process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,name+'.jpg'),quality:95});
    };
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const option=name=>p.locator('[data-option="'+name+'"]');
    const pad=name=>p.locator('.pad0 .'+name);
    const finger=async(name,id=1)=>{
      const r=await pad(name).boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    // Supply the event clock explicitly. A slow CI frame must not turn a
    // short tap into a hold or hide a missing timeout check.
    let timestamp;
    async function touch(type,...touchPoints) {
      timestamp+=.025;
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
      if (type==='touchMove') await frame();
    }
    const launch=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForFunction(()=>view==='fight' && match!==null);
      if (mode==='training') {await tap('pause');await tap('sparring');await tap('sparStart');}
      await p.evaluate(()=>{match.intro=0;match.freeze=60;});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({muted:true,padSize:115,padSlide:true,padEdge:true})));
    await p.reload();
    await tap('settings');
    const toggle=option('doubleTap');
    assert.equal(await toggle.isChecked(),false);
    await toggle.tap();
    await option('padStick').tap();
    assert.equal(await toggle.count(),0);
    await option('padStick').tap();
    assert.equal(await toggle.isChecked(),true);
    for (const screen of screens) {
      await resize(screen);
      assert.deepEqual(await p.evaluate(({top=0,bottom=0,left=0,right=0})=>{
        const panel=$('.settings'),r=panel.getBoundingClientRect(),bad=[];
        if (r.top<top || r.bottom>innerHeight-bottom || r.left<left || r.right>innerWidth-right) bad.push('insets');
        if (panel.scrollHeight>panel.clientHeight+1 || panel.scrollWidth>panel.clientWidth+1)
          bad.push([panel.scrollHeight,panel.clientHeight,panel.scrollWidth,panel.clientWidth]);
        for (const b of panel.querySelectorAll('button,input,.doubleTapOption')) {
          const q=b.getBoundingClientRect();
          if (q.width && !b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))) bad.push(b.outerHTML.slice(0,80));
        }
        return bad;
      },screen[2]),[],'Settings at '+screen[0]);
      await shot('double-tap-'+screen[0]);
    }
    await p.reload();
    assert.ok(await p.evaluate(()=>save.doubleTap===true && !save.padStick));
    await launch('training');

    timestamp=Date.now()/1000;
    const reset=(buffer=false,mirror=false,cooldown=0)=>p.evaluate(([buffer,mirror,cooldown])=>{
      clearInput();match.reset(false);match.intro=0;match.freeze=60;
      save.dashBuffer=buffer;save.padMirror=mirror;applyPadOptions();
      match.f[0].cooldown=cooldown;
    },[buffer,mirror,cooldown]);
    const step=(n=1)=>p.evaluate(n=>{
      match.freeze=0;
      for (let i=0;i<n;i++) fightStep();
      match.freeze=60;
      const a=match.f[0];
      return {dash:a.action==='dash',heading:a.heading,queue:a.nextDash||0};
    },n);
    const press=async(point,hold=0)=>{
      await touch('touchStart',point);
      timestamp+=hold;
      await touch('touchEnd');
    };
    for (const [i,screen] of screens.entries()) {
      await resize(screen);
      for (const key of ['left','right']) {
        const heading=key==='left'?-1:1,buffer=!!(i%2);
        await reset(buffer,i>=2,buffer ? .12 : 0);
        const point=await finger(key);
        await press(point);
        assert.equal((await step()).dash,false);
        assert.equal(await pad(key).evaluate(el=>el.classList.contains('tapReady')),true);
        await press(point);
        if (buffer) {
          assert.equal((await step()).queue,heading);
          await press(await finger(key==='left'?'right':'left'));
        }
        assert.deepEqual(await step(buffer?16:1),{dash:true,heading,queue:0});
        await press(point);
        assert.equal((await step(120)).dash,false);
      }
      console.log('Double tap and heading OK',screen[0],screen[1]);
    }
    await reset();
    const left=await finger('left'),right=await finger('right'),guard=await finger('block',2);
    const reject=async(name,scenario)=>{
      await reset();
      timestamp=Date.now()/1000;
      await scenario();
      assert.equal((await step()).dash,false,name);
      assert.ok(await p.evaluate(()=>!fingers.size && !match.f[0].nextDash),name);
    };
    await reject('disabled',async()=>{
      await p.evaluate(()=>{save.doubleTap=false;});
      await press(left);await press(left);
      await p.evaluate(()=>{save.doubleTap=true;});
    });
    await reject('late',async()=>{await press(left);timestamp+=.32;await press(left);});
    await reject('walk then tap',async()=>{await press(left,.3);await press(left);});
    await reject('tap then walk',async()=>{await press(left);await press(left,.3);});
    await reject('reverse',async()=>{await press(left);await press(right);await press(left);});
    await reject('slide back',async()=>{
      await press(left);await touch('touchStart',left);
      await touch('touchMove',right);await touch('touchMove',left);await touch('touchEnd');
    });
    await reject('cancel',async()=>{
      await press(left);await touch('touchStart',left);await touch('touchCancel');await press(left);
    });
    await reject('two thumbs on arrows',async()=>{
      await touch('touchStart',left);await touch('touchStart',left,{...right,id:2});
      await touch('touchEnd');await press(left);
    });
    await reject('guard',async()=>{
      await press(left);await touch('touchStart',guard);
      await touch('touchStart',guard,left);await touch('touchEnd');
    });
    await reject('blocked by root',async()=>{
      await press(left);
      await p.evaluate(()=>{match.f[0].rootTime=.25;});
      await press(left);
      assert.ok(await p.evaluate(()=>!taps[0].dash));
    });
    await reject('new round',async()=>{
      await press(left);
      await p.evaluate(()=>{match.reset(false);match.intro=0;match.freeze=60;});
      await press(left);
    });
    await reject('pause',async()=>{
      await press(left);await tap('pause');await p.locator('.pause .bar.gold').tap();await press(left);
    });
    await reject('rotation',async()=>{
      await press(left);await resize(screens[2]);await press(await finger('left'));
    });
    await reset(true,false,.4);
    const target=await finger('right');
    await press(target);await press(target);
    const early=await step();
    assert.ok(!early.dash && !early.queue,'an early double tap must not bypass cooldown');
    await reset(true,false,.12);
    await press(target);await press(target);
    assert.equal((await step()).queue,1);
    await press(await finger('block'));
    assert.equal((await step(20)).dash,false);
    // An attack on the other thumb doesn't steal the directional pointer.
    await reset(true);
    await press(target);await touch('touchStart',target);
    await touch('touchStart',target,await finger('light',2));
    assert.ok(await p.evaluate(()=>inputs[0].light && inputs[0].right));
    await touch('touchEnd');
    assert.equal((await step()).dash,true);
    await tap('pause');await tap('home');await launch('versus');
    for (const side of [0,1]) {
      const r=await p.locator('.pad'+side+' .left').boundingBox();
      const point={id:1,x:r.x+r.width/2,y:r.y+r.height/2};
      await press(point);await press(point);await step();
      assert.ok(await p.evaluate(()=>match.f.every(a=>a.action!=='dash' && !a.nextDash)));
    }
    assert.deepEqual(errors,[]);
    console.log('Hold, slide, interruptions, multitouch, rotation, cooldown, PvP OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
