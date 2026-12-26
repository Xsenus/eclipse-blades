'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons,Match}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const zar=id('zar'),veya=id('veya'),bast=id('bast');
const special={special:true},light={light:true},guard={block:true},dash={dash:true},jump={jump:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=60;
  if (reply.special) m.f[1].energy=60;
  step(m,1,special,reply);
  return m;
}
function resume(m) {
  for (let i=0;i<14 && m.freeze>0;i++) step(m);
  assert.ok(m.freeze<=0);
}
function mark(distance=180,enemy=0) {
  const m=start(veya,distance,{},enemy);
  step(m,48);
  assert.equal(m.f[1].sandTime,1.35);
  resume(m);
  return m;
}

test('Зар бьёт на +36 и +120. Повторное касание не тратит энергию, даже если промахнулся первым ударом',()=>{
  for (const d of [300,301,500,501]) {
    const m=start(zar,d);
    const [p,o]=m.f;
    assert.equal(m.sounds.at(-1),'tempoWind');
    step(m,35);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.tempoPhase,1);
    const hp=d<=300?88:100;
    assert.equal(o.hp,hp);
    resume(m);
    step(m,11);
    assert.equal(p.tempoReady,false);
    step(m);
    assert.ok(p.tempoReady);
    assert.equal(m.sounds.at(-1),'tempoCue');
    step(m,1,special);
    assert.ok(p.tempoQueued && !p.tempoReady && !p.struck);
    step(m,70);
    assert.equal(o.hp,hp);
    step(m);
    assert.equal(p.tempoPhase,2);
    assert.equal(o.hp,d<=500?hp-18:hp);
    assert.equal(m.stats[0].tempoFinish,Number(d<=500));
    assert.equal(m.stats[0].specials,1);
    assert.ok(Math.abs(p.energy-121*.02)<1e-8);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('tempo')),['tempoWind','tempoCut','tempoCue','tempoFinish']);
    assert.ok(m.effects.some(e=>e.type==='tempoFinish' && e.x===p.x));
  }
});

test('Второе нажатие принимается с +48 по +102 включительно. Раннее удержание и поздний ввод сгорают',()=>{
  for (const tick of [47,48,102,103]) {
    const m=start(zar,400);
    m.f[0].energy=100;
    step(m,tick-1);
    step(m,1,special);
    const queued=tick===48 || tick===102;
    assert.equal(m.f[0].tempoQueued,queued);
    step(m,230,special);
    assert.equal(m.f[1].hp,queued?82:100);
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.f[0].action,'idle');
    assert.equal(m.f[0].tempoPhase,0);
    step(m);
    step(m,1,special);
    assert.equal(m.f[0].action,'special');
  }
});

test('Пауза при попадании сохраняет состояние кнопки. Раннее нажатие в паузе не активирует второй такт',()=>{
  for (const release of [false,true]) {
    const m=start(zar,250);
    step(m,36,release?{}:special);
    assert.ok(m.freeze>0);
    step(m,170,special);
    assert.equal(m.f[1].hp,88);
    assert.equal(m.stats[0].tempoFinish,0);
  }
  for (const tick of [47,48]) {
    const m=start(zar,400);
    step(m,tick);
    m.freeze=.05;
    step(m,1,special);
    assert.ok(Math.abs(m.f[0].time-tick/120)<1e-8);
    assert.equal(m.f[0].tempoQueued,tick===48);
    step(m,120,special);
    assert.equal(m.stats[0].tempoFinish,Number(tick===48));
  }
});

test('Оба взмаха Зара блокируются и парируются. После первого можно сбить замах',()=>{
  const held=start(zar,180,guard);
  step(held,59,{},guard);
  step(held,61,special,guard);
  assert.equal(held.f[1].hp,100);
  assert.equal(held.sounds.filter(s=>s==='block').length,2);
  assert.equal(held.stats[0].tempoFinish,0);
  for (const tick of [30,110]) {
    const m=start(zar,tick===30?180:400);
    for (let i=1;i<=120;i++) step(m,1,i===60?special:{},i>=tick?guard:{});
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[1].parries,1);
    assert.equal(m.f[0].tempoQueued,false);
    assert.equal(m.f[0].tempoPhase,0);
    assert.equal(m.sounds.includes('tempoFinish'),tick===110);
  }
  const m=start(zar,180);
  step(m,65);
  step(m,1,special,light);
  assert.equal(m.f[0].tempoQueued,true);
  step(m,100);
  assert.equal(m.f[0].hp,92);
  assert.equal(m.f[1].hp,88);
  assert.equal(m.f[0].tempoQueued,false);
  assert.equal(m.sounds.includes('tempoFinish'),false);
});

test('Пески времени наносят 12 урона на +48 и 16 через 162 активных шага, даже сквозь блок',()=>{
  const m=start(veya,440);
  const [p,o]=m.f;
  assert.equal(m.sounds.at(-1),'sandWind');
  step(m,47);
  assert.equal(o.sandTime,0);
  step(m);
  assert.equal(o.hp,88);
  assert.equal(o.sandTime,1.35);
  assert.equal(m.stats[0].marks,1);
  resume(m);
  assert.equal(o.sandTime,1.35);
  step(m,161,{},guard);
  assert.equal(o.hp,88);
  assert.equal(o.action,'block');
  assert.ok(o.sandTime>0);
  step(m,1,{},guard);
  assert.equal(o.hp,72);
  assert.equal(o.sandTime,0);
  assert.equal(m.stats[0].bursts,1);
  assert.equal(m.stats[0].hits,2);
  assert.equal(m.stats[0].specials,1);
  assert.ok(p.energy<5);
  assert.deepEqual(m.sounds.filter(s=>s.startsWith('sand')),['sandWind','sandCast','sandMark','sandBurst']);
  assert.ok(m.effects.some(e=>e.type==='sandBurst' && e.x===o.x));
  step(m,200);
  assert.equal(o.hp,72);
});

test('Промах, прыжок, блок, парирование, щит Баста, рывок и срыв замаха не дают метку',()=>{
  for (const [d,tick,reply] of [[441,1,{}],[300,1,jump],[350,1,guard],[350,30,guard],
    [250,10,special],[350,45,dash],[170,1,light]]) {
    const m=start(veya,d,{},reply===special?bast:0);
    m.f[1].energy=60;
    step(m,tick-1);
    step(m,1,{},reply);
    step(m,250,{},reply===guard?guard:{});
    assert.equal(m.stats[0].marks,0);
    assert.equal(m.stats[0].bursts,0);
    assert.equal(m.stats[1].parries,Number(tick===30));
    assert.equal(m.stats[1].catches,Number(reply===special));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
    assert.equal(m.f[1].hp,100);
    assert.ok(!m.sounds.includes('sandMark'));
  }
});

test('От взрыва спасают первые 18 шагов рывка. Рывок не приносит очки за снятие метки ударом',()=>{
  for (const before of [18,17,0]) {
    const m=mark(350);
    step(m,161-before);
    step(m,1,{},dash);
    step(m,before);
    const dodge=before<18;
    assert.equal(m.f[1].hp,dodge?88:72);
    assert.equal(m.f[1].sandTime,0);
    assert.equal(m.stats[1].dodges,Number(dodge));
    assert.equal(m.stats[1].cleanses,0);
    assert.equal(m.stats[0].bursts,Number(!dodge));
  }
});

test('Попадание по Вее в последний шаг снимает метку. Блок и опоздание оставляют взрыв в силе',()=>{
  for (const [tick,block] of [[148,false],[149,false],[148,true]]) {
    const m=mark();
    step(m,tick-1,block?guard:{});
    step(m,1,block?guard:{},light);
    step(m,162-tick,block?guard:{});
    const clean=tick===148 && !block;
    assert.equal(m.f[0].hp,clean?92:100);
    assert.equal(m.f[1].hp,clean?88:72);
    assert.equal(m.stats[1].cleanses,Number(clean));
    assert.equal(m.stats[0].cleanses,0);
    assert.equal(m.stats[0].bursts,Number(!clean));
    assert.equal(m.sounds.includes('sandCleanse'),clean);
    assert.equal(m.sounds.includes('sandBurst'),!clean);
  }
});

test('Уже выпущенный снаряд снимает метку при попадании по Вее ровно один раз',()=>{
  const m=start(veya,400,special,id('tai'));
  step(m,48);
  assert.equal(m.f[1].sandTime,1.35);
  step(m,220);
  assert.equal(m.stats[1].cleanses,1);
  assert.equal(m.stats[0].bursts,0);
  assert.equal(m.f[1].hp,88);
  assert.ok(m.stats[1].hits>1);
});

test('Пока действует метка, её нельзя заменить новой. Нокаут или конец раунда отменяют таймер',()=>{
  const m=mark(400);
  m.f[0].energy=100;
  step(m,95,special);
  assert.equal(m.f[0].energy,100);
  assert.equal(m.f[0].label,'МЕТКА АКТИВНА');
  assert.equal(m.stats[0].specials,1);
  m.time=1/120;
  step(m);
  assert.equal(m.f[1].sandTime,0);
  assert.equal(m.stats[0].bursts,0);
  const knockout=start(veya,300);
  knockout.f[1].hp=12;
  step(knockout,48);
  assert.equal(knockout.winner,0);
  assert.equal(knockout.f[1].sandTime,0);
  assert.equal(knockout.stats[0].bursts,0);
});

function decide(m,roll=.3) {
  return m.ai(m.f[1],m.f[0],1/120,()=>roll);
}
test('Зар бережёт энергию у блока и за пределом уверенного удара. После промаха отвечает при следующем решении',()=>{
  for (const [distance,reply] of [[180,guard],[270,guard],[460,{}]]) {
    const m=duel([0,zar],distance);
    m.f[1].energy=60;
    step(m,1,reply);
    const choice=decide(m);
    assert.ok(!choice.special);
    assert.ok(distance===180?choice.heavy:choice.left);
  }
  const m=duel([0,zar],280);
  const [o,p]=m.f;
  p.energy=60;
  step(m,1,light);
  step(m,14);
  assert.ok(o.struck && p.hp===100);
  const previous=decide(m,.5);
  assert.ok(previous.special);
  p.x=o.x+210;
  assert.equal(decide(m),previous);
  p.think=0;
  assert.ok(decide(m).light);
});

test('ИИ за Зара и Вею проводит полный приём на средней дистанции на всех уровнях',()=>{
  for (const hero of [zar,veya]) for (const level of [0,1,2]) {
    const m=duel([0,hero],400);
    m.level=level;
    m.f[1].energy=60;
    const end=hero===zar?121:218;
    for (let i=0;i<end;i++) step(m,1,{},m.freeze>0?{}:decide(m));
    assert.equal(m.stats[1].specials,1);
    assert.equal(m.stats[1][hero===zar?'tempoFinish':'bursts'],1);
    assert.equal(m.f[0].hp,hero===zar?82:72);
    const far=duel([0,hero],550);
    far.f[1].energy=60;
    assert.ok(!decide(far).special);
  }
});

test('ИИ отвечает на замах, пытается сбить метку ударом и делает рывок при нехватке времени',()=>{
  for (const hero of [zar,veya]) {
    const m=start(hero,270);
    assert.equal(decide(m).block,true);
    const near=start(hero,170);
    near.level=2;
    assert.equal(decide(near).light,true);
  }
  const close=mark();
  for (let i=0;i<50;i++) step(close,1,{},decide(close));
  assert.equal(close.stats[1].cleanses,1);
  const far=mark(400);
  step(far,147);
  far.f[0].x=80;
  assert.equal(decide(far).left,true);
  for (let i=0;i<15;i++) step(far,1,{},decide(far));
  assert.equal(far.stats[1].dodges,1);
  assert.equal(far.stats[0].bursts,0);
});

test('Баст не перехватывает пустой такт. Щит реагирует на подтверждённый второй удар',()=>{
  const m=start(zar,240,guard,bast);
  step(m,65,{},guard);
  const p=m.f[1];
  p.energy=60;
  assert.ok(!decide(m).special);
  step(m,1,special);
  p.think=0;
  assert.ok(!decide(m).special);
  step(m,20);
  p.think=0;
  assert.equal(decide(m).special,true);
  step(m,1,{},special);
  step(m,33);
  assert.equal(m.stats[1].catches,1);
  assert.equal(m.stats[0].tempoFinish,0);
});

test('Встречные атаки Зара и Веи сталкиваются симметрично, в том числе на дальнем такте',()=>{
  for (const [hero,d] of [[zar,300],[zar,500],[veya,440]]) {
    const m=duel([hero,hero],d);
    m.f.forEach(p=>p.energy=60);
    step(m,1,special,special);
    step(m,59);
    if (d===500) {
      assert.ok(!m.sounds.includes('clash'));
      step(m,1,special,special);
      step(m,60);
    }
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.tempoQueued && !p.sandTime));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  for (const side of [0,1]) {
    const m=duel(side?[veya,zar]:[zar,veya],400);
    m.f.forEach(p=>p.energy=60);
    const act=(z,v)=>step(m,1,...(side?[v,z]:[z,v]));
    act(special,{});
    step(m,59);
    act(special,{});
    step(m,11);
    act({},special);
    step(m,48);
    assert.ok(m.sounds.includes('clash'));
    assert.ok(m.f.every(p=>p.hp===100 && !p.tempoQueued && !p.sandTime));
  }
});

test('Оба приёма работают против всего состава с обеих сторон у стен',()=>{
  for (const hero of [zar,veya]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*240;
    p.energy=60;
    const tap=()=>step(m,1,...(side?[{},special]:[special,{}]));
    tap();
    step(m,62);
    if (hero===zar) tap();
    step(m,160);
    assert.equal(o.hp,hero===zar?70:72);
    assert.equal(m.stats[side][hero===zar?'tempoFinish':'bursts'],1);
    assert.equal(m.stats[side].specials,1);
  }
});

test('Девятый урок требует второго взмаха Зара либо метки Веи. В испытании повтор очищает статистику',()=>{
  for (const hero of [zar,veya]) {
    const m=duel([hero,0],500,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,120);
    assert.ok(m.f[1].x-m.f[0].x<=270);
    step(m,1,special);
    step(m,47);
    assert.equal(m.goal,'power');
    if (hero===zar) {
      step(m,10);
      step(m,1,special);
      step(m,68);
      assert.equal(m.goal,'power');
    }
    step(m);
    assert.equal(m.lesson,lessons.length);
    const t=duel([hero,0],240,'storm');
    t.ai=()=>({});
    step(t,1,special);
    step(t,62);
    if (hero===zar) step(t,1,special);
    step(t,160);
    assert.equal(t.stats[0][hero===zar?'tempoFinish':'bursts'],1);
    t.reset();
    for (const key of ['tempoFinish','marks','bursts','cleanses']) assert.equal(t.stats[0][key],0);
    assert.ok(t.f.every(p=>!p.tempoReady && !p.tempoQueued && !p.sandTime));
  }
});

test('Сбить отсчёт. После ничьей Вея повторяет начальный приём с той же дистанции',()=>{
  const trial={startGap:175,openingCast:true};
  const m=new Match('storm',[zar,veya],0,0,()=>{},null,trial);
  assert.equal(m.f[1].x-m.f[0].x,175);
  m.intro=0;
  m.time=1/120;
  step(m);
  assert.equal(m.winner,-1);
  m.outro=1/120;
  step(m);
  assert.equal(m.f[1].x-m.f[0].x,175);
  m.intro=0;
  step(m,49);
  assert.equal(m.f[0].sandTime,1.35);
});
