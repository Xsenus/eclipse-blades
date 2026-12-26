const {test} = require('node:test');
const assert = require('node:assert/strict');
const {duel,step,lessons} = require('./sim.cjs');
for (const [offset,label] of [[-50,'ОТПУСТИ БЛОК'],[1,'РАНО'],[7,'РАНО'],[8,'ВОВРЕМЯ'],[33,'ВОВРЕМЯ'],[34,'ПОЗДНО']]) {
  test('Урок парирования, задержка '+offset,()=>{
    const m=duel([0,3],150,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='parry');
    let warning=Infinity;
    for (let i=0;i<208;i++) {
      step(m,1,{block:offset<0 || i-warning>=offset});
      if (m.sounds.at(-1)==='warning' && !isFinite(warning)) warning=i;
      if (i===warning+8) assert.equal(m.sounds.at(-1),'guardCue');
    }
    assert.equal(m.f[0].label,label);
    assert.equal(m.goal,label==='ВОВРЕМЯ'?'power':'parry');
  });
}
test('Испытание, три точных отражения из пяти',()=>{
  const m=duel([0,3],150,'training');
  m.startDrill('parry');
  for(let t=0;t<3000 && m.tries<5;t++){
    const ai=m.f[1];
    step(m,1,{block:m.tries<3 && ai.action==='heavy' && ai.time>=.19 && ai.time<.4});
  }
  assert.equal(m.tries,5);
  assert.equal(m.successes,3);
  assert.equal(m.stats[0].parries,3);
  m.startDrill(null);
  assert.equal(m.tries,0);
  assert(!m.goal);
});
