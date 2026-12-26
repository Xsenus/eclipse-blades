'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {duel,step,heroes}=require('./sim.cjs');
const source=['data.js','combat.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const {recordingMask,recordingInput,validRecording,recordingAt,latestRecording,storeRecording}=
  runInNewContext(source+'\n;({recordingMask,recordingInput,validRecording,recordingAt,latestRecording,storeRecording})');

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

function take(mask) {
  const tape=Array(480).fill(0);
  tape[0]=mask;
  return tape;
}

test('Формат прежний. Подсказка и манекен зеркалят каждую допустимую комбинацию одинаково',()=>{
  const keys=['left','right','jump','dash','block','light','heavy','special'];
  for (const [i,key] of keys.entries()) assert.equal(recordingMask({[key]:true}),1<<i);
  assert.equal(recordingMask({dash:true,dashDirection:-1}),8+256);
  assert.equal(recordingMask({dash:true,dashDirection:1}),8+512);
  assert.deepEqual({...recordingInput(1,true)},{right:true});
  assert.deepEqual({...recordingInput(2,true)},{left:true});
  const m=start();
  assert.ok(m.startPlayback(take(32)));
  step(m,120);
  phase(m,'play');
  for (let mask=0;mask<768;mask++) {
    if (mask>=256 && !(mask&8)) continue;
    const plain=recordingInput(mask);
    const mirrored=recordingInput(mask,true);
    assert.equal(recordingMask(plain),mask);
    assert.equal(mirrored.left,plain.right);
    assert.equal(mirrored.right,plain.left);
    assert.equal(mirrored.dashDirection,plain.dashDirection ? -plain.dashDirection:undefined);
    for (const key of keys.slice(2)) assert.equal(mirrored[key],plain[key]);
    assert.deepEqual(recordingInput(recordingMask(mirrored),true),plain);
    m.recordTape[0]=mask;
    assert.deepEqual({...m.recordedOpponent({})},{...mirrored});
  }
});

test('Три независимых записи. Старая доступна без миграции, смена слота не меняет запущенный повтор',()=>{
  const first=take(32),save={recordTape:first,music:42};
  assert.equal(latestRecording(save),0);
  assert.deepEqual(recordingAt(save,0),first);
  assert.equal(recordingAt(save,1),null);
  assert.equal(recordingAt(save,2),null);
  assert.ok(!('recordSlot' in save));
  const second=take(64),third=take(16);
  assert.equal(storeRecording(save,1,second),true);
  assert.equal(latestRecording(save),1);
  assert.equal(storeRecording(save,2,third),true);
  assert.equal(latestRecording(save),2);
  second[0]=third[0]=0;
  assert.equal(save.recordTape,first);
  assert.deepEqual(save.recordTape2,take(64));
  assert.deepEqual(save.recordTape3,take(16));
  const reload=JSON.parse(JSON.stringify(save)),m=start();
  assert.equal(latestRecording(reload),2);
  assert.ok(m.startPlayback(recordingAt(reload,2)));
  assert.ok(storeRecording(reload,2,take(4)));
  assert.ok(storeRecording(reload,0,take(2)));
  assert.equal(latestRecording(reload),0);
  assert.deepEqual(reload,{recordTape:take(2),recordTape2:take(64),recordTape3:take(4),recordSlot:0,music:42});
  step(m,121);
  assert.equal(m.f[1].action,'block');
});

test('Пустая или повреждённая последняя запись ведёт к первой исправной без изменения сохранения',()=>{
  const save={recordTape:take(0),recordTape2:take(128),recordTape3:take(8+256),recordSlot:2};
  assert.equal(latestRecording(save),2);
  save.recordTape3[479]=512;
  assert.equal(recordingAt(save,2),null);
  assert.equal(latestRecording(save),1);
  assert.equal(save.recordSlot,2);
  delete save.recordTape2;
  assert.equal(latestRecording(save),0);
  delete save.recordSlot;
  save.recordTape3=take(2);
  assert.equal(latestRecording(save),2);
  for (const invalid of [null,undefined,'',false,1,[],{}]) {
    assert.equal(latestRecording(invalid),0);
    assert.equal(recordingAt(invalid,0),null);
  }
});

test('Ошибочные слоты, незавершённые и повреждённые команды не затирают рабочий повтор',()=>{
  const save={recordTape:take(32),recordTape2:take(4),recordTape3:take(8),recordSlot:1};
  const before=JSON.stringify(save);
  for (const index of [-1,3,.5,Infinity,NaN,'2',null,undefined,true,[],{},'__proto__','length']) {
    assert.equal(recordingAt(save,index),null);
    assert.equal(storeRecording(save,index,take(16)),false);
    assert.equal(latestRecording({...save,recordSlot:index}),0);
  }
  const unfinished=start();
  step(unfinished,479,{block:true});
  phase(unfinished,'capture',479);
  const getter=take(8);
  Object.defineProperty(getter,1,{get(){throw Error('Нельзя исполнять код из записи');}});
  for (const tape of [null,unfinished.recordTape,take(0),take(512),take(8+256+512),getter]) {
    assert.equal(storeRecording(save,2,tape),false);
    assert.equal(recordingAt({recordTape:tape},0),null);
  }
  assert.equal(JSON.stringify(save),before);
  for (const broken of [null,true,[],Object.freeze({...save}),Object.create(save)]) {
    assert.equal(storeRecording(broken,0,take(1)),false);
  }
  Object.defineProperty(save,'recordSlot',{writable:false});
  assert.equal(storeRecording(save,0,take(16)),false);
  assert.equal(JSON.stringify(save),before);
});
