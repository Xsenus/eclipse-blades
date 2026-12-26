'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const nefra=id('nefra'),sebek=id('sebek'),bast=id('bast'),kira=id('kira');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function bout(hero,gap,enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  return m;
}
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=bout(hero,gap,enemy,side);
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Скарабей вылетает на +30, поднимается на +62, проходит вершину на +86 и опускается на +110',()=>{
  for (const side of [0,1]) {
    const m=start(nefra,920,{},0,side),p=m.f[side];
    step(m,29);
    assert.equal(p.scarab,null);
    const x=p.x;
    let tick=29;
    for (const [i,travel,y,rising] of [[30,60,42,false],[61,292.5,42,false],[62,300,42,true],
      [74,390,144,true],[86,480,178,true],[87,487.5,undefined,false],[98,570,144,false],
      [110,660,42,false],[125,772.5,42,false]]) {
      step(m,i-tick);
      tick=i;
      const r=p.scarab;
      assert.equal(r.travel,travel);
      assert.equal(r.x,x+r.dir*travel);
      assert.equal(r.rising,rising);
      if (y!=null) assert.equal(r.y,y);
    }
    step(m);
    assert.equal(p.scarab,null);
    assert.equal(m.stats[side].scarabs,0);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('scarab')),['scarabWind','scarabLaunch','scarabRise']);
  }
});

test('Точный контакт на обеих границах взлёта и на пределе дальности, включая дробные шаги',()=>{
  for (const side of [0,1]) for (const gap of [100,255,300,347.9,348,349,490,528,528.1,700,828,829]) {
    const m=start(nefra,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    const tick=30+Math.max(1,Math.ceil((gap-108)/7.5));
    const hits=gap<=828,boost=gap>=348 && gap<=528;
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,!hits?100:boost?74:84);
    assert.equal(p.scarab,null);
    assert.equal(m.stats[side].scarabs,Number(hits));
    assert.equal(m.stats[side].sunHits,Number(boost));
    assert.equal(m.sounds.includes('scarabGold'),boost);
    assert.equal(m.sounds.includes('scarabHit'),hits && !boost);
    assert.equal(m.sounds.includes('scarabRise'),gap>=348);
    step(m,120);
    assert.equal(m.stats[side].hits,Number(hits));
  }
});

test('Себек отрывается от земли на +18, кусает на +66 и приземляется на +78',()=>{
  for (const side of [0,1]) for (const gap of [100,210,350,520,521]) {
    const m=start(sebek,gap,{},0,side),p=m.f[side],o=m.f[1-side],x=p.x;
    step(m,18);
    assert.equal(m.sounds.at(-1),'jawsLeap');
    assert.equal(p.y,0);
    step(m,30);
    assert.ok(Math.abs(p.y-130)<1e-8);
    step(m,17);
    assert.equal(o.hp,100);
    step(m);
    const travel=Math.min(320,Math.max(0,gap-112));
    assert.ok(Math.abs(p.x-x-p.dir*travel)<1e-8);
    assert.ok(Math.abs(p.y-83.2)<1e-8);
    assert.equal(o.hp,gap<=520?80:100);
    assert.ok(m.sounds.includes('jawsSnap'));
    assert.equal(m.stats[side].bites,Number(gap<=520));
    assert.equal(m.stats[side].fangs,0);
    while (m.freeze>0) step(m);
    step(m,12);
    assert.equal(p.y,0);
    assert.equal(p.jaws.progress,1);
    step(m,42);
    assert.equal(p.jaws,null);
    assert.equal(p.action,'idle');
  }
});

test('Мёртвая хватка усиливается по падающей цели, но не при наборе высоты или после приземления',()=>{
  for (const side of [0,1]) for (const jumpAt of [-55,0,40]) {
    const m=bout(sebek,350,0,side),p=m.f[side],o=m.f[1-side];
    for (let i=Math.min(0,jumpAt);i<=66;i++) {
      const a=i===0?special:{},b=i===jumpAt?jump:{};
      step(m,1,...(side?[b,a]:[a,b]));
    }
    const falling=jumpAt===0;
    assert.equal(o.hp,falling?71:80);
    assert.equal(p.jaws.boosted,falling);
    assert.equal(m.stats[side].fangs,Number(falling));
    assert.equal(m.stats[side].bites,1);
    assert.equal(m.sounds.includes('jawsFang'),falling);
    assert.equal(m.sounds.includes('jawsHit'),!falling);
  }
});

test('Блок, парирование, рывок и щит Баста на обеих фазах полёта и во время укуса',()=>{
  for (const [hero,gap,tick] of [[nefra,255,50],[nefra,490,81],[sebek,350,66]]) {
    for (const [left,key] of [[tick,block],[8,block],[3,dash],[21,special]]) {
      const m=bout(hero,gap,key===special?bast:0);
      for (let i=0;i<=tick;i++)
        step(m,1,i===0?special:{},i===tick-left || (i>tick-left && key===block)?key:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(left===8));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (left===8) assert.equal(m.f[0].action==='hurt',hero===sebek);
      step(m,100);
      assert.equal(m.stats[0].hits,0);
    }
  }
});

test('Низкий полёт перепрыгивается, под поднявшимся жуком проскальзывает Кира. Наскок помогает против низких атак',()=>{
  for (const gap of [255,490]) {
    const m=start(nefra,gap,jump);
    step(m,140);
    assert.equal(m.f[1].hp,gap===255?100:74);
  }
  for (const gap of [300,600]) {
    const m=start(nefra,gap,{},kira);
    step(m,29);
    step(m,1,{},special);
    step(m,130);
    assert.equal(m.f[1].hp,gap===300?84:100);
    assert.equal(m.stats[1].slips,Number(gap===600));
  }
  for (const enemy of [nefra,id('minos')]) {
    const m=start(sebek,350,special,enemy);
    step(m,150);
    assert.equal(m.f[0].hp,100);
    assert.equal(m.f[1].hp,80);
  }
});

test('Прерывание замаха, самостоятельный полёт, защита от дублей и запрет наскока в лозах',()=>{
  for (const hero of [nefra,sebek]) {
    const m=start(hero,150,light);
    step(m,120);
    assert.equal(m.f[0].hp,92);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].specials,0);
  }
  for (const tick of [29,30]) {
    const m=start(nefra,490);
    step(m,tick);
    m.hit(m.f[1],m.f[0],{damage:8,push:155});
    step(m,120);
    assert.equal(m.f[1].hp,tick===29?100:74);
  }
  const m=start(nefra,810);
  step(m,85);
  m.f[0].energy=100;
  step(m,1,special);
  assert.equal(m.f[0].label,'СКАРАБЕЙ В ПОЛЁТЕ');
  assert.equal(m.f[0].energy,100);
  step(m,50);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].scarabs,1);
  const vines=bout(sebek,350);
  vines.f[0].rootTime=.35;
  step(vines,1,special);
  step(vines,100);
  assert.equal(vines.stats[0].specials,0);
  assert.ok(vines.f[0].energy>=60);
});

test('Столкновение зеркальных атак без преимущества стороны, ничья в полёте, нокауты у стен',()=>{
  for (const hero of [nefra,sebek]) {
    const same=start(hero,210,special,hero);
    step(same,150);
    assert.equal(same.sounds.filter(s=>s==='clash').length,1);
    assert.deepEqual(same.stats[0],same.stats[1]);
    assert.ok(same.f.every(p=>p.hp===100 && !p.jaws && !p.scarab));
    for (const side of [0,1]) {
      const m=bout(hero,490,0,side),p=m.f[side],o=m.f[1-side];
      o.x=side?70:1210;
      p.x=o.x-p.dir*490;
      o.hp=20;
      step(m,1,...(side?[{},special]:[special,{}]));
      step(m,95);
      assert.equal(m.winner,side);
      assert.ok(m.f.every(f=>f.x>=70 && f.x<=1210 && !f.scarab && !f.jaws));
    }
  }
  const m=start(nefra,490,special,nefra);
  m.f.forEach(p=>p.hp=26);
  step(m,81);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(f=>f.hp===0 && !f.chain && !f.scarab));
});

test('Девятый урок и решение ИИ. Нефра ловит окно взлёта, Себек перехватывает прыжок',()=>{
  for (const hero of [nefra,sebek]) {
    const practice=duel([hero,0],400,'training');
    practice.lesson=lessons.findIndex(l=>l.goal==='power');
    step(practice,1,special);
    step(practice,140);
    assert.equal(practice.lesson,lessons.length);
    assert.equal(practice.stats[0].hits,1);

    const m=bout(hero,400),[p,o]=m.f;
    if (hero===sebek) step(m,1,{},jump);
    const attack=m.ai(p,o,1/120,()=>.6);
    assert.ok(attack.special);
    step(m,1,attack);
    step(m,90);
    assert.equal(m.stats[0].sunHits,Number(hero===nefra));
    assert.equal(m.stats[0].fangs,Number(hero===sebek));
  }
});

test('ИИ следит за высотой скарабея и радиусом укуса. Баст ждёт момента встречи, а не броска',()=>{
  const high=start(nefra,490);
  step(high,45);
  assert.ok(high.ai(high.f[1],high.f[0],1/120,()=>.2).block);
  const low=start(nefra,730);
  step(low,80);
  assert.ok(low.ai(low.f[1],low.f[0],1/120,()=>.2).jump);
  const charge=start(sebek,350);
  step(charge,24);
  assert.ok(charge.ai(charge.f[1],charge.f[0],1/120,()=>.2).block);
  for (const [hero,gap,tick] of [[nefra,490,81],[sebek,350,66]]) {
    const m=start(hero,gap,{},bast),[p,o]=m.f;
    step(m,tick-49);
    assert.equal(m.canIntercept(o,p,Math.abs(p.x-o.x)),false);
    step(m,2);
    assert.equal(m.canIntercept(o,p,Math.abs(p.x-o.x)),true);
    step(m,1,{},special);
    step(m,46);
    assert.equal(m.stats[1].catches,1);
  }
});

test('Бои Нила доступны с полного здоровья на Новичке. В третьем нужна именно фаза взлёта',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const route=require('node:vm').runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="nile")');
  assert.equal(route.title,'Тайны Нила');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['beetle','bite','sunrise']);
  const close=start(nefra,255);
  step(close,50);
  assert.equal(route.stages[0].earned(close),true);
  assert.equal(route.stages[2].earned(close),false);
  for (const t of route.stages) {
    const arena=arenas.findIndex(a=>a.id===t.stage);
    const ids=[id(t.player),id(t.enemy)];
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    const opener=start(ids[0],t.startGap,t.openingCast?special:{},ids[1]);
    step(opener,120);
    assert.ok(t.earned(opener));
    let wins=0;
    for (let seed=1;seed<=20 && wins<5;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,t);
      let choice=seed;
      const ai=m.ai.bind(m);
      const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,rng);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.scarabs && !s.sunHits && !s.bites && !s.fangs));
    }
    assert.equal(wins,5,t.title);
  }
});

test('Себек ловит Астру в начале снижения, пока она не прошла половину пути',()=>{
  for (const side of [0,1]) for (const startAt of [12,40]) {
    const m=bout(sebek,400,id('astra'),side),astra=m.f[1-side];
    for (let i=0;i<=65;i++) {
      const a=i===0?special:{},b=i===startAt?special:{};
      step(m,1,...(side?[b,a]:[a,b]));
    }
    const descending=startAt===12;
    assert.equal(astra.dive.turned,descending);
    assert.ok(astra.dive.progress<.5 && astra.y>0);
    const previous=astra.y;
    step(m);
    assert.equal(astra.y<previous,descending);
    assert.equal(astra.hp,descending?71:80);
    assert.equal(m.stats[side].fangs,Number(descending));
  }
});
