'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const rin=id('rin'),gran=id('golem'),bast=id('bast');
const special={special:true},block={block:true},light={light:true};
function launch(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f.forEach(p=>p.energy=60);
  step(m,1,special,reply);
  return m;
}

test('Рин сближается в ходе замаха и тратит один заряд на два взмаха',()=>{
  const m=launch(rin,510);
  const [p,o]=m.f,x=p.x;
  assert.equal(m.sounds.at(-1),'fanWind');
  step(m,12);
  assert.equal(p.x,x);
  step(m,12);
  assert.equal(p.x,x+150);
  step(m,11);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(p.x,x+300);
  assert.equal(o.hp,90);
  assert.equal(p.fanPhase,1);
  assert.equal(m.stats[0].fans,1);
  assert.deepEqual(m.sounds.slice(-2),['fanOpen','hit']);
  step(m,45); // 7 шагов паузы при попадании и 38 шагов движения.
  assert.equal(o.hp,90);
  step(m);
  assert.equal(p.fanPhase,2);
  assert.equal(o.hp,74);
  assert.equal(m.stats[0].fans,2);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].best,2);
  assert.deepEqual(m.sounds.slice(-2),['fanFinish','crash']);
  assert.ok(p.energy<2);
  step(m,60);
  assert.equal(p.action,'idle');
  assert.equal(p.fanPhase,0);
  assert.equal(m.stats[0].fans,2);
});

test('Второй взмах достаёт дальше первого. Промах не возвращает заряд',()=>{
  for (const d of [511,544,545]) {
    const m=launch(rin,d);
    step(m,74);
    assert.equal(m.stats[0].fans,0);
    step(m);
    assert.equal(m.f[1].hp,d<=544?84:100);
    assert.equal(m.stats[0].fans,d<=544?1:0);
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.f[0].energy<2);
  }
});

test('Долгий блок держит оба взмаха, парирование первого сразу завершает атаку',()=>{
  for (const delay of [0,28]) {
    const m=launch(rin,400);
    step(m,delay);
    step(m,90-delay,{},block);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].fans,0);
    assert.equal(m.stats[1].parries,delay?1:0);
    assert.equal(m.sounds.filter(s=>s==='block').length,delay?0:2);
    assert.equal(m.sounds.includes('fanFinish'),!delay);
    assert.equal(m.f[0].action==='hurt',!!delay);
  }
});

test('Пропустив первый взмах, можно парировать второй или сорвать его быстрым ударом',()=>{
  for (const answer of [light,block]) {
    const m=launch(rin,400);
    step(m,36);
    assert.ok(m.f[1].stun>0);
    step(m,46,{},answer);
    assert.equal(m.f[1].hp,90);
    assert.equal(m.stats[0].fans,1);
    assert.equal(m.f[0].action,'hurt');
    assert.equal(m.f[0].hp,answer===light?92:100);
    assert.equal(m.stats[1].parries,answer===block?1:0);
    assert.equal(m.sounds.includes('fanFinish'),answer===block);
    step(m,100);
    assert.equal(m.f[1].hp,90);
  }
});

test('Вал движется по земле по шесть единиц за шаг и останавливается на паузе',()=>{
  const m=launch(gran,600);
  const [p,o]=m.f;
  assert.equal(m.sounds.at(-1),'ridgeWind');
  step(m,53);
  assert.equal(p.ridge,null);
  step(m);
  const r=p.ridge;
  assert.equal(r.start,p.x+50);
  assert.equal(r.end,p.x+850);
  assert.equal(m.sounds.at(-1),'ridgeLaunch');
  step(m,40);
  assert.equal(r.x,r.start+240);
  m.freeze=.1;
  step(m,9);
  assert.equal(r.x,r.start+240);
  while (m.freeze>0) step(m);
  step(m,43);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(o.hp,76);
  assert.equal(o.vy,330);
  assert.equal(m.stats[0].ridges,1);
  assert.equal(m.stats[0].specials,1);
  assert.equal(p.ridge,null);
  assert.equal(m.sounds.at(-1),'ridgeBreak');
  step(m,90);
  assert.equal(m.stats[0].ridges,1);
});

test('Граница вала, прыжок, парирование и рывок',()=>{
  for (const d of [896,897]) {
    const m=launch(gran,d);
    step(m,188);
    assert.equal(m.f[1].hp,d===896?76:100);
    assert.equal(m.f[0].ridge,null);
  }
  for (const [when,answer] of [[90,{jump:true}],[125,block],[133,{dash:true}]]) {
    const m=launch(gran,600);
    step(m,when-1);
    step(m,1,{},answer);
    step(m,200-when,{},answer===block?block:{});
    assert.equal(m.stats[1].parries,answer===block?1:0);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].ridges,0);
    assert.equal(m.f[0].ridge,null);
    assert.equal(m.f[0].action,'idle');
  }
});

test('Блок пропускает до 5 урона, не даёт добить и не приносит очко за попадание',()=>{
  for (const hp of [100,5,1]) {
    const m=launch(gran,600);
    m.f[1].hp=hp;
    step(m,145,{},block);
    assert.equal(m.f[1].hp,Math.max(1,hp-5));
    assert.equal(m.f[1].action,'block');
    assert.equal(m.stats[0].ridges,0);
    assert.equal(m.stats[0].hits,0);
    assert.equal(m.sounds.filter(s=>s==='block').length,1);
    assert.equal(m.outro,0);
  }
});

test('Сбитый замах отменяет приём. Уже запущенный вал переживает удар по Грану',()=>{
  for (const hero of [rin,gran]) {
    const m=launch(hero,170,light);
    step(m,150);
    assert.equal(m.stats[0].specials,0);
    assert.equal(m.f[1].hp,100);
    assert.ok(!m.sounds.some(s=>s==='fanOpen'||s==='ridgeLaunch'));
    assert.ok(m.f[0].energy<11);
  }
  const m=launch(gran,235);
  step(m,54);
  step(m,1,{},light);
  step(m,15);
  assert.equal(m.f[0].action,'hurt');
  assert.ok(m.f[0].ridge);
  step(m,40);
  assert.equal(m.stats[0].ridges,1);
  assert.equal(m.f[1].hp,76);
});

test('Нельзя запустить второй вал поверх первого. Конец раунда убирает шипы',()=>{
  const m=launch(gran,900);
  step(m,120);
  const p=m.f[0],r=p.ridge;
  assert.ok(r);
  p.energy=90;
  step(m,1,special);
  assert.ok(p.energy>=90);
  assert.equal(p.ridge,r);
  assert.equal(p.action,'idle');
  m.time=1/120;
  step(m);
  assert.equal(p.ridge,null);
  m.reset();
  assert.equal(m.f[0].ridge,null);
});

test('При замахе в прыжке Гран успевает опуститься до удара кулаком о пол',()=>{
  const m=duel([gran,0],600);
  const p=m.f[0];
  p.energy=60;
  step(m,1,{jump:true});
  step(m,51);
  assert.ok(p.y>200);
  step(m,1,special);
  step(m,53);
  assert.ok(p.y<12);
  step(m);
  assert.equal(p.y,0);
  assert.ok(p.ridge);
});

test('Зеркальные взмахи симметричны, встречные валы дают двойной нокаут',()=>{
  for (const d of [100,600,855,1140]) {
    const m=launch(rin,d,special,rin);
    step(m,135);
    const [a,b]=m.f;
    assert.equal(a.hp,100);
    assert.equal(b.hp,100);
    assert.ok(Math.abs(a.x+b.x-1280)<1e-8);
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const m=launch(gran,600,special,gran);
  m.f.forEach(p=>p.hp=24);
  step(m,138);
  assert.equal(m.winner,-1);
  assert.ok(m.f.every(p=>p.hp===0 && !p.ridge && !p.chain));
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.equal(m.stats[0].ridges,1);
});

test('Веер и вал работают с обеих сторон у стен против всех бойцов',()=>{
  for (const hero of [rin,gran]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*400;
    p.energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,170);
    assert.equal(o.hp,hero===rin?74:76);
    assert.equal(m.stats[side][hero===rin?'fans':'ridges'],hero===rin?2:1);
  }
});

test('Девятый урок начинает на рабочей дистанции и дожидается попадания',()=>{
  for (const hero of [rin,gran]) {
    const m=duel([hero,0],150,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,190);
    assert.ok(Math.abs(m.f[1].x-m.f[0].x-(hero===rin?400:560))<4);
    step(m,1,special);
    step(m,hero===rin?35:100);
    assert.equal(m.goal,'power');
    step(m,60);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0][hero===rin?'fans':'ridges'],hero===rin?2:1);
  }
});

test('В испытаниях счётчики попаданий очищаются при переигровке раунда',()=>{
  for (const hero of [rin,gran]) {
    const m=duel([hero,0],400,'storm');
    m.ai=()=>({});
    step(m,1,special);
    step(m,150);
    assert.equal(m.stats[0][hero===rin?'fans':'ridges'],hero===rin?2:1);
    m.reset();
    assert.equal(m.stats[0].fans,0);
    assert.equal(m.stats[0].ridges,0);
  }
});

test('ИИ выбирает рабочую дистанцию, выдерживает паузу между решениями и реагирует на фазы',()=>{
  const think=m=>m.ai(m.f[1],m.f[0],1/120,()=>.6);
  for (const [hero,d] of [[rin,400],[gran,600]]) {
    const m=duel([0,hero],d);
    m.f[1].energy=60;
    assert.equal(think(m).special,true);
    m.f[1].x=m.f[0].x+900;
    assert.equal(think(m).special,true);
    m.f[1].think=0;
    assert.ok(!think(m).special);
  }
  const fans=launch(rin,400);
  fans.level=2;
  step(fans,15);
  assert.equal(think(fans).block,true);
  step(fans,29);
  fans.f[1].think=0;
  assert.equal(think(fans).light,true);
  const wall=launch(gran,600);
  wall.level=2;
  step(wall,54);
  assert.ok(!think(wall).jump);
  step(wall,38);
  wall.f[1].think=0;
  assert.equal(think(wall).jump,true);
  step(wall,36);
  wall.f[1].think=0;
  assert.equal(think(wall).block,true);
});

test('Баст перехватывает вал при подходе, а не удар Грана по земле',()=>{
  const m=launch(gran,275,{},bast);
  const [o,p]=m.f;
  const think=()=>m.ai(p,o,1/120,()=>.1);
  assert.ok(!think().special);
  step(m,54);
  p.think=0;
  const shield=think();
  assert.equal(shield.special,true);
  step(m,1,{},shield);
  step(m,34);
  assert.equal(m.stats[1].catches,1);
  assert.equal(m.stats[0].ridges,0);
  assert.equal(p.hp,100);
});

test('Снять маску — только точный блок восстанавливает полную энергию обеим сторонам',()=>{
  for(const side of [0,1]) for(const parryCharge of [true,false]) {
    const m=duel([rin,gran],170);
    m.trial={parryCharge};
    const defender=m.f[side],attacker=m.f[1-side];
    defender.energy=0;
    m.set(defender,'block');
    defender.time=.4;
    m.hit(attacker,defender,{damage:8,push:100});
    assert.equal(defender.energy,6);
    defender.time=.1;
    m.hit(attacker,defender,{damage:8,push:100});
    assert.equal(defender.energy,parryCharge?100:28);
    assert.equal(m.stats[side].parries,1);
  }
});
