'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const rosa=id('rosa'),bao=id('bao'),bast=id('bast');
const special={special:true},light={light:true},guard={block:true},jump={jump:true},dash={dash:true};
function bout(hero,d,enemy=0,side=0,mode='versus') {
  const m=duel(side?[enemy,hero]:[hero,enemy],d,mode);
  for (const p of m.f) p.energy=60;
  return m;
}
function start(hero,d,reply={},enemy=0,side=0) {
  const m=bout(hero,d,enemy,side);
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}
function cast(m,side=0) {
  step(m,1,...(side?[{},special]:[special,{}]));
}

test('Перец пролетает над ближней целью. Дуга от +36 до +108 и точные края радиуса',()=>{
  for (const side of [0,1]) for (const gap of [100,344.9,345,490,635,635.1,800]) {
    const m=start(rosa,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,35);
    assert.ok(!p.pepper && !p.pepperReady);
    step(m);
    const r=p.pepper;
    assert.equal(r.x,p.x+85*p.dir);
    assert.equal(r.end,p.x+490*p.dir);
    assert.equal(r.y,135);
    assert.ok(p.pepperReady);
    step(m,36);
    assert.ok(Math.abs(r.progress-.5)<1e-8);
    assert.ok(Math.abs(r.x-(r.start+r.end)/2)<1e-8);
    assert.ok(Math.abs(r.y-230)<1e-8);
    step(m,35);
    assert.equal(o.hp,100);
    assert.ok(!p.pepperReady);
    step(m);
    const hit=gap>=345 && gap<=635;
    assert.equal(r.y,0);
    assert.equal(r.x,r.end);
    assert.equal(p.pepper,null);
    assert.equal(o.hp,hit?83:100);
    assert.equal(m.stats[side].peppers,Number(hit));
    assert.equal(m.stats[side].hotPeppers,0);
    assert.equal(m.sounds.includes('pepperBurst'),true);
    assert.equal(m.sounds.includes('pepperHit'),hit);
  }
});

test('Второе нажатие с первого по последний видимый тик ×2. До и после окна усиления нет',()=>{
  for (const side of [0,1]) for (const visible of [15,35,36,60,95,96,97,106]) {
    const m=start(rosa,490,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,visible);
    const valid=visible>=36 && visible<=96;
    assert.equal(p.pepperReady,valid);
    cast(m,side);
    step(m,107-visible);
    assert.equal(o.hp,valid?73:83);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].peppers,1);
    assert.equal(m.stats[side].hotPeppers,Number(valid));
    assert.equal(m.sounds.includes('pepperGold'),valid);
    assert.equal(m.sounds.includes('pepperBoost'),valid);
    assert.equal(m.sounds.includes('pepperBurst'),!valid);
    assert.ok(p.energy<3);
  }
});

test('Удержание и раннее зажатие не усиливают перец. Хитстоп не дублирует повторный тап',()=>{
  for (const side of [0,1]) for (const when of [0,15,60]) {
    const m=start(rosa,490,{},0,side),p=m.f[side];
    const held=side?[{},special]:[special,{}];
    step(m,when);
    step(m,60-when,...held);
    assert.ok(p.pepperReady);
    m.freeze=4/120;
    step(m,2,...held);
    step(m,2);
    if (when===60) {
      cast(m,side);
      step(m);
      cast(m,side);
    }
    step(m,60);
    assert.equal(m.stats[side].hotPeppers,Number(when===60));
    assert.equal(m.sounds.filter(s=>s==='pepperBoost').length,Number(when===60));
    assert.equal(m.stats[side].specials,1);
  }
  const m=start(rosa,490);
  m.f[0].energy=100;
  step(m,240,special);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].hotPeppers,0);
  step(m);
  cast(m);
  assert.equal(m.f[0].action,'special');
});

test('Обе стены ограничивают дальность. При близком броске в угол урон наносится только на полу',()=>{
  for (const side of [0,1]) for (const gap of [100,270,490]) {
    const m=bout(rosa,gap,0,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-gap*p.dir;
    cast(m,side);
    step(m,36);
    assert.equal(p.pepper.end,o.x);
    cast(m,side);
    for (let i=38;i<108;i++) {
      step(m);
      assert.ok(p.pepper.x>=70 && p.pepper.x<=1210);
      assert.equal(o.hp,100);
    }
    step(m);
    assert.equal(o.hp,73);
    assert.equal(m.stats[side].hotPeppers,1);
  }
});

test('Прерывание до броска отменяет перец, после броска закрывает окно, но не меняет полёт',()=>{
  const early=start(rosa,150,light);
  step(early,150);
  assert.equal(early.stats[0].specials,0);
  assert.ok(!early.sounds.includes('pepperThrow'));
  for (const boost of [false,true]) {
    const m=start(rosa,490),[p,o]=m.f;
    step(m,49);
    step(m,1,boost?special:{});
    m.set(p,'hurt');
    assert.equal(p.pepperReady,false);
    assert.equal(p.pepper.boosted,boost);
    cast(m);
    step(m,57);
    assert.equal(o.hp,boost?73:83);
    assert.equal(m.stats[0].peppers,1);
    assert.equal(m.stats[0].hotPeppers,Number(boost));
    assert.equal(p.pepper,null);
  }
});

test('Удар воком. Шаг с +15, подбрасывание на +45, усиление только при пробое блока',()=>{
  for (const side of [0,1]) for (const d of [100,270,340,340.1]) for (const block of [false,true]) {
    const m=bout(bao,d,0,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-d*p.dir;
    const x=p.x;
    for (let i=0;i<=45;i++) {
      const a=i===0?special:{},b=block?guard:{};
      step(m,1,...(side?[b,a]:[a,b]));
      if (i<45) assert.equal(o.hp,100);
      if (i===15) {
        assert.ok(Math.abs(p.x-x)<1e-8);
        assert.equal(m.sounds.at(-1),'wokStep');
      }
    }
    const hit=d<=340;
    const travel=Math.min(140,Math.max(0,d-112));
    assert.ok(Math.abs(p.x-x-p.dir*travel)<1e-8);
    assert.equal(o.hp,!hit?100:block?72:80);
    assert.equal(o.vy,hit?595:0);
    assert.equal(m.stats[side].woks,Number(hit));
    assert.equal(m.stats[side].wokBreaks,Number(hit && block));
    assert.equal(m.sounds.includes('wokHit'),hit && !block);
    assert.equal(m.sounds.includes('wokBreak'),hit && block);
    assert.ok(m.sounds.includes('warning') && m.sounds.includes('guardCue'));
    if (hit) assert.equal(m.sounds.filter(s=>s==='wokSwing').length,1);
  }
});

test('Блок защищает от обоих взрывов. Щит, рывок, прыжок и парирование работают против обоих бойцов',()=>{
  for (const [hero,gap,tick,boost] of [[rosa,490,108,false],[rosa,490,108,true],[bao,270,45,false]]) {
    for (const [before,key] of [[tick,guard],[8,guard],[23,special],[3,dash],[37,jump]]) {
      if (hero===bao && before===tick) continue;
      const m=bout(hero,gap,key===special?bast:0);
      for (let i=0;i<=tick;i++)
        step(m,1,i===0 || (boost && i===60)?special:{},i>=tick-before?key:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.stats[1].parries,Number(before===8));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[0].hits+m.stats[0].peppers+m.stats[0].hotPeppers+m.stats[0].woks+m.stats[0].wokBreaks,0);
      if (before===8) assert.equal(m.f[0].action,hero===bao?'hurt':'special');
      assert.ok(!m.f[0].pepper && !m.f[0].pepperReady);
    }
  }
  const canceled=start(bao,170,light);
  step(canceled,120);
  assert.equal(canceled.stats[0].specials,0);
  const escape=start(rosa,490),[p,o]=escape.f;
  step(escape,50);
  const end=p.pepper.end;
  step(escape,1,special,{right:true});
  step(escape,57,{},{right:true});
  assert.ok(o.x>end+145);
  assert.equal(o.hp,100);
  assert.equal(escape.stats[0].hotPeppers,0);
  assert.ok(escape.sounds.includes('pepperGold'));
});

test('Два вока встречаются, перцы дают равный обмен, при обоюдном KO полёт и окно сбрасываются',()=>{
  for (const gap of [150,260,340,430,800]) {
    const m=start(bao,gap,special,bao);
    step(m,120);
    assert.equal(m.f[0].hp,m.f[1].hp);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(Math.abs(m.f[0].x+m.f[1].x-1280)<1e-7);
    if (gap<=340) assert.ok(m.sounds.includes('clash'));
  }
  for (const hp of [100,27]) {
    const m=start(rosa,490,special,rosa);
    m.f[0].hp=m.f[1].hp=hp;
    step(m,59);
    step(m,1,special,special);
    step(m,48);
    assert.ok(m.f.every(p=>p.hp===hp-27 && !p.pepper && !p.pepperReady));
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.equal(m.stats[0].hotPeppers,1);
    assert.equal(m.winner,hp===27?-1:null);
  }
  const ko=start(rosa,490);
  step(ko,50);
  assert.ok(ko.f[0].pepperReady);
  ko.f[0].hp=0;
  step(ko);
  assert.equal(ko.winner,1);
  assert.ok(!ko.f[0].pepper && !ko.f[0].pepperReady && !ko.f[0].pepperDown);
  step(ko,120);
  assert.equal(ko.f[1].hp,100);
});

test('Девятый урок, выбор усиления ИИ, защита от видимого броска и перехват Баста',()=>{
  for (const [hero,gap] of [[rosa,490],[bao,240]]) {
    const m=bout(hero,gap,0,0,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    cast(m);
    step(m,130);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0].hits,1);
  }
  for (const level of [0,1,2]) {
    const m=bout(rosa,490),[p,o]=m.f;
    m.level=level;
    const presses=[];
    for (let i=0;i<=108;i++) {
      const a=m.ai(p,o,1/120,()=>.1);
      if (a.special) presses.push(i);
      step(m,1,a);
    }
    assert.equal(presses[0],0);
    assert.equal(presses.length,2);
    assert.ok(presses[1]>36 && presses[1]<96);
    assert.equal(m.stats[0].hotPeppers,1);
  }
  const shield=start(rosa,490),[p,o]=shield.f;
  step(shield,59);
  assert.equal(shield.canIntercept(o,p,490),false);
  step(shield);
  assert.equal(shield.canIntercept(o,p,490),true);
  const outside=start(rosa,490);
  step(outside,40);
  const [caster,enemy]=outside.f;
  enemy.x=caster.pepper.end+148;
  assert.deepEqual(Object.keys(outside.ai(enemy,caster,1/120,()=>.4)),[]);
  const wok=bout(bao,270);
  step(wok,1,{},guard);
  assert.ok(wok.ai(wok.f[0],wok.f[1],1/120,()=>.7).special);
});

test('Битва поваров. Усиление обязательно для третьей звезды, сброс прогресса после раунда',()=>{
  const source=readFileSync(join(__dirname,'..','data.js'),'utf8');
  const route=runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="kitchen")');
  assert.equal(route.title,'Битва поваров');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['spice','stir','heat']);
  const plain=start(rosa,500);
  step(plain,108);
  assert.ok(route.stages[0].earned(plain));
  assert.ok(!route.stages[2].earned(plain));
  for (const t of route.stages) {
    const ids=[id(t.player),id(t.enemy)],arena=arenas.findIndex(a=>a.id===t.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    let wins=0;
    for (let seed=1;seed<=20 && wins<5;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,t);
      let choice=seed;
      const ai=m.ai.bind(m);
      const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,rng);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++)
        step(m,1,i===0 || (t.id==='heat' && i===60)?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      if (t.id==='heat') assert.equal(m.stats[0].hotPeppers,1);
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.peppers && !s.hotPeppers && !s.woks && !s.wokBreaks));
      assert.ok(m.f.every(p=>!p.pepper && !p.pepperReady && !p.pepperDown));
    }
    assert.equal(wins,5,t.title);
  }
});
