'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const lyra=id('lyra'),felix=id('felix'),gran=id('golem'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=60;
  if (reply.special) m.f[1].energy=60;
  step(m,1,special,reply);
  return m;
}

test('Колесо отрывается от земли на +18, достигает вершины на +60 и бьёт на +102',()=>{
  for (const d of [185,550,728,729]) {
    const m=start(lyra,d);
    const [p,o]=m.f,x=p.x;
    assert.equal(m.sounds.at(-1),'wheelWind');
    step(m,18);
    assert.equal(m.sounds.at(-1),'wheelLift');
    assert.equal(p.x,x);
    assert.equal(p.y,0);
    step(m,42);
    assert.ok(Math.abs(p.wheel.progress-.5)<1e-8);
    assert.ok(Math.abs(p.y-228)<1e-8);
    assert.ok(Math.abs(p.x-x-Math.min(270,d-112))<1e-8);
    step(m,41);
    assert.equal(o.hp,100);
    assert.ok(p.y>0);
    step(m);
    assert.ok(Math.abs(p.x-x-Math.min(540,d-112))<1e-8);
    assert.equal(p.wheel,null);
    assert.equal(p.y,0);
    assert.equal(o.hp,d<=728?76:100);
    assert.equal(m.stats[0].wheels,Number(d<=728));
    assert.equal(m.stats[0].specials,1);
    assert.equal(m.stats[0].vaults,0);
    assert.ok(m.effects.some(e=>e.type==='wheelLand' && e.y===0));
  }
});

test('Звезда за вал выдаётся один раз при пересечении центра волны в воздухе с обеих сторон',()=>{
  for (const side of [0,1]) {
    const m=duel(side?[gran,lyra]:[lyra,gran],620);
    const p=m.f[side],o=m.f[1-side];
    p.energy=o.energy=60;
    step(m,1,special,special);
    step(m,81);
    assert.ok((p.x-o.ridge.x)*o.ridge.dir>0);
    assert.equal(m.stats[side].vaults,0);
    step(m);
    assert.ok((p.x-o.ridge.x)*o.ridge.dir<=0);
    assert.ok(p.wheel.cleared && p.y>82);
    assert.equal(m.sounds.at(-1),'wheelClear');
    assert.equal(m.stats[side].vaults,1);
    assert.equal(m.stats[side].wheels,0);
    step(m,100);
    assert.equal(p.hp,100);
    assert.equal(o.hp,76);
    assert.equal(m.stats[side].wheels,1);
    assert.equal(m.stats[side].vaults,1);
    assert.equal(m.sounds.filter(s=>s==='wheelClear').length,1);
  }
});

test('Обычный прыжок, ранняя посадка и запоздалый старт не засчитываются как перелёт',()=>{
  const ordinary=duel([lyra,gran],620);
  ordinary.f[1].energy=60;
  step(ordinary,1,{},special);
  step(ordinary,89);
  step(ordinary,1,jump);
  step(ordinary,80);
  assert.equal(ordinary.f[0].hp,100);
  const early=start(lyra,1100,special,gran);
  step(early,200);
  const late=duel([lyra,gran],620);
  late.f.forEach(p=>p.energy=60);
  step(late,1,{},special);
  step(late,138);
  step(late,1,special);
  step(late,80);
  for (const m of [early,late]) assert.equal(m.stats[1].ridges,1);
  for (const m of [ordinary,early,late]) {
    assert.equal(m.stats[0].vaults,0);
    assert.ok(!m.sounds.includes('wheelClear'));
  }
});

test('Лира перелетает через подкат, но лозы и быстрый удар до взлёта останавливают Колесо',()=>{
  const m=start(lyra,530,special,id('kira'));
  step(m,102);
  assert.equal(m.f[0].hp,100);
  assert.equal(m.stats[0].wheels,1);
  assert.equal(m.stats[1].slides,0);
  assert.equal(m.stats[0].vaults,0);
  const rooted=duel([lyra,id('iva')],470);
  rooted.f[0].energy=60;
  rooted.f[0].rootTime=.4;
  step(rooted,1,special);
  step(rooted,70);
  assert.ok(rooted.f[0].energy>=60 && !rooted.f[0].wheel);
  const stopped=start(lyra,180,light);
  step(stopped,110);
  assert.equal(stopped.f[0].wheel,null);
  assert.equal(stopped.stats[0].specials,0);
  assert.ok(!stopped.sounds.includes('wheelLift'));
});

test('Козырь отмечает цель на +27 до движения обоих игроков, падает с +66 и бьёт на +93',()=>{
  for (const side of [0,1]) {
    const m=duel(side?[0,felix]:[felix,0],420);
    const p=m.f[side],o=m.f[1-side];
    const x=o.x;
    const act=(n,a,b)=>step(m,n,...(side?[b,a]:[a,b]));
    p.energy=60;
    act(1,special,{});
    assert.equal(m.sounds.at(-1),'trumpWind');
    step(m,26);
    assert.equal(p.trumpX,null);
    act(1,{},{right:true});
    assert.equal(p.trumpX,x);
    assert.ok(o.x>x);
    assert.equal(m.sounds.at(-1),'trumpMark');
    step(m,39);
    assert.equal(m.sounds.at(-1),'trumpDrop');
    assert.equal(p.trumpX,x);
    step(m,26);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,77);
    assert.equal(p.trumpX,null);
    assert.equal(m.stats[side].trumps,1);
    assert.deepEqual(m.sounds.slice(-2),['trumpHit','crash']);
    assert.ok(m.effects.some(e=>e.type==='trumpHit' && e.x===x && e.y===0));
  }
});

test('Карта бьёт по всей высоте на обеих границах полосы. Выход из полосы спасает',()=>{
  for (const offset of [-111,-110,0,110,111]) {
    const m=start(felix,600);
    const [p,o]=m.f;
    step(m,39);
    o.x=p.trumpX+offset;
    step(m,1,{},jump);
    step(m,53);
    assert.ok(o.y>195);
    assert.equal(o.hp,Math.abs(offset)<=110?77:100);
    assert.equal(m.stats[0].trumps,Number(Math.abs(offset)<=110));
  }
  const walk=start(felix,520);
  step(walk,27);
  step(walk,66,{},{right:true});
  assert.equal(walk.f[1].hp,100);
});

test('Удар по Феликсу отменяет Козырь даже после начала падения',()=>{
  for (const tick of [1,42,68]) {
    const m=start(felix,175);
    step(m,tick-1);
    step(m,1,{},light);
    step(m,100);
    assert.equal(m.f[0].hp,92);
    assert.equal(m.f[0].trumpX,null);
    assert.equal(m.stats[0].specials,0);
    assert.equal(m.sounds.includes('trumpDrop'),tick===68);
    assert.ok(!m.sounds.includes('trumpHit'));
  }
});

test('Блок, точное парирование, щит Баста и рывок защищают от обоих приёмов',()=>{
  for (const hero of [lyra,felix]) for (const [left,key] of [[26,block],[25,block],[2,dash],[42,special]]) {
    const m=start(hero,235,{},key===special?bast:0);
    const [p,o]=m.f;
    o.energy=60;
    const impact=hero===lyra?102:93;
    step(m,impact-left-1);
    step(m,1,{},key);
    step(m,left,{},key===block?block:{});
    assert.equal(o.hp,100);
    assert.equal(m.stats[0].wheels+m.stats[0].trumps,0);
    assert.equal(m.stats[1].parries,Number(left===25));
    assert.equal(m.stats[1].catches,Number(key===special));
    assert.equal(m.stats[1].dodges,Number(key===dash));
    assert.equal(p.action==='hurt',left===25 && hero===lyra);
    assert.ok(!p.wheel && p.trumpX==null);
  }
});

test('Встречные колёса и карты сталкиваются без преимущества первой стороны',()=>{
  for (const hero of [lyra,felix]) {
    const m=start(hero,hero===lyra?728:1050,special,hero);
    step(m,102);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.wheel && p.trumpX==null));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
});

test('Оба приёма работают на краях арены против всех героев с любой стороны',()=>{
  for (const hero of [lyra,felix]) for (const other of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[other,hero]:[hero,other]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*(hero===lyra?728:1140);
    if (other%2) {p.y=165;p.vy=200;}
    p.energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,102);
    assert.equal(o.hp,hero===lyra?76:77);
    assert.equal(m.stats[side][hero===lyra?'wheels':'trumps'],1);
    assert.equal(m.stats[side].specials,1);
    assert.equal(p.y,0);
    assert.ok(p.energy<3);
  }
});

test('Пауза замораживает дугу и отметку. Конец раунда очищает обе фазы',()=>{
  const m=start(lyra,650,special,felix);
  const [p,o]=m.f;
  step(m,48);
  const state=()=>[p.x,p.y,p.wheel.progress,o.trumpX,o.time];
  const before=state();
  assert.ok(o.trumpX!=null && p.y>0);
  m.freeze=.05;
  step(m,6);
  assert.deepEqual(state(),before);
  m.time=1/120;
  step(m,2);
  assert.equal(m.winner,-1);
  assert.ok(m.f.every(f=>f.trumpX==null && !f.wheel && !f.y));
});

test('Девятый урок засчитывает попадание в момент удара, без досрочного успеха',()=>{
  for (const hero of [lyra,felix]) {
    const m=duel([hero,0],560,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,hero===lyra?101:92);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0][hero===lyra?'wheels':'trumps'],1);
  }
});

function decide(m,roll=.3) {
  return m.ai(m.f[1],m.f[0],1/120,()=>roll);
}
test('ИИ Лиры выбирает прыжок против вала, Феликс ставит метку издали',()=>{
  for (const level of [0,1,2]) {
    const m=start(gran,620,{},lyra);
    m.level=level;
    m.f[1].energy=60;
    const reply=decide(m);
    assert.equal(reply.special,true);
    step(m,1,{},reply);
    step(m,102);
    assert.equal(m.stats[1].vaults,1);
    assert.equal(m.stats[1].wheels,1);
    const n=duel([0,felix],860);
    n.level=level;
    n.f[1].energy=60;
    step(n,1,{},decide(n));
    step(n,93);
    assert.equal(n.stats[1].trumps,1);
  }
  const far=duel([0,lyra],800);
  far.f[1].energy=60;
  assert.ok(!decide(far).special);
});

test('ИИ выходит из-под карты у обеих стен и не возвращается до удара',()=>{
  for (const wall of [70,1210]) {
    const m=duel([felix,0],620);
    const [o,p]=m.f;
    m.level=2;
    o.x=640;
    p.x=wall;
    o.energy=60;
    step(m,1,special);
    step(m,27);
    assert.equal(o.trumpX,wall);
    let clear=false;
    for (let i=0;i<66;i++) {
      step(m,1,{},decide(m,.5));
      if (clear) assert.ok(Math.abs(p.x-wall)>110);
      clear=Math.abs(p.x-wall)>110;
    }
    assert.ok(clear);
    assert.equal(p.hp,100);
    assert.equal(m.stats[0].trumps,0);
  }
});

test('ИИ защищается у стены без прохода, Баст перехватывает только реальную угрозу',()=>{
  const m=duel([felix,0],150);
  m.f[0].x=1060;
  m.f[1].x=1210;
  m.f[0].energy=60;
  step(m,1,special);
  step(m,27);
  assert.equal(decide(m).block,true);
  const shield=start(felix,260,{},bast);
  shield.f[1].energy=60;
  step(shield,27);
  assert.ok(!decide(shield).special);
  step(shield,30);
  shield.f[1].think=0;
  const answer=decide(shield);
  assert.equal(answer.special,true);
  step(shield,1,{},answer);
  step(shield,35);
  assert.equal(shield.stats[1].catches,1);
  assert.equal(shield.stats[0].trumps,0);
});

test('Все три звезды достижимы без разбега с полным здоровьем. Повтор сбрасывает прогресс',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="circus").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['bigtop','ace','vault']);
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
      assert.equal(m.f[1].x-m.f[0].x,trial.startGap);
    }
    assert.ok(won,trial.title);
  }
});
