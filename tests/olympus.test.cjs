'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const rhea=id('rhea'),minos=id('minos'),bast=id('bast'),atlas=id('atlas');
const special={special:true},block={block:true},jump={jump:true},dash={dash:true},light={light:true};
function bout(hero,gap,enemy=0,side=0) {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap);
  m.f[0].energy=m.f[1].energy=60;
  return m;
}
function input(m,side,n,a={},b={}) {
  step(m,n,...(side?[b,a]:[a,b]));
}
function follow(m,tick=60,side=0) {
  input(m,side,1,special);
  step(m,tick-1);
  input(m,side,1,special);
}

test('Громовержец фиксирует центр на +18, копьё взлетает на +30, столб бьёт на +78',()=>{
  for (const side of [0,1]) for (const gap of [100,760,818,819,895,896,1140]) {
    const m=bout(rhea,gap,0,side),p=m.f[side],o=m.f[1-side];
    input(m,side,1,special);
    step(m,17);
    assert.equal(p.javelinX,null);
    step(m);
    const mark=p.x+p.dir*Math.min(gap,760);
    assert.equal(p.javelinX,mark);
    assert.equal(m.sounds.at(-1),'javelinMark');
    step(m,12);
    assert.equal(m.sounds.at(-1),'javelinThrow');
    step(m,47);
    assert.equal(p.javelinX,mark);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(p.javelinX,null);
    const damage=gap<=818?25:gap<=895?16:0;
    assert.equal(o.hp,100-damage);
    assert.equal(m.stats[side].javelins,Number(!!damage));
    assert.equal(m.stats[side].centers,Number(damage===25));
    assert.equal(m.sounds.includes('javelinCenter'),damage===25);
    assert.equal(m.sounds.includes('javelinEdge'),damage===16);
    assert.ok(m.effects.some(e=>e.type==='javelinBolt' && e.x===mark));
  }
});

test('Метка не следует за соперником. Обе кромки и шаг движения на тике прицеливания',()=>{
  for (const side of [0,1]) for (const delta of [-136,-135,-59,-58,58,59,135,136]) {
    const m=bout(rhea,500,0,side),p=m.f[side],o=m.f[1-side];
    input(m,side,1,special);
    step(m,17);
    const x=o.x;
    input(m,side,1,{},side?{right:true}:{left:true});
    assert.equal(p.javelinX,x);
    assert.notEqual(o.x,x);
    o.x=x+delta;
    step(m,60);
    assert.equal(o.hp,Math.abs(delta)<=58?75:Math.abs(delta)<=135?84:100);
  }
});

test('Топот бьёт перед собой до 260. Даже после промаха волна идёт до 620, один раз и за ту же энергию',()=>{
  for (const side of [0,1]) for (const gap of [100,215,260,261,520,620,621]) {
    const m=bout(minos,gap,0,side),p=m.f[side],o=m.f[1-side];
    input(m,side,1,special);
    step(m,35);
    assert.equal(o.hp,100);
    step(m);
    assert.equal(o.hp,gap<=260?87:100);
    assert.equal(p.tempoPhase,1);
    assert.equal(m.stats[side].stomps,Number(gap<=260));
    while (m.freeze>0) step(m);
    step(m,6);
    assert.equal(p.tempoReady,true);
    assert.equal(m.sounds.at(-1),'stompReady');
    input(m,side,1,special);
    assert.equal(p.tempoQueued,true);
    assert.equal(p.tempoReady,false);
    step(m,64);
    assert.equal(p.aftershock,null);
    step(m);
    assert.equal(p.tempoPhase,2);
    assert.equal(p.aftershock.x,p.x+60*p.dir);
    assert.equal(p.aftershock.end,p.x+560*p.dir);
    assert.ok(Math.abs(p.energy-109*.02)<1e-8);
    if (gap===520) {
      step(m,31);
      assert.equal(o.hp,100);
      assert.equal(p.aftershock.x,p.x+447.5*p.dir);
      step(m);
      assert.equal(o.hp,83);
    }
    step(m,100);
    assert.equal(p.aftershock,null);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].aftershocks,Number(gap<=620));
    assert.equal(o.hp,gap<=260?70:gap<=620?83:100);
    assert.equal(m.sounds.filter(s=>s==='stompHit').length,m.stats[side].hits);
  }
});

test('×2: только новое нажатие на +42..96. Удержание с первого тика, хитстоп и запоздалый ввод',()=>{
  for (const side of [0,1]) for (const tick of [41,42,96,97]) {
    const m=bout(minos,520,0,side),p=m.f[side];
    follow(m,tick,side);
    p.energy=100;
    const queued=tick===42||tick===96;
    assert.equal(p.tempoQueued,queued);
    input(m,side,200,special);
    assert.equal(m.stats[side].aftershocks,Number(queued));
    assert.equal(m.stats[side].specials,1);
    assert.equal(p.action,'idle');
    assert.equal(p.tempoPhase,0);
    const frozen=bout(minos,520,0,side);
    input(frozen,side,1,special);
    step(frozen,tick);
    frozen.freeze=.05;
    input(frozen,side,1,special);
    assert.equal(frozen.f[side].tempoQueued,queued);
    input(frozen,side,160,special);
    assert.equal(frozen.stats[side].aftershocks,Number(queued));
  }
  for (const held of [false,true]) {
    const m=bout(minos,215);
    step(m,1,special);
    step(m,36,held?special:{});
    assert.ok(m.freeze>0);
    step(m,170,special);
    assert.equal(m.f[1].hp,87);
    assert.equal(m.stats[0].aftershocks,0);
    assert.ok(!m.sounds.includes('stompSecond'));
  }
});

test('Тап на последнем видимом ×2 проходит и у Миноса, и у Зара. Закрытие не повторяет сигнал в хитстопе',()=>{
  for (const [hero,end,cue] of [[minos,96,'stompReady'],[id('zar'),102,'tempoCue']]) {
    for (const side of [0,1]) for (const late of [false,true]) {
      const m=bout(hero,400,0,side),p=m.f[side];
      input(m,side,1,special);
      step(m,end-1);
      assert.ok(p.tempoReady);
      if (late) {
        step(m);
        assert.equal(p.tempoReady,false);
        m.freeze=.02;
        while (m.freeze>0) step(m);
        assert.equal(p.tempoReady,false);
      }
      input(m,side,1,special);
      assert.equal(p.tempoQueued,!late);
      assert.equal(p.tempoReady,false);
      assert.equal(m.sounds.filter(s=>s===cue).length,1);
      step(m,80);
      assert.equal(m.stats[side].hits,Number(!late));
    }
  }
});

test('Блок, парирование, щит Баста и рывок спасают. Перепрыгнуть можно только наземные удары',()=>{
  for (const [hero,gap,tick] of [[rhea,520,78],[minos,215,36],[minos,520,140]]) {
    for (const [left,key] of [[tick,block],[8,block],[3,dash],[20,jump],[21,special]]) {
      const m=bout(hero,gap,key===special?bast:0);
      for (let i=0;i<=tick;i++)
        step(m,1,i===0 || (tick===140 && i===60)?special:{},
          i===tick-left || (i>tick-left && key===block)?key:{});
      const hit=hero===rhea && key===jump;
      assert.equal(m.f[1].hp,hit?75:100);
      assert.equal(m.stats[0].hits,Number(hit));
      assert.equal(m.stats[1].parries,Number(left===8));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.equal(m.stats[1].catches,Number(key===special));
      if (left===8) assert.equal(m.f[0].action==='hurt',tick===36);
      step(m,70);
      assert.equal(m.stats[0].hits,Number(hit));
    }
  }
  const m=bout(minos,215);
  step(m,1,special);
  step(m,59);
  step(m,1,special,block);
  step(m,110,{},block);
  assert.equal(m.f[1].hp,87);
  assert.equal(m.stats[0].aftershocks,0);
});

test('Срыв замаха, прерывание после первого удара и независимость запущенной волны',()=>{
  for (const hero of [minos,rhea]) {
    const m=bout(hero,165);
    step(m,1,special,light);
    step(m,120);
    assert.equal(m.f[0].hp,92);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].specials,0);
  }
  const counter=bout(minos,150);
  follow(counter);
  step(counter,90,{},light);
  assert.ok(counter.f[0].hp<100);
  assert.ok(!counter.sounds.includes('stompSecond'));
  const r=bout(rhea,520);
  step(r,1,special);
  step(r,77);
  assert.ok(r.f[0].javelinX);
  r.hit(r.f[1],r.f[0],{damage:5,push:100});
  assert.equal(r.f[0].javelinX,null);
  step(r,60);
  assert.equal(r.f[1].hp,100);
  for (const tick of [107,108]) {
    const m=bout(minos,520);
    follow(m);
    step(m,tick-60);
    m.hit(m.f[1],m.f[0],{damage:5,push:100});
    step(m,70);
    assert.equal(m.f[1].hp,tick===107?100:83);
    assert.equal(m.f[0].aftershock,null);
  }
});

test('Столкновения вблизи, зеркальная ничья волнами на +140 и очистка у обеих стен',()=>{
  for (const hero of [minos,rhea]) {
    const same=bout(hero,210,hero);
    step(same,1,special,special);
    step(same,125);
    assert.ok(same.sounds.includes('clash'));
    assert.deepEqual(same.stats[0],same.stats[1]);
    for (const side of [0,1]) {
      const m=bout(hero,520,0,side),p=m.f[side],o=m.f[1-side];
      o.x=side?70:1210;
      p.x=o.x-p.dir*520;
      o.hp=16;
      if (hero===minos) follow(m,60,side);
      else input(m,side,1,special);
      step(m,81);
      assert.equal(m.winner,side);
      assert.ok(m.f.every(f=>!f.aftershock && f.javelinX==null && !f.tempoQueued));
      assert.equal(m.stats[side].hits,1);
    }
  }
  const m=bout(minos,520,minos);
  m.f.forEach(f=>f.hp=17);
  step(m,1,special,special);
  step(m,59);
  step(m,1,special,special);
  step(m,80);
  assert.equal(m.winner,-1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.equal(m.stats[0].aftershocks,1);
  assert.ok(m.f.every(f=>f.hp===0 && !f.chain && !f.aftershock));
});

test('Девятый урок требует удара молнии или именно второй волны',()=>{
  for (const hero of [rhea,minos]) {
    const m=duel([hero,0],215,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,59);
    assert.equal(m.goal,'power');
    if (hero===minos) {
      assert.equal(m.stats[0].stomps,1);
      step(m,1,special);
    }
    step(m,110);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0].centers,Number(hero===rhea));
    assert.equal(m.stats[0].aftershocks,Number(hero===minos));
  }
});

test('ИИ уходит с метки, не возвращается до вспышки и распознаёт повторный Топот',()=>{
  const escape=bout(rhea,520,atlas),[a,b]=escape.f;
  escape.level=2;
  step(escape,1,special);
  step(escape,18);
  const leave=escape.ai(b,a,1/120,()=>.2);
  assert.ok(leave.right);
  for (let i=0;i<55;i++) step(escape,1,{},escape.ai(b,a,1/120,()=>.2));
  assert.ok(Math.abs(b.x-a.javelinX)>135);
  for (let i=0;i<5;i++) {
    const intent=escape.ai(b,a,1/120,()=>.2);
    assert.ok(!intent.left);
    step(escape,1,{},intent);
  }
  assert.equal(b.hp,100);

  const defend=bout(minos,520,bast),[p,o]=defend.f;
  follow(defend);
  step(defend,31);
  assert.equal(defend.canIntercept(o,p,520),false);
  step(defend,2);
  assert.equal(defend.canIntercept(o,p,520),true);
  assert.equal(defend.ai(o,p,1/120,()=>.2).jump,true);
  step(defend,15);
  assert.ok(p.aftershock);
  assert.equal(defend.canIntercept(o,p,520),true);
  step(defend,1,{},special);
  step(defend,31);
  assert.equal(defend.stats[1].catches,1);
  const missed=bout(minos,520,bast);
  step(missed,1,special);
  step(missed,94);
  assert.equal(missed.canIntercept(missed.f[1],missed.f[0],520),false);
});

test('Оба ИИ способны начать атаку и попасть в цель, Минос сам отпускает кнопку перед повтором',()=>{
  for (const hero of [rhea,minos]) {
    const m=bout(hero,520),[p,o]=m.f;
    const taps=[];
    let held=false;
    for (let i=0;i<=145;i++) {
      const action=m.ai(p,o,1/120,()=>.2);
      if (action.special && !held) taps.push(i);
      held=!!action.special;
      step(m,1,action);
    }
    assert.equal(taps[0],0);
    assert.equal(taps.length,hero===rhea?1:2);
    if (hero===minos) assert.ok(taps[1]>=42 && taps[1]<=96);
    assert.equal(o.hp,hero===rhea?75:83);
  }
});

test('Все три звезды доступны на Новичке с полным здоровьем и обычной энергией',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','data.js'),'utf8');
  const route=require('node:vm').runInNewContext(src+'\ntrialRoutes.find(r=>r.id==="olympus")');
  assert.equal(route.title,'Гроза Олимпа');
  assert.deepEqual(Array.from(route.stages,t=>t.id),['bolt','tremor','aftershock']);
  for (const t of route.stages) {
    const arena=arenas.findIndex(a=>a.id===t.stage);
    const ids=[id(t.player),id(t.enemy)];
    assert.ok(arena>=0 && ids.every(i=>i>=0));
    const second=t.id==='aftershock';
    const opener=bout(ids[0],t.startGap,ids[1]);
    step(opener,1,special);
    step(opener,160);
    assert.equal(t.earned(opener),!second);
    let wins=0;
    for (let seed=1;seed<=20 && wins<3;seed++) {
      const m=new Match('storm',ids,arena,0,()=>{},null,t);
      let choice=seed;
      const ai=m.ai.bind(m);
      const rng=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
      m.ai=(p,o,dt)=>ai(p,o,dt,rng);
      while (m.intro>0) step(m);
      assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
      for (let i=0;i<12000 && !m.outro;i++)
        step(m,1,i===0 || (second && i===60)?special:i>=9?light:{});
      if (m.winner===0 && t.earned(m)) wins++;
      m.reset();
      assert.ok(!t.earned(m));
      assert.ok(m.stats.every(s=>!s.javelins && !s.centers && !s.stomps && !s.aftershocks));
    }
    assert.equal(wins,3,t.title);
  }
});
