'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const kess=id('kess'),brig=id('brig'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Ядро вылетает на +30, отскакивает на +68, снова поднимается и поражает цель на +105',()=>{
  for (const side of [0,1]) {
    const m=start(kess,710,{},0,side);
    const p=m.f[side],o=m.f[1-side];
    step(m,29);
    assert.equal(p.ball,null);
    step(m);
    assert.equal(p.ball.x,p.x+p.dir*72);
    assert.equal(p.ball.y,104);
    const x=p.ball.x;
    step(m,10);
    assert.ok(p.ball.y>104);
    step(m,27);
    assert.ok(p.ball.y>22 && !p.ball.bounced);
    step(m);
    assert.equal(p.ball.x,x+p.dir*304);
    assert.equal(p.ball.y,22);
    assert.ok(p.ball.bounced);
    assert.ok(m.effects.some(e=>e.type==='cannonBounce' && e.x===p.ball.x && e.y===0));
    step(m,28);
    assert.ok(p.ball.y>137 && p.ball.y<=138);
    step(m,8);
    assert.ok(o.hp===100 && p.ball.y<137);
    step(m);
    assert.equal(o.hp,75);
    assert.equal(m.stats[side].cannons,1);
    assert.equal(m.stats[side].bounces,1);
    assert.equal(p.ball,null);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('cannon')),['cannonWind','cannonFire','cannonBounce','cannonHit']);
  }
});

test('Урон меняется в точке отскока. Дальше второй дуги ядро не летит',()=>{
  for (const [gap,damage] of [[100,15],[415,15],[416,25],[872,25],[873,0]]) {
    const m=start(kess,gap);
    step(m,140);
    assert.equal(m.f[1].hp,100-damage);
    assert.equal(m.f[0].ball,null);
    assert.equal(m.stats[0].cannons,Number(damage>0));
    assert.equal(m.stats[0].bounces,Number(damage===25));
    assert.equal(m.sounds.filter(s=>s==='cannonBounce').length,Number(gap>=416));
  }
  const m=start(kess,500);
  step(m,85,{},{left:true});
  assert.equal(m.f[1].hp,85);
  assert.equal(m.stats[0].bounces,0);
});

test('Поздний прыжок пересекает первую дугу до отскока, более ранний пропускает ядро',()=>{
  for (const side of [0,1]) for (const delay of [60,61]) {
    const m=start(kess,410,{},0,side);
    step(m,delay);
    step(m,1,...(side?[jump,{}]:[{},jump]));
    step(m,67-delay);
    const target=m.f[1-side],late=delay===61;
    assert.ok(target.y>42 && (target.y<47)===late);
    assert.equal(target.hp,late?85:100);
    assert.equal(m.sounds.includes('cannonBounce'),!late);
    if (!late) assert.equal(m.f[side].ball.y,22);
    step(m,100);
    assert.equal(target.hp,late?85:100);
    assert.equal(m.stats[side].bounces,0);
  }
});

test('Волнорез открывается на +12, бьёт на +81 только перед Бригом и не дальше 255',()=>{
  for (const gap of [100,220,255,256]) {
    const m=start(brig,gap);
    step(m,11);
    assert.equal(m.sounds.at(-1),'anchorWind');
    step(m);
    assert.equal(m.sounds.at(-1),'anchorGuard');
    step(m,68);
    assert.equal(m.f[1].hp,100);
    step(m);
    assert.equal(m.f[1].hp,gap<=255?76:100);
    assert.equal(m.stats[0].anchors,Number(gap<=255));
    assert.equal(m.stats[0].reflects,0);
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.sounds.includes('anchorSlam'));
    assert.equal(m.sounds.includes('anchorHit'),gap<=255);
  }
  const back=start(brig,200);
  back.f[1].x=back.f[0].x-160;
  step(back,81);
  assert.equal(back.f[1].hp,100);
});

test('На +71 ядро меняет владельца. В обеих ориентациях обратный полёт начинается со следующего шага',()=>{
  for (const side of [0,1]) {
    const m=start(brig,500,special,kess,side);
    const p=m.f[side],o=m.f[1-side];
    step(m,70);
    assert.ok(o.ball.bounced && !o.ball.reflected && !p.ball);
    const x=o.ball.x;
    step(m);
    assert.ok(p.reflected && p.ball.reflected && !o.ball);
    assert.equal(p.ball.x,x+o.dir*8);
    assert.equal(p.ball.elapsed,0);
    assert.equal(m.stats[side].reflects,1);
    assert.equal(m.stats[side].returns,0);
    assert.equal(m.stats[1-side].bounces,0);
    assert.ok(m.effects.some(e=>e.type==='anchorReflect' && e.dir===p.dir && e.x===p.ball.x));
    step(m);
    assert.equal(p.ball.x,x+p.dir*3);
    step(m,31);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,72);
    assert.equal(p.hp,100);
    assert.equal(p.ball,null);
    assert.equal(m.stats[side].returns,1);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].anchors,0);
    assert.equal(m.stats[1-side].hits,0);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('anchor')),['anchorWind','anchorGuard','anchorReflect','anchorSlam']);
  }
});

test('Перехват до отскока, на шаге отскока и за шаг до закрытия. Запоздавший замах не отражает',()=>{
  for (const gap of [430,480,552,553]) {
    const m=start(brig,gap,special,kess);
    step(m,130);
    const caught=gap<=552;
    assert.equal(m.stats[0].returns,Number(caught));
    assert.equal(m.stats[1].bounces,Number(!caught));
    assert.equal(m.f[1].hp,caught?72:100);
    assert.equal(m.f[0].hp,caught?100:75);
    assert.equal(m.sounds.includes('cannonBounce'),gap>=480);
  }
  for (const delay of [67,68]) {
    // At gap 500 a direct hit reaches Brig on +79. The guard must already be active.
    const m=start(kess,500,{},brig);
    step(m,delay-1);
    step(m,1,{},special);
    step(m,60);
    assert.equal(m.stats[1].reflects,Number(delay===67));
    assert.equal(m.f[1].hp,delay===67?100:75);
  }
});

test('Прыжок, блок, точный рывок, парирование и щит Баста спасают от обоих приёмов',()=>{
  for (const [hero,gap,tick] of [[kess,220,44],[kess,710,105],[brig,220,81]]) {
    for (const [left,key] of [[26,block],[25,block],[1,dash],[38,jump],[40,special]]) {
      const m=start(hero,gap,{},key===special?bast:0);
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left+15,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(left===25));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.f[0].action==='hurt',left===25 && hero===brig);
    }
  }
});

test('Кэсс может защититься от возвращённого ядра. Один перехват без урона звезду не даёт',()=>{
  for (const key of [block,jump,dash]) {
    const m=start(brig,500,special,kess);
    step(m,key===dash?100:83);
    step(m,1,{},key);
    step(m,65,{},key===block?block:{});
    assert.equal(m.stats[0].reflects,1);
    assert.equal(m.stats[0].returns,0);
    assert.ok(m.f.every(p=>p.hp===100 && !p.ball));
  }
  const close=start(brig,200,special,kess);
  step(close,150,{},block);
  assert.equal(close.stats[0].returns,1);
  assert.equal(close.stats[0].anchors,0);
  assert.equal(close.stats[1].parries,1);
});

test('Кира скользит под высоким выстрелом, низкий срывает подкат',()=>{
  for (const d of [500,700]) {
    const m=start(kess,d,special,id('kira'));
    step(m,150);
    assert.equal(m.stats[1].slips,Number(d===500));
    assert.equal(m.f[1].hp,d===500?100:85);
    assert.equal(m.f[0].ball,null);
  }
});

test('Удар сбивает замах, но выпущенное ядро продолжает полёт даже после прерывания',()=>{
  for (const hero of [kess,brig]) {
    const m=start(hero,175,light);
    step(m,135);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.f[0].ball && !m.f[0].reflected);
    assert.ok(!m.sounds.includes('anchorSlam') && !m.sounds.includes('cannonFire'));
  }
  for (const reflected of [false,true]) {
    const m=reflected?start(brig,500,special,kess):start(kess,710);
    const [p,o]=m.f;
    step(m,72);
    const x=p.ball.x;
    m.hit(o,p,{damage:8,push:0});
    assert.equal(p.action,'hurt');
    step(m,5);
    assert.equal(p.ball.x,x);
    step(m,65);
    assert.equal(o.hp,reflected?72:75);
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.stats[0][reflected?'returns':'bounces'],1);
  }
});

test('Зеркальные дуэли симметричны при столкновении и одновременном нокауте',()=>{
  for (const hero of [kess,brig]) {
    const m=start(hero,210,special,hero);
    step(m,140);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.ball));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  for (const d of [310,416,710]) {
    const m=start(kess,d,special,kess);
    m.f.forEach(p=>p.hp=15);
    step(m,125);
    assert.equal(m.winner,-1);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(m.f.every(p=>!p.hp && !p.ball && !p.chain));
  }
});

test('У стен ядро можно отразить с обеих сторон. Ранний нокаут не оставляет снаряд или второй удар',()=>{
  for (const side of [0,1]) for (const gap of [170,500]) {
    const m=duel(side?[kess,brig]:[brig,kess]);
    const p=m.f[side],o=m.f[1-side];
    p.x=side?1210:70;
    o.x=p.x+p.dir*gap;
    o.hp=28;
    p.energy=o.energy=60;
    step(m,1,special,special);
    step(m,150);
    assert.equal(m.winner,side);
    assert.equal(m.stats[side].returns,1);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].anchors,0);
    assert.equal(m.sounds.includes('anchorSlam'),gap===500);
    assert.ok(m.f.every(f=>!f.ball && !f.reflected));
    assert.equal(m.sounds.filter(s=>s==='finish').length,1);
  }
  const timeout=start(brig,500,special,kess);
  step(timeout,71);
  assert.ok(timeout.f[0].ball.reflected);
  timeout.time=1/120;
  step(timeout);
  assert.equal(timeout.winner,-1);
  assert.equal(timeout.stats[0].returns,0);
  assert.ok(timeout.f.every(p=>!p.ball && !p.reflected));
});

test('Девятый урок засчитывает попадание, но не начало замаха или отскок',()=>{
  for (const [hero,gap,tick] of [[kess,710,105],[brig,180,81]]) {
    const m=duel([hero,0],gap,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
  }
});

const decide=(m,roll=.3)=>m.ai(m.f[1],m.f[0],1/120,()=>roll);
test('ИИ выбирает дальний выстрел или перехват на трёх сложностях',()=>{
  for (const level of [0,1,2]) {
    const fire=duel([0,kess],710);
    fire.level=level;
    fire.f[1].energy=60;
    step(fire,1,{},decide(fire));
    step(fire,105);
    assert.equal(fire.stats[1].bounces,1);
    const m=start(kess,710,{},brig);
    m.level=level;
    step(m,34);
    assert.ok(m.f[0].ball);
    const input=decide(m);
    assert.ok(input.special);
    step(m,1,{},input);
    step(m,135);
    assert.equal(m.stats[1].returns,1);
    assert.equal(m.f[1].hp,100);
  }
  const distant=duel([0,kess],873);
  distant.f[1].energy=60;
  assert.ok(!decide(distant).special);
});

test('ИИ не тратит якорь поздно, блокирует обратный выстрел и прерывает видимый замах',()=>{
  const late=start(kess,500,{},brig);
  late.level=2;
  step(late,72);
  assert.equal(decide(late).block,true);
  const returned=start(brig,500,special,kess);
  returned.level=2;
  step(returned,86);
  assert.equal(decide(returned).block,true);
  const counter=start(brig,185);
  counter.level=2;
  assert.equal(decide(counter).light,true);
  const jumping=start(kess,710);
  jumping.level=2;
  step(jumping,65);
  assert.equal(decide(jumping).jump,true);
});

test('Три испытания со звёздами проходимы с полным здоровьем на Новичке. Повтор возвращает обоих на старт',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="fleet").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['skip','breakwater','returnfire']);
  for (const trial of levels) {
    const ids=[id(trial.player),id(trial.enemy)];
    const arena=arenas.findIndex(a=>a.id===trial.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,trial);
      let choice=seed;
      const ai=m.ai.bind(m);
      const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,random);
      const positions=m.f.map(p=>p.x);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      assert.equal(m.f[1].x-m.f[0].x,trial.startGap);
      while (m.intro>0) step(m);
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && trial.earned(m)) wins++;
      m.reset();
      assert.ok(!trial.earned(m));
      assert.deepEqual(m.f.map(p=>p.x),positions);
    }
    assert.equal(wins,3,trial.title);
  }
});
