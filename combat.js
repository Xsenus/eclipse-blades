'use strict';

const moves = {
  light:  { wind:.115, end:.325, range:228, damage:8, push:130 },
  second: { wind:.12, end:.34, range:236, damage:9, push:150 },
  third:  { wind:.17, end:.48, range:250, damage:13, push:470, launch:350 },
  heavy:  { wind:.37, end:.76, range:257, damage:20, push:480, breaker:true },
  air:    { wind:.12, end:.46, range:233, damage:14, push:330 },
  special:{ wind:.35, end:.81, range:300, damage:24, push:410 },
  bolt:   { damage:8, push:70 }
};
const clamp = (n,lo,hi) => Math.min(hi, Math.max(lo,n));
function fighter(id,side) {
  return {
    id, side, hero:heroes[id], x:side ? 940:340, y:0, dir:side ? -1:1, vx:0, vy:0,
    hp:100, energy:40, action:'idle', time:0, cooldown:0, combo:0, comboTime:0,
    stun:0, buffer:'', bufferTime:0, chain:0, chainTime:0, flash:0, shield:0,
    think:0, intent:{}, invincible:0, heading:0, label:'', labelTime:0, lastBlock:0
  };
}
class Match {
  constructor(mode, ids, arena, level, sound) {
    this.mode=mode;
    this.ids=ids;
    this.arena=arena;
    this.level=level;
    this.sound=sound;
    this.practice=mode==='training';
    this.wins=[0,0];
    this.round=1;
    this.clock=0;
    this.lesson=0;
    this.reset();
  }
  reset() {
    this.f=this.ids.map(fighter);
    this.time=75;
    this.freeze=0;
    this.shake=0;
    this.effects=[];
    this.bolts=[];
    this.intro=this.practice ? 0:1.8;
    this.outro=0;
    this.winner=null;
    this.done=false;
    this.zoom=1;
    this.focus=640;
    if (this.practice) {
      this.f[0].energy=100;
      this.f[1].x=650;
    }
    this.sound('round');
  }
  effect(type,p,color=p.hero.color,x=p.x,y=p.y+100) {
    this.effects.push({type,x,y,color,dir:p.dir,age:0,seed:Math.random()*10});
  }
  say(p,text) {
    p.label=text;
    p.labelTime=.78;
  }
  set(p,action) {
    p.action=action;
    p.time=0;
  }
  ai(p,o,dt) {
    if (this.practice) return {};
    p.think-=dt;
    if (p.think>0) return p.intent;
    const level=this.level;
    const d=Math.abs(o.x-p.x);
    const random=Math.random;
    p.think=(.22+random()*.16)*(1.25-level*.32);
    const move=dir=>dir===1 ? 'right':'left';
    const intent={};
    if (d<290 && moves[o.action] && random()<[.15,.48,.78][level]) {
      if (o.action==='heavy' && level>0) intent.jump=true;
      else intent.block=true;
    } else if (p.energy>=60 && random()<.48 && (d<280 || [0,1,2,5].includes(p.id))) {
      intent.special=true;
    } else if (d>204) {
      intent[move(p.dir)]=true;
      if (d>400 && random()<.22) intent.dash=true;
      if (d<390 && random()<.15) intent.jump=true;
    } else if (random()<[.52,.72,.9][level]) {
      if (random()<(o.action==='block' ? .85:.28)) intent.heavy=true;
      else intent.light=true;
    } else if (random()<.45) intent[move(-p.dir)]=true;
    else if (random()<.55) intent.block=true;
    p.intent=intent;
    return intent;
  }
  hit(p,o,attack,unblockable=false) {
    if (o.invincible>0 || o.hp<=0) return;
    const blocking=o.action==='block' && !unblockable;
    const contact=(p.x+o.x)/2;
    if (blocking && o.time<.16) {
      this.say(o,'ПАРИРОВАНИЕ');
      o.energy=Math.min(100,o.energy+22);
      if (attack!==moves.bolt) {
        this.set(p,'hurt');
        p.stun=.56;
        p.vx=-p.dir*330;
      }
      o.shield=.24;
      this.effect('sparks',o,'#c4fbff',contact);
      this.sound('parry');
      this.freeze=.09;
      return;
    }
    if (blocking && !attack.breaker) {
      this.say(o,'БЛОК');
      o.energy=Math.min(100,o.energy+6);
      o.shield=.16;
      o.vx=-o.dir*155;
      this.effect('sparks',o,'#88dbff',o.x+o.dir*72);
      this.sound('block');
      return;
    }
    const damage=Math.round(attack.damage*p.hero.power);
    o.hp=Math.max(0,o.hp-damage);
    o.energy=Math.min(100,o.energy+damage*.9);
    if (p.action!=='special' && attack!==moves.bolt) p.energy=Math.min(100,p.energy+14);
    o.vx=(Math.sign(o.x-p.x)||p.dir)*attack.push;
    o.vy=attack.launch||0;
    o.stun=blocking ? .63:attack.stun||.24;
    o.flash=.14;
    this.set(o,'hurt');
    o.chain=0;
    p.chain++;
    p.chainTime=.84;
    if (blocking) this.say(o,'ПРОБОЙ');
    else if (p.chain>1) this.say(p,p.chain+' × КОМБО');
    this.effect('sparks',o,p.hero.color,o.x+o.dir*32);
    this.shake=damage>=15 ? 13:6;
    this.freeze=damage>=15 ? .085:.05;
    this.sound(damage>=15 ? 'crash':'hit');
  }
  ability(p,o) {
    const distance=Math.abs(o.x-p.x);
    const strike={...moves.special};
    this.sound('power');
    switch (p.id) {
      case 0:
        this.effect('dash',p);
        p.x+=p.dir*Math.min(490,Math.max(0,distance-112));
        strike.launch=540;
        break;
      case 1:
        for (let i=0;i<3;i++) this.bolts.push({p,x:p.x+p.dir*94,y:95+i*26,dir:p.dir,delay:i*.14});
        return;
      case 2:
        this.effect('ring',p);
        p.x=clamp(o.x+p.dir*122,70,1210);
        if (Math.abs(o.x-p.x)<85) p.x=o.x-p.dir*110;
        p.dir=Math.sign(o.x-p.x);
        break;
      case 3:
        p.hp=Math.min(100,p.hp+16);
        strike.damage=11;
        strike.range=370;
        break;
      case 4:
        strike.damage=28;
        strike.range=485;
        strike.launch=450;
        strike.breaker=true;
        this.effect('quake',p,p.hero.color,p.x,0);
        if (o.y>45) return;
        break;
      case 5:
        if (o.invincible>0) return;
        o.x=p.x+p.dir*132;
        strike.push=0;
        strike.damage=15;
        strike.stun=.95;
        break;
    }
    this.effect('ring',p);
    if (Math.abs(o.x-p.x)<strike.range && o.y<240) this.hit(p,o,strike,p.id===2);
  }
  startAttack(p,key) {
    if (key==='special') {
      p.energy-=60;
      this.say(p,p.hero.special.toUpperCase());
      this.sound('charge');
      this.effect('charge',p);
    } else {
      if (p.y>0) key='air';
      else if (key==='light') {
        p.combo=p.comboTime>0 ? (p.combo+1)%3:0;
        p.comboTime=.71;
        key=['light','second','third'][p.combo];
      }
      this.sound(key==='heavy' ? 'heavy':'swing');
    }
    this.set(p,key);
  }
  control(p,o,input,dt) {
    for (const field of ['cooldown','stun','flash','shield','comboTime','chainTime','invincible','labelTime','bufferTime','lastBlock']) {
      p[field]=Math.max(0,p[field]-dt);
    }
    if (!p.chainTime) p.chain=0;
    if (!p.bufferTime) p.buffer='';
    p.energy=Math.min(100,p.energy+dt*(this.practice ? 24:2.4));
    p.time+=dt;
    p.x+=p.vx*dt;
    p.vx*=Math.exp(-6*dt);
    p.y=Math.max(0,p.y+p.vy*dt);
    p.vy=p.y>0 ? p.vy-2090*dt:0;
    if (p.stun>0) return;
    const direction=Number(!!input.right)-Number(!!input.left);
    const pressed=['special','heavy','light','dash','jump'].find(key=>input[key]);
    if (pressed) {
      p.buffer=pressed;
      p.bufferTime=.14;
    }
    if (p.action==='dash' && p.time<.2) {
      p.x+=p.heading*1180*dt;
      return;
    }
    const attack=moves[p.action];
    if (attack) {
      if (p.time<attack.wind && p.action!=='special') p.x+=p.dir*140*dt;
      if (p.time>=attack.wind && p.time-dt<attack.wind) {
        if (p.action==='special') this.ability(p,o);
        else if ((o.x-p.x)*p.dir>=0 && Math.abs(o.x-p.x)<=attack.range &&
          Math.abs(o.y-p.y)<(p.action==='air' ? 216:152)) this.hit(p,o,attack);
      }
      if (p.time<attack.end) return;
    }
    p.dir=Math.sign(o.x-p.x)||p.dir;
    const key=p.buffer;
    p.buffer='';
    if (key==='dash' && !p.cooldown) {
      p.heading=direction||p.dir;
      p.invincible=.15;
      p.cooldown=.86;
      this.set(p,'dash');
      this.effect('dash',p);
      this.sound('swing');
    } else if (key==='jump' && !p.y) {
      p.vy=922;
      p.y=1;
      this.set(p,'jump');
      this.sound('jump');
    } else if (['light','heavy','special'].includes(key)) {
      if (key==='special' && p.energy<60) {
        if (p.action!=='idle') this.set(p,'idle');
        this.say(p,'НУЖНО 60 ЭН.');
      } else this.startAttack(p,key);
    } else if (input.block && !p.y) {
      if (p.action!=='block') {
        this.set(p,'block');
        if (p.lastBlock>0) p.time=.17;
        p.lastBlock=.48;
      }
    } else {
      const state=p.y ? 'jump':direction ? 'walk':'idle';
      if (p.action!==state) this.set(p,state);
      p.x+=direction*p.hero.speed*dt;
    }
    if (this.practice && p.side===0 && p.action===['walk','light','heavy','block','dash','jump','special'][this.lesson]) this.lesson++;
  }
  separate() {
    const [left,right]=this.f.slice().sort((a,b)=>a.x-b.x);
    left.x=clamp(left.x,70,1210);
    right.x=clamp(right.x,70,1210);
    if (right.x-left.x<100 && Math.abs(left.y-right.y)<155) {
      const mid=clamp((right.x+left.x)/2,120,1160);
      left.x=mid-50;
      right.x=mid+50;
    }
  }
  step(dt,inputs) {
    this.clock+=dt;
    const [a,b]=this.f;
    const focus=(a.x+b.x)/2;
    this.focus+=(focus-this.focus)*dt*7;
    const target=1+.18*clamp((650-Math.abs(a.x-b.x))/400,0,1);
    this.zoom+=(target-this.zoom)*dt*4;
    this.shake=Math.max(0,this.shake-52*dt);
    this.effects=this.effects.filter(effect=>(effect.age+=dt)<.52);
    if (this.done) return;
    if (this.intro>0) {
      this.intro-=dt;
      if (this.intro<=0) this.sound('fight');
      return;
    }
    if (this.outro>0) {
      this.outro-=dt;
      if (this.outro<=0) {
        if (this.wins.includes(2)) this.done=true;
        else {
          this.round++;
          this.reset();
        }
      }
      return;
    }
    if (this.freeze>0) {
      this.freeze-=dt;
      return;
    }
    if (!this.practice) this.time=Math.max(0,this.time-dt);
    const opponent=this.mode==='versus' ? inputs[1]:this.ai(b,a,dt);
    // Alternate processing order so simultaneous attacks do not always favour player one.
    const first=Math.floor(this.clock*120)%2;
    for (const side of [first,1-first]) {
      const p=this.f[side];
      if (p.hp>0) this.control(p,this.f[1-side],side ? opponent:inputs[0],dt);
      this.separate();
    }
    this.bolts=this.bolts.filter(bolt=>{
      if ((bolt.delay-=dt)>0) return true;
      bolt.x+=dt*830*bolt.dir;
      const target=this.f[1-bolt.p.side];
      if (Math.abs(target.x-bolt.x)<54 && target.y<bolt.y+12) {
        this.hit(bolt.p,target,moves.bolt);
        return false;
      }
      return bolt.x>0 && bolt.x<1280;
    });
    if (this.practice) {
      if (b.hp===0 || (b.action==='idle' && b.time>1.6)) b.hp=100;
      return;
    }
    if (this.time===0 || !a.hp || !b.hp) {
      this.winner=a.hp===b.hp ? -1:Number(a.hp<b.hp);
      if (this.winner>=0) this.wins[this.winner]++;
      this.outro=2;
      this.f.forEach(p=>{
        p.y=0;
        this.set(p,this.winner===p.side ? 'win':'down');
      });
      this.bolts=[];
      this.sound('finish');
    }
  }
}
