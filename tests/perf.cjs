'use strict';
// node tests/perf.cjs [pairs=6] [output.json]
// The current game must already be served from the repository over local HTTP.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..');
const game=process.env.GAME_URL || 'http://127.0.0.1:4173/';
const scratch=require('node:os').tmpdir();
const baseline='9046f12d174ccf4f2227d0703f4d592b3324312b';
const pairs=Number(process.argv[2]||6);
assert.ok(Number.isInteger(pairs)&&pairs>0,'Expected a positive number of pairs');
const output=process.argv[3];
const viewport={width:1280,height:720};
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
const source=()=>({commit:git('rev-parse','HEAD'),changes:git('status','--porcelain')});

async function oldGame(){
  const root=fs.mkdtempSync(path.join(scratch,'eclipse-baseline-'));
  process.once('exit',()=>fs.rmSync(root,{recursive:true,force:true}));
  const archive=execFileSync('git',['-C',repo,'archive',baseline,'--','index.html','style.css','app.js','combat.js','render.js','audio.js','data.js','assets'],{maxBuffer:50*1024**2});
  execFileSync('tar',['-xf','-','-C',root],{input:archive});
  // Match python3 -m http.server in the current checkout. Port 0 is a free loopback port.
  const server=spawn('python3',['-u','-c',[
    'from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler',
    'httpd=ThreadingHTTPServer(("127.0.0.1",0),SimpleHTTPRequestHandler)',
    'print(httpd.server_port)',
    'httpd.serve_forever()'
  ].join('\n')],{cwd:root,stdio:['ignore','pipe','ignore']});
  const [port]=await once(server.stdout,'data');
  return {url:'http://127.0.0.1:'+String(port).trim()+'/',server};
}

// New incognito context each time. Keep normal in-page caching between menu and combat.
async function measure(browser,base) {
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  try {
    const page=await context.newPage();
    const cdp=await context.newCDPSession(page);
    const requests=new Map(),errors=[],chunks=[];
    let clockOffset;
    cdp.on('Network.requestWillBeSent',({timestamp,wallTime})=>{
      clockOffset??=wallTime-timestamp;
    });
    page.on('pageerror',e=>errors.push(e.message));
    await cdp.send('Network.enable');
    cdp.on('Network.responseReceived',({requestId,response,type})=>{
      if(!response.url.startsWith(base))return;
      const name=new URL(response.url).pathname;
      if(name==='/favicon.ico')return;
      if(response.status>=400)errors.push(name+' HTTP '+response.status);
      requests.set(requestId,{name,type,status:response.status,bytes:0,wire:0});
    });
    cdp.on('Network.dataReceived',({requestId,dataLength,encodedDataLength,timestamp})=>{
      const r=requests.get(requestId);
      if(r){
        r.bytes+=dataLength;
        r.wire+=encodedDataLength;
        chunks.push({when:(timestamp+clockOffset)*1000,bytes:dataLength});
      }
    });
    cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
      const r=requests.get(requestId);
      if(r){r.wire=encodedDataLength;r.done=true;}
    });
    cdp.on('Network.loadingFailed',({requestId,errorText,canceled})=>{
      const r=requests.get(requestId);
      if(r)r.error=errorText;
      if(!canceled)errors.push(errorText);
    });
    await page.goto(base,{waitUntil:'load'});
    const result=await page.evaluate(async()=>{
      const now=()=>performance.now();
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const visible=async()=>{
        await Promise.all([...document.images].map(image=>image.decode()));
        await document.fonts.ready;
        await frame();
      };
      const click=action=>{
        const button=document.querySelector('[data-do="'+action+'"]');
        if(!button||button.disabled) throw new Error('Missing '+action);
        button.click();
      };
      // Same route with no artificial reading or input delays. Allow each menu to render.
      await visible();
      click('duel');
      await visible();
      click('arena');
      await visible();
      const draw=drawMatch,started=now();
      let first,ready,interactive;
      const intro=[],combat=[];
      drawMatch=function(...args){
        const t=now();
        draw.apply(this,args);
        const end=now();
        if(first==null){
          first=end;
          requestAnimationFrame(()=>requestAnimationFrame(()=>{ready=now()}));
          return;
        }
        const bucket=args[0].intro>0?intro:combat;
        if(bucket===combat&&interactive==null) interactive=end;
        bucket.push({start:t,duration:end-t});
      };
      click('battle');
      while(combat.length<24||!ready){
        if(now()-started>20000||dialog)throw new Error('Fight did not start: '+view+' / '+dialog);
        await frame();
      }
      drawMatch=draw;
      const names=match.f.map(p=>p.hero.name);
      const arenaName=arenas[match.arena].name||arenas[match.arena];
      if(names.join('/')!=='Рэйна/Нокс'||arenaName!=='Крыши Ориса'||match.mode!=='duel') {
        throw new Error('Mismatched scenario '+JSON.stringify({names,arenaName,mode:match.mode}));
      }
      // Sample up to 20 intro frames after three warm-up frames.
      const opening=intro.slice(3,23);
      if(!opening.length)throw new Error('Only '+intro.length+' opening frames');
      return {
        firstDrawMs:first,readyMs:ready,buttonReadyMs:ready-started,playableMs:interactive,
        openingMs:opening.map(x=>x.duration),
        activeMs:combat.slice(0,24).map(x=>x.duration),
        spacingMs:opening.slice(1).map((x,i)=>x.start-opening[i].start),
        activeSpacingMs:combat.slice(1,24).map((x,i)=>x.start-combat[i].start),
        origin:performance.timeOrigin,
      };
    });
    assert.deepEqual(errors,[]);
    const resources=[...requests.values()];
    for (const ext of ['f0.webp','f5.webp','a0.webp','battle.mp3']) {
      assert.ok(resources.some(r=>r.name==='/assets/'+ext&&r.bytes>0),'Missing '+ext);
    }
    const readyBytes=chunks.filter(c=>c.when<=result.origin+result.readyMs).reduce((n,c)=>n+c.bytes,0);
    return {...result,
      readyBytes,requests:resources.length,
      bytes:resources.reduce((n,r)=>n+r.bytes,0),
      wireBytes:resources.reduce((n,r)=>n+r.wire,0),resources};
  } finally { await context.close(); }
}

const round=n=>Number(n.toFixed(3));
const quantile=(values,q)=>{
  const a=[...values].sort((x,y)=>x-y);
  if(q===.5)return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
  return a[Math.ceil(q*a.length)-1];
};
function report(rows){
  const summary={};
  for (const key of ['firstDrawMs','readyMs','buttonReadyMs','playableMs','requests','readyBytes','bytes','wireBytes','openingMs','activeMs','spacingMs','activeSpacingMs']){
    const values=rows.flatMap(row=>row[key]);
    summary[key]={
      n:values.length,median:round(quantile(values,.5)),p95:round(quantile(values,.95)),
      min:round(Math.min(...values)),max:round(Math.max(...values)),
    };
  }
  return summary;
}

(async()=>{
  const {url,server}=await oldGame();
  const stop=()=>server.kill();
  process.once('exit',stop);
  process.once('SIGTERM',()=>process.exit(143));
  process.once('SIGINT',()=>process.exit(130));
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
    const meta={baseline:git('rev-parse',baseline),start:source(),chromium:browser.version(),viewport,pairs};
    const rows={before:[],after:[]};
    for(let i=0;i<pairs;i++){
      for (const key of (i%2?['after','before']:['before','after'])) {
        const row=await measure(browser,key==='before'?url:game);
        rows[key].push(row);
        console.log([i+1,key,'ready',round(row.readyMs),'ms','button',round(row.buttonReadyMs),'ms',
          'bytes',row.bytes,'requests',row.resources.length,'active median',round(quantile(row.activeMs,.5)),'ms'].join(' '));
      }
    }
    meta.end=source();
    if(JSON.stringify(meta.start)!==JSON.stringify(meta.end)) console.warn('Source changed during measurement. Repeat on stable checkout.');
    const summary={before:report(rows.before),after:report(rows.after)};
    const diff=Object.fromEntries(Object.keys(summary.before).map(key=>[key,{
      before:summary.before[key].median,after:summary.after[key].median,
      delta:round(summary.after[key].median-summary.before[key].median),
      p95Before:summary.before[key].p95,p95After:summary.after[key].p95
    }]));
    console.table(diff);
    if(output) fs.writeFileSync(output,JSON.stringify({meta,summary,diff,rows},null,2)+'\n');
  } finally { process.removeListener('exit',stop); stop(); await browser?.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
