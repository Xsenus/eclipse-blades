'use strict';

const music={theme:new Audio('assets/theme.mp3'), battle:new Audio('assets/battle.mp3')};
for (const track of Object.values(music)) track.loop=true;
let audio,mixer,unlocked=false;

function createMixer(ctx,local=location.protocol==='file:') {
  const music=ctx.createGain(), fx=ctx.createGain(), duck=ctx.createGain();
  const limit=ctx.createWaveShaper();
  // Unity through the knee, then soft compression. Local MP3s play natively
  // because file: MediaElementAudioSources can be silenced by CORS.
  const ceiling=local ? .64:.92;
  const knee=ceiling*.75, room=ceiling-knee;
  limit.curve=Float32Array.from({length:2049},(_,i)=>{
    const x=i/1024-1;
    return Math.abs(x)<=knee ? x:Math.sign(x)*(knee+room*Math.tanh((Math.abs(x)-knee)/room));
  });
  music.connect(duck).connect(limit);
  fx.connect(limit);
  limit.connect(ctx.destination);
  const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const samples=noise.getChannelData(0);
  for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  return {music,fx,duck,local,noise,voices:new Set()};
}

function enableSound() {
  if (!audio && window.AudioContext) {
    audio=new AudioContext();
    mixer=createMixer(audio);
    if (!mixer.local) {
      for (const track of Object.values(music)) audio.createMediaElementSource(track).connect(mixer.music);
    }
  }
  if (audio?.state==='suspended' || audio?.state==='interrupted') audio.resume().catch(()=>{});
  if (!unlocked) {
    unlocked=true;
    syncMusic();
  } else wharfScore.retryBlocked();
}
let pageAway=false;
function syncMusic() {
  const audible=unlocked && !document.hidden && !pageAway && !save.muted;
  const volume=audible ? save.music*(dialog ? .0012:.003):0;
  if (mixer) {
    mixer.music.gain.value=volume;
    mixer.fx.gain.value=audible ? save.fx*.006:0;
    if (!mixer.fx.gain.value) {
      for (const source of mixer.voices) source.stop();
      mixer.voices.clear();
      mixer.duck.gain.cancelScheduledValues(audio.currentTime);
      mixer.duck.gain.value=1;
    }
  }
  const atWharf=view==='fight' && arenas[match.arena].id==='wharf';
  const custom=wharfScore.sync(atWharf ? match:null,volume);
  for (const [name,track] of Object.entries(music)) {
    if (volume && !custom && name===(view==='fight' ? 'battle':'theme')) {
      // Leave at least 0.30 headroom for native audio on file: pages.
      track.volume=!mixer || mixer.local ? volume:1;
      if (track.paused) track.play().catch(error=>{
        if (error.name==='NotAllowedError') unlocked=false;
      });
    } else track.pause();
  }
}
function tone(type,start,end,duration,volume,delay=0,pan=0,attack=.012) {
  if (!mixer?.fx.gain.value) return;
  const at=audio.currentTime+delay;
  const gain=audio.createGain();
  let source;
  if (type==='noise') {
    source=audio.createBufferSource();
    source.buffer=mixer.noise;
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
  gain.gain.exponentialRampToValueAtTime(volume,at+attack);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  if (pan && audio.createStereoPanner) {
    const spread=audio.createStereoPanner();
    spread.pan.setValueAtTime(0,at);
    spread.pan.linearRampToValueAtTime(pan,at+.085);
    gain.connect(spread).connect(mixer.fx);
  } else gain.connect(mixer.fx);
  const voices=mixer.voices;
  voices.add(source);
  source.onended=()=>voices.delete(source);
  source.start(at);
  source.stop(at+duration);
}
function wharfAmbience(previous,now) {
  // Trigger on crossings of the match clock. Pausing stops the clock, with
  // no independent timer to restart on resume or to leak into the menu.
  const n=Math.floor(now/3.7);
  if (n===Math.floor(previous/3.7)) return;
  const pan=n%2 ? -.6:.6;
  if (n%3===2) {
    tone('noise',1750,540,.085,.038,0,pan);
    tone('triangle',480,220,.13,.027,0,pan);
    tone('noise',950,315,.11,.026,.14,pan);
  } else {
    tone('noise',480,1100,.89,.08,0,pan,.21);
    tone('noise',820,260,.74,.07,.16,pan,.23);
  }
}
// Short, quiet reflections behind the round announcement. They end before
// the opening bell and share the FX bus, including its mute and voice cleanup.
function arenaIntro(stage) {
  if (stage==='summit') {
    tone('noise',390,1660,.78,.106,.02,-.49,.23);
    tone('noise',1720,310,.86,.096,.25,.52,.19);
    tone('triangle',144,55,.63,.074,.46,0,.052);
    tone('noise',520,109,.75,.153,.42,.23,.074);
  } else if (stage==='maze') {
    tone('noise',740,246,.56,.139,.07,0,.159);
    tone('triangle',207,129,.39,.078,.14,0,.069);
    // A loose stone rattles down the corridor, with a weaker return.
    for (const [t,pan,gain] of [[.38,-.44,1],[.51,.53,.71],[.69,-.58,.44]]) {
      tone('noise',3190,556,.17,.143*gain,t,pan,.006);
      tone('sine',713,492,.26,.076*gain,t,pan,.005);
    }
  } else if (stage==='delta') {
    // Water touches the reeds. A distant bird calls over a nearby splash.
    tone('noise',751,311,.826,.172,.034,-.48,.236);
    tone('noise',1430,473,.681,.152,.214,.37,.137);
    tone('sine',1600,2710,.131,.066,.358,-.53,.032);
    tone('sine',2670,1420,.193,.056,.464,-.42,.018);
    tone('noise',2680,629,.188,.167,.767,.53,.014);
    tone('sine',421,887,.156,.074,.778,.44,.009);
  } else if (stage==='crypt') {
    // Sand falls as a stone seal slides shut. Its thud travels up the vault.
    tone('noise',940,217,.649,.158,.077,-.27,.195);
    tone('triangle',169,74,.594,.083,.112,0,.151);
    tone('noise',1960,4530,.746,.096,.319,.33,.222);
    for (const [t,pan,gain] of [[.436,0,1],[.582,-.46,.58],[.816,.54,.35]]) {
      tone('triangle',298,109,.297,.101*gain,t,pan,.009);
      tone('noise',1210,136,.251,.155*gain,t,pan,.011);
    }
  } else if (stage==='yard') {
    // The board rolls past, both trucks knocking over each paving joint.
    tone('noise',374,936,.72,.207,.022,-.54,.253);
    tone('noise',970,261,.84,.196,.318,.56,.185);
    for (const [t,pan] of [[.185,-.48],[.457,0],[.782,.53]]) {
      tone('triangle',392,131,.124,.098,t,pan,.003);
      tone('noise',2460,513,.092,.153,t+.046,pan,.003);
    }
  } else if (stage==='rooftop') {
    // Wind over the parapet, then the short metallic ring of the corner bell.
    tone('noise',385,1720,.832,.129,.053,-.53,.261);
    tone('noise',1420,384,.828,.155,.334,.39,.197);
    tone('noise',4890,364,.128,.202,.381,.29,.003);
    tone('sine',832,826,.748,.095,.384,.25,.004);
    tone('sine',1982,1964,.49,.057,.387,.28,.005);
    tone('sine',839,828,.497,.044,.444,-.38,.012);
  } else if (stage==='castle') {
    // Crosswind over the bridge. A chain strains, then the links settle.
    tone('noise',361,1810,.956,.167,.012,-.48,.277);
    tone('noise',1230,267,.766,.148,.353,.45,.219);
    tone('sine',269,511,.587,.052,.091,.25,.251);
    tone('triangle',512,317,.267,.063,.438,.27,.031);
    for (const [t,pan,f] of [[.563,.34,1820],[.634,.18,1113],[.776,-.26,1509]]) {
      tone('noise',4210,823,.088,.124,t,pan,.003);
      tone('sine',f,f*.97,.265,.058,t+.004,pan,.005);
    }
  } else if (stage==='chapel') {
    // The window rattles in its frame. Thin glass resonances cross the nave.
    tone('noise',615,263,.985,.123,.036,.29,.36);
    tone('triangle',175,117,.74,.052,.074,0,.194);
    for (const [t,pan,gain] of [[.305,-.38,1],[.473,.52,.57],[.762,-.27,.28]]) {
      tone('noise',5160,1014,.143,.156*gain,t,pan,.005);
      tone('sine',1373,1365,.582,.075*gain,t+.008,pan,.013);
      tone('sine',3107,3102,.346,.038*gain,t+.014,pan,.009);
    }
  } else if (stage==='workshop') {
    // A pendulum moves across the room. The brass escapement ticks at each end.
    for (const [t,pan,f] of [[.134,-.46,1830],[.512,.42,1320],[.89,-.46,1830]]) {
      tone('noise',4470,824,.068,.168,t,pan,.003);
      tone('triangle',f,f*.78,.107,.092,t+.005,pan,.002);
      tone('sine',503,374,.124,.078,t+.027,pan,.005);
    }
    tone('noise',383,1276,.558,.116,.031,-.16,.212);
    tone('noise',1240,293,.611,.429,.22,.191);
  } else if (stage==='railway') {
    // The train passes with an airy, slightly detuned steam whistle.
    tone('noise',292,1330,.79,.154,.016,-.45,.207);
    tone('sine',716,631,.579,.074,.218,-.26,.099);
    tone('sine',729,639,.476,.045,.239,-.25,.078);
    tone('noise',3350,992,.668,.097,.184,-.28,.094);
    for (const [t,pan] of [[.334,-.36],[.562,0],[.751,.33],[.909,.51]]) {
      tone('noise',1753,334,.177,.182,t,pan,.013);
      tone('triangle',252,114,.149,.074,t+.022,pan,.006);
    }
  } else if (stage==='bistro') {
    // A pan sizzles on the left. The service bell rings across the counter.
    tone('noise',1960,5070,.917,.169,.024,-.39,.238);
    tone('noise',5320,2020,.722,.142,.309,-.24,.114);
    for (const t of [.186,.23,.346,.571,.722])
      tone('noise',6480,1350,.063,.124,t,-.46,.003);
    tone('triangle',1120,357,.07,.068,.421,.39,.004);
    tone('sine',1616,1611,.748,.079,.424,.34,.004);
    tone('sine',1624,1618,.619,.042,.426,.39,.006);
    tone('sine',3951,3927,.295,.033,.425,.27,.005);
  } else if (stage==='market') {
    // A bamboo steamer vents, then porcelain bowls nest in a stack.
    tone('noise',601,2921,.684,.184,.082,.41,.189);
    tone('noise',1767,443,.873,.161,.246,.23,.265);
    for (const [t,pan,f] of [[.314,-.51,907],[.54,-.35,730],[.809,-.2,816]]) {
      tone('triangle',462,172,.108,.083,t,pan,.004);
      tone('noise',2905,475,.089,.157,t+.009,pan,.003);
      tone('sine',f,f*.977,.191,.083,t+.016,pan,.005);
      tone('sine',f*2.47,f*2.43,.151,.047,t+.039,pan,.004);
    }
  } else if (stage==='geode') {
    // A drop lands on a hollow crystal. Reflections cross the cave and
    // lose their brightest overtones as they recede.
    tone('noise',255,732,.946,.149,.025,.12,.317);
    tone('noise',879,286,.854,.151,.321,-.29,.234);
    tone('sine',523,1961,.104,.091,.236,-.43,.005);
    for (const [t,pan,gain] of [[.267,-.42,1],[.418,.56,.56],[.649,-.25,.31]]) {
      tone('sine',1107,1102,.643,.083*gain,t,pan,.006);
      tone('sine',1114,1110,.493,.042*gain,t+.007,pan,.008);
      tone('sine',2877,2860,.325,.058*gain*gain,t+.002,pan,.004);
    }
  } else if (stage==='terrace') {
    // Water pours over staggered stone ledges, then bubbles in the pool below.
    for (const [t,pan,f] of [[.014,-.52,3020],[.217,0,1770],[.431,.47,1160]]) {
      tone('noise',f,f*.27,.926,.163,t,pan,.189);
      tone('noise',f*.53,f*1.34,.73,.132,t+.038,pan,.251);
    }
    for (const [t,f] of [[.657,427],[.714,576],[.851,302],[.946,493]]) {
      tone('sine',f,f*2.19,.121,.069,t,.34,.008);
      tone('noise',3390,682,.092,.114,t+.012,.43,.006);
    }
  } else if (stage==='lotus') {
    // Water brushes a lily pad. Two crickets answer across the lake.
    tone('noise',914,323,.914,.254,.018,-.42,.259);
    tone('noise',368,1275,.874,.219,.341,.31,.243);
    tone('noise',2670,809,.816,.136,.432,.41,.376);
    for (const [t,pan,f] of [[.215,.53,3840],[.702,-.54,3510]]) {
      for (const delay of [0,.052,.106])
        tone('sine',f,f*.966,.086,.053,t+delay,pan,.014);
    }
    tone('noise',2280,358,.182,.218,.557,-.21,.009);
    tone('sine',259,674,.143,.103,.572,-.26,.007);
    tone('sine',635,1130,.089,.061,.628,-.24,.008);
  } else if (stage==='hive') {
    // A close flyby over a quieter swarm. The wingbeats drift apart as
    // the insect passes. A strand of honey stretches and snaps below it.
    tone('noise',490,1220,.951,.151,.026,.21,.287);
    tone('triangle',197,222,.903,.049,.047,.32,.21);
    tone('triangle',306,194,.73,.045,.197,0,.223);
    for (const [t,pan,f,end] of [[.102,-.61,246,318],[.428,.61,285,190]]) {
      tone('triangle',f,end,.699,.075,t,pan,.175);
      tone('triangle',f*1.026,end*1.018,.687,.046,t+.008,pan,.197);
      tone('noise',f*6,end*5,.607,.118,t+.051,pan,.168);
    }
    tone('sine',472,191,.193,.068,.746,-.18,.057);
    tone('triangle',380,125,.102,.075,.878,-.22,.003);
    tone('noise',2170,367,.132,.124,.885,-.26,.006);
    tone('sine',286,644,.155,.069,.929,-.25,.004);
  } else if (stage==='lighthouse') {
    // A swell breaks against the rocks. Wind carries a short foghorn
    // across the spray, with a quieter reflection from the cliff.
    tone('noise',428,1915,.898,.197,.014,-.49,.213);
    tone('noise',1680,342,.922,.211,.21,.48,.219);
    tone('noise',4960,1380,.781,.139,.307,.23,.119);
    tone('triangle',127,47,.491,.086,.204,0,.041);
    for (const [t,pan,gain] of [[.337,-.36,1],[.689,.53,.42]]) {
      tone('triangle',179,167,.718,.081*gain,t,pan,.093);
      tone('sine',365,341,.667,.066*gain,t+.012,pan,.079);
      tone('sine',549,507,.523,.039*gain,t+.018,pan,.096);
    }
  } else if (stage==='lantern') {
    // The lens carriage rolls past on brass bearings. A pane vibrates
    // in its frame as the wheel crosses a joint.
    tone('noise',473,1210,.763,.144,.012,-.53,.212);
    tone('triangle',202,275,.716,.051,.055,-.26,.197);
    tone('noise',1355,376,.882,.173,.394,.48,.233);
    for (const [t,pan,gain] of [[.219,-.46,.7],[.493,0,1],[.787,.46,.61]]) {
      tone('triangle',583,203,.123,.096*gain,t,pan,.004);
      tone('noise',2690,617,.106,.183*gain,t+.009,pan,.005);
    }
    tone('sine',1248,1244,.762,.078,.503,.31,.008);
    tone('sine',1256,1250,.623,.046,.512,-.25,.009);
    tone('sine',3051,3027,.331,.034,.519,.34,.01);
  }
}
function sound(name) {
  switch (name) {
    case 'tick': tone('sine',760,550,.07,.08); break;
    case 'success':
      tone('triangle',523,523,.28,.19);
      tone('sine',784,784,.39,.16,.08);
      break;
    case 'lensWind':
      // The shutter opens. The motor reaches speed at the start of the
      // sweep, then recedes so an early shot stays easy to hear.
      tone('triangle',726,214,.113,.167,0,0,.004);
      tone('noise',3510,684,.098,.274,.005,-.19,.005);
      tone('sine',1423,1328,.164,.112,.042,.24,.006);
      tone('noise',539,3270,.233,.288,.024,-.28,.117);
      tone('triangle',224,819,.922,.123,.006,-.23,.191);
      tone('sine',482,1712,.812,.109,.033,.31,.168);
      tone('noise',1260,5108,.684,.184,.184,.34,.074);
      break;
    case 'lensFlash':
      // A dry iris snap and the bright, falling edge of the beam, even on a miss.
      tone('noise',6240,918,.117,.338,0,-.23,.003);
      tone('triangle',2050,357,.164,.139,.003,0,.004);
      tone('sine',293,78,.204,.166,.009,0,.008);
      tone('noise',1810,4820,.178,.254,.028,.36,.044);
      tone('sine',1057,260,.268,.107,.043,-.21,.009);
      break;
    case 'lensCore':
      // The centre hit leaves a split glass resonance above the impact.
      // Give the flash and the normal hit the first transient.
      tone('triangle',413,97,.184,.152,.019,0,.006);
      tone('noise',3420,521,.179,.266,.026,.21,.005);
      tone('sine',1248,1229,.427,.143,.049,-.23,.005);
      tone('sine',1264,1238,.384,.095,.055,.27,.007);
      tone('sine',3051,2920,.218,.073,.063,.16,.005);
      tone('noise',5810,1340,.139,.196,.128,-.34,.004);
      break;
    case 'pollenWind':
      // Two soft wing strokes sweep outwards and gather the glowing dust.
      for (const [t,pan] of [[0,-.41],[.109,.41]]) {
        tone('noise',2910,524,.141,.358,t,pan,.016);
        tone('triangle',437,191,.129,.149,t+.004,pan,.009);
        tone('noise',809,4270,.117,.226,t+.032,-pan,.038);
      }
      tone('sine',682,1340,.208,.131,.026,0,.103);
      break;
    case 'pollenLaunch':
      // A breathy puff trails off into individual grains of pollen.
      tone('sine',348,131,.169,.172,0,0,.007);
      tone('noise',810,3275,.36,.342,.004,-.21,.043);
      tone('noise',4820,926,.296,.122,.037,.42,.089);
      for (const [t,pan,f] of [[.044,-.27,1091],[.103,.36,1547],[.175,-.36,1302],[.291,.2,2139]]) {
        tone('sine',f,f*1.34,.137,.093,t,pan,.006);
      }
      break;
    case 'pollenPrime':
      // A short, high cue stays clear of the low pop on an immediate tap.
      tone('triangle',1026,593,.122,.134,0,0,.004);
      tone('sine',1962,2157,.197,.174,.007,-.15,.007);
      tone('sine',3680,3790,.125,.072,.016,.23,.005);
      break;
    case 'pollenBurst':
    case 'pollenPop':
    case 'pollenGold':
      // The cloud exhales on its own. A manual trigger splits the seed
      // pod first, with a second wave of sparkling dust on a gold tap.
      tone('sine',226,68,.271,.182,0,0,.009);
      tone('noise',649,2473,.259,.337,.004,-.18,.031);
      tone('noise',3927,648,.263,.244,.039,.29,.043);
      if (name!=='pollenBurst') {
        tone('triangle',835,187,.108,.179,0,0,.003);
        tone('noise',5397,738,.156,.276,.007,.17,.004);
      }
      if (name==='pollenGold') {
        tone('triangle',331,83,.267,.156,.081,0,.008);
        tone('noise',1230,4960,.288,.266,.071,-.34,.054);
        for (const [t,pan,f] of [[.089,-.29,1374],[.146,.4,2141],[.232,-.36,1690]])
          tone('sine',f,f*1.48,.191,.131,t,pan,.005);
      }
      break;
    case 'pollenHit':
      // Contact only. Keep the leading edge free for the standard impact.
      tone('triangle',643,245,.116,.149,.016,0,.004);
      tone('noise',3584,787,.12,.257,.022,-.22,.003);
      tone('sine',1087,482,.154,.139,.053,.19,.005);
      break;
    case 'antlerWind':
      // Lacquered plates slide together, then the horn tips scrape past.
      for (const [t,pan,f] of [[0,-.24,548],[.081,.21,392],[.134,0,301]]) {
        tone('triangle',f,f*.47,.123,.164,t,pan,.004);
        tone('noise',3074,622,.103,.269,t+.009,pan,.004);
      }
      tone('noise',766,3870,.199,.313,.161,.31,.064);
      tone('sine',1417,1072,.18,.107,.191,-.22,.038);
      break;
    case 'antlerReach':
      tone('triangle',288,103,.169,.169,0,0,.009);
      tone('noise',4160,694,.173,.335,.003,-.27,.016);
      tone('noise',688,2105,.137,.262,.028,.24,.047);
      break;
    case 'antlerCatch':
      // A hard clack and the two short, inharmonic resonances of the horns.
      tone('noise',4908,913,.097,.291,.011,.24,.003);
      tone('triangle',879,317,.121,.173,.015,0,.003);
      tone('sine',823,779,.247,.138,.039,-.23,.006);
      tone('sine',1917,1839,.217,.09,.044,.19,.005);
      tone('sine',266,79,.164,.157,.062,0,.007);
      break;
    case 'antlerLift':
      // The rush crosses overhead and drops away on the other side.
      tone('triangle',215,704,.191,.161,0,0,.014);
      tone('noise',649,3718,.196,.362,.003,-.57,.044);
      tone('sine',543,1154,.151,.092,.024,-.26,.056);
      tone('noise',3164,358,.19,.318,.079,.58,.036);
      tone('sine',772,209,.156,.129,.099,.27,.012);
      break;
    case 'antlerSlam':
      // After the body hits, the helmet shudders and the plates settle.
      tone('triangle',448,119,.198,.16,.014,0,.006);
      tone('noise',2570,259,.259,.318,.024,.24,.007);
      tone('sine',163,51,.351,.185,.046,0,.009);
      tone('sine',836,731,.302,.132,.066,-.25,.006);
      for (const [t,pan,f] of [[.103,-.29,1756],[.169,.33,1120],[.212,.21,784]]) {
        tone('noise',3371,675,.094,.204,t,pan,.003);
        tone('triangle',f,f*.62,.118,.113,t+.004,pan,.004);
      }
      break;
    case 'prismWind':
      // The two crystal edges meet, then start to resonate as the arm draws back.
      tone('triangle',603,253,.103,.156,0,0,.003);
      tone('noise',3850,778,.117,.245,.005,-.24,.005);
      tone('sine',1491,1441,.213,.138,.012,.17,.005);
      tone('sine',3740,3538,.164,.077,.016,-.27,.007);
      tone('noise',543,4170,.249,.302,.005,.26,.118);
      tone('triangle',373,1086,.218,.147,.017,0,.104);
      break;
    case 'prismThrow':
    case 'prismTurn': {
      // A rotating edge cuts the air in pulses. On the way home the
      // gaps close, the whistle rises and the stereo trajectory reverses.
      const back=name==='prismTurn';
      if (back) {
        tone('sine',1140,397,.138,.155,0,0,.005);
        tone('noise',4260,763,.121,.248,.003,.25,.011);
      } else {
        tone('triangle',312,127,.137,.174,0,0,.006);
        tone('noise',720,3490,.157,.298,.004,-.21,.023);
      }
      // Leave room for the confirmation chime while the prism hovers.
      const pulses=back ? [.148,.301,.408,.49]:[.009,.108,.235,.392];
      for (const [i,t] of pulses.entries()) {
        const edge=back ? 3-i:i;
        const f=941-127*edge,pan=.26-.18*edge;
        tone('sine',f,f*.68,.128,.111,t,pan,.015);
        tone('noise',f*3.6,f*.92,.126,.231,t+.008,pan,.013);
      }
      break;
    }
    case 'prismBoost':
      // The second press locks the facets together in a bright, beating ring.
      tone('noise',1540,6110,.142,.253,0,.27,.016);
      tone('triangle',591,1493,.147,.156,.002,0,.007);
      tone('sine',1630,1626,.367,.134,.041,-.16,.005);
      tone('sine',1641,1635,.316,.097,.048,.19,.006);
      tone('sine',3728,3721,.239,.07,.044,.25,.006);
      break;
    case 'prismHit':
    case 'prismReturn':
      // A thin double cut above the game's hit transient. The return
      // buries the heavier end of the blade and scatters small shards.
      tone('triangle',1483,418,.104,.153,.009,0,.004);
      tone('noise',5730,947,.116,.276,.017,.25,.004);
      tone('sine',2178,1256,.179,.119,.047,-.18,.004);
      if (name==='prismReturn') {
        tone('triangle',337,78,.254,.173,.051,0,.009);
        for (const [t,pan,f] of [[.079,.34,2443],[.132,-.35,1728],[.227,.24,2997]]) {
          tone('noise',4410,1350,.089,.183,t,pan,.003);
          tone('sine',f,f*.93,.207,.126,t+.003,pan,.004);
        }
      }
      break;
    case 'shellWind':
      // Overlapping plates fold shut, ending with the underside hitting stone.
      for (const [t,pan,f] of [[0,-.27,905],[.071,.21,651],[.12,0,392]]) {
        tone('triangle',f,f*.43,.111,.178,t,pan,.004);
        tone('noise',f*3.89,f*.68,.113,.277,t+.004,pan,.005);
      }
      tone('sine',226,64,.159,.186,.124,0,.01);
      break;
    case 'shellRoll':
      // A low rumble rises beneath the accelerating tread of the shell.
      tone('triangle',114,328,.362,.182,0,0,.029);
      tone('noise',358,1609,.319,.294,.004,-.23,.083);
      for (const [i,t] of [0,.091,.158,.212,.257].entries()) {
        tone('triangle',368,125,.105,.165,t,0,.004);
        tone('noise',2067,377,.094,.241,t+.009,i%2 ? .18:-.18,.005);
      }
      break;
    case 'shellReady':
      // The jade ridges vibrate together when the roll reaches full power.
      tone('triangle',217,574,.237,.17,0,0,.013);
      tone('sine',731,836,.246,.136,.007,-.19,.011);
      tone('sine',748,847,.221,.107,.01,.24,.009);
      tone('noise',721,3050,.224,.274,.02,.14,.068);
      break;
    case 'shellSlip':
      tone('noise',4810,615,.195,.333,0,-.39,.009);
      tone('sine',1160,179,.168,.141,.005,0,.008);
      tone('noise',1540,5250,.156,.246,.037,.42,.018);
      break;
    case 'shellHit':
    case 'shellGold':
      // A hollow knock followed by loose gravel. At speed, the outer
      // plates rebound against one another after the initial impact.
      tone('triangle',614,126,.142,.178,.013,0,.005);
      tone('noise',2930,393,.173,.282,.021,-.19,.004);
      tone('sine',178,55,.279,.187,.038,0,.011);
      tone('noise',477,2099,.198,.255,.045,.21,.041);
      if (name==='shellGold') {
        tone('triangle',313,98,.236,.172,.09,0,.006);
        for (const [t,pan,f] of [[.099,-.31,978],[.159,.27,736],[.248,-.19,556]]) {
          tone('noise',3411,612,.132,.239,t,pan,.004);
          tone('sine',f,f*.79,.173,.119,t+.006,pan,.004);
        }
      }
      break;
    case 'pepperWind':
      // A knife hits the board and strikes a spark off the blade.
      tone('triangle',683,175,.133,.157,0,0,.004);
      tone('noise',1380,329,.104,.309,.003,-.21,.005);
      tone('sine',368,128,.158,.134,.018,0,.008);
      tone('noise',2070,5530,.182,.262,.084,.17,.053);
      tone('sine',1297,1944,.152,.099,.127,.23,.008);
      tone('noise',5720,743,.141,.245,.173,-.22,.004);
      break;
    case 'pepperThrow':
      // A soft pop, a whistle up the arc and a small trail of sparks.
      tone('sine',278,849,.154,.153,0,0,.008);
      tone('noise',757,3329,.211,.29,.006,-.24,.023);
      tone('triangle',189,103,.135,.113,.009,0,.016);
      tone('sine',634,1430,.287,.095,.062,.19,.068);
      for (const [t,pan] of [[.05,-.27],[.117,.24],[.209,-.17]])
        tone('noise',4380,1012,.079,.198,t,pan,.003);
      break;
    case 'pepperBoost':
      // The second tap opens the gas. Its rising hiss cuts through the throw.
      tone('triangle',706,213,.084,.132,0,0,.003);
      tone('noise',2310,5390,.172,.291,.011,-.28,.019);
      tone('noise',499,2420,.231,.352,.023,.26,.067);
      tone('sine',311,1216,.204,.142,.017,0,.03);
      tone('sine',243,95,.191,.137,.055,0,.023);
      break;
    case 'pepperBurst':
    case 'pepperGold':
      // The blast also plays on a miss. The wider, hotter flare crackles longer.
      tone('sine',255,58,.273,.19,0,0,.006);
      tone('noise',2690,301,.218,.329,.003,-.2,.009);
      tone('triangle',486,109,.17,.129,.009,.17,.012);
      tone('noise',689,1895,.302,.272,.029,.24,.052);
      if (name==='pepperGold') {
        tone('triangle',223,64,.326,.157,.08,0,.017);
        tone('noise',1960,348,.367,.283,.072,-.28,.042);
        for (const [t,pan] of [[.103,.37],[.138,-.35],[.229,.29],[.31,-.22]])
          tone('noise',5530,795,.107,.207,t,pan,.004);
      }
      break;
    case 'pepperHit':
      // A sharp skin snap followed by two seeds popping on contact.
      tone('noise',4320,713,.124,.289,.011,.19,.004);
      tone('triangle',994,346,.096,.148,.015,0,.005);
      tone('sine',433,1104,.104,.113,.058,.23,.004);
      tone('sine',752,1547,.112,.126,.112,-.25,.005);
      break;
    case 'wokWind':
      // The heavy pan scrapes across the stove ring.
      tone('triangle',319,178,.126,.162,0,0,.008);
      tone('noise',1146,4224,.142,.319,.006,.26,.029);
      tone('sine',617,532,.157,.114,.027,-.13,.009);
      tone('noise',3370,486,.088,.201,.078,-.19,.005);
      break;
    case 'wokStep':
      tone('sine',202,56,.226,.178,0,0,.007);
      tone('noise',2070,276,.134,.256,.002,.19,.006);
      tone('triangle',463,212,.108,.134,.03,-.22,.006);
      tone('noise',522,2110,.218,.249,.019,-.2,.079);
      break;
    case 'wokSwing':
      tone('triangle',187,754,.212,.167,0,0,.014);
      tone('noise',657,3290,.176,.368,.006,-.23,.036);
      tone('noise',3280,572,.186,.244,.049,.29,.033);
      tone('sine',983,1131,.143,.079,.027,.14,.011);
      break;
    case 'wokHit':
    case 'wokBreak':
      // Inharmonic steel partials ring after the hit. Breaking guard adds
      // a low second knock and a rattle from the loose handle.
      tone('triangle',473,122,.148,.138,.012,0,.004);
      tone('noise',3632,648,.157,.297,.017,.19,.004);
      tone('sine',714,686,.429,.148,.027,0,.005);
      tone('sine',1612,1539,.297,.101,.032,-.19,.005);
      tone('sine',2736,2594,.248,.071,.041,.24,.006);
      if (name==='wokBreak') {
        tone('triangle',247,69,.259,.183,.081,0,.014);
        tone('noise',2382,418,.202,.27,.093,-.17,.007);
        tone('sine',452,417,.371,.124,.101,0,.007);
        tone('noise',4129,1175,.113,.194,.166,.22,.004);
      }
      break;
    case 'bunnyWind':
      // Two twists of the key, with a ratchet catching on each tooth.
      tone('triangle',498,1087,.249,.119,0,0,.013);
      for (const [t,pan] of [[0,-.22],[.139,.22]]) {
        tone('noise',2790,936,.109,.252,t,pan,.006);
        tone('sine',1014,1612,.102,.105,t+.006,pan,.014);
        for (const d of [.014,.054,.085])
          tone('triangle',2230,872,.037,.128,t+d,pan,.002);
      }
      break;
    case 'bunnyGo':
    case 'bunnyHop': {
      // The second leap starts with both feet hitting the floor. A longer
      // upward squeak follows the higher arc.
      const high=name==='bunnyHop';
      if (high) {
        tone('triangle',414,128,.119,.151,0,0,.004);
        tone('noise',3170,628,.093,.207,.012,-.28,.004);
      }
      tone('noise',1353,3760,.134,.252,.003,.23,.009);
      tone('sine',high ? 428:357,high ? 1730:1060,high ? .229:.147,.163,.009,0,.018);
      tone('triangle',285,high ? 684:471,.183,.127,.015,0,.016);
      tone('sine',high ? 1506:966,high ? 812:584,high ? .175:.132,.093,high ? .141:.096,-.18,.01);
      break;
    }
    case 'bunnyHit':
    case 'bunnyGold':
      // A wooden knock and a rubber pop. The long hop also rings the key.
      tone('triangle',591,187,.129,.164,.008,0,.005);
      tone('noise',3560,853,.094,.246,.018,.22,.003);
      tone('sine',518,1276,.112,.114,.043,-.25,.007);
      if (name==='bunnyGold') {
        tone('sine',1889,1748,.319,.138,.069,0,.006);
        tone('triangle',3970,3610,.164,.074,.071,.23,.003);
        tone('noise',6230,1390,.185,.188,.112,-.31,.012);
      }
      break;
    case 'springWind':
      // Coil friction gets faster as the glove locks into the cuff.
      tone('triangle',418,119,.275,.163,0,0,.011);
      tone('noise',513,2210,.29,.313,.001,-.21,.097);
      tone('triangle',274,746,.241,.105,.034,0,.118);
      for (const [t,f] of [[.027,562],[.117,769],[.179,943],[.217,1080]])
        tone('sine',f,f*.67,.079,.111,t,.23,.005);
      tone('noise',3540,577,.105,.289,.244,-.13,.004);
      break;
    case 'springFire':
      // An expanding coil has a sharp release and a hollow descending twang.
      tone('noise',3980,376,.164,.338,0,-.24,.004);
      tone('sine',195,65,.174,.172,.004,0,.009);
      tone('triangle',1120,277,.246,.144,.009,0,.009);
      tone('sine',1738,429,.222,.097,.013,.18,.009);
      tone('noise',568,3160,.208,.263,.022,.31,.046);
      break;
    case 'springReady':
      tone('triangle',1342,1460,.163,.162,0,0,.004);
      tone('sine',2379,2398,.153,.11,.008,-.26,.006);
      tone('noise',4100,1624,.089,.156,.013,.25,.004);
      break;
    case 'springHit':
    case 'springGold':
      // A padded impact. At full extension the metal stop slams into place.
      tone('triangle',367,113,.15,.177,.011,0,.007);
      tone('noise',2239,354,.183,.31,.018,.24,.006);
      tone('sine',143,52,.247,.149,.049,0,.012);
      if (name==='springGold') {
        tone('triangle',868,641,.277,.135,.057,0,.008);
        tone('noise',3140,387,.197,.287,.062,-.29,.005);
        tone('sine',224,94,.202,.123,.102,0,.009);
      }
      break;
    case 'springBack':
      // Reverse the pitch sweep on recoil, ending with the latch clicking shut.
      tone('noise',2140,467,.176,.229,.004,.21,.023);
      tone('triangle',213,908,.221,.127,.013,0,.054);
      tone('sine',349,1407,.198,.081,.018,-.2,.049);
      tone('noise',3630,916,.082,.182,.164,.18,.003);
      tone('triangle',832,353,.097,.089,.17,0,.004);
      break;
    case 'flockWind':
      // An inward breath, with a pair of short calls from opposite sides.
      tone('triangle',358,162,.286,.139,0,0,.013);
      tone('noise',629,2820,.287,.297,.006,-.16,.123);
      tone('sine',193,290,.264,.116,.029,0,.144);
      tone('sine',2910,1720,.083,.075,.126,.33,.007);
      tone('sine',3440,2280,.071,.071,.212,-.27,.006);
      break;
    case 'flockLaunch':
      // Overlapping wing beats. The bats scatter in both directions.
      tone('triangle',381,126,.166,.132,0,0,.007);
      for (const [t,pan,f] of [[0,-.28,1430],[.046,.27,2920],[.126,-.35,1890],[.164,.41,2530],[.252,-.16,1520]]) {
        tone('noise',f,347,.119,.352,t,pan,.016);
      }
      tone('noise',412,1720,.287,.262,.023,.17,.073);
      tone('sine',3560,2010,.086,.078,.081,.25,.008);
      tone('sine',2510,3210,.073,.067,.211,-.28,.005);
      break;
    case 'flockHit':
      tone('triangle',1480,346,.143,.129,.009,0,.005);
      tone('noise',4530,524,.121,.279,.014,-.25,.003);
      tone('noise',3540,722,.164,.251,.052,.28,.005);
      tone('sine',899,310,.146,.119,.06,0,.012);
      break;
    case 'flockHeal':
      // Life returns as a double pulse under a rising shimmer.
      tone('noise',542,2300,.279,.214,0,.18,.09);
      tone('sine',328,1073,.385,.124,.014,0,.142);
      for (const [t,gain] of [[.062,1],[.199,.78]]) {
        tone('sine',196,76,.161,.169*gain,t,0,.014);
        tone('triangle',503,262,.134,.118*gain,t+.007,0,.012);
      }
      tone('sine',1640,1762,.221,.072,.178,-.21,.017);
      break;
    case 'vaultWind':
      // Drag a slab out of its socket, loose chips falling away.
      tone('triangle',158,67,.348,.173,0,0,.014);
      tone('noise',1179,316,.288,.362,.002,-.19,.028);
      tone('noise',470,2243,.287,.294,.105,.23,.097);
      tone('triangle',174,396,.325,.118,.038,0,.157);
      for (const [t,pan,f] of [[.057,.27,746],[.191,-.25,568],[.286,.23,957]])
        tone('triangle',f,216,.106,.109,t,pan,.003);
      break;
    case 'vaultThrow':
      // Rush of air curves up and falls back with the rock.
      tone('noise',794,3310,.237,.373,0,-.31,.032);
      tone('triangle',438,183,.156,.156,.008,0,.012);
      tone('sine',144,68,.224,.134,.012,0,.023);
      tone('noise',2617,476,.349,.257,.108,.27,.094);
      tone('triangle',190,393,.293,.104,.044,0,.157);
      tone('triangle',391,164,.238,.093,.251,0,.062);
      break;
    case 'vaultHit':
      // Direct impact stays centred. Only a ground strike scatters shards.
      tone('triangle',343,97,.173,.209,.012,0,.006);
      tone('noise',2720,257,.243,.367,.025,0,.007);
      tone('sine',159,45,.308,.203,.043,0,.014);
      tone('triangle',924,614,.235,.116,.085,0,.009);
      tone('noise',709,279,.281,.228,.104,0,.029);
      break;
    case 'vaultShatter':
      tone('sine',244,47,.275,.184,0,0,.011);
      tone('noise',3410,391,.26,.378,.006,0,.014);
      for (const [t,pan,f] of [[.034,-.32,890],[.077,.36,1290],[.161,-.47,1581],[.25,.51,742]]) {
        tone('triangle',f,f*.49,.114,.108,t,pan,.004);
        tone('noise',f*3,627,.141,.205,t+.006,pan,.005);
      }
      break;
    case 'vaultSplash':
      tone('triangle',627,218,.136,.159,.01,0,.005);
      tone('noise',4890,931,.145,.277,.021,-.24,.007);
      tone('noise',2070,472,.183,.267,.072,.25,.006);
      tone('triangle',1970,1014,.175,.104,.098,0,.007);
      break;
    case 'graffitiWind':
      // The mixing ball rattles against opposite ends of the spray can.
      for (const [t,pan,f] of [[0,-.26,2200],[.081,.29,1570],[.143,-.26,2180],[.218,.29,1550]]) {
        tone('noise',5620,919,.091,.276,t,pan,.003);
        tone('sine',f,f*.87,.082,.107,t+.002,pan,.003);
      }
      tone('triangle',722,1096,.237,.085,.012,0,.071);
      break;
    case 'graffitiSpray':
      // A valve click, followed by a broad sweep of pressurised paint.
      tone('triangle',1600,632,.069,.136,0,0,.003);
      tone('noise',3340,6420,.243,.363,.003,-.22,.036);
      tone('noise',6410,2820,.217,.273,.054,.28,.061);
      tone('noise',2190,1180,.213,.265,.085,0,.038);
      tone('sine',1650,1770,.216,.054,.009,0,.023);
      break;
    case 'graffitiHit':
      // A wet slap and a few spatters, distinct from the hiss on a miss.
      tone('triangle',446,112,.127,.166,.012,0,.007);
      tone('noise',2777,321,.184,.319,.016,-.17,.008);
      for (const [t,pan,f] of [[.035,-.33,488],[.069,.27,807],[.127,.14,551]])
        tone('sine',f,f*2.15,.087,.108,t,pan,.006);
      break;
    case 'graffitiFade':
      tone('noise',4380,533,.151,.169,0,.25,.013);
      tone('sine',755,298,.123,.105,.012,0,.009);
      tone('sine',597,224,.091,.068,.081,-.29,.006);
      break;
    case 'uppercutWind':
      // The glove flexes and the boxer draws breath.
      tone('triangle',258,114,.124,.169,0,0,.008);
      tone('noise',1890,407,.126,.356,.003,-.19,.009);
      tone('noise',731,2530,.166,.347,.016,.21,.072);
      tone('triangle',157,240,.154,.082,.014,0,.046);
      break;
    case 'uppercutStep':
      // A pivot on the front foot, with a short rubber squeak.
      tone('sine',224,59,.196,.174,0,0,.007);
      tone('noise',2010,217,.137,.227,.005,.29,.005);
      tone('noise',680,2210,.163,.223,.035,-.21,.061);
      tone('triangle',917,1287,.068,.087,.052,.14,.008);
      tone('triangle',1287,825,.083,.063,.079,.19,.009);
      break;
    case 'uppercutSwing':
      tone('noise',516,3700,.169,.418,0,-.28,.027);
      tone('noise',3380,781,.202,.302,.039,.31,.031);
      tone('triangle',187,776,.192,.174,0,0,.019);
      break;
    case 'uppercutHit':
    case 'uppercutSky':
      // A compact glove strike. Only a rising catch carries the air rush up.
      tone('triangle',452,103,.124,.164,.012,0,.004);
      tone('noise',3250,570,.162,.316,.021,.19,.005);
      tone('sine',142,51,.226,.182,.045,0,.011);
      if (name==='uppercutSky') {
        tone('triangle',298,1623,.297,.148,.061,0,.038);
        tone('noise',658,4790,.317,.294,.062,-.31,.099);
        tone('noise',3300,601,.222,.217,.136,.34,.039);
        tone('sine',178,65,.21,.117,.151,0,.007);
      }
      break;
    case 'scarabWind':
      // The sickle leaves its sheath and the scarab opens its wing cases.
      tone('noise',4340,943,.115,.227,0,.24,.004);
      tone('sine',1223,1512,.218,.123,.006,0,.007);
      tone('triangle',342,725,.188,.139,.017,0,.068);
      for (const [t,pan] of [[.065,-.31],[.129,.33]]) {
        tone('noise',5790,1360,.065,.218,t,pan,.003);
        tone('sine',2840,2250,.092,.078,t,pan,.004);
      }
      break;
    case 'scarabLaunch':
      // The beats tighten as the wings take over from the initial throw.
      tone('triangle',207,364,.239,.171,0,0,.013);
      tone('noise',680,3150,.216,.277,.003,0,.036);
      tone('triangle',491,774,.219,.082,.011,0,.032);
      for (const [i,t] of [0,.047,.086,.119,.147,.171].entries()) {
        tone('noise',2110+410*i,613,.056,.243,t,i%2 ? .35:-.35,.003);
      }
      break;
    case 'scarabRise':
      tone('sine',689,2770,.223,.133,0,0,.009);
      tone('triangle',391,1140,.147,.151,.012,0,.019);
      tone('noise',1240,5770,.191,.253,.006,.33,.052);
      tone('noise',3720,1020,.118,.165,.051,-.33,.017);
      break;
    case 'scarabHit':
    case 'scarabGold':
      // A gold hit leaves two bright, inharmonic rings after the initial cut.
      tone('triangle',1678,411,.194,.146,.017,.28,.003);
      tone('noise',5340,694,.152,.244,.029,-.24,.004);
      tone('sine',812,345,.139,.102,.055,0,.009);
      if (name==='scarabGold') {
        tone('sine',1619,1562,.351,.142,.071,0,.004);
        tone('sine',3562,3310,.232,.079,.084,-.38,.005);
        tone('noise',6970,2130,.147,.185,.124,.41,.004);
      }
      break;
    case 'jawsWind':
      // A low throat rattle punctuated by two shifting armour plates.
      tone('triangle',211,96,.153,.173,0,0,.014);
      tone('triangle',187,84,.143,.128,.005,0,.016);
      tone('noise',3560,678,.171,.277,.008,-.23,.037);
      for (const t of [.016,.089]) {
        tone('noise',3450,596,.084,.218,t,.29,.003);
        tone('sine',673,552,.083,.119,t,0,.005);
      }
      break;
    case 'jawsLeap':
      // A surge of water breaks into droplets across the leap.
      tone('sine',225,59,.226,.185,0,0,.012);
      tone('noise',641,3790,.248,.362,0,-.23,.039);
      tone('noise',1940,454,.331,.301,.061,.31,.046);
      tone('triangle',144,451,.256,.137,.008,0,.074);
      for (const [t,pan,f] of [[.099,.4,798],[.144,-.36,496],[.223,.27,617]])
        tone('sine',f,f*1.82,.097,.082,t,pan,.009);
      break;
    case 'jawsSnap':
      // The teeth close in quick succession, followed by the weight of the landing.
      for (const [t,pan,f] of [[0,-.21,911],[.024,.23,595]]) {
        tone('noise',5180,738,.092,.329,t,pan,.002);
        tone('triangle',f,147,.106,.169,t,0,.003);
      }
      tone('sine',143,41,.304,.222,.053,0,.008);
      tone('noise',1860,297,.248,.247,.077,-.26,.012);
      break;
    case 'jawsHit':
    case 'jawsFang':
      tone('triangle',533,133,.19,.181,.012,0,.005);
      tone('noise',3610,425,.179,.252,.041,-.29,.006);
      tone('noise',2120,309,.134,.218,.092,.27,.004);
      if (name==='jawsFang') {
        // Catching a jumper adds a long, rough snarl over the landing.
        tone('triangle',261,71,.359,.167,.072,0,.029);
        tone('triangle',278,81,.338,.119,.084,0,.025);
        tone('noise',632,2570,.237,.247,.094,.31,.082);
        tone('noise',4830,713,.176,.232,.168,-.43,.004);
      }
      break;
    case 'javelinWind':
      // A bronze shaft slides through the hand, its tip starting to sing.
      tone('noise',958,3730,.143,.256,0,-.31,.008);
      tone('triangle',241,407,.153,.164,.007,0,.027);
      tone('sine',1043,1226,.169,.139,.019,.23,.005);
      tone('sine',2432,2620,.101,.073,.021,-.16,.004);
      break;
    case 'javelinMark':
      // Two dry sparks locate the warning before the spear leaves the hand.
      for (const [t,pan] of [[0,-.2],[.046,.2]]) {
        tone('noise',7210,2170,.057,.238,t,pan,.002);
        tone('sine',2126,1758,.073,.143,t,0,.003);
      }
      break;
    case 'javelinThrow':
      // The rising whistle recedes, leaving a gap before the lightning.
      tone('noise',590,5570,.239,.342,0,-.32,.027);
      tone('triangle',311,1862,.212,.177,0,0,.014);
      tone('sine',1141,3520,.208,.103,.042,.4,.057);
      tone('noise',3710,778,.196,.201,.106,.39,.045);
      break;
    case 'javelinBolt':
      // Forks of static separate in stereo above a slower roll of thunder.
      tone('noise',8520,531,.168,.369,0,0,.002);
      tone('triangle',1690,127,.115,.152,.005,0,.004);
      for (const [t,pan] of [[.038,-.41],[.109,.48]])
        tone('noise',6290,975,.132,.267,t,pan,.003);
      tone('sine',147,38,.419,.261,.052,0,.018);
      tone('noise',1340,146,.469,.328,.096,.17,.023);
      break;
    case 'javelinCenter':
      // A direct strike rings the spear like a struck bronze shield.
      tone('sine',1514,1396,.335,.149,.013,0,.004);
      tone('sine',3320,3012,.23,.081,.021,.24,.003);
      tone('triangle',897,389,.219,.126,.036,-.25,.011);
      tone('noise',5920,1740,.152,.188,.087,.19,.004);
      break;
    case 'javelinEdge':
      tone('noise',4710,1230,.174,.284,.012,-.34,.004);
      tone('triangle',911,283,.197,.151,.016,.39,.006);
      tone('sine',2240,856,.165,.103,.073,.29,.005);
      break;
    case 'stompWind':
      // A heavy hoof drags back, scattering grit before the lift.
      tone('noise',2700,394,.227,.271,0,-.29,.011);
      tone('triangle',447,125,.161,.144,.006,0,.007);
      tone('noise',391,1040,.187,.243,.092,.29,.053);
      tone('sine',155,249,.19,.17,.086,0,.052);
      break;
    case 'stompFirst':
      // A dry crack leaves room in the upper register for the second tap.
      tone('noise',3540,187,.142,.348,0,0,.003);
      tone('triangle',379,115,.178,.204,.004,0,.006);
      tone('sine',132,47,.236,.233,.011,0,.011);
      tone('noise',753,246,.228,.271,.032,-.26,.015);
      break;
    case 'stompReady':
      // Paired bright clicks above the first impact, even on a miss.
      for (const [t,f] of [[0,1450],[.069,2110]]) {
        tone('sine',f,f*1.12,.119,.162,t,0,.004);
        tone('noise',4360,1790,.064,.203,t,.24,.003);
      }
      break;
    case 'stompSecond':
      // The stronger wave splits the stone and runs out to both sides.
      tone('sine',189,41,.382,.243,0,0,.008);
      tone('triangle',409,91,.277,.144,.007,0,.009);
      tone('noise',2175,275,.261,.281,.009,0,.005);
      for (const [t,pan] of [[.033,-.35],[.089,.47],[.168,-.56]]) {
        tone('noise',4150,682,.14,.251,t,pan,.003);
        tone('triangle',593,173,.113,.111,t,pan,.006);
      }
      break;
    case 'stompHit':
      // Fragments fall back onto the tiles after the standard hit.
      tone('triangle',678,191,.177,.158,.014,0,.005);
      for (const [t,f,pan] of [[.046,957,-.28],[.114,644,.33]]) {
        tone('noise',3250,725,.113,.214,t,pan,.004);
        tone('sine',f,f*.61,.136,.104,t,pan,.003);
      }
      break;
    case 'drawWind':
      // A ratcheting cylinder, then the hammer locking into place.
      tone('noise',680,2310,.167,.204,0,-.17,.042);
      for (const [t,f] of [[0,1020],[.045,1490],[.118,730]]) {
        tone('noise',5940,1260,.052,.239,t,0,.002);
        tone('triangle',f,f*.64,.069,.153,t,0,.003);
      }
      tone('sine',2490,2440,.146,.082,.119,.22,.003);
      break;
    case 'drawReady':
      // One bright spur ring, audible before the shortest golden release.
      tone('sine',1880,1840,.204,.166,0,0,.003);
      tone('sine',3090,3000,.173,.108,.003,-.18,.003);
      tone('sine',4510,4370,.098,.053,.002,.22,.003);
      tone('noise',6260,2900,.058,.149,0,0,.002);
      break;
    case 'drawShot':
    case 'drawGold':
      // A dry crack, a short pressure wave and slapback from the canyon.
      tone('noise',7770,1170,.103,.406,0,0,.002);
      tone('noise',2140,179,.212,.329,.004,-.18,.004);
      tone('triangle',431,101,.119,.151,.003,0,.003);
      tone('sine',161,46,.237,.199,.009,0,.006);
      tone('noise',2470,324,.219,.211,.112,.39,.009);
      if (name==='drawGold') {
        // Extra report and a spinning casing, even on a miss.
        tone('noise',4950,750,.148,.268,.052,-.42,.004);
        tone('sine',2550,1910,.246,.141,.131,.35,.003);
        tone('sine',3720,3430,.127,.101,.214,.21,.004);
      }
      break;
    case 'drawHit':
      // Leave the first transient for the shot and the standard hit.
      tone('triangle',2550,427,.241,.175,.036,.47,.004);
      tone('noise',5920,1740,.123,.232,.016,-.21,.003);
      tone('sine',1302,620,.213,.122,.065,.47,.006);
      break;
    case 'ramWind':
      // Hoof scraping the dirt under a short nasal snort.
      tone('noise',840,2850,.217,.327,0,-.21,.012);
      tone('noise',1140,354,.245,.276,.047,0,.065);
      tone('triangle',248,134,.196,.184,.039,0,.039);
      tone('triangle',267,146,.178,.129,.046,0,.043);
      break;
    case 'ramRush':
      // Stagger the hoofbeats and shorten the stride as the bull accelerates.
      for (const [t,pan] of [[0,-.26],[.052,.22],[.163,-.22],[.201,.26]]) {
        tone('triangle',341,113,.105,.224,t,pan,.003);
        tone('noise',2910,426,.09,.255,t,pan,.003);
      }
      tone('noise',432,2140,.269,.237,0,0,.12);
      break;
    case 'ramReady':
      // A rising bellow identifies the guard-breaking charge.
      tone('triangle',109,291,.258,.184,0,0,.014);
      tone('triangle',118,308,.244,.133,.006,0,.019);
      tone('triangle',368,817,.193,.131,0,0,.012);
      tone('noise',361,1950,.251,.249,.008,-.23,.044);
      tone('noise',2540,740,.141,.238,.073,.21,.023);
      break;
    case 'ramHit':
    case 'ramBreak':
      // A hollow thump underneath the normal impact. The long run-up
      // adds the crack of timber followed by fragments on both sides.
      tone('triangle',568,106,.217,.191,.017,0,.004);
      tone('noise',1680,314,.236,.314,.028,-.22,.006);
      tone('sine',142,47,.242,.178,.044,0,.012);
      if (name==='ramBreak') {
        for (const [t,pan,f] of [[.048,.34,1180],[.109,-.48,790],[.18,.47,640]]) {
          tone('noise',4830,626,.143,.235,t,pan,.002);
          tone('triangle',f,f*.43,.109,.127,t,pan,.003);
        }
      }
      break;
    case 'wyrmWind':
      // A jade seal rattles, followed by a flame drawing breath.
      for (const [delay,pan] of [[0,-.28],[.038,.25]]) {
        tone('noise',4830,1320,.067,.167,delay,pan,.003);
        tone('sine',1776,1580,.14,.116,delay,pan,.004);
      }
      tone('triangle',118,329,.29,.139,.038,0,.124);
      tone('noise',357,3710,.286,.304,.043,0,.133);
      break;
    case 'wyrmFirst':
      // The first jet hisses out of a narrow fissure.
      tone('noise',5660,839,.114,.287,0,0,.003);
      tone('sine',243,78,.148,.193,.002,0,.006);
      tone('noise',601,4650,.156,.271,.014,-.19,.04);
      tone('triangle',515,1726,.139,.094,.017,.19,.047);
      break;
    case 'wyrmSecond':
      // Two tongues of fire split around a more forceful pressure wave.
      tone('sine',198,55,.196,.228,0,0,.006);
      tone('noise',2620,438,.165,.28,.003,0,.007);
      tone('noise',796,5110,.164,.237,.023,-.37,.041);
      tone('noise',1116,4620,.152,.226,.045,.37,.04);
      tone('sine',1060,2360,.134,.089,.032,0,.031);
      break;
    case 'wyrmThird':
      // A longer, low eruption breaks into scattered sparks.
      tone('sine',173,38,.336,.254,0,0,.008);
      tone('triangle',381,116,.193,.137,.011,0,.007);
      tone('noise',1140,4270,.218,.289,.007,0,.064);
      tone('noise',3940,481,.281,.232,.045,-.33,.031);
      for (const [t,pan] of [[.081,.49],[.134,-.41],[.191,.17]])
        tone('noise',7330,1780,.089,.211,t,pan,.003);
      break;
    case 'wyrmHit':
      // Glassy fragments above the normal impact and the active jet.
      tone('sine',2437,2170,.19,.118,.019,-.21,.003);
      tone('sine',3910,3473,.139,.077,.024,.24,.004);
      tone('noise',6300,793,.125,.237,.031,0,.004);
      tone('triangle',741,223,.133,.094,.051,0,.006);
      break;
    case 'roarWind':
      // Paired, slightly detuned sweeps under a short intake of air.
      tone('triangle',152,84,.263,.159,0,0,.039);
      tone('triangle',164,93,.232,.138,.006,0,.042);
      tone('noise',408,1920,.292,.237,.018,-.21,.122);
      break;
    case 'roarGuard':
      tone('sine',834,713,.23,.131,0,-.25,.008);
      tone('sine',1421,1326,.173,.084,.004,.25,.004);
      tone('noise',2480,690,.159,.187,0,0,.008);
      break;
    case 'roarCatch':
      // The incoming blow collapses into a narrow, rising resonance.
      tone('noise',4980,318,.112,.237,0,0,.003);
      tone('sine',290,52,.186,.229,.007,0,.006);
      tone('triangle',158,690,.212,.161,.036,0,.091);
      tone('noise',478,3510,.183,.226,.068,.27,.087);
      break;
    case 'roarWave':
    case 'roarBoost':
      tone('triangle',234,74,.333,.167,0,0,.017);
      tone('triangle',252,81,.309,.145,.008,0,.013);
      tone('noise',1380,303,.274,.296,.009,-.21,.026);
      tone('noise',2651,870,.228,.191,.019,.29,.038);
      if (name==='roarBoost') {
        // An absorbed blow adds a second, much wider growl.
        tone('sine',143,39,.389,.221,.082,0,.011);
        tone('triangle',328,97,.244,.143,.093,0,.023);
        for (const pan of [-.56,.56])
          tone('noise',3200,340,.298,.214,pan<0?.094:.119,pan,.021);
      }
      break;
    case 'roarHit':
      tone('sine',464,91,.233,.179,.013,0,.005);
      tone('noise',3720,541,.165,.269,.022,.26,.004);
      tone('noise',1530,273,.211,.237,.056,-.27,.011);
      break;
    case 'railWind':
      // Cock the slide before the capacitor rises into the sight lock.
      tone('noise',4860,930,.063,.265,0,-.23,.003);
      tone('triangle',535,167,.085,.138,0,0,.003);
      tone('sine',271,1230,.231,.168,.017,0,.141);
      tone('noise',741,4820,.192,.181,.047,.24,.111);
      break;
    case 'railAim':
      // Two narrow pulses, leaving the end of the aim window clear.
      for (const [t,pan] of [[0,-.26],[.052,.26]]) {
        tone('sine',1926,1670,.057,.159,t,pan,.005);
        tone('sine',3930,3420,.046,.044,t,pan,.004);
      }
      break;
    case 'railShot':
      // A quick ion crack leads the descending barrel resonance.
      tone('noise',8410,1450,.113,.329,0,.12,.002);
      tone('triangle',3470,243,.126,.163,0,0,.003);
      tone('sine',321,68,.217,.183,.008,0,.007);
      tone('noise',1770,532,.261,.217,.027,-.31,.01);
      break;
    case 'railHit':
      tone('triangle',545,104,.175,.166,.014,0,.004);
      tone('noise',3300,561,.206,.281,.018,.31,.006);
      tone('sine',906,561,.133,.121,.038,-.27,.009);
      break;
    case 'railCrit':
      // A sharp glassy split identifies the ideal range over the impact.
      tone('sine',2730,2570,.284,.139,.019,0,.005);
      tone('sine',4530,4060,.182,.072,.022,-.32,.004);
      for (const [t,pan] of [[.032,-.48],[.065,.45],[.133,.25]]) {
        tone('noise',5610,1630,.116,.179,t,pan,.002);
        tone('triangle',1840,331,.091,.084,t,pan,.004);
      }
      break;
    case 'grappleWind':
      // Spool up a pair of motors, followed by the fingers ratcheting open.
      tone('triangle',88,226,.288,.179,0,0,.049);
      tone('sine',413,790,.278,.117,.013,0,.132);
      tone('noise',445,2350,.312,.254,0,.22,.132);
      for (const t of [.055,.114,.16]) tone('noise',3280,520,.073,.192,t,-.24,.002);
      break;
    case 'grappleReach':
      tone('noise',5940,379,.236,.369,0,.37,.008);
      tone('triangle',687,83,.154,.161,0,-.31,.007);
      tone('noise',2010,553,.12,.23,.031,-.37,.011);
      break;
    case 'grappleCatch':
      // Two jaws close in succession, then a short metallic ring.
      for (const [t,pan] of [[.012,-.33],[.049,.33]]) {
        tone('noise',4010,773,.081,.257,t,pan,.003);
        tone('triangle',474,151,.092,.145,t,pan,.004);
      }
      tone('sine',1160,941,.157,.119,.053,0,.005);
      break;
    case 'grappleLift':
      tone('sine',241,1130,.193,.173,0,0,.067);
      tone('triangle',105,363,.161,.139,0,0,.048);
      tone('noise',473,2890,.181,.233,.008,.25,.072);
      break;
    case 'grappleSlam':
      // Keep the initial hit clear, then let the chassis and debris settle.
      tone('sine',154,36,.421,.248,.017,0,.007);
      tone('noise',1880,174,.319,.304,.022,0,.006);
      tone('triangle',361,87,.254,.142,.041,0,.009);
      for (const [t,pan] of [[.085,.42],[.127,-.5],[.196,.24]]) {
        tone('noise',3950,822,.117,.209,t,pan,.003);
        tone('sine',720,541,.113,.084,t,pan,.003);
      }
      break;
    case 'pearlWind':
      // Small bubbles close in on a growing point of pressure.
      for (const [t,pan] of [[0,-.42],[.056,.34],[.098,-.14]]) {
        tone('sine',546,1460,.104,.136,t,pan,.009);
        tone('noise',2910,832,.082,.193,t,pan,.004);
      }
      tone('triangle',101,343,.223,.15,0,0,.113);
      break;
    case 'pearlLaunch':
      tone('noise',4630,741,.159,.278,0,-.29,.005);
      tone('sine',347,78,.172,.201,0,0,.004);
      tone('sine',2350,1420,.132,.094,.014,.37,.011);
      break;
    case 'pearlPrime':
      // A bright glass ping remains audible even on a queued detonation.
      tone('sine',2050,1901,.276,.145,0,0,.003);
      tone('sine',3396,3203,.168,.079,.006,-.21,.004);
      tone('noise',5530,1750,.072,.124,.004,.24,.003);
      break;
    case 'pearlPop':
      // The manual burst is quick and hollow, with a single short spray.
      tone('sine',583,86,.165,.217,0,0,.006);
      tone('triangle',1034,291,.119,.124,.011,0,.006);
      tone('noise',4350,781,.181,.247,.02,.28,.012);
      tone('sine',384,1150,.106,.106,.058,-.31,.006);
      break;
    case 'pearlBurst':
      // Full pressure breaks in a heavier splash with scattered shards.
      tone('sine',194,41,.323,.229,0,0,.006);
      tone('noise',2980,214,.257,.318,.008,0,.011);
      for (const [t,hz,pan] of [[.03,3240,-.48],[.076,2573,.34],[.152,3731,.52]]) {
        tone('sine',hz,hz*.76,.139,.091,t,pan,.003);
        tone('noise',5640,1360,.143,.186,t,pan,.006);
      }
      break;
    case 'surgeWind':
      // A low undertow draws water in from both sides.
      tone('triangle',179,68,.288,.171,0,0,.044);
      tone('noise',362,2510,.311,.294,0,-.41,.148);
      tone('noise',621,3510,.252,.217,.053,.37,.132);
      break;
    case 'surgeThrust':
      tone('triangle',1306,145,.138,.181,0,0,.004);
      tone('noise',4700,416,.211,.297,.004,.24,.008);
      tone('sine',1632,1097,.157,.117,.013,-.22,.003);
      break;
    case 'surgeWave':
      tone('noise',1560,195,.297,.321,0,-.22,.031);
      tone('sine',218,61,.213,.156,0,0,.018);
      tone('noise',730,3540,.221,.222,.035,.39,.057);
      break;
    case 'surgeCrest':
      // The empowered crest breaks twice with a much lower second impact.
      tone('triangle',276,59,.251,.155,0,0,.012);
      tone('noise',1750,318,.235,.289,0,-.42,.012);
      tone('sine',129,38,.369,.197,.066,0,.016);
      tone('noise',4860,293,.323,.299,.074,.44,.019);
      tone('noise',1170,4950,.211,.184,.161,-.21,.047);
      break;
    case 'surgeHit':
      tone('noise',3800,720,.149,.291,.014,0,.004);
      tone('triangle',564,111,.175,.163,.018,0,.006);
      for (const [t,pan] of [[.05,-.31],[.109,.36]])
        tone('sine',428,966,.095,.099,t,pan,.005);
      break;
    case 'falconWind':
      // A short falconer's whistle over the creak of the glove.
      tone('noise',1930,410,.105,.229,0,-.13,.009);
      tone('sine',1160,2760,.149,.155,.012,0,.053);
      tone('sine',2340,5450,.121,.039,.015,0,.044);
      tone('noise',1260,4200,.116,.129,.022,.25,.041);
      break;
    case 'falconLaunch':
      // Two wingbeats with the feather noise trailing each downstroke.
      for (const [t,pan] of [[0,-.36],[.11,.42]]) {
        tone('noise',1430,155,.16,.374,t,pan,.014);
        tone('triangle',236,57,.134,.169,t,0,.012);
        tone('noise',4790,1410,.141,.196,t+.027,pan,.021);
      }
      break;
    case 'falconDive':
      // Breaking cry and air rushing past the folded wings.
      tone('sine',3130,1270,.194,.139,0,.29,.018);
      tone('triangle',2440,603,.133,.084,.048,-.2,.009);
      tone('noise',660,5830,.184,.292,.003,-.22,.115);
      tone('noise',3910,279,.112,.256,.099,.23,.016);
      break;
    case 'falconHit':
      tone('noise',6540,832,.125,.31,0,.18,.003);
      tone('triangle',1740,196,.149,.165,.004,0,.006);
      tone('sine',482,91,.228,.153,.013,0,.005);
      for (const [t,pan] of [[.045,-.39],[.102,.46]])
        tone('noise',880,2620,.152,.202,t,pan,.033);
      break;
    case 'clawWind':
      // A low growl beneath a dry scrape of the claws.
      tone('triangle',172,96,.209,.169,0,0,.027);
      tone('sine',202,117,.176,.169,0,0,.024);
      tone('noise',1720,314,.134,.213,0,-.13,.015);
      break;
    case 'clawGuard':
      for (const [t,pan] of [[0,-.32],[.032,0],[.06,.33]]) {
        tone('noise',4010,981,.088,.193,t,pan,.003);
        tone('sine',882,726,.13,.127,t,pan,.004);
      }
      tone('noise',350,1250,.277,.23,.026,0,.091);
      break;
    case 'clawCatch':
      // A sudden closing snap, followed by a rough, rising snarl.
      tone('noise',5130,570,.094,.304,0,0,.002);
      tone('sine',254,58,.201,.272,0,0,.005);
      tone('triangle',107,341,.221,.158,.036,0,.051);
      tone('noise',539,3130,.182,.266,.029,-.21,.06);
      break;
    case 'clawStrike':
      for (const [t,pan] of [[0,-.47],[.042,.41],[.071,-.19]]) {
        tone('noise',4280,419,.15,.242,t,pan,.009);
        tone('triangle',1130,119,.12,.108,t,pan,.01);
      }
      break;
    case 'clawHit':
      // Leave the first transient to the attack, then add weight and grit.
      tone('sine',194,42,.317,.24,.02,0,.006);
      tone('noise',1150,153,.238,.284,.024,0,.009);
      tone('triangle',347,129,.202,.122,.037,0,.008);
      tone('noise',3530,741,.175,.207,.092,.28,.013);
      break;
    case 'cannonWind':
      // A lock snapping shut, then a short sputter from the fuse.
      tone('noise',4440,880,.088,.244,0,0,.003);
      tone('triangle',798,247,.109,.172,0,0,.004);
      tone('sine',1490,1220,.133,.08,.037,0,.003);
      tone('noise',1910,6720,.177,.284,.056,.16,.083);
      break;
    case 'cannonFire':
      // The powder crack leads the recoil and the much slower barrel boom.
      tone('noise',6260,790,.119,.364,0,0,.003);
      tone('sine',182,37,.48,.299,.004,0,.006);
      tone('triangle',311,72,.235,.138,.013,0,.007);
      for (const pan of [-.44,.44]) tone('noise',1150,91,.427,.321,pan<0?.018:.039,pan,.019);
      break;
    case 'cannonBounce':
      tone('noise',5320,1480,.099,.31,0,0,.002);
      tone('triangle',840,278,.123,.137,.004,0,.004);
      tone('sine',3210,1900,.127,.11,.008,.24,.006);
      tone('sine',642,2860,.194,.143,.026,-.22,.03);
      break;
    case 'cannonHit':
      tone('triangle',249,51,.264,.203,0,0,.005);
      tone('noise',2220,138,.278,.34,.008,0,.006);
      for (const [t,pan] of [[.021,-.31],[.072,.19],[.148,.43]]) {
        tone('noise',3120,501,.116,.227,t,pan,.003);
        tone('triangle',635,152,.091,.092,t,pan,.003);
      }
      break;
    case 'anchorWind':
      // Three taut links clinking before the anchor turns across the body.
      for (const t of [0,.034,.056]) {
        tone('noise',3750,790,.063,.217,t,0,.002);
        tone('sine',1540,1340,.095,.109,t,0,.003);
      }
      tone('triangle',304,104,.119,.136,0,0,.013);
      break;
    case 'anchorGuard':
      tone('sine',488,393,.328,.162,0,0,.006);
      tone('sine',1042,981,.279,.087,.005,0,.005);
      tone('noise',451,1970,.371,.242,.044,.19,.146);
      break;
    case 'anchorReflect':
      // An abrupt clang followed by the shot whistling back out.
      tone('noise',5850,1500,.118,.272,0,0,.002);
      tone('sine',1276,1097,.252,.16,0,0,.003);
      tone('sine',2310,2110,.188,.091,.005,-.27,.004);
      tone('triangle',2804,356,.19,.129,.021,.38,.023);
      break;
    case 'anchorSlam':
      // Water breaks around the flukes even on a miss.
      tone('sine',135,41,.336,.213,0,0,.009);
      tone('noise',510,129,.284,.336,0,0,.006);
      for (const [t,pan] of [[.011,-.37],[.045,.42],[.138,-.4]])
        tone('noise',662,4310,.194,.228,t,pan,.036);
      break;
    case 'anchorHit':
      tone('triangle',376,75,.194,.214,0,0,.005);
      tone('noise',2930,407,.154,.292,.012,0,.003);
      tone('sine',743,513,.228,.121,.017,0,.004);
      tone('sine',1380,1195,.159,.074,.037,.22,.004);
      break;
    case 'recallWind':
      // A dry grip shift and a narrow flare of fox fire before the lunge.
      tone('noise',4120,730,.076,.223,0,0,.003);
      tone('triangle',610,213,.094,.124,0,0,.005);
      tone('noise',580,3580,.133,.292,.012,.24,.063);
      tone('sine',762,1760,.115,.134,.022,-.22,.057);
      break;
    case 'recallDash':
      tone('noise',3420,366,.279,.367,0,.31,.015);
      tone('triangle',310,86,.189,.198,0,0,.012);
      tone('sine',1693,542,.236,.114,.015,-.21,.023);
      for (const t of [.067,.132,.159]) tone('noise',6490,1730,.096,.211,t,.2,.005);
      break;
    case 'recallHit':
      // A long blade edge, followed by brief sparks from the trailing end.
      tone('noise',6530,830,.154,.349,0,0,.003);
      tone('triangle',1190,270,.126,.185,0,0,.005);
      tone('sine',2420,1950,.289,.13,.018,0,.004);
      tone('sine',3650,3220,.19,.07,.022,0,.004);
      tone('noise',3550,760,.151,.213,.069,-.24,.013);
      break;
    case 'recallBack':
      // Reverse the direction of the sweep and land with a soft footfall.
      tone('noise',355,3900,.173,.344,0,-.34,.078);
      tone('sine',546,1780,.156,.16,0,.19,.057);
      tone('sine',990,442,.102,.106,.127,0,.006);
      tone('noise',1270,202,.127,.216,.144,0,.005);
      tone('triangle',197,65,.145,.173,.145,0,.005);
      break;
    case 'chimeWind':
      // A wooden clapper drawn back against a leather strap.
      tone('triangle',486,231,.125,.181,0,0,.004);
      tone('noise',2380,609,.103,.234,.006,0,.003);
      tone('noise',460,1980,.306,.282,.037,-.18,.17);
      tone('sine',104,171,.271,.144,.044,0,.134);
      break;
    case 'chimeRing':
      // The bell body and its inharmonic partials decay at different rates.
      tone('noise',3890,500,.087,.247,0,0,.003);
      tone('sine',275,249,.637,.204,0,0,.008);
      tone('sine',667,619,.587,.132,.003,-.13,.005);
      tone('sine',1170,1128,.429,.091,.006,.13,.006);
      tone('sine',1894,1831,.305,.063,.009,0,.004);
      break;
    case 'chimeBoost':
      // Pull the absorbed projectile inward, then rattle the bell rim.
      tone('noise',4140,275,.18,.33,0,0,.023);
      tone('triangle',910,165,.145,.172,0,0,.009);
      for (const [f,pan] of [[1480,-.28],[1503,.28]]) tone('sine',f,f*.97,.28,.112,.056,pan,.005);
      tone('noise',670,3880,.173,.256,.074,0,.048);
      break;
    case 'chimeHit':
      tone('sine',195,46,.354,.227,0,0,.009);
      tone('noise',1790,173,.257,.31,0,0,.005);
      tone('triangle',420,171,.282,.119,.018,0,.011);
      tone('sine',691,544,.428,.122,.036,-.18,.007);
      tone('sine',1147,1002,.308,.075,.045,.19,.009);
      break;
    case 'gearWind':
      // The ratchet catches faster as the spring winds up.
      for (const t of [0,.093,.16,.207,.24]) {
        tone('noise',5140,1030,.054,.226,t,0,.002);
        tone('triangle',935,486,.066,.124,t,0,.003);
      }
      tone('sine',124,492,.301,.14,0,0,.124);
      break;
    case 'gearLaunch':
      tone('noise',3870,426,.252,.321,0,0,.007);
      tone('triangle',510,173,.198,.197,0,0,.008);
      for (const [t,pan] of [[.035,-.26],[.136,.26],[.23,-.26],[.315,.26]]) {
        tone('noise',920,2900,.116,.218,t,pan,.025);
        tone('sine',874,588,.081,.102,t,pan,.004);
      }
      break;
    case 'gearBoost':
      // A short clutch knock, then a much higher gear whine.
      tone('triangle',456,86,.118,.203,0,0,.003);
      tone('sine',640,3170,.232,.166,0,0,.063);
      tone('noise',729,4890,.23,.333,.018,.23,.058);
      tone('sine',1450,3300,.139,.083,.076,-.22,.045);
      break;
    case 'gearBreak':
      tone('noise',4910,977,.178,.306,0,0,.003);
      tone('triangle',1320,217,.176,.157,0,0,.004);
      // Loose teeth scatter and ring after the hub snaps.
      for (const [t,f,pan] of [[.021,2180,-.33],[.052,3580,.36],[.122,1870,.43],[.197,1260,-.31]]) {
        tone('sine',f,f*.91,.161,.114,t,pan,.003);
        tone('noise',f*1.4,718,.073,.173,t,pan,.003);
      }
      break;
    case 'pistonWind':
      // A heavy locking pin and the air pressure rising behind it.
      tone('triangle',289,92,.16,.206,0,0,.005);
      tone('noise',1780,291,.133,.224,.033,0,.005);
      tone('noise',398,3550,.283,.295,.057,.16,.161);
      tone('sine',60,157,.264,.186,.074,0,.132);
      break;
    case 'pistonBlast':
      // Air vents even on a miss. Leave space for the impact transient.
      tone('noise',1730,190,.31,.374,0,0,.007);
      tone('triangle',166,42,.248,.193,0,0,.012);
      for (const pan of [-.47,.47]) tone('noise',3720,630,.232,.188,pan<0?.02:.039,pan,.014);
      break;
    case 'pistonHit':
      tone('sine',230,59,.206,.246,0,0,.004);
      tone('noise',3280,641,.114,.25,.012,0,.003);
      tone('triangle',616,411,.126,.162,.018,0,.003);
      tone('sine',1050,738,.185,.099,.021,0,.004);
      break;
    case 'pistonWall':
      tone('noise',2480,135,.375,.398,0,0,.007);
      tone('triangle',127,32,.402,.247,0,0,.012);
      tone('sine',481,330,.201,.121,.019,0,.006);
      for (const [t,pan] of [[.055,-.37],[.092,.28],[.182,.43],[.31,-.25]]) {
        tone('triangle',307,82,.122,.136,t,pan,.005);
        tone('noise',2140,567,.133,.187,t,pan,.004);
      }
      break;
    case 'wheelWind':
      // A flint strike and the intake of air as the hoop catches fire.
      tone('noise',5900,1720,.059,.262,0,0,.002);
      tone('sine',1810,1410,.077,.114,.006,0,.003);
      tone('noise',290,2480,.136,.327,.008,0,.051);
      tone('triangle',132,403,.125,.177,.014,0,.048);
      break;
    case 'wheelLift':
      // Two rushes of flame follow the rotating hoop.
      tone('triangle',108,369,.264,.185,0,0,.026);
      for (const [t,pan] of [[0,-.34],[.188,.34]]) {
        tone('noise',2730,177,.267,.453,t,pan,.025);
        tone('noise',760,4570,.17,.29,t+.016,-pan,.051);
        tone('sine',312,147,.185,.146,t+.009,pan,.023);
      }
      break;
    case 'wheelClear':
      // A bright, brief ring above the passing ridge.
      tone('noise',1210,5200,.131,.235,0,.24,.027);
      tone('sine',1430,1810,.129,.192,0,0,.005);
      tone('sine',2940,3520,.104,.116,.013,-.19,.008);
      break;
    case 'wheelLand':
      tone('sine',215,44,.306,.248,0,0,.007);
      tone('noise',1780,126,.314,.38,0,0,.009);
      for (const [t,pan] of [[.024,-.25],[.061,.31],[.138,-.46],[.19,.45]])
        tone('noise',4790,1210,.147,.258,t,pan,.004);
      break;
    case 'trumpWind':
      // Dry, closely spaced paper flicks as the deck fans open.
      for (const [t,pan] of [[0,-.28],[.039,-.12],[.068,.08],[.09,.25]]) {
        tone('noise',4350,1050,.061,.293,t,pan,.002);
        tone('triangle',770,322,.048,.128,t,pan,.003);
      }
      break;
    case 'trumpMark':
      tone('noise',5220,1970,.085,.244,0,0,.003);
      tone('triangle',740,328,.109,.176,0,0,.005);
      tone('sine',1230,2320,.244,.135,.016,.19,.051);
      tone('sine',1254,2350,.231,.111,.018,-.19,.05);
      break;
    case 'trumpDrop':
      // A narrow, descending whistle ends just before the card lands.
      tone('sine',2580,355,.214,.183,0,0,.042);
      tone('noise',6810,690,.205,.348,.008,0,.078);
      tone('triangle',860,101,.166,.133,.051,0,.058);
      break;
    case 'trumpHit':
      // A flat strike followed by the quick flutter of an embedded card.
      tone('noise',4210,415,.115,.362,0,0,.003);
      tone('triangle',338,72,.22,.243,0,0,.005);
      tone('sine',1290,967,.205,.094,.009,0,.003);
      for (const [t,vol] of [[.043,.147],[.08,.124],[.131,.092],[.207,.061]])
        tone('triangle',551,213,.071,vol,t,0,.003);
      break;
    case 'slideWind':
      // Engage the clutch, then spin the motor up before the low dash.
      tone('noise',4750,670,.063,.27,0,0,.003);
      tone('triangle',86,721,.186,.221,.005,0,.056);
      tone('sine',316,2200,.145,.086,.043,.18,.076);
      break;
    case 'slideRush':
      tone('triangle',513,93,.304,.206,0,0,.016);
      tone('noise',3940,268,.338,.364,0,-.28,.035);
      tone('noise',1740,5340,.186,.212,.061,.29,.067);
      for (const t of [.103,.157,.194]) tone('noise',5310,1560,.06,.197,t,0,.003);
      break;
    case 'slideSlip':
      // A thin passing whistle, distinct from both a hit and a parry.
      tone('noise',4410,1390,.176,.248,0,.52,.029);
      tone('sine',2800,770,.129,.136,.006,-.41,.035);
      tone('sine',2280,590,.115,.107,.042,.41,.027);
      break;
    case 'slideHit':
      // The bright cutting edge trails the normal impact.
      tone('triangle',2050,138,.183,.19,0,0,.004);
      tone('noise',6810,1700,.162,.345,.012,.21,.006);
      tone('sine',3620,2250,.208,.087,.024,-.28,.003);
      tone('sine',1620,410,.227,.148,.035,0,.009);
      break;
    case 'mineWind':
      // Rising charge with a pair of relay clicks.
      tone('noise',2550,880,.086,.205,0,0,.004);
      tone('noise',2880,980,.066,.19,.054,0,.003);
      tone('triangle',126,375,.293,.168,.006,0,.103);
      tone('sine',810,2730,.218,.091,.078,0,.122);
      break;
    case 'mineDrop':
      tone('sine',232,68,.204,.242,0,0,.004);
      tone('noise',1960,275,.131,.292,.004,0,.003);
      for (const [t,pan] of [[.044,-.22],[.083,.22]]) {
        tone('triangle',963,516,.088,.141,t,pan,.003);
        tone('noise',3530,1210,.079,.221,t,pan,.004);
      }
      break;
    case 'mineArmed':
      // A short, high double pulse also cuts through an immediate discharge.
      for (const t of [0,.067]) {
        tone('sine',1710,1560,.056,.194,t,0,.005);
        tone('sine',3420,3120,.051,.068,t,0,.004);
      }
      break;
    case 'mineBurst':
      tone('triangle',157,31,.398,.266,0,0,.009);
      tone('noise',2140,183,.318,.32,0,0,.013);
      for (const [t,pan] of [[.013,-.36],[.058,.39],[.089,-.18],[.163,.27]]) {
        tone('noise',7100,760,.122,.297,t,pan,.002);
        tone('triangle',2790,132,.053,.116,t,pan,.002);
      }
      break;
    case 'harpoonWind':
      // The catch clicks shut, then a short creak as the line tightens.
      tone('noise',5600,920,.069,.28,0,0,.003);
      tone('sine',1650,1370,.11,.108,0,0,.003);
      tone('noise',370,2170,.235,.32,.027,-.13,.091);
      tone('triangle',182,547,.224,.112,.041,0,.078);
      break;
    case 'harpoonThrow':
      // Rope running out through the fairlead, slowing as it unspools.
      tone('noise',6500,660,.265,.38,0,.19,.006);
      tone('triangle',1040,198,.135,.166,0,0,.006);
      for (const t of [.041,.08,.14]) tone('noise',2620,930,.05,.2,t,.2,.003);
      break;
    case 'harpoonHook':
      // Let the normal impact speak first, then ring against the barb.
      tone('noise',5490,1950,.112,.29,.024,0,.003);
      tone('sine',2080,1960,.258,.139,.026,0,.004);
      tone('sine',3360,3130,.146,.072,.028,0,.003);
      tone('triangle',688,304,.16,.105,.04);
      break;
    case 'harpoonReel':
      tone('noise',420,3250,.188,.3,0,-.23,.075);
      for (const t of [0,.057,.095,.119]) tone('triangle',642,144,.065,.109,t,0,.003);
      tone('noise',2960,280,.136,.292,.142,0,.004);
      tone('sine',190,66,.157,.19,.143,0,.005);
      break;
    case 'axeWind':
      // End the low sweep before the warning and parry cue.
      tone('triangle',145,64,.294,.192,0,0,.044);
      tone('noise',256,1680,.361,.343,0,-.15,.17);
      tone('noise',2580,4170,.161,.16,.073,.17,.027);
      break;
    case 'axeArmor':
      // An abrupt metallic knock and brittle fragments signal spent armour.
      tone('triangle',427,205,.183,.147,.012,0,.003);
      tone('sine',712,651,.221,.146,.018,0,.003);
      tone('sine',1824,1687,.128,.106,.019,0,.003);
      tone('noise',5900,2900,.119,.31,.042,.31,.004);
      tone('noise',3660,1420,.118,.192,.081,-.28,.005);
      break;
    case 'axeSlam':
      tone('triangle',141,36,.401,.231,0,0,.006);
      tone('noise',2780,185,.378,.345,0,0,.006);
      tone('sine',526,287,.22,.115,.023);
      for (const [delay,pan] of [[.071,-.48],[.114,.52],[.187,-.28]]) {
        tone('noise',5240,1120,.165,.239,delay,pan,.008);
        tone('triangle',1430,411,.139,.076,delay,pan,.01);
      }
      break;
    case 'tempoWind':
      tone('noise',290,2900,.25,.33,0,-.2,.085);
      tone('triangle',159,543,.28,.115);
      break;
    case 'tempoCue':
      tone('sine',1240,1410,.15,.16);
      tone('sine',2320,2690,.093,.09,.014);
      break;
    case 'tempoCut':
    case 'tempoFinish':
      tone('noise',4800,710,.24,.31,0,.14);
      tone('triangle',1084,130,.16,.12);
      if (name==='tempoFinish') {
        tone('noise',1670,182,.34,.33,.036,-.14);
        tone('triangle',136,42,.32,.17);
      }
      break;
    case 'sandWind':
      tone('noise',4500,980,.33,.29,0,0,.09);
      tone('sine',348,772,.28,.102);
      break;
    case 'sandCast':
      tone('noise',2210,140,.24,.27);
      tone('triangle',720,98,.21,.127);
      break;
    case 'sandMark':
      tone('sine',1581,1430,.42,.098);
      tone('sine',2240,2236,.18,.061,.06);
      break;
    case 'sandCleanse':
      tone('noise',440,3600,.16,.34);
      tone('sine',1140,2650,.2,.1);
      break;
    case 'sandBurst':
      tone('noise',3780,210,.39,.39);
      tone('triangle',167,29,.31,.22);
      tone('sine',1388,820,.24,.09,.05);
      break;
    case 'hammerWind':
      tone('noise',240,1100,.31,.27,0,0,.06);
      tone('triangle',78,143,.29,.16);
      break;
    case 'hammerHeat':
      tone('noise',990,4280,.3,.31,0,0,.05);
      tone('sine',580,750,.23,.11);
      tone('sine',1709,1931,.16,.065,.02);
      break;
    case 'hammerSlam':
    case 'hammerBurst':
      tone('triangle',156,39,.26,.26);
      tone('noise',1310,120,.27,.29,0,0,.005);
      tone('sine',842,782,.2,.08,.017);
      if (name==='hammerBurst') {
        tone('noise',1850,220,.41,.26,.068,0,.09);
        tone('sine',80,41,.4,.13,.075);
      }
      break;
    case 'thornDraw':
      tone('noise',390,1930,.23,.21,0,-.14,.072);
      tone('triangle',238,742,.245,.105,0,0,.115);
      break;
    case 'thornLoose':
      tone('triangle',1260,321,.12,.14);
      tone('noise',7100,580,.22,.33,0,.12);
      break;
    case 'thornBind':
      for (let i=0;i<4;i++) {
        tone('noise',1030+i*520,350,.122,.225,.051*i,i%2?.3:-.3);
        tone('sine',370+i*159,160,.081,.085,.051*i);
      }
      break;
    case 'dodge':
      tone('noise',630,3600,.18,.27,0,0,.044);
      tone('sine',790,1310,.14,.15);
      tone('triangle',1560,1780,.19,.085,.075);
      break;
    case 'diveLift':
      tone('noise',340,3410,.37,.38,0,0,.075);
      tone('triangle',104,652,.295,.18);
      break;
    case 'diveTurn':
      tone('sine',1460,812,.22,.14,0,0,.009);
      tone('noise',7300,690,.29,.39,.01,0,.095);
      break;
    case 'diveLand':
      tone('triangle',196,46,.37,.27);
      tone('noise',2030,190,.36,.35);
      tone('sine',848,390,.12,.12,.028);
      break;
    case 'phantomStep':
      tone('noise',1800,552,.21,.32,0,-.38);
      tone('sine',426,268,.24,.135);
      break;
    case 'phantomSplit':
      for(const sign of [-1,1]) {
        tone('sine',660+sign*10,1150+sign*91,.36,.118,0,sign*.58,.053);
        tone('triangle',1170,1280,.16,.09,.085,sign*.35);
      }
      break;
    case 'phantomStrike':
      tone('noise',6270,430,.27,.38,0,0,.016);
      tone('triangle',860,87,.19,.19);
      tone('sine',1770,880,.27,.09,.05,-.43);
      tone('sine',1770,730,.22,.06,.13,.47);
      break;
    case 'fanWind':
      // The latch clicks twice before the paper ribs unfold.
      tone('noise',820,4500,.27,.28,0,0,.105);
      tone('triangle',1080,570,.073,.14);
      tone('triangle',1460,790,.06,.09,.044);
      break;
    case 'fanOpen':
      tone('noise',6100,880,.155,.38,0,-.44,.014);
      tone('sine',1450,532,.129,.13);
      break;
    case 'fanFinish':
      tone('noise',1300,6280,.27,.39,0,.55,.036);
      tone('triangle',370,92,.29,.23);
      tone('sine',1850,1700,.31,.068,.05);
      break;
    case 'ridgeWind':
      tone('triangle',58,196,.44,.23,0,0,.23);
      tone('noise',280,1340,.4,.23,0,0,.14);
      tone('noise',2000,370,.17,.2,.21);
      break;
    case 'ridgeLaunch':
      tone('sine',131,43,.5,.33);
      tone('noise',2450,160,.45,.36);
      for(let i=0;i<4;i++) tone('triangle',296+i*63,75,.137,.115,.085*i,i%2?.48:-.48);
      break;
    case 'ridgeBreak':
      tone('noise',4150,390,.36,.29);
      tone('sine',98,63,.21,.175);
      tone('triangle',1090,389,.13,.125,.045,-.56);
      tone('triangle',698,313,.135,.095,.091,.48);
      break;
    case 'geyserWind':
      // Bubbling under the mark. Only a completed cast produces the splash.
      tone('noise',215,2150,.54,.32,0,0,.26);
      tone('sine',132,313,.46,.15,0,0,.17);
      tone('sine',465,990,.092,.09,.12,-.36);
      tone('sine',780,1520,.075,.1,.32,.36);
      break;
    case 'geyserBurst':
      tone('noise',600,5500,.33,.46,0,0,.035);
      tone('sine',94,280,.2,.23);
      tone('noise',4700,680,.43,.35,.07,-.48,.064);
      tone('noise',3750,960,.36,.31,.14,.48,.05);
      break;
    case 'aegisWind':
      tone('triangle',195,273,.37,.22,0,0,.075);
      tone('sine',1120,950,.24,.09);
      tone('noise',3200,590,.18,.16);
      break;
    case 'aegisCatch':
      // A short metallic attack leaves room for the counter even on a late catch.
      tone('noise',5900,1270,.088,.32,0,0,.004);
      tone('sine',826,780,.19,.22,0,0,.004);
      tone('sine',1437,1360,.145,.15,0,0,.005);
      break;
    case 'aegisWave':
      tone('triangle',320,118,.26,.2);
      tone('noise',1870,470,.23,.26);
      break;
    case 'sunburst':
      tone('triangle',350,76,.39,.25);
      tone('noise',2850,440,.37,.34);
      tone('sine',780,364,.27,.13,.025,-.66);
      tone('sine',780,1530,.31,.13,.025,.66);
      break;
    case 'thunderWind':
      tone('noise',180,1750,.44,.31,0,0,.22);
      tone('triangle',67,151,.39,.23,0,0,.16);
      break;
    case 'thunderStrike':
      tone('noise',4100,165,.34,.51);
      tone('sine',112,33,.53,.48);
      tone('noise',1200,98,.4,.31,.09);
      break;
    case 'windCast':
      tone('noise',530,3500,.33,.29,0,0,.18);
      break;
    case 'windThrow':
      tone('noise',3900,1200,.33,.38);
      tone('sine',1470,672,.22,.11);
      break;
    case 'windReturn':
      tone('noise',1350,4560,.23,.36);
      tone('sine',606,1370,.18,.16);
      break;
    case 'moor':
      tone('noise',2400,160,.3,.32);
      tone('triangle',430,120,.17,.18);
      break;
    case 'unmoor':
      tone('noise',5100,780,.2,.36);
      break;
    case 'beacon':
    case 'beaconLast': {
      const final=name==='beaconLast';
      tone('triangle',final?530:380,final?415:369,final?.28:.13,.37);
      tone('sine',final?1060:760,final?830:738,.13,.13);
      break;
    }
    case 'guardCue':
      tone('triangle',2700,1800,.072,.19);
      tone('noise',4600,1100,.056,.21);
      break;
    case 'warning':
      if (mixer?.fx.gain.value) {
        const gain=mixer.duck.gain, now=audio.currentTime;
        gain.cancelScheduledValues(now);
        gain.setTargetAtTime(.48,now,.008);
        gain.setTargetAtTime(1,now+.12,.045);
      }
      tone('sine',905,1520,.18,.34);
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
      tone('noise',8000,380,.24,.62);
      tone('sine',220,39,.36,.49);
      tone('square',148,56,.22,.08);
      if (name==='crash') tone('noise',1600,120,.65,.38);
      break;
    case 'block':
      tone('noise',1200,280,.13,.42);
      tone('sine',270,105,.18,.43);
      break;
    case 'parry':
      tone('noise',6300,3100,.11,.3);
      for (const f of [1170,1810,2730]) tone('sine',f,f*.99,.84,.17);
      break;
    case 'clash':
      tone('noise',4600,1100,.21,.45);
      tone('triangle',1320,470,.42,.28,0,-.95);
      tone('triangle',1320,2850,.48,.28,.025,.95);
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
      tone('noise',3100,100,.92,.53);
      tone('triangle',640,41,.73,.32);
      break;
    case 'round':
    case 'fight':
    case 'finish': {
      // Match.reset calls this.sound before launch assigns the new global match.
      if (name==='round' && this?.arena!=null) arenaIntro(arenas[this.arena]?.id);
      // Leave the first transient to the killing blow.
      const delay=name==='finish' ? .075:0;
      tone('sine',141,36,.89,.55,delay);
      tone('noise',1500,88,.85,.36,delay);
      (name==='finish' ? [220,330,440,554]:[147,220]).forEach((f,i)=>tone('triangle',f,f,1,.26,delay+i*.105));
      break;
    }
  }
}
