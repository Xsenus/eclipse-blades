'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons,Match,arenas}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const mari=id('mari'),kai=id('kai'),bast=id('bast');
const special={special:true},block={block:true},light={light:true},jump={jump:true},dash={dash:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Жемчужина проходит сквозь цель, взводится на +47 и взрывается на +102 с обеих сторон',()=>{
  for (const side of [0,1]) {
    const m=start(mari,420,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,29);
    assert.equal(p.pearl,null);
    step(m);
    assert.equal(p.pearl.x,p.x+78*p.dir);
    assert.equal(p.pearl.end,p.x+510*p.dir);
    step(m,17);
    assert.equal(p.pearl.x,p.x+180*p.dir);
    assert.equal(m.sounds.at(-1),'pearlPrime');
    step(m,54);
    assert.ok((p.pearl.x-o.x)*p.dir>0);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.pearl,null);
    assert.equal(o.hp,76);
    assert.equal(o.vx,320*p.dir);
    assert.equal(m.stats[side].autoPearls,1);
    assert.equal(m.stats[side].manualPearls,0);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('pearl')),['pearlWind','pearlLaunch','pearlPrime','pearlBurst']);
  }
});

test('Второе касание можно поставить в очередь при замахе или в полёте, включая после восстановления',()=>{
  for (const delay of [2,19,30,46,47,56,90,101,102]) {
    const x=180+6*Math.max(0,delay-47);
    const m=start(mari,x);
    step(m,delay-1);
    step(m,1,special);
    if (delay<47) {
      assert.ok(m.f[0].pearlQueued);
      assert.equal(m.f[1].hp,100);
      step(m,47-delay);
    }
    const manual=delay<102;
    assert.equal(m.f[1].hp,manual?78:76);
    assert.equal(m.stats[0].manualPearls,Number(manual));
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.f[0].pearl,null);
    assert.ok(!m.f[0].pearlQueued && m.f[0].energy<3);
    assert.equal(m.effects.find(e=>e.type===(manual?'pearlPop':'pearlBurst')).x,m.f[1].x);
  }
});

test('Удержание во время остановки не заменяет повторный тап. Отпускание и новый тап ставят взрыв в очередь',()=>{
  for (const release of [false,true]) {
    const m=start(mari,235);
    step(m,32,special);
    const x=m.f[0].pearl.x;
    m.freeze=.05;
    step(m,2,release?{}:special);
    step(m,1,special);
    assert.equal(m.f[0].pearl.x,x);
    assert.equal(m.f[0].pearlQueued,release);
    step(m,100,special);
    assert.equal(m.stats[0].manualPearls,Number(release));
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.f[1].hp,release?78:100);
  }
});

test('Радиус дальнего взрыва ограничен с обеих сторон, у стены снаряд не уходит за экран',()=>{
  for (const gap of [379,380,640,641]) {
    const m=start(mari,gap);
    step(m,102);
    assert.equal(m.stats[0].autoPearls,Number(gap>=380 && gap<=640));
  }
  for (const side of [0,1]) for (const manual of [false,true]) {
    const m=start(mari,100,{},0,side);
    m.f[side].x=side?170:1110;
    m.f[1-side].x=side?70:1210;
    step(m,12);
    if (manual) step(m,1,...(side?[{},special]:[special,{}]));
    step(m,30);
    assert.equal(m.f[1-side].hp,manual?78:76);
    assert.equal(m.f[side].pearl,null);
    assert.equal(m.sounds.filter(s=>s==='pearlPrime').length,1);
  }
});

test('Прибой продвигается на 90. Только первый прямой удар усиливает волну, обе фазы стоят 60',()=>{
  for (const gap of [275,310,311,430,431]) for (const side of [0,1]) {
    const m=start(kai,gap,{},0,side),p=m.f[side],o=m.f[1-side],x=p.x;
    step(m,38);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.x,x+90*p.dir);
    const boost=gap<=310;
    assert.equal(p.surgePhase,1);
    assert.equal(p.surgeBoost,boost);
    assert.equal(o.hp,boost?90:100);
    while (m.freeze>0) step(m);
    step(m,35);
    assert.equal(p.surgePhase,1);
    step(m);
    assert.equal(p.surgePhase,2);
    assert.equal(o.hp,boost?73:gap<=430?88:100);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].thrusts,Number(boost));
    assert.equal(m.stats[side].waves,Number(gap<=430));
    assert.equal(m.stats[side].surges,Number(boost));
    assert.ok(m.sounds.includes(boost?'surgeCrest':'surgeWave'));
    assert.ok(p.energy<2);
  }
});

test('Защита от Прибоя действует на обе фазы. После попадания можно парировать волну',()=>{
  const blocked=start(kai,275,block);
  step(blocked,40,{},block);
  assert.equal(blocked.f[0].surgeBoost,false);
  step(blocked,45);
  assert.equal(blocked.f[1].hp,88);
  assert.equal(blocked.stats[0].surges,0);
  const parry=start(kai,275);
  step(parry,39);
  step(parry,60,{},block);
  assert.equal(parry.f[1].hp,90);
  assert.equal(parry.stats[1].parries,1);
  assert.equal(parry.stats[0].surges,0);
  assert.ok(!parry.f[0].surgeBoost && !parry.f[0].surgePhase);
  const miss=start(kai,275);
  step(miss,120,{},block);
  assert.equal(miss.f[1].hp,100);
  assert.equal(miss.stats[0].hits,0);
});

test('Блок, парирование, рывок, прыжок и щит защищают от взрыва. Парирование трезубца сбивает Прибой',()=>{
  for (const [hero,gap,tick] of [[mari,510,102],[kai,275,39]]) {
    for (const [left,key] of [[26,block],[25,block],[2,dash],[34,jump],[35,special]]) {
      const m=start(hero,gap,{},key===special?bast:0);
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(left===25));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (left===25) assert.equal(m.f[0].action==='hurt',hero===kai);
    }
  }
});

test('Срыв до вылета отменяет очередь. После вылета жемчужина независима',()=>{
  for (const hero of [mari,kai]) {
    const m=start(hero,170,light);
    step(m,5);
    step(m,1,special);
    step(m,130);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.f[0].pearlQueued && !m.f[0].pearl);
  }
  const m=start(mari,235);
  step(m,16);
  step(m,1,special);
  step(m,17);
  m.hit(m.f[1],m.f[0],{damage:8,push:0});
  step(m,40);
  assert.equal(m.stats[0].manualPearls,1);
});

test('Столкновение зеркальных приёмов и одновременный нокаут жемчужинами симметричны',()=>{
  for (const hero of [mari,kai]) {
    const m=start(hero,215,special,hero);
    step(m,120);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.pearl && !p.surgePhase));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const m=start(mari,510,special,mari);
  m.f.forEach(p=>p.hp=24);
  step(m,102);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(p=>!p.hp && !p.pearl && !p.chain));
});

test('Нокаут очищает взрыв и усиление. Нельзя добить в паузе и перенести атаку в следующий раунд',()=>{
  for (const hero of [mari,kai]) {
    const m=start(hero,275);
    const p=m.f[0];
    step(m,38);
    m.f[1].hp=10;
    if (hero===mari) p.hp=0;
    step(m,1,special);
    assert.ok(m.outro>0 && !p.pearl && !p.pearlQueued && !p.surgeBoost && !p.surgePhase);
    const hp=m.f[1].hp;
    step(m,180,special);
    assert.equal(m.f[1].hp,hp);
    while (m.outro>0) step(m);
    assert.ok(m.f.every(f=>f.hp===100 && !f.pearl && !f.pearlQueued && !f.surgePhase));
    assert.equal(m.stats[0].waves,0);
  }
});

test('Обучение завершается после попадания. ИИ Мари различает близкую и дальнюю цель',()=>{
  for (const [hero,gap,tick] of [[mari,560,102],[kai,180,39]]) {
    const m=duel([hero,0],gap,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
  }
  for (const level of [0,1,2]) for (const gap of [235,510]) {
    const m=start(mari,gap);
    m.level=level;
    for (let i=0;i<110;i++) step(m,1,m.ai(m.f[0],m.f[1],1/120,()=>.3));
    assert.equal(m.stats[0].manualPearls,Number(gap===235));
    assert.equal(m.stats[0].autoPearls,Number(gap===510));
  }
});

test('Все три испытания достижимы с полным здоровьем. Повтор сбрасывает результаты и состояния',()=>{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const levels=require('node:vm').runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="depths").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['glimmer','breaker','bubble']);
  for (const trial of levels) {
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const arena=arenas.findIndex(a=>a.id===trial.stage);
      const ids=[id(trial.player),id(trial.enemy)];
      assert.ok(arena>=0 && ids.every(i=>i>=0));
      const m=new Match('storm',ids,arena,0,()=>{},null,trial);
      let choice=seed;
      const ai=m.ai.bind(m);
      const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,random);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++)
        step(m,1,i===0 || (trial.id==='bubble' && i===30) ? special:i>=9 ? light:{});
      if (m.winner===0 && trial.earned(m)) wins++;
      m.reset();
      assert.ok(!trial.earned(m));
      assert.ok(m.f.every(p=>!p.pearl && !p.pearlDown && !p.pearlQueued && !p.surgeBoost && !p.surgePhase));
      assert.ok(m.stats.every(s=>!s.pearls && !s.thrusts && !s.waves && !s.surges));
    }
    assert.equal(wins,3,trial.title);
  }
});

test('ИИ защищается от взрыва, а не от пролёта. Баст ловит близкий взрыв только после второго тапа',()=>{
  for (const gap of [235,510]) for (const manual of [true,false]) {
    const m=start(mari,gap,{},bast);
    const [a,b]=m.f;
    step(m,15);
    step(m,1,{special:manual});
    step(m,13);
    assert.equal(m.canIntercept(b,a,gap),false,'До вылета нет снаряда для перехвата');
    step(m);
    const close=gap===235 && manual;
    assert.equal(m.canIntercept(b,a,gap),close);
    const reply=m.ai(b,a,1/120,()=>.1);
    assert.equal(!!reply.special,close);
    assert.ok(!reply.block);
    if (close) {
      step(m,1,{},reply);
      step(m,16);
      assert.equal(m.stats[1].catches,1);
      assert.equal(b.hp,100);
    }
  }
  const m=start(mari,510,{},bast);
  const [a,b]=m.f;
  for (let tick=1;tick<=66;tick++) {
    step(m);
    if (tick<30) continue;
    b.think=0;
    assert.equal(m.canIntercept(b,a,510),tick>=54);
    assert.equal(!!m.ai(b,a,1/120,()=>.1).block,tick>=66);
  }
});

test('Метка взрыва совпадает с эффектом у обеих стен, после вылета и при поздней очереди',()=>{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const target=require('node:vm').runInNewContext(source+'\npearlTarget');
  for (const side of [0,1]) for (const wall of [true,false]) for (const manual of [true,false]) {
    const m=start(mari,100,{},0,side);
    const p=m.f[side],o=m.f[1-side];
    if (wall) {
      p.x=side?170:1110;
      o.x=side?70:1210;
    }
    step(m,10);
    step(m,1,...(side?[{},{special:manual}]:[{special:manual}]));
    const x=wall ? side?35:1245 : p.x+p.dir*(manual?180:510);
    assert.equal(target(p,o),x);
    step(m,19);
    assert.equal(target(p,o),x);
    for (let i=0;i<73 && p.pearl;i++) step(m);
    assert.equal(m.effects.find(e=>e.type===(manual?'pearlPop':'pearlBurst'))?.x,x);
  }
  const m=start(mari,420);
  step(m,85);
  const [a,b]=m.f;
  m.freeze=.05;
  step(m,1,special);
  const x=target(a,b);
  assert.equal(x,a.pearl.x+6);
  step(m,10);
  assert.equal(m.effects.find(e=>e.type==='pearlPop').x,x);
});
