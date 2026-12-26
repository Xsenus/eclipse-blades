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

function parryTraining(drill=true) {
  const m=duel([1,3],150,'training');
  if (drill) m.startDrill('parry');
  else m.lesson=lessons.findIndex(l=>l.goal==='parry');
  return m;
}

for (const drill of [false,true]) {
  const mode=drill?'Испытание':'Урок';
  for (const offset of [8,32]) {
    test(mode+' · короткое нажатие в золотом окне на шаге +'+offset,()=>{
      const m=parryTraining(drill);
      step(m,175);
      assert.equal(m.sounds.at(-1),'warning');
      step(m,offset-1);
      step(m,1,{block:true});
      step(m,33-offset);
      assert.equal(m.f[0].label,'УДЕРЖИВАЙ БЛОК');
      assert.equal(m.f[0].hp,79);
      assert.equal(m.goal,'parry');
      assert.equal(m.stats[0].parries,0);
      if (drill) {
        assert.equal(m.tries,1);
        assert.equal(m.feedback,'УДЕРЖИВАЙ БЛОК');
      }
      // The previous tap must not affect an unanswered second attack.
      for (let i=0;i<500 && m.stats[1].hits<2;i++) step(m);
      assert.equal(m.f[0].label,'ПОЗДНО');
      if (drill) assert.equal(m.tries,2);
    });
  }
}

for (const [name,at,input] of [
  ['Прыжок',176,{jump:true}],
  ['Рывок в момент контакта',203,{dash:true}],
  ['Выход из зоны досягаемости',164,{left:true}],
  ['Прерывание замаха',176,{light:true}]
]) {
  test(name+' считается одной неудачной попыткой',()=>{
    const m=parryTraining();
    m.f[1].x=m.f[0].x+183;
    step(m,at-1);
    step(m,209-at,input);
    assert.equal(m.f[0].hp,100);
    assert.equal(m.tries,1);
    assert.equal(m.successes,0);
    assert.equal(m.feedback,input.light?'ДАЙ НАНЕСТИ УДАР':'НУЖЕН БЛОК');
    step(m,70);
    assert.equal(m.tries,1);
  });
}

test('Пять уклонений завершают испытание, повтор начинается с чистого счёта',()=>{
  const m=parryTraining();
  for (let i=0;i<3000 && m.tries<5;i++) {
    const ai=m.f[1];
    step(m,1,{jump:ai.action==='heavy' && ai.time>=.1 && ai.time<.15});
  }
  assert.equal(m.tries,5);
  assert.equal(m.successes,0);
  assert.equal(m.stats[1].hits,0);
  assert.equal(m.sounds.filter(s=>s==='heavy').length,5);
  step(m,300);
  assert.equal(m.tries,5);
  m.startDrill('parry');
  step(m,182);
  step(m,26,{block:true});
  assert.equal(m.tries,1);
  assert.equal(m.successes,1);
  assert.equal(m.feedback,'ВОВРЕМЯ');
});

test('Урок остаётся активным после уклонения и засчитывает следующее парирование',()=>{
  const m=parryTraining(false);
  step(m,175);
  step(m,1,{jump:true});
  step(m,32);
  assert.equal(m.goal,'parry');
  assert.equal(m.f[0].label,'НУЖЕН БЛОК');
  for (let i=0;i<500 && m.goal==='parry';i++) {
    const ai=m.f[1];
    step(m,1,{block:ai.action==='heavy' && ai.time>=.19 && ai.time<.4});
  }
  assert.equal(m.goal,'power');
  assert.equal(m.stats[0].parries,1);
  assert.equal(m.f[0].label,'ВОВРЕМЯ');
});
