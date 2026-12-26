'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {duel,step,heroes}=require('./sim.cjs');
const source=['data.js','combat.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const {recordingInput,validRecording}=runInNewContext(source+'\n;({recordingInput,validRecording})');

function start(right=false,id=0) {
  const m=duel([id,id],500,'training');
  m.trainingRight=right;
  m.startDrill('recording');
  return m;
}
function phase(m,name,tick=0) {
  assert.equal(m.recordPhase,name);
  assert.equal(m.recordTick,tick);
}
function until(m,name) {
  for (let i=0;i<900 && m.recordPhase!==name;i++) step(m);
  phase(m,name);
}

test('Манекен неподвижен до первой команды. Запись сохраняет аккорды, отпускание и направление рывка',()=>{
  const m=start();
  step(m,960,{dashDirection:1},{light:true});
  phase(m,'wait');
  assert.equal(m.f[1].action,'idle');
  assert.equal(m.f[1].x-m.f[0].x,160);
  assert.equal(m.recordTape.length,0);
  const chord={left:true,jump:true,block:true};
  const dash={dash:true,right:true,dashDirection:-1};
  step(m,3,chord);
  step(m);
  step(m,1,dash);
  step(m,2);
  phase(m,'capture',7);
  const masks=m.recordTape;
  assert.equal(masks.length,7);
  assert.equal(masks[0],masks[2]);
  assert.equal(masks[3],0);
  assert.deepEqual({...recordingInput(masks[0])},chord);
  assert.deepEqual({...recordingInput(m.recordLast)},dash);
  assert.equal(m.recordLast,masks[4]);
  step(m,472);
  phase(m,'capture',479);
  assert.equal(validRecording(masks),false);
  step(m);
  phase(m,'ready');
  assert.equal(validRecording(masks),true);
  assert.equal(m.f[1].x-m.f[0].x,160);
  step(m,119);
  phase(m,'ready',119);
  step(m);
  phase(m,'play');
  step(m);
  assert.equal(m.f[1].action,'jump');
  step(m,4);
  assert.equal(m.f[1].heading,1);
  assert.equal(m.recordLast,masks[4]);
});

test('Обе стороны. Направления меняются местами, явный рывок важнее удержания, игрок управляется вживую',()=>{
  for (const right of [false,true]) {
    const m=start(right),dir=right?-1:1;
    const forward=right?{left:true}:{right:true};
    step(m,3,forward);
    step(m,1,{...forward,dash:true,dashDirection:-dir});
    until(m,'ready');
    const startX=m.f[1].x;
    step(m,120);
    step(m,3,{block:true});
    assert.ok((m.f[1].x-startX)*dir<0);
    assert.equal(m.f[0].action,'block');
    step(m,1,{heavy:true});
    assert.equal(m.f[1].action,'dash');
    assert.equal(m.f[1].heading,dir);
    assert.equal(m.f[0].action,'heavy');
  }
});

test('Стоп-кадры настоящего удара не съедают ни одного кадра записи или повтора',()=>{
  const m=start();
  step(m,1,{light:true});
  step(m,14);
  phase(m,'capture',15);
  assert.ok(m.freeze>0 && m.f[1].hp<100);
  while (m.freeze>0) step(m,1,{heavy:true});
  phase(m,'capture',15);
  assert.equal(m.recordTape.length,15);
  step(m,1,{block:true});
  until(m,'play');
  step(m,15);
  assert.ok(m.freeze>0 && m.f[0].hp<100);
  while (m.freeze>0) step(m);
  phase(m,'play',15);
  step(m);
  assert.deepEqual({...recordingInput(m.recordLast)},{block:true});
  m.startPlayback(m.recordTape);
  step(m,120);
  step(m,15,{block:true});
  assert.equal(m.stats[0].parries,1);
  assert.equal(m.f[0].hp,100);
});

test('Два тапа Розы воспроизводят усиление, удержание остаётся одним нажатием',()=>{
  for (const hold of [false,true]) {
    const m=start(false,heroes.findIndex(h=>h.id==='rosa'));
    const cast={special:true};
    step(m,1,cast);
    step(m,59,hold?cast:{});
    step(m,1,cast);
    until(m,'play');
    m.sounds.length=0;
    step(m,109);
    assert.equal(m.stats[1].specials,1);
    assert.equal(m.sounds.includes('pepperGold'),!hold);
    assert.equal(m.sounds.includes('pepperBurst'),hold);
  }
});

test('Последний удар доходит в хвосте повтора. Новый отсчёт возвращает позиции, здоровье и энергию',()=>{
  const m=start();
  step(m,1,{block:true});
  step(m,478);
  step(m,1,{heavy:true});
  phase(m,'ready');
  step(m,120+479);
  phase(m,'play',479);
  assert.equal(m.f[1].action,'idle');
  step(m);
  phase(m,'tail');
  assert.equal(m.f[1].action,'heavy');
  step(m,60);
  assert.ok(m.f[0].hp<100);
  m.f[1].energy=1;
  until(m,'ready');
  assert.equal(m.f[1].x-m.f[0].x,160);
  assert.ok(m.f.every(p=>p.hp===100 && p.energy===100 && p.action==='idle'));
  step(m,121);
  assert.equal(m.f[1].action,'block');
});

test('Недопустимое сохранение не меняет матч. Повтор копирует массив и не попадает в другие упражнения',()=>{
  const m=start(),tape=Array(480).fill(0);
  tape[0]=32;
  const hole=tape.slice();
  delete hole[25];
  const invalid=[null,true,'',{},[],hole,Array(480).fill(0),tape.slice(1),[...tape,0],
    Object.assign(tape.slice(),{extra:true}),new Uint16Array(tape)];
  for (const v of [-1,0.25,NaN,Infinity,true,'1',{},null,undefined,256,512,768+8,1024,2**32+1]) {
    const bad=tape.slice();
    bad[13]=v;
    invalid.push(bad);
  }
  for (const bad of invalid) {
    assert.equal(validRecording(bad),false);
    assert.equal(m.startPlayback(bad),false);
    phase(m,'wait');
  }
  assert.equal(duel([0,0]).startPlayback(tape),false);
  assert.equal(m.startPlayback(tape),true);
  tape[0]=0;
  phase(m,'ready');
  step(m,121);
  assert.equal(m.f[1].action,'light');
  m.trainingRight=true;
  m.startDrill('recording',true);
  phase(m,'ready');
  assert.equal(m.f[0].x-m.f[1].x,160);
  m.startDrill('parry');
  assert.equal(m.recordPhase,null);
  assert.equal(m.recordTape.length,0);
  m.startDrill('recording');
  phase(m,'wait');
});
