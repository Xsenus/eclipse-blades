'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const jess=id('jess'),hank=id('hank'),bast=id('bast'),kira=id('kira');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function bout(hero,gap,enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  return m;
}
function input(m,side,n,a={},b={}) {
  step(m,n,...(side?[b,a]:[a,b]));
}

test('Дуэль на обеих сторонах. Тап, границы золотого окна и автоматический выстрел',()=>{
  for (const side of [0,1]) for (const release of [1,26,27,28,38,39,40,48,64,65,66,77,78,95]) {
    const m=bout(jess,580,0,side),p=m.f[side],o=m.f[1-side];
    const tick=Math.max(27,Math.min(release,78));
    // The first press starts time at zero. A release observes the last held tick.
    const gold=release-1>=39 && release-1<=64;
    for (let i=0;i<tick;i++) input(m,side,1,i<release?special:{});
    assert.equal(o.hp,100);
    input(m,side,1,tick<release?special:{});
    assert.equal(o.hp,gold?73:84);
    assert.equal(p.draw.perfect,gold);
    assert.equal(p.draw.released,true);
    assert.ok(Math.abs(p.draw.wind-tick/120)<1e-9);
    assert.ok(Math.abs(p.draw.end-p.draw.wind-.4)<1e-9);
    assert.equal(m.stats[side].draws,1);
    assert.equal(m.stats[side].perfectDraws,Number(gold));
    assert.equal(m.sounds.includes('drawReady'),release-1>=39);
    assert.equal(m.sounds.includes('drawGold'),gold);
    assert.equal(m.sounds.includes('drawShot'),!gold);
    step(m,150);
    assert.equal(p.draw,null);
    assert.equal(m.stats[side].hits,1);
  }
});

test('Короткое нажатие в буфере, отпускание в хитстопе и непрерывное удержание не теряют и не дублируют выстрел',()=>{
  const tap=bout(jess,580);
  step(tap,1,light);
  step(tap,25);
  step(tap,1,special);
  step(tap,50);
  assert.equal(tap.f[1].hp,84);
  for (const side of [0,1]) for (const held of [38,64]) {
    const m=bout(jess,580,0,side);
    input(m,side,held+1,special);
    m.freeze=.06;
    step(m);
    assert.equal(m.f[side].draw.perfect,held===64);
    assert.equal(m.f[1-side].hp,100);
    input(m,side,20,special);
    assert.equal(m.f[1-side].hp,held===64?73:84);
  }
  const m=bout(jess,580);
  step(m,80,special);
  m.f[0].energy=100;
  step(m,230,special);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.f[0].energy,100);
  step(m);
  step(m,1,special);
  step(m,27);
  assert.equal(m.stats[0].specials,2);
});

test('Дальность Дуэли, уход за спину и подкат Киры',()=>{
  for (const gap of [1080,1081]) {
    const m=bout(jess,gap);
    step(m,1,special);
    step(m,27);
    assert.equal(m.stats[0].draws,Number(gap===1080));
  }
  const back=bout(jess,250);
  step(back,1,special);
  back.f[1].x=back.f[0].x-210;
  step(back,27);
  assert.equal(back.f[1].hp,100);
  const m=bout(jess,580,kira);
  step(m,1,special,special);
  step(m,27);
  assert.equal(m.stats[1].slips,1);
  assert.equal(m.stats[0].draws,0);
});

test('Хэнк останавливается при первом контакте. Неполный шаг до 320 и предел 600 в обе стороны',()=>{
  for (const side of [0,1]) for (const gap of [100,160,161,210,479,479.5,480,481,730,760,761]) {
    const m=bout(hank,gap,0,side),p=m.f[side],o=m.f[1-side];
    const travel=Math.max(0,Math.min(600,gap-160)),boost=travel>=320;
    const tick=30+Math.ceil(travel/10);
    const hits=gap<=760;
    input(m,side,1,special);
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,hits?boost?73:82:100);
    assert.ok(Math.abs(p.ram.travel-travel)<1e-9);
    assert.ok(Math.abs(p.x-p.ram.startX-p.dir*travel)<1e-9);
    assert.ok(Math.abs(p.ram.end-p.time-.4)<1e-9);
    assert.equal(p.ram.boosted,boost);
    assert.equal(m.sounds.includes('ramReady'),boost);
    assert.equal(m.sounds.includes('ramHit'),!boost && hits);
    assert.equal(m.sounds.includes('ramBreak'),boost && hits);
    step(m,100);
    assert.equal(p.ram,null);
    assert.equal(m.stats[side].rams,Number(hits));
    assert.equal(m.stats[side].bullRushes,Number(hits && boost));
  }
});

test('Обычный блок останавливает пулю и ближний Таран, разбег пробивает. Парирование, щит, рывок и прыжок спасают',()=>{
  for (const [hero,gap,tick] of [[jess,580,27],[hank,210,35],[hank,730,87]]) {
    for (const [left,key] of [[tick,block],[8,block],[3,dash],[20,jump],[21,special]]) {
      const m=bout(hero,gap,key===special?bast:0);
      for (let i=0;i<=tick;i++)
        step(m,1,i===0?special:{},i===tick-left || (i>tick-left && key===block)?key:{});
      const broken=key===block && left===tick && gap===730;
      assert.equal(m.f[1].hp,broken?73:100);
      assert.equal(m.stats[0].hits,Number(broken));
      assert.equal(m.stats[1].parries,Number(left===8));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (left===8) assert.equal(m.f[0].action==='hurt',hero===hank);
      if (broken) assert.equal(m.f[1].label,'ПРОБОЙ');
      step(m,100);
      assert.equal(m.stats[0].hits,Number(broken));
    }
  }
});

test('Встречные атаки, срыв замаха, сброс после нокаута у обеих стен',()=>{
  for (const hero of [jess,hank]) {
    const same=bout(hero,730,hero);
    step(same,1,special,special);
    step(same,145);
    assert.equal(same.sounds.filter(s=>s==='clash').length,1);
    assert.deepEqual(same.stats[0],same.stats[1]);
    assert.ok(same.f.every(f=>f.hp===100 && !f.draw && !f.ram));
    const interrupted=bout(hero,150);
    step(interrupted,1,special,light);
    step(interrupted,120);
    assert.equal(interrupted.f[0].hp,92);
    assert.equal(interrupted.f[1].hp,100);
    assert.equal(interrupted.stats[0].specials,0);
    for (const side of [0,1]) {
      const m=bout(hero,730,0,side),p=m.f[side],o=m.f[1-side];
      o.x=side?70:1210;
      p.x=o.x-p.dir*730;
      o.hp=15;
      input(m,side,1,special);
      step(m,105);
      assert.equal(m.winner,side);
      assert.ok(!p.draw && !p.ram);
      assert.ok(m.f.every(f=>f.x>=70 && f.x<=1210));
      assert.equal(m.stats[side].hits,1);
    }
  }
});

test('Девятый урок и реакция ИИ на прицел и приближение рогов',()=>{
  for (const hero of [jess,hank]) {
    const m=duel([hero,0],560,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,100);
    assert.equal(m.lesson,lessons.length);
    const reply=bout(hero,560);
    step(reply,1,special);
    if (hero===hank) step(reply,35);
    const [a,b]=reply.f;
    assert.equal(reply.ai(b,a,1/120,()=>.2).jump,true);
    step(reply,1,{},jump);
    step(reply,100);
    assert.equal(b.hp,100);
  }
  for (const chance of [.1,.9]) {
    const m=bout(jess,580),[a,b]=m.f;
    step(m,1,special);
    for (let t=0;t<70;t++) step(m,1,m.ai(a,b,1/120,()=>chance));
    assert.equal(m.stats[0].perfectDraws,Number(chance===.1));
    assert.equal(m.stats[0].draws,1);
  }
});

test('Корни Ивы удерживают Таран, а щит Баста учитывает время до столкновения',()=>{
  const rooted=bout(hank,560);
  rooted.f[0].rootTime=.35;
  step(rooted,1,special);
  step(rooted,120);
  assert.equal(rooted.stats[0].specials,0);
  assert.ok(rooted.f[0].energy>=60);
  const m=bout(hank,730,bast),[a,b]=m.f;
  step(m,1,special);
  step(m,38);
  assert.equal(m.canIntercept(b,a,Math.abs(a.x-b.x)),false);
  step(m,2);
  assert.equal(m.canIntercept(b,a,Math.abs(a.x-b.x)),true);
  step(m,1,{},special);
  step(m,46);
  assert.equal(m.stats[1].catches,1);
  assert.equal(m.stats[0].bullRushes,0);
});

test('Три звезды достижимы с полного здоровья на Новичке, повтор возвращает испытание на старт',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const stages=require('node:vm').runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="west").stages');
  assert.deepEqual(Array.from(stages,t=>t.id),['quick','charge','stampede']);
  for (const t of stages) {
    const opener=bout(id(t.player),t.startGap,id(t.enemy));
    step(opener,1,special);
    step(opener,115);
    assert.equal(opener.stats[0].hits,1);
    assert.ok(t.earned(opener));
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const arena=arenas.findIndex(a=>a.id===t.stage);
      const ids=[id(t.player),id(t.enemy)];
      assert.ok(arena>=0 && ids.every(i=>i>=0));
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
      assert.ok(m.stats.every(s=>!s.draws && !s.perfectDraws && !s.rams && !s.bullRushes));
    }
    assert.equal(wins,3,t.title);
  }
});
