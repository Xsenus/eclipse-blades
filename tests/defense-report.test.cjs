'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step}=require('./sim.cjs');
const block={block:true};

function playback(tape,right=false) {
  const m=duel([0,0],500,'training');
  m.trainingRight=right;
  assert.ok(m.startPlayback(Object.freeze(tape)));
  assert.equal(m.recordPhase,'ready');
  step(m,120);
  assert.equal(m.recordPhase,'play');
  return m;
}
function report(m,parries,blocks,hits) {
  assert.deepEqual({...m.recordDefense},{parries,blocks,hits});
}

test('Защита игрока с обеих сторон. Пропущенный удар, обычный блок и парирование учитываются раздельно',()=>{
  for (const right of [false,true]) for (const defense of ['hit','block','parry']) {
    const tape=Array(480).fill(0);
    tape[36]=32; // Light attack after enough time to establish a normal guard.
    const m=playback(tape,right);
    report(m,0,0,0);
    step(m,36,defense==='block'?block:{});
    const guard=defense==='hit'?{}:block;
    step(m,14,guard);
    report(m,0,0,0);
    step(m,1,guard);
    const expected=[Number(defense==='parry'),Number(defense==='block'),Number(defense==='hit')];
    report(m,...expected);
    assert.equal(m.f[0].hp,defense==='hit'?92:100);
    assert.ok(m.sounds.includes(defense));
    step(m,25,guard);
    report(m,...expected);
    assert.deepEqual(m.recordTape,tape);
  }
});

test('Последний удар попадает в хвосте. Итог остаётся до последнего такта и обнуляется в ready',()=>{
  const tape=Array(480).fill(0);
  tape[0]=tape[479]=32;
  const m=playback(tape);
  step(m,15);
  report(m,0,0,1);
  for (let n=0;n<600 && m.recordPhase==='play';n++) step(m);
  assert.equal(m.recordPhase,'tail');
  assert.equal(m.recordTick,0);
  report(m,0,0,1);
  step(m,14,block);
  report(m,1,0,1);
  for (let n=0;n<150 && m.recordTick<119;n++) step(m);
  assert.equal(m.recordPhase,'tail');
  assert.equal(m.recordTick,119);
  report(m,1,0,1);
  step(m);
  assert.equal(m.recordPhase,'ready');
  assert.equal(m.recordTick,0);
  report(m,0,0,0);
  assert.deepEqual(m.recordTape,tape);
  step(m,120+15,block);
  report(m,0,1,0);
});

test('Удары игрока и парирование манекена не меняют отчёт о защите игрока',()=>{
  for (const mask of [0,16]) {
    const tape=Array(480).fill(mask);
    tape[470]=4;
    const m=playback(tape);
    step(m,1,{light:true});
    step(m,14);
    assert.equal(m.f[1].hp,mask?100:92);
    assert.equal(m.stats[1].parries,Number(!!mask));
    report(m,0,0,0);
  }
});
