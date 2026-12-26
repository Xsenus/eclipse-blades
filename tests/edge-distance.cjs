// Without the helper, retargeting near an edge varies by browser.
// Compare the same touch coordinates on real Playwright input, not DOM clicks.
// Set WEBKIT=1 for the WebKit engine.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const wk=process.env.WEBKIT==='1';
  const b=wk?await webkit.launch():await chromium.launch({executablePath:'/usr/bin/chromium'});
  try {
    const p=await b.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(async()=>{
      activate('settings');activate('attackBuffer');
      const input=document.querySelector('[data-option=padEdge]');
      if (!input || input.checked) throw Error('Unexpected edge default');
    });
    await p.locator('[data-option=padEdge]').tap();
    await p.reload();
    await p.evaluate(async()=>{
      if(save.padEdge!==true)throw Error('Lost setting');
      save.muted=true;
      activate('training');activate('hero:'+heroIndex('mari'));activate('arena');activate('stage:'+arenaIndex('reef'));await launch();
      match.intro=0;
      match.step=()=>{};
      window.routed=[];
      game.addEventListener('pointerdown',e=>{
        if(e.pointerType==='touch')routed.push(fingers.get(e.pointerId)?.[1]||'-');
      });
    });
    for (const [width,height] of [[320,568],[568,320],[844,390],[390,844]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const points=await p.evaluate(()=>{
        const buttons=[...document.querySelectorAll('#pads .solo [data-cluster=attack] button')];
        const positions=buttons.map(b=>{
          const r=b.getBoundingClientRect();
          return {x:r.left+r.width/2,y:r.top+r.height/2,key:b.dataset.control,h:r.height/2};
        });
        if (positions.length!==4) throw Error('Missing attack or block buttons');
        const ys=positions.map(r=>r.y);
        const ymid=(Math.min(...ys)+Math.max(...ys))/2;
        const samples=[];
        for (const {x,y,h,key} of positions) {
          samples.push({x,y,key,d:0});
          for(const d of [3,6,9,12]){
            const sy=y+(ymid>y?-1:1)*(h+d);
            if(sy>1&&sy<innerHeight-1)samples.push({x,y:sy,d,key});
          }
        }
        return samples;
      });
      for (const edge of [false,true]) {
        await p.evaluate(edge=>{save.padEdge=edge;routed.length=0;},edge);
        for(const point of points) await p.touchscreen.tap(point.x,point.y);
        const actual=await p.evaluate(()=>routed);
        assert.equal(actual.length,points.length);
        const counts={};
        assert.ok(points.filter(t=>t.d===9).length>=2);
        for(const [i,t] of points.entries()) {
          const status=actual[i]===t.key?'chosen':actual[i]==='-'?'ignored':'other';
          const r=counts[t.d]??=[0,0,0];r[['chosen','ignored','other'].indexOf(status)]++;
          if (edge || !t.d)
            assert.equal(actual[i],t.d<=9?t.key:'-',JSON.stringify({width,edge,t}));
        }
        console.log(JSON.stringify({browser:wk?'WebKit':'Chromium',width,height,edge,counts}));
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
