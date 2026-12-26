'use strict';
// node tests/phone-perf.cjs [pairs=3] [report.json]
// PHONE_CPU=4 adds 4× CPU throttling in Chromium and records long tasks and long animation frames.
// PHONE_BASELINE=9e545b7 STAGE_HOLD_MS=500 node tests/phone-perf.cjs 1 report.json compares that commit to HEAD.
// PHONE_CONTROL=844 or 390 repeats the paired arena at just that screen width.
// Set PHONE_COMPARE=canopy to compare Yara's dive in two revisions with the Hunt release.
// Add PHONE_STAGE=lotus,hive to include only those specials alongside the control pairs.
// PHONE_SLOW=1 limits the network for the fight launch only, after browsing the menus.
// PHONE_LIGHT=1 compares automatic and light graphics on HEAD for the same arena.
// Without PHONE_BASELINE, compare 98a8a4f to the working tree as before.
// Same-origin in-memory snapshots. No running game server or checkout switch required.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const repo=path.resolve(__dirname,'..');
const git=(...args)=>execFileSync('git',['-C',repo,...args],{maxBuffer:10*1024**2});
const commit=revision=>git('rev-parse','--verify','--end-of-options',revision+'^{commit}').toString().trim();
const baseline=commit(process.env.PHONE_BASELINE || '98a8a4f');
const head=commit('HEAD');
const compareHead=Boolean(process.env.PHONE_BASELINE);
// Optional dwell time accounts for a player reading the map list before tapping.
const dwell=Number(process.env.STAGE_HOLD_MS||0);
assert.ok(Number.isFinite(dwell)&&dwell>=0);
const slow=process.env.PHONE_SLOW==='1';
const cpuSlowdown=Number(process.env.PHONE_CPU||1);
assert.ok(Number.isFinite(cpuSlowdown) && cpuSlowdown>=1 && cpuSlowdown<=20,'Expected PHONE_CPU from 1 to 20');
const light=process.env.PHONE_LIGHT==='1';
if (light) assert.equal(baseline,head,'Use PHONE_BASELINE=HEAD to isolate light graphics');
const control=Number(process.env.PHONE_CONTROL||0);
const sizes=[[390,844],[844,390]].filter(([w])=>!control || w===control);
assert.ok([0,390,844].includes(control),'Expected PHONE_CONTROL=390 or 844');
const pairs=Number(process.argv[2]||3);
assert.ok(Number.isInteger(pairs)&&pairs>0,'Expected a positive number of pairs');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.webp':'image/webp','.mp3':'audio/mpeg','.png':'image/png','.webmanifest':'application/manifest+json'};
const files=new Map();
for (const key of ['before','after']) {
  const revision=key==='before' ? baseline : compareHead ? head:null;
  const list=revision ? git('ls-tree','-r','--name-only',revision):git('ls-files','--cached','--others','--exclude-standard');
  for (const name of list.toString().trim().split('\n')) {
    if ((name.includes('/')&&!name.startsWith('assets/')) || !types[path.extname(name)]) continue;
    if (!revision&&!fs.existsSync(path.join(repo,name))) continue;
    files.set('/'+key+'/'+name,revision?git('show',revision+':'+name):fs.readFileSync(path.join(repo,name)));
  }
}
const server=http.createServer((request,response)=>{
  const file=files.get(request.url);
  if (!file) return response.writeHead(404).end();
  response.writeHead(200,{'Content-Type':types[path.extname(request.url)],'Content-Length':file.length,'Cache-Control':'max-age=300'});
  response.end(file);
});

// Pair the same encounter across revisions. Additional stages run only on the newer build.
const scenes={
  roofs:{pair:'reina/nox',gap:170},
  forge:{pair:'raik/lumi',gap:285,damage:22},
  heights:{pair:'lumi/raik',gap:600,damage:24},
  lagoon:{pair:'neri/bast',gap:600,damage:23},
  sun:{pair:'bast/neri',gap:170,damage:28,counter:true},
  festival:{pair:'rin/golem',gap:400,damage:26},
  jade:{pair:'golem/rin',gap:600,damage:24},
  clouds:{pair:'astra/echo',gap:600,damage:25},
  prism:{pair:'echo/astra',gap:400,damage:23},
  caldera:{pair:'magn/iva',gap:300,damage:32,hold:true},
  grove:{pair:'iva/magn',gap:600,damage:15},
  sungate:{pair:'zar/veya',gap:250,damage:30},
  clocktower:{pair:'veya/zar',gap:400,damage:28},
  fjord:{pair:'siv/ulf',gap:600,damage:14},
  wolfhall:{pair:'ulf/siv',gap:170,damage:25,counter:true},
  neon:{pair:'kira/tai',gap:640,damage:23,volley:true},
  reactor:{pair:'volt/kira',gap:240,damage:22},
  ring:{pair:'lyra/golem',gap:620,damage:24},
  carnival:{pair:'felix/kira',gap:240,damage:23},
  depot:{pair:'ruta/bron',gap:660,damage:25},
  express:{pair:'bron/lyra',gap:200,damage:27},
  shrine:{pair:'aya/ulf',gap:570,damage:22},
  falls:{pair:'goro/ruta',gap:560,damage:28},
  flagship:{pair:'kess/aya',gap:710,damage:25},
  haven:{pair:'brig/kess',gap:500,damage:28},
  canopy:{pair:'yara/brig',gap:320,damage:23},
  cenote:{pair:'tar/yara',gap:525,damage:29},
  reef:{pair:'mari/golem',gap:620,damage:24},
  abyss:{pair:'kai/yara',gap:275,damage:27},
  launch:{pair:'vega/golem',gap:610,damage:26},
  lunar:{pair:'atlas/tar',gap:210,damage:25},
  bamboo:{pair:'lin/atlas',gap:870,damage:27},
  palace:{pair:'shen/tar',gap:210,damage:21},
  canyon:{pair:'jess/golem',gap:580,damage:16},
  saloon:{pair:'hank/atlas',gap:730,damage:27},
  summit:{pair:'rhea/golem',gap:700,damage:25},
  maze:{pair:'minos/atlas',gap:520,damage:17},
  delta:{pair:'nefra/golem',gap:490,damage:26},
  crypt:{pair:'sebek/tar',gap:350,damage:20},
  yard:{pair:'zoe/golem',gap:450,damage:19},
  rooftop:{pair:'roc/zoe',gap:250,damage:21},
  castle:{pair:'eliza/golem',gap:500,damage:16},
  chapel:{pair:'grim/shen',gap:600,damage:14},
  workshop:{pair:'nina/atlas',gap:650,damage:26},
  railway:{pair:'otto/shen',gap:600,damage:27},
  lighthouse:{pair:'finn/atlas',gap:825,damage:29},
  lantern:{pair:'finn/golem',gap:510,damage:29},
  lotus:{pair:'mira/ruby',gap:440,damage:29},
  hive:{pair:'ruby/golem',gap:175,damage:24},
  geode:{pair:'ameta/atlas',gap:480,damage:30},
  terrace:{pair:'onyx/tai',gap:640,damage:26},
  bistro:{pair:'rosa/atlas',gap:500,damage:27},
  market:{pair:'bao/shen',gap:270,damage:20}
};
const comparison=process.env.PHONE_COMPARE||'roofs';
assert.ok(Object.hasOwn(scenes,comparison),'Unknown comparison arena');
const focusStage=process.env.PHONE_STAGE||'';
const selectedStages=focusStage?new Set(focusStage.split(',')):null;
if (selectedStages) for (const stage of selectedStages)
  assert.ok(stage!==comparison && stage!=='roofs' && Object.hasOwn(scenes,stage),'Unknown special arena: '+stage);
async function measure(browser,key,viewport,stage='roofs') {
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try {
    if (cpuSlowdown>1) {
      const cpu=await page.context().newCDPSession(page);
      await cpu.send('Emulation.setCPUThrottlingRate',{rate:cpuSlowdown});
    }
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(!r.ok() && r.url().includes('/assets/')) errors.push(r.url());});
    await page.goto('http://127.0.0.1:'+server.address().port+'/'+key+'/index.html');
    if (slow) {
      const cdp=await page.context().newCDPSession(page);
      await cdp.send('Network.enable');
      await page.exposeFunction('limitNetwork',()=>cdp.send('Network.emulateNetworkConditions',{
        offline:false,latency:140,downloadThroughput:900000,uploadThroughput:300000,connectionType:'cellular3g'
      }));
    }
    const sample=await page.evaluate(async ({stage,dwell,pair,gap,counter,volley,hold,slow,lite,cpuSlowdown})=>{
      if (lite) save.lightGraphics=true;
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const ready=async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(async image=>{
          // A selected portrait replaces its thumbnail after 150 ms. The
          // browser rejects decode() on the superseded URL even on success.
          const src=image.src;
          try { await image.decode(); }
          catch (err) {
            if (image.src===src || !image.matches('.profile img')) throw err;
            await image.decode();
          }
        }));
        await frame();
      };
      const imageAndFontBytes=()=>performance.getEntriesByType('resource')
        .filter(r=>/\.(webp|png|ttf)$/.test(r.name)).reduce((sum,r)=>sum+r.transferSize,0);
      await ready();
      const menuMs=performance.now(),menuArtBytes=imageAndFontBytes();
      document.querySelector('[data-do="versus"]').click();
      await ready();
      if (stage!=='roofs') {
        ids=pair.split('/').map(heroIndex);
        arena=arenaIndex(stage);
      }
      document.querySelector('[data-do="arena"]').click();
      if (stage!=='roofs') activate('stage:'+arena);
      await ready();
      const previewArtBytes=imageAndFontBytes();
      if (dwell) await new Promise(resolve=>setTimeout(resolve,dwell));
      if (slow) await window.limitNetwork();
      const start=performance.now();
      await launch();
      const drawn=performance.now();
      await frame();
      const nextFrame=performance.now()-drawn;
      await frame();
      const readyMs=performance.now(),first=readyMs-start;
      if (match.mode!=='versus' || arenas[match.arena].id!==stage ||
          match.f.map(p=>p.hero.id).join('/')!==pair) throw Error('Mismatched scenario');
      // Observe two simulated seconds after the opening input (240 steps).
      match.intro=0;
      if (stage==='express') match.f[0].x=850;
      const origin=match.f[0].x;
      match.f[1].x=origin+gap;
      if (stage==='roofs') inputs[0].light=true;
      else {
        if (counter) taps[1].light=true;
        if (volley || stage==='ring' || stage==='falls' || stage==='haven' || stage==='cenote') {match.f[1].energy=60;taps[1].special=true;}
        match.f[0].energy=100;
        if (hold) inputs[0].special=true;
        else taps[0].special=true;
      }
      let writes=0;
      const observer=new MutationObserver(records=>writes+=records.length);
      observer.observe(document.querySelector('.duelBanner'),{subtree:true,childList:true,characterData:true,attributes:true});
      const frames=[],draws=[],draw=drawFight;
      const longFrames=[],longTasks=[];
      const collect=(list,out)=>{for (const e of list) out.push(e.toJSON())};
      const events=cpuSlowdown>1?[['long-animation-frame',longFrames],['longtask',longTasks]]:[];
      const observers=events.filter(([type])=>PerformanceObserver.supportedEntryTypes.includes(type)).map(([type,out])=>{
        const observer=new PerformanceObserver(list=>collect(list.getEntries(),out));
        observer.observe({type});
        return {observer,out};
      });
      drawFight=()=>{
        const t=performance.now();
        draw();
        draws.push(performance.now()-t);
        frames.push(t);
      };
      const end=match.clock+2;
      while (match.clock+1e-6<end) {
        if (stage==='lantern' && match.f[0].lensReady &&
            lensZone(match.f[0],match.f[1])===2) taps[0].special=true;
        if (stage==='lotus' && match.f[0].pollenReady &&
            Math.abs(match.f[0].pollen.x-match.f[1].x)<=pollenSpec.core) taps[0].special=true;
        if (stage==='geode' && match.f[0].prismReady) taps[0].special=true;
        if (stage==='bistro' && match.f[0].pepperReady) taps[0].special=true;
        if ((stage==='sungate' || stage==='maze') && match.f[0].tempoReady) taps[0].special=true;
        if (dialog || performance.now()-start>12000) throw Error('Match interrupted');
        await frame();
      }
      if (volley && (match.stats[0].slips!==1 || match.f[0].hp!==100)) throw Error('Missed slide under the volley');
      if (stage==='ring' && (match.stats[0].vaults!==1 || match.f[0].hp!==100)) throw Error('Missed vault');
      if (stage==='depot' && match.stats[0].boosts!==1) throw Error('Missed acceleration');
      if (stage==='express' && match.stats[0].walls!==1) throw Error('Missed wall hit');
      if (stage==='shrine' && (match.stats[0].recalls!==1 || Math.abs(match.f[0].x-origin)>.1)) throw Error('Missed return');
      if (stage==='falls' && (match.stats[0].resonances!==1 || match.f[0].hp!==100)) throw Error('Missed capture');
      if (stage==='flagship' && match.stats[0].bounces!==1) throw Error('Missed bounce');
      if (stage==='haven' && (match.stats[0].returns!==1 || match.f[0].hp!==100)) throw Error('Missed reflected hit');
      if (stage==='canopy' && match.stats[0].falcons!==1) throw Error('Missed dive');
      if (stage==='cenote' && (match.stats[0].pounces!==1 || match.stats[0].swats!==1 || match.f[0].hp!==100)) throw Error('Missed intercept');
      if (stage==='reef' && match.stats[0].autoPearls!==1) throw Error('Missed distant pearl');
      if (stage==='abyss' && match.stats[0].surges!==1) throw Error('Missed advancing thrust or wave');
      if ((stage==='lantern' || stage==='lighthouse') && match.stats[0].lensCores!==1)
        throw Error('Missed lighthouse core');
      if (stage==='lotus' && match.stats[0].manualPollens!==1) throw Error('Missed pollen burst');
      if (stage==='hive' && match.stats[0].antlers!==1) throw Error('Missed antler throw');
      if (stage==='geode' && match.stats[0].doublePrisms!==1) throw Error('Missed return of the prism');
      if (stage==='terrace' && match.stats[0].fastShells!==1) throw Error('Missed accelerated shell');
      if (stage==='bistro' && match.stats[0].hotPeppers!==1) throw Error('Missed boosted pepper');
      if (stage==='market' && match.stats[0].woks!==1) throw Error('Missed wok strike');
      if (stage==='workshop' && match.stats[0].longHops!==1) throw Error('Missed second hop');
      if (stage==='railway' && match.stats[0].tips!==1) throw Error('Missed spring tip');
      if (stage==='castle' && match.stats[0].flocks!==1) throw Error('Missed bats');
      if (stage==='chapel' && (match.stats[0].rocks!==1 || match.stats[0].directRocks)) throw Error('Missed shards');
      if (stage==='yard' && match.stats[0].paints!==1) throw Error('Missed spray');
      if (stage==='rooftop' && match.stats[0].uppercuts!==1) throw Error('Missed uppercut');
      if (stage==='delta' && match.stats[0].sunHits!==1) throw Error('Missed rising scarab');
      if (stage==='crypt' && match.stats[0].bites!==1) throw Error('Missed bite');
      if (stage==='summit' && match.stats[0].centers!==1) throw Error('Missed lightning core');
      if (stage==='maze' && match.stats[0].aftershocks!==1) throw Error('Missed second stomp');
      if (stage==='canyon' && match.stats[0].draws!==1) throw Error('Missed quick shot');
      if (stage==='saloon' && match.stats[0].bullRushes!==1) throw Error('Missed long charge');
      if (stage==='bamboo' && match.stats[0].spires!==1) throw Error('Missed third pillar');
      if (stage==='palace' && match.stats[0].roars!==1) throw Error('Missed roar');
      if (stage==='launch' && match.stats[0].bullseyes!==1) throw Error('Missed charged shot');
      if (stage==='lunar' && match.stats[0].grapples!==1) throw Error('Missed throw');
      drawFight=draw;
      for (const {observer,out} of observers) {
        collect(observer.takeRecords(),out);
        observer.disconnect();
      }
      writes+=observer.takeRecords().length;
      observer.disconnect();
      const requests=performance.getEntries().filter(r=>
        ['navigation','resource'].includes(r.entryType) && r.transferSize>0 && !r.name.endsWith('/favicon.ico'));
      return {...(cpuSlowdown>1 ? {longFrames,longTasks,frames}:{}),nextFrame,menuMs,menuArtBytes,previewArtBytes,readyMs,first,draws,spacing:frames.slice(1).map((t,i)=>t-frames[i]),writes,
        requests:requests.length,bytes:requests.reduce((sum,r)=>sum+r.transferSize,0),
        width:canvas.width,height:canvas.height,damage:100-match.f[1].hp};
    },{stage,dwell,slow,cpuSlowdown,lite:light && key==='after',...scenes[stage]});
    if (light && key==='after') assert.ok(sample.width<=960 && sample.width*sample.height<=960*541);
    assert.deepEqual(errors,[]);
    assert.ok(sample.damage>0 && sample.spacing.length>2);
    return sample;
  } finally { await page.close(); }
}
function percentile(arr,q=.5) {
  const a=[...arr].sort((a,b)=>a-b);
  const result=q===.5 ? (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:a[Math.ceil(a.length*q)-1];
  return +result.toFixed(3);
}
function summary(rows) {
  const values=key=>rows.flatMap(r=>r[key]);
  return {
    buffer:[...new Set(rows.map(row=>row.width+'×'+row.height))].join(', '),
    pixels:percentile(rows.map(row=>row.width*row.height)),
    menuMs:percentile(values('menuMs')),menuArtBytes:percentile(values('menuArtBytes')),
    previewArtBytes:percentile(values('previewArtBytes')),readyMs:percentile(values('readyMs')),
    writes:percentile(values('writes')),firstMs:percentile(values('first')),nextFrameMs:percentile(values('nextFrame')),
    requests:percentile(values('requests')),bytes:percentile(values('bytes')),drawMs:percentile(values('draws')),
    draw95Ms:percentile(values('draws'),.95),frameMs:percentile(values('spacing')),
    frame95Ms:percentile(values('spacing'),.95),frames:values('draws').length
  };
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
    const meta={cpuSlowdown,baseline,head,compareHead,dirty:git('status','--porcelain').toString(),chromium:browser.version(),pairs,dwell,control,comparison,focusStage,slow,light,dpr:2};
    const rows={},stats={};
    for (const [width,height] of sizes) {
      for (let i=0;i<pairs;i++) for (const key of (i%2?['after','before']:['before','after'])) {
        const label=width+'×'+height+' '+key;
        const sample=await measure(browser,key,{width,height},comparison);
        if (scenes[comparison].damage) assert.equal(sample.damage,scenes[comparison].damage,label);
        (rows[label]??=[]).push(sample);
        console.log(label,i+1,'of',pairs,sample.draws.length,'frames');
      }
    }
    assert.equal(new Set(Object.values(rows).flat().map(row=>row.damage)).size,1,'Mismatched damage during test');
    if (!control || focusStage) for (const [width,height] of sizes) {
      for (let i=0;i<pairs;i++) for (const [stage,{damage}] of Object.entries(scenes)) {
        if (stage==='roofs' || stage===comparison || (selectedStages && !selectedStages.has(stage))) continue;
        const label=width+'×'+height+' '+stage;
        const sample=await measure(browser,'after',{width,height},stage);
        assert.equal(sample.damage,damage,label+' special damage');
        (rows[label]??=[]).push(sample);
        console.log(label,i+1,'of',pairs,sample.draws.length,'frames');
      }
    }
    for (const [label,data] of Object.entries(rows)) stats[label]=summary(data);
    console.table(stats);
    if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify({meta,stats,rows},null,2)+'\n');
  } finally {
    server.close();
    await browser?.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
