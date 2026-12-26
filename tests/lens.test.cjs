'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const data=readFileSync(join(__dirname,'..','data.js'),'utf8');
const {lensCenter,lensZone,signalLevels}=runInNewContext(data+'\n;({lensCenter,lensZone,signalLevels})');
const id=name=>heroes.findIndex(h=>h.id===name);
const finn=id('finn'),special={special:true},block={block:true};
function bout(gap,side=0,enemy=0,mode='versus') {
  const m=duel(side?[enemy,finn]:[finn,enemy],gap,mode);
  for (const p of m.f) p.energy=60;
  return m;
}
function cast(m,side=0,count=1) {
  step(m,count,...(side?[{},special]:[special,{}]));
}

test('Луч маяка проходит сквозь цель без урона. Тап и удержание дают ровно одну вспышку на +114',()=>{
  for (const side of [0,1]) for (const held of [true,false]) {
    const m=bout(825,side),p=m.f[side],o=m.f[1-side];
    const advance=n=>held?cast(m,side,n):step(m,n);
    cast(m,side);
    assert.ok(p.lens && p.lensDown && !p.lensReady);
    assert.equal(p.lensX,null);
    assert.ok(m.effects.some(e=>e.type==='lensWind'));
    advance(23);
    assert.ok(!p.lensReady);
    advance(1);
    assert.ok(p.lensReady);
    advance(89);
    assert.ok(p.lensReady && !p.struck);
    assert.equal(o.hp,100);
    advance(1);
    assert.ok(!p.lensReady && p.struck);
    assert.equal(p.lensX,p.x+p.dir*860);
    assert.equal(o.hp,71);
    assert.equal(m.stats[side].lensCores,1);
    const flash=m.effects.find(e=>e.type==='lensFlash');
    assert.deepEqual([flash.x,flash.y],[p.lensX,0]);
    p.energy=100;
    advance(85);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].lenses,1);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('lens')),['lensWind','lensFlash','lensCore']);
    assert.ok(!p.lens && !p.lensReady && p.lensX===null);
  }
  const miss=bout(510);
  cast(miss);
  step(miss,120);
  assert.equal(miss.stats[0].lenses,0);
  assert.equal(miss.f[1].hp,100);
  assert.ok(miss.sounds.includes('lensFlash'));
});

test('Повторный тап фиксирует показанную точку, включая обе границы зоны и последний кадр ×2',()=>{
  for (const side of [0,1]) for (const shown of [24,72,113]) {
    const distance=110+(shown-24)*750/90;
    for (const offset of [-118.01,-118,-58.01,-58,0,58,58.01,118,118.01]) {
      if (distance+offset<100) continue;
      const m=bout(distance+offset,side),p=m.f[side],o=m.f[1-side];
      cast(m,side);
      step(m,shown);
      const x=lensCenter(p);
      const zone=Math.abs(offset)<=58 ? 2:Math.abs(offset)<=118 ? 1:0;
      assert.ok(p.lensReady);
      assert.equal(lensZone(p,o),zone);
      cast(m,side);
      assert.equal(p.lensX,x);
      assert.equal(o.hp,[100,82,71][zone]);
      assert.equal(m.stats[side].lenses,Number(zone>0));
      assert.equal(m.stats[side].lensCores,Number(zone===2));
      assert.equal(m.sounds.includes('lensCore'),zone===2);
      assert.ok(p.struck && !p.lensReady);
      assert.ok(Math.abs(p.lens.end-p.lens.wind-.2)<1e-9);
      step(m,60);
      assert.equal(m.sounds.filter(s=>s==='lensFlash').length,1);
    }
  }
});

test('Ранний тап ждёт +24. Во время стоп-кадра только новое нажатие фиксирует центр',()=>{
  for (const side of [0,1]) {
    const m=bout(150,side),p=m.f[side];
    cast(m,side);
    step(m);
    cast(m,side);
    assert.equal(p.lensX,p.x+p.dir*110);
    step(m,21);
    assert.ok(!p.struck && !p.lensReady);
    step(m);
    assert.equal(m.stats[side].lensCores,1);
    const paused=bout(510,side),q=paused.f[side];
    cast(paused,side,73);
    paused.freeze=3/120;
    cast(paused,side);
    assert.equal(q.lensX,null);
    const x=lensCenter(q);
    step(paused);
    cast(paused,side);
    assert.equal(q.lensX,x);
    assert.ok(!q.struck);
    step(paused,2);
    assert.equal(paused.stats[side].lensCores,1);
  }
});

test('Блок, парирование, рывок, высота и сбитый замах не дают очков за попадание',()=>{
  for (const defense of ['block','parry','dash','above','limit','shield']) {
    const m=bout(510,0,id('bast')),[p,o]=m.f;
    cast(m);
    step(m,72,{},defense==='block'?block:{});
    if (defense==='above' || defense==='limit') o.y=defense==='above'?235.01:235;
    const input=defense==='block'||defense==='parry'?block:defense==='dash'?{dash:true}:defense==='shield'?special:{};
    step(m,1,special,input);
    assert.equal(o.hp,defense==='limit'?71:100,defense);
    assert.equal(m.stats[0].lenses,Number(defense==='limit'));
    assert.equal(m.stats[1].parries,Number(defense==='parry'));
    assert.equal(m.stats[1].dodges,Number(defense==='dash'));
    assert.equal(m.stats[1].catches,Number(defense==='shield'));
    assert.ok(p.struck && p.lens && !p.stun);
  }
  const interrupted=bout(150);
  step(interrupted,1,special,{light:true});
  step(interrupted);
  cast(interrupted);
  step(interrupted,145);
  assert.ok(!interrupted.sounds.includes('lensFlash'));
  assert.ok(!interrupted.f[0].lens && !interrupted.f[0].lensReady);
  assert.equal(interrupted.f[0].lensX,null);
});

test('Автовыстрел ограничен краем арены. Зеркальные выстрелы сталкиваются, нокаут очищает состояние',()=>{
  for (const side of [0,1]) {
    const m=bout(235,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-235*p.dir;
    cast(m,side);
    step(m,114);
    assert.equal(p.lensX,side?70:1210);
    assert.equal(m.stats[side].lensCores,1);
    const ko=bout(510,side);
    ko.f[1-side].hp=29;
    cast(ko,side);
    step(ko,72);
    cast(ko,side);
    assert.equal(ko.winner,side);
    assert.ok(ko.f.every(f=>!f.lens && !f.lensReady && !f.lensDown && f.lensX===null));
  }
  const clash=bout(510,0,finn);
  step(clash,1,special,special);
  step(clash,72);
  step(clash,1,special,special);
  assert.ok(clash.sounds.includes('clash'));
  assert.ok(clash.f.every(p=>!p.lens && p.hp===100));
  assert.deepEqual(clash.stats[0],clash.stats[1]);
});

test('Урок силы и запись манекена различают автоматический и повторный выстрел',()=>{
  const m=bout(860,0,0,'training');
  m.lesson=lessons.findIndex(l=>l.goal==='power');
  cast(m);
  step(m,113);
  assert.equal(m.goal,'power');
  step(m);
  assert.equal(m.lesson,lessons.length);
  for (const held of [true,false]) {
    const replay=bout(160,0,finn,'training');
    replay.startDrill('recording');
    cast(replay);
    step(replay,30,held?special:{});
    cast(replay);
    for (let i=0;i<750 && replay.recordPhase!=='play';i++) step(replay);
    assert.equal(replay.recordPhase,'play');
    step(replay,130);
    assert.equal(replay.stats[1].lensCores,Number(!held));
  }
});

test('Финн прицеливается с обеих сторон, соперник реагирует на видимую зону',()=>{
  for (const side of [0,1]) {
    const m=bout(510,side),p=m.f[side],o=m.f[1-side];
    m.level=2;
    const taps=[];
    for (let tick=0;tick<=114;tick++) {
      const input=m.ai(p,o,1/120,()=>.25);
      if (input.special) taps.push(tick);
      step(m,1,...(side?[{},input]:[input,{}]));
    }
    assert.equal(taps.length,2);
    assert.equal(taps[0],0);
    assert.ok(taps[1]>24 && taps[1]<114);
    assert.equal(m.stats[side].lensCores,1);
    const defended=bout(510,side);
    cast(defended,side);
    step(defended,65);
    assert.ok(defended.ai(defended.f[1-side],defended.f[side],1/120,()=>.1).block);
  }
});

test('Все три звезды «Последнего маяка» достижимы со старта, без смены позиции',()=>{
  assert.deepEqual(Array.from(signalLevels,t=>t.id),['fog','wick','dawn']);
  for (const t of signalLevels) for (const level of [0,1,2]) {
    const arena=arenas.findIndex(a=>a.id===t.stage);
    assert.ok(arena>=0);
    const m=new Match('storm',[id(t.player),id(t.enemy)],arena,level,()=>{},null,t);
    m.intro=0;
    cast(m);
    step(m,72);
    if (t.id==='dawn') cast(m);
    step(m,42);
    assert.ok(t.earned(m),t.id);
    assert.equal(m.f[0].hp,100);
    assert.equal(m.f[1].hp,t.id==='wick'?77:71);
    m.reset();
    assert.ok(!t.earned(m));
  }
});

test('На тренировке Финн отличает промах по времени от большой дистанции и защиты',()=>{
  for (const dir of [1,-1]) for (const [gap,tick,cue] of [
    [510,60,'ЧУТЬ ПОЗЖЕ'],[510,84,'ЧУТЬ РАНЬШЕ'],[950,114,'ПОДОЙДИ БЛИЖЕ'],
    [510,32,'ЖМИ ПОЗЖЕ'],[510,91,'ЖМИ РАНЬШЕ'],[510,72,'ТОЧНО В ЦЕНТР'],
    [510,114,'ПОВТОРИ НА ×2'],[1050,114,'ПОДОЙДИ БЛИЖЕ']
  ]) {
    const m=bout(gap,0,0,'training'),[p,o]=m.f;
    m.ai=()=>({});
    if (dir<0) [p.x,o.x]=[o.x,p.x];
    cast(m);
    step(m,tick);
    if (tick!==114) cast(m);
    assert.equal(p.label,cue,String(dir)+' / '+tick);
  }
  const blocked=bout(510,0,0,'training');
  blocked.ai=()=>block;
  cast(blocked);
  step(blocked,72);
  cast(blocked);
  assert.equal(blocked.stats[0].lenses,0);
  assert.notEqual(blocked.f[0].label,'ТОЧНО В ЦЕНТР');
  assert.equal(blocked.f[1].label,'БЛОК');
});
