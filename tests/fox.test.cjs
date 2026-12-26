'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const aya=id('aya'),goro=id('goro'),ruta=id('ruta'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Ая начинает рывок на +18, бьёт на +54, после 48 активных шагов возвращается даже при промахе',()=>{
  for (const side of [0,1]) for (const d of [100,190,570,630,631]) {
    const m=start(aya,d,{},0,side);
    const p=m.f[side],o=m.f[1-side],x=p.x;
    const hit=d<=630;
    assert.equal(p.recall.x,x);
    step(m,18);
    assert.equal(m.sounds.at(-1),'recallDash');
    assert.equal(p.x,x);
    step(m,35);
    assert.equal(o.hp,100);
    step(m);
    assert.ok(Math.abs((p.x-x)*p.dir-Math.max(0,Math.min(d-112,430)))<1e-8);
    assert.equal(o.hp,hit?78:100);
    assert.equal(m.stats[side].recalls,Number(hit));
    assert.equal(m.stats[side].specials,1);
    step(m,47+(hit?11:0));
    assert.ok(p.recall);
    step(m);
    assert.equal(p.x,x);
    assert.equal(p.recall,null);
    assert.ok(m.effects.some(e=>e.type==='recallBack' && e.x===x && e.y===0));
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('recall')),['recallWind','recallDash','recallHit','recallBack']);
  }
});

test('Занятая точка возврата разделяет бойцов на обеих сторонах, включая стены',()=>{
  for (const side of [0,1]) for (const startX of [70,110,350]) for (const delta of [0,32]) {
    const m=duel(side?[0,aya]:[aya,0]);
    const p=m.f[side],o=m.f[1-side];
    p.x=side?1280-startX:startX;
    o.x=p.x+p.dir*570;
    p.energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,112);
    o.x=p.recall.x+p.dir*delta;
    o.vx=0;
    step(m);
    assert.equal(p.recall,null);
    assert.equal((o.x-p.x)*p.dir,100);
    assert.ok(m.f.every(f=>f.x>=70 && f.x<=1210));
  }
});

test('Быстрый ответ между ударом и возвратом сбивает след, парирование прерывает сразу',()=>{
  const reply=start(aya,570,block);
  step(reply,54,{},block);
  assert.equal(reply.f[1].hp,100);
  step(reply,1,{},light);
  step(reply,70);
  assert.equal(reply.f[0].hp,92);
  assert.equal(reply.f[0].recall,null);
  assert.ok(!reply.sounds.includes('recallBack'));
  const parry=start(aya,570);
  step(parry,36);
  step(parry,90,{},block);
  assert.equal(parry.stats[1].parries,1);
  assert.equal(parry.stats[0].recalls,0);
  assert.ok(!parry.sounds.includes('recallBack'));
  const rooted=duel([aya,0],570);
  rooted.f[0].energy=60;
  rooted.f[0].rootTime=.4;
  step(rooted,1,special);
  step(rooted,130);
  assert.ok(rooted.f[0].energy>=60 && !rooted.sounds.includes('recallWind'));
});

test('Набат распространяется в обе стороны шагами по 8 и достаёт ровно до 600',()=>{
  for (const dir of [-1,1]) for (const d of [225,600,601]) {
    const m=duel([goro,0]);
    const [p,o]=m.f;
    p.energy=60;
    p.x=dir===1?550:730;
    o.x=p.x+210;
    step(m,1,special);
    step(m,47);
    assert.equal(p.chimes.length,0);
    o.x=p.x+dir*d;
    step(m);
    assert.equal(m.sounds.at(-1),'chimeRing');
    assert.equal(p.chimes.length,2);
    assert.ok(p.chimes.every(r=>r.x===p.x && r.elapsed===0));
    step(m);
    assert.ok(p.chimes.every(r=>r.x===p.x+r.dir*8));
    step(m,d===225?21:68);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,d<=600?81:100);
    assert.equal(m.stats[0].chimes,Number(d<=600));
    assert.equal(m.stats[0].resonances,0);
    if (d<=600) assert.equal(Math.sign(o.vx),dir);
    step(m,100);
    assert.equal(p.chimes.length,0);
  }
});

test('Набат поглощает только встретившийся Маховик. Усиление получает нужная сторона',()=>{
  for (const side of [0,1]) {
    const m=start(goro,560,special,ruta,side);
    const p=m.f[side],o=m.f[1-side];
    step(m,77);
    assert.ok(o.gear && p.chimes.every(r=>!r.boosted));
    assert.equal(m.stats[side].absorbs,0);
    step(m);
    assert.equal(o.gear,null);
    assert.equal(m.stats[side].absorbs,1);
    assert.ok(p.chimes.every(r=>r.boosted===(r.dir===p.dir)));
    assert.equal(m.stats[side].resonances,0);
    step(m,34);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,72);
    assert.equal(p.hp,100);
    assert.equal(m.stats[side].chimes,1);
    assert.equal(m.stats[side].resonances,1);
    assert.equal(m.stats[1-side].gears,0);
    assert.ok(!m.sounds.includes('gearBreak'));
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('chime')),['chimeWind','chimeRing','chimeBoost','chimeHit']);
  }
  const far=start(goro,601,special,ruta);
  step(far,170);
  assert.equal(far.stats[0].absorbs,1);
  assert.equal(far.stats[0].resonances,0);
});

test('Встреча на шаге выпуска любого снаряда разрешается до контакта с героем',()=>{
  for (const side of [0,1]) {
    for (const d of [129,130,134,150]) {
      const m=start(goro,d,special,ruta,side);
      step(m,84);
      const caught=d>=130;
      assert.equal(m.stats[side].absorbs,Number(caught));
      assert.equal(m.stats[side].resonances,Number(caught));
      assert.equal(m.f[side].hp,caught?100:85);
      assert.equal(m.f[1-side].hp,caught?72:100);
    }
    // Ruta releases on +113, the very tick the front would hit her.
    const m=start(goro,560,{},ruta,side);
    step(m,73);
    step(m,1,...(side?[special,{}]:[{},special]));
    step(m,39);
    assert.equal(m.stats[side].resonances,1);
    assert.equal(m.f[1-side].hp,72);
    assert.equal(m.f[1-side].gear,null);
  }
});

test('Блок, прыжок, парирование и рывок не дают звезду за усиление. Щит ловит обычную волну',()=>{
  for (const [left,key] of [[26,block],[25,block],[2,dash],[23,jump]]) {
    const m=start(goro,600,special,ruta);
    step(m,118-left-1);
    step(m,1,{},key);
    step(m,left+18,{},key===block?block:{});
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].absorbs,1);
    assert.equal(m.stats[0].chimes,0);
    assert.equal(m.stats[0].resonances,0);
    assert.equal(m.stats[1].parries,Number(left===25));
    assert.equal(m.stats[1].dodges,Number(key===dash));
    assert.notEqual(m.f[0].action,'hurt');
  }
  const guard=start(goro,225,{},bast);
  step(guard,42);
  step(guard,1,{},special);
  step(guard,28);
  assert.equal(guard.stats[1].catches,1);
  assert.equal(guard.f[1].hp,100);
});

test('Зеркальные удары не дают преимущества стороне. Встречные волны могут закончить бой ничьей',()=>{
  for (const hero of [aya,goro]) {
    const m=start(hero,hero===aya?630:200,special,hero);
    step(m,125);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.recall && !p.chimes.length));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const m=start(goro,560,special,goro);
  m.f.forEach(p=>p.hp=19);
  step(m,113);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(p=>!p.hp && !p.chimes.length && !p.chain));
});

test('Срыв замаха, заморозка и нокаут не оставляют следов и снарядов между раундами',()=>{
  for (const hero of [aya,goro]) {
    const stopped=start(hero,175,light);
    step(stopped,135);
    assert.equal(stopped.stats[0].specials,0);
    assert.ok(!stopped.f[0].recall && !stopped.f[0].chimes.length);
    const m=start(hero,560,hero===goro?special:{},ruta);
    const [p,o]=m.f;
    o.hp=hero===aya?22:28;
    step(m,50);
    const state=()=>[p.x,p.time,o.gear?.x,p.chimes[0]?.x];
    const before=state();
    m.freeze=.05;
    step(m,6);
    assert.deepEqual(state(),before);
    step(m,110);
    assert.equal(m.winner,0);
    assert.ok(!p.recall && !p.chimes.length && !o.gear);
    assert.ok(!m.sounds.includes('recallBack'));
    assert.equal(m.stats[0][hero===aya?'recalls':'resonances'],1);
  }
});

test('Последний урок ждёт реального попадания, а не старта рывка или звона',()=>{
  for (const hero of [aya,goro]) {
    const m=duel([hero,0],560,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,hero===aya?53:112);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
  }
});

const decide=(m,roll=.3)=>m.ai(m.f[1],m.f[0],1/120,()=>roll);
test('ИИ отвечает Набатом на Маховик и использует Лисий след с дистанции',()=>{
  for (const level of [0,1,2]) {
    const m=start(ruta,560,{},goro);
    m.level=level;
    step(m,39);
    const answer=decide(m);
    assert.equal(answer.special,true);
    step(m,1,{},answer);
    step(m,113);
    assert.equal(m.stats[1].resonances,1);
    const n=duel([0,aya],570);
    n.level=level;
    n.f[1].energy=60;
    step(n,1,{},decide(n));
    step(n,54);
    assert.equal(n.stats[1].recalls,1);
  }
  const far=duel([0,aya],680);
  far.f[1].energy=60;
  assert.ok(!decide(far).special);
});

test('ИИ перепрыгивает волну, парирует вблизи и прерывает возврат быстрым ударом',()=>{
  const wave=start(goro,560);
  step(wave,74);
  assert.equal(decide(wave).jump,true);
  const late=start(goro,560);
  step(late,104);
  assert.equal(decide(late).block,true);
  const m=start(aya,570,block);
  step(m,54,{},block);
  assert.equal(decide(m).light,true);
  step(m,1,{},light);
  step(m,62);
  assert.equal(m.f[0].hp,92);
  assert.ok(!m.sounds.includes('recallBack'));
});
test('Три испытания со звёздами проходимы с полным здоровьем на Новичке. Повтор возвращает обоих на старт',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="fox").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['trail','bell','resonance']);
  for (const trial of levels) {
    const ids=[id(trial.player),id(trial.enemy)];
    const arena=arenas.findIndex(a=>a.id===trial.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,trial);
      let choice=seed;
      const ai=m.ai.bind(m);
      const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,random);
      const positions=m.f.map(p=>p.x);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      assert.equal(m.f[1].x-m.f[0].x,trial.startGap);
      while (m.intro>0) step(m);
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && trial.earned(m)) wins++;
      m.reset();
      assert.ok(!trial.earned(m));
      assert.deepEqual(m.f.map(p=>p.x),positions);
    }
    assert.equal(wins,3,trial.title);
  }
});
