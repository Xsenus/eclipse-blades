'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/edge-tap.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:2});
    const errors=[];
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    const cdp=await p.context().newCDPSession(p);
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const option=p.locator('[data-option=padEdge]');
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS,name+'.jpg'),quality:95});
    };
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frame();
    };
    const held=async(...actions)=>{
      const current=await p.evaluate(()=>Object.keys(inputs[0]).filter(k=>inputs[0][k]).sort());
      assert.deepEqual(current,actions.sort());
    };
    const touch=async(type,...touchPoints)=>{
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await frame();
    };
    const start=(...points)=>touch('touchStart',...points);
    const move=(...points)=>touch('touchMove',...points);
    const cancel=async()=>{
      await touch('touchCancel');
      await p.waitForFunction(()=>!fingers.size && !stick && !$('.held,.edgeHit'));
    };
    async function center(selector,id=1) {
      const r=await p.locator(selector).boundingBox();
      return {x:r.x+r.width/2,y:r.y+r.height/2,id};
    }
    const launch=mode=>p.evaluate(async mode=>{
      home();activate(mode);activate('arena');await launch();
      if (mode==='training') {activate('pause');activate('sparring');activate('sparStart');}
      match.intro=0;match.freeze=60;
    },mode);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>localStorage.setItem(slot,JSON.stringify({padStick:true,padSlide:true,muted:true})));
    await p.reload();
    await tap('settings');await tap('attackBuffer');
    assert.equal(await option.isChecked(),false);
    await option.tap();
    for(const screen of screens) {
      await resize(screen);
      await p.locator('.attackBuffer').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      const safe=await p.evaluate(({left=0,right=0,top=0,bottom=0})=>{
        const panel=$('.attackBuffer'),r=panel.getBoundingClientRect();
        return r.left>=left && r.right<=innerWidth-right && r.top>=top && r.bottom<=innerHeight-bottom &&
          panel.scrollHeight<=panel.clientHeight+1 && panel.scrollWidth<=panel.clientWidth+1 &&
          [...panel.querySelectorAll('label,input,button')].every(b=>{
            const q=b.getBoundingClientRect();
            return (b.tagName==='INPUT'||q.height>=44) && b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
          });
      },screen[2]);
      assert.ok(safe,'Clipped toggles at '+screen[0]);
      await shot('settings-'+screen[0]);
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.do),'attackBuffer');
    await p.reload();
    assert.ok(await p.evaluate(()=>save.padEdge && save.padSlide && save.padStick));
    await launch('training');
    const actions=['light','heavy','block','special'];
    for (const [i,screen] of screens.entries()) {
      await resize(screen);
      const mirror=!!(i%2);
      await p.evaluate(({mirror,i})=>{
        clearInput();
        save.padMirror=mirror;
        save.padSize=[85,115,100,105][i];
        save.padLayout={[layoutKey()]:i<2?{}:{
          attackX:.28,order:['dash','jump','special','light','heavy','block']
        }};
        applyPadOptions();displayLayout();
      },{mirror,i});
      await frame();
      const pos={};
      for(const name of actions) pos[name]=await p.locator('#pads .'+name).boundingBox();
      const key=(name,id=2)=>({id,x:pos[name].x+pos[name].width/2,y:pos[name].y+pos[name].height/2});
      const sign=mirror?1:-1;
      const near=(name,distance)=>({...key(name),x:key(name).x+sign*(pos[name].width/2+distance)});
      const inner=i<2?'light':'heavy',outer=i<2?'heavy':'block';
      const mid={...key(inner),x:(key(inner).x+key(outer).x)/2};
      const pad=await p.locator('.joystick').boundingBox();
      const stick={id:1,x:pad.x+pad.width*.7,y:pad.y+pad.height/2};
      // At 9 px from the rim even a real touch can target the canvas.
      await start(stick,near(inner,9));
      await held('right',inner);
      assert.equal(await p.locator('.edgeHit.held.'+inner).count(),1);
      await shot('edge-'+screen[0]);
      await move(stick,mid);await held('right',inner);
      await move(stick,key(outer));await held('right',outer);
      assert.equal(await p.locator('.edgeHit').count(),0);
      await cancel();
      // Chromium may forward the midpoint to either button. The opt-in
      // rule uses physical coordinates and leaves an ambiguous tap neutral.
      for(const point of [mid,{...mid,x:mid.x+.4},near(inner,12),
        {...key(inner),y:screen[1]-screen[2].bottom+2}]) {
        await start(point);await held();await cancel();
      }
      for(const [offset,name] of [[1.7,inner],[-1.7,outer]]) {
        await start({...mid,x:mid.x+sign*offset});await held(name);await cancel();
      }
      for(const name of actions) {
        const point=key(name);
        const above=point.y<key(inner).y-2;
        await start({...point,y:point.y+(above?-1:1)*(pos[name].height/2+3)});
        await held(name);await cancel();
        await start(point);await held(name);
        assert.equal(await p.locator('.edgeHit').count(),0);
        await cancel();
      }
      assert.ok(await p.evaluate(()=>!hasTaps()));
      console.log('Rims, ambiguous gaps, safe areas, direct presses, slide and two thumbs OK',screen[0],screen[1]);
    }
    const heavy=await p.locator('.pad0 .heavy').boundingBox();
    const outside={x:heavy.x+heavy.width+9,y:heavy.y+heavy.height/2,id:1};
    const exact=await center('.pad0 .heavy',2);
    await start(outside);await start(outside,exact);
    await move(await center('.pad0 .block'),exact);
    await held('block','heavy');
    await cancel();
    // A corrected tap follows the normal strike queue. A corrected block
    // on the other side of the cluster must be able to revoke it.
    await p.evaluate(()=>{
      const a=match.f[0];
      match.startAttack(a,'light');
      a.struck=true;a.time=moves.light.end-.1;
      window.stepOnce=()=>{match.freeze=0;fightStep();match.freeze=60;drawFight();};
    });
    await start(outside);await touch('touchEnd');
    assert.ok(await p.evaluate(()=>{stepOnce();return match.f[0].buffer==='heavy' && !!$('.heavy.queued');}));
    const block=await p.locator('.pad0 .block').boundingBox();
    await start({id:1,x:block.x-9,y:block.y+block.height/2});
    await held('block');
    assert.ok(await p.evaluate(()=>{stepOnce();return !match.f[0].buffer && !$('.queued');}));
    await cancel();
    await p.evaluate(()=>{match.reset(false);match.freeze=60;});
    await start(outside);
    await start(outside,await center('[data-do=pause]',2));
    await touch('touchEnd');
    assert.ok(await p.evaluate(()=>dialog==='pause' && !fingers.size && !$('.held,.edgeHit')));
    await tap('close');
    await start(outside);
    await resize(screens[2]);
    await held();await cancel();
    await resize(screens[3]);
    await start(outside);await touch('touchEnd');
    await p.evaluate(()=>{match.freeze=0;});
    await p.waitForFunction(()=>match.f[0].action==='heavy');
    await tap('pause');await tap('settings');await tap('attackBuffer');
    await option.tap();await tap('close');await tap('close');await tap('close');
    assert.ok(await p.evaluate(()=>!dialog && save.padEdge===false));
    await start(outside);
    assert.equal(await p.locator('.edgeHit').count(),0);
    await cancel();
    await p.evaluate(()=>{save.padEdge=true;});
    await launch('versus');
    await start(await center('.pad0 .light'),await center('.pad1 .block',2));
    assert.ok(await p.evaluate(()=>inputs[0].light && inputs[1].block && !$('.edgeHit')));
    await cancel();
    assert.deepEqual(errors,[]);
    console.log('Pause, rotation, actual combat, disabling and PvP isolation OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
