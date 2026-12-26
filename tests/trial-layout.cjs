// Flex items can shrink over each other even when the card itself fits.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try {
    const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const c=await p.context().newCDPSession(p);
    await p.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await p.evaluate(()=>activate('storm'));
    for (const [width,height,left=0,top=0,bottom=0] of [
      [320,568,0,44,34],[568,320,47,0,21],[375,667,0,44,34],[390,844,0,54,34],
      [470,846,0,44,34],[520,920,0,44,34],[844,390,47,0,21],[740,360],[915,412,36],
      [1024,768],[1280,720],[1440,900],[1536,864],[1740,980],[1920,1080],[1580,890],[2160,1080]
    ]) {
      await c.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,left,right:left,bottom}});
      await p.setViewportSize({width,height});
      const errors=await p.evaluate(async()=>{
        await document.fonts.ready;
        const bad=[];
        for (const route of trialRoutes) {
          activate('route:'+route.id);
          for (const button of document.querySelectorAll('.routeTabs button,.routeStrip>button,.trial,footer button,.starCount')) {
            if (button.matches('.routeTabs button')) {
              const label=button.getAttribute('aria-label');
              if (!label?.includes(button.innerText.trim()) || !label.includes(button.firstElementChild.textContent))
                bad.push([route.id,button.innerText,label,'voice']);
            }
            const box=button.getBoundingClientRect();
            const tab=button.closest('.routeTabs');
            if (tab) {
              const strip=tab.getBoundingClientRect();
              if (button.getAttribute('aria-pressed')==='true' && (box.left<strip.left-1 || box.right>strip.right+1))
                bad.push([route.id,button.innerText,'active selection off screen']);
              // A long label can enlarge the active tab and push its neighbour
              // past the edge. Allow subpixel rounding, but no partial tiles.
              const visible=Math.min(box.right,strip.right)-Math.max(box.left,strip.left);
              if (visible>1 && visible<box.width-1)
                bad.push([route.id,button.innerText,'partial tab',visible,box.width]);
              if (box.width<44 || box.height<44) bad.push([route.id,'touch target']);
            }
            if (button.scrollHeight>button.clientHeight+1 || button.scrollWidth>button.clientWidth+1 ||
                box.top<-.5 || (!tab && (box.left<-.5 || box.right>innerWidth+.6)) || box.bottom>innerHeight+.6)
              bad.push([route.id,button.innerText.slice(0,40),'outside']);
          }
          for (const card of document.querySelectorAll('.trial')) {
            const bounds=card.getBoundingClientRect();
            const seen=[];
            for (const node of card.querySelectorAll('.trialStatus,strong,.pair,.tip,.bonus')) {
              const range=document.createRange();
              range.selectNodeContents(node);
              const box=range.getBoundingClientRect();
              if (box.left<bounds.left || box.right>bounds.right || box.top<bounds.top || box.bottom>bounds.bottom)
                bad.push([route.id,node.innerText,'clipped']);
              for (const [name,r] of seen) {
                if (Math.min(box.right,r.right)-Math.max(box.left,r.left)>1 &&
                    Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top)>1)
                  bad.push([route.id,name,node.innerText,'overlap']);
              }
              seen.push([node.innerText,box]);
            }
          }
        }
        return bad;
      });
      if (process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/trial-menu-'+width+'.jpg',quality:93});
      assert.deepEqual(errors,[],width+'×'+height+' '+JSON.stringify(errors.slice(0,5)));
      console.log(width,height,'OK');
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
