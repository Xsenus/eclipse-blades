'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const yara=id('yara'),tar=id('tar'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}

test('Сокол толкает по направлению пикирования и при попадании, и при блоке',()=>{
  for (const side of [0,1]) for (const defend of [false,true]) {
    const guard=defend?block:{};
    const m=start(yara,320,guard,0,side);
    const target=m.f[1-side];
    step(m,74,...(side?[guard,{}]:[{},guard]));
    const dir=m.f[side].falcon.dir;
    step(m,1,...(side?[guard,{}]:[{},guard]));
    assert.equal(target.hp,defend?100:77);
    assert.equal(target.vx,dir*(defend?155:260));
  }
});

test('Сокол вылетает на +21, перелетает цель, разворачивается на +51 и бьёт на +75',()=>{
  for (const side of [0,1]) {
    const m=start(yara,320,{},0,side);
    const p=m.f[side],o=m.f[1-side];
    step(m,20);
    assert.equal(p.falcon,null);
    step(m);
    const r=p.falcon;
    assert.equal(r.start,p.x+p.dir*45);
    assert.equal(r.y,132);
    assert.equal(r.mark,o.x);
    step(m,29);
    assert.ok((r.x-o.x)*p.dir>0 && !r.returning);
    step(m);
    assert.ok(r.returning && r.dir===-p.dir);
    assert.equal(r.turn,o.x+p.dir*130);
    assert.equal(r.y,236);
    step(m,23);
    assert.ok((r.x-o.x)*p.dir>0 && r.y<110);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,77);
    assert.equal(m.stats[side].falcons,1);
    assert.equal(p.falcon,null);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('falcon')),['falconWind','falconLaunch','falconDive','falconHit']);
  }
});

test('При прыжке через Яру до вылета сокол летит за спину противника с новой стороны',()=>{
  for (const side of [0,1]) {
    const m=duel(side?[0,yara]:[yara,0],125);
    const p=m.f[side],o=m.f[1-side],walk=side?{right:true}:{left:true};
    const press=(ticks,own,reply)=>step(m,ticks,...(side?[reply,own]:[own,reply]));
    p.energy=60;
    press(1,{},jump);
    press(60,{},walk);
    press(1,special,walk);
    const before=p.dir;
    press(21,{},walk);
    assert.equal(p.dir,-before);
    assert.equal(p.falcon.dir,p.dir);
    assert.equal(p.falcon.mark,o.x);
    assert.equal(p.falcon.turn,o.x+130*p.dir);
    assert.ok((p.falcon.turn-p.falcon.start)*p.dir>0);
  }
});

test('Отметка остаётся на месте. Выход из зоны и слишком далёкая цель дают промах',()=>{
  for (const d of [896,897]) {
    const m=start(yara,d);
    step(m,75);
    assert.equal(m.f[1].hp,d===896?77:100);
  }
  const m=start(yara,320);
  step(m,21);
  const mark=m.f[0].falcon.mark;
  step(m,53,{},{right:true});
  assert.equal(m.f[0].falcon.mark,mark);
  step(m);
  assert.equal(m.f[1].hp,100);
  assert.equal(m.stats[0].falcons,0);
});

test('Коготь подбрасывает, достаёт до 230 и сильнее бьёт в воздухе',()=>{
  for (const d of [220,230,231]) for (const air of [false,true]) {
    const m=start(tar,d);
    step(m,12);
    assert.equal(m.sounds.at(-1),'clawGuard');
    step(m,25);
    if (air) step(m,1,{},jump);
    else step(m);
    step(m,30);
    assert.equal(m.f[1].hp,100);
    step(m);
    assert.equal(m.f[1].hp,d>230?100:air?74:79);
    assert.equal(m.stats[0].claws,Number(d<=230));
    assert.equal(m.stats[0].pounces,0);
    if (d<=230) assert.equal(m.f[1].vy,560);
    step(m,13);
    assert.ok(m.f[0].y>0);
  }
});

test('Перехват на +63 отменяет пикирование, откладывает удар до +93 и добавляет рывок на 375',()=>{
  for (const side of [0,1]) for (const d of [525,605,606]) {
    const m=start(tar,d,special,yara,side);
    const p=m.f[side],o=m.f[1-side],x=p.x;
    step(m,62);
    assert.ok(o.falcon.returning && !p.clawBoost);
    step(m);
    assert.ok(p.clawBoost && !o.falcon);
    assert.equal(m.stats[side].swats,1);
    assert.equal(m.sounds.at(-1),'clawCatch');
    step(m,29);
    assert.ok(p.x!==x && p.hp===100 && o.hp===100);
    assert.equal(m.stats[side].pounces,0);
    step(m);
    assert.equal(p.x,x+p.dir*375);
    assert.equal(o.hp,d<=605?71:100);
    assert.equal(m.stats[side].pounces,Number(d<=605));
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[1-side].falcons,0);
    assert.ok(!m.sounds.includes('falconHit'));
  }
});

test('Поздний перехват возможен вплоть до шага касания. На шаг позже Яра сбивает замах',()=>{
  for (const delay of [63,64]) {
    const m=start(yara,525,{},tar);
    step(m,delay-1);
    step(m,1,{},special);
    step(m,75-delay);
    assert.equal(m.stats[1].swats,Number(delay===63));
    assert.equal(m.f[1].hp,delay===63?100:77);
  }
});

test('Блок, парирование, рывок и щит спасают от обоих ударов. Яра успевает защититься от усиленного',()=>{
  for (const [hero,gap,tick] of [[yara,320,75],[tar,220,69]]) {
    for (const [left,key] of [[26,block],[25,block],[2,dash],[40,special]]) {
      const m=start(hero,gap,{},key===special?bast:0);
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left+6,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].parries,Number(left===25));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.f[0].action==='hurt',left===25 && hero===tar);
    }
  }
  const m=start(tar,525,special,yara);
  step(m,100,{},block);
  assert.equal(m.stats[0].swats,1);
  assert.equal(m.stats[0].pounces,0);
  assert.equal(m.stats[1].parries,1);
  assert.ok(!m.f[0].clawBoost && m.f[1].hp===100);
});

test('Срыв замаха, заморозка и независимость сокола после вылета',()=>{
  for (const hero of [tar,yara]) {
    const m=start(hero,180,light);
    step(m,120);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.f[0].falcon && !m.f[0].clawBoost);
  }
  const m=start(yara,320);
  step(m,42);
  const x=m.f[0].falcon.x;
  m.hit(m.f[1],m.f[0],{damage:8,push:0});
  step(m,5);
  assert.equal(m.f[0].falcon.x,x);
  step(m,55);
  assert.equal(m.f[1].hp,77);
});

test('Зеркальные замахи сталкиваются. Два сокола могут завершить бой ничьей',()=>{
  for (const hero of [yara,tar]) {
    const m=start(hero,215,special,hero);
    step(m,112);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.falcon && !p.clawBoost));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const m=start(yara,525,special,yara);
  m.f.forEach(p=>p.hp=23);
  step(m,75);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(p=>!p.hp && !p.falcon && !p.chain));
});

test('Последний урок требует попадания. ИИ Тара перехватывает летящего сокола',()=>{
  for (const [hero,d,tick] of [[yara,320,75],[tar,180,69]]) {
    const m=duel([hero,0],d,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
  }
  for (const level of [0,1,2]) {
    const m=start(yara,525,{},tar);
    m.level=level;
    step(m,25);
    const reply=m.ai(m.f[1],m.f[0],1/120,()=>.3);
    assert.equal(reply.special,true);
    step(m,1,{},reply);
    step(m,93);
    assert.equal(m.stats[1].pounces,1);
  }
});

test('Три испытания со звёздами проходимы с полным здоровьем на Новичке. Повтор возвращает обоих на старт',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="hunt").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['swoop','talon','ambush']);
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
