'use strict';
// GAME_URL=http://127.0.0.1:4173/ node tests/pad-layout.cjs
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const screens=[
      [320,568,{top:44,bottom:34}],[568,320,{left:47,right:47,bottom:21}],
      [844,390,{left:47,right:47,bottom:21}],[390,844,{top:47,bottom:34}]
    ];
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    p.setDefaultTimeout(8000);
    const cdp=await p.context().newCDPSession(p),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const tap=id=>p.locator(':is(#screen:not([inert]),#overlay) [data-do="'+id+'"]').first().tap();
    const resize=async([width,height,insets])=>{
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await p.waitForFunction(([w,h])=>innerWidth===w && innerHeight===h,[width,height]);
      await frame();
    };
    const key=(action,root='.previewPad')=>p.locator(root+' .padkey.'+action);
    const finger=async(el,id=1)=>{
      const r=await el.boundingBox();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    async function touch(type,...touchPoints) {
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await frame();
    }
    async function drag(from,to,end='touchEnd') {
      await touch('touchStart',await finger(key(from)));
      await touch('touchMove',await finger(key(to)));
      if (end) await touch(end);
    }
    async function check(screen,expected) {
      const issues=await p.evaluate(({insets:{left=0,right=0,top=0,bottom=0},expected})=>{
        const root=$(dialog==='layout'?'.layout':'#pads');
        const issues=[],actual=[];
        for (const b of root.querySelectorAll('.padkey,[data-do],input')) {
          const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          const action=b.dataset.control;
          if (r.x<left || r.y<top || r.right>innerWidth-right || r.bottom>innerHeight-bottom ||
              (!b.matches('input') && (r.width<44 || r.height<44))) issues.push(['unsafe',action||b.dataset.do,r.toJSON(),innerWidth,innerHeight]);
          if (action==='left'||action==='right') continue;
          if (!b.contains(document.elementFromPoint(x,y))) issues.push(['blocked',action||b.dataset.do]);
          if (!action) continue;
          const group=b.closest('[data-cluster]'),g=group.getBoundingClientRect();
          if((g.x<innerWidth/2)!==((group.dataset.cluster==='move')!==save.padMirror)) issues.push('mirror');
          if(dialog==='layout' && $('.layoutTools').getBoundingClientRect().bottom>g.top) issues.push('tools');
          const column=Number((x>g.x+g.width/2)!==save.padMirror);
          const row=group.dataset.cluster==='move'?0:y>g.y+g.height/2?2:1;
          actual[row*2+column]=action;
          if (dialog==='layout') {
            const hint=b.getAttribute('aria-description')||'';
            if (!hint.endsWith(x>g.x+g.width/2?'справа':'слева') ||
                !hint.includes(row===2?'нижний':'верхний')) issues.push('slot '+action);
          }
          if (b.getAttribute('aria-label')!==controlNames[actions.indexOf(action)]) issues.push('name '+action);
        }
        if (actual.join()!==expected.join()) issues.push(['order',actual,expected]);
        return issues;
      },{insets:screen[2],expected});
      assert.deepEqual(issues,[],screen[0]+'×'+screen[1]+': '+JSON.stringify(issues));
    }
    const standard=['jump','dash','block','special','light','heavy'];
    const portrait=['dash','jump','special','block','heavy','light'];
    const landscape=['jump','dash','heavy','special','light','block'];
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>{
      localStorage.setItem(slot,JSON.stringify({muted:true,padMirror:true,padSize:115,padSlide:true,dashBuffer:true,
        padLayout:{portrait:{opacity:80,attackY:1,moveX:.7,moveY:1},landscape:{attackY:1,moveY:1,
          order:['block','jump','dash','light','heavy','special']}}}));
    });
    await p.reload();
    assert.ok(await p.evaluate(()=>[null,{},'jump',[],['jump','dash','block','special','light','light'],
      ['jump','dash','block','special','light','__proto__'],['light','dash','block','special','jump','heavy']]
      .every(order=>layoutProfile({order}).order.join()===padSlots.join())));
    const open=async()=>{await tap('layout');await tap('layoutMode:keys');};
    await tap('settings');await open();
    await resize(screens[0]);
    await check(screens[0],standard);
    await drag('heavy','jump');
    await drag('light','special','touchCancel');
    await check(screens[0],standard);
    await key('jump').tap();
    assert.equal(await key('jump').getAttribute('aria-pressed'),'true');
    await key('dash').tap();
    await drag('block','special');
    // The same operation works without a pointer and retains the key's name.
    for (const action of ['light','heavy']) await key(action).press('Enter');
    await check(screens[0],portrait);
    await tap('layoutMode:groups');
    assert.equal(await p.locator('.layout input').inputValue(),'80');
    await tap('layoutMode:keys');
    await drag('heavy','light',null);
    await resize(screens[1]);
    await touch('touchCancel');
    assert.ok(await p.evaluate(()=>!padDrag && !$('.dragIcon,.dropHere,.moving')));
    await check(screens[1],standard);
    await drag('block','heavy');
    await check(screens[1],landscape);
    await tap('resetLayout');
    await check(screens[1],standard);
    await drag('block','heavy');
    await resize(screens[2]);await check(screens[2],landscape);
    await resize(screens[3]);await check(screens[3],portrait);
    await tap('saveLayout');
    await open();
    await tap('resetLayout');await check(screens[3],standard);
    await p.keyboard.press('Escape');
    await p.reload();
    const saved=await p.evaluate(()=>save.padLayout);
    assert.deepEqual(saved.portrait.order,portrait);
    assert.deepEqual(saved.landscape.order,landscape);
    assert.equal(saved.portrait.opacity,80);
    assert.equal(saved.landscape.attackY,1);
    console.log('Legacy and invalid layouts, touches, drag, keyboard, orientation, cancel and reset OK');

    const launch=async mode=>{
      await tap(mode);await tap('arena');await tap('battle');
      await p.waitForFunction(()=>view==='fight' && match!==null);
      await p.evaluate(()=>{match.intro=0;match.freeze=60;});
    };
    await launch('training');
    const button=(action,id=1)=>finger(key(action,'#pads .pad0'),id);
    const held=async(...expected)=>{
      const actual=await p.evaluate(()=>Object.keys(inputs[0]).filter(key=>inputs[0][key]).sort());
      assert.deepEqual(actual,expected.sort());
    };
    for (const screen of screens) {
      await resize(screen);
      await check(screen,screen[0]<screen[1]?portrait:landscape);
      await p.evaluate(()=>{match.lesson=lessons.findIndex(l=>l.goal==='light');showLesson();});
      assert.equal(await p.locator('#pads .hint.light').count(),1);
      const right=await button('right');
      await touch('touchStart',right);
      await touch('touchMove',await button('jump'));
      await held('right','jump');
      await touch('touchCancel');
      await touch('touchStart',right,await button('block',2));
      await held('right','block');
      for (const action of ['heavy','light','special']) {
        await touch('touchMove',right,await button(action,2));
        await held('right',action);
      }
      await touch('touchCancel');await held();
      console.log('Mirrored controls, lesson cue and two-finger slide OK',screen[0],screen[1]);
    }
    await tap('pause');await tap('settings');
    await p.locator('[data-option=padStick]').tap();
    await open();
    const changed=['dash','jump','heavy','block','special','light'];
    await drag('special','heavy');
    await check(screens[3],changed);
    await tap('saveLayout');
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    await check(screens[3],changed);
    await p.evaluate(()=>{match.f[0].cooldown=.1;});
    await touch('touchStart',await button('left'));
    await touch('touchMove',await button('dash'));
    assert.ok(await p.evaluate(()=>match.f[0].nextDash===-1 && !!$('#pads .dash.queued')));
    await touch('touchCancel');
    await tap('pause');await tap('settings');
    for (const id of ['padFloating','padGestures']) await p.locator('[data-option='+id+']').tap();
    await p.locator('.settings .bar.gold').tap();await p.locator('.pause .bar.gold').tap();
    const stick=p.locator('#pads .joystick'),center=await finger(stick),h=(await stick.boundingBox()).height;
    await touch('touchStart',center);
    await touch('touchMove',{...center,x:center.x+h*.6,y:center.y-h*.72});
    assert.ok(await p.evaluate(()=>inputs[0].right && taps[0].jump));
    await touch('touchCancel');
    await p.evaluate(()=>{
      const a=match.f[0];match.startAttack(a,'light');a.time=moves.light.end-.1;a.struck=true;
    });
    await key('heavy','#pads').tap();
    assert.ok(await p.evaluate(()=>{
      match.freeze=0;fightStep();match.freeze=60;drawFight();
      return match.f[0].buffer==='heavy' && !!$('#pads .heavy.queued');
    }));
    await tap('pause');await tap('home');
    await launch('versus');
    assert.equal(await p.locator('#pads.double .padkey').count(),16);
    assert.equal(await p.locator('#pads [data-cluster],#pads .joystick').count(),0);
    await touch('touchStart',await button('light'),await finger(key('block','.pad1'),2));
    await held('light');
    assert.ok(await p.evaluate(()=>inputs[1].block));
    await touch('touchCancel');
    assert.deepEqual(errors,[]);
    console.log('In-match save, joystick, queued dash and strike, PvP isolation OK');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
