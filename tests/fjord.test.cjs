'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {duel,step,heroes,lessons}=require('./sim.cjs');
const id=name=>heroes.findIndex(h=>h.id===name);
const siv=id('siv'),ulf=id('ulf'),bast=id('bast');
const special={special:true},light={light:true},heavy={heavy:true};
const block={block:true},jump={jump:true},dash={dash:true};
function start(hero,distance,reply={},enemy=0) {
  const m=duel([hero,enemy],distance);
  m.f[0].energy=60;
  if (reply.special) m.f[1].energy=60;
  step(m,1,special,reply);
  return m;
}

test('Гарпун вылетает на +36, цепляет на +69 и подтягивает за 24 шага без учёта паузы',()=>{
  const m=start(siv,600);
  const [p,o]=m.f;
  assert.equal(m.sounds.at(-1),'harpoonWind');
  step(m,35);
  assert.equal(p.harpoon,null);
  step(m);
  assert.equal(p.harpoon.x,p.x+75);
  assert.equal(p.harpoon.y,94);
  step(m,32);
  assert.equal(p.harpoon.x,p.x+75+32*15);
  assert.equal(o.hp,100);
  step(m);
  assert.equal(o.hp,86);
  assert.ok(p.harpoon.hooked);
  assert.equal(p.harpoon.x,o.x);
  assert.equal(m.stats[0].harpoons,0);
  step(m,7);
  assert.equal(p.harpoon.elapsed,0);
  assert.equal(o.x-p.x,600);
  step(m,1,light);
  for (let i=1;i<23;i++) {
    const x=o.x;
    step(m);
    assert.ok(o.x<x && o.x-p.x>155);
    assert.equal(p.harpoon.x,o.x);
    assert.equal(m.stats[0].harpoons,0);
  }
  step(m);
  assert.equal(p.harpoon,null);
  assert.equal(o.x-p.x,155);
  assert.equal(m.stats[0].harpoons,1);
  assert.equal(m.stats[0].hookHits,0);
  assert.equal(o.hp,86);
  assert.deepEqual(m.sounds.filter(s=>s.startsWith('harpoon')),
    ['harpoonWind','harpoonThrow','harpoonHook','harpoonReel']);
  step(m,22);
  assert.equal(p.action,'light');
  assert.equal(o.hp,86);
  step(m);
  assert.equal(o.hp,78);
  assert.equal(m.stats[0].hookHits,1);
  assert.equal(m.stats[0].specials,1);
  assert.equal(m.stats[0].best,2);
  step(m,110,light);
  assert.ok(m.stats[0].hits>2);
  assert.equal(m.stats[0].hookHits,1);
});

test('Гарпун достаёт до 735. Удар в упор не отодвигает цель и не считается подтяжкой',()=>{
  for (const d of [100,155,156,700,735,736]) {
    const m=start(siv,d);
    const [p,o]=m.f;
    step(m,111);
    const pulled=d>155 && d<=735;
    assert.equal(p.harpoon,null);
    assert.equal(o.hp,d<=735?86:100);
    assert.equal(o.x-p.x,pulled?155:d);
    assert.equal(m.stats[0].harpoons,Number(pulled));
    assert.ok(p.energy<3);
    step(m,15,light);
    assert.equal(m.stats[0].hookHits,Number(pulled));
  }
});

test('Блок, парирование, прыжок, рывок и солнечный щит защищают от гарпуна до захвата',()=>{
  for (const [tick,reply] of [[43,block],[44,block],[35,jump],[64,dash],[26,special]]) {
    const m=start(siv,600,{},reply===special?bast:0);
    const [p,o]=m.f;
    o.energy=60;
    step(m,tick-1);
    step(m,1,{},reply);
    step(m,80-tick,{},reply===block?block:{});
    assert.equal(o.hp,100);
    assert.equal(p.harpoon,null);
    assert.equal(m.stats[0].harpoons,0);
    assert.equal(m.stats[1].parries,Number(tick===44));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
    assert.equal(m.stats[1].catches,Number(reply===special));
    assert.equal(p.action==='hurt',tick===44);
    assert.equal(m.sounds.includes('harpoonHook'),false);
  }
});

test('Ранение Сив срывает замах, обрывает трос в полёте или во время тяги',()=>{
  const early=start(siv,170,light);
  step(early,60);
  assert.equal(early.stats[0].specials,0);
  assert.ok(!early.sounds.includes('harpoonThrow'));
  const flying=start(siv,600,special,id('nox'));
  step(flying,42);
  assert.ok(flying.sounds.includes('harpoonThrow'));
  assert.equal(flying.f[0].harpoon,null);
  assert.equal(flying.f[1].hp,100);
  const m=start(siv,600,special,id('iva'));
  const [p,o]=m.f;
  step(m,83);
  assert.ok(p.harpoon.hooked && o.x-p.x<600);
  step(m,1,light);
  step(m,4);
  assert.ok(p.rootTime>0 && o.x-p.x>155 && o.stun<.2);
  assert.equal(p.harpoon,null);
  assert.equal(p.buffer,'');
  step(m,60);
  assert.equal(m.stats[0].harpoons,0);
  assert.equal(m.stats[0].hookHits,0);
  assert.ok(!m.sounds.includes('harpoonReel'));
});

test('За тяжёлую атаку и за быстрый удар после освобождения цель не даёт очков продолжения',()=>{
  for (const [tick,key] of [[100,heavy],[170,light]]) {
    const m=start(siv,600);
    step(m,tick);
    step(m,1,key);
    step(m,65);
    assert.equal(m.stats[0].hits,2);
    assert.equal(m.stats[0].harpoons,1);
    assert.equal(m.stats[0].hookHits,0);
  }
});

test('Броня Ульфа действует строго с +9 по +53 включительно и пропускает полный урон',()=>{
  for (const tick of [8,9,53,54]) {
    const m=duel([ulf,0],175);
    const [p,o]=m.f;
    p.energy=60;
    const cast=Math.max(0,14-tick);
    for (let i=0;i<=cast+tick;i++) step(m,1,i===cast?special:{},i===cast+tick-14?light:{});
    const armored=tick===9 || tick===53;
    assert.equal(p.hp,92);
    assert.equal(p.armorSpent,armored);
    assert.equal(p.action,armored?'special':'hurt');
    assert.equal(p.stun===0,armored);
    assert.equal(m.stats[1].hits,1);
    assert.equal(m.stats[0].catches,0);
    assert.equal(m.sounds.includes('axeArmor'),armored);
    step(m,100);
    assert.equal(o.hp,armored?75:100);
    assert.equal(m.stats[0].icebreakers,Number(armored));
  }
});

test('Ледокол выдерживает тяжёлый удар. Вторая атака серии прерывает замах ещё до +54',()=>{
  const strong=start(ulf,180,heavy);
  step(strong,45);
  assert.equal(strong.f[0].hp,80);
  assert.equal(strong.f[0].vx,0);
  assert.equal(strong.f[0].action,'special');
  step(strong,47);
  assert.equal(strong.stats[0].icebreakers,1);
  const m=duel([ulf,0],180);
  m.f[0].energy=60;
  step(m,5,{},light);
  step(m,1,special,light);
  step(m,56,{},light);
  assert.equal(m.f[0].hp,83);
  assert.equal(m.f[0].action,'hurt');
  assert.equal(m.f[0].armorSpent,false);
  assert.equal(m.sounds.filter(s=>s==='axeArmor').length,1);
  step(m,70);
  assert.equal(m.stats[0].icebreakers,0);
});

test('Броня не спасает от спецприёма или смертельного удара',()=>{
  const m=start(ulf,175,special,id('rin'));
  step(m,36);
  assert.equal(m.f[0].action,'hurt');
  assert.equal(m.f[0].hp,90);
  assert.ok(!m.sounds.includes('axeArmor'));
  const ko=start(ulf,175,light);
  ko.f[0].hp=8;
  step(ko,14);
  assert.equal(ko.winner,1);
  assert.equal(ko.f[0].action,'down');
  assert.ok(!ko.sounds.includes('axeArmor'));
  assert.equal(ko.stats[0].icebreakers,0);
});

test('Ледокол ударяет вперёд на +81, пробивает блок. Точный блок, прыжок, рывок и щит спасают',()=>{
  for (const [tick,reply] of [[55,block],[56,block],[56,jump],[80,dash],[43,special]]) {
    const m=start(ulf,285,{},reply===special?bast:0);
    m.f[1].energy=60;
    step(m,tick-1);
    step(m,1,{},reply);
    step(m,80-tick,{},reply===block?block:{});
    assert.equal(m.f[1].hp,100);
    assert.deepEqual(m.sounds.filter(s=>['warning','guardCue'].includes(s)),['warning','guardCue']);
    step(m,1,{},reply===block?block:{});
    assert.equal(m.f[1].hp,tick===55?75:100);
    assert.equal(m.stats[0].icebreakers,Number(tick===55));
    assert.equal(m.stats[1].parries,Number(tick===56 && reply===block));
    assert.equal(m.stats[1].dodges,Number(reply===dash));
    assert.equal(m.stats[1].catches,Number(reply===special));
    assert.ok(m.effects.some(e=>e.type==='axeSlam' && e.y===0));
  }
  for (const x of [286,-160]) {
    const m=start(ulf,180);
    m.f[1].x=m.f[0].x+x;
    step(m,81);
    assert.equal(m.f[1].hp,100);
  }
});

test('Встречные гарпуны сталкиваются в полёте. Зеркальные Ледоколы равноправны у границы дальности',()=>{
  for (const [hero,d] of [[siv,180],[siv,255],[siv,735],[siv,1140],[ulf,180],[ulf,285]]) {
    const m=start(hero,d,special,hero);
    step(m,120);
    assert.equal(m.sounds.filter(s=>s==='clash').length,1);
    assert.ok(m.f.every(p=>p.hp===100 && !p.harpoon && !p.armorSpent));
    assert.deepEqual(m.stats[0],m.stats[1]);
    assert.equal(m.stats[0].hits,0);
  }
});

test('Оба приёма работают у обеих стен против всего состава, в том числе при старте в прыжке',()=>{
  for (const hero of [siv,ulf]) for (const enemy of heroes.keys()) for (const side of [0,1]) {
    const m=duel(side?[enemy,hero]:[hero,enemy]);
    const p=m.f[side],o=m.f[1-side];
    o.x=side?70:1210;
    p.x=o.x-p.dir*(hero===siv?735:285);
    p.energy=60;
    if (enemy%2) {p.y=156;p.vy=240;}
    const act=(n,keys)=>step(m,n,...(side?[{},keys]:[keys,{}]));
    act(1,special);
    step(m,90);
    if (hero===siv) act(1,{...special,...light});
    step(m,34);
    assert.equal(o.hp,hero===siv?78:75);
    assert.equal(m.stats[side][hero===siv?'hookHits':'icebreakers'],1);
    assert.equal(m.stats[side].specials,1);
    assert.equal(p.y,0);
  }
});

test('Нокаут, конец раунда и повтор очищают гарпун, броню и счётчики испытания',()=>{
  const ko=start(siv,600);
  ko.f[1].hp=14;
  step(ko,69);
  assert.equal(ko.winner,0);
  assert.equal(ko.stats[0].harpoons,0);
  assert.equal(ko.f[0].harpoon,null);
  for (const hero of [siv,ulf]) {
    const m=duel([hero,0],hero===siv?600:180,'storm');
    m.ai=()=>({});
    step(m,1,special);
    step(m,hero===siv?85:20);
    assert.equal(!!m.f[0].harpoon?.hooked,hero===siv);
    m.time=1/120;
    step(m);
    assert.ok(m.outro>0 && !m.f[0].harpoon && !m.f[0].hookTime);
    m.reset();
    m.intro=0;
    m.f[1].x=m.f[0].x+(hero===siv?600:180);
    step(m,1,special);
    step(m,99);
    step(m,30,light);
    assert.equal(m.stats[0][hero===siv?'hookHits':'icebreakers'],1);
    m.reset();
    assert.ok(m.f.every(p=>!p.harpoon && !p.armorSpent && !p.hookTime));
    for (const key of ['harpoons','hookHits','icebreakers']) assert.equal(m.stats[0][key],0);
  }
});

test('Урок 9 ждёт окончания подтяжки или попадания Ледоколом после демонстрации брони',()=>{
  for (const hero of [siv,ulf]) {
    const m=duel([hero,0],hero===siv?560:175,'training');
    m.lesson=lessons.findIndex(l=>l.goal==='power');
    step(m,1,special);
    step(m,hero===siv?96:87);
    assert.equal(m.goal,'power');
    assert.equal(m.sounds.includes('axeArmor'),hero===ulf);
    step(m);
    assert.equal(m.lesson,lessons.length);
    assert.equal(m.stats[0][hero===siv?'harpoons':'icebreakers'],1);
  }
  const close=duel([siv,0],120,'training');
  close.lesson=lessons.findIndex(l=>l.goal==='power');
  step(close,1,special);
  step(close,110);
  assert.equal(close.goal,'power');
  step(close,200);
  assert.ok(close.f[1].x-close.f[0].x>550);
});

function decide(m,roll=.3) {
  return m.ai(m.f[1],m.f[0],1/120,()=>roll);
}
test('ИИ Сив продолжает захват ударом. ИИ Ульфа отвечает Ледоколом вблизи',()=>{
  for (const hero of [siv,ulf]) for (const level of [0,1,2]) {
    const m=duel([0,hero],hero===siv?600:175);
    m.level=level;
    m.f[1].energy=60;
    for (let i=0;i<130;i++) step(m,1,{},m.freeze>0?{}:decide(m));
    assert.equal(m.stats[1].specials,1);
    assert.equal(m.stats[1][hero===siv?'hookHits':'icebreakers'],1);
    const bad=duel([0,hero],hero===siv?145:300);
    bad.f[1].energy=60;
    assert.ok(!decide(bad).special);
  }
});

test('ИИ оценивает время полёта до цели и не тратит щит после срыва гарпуна',()=>{
  const m=start(siv,600);
  step(m,30);
  assert.equal(decide(m).jump,true);
  step(m,30);
  m.f[1].think=0;
  assert.equal(decide(m).block,true);
  const n=start(siv,265,{},bast);
  n.f[1].energy=60;
  const shield=decide(n);
  assert.equal(shield.special,true);
  step(n,1,{},shield);
  step(n,48);
  assert.equal(n.stats[1].catches,1);
  assert.equal(n.stats[0].harpoons,0);
  const missed=start(siv,770,{},bast);
  step(missed,80);
  missed.f[1].energy=60;
  missed.f[1].x=missed.f[0].x+250;
  assert.ok(!decide(missed).special);
});

test('ИИ Ульфа пользуется бронёй. Соперник ждёт вне зоны или сбивает второй атакой',()=>{
  const m=duel([0,ulf],175);
  m.f[1].energy=60;
  step(m,1,heavy);
  const answer=decide(m);
  assert.equal(answer.special,true);
  step(m,1,{},answer);
  step(m,46);
  assert.ok(m.f[1].armorSpent);
  assert.equal(m.f[1].hp,80);
  const close=start(ulf,175,light);
  close.level=2;
  step(close,24);
  assert.equal(decide(close).light,true);
  const far=start(ulf,310);
  assert.ok(!decide(far).left);
  step(far,82);
  far.f[1].think=0;
  assert.equal(decide(far).left,true);
  const hunter=start(ulf,600,{},siv);
  hunter.f[1].energy=60;
  assert.equal(decide(hunter).special,true);
});
