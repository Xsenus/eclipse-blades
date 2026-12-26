'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');

const id=name=>heroes.findIndex(h=>h.id===name);
const nina=id('nina'),otto=id('otto'),bast=id('bast'),kira=id('kira');
const special={special:true},guard={block:true},dash={dash:true},light={light:true},jump={jump:true};
function bout(hero,gap,enemy=0,side=0,mode='versus') {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap,mode);
  for (const p of m.f) p.energy=60;
  return m;
}
function start(hero,gap,reply={},enemy=0,side=0) {
  const m=bout(hero,gap,enemy,side);
  step(m,1,...(side?[reply,special]:[special,reply]));
  return m;
}
function unfreeze(m) {
  while (m.freeze>0) step(m);
}

test('Два разных прыжка. Запуск на +36, смена фазы на +72, завершение на +126',()=>{
  for (const side of [0,1]) {
    const m=start(nina,950,{},0,side),p=m.f[side],origin=p.x;
    step(m,35);
    assert.equal(p.bunny,null);
    let tick=35;
    for (const [at,phase,progress,x,y] of [
      [36,1,0,70,0],[54,1,.5,205,85],[72,2,0,340,0],[99,2,.5,570,155]
    ]) {
      step(m,at-tick);
      tick=at;
      const r=p.bunny;
      assert.equal(r.start,origin);
      assert.equal(r.phase,phase);
      assert.ok(Math.abs(r.progress-progress)<1e-9);
      assert.ok(Math.abs(r.x-origin-p.dir*x)<1e-9);
      assert.ok(Math.abs(r.y-y)<1e-9);
    }
    const shot=p.bunny;
    step(m,27);
    assert.equal(shot.y,0);
    assert.equal(shot.x,origin+shot.dir*800);
    assert.equal(p.bunny,null);
    assert.equal(m.stats[side].bunnies,0);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('bunny')),['bunnyWind','bunnyGo','bunnyHop']);
  }
});

test('На приземлении 15 урона, после отскока 26. Точный предел, дробные позиции и зеркала',()=>{
  for (const side of [0,1]) for (const [gap,tick,damage] of [
    [100,37,15],[240,53,15],[384,72,15],[384.1,73,26],[600,98,26],[650,104,26],[844,126,26],[844.1,126,0]
  ]) {
    const m=start(nina,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.bunny,null);
    assert.equal(o.hp,100-damage,String(gap));
    assert.equal(m.stats[side].bunnies,Number(damage>0));
    assert.equal(m.stats[side].longHops,Number(damage===26));
    assert.equal(m.sounds.includes('bunnyHop'),gap>384);
    assert.equal(m.sounds.includes('bunnyHit'),damage===15);
    assert.equal(m.sounds.includes('bunnyGold'),damage===26);
    step(m,150);
    assert.equal(m.stats[side].hits,Number(damage>0));
  }
});

test('Пружина от руки до перчатки, точная граница усиления, возврат без второго удара',()=>{
  for (const side of [0,1]) for (const [gap,tick,back,damage] of [
    [100,40,41,17],[300,51,60,17],[564.9,68,90,17],[565,68,90,27],
    [600,71,95,27],[685,76,104,27],[685.1,76,104,0]
  ]) {
    const m=start(otto,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,38);
    assert.equal(p.spring,null);
    step(m);
    assert.equal(p.spring.x,p.x+p.dir*85);
    assert.equal(p.spring.y,110);
    assert.equal(p.spring.returning,false);
    step(m,tick-40);
    assert.equal(o.hp,100);
    step(m);
    const r=p.spring;
    assert.equal(r.returning,true);
    assert.equal(r.boosted,gap>=565);
    assert.ok(Math.abs(r.travel-Math.min(640,Math.max(85,gap-45)))<1e-8);
    assert.equal(o.hp,100-damage);
    assert.equal(m.stats[side].springs,Number(!!damage));
    assert.equal(m.stats[side].tips,Number(damage===27));
    assert.equal(m.sounds.includes('springHit'),damage===17);
    assert.equal(m.sounds.includes('springGold'),damage===27);
    assert.equal(m.sounds.includes('springReady'),gap>=565);
    assert.equal(m.sounds.filter(s=>s==='springBack').length,1);
    unfreeze(m);
    step(m,back-tick-1);
    assert.ok(p.spring);
    step(m);
    assert.equal(p.spring,null);
    assert.equal(p.action,'special');
    step(m,120-back);
    assert.equal(p.action,'idle');
    assert.equal(m.stats[side].hits,Number(!!damage));
  }
});

test('На пороге усиления перчатка учитывает шаг соперника до контакта',()=>{
  for (const side of [0,1]) for (const approach of [false,true]) {
    const m=start(otto,551,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,67);
    assert.equal(p.spring.travel,505);
    assert.equal(o.hp,100);
    const walk=side?{right:true}:{left:true};
    step(m,1,...(side?[approach?walk:{},{}]:[{},approach?walk:{}]));
    assert.ok(p.spring.travel<520);
    assert.equal(p.spring.travel,approach?505:506);
    assert.equal(o.hp,83);
    assert.equal(m.stats[side].tips,0);
  }
  for (const [from,reply,hp] of [[560,{right:true},73],[570,{left:true},83],[680,{right:true},100]]) {
    const m=start(otto,from);
    step(m,58);
    step(m,27,{},reply);
    assert.equal(m.f[1].hp,hp);
  }
});

test('Блок, парирование, рывок и щит защищают от обеих фаз каждого приёма',()=>{
  for (const [hero,d,tick] of [[nina,240,53],[nina,650,104],[otto,300,51],[otto,600,71]]) {
    for (const [before,input] of [[tick,guard],[8,guard],[3,dash],[23,special],[38,jump]]) {
      const m=bout(hero,d,input===special?bast:0),p=m.f[0],o=m.f[1];
      for (let i=0;i<=tick;i++) step(m,1,i===0?special:{},i>=tick-before?input:{});
      assert.equal(m.stats[1].parries,Number(before===8));
      assert.equal(m.stats[1].catches,Number(input===special));
      assert.equal(m.stats[1].dodges,Number(input===dash));
      assert.equal(m.stats[0].hits,0);
      assert.equal(o.hp,100);
      if (before===8 && hero===otto) {
        assert.equal(p.action,'hurt');
        assert.equal(p.spring,null);
        assert.equal(p.stun,.56);
        assert.ok(!m.sounds.includes('springBack'));
      } else if (hero===otto && input!==jump) {
        assert.ok(p.spring.returning);
        assert.ok(m.sounds.includes('springBack'));
      } else if (hero===nina && input!==jump) {
        assert.equal(p.bunny,null);
        assert.notEqual(p.action,'hurt');
      }
      step(m,120);
      assert.equal(m.stats[0].bunnies+m.stats[0].longHops+m.stats[0].springs+m.stats[0].tips,0);
      assert.equal(o.hp,100);
    }
  }
});

test('Поздний прыжок пропускает высокого зайца. Кира проходит под перчаткой, но низкий заяц её ловит',()=>{
  const high=start(nina,650);
  step(high,83);
  step(high,1,{},jump);
  step(high,20);
  assert.equal(high.stats[0].longHops,1);
  for (const hero of [nina,otto]) {
    const m=start(hero,300,special,kira);
    step(m,150);
    assert.equal(m.stats[1].slips,Number(hero===otto));
    assert.equal(m.f[1].hp,hero===nina?85:100);
  }
});

test('Удар прерывает подготовку и выдвижение перчатки. Выпущенный заяц действует самостоятельно',()=>{
  for (const hero of [nina,otto]) {
    const cancel=start(hero,140,light);
    step(cancel,140);
    assert.equal(cancel.stats[0].specials,0);
    assert.equal(cancel.f[1].hp,100);
    const m=start(hero,600);
    step(m,55);
    assert.ok(m.f[0].spring || m.f[0].bunny);
    m.set(m.f[0],'hurt');
    assert.equal(m.f[0].spring,null);
    step(m,100);
    assert.equal(m.stats[0].hits,Number(hero===nina));
    assert.equal(m.f[1].hp,hero===nina?74:100);
  }
  const busy=start(nina,800),p=busy.f[0];
  step(busy,98);
  const rabbit=p.bunny;
  assert.ok(rabbit);
  p.energy=100;
  step(busy,1,special);
  assert.equal(p.bunny,rabbit);
  assert.equal(p.energy,100);
  assert.equal(p.label,'ЗАЯЦ УЖЕ ПРЫГАЕТ');
});

test('У обеих стен усиление пружины определяется реальной дистанцией, предметы не выходят за арену',()=>{
  for (const side of [0,1]) for (const [hero,gap,hp] of [
    [nina,100,85],[nina,550,74],[otto,100,83],[otto,564,83],[otto,565,73]
  ]) {
    const m=bout(hero,gap,0,side),p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-gap*p.dir;
    step(m,1,...(side?[{},special]:[special,{}]));
    for (let i=0;i<160;i++) {
      step(m);
      const r=p.spring || p.bunny;
      if (r) assert.ok(r.x>=30 && r.x<=1250);
    }
    assert.equal(o.hp,hp);
    assert.equal(m.stats[side].hits,1);
    assert.ok(!p.bunny && !p.spring);
  }
});

test('Встречные перчатки сталкиваются, два зайца могут дать равный обмен и двойной KO',()=>{
  for (const gap of [185,255,420,600,685,880,1140]) {
    const m=start(otto,gap,special,otto);
    step(m,170);
    assert.ok(m.f.every(p=>!p.spring && p.hp===100));
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.equal(m.sounds.filter(s=>s==='springBack').length,gap<255?0:2);
  }
  for (const gap of [260,384,385,600,844]) {
    const m=start(nina,gap,special,nina);
    step(m,170);
    assert.ok(m.f.every(p=>!p.bunny && p.hp===(gap<=384?85:74)));
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const ko=start(nina,650,special,nina);
  ko.f[0].hp=ko.f[1].hp=26;
  step(ko,104);
  assert.equal(ko.winner,-1);
  assert.ok(ko.f.every(p=>!p.bunny && !p.hp));
  assert.ok(ko.stats.every(s=>s.longHops===1));
});

test('Критический удар перчатки обрывает полёт чужого зайца и возврат пружины',()=>{
  for (const side of [0,1]) {
    const m=start(otto,600,special,nina,side),target=m.f[1-side];
    target.hp=27;
    step(m,70);
    assert.ok(target.bunny);
    assert.ok(m.f[side].spring);
    step(m);
    assert.equal(m.winner,side);
    assert.ok(m.f.every(p=>!p.bunny && !p.spring));
    step(m,100);
    assert.equal(m.f[side].hp,100);
  }
});

test('Девятый урок, дальность решения ИИ, щит Баста и защита от обеих дуг',()=>{
  for (const hero of [nina,otto]) {
    const m=bout(hero,560,0,0,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,130);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0].hits,1);
  }
  for (const [hero,gap,roll,cast] of [
    [nina,300,.15,false],[nina,600,.15,true],[otto,350,.3,false],[otto,600,.3,true]
  ]) {
    const m=bout(hero,gap);
    assert.equal(!!m.ai(m.f[0],m.f[1],1/120,()=>roll).special,cast);
  }
  for (const [hero,gap,at,defense] of [
    [nina,240,36,'block'],[nina,650,56,'block'],[otto,300,3,'jump'],[otto,600,23,'jump']
  ]) {
    const m=start(hero,gap),[p,o]=m.f;
    step(m,at-1);
    assert.equal(m.canIntercept(o,p,gap),false);
    step(m);
    assert.equal(m.canIntercept(o,p,gap),true);
    assert.ok(m.ai(o,p,1/120,()=>.15)[defense]);
  }
});

test('На 600 единицах Отто наносит 27 урона на +71 в каждом режиме',()=>{
  for (const mode of ['training','duel','story','survival','versus','storm']) {
    const m=bout(otto,600,0,0,mode);
    m.ai=()=>({});
    step(m,1,special);
    step(m,70);
    assert.equal(m.f[1].hp,100);
    step(m);
    assert.equal(m.f[1].hp,73,mode);
    assert.equal(m.stats[0].tips,1);
  }
});

test('Мастерская чудес. Победы со звёздами на Новичке, отделение второго прыжка и сброс статистики',()=>{
  const source=readFileSync(join(__dirname,'..','data.js'),'utf8');
  const route=runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="toybox")');
  assert.equal(route.title,'Мастерская чудес');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['windup','punch','leap']);
  const short=start(nina,240);
  step(short,53);
  assert.ok(route.stages[0].earned(short));
  assert.ok(!route.stages[2].earned(short));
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
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      if (t.id==='punch') assert.equal(m.stats[0].tips,1);
      if (t.id==='leap') assert.equal(m.stats[0].longHops,1);
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.bunnies && !s.longHops && !s.springs && !s.tips));
    }
    assert.equal(wins,5,t.title);
  }
});
