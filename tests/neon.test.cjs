'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const kira=id('kira'),volt=id('volt'),tai=id('tai'),bast=id('bast');
const special={special:true},guard={block:true},dash={dash:true},jump={jump:true},light={light:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=60;
  if (reply.special) m.f[1].energy=60;
  step(m,1,special,reply);
  return m;
}

test('Кира начинает подкат на +24 и бьёт снизу на +72. Предел дальности — 700',()=>{
  for (const d of [180,545,700,701]) {
    const m=start(kira,d);
    const [p,o]=m.f,x=p.x;
    assert.equal(m.sounds.at(-1),'slideWind');
    step(m,24);
    assert.equal(m.sounds.at(-1),'slideRush');
    assert.equal(p.x,x);
    step(m,47);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.x-x,Math.min(510,d-112));
    assert.equal(o.hp,d<=700?77:100);
    assert.equal(o.vy,d<=700?540:0);
    assert.equal(m.stats[0].slides,Number(d<=700));
    assert.equal(m.stats[0].slips,0);
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.effects.some(e=>e.type==='slideHit' && e.y===0));
    if (d===701) {
      step(m,1,{},light);
      step(m,14);
      assert.equal(p.hp,92);
      assert.equal(p.action,'hurt');
    }
  }
});

test('Весь солнечный залп проходит над Кирой. Одно уклонение за подкат, без бонуса за рывок',()=>{
  const m=start(kira,640,special,tai);
  const [p,o]=m.f;
  step(m,58);
  assert.equal(m.stats[0].slips,0);
  step(m);
  assert.equal(m.sounds.at(-1),'slideSlip');
  assert.equal(m.effects.find(e=>e.type==='slideSlip').y,95);
  assert.ok(p.slideSlipped);
  assert.equal(p.invincible,0);
  step(m,13);
  assert.equal(o.hp,77);
  assert.ok(p.energy<2);
  step(m,100);
  assert.equal(p.hp,100);
  assert.equal(p.slideSlipped,false);
  assert.equal(m.stats[0].slips,1);
  assert.equal(m.stats[0].dodges,0);
  assert.equal(m.sounds.filter(s=>s==='slideSlip').length,1);
});

test('Низкая стойка защищает на шагах 24–83 при реальном пересечении снаряда',()=>{
  for (const tick of [23,24,83,84]) {
    const m=start(kira,900);
    const [p,o]=m.f;
    step(m,tick-1);
    m.bolts.push({p:o,x:p.x+8,y:95,dir:-1,delay:0});
    step(m,15);
    const low=tick===24 || tick===83;
    assert.equal(p.hp,low?100:92);
    assert.equal(m.stats[0].slips,Number(low));
  }
});

test('Кира проходит под стрелой и гарпуном. Каменный вал и быстрый удар сбивают подкат',()=>{
  for (const enemy of ['iva','siv']) {
    const m=start(kira,545,special,id(enemy));
    step(m,140);
    assert.equal(m.f[0].hp,100);
    assert.equal(m.stats[0].slides,1);
    assert.equal(m.stats[0].slips,1);
    assert.equal(m.stats[1].roots+m.stats[1].harpoons,0);
  }
  const ridge=start(kira,600,special,id('golem'));
  step(ridge,125);
  assert.equal(ridge.stats[1].ridges,1);
  assert.equal(ridge.stats[0].slips+ridge.stats[0].slides,0);
  const close=start(kira,160);
  step(close,26);
  step(close,1,{},light);
  step(close,60);
  assert.equal(close.f[0].hp,92);
  assert.equal(close.stats[0].slides,0);
});

test('Прыжок, блок, парирование, щит Баста и рывок защищают от Подката',()=>{
  for (const [tick,reply] of [[1,guard],[47,guard],[43,jump],[71,dash],[41,special]]) {
    const m=start(kira,500,{},reply===special?bast:0);
    m.f[1].energy=60;
    step(m,tick-1);
    step(m,1,{},reply);
    step(m,72-tick,{},reply===guard?guard:{});
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].slides,0);
    assert.equal(m.stats[1].parries,Number(tick===47));
    assert.equal(m.stats[1].catches,Number(reply===special));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
  }
});

test('Мина появляется на +39 и взводится на +99. Радиус срабатывания 108 в обе стороны',()=>{
  for (const d of [131,132,240,348,349]) {
    const m=start(volt,d);
    const [p,o]=m.f;
    assert.equal(m.sounds.at(-1),'mineWind');
    step(m,38);
    assert.equal(p.mine,null);
    step(m);
    assert.equal(p.mine.x,p.x+240);
    assert.equal(p.mine.elapsed,0);
    step(m,59);
    assert.equal(p.mine.armed,false);
    assert.equal(o.hp,100);
    step(m);
    const triggered=d>=132 && d<=348;
    assert.equal(o.hp,triggered?78:100);
    assert.equal(m.stats[0].mines,Number(triggered));
    assert.equal(m.stats[0].specials,1);
    if (triggered) {
      assert.equal(p.mine,null);
      assert.equal(o.vx,d<240?-220:220);
      assert.deepEqual(m.sounds.slice(-3),['mineArmed','mineBurst','crash']);
    } else assert.ok(p.mine.armed);
  }
});

test('Мина остаётся на месте после отхода Вольта и срабатывает при позднем входе в зону ровно раз',()=>{
  const m=start(volt,520);
  const [p,o]=m.f;
  const x=p.x+240;
  step(m,130,{left:true});
  assert.equal(p.mine.x,x);
  assert.ok(p.mine.armed && p.x<x-300);
  step(m,90,{},{left:true});
  assert.equal(o.hp,78);
  assert.equal(p.mine,null);
  step(m,360,{},{left:true});
  assert.equal(m.stats[0].mines,1);
  assert.equal(m.sounds.filter(s=>s==='mineBurst').length,1);
});

test('До установки замах можно сбить. После установки ранение Вольта не отключает мину',()=>{
  const early=start(volt,180,light);
  step(early,130);
  assert.equal(early.f[0].hp,92);
  assert.ok(!early.sounds.includes('mineDrop'));
  const late=start(volt,190);
  step(late,40);
  step(late,1,{},light);
  step(late,14);
  assert.equal(late.f[0].action,'hurt');
  assert.ok(late.f[0].mine);
  step(late,65);
  assert.equal(late.stats[0].mines,1);
  assert.equal(late.f[1].hp,78);
});

test('Блок, парирование, рывок и щит гасят мину. Прыжок оставляет её на земле',()=>{
  for (const [tick,reply] of [[1,guard],[74,guard],[94,dash],[71,special],[69,jump]]) {
    const m=start(volt,240,{},reply===special?bast:0);
    const [p,o]=m.f;
    o.energy=60;
    step(m,tick-1);
    step(m,1,{},reply);
    step(m,99-tick,{},reply===guard?guard:{});
    assert.equal(o.hp,100);
    assert.equal(m.stats[0].mines,0);
    assert.equal(m.stats[1].parries,Number(tick===74));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
    assert.equal(m.stats[1].catches,Number(reply===special));
    assert.equal(p.action,'idle');
    assert.equal(!!p.mine,reply===jump);
    if (reply===jump) {
      step(m,100,{},{right:true});
      assert.equal(o.hp,100);
      assert.ok(p.mine.armed);
    }
  }
});

test('Мина и гарпун снимают метку Веи до взрыва даже на последнем шаге',()=>{
  // At this range the mine takes 99 ticks and the harpoon 46. The mark expires on tick 217.
  for (const [hero,deadline] of [[volt,118],[id('siv'),171]]) {
    for (const [tick,blocked] of [[deadline-1,false],[deadline,false],[deadline+1,false],[deadline,true]]) {
      const m=duel([id('veya'),hero],240);
      m.f[0].energy=m.f[1].energy=60;
      step(m,1,special);
      step(m,tick-1);
      assert.ok(m.f[1].sandTime>0);
      const response=blocked?guard:{};
      step(m,1,response,special);
      step(m,230-tick,response);
      const clean=tick<=deadline && !blocked;
      assert.equal(m.f[1].hp,clean?88:72);
      assert.equal(m.stats[1].cleanses,Number(clean));
      assert.equal(m.stats[0].bursts,Number(!clean));
      assert.equal(m.sounds.includes('sandBurst'),!clean);
    }
  }
});

test('Пауза задерживает взведение и истечение. Мину нельзя заменить, пока она активна',()=>{
  const m=start(volt,550);
  const [p,o]=m.f;
  step(m,98);
  m.freeze=2.5/120;
  step(m,3);
  assert.equal(p.mine.armed,false);
  p.energy=100;
  step(m,1,special);
  assert.ok(p.mine.armed);
  assert.equal(p.energy,100);
  assert.equal(m.stats[0].specials,1);
  step(m,419);
  assert.ok(p.mine.armed);
  o.x=p.mine.x;
  step(m);
  assert.equal(p.mine,null);
  assert.equal(o.hp,100);
  assert.ok(!m.sounds.includes('mineBurst'));
  step(m,1,special);
  assert.equal(p.action,'special');
});

test('Встречные подкаты сталкиваются. Две мины на границе зон дают двойной нокаут',()=>{
  for (const hero of [kira,volt]) {
    const m=start(hero,hero===kira?700:348,special,hero);
    if (hero===volt) m.f.forEach(p=>p.hp=22);
    step(m,99);
    assert.deepEqual(m.stats[0],m.stats[1]);
    if (hero===kira) {
      assert.ok(m.sounds.includes('clash'));
      assert.ok(m.f.every(p=>p.hp===100));
      assert.equal(m.stats[0].slides,0);
    } else {
      assert.equal(m.winner,-1);
      assert.ok(m.f.every(p=>!p.hp && !p.mine && !p.chain));
      assert.equal(m.stats[0].mines,1);
    }
  }
});

test('Подкат не спасает от мины, а неподвижная установка не мешает Вольту бить',()=>{
  const m=start(volt,520,{},kira);
  m.f[1].energy=60;
  step(m,110);
  step(m,1,{},special);
  step(m,80);
  assert.equal(m.stats[0].mines,1);
  assert.equal(m.stats[1].slides+m.stats[1].slips,0);
  const n=start(volt,430);
  step(n,105);
  n.f[1].x=n.f[0].x+120;
  step(n,15,light);
  assert.equal(n.f[1].hp,92);
  assert.ok(n.f[0].mine.armed);
});

test('Приёмы против всех соперников по обе стороны арены. Мина не ставится за стеной',()=>{
  for (const hero of [kira,volt]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*(hero===kira?640:160);
    p.energy=60;
    if (enemy%2) {p.y=185;p.vy=240;}
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,39);
    if (hero===volt) assert.equal(p.mine.x,o.x);
    step(m,60);
    assert.equal(p.y,0);
    assert.equal(o.hp,hero===kira?77:78);
    assert.equal(m.stats[side][hero===kira?'slides':'mines'],1);
  }
});

test('Урок 9 показывает дистанцию приёма и засчитывает только попадание',()=>{
  for (const hero of [kira,volt]) {
    const m=duel([hero,0],hero===kira?560:240,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,hero===kira?71:98);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0][hero===kira?'slides':'mines'],1);
  }
});

function decide(m,roll=.3) {
  return m.ai(m.f[1],m.f[0],1/120,()=>roll);
}
test('ИИ ставит мину в зоне цели и отвечает на залп. Лозы исключают подкат',()=>{
  for (const [hero,d] of [[volt,240],[kira,640]]) {
    const m=duel([tai,hero],d);
    const [o,p]=m.f;
    p.energy=o.energy=60;
    if (hero===kira) step(m,1,special);
    assert.equal(decide(m).special,true);
    step(m,1,{},decide(m));
    step(m,110);
    assert.equal(m.stats[1][hero===volt?'mines':'slips'],1);
    assert.equal(p.hp,100);
  }
  const far=duel([0,volt],480);
  far.f[1].energy=60;
  assert.ok(!decide(far).special);
  const bound=start(tai,600,{},kira);
  bound.f[1].energy=60;
  bound.f[1].rootTime=1;
  assert.ok(!decide(bound).special);
  step(bound,1,{},special);
  assert.ok(bound.f[1].energy>=60);
});

test('Баст ждёт взведения мины. Защитник выбирает прыжок или блок с учётом времени',()=>{
  const mine=start(volt,240,{},bast);
  const p=mine.f[1];
  p.energy=60;
  assert.ok(!decide(mine).special);
  step(mine,40);
  p.think=0;
  assert.ok(!decide(mine).special);
  step(mine,22);
  p.think=0;
  const shield=decide(mine);
  assert.equal(shield.special,true);
  step(mine,1,{},shield);
  step(mine,36);
  assert.equal(mine.stats[1].catches,1);
  for (const hero of [kira,volt]) {
    const m=start(hero,hero===kira?540:265);
    step(m,40);
    assert.equal(decide(m).jump,true);
    step(m,hero===kira?26:55);
    m.f[1].think=0;
    assert.equal(decide(m).block,true);
  }
});

test('Все три звезды достижимы с полным здоровьем против ИИ новичка. Повтор очищает счёт',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="neon").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['skid','circuit','under']);
  for (const trial of levels) {
    const ids=[id(trial.player),id(trial.enemy)];
    const arena=arenas.findIndex(a=>a.id===trial.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    let won=false;
    for (let seed=1;seed<=12 && !won;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,trial);
      let choice=seed;
      const ai=m.ai.bind(m);
      const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,random);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      assert.equal(m.f[1].x-m.f[0].x,trial.startGap);
      while (m.intro>0) step(m);
      for (let i=0;i<5500 && !m.outro;i++) step(m,1,i<8?special:i>8?light:{});
      won=m.winner===0 && trial.earned(m);
      m.reset();
      assert.ok(!trial.earned(m));
      assert.ok(m.f.every(p=>!p.mine && !p.slideSlipped));
    }
    assert.ok(won,trial.title);
  }
});
