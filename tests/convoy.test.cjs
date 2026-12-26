'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {step}=require('./sim.cjs');

// Match.hit compares move objects by identity. Load the moves and the match together.
const source=['data.js','combat.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const {Match,heroes,arenas,convoyLevels,moves,lensSpec,lensCoreHit,cannonSpec}=runInNewContext(
  source+'\n;({Match,heroes,arenas,convoyLevels,moves,lensSpec,lensCoreHit,cannonSpec})');
const quick=['light','second','third'];
function fight(t) {
  const ids=[t.player,t.enemy].map(id=>heroes.findIndex(h=>h.id===id));
  const arena=arenas.findIndex(a=>a.id===t.stage);
  assert.ok(arena>=0 && ids.every(i=>i>=0),t.id);
  const m=new Match('storm',ids,arena,0,()=>{},null,t);
  m.intro=0;
  return m;
}
function contact(m,name,side=0,defense='idle') {
  const p=m.f[side],o=m.f[1-side];
  m.set(p,name);
  m.set(o,defense==='parry'?'block':defense);
  o.time=defense==='block' ? .4:0;
  o.invincible=defense==='dash' ? .1:0;
  m.hit(p,o,moves[name]);
}
function trigger(m,wrong=false,side=0) {
  const p=m.f[side],o=m.f[1-side];
  m.set(p,'special');
  m.set(o,'idle');
  if (m.trial.trigger==='bounces') {
    const ball={dir:p.dir,bounced:!wrong,reflected:false};
    m.hit(p,o,{...cannonSpec,ball,damage:wrong?cannonSpec.damage:cannonSpec.boostDamage});
  } else {
    const center=m.trial.trigger==='lensCores' && !wrong;
    p.lensX=center ? o.x:o.x-p.dir*(lensSpec.core+1);
    m.hit(p,o,center ? lensCoreHit:lensSpec);
  }
}

function opening(m) {
  step(m,1,{special:true});
  // The centre reaches Atlas on the visible +54 frame.
  if (m.trial.id==='channel') {
    step(m,54);
    step(m,1,{special:true});
  }
  for (let n=0;n<125 && !m.stats[0][m.trial.trigger];n++) step(m);
}

test('Три цели доступны с начальной позиции. Один спецприём ещё не даёт звезду',()=>{
  assert.deepEqual(Array.from(convoyLevels,t=>[t.id,t.player,t.trigger,t.required]),[
    ['flare','finn','lenses',1],['broadside','kess','bounces',2],['channel','finn','lensCores',3]
  ]);
  for (const t of convoyLevels) {
    const m=fight(t);
    opening(m);
    assert.equal(m.stats[0][t.trigger],1,t.id);
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
    for (let i=0;i<t.required;i++) {
      contact(m,quick[i]);
      assert.equal(m.stats[0].escorts,i+1);
      assert.equal(t.earned(m),i+1===t.required);
    }
    contact(m,'light');
    assert.equal(m.stats[0].escorts,t.required);
    m.reset();
    assert.equal(m.stats[0][t.trigger],0);
    assert.equal(m.stats[0].escorts,0);
    contact(m,'light');
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
  }
});

test('Заблокированный спецприём не открывает зачёт быстрых ударов',()=>{
  for (const t of convoyLevels) {
    const m=fight(t);
    m.ai=()=>({block:true});
    opening(m);
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.stats[0][t.trigger],0);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.f[1].label,'БЛОК');
    for (const key of quick) contact(m,key);
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
  }
});

test('Быстрые удары до спецприёма не переносятся в зачёт после него',()=>{
  for (const t of convoyLevels) {
    const m=fight(t);
    for (const key of quick) contact(m,key);
    assert.equal(m.stats[0].hits,3);
    assert.equal(m.stats[0].escorts,0);
    trigger(m);
    assert.equal(m.stats[0][t.trigger],1);
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
    for (let i=0;i<t.required;i++) contact(m,'light');
    assert.ok(t.earned(m));
  }
});

test('Первый пролёт ядра и край луча не заменяют отскок и точный центр',()=>{
  for (const t of convoyLevels.slice(1)) {
    const m=fight(t);
    trigger(m,true);
    assert.equal(m.stats[0][t.id==='broadside'?'cannons':'lenses'],1);
    assert.equal(m.stats[0][t.trigger],0);
    for (const key of quick) contact(m,key);
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
  }
});

test('В зеркальной дуэли спецприём соперника не запускает задание ни для одной стороны',()=>{
  for (const t of convoyLevels) {
    const m=fight({...t,enemy:t.player});
    trigger(m,false,1);
    assert.equal(m.stats[1][t.trigger],1);
    for (const side of [0,1]) {
      for (const key of quick) contact(m,key,side);
      assert.equal(m.stats[side].escorts,0);
    }
    assert.ok(!t.earned(m));
  }
});

test('После сигнала считаются только прошедшие защиту быстрые удары игрока',()=>{
  for (const t of convoyLevels) {
    const m=fight(t);
    trigger(m);
    for (const defense of ['block','parry','dash']) contact(m,'light',0,defense);
    assert.equal(m.stats[0].hits,1);
    for (const key of quick) contact(m,key,1);
    assert.equal(m.stats[1].hits,3);
    assert.equal(m.stats[1].escorts,0);
    for (const key of ['heavy','air','finisher']) contact(m,key);
    assert.equal(m.stats[0].hits,4);
    assert.equal(m.stats[0].escorts,0);
    assert.ok(!t.earned(m));
    contact(m,'third');
    assert.equal(m.stats[0].escorts,1);
  }
});
