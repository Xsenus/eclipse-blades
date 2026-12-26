'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const neri=id('neri'),bast=id('bast');
const special={special:true},light={light:true},heavy={heavy:true},block={block:true};
function ready(ids,distance,mode) {
  const m=duel(ids,distance,mode);
  for (const p of m.f) p.energy=60;
  return m;
}

test('Гейзер запоминает координату до движения обоих игроков и не следует за целью',()=>{
  for (const side of [0,1]) {
    const m=ready(side?[0,neri]:[neri,0],600);
    const p=m.f[side],o=m.f[1-side],x=o.x;
    const keys=side?[{left:true},special]:[special,{right:true}];
    step(m,1,...keys);
    assert.equal(p.geyserX,x);
    assert.notEqual(o.x,x);
    assert.equal(m.sounds.at(-1),'geyserWind');
    keys[side]={};
    step(m,71,...keys);
    assert.equal(p.geyserX,x);
    assert.equal(m.stats[side].specials,0);
    step(m);
    assert.equal(m.effects.find(e=>e.type==='geyser').x,x);
    assert.equal(m.sounds.at(-1),'geyserBurst');
    assert.equal(o.hp,100);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].geysers,0);
    assert.ok(p.energy<2);
    step(m,46);
    assert.equal(p.action,'special');
    step(m);
    assert.equal(p.action,'idle');
    assert.equal(p.geyserX,null);
  }
});

test('Струя подбрасывает в пределах 94 единиц даже в прыжке. Рывок спасает',()=>{
  for (const dx of [-95,-94,0,94,95]) {
    const m=ready([neri,0],600);
    const target=m.f[1];
    step(m,1,special);
    target.x+=dx;
    step(m,71);
    assert.equal(target.hp,100);
    step(m);
    const hit=Math.abs(dx)<=94;
    assert.equal(target.hp,hit?77:100);
    assert.equal(target.vy,hit?640:0);
    assert.equal(m.stats[0].geysers,Number(hit));
  }
  const jump=ready([neri,0],1140);
  step(jump,1,special,{jump:true});
  step(jump,72);
  assert.ok(jump.f[1].y>150);
  assert.equal(jump.f[1].hp,77);
  const dash=ready([neri,0],600);
  step(dash,1,special);
  step(dash,68);
  step(dash,1,{},{dash:true});
  step(dash,3);
  assert.equal(dash.f[1].hp,100);
  assert.equal(dash.stats[0].geysers,0);
});

test('Блок, парирование и сбитый замах Нэри не засчитываются как попадания',()=>{
  for (const delay of [0,55]) {
    const m=ready([neri,0],600);
    step(m,1,special);
    step(m,delay);
    step(m,72-delay,{},block);
    assert.equal(m.stats[0].geysers,0);
    assert.equal(m.sounds.at(-1),delay?'parry':'block');
    assert.equal(m.f[1].hp,100);
    assert.equal(m.f[1].vy,0);
  }
  const m=ready([neri,0],150);
  step(m,1,special,light);
  step(m,14);
  assert.equal(m.f[0].geyserX,null);
  step(m,110);
  assert.ok(!m.sounds.includes('geyserBurst'));
  assert.equal(m.stats[0].specials,0);
  assert.equal(m.stats[0].geysers,0);
  assert.ok(m.f[0].energy<10);
});

test('Повторный Гейзер при удержании кнопки после восстановления фиксирует новую цель',()=>{
  const m=duel([neri,0],600,'training');
  const x=m.f[1].x;
  step(m,131,special);
  assert.equal(m.stats[0].geysers,1);
  assert.ok(m.f[0].geyserX>x);
  step(m,72);
  assert.equal(m.stats[0].geysers,2);
  assert.equal(m.sounds.filter(s=>s==='geyserBurst').length,2);
});

test('Ответ без перехвата срабатывает на 60-м шаге, дальность 220, урон 12',()=>{
  for (const distance of [220,221]) {
    const m=ready([bast,0],distance);
    step(m,1,special);
    assert.equal(m.sounds.at(-1),'aegisWind');
    step(m,59);
    assert.equal(m.f[1].hp,100);
    step(m);
    assert.equal(m.f[1].hp,distance===220?88:100);
    assert.equal(m.stats[0].catches,0);
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.sounds.includes('aegisWave'));
    assert.ok(m.effects.some(e=>e.type==='aegis'));
    assert.ok(m.f[0].energy<2);
  }
});

test('Щит открыт с начала стойки до 48-го шага. Поздний удар прерывает ответ',()=>{
  for (const delay of [2,3]) {
    const m=ready([bast,0],170);
    step(m,1,special);
    step(m,delay-1);
    step(m,1,{},heavy);
    step(m,45);
    const caught=delay===2;
    assert.equal(m.f[0].caught,caught);
    assert.equal(m.stats[0].catches,Number(caught));
    assert.equal(m.sounds.includes('aegisCatch'),caught);
    assert.equal(m.effects.some(e=>e.type==='catch'),caught);
    step(m,30);
    assert.equal(m.f[0].hp,caught?100:80);
    assert.equal(m.f[1].hp,caught?72:100);
    assert.equal(m.sounds.includes('sunburst'),caught);
    assert.equal(m.effects.some(e=>e.type==='sunburst'),caught);
    assert.equal(m.stats[0].specials,Number(caught));
    step(m,100);
    assert.equal(m.f[0].caught,false);
  }
});

test('Щит перехватывает притяжение Нокса. Усиленная волна достаёт на 290',()=>{
  for (const distance of [290,291]) {
    const m=ready([bast,id('nox')],distance);
    const x=m.f[0].x;
    step(m,1,special,special);
    step(m,66);
    assert.equal(m.stats[0].catches,1);
    assert.equal(m.f[0].x,x);
    assert.equal(m.f[1].hp,100);
    step(m);
    assert.equal(m.f[1].hp,distance===290?72:100);
  }
});

test('Изнанка обходит щит. Из залпа Тая щит поглощает ровно один снаряд',()=>{
  for (const enemy of ['vespa','tai']) {
    const m=ready([bast,id(enemy)],150);
    step(m,1,special,special);
    step(m,150);
    assert.equal(m.stats[0].catches,enemy==='tai'?1:0);
    assert.equal(m.f[0].hp,enemy==='tai'?84:77);
    assert.equal(m.stats[0].specials,0);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.f[0].caught,false);
  }
});

test('После быстрого удара можно парировать усиленный ответ. Перехват не считается парированием',()=>{
  const m=ready([bast,0],170);
  step(m,1,special,light);
  step(m,67,{},block);
  assert.equal(m.f[0].hp,100);
  assert.equal(m.f[1].hp,100);
  assert.equal(m.stats[0].catches,1);
  assert.equal(m.stats[0].parries,0);
  assert.equal(m.stats[1].parries,1);
  assert.equal(m.f[0].action,'hurt');
});

test('Встречные спецприёмы Нэри и Баста не дают преимущества номеру игрока',()=>{
  for (const hero of [neri,bast]) for (const distance of [100,220,255,600,1140]) {
    const m=ready([hero,hero],distance);
    step(m,1,special,special);
    step(m,125);
    const [a,b]=m.f;
    assert.equal(a.hp,100);
    assert.equal(b.hp,100);
    assert.equal(a.energy,b.energy);
    assert.ok(Math.abs(a.x+b.x-1280)<1e-8);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.equal(m.sounds.includes('clash'),hero===neri || distance<255);
  }
});

test('На обоих краях поля приёмы работают против всего состава с любой стороны',()=>{
  for (const hero of [neri,bast]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=ready(side?[enemy,hero]:[hero,enemy],170);
    const p=m.f[side],o=m.f[1-side];
    const reply=hero===bast ? light:{};
    o.x=side?70:1210;
    p.x=o.x-p.dir*170;
    step(m,1,...(side?[reply,special]:[special,reply]));
    step(m,80);
    assert.equal(p.hp,100);
    assert.equal(o.hp,hero===neri ? 77:72);
    assert.equal(m.stats[side][hero===neri?'geysers':'catches'],1);
  }
});

test('Девятый урок даёт прицелиться Нэри и перехватить быстрый удар Бастом',()=>{
  for (const hero of [neri,bast]) {
    const m=ready([hero,0],365,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,130);
    step(m,1,special);
    step(m,60);
    assert.equal(m.goal,'power');
    step(m,15);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0][hero===neri?'geysers':'catches'],1);
    assert.equal(m.f[1].hp,hero===neri?77:72);
  }
});

test('ИИ реагирует на метку, использует Гейзер издали и умеет перехватывать на уровне «Новичок»',()=>{
  const think=(m,r)=>m.ai(m.f[1],m.f[0],1/120,()=>r);
  const attack=ready([0,neri],600);
  assert.equal(think(attack,.6).special,true);
  const run=ready([neri,0],600);
  step(run,1,special);
  assert.equal(think(run,.3).right,true);
  step(run,60);
  run.f[1].think=0;
  assert.equal(think(run,.3).block,true);
  const novice=ready([0,bast],170);
  novice.level=0;
  step(novice,1,heavy);
  const shield=think(novice,.2);
  assert.equal(shield.special,true);
  step(novice,1,{},shield);
  step(novice,55);
  assert.equal(novice.stats[1].catches,1);
  const bait=ready([bast,0],170);
  bait.level=0;
  bait.f[1].energy=0;
  step(bait,1,special);
  const strike=think(bait,.3);
  assert.equal(strike.light,true);
  step(bait,1,{},strike);
  step(bait,14);
  assert.equal(bait.stats[0].catches,1);
});

test('Оррен не возвращается на метку до выброса воды в обеих ориентациях',()=>{
  for (const swap of [false,true]) {
    const m=ready([neri,id('orren')],250);
    const [o,p]=m.f;
    if (swap) [o.x,p.x]=[p.x,o.x];
    m.level=2;
    step(m,1,special);
    for (let i=1;i<=72;i++) {
      const intent=m.ai(p,o,1/120,()=>.6);
      step(m,1,{},intent);
      if (i>=49) assert.ok(Math.abs(p.x-o.geyserX)>94,'шаг '+i);
    }
    assert.equal(p.hp,100);
    assert.equal(m.stats[0].geysers,0);
    p.think=0;
    assert.ok(m.ai(p,o,1/120,()=>.6)[swap?'right':'left']);
  }
});

test('Баст бережёт щит при установке маяка и перехватывает третий гудок',()=>{
  const m=ready([id('saira'),bast],260);
  const [o,p]=m.f;
  const think=()=>{
    p.think=0;
    return m.ai(p,o,1/120,()=>.1);
  };
  step(m,1,special);
  assert.ok(!think().special);
  step(m,42);
  assert.ok(o.beacon);
  assert.ok(!think().special);
  step(m,36);
  const shield=think();
  assert.equal(shield.special,true);
  step(m,1,{},shield);
  step(m,35);
  assert.equal(m.stats[1].catches,1);
  assert.equal(p.hp,100);
});

test('Баст не тратит щит на обход блока, подготовку броска и удар вне досягаемости',()=>{
  for (const [name,distance,input] of [['vespa',150,special],['lumi',200,special],
    ['tai',200,special],['saira',200,special],['reina',280,light]]) {
    const m=ready([id(name),bast],distance);
    step(m,1,input);
    const [o,p]=m.f;
    assert.ok(!m.ai(p,o,1/120,()=>0).special,name);
  }
});

test('Баст перехватывает снаряды Тая и Люми после выпуска',()=>{
  for (const name of ['tai','lumi']) {
    const m=ready([id(name),bast],260);
    step(m,1,special);
    step(m,42);
    const [o,p]=m.f;
    const shield=m.ai(p,o,1/120,()=>.1);
    assert.equal(shield.special,true);
    step(m,1,{},shield);
    step(m,20);
    assert.equal(m.stats[1].catches,1);
    assert.equal(p.hp,100);
  }
});

test('В испытании статистика струй и перехватов очищается при переигровке',()=>{
  for (const hero of [neri,bast]) {
    const m=duel([hero,0],170,'storm');
    m.ai=()=>hero===bast && !m.f[0].caught ? light:{};
    step(m,1,special);
    step(m,80);
    assert.equal(m.stats[0][hero===neri?'geysers':'catches'],1);
    m.reset();
    assert.equal(m.stats[0].geysers,0);
    assert.equal(m.stats[0].catches,0);
    assert.equal(m.f[0].geyserX,null);
    assert.equal(m.f[0].caught,false);
  }
});
