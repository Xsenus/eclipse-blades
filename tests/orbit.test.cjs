'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const vega=id('vega'),atlas=id('atlas'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Луч фиксирует дистанцию при выстреле. Обе границы усиления и дальности включены',()=>{
  for (const gap of [100,449,450,620,621,1080,1081]) for (const side of [0,1]) {
    const m=start(vega,gap,{},0,side),o=m.f[1-side];
    step(m,30);
    assert.equal(m.sounds.at(-1),'railAim');
    step(m,29);
    assert.equal(o.hp,100);
    step(m);
    const focus=gap>=450 && gap<=620,hit=gap<=1080;
    assert.equal(o.hp,hit?focus?74:85:100);
    const s=m.stats[side];
    assert.equal(s.rails,Number(hit));
    assert.equal(s.bullseyes,Number(focus));
    assert.equal(s.longShots,Number(hit && gap>620));
    assert.equal(m.sounds.filter(e=>e==='railShot').length,1);
    assert.equal(m.sounds.includes('railCrit'),focus);
    assert.equal(m.sounds.includes('railHit'),hit && !focus);
  }
  const m=start(vega,660);
  step(m,60,{},{left:true});
  assert.equal(m.stats[0].bullseyes,1);
});

test('Шаг Райка в момент выстрела не меняет зачёт дальнего попадания Веги',()=>{
  for (const side of [0,1]) {
    const m=start(vega,650,special,id('raik'),side);
    step(m,60);
    assert.ok(Math.abs(m.f[1].x-m.f[0].x)<620);
    assert.equal(m.f[1-side].hp,85);
    assert.equal(m.stats[side].bullseyes,0);
    assert.equal(m.stats[side].longShots,1);
  }
});

test('Лучи и захваты прерываются ударами, от обоих защищают парирование, рывок, щит и прыжок',()=>{
  for (const hero of [vega,atlas]) {
    const cancel=start(hero,185,light);
    step(cancel,112);
    assert.equal(cancel.stats[0].specials,0);
    for (const [left,key] of [[25,block],[2,dash],[34,jump],[38,special]]) {
      const m=start(hero,210,{},key===special?bast:0);
      step(m,59-left);
      step(m,1,{},key);
      step(m,left,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.ok(!m.f[0].grapple && !m.f[1].grabbed);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(key===block));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (key===block) assert.equal(m.f[0].action==='hurt',hero===atlas);
    }
  }
  const m=start(vega,520,block);
  step(m,60,{},block);
  assert.equal(m.stats[0].rails,0);
  assert.ok(m.sounds.includes('block'));
});

test('Кира может проскользнуть под лучом. За пределами рук Атласа захват промахивается',()=>{
  const slide=start(vega,610,special,id('kira'));
  step(slide,60);
  assert.equal(slide.stats[1].slips,1);
  assert.equal(slide.f[1].hp,100);
  const miss=start(atlas,239);
  step(miss,111);
  assert.equal(miss.stats[0].grapples,0);
  assert.ok(!miss.sounds.includes('grappleCatch'));
  const retreat=start(atlas,150);
  step(retreat,61,{},{right:true});
  assert.equal(retreat.f[0].grapple,null);
});

test('Захват пробивает обычный блок. Обе ориентации, стены, непрерывность подъёма и броска, урон на +108',()=>{
  for (const side of [0,1]) for (const wall of [true,false]) {
    const m=start(atlas,238,block,0,side);
    const p=m.f[side],o=m.f[1-side];
    if (wall) {
      p.x=side?170:1110;
      o.x=side?70:1210;
    }
    const x=o.x;
    step(m,60,...(side?[block,{}]:[{},block]));
    assert.equal(o.x,x);
    assert.ok(p.grapple && p.grapple===o.grabbed);
    assert.equal(o.hp,100);
    assert.equal(m.stats[side].hits,0);
    for (let tick=1;tick<=48;tick++) {
      const {x,y}=o;
      step(m,1,...(side?[jump,{}]:[{},jump]));
      assert.ok(Math.abs(o.x-x)<14 && Math.abs(o.y-y)<14);
      assert.ok(o.x>=70 && o.x<=1210 && (o.x-p.x)*p.dir>=100);
      if (tick<48) assert.equal(o.hp,100);
      if (tick===24) {
        assert.equal(o.y,160);
        assert.equal(p.grapple.progress,.5);
        assert.equal(m.sounds.at(-1),'grappleLift');
      }
    }
    assert.equal(o.hp,75);
    assert.equal(o.y,0);
    assert.equal(o.x,wall?x:p.x+260*p.dir);
    assert.ok(!p.grapple && !o.grabbed);
    assert.equal(m.stats[side].grapples,1);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('grapple')),
      ['grappleWind','grappleReach','grappleCatch','grappleLift','grappleSlam']);
  }
});

test('Остановка замораживает бросок. Попадание по Атласу выпускает соперника и отменяет урон',()=>{
  const m=start(atlas,210),[p,o]=m.f;
  step(m,84);
  m.freeze=.04;
  step(m,4);
  assert.equal(p.grapple.progress,.5);
  m.hit(o,p,{damage:8,push:0});
  assert.ok(!p.grapple && !o.grabbed);
  step(m,100);
  assert.equal(o.y,0);
  assert.equal(o.hp,100);
  assert.equal(m.stats[0].grapples,0);
});

test('Зеркальные спецприёмы сталкиваются. Нокаут, тайм-аут и перезапуск не оставляют захвата',()=>{
  for (const [hero,gap] of [[vega,570],[atlas,190]]) {
    const m=start(hero,gap,special,hero);
    step(m,120);
    assert.ok(m.sounds.includes('clash'));
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(m.f.every(p=>p.hp===100 && !p.grabbed && !p.grapple));
  }
  for (const timeout of [false,true]) {
    const m=start(atlas,210);
    m.f[1].hp=25;
    step(m,84);
    if (timeout) m.time=1/120;
    step(m,24);
    assert.equal(m.winner,0);
    assert.equal(m.f[1].hp,timeout?25:0);
    assert.equal(m.stats[0].grapples,timeout?0:1);
    assert.ok(m.f.every(p=>!p.grabbed && !p.grapple));
    m.reset();
    assert.ok(m.f.every(p=>!p.grabbed && !p.grapple && p.hp===100));
  }
});

test('Мишень в обучении, ответ ИИ на видимый замах и выбор приёма по дистанции',()=>{
  for (const [hero,gap,tick] of [[vega,560,60],[atlas,180,108]]) {
    const m=duel([hero,0],gap,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
    const ai=start(hero,gap);
    step(ai,18);
    assert.equal(ai.ai(ai.f[1],ai.f[0],1/120,()=>.25).jump,true);
    const n=duel([hero,0],gap);
    n.f[0].energy=60;
    if (hero===atlas) n.f[1].action='block';
    assert.equal(n.ai(n.f[0],n.f[1],1/120,()=>.5).special,true);
  }
});

test('Три звезды достижимы с полного здоровья на Новичке, повтор возвращает испытание на старт',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const stages=require('node:vm').runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="orbit").stages');
  assert.deepEqual(Array.from(stages,t=>t.id),['bullseye','takedown','horizon']);
  for (const t of stages) {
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
      assert.ok(m.stats.every(s=>!s.rails && !s.bullseyes && !s.longShots && !s.grapples));
    }
    assert.equal(wins,3,t.title);
  }
});
