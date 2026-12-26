'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const lin=id('lin'),shen=id('shen'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Змей на +42, +66, +90. Обе границы каждого столба и промежутки в обе стороны',()=>{
  for (const side of [0,1]) for (const [gap,tick,damage] of [
    [134,90,0],[135,42,16],[375,42,16],[380,90,0],[385,66,21],[625,66,21],[630,90,0],
    [635,90,27],[755,90,27],[875,90,27],[876,90,0]
  ]) {
    const m=start(lin,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    assert.equal(p.wyrm.start,p.x);
    assert.equal(p.wyrm.xs[0],p.x+255*p.dir);
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,100-damage);
    assert.equal(m.stats[side].wyrms,Number(damage>0));
    assert.equal(m.stats[side].spires,Number(damage===27));
    assert.equal(m.stats[side].specials,1);
    step(m,100);
    assert.equal(p.wyrm,null);
    assert.equal(m.stats[side].hits,Number(damage>0));
  }
});

test('Защита расходует контакт. Последующие вспышки не пробьют того, кто вошёл в следующую метку',()=>{
  for (const guard of [true,false]) {
    const m=start(lin,350,guard?block:{});
    step(m,42,{},guard?block:{});
    const [p,o]=m.f;
    assert.ok(p.wyrm.spent);
    o.x=p.wyrm.xs[1];
    step(m,90);
    assert.equal(o.hp,guard?100:84);
    assert.equal(m.stats[0].wyrms,guard?0:1);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('wyrm') && s!=='wyrmHit'),
      ['wyrmWind','wyrmFirst','wyrmSecond','wyrmThird']);
  }
});

test('Стена не дублирует столбы, огонь на дальней метке остаётся после прерывания выпущенного Змея',()=>{
  for (const side of [0,1]) {
    const m=duel(side?[0,lin]:[lin,0],100),p=m.f[side],o=m.f[1-side];
    p.x=side?170:1110;
    o.x=side?70:1210;
    p.energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    assert.deepEqual(Array.from(p.wyrm.xs),[o.x]);
    step(m,115);
    assert.equal(o.hp,84);
    assert.ok(!m.sounds.includes('wyrmSecond'));
  }
  for (const tick of [41,42]) {
    const m=start(lin,755),[p,o]=m.f;
    step(m,tick);
    m.hit(o,p,{damage:10,push:400});
    step(m,110);
    assert.equal(o.hp,tick===41?100:73);
    assert.equal(p.wyrm,null);
  }
});

test('Рык поглощает ровно один обычный удар. Окно открывается на +9 и закрывается на +51',()=>{
  for (const contact of [8,9,14,50,51]) {
    const m=duel([shen,0],180);
    m.f[0].energy=60;
    for (let tick=Math.min(0,contact-14);tick<=contact;tick++)
      step(m,1,tick===0?special:{},tick===contact-14?light:{});
    const catches=contact>=9 && contact<51;
    assert.equal(m.f[0].roarBoost,catches);
    assert.equal(m.stats[0].roarCatches,Number(catches));
    assert.equal(m.f[0].hp,catches?100:92);
    step(m,100);
    assert.equal(m.f[1].hp,catches?71:100);
    assert.equal(m.stats[0].lionHits,Number(catches));
    assert.equal(m.sounds.includes('roarBoost'),catches);
  }
  const m=start(shen,180,light);
  step(m,100,{},light);
  assert.equal(m.stats[0].roarCatches,1);
  assert.equal(m.stats[0].roars,0);
  assert.ok(m.f[0].hp<100);
  const fire=start(shen,220,special,lin);
  step(fire,90);
  assert.equal(fire.f[0].hp,84);
  assert.equal(fire.stats[0].roarCatches,0);
});

test('Рык достаёт в обе стороны до 300, усиленный до 385. Восстановление не переносит усиление',()=>{
  for (const gap of [300,301,385,386]) for (const boost of [false,true]) {
    const m=start(shen,180,boost?light:{});
    step(m,15);
    m.f[0].x=640;m.f[1].x=640-gap;
    step(m,150);
    const damage=boost?gap<=385?29:0:gap<=300?21:0;
    assert.equal(m.f[1].hp,100-damage);
    assert.equal(m.stats[0].roars,Number(damage>0));
    assert.equal(m.f[0].roarBoost,false);
  }
});

test('Блок, парирование, прыжок, рывок и щит против обоих приёмов',()=>{
  for (const [hero,gap,tick] of [[lin,255,42],[lin,505,66],[lin,755,90],[shen,210,66]]) {
    for (const [left,key] of [[26,block],[25,block],[2,dash],[34,jump],[35,special]]) {
      const m=start(hero,gap,{},key===special?bast:0);
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(left===25));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (left===25) assert.equal(m.f[0].action==='hurt',hero===shen);
    }
  }
});

test('Встречные атаки вблизи, ничья на последнем столбе и очистка после нокаута',()=>{
  for (const hero of [lin,shen]) {
    const m=start(hero,210,special,hero);
    step(m,120);
    assert.ok(m.sounds.includes('clash'));
    assert.ok(m.f.every(f=>f.hp===100 && !f.wyrm && !f.roarBoost));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  for (const gap of [300,755]) {
    const m=start(lin,gap,special,lin);
    m.f.forEach(p=>p.hp=16);
    step(m,90);
    assert.equal(m.winner,-1);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(m.f.every(f=>!f.hp && !f.wyrm && !f.chain));
  }
});

test('Обучение и реакция ИИ на открытые сигналы',()=>{
  for (const [hero,gap] of [[lin,560],[shen,175]]) {
    const m=duel([hero,0],gap,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,120);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0].roarCatches,Number(hero===shen));
  }
  const m=start(lin,755);
  step(m,50);
  assert.equal(m.ai(m.f[1],m.f[0],1/120,()=>.2).jump,true);
  const n=duel([shen,0],170);
  n.f[0].energy=60;
  step(n,1,{},light);
  const reply=n.ai(n.f[0],n.f[1],1/120,()=>.2);
  assert.ok(reply.special);
  step(n,1,reply);
  step(n,100);
  assert.equal(n.stats[0].lionHits,1);
});

test('Три звезды достижимы с полного здоровья на Новичке, повтор возвращает испытание на старт',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const stages=require('node:vm').runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="dragon").stages');
  assert.deepEqual(Array.from(stages,t=>t.id),['jade','lion','spire']);
  for (const t of stages) {
    const opener=start(id(t.player),t.startGap,{},id(t.enemy));
    step(opener,115);
    assert.equal(opener.stats[0].hits,1);
    assert.ok(t.earned(opener));
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const arena=arenas.findIndex(a=>a.id===t.stage);
      const ids=[id(t.player),id(t.enemy)];
      assert.ok(arena>=0 && ids.every(i=>i>=0));
      const m=new Match('storm',ids,arena,0,()=>{},null,t);
      let choice=seed;
      const ai=m.ai.bind(m);
      const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,rng);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.wyrms && !s.spires && !s.roars && !s.roarCatches && !s.lionHits));
    }
    assert.equal(wins,3,t.title);
  }
});
