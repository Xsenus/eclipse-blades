'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes}=require('./sim.cjs');

const special={special:true};
function chargedDuel(distance,ids=[0,0],swap=false) {
  const m=duel(ids,distance);
  const [a,b]=m.f;
  if (swap) [a.x,b.x]=[b.x,a.x];
  a.energy=b.energy=60;
  return m;
}
function both(m) {
  step(m,1,special,special);
  step(m,42);
}
function state(m) {
  return m.f.map(p=>[p.x,p.vx,p.hp,p.energy,p.action,p.stun,m.stats[p.side].specials]);
}

test('Встречные Молнии расходуют энергию и отталкивают обоих без урона',()=>{
  for (const d of [254,255,600,789,790,800,1140]) for (const swap of [false,true]) {
    const m=chargedDuel(d,[0,0],swap);
    both(m);
    const [a,b]=m.f;
    assert.deepEqual([a.hp,b.hp],[100,100],String(d));
    assert.equal(a.energy,b.energy);
    assert.ok(Math.abs(a.energy-43*2.4/120)<1e-9);
    assert.equal(a.vx,-b.vx);
    assert.ok(a.vx*(a.x-b.x)>0);
    assert.equal(a.x+b.x,1280);
    assert.equal(Math.sign(a.x-b.x),swap?1:-1);
    assert.equal(Math.abs(a.x-b.x),Math.max(112,d-980));
    assert.equal(a.stun,b.stun);
    assert.ok(a.stun>0);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    step(m,60);
    assert.deepEqual([a.hp,b.hp],[100,100]);
    assert.deepEqual([a.action,b.action],['idle','idle']);
  }
});

test('Одна Молния попадает на 789, на 790 промахивается, на 600 её можно парировать',()=>{
  for (const d of [789,790]) for (const swap of [false,true]) {
    const m=chargedDuel(d,[0,0],swap);
    step(m,1,special);
    step(m,42);
    assert.deepEqual(m.f.map(p=>p.hp),[100,d===789?76:100]);
    assert.equal(Math.abs(m.f[1].x-m.f[0].x),d-490);
  }
  const m=chargedDuel(600);
  step(m,1,special);
  step(m,30);
  step(m,12,{},{block:true});
  assert.equal(m.stats[1].parries,1);
  assert.equal(m.f[0].action,'hurt');
  assert.equal(m.f[1].hp,100);
});

test('Поздний выпад прерывается, обычные клинки сталкиваются',()=>{
  const m=chargedDuel(600);
  step(m,1,special);
  step(m,1,{},special);
  step(m,60);
  assert.deepEqual(m.f.map(p=>p.hp),[100,76]);
  const blades=chargedDuel(150);
  step(blades,1,{light:true},{light:true});
  step(blades,14);
  assert.ok(blades.sounds.includes('clash'));
  assert.ok(blades.f.every(p=>p.hp===100 && p.stun>0));
});

test('Перестановка номеров игроков сохраняет исход для всех пар спецприёмов',()=>{
  for (const i of heroes.keys()) for (const j of heroes.keys()) for (const d of [255,450,600,800]) {
    const m=chargedDuel(d,[i,j]);
    const n=chargedDuel(d,[j,i],true);
    both(m);
    both(n);
    assert.deepEqual(state(m),state(n).reverse(),[i,j,d].join('/'));
    step(m,120);
    step(n,120);
    assert.deepEqual(state(m),state(n).reverse(),[i,j,d,'after'].join('/'));
  }
});

test('Волна Оррена проверяет позицию до синхронного выпада Рэйны',()=>{
  const m=chargedDuel(600,[0,4]);
  both(m);
  assert.deepEqual(m.f.map(p=>p.hp),[100,76]);
  assert.ok(m.effects.some(e=>e.type==='quake'));
  assert.ok(!m.sounds.includes('clash'));
});

test('Дальние приёмы срабатывают независимо, залпы могут дать двойной нокаут',()=>{
  const heal=chargedDuel(600,[3,3]);
  for (const p of heal.f) p.hp=50;
  both(heal);
  assert.deepEqual(heal.f.map(p=>p.hp),[66,66]);
  const volley=chargedDuel(600,[1,1]);
  for (const p of volley.f) p.hp=8;
  both(volley);
  assert.equal(volley.bolts.length,6);
  step(volley,90);
  assert.deepEqual(volley.f.map(p=>p.hp),[0,0]);
  assert.equal(volley.winner,-1);
  assert.ok(volley.wins.every(n=>n===0));
});
