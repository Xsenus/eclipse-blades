'use strict';

const fallGravity=2090;
// Predict a descending fighter with the same position-first integration as
// Match.control. A held frame (hitstop) spends no active simulation steps.
function landsWithin(p,steps,dt) {
  if (!p.y) return true;
  if (p.vy>=0) return false;
  let {y,vy}=p;
  for (let i=0;i<steps;i++) {
    y+=vy*dt;
    if (y<=0) return true;
    vy-=fallGravity*dt;
  }
  return false;
}

const moves = {
  light:  { wind:.115, end:.325, range:228, damage:8, push:130 },
  second: { wind:.12, end:.34, range:236, damage:9, push:150 },
  third:  { wind:.17, end:.48, range:250, damage:13, push:470, launch:350 },
  finisher:{ wind:.28, end:.73, range:274, damage:21, push:680, breaker:true, launch:240 },
  heavy:  { wind:.37, end:.76, range:257, damage:20, push:480, breaker:true },
  air:    { wind:.12, end:.46, range:233, damage:14, push:330 },
  special:{ wind:.35, end:.81, range:300, damage:24, push:410 },
  bolt:   { damage:8, push:70, speed:830, radius:54 }
};
const specialTimings={thunder:thunderSpec,geyser:geyserSpec,aegis:aegisSpec,fans:fansSpec,ridge:ridgeSpec,
  dive:diveSpec,phantom:phantomSpec,forgeHammer:hammerSpec,thorn:thornSpec,tempo:tempoSpec,hourglass:hourglassSpec,
  harpoon:harpoonSpec,icebreaker:icebreakerSpec,slide:slideSpec,mine:mineSpec,wheel:wheelSpec,trump:trumpSpec,
  gear:gearSpec,piston:pistonSpec,recall:recallSpec,chime:chimeSpec,cannon:cannonSpec,anchor:anchorSpec,
  falcon:falconSpec,claw:clawSpec,pearl:pearlSpec,surge:surgeSpec,rail:railSpec,grapple:grappleSpec,
  wyrm:wyrmSpec,roar:roarSpec,draw:drawSpec,ram:ramSpec,javelin:javelinSpec,stomp:stompSpec,
  scarab:scarabSpec,jaws:jawsSpec,graffiti:graffitiSpec,uppercut:uppercutSpec,
  flock:flockSpec,vaultFall:vaultSpec,bunny:bunnySpec,spring:springSpec,
  pepper:pepperSpec,wok:wokSpec,prism:prismSpec,shell:shellSpec,pollen:pollenSpec,antler:antlerSpec,lens:lensSpec};
const windSounds={quake:'iceWind',thunder:'thunderWind',crescent:'windCast',geyser:'geyserWind',aegis:'aegisWind',
  fans:'fanWind',ridge:'ridgeWind',dive:'diveLift',phantom:'phantomStep',forgeHammer:'hammerWind',thorn:'thornDraw',
  tempo:'tempoWind',hourglass:'sandWind',harpoon:'harpoonWind',icebreaker:'axeWind',slide:'slideWind',mine:'mineWind',
  wheel:'wheelWind',trump:'trumpWind',gear:'gearWind',piston:'pistonWind',recall:'recallWind',chime:'chimeWind',
  cannon:'cannonWind',anchor:'anchorWind',falcon:'falconWind',claw:'clawWind',pearl:'pearlWind',surge:'surgeWind',
  rail:'railWind',grapple:'grappleWind',wyrm:'wyrmWind',roar:'roarWind',draw:'drawWind',ram:'ramWind',
  javelin:'javelinWind',stomp:'stompWind',scarab:'scarabWind',jaws:'jawsWind',
  graffiti:'graffitiWind',uppercut:'uppercutWind',flock:'flockWind',vaultFall:'vaultWind',
  bunny:'bunnyWind',spring:'springWind',pepper:'pepperWind',wok:'wokWind',
  prism:'prismWind',shell:'shellWind',pollen:'pollenWind',antler:'antlerWind',lens:'lensWind'};
const lensAuto=lensSpec.wind+lensSpec.sweep;
const lensCoreHit={...lensSpec,damage:lensSpec.boostDamage};
const pollenPop={...pollenSpec,damage:pollenSpec.manualDamage,push:350};
const pollenGold={...pollenSpec,damage:pollenSpec.coreDamage,push:430,launch:395};
const antlerSlam={...antlerSpec};
function pollenArrival(p,r) {
  if (!r || p.y>pollenSpec.height) return Infinity;
  const s=pollenSpec,ahead=(p.x-r.x)*r.dir,left=Math.abs(r.end-r.x);
  if (!r.primed) {
    if (ahead< -s.trigger || ahead>left+s.trigger)
      return Math.abs(p.x-r.end)<=s.radius ? left/s.speed:Infinity;
    return Math.max(0,ahead-s.trigger)/s.speed+s.delay;
  }
  const remaining=Math.max(0,s.delay-r.timer);
  return Math.abs(ahead-Math.min(left,s.slow*remaining))<=s.radius ? remaining:Infinity;
}
const prismReturn={...prismSpec,damage:prismSpec.returnDamage,push:340,launch:240};
const prismRepeat={...prismReturn,damage:prismSpec.repeatDamage};
const fastShell={...shellSpec,damage:shellSpec.boostDamage,push:525,launch:490};
function prismArrival(p,r) {
  const s=prismSpec;
  if (!r || p.y>s.height || (r.hit && !r.boosted) || (r.returning && (r.touched || r.slipped))) return Infinity;
  const ahead=(p.x-r.x)*r.dir;
  if (r.returning || (!r.touched && !r.slipped && !r.waiting && ahead>=-s.radius)) {
    if (ahead< -s.radius || ahead>Math.abs((r.returning?r.start:r.turn)-r.x)+s.radius) return Infinity;
    return Math.max(0,ahead-s.radius)/s.speed;
  }
  const back=(r.turn-p.x)*r.dir;
  if (back< -s.radius || back>Math.abs(r.turn-r.start)+s.radius) return Infinity;
  return s.back-s.wind-r.elapsed+Math.max(0,back-s.radius)/s.speed;
}
const hotPepper={...pepperSpec,damage:pepperSpec.boostDamage,push:455,launch:440};
const pepperX=(x,dir)=>clamp(x+dir*pepperSpec.reach,70,1210);
const longHop={...bunnySpec,damage:bunnySpec.boostDamage,push:410,launch:490};
const springTip={...springSpec,damage:springSpec.boostDamage,push:590,launch:375};
function bunnyArrival(p,o) {
  const r=o.bunny,s=bunnySpec;
  if (!r || r.slipped || (p.x-r.x)*r.dir < -s.radius) return Infinity;
  const distance=Math.max(0,(p.x-r.start)*r.dir-s.offset-s.radius);
  if (distance>s.first+s.second) return Infinity;
  const time=distance<=s.first ? distance*s.hop/s.first:s.hop+(distance-s.first)*s.leap/s.second;
  return Math.max(0,time-r.elapsed);
}
function springArrival(p,o) {
  if (o.action!=='special' || o.hero.ability!=='spring') return Infinity;
  const r=o.spring,s=springSpec;
  if (r?.returning || r?.slipped || (!r && o.struck)) return Infinity;
  const travel=r?.travel??s.offset;
  const ahead=(p.x-o.x)*o.dir;
  if (ahead<travel-s.radius || ahead>s.reach+s.radius) return Infinity;
  return (r?0:s.wind-o.time)+Math.max(0,ahead-travel-s.radius)/s.speed;
}
const shardBlast={...vaultSpec,damage:vaultSpec.splashDamage,push:250,launch:155};
function vaultPath(x,dir) {
  const start=clamp(x+dir*vaultSpec.offset,70,1210);
  const end=clamp(x+dir*vaultSpec.reach,70,1210);
  return {start,end,dir,x:start,y:170,elapsed:0,progress:0};
}
function vaultStep(r,dt,target) {
  r.elapsed+=dt;
  const s=vaultSpec;
  const u=r.progress=r.elapsed+1e-9>=s.duration ? 1:r.elapsed/s.duration;
  r.x=r.start+(r.end-r.start)*u;
  r.y=(1-u)*(170+600*u);
  if (u===1) return Math.abs(target.x-r.end)<=s.ground && target.y<=s.height ? shardBlast:null;
  if (Math.abs(target.x-r.x)<=s.radius+1e-9 && r.y>=target.y-24 && r.y<=target.y+165)
    return s;
}
// Use the same discrete contacts for the HUD, the shield AI and the actual throw.
// This predicts a stationary target, without consulting the opponent's input.
function vaultForecast(rock,target) {
  if (!rock) return;
  const r={...rock};
  while (r.progress<1) {
    const attack=vaultStep(r,1/120,target);
    if (attack) return {direct:attack===vaultSpec,delay:r.elapsed-rock.elapsed};
  }
}
const sunScarab={...scarabSpec,damage:scarabSpec.boostDamage,push:365,launch:420};
const fallingBite={...jawsSpec,damage:jawsSpec.boostDamage,push:520,launch:100};
function scarabHeight(travel) {
  const s=scarabSpec;
  if (travel<=s.rise || travel>=s.land) return s.y;
  const u=(travel-s.peak)/(s.peak-s.rise);
  return s.y+(s.height-s.y)*(1-u*u);
}
function inStepReach(p,o,s) {
  const ahead=(o.x-p.x)*p.dir;
  const left=s.advance*Math.max(0,s.wind-Math.max(s.start,p.time))/(s.wind-s.start);
  return ahead>0 && ahead<=s.range+left+1e-9 && o.y<=s.height;
}
// Scripted dives and flips follow arcs rather than the ordinary jump velocity.
const falling=p=>p.y>0 && (p.vy<0 || (p.dive && p.time>diveSpec.apex+1e-9) || p.wheel?.progress>.5 || p.jaws?.progress>.5);
const rising=p=>p.y>0 && (p.vy>0 || (p.dive && p.time<diveSpec.apex-1e-9) || p.wheel?.progress<.5 || p.jaws?.progress<.5);
const skyUppercut={...uppercutSpec,damage:uppercutSpec.boostDamage,push:485,launch:720};
function inPaint(r,o) {
  return o.y<=graffitiSpec.height && (o.x-r.start)*r.dir>=0 && (o.x-r.end)*r.dir<=0;
}
function aimsPaint(p,o) {
  const ahead=(o.x-p.x)*p.dir;
  return ahead>=0 && ahead<=graffitiSpec.reach && o.y<=graffitiSpec.height;
}
const javelinCore={...javelinSpec,damage:javelinSpec.coreDamage,push:405,launch:370};
const doubleTap=p=>p.hero.ability==='tempo' || p.hero.ability==='stomp';
function aftershockArrival(p,o) {
  if (o.aftershock) return projectileArrival(p,o.aftershock,stompWave);
  // The second stamp is optional. Only anticipate it once Minos has committed.
  if (o.hero.ability!=='stomp' || !o.tempoQueued || o.struck) return Infinity;
  const ahead=(p.x-o.x)*o.dir;
  if (ahead<=0 || ahead>stompWave.range) return Infinity;
  const travel=Math.max(0,ahead-stompWave.offset-stompWave.radius);
  return stompWave.wind-o.time+travel/stompWave.speed;
}
const drawReady=p=>!!p.draw && !p.draw.released && p.time+1e-9>=drawSpec.open && p.time<=drawSpec.close+1e-9;
function releaseDraw(p,step=0) {
  const r=p.draw;
  if (!r || r.released) return;
  r.perfect=drawReady(p);
  r.released=true;
  r.wind=clamp(p.time+step,drawSpec.wind,drawSpec.auto);
  r.end=r.wind+drawSpec.recovery;
  if (r.perfect) r.damage=drawSpec.boostDamage;
}
// Estimate contact from the visible run, never from the defender's intended move.
function ramArrival(p,o) {
  const r=o.ram || o.shell;
  if (!r || o.struck || p.y>r.height) return Infinity;
  const ahead=(p.x-o.x)*o.dir;
  const left=Math.max(0,ahead-r.range);
  if (ahead<=0 || left+r.travel>r.advance+1e-9) return Infinity;
  return Math.max(0,r.start-o.time)+left/r.speed;
}
const strongRam={...ramSpec,damage:ramSpec.boostDamage,push:590,launch:430,breaker:true};
const roarOpen=p=>p.hero.ability==='roar' && p.action==='special' && !p.roarBoost &&
  p.time+1e-9>=roarSpec.guard && p.time+1e-9<roarSpec.close;
const lionRoar={...roarSpec,range:roarSpec.boostRange,damage:roarSpec.boostDamage,push:560,launch:365};
const wyrmPillars=wyrmSpec.damages.map((damage,i)=>({damage,wyrm:true,index:i,push:210+50*i,
  launch:300+65*i,name:['wyrmFirst','wyrmSecond','wyrmThird'][i]}));
function wyrmArrival(p,o) {
  const r=o.wyrm,s=wyrmSpec;
  if (!r || r.spent || p.y>s.height) return Infinity;
  for (let i=r.next;i<r.xs.length;i++)
    if (Math.abs(p.x-r.xs[i])<=s.radius) return s.wind+i*s.interval-r.elapsed;
  return Infinity;
}
// A simultaneous cast can move the target between planning and impact.
// Keep the distance category that determined the damage.
const distantRail={...railSpec};
const focusedRail={...railSpec,damage:railSpec.boostDamage,push:400};
const grappleSlam={...grappleSpec};
const earlyPearl={...pearlSpec,damage:pearlSpec.manualDamage};
const surgeWave={wind:surgeSpec.second,end:surgeSpec.end,range:surgeSpec.finishRange,height:surgeSpec.height,
  damage:surgeSpec.finishDamage,push:365,launch:250};
const surgeCrest={...surgeWave,damage:surgeSpec.boostDamage,push:510,launch:410};
const surgeSpeed=surgeSpec.advance/(surgeSpec.wind-surgeSpec.start);
const airClaw={...clawSpec,damage:clawSpec.airDamage};
const boostedClaw={...clawSpec,wind:clawSpec.boostWind,end:1.225,damage:clawSpec.boostDamage};
const clawOpen=p=>p.action==='special' && p.hero.ability==='claw' && !p.clawBoost &&
  p.time+1e-9>=clawSpec.guard && p.time+1e-9<clawSpec.wind;
const fastGear={...gearSpec,damage:gearSpec.boostDamage};
const fanFinish={...fansSpec,wind:fansSpec.second,range:fansSpec.finishRange,damage:fansSpec.finishDamage,
  push:490,launch:240,stun:.24};
const fanStart=.1,fanSpeed=fansSpec.advance/(fansSpec.wind-fanStart);
const slideSpeed=slideSpec.advance/(slideSpec.wind-slideSpec.start);
const recallSpeed=recallSpec.advance/(recallSpec.wind-recallSpec.start);
const isSliding=p=>p.action==='special' && (p.shell ?
  p.time+1e-9>=shellSpec.start && p.time<p.shell.wind+shellSpec.unroll-1e-9 :
  p.hero.ability==='slide' && p.time+1e-9>=slideSpec.start && p.time+1e-9<slideSpec.lowEnd);
function inRushReach(p,o,s) {
  const ahead=(o.x-p.x)*p.dir;
  const speed=s===slideSpec?slideSpeed:recallSpeed;
  const travel=speed*Math.max(0,s.wind-Math.max(p.time,s.start));
  return ahead>0 && ahead<=s.range+travel+1e-9 && o.y<=s.height;
}
function inWheelReach(p,o) {
  const ahead=(o.x-p.x)*p.dir;
  const travel=wheelSpec.advance*(1-p.wheel.progress);
  return ahead>0 && ahead<=wheelSpec.range+travel+1e-9 && o.y<=wheelSpec.height;
}
// The 120th step can stop a fraction below 1 s. Keep older attacks' timings intact.
const attackTime=(p,attack)=>attack===tempoSpec || attack===tempoFinish || attack===hourglassSpec ||
  attack===harpoonSpec || attack===icebreakerSpec || attack===slideSpec || attack===mineSpec ||
  attack===wheelSpec || attack===trumpSpec || attack===gearSpec || attack===pistonSpec ||
  attack===recallSpec || attack===chimeSpec || attack===cannonSpec || attack===anchorSpec ||
  attack===falconSpec || attack===clawSpec || attack===boostedClaw || attack===pearlSpec ||
  attack===surgeSpec || attack===surgeWave || attack===surgeCrest ||
  attack===railSpec || attack===grappleSpec || attack===wyrmSpec || attack===roarSpec ||
  attack===javelinSpec || attack===stompSpec || attack===stompWave || attack===scarabSpec || attack===jawsSpec ||
  attack===graffitiSpec || attack===uppercutSpec || attack===flockSpec || attack===vaultSpec ||
  attack===bunnySpec || attack===springSpec || attack===pepperSpec || attack===wokSpec ||
  attack===pollenSpec || attack===antlerSpec || attack===prismSpec || attack===p.shell || attack===p.draw || attack===p.lens || attack===p.ram ? p.time+1e-9:p.time;
function attackFor(p) {
  if (p.action!=='special') return moves[p.action];
  if (p.draw || p.ram || p.shell || p.lens) return p.draw || p.ram || p.shell || p.lens;
  if (p.hammerCharged) return hotHammerSpec;
  if (p.clawBoost) return boostedClaw;
  if (p.surgePhase) return p.surgeBoost ? surgeCrest:surgeWave;
  if (p.tempoQueued) return p.hero.ability==='stomp'?stompWave:tempoFinish;
  return p.fanPhase ? fanFinish:specialTimings[p.hero.ability] || moves.special;
}
function projectileArrival(p,r,spec,radius=spec.radius) {
  if (!r) return Infinity;
  const gap=(p.x-r.x)*r.dir;
  if (gap < -spec.radius || gap>Math.abs(r.end-r.x)+radius) return Infinity;
  const distance=Math.max(0,gap-radius);
  if (spec===gearSpec) {
    const slow=Math.min(distance,Math.max(0,spec.boostAt-Math.abs(r.x-r.start)));
    return slow/spec.speed+(distance-slow)/spec.boostSpeed;
  }
  return distance/(r.speed??spec.speed);
}
function pearlArrival(p,o) {
  if (!o.pearl || p.y>pearlSpec.height) return Infinity;
  const x=pearlTarget(o,p);
  if (Math.abs(x-p.x)>pearlSpec.radius) return Infinity;
  return Math.abs(x-o.pearl.x)/pearlSpec.speed;
}
function cannonHeight(travel) {
  const u=travel/cannonSpec.bounce;
  if (u<1) return 104+96*u-178*u*u;
  const v=(travel-cannonSpec.bounce)/cannonSpec.second;
  return 22+464*v*(1-v);
}
const anchorOpen=p=>p.action==='special' && p.hero.ability==='anchor' && !p.reflected &&
  p.time+1e-9>=anchorSpec.guard && p.time+1e-9<anchorSpec.close;
function anchorArrival(p,o) {
  const s=cannonSpec;
  if (o.ball && !o.ball.reflected) return projectileArrival(p,o.ball,s,anchorSpec.reflectRange);
  if (o.action!=='special' || o.hero.ability!=='cannon' || o.struck) return Infinity;
  const gap=(p.x-o.x)*o.dir-s.offset-anchorSpec.reflectRange;
  if (gap>s.bounce+s.second || (p.x-o.x)*o.dir<=0) return Infinity;
  return s.wind-o.time+Math.max(0,gap)/s.speed;
}
const ridgeArrival=(p,r)=>projectileArrival(p,r,ridgeSpec);
function chimeArrival(p,o) {
  let first=Infinity;
  for (const r of o.chimes) if (!r.spent) first=Math.min(first,projectileArrival(p,r,chimeSpec));
  return first;
}
const axeArmored=p=>p.action==='special' && p.hero.ability==='icebreaker' && !p.armorSpent &&
  p.time+1e-9>=icebreakerSpec.armorStart && p.time+1e-9<icebreakerSpec.armorEnd;
function harpoonArrival(p,o) {
  if (o.action!=='special' || o.hero.ability!=='harpoon') return Infinity;
  if (o.harpoon && !o.harpoon.hooked) return projectileArrival(p,o.harpoon,harpoonSpec);
  const ahead=(p.x-o.x)*o.dir;
  if (o.struck || ahead<0 || ahead>o.hero.aiRange) return Infinity;
  return harpoonSpec.wind-o.time+Math.max(0,ahead-harpoonSpec.offset-harpoonSpec.radius)/harpoonSpec.speed;
}
const rootedSpecial=p=>p.rootTime>0 && ['dive','warp','lunge','slide','wheel','recall','ram','shell','jaws','uppercut','wok','antler'].includes(p.hero.ability);
function inPhantomReach(p,ghost) {
  const ahead=(p.x-ghost.x)*ghost.dir;
  return ahead>=0 && ahead<=phantomSpec.range && p.y<=phantomSpec.height;
}
// A gold cue invites a new block now. The player must be free to act and
// past the repeated-block penalty, even if the wave is already in reach.
function canParryRidge(p,r) {
  return !!r && !p.y && !p.stun && !p.invincible && !p.lastBlock && !p.buffer &&
    (p.action==='idle' || p.action==='walk') && ridgeArrival(p,r)<parryWindow;
}
function inFanReach(p,o) {
  const attack=attackFor(p);
  const travel=p.fanPhase || p.rootTime ? 0:fanSpeed*Math.max(0,fansSpec.wind-Math.max(fanStart,p.time));
  const ahead=(o.x-p.x)*p.dir;
  return ahead>0 && ahead<=attack.range+travel && Math.abs(p.y-o.y)<=fansSpec.height;
}
const aegisOpen=p=>p.hero.ability==='aegis' && p.action==='special' && !p.caught && p.time<aegisSpec.guard;
const clamp = (n,lo,hi) => Math.min(hi, Math.max(lo,n));
const beaconX=(x,dir)=>clamp(x+dir*beaconSpec.reach,70,1210);
const mineX=(x,dir)=>clamp(x+dir*mineSpec.reach,70,1210);
const quakeRange=485, quakeHeight=45;
const lungeGap=112;
const dashGuard=.15;
const parryWindow=.21;
const warningTime=.27;

// One mask per active simulation tick. Keep the order stable for saved tapes.
const recordingKeys=['left','right','jump','dash','block','light','heavy','special'];
const mirroredRecordingKeys=['right','left',...recordingKeys.slice(2)];
const recordingTicks=480,recordingDelay=120;
const recordingDash=1<<recordingKeys.indexOf('dash'),dashLeftBit=256,dashRightBit=512;
function recordingMask(input) {
  let mask=0;
  for (let i=0;i<recordingKeys.length;i++) if (input[recordingKeys[i]]) mask|=1<<i;
  if (input.dash && input.dashDirection===-1) mask|=dashLeftBit;
  if (input.dash && input.dashDirection===1) mask|=dashRightBit;
  return mask;
}
function recordingInput(mask,mirror=false) {
  const input={},keys=mirror ? mirroredRecordingKeys:recordingKeys;
  for (let i=0;i<keys.length;i++) {
    if (mask & (1<<i)) input[keys[i]]=true;
  }
  if (mask & dashLeftBit) input.dashDirection=mirror ? 1:-1;
  if (mask & dashRightBit) input.dashDirection=mirror ? -1:1;
  return input;
}
function validRecording(tape) {
  // The only own keys are the frame indices and the array's length.
  if (!Array.isArray(tape) || tape.length!==recordingTicks || Reflect.ownKeys(tape).length!==recordingTicks+1) return false;
  let active=false;
  for (let i=0;i<recordingTicks;i++) {
    // Reject holes, unknown bits, conflicting headings and a heading without a dash.
    const mask=Object.getOwnPropertyDescriptor(tape,i)?.value;
    if (!Number.isInteger(mask) || mask<0 || mask>=dashLeftBit+dashRightBit ||
        (mask>=dashLeftBit && !(mask & recordingDash))) return false;
    if (mask) active=true;
  }
  return active;
}

// Slot zero keeps the original field so a single old recording needs no migration.
const recordingFields=['recordTape','recordTape2','recordTape3'];
function recordingField(save,index) {
  if (!save || typeof save!=='object' || Array.isArray(save)) return null;
  return Number.isInteger(index) && index>=0 && index<recordingFields.length ? recordingFields[index]:null;
}
function recordingAt(save,index) {
  const key=recordingField(save,index);
  if (!key) return null;
  const tape=Object.getOwnPropertyDescriptor(save,key)?.value;
  return validRecording(tape) ? tape:null;
}
function latestRecording(save) {
  const index=save && Object.getOwnPropertyDescriptor(save,'recordSlot')?.value;
  if (recordingAt(save,index)) return index;
  for (let i=0;i<recordingFields.length;i++) if (recordingAt(save,i)) return i;
  return 0;
}
function storeRecording(save,index,tape) {
  const key=recordingField(save,index);
  if (!key || !validRecording(tape)) return false;
  // Check both destinations before replacing a working take or its shortcut.
  for (const field of [key,'recordSlot']) {
    const own=Object.getOwnPropertyDescriptor(save,field);
    if (own ? !own.writable : field in save || !Object.isExtensible(save)) return false;
  }
  save[key]=tape.slice();
  save.recordSlot=index;
  return true;
}

function fighter(id,side) {
  return {
    id, side, hero:heroes[id], x:side ? 940:340, y:0, dir:side ? -1:1, vx:0, vy:0,
    hp:100, trailHp:100, energy:40, action:'idle', time:0, cooldown:0, combo:0, comboTime:0,
    stun:0, buffer:'', bufferTime:0, bufferHeading:0, chain:0, chainTime:0, flash:0, shield:0, geyserX:null, caught:false,
    think:0, intent:{}, invincible:0, heading:0, label:'', labelTime:0, lastBlock:0, fanPhase:0, ridge:null,
    dive:null, phantomX:null, phantom:null, thorn:null, rootTime:0,
    hammerHold:false, hammerCharged:false, hammerLatched:false,
    tempoPhase:0, tempoReady:false, tempoQueued:false, tempoDown:false, tempoAt:null, sandTime:0,
    harpoon:null, hookTime:0, armorSpent:false, slideSlipped:false, mine:null, wheel:null, trumpX:null,
    gear:null, piston:null, recall:null, chimes:[], ball:null, reflected:false,
    falcon:null, clawBoost:false, clawAt:0,
    pearl:null, pearlQueued:false, pearlDown:false, surgePhase:0, surgeBoost:false,
    grapple:null, grabbed:null, grappleLanded:false, wyrm:null, roarBoost:false,
    draw:null, drawLatched:false, ram:null, javelinX:null, aftershock:null, scarab:null, jaws:null,
    paint:null, paintTime:0, flock:null, rock:null, bunny:null, spring:null,
    pepper:null, pepperReady:false, pepperDown:false,
    prism:null, prismReady:false, prismDown:false, shell:null,
    pollen:null, pollenReady:false, pollenDown:false, pollenQueued:false,
    lens:null, lensX:null, lensReady:false, lensDown:false
  };
}
class Match {
  constructor(mode, ids, arena, level, sound, run=null, trial=null) {
    this.mode=mode;
    this.ids=ids;
    this.arena=arena;
    this.level=level;
    this.sound=sound;
    this.practice=mode==='training';
    this.wins=[0,0];
    this.round=run ? run.wins+1:1;
    this.checkpoint=run;
    this.trial=trial;
    this.clock=0;
    this.lesson=0;
    this.targetWins=mode==='survival' || mode==='storm' ? 1:2;
    this.reset();
  }
  reset(announce=true) {
    this.f=this.ids.map(fighter);
    this.time=this.mode==='storm' ? stormRules.time:75;
    if (this.mode==='storm') {
      for (const p of this.f) p.energy=stormRules.energy;
      if (this.trial?.startHP!=null) this.f[0].hp=this.f[0].trailHp=this.trial.startHP;
      const gap=this.trial?.startGap;
      if (gap) {
        const center=this.trial.startCenter??640;
        this.f[0].x=center-gap/2;
        this.f[1].x=center+gap/2;
      }
    }
    // A draw replays the trial. Only actions in the winning round count.
    if (!this.stats || this.mode==='storm') {
      this.stats=this.ids.map(()=>({hits:0, best:0, parries:0, specials:0, catches:0, geysers:0,
        fans:0, ridges:0, dives:0, phantoms:0, dodges:0, hammers:0, charged:0, roots:0, boundHits:0,
        tempoFinish:0, marks:0, bursts:0, cleanses:0, harpoons:0, icebreakers:0, hookHits:0,
        slides:0, slips:0, mines:0, wheels:0, trumps:0, vaults:0, gears:0, boosts:0, pistons:0, walls:0,
        recalls:0, chimes:0, absorbs:0, resonances:0, cannons:0, bounces:0, anchors:0, reflects:0, returns:0,
        falcons:0,claws:0,swats:0,pounces:0,pearls:0,autoPearls:0,manualPearls:0,thrusts:0,waves:0,surges:0,
        rails:0,bullseyes:0,longShots:0,grapples:0,wyrms:0,spires:0,roars:0,roarCatches:0,lionHits:0,
        draws:0,perfectDraws:0,rams:0,bullRushes:0,javelins:0,centers:0,stomps:0,aftershocks:0,
        scarabs:0,sunHits:0,bites:0,fangs:0,paints:0,paintHits:0,uppercuts:0,risingHits:0,
        flocks:0,drained:0,rocks:0,directRocks:0,bunnies:0,longHops:0,springs:0,tips:0,
        peppers:0,hotPeppers:0,woks:0,wokBreaks:0,
        prisms:0,prismReturns:0,doublePrisms:0,shells:0,fastShells:0,
        pollens:0,manualPollens:0,pollenCores:0,antlers:0,lenses:0,lensCores:0,escorts:0}));
    }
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
    if (this.mode==='survival' && this.checkpoint) {
      this.f[0].hp=this.f[0].trailHp=this.checkpoint.hp;
      this.f[0].energy=this.checkpoint.energy;
    }
    if (this.practice) {
      this.f[0].energy=100;
      this.placeTraining();
      this.drillTime=0;
    }
    if (announce) this.sound('round');
  }
  effect(type,p,color=p.hero.color,x=p.x,y=p.y+100,dir=p.dir) {
    this.effects.push({type,x,y,color,dir,age:0,seed:Math.random()*10});
  }
  say(p,text) {
    p.label=text;
    p.labelTime=.78;
  }
  set(p,action) {
    if (p.grapple) {
      // A lingering projectile can interrupt a throw in mid-lift.
      const target=this.f[1-p.side];
      target.grabbed=p.grapple=null;
      target.stun=0;
    }
    if (p.grabbed) this.f[1-p.side].grapple=p.grabbed=null;
    if (action==='hurt') {
      p.hookTime=0;
      p.piston=null;
      if (p.harpoon?.hooked) {
        // Cutting the cable leaves only the ordinary hit stun.
        const target=this.f[1-p.side];
        target.stun=Math.min(target.stun,Math.max(0,.24-p.harpoon.elapsed));
        if (p.buffer==='light') p.buffer='';
      }
      p.harpoon=null;
    }
    if (p.action==='special') {
      p.geyserX=null;
      p.caught=false;
      p.fanPhase=0;
      p.dive=null;
      p.phantomX=null;
      p.hammerHold=p.hammerCharged=false;
      p.pepperReady=false;
      p.tempoPhase=0;
      p.tempoReady=p.tempoQueued=false;
      p.tempoAt=null;
      p.armorSpent=false;
      p.slideSlipped=false;
      p.wheel=null;
      p.jaws=null;
      p.spring=null;
      p.trumpX=null;
      p.javelinX=null;
      p.recall=null;
      p.reflected=false;
      p.clawBoost=false;
      p.clawAt=0;
      p.surgePhase=0;
      p.surgeBoost=false;
      p.roarBoost=false;
      p.draw=p.ram=p.shell=null;
      p.lens=p.lensX=null;
      p.lensReady=false;
      p.prismReady=false;
      if (p.wyrm && !p.wyrm.released) p.wyrm=null;
      if (!p.pearl) p.pearlQueued=false;
    }
    p.grappleLanded=false;
    p.action=action;
    p.dodgeReady=action==='dash';
    p.time=0;
    p.struck=false;
  }
  get goal() {
    return this.practice ? this.drill || lessons[this.lesson]?.goal : null;
  }
  // Mirror spawn points only. The player still owns slot 0 and the trainer slot 1.
  placeTraining(playerX=340,trainerX=705) {
    const [player,trainer]=this.f;
    player.x=this.trainingRight ? 1280-playerX:playerX;
    trainer.x=this.trainingRight ? 1280-trainerX:trainerX;
    player.dir=this.trainingRight ? -1:1;
    trainer.dir=-player.dir;
  }
  startDrill(name,repeat=false) {
    const recording=name==='recording';
    const tape=recording && repeat && validRecording(this.recordTape) ? this.recordTape:null;
    this.reset(!repeat);
    this.lesson=lessons.length;
    this.drill=name;
    if (!repeat) this.tries=this.successes=0;
    this.feedback='';
    this.seriesStage=name==='series' ? 'wait':null;
    this.recordTape=tape||[];
    // Per-loop contacts, separate from the cumulative fight statistics.
    this.recordDefense=tape ? {parries:0,blocks:0,hits:0}:null;
    this.recordPhase=recording ? (tape?'ready':'wait'):null;
    this.recordTick=this.recordLast=0;
    if (recording) {
      this.f[1].energy=100;
      this.placeTraining(560,720);
      return;
    }
    const start=this.seriesStage ? 565:340;
    this.placeTraining(start,start+150);
  }
  startPlayback(tape) {
    if (!this.practice || !validRecording(tape)) return false;
    this.recordTape=tape.slice();
    this.startDrill('recording',true);
    return true;
  }
  recordedOpponent(input) {
    if (this.recordPhase==='play') {
      const mask=this.recordTape[this.recordTick];
      if (mask) this.recordLast=mask;
      return recordingInput(mask,true);
    }
    if (this.recordPhase==='wait' || this.recordPhase==='capture') {
      const mask=recordingMask(input);
      if (this.recordPhase==='wait') {
        if (!mask) return {};
        this.recordPhase='capture';
        this.recordTick=0;
      }
      if (mask) this.recordLast=mask;
      this.recordTape.push(mask);
    }
    return {};
  }
  advanceRecording() {
    if (this.recordPhase==='wait') return;
    const running=this.recordPhase==='capture' || this.recordPhase==='play';
    if (++this.recordTick<(running ? recordingTicks:recordingDelay)) return;
    this.recordTick=0;
    if (this.recordPhase==='ready') this.recordPhase='play';
    else if (this.recordPhase==='play') this.recordPhase='tail';
    else this.startDrill('recording',true);
  }
  seriesResult(message,success=false) {
    this.tries++;
    if (success) this.successes++;
    this.feedback=message;
    this.seriesStage='result';
    this.drillTime=0;
  }
  updateSeries() {
    if (this.seriesStage==='wait') return;
    if (this.seriesStage==='result') {
      if (this.drillTime>=1.4) this.startDrill('series',true);
      return;
    }
    const [player,trainer]=this.f;
    if (this.seriesStage==='first') {
      if (trainer.action==='light' && !trainer.struck) return;
      if (trainer.action!=='light' || player.action!=='hurt') return this.seriesResult('Пропусти первый удар');
      this.parriesBeforeSecond=this.stats[0].parries;
      this.seriesStage='stun';
    }
    if (this.seriesStage==='stun' && !player.stun && !player.y &&
        ['idle','walk','block'].includes(player.action)) {
      this.seriesStage='ready';
      this.sound('guardCue');
    }
    if (trainer.action==='light' || (trainer.action==='second' && !trainer.struck)) return;
    if (this.stats[0].parries>this.parriesBeforeSecond) this.seriesResult('Второй удар парирован!',true);
    else this.seriesResult('Зажми блок сразу после первого');
  }
  parryResult(message,success) {
    if (this.goal!=='parry') return;
    this.f[1].parryAttempt=null;
    this.say(this.f[0],message);
    if (this.drill) {
      this.tries++;
      if (success) this.successes++;
      this.feedback=message;
    }
  }
  complete(goal) {
    if (this.drill || goal!==this.goal) return;
    this.lesson++;
    this.drillTime=0;
    this.sound('success');
    if (this.goal==='power') this.f[0].energy=100;
  }
  trainer(p,o,dt) {
    if (this.drill==='series') {
      this.drillTime+=dt;
      if (this.feedback || this.drillTime<1.5) return {};
      if (this.seriesStage==='wait') {
        this.seriesStage='first';
        return {light:true};
      }
      // Hold through the first attack so the real input buffer starts the second.
      return {light:p.action==='light'};
    }
    if (!this.goal || this.goal==='walk') return {};
    const distance=Math.abs(o.x-p.x);
    if (this.goal==='power' && (o.hero.ability==='geyser' || o.hero.ability==='trump')) return {};
    if (this.goal==='power' && ['tempo','hourglass'].includes(o.hero.ability)) {
      if (o.action==='special' || distance<=270) return {};
      return o.x<p.x ? {left:true}:{right:true};
    }
    if (this.goal==='power' && (o.hero.ability==='beacon' || o.hero.ability==='mine')) {
      const project=o.hero.ability==='mine'?mineX:beaconX;
      const target=o.mine?.x??project(o.x,Math.sign(p.x-o.x));
      if (o.beacon || (o.action==='special' && !o.mine) || Math.abs(p.x-target)<4) return {};
      return p.x>target ? {left:true} : {right:true};
    }
    if (this.goal==='power' && ['crescent','fans','ridge','dive','phantom','thorn','harpoon','slide','shell','wheel','gear','recall','chime','cannon','falcon','pearl','rail','wyrm','draw','ram','javelin','stomp','scarab','jaws','graffiti','flock','vaultFall','bunny','spring','pepper','prism','pollen','lens'].includes(o.hero.ability)) {
      if (o.crescent || o.ridge || o.gear || o.chimes.length || o.ball || o.falcon || o.pearl || o.phantom || o.thorn || o.scarab || o.flock || o.rock || o.bunny || o.pepper || o.prism || o.pollen || o.action==='special') return {};
      const gap=o.hero.ability==='lens'?lensSpec.range:
        ['fans','phantom','scarab','jaws','graffiti','vaultFall'].includes(o.hero.ability) ? 400:560;
      const target=clamp(o.x+Math.sign(p.x-o.x)*gap,70,1210);
      if (Math.abs(p.x-target)<4) return {};
      return p.x>target ? {left:true}:{right:true};
    }
    if (distance>183 && p.action!=='heavy') return o.x<p.x ? {left:true}:{right:true};
    if (this.goal==='power' && axeArmored(o) && !attackFor(p)) return {light:true};
    if (this.goal==='power' && roarOpen(o) && !attackFor(p)) return {light:true};
    if (this.goal==='power' && aegisOpen(o)) return {light:true};
    if (this.goal==='break' || (this.goal==='power' && o.hero.ability==='thunder')) return {block:true};
    if (this.goal!=='guard' && this.goal!=='parry') return {};
    this.drillTime+=dt;
    if (this.drillTime<1.35 || p.stun>0) return {};
    this.drillTime=0;
    return this.goal==='guard' ? {light:true}:{heavy:true};
  }
  canIntercept(p,o,d) {
    // A cast that places a marker or launches a projectile has no direct hit.
    // Use the actual hazard's clock and position once it exists.
    const guard=aegisSpec.guard;
    if (o.pepper && Math.abs(p.x-o.pepper.end)<=pepperSpec.radius && p.y<=pepperSpec.height &&
        pepperSpec.duration-o.pepper.elapsed<=guard+1e-9) return true;
    if (!p.y && bunnyArrival(p,o)<=guard) return true;
    if (p.y<=springSpec.height && springArrival(p,o)<=guard) return true;
    if (o.flock && !o.flock.slipped && p.y<=flockSpec.height && projectileArrival(p,o.flock,flockSpec)<=guard) return true;
    if (o.rock && vaultForecast(o.rock,p)?.delay<=guard+1e-9) return true;
    if (o.hero.ability==='graffiti' && o.action==='special' && !o.struck &&
        graffitiSpec.wind-o.time<=guard && aimsPaint(o,p)) return true;
    if (!p.y && o.scarab && !o.scarab.slipped && projectileArrival(p,o.scarab,scarabSpec)<=guard) return true;
    if (p.y<=stompWave.height && aftershockArrival(p,o)<=guard) return true;
    if (ramArrival(p,o)<=guard || prismArrival(p,o.prism)<=guard) return true;
    if (wyrmArrival(p,o)<=guard) return true;
    if (pearlArrival(p,o)<=guard || pollenArrival(p,o.pollen)<=guard) return true;
    if (o.falcon && falconSpec.turn+falconSpec.dive-o.falcon.elapsed<=guard &&
        Math.abs(p.x-o.falcon.mark)<=falconSpec.radius && p.y<=falconSpec.height) return true;
    if (o.mine && Math.abs(p.x-o.mine.x)<=mineSpec.radius && p.y<=mineSpec.height &&
        mineSpec.delay-o.mine.elapsed<=guard) return true;
    if (harpoonArrival(p,o)<=guard && p.y<=harpoonSpec.height) return true;
    if (projectileArrival(p,o.thorn,thornSpec)<=guard && p.y<=thornSpec.height) return true;
    if (o.phantom && phantomSpec.delay-o.phantom.elapsed<=guard && inPhantomReach(p,o.phantom)) return true;
    if (ridgeArrival(p,o.ridge)<=guard && p.y<=ridgeSpec.height) return true;
    if (projectileArrival(p,o.gear,gearSpec)<=guard && p.y<=gearSpec.height) return true;
    if (chimeArrival(p,o)<=guard && p.y<=chimeSpec.height) return true;
    if (projectileArrival(p,o.ball,cannonSpec)<=guard && !p.y) return true;
    if (o.beacon && Math.abs(p.x-o.beacon.x)<=beaconSpec.radius && p.y<=beaconSpec.height &&
        beaconSpec.delay-o.beacon.elapsed<=guard) return true;
    const c=o.crescent;
    if (c && !c.touched) {
      const gap=(p.x-c.x)*c.dir;
      const travel=Math.abs((c.returning ? c.start:c.turn)-c.x);
      if (gap>=-crescentSpec.radius && gap<=travel+crescentSpec.radius &&
          c.delay+Math.max(0,gap-crescentSpec.radius)/crescentSpec.speed<=guard) return true;
    }
    if (this.bolts.some(b=>{
      const gap=(p.x-b.x)*b.dir;
      return b.p===o && gap>=-moves.bolt.radius && p.y<b.y+12 &&
        Math.max(0,b.delay)+(gap-moves.bolt.radius)/moves.bolt.speed<=guard;
    })) return true;
    const attack=attackFor(o);
    if (!attack || o.struck || o.hammerHold || attack.wind-o.time>guard) return false;
    if (o.action==='special') {
      const plan=this.ability(o,p);
      return !!plan.hit && !plan.unblockable;
    }
    return (p.x-o.x)*o.dir>=0 && d<=attack.range+140*(attack.wind-o.time) &&
      Math.abs(p.y-o.y)<(o.action==='air'?216:152);
  }
  sparring(p,o,dt) {
    const action=this.sparMode;
    if (action==='block') {
      // This dummy always guards, even during the first parry window.
      if (p.action!=='block') p.lastBlock=parryWindow;
      return {block:true};
    }
    if (!['jump','light','heavy'].includes(action) || p.stun>0 || p.y || attackFor(p)) return {};
    if (action!=='jump' && Math.abs(p.x-o.x)>180) return o.x<p.x ? {left:true}:{right:true};
    this.drillTime+=dt;
    const delay=action==='jump' ? .55 : action==='light' ? .9 : 1.25;
    if (this.drillTime<delay) return {};
    this.drillTime=0;
    return {[action]:true};
  }
  ai(p,o,dt,random=Math.random) {
    if (this.practice) {
      if (this.drill!=='sparring') return this.trainer(p,o,dt);
      if (this.sparMode!=='ai') return this.sparring(p,o,dt);
    }
    // Open with the scripted attack, then return to the selected difficulty.
    if (this.trial?.openingCast && this.time>stormRules.time-1.15) {
      return {special:this.time>stormRules.time-.025};
    }
    p.think-=dt;
    // A tap must stay a tap even when the AI's next decision is far away.
    if (p.hammerHold) return p.chargePlan ? {special:true}:{};
    if (p.lens) {
      if (!p.lensReady || p.lensDown) return {};
      // Pick one timing error per sweep. Sometimes let the beam reach
      // the far end, giving the opponent time to approach or defend.
      if (p.lens.aim==null) {
        p.lens.aim=random()<[.46,.67,.87][this.level] ? (random()-.5)*[275,238,162][this.level]:-Infinity;
      }
      const gap=(o.x-lensCenter(p))*p.dir;
      return {special:o.y<=lensSpec.height && gap<=p.lens.aim && gap>=-lensSpec.radius};
    }
    if (p.draw) {
      // Decide once whether to try a timed shot. Never read the other player's buttons.
      if (p.draw.aimAt==null) {
        const aim=Math.abs(o.x-p.x)>310 && random()<[.18,.46,.72][this.level];
        p.draw.aimAt=aim ? .35+.14*random():0;
      }
      return {special:!p.draw.released && p.time<p.draw.aimAt};
    }
    if (p.hero.ability==='pollen' && (p.pollen || p.action==='special')) {
      const r=p.pollen;
      if (!r || !r.primed || p.pollenDown || p.pollenQueued) return {};
      // Decide once, on the visible slowdown. Leave time for a block or escape.
      if (r.tapAt==null) r.tapAt=random()<[.35,.65,.89][this.level] ? .13+.19*random():Infinity;
      return {special:r.timer>=r.tapAt && Math.abs(o.x-r.x)<=pollenSpec.radius && o.y<=pollenSpec.height};
    }
    if (p.hero.ability==='prism' && p.action==='special') {
      const r=p.prism;
      if (!r || !p.prismReady || p.prismDown) return {};
      if (r.tapAt==null) r.tapAt=random()<[.32,.62,.85][this.level] ? .71+.25*random():Infinity;
      return {special:p.time>=r.tapAt};
    }
    if (p.hero.ability==='pepper' && p.action==='special') {
      // Decide once per throw without reading the other player's buttons.
      const r=p.pepper;
      if (!r || !p.pepperReady || p.pepperDown) return {};
      if (r.tapAt==null) r.tapAt=random()<[.34,.63,.88][this.level] ? .12+.29*random():Infinity;
      return {special:r.elapsed>=r.tapAt};
    }
    if (p.hero.ability==='pearl' && ((p.action==='special' && !p.struck) || p.pearl)) {
      // Pick a reaction time once. Judge the gap from the visible orb, and
      // leave it alone if the opponent is still in the automatic blast zone.
      const r=p.pearl;
      if (!r || p.pearlQueued || p.pearlDown) return {};
      if (r.react==null) r.react=[.18,.12,.075][this.level]+random()*.075;
      const gap=(o.x-r.x)*r.dir;
      return {special:r.elapsed>=r.react && Math.abs(o.x-r.end)>pearlSpec.radius &&
        gap<=60 && gap>=-pearlSpec.radius && o.y<=pearlSpec.height};
    }
    if (doubleTap(p) && p.action==='special') {
      // Commit once, release the initial press and tap again on the chosen beat.
      if (p.tempoAt==null) {
        const follow=Math.abs(o.x-p.x)>specialTimings[p.hero.ability].range || random()<[.55,.78,.94][this.level];
        p.tempoAt=follow ? .48+.26*random():Infinity;
      }
      return p.tempoReady && p.time>=p.tempoAt ? {special:true}:{};
    }
    if (p.think>0) return p.intent;
    const level=this.level;
    const d=Math.abs(o.x-p.x);
    p.think=(.22+random()*.16)*(1.25-level*.32);
    const move=dir=>dir===1 ? 'right':'left';
    const intent={};
    const placing=p.hero.ability==='beacon';
    const tempo=p.hero.ability==='tempo',ulf=p.hero.ability==='icebreaker';
    const axe=o.action==='special' && o.hero.ability==='icebreaker' && !o.struck;
    if (axe && (d>icebreakerSpec.range || (p.x-o.x)*o.dir<0)) {
      // Stay beyond the crack in the ice while the axe is raised.
      if (p.hero.ability==='harpoon' && p.energy>=60 && d<=p.hero.aiRange &&
          random()<[.2,.45,.72][level]) intent.special=true;
      p.think=Math.min(p.think,icebreakerSpec.wind-o.time);
      p.intent=intent;
      return intent;
    }
    const mark=o.pepper?.end??o.falcon?.mark??o.dive?.x??o.geyserX??o.trumpX??o.javelinX;
    const zone=o.pepper ? pepperSpec:o.falcon ? falconSpec:o.dive ? diveSpec:o.trumpX!=null ? trumpSpec:o.javelinX!=null ? javelinSpec:geyserSpec;
    const marked=mark!=null && (!!o.pepper || !!o.falcon || !o.struck);
    const remaining=o.pepper ? pepperSpec.duration-o.pepper.elapsed:o.falcon ? falconSpec.turn+falconSpec.dive-o.falcon.elapsed:zone.wind-o.time;
    if (marked && Math.abs(p.x-mark)>zone.radius) {
      // Keep the safe position until the mark bursts or the cast is interrupted.
      p.think=Math.min(p.think,remaining);
      p.intent=intent;
      return intent;
    }
    if (o.phantom && (p.x-o.phantom.x)*o.phantom.dir>phantomSpec.range) {
      // Don't chase the retreating swordsman into the visible clone's reach.
      p.think=Math.min(p.think,phantomSpec.delay-o.phantom.elapsed);
      p.intent=intent;
      return intent;
    }
    const specialChance=p.hero.ability==='thunder' && o.action==='block' ? .85 :
      p.hero.ability==='aegis' ? (d<=aegisSpec.range && !attackFor(o) && !o.beacon &&
        !o.crescent && !o.ridge && !o.aftershock && !o.gear && !o.ball && !o.falcon && !o.pearl && !o.wyrm && !o.scarab && !o.flock && !o.rock && !o.bunny && !o.pepper && !o.prism && !o.pollen && !o.chimes.length && !o.phantom && !o.thorn && !o.harpoon && !o.mine && !this.bolts.length ? .16:0) :
      p.hero.ability==='lens' ? (o.action==='block' || d<=moves.light.range ? 0:d>350 ? .36:.16) :
      p.hero.ability==='pollen' ? (o.action==='block' || d<=moves.light.range ? 0:d>350 ? .32:.12) :
      p.hero.ability==='prism' ? (o.action==='block' || d<=moves.light.range ? 0:d>350 ? .36:.15) :
      p.hero.ability==='shell' ? (o.action==='block' || o.y>shellSpec.height ? 0:d>=shellSpec.range+shellSpec.boostAt ? .6:.21) :
      p.hero.ability==='pepper' ? (o.action==='block' || d<=moves.light.range ? 0:
        Math.abs(o.x-pepperX(p.x,Math.sign(o.x-p.x)||p.dir))<=pepperSpec.radius ? .34:0) :
      p.hero.ability==='wok' ? (o.y>wokSpec.height ? 0:o.action==='block' ? .84:d<=moves.light.range ? .12:.43) :
      p.hero.ability==='bunny' ? (o.action==='block' || d<=moves.light.range ? 0:
        d>bunnySpec.offset+bunnySpec.first+bunnySpec.radius ? .2:.1) :
      p.hero.ability==='spring' ? (o.action==='block' || o.y>springSpec.height || d<=moves.light.range ? 0:
        d>=springSpec.boostAt+springSpec.radius ? .54:.22) :
      p.hero.ability==='flock' ? (o.action==='block' || d<=moves.light.range ? 0:p.hp<93 ? .16:.1) :
      p.hero.ability==='vaultFall' ? (o.action==='block' || d<=moves.light.range ? 0:
        vaultForecast(vaultPath(p.x,Math.sign(o.x-p.x)||p.dir),o)?.direct ? .74:
        Math.abs(o.x-vaultPath(p.x,p.dir).end)<=vaultSpec.ground ? .39:0) :
      p.hero.ability==='graffiti' ? (o.action==='block' || d<170 ? 0:d>moves.light.range ? .25:.1) :
      p.hero.ability==='uppercut' ? (o.action==='block' ? 0:rising(o) ? .88:d<=moves.light.range ? .16:.52) :
      p.hero.ability==='scarab' ? (d<=moves.light.range || o.action==='block' ? 0:
        d>=scarabSpec.rise+scarabSpec.radius && d<=scarabSpec.peak+scarabSpec.radius ? .73:.37) :
      p.hero.ability==='jaws' ? (o.action==='block' || o.retreating ? 0:o.vy>0 ? .84:d<=moves.light.range ? .13:.54) :
      p.hero.ability==='javelin' ? (d<=moves.light.range || o.action==='block' ? 0:
        o.action==='walk' || o.action==='dash' ? .18:.63) :
      p.hero.ability==='stomp' ? (o.action==='block' || o.y>stompSpec.height || d<=moves.light.range ? 0:
        d<=stompSpec.range ? .56:d>415 ? .41:.15) :
      p.hero.ability==='draw' ? (o.action==='block' || o.y>drawSpec.height || d<=moves.light.range ? 0:.45) :
      p.hero.ability==='ram' ? (o.y ? 0:d>=ramSpec.range+ramSpec.boostAt ? .68:o.action==='block' ? 0:.27) :
      p.hero.ability==='wyrm' ? (o.action==='block' || d<180 ? 0:d>=400 ? .62:.31) :
      p.hero.ability==='roar' ? (o.action==='block' || o.y>roarSpec.height ? 0:.47) :
      p.hero.ability==='rail' ? (o.action==='block' || d<=moves.light.range || o.y>railSpec.height ? 0:
        d>=railSpec.near && d<=railSpec.far ? .74:d>railSpec.far ? .37:.15) :
      (p.hero.ability==='grapple' || p.hero.ability==='antler') ? (o.y || o.retreating ? 0:o.action==='block' ? .87:o.stun>.3 ? .62:.18) :
      p.hero.ability==='pearl' ? (o.action==='block' || d<185 ? .06:d>310 ? .67:.33) :
      p.hero.ability==='surge' ? (o.action==='block' || o.y>surgeSpec.height ? 0:d<=310 ? .59:.23) :
      p.hero.ability==='falcon' ? (d>230 && !clawOpen(o) && o.action!=='block' ? .62:.08) :
      p.hero.ability==='claw' ? (o.action==='block' ? 0:o.y ? .82:.34) :
      p.hero.ability==='cannon' ? (o.action==='block' || anchorOpen(o) || d<=moves.light.range ? 0:d>420 ? .68:.23) :
      p.hero.ability==='anchor' ? (o.action==='block' || o.y || o.retreating ? 0:.36) :
      p.hero.ability==='recall' ? (d>245 && o.action!=='block' && !o.y ? .64:0) :
      p.hero.ability==='chime' ? (o.action==='block' || o.y ? 0:d>260 ? .61:.26) :
      p.hero.ability==='gear' ? (o.action==='block' || d<=moves.light.range ? 0:d>420 ? .69:.28) :
      p.hero.ability==='piston' ? (o.action==='block' || o.y>pistonSpec.height ? 0 :
        (p.dir>0 ? 1210-o.x:o.x-70)<=pistonSpec.travel ? .78:.31) :
      p.hero.ability==='slide' ? (d>255 && o.action!=='block' && !o.y ? .64:0) :
      p.hero.ability==='mine' ? (Math.abs(mineX(p.x,p.dir)-o.x)<=mineSpec.radius && !o.y ? .54:0) :
      p.hero.ability==='wheel' ? (d>265 && o.action!=='block' ? .55:.09) :
      p.hero.ability==='trump' ? (d>230 && !['walk','dash','block'].includes(o.action) ? .61:.12) :
      p.hero.ability==='harpoon' ? (d>moves.light.range && o.y<=harpoonSpec.height && o.action!=='block' ? .66:0) :
      ulf ? (o.y || o.retreating ? 0:o.action==='block' ? .8:.32) :
      p.hero.ability==='forgeHammer' ? (o.action==='block' ? .88:.52) :
      tempo ? (o.action==='block' || d<=moves.light.range || d>420 || o.y>tempoSpec.height ? 0 :
        d<=tempoSpec.range ? .54:.31) :
      p.hero.ability==='hourglass' ? (d>230 ? .65:.27) :
      p.hero.ability==='thorn' ? (d>320 ? .69:.16) :
      p.hero.ability==='dive' ? (d>250 && d<=diveSpec.reach ? .7:.19) :
      p.hero.ability==='phantom' ? (d<=420 ? .67:.32) :
      p.hero.ability==='fans' ? (d>220 && o.action!=='block' ? .72:.2) :
      p.hero.ability==='ridge' ? (d>300 ? .68:.17) :
      p.hero.ability==='geyser' ? (d>300 ? .68:.14) :
      p.hero.ability==='crescent' ? (d>300 ? .7:.18):.48;
    const threat=o.beacon && Math.abs(p.x-o.beacon.x)<=beaconSpec.radius;
    const blade=o.crescent;
    const incoming=blade && !blade.touched && (p.x-blade.x)*blade.dir>=-crescentSpec.radius &&
      Math.abs(p.x-blade.x)<320;
    const thunder=o.hero.ability==='thunder' && o.action==='special' && !o.struck &&
      (p.x-o.x)*o.dir>0 && d<=o.hero.aiRange;
    const counter=p.hero.ability==='aegis' && p.energy>=60 && d<=aegisSpec.boostRange &&
      this.canIntercept(p,o,d);
    const ridge=ridgeArrival(p,o.ridge),gear=projectileArrival(p,o.gear,gearSpec);
    const chime=chimeArrival(p,o);
    const shock=aftershockArrival(p,o);
    const ball=projectileArrival(p,o.ball,cannonSpec);
    const rabbit=bunnyArrival(p,o),glove=springArrival(p,o);
    const flock=o.flock?.slipped ? Infinity:projectileArrival(p,o.flock,flockSpec);
    const rock=vaultForecast(o.rock,p);
    const beetle=o.scarab?.slipped ? Infinity:projectileArrival(p,o.scarab,scarabSpec);
    const pearl=pearlArrival(p,o);
    const intercept=p.hero.ability==='anchor' && p.energy>=60 && !p.ball ? anchorArrival(p,o):Infinity;
    const absorb=p.hero.ability==='chime' && !p.chimes.length && p.energy>=60 && d<=chimeSpec.reach &&
      (gear<Infinity && gear>=chimeSpec.wind ||
       (o.hero.ability==='gear' && o.action==='special' && !o.struck && (p.x-o.x)*o.dir>0 &&
        gearSpec.wind-o.time+(d-gearSpec.offset-gearSpec.radius)/gearSpec.speed>=chimeSpec.wind));
    const vault=p.hero.ability==='wheel' && !p.rootTime && p.energy>=60 && d<=p.hero.aiRange &&
      (ridge<Infinity && ridge>.38 || gear>.42 && gear<.92 || chime>.42 && chime<.83 || shock>.38 && shock<.8 ||
       (o.action==='special' && !o.struck &&
       ((o.hero.ability==='ridge' && d>260) || (o.hero.ability==='slide' && slideSpec.wind-o.time>.3))));
    const arrow=projectileArrival(p,o.thorn,thornSpec);
    const spear=harpoonArrival(p,o);
    const swing=o.action!=='special' && !o.struck && moves[o.action];
    const catchSwing=p.hero.ability==='roar' && !p.stun && p.energy>=60 && swing &&
      (p.x-o.x)*o.dir>0 && d<=swing.range+140*(swing.wind-o.time) &&
      swing.wind-o.time>=roarSpec.guard+dt && swing.wind-o.time<roarSpec.close;
    const beam=o.lensReady ? (p.x-lensCenter(o))*o.dir:Infinity;
    const pillar=wyrmArrival(p,o);
    const charge=ramArrival(p,o);
    const endure=ulf && p.energy>=60 && !p.stun && swing && d<=swing.range &&
      swing.wind-o.time>=icebreakerSpec.armorStart && swing.wind-o.time<icebreakerSpec.armorEnd;
    const hammer=o.action==='special' && o.hero.ability==='forgeHammer' && !o.struck &&
      !o.hammerHold && d<=attackFor(o).radius;
    const fans=o.action==='special' && o.hero.ability==='fans' && !o.struck && inFanReach(o,p);
    const timed=o.action==='special' && ['tempo','hourglass','piston','anchor','claw','surge','rail','grapple','antler','roar','wyrm','draw','ram','shell','stomp','jaws','uppercut','graffiti','wok'].includes(o.hero.ability);
    const rush=o.action==='special' && (o.hero.ability==='slide' || o.hero.ability==='recall');
    const spray=o.action==='special' && o.hero.ability==='graffiti' && !o.struck && aimsPaint(o,p);
    const paint=o.paint && !o.paint.spent && o.paint;
    const trap=o.mine;
    const mineGap=trap ? Math.abs(trap.x-p.x)-mineSpec.radius:Infinity;
    const duck=(p.hero.ability==='slide' || p.hero.ability==='shell') && p.energy>=60 && !p.rootTime && d<=p.hero.aiRange &&
      o.action==='special' && !o.struck && ['volley','thorn','harpoon','rail','draw','flock','spring','prism'].includes(o.hero.ability);
    // Schedule one decision near expiry without reacting to the player's inputs.
    if (p.sandTime>.12) p.think=Math.min(p.think,p.sandTime-.12);
    if (counter && random()<[.25,.54,.8][level]) {
      intent.special=true;
    } else if (catchSwing && random()<[.31,.6,.86][level]) {
      intent.special=true;
    } else if (spray && !p.y && random()<[.23,.65,.92][level]) {
      if (level===2 && d<=moves.light.range && graffitiSpec.wind-o.time>moves.light.wind+p.stun)
        intent.light=true;
      else intent.block=true;
    } else if (paint && !p.y && !p.rootTime && !p.cooldown &&
        (inPaint(paint,p) || Math.abs(paint.end-p.x)<80 && (paint.end-p.x)*p.dir>0) &&
        random()<[.18,.53,.82][level]) {
      // A dash through the edge consumes the entire strip on first contact.
      intent.dash=true;
    } else if (charge<=.5 && !p.y && random()<[.2,.49,.78][level]) {
      if (charge>.15 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (pillar<=.42 && !p.y && random()<[.21,.51,.8][level]) {
      if (pillar>.18 && level>0 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (!p.y && beam>=-lensSpec.radius && beam<=lensSpec.radius+80 &&
        random()<[.28,.6,.88][level]) {
      intent.block=true;
    } else if (!p.y && pollenArrival(p,o.pollen)<=.4 && random()<[.2,.47,.76][level]) {
      if (level>0 && !p.rootTime && o.pollen.timer<.14) intent.jump=true;
      else intent.block=true;
    } else if (!p.y && prismArrival(p,o.prism)<=.35 && random()<[.2,.55,.8][level]) {
      intent.block=true;
    } else if (pearl<=.3 && !p.y && random()<[.18,.48,.8][level]) {
      intent.block=true;
    } else if (o.falcon && p.hero.ability==='claw' && p.energy>=60 && remaining>clawSpec.guard &&
        random()<[.45,.71,.9][level]) {
      intent.special=true;
    } else if (intercept>=anchorSpec.guard && intercept<anchorSpec.close && random()<[.41,.68,.9][level]) {
      intent.special=true;
    } else if (!p.y && rabbit<=.42 && random()<[.26,.62,.87][level]) {
      // The higher second jump can catch a fighter on the way up.
      if (!p.rootTime && rabbit>.22 && (p.x-o.bunny.start)*o.bunny.dir<=bunnySpec.offset+bunnySpec.first)
        intent.jump=true;
      else intent.block=true;
    } else if (!p.y && glove<=.4 && random()<[.22,.55,.8][level]) {
      if (level>0 && glove>.2 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (!p.y && flock<=.42 && random()<[.28,.66,.92][level]) {
      if (flock>.2 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (!p.y && rock && rock.delay<=.42 && random()<[.19,.51,.79][level]) {
      if (!rock.direct && rock.delay>.14 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (beetle<=.42 && !p.y && random()<[.2,.49,.77][level]) {
      // Only jump over the low part. The scarab may climb into a late jump.
      const distance=(p.x-o.scarab.start)*o.scarab.dir;
      if (!p.rootTime && beetle>.18 && (distance+scarabSpec.radius<scarabSpec.rise ||
          distance-scarabSpec.radius>scarabSpec.land)) intent.jump=true;
      else intent.block=true;
    } else if (ball<=.45 && !p.y && random()<[.22,.53,.81][level]) {
      if (ball>.25 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (absorb && random()<[.42,.7,.92][level]) {
      intent.special=true;
    } else if (vault && random()<[.31,.62,.85][level]) {
      intent.special=true;
    } else if (o.wheel && inWheelReach(o,p) && random()<[.16,.46,.78][level]) {
      const left=wheelSpec.wind-o.time;
      if (level===2 && left>.28 && left<.55 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (duck && random()<[.36,.65,.87][level]) {
      intent.special=true;
    } else if (trap && !p.y && (mineGap<=0 ||
        (mineGap<105 && (trap.x-p.x)*p.dir>0 && d>204)) && random()<[.18,.5,.8][level]) {
      // Jump toward the far edge. If it is too late to clear the trigger, guard.
      if (!p.rootTime && (mineGap>35 || mineSpec.delay-trap.elapsed>.12)) {
        intent.jump=true;
        intent[move(p.dir)]=true;
      } else intent.block=true;
    } else if (rush && !o.struck && inRushReach(o,p,attackFor(o)) && random()<[.16,.47,.78][level]) {
      const left=attackFor(o).wind-o.time;
      if (level===2 && d<=moves.light.range && left>moves.light.wind+p.stun) intent.light=true;
      else if (left>.16 && level>0 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (endure && random()<[.23,.54,.8][level]) {
      intent.special=true;
    } else if (p.hookTime && d<=moves.light.range && random()<[.52,.77,.92][level]) {
      intent.light=true;
    } else if (spear<=.42 && !p.y && random()<[.2,.47,.75][level]) {
      if (spear>.2 && level>0 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (axe && random()<[.2,.52,.8][level]) {
      const left=icebreakerSpec.wind-o.time;
      if (level===2 && o.armorSpent && d<=moves.light.range && left>moves.light.wind+p.stun)
        intent.light=true;
      else if (left>.18 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (p.sandTime && random()<[.34,.65,.87][level]) {
      if (p.sandTime<=.12 && !p.cooldown && !p.rootTime) intent.dash=true;
      else if (d<=moves.light.range) intent.light=true;
      else intent[move(p.dir)]=true;
    } else if (o.hero.ability==='roar' && o.action==='special' && !o.struck &&
        this.ability(o,p).hit && random()<[.19,.48,.8][level]) {
      if (roarSpec.wind-o.time>.21 && level>0 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (timed && !o.ram && !o.shell && o.hero.ability!=='roar' && !o.struck && this.ability(o,p).hit && random()<[.19,.48,.78][level]) {
      const left=(o.draw ? drawSpec.wind:attackFor(o).wind)-o.time;
      if (level===2 && d<=moves.light.range && left>moves.light.wind+p.stun)
        intent.light=true;
      else if (o.hero.ability==='wok' && left>parryWindow) {
        // An early block is precisely what Bao wants. Give ground instead.
        if (!p.rootTime && left>.25) intent.jump=true;
        else if (!p.rootTime && !p.cooldown && left<=dashGuard) intent.dash=true;
        else intent[move(-p.dir)]=true;
      }
      else if ((o.hero.ability==='grapple' || o.hero.ability==='antler') && !p.rootTime && left>.09) intent.jump=true;
      else if ((o.hero.ability==='rail' || o.draw) && !p.rootTime && left>.19 && level>0) intent.jump=true;
      else intent.block=true;
    } else if (arrow<=.46 && !p.y && random()<[.2,.51,.78][level]) {
      if (arrow>.15 && level>0 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (hammer && random()<[.24,.58,.8][level]) {
      if (o.hammerCharged && hotHammerSpec.wind-o.time>.18 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (p.rootTime && (d>228 || moves[o.action])) {
      intent.block=true;
    } else if (Math.min(ridge,chime,shock)<=.46 && !p.y && random()<[.23,.55,.81][level]) {
      if (Math.min(ridge,chime,shock)>.12 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (gear<=.46 && !p.y && random()<[.21,.54,.82][level]) {
      if (gear>.12 && !p.rootTime) intent.jump=true;
      else intent.block=true;
    } else if (fans && random()<[.17,.46,.78][level]) {
      if (level===2 && o.fanPhase && d<=moves.light.range && fanFinish.wind-o.time>moves.light.wind+p.stun)
        intent.light=true;
      else intent.block=true;
    } else if (o.phantom && inPhantomReach(p,o.phantom) && random()<[.19,.51,.79][level]) {
      const time=phantomSpec.delay-o.phantom.elapsed;
      if (time>.19 && level>0) intent.jump=true;
      else intent.block=true;
    } else if (marked && random()<[.2,.5,.8][level]) {
      // Head for the nearest open edge, or guard if there is no time to run.
      const x=mark,r=zone.radius;
      const dir=x-r<=70 ? 1:x+r>=1210 ? -1:Math.sign(p.x-x)||-p.dir;
      const travel=(x+dir*r-p.x)*dir;
      const blocked=(zone===trumpSpec || zone===falconSpec || zone===javelinSpec || zone===pepperSpec) && d<travel+100 && (o.x-p.x)*dir>0 && !p.y;
      if (!blocked && !p.rootTime && travel<p.hero.speed*remaining) intent[move(dir)]=true;
      else intent.block=true;
    } else if (aegisOpen(o) && d<=aegisSpec.boostRange && random()<[.15,.48,.8][level]) {
      intent.block=true;
    } else if ((incoming || thunder) && random()<[.2,.55,.8][level]) {
      if (thunder && (o.time<thunderSpec.wind-parryWindow || level<2)) intent.jump=true;
      else intent.block=true;
    } else if (threat && random()<[.25,.55,.8][level]) {
      if (p.x<160 || p.x>1120) intent.jump=true;
      else intent[move(Math.sign(p.x-o.beacon.x)||-p.dir)]=true;
    } else if (placing && d<185 && p.x>130 && p.x<1150 && random()<.48) {
      intent[move(-p.dir)]=true;
    } else if ((p.hero.ability==='grapple' || p.hero.ability==='antler') && d<=moves.light.range && !aegisOpen(o) &&
        o.action!=='block' && (o.stun || p.comboTime || attackFor(o)) && random()<[.4,.66,.87][level]) {
      intent.light=true;
    } else if ((tempo || ulf || o.recall || ['slide','trump','piston','recall','chime','cannon','anchor','falcon','claw','pearl','surge','rail','wyrm','roar','ram','stomp','javelin','jaws','graffiti','uppercut','flock','vaultFall','bunny','spring','pepper','wok','prism','shell','pollen','antler','lens'].includes(p.hero.ability)) &&
        d<=moves.light.range && !aegisOpen(o) &&
        (o.stun || (o.struck && attackFor(o)) || p.comboTime || o.action==='block') &&
        random()<[.36,.57,.79][level]) {
      // Punish recovery with a quick cut. Save the slow follow-up for open space.
      if (o.action==='block') intent.heavy=true;
      else intent.light=true;
    } else if (!timed && !axe && !rush && !o.harpoon &&
        !(o.action==='special' && ['mine','wheel','trump','gear','chime','cannon','falcon','pearl','javelin','scarab','flock','vaultFall','bunny','spring','pepper','prism','pollen','lens'].includes(o.hero.ability)) &&
        d<290 && moves[o.action] && !aegisOpen(o) && random()<[.15,.48,.78][level]) {
      if (o.action==='heavy' && level>0) intent.jump=true;
      else intent.block=true;
    } else if (o.sandTime && d<360 && random()<[.23,.46,.7][level]) {
      if (p.dir===1 ? p.x>115:p.x<1165) intent[move(-p.dir)]=true;
      else intent.block=true;
    } else if (p.energy>=60 && !p.mine && !o.sandTime && !p.crescent && !p.ridge && !p.gear && !p.ball && !p.falcon && !p.wyrm && !p.chimes.length &&
        !p.phantom && !p.thorn && !p.scarab && !p.paint && !p.flock && !p.rock && !p.bunny && !p.pepper && !p.prism && !p.pollen && !rootedSpecial(p) && d<p.hero.aiRange &&
        (!placing || d>=beaconSpec.reach-beaconSpec.radius) && random()<specialChance) {
      intent.special=true;
      if (p.hero.ability==='forgeHammer') p.chargePlan=o.action==='block' || d>hammerSpec.radius || random()<.35;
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
    if (o.hp<=0) return;
    if (o.invincible>0) {
      // Only a real contact reaches hit(). A volley pays once per dash.
      if (o.action==='dash' && o.dodgeReady && o.time<dashGuard) {
        o.dodgeReady=false;
        o.energy=Math.min(100,o.energy+15);
        this.stats[o.side].dodges++;
        this.say(o,'ТОЧНЫЙ РЫВОК');
        this.effect('dodge',o,o.hero.color,o.x,o.y+100,o.heading);
        this.sound('dodge');
      }
      return;
    }
    if (roarOpen(o) && p.action!=='special' && moves[p.action]===attack) {
      o.roarBoost=true;
      this.stats[o.side].roarCatches++;
      this.effect('roarCatch',o);
      this.sound('roarCatch');
      this.freeze=Math.max(this.freeze,.05);
      return;
    }
    if (!unblockable && aegisOpen(o)) {
      o.caught=true;
      this.stats[o.side].catches++;
      this.effect('catch',o);
      this.sound('aegisCatch');
      this.freeze=Math.max(this.freeze,.05);
      return;
    }
    const blocking=o.action==='block' && !unblockable;
    const gear=attack===gearSpec || attack===fastGear;
    const pearl=attack===pearlSpec || attack===earlyPearl;
    const rail=attack===railSpec || attack===focusedRail || attack===distantRail;
    const lens=attack===lensSpec || attack===lensCoreHit;
    const javelin=attack===javelinSpec || attack===javelinCore;
    const scarab=attack===scarabSpec || attack===sunScarab;
    const glove=attack===springSpec || attack===springTip;
    const prism=attack===prismSpec || attack===prismReturn || attack===prismRepeat;
    const pollen=attack===pollenSpec || attack===pollenPop || attack===pollenGold;
    const flight=pollen ? p.pollen:prism ? p.prism:attack===pepperSpec || attack===hotPepper ? p.pepper:
      attack===bunnySpec || attack===longHop ? p.bunny:
      attack===flockSpec ? p.flock:attack===vaultSpec || attack===shardBlast ? p.rock:null;
    const remote=flight || lens || attack===graffitiSpec || scarab || javelin || attack===stompWave || attack===p.draw || attack.wyrm || rail || pearl || gear || attack.chime || attack.ball || attack===falconSpec || attack===trumpSpec || attack===mineSpec || attack===crescentSpec || attack===geyserSpec || attack===ridgeSpec ||
      attack===phantomSpec || attack===thornSpec || attack===sandBurst;
    const detached=attack===moves.bolt || attack===beaconSpec || remote;
    // A parry travels up the attached cable, unlike a free projectile.
    const contact=remote || glove || attack===harpoonSpec ? o.x : (p.x+o.x)/2;
    if (blocking && o.time<parryWindow) {
      this.say(o,'ПАРИРОВАНИЕ');
      this.stats[o.side].parries++;
      if (!o.side && this.recordDefense) this.recordDefense.parries++;
      if (!o.side) this.parryResult('ВОВРЕМЯ',true);
      if (!o.side) this.complete(this.goal==='guard'?'guard':'parry');
      o.energy=this.trial?.parryCharge ? 100:Math.min(100,o.energy+22);
      if (!detached) {
        this.set(p,'hurt');
        p.stun=.56;
        p.vx=-p.dir*330;
      }
      o.shield=.24;
      this.effect('sparks',o,'#c4fbff',contact);
      this.sound('parry');
      // Simultaneous impacts share the longest pause, regardless of player order.
      this.freeze=Math.max(this.freeze,.09);
      return 'parry';
    }
    if (attack===grappleSpec || attack===antlerSpec) {
      // Catch after checking dodge, shield and parry. No damage or star
      // until the opponent actually hits the floor.
      this.set(o,'hurt');
      p.vx=o.vx=o.vy=0;
      o.stun=attack.duration+.05;
      o.comboTime=0;
      const dir=p.dir;
      p.grapple=o.grabbed={dir,startX:o.x,startY:o.y,elapsed:0,progress:0,placed:this.clock,
        gripX:clamp(p.x+dir*lungeGap,70,1210),endX:clamp(p.x+dir*grappleSpec.landing,70,1210)};
      if (attack===antlerSpec) {
        // Make room by stepping in as the target arcs over Ruby. Even
        // against the rear wall both landing spots must fit on the stage.
        const landing=attack.landing;
        const stop=clamp(p.x+dir*80,dir>0?70+landing:70,dir<0?1210-landing:1210);
        Object.assign(p.grapple,{antler:true,origin:p.x,stop,endX:stop-dir*landing});
      }
      if (blocking) this.say(o,'ПРОБОЙ');
      const name=attack===antlerSpec?'antlerCatch':'grappleCatch';
      this.effect(name,p,p.hero.color,o.x,90);
      this.sound(name);
      return;
    }
    if (blocking && !attack.breaker) {
      if (!o.side && this.recordDefense) this.recordDefense.blocks++;
      if (!o.side) this.complete('guard');
      // Chip damage cannot finish a round or earn a direct hit.
      if (attack.chip && o.hp>1) {
        const damage=Math.min(attack.chip,o.hp-1);
        o.hp-=damage;
        this.effects.push({type:'damage',x:o.x,y:o.y+193,color:p.hero.color,age:0,damage});
      }
      this.say(o,'БЛОК');
      o.energy=Math.min(100,o.energy+6);
      o.shield=.16;
      const incoming=attack.wyrm ? p.wyrm.dir:pearl ? p.pearl.dir:attack===falconSpec ? p.falcon.dir:attack.ball ? attack.ball.dir:attack.chime ? attack.chime.dir:gear ? p.gear.dir:attack===mineSpec ? Math.sign(o.x-p.mine.x)||p.mine.dir :
        flight ? flight.dir:attack===graffitiSpec ? p.paint.dir:scarab ? p.scarab.dir:attack===stompWave ? p.aftershock.dir:attack===phantomSpec ? p.phantom.dir:attack===thornSpec ? p.thorn.dir:-o.dir;
      o.vx=incoming*155;
      this.effect('sparks',o,'#88dbff',o.x-incoming*72);
      this.sound('block');
      return;
    }
    if (!o.side && this.goal==='parry') {
      const missed=p.parryAttempt?.timedBlock ? 'УДЕРЖИВАЙ БЛОК':'ПОЗДНО';
      this.parryResult(!blocking ? missed : o.repeatGuard || o.time>attack.wind ? 'ОТПУСТИ БЛОК' : 'РАНО',false);
    }
    if (attack.quake) {
      this.effect('ice',o,p.hero.color,o.x,0);
      this.sound('iceBreak');
    }
    const base=blocking && attack.guardDamage ? attack.guardDamage : attack.damage;
    const damage=Math.round(base*p.hero.power);
    o.hp=Math.max(0,o.hp-damage);
    if (o.beacon) {
      this.effect('sparks',o,o.hero.color,o.beacon.x,12);
      this.sound('unmoor');
      o.beacon=null;
    }
    o.energy=Math.min(100,o.energy+damage*.9);
    if (p.action!=='special' && !detached) p.energy=Math.min(100,p.energy+14);
    const direction=attack.wyrm ? p.wyrm.dir:pearl ? p.pearl.dir:attack===falconSpec ? p.falcon.dir:attack.ball ? attack.ball.dir:attack.chime ? attack.chime.dir:gear ? p.gear.dir:attack===mineSpec ? Math.sign(o.x-p.mine.x)||p.mine.dir : attack===crescentSpec ? p.crescent.dir :
      flight ? flight.dir:attack===graffitiSpec ? p.paint.dir:scarab ? p.scarab.dir:attack===stompWave ? p.aftershock.dir:attack===ridgeSpec ? p.ridge.dir : attack===phantomSpec ? p.phantom.dir : Math.sign(o.x-p.x)||p.dir;
    if (o.hp && axeArmored(o) && p.action!=='special' && moves[p.action]===attack) {
      // The ordinary hit still damages, scores and charges both energy bars.
      o.armorSpent=true;
      this.effect('axeArmor',o);
      this.sound('axeArmor');
    } else {
      o.vx=direction*attack.push;
      o.vy=attack.launch||0;
      o.stun=blocking ? .63:attack.stun??.24;
      this.set(o,'hurt');
    }
    o.flash=.14;
    // Simultaneous projectiles end both chains after both hits are scored.
    if (!flight && attack!==graffitiSpec && !scarab && attack!==stompWave && !attack.wyrm && !pearl && !gear && !attack.chime && !attack.ball && attack!==falconSpec && attack!==crescentSpec && attack!==ridgeSpec && attack!==phantomSpec && attack!==thornSpec && attack!==mineSpec) o.chain=0;
    o.comboTime=0;
    p.chain++;
    p.chainTime=.84;
    const stats=this.stats[p.side];
    stats.hits++;
    if (!o.side && this.recordDefense) this.recordDefense.hits++;
    if (lens) {
      stats.lenses++;
      if (attack===lensCoreHit) {
        stats.lensCores++;
        if (!p.side && (this.practice || this.trial)) this.say(p,'ТОЧНО В ЦЕНТР');
        this.effect('lensCore',p,p.hero.color,p.lensX,0);
        this.sound('lensCore');
      } else if (!p.side && (this.practice || this.trial)) {
        this.say(p,(o.x-p.x)*p.dir>lensSpec.range+lensSpec.core ? 'ПОДОЙДИ БЛИЖЕ':
          (o.x-p.lensX)*p.dir>0 ? 'ЧУТЬ ПОЗЖЕ':'ЧУТЬ РАНЬШЕ');
      }
    }
    if (pollen) {
      stats.pollens++;
      if (attack!==pollenSpec) stats.manualPollens++;
      if (attack===pollenGold) stats.pollenCores++;
      this.effect('pollenHit',p,p.hero.color,o.x,o.y+85,direction);
      this.sound('pollenHit');
    }
    if (attack===antlerSlam) {
      stats.antlers++;
      this.effect('antlerSlam',p,p.hero.color,o.x,0);
      this.sound('antlerSlam');
    }
    if (prism) {
      stats.prisms++;
      if (attack!==prismSpec) stats.prismReturns++;
      if (attack===prismRepeat) stats.doublePrisms++;
      const name=attack===prismSpec ? 'prismHit':'prismReturn';
      this.effect(name,p,p.prism.boosted?'#ffcc40':p.hero.color,o.x,prismSpec.y,direction);
      this.sound(name);
    }
    if (attack===shellSpec || attack===fastShell) {
      stats.shells++;
      if (attack===fastShell) stats.fastShells++;
      const name=attack===fastShell?'shellGold':'shellHit';
      this.effect(name,p,p.hero.color,o.x,o.y+65,direction);
      this.sound(name);
    }
    if (attack===pepperSpec || attack===hotPepper) {
      stats.peppers++;
      if (attack===hotPepper) stats.hotPeppers++;
      this.effect('pepperHit',p,p.hero.color,o.x,60,direction);
      this.sound('pepperHit');
    }
    if (attack===wokSpec) {
      stats.woks++;
      if (blocking) stats.wokBreaks++;
      const name=blocking?'wokBreak':'wokHit';
      this.effect(name,p,p.hero.color,o.x,o.y+80,direction);
      this.sound(name);
    }
    if (attack===bunnySpec || attack===longHop) {
      stats.bunnies++;
      if (attack===longHop) stats.longHops++;
      const name=attack===longHop?'bunnyGold':'bunnyHit';
      this.effect(name,p,p.hero.color,flight.x,flight.y+35,direction);
      this.sound(name);
    }
    if (glove) {
      stats.springs++;
      if (attack===springTip) stats.tips++;
      const name=attack===springTip?'springGold':'springHit';
      this.effect(name,p,p.hero.color,p.spring.x,p.spring.y,direction);
      this.sound(name);
    }
    if (attack===flockSpec) {
      stats.flocks++;
      this.effect('flockHit',p,p.hero.color,o.x,o.y+95,direction);
      this.sound('flockHit');
    }
    if (attack===vaultSpec || attack===shardBlast) {
      stats.rocks++;
      if (attack===vaultSpec) stats.directRocks++;
      const name=attack===vaultSpec?'vaultHit':'vaultSplash';
      this.effect(name,p,p.hero.color,o.x,attack===vaultSpec?o.y+105:0,direction);
      this.sound(name);
    }
    if (attack===graffitiSpec) {
      stats.paints++;
      o.paintTime=graffitiSpec.slow;
      this.effect('graffitiHit',p,p.hero.color,o.x,0,direction);
      this.sound('graffitiHit');
    } else if (o.paintTime && p.action!=='special' && moves[p.action]===attack) stats.paintHits++;
    if (attack===uppercutSpec || attack===skyUppercut) {
      stats.uppercuts++;
      if (attack===skyUppercut) stats.risingHits++;
      const name=attack===skyUppercut?'uppercutSky':'uppercutHit';
      this.effect(name,p,p.hero.color,o.x,o.y+85,direction);
      this.sound(name);
    }
    if (scarab) {
      stats.scarabs++;
      if (attack===sunScarab) stats.sunHits++;
      const name=attack===sunScarab?'scarabGold':'scarabHit';
      this.effect(name,p,p.hero.color,p.scarab.x,p.scarab.y,direction);
      this.sound(name);
    }
    if (attack===jawsSpec || attack===fallingBite) {
      stats.bites++;
      if (attack===fallingBite) stats.fangs++;
      const name=attack===fallingBite?'jawsFang':'jawsHit';
      this.effect(name,p,p.hero.color,o.x,o.y+90,direction);
      this.sound(name);
    }
    if (javelin) {
      stats.javelins++;
      if (attack===javelinCore) stats.centers++;
      const name=attack===javelinCore ? 'javelinCenter':'javelinEdge';
      this.effect(name,p,p.hero.color,o.x,o.y+100,direction);
      this.sound(name);
    }
    if (attack===stompSpec || attack===stompWave) {
      if (attack===stompSpec) stats.stomps++;
      else stats.aftershocks++;
      this.effect('stompHit',p,p.hero.color,o.x,o.y+45,direction);
      this.sound('stompHit');
    }
    if (attack===p.draw) {
      stats.draws++;
      if (attack.perfect) stats.perfectDraws++;
      this.effect('drawHit',p,p.hero.color,o.x,drawSpec.y,direction);
      this.sound('drawHit');
    }
    if (attack===ramSpec || attack===strongRam) {
      stats.rams++;
      if (attack===strongRam) stats.bullRushes++;
      const name=attack===strongRam ? 'ramBreak':'ramHit';
      this.effect(name,p,p.hero.color,o.x,o.y+90,direction);
      this.sound(name);
    }
    if (attack.wyrm) {
      stats.wyrms++;
      if (attack.index===2) stats.spires++;
      this.effect('wyrmHit',p,p.hero.color,o.x,o.y+80,direction);
      this.sound('wyrmHit');
    }
    if (attack===roarSpec || attack===lionRoar) {
      stats.roars++;
      if (attack===lionRoar) stats.lionHits++;
      this.effect('roarHit',p,p.hero.color,o.x,o.y+90,direction);
      this.sound('roarHit');
    }
    if (rail) {
      stats.rails++;
      if (attack===focusedRail) stats.bullseyes++;
      else if (attack===distantRail) stats.longShots++;
      const name=attack===focusedRail ? 'railCrit':'railHit';
      this.effect(name,p,p.hero.color,o.x,railSpec.y);
      this.sound(name);
    }
    if (attack===grappleSlam) {
      stats.grapples++;
      this.effect('grappleSlam',p,p.hero.color,o.x,0);
      this.sound('grappleSlam');
    }
    if (attack===geyserSpec) stats.geysers++;
    if (attack===fansSpec || attack===fanFinish) stats.fans++;
    if (attack===ridgeSpec) stats.ridges++;
    if (attack===diveSpec) stats.dives++;
    if (attack===phantomSpec) stats.phantoms++;
    if (attack===hammerSpec || attack===hotHammerSpec) stats.hammers++;
    if (attack===hotHammerSpec) stats.charged++;
    if (attack===tempoFinish) stats.tempoFinish++;
    if (attack===icebreakerSpec) stats.icebreakers++;
    if (attack===slideSpec) stats.slides++;
    if (attack===mineSpec) stats.mines++;
    if (attack===wheelSpec) stats.wheels++;
    if (attack===trumpSpec) stats.trumps++;
    if (attack===recallSpec) stats.recalls++;
    if (attack===falconSpec) stats.falcons++;
    if (pearl) {
      stats.pearls++;
      if (attack===earlyPearl) stats.manualPearls++;
      else stats.autoPearls++;
    }
    if (attack===surgeSpec) {
      stats.thrusts++;
      p.surgeBoost=true;
    }
    if (attack===surgeWave || attack===surgeCrest) {
      stats.waves++;
      if (attack===surgeCrest) stats.surges++;
      this.effect('surgeHit',o,p.hero.color,o.x,o.y+90,direction);
      this.sound('surgeHit');
    }
    if (attack===clawSpec || attack===airClaw || attack===boostedClaw) {
      stats.claws++;
      if (attack===boostedClaw) stats.pounces++;
      this.effect('clawHit',o,p.hero.color,o.x,o.y+100,direction);
      this.sound('clawHit');
    }
    if (attack.ball) {
      if (attack.ball.reflected) stats.returns++;
      else {
        stats.cannons++;
        if (attack.ball.bounced) stats.bounces++;
      }
    }
    if (attack===anchorSpec) {
      stats.anchors++;
      this.effect('anchorHit',o,p.hero.color,o.x,o.y+100,direction);
      this.sound('anchorHit');
    }
    if (attack.chime) {
      stats.chimes++;
      if (attack.chime.boosted) stats.resonances++;
    }
    if (gear) stats.gears++;
    if (attack===fastGear) stats.boosts++;
    if (attack===pistonSpec) {
      stats.pistons++;
      this.effect('pistonHit',o,p.hero.color,o.x,o.y+100,direction);
      this.sound('pistonHit');
      if (o.hp) o.piston={start:o.x,dir:direction,elapsed:0,placed:this.clock};
    }
    if (attack===moves.light && p.hookTime>0) {
      stats.hookHits++;
      p.hookTime=0;
    }
    if (attack===harpoonSpec) {
      this.effect('harpoonHook',o,p.hero.color,o.x,o.y+harpoonSpec.y,p.dir);
      this.sound('harpoonHook');
      // A point-blank hit cannot push the opponent away or earn a pull.
      if (o.hp && (o.x-p.x)*p.dir>harpoonSpec.gap) {
        const r=p.harpoon;
        r.hooked=true;
        r.elapsed=0;
        r.x=r.from=o.x;
        o.y=0;
      } else o.stun=.24;
    }
    // Only a damaging hit on the caster, including a projectile, removes the mark.
    if (p.sandTime) {
      p.sandTime=0;
      stats.cleanses++;
      this.effect('sandCleanse',p);
      this.sound('sandCleanse');
    }
    if (attack===hourglassSpec) {
      stats.marks++;
      o.sandTime=hourglassSpec.delay;
      o.sandPlaced=this.clock;
      this.effect('sandMark',o,p.hero.color);
      this.sound('sandMark');
    }
    if (attack===sandBurst) stats.bursts++;
    if (o.rootTime && p.action!=='special' && moves[p.action]===attack) stats.boundHits++;
    if (attack===thornSpec) {
      stats.roots++;
      o.rootTime=thornSpec.root;
      o.y=o.vx=o.vy=0;
      if (o.buffer==='dash' || o.buffer==='jump' || (o.buffer==='special' && rootedSpecial(o))) o.buffer='';
      this.effect('thornBind',o,p.hero.color,o.x,0,p.thorn.dir);
      this.sound('thornBind');
    }
    const trial=this.trial;
    if (!p.side && trial?.trigger && stats[trial.trigger] && stats.escorts<trial.required &&
        (attack===moves.light || attack===moves.second || attack===moves.third)) {
      stats.escorts++;
    }
    stats.best=Math.max(stats.best,p.chain);
    if (p.side===0 && attack!==tempoSpec && attack!==stompSpec && attack!==harpoonSpec) {
      if (detached || p.action==='special') this.complete('power');
      else if (p.action==='third' && p.chain>=3) this.complete('combo');
      else if (attack.breaker && blocking) this.complete('break');
      else this.complete(p.action);
    }
    if (blocking && this.goal!=='parry') this.say(o,'ПРОБОЙ');
    else if (p.chain>1) this.say(p,p.chain+' × СЕРИЯ');
    this.effect('sparks',o,p.hero.color,o.x+o.dir*32);
    this.effects.push({type:'damage',x:o.x,y:o.y+193,color:p.hero.color,age:0,damage});
    this.shake=damage>=15 ? 13:6;
    this.freeze=Math.max(this.freeze,damage>=15 ? .085:.05);
    this.sound(damage>=15 ? 'crash':'hit');
  }
  // Prepare the cast against the original target. No movement or damage yet.
  ability(p,o) {
    const distance=Math.abs(o.x-p.x);
    const strike={...moves.special};
    const plan={};
    switch (p.hero.ability) {
      case 'prism':
        return {prism:true};
      case 'shell':
        plan.shell=true;
        if ((o.x-p.x)*p.dir>0 && distance<=shellSpec.range+1e-9 && o.y<=shellSpec.height)
          plan.hit=p.shell.boosted ? fastShell:shellSpec;
        return plan;
      case 'pepper':
        return {pepper:true};
      case 'wok':
        plan.wok=true;
        if (inStepReach(p,o,wokSpec)) plan.hit=wokSpec;
        return plan;
      case 'bunny':
        return {bunny:true};
      case 'spring':
        return {spring:true};
      case 'flock':
        return {flock:true};
      case 'vaultFall':
        return {rock:true};
      case 'graffiti':
        return {graffiti:true};
      case 'uppercut':
        plan.uppercut=true;
        if (inStepReach(p,o,uppercutSpec)) plan.hit=rising(o) ? skyUppercut:uppercutSpec;
        return plan;
      case 'scarab':
        return {scarab:true};
      case 'jaws':
        plan.jaws=true;
        if (inStepReach(p,o,jawsSpec)) plan.hit=falling(o) ? fallingBite:jawsSpec;
        return plan;
      case 'lens': {
        plan.lensX=p.lensX??lensCenter(p,lensAuto);
        const zone=lensZone(p,o,plan.lensX);
        if (zone) plan.hit=zone===2 ? lensCoreHit:lensSpec;
        return plan;
      }
      case 'javelin': {
        if (p.javelinX==null) return plan;
        plan.javelinX=p.javelinX;
        const offset=Math.abs(o.x-p.javelinX);
        if (offset<=javelinSpec.radius)
          plan.hit=offset<=javelinSpec.core ? javelinCore:javelinSpec;
        return plan;
      }
      case 'stomp':
        plan.stamp=attackFor(p);
        if (plan.stamp===stompSpec && (o.x-p.x)*p.dir>0 && distance<=stompSpec.range && o.y<=stompSpec.height)
          plan.hit=stompSpec;
        return plan;
      case 'draw':
        plan.draw=true;
        if ((o.x-p.x)*p.dir>0 && distance<=drawSpec.range && o.y<=drawSpec.height) {
          if (isSliding(o)) plan.slip=true;
          else plan.hit=p.draw;
        }
        return plan;
      case 'ram':
        plan.ram=true;
        if ((o.x-p.x)*p.dir>0 && distance<=ramSpec.range+1e-9 && o.y<=ramSpec.height)
          plan.hit=p.ram.boosted ? strongRam:ramSpec;
        return plan;
      case 'wyrm':
        return {wyrm:true};
      case 'roar': {
        const wave=p.roarBoost ? lionRoar:roarSpec;
        plan.roar=true;
        if (distance<=wave.range && o.y<=wave.height) plan.hit=wave;
        return plan;
      }
      case 'rail':
        plan.rail=true;
        if ((o.x-p.x)*p.dir>0 && distance<=railSpec.range && o.y<=railSpec.height) {
          if (isSliding(o)) plan.slip=true;
          else if (distance>railSpec.far) plan.hit=distantRail;
          else plan.hit=distance>=railSpec.near ? focusedRail:railSpec;
        }
        return plan;
      case 'pollen':
        return {pollen:true};
      case 'antler':
      case 'grapple': {
        const s=p.hero.ability==='antler' ? antlerSpec:grappleSpec;
        plan.grapple=true;
        if ((o.x-p.x)*p.dir>0 && distance<=s.range && o.y<=s.height) plan.hit=s;
        return plan;
      }
      case 'pearl':
        return {pearl:true,dir:Math.sign(o.x-p.x)||p.dir};
      case 'surge': {
        const s=attackFor(p);
        const left=p.surgePhase || p.rootTime ? 0:surgeSpeed*Math.max(0,s.wind-Math.max(p.time,s.start));
        plan.surgePhase=p.surgePhase+1;
        if ((o.x-p.x)*p.dir>0 && distance<=s.range+left+1e-9 && o.y<=s.height) plan.hit=s;
        return plan;
      }
      case 'falcon':
        // A jumping opponent can cross over during the wind-up. Lock both
        // the target and the direction on release, before either cast moves.
        return {falcon:clamp(o.x,p.x-falconSpec.reach,p.x+falconSpec.reach),dir:Math.sign(o.x-p.x)||p.dir};
      case 'claw': {
        const s=attackFor(p);
        const left=p.clawBoost ? s.advance*Math.max(0,s.wind-p.time)/(s.wind-p.clawAt):0;
        plan.claw=true;
        if ((o.x-p.x)*p.dir>0 && distance<=s.range+left+1e-9 && o.y<=s.height)
          plan.hit=p.clawBoost ? boostedClaw:o.y ? airClaw:clawSpec;
        return plan;
      }
      case 'cannon':
        return {cannon:true};
      case 'anchor':
        plan.anchorSlam=true;
        if ((o.x-p.x)*p.dir>0 && distance<=anchorSpec.range && o.y<=anchorSpec.height)
          plan.hit=anchorSpec;
        return plan;
      case 'chime':
        return {chime:true};
      case 'recall':
        plan.recall=true;
        if (inRushReach(p,o,recallSpec)) plan.hit=recallSpec;
        return plan;
      case 'gear':
        return {gear:true};
      case 'piston':
        plan.piston=true;
        if ((o.x-p.x)*p.dir>0 && distance<=pistonSpec.range && o.y<=pistonSpec.height)
          plan.hit=pistonSpec;
        return plan;
      case 'wheel':
        plan.wheel=true;
        if (inWheelReach(p,o)) plan.hit=wheelSpec;
        return plan;
      case 'trump':
        plan.trumpX=p.trumpX;
        if (p.trumpX!=null && Math.abs(o.x-p.trumpX)<=trumpSpec.radius) plan.hit=trumpSpec;
        return plan;
      case 'slide':
        plan.slide=true;
        if (inRushReach(p,o,slideSpec)) plan.hit=slideSpec;
        return plan;
      case 'mine':
        return {mineX:mineX(p.x,p.dir)};
      case 'harpoon':
        return {harpoon:true};
      case 'icebreaker':
        plan.axe=true;
        if ((o.x-p.x)*p.dir>0 && distance<=icebreakerSpec.range && o.y<=icebreakerSpec.height)
          plan.hit=icebreakerSpec;
        return plan;
      case 'tempo':
      case 'hourglass': {
        const attack=attackFor(p);
        plan.slash=attack;
        if ((o.x-p.x)*p.dir>0 && distance<=attack.range && Math.abs(o.y-p.y)<=attack.height)
          plan.hit=attack;
        return plan;
      }
      case 'forgeHammer': {
        const hammer=attackFor(p);
        plan.hammer=hammer;
        if (distance<=hammer.radius && o.y<=hammer.height) plan.hit=hammer;
        return plan;
      }
      case 'thorn':
        return {thorn:true};
      case 'dive':
        plan.diveX=p.dive.x;
        if (Math.abs(o.x-p.dive.x)<=diveSpec.radius && o.y<=diveSpec.height) plan.hit=diveSpec;
        return plan;
      case 'phantom':
        return {phantomX:p.phantomX};
      case 'fans':
        plan.fanPhase=p.fanPhase+1;
        if (inFanReach(p,o)) plan.hit=attackFor(p);
        return plan;
      case 'ridge':
        return {ridge:true};
      case 'geyser':
        plan.geyserX=p.geyserX;
        if (Math.abs(o.x-p.geyserX)<=geyserSpec.radius && o.y<=geyserSpec.height) plan.hit=geyserSpec;
        return plan;
      case 'aegis': {
        const range=p.caught ? aegisSpec.boostRange:aegisSpec.range;
        plan.aegis=true;
        if (distance<=range && Math.abs(o.y-p.y)<=aegisSpec.height)
          plan.hit=p.caught ? {...aegisSpec,damage:aegisSpec.boostDamage}:aegisSpec;
        return plan;
      }
      case 'lunge':
        plan.lunge=Math.min(490,Math.max(0,distance-lungeGap));
        plan.x=p.x+p.dir*plan.lunge;
        plan.effect='dash';
        strike.launch=540;
        break;
      case 'thunder': {
        const ahead=(o.x-p.x)*p.dir;
        const step=p.rootTime ? 0:ahead>0 ? clamp(ahead-100,0,thunderSpec.advance):thunderSpec.advance;
        plan.x=clamp(p.x+p.dir*step,70,1210);
        plan.thunder=true;
        if (ahead>0 && ahead-step<=thunderSpec.range && o.y<=thunderSpec.height) plan.hit=thunderSpec;
        return plan;
      }
      case 'crescent':
        return {crescent:true};
      case 'beacon':
        return {anchor:beaconX(p.x,p.dir)};
      case 'volley':
        return {volley:true};
      case 'warp':
        plan.effect='ring';
        plan.x=clamp(o.x+p.dir*122,70,1210);
        if (Math.abs(o.x-plan.x)<85) plan.x=o.x-p.dir*110;
        plan.dir=Math.sign(o.x-plan.x);
        plan.unblockable=true;
        break;
      case 'heal':
        plan.heal=16;
        strike.damage=11;
        strike.range=370;
        break;
      case 'quake':
        strike.damage=28;
        strike.range=quakeRange;
        strike.quake=true;
        strike.launch=450;
        strike.breaker=true;
        plan.effect='quake';
        if (o.y>quakeHeight) return plan;
        break;
      case 'pull':
        if (o.invincible>0) return plan;
        plan.pull=p.x+p.dir*132;
        strike.push=0;
        strike.damage=15;
        strike.stun=.95;
        break;
    }
    plan.ring=true;
    if (Math.abs((plan.pull??o.x)-(plan.x??p.x))<strike.range && o.y<240) plan.hit=strike;
    return plan;
  }
  cast(p,plan) {
    if (plan.pollen) {
      const s=pollenSpec,x=clamp(p.x+p.dir*s.offset,70,1210);
      p.pollen={x,y:s.y,start:p.x,dir:p.dir,end:clamp(p.x+p.dir*s.reach,70,1210),
        primed:false,timer:0,elapsed:0,placed:this.clock};
      p.pollenReady=true;
      this.effect('pollenLaunch',p,p.hero.color,x,s.y);
      this.sound('pollenLaunch');
    } else if (plan.prism) {
      const s=prismSpec,start=clamp(p.x+p.dir*s.offset,30,1250);
      const turn=clamp(p.x+p.dir*s.reach,30,1250);
      p.prism={start,turn,x:start,y:s.y,dir:p.dir,elapsed:0,returning:false,waiting:false,
        hit:false,touched:false,boosted:false,placed:this.clock};
      this.effect('prismThrow',p,p.hero.color,start,s.y,p.dir);
      this.sound('prismThrow');
    } else if (plan.pepper) {
      const s=pepperSpec,start=clamp(p.x+p.dir*s.offset,70,1210);
      p.pepper={start,end:pepperX(p.x,p.dir),x:start,y:135,dir:p.dir,elapsed:0,
        progress:0,boosted:false,placed:this.clock};
      this.effect('pepperThrow',p,p.hero.color,start,135);
      this.sound('pepperThrow');
    } else if (plan.wok) {
      this.effect('wokSwing',p,p.hero.color,p.x+p.dir*90,105);
      this.sound('wokSwing');
    } else if (plan.bunny) {
      const x=clamp(p.x+p.dir*bunnySpec.offset,30,1250);
      p.bunny={start:p.x,x,y:0,dir:p.dir,elapsed:0,phase:1,progress:0,placed:this.clock};
      this.effect('bunnyGo',p,p.hero.color,x,0);
      this.sound('bunnyGo');
    } else if (plan.spring) {
      const s=springSpec,x=clamp(p.x+p.dir*s.offset,30,1250);
      p.spring={x,y:s.y,dir:p.dir,travel:Math.abs(x-p.x),returning:false,boosted:false,placed:this.clock};
      this.effect('springFire',p,p.hero.color,x,s.y);
      this.sound('springFire');
    } else if (plan.flock) {
      const s=flockSpec,x=clamp(p.x+p.dir*s.offset,30,1250);
      const end=clamp(p.x+p.dir*s.reach,30,1250);
      p.flock={start:x,end,x,y:s.y,dir:p.dir,elapsed:0,placed:this.clock};
      this.effect('flockLaunch',p,p.hero.color,x,s.y);
      this.sound('flockLaunch');
    } else if (plan.rock) {
      p.rock=vaultPath(p.x,p.dir);
      p.rock.placed=this.clock;
      this.effect('vaultThrow',p,p.hero.color,p.rock.x,p.rock.y);
      this.sound('vaultThrow');
    } else if (plan.graffiti) {
      const end=clamp(p.x+p.dir*graffitiSpec.reach,70,1210);
      p.paint={start:p.x,end,dir:p.dir,elapsed:0,spent:false,placed:this.clock};
      this.effect('graffitiSpray',p,p.hero.color,p.x,0);
      this.sound('graffitiSpray');
    } else if (plan.uppercut) {
      this.effect('uppercutSwing',p,p.hero.color,p.x+85*p.dir,100);
      this.sound('uppercutSwing');
    } else if (plan.scarab) {
      const s=scarabSpec,x=clamp(p.x+p.dir*s.offset,30,1250);
      const end=clamp(p.x+p.dir*s.reach,30,1250);
      p.scarab={x,y:s.y,start:p.x,end,dir:p.dir,elapsed:0,placed:this.clock,travel:Math.abs(x-p.x),rising:false};
      this.effect('scarabLaunch',p,p.hero.color,x,s.y);
      this.sound('scarabLaunch');
    } else if (plan.jaws) {
      p.jaws.boosted=plan.hit===fallingBite;
      this.effect('jawsSnap',p,p.hero.color,p.x+95*p.dir,p.y+100);
      this.sound('jawsSnap');
    } else if (plan.lensX!=null) {
      // Coach only a timing miss. A well aimed shot that gets parried is
      // already explained by the defender's cue, not by the aim guide.
      if (!p.side && (this.practice || this.trial) && !plan.hit) {
        const o=this.f[1],ahead=(o.x-p.x)*p.dir;
        this.say(p,ahead<0 ? 'ЦЕЛЬ ПОЗАДИ':
          ahead>lensSpec.range+lensSpec.radius ? 'ПОДОЙДИ БЛИЖЕ':
          o.y>lensSpec.height ? 'ЦЕЛЬ ВЫСОКО':
          p.lensX==null ? 'ПОВТОРИ НА ×2':
          (o.x-plan.lensX)*p.dir>0 ? 'ЖМИ ПОЗЖЕ':'ЖМИ РАНЬШЕ');
      }
      p.lensX=plan.lensX;
      p.lensReady=false;
      this.effect('lensFlash',p,p.hero.color,p.lensX,0);
      this.sound('lensFlash');
    } else if (plan.javelinX!=null) {
      p.javelinX=null;
      this.effect('javelinBolt',p,p.hero.color,plan.javelinX,0);
      this.sound('javelinBolt');
    } else if (plan.stamp) {
      const second=plan.stamp===stompWave;
      p.tempoPhase=second?2:1;
      if (second) {
        // The leading edge stops at range. Its owner can be hit after launch.
        const x=clamp(p.x+p.dir*stompWave.offset,70,1210);
        const end=clamp(p.x+p.dir*(stompWave.range-stompWave.radius),70,1210);
        p.aftershock={x,start:x,end,dir:p.dir,elapsed:0,placed:this.clock};
      }
      const name=second?'stompSecond':'stompFirst';
      this.effect(name,p,p.hero.color,p.x,0);
      this.sound(name);
    } else if (plan.draw) {
      const name=p.draw.perfect ? 'drawGold':'drawShot';
      this.effect(name,p,p.hero.color,p.x,drawSpec.y);
      this.sound(name);
      if (plan.slip) this.slipUnder(this.f[1-p.side],{y:drawSpec.y});
    } else if (plan.ram || plan.shell) {
      const r=p.ram || p.shell;
      r.wind=p.time;
      r.end=p.time+r.recovery;
    } else if (plan.wyrm) {
      p.wyrm.released=true;
    } else if (plan.roar) {
      const name=p.roarBoost ? 'roarBoost':'roarWave';
      this.effect(name,p,p.hero.color,p.x,0);
      this.sound(name);
    } else if (plan.rail) {
      this.effect('railShot',p,p.hero.color,p.x,railSpec.y);
      this.sound('railShot');
      if (plan.slip) this.slipUnder(this.f[1-p.side],{y:railSpec.y});
    } else if (plan.grapple) {
      const name=p.hero.ability==='antler'?'antlerReach':'grappleReach';
      this.effect(name,p,p.hero.color,p.x,90);
      this.sound(name);
    } else if (plan.pearl) {
      const s=pearlSpec,dir=plan.dir;
      const x=clamp(p.x+dir*s.offset,35,1245),end=clamp(p.x+dir*s.reach,35,1245);
      p.pearl={x,y:s.y,dir,start:p.x,end,elapsed:0,placed:this.clock};
      this.effect('pearlLaunch',p,p.hero.color,x,s.y,dir);
      this.sound('pearlLaunch');
    } else if (plan.surgePhase) {
      p.surgePhase=plan.surgePhase;
      const name=p.surgePhase===1 ? 'surgeThrust':p.surgeBoost ? 'surgeCrest':'surgeWave';
      this.effect(name,p,p.hero.color,p.x,p.surgePhase===1 ? 90:0);
      this.sound(name);
    } else if (plan.falcon!=null) {
      const x=p.x+45*plan.dir;
      p.falcon={x,start:x,y:132,mark:plan.falcon,turn:clamp(plan.falcon+130*plan.dir,35,1245),
        dir:plan.dir,elapsed:0,placed:this.clock,returning:false};
      this.effect('falconLaunch',p,p.hero.color,x,132,plan.dir);
      this.sound('falconLaunch');
    } else if (plan.claw) {
      if (!p.rootTime) p.vy=405;
      this.effect('clawStrike',p,p.hero.color,p.x,80);
      this.sound('clawStrike');
    } else if (plan.cannon) {
      const s=cannonSpec;
      const x=clamp(p.x+p.dir*s.offset,30,1250);
      const end=clamp(x+p.dir*(s.bounce+s.second),30,1250);
      p.ball={x,start:x,end,y:cannonHeight(0),dir:p.dir,speed:s.speed,placed:this.clock,elapsed:0,
        bounced:false,reflected:false};
      this.effect('cannonFire',p,p.hero.color,x,p.ball.y);
      this.sound('cannonFire');
    } else if (plan.anchorSlam) {
      this.effect('anchorSlam',p,p.hero.color,p.x,0);
      this.sound('anchorSlam');
    } else if (plan.recall) {
      this.effect('recallHit',p);
      this.sound('recallHit');
    } else if (plan.chime) {
      // The leading edge reaches 600, including the radius of the wave.
      p.chimes=[p.dir,-p.dir].map(dir=>({dir,x:p.x,start:p.x,placed:this.clock,
        end:clamp(p.x+dir*(chimeSpec.reach-chimeSpec.radius),30,1250),elapsed:0,boosted:false}));
      this.effect('chimeRing',p,p.hero.color,p.x,0);
      this.sound('chimeRing');
    } else if (plan.gear) {
      const x=clamp(p.x+p.dir*gearSpec.offset,30,1250);
      const end=clamp(p.x+p.dir*gearSpec.reach,30,1250);
      p.gear={x,start:x,end,dir:p.dir,elapsed:0,placed:this.clock,boosted:false};
      this.effect('gearLaunch',p,p.hero.color,x,0);
      this.sound('gearLaunch');
    } else if (plan.piston) {
      this.effect('pistonBlast',p);
      this.sound('pistonBlast');
    } else if (plan.wheel) {
      p.wheel=null;
      p.y=p.vy=0;
      this.effect('wheelLand',p,p.hero.color,p.x,0);
      this.sound('wheelLand');
    } else if (plan.trumpX!=null) {
      p.trumpX=null;
      this.effect('trumpHit',p,p.hero.color,plan.trumpX,0);
      this.sound('trumpHit');
    } else if (plan.slide) {
      this.effect('slideHit',p,p.hero.color,p.x,0);
      this.sound('slideHit');
    } else if (plan.mineX!=null) {
      p.mine={x:plan.mineX,dir:p.dir,elapsed:0,placed:this.clock,armed:false};
      this.effect('mineDrop',p,p.hero.color,p.mine.x,0);
      this.sound('mineDrop');
    } else if (plan.harpoon) {
      p.vx=p.y=p.vy=0;
      const x=clamp(p.x+p.dir*harpoonSpec.offset,30,1250);
      const end=clamp(p.x+p.dir*harpoonSpec.reach,30,1250);
      p.harpoon={x,start:x,end,dir:p.dir,y:harpoonSpec.y,elapsed:0,placed:this.clock,hooked:false};
      this.effect('harpoonThrow',p,p.hero.color,x,harpoonSpec.y);
      this.sound('harpoonThrow');
    } else if (plan.axe) {
      p.y=p.vy=0;
      this.effect('axeSlam',p,p.hero.color,p.x,0);
      this.sound('axeSlam');
    } else if (plan.slash) {
      if (plan.slash===tempoSpec) p.tempoPhase=1;
      if (plan.slash===tempoFinish) p.tempoPhase=2;
      const name=plan.slash===hourglassSpec ? 'sandCast':p.tempoPhase===1 ? 'tempoCut':'tempoFinish';
      this.effect(name,p);
      this.sound(name);
    } else if (plan.hammer) {
      p.y=p.vy=0;
      const name=plan.hammer===hotHammerSpec ? 'hammerBurst':'hammerSlam';
      this.effect(name,p,p.hero.color,p.x,0);
      this.sound(name);
    } else if (plan.thorn) {
      const x=clamp(p.x+p.dir*thornSpec.offset,30,1250);
      const end=clamp(p.x+p.dir*thornSpec.reach,30,1250);
      p.thorn={x,start:x,end,y:thornSpec.y,dir:p.dir,elapsed:0,placed:this.clock};
      this.effect('thornLoose',p,p.hero.color,x,thornSpec.y);
      this.sound('thornLoose');
    } else if (plan.diveX!=null) {
      p.dive=null;
      p.y=p.vy=0;
      this.effect('diveLand',p,p.hero.color,plan.diveX,0);
      this.sound('diveLand');
    } else if (plan.phantomX!=null) {
      p.phantom={x:plan.phantomX,dir:p.dir,elapsed:0,placed:this.clock};
      p.phantomX=null;
      this.effect('phantomSplit',p,p.hero.color,plan.phantomX,100);
      this.sound('phantomSplit');
    } else if (plan.fanPhase) {
      p.fanPhase=plan.fanPhase;
      const name=p.fanPhase===1 ? 'fanOpen':'fanFinish';
      this.effect(name,p);
      this.sound(name);
    } else if (plan.ridge) {
      p.y=p.vy=0;
      const x=clamp(p.x+p.dir*ridgeSpec.offset,30,1250);
      const end=clamp(p.x+p.dir*ridgeSpec.reach,30,1250);
      p.ridge={x,start:x,end,dir:p.dir,elapsed:0,placed:this.clock,ahead:(this.f[1-p.side].x-x)*p.dir};
      this.effect('ridgeLaunch',p,p.hero.color,p.x,0);
      this.sound('ridgeLaunch');
    } else if (plan.geyserX!=null) {
      this.effect('geyser',p,p.hero.color,plan.geyserX,0);
      this.sound('geyserBurst');
    } else if (plan.aegis) {
      this.effect(p.caught ? 'sunburst':'aegis',p);
      this.sound(p.caught ? 'sunburst':'aegisWave');
    } else if (plan.thunder) {
      p.y=p.vy=0;
      this.effect('thunder',p,p.hero.color,plan.x,0);
      this.sound('thunderStrike');
    } else if (plan.crescent) {
      const x=clamp(p.x+p.dir*crescentSpec.offset,30,1250);
      const turn=clamp(p.x+p.dir*crescentSpec.reach,30,1250);
      p.crescent={x,start:x,turn,y:86,dir:p.dir,placed:this.clock,elapsed:0,
        returning:false,delay:0,touched:false};
      this.effect('gust',p,p.hero.color,x,86);
      this.sound('windThrow');
    } else if (plan.anchor!=null) {
      p.beacon={x:plan.anchor, placed:this.clock, elapsed:0, pulses:0};
      this.sound('moor');
    } else this.sound('power');
    if (plan.surgePhase!==2 && plan.fanPhase!==2 && plan.slash!==tempoFinish && plan.stamp!==stompWave && !(plan.anchorSlam && p.reflected)) this.stats[p.side].specials++;
    if (plan.volley) {
      for (let i=0;i<3;i++) this.bolts.push({p,x:p.x+p.dir*94,y:95+i*26,dir:p.dir,delay:i*.14});
    }
    if (plan.heal) p.hp=Math.min(100,p.hp+plan.heal);
    if (plan.effect) this.effect(plan.effect,p,p.hero.color,p.x,plan.effect==='quake'?0:p.y+100);
    p.x=plan.x??p.x;
    p.dir=plan.dir??p.dir;
    if (plan.ring) this.effect('ring',p);
  }
  advancePhantoms(dt) {
    if (!this.f[0].phantom && !this.f[1].phantom) return;
    const interrupted=[];
    for (const owner of this.f) {
      const ghost=owner.phantom;
      if (!ghost || ghost.placed===this.clock) continue;
      ghost.elapsed+=dt;
      if (ghost.elapsed+1e-9<phantomSpec.delay) continue;
      const target=this.f[1-owner.side];
      this.effect('phantomStrike',owner,owner.hero.color,ghost.x,100,ghost.dir);
      this.sound('phantomStrike');
      if (inPhantomReach(target,ghost)) {
        const hp=target.hp;
        this.hit(owner,target,phantomSpec);
        if (target.hp<hp) interrupted.push(target);
      }
      owner.phantom=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  slipUnder(target,shot) {
    // Once overhead, the same shot cannot hit her back when the slide ends.
    if (shot.slipped) return true;
    if (!isSliding(target)) return false;
    shot.slipped=true;
    if (!target.slideSlipped) {
      target.slideSlipped=true;
      if (!target.shell) this.stats[target.side].slips++;
      const name=target.shell ? 'shellSlip':'slideSlip';
      this.effect(name,target,target.hero.color,target.x,shot.y);
      this.sound(name);
    }
    return true;
  }
  advancePollen(dt) {
    if (!this.f[0].pollen && !this.f[1].pollen) return;
    const s=pollenSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.pollen;
      if (!r) continue;
      const o=this.f[1-p.side],manual=p.pollenQueued;
      // A tap detonates at the last visible position, even during hitstop.
      if (!manual) {
        if (r.placed!==this.clock) {
          r.elapsed+=dt;
          if (r.primed) r.timer+=dt;
          r.x+=r.dir*Math.min(Math.abs(r.end-r.x),dt*(r.primed?s.slow:s.speed));
        }
        if (!r.primed && Math.abs(r.x-o.x)<=s.trigger) {
          r.primed=true;
          this.effect('pollenPrime',p,p.hero.color,r.x,r.y,r.dir);
          this.sound('pollenPrime');
        }
        if (r.primed ? r.timer+1e-9<s.delay:Math.abs(r.end-r.x)>1e-9) continue;
      }
      const distance=Math.abs(o.x-r.x),hit=distance<=s.radius && o.y<=s.height;
      const core=hit && distance<=s.core;
      const name=!manual?'pollenBurst':core?'pollenGold':'pollenPop';
      this.effect(name,p,p.hero.color,r.x,r.y,r.dir);
      this.sound(name);
      if (hit) {
        const hp=o.hp;
        this.hit(p,o,!manual?s:core?pollenGold:pollenPop);
        if (o.hp<hp) interrupted.push(o);
      }
      p.pollen=null;
      p.pollenReady=p.pollenQueued=false;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advancePrisms(dt) {
    if (!this.f[0].prism && !this.f[1].prism) return;
    const s=prismSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.prism;
      if (!r) continue;
      if (r.placed!==this.clock) r.elapsed+=dt;
      p.prismReady=p.action==='special' && !r.boosted && p.time+1e-9>=s.open && p.time<=s.close+1e-9;
      // Even at a nearby wall the return always waits for the full tap window.
      const back=r.elapsed+s.wind-s.back;
      if (back>=-1e-9) {
        if (!r.returning) {
          r.waiting=r.touched=r.slipped=false;
          r.returning=true;
          r.dir=-r.dir;
        }
        r.x=r.turn+r.dir*Math.min(Math.abs(r.start-r.turn),s.speed*Math.max(0,back));
      } else {
        if (r.waiting) continue;
        r.x=r.start+r.dir*Math.min(Math.abs(r.turn-r.start),s.speed*r.elapsed);
        if (Math.abs(r.turn-r.x)<1e-9) {
          r.x=r.turn;
          r.waiting=true;
          this.effect('prismTurn',p,p.hero.color,r.turn,r.y,r.dir);
          this.sound('prismTurn');
        }
      }
      const o=this.f[1-p.side];
      // Resolve at most one contact per pass. Only a confirmed second tap
      // lets the return damage a target already hit on the outward pass.
      if (!r.touched && (!r.hit || r.boosted) && Math.abs(o.x-r.x)<=s.radius+1e-9 &&
          o.y<=s.height && !this.slipUnder(o,r)) {
        const hp=o.hp;
        r.touched=true;
        const attack=!r.returning ? s:r.hit ? prismRepeat:prismReturn;
        if (this.hit(p,o,attack)==='parry') {
          p.prism=null;
          p.prismReady=false;
        }
        if (o.hp<hp) {
          r.hit=true;
          interrupted.push(o);
        }
      }
      if (r.returning && Math.abs(r.x-r.start)<1e-9) p.prism=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advancePeppers(dt) {
    if (!this.f[0].pepper && !this.f[1].pepper) return;
    const s=pepperSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.pepper;
      if (!r) continue;
      // A hit cancels the second tap, but the thrown pepper stays live.
      p.pepperReady=p.action==='special' && !r.boosted && p.time+1e-9>=s.open && p.time<=s.close+1e-9;
      if (r.placed===this.clock) continue;
      r.elapsed+=dt;
      const u=r.progress=r.elapsed+1e-9>=s.duration ? 1:r.elapsed/s.duration;
      r.x=r.start+(r.end-r.start)*u;
      r.y=(1-u)*(135+650*u);
      if (u<1) continue;
      const o=this.f[1-p.side],name=r.boosted?'pepperGold':'pepperBurst';
      this.effect(name,p,p.hero.color,r.end,0,r.dir);
      this.sound(name);
      if (Math.abs(o.x-r.end)<=s.radius && o.y<=s.height) {
        const hp=o.hp;
        this.hit(p,o,r.boosted?hotPepper:s);
        if (o.hp<hp) interrupted.push(o);
      }
      p.pepper=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceBunnies(dt) {
    if (!this.f[0].bunny && !this.f[1].bunny) return;
    const s=bunnySpec,interrupted=[];
    for (const p of this.f) {
      const r=p.bunny,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      const high=r.phase===2;
      const t=high ? r.elapsed-s.hop:r.elapsed;
      const duration=high ? s.leap:s.hop;
      const u=r.progress=t+1e-9>=duration ? 1:clamp(t/duration,0,1);
      const distance=s.offset+(high ? s.first+s.second*u:s.first*u);
      r.x=clamp(r.start+r.dir*distance,30,1250);
      r.y=4*u*(1-u)*(high?s.high:s.low);
      // A contact on the landing tick still belongs to the first jump.
      if (!r.slipped && Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=r.y+35 &&
          !(r.y>=84 && this.slipUnder(o,r))) {
        const hp=o.hp;
        this.hit(p,o,high?longHop:s);
        if (o.hp<hp) interrupted.push(o);
        p.bunny=null;
      } else if (r.x===30 || r.x===1250 || (high && u===1)) p.bunny=null;
      else if (u===1) {
        r.phase=2;
        r.progress=0;
        this.effect('bunnyHop',p,p.hero.color,r.x,0,r.dir);
        this.sound('bunnyHop');
      }
    }
    for (const victim of interrupted) victim.chain=0;
  }
  retract(p) {
    const r=p.spring;
    r.returning=true;
    this.effect('springBack',p,p.hero.color,r.x,r.y,r.dir);
    this.sound('springBack');
  }
  advanceSprings(dt) {
    const [a,b]=this.f,s=springSpec;
    if (!a.spring && !b.spring) return;
    // Move both gloves first. The spring stays attached to the hand, and
    // the target can still change distance before the actual contact.
    for (const p of this.f) {
      const r=p.spring,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      if (r.returning) {
        r.travel=Math.max(s.offset,r.travel-s.back*dt);
        r.x=p.x+r.dir*r.travel;
        if (r.travel<=s.offset) p.spring=null;
        continue;
      }
      const wall=r.dir>0?1250-p.x:p.x-30;
      const ahead=(o.x-p.x)*r.dir;
      // A moving target may already overlap last tick's glove. Do not
      // advance through it and award a tip hit it never reached.
      const stop=o.y<=s.height && !r.slipped && ahead>=r.travel-s.radius ?
        Math.max(r.travel,ahead-s.radius):Infinity;
      r.travel=Math.min(wall,s.reach,r.travel+s.speed*dt,stop);
      r.x=p.x+r.dir*r.travel;
      if (!r.boosted && r.travel+1e-9>=s.boostAt) {
        r.boosted=true;
        this.effect('springReady',p,p.hero.color,r.x,r.y,r.dir);
        this.sound('springReady');
      }
    }
    const l=a.spring,r=b.spring;
    if (l && r && !l.returning && !r.returning && l.dir===-r.dir && Math.abs(l.x-r.x)<=2*s.radius) {
      this.effect('sparks',a,'#ffe993',(l.x+r.x)/2,s.y);
      this.sound('clash');
      this.freeze=Math.max(this.freeze,.05);
      this.retract(a);
      this.retract(b);
      return;
    }
    for (const p of this.f) {
      const r=p.spring,o=this.f[1-p.side];
      if (!r || r.returning || r.placed===this.clock) continue;
      if (Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=s.height && !this.slipUnder(o,r)) {
        this.hit(p,o,r.boosted?springTip:s);
        if (p.spring) this.retract(p); // A parry breaks the spring.
      } else if (r.travel>=s.reach || r.x<=30 || r.x>=1250) this.retract(p);
    }
  }
  advanceNocturne(dt) {
    const [a,b]=this.f;
    if (!a.flock && !b.flock && !a.rock && !b.rock) return;
    const impacts=[];
    for (const p of this.f) {
      const r=p.flock || p.rock;
      if (!r || r.placed===this.clock) continue;
      const o=this.f[1-p.side];
      let attack;
      if (p.flock) {
        const s=flockSpec;
        r.elapsed+=dt;
        r.x+=r.dir*Math.min(Math.abs(r.end-r.x),s.speed*dt);
        if (Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=s.height && !this.slipUnder(o,r)) attack=s;
        else if (r.x!==r.end) continue;
      } else {
        attack=vaultStep(r,dt,o);
        if (r.progress===1) {
          this.effect('vaultShatter',p,p.hero.color,r.end,0,r.dir);
          this.sound('vaultShatter');
        } else if (!attack) continue;
      }
      if (attack) {
        const hp=o.hp;
        this.hit(p,o,attack);
        if (hp>o.hp) impacts.push({p,o,drain:attack===flockSpec ? hp-o.hp:0});
      }
      p.flock=p.rock=null;
    }
    // Both projectiles resolve before life steal. A lethal exchange cannot
    // resurrect the first fighter in the loop or convert overkill into HP.
    for (const {p,o,drain} of impacts) {
      o.chain=0;
      const heal=Math.min(drain,flockSpec.heal,100-p.hp);
      if (!p.hp || !heal) continue;
      p.hp+=heal;
      p.trailHp=Math.max(p.trailHp,p.hp);
      this.stats[p.side].drained+=heal;
      this.effect('flockHeal',p,p.hero.color,p.x,p.y+105);
      this.sound('flockHeal');
    }
  }
  advancePaint(dt) {
    if (!this.f[0].paint && !this.f[1].paint) return;
    const interrupted=[];
    for (const p of this.f) {
      const r=p.paint;
      if (!r) continue;
      // The whole strip is live on release. It stays anchored to the arena
      // if Zoe changes sides, gets interrupted or moves away afterwards.
      if (r.placed!==this.clock) r.elapsed+=dt;
      if (r.elapsed+1e-9>=(r.spent ? graffitiSpec.fade:graffitiSpec.life)) {
        this.effect('graffitiFade',p,p.hero.color,(r.start+r.end)/2,0,r.dir);
        this.sound('graffitiFade');
        p.paint=null;
        continue;
      }
      const o=this.f[1-p.side];
      if (r.spent || !inPaint(r,o)) continue;
      r.spent=true;
      r.elapsed=0;
      const hp=o.hp;
      this.hit(p,o,graffitiSpec);
      if (o.hp<hp) interrupted.push(o);
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceMines(dt) {
    if (!this.f[0].mine && !this.f[1].mine) return;
    const interrupted=[];
    for (const p of this.f) {
      const r=p.mine;
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      if (r.elapsed+1e-9<mineSpec.delay) continue;
      if (r.elapsed+1e-9>=mineSpec.delay+mineSpec.life) {
        p.mine=null;
        continue;
      }
      if (!r.armed) {
        r.armed=true;
        this.effect('mineArmed',p,p.hero.color,r.x,0,r.dir);
        this.sound('mineArmed');
      }
      const o=this.f[1-p.side];
      if (Math.abs(o.x-r.x)>mineSpec.radius || o.y>mineSpec.height) continue;
      this.effect('mineBurst',p,p.hero.color,r.x,0,r.dir);
      this.sound('mineBurst');
      const hp=o.hp;
      this.hit(p,o,mineSpec);
      if (o.hp<hp) interrupted.push(o);
      p.mine=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceHarpoons(dt) {
    const [a,b]=this.f;
    if (!a.harpoon && !b.harpoon) return;
    const s=harpoonSpec;
    for (const p of this.f) {
      const r=p.harpoon;
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      if (r.hooked) {
        const o=this.f[1-p.side];
        const u=r.elapsed+1e-9>=s.reel ? 1:r.elapsed/s.reel;
        const to=p.x+r.dir*s.gap;
        r.x=o.x=r.from+(to-r.from)*u*(2-u);
        if (u<1) continue;
        this.effect('harpoonReel',o,p.hero.color,o.x,s.y,r.dir);
        this.sound('harpoonReel');
        this.stats[p.side].harpoons++;
        if (!p.side) this.complete('power');
        p.hookTime=o.stun;
        // Allow the AI to choose a follow-up after watching the whole reel.
        p.think=0;
        p.harpoon=null;
      } else {
        r.x+=r.dir*Math.min(Math.abs(r.end-r.x),s.speed*dt);
      }
    }
    // Two live cables meet before either side can cancel the other's cast.
    const l=a.harpoon,r=b.harpoon;
    if (l && r && !l.hooked && !r.hooked && l.dir===-r.dir && Math.abs(l.x-r.x)<=2*s.radius) {
      this.effect('sparks',a,'#ffe993',(l.x+r.x)/2,s.y);
      this.sound('clash');
      this.freeze=Math.max(this.freeze,.05);
      a.harpoon=b.harpoon=null;
      return;
    }
    for (const p of this.f) {
      const r=p.harpoon;
      if (!r || r.hooked || r.placed===this.clock) continue;
      const o=this.f[1-p.side];
      if (Math.abs(o.x-r.x)<=s.radius && o.y<=s.height && !this.slipUnder(o,r)) {
        this.hit(p,o,s);
        if (!r.hooked) p.harpoon=null;
      } else if (r.x===r.end) p.harpoon=null;
    }
  }
  advanceGrapple(p,o,dt) {
    const r=p.grapple,s=r.antler?antlerSpec:grappleSpec;
    if (r.placed===this.clock) return;
    r.elapsed+=dt;
    const before=r.progress;
    const u=r.progress=r.elapsed+1e-9>=s.duration ? 1:
      Math.abs(r.elapsed-s.duration/2)<1e-9 ? .5:r.elapsed/s.duration;
    // Ease into the high grip, then accelerate toward the floor. The
    // clamped endpoints also allow a vertical throw right at either wall.
    if (r.antler) {
      const t=u*u*(3-2*u);
      p.x=r.origin+(r.stop-r.origin)*t;
      o.x=r.startX+(r.endX-r.startX)*t;
      o.y=r.startY*(1-u)+4*s.peak*u*(1-u);
      if (before<.5 && u>=.5) {
        p.dir=-r.dir;
        o.dir=r.dir;
        this.effect('antlerLift',p,p.hero.color,o.x,o.y+70);
        this.sound('antlerLift');
      }
    } else if (u<.5) {
      const t=1-(1-2*u)**2;
      o.x=r.startX+(r.gripX-r.startX)*t;
      o.y=r.startY+(s.peak-r.startY)*t;
    } else {
      const t=(2*u-1)**2;
      o.x=r.gripX+(r.endX-r.gripX)*t;
      o.y=s.peak*(1-t);
      if (before<.5) {
        this.effect('grappleLift',p,p.hero.color,o.x,o.y+80);
        this.sound('grappleLift');
      }
    }
    o.vx=o.vy=0;
    if (u<1) return;
    p.grapple=o.grabbed=null;
    p.grappleLanded=true;
    this.hit(p,o,r.antler?antlerSlam:grappleSlam);
  }
  advancePiston(o,dt) {
    const r=o.piston,s=pistonSpec;
    // Contact at the wall counts immediately. Elsewhere only actual travel
    // during hit stun can earn the bonus, never a later walk into the wall.
    if (r.placed!==this.clock) r.elapsed+=dt;
    const progress=r.elapsed+1e-9>=s.duration ? 1:r.elapsed/s.duration;
    const wall=r.dir>0 ? 1210:70;
    const travel=s.travel*progress;
    if (travel+1e-9<Math.abs(wall-r.start)) {
      o.x=r.start+r.dir*travel;
      if (progress===1) o.piston=null;
      return;
    }
    o.x=wall;
    o.piston=null;
    const p=this.f[1-o.side];
    this.stats[p.side].walls++;
    o.hp=Math.max(0,o.hp-s.wallDamage);
    o.energy=Math.min(100,o.energy+s.wallDamage*.9);
    o.flash=.14;
    this.shake=13;
    this.freeze=Math.max(this.freeze,.06);
    this.effect('pistonWall',o,p.hero.color,o.x,o.y+100,r.dir);
    this.effects.push({type:'damage',x:o.x,y:o.y+193,color:p.hero.color,age:0,damage:s.wallDamage});
    this.sound('pistonWall');
  }
  advanceWyrms(dt) {
    if (!this.f[0].wyrm && !this.f[1].wyrm) return;
    const s=wyrmSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.wyrm,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      if (!r.released || r.elapsed+1e-9<s.wind+s.interval*r.next) continue;
      const x=r.xs[r.next],pillar=wyrmPillars[r.next++];
      this.effect(pillar.name,p,p.hero.color,x,0,r.dir);
      this.sound(pillar.name);
      // A defended contact spends the chain too. The remaining columns
      // still rise but cannot hit the opponent a second time.
      if (!r.spent && Math.abs(o.x-x)<=s.radius && o.y<=s.height) {
        const hp=o.hp;
        r.spent=true;
        this.hit(p,o,pillar);
        if (o.hp<hp) interrupted.push(o);
      }
      if (r.next===r.xs.length) p.wyrm=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advancePearls(dt) {
    if (!this.f[0].pearl && !this.f[1].pearl) return;
    const s=pearlSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.pearl,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      const before=Math.abs(r.x-r.start);
      const target=pearlTarget(p,o);
      r.elapsed+=dt;
      r.x+=r.dir*Math.min(dt*s.speed,Math.abs(target-r.x));
      const distance=Math.abs(r.x-r.start);
      const end=Math.abs(r.x-r.end)<1e-9;
      const armed=distance+1e-9>=s.arm || end;
      if (armed && before+1e-9<s.arm) {
        this.effect('pearlPrime',p,p.hero.color,r.x,r.y,r.dir);
        this.sound('pearlPrime');
      }
      // An early double tap waits for the first usable point. A nearby wall
      // may force an earlier burst. A tap at full range is no longer early.
      const manual=armed && p.pearlQueued && distance+1e-9<s.reach;
      if (!manual && !end) continue;
      const name=manual ? 'pearlPop':'pearlBurst';
      this.effect(name,p,p.hero.color,r.x,r.y,r.dir);
      this.sound(name);
      if (Math.abs(o.x-r.x)<=s.radius && o.y<=s.height) {
        const hp=o.hp;
        this.hit(p,o,manual ? earlyPearl:s);
        if (o.hp<hp) interrupted.push(o);
      }
      p.pearl=null;
      p.pearlQueued=false;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceFalcons(dt) {
    if (!this.f[0].falcon && !this.f[1].falcon) return;
    const s=falconSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.falcon,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      if (r.elapsed+1e-9<s.turn) {
        const u=r.elapsed/s.turn;
        r.x=r.start+(r.turn-r.start)*u;
        r.y=236-104*(1-u)**2;
        continue;
      }
      if (!r.returning) {
        r.returning=true;
        r.dir=-r.dir;
        this.effect('falconDive',p,p.hero.color,r.turn,236,r.dir);
        this.sound('falconDive');
      }
      const v=r.elapsed+1e-9>=s.turn+s.dive ? 1:clamp((r.elapsed-s.turn)/s.dive,0,1);
      r.x=r.turn+(r.mark-r.turn)*v;
      r.y=236-146*v*v;
      // Only the returning bird can be intercepted. A late guard still
      // works on the contact tick, before the strike reaches the target.
      if (clawOpen(o) && r.y<=200 && Math.abs(o.x-r.x)<=120) {
        o.clawBoost=true;
        o.clawAt=o.time;
        this.stats[o.side].swats++;
        this.effect('clawCatch',o,o.hero.color,r.x,r.y);
        this.sound('clawCatch');
        p.falcon=null;
        continue;
      }
      if (v<1) continue;
      this.effect('falconHit',p,p.hero.color,r.mark,r.y,r.dir);
      this.sound('falconHit');
      if (Math.abs(o.x-r.mark)<=s.radius && o.y<=s.height) {
        const hp=o.hp;
        this.hit(p,o,s);
        if (o.hp<hp) interrupted.push(o);
      }
      p.falcon=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceScarabs(dt) {
    if (!this.f[0].scarab && !this.f[1].scarab) return;
    const s=scarabSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.scarab,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      const last=Math.abs(r.end-r.start);
      let next=Math.min(last,r.travel+s.speed*dt);
      // A tick may cross both the toe of the arc and a target's leading edge.
      // Resolve at first contact, so even a fractional step can change damage.
      const contact=(o.x-r.start)*r.dir-s.radius;
      if (!r.slipped && contact>=r.travel && contact<=next && o.y<=scarabHeight(contact)+20)
        next=contact;
      r.x=r.start+r.dir*next;
      r.y=scarabHeight(next);
      r.rising=next+1e-9>=s.rise && next<=s.peak+1e-9;
      if (r.rising && r.travel+1e-9<s.rise) {
        this.effect('scarabRise',p,p.hero.color,r.x,r.y,r.dir);
        this.sound('scarabRise');
      }
      r.travel=next;
      if (!r.slipped && Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=r.y+20 &&
          !(r.y>=84 && this.slipUnder(o,r))) {
        const hp=o.hp;
        this.hit(p,o,r.rising ? sunScarab:s);
        if (o.hp<hp) interrupted.push(o);
        p.scarab=null;
      } else if (next>=last) p.scarab=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceBalls(dt) {
    if (!this.f[0].ball && !this.f[1].ball) return;
    const s=cannonSpec,interrupted=[];
    for (const p of this.f) {
      const r=p.ball,o=this.f[1-p.side];
      if (!r || r.placed===this.clock) continue;
      r.elapsed+=dt;
      let travel=Math.min(Math.abs(r.end-r.x),dt*r.speed);
      const edge=(o.x-r.x)*r.dir-s.radius;
      // A single tick can reach both the target and the deck. Test the
      // height at first contact so a late jump can't turn a hit into a bounce.
      if (!r.bounced && !r.reflected && !r.slipped && edge>=0 && edge<=travel) {
        const contact=Math.abs(r.x-r.start)+edge;
        if (contact<s.bounce && o.y<=cannonHeight(contact)+20) travel=edge;
      }
      r.x+=r.dir*travel;
      if (!r.reflected) {
        const distance=Math.abs(r.x-r.start);
        r.y=cannonHeight(distance);
        if (!r.bounced && distance+1e-9>=s.bounce) {
          r.bounced=true;
          this.effect('cannonBounce',p,p.hero.color,r.x,0,r.dir);
          this.sound('cannonBounce');
        }
        const ahead=(r.x-o.x)*o.dir;
        if (anchorOpen(o) && r.dir===-o.dir && ahead>=0 && ahead<=anchorSpec.reflectRange+1e-9) {
          // Transfer ownership once. The return starts on the next tick,
          // even when the reflecting fighter is second in the update order.
          p.ball=null;
          o.reflected=true;
          o.ball={...r,reflected:true,dir:o.dir,start:r.x,end:o.dir>0?1250:30,
            speed:anchorSpec.reflectSpeed,placed:this.clock,elapsed:0};
          this.stats[o.side].reflects++;
          this.stats[o.side].specials++;
          this.effect('anchorReflect',o,o.hero.color,r.x,r.y,o.dir);
          this.sound('anchorReflect');
          continue;
        }
      }
      if (!r.slipped && Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=r.y+20 && !(r.y>=84 && this.slipUnder(o,r))) {
        const hp=o.hp;
        this.effect('cannonHit',p,p.hero.color,r.x,r.y,r.dir);
        this.sound('cannonHit');
        this.hit(p,o,{...s,ball:r,damage:r.reflected?anchorSpec.reflectDamage:r.bounced?s.boostDamage:s.damage});
        if (o.hp<hp) interrupted.push(o);
        p.ball=null;
      } else if (r.x===r.end) p.ball=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceChimes(dt) {
    if (!this.f[0].chimes.length && !this.f[1].chimes.length) {
      this.advanceProjectiles(dt,'gear',gearSpec);
      return;
    }
    // Move both sides first. A gear and a wave meeting on the same tick
    // resolve before either can hit a fighter, including the release tick.
    const s=chimeSpec;
    for (const p of this.f) for (const r of p.chimes) {
      if (r.placed===this.clock) continue;
      r.elapsed+=dt;
      r.x+=r.dir*Math.min(Math.abs(r.end-r.x),dt*s.speed);
    }
    this.advanceProjectiles(dt,'gear',gearSpec);
    const interrupted=[];
    for (const p of this.f) {
      const o=this.f[1-p.side];
      p.chimes=p.chimes.filter(r=>{
        if (!r.spent && Math.abs(o.x-r.x)<=s.radius+1e-9 && o.y<=s.height) {
          // Both fronts belong to one strike. A dodge or parry also uses it up.
          for (const wave of p.chimes) wave.spent=true;
          this.effect('chimeHit',p,p.hero.color,r.x,0,r.dir);
          this.sound('chimeHit');
          const hp=o.hp;
          this.hit(p,o,{...s,chime:r,damage:r.boosted?s.boostDamage:s.damage});
          if (o.hp<hp) interrupted.push(o);
          return false;
        }
        return r.x!==r.end;
      });
    }
    for (const victim of interrupted) victim.chain=0;
  }
  absorbGear(p,gear) {
    const meets=r=>!r.spent && Math.abs(r.x-gear.x)<=chimeSpec.radius+gearSpec.radius+1e-9;
    // Both fronts may touch a gear near the origin. Charge the incoming side.
    const wave=p.chimes.find(r=>r.dir===-gear.dir && meets(r)) || p.chimes.find(meets);
    if (!wave) return false;
    wave.boosted=true;
    this.stats[p.side].absorbs++;
    this.effect('chimeBoost',p,p.hero.color,wave.x,0,wave.dir);
    this.sound('chimeBoost');
    return true;
  }
  advanceProjectiles(dt,key,spec) {
    if (!this.f[0][key] && !this.f[1][key]) return;
    const interrupted=[];
    for (const owner of this.f) {
      const r=owner[key];
      if (!r) continue;
      const target=this.f[1-owner.side];
      if (r.placed===this.clock) {
        if (spec===gearSpec && target.chimes.length && this.absorbGear(target,r)) owner.gear=null;
        continue;
      }
      r.elapsed+=dt;
      const distance=Math.abs(r.end-r.x);
      const speed=r.boosted ? spec.boostSpeed:spec.speed;
      let travel=Math.min(distance,speed*dt);
      if (spec===gearSpec && target.y<=spec.height) {
        // Contact just short of 300 must not round up to a boosted hit.
        const edge=(target.x-r.x)*r.dir-spec.radius;
        if (edge>=0) travel=Math.min(travel,edge);
      }
      r.x+=r.dir*travel;
      if (spec===gearSpec && target.chimes.length && this.absorbGear(target,r)) {
        owner.gear=null;
        continue;
      }
      if (spec===gearSpec && !r.boosted && Math.abs(r.x-r.start)+1e-9>=spec.boostAt) {
        r.boosted=true;
        this.effect('gearBoost',owner,owner.hero.color,r.x,0,r.dir);
        this.sound('gearBoost');
      }
      if (spec===ridgeSpec) {
        const ahead=(target.x-r.x)*r.dir;
        // A jump earns credit only when the wave actually crosses under Lyra.
        if (r.ahead>0 && ahead<=0 && target.wheel?.progress>0 && target.y>spec.height && !r.cleared) {
          r.cleared=target.wheel.cleared=true;
          this.stats[target.side].vaults++;
          this.effect('wheelClear',target,target.hero.color,target.x,0);
          this.sound('wheelClear');
        }
        r.ahead=ahead;
      }
      if (!r.cleared && Math.abs(target.x-r.x)<=spec.radius+1e-9 && target.y<=spec.height &&
          !(spec===thornSpec && this.slipUnder(target,r))) {
        const hp=target.hp;
        this.hit(owner,target,r.boosted ? fastGear:spec);
        if (target.hp<hp && target.action==='hurt') interrupted.push(target);
      } else if (distance>speed*dt) continue;
      if (spec===gearSpec) {
        this.effect('gearBreak',owner,owner.hero.color,r.x,0,r.dir);
        this.sound('gearBreak');
      }
      if (spec===ridgeSpec) {
        this.effect('ridgeBreak',owner,owner.hero.color,r.x,0,r.dir);
        this.sound('ridgeBreak');
      }
      owner[key]=null;
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceCrescents(dt) {
    if (!this.f[0].crescent && !this.f[1].crescent) return;
    const interrupted=[];
    for (const owner of this.f) {
      const c=owner.crescent;
      if (!c || c.placed===this.clock) continue;
      c.elapsed+=dt;
      if (c.delay>0) {
        c.delay=c.delay<=dt+1e-9 ? 0 : c.delay-dt;
        continue;
      }
      const end=c.returning ? c.start:c.turn;
      const remaining=Math.abs(end-c.x);
      c.x+=c.dir*Math.min(remaining,crescentSpec.speed*dt);
      const progress=Math.abs(c.x-c.start)/Math.max(1,Math.abs(c.turn-c.start));
      c.y=86+(c.returning ? -30:40)*Math.sin(Math.PI*progress);
      const target=this.f[1-owner.side];
      if (!c.touched && Math.abs(target.x-c.x)<=crescentSpec.radius && target.y<=c.y+12) {
        c.touched=true;
        const hp=target.hp;
        if (this.hit(owner,target,crescentSpec)==='parry') {
          owner.crescent=null;
          continue;
        }
        if (target.hp<hp) interrupted.push(target);
      }
      if (remaining>crescentSpec.speed*dt) continue;
      if (c.returning) {
        owner.crescent=null;
      } else {
        c.returning=true;
        c.dir=-c.dir;
        c.touched=false;
        c.delay=crescentSpec.delay;
        this.effect('gust',owner,owner.hero.color,c.x,c.y,c.dir);
        this.sound('windReturn');
      }
    }
    for (const victim of interrupted) victim.chain=0;
  }
  advanceBeacons(dt) {
    // Capture simultaneous discharges before either one can cancel the other.
    const bursts=[];
    for (const owner of this.f) {
      const marker=owner.beacon;
      if (!marker || marker.placed===this.clock) continue;
      marker.elapsed+=dt;
      if (marker.elapsed+1e-9 < (marker.pulses+1)*beaconSpec.delay/3) continue;
      marker.pulses++;
      this.sound(marker.pulses===3?'beaconLast':'beacon');
      if (marker.pulses<3) continue;
      owner.beacon=null;
      this.effect('pulse',owner,owner.hero.color,marker.x,0);
      const target=this.f[1-owner.side];
      if (Math.abs(target.x-marker.x)<=beaconSpec.radius && target.y<=beaconSpec.height)
        bursts.push([owner,target]);
    }
    for (const [owner,target] of bursts) this.hit(owner,target,beaconSpec);
  }
  advanceSand(dt) {
    // Resolve melee and projectiles first. A counter on the final tick still counts.
    if (!this.f[0].sandTime && !this.f[1].sandTime) return;
    for (const target of this.f) {
      if (!target.sandTime || target.sandPlaced===this.clock) continue;
      if (target.sandTime>dt+1e-9) {
        target.sandTime-=dt;
        continue;
      }
      target.sandTime=0;
      const owner=this.f[1-target.side];
      if (!target.hp || !owner.hp) continue;
      this.effect('sandBurst',target,owner.hero.color);
      this.sound('sandBurst');
      this.hit(owner,target,sandBurst,true);
    }
  }
  startAttack(p,key,targetX=this.f[1-p.side].x) {
    if (key==='special') {
      p.energy-=60;
      this.say(p,p.hero.special.toUpperCase());
      this.sound(windSounds[p.hero.ability] || 'charge');
      if (p.hero.ability==='dive') this.effect('diveLift',p,p.hero.color,p.x,p.y);
      else if (p.hero.ability==='phantom') this.effect('phantomStep',p,p.hero.color,p.x,100);
      else if (p.hero.ability==='forgeHammer') this.effect('hammerWind',p);
      else if (p.hero.ability==='thorn') this.effect('thornDraw',p);
      else if (['tempo','hourglass','harpoon','icebreaker','slide','mine','wheel','trump','gear','piston','recall','chime','cannon','anchor','falcon','claw','pearl','surge','rail','grapple','wyrm','roar','draw','ram','stomp','javelin','scarab','jaws','graffiti','uppercut','flock','vaultFall','bunny','spring','pepper','wok','prism','shell','pollen','antler','lens'].includes(p.hero.ability)) this.effect(windSounds[p.hero.ability],p);
      else this.effect('charge',p);
    } else {
      if (p.y>0) key='air';
      else if (key==='heavy' && p.comboTime>0 && p.combo===1) {
        key='finisher';
        this.say(p,'РАСКОЛ');
      }
      else if (key==='light') {
        p.combo=p.comboTime>0 ? (p.combo+1)%3:0;
        p.comboTime=.71;
        key=['light','second','third'][p.combo];
      }
      if (!['light','second'].includes(key)) p.comboTime=0;
      this.sound(moves[key].breaker ? 'heavy':'swing');
    }
    if (p.side && key==='heavy' && this.goal==='parry') p.parryAttempt={timedBlock:false};
    this.set(p,key);
    if (key==='special' && p.hero.ability==='lens') {
      p.lens={...lensSpec,wind:lensAuto};
      p.lensDown=true;
      p.vx=0;
      p.vy=Math.min(p.vy,-p.y/lensSpec.wind);
    }
    if (key==='special' && p.hero.ability==='draw') {
      p.draw={...drawSpec,wind:drawSpec.auto,released:false,perfect:false};
      p.drawLatched=true;
      p.vx=0;
      p.vy=Math.min(p.vy,-p.y/drawSpec.wind);
    }
    if (key==='special' && (p.hero.ability==='ram' || p.hero.ability==='shell')) {
      const s=p.hero.ability==='ram' ? ramSpec:shellSpec;
      p[p.hero.ability]={...s,startX:p.x,travel:0,boosted:false};
      p.vx=0;
      p.vy=Math.min(p.vy,-p.y/s.start);
    }
    if (key==='special' && p.hero.ability==='forgeHammer') {
      p.hammerHold=p.hammerLatched=true;
    }
    if (key==='special' && p.hero.ability==='wyrm') {
      p.wyrm={start:p.x,dir:p.dir,xs:wyrmCenters(p.x,p.dir),elapsed:0,next:0,placed:this.clock,
        released:false,spent:false};
    }
    if (key==='special' && ['forgeHammer','thorn','harpoon','icebreaker','slide','mine','gear','piston','recall','chime','cannon','anchor','falcon','claw','pearl','surge','rail','grapple','wyrm','roar','stomp','javelin','scarab','graffiti','uppercut','flock','vaultFall','bunny','spring','pepper','wok','prism','shell','pollen','antler'].includes(p.hero.ability)) {
      const s=attackFor(p);
      p.vy=Math.min(p.vy,-p.y/(s.guard??s.start??s.throw??s.wind));
    }
    if (key==='special' && p.hero.ability==='recall') {
      p.recall={x:p.x,dir:p.dir};
      p.vx=0;
    }
    if (key==='special' && p.hero.ability==='geyser') p.geyserX=targetX;
    if (key==='special' && p.hero.ability==='wheel') {
      p.wheel={progress:0,base:p.y,cleared:false};
      p.vx=p.vy=0;
    }
    if (key==='special' && p.hero.ability==='jaws') {
      p.jaws={progress:0,base:p.y,boosted:false};
      p.vx=p.vy=0;
    }
    if (key==='special' && p.hero.ability==='dive') {
      const reach=clamp(targetX-p.x,-diveSpec.reach,diveSpec.reach);
      p.dive={start:p.x,x:p.x+reach,base:p.y,travel:Math.max(0,Math.abs(reach)-lungeGap),
        progress:0,turned:false};
      p.vx=p.vy=0;
    }
    if (key==='special' && p.hero.ability==='phantom') {
      p.phantomX=p.x;
      p.phantomStill=!!p.rootTime;
      p.vx=0;
    }
    // A midair cast begins the descent during windup, before the fist hits the floor.
    if (key==='special' && p.hero.ability==='ridge') p.vy=Math.min(0,p.vy);
  }
  fly(p) {
    const d=p.dive;
    const {apex,peak,wind}=diveSpec;
    const rise=Math.min(1,p.time/apex);
    const fall=clamp((p.time-apex)/(wind-apex),0,1);
    // Commit to the point at takeoff. Move by the change in progress so
    // two divers meeting in the air cannot teleport through each other.
    const progress=.22*rise+.78*fall*fall;
    p.x+=p.dir*d.travel*(progress-d.progress);
    d.progress=progress;
    p.y=peak-(peak-d.base)*(1-rise)**2-peak*fall*fall;
    if (!d.turned && p.time>=apex) {
      d.turned=true;
      this.effect('diveTurn',p);
      this.sound('diveTurn');
    }
  }
  leapBite(p,targetX,dt) {
    const r=p.jaws,s=jawsSpec;
    if (p.time+1e-9<s.start || r.progress===1) return;
    if (p.time-dt+1e-9<s.start) {
      this.effect('jawsLeap',p,p.hero.color,p.x,p.y);
      this.sound('jawsLeap');
    }
    // The bite interrupts forward movement, but the landing still follows the arc.
    const u=p.time+1e-9>=s.land ? 1:clamp((p.time-s.start)/(s.land-s.start),0,1);
    const gap=(targetX-p.x)*p.dir;
    const stop=(s.wind-s.start)/(s.land-s.start);
    const distance=s.advance*(Math.min(stop,u)-Math.min(stop,r.progress))/stop;
    p.x+=p.dir*clamp(gap-lungeGap,0,distance);
    p.y=r.base*(1-u)+4*s.peak*u*(1-u);
    r.progress=u;
  }
  turnWheel(p,targetX,dt) {
    const w=p.wheel,s=wheelSpec;
    if (p.time+1e-9<s.start) return;
    if (p.time-dt+1e-9<s.start) {
      this.effect('wheelLift',p,p.hero.color,p.x,p.y);
      this.sound('wheelLift');
    }
    const u=p.time+1e-9>=s.wind ? 1:clamp((p.time-s.start)/(s.wind-s.start),0,1);
    const gap=(targetX-p.x)*p.dir;
    p.x+=p.dir*clamp(gap-lungeGap,0,s.advance*(u-w.progress));
    p.y=w.base*(1-u)+4*s.peak*u*(1-u);
    w.progress=u;
  }
  lensPress(p,held,dt) {
    const tap=!!held && !p.lensDown;
    p.lensDown=!!held;
    if (!p.lens) return tap;
    // Lock the point the player saw, including during hitstop. Early taps
    // select the nearest point but never skip the initial wind-up.
    if (tap && !p.struck && p.lensX==null) {
      p.lensX=lensCenter(p,Math.max(lensSpec.wind,p.time));
      p.lens.wind=clamp(p.time+dt,lensSpec.wind,lensAuto);
      p.lens.end=p.lens.wind+(lensSpec.end-lensAuto);
      p.lensReady=false;
    }
    return false;
  }
  pollenPress(p,held) {
    const tap=!!held && !p.pollenDown;
    p.pollenDown=!!held;
    if (p.action!=='special' && !p.pollen) return tap;
    if (tap && p.pollenReady) {
      p.pollenQueued=true;
      p.pollenReady=false;
    }
    return false;
  }
  flightPress(p,held) {
    const key=p.hero.ability;
    const down=key==='prism'?'prismDown':'pepperDown';
    const ready=key==='prism'?'prismReady':'pepperReady';
    const tap=!!held && !p[down],r=p[key];
    p[down]=!!held;
    if (p.action!=='special' && !r) return tap;
    // Read the visible cue, including the very last ×2 frame and hitstop.
    if (tap && p[ready] && r) {
      p[ready]=false;
      r.boosted=true;
      this.effect(key+'Boost',p,p.hero.color,r.x,r.y,r.dir);
      this.sound(key+'Boost');
    }
    return false;
  }
  pearlPress(p,held) {
    const tap=!!held && !p.pearlDown;
    p.pearlDown=!!held;
    if (!p.pearl && p.action!=='special') return tap;
    if (tap && (p.pearl || !p.struck)) p.pearlQueued=true;
    return false;
  }
  tempoPress(p,held) {
    // Keep the edge latch through hitstop and recovery. A held button may
    // neither arm the finish on entering the window nor pay for another cast.
    const tap=!!held && !p.tempoDown;
    p.tempoDown=!!held;
    if (p.action!=='special') return tap;
    if (p.tempoPhase===1 && !p.tempoQueued) {
      const s=specialTimings[p.hero.ability];
      // A tap on the last visible ×2 frame arrives on the next simulation step.
      // Accept the closing tick, but don't invite another tap on that frame.
      const ready=p.time+1e-9>=s.open && p.time<=s.close+1e-9;
      const show=ready && p.time+1e-9<s.close;
      if (show && !p.tempoReady) {
        if (s===stompSpec) this.effect('stompReady',p);
        this.sound(s===stompSpec?'stompReady':'tempoCue');
      }
      p.tempoReady=show && !tap;
      if (ready && tap) {
        p.tempoQueued=true;
        p.struck=false;
      }
    }
    return false;
  }
  control(p,o,input,dt,targetX=o.x,targetY=o.y) {
    for (const field of ['cooldown','stun','flash','shield','comboTime','chainTime','invincible','labelTime','bufferTime','lastBlock']) {
      p[field]=Math.max(0,p[field]-dt);
    }
    // 18 steps of 1/120 exhaust the dash guard despite floating-point residue.
    if (p.action==='dash' && p.invincible<1e-9) p.invincible=0;
    if (p.hookTime) p.hookTime=p.hookTime<=dt+1e-9 ? 0:p.hookTime-dt;
    if (p.paintTime>0) p.paintTime=p.paintTime<=dt+1e-9 ? 0:p.paintTime-dt;
    if (p.rootTime>0) {
      p.rootTime=p.rootTime<=dt+1e-9 ? 0:p.rootTime-dt;
      p.vx=p.vy=0;
    }
    const skipLens=p.hero.ability==='lens' && !this.lensPress(p,input.special,dt);
    if (!input.special) p.hammerLatched=false;
    // Use the visible phase for the release. The shot itself is resolved
    // at the end of this tick. During hitstop neither clock advances.
    if (!input.special) {
      p.drawLatched=false;
      if (p.draw && !p.draw.released) releaseDraw(p,dt);
    }
    if (!p.chainTime) p.chain=0;
    if (!p.bufferTime) p.buffer='';
    p.energy=Math.min(100,p.energy+dt*(this.practice ? 24:2.4*(this.trial?.energyRate||1)));
    p.time+=dt;
    p.x+=p.vx*dt;
    p.vx*=Math.exp(-6*dt);
    if (p.dive) this.fly(p);
    else if (p.wheel) this.turnWheel(p,targetX,dt);
    else if (p.jaws) this.leapBite(p,targetX,dt);
    else {
      p.y=Math.max(0,p.y+p.vy*dt);
      p.vy=p.y>0 ? p.vy-fallGravity*dt:0;
    }
    const direction=p.rootTime ? 0:Number(!!input.right)-Number(!!input.left);
    p.retreating=direction*p.dir<0;
    // Ignore movement presses during a bind, including the final buffer window.
    const keys=p.rootTime ? ['special','heavy','light']:['special','heavy','light','dash','jump'];
    const skipTempo=doubleTap(p) && !this.tempoPress(p,input.special);
    const skipFlight=(p.hero.ability==='prism' || p.hero.ability==='pepper') && !this.flightPress(p,input.special);
    const skipPollen=p.hero.ability==='pollen' && !this.pollenPress(p,input.special);
    const skipPearl=p.hero.ability==='pearl' && !this.pearlPress(p,input.special);
    const pressed=keys.find(key=>input[key] && !(key==='special' &&
      (p.harpoon || skipTempo || skipLens || skipPearl || skipPollen || skipFlight || p.hammerLatched || p.drawLatched || rootedSpecial(p))));
    if (pressed) {
      p.buffer=pressed;
      p.bufferHeading=pressed==='dash' ? input.dashDirection||0:0;
      // A tap during the reel is enough to link the first quick cut on touch.
      p.bufferTime=pressed==='light' && p.harpoon?.hooked ? Math.max(.19,harpoonSpec.end-p.time+dt):.19;
    }
    if (p.stun>0) return;
    if (p.action==='dash' && p.time<.2) {
      p.x+=p.heading*1180*dt;
      return;
    }
    if (p.hammerHold) {
      if (!input.special) p.hammerHold=false;
      else if (p.time>=hammerSpec.hold) {
        p.hammerHold=false;
        p.hammerCharged=true;
        this.sound('hammerHeat');
        this.effect('hammerHeat',p);
      }
    }
    const attack=attackFor(p);
    if (attack) {
      if (p.lens && !p.struck)
        p.lensReady=p.lensX==null && p.time+1e-9>=lensSpec.wind && p.time+1e-9<lensAuto;
      if (p.draw && !p.draw.released) {
        if (drawReady(p) && p.time-dt+1e-9<drawSpec.open) {
          this.effect('drawReady',p,p.hero.color,p.x,drawSpec.y);
          this.sound('drawReady');
        }
        if (p.time+1e-9>=drawSpec.auto) releaseDraw(p);
      }
      const r=p.ram || p.shell;
      if (r && !p.struck && p.time+1e-9>=r.start) {
        if (p.time-dt+1e-9<r.start) {
          const name=p.shell?'shellRoll':'ramRush';
          this.effect(name,p,p.hero.color,p.x,0);
          this.sound(name);
        }
        // Stop at the first contact, including a partial step at the boost threshold.
        // An airborne opponent can be passed without turning the charge around.
        const ahead=(targetX-p.x)*p.dir;
        const room=targetY<=r.height && ahead>0 ? Math.max(0,ahead-r.range):Infinity;
        const distance=Math.min(r.speed*dt,r.speed*(p.time-r.start),r.advance-r.travel,room);
        p.x=clamp(p.x+p.dir*Math.max(0,distance),70,1210);
        r.travel=Math.max(0,(p.x-r.startX)*p.dir);
        if (!r.boosted && r.travel+1e-9>=r.boostAt) {
          r.boosted=true;
          const name=p.shell?'shellReady':'ramReady';
          this.effect(name,p,p.hero.color,p.x,0);
          this.sound(name);
        }
      }
      if (attack===roarSpec && p.time+1e-9>=roarSpec.guard && p.time-dt+1e-9<roarSpec.guard) {
        this.effect('roarGuard',p);
        this.sound('roarGuard');
      }
      if (attack===railSpec && p.time+1e-9>=railSpec.aim && p.time-dt+1e-9<railSpec.aim) {
        this.effect('railAim',p,p.hero.color,p.x,railSpec.y);
        this.sound('railAim');
      }
      if (attack===clawSpec && p.time+1e-9>=clawSpec.guard && p.time-dt+1e-9<clawSpec.guard) {
        this.effect('clawGuard',p);
        this.sound('clawGuard');
      }
      if (attack===boostedClaw && !p.rootTime && !p.struck) {
        const gap=(targetX-p.x)*p.dir;
        p.x+=p.dir*clamp(gap-lungeGap,0,dt*attack.advance/(attack.wind-p.clawAt));
      }
      if (attack===anchorSpec && p.time+1e-9>=anchorSpec.guard && p.time-dt+1e-9<anchorSpec.guard) {
        this.effect('anchorGuard',p);
        this.sound('anchorGuard');
      }
      if (attack===javelinSpec && !p.struck) {
        if (p.javelinX==null && p.time+1e-9>=attack.mark) {
          // Lock the pre-step position once, even if the target dashes during the throw.
          p.javelinX=p.x+clamp(targetX-p.x,-attack.reach,attack.reach);
          this.effect('javelinMark',p,p.hero.color,p.javelinX,0);
          this.sound('javelinMark');
        }
        if (p.time+1e-9>=attack.throw && p.time-dt+1e-9<attack.throw) {
          this.effect('javelinThrow',p,p.hero.color,p.x,120);
          this.sound('javelinThrow');
        }
      }
      if (attack===trumpSpec && !p.struck) {
        if (p.trumpX==null && p.time+1e-9>=trumpSpec.mark) {
          // Both fighters see the same positions at the start of the marking tick.
          p.trumpX=targetX;
          this.effect('trumpMark',p,p.hero.color,p.trumpX,0);
          this.sound('trumpMark');
        }
        if (p.time+1e-9>=trumpSpec.drop && p.time-dt+1e-9<trumpSpec.drop) {
          this.effect('trumpDrop',p,p.hero.color,p.trumpX,0);
          this.sound('trumpDrop');
        }
      }
      if (p.phantomX!=null && !p.phantomStill) {
        const u=Math.min(1,p.time/phantomSpec.wind);
        p.x=clamp(p.phantomX-p.dir*phantomSpec.retreat*u*u*(3-2*u),70,1210);
      }
      if ((attack===uppercutSpec || attack===wokSpec) && p.time+1e-9>=attack.start && !p.struck) {
        if (p.time-dt+1e-9<attack.start) {
          const name=attack===wokSpec?'wokStep':'uppercutStep';
          this.effect(name,p,p.hero.color,p.x,0);
          this.sound(name);
        }
        const span=Math.min(p.time,attack.wind)-Math.max(p.time-dt,attack.start);
        const travel=attack.advance*span/(attack.wind-attack.start);
        p.x+=p.dir*clamp((targetX-p.x)*p.dir-lungeGap,0,Math.max(0,travel));
      }
      if (attack===fansSpec && !p.rootTime && p.time>fanStart && p.time<=fansSpec.wind+1e-9) {
        const gap=(targetX-p.x)*p.dir;
        p.x+=p.dir*clamp(gap-lungeGap,0,dt*fanSpeed);
      }
      if (attack===surgeSpec && !p.rootTime && p.time>surgeSpec.start+1e-9 && p.time<=surgeSpec.wind+1e-9) {
        const gap=(targetX-p.x)*p.dir;
        p.x+=p.dir*clamp(gap-lungeGap,0,dt*surgeSpeed);
      }
      if ((attack===slideSpec || attack===recallSpec) && p.time+1e-9>=attack.start && p.time<=attack.wind+1e-9) {
        if (p.time-dt+1e-9<attack.start) {
          p.vx=p.y=p.vy=0;
          const cue=attack===slideSpec?'slideRush':'recallDash';
          this.effect(cue,p,p.hero.color,p.x,0);
          this.sound(cue);
        } else {
          const gap=(targetX-p.x)*p.dir;
          p.x+=p.dir*clamp(gap-lungeGap,0,dt*(attack===slideSpec?slideSpeed:recallSpeed));
        }
      }
      if (!p.rootTime && p.time<attack.wind && p.action!=='special') p.x+=p.dir*140*dt;
      const signal=attack.wind-warningTime;
      if (attack.breaker && p.time>=signal && p.time-dt<signal) this.sound('warning');
      const cue=attack.wind-parryWindow;
      if (p.parryAttempt && p.time>=cue && o.action==='block' && o.time===0) p.parryAttempt.timedBlock=true;
      if (attack.breaker && p.time>=cue && p.time-dt<cue) this.sound('guardCue');
      if (attackTime(p,attack)<attack.end) return;
    }
    p.dir=Math.sign(o.x-p.x)||p.dir;
    const key=p.buffer;
    p.buffer='';
    if (key==='dash' && !p.cooldown) {
      p.heading=p.bufferHeading||direction||p.dir;
      p.invincible=dashGuard;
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
      if (key==='special' && (p.pollen || p.prism || p.pepper || p.bunny || p.flock || p.rock || p.paint || p.scarab || p.wyrm || p.mine || p.crescent || p.ridge || p.gear || p.ball || p.falcon || p.chimes.length || p.phantom || p.thorn || o.sandTime || p.energy<60)) {
        if (p.action!=='idle') this.set(p,'idle');
        this.say(p,p.wyrm ? 'ЗМЕЙ УЖЕ ВЫЗВАН':p.mine ? 'МИНА УСТАНОВЛЕНА':p.crescent ? 'СЕРП В ПОЛЁТЕ':p.ridge ? 'ВАЛ УЖЕ ИДЁТ':
          p.pollen ? 'ПЫЛЬЦА В ПОЛЁТЕ':p.prism ? 'ПРИЗМА В ПОЛЁТЕ':p.pepper ? 'ПЕРЕЦ В ПОЛЁТЕ':p.bunny ? 'ЗАЯЦ УЖЕ ПРЫГАЕТ':p.flock ? 'РОЙ В ПОЛЁТЕ':p.rock ? 'ГЛЫБА В ПОЛЁТЕ':
          p.paint ? 'КРАСКА НА ПОЛУ':p.scarab ? 'СКАРАБЕЙ В ПОЛЁТЕ':p.gear ? 'МАХОВИК УЖЕ КАТИТСЯ':p.ball ? 'ЯДРО В ПОЛЁТЕ':p.chimes.length ? 'НАБАТ УЖЕ ЗВУЧИТ':
          p.falcon ? 'СОКОЛ В ПОЛЁТЕ':p.phantom ? 'ДВОЙНИК УЖЕ В БОЮ':p.thorn ? 'СТРЕЛА В ПОЛЁТЕ':
          o.sandTime ? 'МЕТКА АКТИВНА':'НУЖНО 60 ЭН.');
      } else this.startAttack(p,key,targetX);
    } else if (input.block && !p.y) {
      if (p.action!=='block') {
        this.set(p,'block');
        p.repeatGuard=p.lastBlock>0;
        if (p.repeatGuard) p.time=parryWindow;
        p.lastBlock=.48;
      }
    } else {
      const state=p.y ? 'jump':direction ? 'walk':'idle';
      if (p.action!==state) this.set(p,state);
      p.x+=direction*p.hero.speed*dt*(p.paintTime && !p.y ? graffitiSpec.speedScale:1);
    }
    if (p.side===0 && this.practice) {
      if (p.action==='walk' && Math.abs(p.x-o.x)<202) this.complete('walk');
      if (p.action==='dash') this.complete('dash');
    }
  }
  recall(p,o) {
    const r=p.recall;
    if (p.time+1e-9<recallSpec.back) return;
    p.recall=null;
    p.x=r.x;
    // If the point is exactly occupied, use the original facing to break
    // the tie instead of fighter order. Other overlaps use normal separation.
    if (p.x===o.x && o.y<155 && !o.rootTime) {
      const mid=clamp(p.x,120,1160);
      p.x=mid-r.dir*50;
      o.x=mid+r.dir*50;
    }
    this.effect('recallBack',p,p.hero.color,r.x,0,r.dir);
    this.sound('recallBack');
  }
  resolveAttacks() {
    // Both players have moved and raised their guards before contact is evaluated.
    const [a,b]=this.f;
    const active=p=>{
      const attack=attackFor(p);
      if ((p.ram || p.shell) && !p.struck && ramArrival(this.f[1-p.side],p)<=1e-9) return true;
      return attack && attackTime(p,attack)>=attack.wind && !p.struck;
    };
    if (!active(a) && !active(b)) return;
    const distance=Math.abs(a.x-b.x);
    const threatening=(p,o)=>{
      const attack=attackFor(p);
      return attack && p.action!=='special' && !p.struck && attack.wind-p.time<=.03 &&
        (o.x-p.x)*p.dir>=0 && distance<=attack.range &&
        Math.abs(o.y-p.y)<(p.action==='air' ? 216:152);
    };
    const plans=this.f.map(p=>{
      if (!active(p)) return null;
      const o=this.f[1-p.side];
      if (p.action==='special') return this.ability(p,o);
      return {hit:threatening(p,o) ? moves[p.action] : null};
    });
    const [first,second]=plans;
    // Two lunges can meet even when neither would reach a stationary target.
    const meeting=first?.lunge!=null && second?.lunge!=null &&
      (b.x-a.x)*a.dir>0 && a.dir===-b.dir &&
      distance-first.lunge-second.lunge<moves.special.range;
    if ((threatening(a,b) && threatening(b,a)) || (first && second && distance<255) ||
        (first?.hit && second?.hit) || meeting) {
      if (meeting) {
        const travel=Math.min(first.lunge,second.lunge,Math.max(0,(distance-lungeGap)/2));
        for (const p of this.f) {
          this.effect('dash',p);
          p.x+=p.dir*travel;
        }
      }
      for (const p of this.f) {
        this.set(p,'hurt');
        p.stun=.28;
        p.vx=-p.dir*510;
        p.comboTime=0;
        p.chain=0;
      }
      this.effect('sparks',a,'#ffe993',(a.x+b.x)/2,130+(a.y+b.y)/2);
      this.freeze=.105;
      this.shake=6;
      this.sound('clash');
      return;
    }
    // Release both casts before a pull or a hit can interrupt either fighter.
    for (const p of this.f) {
      const plan=plans[p.side];
      if (plan && p.action==='special') this.cast(p,plan);
    }
    if (first?.pull!=null && !aegisOpen(b)) b.x=first.pull;
    if (second?.pull!=null && !aegisOpen(a)) a.x=second.pull;
    if (first?.hit) this.hit(a,b,first.hit,first.unblockable);
    if (second?.hit) this.hit(b,a,second.hit,second.unblockable);
    if (first) a.struck=first.fanPhase!==1 && first.surgePhase!==1;
    if (second) b.struck=second.fanPhase!==1 && second.surgePhase!==1;
  }
  separate() {
    // The lifted fighter must pass over the carrier without a body push.
    if (this.f[0].grapple?.antler || this.f[1].grapple?.antler) return;
    const [left,right]=this.f.slice().sort((a,b)=>a.x-b.x);
    left.x=clamp(left.x,70,1210);
    right.x=clamp(right.x,70,1210);
    if (right.x-left.x<100 && Math.abs(left.y-right.y)<155) {
      // Land on the far side of a rooted fighter if the wall leaves no room.
      if (left.rootTime || right.rootTime) {
        if (left.rootTime && right.rootTime) return;
        if (left.rootTime) right.x=left.x+(left.x<=1110?100:-100);
        else left.x=right.x+(right.x>=170?-100:100);
        return;
      }
      if (left.dive && !right.dive && right.x>=170) {
        left.x=right.x-100;
        return;
      }
      if (right.dive && !left.dive && left.x<=1110) {
        right.x=left.x+100;
        return;
      }
      const mid=clamp((right.x+left.x)/2,120,1160);
      left.x=mid-50;
      right.x=mid+50;
    }
  }
  step(dt,inputs) {
    this.clock+=dt;
    const [a,b]=this.f;
    for (const p of this.f) {
      p.trailHp=Math.max(p.hp,p.trailHp-42*dt);
    }
    const focus=(a.x+b.x)/2;
    this.focus+=(focus-this.focus)*dt*7;
    const target=1+.18*clamp((650-Math.abs(a.x-b.x))/400,0,1);
    this.zoom+=(target-this.zoom)*dt*4;
    this.shake=Math.max(0,this.shake-52*dt);
    this.effects=this.effects.filter(effect=>(effect.age+=dt)<.52);
    if (this.done || (this.drill==='parry' && this.tries===5)) return;
    if (this.intro>0) {
      this.intro-=dt;
      if (this.intro<=0) this.sound('fight');
      return;
    }
    if (this.outro>0) {
      this.outro-=dt;
      if (this.outro<=0) {
        if (this.wins.includes(this.targetWins)) this.done=true;
        else {
          if (this.mode!=='survival') this.round++;
          this.reset();
        }
      }
      return;
    }
    if (this.freeze>0) {
      // Releasing during hitstop locks the visible phase, even if pressed again before the freeze ends.
      if (a.lens) this.lensPress(a,inputs[0].special,dt);
      if (this.mode==='versus' && b.lens) this.lensPress(b,inputs[1].special,dt);
      if (a.draw && !inputs[0].special) releaseDraw(a);
      if (this.mode==='versus' && b.draw && !inputs[1].special) releaseDraw(b);
      if ((a.hero.ability==='prism' || a.hero.ability==='pepper') && a.action==='special') this.flightPress(a,inputs[0].special);
      if (this.mode==='versus' && (b.hero.ability==='prism' || b.hero.ability==='pepper') && b.action==='special') this.flightPress(b,inputs[1].special);
      if (a.hero.ability==='pollen' && a.pollen) this.pollenPress(a,inputs[0].special);
      if (this.mode==='versus' && b.hero.ability==='pollen' && b.pollen) this.pollenPress(b,inputs[1].special);
      if (a.hero.ability==='pearl' && (a.action==='special' || a.pearl)) this.pearlPress(a,inputs[0].special);
      if (this.mode==='versus' && b.hero.ability==='pearl' && (b.action==='special' || b.pearl)) this.pearlPress(b,inputs[1].special);
      if (a.action==='special' && doubleTap(a)) this.tempoPress(a,inputs[0].special);
      if (this.mode==='versus' && b.action==='special' && doubleTap(b)) this.tempoPress(b,inputs[1].special);
      this.freeze-=dt;
      return;
    }
    if (!this.practice) this.time=Math.max(0,this.time-dt);
    const opponent=this.mode==='versus' ? inputs[1]:
      this.drill==='recording' ? this.recordedOpponent(inputs[0]):this.ai(b,a,dt);
    // Both geysers lock the position at the start of this step, before either player moves.
    const ax=a.x,bx=b.x,ay=a.y,by=b.y;
    this.control(a,b,inputs[0],dt,bx,by);
    this.control(b,a,opponent,dt,ax,ay);
    if (a.recall) this.recall(a,b);
    if (b.recall) this.recall(b,a);
    this.separate();
    this.resolveAttacks();
    if (a.grapple) this.advanceGrapple(a,b,dt);
    if (b.grapple) this.advanceGrapple(b,a,dt);
    if (a.piston) this.advancePiston(a,dt);
    if (b.piston) this.advancePiston(b,dt);
    this.separate();
    this.bolts=this.bolts.filter(bolt=>{
      if ((bolt.delay-=dt)>0) return true;
      bolt.x+=dt*moves.bolt.speed*bolt.dir;
      const target=this.f[1-bolt.p.side];
      if (Math.abs(target.x-bolt.x)<moves.bolt.radius && target.y<bolt.y+12 && !this.slipUnder(target,bolt)) {
        this.hit(bolt.p,target,moves.bolt);
        return false;
      }
      return bolt.x>0 && bolt.x<1280;
    });
    this.advanceCrescents(dt);
    this.advanceProjectiles(dt,'ridge',ridgeSpec);
    this.advanceProjectiles(dt,'aftershock',stompWave);
    this.advanceChimes(dt);
    this.advanceBalls(dt);
    this.advanceScarabs(dt);
    this.advanceFalcons(dt);
    this.advancePearls(dt);
    this.advanceWyrms(dt);
    this.advanceProjectiles(dt,'thorn',thornSpec);
    this.advancePhantoms(dt);
    this.advanceBeacons(dt);
    this.advanceHarpoons(dt);
    this.advanceMines(dt);
    this.advancePaint(dt);
    this.advanceSand(dt);
    this.advanceNocturne(dt);
    this.advancePollen(dt);
    this.advancePrisms(dt);
    this.advancePeppers(dt);
    this.advanceBunnies(dt);
    this.advanceSprings(dt);
    if (this.practice) {
      // A hit or parry already settled the attempt. Count a whiff or interruption once.
      if (b.parryAttempt && (b.struck || b.action!=='heavy')) {
        this.parryResult(b.struck ? 'НУЖЕН БЛОК':'ДАЙ НАНЕСТИ УДАР',false);
      }
      if (this.drill==='series') this.updateSeries();
      if (this.drill==='recording') this.advanceRecording();
      for (const p of this.f) {
        if (!p.hp) p.sandTime=p.paintTime=0;
        if (p.hp===0 || (p.action==='idle' && p.time>1.6)) p.hp=100;
      }
      return;
    }
    if (this.time===0 || !a.hp || !b.hp) {
      this.winner=a.hp===b.hp ? -1:Number(a.hp<b.hp);
      if (this.winner>=0) this.wins[this.winner]++;
      this.outro=2;
      this.f.forEach(p=>{
        p.crescent=null;
        p.ridge=null;
        p.aftershock=null;
        p.gear=null;
        p.piston=null;
        p.chimes=[];
        p.ball=null;
        p.falcon=null;
        p.scarab=null;
        p.flock=p.rock=p.bunny=p.spring=p.pepper=null;
        p.pepperReady=p.pepperDown=false;
        p.prism=null;
        p.prismReady=p.prismDown=false;
        p.pollen=null;
        p.pollenReady=p.pollenDown=p.pollenQueued=false;
        p.lens=p.lensX=null;
        p.lensReady=p.lensDown=false;
        p.paint=null;
        p.paintTime=0;
        p.wyrm=null;
        p.pearl=null;
        p.pearlQueued=false;
        p.thorn=null;
        p.harpoon=null;
        p.hookTime=0;
        p.mine=null;
        p.rootTime=0;
        p.sandTime=0;
        p.phantom=null;
        p.beacon=null;
        p.y=0;
        this.set(p,this.winner===p.side ? 'win':'down');
      });
      this.bolts=[];
      this.sound('finish');
    }
  }
}
