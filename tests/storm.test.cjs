'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');

const raik=heroes.findIndex(h=>h.id==='raik');
const lumi=heroes.findIndex(h=>h.id==='lumi');
const special={special:true};
const guard={block:true};
function cast(id,distance,defense={}) {
  const m=duel([id,0],distance);
  m.f[0].energy=60;
  step(m,1,special,defense);
  return m;
}

test('Раскол на 60-м шаге бьёт только перед Райком на дистанции до 321',()=>{
  for (const distance of [100,200,321,322]) {
    const m=cast(raik,distance);
    const [a,b]=m.f,from=a.x;
    step(m,59);
    assert.equal(a.x,from);
    assert.equal(b.hp,100);
    assert.deepEqual(m.sounds.slice(-3),['thunderWind','warning','guardCue']);
    step(m);
    assert.equal(a.x,from+Math.min(96,distance-100));
    assert.equal(b.hp,distance<=321 ? 78:100);
    assert.equal(m.effects.find(e=>e.type==='thunder').x,a.x);
    assert.equal(m.sounds.filter(s=>s==='thunderStrike').length,1);
    assert.ok(a.energy<2);
  }
  const m=cast(raik,150);
  m.f[1].x=m.f[0].x-150;
  step(m,60);
  assert.equal(m.f[1].hp,100);
});

test('Пробой длительного блока сильнее попадания. Вспышка открывает парирование',()=>{
  for(const offset of [0,34,35,60]) {
    const m=cast(raik,275);
    step(m,Math.max(0,offset-1));
    step(m,61-Math.max(1,offset),{},guard);
    const parried=offset>=35;
    assert.equal(m.f[1].hp,parried?100:70);
    assert.equal(m.stats[1].parries,Number(parried));
    assert.equal(m.f[1].label,parried?'ПАРИРОВАНИЕ':'ПРОБОЙ');
    if (parried) assert.equal(m.f[0].action,'hurt');
  }
  for(const [delay,input] of [[0,{jump:true}],[54,{dash:true}]]) {
    const m=cast(raik,250);
    step(m,delay);
    step(m,1,{},input);
    step(m,60-delay);
    assert.equal(m.f[1].hp,100);
  }
});

test('Дуга серпа выше на вылете, ниже при возврате. По одному попаданию за проход',()=>{
  const m=cast(lumi,600);
  step(m,41);
  const [a,b]=m.f;
  assert.ok(!a.crescent);
  step(m);
  assert.equal(a.crescent.x,a.x+72);
  assert.deepEqual(m.sounds.slice(-2),['windCast','windThrow']);
  step(m,48);
  assert.ok(a.crescent.y>125);
  step(m,17);
  assert.equal(b.hp,88);
  assert.ok(b.vx>0);
  step(m,37);
  assert.equal(a.crescent.x,a.x+780);
  assert.equal(a.crescent.returning,true);
  assert.equal(a.crescent.delay,.2);
  assert.equal(m.sounds.at(-1),'windReturn');
  step(m,24);
  assert.equal(a.crescent.x,a.x+780);
  step(m,17);
  assert.equal(b.hp,76);
  assert.ok(b.vx<0);
  step(m,36);
  assert.ok(a.crescent.y<57);
  step(m,100);
  assert.ok(!a.crescent);
  assert.equal(m.stats[0].hits,2);
  assert.ok(a.energy<7);
});

test('Блок держит обе дуги, парирование гасит серп, прыжок пропускает одну дугу',()=>{
  for (const [delay,input,hp,parries] of [
    [0,guard,100,0],[94,guard,100,1],[171,guard,88,1],
    [69,{jump:true},88,0],[144,{jump:true},88,0]
  ]) {
    const m=cast(lumi,600);
    step(m,delay);
    step(m,1,{},input);
    step(m,299-delay,{},input.jump ? {}:input);
    assert.equal(m.f[1].hp,hp);
    assert.equal(m.stats[1].parries,parries);
    assert.equal(m.sounds.filter(s=>s==='block').length,delay===0?2:0);
    assert.equal(m.sounds.includes('windReturn'),delay!==94);
    assert.notEqual(m.f[0].action,'hurt');
  }
});

test('При промахе, паузе, попытке повторного броска и смене раунда серп не дублируется',()=>{
  const m=cast(lumi,825);
  step(m,100);
  const owner=m.f[0],blade=owner.crescent;
  owner.energy=100;
  step(m,1,special);
  assert.equal(owner.energy,100);
  assert.equal(owner.crescent,blade);
  assert.equal(m.stats[0].specials,1);
  const x=blade.x;
  m.freeze=.5;
  step(m,30);
  assert.equal(blade.x,x);
  step(m,290);
  assert.equal(m.f[1].hp,100);
  assert.ok(!owner.crescent);
  step(m,1,special);
  step(m,42);
  assert.ok(owner.crescent);
  m.reset();
  assert.ok(!m.f[0].crescent);
  const end=cast(lumi,500);
  end.f[1].hp=12;
  step(end,120);
  assert.equal(end.winner,0);
  assert.ok(!end.f[0].crescent);
});

test('Райк и Люми у обеих стен. Защита на дальнем конце арены',()=>{
  for(const dir of [1,-1]) {
    for (const id of [lumi,raik]) {
      const m=duel([id,0],270);
      const [a,b]=m.f;
      b.x=dir===1?1210:70;
      a.x=b.x-dir*270;
      a.energy=60;
      step(m,1,special,guard);
      step(m,300,{},guard);
      assert.equal(b.hp,id===lumi ? 100:70);
      if(id===lumi) assert.equal(m.sounds.filter(s=>s==='block').length,2);
    }
  }
});

test('Замах сбивается без возврата энергии. Уже брошенный серп продолжает полёт',()=>{
  for (const id of [raik,lumi]) {
    const m=cast(id,150,{light:true});
    step(m,120);
    assert.equal(m.f[0].hp,92);
    assert.ok(m.f[0].energy<15);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.sounds.some(s=>s==='thunderStrike'||s==='windThrow'));
  }
  const m=cast(lumi,150);
  step(m,60);
  step(m,40,{},{light:true});
  assert.ok(m.f[0].hp<100);
  assert.ok(m.f[0].crescent);
  step(m,220);
  assert.equal(m.stats[0].hits,2);
});

test('В зеркальной дуэли Райки сталкиваются, две Люми обмениваются ударами',()=>{
  for (const id of [raik,lumi]) {
    const m=duel([id,id],id===raik?300:600);
    m.f.forEach(p=>p.energy=60);
    step(m,1,special,special);
    for (let i=0;i<310;i++) {
      step(m);
      const [a,b]=m.f;
      assert.equal(a.hp,b.hp);
      assert.equal(a.energy,b.energy);
      assert.equal(a.chain,b.chain);
    }
    assert.equal(m.f[0].hp,id===raik?100:76);
    assert.equal(m.sounds.includes('clash'),id===raik);
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
});

test('При одновременном парировании и попадании серпов пауза одинакова для обеих сторон',()=>{
  for (const side of [0,1]) {
    const m=duel([lumi,lumi],600);
    m.f.forEach(p=>p.energy=100);
    step(m,1,special,special);
    step(m,93);
    step(m,14,side ? {}:guard,side ? guard:{});
    const victim=m.f[1-side];
    assert.equal(m.stats[side].parries,1);
    assert.equal(m.f[side].hp,100);
    assert.equal(victim.hp,88);
    assert.equal(m.freeze,.09);
    const x=victim.x;
    step(m,11);
    assert.equal(victim.x,x);
    step(m);
    assert.notEqual(victim.x,x);
  }
});

test('Девятый урок ждёт попадания. Манекен блокирует тесак и отходит от Люми',()=>{
  for (const id of [raik,lumi]) {
    const m=duel([id,0],150,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,170);
    const [a,b]=m.f;
    if (id===raik) assert.equal(b.action,'block');
    else assert.ok(Math.abs(b.x-a.x-560)<4);
    step(m,1,special);
    step(m,id===raik?59:98);
    assert.equal(m.goal,'power');
    step(m,15);
    assert.equal(m.lesson,lessons.length);
    assert.equal(b.hp,id===raik?70:88);
  }
});

test('Спецприёмы против каждого соперника с двух сторон и в выживании',()=>{
  for (const id of [raik,lumi]) for (const enemy of heroes.keys()) for(const side of [0,1]) {
    const m=duel(side?[enemy,id]:[id,enemy],id===raik?250:600);
    m.f[side].energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,300);
    assert.equal(m.f[1-side].hp,id===raik?78:76);
  }
  for (const id of [raik,lumi]) {
    const m=duel([id,0],200,'survival');
    m.ai=()=>({});
    m.f[0].energy=60;
    step(m,1,special);
    step(m,300);
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.targetWins,1);
  }
});

test('ИИ учитывает дистанцию и задержку реакции на замах и летящий серп',()=>{
  // A fixed draw distinguishes a preferred attack from a generic 48% roll.
  const think=m=>m.ai(m.f[1],m.f[0],1/120,()=>.6);
  for (const [id,distance] of [[lumi,600],[raik,270]]) {
    const m=duel([0,id],distance);
    m.f[1].energy=60;
    if (id===raik) m.f[0].action='block';
    assert.equal(think(m).special,true);
    m.f[1].think=0;
    m.f[1].x=m.f[0].x+900;
    assert.ok(!think(m).special);
  }
  const hammer=cast(raik,300);
  hammer.level=2;
  assert.equal(think(hammer).jump,true);
  step(hammer,40);
  assert.equal(think(hammer).jump,true); // Last decision still in effect.
  hammer.f[1].think=0;
  assert.equal(think(hammer).block,true);
  const blade=cast(lumi,600);
  blade.level=2;
  step(blade,80);
  assert.equal(think(blade).block,true);
});
