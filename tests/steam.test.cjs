'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const ruta=id('ruta'),bron=id('bron'),bast=id('bast');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=m.f[1].energy=60;
  step(m,1,special,reply);
  return m;
}
function corner(side,room,hp=100) {
  const m=duel(side?[0,bron]:[bron,0]);
  const p=m.f[side],o=m.f[1-side],wall=side?70:1210;
  o.x=wall-p.dir*room;
  o.hp=hp;
  p.x=o.x-p.dir*200;
  p.energy=60;
  step(m,1,...(side?[{},special]:[special,{}]));
  return {m,p,o,wall};
}

test('Маховик проходит 300 единиц по 5 за шаг, потом по 11 и разбивается один раз',()=>{
  const m=start(ruta,900);
  const [p,o]=m.f;
  step(m,38);
  assert.equal(p.gear,null);
  step(m);
  assert.equal(p.gear.x,p.x+45);
  assert.equal(p.gear.elapsed,0);
  step(m,59);
  assert.equal(p.gear.x,p.x+340);
  assert.equal(p.gear.boosted,false);
  step(m);
  assert.equal(p.gear.x,p.x+345);
  assert.equal(p.gear.boosted,true);
  step(m);
  assert.equal(p.gear.x,p.x+356);
  step(m,45);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(o.hp,75);
  assert.equal(p.gear,null);
  assert.ok(m.effects.some(e=>e.type==='gearBreak' && e.x===o.x-44 && e.y===0));
  step(m,150);
  assert.deepEqual(m.sounds.filter(s=>s.startsWith('gear')),['gearWind','gearLaunch','gearBoost','gearBreak']);
  assert.equal(m.stats[0].gears,1);
  assert.equal(m.stats[0].boosts,1);
  assert.equal(m.stats[0].hits,1);
});

test('Урон зависит от пройденного пути до контакта, а не начальной дистанции',()=>{
  for (const [d,damage] of [[100,15],[310,15],[388,15],[389,25],[1044,25],[1045,0]]) {
    const m=start(ruta,d);
    step(m,160);
    assert.equal(m.f[1].hp,100-damage);
    assert.equal(m.stats[0].gears,Number(damage>0));
    assert.equal(m.stats[0].boosts,Number(damage===25));
    assert.equal(m.f[0].gear,null);
    assert.equal(m.sounds.filter(s=>s==='gearBreak').length,1);
  }
  const approach=start(ruta,460);
  step(approach,84,{},{left:true});
  assert.equal(approach.f[1].hp,85);
  assert.equal(approach.stats[0].boosts,0);
  const retreat=start(ruta,310);
  step(retreat,144,{},{right:true});
  assert.equal(retreat.f[1].hp,75);
});

test('Маховик нельзя запустить повторно в полёте или отменить ударом после запуска',()=>{
  const m=start(ruta,900);
  const [p,o]=m.f;
  step(m,92);
  p.energy=60;
  const gear=p.gear;
  step(m,1,special);
  assert.equal(p.gear,gear);
  assert.ok(p.energy>=60);
  assert.equal(p.action,'idle');
  m.hit(o,p,{damage:8,push:0});
  assert.equal(p.action,'hurt');
  step(m,100);
  assert.equal(m.stats[0].specials,1);
  assert.equal(o.hp,75);
});

test('Поршень бьёт только перед Броном и отбрасывает ровно на 300 без повторного удара',()=>{
  for (const d of [100,248,249]) {
    const m=start(bron,d);
    const o=m.f[1],x=o.x;
    step(m,41);
    assert.equal(o.hp,100);
    step(m);
    const hit=d<=248;
    assert.equal(o.hp,hit?82:100);
    assert.equal(m.stats[0].pistons,Number(hit));
    assert.equal(!!o.piston,hit);
    step(m,11);
    assert.equal(o.x,x);
    step(m,30,{},hit?{left:true}:{});
    assert.equal(o.x,hit?x+300:x);
    assert.equal(o.piston,null);
    assert.equal(m.stats[0].walls,0);
    if (hit) {
      assert.ok(o.stun>0);
      step(m,20,{},{left:true});
      assert.equal(o.action,'walk');
      assert.ok(o.x<x+300);
    }
  }
  const behind=start(bron,200);
  behind.f[1].x=behind.f[0].x-170;
  step(behind,42);
  assert.equal(behind.f[1].hp,100);
  assert.ok(behind.sounds.includes('pistonBlast') && !behind.sounds.includes('pistonHit'));
});

test('Обе стены дают ровно 9 урона на одинаковом шаге, включая упор и границу 300',()=>{
  for (const side of [0,1]) for (const room of [0,1,70,110,150,160,290,300,301]) {
    const {m,p,o,wall}=corner(side,room);
    const tick=room===0?42:42+11+Math.ceil(Math.min(room,300)/10);
    step(m,tick-1);
    assert.equal(o.hp,room?82:100);
    assert.equal(m.stats[side].walls,0);
    step(m);
    assert.equal(o.piston,null);
    assert.equal(o.x,room<=300?wall:wall-p.dir);
    assert.equal(o.hp,room<=300?73:82);
    if (room<=300) assert.ok(m.effects.some(e=>e.type==='pistonWall' && e.x===wall && e.dir===p.dir));
    step(m,100,...(side?[{left:true},{}]:[{},{right:true}]));
    assert.equal(o.x,wall);
    assert.equal(m.stats[side].hits,1);
    assert.equal(m.stats[side].walls,Number(room<=300));
    const events=['pistonWind','pistonBlast','pistonHit'];
    if (room<=300) events.push('pistonWall');
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('piston')),events);
  }
});

test('Нокаут сразу останавливает отброс. Стена может завершить бой, но не бьёт уже павшего',()=>{
  for (const hp of [1,18,19,27,28]) for (const room of [0,160]) {
    const {m,o}=corner(0,room,hp);
    step(m,96);
    assert.equal(o.hp,Math.max(0,hp-27));
    assert.equal(o.piston,null);
    assert.equal(m.winner,hp<=27?0:null);
    assert.equal(m.stats[0].walls,Number(hp>18));
    assert.equal(m.sounds.filter(s=>s==='finish').length,Number(hp<=27));
    assert.equal(m.sounds.includes('pistonWall'),hp>18);
  }
});

test('Блок, парирование, прыжок, щит и точный рывок защищают от обоих приёмов',()=>{
  for (const [hero,gap,tick] of [[ruta,310,84],[ruta,900,146],[bron,200,42]]) {
    for (const [left,key] of [[26,block],[25,block],[2,dash],[40,special],[35,jump]]) {
      const m=start(hero,gap,{},key===special?bast:0);
      const [p,o]=m.f;
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left+9,{},key===block?block:{});
      assert.equal(o.hp,100);
      assert.equal(o.piston,null);
      assert.equal(m.stats[0].gears+m.stats[0].pistons,0);
      assert.equal(m.stats[1].parries,Number(left===25));
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(p.action==='hurt',left===25 && hero===bron);
    }
  }
});

test('Оба замаха можно сбить. Встречные удары вблизи сталкиваются, дальние поражают обе стороны',()=>{
  for (const hero of [ruta,bron]) {
    const stopped=start(hero,180,light);
    step(stopped,100);
    assert.equal(stopped.f[0].hp,92);
    assert.equal(stopped.stats[0].specials,0);
    const clash=start(hero,200,special,hero);
    step(clash,120);
    assert.equal(clash.sounds.filter(s=>s==='clash').length,1);
    assert.deepEqual(clash.stats[0],clash.stats[1]);
    assert.ok(clash.f.every(p=>!p.piston && !p.gear && p.hp===100));
  }
  for (const d of [310,900]) {
    const twin=start(ruta,d,special,ruta);
    step(twin,160);
    assert.deepEqual(twin.stats[0],twin.stats[1]);
    assert.ok(twin.f.every(p=>p.hp===(d===310?85:75) && !p.gear && !p.chain));
  }
});

test('Конец раунда очищает и летящую шестерню, и незавершённое отбрасывание',()=>{
  const gear=start(ruta,900);
  step(gear,104);
  assert.ok(gear.f[0].gear);
  const {m,o}=corner(0,160);
  step(m,56);
  assert.ok(o.piston);
  for (const match of [gear,m]) {
    match.time=1/120;
    step(match);
    assert.ok(match.outro);
    assert.ok(match.f.every(p=>!p.gear && !p.piston));
    assert.equal(match.stats[0].walls,0);
  }
});

test('Последний урок требует попадания Маховиком или Поршнем, но не удара о стену',()=>{
  for (const hero of [ruta,bron]) {
    const m=duel([hero,0],hero===ruta?900:200,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,hero===ruta?145:41);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0].walls,0);
  }
});

function decide(m,roll=.5) {
  return m.ai(m.f[1],m.f[0],1/120,()=>roll);
}
test('ИИ Руты выбирает дистанцию для разгона, Брон бережёт Поршень для цели у стены',()=>{
  for (const level of [0,1,2]) {
    for (const [hero,x,gap,cast] of [[ruta,150,900,true],[ruta,150,180,false],
      [bron,230,200,true],[bron,510,200,false],[bron,70,260,false]]) {
      const m=duel([0,hero],gap);
      m.level=level;
      m.f[0].x=x;
      m.f[1].x=x+gap;
      m.f[1].energy=60;
      const reply=decide(m);
      assert.equal(!!reply.special,cast);
      if (!cast) continue;
      step(m,1,{},reply);
      step(m,150);
      assert.equal(m.stats[1][hero===ruta?'boosts':'walls'],1);
    }
  }
});

test('ИИ учитывает ускорение шестерни и выбирает защиту от близкого удара',()=>{
  const gear=start(ruta,900);
  gear.level=2;
  step(gear,95);
  const reply=decide(gear);
  assert.equal(reply.jump,true);
  step(gear,1,{},reply);
  step(gear,80);
  assert.equal(gear.f[1].hp,100);
  const late=start(ruta,900);
  late.level=2;
  step(late,139);
  assert.equal(decide(late).block,true);
  const counter=start(bron,180);
  counter.level=2;
  assert.equal(decide(counter).light,true);
  const guard=start(bron,180);
  guard.level=2;
  step(guard,36);
  assert.equal(decide(guard).block,true);
});

test('Три испытания со звёздами проходимы с полным здоровьем на Новичке. Повтор возвращает обоих на старт',()=>{
  const {readFileSync}=require('node:fs');
  const {join}=require('node:path');
  const {runInNewContext}=require('node:vm');
  const levels=runInNewContext(readFileSync(join(__dirname,'..','data.js'),'utf8')+
    '\ntrialRoutes.find(r=>r.id==="steam").stages');
  assert.deepEqual(Array.from(levels,t=>t.id),['spin','buffer','fullsteam']);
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
      if (trial.id==='buffer') assert.deepEqual([...positions],[850,1050]);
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
