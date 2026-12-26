'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {Match,duel,step,heroes,arenas,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const mira=id('mira'),ruby=id('ruby'),bast=id('bast');
const special={special:true},light={light:true},jump={jump:true},block={block:true},dash={dash:true};
function bout(hero,gap,enemy=0,side=0,mode='versus') {
  const m=duel(side?[enemy,hero]:[hero,enemy],gap,mode);
  for (const p of m.f) p.energy=60;
  return m;
}
function press(m,side=0,reply={}) {
  step(m,1,...(side?[reply,special]:[special,reply]));
}

test('Пыльца замедляется у цели, летит без наведения и взрывается через 48 активных тактов',()=>{
  for (const side of [0,1]) for (const escape of [true,false]) {
    const m=bout(mira,440,0,side),p=m.f[side],o=m.f[1-side];
    press(m,side);
    step(m,29);
    assert.ok(!p.pollen && !p.pollenReady);
    step(m);
    const r=p.pollen;
    assert.equal(r.x,p.x+80*p.dir);
    assert.equal(r.y,100);
    assert.ok(p.pollenReady);
    step(m,47);
    assert.ok(!r.primed);
    assert.equal(Math.abs(r.x-o.x),125);
    step(m);
    assert.ok(r.primed);
    assert.equal(r.timer,0);
    const x=o.x;
    const retreat={dash:true,dashDirection:p.dir};
    step(m,47,...(escape?(side?[retreat,{}]:[{},retreat]):[]));
    assert.equal(o.hp,100);
    assert.equal(Math.abs(r.x-x),2.5);
    step(m);
    assert.equal(r.x,x);
    assert.equal(o.hp,escape?100:83);
    assert.equal(m.stats[side].pollens,Number(!escape));
    assert.equal(m.stats[side].manualPollens,0);
    assert.ok(!p.pollen && !p.pollenReady);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('pollen')),['pollenWind','pollenLaunch',
      'pollenPrime','pollenBurst',...(escape?[]:['pollenHit'])]);
  }
});

test('Повторный тап взрывает облако в видимой точке. Границы 150 и 65, последний такт перед автовзрывом',()=>{
  for (const side of [0,1]) for (const shown of [71,72,78,99,100,110,125]) {
    const m=bout(mira,440,0,side),p=m.f[side],o=m.f[1-side];
    press(m,side);
    step(m,shown);
    const x=p.pollen.x,hit=shown>=72,core=shown>=100;
    assert.ok(p.pollenReady);
    press(m,side);
    assert.equal(o.hp,core?71:hit?78:100);
    assert.equal(m.stats[side].manualPollens,Number(hit));
    assert.equal(m.stats[side].pollenCores,Number(core));
    assert.ok(!p.pollen && !p.pollenReady && !p.pollenQueued);
    assert.equal(m.effects.find(e=>e.type===(core?'pollenGold':'pollenPop')).x,x);
    step(m,80);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].hits,Number(hit));
    assert.ok(!m.sounds.includes('pollenBurst'));
  }
});

test('Долгое удержание не считается вторым тапом. Быстрое нажатие в хитстопе учитывается один раз',()=>{
  for (const side of [0,1]) for (const held of [false,true]) {
    const m=bout(mira,440,0,side),p=m.f[side];
    const buttons=side?[{},special]:[special,{}];
    press(m,side);
    step(m,110,...(held?buttons:[]));
    const x=p.pollen.x;
    m.freeze=4/120;
    press(m,side);
    assert.equal(p.pollenQueued,!held);
    step(m,3,...(held?buttons:[]));
    assert.equal(p.pollen.x,x);
    step(m,80,...(held?buttons:[]));
    assert.equal(m.f[1-side].hp,held?83:71);
    assert.equal(m.stats[side].specials,1);
    assert.equal(m.stats[side].manualPollens,Number(!held));
  }
});

test('Дальний предел и стены. Удары до выпуска сбивают замах, после выпуска облако независимо',()=>{
  for (const side of [0,1]) {
    for (const d of [870,870.01]) {
      const m=bout(mira,d,0,side);
      press(m,side);
      step(m,157);
      assert.ok(m.f[side].pollen);
      step(m);
      assert.equal(m.stats[side].pollens,Number(d===870));
      assert.ok(!m.f[side].pollen);
    }
    const wall=bout(mira,100,0,side),p=wall.f[side],o=wall.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-100*p.dir;
    press(wall,side);
    step(wall,77);
    assert.equal(p.pollen.x,o.x);
    assert.equal(o.hp,100);
    step(wall);
    assert.equal(o.hp,83);
  }
  for (const hero of [mira,ruby]) {
    const m=bout(hero,175);
    press(m,0,light);
    step(m,160);
    assert.equal(m.stats[0].specials,0);
    assert.equal(m.f[1].hp,100);
  }
  const late=bout(mira,440);
  press(late);
  step(late,63);
  late.hit(late.f[1],late.f[0],{damage:8,push:0});
  step(late,90);
  assert.equal(late.stats[0].pollens,1);
});

test('Рога пробивают блок. Смена сторон без скачков в центре и у обеих стен, урон только при падении',()=>{
  for (const side of [0,1]) for (const wall of ['near','far','middle']) for (const gap of [100,175,245]) {
    const m=bout(ruby,gap,0,side),p=m.f[side],o=m.f[1-side],dir=p.dir;
    if (wall==='near') p.x=side?1210:70;
    if (wall==='far') p.x=(side?70:1210)-gap*dir;
    o.x=p.x+gap*dir;
    press(m,side,block);
    step(m,44,...(side?[block,{}]:[{},block]));
    assert.ok(!p.grapple);
    step(m,1,...(side?[block,{}]:[{},block]));
    assert.ok(p.grapple?.antler && p.grapple===o.grabbed);
    assert.equal(o.label,'ПРОБОЙ');
    for (let i=1;i<=60;i++) {
      const {x,y}=o,carrier=p.x;
      step(m);
      assert.ok(Math.abs(p.x-carrier)<6 && Math.abs(o.x-x)<10 && Math.abs(o.y-y)<15);
      assert.ok(m.f.every(f=>f.x>=70 && f.x<=1210 && f.y>=0));
      if (i<60) {
        assert.equal(o.hp,100);
        assert.equal(m.stats[side].antlers,0);
      }
      if (i===30) {
        assert.equal(o.y,215);
        assert.equal(p.dir,-dir);
        assert.equal(p.grapple.progress,.5);
      }
    }
    assert.equal(o.hp,76);
    assert.equal(o.x,p.x-210*dir);
    assert.equal(o.dir,dir);
    assert.equal(o.y,0);
    assert.ok(!p.grapple && !o.grabbed && p.grappleLanded);
    assert.equal(m.stats[side].antlers,1);
    assert.equal(m.stats[side].grapples,0);
    assert.deepEqual(m.sounds.filter(s=>s.startsWith('antler')),
      ['antlerWind','antlerReach','antlerCatch','antlerLift','antlerSlam']);
  }
});

test('Рывок, парирование, щит и прыжок от обоих приёмов. Блок гасит пыльцу',()=>{
  for (const [hero,gap,tick] of [[mira,440,126],[ruby,175,45]]) {
    for (const [left,key] of [[20,block],[3,dash],[32,jump],[27,special]]) {
      const m=bout(hero,gap,key===special?bast:0);
      press(m);
      step(m,tick-left-1);
      step(m,1,{},key);
      step(m,left,{},key===block?block:{});
      assert.equal(m.f[1].hp,100);
      assert.equal(m.stats[0].hits,0);
      assert.equal(m.stats[1].catches,Number(key===special));
      assert.equal(m.stats[1].parries,Number(key===block));
      assert.equal(m.stats[1].dodges,Number(key===dash));
      assert.ok(!m.f[0].grapple && !m.f[1].grabbed);
      if (key===block) assert.equal(m.f[0].action==='hurt',hero===ruby);
    }
  }
  const miss=bout(ruby,245.1);
  press(miss);
  step(miss,110);
  assert.ok(!miss.sounds.includes('antlerCatch'));
  const guard=bout(mira,440);
  press(guard,0,block);
  step(guard,109,{},block);
  press(guard,0,block);
  assert.equal(guard.f[1].hp,100);
  assert.equal(guard.stats[0].manualPollens,0);
  assert.ok(guard.sounds.includes('block'));
});

test('Встречные рога, отмена подброса, одновременный нокаут облаками и сброс действий',()=>{
  const same=bout(ruby,245,ruby);
  press(same,0,special);
  step(same,130);
  assert.ok(same.sounds.includes('clash'));
  assert.deepEqual(same.stats[0],same.stats[1]);
  for (const time of [false,true]) {
    const m=bout(ruby,175),[p,o]=m.f;
    press(m);
    step(m,75);
    assert.equal(p.grapple.progress,.5);
    if (time) m.time=1/120;
    else m.hit(o,p,{damage:8,push:0});
    step(m,65);
    assert.ok(!p.grapple && !o.grabbed);
    assert.equal(m.stats[0].antlers,0);
    assert.equal(o.hp,100);
  }
  const ko=bout(mira,440,mira);
  ko.f.forEach(p=>p.hp=29);
  press(ko,0,special);
  step(ko,109);
  press(ko,0,special);
  assert.equal(ko.winner,-1);
  assert.deepEqual(ko.stats[0],ko.stats[1]);
  assert.ok(ko.f.every(p=>!p.pollen && !p.pollenDown && !p.pollenReady && !p.pollenQueued));
  ko.reset();
  assert.ok(ko.f.every(p=>p.hp===100 && !p.pollen));
});

test('Оба бойца проходят девятый урок. Повтор манекена сохраняет второе нажатие Мирабель',()=>{
  for (const [hero,gap,tick] of [[mira,560,150],[ruby,175,105]]) {
    const m=bout(hero,gap,0,0,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    press(m);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
  }
  for (const held of [true,false]) {
    const m=bout(mira,160,mira,0,'training');
    m.startDrill('recording');
    press(m);
    step(m,59,held?special:{});
    press(m);
    for (let i=0;i<750 && m.recordPhase!=='play';i++) step(m);
    assert.equal(m.recordPhase,'play');
    step(m,110);
    assert.equal(m.stats[1].pollens,1);
    assert.equal(m.stats[1].pollenCores,Number(!held));
  }
});

test('ИИ выбирает взрыв после замедления, замечает угрозу и реагирует на рога',()=>{
  const bot=bout(mira,440),[p,o]=bot.f;
  const taps=[];
  for (let tick=0;tick<130;tick++) {
    const input=bot.ai(p,o,1/120,()=>.15);
    if (input.special) taps.push(tick);
    step(bot,1,input);
  }
  assert.equal(taps.length,2);
  assert.equal(taps[0],0);
  assert.ok(taps[1]>78 && taps[1]<126);
  assert.equal(bot.stats[0].manualPollens,1);
  const cloud=bout(mira,440),[caster,target]=cloud.f;
  press(cloud);
  step(cloud,77);
  assert.ok(!cloud.canIntercept(target,caster,440));
  step(cloud);
  assert.ok(cloud.canIntercept(target,caster,440));
  assert.ok(cloud.ai(target,caster,1/120,()=>.1).jump);
  target.x+=160;
  assert.ok(!cloud.canIntercept(target,caster,600));
  const horns=bout(ruby,168),[carrier,victim]=horns.f;
  step(horns,1,{},block);
  assert.ok(horns.ai(carrier,victim,1/120,()=>.6).special);
  press(horns);
  step(horns,14);
  assert.ok(horns.ai(victim,carrier,1/120,()=>.1).jump);
});

const source=readFileSync(join(__dirname,'..','data.js'),'utf8');
const route=runInNewContext(source+'\ntrialRoutes.find(r=>r.id==="bloom")');
function openTrial(trial,level,seed) {
  const ids=[id(trial.player),id(trial.enemy)],arena=arenas.findIndex(a=>a.id===trial.stage);
  assert.ok(arena>=0 && ids.every(i=>i>=0));
  const m=new Match('storm',ids,arena,level,()=>{},null,trial);
  let choice=seed;
  const ai=m.ai.bind(m);
  const random=()=>((choice=(Math.imul(choice,1664525)+1013904223)>>>0)/4294967296);
  m.ai=(p,o,dt)=>ai(p,o,dt,random);
  while (m.intro>0) step(m);
  assert.ok(m.f.every(p=>p.hp===100 && p.energy===60));
  return m;
}

test('Сад великанов. Все три звезды доступны с первой атаки на Новичке, автовзрыв не даёт последнюю',t=>{
  assert.equal(route.title,'Сад великанов');
  assert.deepEqual(Array.from(route.stages,s=>s.id),['bud','horn','blossom']);
  const plain=bout(mira,440);
  press(plain);
  step(plain,126);
  assert.ok(route.stages[0].earned(plain));
  assert.ok(!route.stages[2].earned(plain));
  for (const trial of route.stages) {
    let wins=0;
    for (let seed=1;seed<=20;seed++) {
      const m=openTrial(trial,0,seed);
      for (let i=0;i<12000 && !m.outro;i++) {
        step(m,1,i===0 || (trial.id==='blossom' && i===110)?special:i>=9?light:{});
        if (i===130) assert.ok(trial.earned(m),trial.id);
      }
      if (m.winner===0 && trial.earned(m)) wins++;
      m.reset();
      assert.ok(!trial.earned(m));
      assert.ok(m.stats.every(s=>!s.pollens && !s.manualPollens && !s.pollenCores && !s.antlers));
      assert.ok(m.f.every(p=>!p.pollen && !p.pollenQueued && !p.grabbed && !p.grapple));
    }
    t.diagnostic(trial.id+' · '+wins+'/20');
    assert.ok(wins>=5,trial.title);
  }
});

// BLOOM_BALANCE=1 node --test tests/bloom.test.cjs repeats the six tactics
// over the same 20 seeds on each difficulty. Win rates are informational.
test('Цветение. Противник отвечает после взрыва, слишком ранний и поздний тапы не дают звезду',t=>{
  const trial=route.stages[2],full=process.env.BLOOM_BALANCE==='1',runs=full?20:1;
  const tactics=[[110,'light'],[110,'heavy'],[110,'mixed'],[55,'light'],[150,'mixed'],[110,'idle']];
  for (const level of [0,1,2]) for (const [tap,kind] of tactics) {
    let wins=0,replies=0,damage=0;
    for (let seed=1;seed<=runs;seed++) {
      const m=openTrial(trial,level,seed);
      for (let i=0;i<12000 && !m.outro;i++) {
        const key=kind==='mixed' ? (i%180<100?'light':'heavy'):kind;
        step(m,1,i===0 || i===tap ? special:i<9 || key==='idle'?{}:{[key]:true});
      }
      assert.ok(m.outro);
      assert.equal(trial.earned(m),tap===110);
      if (kind==='idle') assert.equal(m.winner,1);
      if (m.winner===0) wins++;
      if (m.stats[1].hits>0) replies++;
      damage+=100-m.f[0].hp;
    }
    if (level>0) assert.ok(replies>0);
    if (full) t.diagnostic([level,tap,kind,'wins='+wins,'replies='+replies,'damage='+damage/runs].join(' '));
  }
});
