'use strict';

const music={theme:new Audio('assets/theme.mp3'), battle:new Audio('assets/battle.mp3')};
for (const track of Object.values(music)) track.loop=true;
let audio,noise,unlocked=false;
function enableSound() {
  if (!audio && window.AudioContext) {
    audio=new AudioContext();
    noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
    const samples=noise.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  }
  if (audio?.state==='suspended') audio.resume();
  if (!unlocked) {
    unlocked=true;
    syncMusic();
  }
}
function syncMusic() {
  for (const [name,track] of Object.entries(music)) {
    const playing=unlocked && !document.hidden && !save.muted && save.music>0 &&
      name===(view==='fight' ? 'battle':'theme');
    if (playing) {
      track.volume=save.music*(dialog ? .002:.005);
      if (track.paused) track.play().catch(()=>{unlocked=false;});
    } else track.pause();
  }
}
function tone(type,start,end,duration,volume,delay=0) {
  if (!audio || save.muted || !save.fx) return;
  const at=audio.currentTime+delay;
  const gain=audio.createGain();
  let source;
  if (type==='noise') {
    source=audio.createBufferSource();
    source.buffer=noise;
    const filter=audio.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.setValueAtTime(start,at);
    filter.frequency.exponentialRampToValueAtTime(end,at+duration);
    source.connect(filter).connect(gain);
  } else {
    source=audio.createOscillator();
    source.type=type;
    source.frequency.setValueAtTime(start,at);
    source.frequency.exponentialRampToValueAtTime(end,at+duration);
    source.connect(gain);
  }
  gain.gain.setValueAtTime(.0001,at);
  gain.gain.exponentialRampToValueAtTime(volume*save.fx/100,at+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  gain.connect(audio.destination);
  source.start(at);
  source.stop(at+duration);
}
function sound(name) {
  switch (name) {
    case 'tick': tone('sine',760,550,.07,.08); break;
    case 'success':
      tone('triangle',523,523,.28,.19);
      tone('sine',784,784,.39,.16,.08);
      break;
    case 'guardCue':
      tone('triangle',2700,1800,.072,.19);
      tone('noise',4600,1100,.056,.21);
      break;
    case 'warning':
      tone('sine',905,1520,.18,.16);
      break;
    case 'memory':
      tone('noise',3200,700,.82,.15);
      tone('sine',780,392,.83,.08);
      break;
    case 'reveal':
      tone('noise',320,3000,.82,.15);
      tone('sine',143,68,.95,.3);
      break;
    case 'click':
      tone('triangle',560,360,.15,.18);
      tone('sine',1120,950,.17,.07,.045);
      break;
    case 'heavy':
    case 'swing':
    case 'jump': {
      const d=name==='heavy' ? .59:.32;
      tone('noise',700,5400,d,.39);
      tone('sawtooth',name==='jump' ? 110:260,51,d,.095);
      tone('sine',163,78,d,.29);
      break;
    }
    case 'crash':
    case 'hit':
      tone('noise',8000,380,.24,.78);
      tone('sine',220,39,.36,.68);
      tone('square',148,56,.22,.11);
      if (name==='crash') tone('noise',1600,120,.65,.62);
      break;
    case 'block':
    case 'parry':
      tone('noise',5900,1100,.3,.34);
      for (const f of [1120,1732,2110]) tone('sine',f,f*.99,name==='parry' ? .87:.39,.12);
      break;
    case 'iceWind':
      tone('noise',470,5600,.35,.27);
      tone('sine',280,970,.35,.10);
      break;
    case 'iceBreak':
      tone('noise',8200,1400,.18,.31);
      tone('triangle',3900,1780,.13,.10);
      break;
    case 'charge': tone('sawtooth',98,540,.71,.17); break;
    case 'power':
      tone('noise',3100,100,.92,.91);
      tone('triangle',640,41,.73,.46);
      break;
    case 'round':
    case 'fight':
    case 'finish':
      tone('sine',141,36,.89,.64);
      tone('noise',1500,88,.85,.43);
      (name==='finish' ? [220,330,440,554]:[147,220]).forEach((f,i)=>tone('triangle',f,f,1,.26,i*.105));
      break;
  }
}
