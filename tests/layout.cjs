// Exercise the editor with captured touch pointers in Chromium.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const option=key=>p.locator('[data-option="'+key+'"]');
    const opacity=p.locator('.layout input');
    const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/'+name+'.png'});
    };
    async function size(width,height,insets={}) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await p.setViewportSize({width,height});
      await frame();
      const issues=await p.evaluate(({left=0,right=0,bottom=0,top=0})=>{
        const rect=el=>el.getBoundingClientRect();
        const groups=[...document.querySelectorAll((dialog==='layout'?'.previewPad':'#pads')+' [data-cluster]')];
        const errors=[];
        for (const group of groups) {
          const b=rect(group);
          if (b.left<left || b.right>innerWidth-right || b.bottom>innerHeight-bottom) errors.push('unsafe');
          const isLeft=(group.dataset.cluster==='move')!==!!save.padMirror;
          if (isLeft? b.right>innerWidth/2 : b.left<innerWidth/2) errors.push('overlap');
          const key=group.querySelector('.padkey'),r=rect(key);
          if (!group.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) errors.push('blocked key');
          if (dialog==='layout') {
            if (rect($('.layoutTools')).bottom>b.top) errors.push('tools overlap');
          } else {
            const lesson=rect($('.lesson'));
            if (lesson.bottom>b.top || (innerWidth<innerHeight && lesson.top<rect(canvas).bottom))
              errors.push('lesson overlap');
          }
        }
        if (dialog==='layout') for (const button of document.querySelectorAll('.layout [data-do],.layout input')) {
          const b=rect(button);
          if (b.top<top || b.left<left || b.right>innerWidth-right ||
              !button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) errors.push('blocked editor');
        }
        return errors;
      },insets);
      assert.deepEqual(issues,[],width+' × '+height+' '+issues.join(', '));
    }
    const group=name=>p.locator('.previewPad [data-cluster='+name+']');
    async function point(locator,id=1) {
      const r=await locator.boundingBox();
      return {x:r.x+r.width/2,y:r.y+r.height/2,id};
    }
    async function drag(name,x,y,cancel=false) {
      const start=await point(group(name));
      await touch('touchStart',start);
      await touch('touchMove',{id:1,x,y});
      await touch(cancel?'touchCancel':'touchEnd');
      await frame();
    }
    const small={top:44,bottom:34},wide={left:47,right:47,bottom:21};
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
    await tap('settings');
    await tap('layout');
    const original=await group('move').boundingBox();
    await drag('move',360,70,true);
    assert.deepEqual(await group('move').boundingBox(),original,'cancelled drag');
    await drag('move',360,70);
    await drag('attack',20,60);
    const moved=await group('move').boundingBox();
    assert.ok(moved.x>original.x+10 && moved.y<original.y-50);
    await opacity.fill('65');
    await size(390,844);
    await shot('editor-phone');
    await size(320,568,small);
    await size(568,320,wide);
    assert.equal(await opacity.inputValue(),'100');
    await drag('move',510,35);
    await drag('attack',60,45);
    await opacity.fill('80');
    await size(568,320,wide);
    await size(844,390);
    await shot('editor-wide');
    await size(1280,720);
    await size(390,844);
    assert.equal(await opacity.inputValue(),'65');
    await tap('saveLayout');
    await p.waitForSelector('.panel.settings');
    await p.reload();
    await tap('training');
    await tap('arena');
    await tap('battle');
    await p.waitForSelector('.battleTools');
    await p.waitForFunction(()=>match.intro<=0);
    assert.deepEqual(await p.locator('#pads [data-cluster=move]').boundingBox(),moved,'preview differs from combat');
    assert.equal(await p.locator('#pads .solo').evaluate(el=>getComputedStyle(el).opacity),'0.65');
    await size(390,844);
    await shot('custom-combat');
    await tap('pause');
    await tap('settings');
    await option('padMirror').tap();
    await option('padStick').tap();
    await option('padSize').fill('115');
    await tap('layout');
    // Drag both groups through their full vertical range at maximum key size.
    const previews=[];
    for (const insets of [{},{top:20},small]) {
      await size(320,568,insets);
      for (const name of ['move','attack']) {
        const key=group(name);
        const {x}=await point(key);
        await drag(name,x,562-(insets.bottom||0));
        const bottom=await key.boundingBox();
        await drag(name,x,130);
        const top=await key.boundingBox();
        assert.ok(bottom.y-top.y>=23.9,name+' has no vertical travel '+JSON.stringify(insets));
      }
      await size(320,568,insets);
      previews.push({insets,move:await group('move').boundingBox(),attack:await group('attack').boundingBox()});
    }
    await shot('editor-small');
    await size(844,390,wide);
    await shot('editor-mirror');
    await tap('resetLayout');
    await p.keyboard.press('Escape');
    await tap('layout');
    assert.equal(await opacity.inputValue(),'80','Escape should discard changes');
    await tap('resetLayout');
    await tap('saveLayout');
    await p.waitForSelector('.panel.settings');
    await p.locator('.settings .bar.gold').tap();
    await p.locator('.pause .bar.gold').tap();
    await size(844,390,wide);
    await size(568,320,wide);
    for (const preview of previews) {
      await size(320,568,preview.insets);
      for (const name of ['move','attack'])
        assert.deepEqual(await p.locator('#pads [data-cluster='+name+']').boundingBox(),preview[name]);
    }
    await size(390,844);
    assert.ok(await p.evaluate(()=>save.padLayout.landscape.opacity===100 && save.padLayout.portrait.opacity===65));
    await touch('touchStart',await point(p.locator('#pads .right')),await point(p.locator('#pads .block'),2));
    await p.waitForFunction(()=>inputs[0].right && inputs[0].block);
    await touch('touchCancel');
    await p.waitForFunction(()=>!fingers.size && !inputs[0].right && !inputs[0].block);
    assert.deepEqual(errors,[]);
    console.log('Layout OK: previews, drag, bounds, cancel, orientation, persistence, reset, mirrored stick');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
