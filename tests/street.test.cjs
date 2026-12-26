'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');

const id=name=>heroes.findIndex(h=>h.id===name);
const zoe=id('zoe'),roc=id('roc'),lyra=id('lyra'),bast=id('bast');
const special={special:true},light={light:true},guard={block:true},jump={jump:true},dash={dash:true};
function bout(hero,d,enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],d);
  m.f[0].energy=m.f[1].energy=60;
  return m;
}
function start(hero,d,reply={},enemy=0,side=0) {
  const m=bout(hero,d,enemy,side);
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}
function unfreeze(m) {
  while (m.freeze>0) step(m);
}

test('Полоса появляется на +39, достаёт ровно до 580 в обе стороны и гаснет через 30 тиков контакта',()=>{
  for (const side of [0,1]) for (const d of [100,450,580,580.1]) {
    const m=start(zoe,d,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,38);
    assert.equal(p.paint,null);
    assert.equal(o.hp,100);
    step(m);
    const r=p.paint,touched=d<=580;
    assert.equal(r.start,p.x);
    assert.equal(r.end,Math.max(70,Math.min(1210,p.x+580*p.dir)));
    assert.equal(r.spent,touched);
    assert.equal(o.hp,touched?81:100);
    assert.equal(o.paintTime,touched?1.25:0);
    assert.equal(m.stats[side].paints,Number(touched));
    assert.equal(m.stats[side].paintHits,0);
    unfreeze(m);
    step(m,touched?29:299);
    assert.ok(p.paint);
    step(m);
    assert.equal(p.paint,null);
    const fx=['graffitiWind','graffitiSpray'];
    if (touched) fx.push('graffitiHit');
    fx.push('graffitiFade');
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('graffiti')),fx);
  }
});

test('Краска остаётся в точке нанесения, при входе в неё с края наносит урон ровно один раз',()=>{
  for (const side of [0,1]) {
    const m=start(zoe,630,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,96);
    const {start:origin,end}=p.paint;
    const back=side?{right:true}:{left:true};
    step(m,20,...(side?[{},back]:[back,{}]));
    assert.notEqual(p.x,origin);
    assert.equal(p.paint.start,origin);
    assert.equal(p.paint.end,end);
    step(m,25,...(side?[back,{}]:[{},back]));
    assert.ok(p.paint.spent);
    step(m,100);
    assert.equal(m.stats[side].paints,1);
    assert.equal(o.hp,81);
    assert.equal(Math.sign(o.vx),p.dir);
  }
});

test('Прыжок над полосой спасает до приземления. Выход за край в воздухе полностью безопасен',()=>{
  for (const leave of [false,true]) {
    const m=start(zoe,450,jump);
    step(m,39);
    assert.equal(m.f[0].paint.spent,false);
    assert.equal(m.f[1].hp,100);
    step(m,110,{},leave?{right:true}:{});
    assert.equal(m.stats[0].paints,Number(!leave));
    assert.equal(m.f[1].hp,leave?100:81);
  }
});

test('Замедление на 1,25 с влияет на ходьбу, оставляет прыжок и рывок. Звезду даёт только прямое продолжение',()=>{
  for (const key of [{right:true},jump,dash]) {
    const m=start(zoe,185),o=m.f[1];
    step(m,39);
    unfreeze(m);
    step(m,36);
    o.vx=0;
    const x=o.x;
    step(m,1,{},key);
    if (key===jump || key===dash) {
      assert.equal(o.action,key===jump?'jump':'dash');
      continue;
    }
    assert.ok(Math.abs(o.x-x-o.hero.speed*.45/120)<1e-8);
    step(m,112);
    assert.ok(o.paintTime>0);
    const previous=o.x;
    step(m,1,{},key);
    assert.equal(o.paintTime,0);
    assert.ok(Math.abs(o.x-previous-o.hero.speed/120)<1e-8);
  }
  for (const defend of [false,true]) {
    const m=start(zoe,185);
    step(m,39);
    assert.equal(m.stats[0].paintHits,0);
    step(m,90,light,defend?guard:{});
    assert.equal(m.stats[0].paintHits,Number(!defend));
    assert.equal(m.f[1].hp,defend?81:74); // 19 from the strip, 7 from a quick cut.
    assert.equal(m.stats[0].paints,1);
  }
  const expired=start(zoe,185);
  step(expired,220);
  step(expired,20,light);
  assert.equal(expired.stats[0].hits,2);
  assert.equal(expired.stats[0].paintHits,0);
});

test('Апперкот начинает шаг на +18 и попадает на +48. Точный предел и зеркальные края',()=>{
  for (const side of [0,1]) for (const d of [100,185,250,340,340.1]) {
    const m=start(roc,d,{},0,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-d*p.dir;
    const x=p.x;
    step(m,18);
    assert.ok(m.sounds.includes('uppercutStep'));
    assert.ok(Math.abs(p.x-x)<1e-9);
    step(m,29);
    assert.equal(o.hp,100);
    step(m);
    const distance=Math.min(150,Math.max(0,d-112));
    assert.ok(Math.abs(p.x-x-p.dir*distance)<1e-8);
    const hit=d<=340;
    assert.equal(o.hp,hit?79:100);
    assert.equal(o.vy,hit?570:0);
    assert.equal(m.stats[side].uppercuts,Number(hit));
    assert.equal(m.stats[side].risingHits,0);
    assert.equal(m.sounds.includes('uppercutHit'),hit);
    assert.equal(m.sounds.includes('uppercutSwing'),true);
  }
});

test('Рок ловит подъём прыжка и Колеса Лиры. На спуске бонуса нет',()=>{
  for (const side of [0,1]) for (const move of ['jump','wheel','fall']) {
    const m=bout(roc,250,move==='wheel'?lyra:0,side);
    if (move==='fall') step(m,18,...(side?[jump,{}]:[{},jump]));
    const reply=move==='wheel'?special:move==='fall'?{}:jump;
    step(m,1,...(side?[reply,special]:[special,reply]));
    step(m,48);
    const bonus=move!=='fall';
    assert.equal(m.f[1-side].hp,bonus?70:79);
    assert.equal(m.f[1-side].vy,bonus?720:570);
    assert.equal(m.stats[side].uppercuts,1);
    assert.equal(m.stats[side].risingHits,Number(bonus));
    assert.equal(m.sounds.includes('uppercutSky'),bonus);
    assert.equal(m.sounds.includes('uppercutHit'),!bonus);
  }
});

test('Защита гасит полосу при первом контакте. Оба приёма допускают обычный блок, парирование, щит и рывок',()=>{
  for (const [hero,tick] of [[zoe,39],[roc,48]]) {
    for (const [left,key] of [[tick,guard],[9,guard],[3,dash],[23,special]]) {
      const m=bout(hero,250,key===special?bast:0);
      for (let i=0;i<=tick;i++) step(m,1,i===0?special:{},i>=tick-left?key:{});
      if (hero===zoe) assert.ok(m.f[0].paint.spent);
      assert.equal(m.f[1].paintTime,0);
      assert.equal(m.stats[1].parries,Number(left===9));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      step(m,100);
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[0].paints+m.stats[0].uppercuts,0);
    }
    const cancel=start(hero,150,light);
    step(cancel,100);
    assert.equal(cancel.stats[0].specials,0);
    assert.equal(cancel.f[0].paint,null);
    assert.equal(cancel.f[1].hp,100);
  }
});

test('Зеркальные приёмы дают равный результат, при двойном нокауте краска очищается',()=>{
  for (const hero of [zoe,roc]) for (const gap of [185,300,550,581]) {
    const m=start(hero,gap,special,hero);
    step(m,75);
    assert.equal(m.f[0].hp,m.f[1].hp);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.ok(Math.abs(m.f[0].x+m.f[1].x-1280)<1e-7);
    if (gap===185) assert.ok(m.sounds.includes('clash'));
  }
  const ko=start(zoe,450,special,zoe);
  ko.f[0].hp=ko.f[1].hp=19;
  step(ko,39);
  assert.equal(ko.winner,-1);
  assert.ok(ko.f.every(p=>p.hp===0 && !p.paint && !p.paintTime));
  assert.ok(ko.stats.every(s=>s.paints===1 && !s.paintHits));
});

test('Девятый урок, атаки ИИ и реакция на видимый замах',()=>{
  for (const [hero,d] of [[zoe,400],[roc,300]]) {
    const practice=duel([hero,0],d,'training');
    practice.lesson=lessons.findIndex(l=>l.goal==='power');
    step(practice,1,special);
    step(practice,110);
    assert.equal(practice.lesson,lessons.length);
    assert.equal(practice.stats[0].hits,1);
    const m=bout(hero,d),[p,o]=m.f;
    assert.ok(m.ai(p,o,1/120,()=>.2).special);
    p.think=0;
    assert.equal(!!m.ai(p,o,1/120,()=>.45).special,hero===roc);
    step(m,1,special);
    step(m,15);
    assert.ok(m.ai(o,p,1/120,()=>.2).block);
    assert.ok(m.canIntercept(o,p,Math.abs(o.x-p.x)));
  }
  const m=bout(roc,260),[p,o]=m.f;
  step(m,1,{},jump);
  assert.ok(m.ai(p,o,1/120,()=>.75).special);
});

test('Ритм улиц. Три победы со звёздами на Новичке с полного здоровья и сброс статистики',()=>{
  const src=readFileSync(join(__dirname,'..','data.js'),'utf8');
  const route=runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="street")');
  assert.equal(route.title,'Ритм улиц');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['mural','boxing','followup']);
  assert.equal(new Set(arenas.map(a=>a.id)).size,arenas.length);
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
      step(m,1,special);
      step(m,8);
      step(m,50,light);
      if (t.id==='boxing') assert.equal(m.stats[0].risingHits,1);
      if (t.id==='followup') {
        assert.equal(m.stats[0].paints,1);
        assert.equal(t.earned(m),false);
      }
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,light);
      if (m.winner===0 && t.earned(m)) wins++;
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.paints && !s.paintHits && !s.uppercuts && !s.risingHits));
    }
    assert.equal(wins,5,t.title);
  }
});
