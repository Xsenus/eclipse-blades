const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=heroes.findIndex(h=>h.id==='saira');
function marker(dist=260,mode='versus') {
  const m=duel([id,0],dist,mode);
  if (mode==='survival') m.ai=()=>({});
  m.f[0].energy=60;
  step(m,1,{special:true});
  step(m,42);
  assert(m.f[0].beacon);
  return m;
}
test('Третий гудок на 72-м шаге после установки и только один импульс',()=>{
  for(const d of [189,190,260,330,331]){
    const m=marker(d);
    const [a,b]=m.f;
    assert.equal(a.beacon.x,a.x+260);
    assert(a.energy<1);
    step(m,71);
    assert.equal(b.hp,100);
    assert.equal(a.beacon.pulses,2);
    assert.equal(a.action,'idle');
    step(m);
    assert(!a.beacon);
    assert.equal(b.hp,Math.abs(d-260)<=70 ? 82:100);
    step(m,100);
    assert.equal(m.sounds.filter(s=>s==='beaconLast').length,1);
  }
});
test('Выход из зоны в обе стороны, блок и прыжок',()=>{
  for(const action of ['left','right','block','jump']) {
    const m=marker();
    step(m,72,{},{[action]:true});
    assert.equal(m.f[1].hp,100);
    if (action==='block') assert(m.sounds.includes('block'));
  }
});
test('Полученный удар снимает маяк, цена не возвращается',()=>{
  const m=marker(200);
  step(m,72,{},{light:true});
  assert(m.sounds.includes('unmoor'));
  assert(!m.sounds.includes('beaconLast'));
  assert(!m.f[0].beacon && m.f[0].energy<60);
});
test('Край, заморозка, смена раунда',()=>{
  const m=duel([id,0]);
  m.f[0].x=1060; m.f[1].x=1210;
  m.f[0].energy=60;
  step(m,1,{special:true});
  step(m,42);
  assert.equal(m.f[0].beacon.x,1210);
  m.freeze=1;
  step(m,30);
  assert.equal(m.f[0].beacon.elapsed,0);
  m.reset();
  assert(!m.f[0].beacon);
});
test('Два одновременных маяка срабатывают симметрично',()=>{
  const m=duel([id,id],260);
  m.f.forEach(p=>p.energy=60);
  step(m,1,{special:true},{special:true});
  step(m,42);
  assert(m.f.every(p=>p.beacon));
  step(m,72);
  assert(m.f.every(p=>p.hp===82 && !p.beacon));
});
test('Девятый урок учитывает попадание после восстановления',()=>{
  const m=duel([id,1],150,'training');
  m.lesson=lessons.findIndex(l=>l.goal==='power');
  step(m,60);
  assert(Math.abs(m.f[0].x+260-m.f[1].x)<4);
  step(m,1,{special:true});
  step(m,114);
  assert.equal(m.lesson,lessons.length);
});
test('Выживание и все соперники с обеих сторон',()=>{
  for (const enemy of heroes.keys()) for(const side of [0,1]){
    const m=duel(side?[enemy,id]:[id,enemy],260);
    m.f[side].energy=60;
    step(m,1,...(side?[{},{special:true}]:[{special:true},{}]));
    step(m,114);
    assert.equal(m.f[1-side].hp,82);
  }
  assert.equal(marker(260,'survival').targetWins,1);
});
test('У стены от импульса спасают шаг к Сайре, блок или прыжок',()=>{
  for (const dir of [1,-1]) for (const action of [dir>0?'left':'right','block','jump']) {
    const m=duel([id,0]);
    m.f[1].x=dir>0?1210:70;
    m.f[0].x=m.f[1].x-dir*215;
    m.f[0].energy=60;
    step(m,1,{special:true});
    step(m,42);
    assert.equal(m.f[0].beacon.x,m.f[1].x);
    step(m,72,{},{[action]:true});
    assert.equal(m.f[1].hp,100);
  }
});
test('В девятом уроке манекен останавливается у стены на месте будущего маяка',()=>{
  for (const dir of [1,-1]) {
    const m=duel([id,0],150,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    const [a,b]=m.f;
    b.x=dir>0 ? 1210:70;
    a.x=b.x-150*dir;
    step(m,60);
    assert.equal(b.action,'idle');
    step(m,1,{special:true});
    step(m,114);
    assert.equal(m.lesson,lessons.length);
  }
});
