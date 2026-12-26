const {test}=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes}=require('./sim.cjs');

function start(trainer=3) {
  const m=duel([0,trainer],150,'training');
  m.startDrill('series');
  for (let i=0;i<240 && m.seriesStage==='wait';i++) step(m);
  assert.equal(m.seriesStage,'first');
  assert.equal(m.f[1].action,'light');
  return m; // Tick 1 of the first light attack.
}

test('Быстрая серия оставляет окно для защиты в PvP без тренировочных подсказок',()=>{
  for (const block of [false,true]) {
    const m=duel([0,0],150);
    step(m,52,{light:true});
    step(m,15,{light:true},{block});
    assert.equal(m.f[1].hp,block ? 92:83);
    assert.equal(m.stats[0].best,block ? 1:2);
    assert.equal(m.stats[1].parries,Number(block));
    assert.equal(m.f[block?1:0].label,block?'ПАРИРОВАНИЕ':'2 × СЕРИЯ');
    assert.ok(!m.seriesStage && !m.sounds.includes('guardCue'));
  }
});

test('Звук и подсказка защиты начинаются при снятии оглушения после первого удара',()=>{
  const m=start();
  const [player,trainer]=m.f;
  step(m,13);
  assert.equal(player.hp,100);
  step(m);
  assert.equal(player.hp,92);
  assert.equal(m.seriesStage,'stun');
  step(m,35);
  assert.ok(player.stun>0);
  assert.equal(m.seriesStage,'stun');
  assert.ok(!m.sounds.includes('guardCue'));
  step(m);
  assert.equal(player.stun,0);
  assert.equal(m.seriesStage,'ready');
  assert.equal(m.sounds.at(-1),'guardCue');
  step(m,10);
  assert.equal(m.seriesStage,'ready');
  assert.equal(m.tries,0);
  step(m);
  assert.equal(m.seriesStage,'result');
  assert.equal(trainer.label,'2 × СЕРИЯ');
  assert.equal(player.hp,83);
  assert.equal(m.tries,1);
  assert.equal(m.successes,0);
  assert.equal(m.sounds.filter(s=>s==='guardCue').length,1);
});

test('Блок можно удержать заранее, отпущенная до конца оглушения кнопка не спасает',()=>{
  const m=start();
  step(m,48);
  step(m,1,{block:true});
  assert.equal(m.f[0].action,'hurt');
  step(m,12);
  assert.equal(m.successes,0);
  assert.equal(m.f[0].hp,83);
  for (const tick of [16,50,...Array.from({length:13},(_,i)=>51+i)]) {
    const m=start();
    step(m,tick-2);
    step(m,67-tick,{block:true});
    const success=tick<=62;
    assert.equal(m.f[0].hp,success ? 92:83,String(tick));
    assert.equal(m.tries,1);
    assert.equal(m.successes,Number(success));
    assert.equal(m.stats[0].parries,m.successes);
  }
});

test('Парирование первого удара и уход с дистанции не дают ложного успеха',()=>{
  for (const input of [{block:true},{left:true}]) {
    const m=start();
    if (input.left) m.f[0].x-=200;
    step(m,14,input);
    assert.equal(m.tries,1);
    assert.equal(m.successes,0);
    assert.equal(m.feedback,'Пропусти первый удар');
    assert.equal(m.stats[0].parries,Number(!!input.block));
  }
});

test('Все тренеры повторяют ровно два удара, упражнение продолжается после пятой попытки',()=>{
  for (const id of heroes.keys()) {
    const m=start(id);
    for (let i=0;i<3000 && m.tries<6;i++) {
      step(m,1,{block:m.seriesStage==='ready'});
    }
    assert.equal(m.tries,6);
    assert.equal(m.successes,6);
    assert.equal(m.stats[0].parries,6);
    assert.equal(m.stats[1].hits,6);
    assert.equal(m.sounds.filter(s=>s==='swing').length,12);
    m.startDrill('parry');
    assert.equal(m.tries,0);
    assert.equal(m.successes,0);
    assert.equal(m.feedback,'');
    assert.ok(!m.seriesStage);
    m.startDrill(null);
    step(m,400);
    assert.equal(m.f[1].action,'idle');
    assert.equal(m.f[0].hp,100);
  }
});
