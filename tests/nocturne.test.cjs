'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');

const id=name=>heroes.findIndex(h=>h.id===name);
const eliza=id('eliza'),grim=id('grim'),bast=id('bast'),kira=id('kira');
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

test('Рой появляется на +36, один раз попадает по пути и исчезает точно на 800',()=>{
  for (const side of [0,1]) for (const gap of [100,134,137,385,500,854,854.1]) {
    const m=start(eliza,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,35);
    assert.equal(p.flock,null);
    step(m);
    assert.equal(p.flock.x,p.x+p.dir*80);
    assert.equal(p.flock.y,108);
    const tick=Math.min(126,36+Math.max(1,Math.ceil((gap-134)/8)));
    step(m,tick-37);
    assert.equal(o.hp,100);
    step(m);
    const hit=gap<=854;
    assert.equal(p.flock,null);
    assert.equal(o.hp,hit?84:100);
    assert.equal(m.stats[side].flocks,Number(hit));
    assert.equal(m.stats[side].drained,0);
    assert.equal(m.sounds.includes('flockHit'),hit);
    assert.equal(m.sounds.includes('flockHeal'),false);
    step(m,120);
    assert.equal(m.stats[side].hits,Number(hit));
  }
});

test('Лечение не превышает 8, недостающее здоровье и фактический урон даже при KO',()=>{
  for (const side of [0,1]) for (const [hp,target,heal] of [[100,100,0],[75,100,8],[97,100,3],[45,5,5],[95,2,2]]) {
    const m=start(eliza,385,{},0,side),p=m.f[side],o=m.f[1-side];
    p.hp=p.trailHp=hp;
    o.hp=target;
    step(m,67);
    assert.equal(p.hp,hp);
    step(m);
    assert.equal(p.hp,hp+heal);
    assert.equal(p.trailHp,p.hp);
    assert.equal(o.hp,Math.max(0,target-16));
    assert.equal(m.stats[side].flocks,1);
    assert.equal(m.stats[side].drained,heal);
    assert.equal(m.sounds.includes('flockHeal'),heal>0);
    assert.equal(m.winner,target<=16?side:null);
  }
});

test('При обмене роями лечение происходит после обоих попаданий и не воскрешает побеждённых',()=>{
  for (const hp of [100,67,17,16,4]) {
    const m=start(eliza,500,special,eliza);
    for (const p of m.f) p.hp=hp;
    step(m,82);
    assert.equal(m.winner,hp<=16?-1:null);
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.equal(m.stats[0].drained,hp<=16?0:8);
    assert.ok(m.f.every(p=>p.hp===(hp<=16?0:hp-8) && p.chain===0 && !p.flock));
  }
  for (const side of [0,1]) {
    const m=start(eliza,500,special,eliza);
    m.f[side].hp=8;
    m.f[1-side].hp=42;
    step(m,82);
    assert.equal(m.winner,1-side);
    assert.equal(m.f[side].hp,0);
    assert.equal(m.f[1-side].hp,34);
  }
});

test('Глыба появляется на +51, поднимается и разбивается на +117 при промахе',()=>{
  for (const side of [0,1]) {
    const m=start(grim,700,{},0,side),p=m.f[side];
    step(m,50);
    assert.equal(p.rock,null);
    step(m);
    const r=p.rock;
    assert.equal(r.start,p.x+p.dir*80);
    assert.equal(r.end,p.x+p.dir*510);
    assert.equal(r.y,170);
    step(m,33);
    assert.ok(Math.abs(r.x-(r.start+r.end)/2)<1e-8);
    assert.ok(Math.abs(r.y-235)<1e-8);
    step(m,32);
    assert.ok(r.y>0 && r.y<15);
    assert.ok(!m.sounds.includes('vaultShatter'));
    step(m);
    assert.equal(r.y,0);
    assert.equal(p.rock,null);
    assert.equal(m.stats[side].rocks,0);
    assert.deepEqual(m.sounds.filter(n=>n.startsWith('vault')),['vaultWind','vaultThrow','vaultShatter']);
  }
});

test('В воздухе глыба наносит 25, при приземлении 14. При прямом попадании осколков нет',()=>{
  for (const side of [0,1]) for (const [gap,tick,damage] of [
    [100,117,0],[353,117,0],[354,100,25],[450,101,25],[500,109,25],
    [549,116,25],[550,117,14],[600,117,14],[655,117,14],[655.1,117,0]
  ]) {
    const m=start(grim,gap,{},0,side),p=m.f[side],o=m.f[1-side];
    step(m,tick-1);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,100-damage,String(gap));
    assert.equal(p.rock,null);
    assert.equal(m.stats[side].rocks,Number(!!damage));
    assert.equal(m.stats[side].directRocks,Number(damage===25));
    assert.equal(m.sounds.includes('vaultHit'),damage===25);
    assert.equal(m.sounds.includes('vaultSplash'),damage===14);
    assert.equal(m.sounds.includes('vaultShatter'),damage!==25);
    step(m,80);
    assert.equal(m.stats[side].hits,Number(!!damage));
  }
});

test('Блок, щит, парирование и рывок гасят рой, глыбу и осколки. Защита не даёт лечения',()=>{
  for (const [hero,d,tick] of [[eliza,385,68],[grim,500,109],[grim,600,117]]) {
    for (const [before,key] of [[tick,guard],[9,guard],[3,dash],[23,special]]) {
      const m=bout(hero,d,key===special?bast:0);
      m.f[0].hp=75;
      for (let i=0;i<=tick;i++) step(m,1,i===0?special:{},i>=tick-before?key:{});
      assert.equal(m.stats[1].parries,Number(before===9));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.stats[0].hits+m.stats[0].rocks+m.stats[0].flocks+m.stats[0].drained,0);
      assert.equal(m.f[0].hp,75);
      assert.equal(m.f[1].hp,100);
      assert.ok(!m.f[0].rock && !m.f[0].flock);
      assert.ok(!m.sounds.includes('flockHeal'));
      step(m,70);
      assert.equal(m.f[1].hp,100);
    }
  }
});

test('Можно прервать подготовку. После броска удар по хозяину не удаляет снаряд',()=>{
  for (const [hero,key,tick] of [[eliza,'flock',36],[grim,'rock',51]]) {
    const stopped=start(hero,170,light);
    step(stopped,100);
    assert.equal(stopped.stats[0].specials,0);
    assert.equal(stopped.f[0][key],null);
    assert.equal(stopped.f[1].hp,100);
    const released=start(hero,500);
    step(released,tick);
    const shot=released.f[0][key];
    assert.ok(shot);
    released.set(released.f[0],'hurt');
    assert.equal(released.f[0][key],shot);
    step(released,80);
    assert.equal(released.stats[0].hits,1);
    assert.equal(released.f[0][key],null);
  }
});

test('Кира проезжает под роем. Через рой и низкие осколки можно перепрыгнуть',()=>{
  const m=start(eliza,500,special,kira);
  m.f[0].hp=75;
  step(m,140);
  assert.equal(m.stats[1].slips,1);
  assert.equal(m.stats[0].flocks+m.stats[0].drained,0);
  for (const [hero,d,tick] of [[eliza,385,68],[grim,600,117]]) {
    const h=start(hero,d);
    step(h,tick-44);
    step(h,1,{},jump);
    step(h,150);
    assert.equal(h.f[1].hp,100);
    assert.equal(h.stats[0].hits,0);
  }
});

test('Подсказка глыбы, точка удара у обеих стен и реальное попадание совпадают',()=>{
  const source=['data.js','combat.js'].map(f=>readFileSync(join(__dirname,'..',f),'utf8')).join('\n');
  const {vaultForecast,vaultPath}=runInNewContext(source+'\n;({vaultForecast,vaultPath})');
  for (const side of [0,1]) for (const gap of [100,250,353,354,500,549,550,655,656]) {
    for (const wall of [false,true]) {
      const m=bout(grim,gap,0,side),p=m.f[side],o=m.f[1-side];
      if (wall) {
        o.x=side?70:1210;
        p.x=o.x-gap*p.dir;
      }
      const path=vaultPath(p.x,p.dir);
      const forecast=vaultForecast(path,o);
      assert.equal(path.progress,0);
      assert.equal(path.elapsed,0);
      step(m,1,...(side?[{},special]:[special,{}]));
      step(m,51);
      assert.ok(p.rock.start>=70 && p.rock.end<=1210);
      assert.equal(p.rock.end,path.end);
      const delay=forecast?Math.round(forecast.delay*120):66;
      step(m,delay-1);
      assert.equal(o.hp,100);
      step(m);
      assert.equal(m.stats[side].rocks,Number(!!forecast));
      assert.equal(o.hp,!forecast?100:forecast.direct?75:86);
      if (wall && gap<=510) assert.equal(o.hp,75);
    }
  }
});

test('Зеркальные броски не дают преимущества стороне. При нокауте оставшиеся снаряды исчезают',()=>{
  for (const hero of [grim,eliza]) for (const gap of [175,450,600,950]) {
    const m=start(hero,gap,special,hero);
    step(m,150);
    assert.equal(m.f[0].hp,m.f[1].hp);
    assert.deepEqual(m.stats[0],m.stats[1]);
    if (gap===175) assert.ok(m.sounds.includes('clash'));
  }
  for (const side of [0,1]) {
    const m=start(eliza,500,special,grim,side);
    m.f[1-side].hp=16;
    step(m,81);
    assert.ok(m.f[1-side].rock);
    step(m);
    assert.equal(m.winner,side);
    assert.ok(m.f.every(p=>!p.flock && !p.rock));
    step(m,110);
    assert.equal(m.f[side].hp,100);
  }
});

test('Девятый урок, выбор момента для лечения и разумная защита от разных частей броска',()=>{
  for (const [hero,d] of [[eliza,500],[grim,400]]) {
    const practice=duel([hero,0],d,'training');
    practice.lesson=lessons.findIndex(l=>l.goal==='power');
    step(practice,1,special);
    step(practice,130);
    assert.equal(practice.lesson,lessons.length);
    assert.equal(practice.stats[0].hits,1);
  }
  for (const [hero,d,hp,roll,cast] of [[eliza,500,100,.13,false],[eliza,500,76,.13,true],
    [grim,500,100,.5,true],[grim,300,100,.5,false],[grim,600,100,.5,false]]) {
    const m=bout(hero,d),[p,o]=m.f;
    p.hp=hp;
    assert.equal(!!m.ai(p,o,1/120,()=>roll).special,cast);
  }
  for (const [hero,d,at,defense] of [[eliza,385,36,'jump'],[grim,500,61,'block'],[grim,600,69,'jump']]) {
    const m=start(hero,d),[p,o]=m.f;
    step(m,at-1);
    assert.equal(m.canIntercept(o,p,d),false);
    step(m);
    assert.equal(m.canIntercept(o,p,d),true);
    assert.ok(m.ai(o,p,1/120,()=>.15)[defense]);
  }
});

test('Замок. Условия звёзд, 75 здоровья только в третьем бою и сброс после раунда',()=>{
  const source=readFileSync(join(__dirname,'..','data.js'),'utf8');
  const route=runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="nocturne")');
  assert.equal(route.title,'Полуночный замок');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['bats','ruins','drain']);
  const healthy=start(eliza,385);
  step(healthy,68);
  assert.ok(route.stages[0].earned(healthy));
  assert.ok(!route.stages[2].earned(healthy));
  for (const t of route.stages) {
    const ids=[id(t.player),id(t.enemy)],arena=arenas.findIndex(a=>a.id===t.stage);
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    const hp=t.id==='drain'?75:100;
    let wins=0;
    for (let seed=1;seed<=20 && wins<5;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,t);
      let choice=seed;
      const ai=m.ai.bind(m);
      const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,rng);
      while (m.intro>0) step(m);
      assert.equal(m.f[0].hp,hp);
      assert.equal(m.f[0].trailHp,hp);
      assert.equal(m.f[1].hp,100);
      assert.ok(m.f.every(p=>p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++) step(m,1,i===0?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      m.reset();
      assert.equal(m.f[0].hp,hp);
      assert.equal(m.f[0].trailHp,hp);
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.flocks && !s.drained && !s.rocks && !s.directRocks));
    }
    assert.equal(wins,5,t.title);
  }
});
