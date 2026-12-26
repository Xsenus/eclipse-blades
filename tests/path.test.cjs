const {test}=require('node:test');
const assert=require('node:assert/strict');
const {duel,step}=require('./sim.cjs');

test('Путь бури — ничья повторяет испытание с чистой статистикой и заряженным приёмом',()=>{
  const m=duel([7,4],600,'storm');
  assert.equal(m.time,45);
  assert.equal(m.targetWins,1);
  m.ai=()=>({});
  step(m,1,{special:true});
  step(m,61);
  assert.equal(m.stats[0].specials,1);
  m.time=0;
  step(m);
  assert.equal(m.winner,-1);
  step(m,241);
  assert.equal(m.done,false);
  assert.equal(m.time,45);
  assert.equal(m.stats[0].specials,0);
  for(const p of m.f) assert.equal(p.energy,60);
  m.intro=0;
  m.f[1].hp=95;
  m.time=1/120;
  step(m,242);
  assert.equal(m.winner,0);
  assert.equal(m.done,true);
});
