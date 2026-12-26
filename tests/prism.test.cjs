'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const ameta=id('ameta'),onyx=id('onyx');
const special={special:true},light={light:true},jump={jump:true},block={block:true},dash={dash:true};
function bout(hero,gap,enemy=0,side=0,mode='versus') {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap,mode);
  for (const p of m.f) p.energy=60;
  return m;
}
function cast(m,side=0,reply={}) {
  step(m,1,...(side?[reply,special]:[special,reply]));
}
test('Призма. Обе стороны, фиксированная точка разворота, возврат после промаха и исчезновение',()=>{
  for (const side of [0,1]) for (const gap of [100,420,725,725.1]) {
    const m=bout(ameta,gap,0,side),p=m.f[side],o=m.f[1-side];
    cast(m,side,gap<600?jump:{});
    step(m,29);
    assert.equal(p.prism,null);
    step(m,1,...(gap>=600?(side?[jump,{}]:[{},jump]):[]));
    const r=p.prism;
    assert.equal(r.start,p.x+80*p.dir);
    assert.equal(r.turn,Math.max(30,Math.min(1250,p.x+680*p.dir)));
    step(m,60);
    assert.ok(r.waiting && !r.returning);
    assert.equal(r.x,r.turn);
    assert.equal(o.hp,100);
    step(m,41);
    assert.equal(r.x,r.turn);
    assert.ok(!r.returning);
    step(m);
    assert.equal(r.dir,-p.dir);
    assert.ok(r.returning && !r.waiting);
    step(m,85);
    assert.equal(p.prism,null);
    assert.equal(o.hp,gap<=725?78:100);
    assert.equal(m.stats[side].prismReturns,Number(gap<=725));
    assert.equal(m.stats[side].doublePrisms,0);
    assert.equal(m.sounds.filter(n=>n==='prismTurn').length,1);
  }
});

test('Второе нажатие только на видимом ×2. Обычный кристалл не ранит дважды',()=>{
  for (const side of [0,1]) for (const visible of [71,72,90,126,127]) {
    const m=bout(ameta,420,0,side),p=m.f[side],o=m.f[1-side];
    cast(m,side);
    // An impact pauses the cast, so count active simulation steps.
    for (let i=0;i<145 && p.time+1e-9<visible/120;i++) step(m);
    const double=visible>=72 && visible<=126;
    assert.equal(o.hp,87);
    assert.equal(p.prismReady,double);
    cast(m,side);
    assert.equal(p.prism.boosted,double);
    assert.equal(p.prismReady,visible===71);
    step(m,160);
    assert.equal(o.hp,double?70:87);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].prisms,double?2:1);
    assert.equal(m.stats[side].prismReturns,Number(double));
    assert.equal(m.stats[side].doublePrisms,Number(double));
    assert.equal(m.sounds.filter(s=>s==='prismBoost').length,Number(double));
  }
});

test('Удержание, хитстоп, сбитый замах и прерывание после броска',()=>{
  for (const side of [0,1]) for (const hold of [false,true]) {
    const m=bout(ameta,420,0,side);
    cast(m,side);
    const input=side?[{},special]:[special,{}];
    step(m,95,...(hold?input:[]));
    assert.ok(m.f[side].prismReady);
    m.freeze=.05;
    step(m,2,...input);
    step(m,2,...(hold?input:[]));
    step(m,2,...input);
    step(m,140);
    assert.equal(m.stats[side].doublePrisms,Number(!hold));
    assert.equal(m.sounds.filter(s=>s==='prismBoost').length,Number(!hold));
  }
  for (const hero of [ameta,onyx]) {
    const m=bout(hero,150);
    cast(m,0,light);
    step(m,120);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.f[0].prism && !m.f[0].shell);
  }
  const m=bout(ameta,420);
  cast(m);
  step(m,94);
  m.set(m.f[0],'hurt');
  assert.ok(!m.f[0].prismReady);
  cast(m);
  assert.ok(m.f[0].prism && !m.f[0].prism.boosted);
  step(m,130);
  assert.equal(m.f[1].hp,87);
});

test('У стены призма ждёт всё окно. Возврат можно блокировать, парирование разбивает кристалл',()=>{
  for (const side of [0,1]) for (const defend of [false,true]) {
    const m=bout(ameta,150,0,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-150*p.dir;
    cast(m,side);
    step(m,96);
    assert.equal(p.prism.x,side?30:1250);
    assert.ok(p.prism.waiting && p.prismReady);
    cast(m,side);
    step(m,110,...(defend?(side?[block,{}]:[{},block]):[]));
    assert.equal(o.hp,defend?87:70);
    assert.equal(m.stats[side].doublePrisms,Number(!defend));
    assert.ok(!p.prism);
  }
  const m=bout(ameta,420);
  cast(m);
  step(m,53);
  step(m,10,{},block);
  assert.equal(m.stats[1].parries,1);
  assert.equal(m.f[0].prism,null);
  assert.ok(!m.f[0].prismReady);
  assert.equal(m.stats[0].prisms,0);
});

test('Каток. Урон зависит от реального разгона, дальность и восстановление симметричны',()=>{
  for (const side of [0,1]) for (const gap of [100,145,146,260,504.99,505,640,865,865.1]) {
    const m=bout(onyx,gap,0,side),p=m.f[side],o=m.f[1-side];
    const travel=Math.max(0,Math.min(720,gap-145));
    const tick=24+Math.ceil(travel/10),fast=gap>=505,hit=gap<=865;
    cast(m,side);
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,hit?fast?74:82:100);
    assert.ok(Math.abs(p.shell.travel-travel)<1e-8);
    assert.ok(Math.abs(p.shell.end-p.time-.4)<1e-9);
    assert.equal(p.shell.boosted,fast);
    assert.equal(m.stats[side].shells,Number(hit));
    assert.equal(m.stats[side].fastShells,Number(hit && fast));
    assert.equal(m.sounds.includes('shellGold'),hit && fast);
    step(m,90);
    assert.equal(p.shell,null);
  }
});

test('Каток проходит под залпом, но не сквозь блок, парирование, щит, рывок и прыжок',()=>{
  for (const side of [0,1]) {
    const m=bout(onyx,640,id('tai'),side);
    cast(m,side,special);
    step(m,170);
    assert.equal(m.f[side].hp,100);
    assert.equal(m.f[1-side].hp,74);
    assert.equal(m.sounds.filter(n=>n==='shellSlip').length,1);
    assert.equal(m.stats[side].slips,0);
  }
  for (const [left,key] of [[74,block],[9,block],[4,dash],[25,jump],[22,special]]) {
    const m=bout(onyx,640,key===special?id('bast'):0);
    for (let i=0;i<=74;i++)
      step(m,1,i===0?special:{},i===74-left || (i>74-left && key===block)?key:{});
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[1].parries,Number(left===9));
    assert.equal(m.stats[1].dodges,Number(key===dash));
    assert.equal(m.stats[1].catches,Number(key===special));
    step(m,70);
    assert.equal(m.stats[0].shells,0);
  }
});

test('Зеркальные удары и одновременный нокаут. Нет запоздалых снарядов',()=>{
  for (const gap of [100,340,505,725,1010]) {
    const m=bout(onyx,gap,onyx);
    cast(m,0,special);
    step(m,160);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(m.f.every(p=>p.hp===100 && !p.shell));
  }
  const m=bout(ameta,420,ameta);
  m.f[0].hp=m.f[1].hp=13;
  cast(m,0,special);
  step(m,60);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(p=>!p.prism && !p.prismDown && !p.prismReady));
});

test('Девятый урок, решение ИИ на ×2 и реакция на реальную угрозу',()=>{
  for (const hero of [ameta,onyx]) {
    const m=bout(hero,560,0,0,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    cast(m);
    step(m,120);
    assert.equal(m.lesson,lessons.length);
  }
  for (const hero of [ameta,onyx]) {
    const m=bout(hero,420),[p,o]=m.f;
    let presses=0;
    for (let i=0;i<222;i++) {
      const input=m.ai(p,o,1/120,()=>.1);
      if (input.special) presses++;
      step(m,1,input);
    }
    if (hero===ameta) assert.equal(presses,2);
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.stats[0].doublePrisms,Number(hero===ameta));
    assert.equal(m.stats[0].shells,Number(hero===onyx));
  }
  const m=bout(ameta,420),[p,o]=m.f;
  cast(m);
  step(m,40);
  assert.ok(m.canIntercept(o,p,420));
  assert.ok(m.ai(o,p,1/120,()=>.1).block);
  step(m,56);
  assert.ok(!m.canIntercept(o,p,420));
  cast(m);
  step(m,51);
  assert.ok(m.canIntercept(o,p,420));
});

test('Сердце кристалла. Звёзды новичка с полным здоровьем, одного попадания для третьей мало',t=>{
  const source=readFileSync(join(__dirname,'..','data.js'),'utf8');
  const route=runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="prism")');
  assert.equal(route.title,'Сердце кристалла');
  assert.deepEqual(Array.from(route.stages,s=>s.id),['facet','tumble','gleam']);
  const plain=bout(ameta,480);
  cast(plain);
  step(plain,225);
  assert.ok(route.stages[0].earned(plain));
  assert.ok(!route.stages[2].earned(plain));
  for (const trial of route.stages) {
    const ids=[id(trial.player),id(trial.enemy)],arena=arenas.findIndex(a=>a.id===trial.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    let wins=0;
    for (let seed=1;seed<=20;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,trial);
      let choice=seed;
      const ai=m.ai.bind(m);
      const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,random);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++)
        step(m,1,i===0 || (trial.id==='gleam' && i===96)?special:i>=9?light:{});
      if (m.winner===0 && trial.earned(m)) wins++;
      m.reset();
      assert.ok(!trial.earned(m));
      assert.ok(m.stats.every(s=>!s.prisms && !s.doublePrisms && !s.shells && !s.fastShells));
      assert.ok(m.f.every(p=>!p.prism && !p.prismReady && !p.prismDown && !p.shell));
    }
    t.diagnostic(trial.id+' · '+wins+'/20');
    assert.ok(wins>=5,trial.title);
  }
});
