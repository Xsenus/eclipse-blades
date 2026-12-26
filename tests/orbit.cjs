'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:2});
    await p.emulateMedia({reducedMotion:'no-preference'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if (r.status()>=400 && r.url().includes('/assets/')) errors.push(r.url());});
    const tap=id=>p.locator('[data-do="'+id+'"]').first().tap();
    const shot=async name=>{
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/orbit-'+name+'-'+p.viewportSize().width+'.jpg',quality:92});
    };
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    const [vega,atlas,launchStage,lunar]=await p.evaluate(()=>[
      heroIndex('vega'),heroIndex('atlas'),arenaIndex('launch'),arenaIndex('lunar')]);
    for (const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,720]]) {
      await p.setViewportSize({width,height});
      await tap('versus');
      await tap('hero:'+vega);
      assert.equal(await p.locator('.profile h3').textContent(),'Точный луч');
      assert.match(await p.locator('.profile p').textContent(),/26.*15/);
      await tap('player:1');await tap('hero:'+atlas);
      assert.equal(await p.locator('.profile h3').textContent(),'Захват');
      assert.match(await p.locator('.profile p').textContent(),/блок.*парир/);
      await p.waitForFunction(()=>document.querySelector('.profile img')?.src.endsWith('/assets/p36.webp'));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('team');
      await tap('arena');
      await tap('stage:'+([390,568].includes(width)?launchStage:lunar));
      await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      await shot('arenas');
      await tap('battle');await p.waitForSelector('.battleTools');
      await p.evaluate(()=>{
        const step=match.step.bind(match);
        match.step=()=>{};
        // Read the actual hurt frame, including its rotation in the grip.
        // A visible fighter origin alone does not mean her head fits on screen.
        function checkGrip([sheet,sx,sy,sw,sh,dx,dy,dw,dh]) {
          const source=document.createElement('canvas');
          source.width=sw;source.height=sh;
          const g=source.getContext('2d');
          g.drawImage(sheet,sx,sy,sw,sh,0,0,sw,sh);
          const pixels=g.getImageData(0,0,sw,sh).data,m=ctx.getTransform();
          let solid=0,outside=0;
          for (let y=0;y<sh;y++) for (let x=0;x<sw;x++) {
            if (pixels[4*(y*sw+x)+3]<176) continue;
            const u=dx+(x+.5)*dw/sw,v=dy+(y+.5)*dh/sh;
            const px=m.a*u+m.c*v+m.e,py=m.b*u+m.d*v+m.f;
            if (px<0 || px>canvas.width || py<0 || py>canvas.height) outside++;
            solid++;
          }
          if (!solid || outside>solid*.005) throw Error('Clipped lifted sprite: '+outside+'/'+solid);
        }
        match.intro=0;
        const [a,b]=match.f;
        for (const [gap,energy,rail,grab] of [[238,60,false,true],[239,60,false,false],
          [450,59,false,false],[450,60,true,false],[620,60,true,false],[621,60,false,false]]) {
          a.x=640-gap/2;b.x=640+gap/2;
          a.energy=b.energy=energy;
          drawFight();
          for (const [i,ready,title] of [[0,rail,'Точный луч'+(rail?' · в прицеле':'')],
            [1,grab,'Захват'+(grab?' · в зоне захвата':'')]]) {
            const el=document.querySelector('.pad'+i+' .special');
            if (el.classList.contains('inRange')!==ready || el.getAttribute('aria-label')!==title)
              throw Error('Wrong special cue at '+gap+' and '+energy+' energy for '+title);
          }
        }
        window.strike=([side,ticks,gap,name])=>{
          match.reset(false);match.intro=0;match.clock=0;match.shake=0;
          match.f[0].x=640-gap/2;match.f[1].x=640+gap/2;
          const caster=match.f[side],target=match.f[1-side],stats=match.stats[side];
          caster.energy=100;
          if (name==='wall') {target.x=70;caster.x=170;}
          if (name==='right') {target.x=1210;caster.x=1110;}
          const before={...stats};
          const keys=[{},{}];
          const guard=name==='block' || name==='break';
          if (guard) keys[1-side].block=true;
          keys[side].special=true;
          step(1/120,keys);
          keys[side].special=false;
          for (let i=0;i<ticks;i++) {
            if (name==='parry' && i===46) keys[1-side].block=true;
            step(1/120,keys);
          }

          // Canvas silently ignores non-finite coordinates. Inspect the actual
          // paint once, restoring the renderer before any later scene.
          const paint=orbitWeather,field=grappleField,original={};
          let weatherCalls=0,sights=0,zones=0,grips=0,lifted=0;
          if (target.grabbed) {
            original.drawImage=ctx.drawImage;
            ctx.drawImage=(...args)=>{
              if (args[0]===sheetImage(target.hero)) {
                checkGrip(args);
                lifted++;
              }
              return original.drawImage.apply(ctx,args);
            };
          }
          orbitWeather=(stage,time,dx)=>{
            if (stage!==arenas[match.arena].id || time!==match.clock) throw Error('Unexpected weather');
            weatherCalls++;
            paint(stage,time,dx);
          };
          grappleField=(p,o,color)=>{
            if (p!==caster || o!==target || !o.grabbed) throw Error('Unexpected grappleField');
            grips++;
            field(p,o,color);
          };
          original.fillRect=ctx.fillRect;
          ctx.fillRect=(x,y,w,h)=>{
            if (x===railSpec.near && y===-railSpec.height && w===railSpec.far-x && h===-y) sights++;
            if (x===0 && y===-grappleSpec.height && w===grappleSpec.range && h===-y) zones++;
            original.fillRect.call(ctx,x,y,w,h);
          };
          for (const [method,n] of Object.entries({translate:2,scale:2,rotate:1,ellipse:7,arc:5,lineTo:2})) {
            original[method]=ctx[method];
            ctx[method]=(...args)=>{
              if (!args.slice(0,n).every(Number.isFinite)) throw Error(name+': non-finite '+method);
              return original[method].apply(ctx,args);
            };
          }
          try {drawFight();} finally {
            orbitWeather=paint;
            grappleField=field;
            Object.assign(ctx,original);
          }
          if (weatherCalls!==1) throw Error('Missing or duplicate orbitWeather');
          if (lifted!==grips || sights!==Number(!side && ticks<60) || zones!==Number(side && ticks<60) ||
              grips!==Number(!!target.grabbed)) throw Error('Wrong warning or capture marker in '+name);
          const portrait=portraitFight.matches;
          const h=portrait?1280*canvas.height/canvas.width:720;
          const {left,zoom}=fightLens(match,portrait,h);
          function visible(x,margin) {
            if (!Number.isFinite(x+left+zoom) || Math.max(0,x-margin)<left-.1 ||
                Math.min(1280,x+margin)>left+1280/zoom+.1)
              throw Error(name+' outside camera at '+ticks+' for x='+x+' in '+[left,zoom]);
          }
          for (const f of match.f) {
            visible(f.x,117);
            if (f.grabbed && (f.y+234)*zoom>floorY*h/720)
              throw Error(name+' clipped the lifted fighter at y='+f.y);
          }
          if (!side && ticks<60) {
            visible(caster.x+railSpec.near,0);
            visible(caster.x+railSpec.far,0);
          }
          return {hp:target.hp,self:caster.hp,frame:pose(caster,match.clock)[0],landed:caster.grappleLanded,
            lift:target.y,grab:!!target.grabbed && target.grabbed===caster.grapple,
            hits:stats.hits-before.hits,focused:stats.bullseyes-before.bullseyes,
            long:stats.longShots-before.longShots,throws:stats.grapples-before.grapples,
            label:target.label,fx:match.effects.map(e=>e.type)};
        };
      });
      const scenes=[
        [0,7,100,'close',100,16,'railWind'],
        [0,30,610,'aim',100,17,'railAim'],[0,59,610,'lock',100,17,'railAim'],
        [0,60,610,'critical',74,18,'railCrit'],[0,81,610,'beam',74,18,'railShot'],
        [0,104,610,'cool',74,19],[0,60,440,'short',85,18,'railHit'],
        [0,60,940,'long',85,18,'railHit'],[0,60,610,'block',100,18,'railShot'],
        [1,11,210,'ready',100,16,'grappleWind'],[1,41,210,'warn',100,16],
        [1,55,210,'reach',100,17],[1,60,210,'break',100,17,'grappleCatch'],
        [1,72,210,'pull',100,17],[1,84,210,'lift',100,18,'grappleLift'],
        [1,84,100,'wall',100,18,'grappleLift'],[1,84,100,'right',100,18,'grappleLift'],
        [1,104,210,'drop',100,19],
        [1,108,210,'slam',75,19,'grappleSlam'],[1,65,270,'miss',100,17,'grappleReach'],
        [1,101,270,'recover',100,16],[1,60,210,'parry',100,12,'sparks']
      ];
      for (const [side,ticks,gap,name,hp,frame,fx] of scenes) {
        const r=await p.evaluate(a=>strike(a),[side,ticks,gap,name]);
        assert.equal(r.hp,hp,name);
        assert.equal(r.self,100,name);
        assert.equal(r.frame,frame,name);
        assert.equal(r.hits,Number(hp<100),name);
        assert.equal(r.focused,Number(hp===74),name);
        assert.equal(r.long,Number(name==='long'),name);
        assert.equal(r.throws,Number(name==='slam'),name);
        if (side) assert.equal(r.landed,name==='slam',name);
        assert.equal(r.grab,['break','pull','lift','wall','right','drop'].includes(name),name);
        if (['wall','right','lift'].includes(name)) assert.equal(r.lift,160,name);
        if (name==='slam') assert.equal(r.lift,0,name);
        if (name==='break') assert.equal(r.label,'ПРОБОЙ');
        if (name==='block') assert.equal(r.label,'БЛОК');
        if (name==='parry') assert.equal(r.label,'ПАРИРОВАНИЕ');
        if (fx) assert.ok(r.fx.includes(fx),name+' missing '+fx);
        await shot(name);
      }
      await tap('pause');await tap('home');
      console.log('Orbit',width,height,scenes.length,'scenes OK');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
