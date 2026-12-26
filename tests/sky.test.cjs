'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const astra=id('astra'),echo=id('echo'),bast=id('bast');
const special={special:true},block={block:true},light={light:true},jump={jump:true},dash={dash:true};
const trials=[[astra,600,78,25,'dives'],[echo,400,84,23,'phantoms']];
function launch(hero,distance,defense={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f.forEach(p=>p.energy=60);
  step(m,1,special,defense);
  return m;
}

test('Звездопад фиксирует метку, проходит вершину на 42-м шаге и приземляется на 78-м',()=>{
  const m=launch(astra,600);
  const [p,o]=m.f;
  assert.equal(p.dive.x,o.x);
  assert.equal(m.sounds.at(-1),'diveLift');
  step(m,42);
  assert.equal(p.y,216);
  assert.ok(p.x>p.dive.start && p.x<o.x-300);
  assert.equal(m.sounds.at(-1),'diveTurn');
  step(m,35);
  assert.equal(o.hp,100);
  assert.ok(p.y>0 && p.y<20);
  step(m);
  assert.equal(p.y,0);
  assert.equal(p.dive,null);
  assert.ok(Math.abs(o.x-p.x-112)<1e-8);
  assert.equal(o.hp,75);
  assert.equal(o.vy,420);
  assert.equal(m.stats[0].dives,1);
  assert.equal(m.effects.find(e=>e.type==='diveLand').x,o.x);
  assert.deepEqual(m.sounds.slice(-2),['diveLand','crash']);
  assert.ok(p.energy<2);
});

test('Ограничение в 620 единиц до метки и 90 до края удара',()=>{
  for (const d of [620,710,711,1140]) {
    const m=launch(astra,d);
    assert.equal(m.f[0].dive.x-m.f[0].x,620);
    step(m,78);
    assert.equal(m.f[1].hp,d<=710?75:100);
    assert.equal(m.stats[0].dives,Number(d<=710));
    assert.equal(m.stats[0].specials,1);
    assert.ok(m.f[0].energy<2);
  }
});

test('Движение в любую сторону уводит из-под копья без подталкивания обратно к метке',()=>{
  for (const side of [0,1]) for (const key of ['left','right']) {
    const m=duel(side?[0,astra]:[astra,0],600);
    const p=m.f[side],o=m.f[1-side],x=o.x;
    p.energy=60;
    const keys=side?[{[key]:true},special]:[special,{[key]:true}];
    step(m,1,...keys);
    assert.equal(p.dive.x,x);
    keys[side]={};
    step(m,78,...keys);
    assert.equal(m.effects.find(e=>e.type==='diveLand').x,x);
    assert.ok(Math.abs(o.x-x)>200);
    assert.equal(o.hp,100);
    assert.equal(m.stats[side].dives,0);
  }
});

test('Двойник остаётся на месте, пока Эхо отступает на 165 и может начать новую атаку',()=>{
  const m=launch(echo,400);
  const [p,o]=m.f,x=p.x;
  assert.equal(p.phantomX,x);
  assert.equal(m.sounds.at(-1),'phantomStep');
  step(m,18);
  assert.ok(p.x<x && p.x>x-165);
  step(m,18);
  assert.equal(p.x,x-165);
  assert.equal(p.phantom.x,x);
  assert.equal(p.phantom.elapsed,0);
  assert.equal(p.phantomX,null);
  assert.equal(m.sounds.at(-1),'phantomSplit');
  step(m,32);
  assert.equal(p.action,'idle');
  assert.ok(p.phantom);
  step(m,1,light);
  step(m,14);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(o.hp,77);
  assert.equal(p.phantom,null);
  assert.equal(p.action,'light');
  assert.equal(m.effects.find(e=>e.type==='phantomStrike').x,x);
  assert.deepEqual(m.sounds.slice(-2),['phantomStrike','crash']);
  step(m,100);
  assert.equal(m.stats[0].phantoms,1);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].hits,1);
  assert.ok(p.energy<4);
});

test('Выпад иллюзии достигает 540 единиц и не разворачивается за спину',()=>{
  for (const d of [540,541]) {
    const m=launch(echo,d);
    step(m,84);
    assert.equal(m.f[1].hp,d===540?77:100);
    assert.equal(m.stats[0].phantoms,Number(d===540));
  }
  const m=launch(echo,150);
  step(m,36);
  const origin=m.f[0].phantom.x;
  step(m,1,{},dash);
  step(m,47);
  assert.ok(m.f[1].x<origin);
  assert.equal(m.f[1].hp,100);
  assert.equal(m.effects.find(e=>e.type==='phantomStrike').dir,1);
});

test('Удар сбивает замах без возврата энергии, но после разделения двойник действует сам',()=>{
  for (const [hero] of trials) {
    const m=launch(hero,150,light);
    step(m,14);
    assert.equal(m.f[0].action,'hurt');
    assert.equal(m.f[0].dive,null);
    assert.equal(m.f[0].phantomX,null);
    step(m,100);
    assert.equal(m.f[1].hp,100);
    assert.equal(m.stats[0].specials,0);
    assert.ok(!m.sounds.some(s=>s==='diveLand' || s==='phantomStrike'));
    assert.ok(m.f[0].energy<11);
  }
  const m=duel([echo,0],200);
  const [p,o]=m.f;
  p.x=70;o.x=270;p.energy=60;
  step(m,1,special);
  step(m,36);
  assert.equal(p.x,70);
  step(m,1,{},light);
  step(m,14);
  assert.equal(p.hp,92);
  assert.equal(p.action,'hurt');
  assert.ok(p.phantom);
  step(m,40);
  assert.equal(o.hp,77);
  assert.equal(m.stats[0].phantoms,1);
});

test('Блок, парирование, прыжок и рывок не дают очков за попадание',()=>{
  for (const [hero,d,tick,,stat] of trials) {
    for (const [start,input] of [[1,block],[60,block],[34,jump],[tick-1,dash]]) {
      const m=launch(hero,d);
      step(m,start-1);
      step(m,1,{},input);
      step(m,tick-start,{},input===block?block:{});
      const parry=input===block && start===60;
      assert.equal(m.stats[1].parries,Number(parry));
      assert.equal(m.stats[0][stat],0);
      assert.equal(m.f[1].hp,100);
      assert.equal(m.f[0].action==='hurt',parry && hero===astra);
      if (input===block) assert.equal(m.sounds.at(-1),parry?'parry':'block');
    }
  }
});

test('Нельзя заменить активного двойника. Пауза останавливает полёт и задержку выпада',()=>{
  for (const [hero,d,tick] of trials) {
    const m=launch(hero,d);
    step(m,50);
    const p=m.f[0];
    const before=[p.x,p.y,p.time,p.phantom?.elapsed];
    m.freeze=.2;
    step(m,20);
    assert.deepEqual([p.x,p.y,p.time,p.phantom?.elapsed],before);
    while (m.freeze>0) step(m);
    step(m,18);
    const ghost=p.phantom;
    p.energy=100;
    step(m,1,special);
    assert.equal(p.energy,100);
    assert.equal(p.phantom,ghost);
    step(m,tick-69);
    assert.equal(m.stats[0].hits,1);
    assert.equal(m.stats[0].specials,1);
  }
});

test('Зеркальные пикирования симметричны. Два двойника дают одновременный нокаут',()=>{
  for (const d of [100,255,600,710,1140]) {
    const m=launch(astra,d,special,astra);
    for (let i=0;i<100;i++) {
      step(m);
      const [a,b]=m.f;
      assert.ok(Math.abs(a.x+b.x-1280)<1e-8);
      assert.ok(a.x<b.x);
      assert.equal(a.hp,b.hp);
      assert.equal(a.y,b.y);
      assert.equal(a.energy,b.energy);
    }
    assert.deepEqual(m.stats[0],m.stats[1]);
  }
  const m=launch(echo,310,special,echo);
  for (const p of m.f) p.hp=23;
  step(m,84);
  assert.equal(m.winner,-1);
  assert.equal(m.stats[0].phantoms,1);
  assert.deepEqual(m.stats[0],m.stats[1]);
  assert.ok(m.f.every(p=>!p.hp && !p.phantom && !p.chain));
});

test('У обоих краёв арены приёмы попадают один раз против всего состава',()=>{
  for (const [hero,d,tick,damage,stat] of trials) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*d;
    p.energy=60;
    step(m,1,...(side?[{},special]:[special,{}]));
    step(m,tick);
    assert.equal(o.hp,100-damage);
    assert.equal(m.stats[side][stat],1);
    assert.equal(m.stats[side].hits,1);
    assert.equal(m.stats[side].specials,1);
  }
});

test('Девятый урок ждёт удара, испытания сбрасывают счёт и незавершённые атаки',()=>{
  for (const [hero,d,tick,,stat] of trials) {
    const m=duel([hero,0],150,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,180);
    assert.ok(Math.abs(m.f[1].x-m.f[0].x-(hero===astra?560:400))<4);
    step(m,1,special);
    step(m,tick-1);
    assert.equal(m.goal,'power');
    step(m);
    assert.equal(m.lesson,lessons.length);
    const trial=duel([hero,0],d,'storm');
    trial.ai=()=>({});
    step(trial,1,special);
    step(trial,tick);
    assert.equal(trial.stats[0][stat],1);
    trial.reset();
    trial.intro=0;
    assert.equal(trial.stats[0][stat],0);
    step(trial,1,special);
    step(trial,40);
    trial.time=1/120;
    step(trial);
    assert.equal(trial.f[0].dive,null);
    assert.equal(trial.f[0].phantom,null);
    assert.equal(trial.stats[0][stat],0);
  }
});

test('ИИ держит дистанцию, не меняет план мгновенно и выбирает ответ по времени до контакта',()=>{
  const think=(m,r)=>m.ai(m.f[1],m.f[0],1/120,()=>r);
  for (const [hero,d] of trials) {
    const m=duel([0,hero],d);
    m.f[1].energy=60;
    assert.equal(think(m,.6).special,true);
    m.f[1].x=m.f[0].x+850;
    assert.equal(think(m,.6).special,true);
    m.f[1].think=0;
    assert.ok(!think(m,.6).special);
  }
  const sky=launch(astra,600);
  assert.equal(think(sky,.3).right,true);
  step(sky,65);
  sky.f[1].think=0;
  assert.equal(think(sky,.3).block,true);
  const shade=launch(echo,400);
  step(shade,36);
  assert.equal(think(shade,.3).jump,true);
  step(shade,30);
  shade.f[1].think=0;
  assert.equal(think(shade,.3).block,true);
});

test('Баст бережёт щит до разделения и перехватывает выпад иллюзии',()=>{
  const m=launch(echo,115,{},bast);
  const [o,p]=m.f;
  const think=()=>m.ai(p,o,1/120,()=>.1);
  assert.ok(!think().special);
  step(m,36);
  p.think=0;
  const reply=think();
  assert.equal(reply.special,true);
  step(m,1,{},reply);
  step(m,47);
  assert.equal(m.stats[1].catches,1);
  assert.equal(m.stats[0].phantoms,0);
  assert.equal(p.hp,100);
});

test('ИИ за пределами выпада не идёт прямо на клинок, затем возобновляет погоню',()=>{
  const m=launch(echo,560);
  const [o,p]=m.f;
  const decide=()=>m.ai(p,o,1/120,()=>.85);
  m.level=2;
  step(m,36);
  for (let i=0;i<48;i++) step(m,1,{},decide());
  assert.equal(p.hp,100);
  assert.equal(o.phantom,null);
  step(m,1,{},decide());
  assert.equal(decide().left,true);
});
