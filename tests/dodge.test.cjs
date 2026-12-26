'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const dash={dash:true},special={special:true};

function unmask(at) {
  const m=duel([id('astra'),id('echo')],400,'storm');
  const [player,enemy]=m.f;
  player.energy=0;
  m.ai=()=>enemy.energy>=60?special:{};
  for (let i=0;i<=84;i++) step(m,1,i===at?dash:{});
  return m;
}

test('Выпад двойника на +84. Рывок на +67…+84 даёт награду, на +66 уже рано',()=>{
  for (const at of [66,67,75,84,85]) {
    const m=unmask(at);
    const success=at>=67 && at<=84;
    assert.equal(m.f[0].hp,success?100:77);
    assert.equal(m.stats[0].dodges,Number(success));
    assert.equal(m.stats[1].phantoms,Number(!success));
    if (!success) continue;
    assert.ok(Math.abs(m.f[0].energy-16.7)<1e-8);
    assert.equal(m.f[0].label,'ТОЧНЫЙ РЫВОК');
    assert.deepEqual(m.sounds.slice(-2),['phantomStrike','dodge']);
    assert.equal(m.effects.filter(e=>e.type==='dodge').length,1);
    m.reset();
    assert.equal(m.stats[0].dodges,0);
  }
});

test('Пикирование награждает только за пересечение с ударом, а не за выход из круга',()=>{
  for (const at of [65,77]) {
    const m=duel([id('astra'),0],600);
    m.f[0].energy=60;
    step(m,1,special);
    step(m,at-1);
    step(m,1,{},dash);
    step(m,78-at);
    assert.ok(m.f[1].invincible>0);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[1].dodges,Number(at===77));
    assert.equal(m.stats[0].dives,0);
  }
});

test('Три снаряда Тая за один рывок дают ровно 15 энергии, следующий рывок снова приносит награду',()=>{
  const m=duel([id('tai'),0],300);
  const [p,o]=m.f;
  o.energy=0;
  for (let round=1;round<=2;round++) {
    p.energy=60;
    p.x=490;o.x=790;
    const before=o.energy;
    step(m,1,special);
    step(m,59);
    assert.equal(m.bolts.length,3);
    step(m,1,{},dash);
    step(m,15);
    assert.equal(m.bolts.length,0);
    assert.equal(o.hp,100);
    assert.equal(m.stats[1].dodges,round);
    assert.equal(m.sounds.filter(s=>s==='dodge').length,round);
    assert.ok(Math.abs(o.energy-before-76*.02-15)<1e-8);
    step(m,110);
  }
});

test('На полном заряде рывок засчитывается без переполнения, даже против волны и серпа',()=>{
  for (const [hero,at,contact] of [['golem',133,135],['lumi',105,106]]) {
    const m=duel([id(hero),0],600);
    m.f[0].energy=60;
    m.f[1].energy=95;
    step(m,1,special);
    step(m,at-1);
    step(m,1,{},dash);
    step(m,contact-at);
    assert.equal(m.f[1].energy,100);
    assert.equal(m.stats[1].dodges,1);
    assert.equal(m.stats[0].hits,0);
  }
});

test('Неуязвимость без рывка и нулевое здоровье не дают награду',()=>{
  for (const hp of [100,0]) {
    const m=duel([0,0]);
    const [p,o]=m.f;
    if (!hp) step(m,1,{},dash);
    o.hp=hp;
    o.energy=12;
    o.invincible=.1;
    m.hit(p,o,{damage:10,push:10});
    assert.equal(o.energy,12);
    assert.equal(o.hp,hp);
    assert.equal(m.stats[1].dodges,0);
    assert.ok(!m.sounds.includes('dodge'));
  }
});

test('Пустой рывок и отменённое притяжение Нокса не считаются пересечением',()=>{
  for (const input of [{},special]) {
    const m=duel([id('nox'),0],600);
    m.f[0].energy=60;
    step(m,1,input);
    step(m,40);
    step(m,1,{},dash);
    step(m,10);
    assert.equal(m.stats[1].dodges,0);
    assert.equal(m.f[1].hp,100);
  }
});
