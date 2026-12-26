'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const magn=id('magn'),iva=id('iva');
const special={special:true},light={light:true},heavy={heavy:true},guard={block:true};
const jump={jump:true},dash={dash:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=60;
  step(m,1,special,reply);
  return m;
}
function bind(enemy=0,distance=200) {
  const m=start(iva,distance,{},enemy);
  step(m,33+Math.ceil((distance-120)/10));
  assert.equal(m.f[1].rootTime,1.05);
  while (m.freeze>0) step(m);
  return m;
}

test('Отпускание до +36 даёт обычный удар. После сигнала можно отпустить заряд',()=>{
  for (const hold of [0,35,36]) {
    const m=start(magn,240);
    const [p,o]=m.f;
    assert.equal(m.sounds.at(-1),'hammerWind');
    assert.ok(p.hammerHold);
    step(m,hold,special);
    const charged=hold===36;
    assert.equal(p.hammerCharged,charged);
    const impact=charged?84:48;
    step(m,impact-hold-1);
    assert.equal(o.hp,100);
    assert.equal(p.hammerHold,false);
    assert.equal(m.stats[0].specials,0);
    if (charged) assert.deepEqual(m.sounds.slice(-3),['hammerHeat','warning','guardCue']);
    step(m);
    assert.equal(o.hp,charged?68:80);
    assert.equal(m.stats[0].hammers,1);
    assert.equal(m.stats[0].charged,Number(charged));
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.effects.some(e=>e.type===(charged?'hammerBurst':'hammerSlam') && e.y===0));
    assert.ok(p.energy<2);
  }
});

test('Позднее повторное нажатие не заряжает. Долгое удержание не расходует повторный заряд',()=>{
  const released=start(magn,190);
  step(released,18,special);
  step(released);
  step(released,29,special);
  assert.equal(released.f[1].hp,80);
  assert.ok(!released.sounds.includes('hammerHeat'));
  const m=duel([magn,0],190,'training');
  step(m,280,special);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].charged,1);
  assert.equal(m.f[0].action,'idle');
  step(m);
  step(m,1,special);
  assert.equal(m.f[0].action,'special');
  assert.equal(m.f[0].hammerCharged,false);
});

test('Горн накрывает обе стороны на 260, с зарядом на 335. Мимо цели энергия не возвращается',()=>{
  for (const [range,hold,tick] of [[260,{},48],[335,special,84]]) for (const extra of [0,1]) {
    const m=start(magn,range+extra);
    const [p,o]=m.f;
    p.x=800;
    o.x=p.x-range-extra;
    step(m,tick,hold);
    assert.equal(m.stats[0].hammers,Number(!extra));
    assert.equal(m.stats[0].charged,Number(!extra && tick===84));
    assert.ok(p.energy<2);
    if (!extra) assert.ok(o.vx<0);
  }
});

test('Только заряженный Горн пробивает долгий блок. Прыжок, рывок и парирование защищают',()=>{
  const tap=start(magn,200,guard);
  step(tap,48,{},guard);
  assert.equal(tap.stats[0].hammers,0);
  assert.equal(tap.f[1].hp,100);
  for (const [at,reply] of [[1,guard],[58,guard],[59,guard],[55,jump],[80,dash]]) {
    const m=start(magn,240);
    step(m,at-1,special);
    step(m,1,special,reply);
    step(m,84-at,special,reply===guard?guard:{});
    const broken=reply===guard && at<59;
    assert.equal(m.f[1].hp,broken?68:100);
    assert.equal(m.stats[0].charged,Number(broken));
    assert.equal(m.stats[1].parries,Number(at===59));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
    if (broken) assert.equal(m.f[1].label,'ПРОБОЙ');
  }
});

test('Удар прерывает оба замаха, а выпущенная стрела продолжает полёт',()=>{
  for (const hero of [iva,magn]) {
    const m=start(hero,160,light);
    step(m,100,special);
    assert.equal(m.f[0].hp,92);
    assert.equal(m.stats[0].specials,0);
    assert.equal(m.f[0].hammerHold,false);
    assert.equal(m.f[0].hammerCharged,false);
    assert.ok(!m.sounds.some(s=>s==='hammerHeat'||s==='thornLoose'));
  }
  const m=start(iva,240);
  step(m,23);
  step(m,1,{},light);
  step(m,14);
  assert.equal(m.f[0].action,'hurt');
  assert.ok(m.f[0].thorn);
  step(m,25);
  assert.equal(m.stats[0].roots,1);
});

test('Стрела проходит 10 единиц за шаг. Лозы появляются только при прямом попадании',()=>{
  const m=start(iva,600);
  const [p,o]=m.f;
  assert.equal(m.sounds.at(-1),'thornDraw');
  step(m,32);
  assert.equal(p.thorn,null);
  step(m);
  assert.equal(m.sounds.at(-1),'thornLoose');
  assert.equal(p.thorn.x,p.x+84);
  assert.equal(p.thorn.y,94);
  step(m,47);
  assert.equal(p.thorn.x,p.x+554);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(o.hp,85);
  assert.equal(o.stun,0);
  assert.equal(o.rootTime,1.05);
  assert.equal(p.thorn,null);
  assert.deepEqual(m.sounds.slice(-2),['thornBind','crash']);
  assert.equal(m.effects.find(e=>e.type==='thornBind').x,o.x);
  assert.equal(m.stats[0].roots,1);
  assert.equal(m.stats[0].boundHits,0);
  for (const d of [936,937]) {
    const far=start(iva,d);
    step(far,115);
    assert.equal(far.stats[0].roots,Number(d===936));
    assert.equal(far.f[0].thorn,null);
  }
});

test('Прыжок, блок, точный рывок и парирование полностью нейтрализуют стрелу',()=>{
  for (const [at,key] of [[42,jump],[1,guard],[60,guard],[78,dash]]) {
    const m=start(iva,600);
    step(m,at-1);
    step(m,1,{},key);
    step(m,130-at,{},key===guard?guard:{});
    assert.equal(m.f[1].hp,100);
    assert.equal(m.f[1].rootTime,0);
    assert.equal(m.stats[0].roots,0);
    assert.equal(m.stats[1].parries,Number(at===60));
    assert.equal(m.stats[1].dodges,Number(at===78));
    assert.ok(!m.sounds.includes('thornBind'));
  }
});

test('Лозы держат 126 шагов без учёта паузы. Нажатия прыжка и рывка не накапливаются',()=>{
  for (const key of [jump,dash]) {
    const m=bind(),p=m.f[1],x=p.x;
    m.freeze=.1;
    while (m.freeze>0) step(m);
    assert.equal(p.rootTime,1.05);
    step(m,125,{},{...key,right:true});
    assert.ok(p.rootTime>0);
    assert.equal(p.x,x);
    assert.equal(p.y,0);
    assert.equal(p.cooldown,0);
    assert.equal(p.buffer,'');
    step(m);
    assert.equal(p.rootTime,0);
    assert.equal(p.action,'idle');
    step(m,1,{},key);
    assert.equal(p.action,key===jump?'jump':'dash');
  }
});

test('Связанный боец сразу может блокировать и бить, но атака не сдвигает его',()=>{
  for (const key of [guard,light,heavy]) {
    const m=bind(),p=m.f[1],x=p.x;
    step(m,1,{},{...key,dash:true,left:true});
    assert.equal(p.action,Object.keys(key)[0]);
    step(m,45,{},key===guard?guard:{});
    assert.equal(p.x,x);
    assert.equal(m.stats[1].hits,Number(key!==guard));
    assert.ok(p.rootTime>0);
  }
});

test('У обеих стен приземление Ивы за любого игрока не сдвигает связанную цель',()=>{
  for (const wall of [70,1210]) for (const side of [0,1]) {
    const m=duel(side?[0,iva]:[iva,0]);
    const p=m.f[side],o=m.f[1-side],dir=wall===70?1:-1;
    const act=keys=>step(m,1,...(side?[{},keys]:[keys,{}]));
    p.x=wall+dir*240;
    o.x=wall;
    p.energy=60;
    act(special);
    step(m,93);
    assert.ok(o.rootTime>0);
    act(jump);
    let overhead=false;
    for (let i=0;i<83;i++) {
      act(dir===1?{left:true}:{right:true});
      if (p.x===wall && p.y>155) overhead=true;
      assert.ok(o.rootTime>0);
      assert.equal(o.x,wall);
    }
    assert.ok(overhead);
    assert.equal(p.x,wall+dir*100);
    for (const gap of [1,99,100]) {
      p.x=wall;
      o.x=wall+dir*gap;
      m.separate();
      assert.equal(o.x,wall+dir*gap);
      assert.equal(p.x,gap<100?o.x+dir*100:wall);
    }
  }
});

test('Мобильные приёмы не вырывают из лоз. Стойка Баста остаётся доступной',()=>{
  for (const name of ['reina','astra','vespa','echo','raik','rin','bast']) {
    const m=bind(id(name),340);
    const p=m.f[1],x=p.x;
    p.energy=80;
    step(m,1,{},special);
    step(m,61);
    assert.equal(p.x,x,name);
    assert.equal(p.y,0,name);
    const mobile=['reina','astra','vespa'].includes(name);
    assert.equal(m.stats[1].specials,Number(!mobile),name);
    assert.equal(p.energy>=80,mobile,name);
  }
});

test('За удары в лозах засчитываются серия, прыжок и пробой. После освобождения серия не приносит очки',()=>{
  for (const key of [light,heavy,jump]) {
    const m=start(iva,200);
    step(m,94);
    step(m,1,key,key===heavy?guard:{});
    step(m,61,key===heavy?{}:light,key===heavy?guard:{});
    assert.equal(m.stats[0].boundHits,key===light?2:1);
    assert.equal(m.stats[0].roots,1);
    if (key===light) {
      step(m,54,light);
      assert.equal(m.stats[0].hits,4);
      assert.equal(m.stats[0].boundHits,2);
    }
  }
});

test('Блок, парирование и повторная стрела не дают очков за удар в лозах',()=>{
  for (const at of [60,95]) {
    const m=start(iva,200);
    step(m,at-1);
    step(m,95-at,{},guard);
    step(m,1,light,guard);
    step(m,14,{},guard);
    assert.equal(m.stats[0].boundHits,0);
    assert.equal(m.stats[1].parries,Number(at===95));
  }
  const m=start(iva,200);
  step(m,94);
  m.f[0].energy=60;
  step(m,1,special);
  step(m,41);
  assert.equal(m.stats[0].roots,2);
  assert.equal(m.stats[0].boundHits,0);
});

test('ИИ Магна различает короткое нажатие и заряд независимо от задержки принятия решения',()=>{
  for (const [d,reply,charged] of [[240,{},false],[240,guard,true],[300,{},true]]) {
    const m=duel([0,magn],d);
    m.level=0;
    m.f[1].energy=60;
    step(m,1,reply);
    for (let i=0;i<95;i++) step(m,1,reply,m.ai(m.f[1],m.f[0],1/120,()=>.4));
    assert.equal(m.stats[1].hammers,1);
    assert.equal(m.stats[1].charged,Number(charged));
    assert.equal(m.f[0].hp,charged?68:80);
  }
  const ivaAI=duel([0,iva],600);
  const [o,p]=ivaAI.f;
  p.energy=60;
  assert.equal(ivaAI.ai(p,o,1/120,()=>.6).special,true);
  p.x=o.x+950;
  assert.equal(ivaAI.ai(p,o,1/120,()=>.6).special,true);
  p.think=0;
  assert.ok(!ivaAI.ai(p,o,1/120,()=>.6).special);
});

test('ИИ выбирает защиту по времени до контакта. Баст не перехватывает одно натяжение тетивы',()=>{
  const think=m=>m.ai(m.f[1],m.f[0],1/120,()=>.3);
  for (const hero of [iva,magn]) {
    const m=start(hero,hero===iva?600:250);
    step(m,36,special);
    assert.equal(think(m).jump,true);
    step(m,32);
    m.f[1].think=0;
    assert.equal(think(m).block,true);
  }
  const m=start(iva,260,{},id('bast'));
  m.f[1].energy=60;
  assert.ok(!think(m).special);
  step(m,33);
  m.f[1].think=0;
  const defense=think(m);
  assert.equal(defense.special,true);
  step(m,1,{},defense);
  step(m,14);
  assert.equal(m.stats[1].catches,1);
  assert.equal(m.stats[0].roots,0);
});

test('Встречные молоты сталкиваются симметрично. Зеркальные стрелы могут дать двойной нокаут',()=>{
  const duelists=duel([magn,magn],315);
  duelists.f.forEach(p=>p.energy=60);
  step(duelists,85,special,special);
  assert.ok(duelists.sounds.includes('clash'));
  assert.ok(duelists.f.every(p=>p.hp===100 && !p.hammerCharged && !p.hammerHold));
  assert.deepEqual(duelists.stats[0],duelists.stats[1]);
  const m=duel([iva,iva],600);
  m.f.forEach(p=>{p.energy=60;p.hp=15;});
  step(m,1,special,special);
  step(m,81);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.equal(m.stats[0].roots,1);
  assert.ok(m.f.every(p=>!p.hp && !p.rootTime && !p.thorn && !p.chain));
});

test('Оба приёма работают против всех бойцов у обеих стен',()=>{
  for (const hero of [iva,magn]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*(hero===iva?600:300);
    p.energy=60;
    step(m,85,...(side?[{},special]:[special,{}]));
    assert.equal(o.hp,hero===iva?85:68);
    assert.equal(m.stats[side][hero===iva?'roots':'charged'],1);
    assert.equal(m.stats[side].specials,1);
  }
});

test('Девятый урок принимает только попадание. Испытания сбрасывают счёт при повторе',()=>{
  for (const hero of [iva,magn]) {
    const distance=hero===iva?560:180;
    const training=duel([hero,0],distance,'training');
    training.lesson=lessons.findIndex(l=>l.goal==='power');
    step(training,1,special);
    step(training,hero===iva?76:47);
    assert.equal(training.goal,'power');
    step(training);
    assert.equal(training.lesson,lessons.length);
    const m=duel([hero,0],180,'storm');
    m.ai=()=>({});
    step(m,85,special);
    step(m,10);
    step(m,15,light);
    if (hero===iva) assert.equal(m.stats[0].boundHits,1);
    else assert.equal(m.stats[0].charged,1);
    m.reset();
    for (const key of ['boundHits','hammers','charged','roots']) assert.equal(m.stats[0][key],0);
    assert.ok(m.f.every(p=>!p.rootTime && !p.thorn && !p.hammerCharged));
  }
});
