'use strict';

const canvas=document.querySelector('#battle');
const ctx=canvas.getContext('2d',{alpha:false});
const fullWidth=canvas.width;
const phoneBattle=matchMedia('(pointer:coarse),(max-width:950px)');
// A narrow field and a wide field can have very different GPU costs. Keep
// their quality choices separate across rotations, only for the current match.
const fieldTier={wide:0,portrait:0};
let fieldLayout='wide',slowFrames=0,lateBudget=0;
function fitBattleCanvas() {
  const portrait=portraitFight.matches;
  const layout=portrait ? 'portrait':'wide';
  if (fieldLayout!==layout) {
    fieldLayout=layout;
    slowFrames=lateBudget=0;
  }
  const tier=save.lightGraphics===true ? 2:fieldTier[layout];
  game.classList.toggle('reduced',tier===2);
  const limit=tier===2 ? 960:tier===1 && (phoneBattle.matches || portrait) ? 1120:fullWidth;
  let width=limit,height=width*9/16;
  if (phoneBattle.matches || portrait) {
    const rect=canvas.getBoundingClientRect();
    const ratio=portrait ? Math.max(9/16,rect.height/rect.width):9/16;
    // Retain the same pixel budget even when the stage is almost square.
    const maxWidth=Math.floor(limit*Math.sqrt((9/16)/ratio)/16)*16;
    const pixels=Math.min(rect.width,rect.height/ratio)*devicePixelRatio;
    // A 390 CSS px phone at 2× already fits most wide-screen budgets.
    // Scale its own baseline (784 → 672 → 560), never a previous tier.
    const baseline=Math.max(portrait ? 720:768,pixels);
    const scale=!portrait || !tier ? 1:tier===1 ? .85:.7;
    width=Math.min(maxWidth,Math.ceil(baseline*scale/16)*16);
    height=Math.round(width*ratio);
  }
  if (canvas.width!==width || canvas.height!==height) {
    canvas.width=width;
    canvas.height=height;
  }
  if (dialog==='settings') showFieldSize();
}
function adjustResolution(elapsed) {
  if (!elapsed) {
    fieldTier.portrait=fieldTier.wide=slowFrames=lateBudget=0;
    fitBattleCanvas();
    return true;
  }
  if (save.lightGraphics===true || fieldTier[fieldLayout]===2) return false;
  slowFrames=elapsed>.05 ? slowFrames+1:0;
  // On phones three consecutive frames below 20 Hz would otherwise rebuild
  // the canvas twice in quick succession. Skip the intermediate buffer.
  if (slowFrames===5 || (slowFrames===3 && phoneBattle.matches && !save.eco && !fieldTier[fieldLayout])) {
    fieldTier[fieldLayout]=2;
    lateBudget=0;
    fitBattleCanvas();
    return true;
  }
  // Isolated hitches decay. A full 30 Hz interval in eco mode is intentional.
  const portrait=fieldLayout==='portrait';
  if ((!portrait && (canvas.width<=960 || !phoneBattle.matches)) || save.eco) {
    lateBudget=0;
    return false;
  }
  // Reset each tier's debt so a resize cannot trigger both at once.
  const lastTier=portrait ? fieldTier.portrait===1:canvas.width<=1120;
  lateBudget=Math.max(0,lateBudget+(elapsed>=.025 ? (lastTier ? 4:6):-1));
  if (lateBudget>=(lastTier ? 36:18)) {
    lateBudget=0;
    fieldTier[fieldLayout]=lastTier ? 2:1;
    fitBattleCanvas();
    return true;
  }
  return false;
}
const art={};
const fightPortrait=hero=>art[hero.portrait] || art['thumbs/'+hero.portrait];
// Image.decode() alone can leave a second, synchronous WebP decode for the
// first drawImage(). Prepare full-size character and arena pixels ahead of it.
class BattleImage {
  constructor(url) {
    this.url=url;
    this.controller=new AbortController();
  }
  get width() { return this.image?.width || 0; }
  get height() { return this.image?.height || 0; }
  decode() { return this.pending??=this.prepare(); }
  async prepare() {
    const {signal}=this.controller;
    const response=await fetch(this.url,{signal});
    if (!response.ok) throw Error('Missing battle image '+this.url);
    const blob=await response.blob();
    if (signal.aborted) return;
    let image;
    try {
      image=await createImageBitmap(blob);
    } catch {
      // Some browsers display WebP but cannot decode a WebP blob this way.
      if (signal.aborted) return;
      image=new Image();
      image.src=URL.createObjectURL(blob);
      try { await image.decode(); }
      finally { URL.revokeObjectURL(image.src); }
    }
    if (signal.aborted) image.close?.();
    else this.image=image;
  }
  // Blurred letterbox margins use the same pixels as the live scene. A
  // second CSS image would force a second WebP decode on some browsers.
  margins() {
    if (!this.layer) {
      const layer=document.createElement('canvas');
      // Downsample once. Stretching this small colour field gives the side
      // bars a soft edge without filtering the whole viewport during combat.
      layer.width=Math.ceil(this.width/24);
      layer.height=Math.ceil(this.height/24);
      layer.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
      const g=layer.getContext('2d');
      if (g) {
        g.imageSmoothingQuality='high';
        g.drawImage(this.image,0,0,layer.width,layer.height);
      }
      this.layer=layer;
    }
    return this.layer;
  }
  close() {
    this.controller.abort();
    this.image?.close?.();
    this.image=null;
    if (this.layer) this.layer.width=0;
    this.layer=null;
  }
}
function loadArt(name) {
  if (!art[name]) {
    const url='assets/'+name+'.webp';
    const background=arenas.some(stage=>stage.art===name);
    if (location.protocol!=='file:' && typeof createImageBitmap==='function' &&
        (background || heroes.some(h=>h.sheet===name))) {
      art[name]=new BattleImage(url);
    } else {
      const image=new Image();
      image.src=url;
      art[name]=image;
    }
  }
  return art[name];
}
const ready=image=>image instanceof BattleImage ? image.width>0 : image.complete && image.naturalWidth>0;
const battleImage=name=>art[name].image || art[name];
const sheetImage=hero=>battleImage(hero.sheet);
const TAU=2*Math.PI;
const floorY=617;
const hands={
  finn:[[121,65],[125,73],[117,72],[115,50],[33,83],[138,71],[133,117],[99,11],[96,17],[104,138],[125,94],[137,110],[30,109],[87,142],[117,136],[111,21],[47,103],[115,73],[133,75],[115,97]],
  mira:[[105,56],[105,80],[112,92],[89,51],[107,76],[132,63],[34,143],[95,18],[84,21],[107,144],[129,84],[74,97],[100,52],[76,142],[81,134],[90,14],[130,68],[82,55],[119,59],[122,43]],
  ruby:[[113,66],[120,91],[114,82],[100,54],[40,60],[136,68],[41,141],[108,18],[88,19],[82,139],[134,93],[88,71],[116,66],[68,139],[79,139],[45,12],[127,76],[61,105],[121,32],[26,20]],
  onyx:[[117,77],[115,79],[125,50],[117,84],[43,54],[132,71],[43,139],[106,20],[59,26],[90,135],[132,106],[101,85],[127,71],[71,140],[120,110],[101,24],[117,87],[76,101],[66,123],[70,140]],
  ameta:[[107,50],[103,55],[115,46],[109,67],[114,71],[133,47],[45,143],[104,16],[78,16],[100,144],[137,79],[89,78],[115,69],[88,143],[85,142],[99,21],[118,69],[121,66],[138,55],[118,36]],
  rosa:[[103,71],[109,82],[108,50],[92,42],[34,39],[132,58],[115,140],[94,18],[84,22],[96,143],[132,76],[80,87],[111,62],[79,144],[107,143],[88,15],[28,34],[57,18],[137,49],[131,123]],
  bao:[[119,80],[113,78],[118,36],[104,42],[34,42],[132,54],[126,135],[115,26],[91,29],[121,107],[135,66],[15,69],[117,61],[41,140],[120,142],[106,22],[124,49],[121,141],[121,22],[134,80]],
  nina:[[102,49],[107,67],[110,58],[98,34],[58,56],[136,52],[88,141],[117,18],[74,14],[99,110],[138,78],[110,93],[124,67],[81,146],[84,105],[102,27],[117,138],[103,94],[130,130],[122,41]],
  otto:[[118,60],[116,84],[117,65],[117,53],[44,47],[135,55],[115,136],[121,19],[91,18],[105,123],[136,88],[114,85],[122,67],[72,138],[100,107],[119,22],[111,129],[117,73],[125,69],[119,90]],
  eliza:[[113,72],[108,76],[109,72],[99,36],[41,49],[136,58],[127,142],[120,23],[67,16],[109,140],[59,77],[36,94],[100,52],[78,143],[96,99],[123,31],[46,63],[106,33],[137,70],[99,42]],
  grim:[[123,94],[114,80],[116,79],[109,40],[24,45],[138,64],[131,139],[131,18],[72,11],[90,138],[135,79],[121,86],[108,63],[70,141],[91,109],[111,47],[85,138],[102,71],[79,16],[135,76]],
  zoe:[[107,60],[108,65],[102,85],[105,52],[54,89],[139,60],[117,140],[122,22],[73,12],[77,142],[140,89],[114,83],[115,56],[26,142],[62,107],[103,21],[30,59],[125,115],[140,128],[125,68]],
  roc:[[113,43],[113,45],[104,82],[107,36],[52,73],[137,41],[129,134],[123,16],[85,13],[69,139],[134,77],[107,79],[104,58],[73,139],[89,98],[118,64],[111,95],[60,100],[102,10],[91,27]],
  nefra:[[107,86],[108,86],[116,87],[118,58],[72,73],[127,67],[126,127],[111,33],[75,18],[88,143],[121,88],[96,91],[113,82],[91,143],[128,64],[133,71],[114,142],[63,94],[131,77],[123,35]],
  sebek:[[112,80],[108,78],[106,78],[115,56],[73,69],[133,57],[129,125],[116,25],[71,14],[86,141],[123,79],[95,75],[117,74],[89,139],[128,55],[140,61],[124,141],[113,96],[132,73],[126,136]],
  rhea:[[111,91],[110,66],[128,66],[93,44],[44,59],[131,57],[128,127],[107,22],[90,22],[108,143],[114,78],[89,71],[60,85],[110,144],[141,69],[130,60],[100,28],[26,59],[132,17],[139,83]],
  minos:[[111,99],[117,74],[134,71],[107,50],[33,51],[131,55],[129,137],[92,15],[95,16],[114,142],[126,75],[95,62],[116,61],[82,144],[142,81],[133,58],[105,26],[129,112],[88,16],[131,140]],
  jess:[[110,86],[109,87],[111,85],[116,61],[114,82],[130,70],[128,132],[116,32],[73,19],[91,144],[123,90],[105,89],[117,81],[97,144],[131,66],[134,71],[55,99],[113,44],[143,55],[119,37]],
  hank:[[112,90],[115,86],[121,85],[116,58],[111,73],[126,62],[125,134],[109,25],[69,26],[74,142],[124,86],[103,84],[110,69],[76,141],[125,49],[137,61],[124,138],[41,83],[121,121],[128,31]],
  lin:[[112,83],[111,82],[119,83],[115,58],[80,61],[128,67],[127,130],[113,27],[78,20],[90,141],[126,87],[106,87],[57,101],[95,141],[127,64],[19,69],[106,64],[107,18],[100,142],[126,53]],
  shen:[[108,85],[110,84],[117,83],[109,57],[75,48],[129,55],[125,132],[102,16],[63,15],[79,141],[130,83],[96,80],[51,97],[78,140],[128,60],[15,65],[122,79],[84,40],[125,85],[134,52]],
  vega:[[108,82],[108,84],[116,85],[114,57],[77,61],[131,67],[130,128],[113,28],[78,20],[89,142],[125,89],[107,88],[56,101],[97,141],[51,107],[21,72],[109,60],[121,62],[132,49],[111,17]],
  atlas:[[107,83],[108,82],[117,85],[108,57],[71,52],[127,64],[128,132],[101,24],[70,24],[81,143],[126,86],[97,85],[48,98],[80,142],[34,102],[18,65],[130,67],[132,68],[73,12],[131,135]],
  mari:[[109,84],[106,87],[118,86],[111,61],[80,61],[128,70],[128,128],[109,28],[74,24],[89,143],[126,90],[104,88],[58,97],[98,142],[49,105],[20,72],[111,60],[128,61],[134,54],[108,15]],
  kai:[[102,83],[107,83],[116,82],[105,56],[80,55],[130,65],[129,129],[103,25],[69,21],[81,143],[126,86],[93,89],[54,103],[92,141],[39,105],[19,65],[46,86],[140,78],[72,13],[132,142]],
  yara:[[107,85],[105,86],[119,85],[108,56],[78,61],[128,66],[129,125],[109,31],[78,25],[94,143],[125,87],[103,89],[63,106],[97,142],[47,104],[24,67],[102,50],[114,25],[97,17],[99,94]],
  tar:[[113,83],[109,81],[114,79],[112,55],[75,55],[131,60],[131,123],[110,22],[76,20],[92,139],[127,84],[105,83],[58,97],[86,136],[50,94],[22,64],[127,91],[76,42],[106,12],[138,76]],
  kess:[[110,86],[105,87],[120,88],[111,58],[79,62],[128,67],[130,125],[112,31],[76,21],[90,144],[126,89],[107,89],[56,102],[94,143],[44,103],[22,73],[109,73],[111,86],[104,57],[100,81]],
  brig:[[104,82],[107,83],[123,83],[109,52],[72,57],[128,61],[128,127],[102,17],[68,15],[78,139],[131,84],[103,79],[52,100],[86,139],[30,98],[16,66],[53,13],[105,71],[125,133],[114,72]],
  aya:[[110,83],[109,83],[122,84],[110,55],[77,55],[131,64],[130,125],[112,23],[77,19],[91,144],[129,86],[103,87],[66,103],[100,143],[47,105],[23,67],[82,88],[65,97],[142,74],[111,51]],
  goro:[[104,82],[105,82],[117,82],[105,51],[111,68],[135,61],[129,116],[105,20],[70,11],[78,130],[65,80],[17,104],[38,103],[86,135],[23,102],[16,73],[134,46],[96,11],[134,138],[97,55]],
  ruta:[[103,82],[105,83],[117,84],[106,56],[72,54],[125,63],[130,124],[105,24],[71,19],[82,143],[128,89],[96,86],[55,102],[92,142],[42,104],[24,68],[40,94],[46,127],[124,126],[123,59]],
  bron:[[41,83],[44,84],[34,74],[104,71],[61,55],[136,59],[128,114],[117,18],[69,16],[77,131],[60,79],[18,103],[36,101],[84,134],[22,100],[13,70],[112,19],[49,77],[130,60],[47,83]],
  lyra:[[104,84],[110,84],[119,83],[113,54],[77,57],[128,67],[129,126],[107,25],[73,21],[86,143],[130,87],[95,90],[58,103],[93,145],[41,103],[22,65],[30,90],[55,13],[101,112],[96,49]],
  felix:[[101,81],[100,82],[118,81],[110,53],[72,59],[128,61],[132,122],[108,20],[73,16],[90,141],[129,87],[97,88],[53,104],[93,144],[120,59],[24,67],[42,68],[117,19],[109,20],[121,107]],
  kira:[[107,82],[106,84],[118,81],[104,56],[75,57],[129,65],[130,124],[106,28],[76,25],[88,145],[131,89],[99,89],[59,104],[93,145],[44,105],[24,68],[51,91],[82,120],[140,123],[132,34]],
  volt:[[114,79],[110,81],[129,80],[108,52],[73,50],[136,63],[132,126],[106,24],[79,22],[88,142],[132,84],[107,84],[59,93],[97,140],[55,96],[35,64],[84,58],[26,50],[138,74],[77,57]],
  siv:[[109,79],[107,81],[122,79],[112,52],[82,50],[138,62],[136,123],[111,23],[80,21],[96,144],[132,85],[106,84],[119,69],[97,144],[49,103],[34,61]],
  ulf:[[113,79],[111,79],[131,79],[109,49],[82,43],[134,61],[134,125],[109,16],[78,10],[102,141],[132,89],[104,82],[113,70],[112,141],[133,56],[133,61]],
  zar:[[114,78],[111,77],[129,78],[109,49],[79,47],[136,60],[135,124],[111,21],[80,15],[108,139],[133,83],[105,83],[116,68],[123,140],[133,53],[131,57]],
  veya:[[105,72],[109,76],[124,72],[112,49],[80,42],[132,57],[132,119],[107,23],[84,19],[96,143],[131,83],[105,80],[115,65],[95,140],[124,55],[126,57]],
  magn:[[105,78],[105,80],[126,72],[109,54],[64,47],[133,61],[131,138],[108,21],[74,18],[80,140],[132,87],[101,78],[105,71],[80,138],[125,55],[131,60]],
  iva:[[100,72],[105,73],[125,73],[113,50],[117,69],[130,57],[129,120],[108,24],[79,19],[95,141],[129,85],[104,82],[109,64],[93,140],[122,51],[120,56]],
  astra:[[100,76],[105,79],[121,77],[109,52],[74,49],[129,61],[133,120],[104,26],[79,23],[90,141],[130,86],[96,82],[64,98],[91,140],[121,55],[28,59]],
  echo:[[109,77],[109,78],[124,78],[112,52],[73,51],[131,63],[131,122],[105,27],[82,24],[94,142],[131,82],[102,84],[59,99],[99,139],[123,54],[29,62]],

  rin:[[108,78],[109,82],[125,80],[112,59],[75,53],[125,66],[130,125],[111,30],[81,28],[96,142],[130,90],[103,86],[66,101],[92,141],[120,59],[44,66]],
  golem:[[104,74],[107,74],[130,70],[114,47],[65,42],[134,59],[134,137],[112,18],[70,14],[82,140],[137,81],[102,78],[54,93],[85,139],[121,51],[23,63]],
  neri:[[106,75],[112,76],[128,73],[114,52],[76,44],[130,59],[132,118],[109,24],[83,23],[96,141],[133,83],[104,81],[62,97],[94,141],[130,52],[36,56]],
  bast:[[108,73],[110,76],[126,72],[111,47],[73,41],[133,57],[132,119],[105,19],[82,15],[94,141],[133,80],[101,78],[56,95],[93,140],[126,48],[32,54]],
  raik:[[109,72],[104,70],[123,69],[108,42],[63,28],[136,47],[136,116],[106,13],[86,18],[87,139],[138,68],[99,71],[41,88],[96,140],[126,41],[18,48]],
  lumi:[[106,71],[111,75],[128,72],[116,49],[76,43],[132,57],[133,116],[112,21],[86,23],[97,143],[134,82],[102,80],[59,96],[97,141],[130,48],[38,54]],
  reina:[[104,70],[108,75],[112,75],[108,48],[55,45],[132,59],[135,119],[108,20],[86,32],[89,133],[127,90],[100,80],[48,104],[83,140],[44,84],[35,58]],
  tai:[[102,68],[106,74],[111,77],[110,49],[54,39],[134,57],[137,119],[115,23],[86,33],[87,135],[130,91],[96,78],[38,92],[84,138],[40,86],[34,58]],
  vespa:[[103,67],[108,72],[112,70],[110,45],[55,36],[133,52],[136,114],[113,22],[88,25],[87,134],[128,82],[100,80],[53,93],[83,136],[46,80],[33,46]],
  ion:[[108,65],[110,70],[122,71],[118,45],[59,40],[137,54],[134,116],[119,20],[91,28],[93,136],[131,87],[106,80],[52,90],[86,136],[49,86],[37,58]],
  orren:[[106,65],[113,68],[119,68],[117,47],[54,40],[133,52],[140,115],[117,19],[88,23],[94,136],[134,83],[101,78],[50,94],[85,136],[48,86],[37,57]],
  saira:[[103,76],[105,80],[111,75],[108,54],[76,47],[132,57],[129,118],[105,26],[76,24],[87,142],[126,80],[100,80],[54,96],[84,140],[44,91],[27,52]],
  nox:[[107,65],[108,71],[116,72],[114,44],[55,40],[136,56],[137,116],[115,20],[88,22],[92,135],[131,84],[97,78],[53,91],[88,136],[48,86],[36,50]]
};
function pose(p,t) {
  const n=p.time;
  switch (p.action) {
    case 'walk': return [Math.sin(n*18)>0 ? 1:2,-.76+.12*Math.sin(n*18)];
    case 'jump': return [p.vy>0 ? 2:11,-.32];
    case 'dash': return [10,-.15];
    case 'block': return [3,-1.44];
    case 'hurt': return [12,-2.16];
    case 'down': return [13,.02];
    case 'win': return [15,-2.12];
    case 'finisher': return n<.17 ? [4,-2.6]:n<.34 ? [5,-2+(n-.17)*16]:[6,.18];
    case 'heavy': return n<.28 ? [8,-2.6]:n<.4 ? [7,-2.25+(n-.28)*21]:[6,.31];
    case 'light': return n<.066 ? [4,-2.3]:n<.19 ? [5,-1.55+(n-.066)*15]:[6,.28];
    case 'second': return n<.08 ? [6,.11]:n<.22 ? [5,.66-(n-.08)*14]:[7,-1.3];
    case 'third': return n<.1 ? [9,-.2]:n<.24 ? [5,.8-(n-.1)*15]:[7,-1.37];
    case 'air': return n<.08 ? [8,-1.8]:n<.24 ? [5,-1.16+(n-.08)*13]:[6,.47];
    case 'special':
      if (p.hero.ability==='lens') {
        if (!p.struck) return [n<.12?16:17,0];
        return [n<p.lens.wind+.115?18:19,0];
      }
      if (p.hero.ability==='pollen') {
        const t=n+1e-9;
        return [t<.125?16:t<pollenSpec.wind?17:t<.45?18:19,0];
      }
      if (p.hero.ability==='antler') {
        const t=n+1e-9;
        return [t<.19?16:t<antlerSpec.wind?17:p.grapple?18:19,0];
      }
      if (p.hero.ability==='prism') {
        const t=n+1e-9;
        return [t<.125?16:t<prismSpec.wind?17:t<prismSpec.open?18:19,0];
      }
      if (p.hero.ability==='shell') {
        const t=n+1e-9;
        return [t<.10?16:t<shellSpec.start?17:p.struck && t>=p.shell.wind+.125?19:18,0];
      }
      if (p.hero.ability==='pepper') {
        const t=n+1e-9;
        return [t<.15?16:t<pepperSpec.wind?17:t<.65?18:19,0];
      }
      if (p.hero.ability==='wok') {
        const t=n+1e-9;
        return [t<wokSpec.start?16:t<wokSpec.wind?17:t<.60?18:19,0];
      }
      if (p.hero.ability==='bunny') {
        const t=n+1e-9;
        return [t<.15?16:t<bunnySpec.wind?17:t<.52?18:19,0];
      }
      if (p.hero.ability==='spring') {
        const t=n+1e-9;
        return [t<.15?16:t<springSpec.wind?17:p.spring?18:19,0];
      }
      if (p.hero.ability==='flock') {
        const t=n+1e-9;
        return [t<.15?16:t<flockSpec.wind?17:t<.50?18:19,0];
      }
      if (p.hero.ability==='vaultFall') {
        const t=n+1e-9;
        return [t<.20?16:t<vaultSpec.wind?17:t<.68?18:19,0];
      }
      if (p.hero.ability==='graffiti') {
        const t=n+1e-9;
        return [t<.15?16:t<graffitiSpec.wind?17:t<.55?18:19,0];
      }
      if (p.hero.ability==='uppercut') {
        const t=n+1e-9;
        return [t<uppercutSpec.start?16:t<uppercutSpec.wind?17:t<.62?18:19,0];
      }
      if (p.hero.ability==='scarab') {
        const t=n+1e-9;
        return [t<.1?16:t<scarabSpec.wind?17:t<.5?18:19,0];
      }
      if (p.hero.ability==='jaws') {
        const t=n+1e-9;
        return [t<jawsSpec.start?16:t<.36?17:t<jawsSpec.wind?18:19,0];
      }
      if (p.hero.ability==='javelin') {
        const t=n+1e-9;
        return [t<javelinSpec.mark?16:t<javelinSpec.throw?17:t<javelinSpec.wind?18:19,0];
      }
      if (p.hero.ability==='stomp') {
        if (p.tempoQueued) return [n+1e-9<stompWave.wind?18:19,0];
        return [n+1e-9<stompSpec.wind?16:17,0];
      }
      if (p.hero.ability==='draw') {
        const wind=p.draw?.wind??drawSpec.wind;
        return [n<.1?16:n<.2?17:n<wind+.06?18:19,0];
      }
      if (p.hero.ability==='ram') {
        if (p.struck) return [19,0];
        return [n+1e-9<ramSpec.start?16:17+(Math.floor((n-ramSpec.start+1e-9)/.09)%2),0];
      }
      if (p.hero.ability==='wyrm') {
        if (n+1e-9<.15) return [16,-1.1-n*3];
        if (n+1e-9<wyrmSpec.wind) return [17,-1.8+(n-.15)*3.2];
        return [n+1e-9<.55?18:19,0];
      }
      if (p.hero.ability==='roar') {
        if (n+1e-9<roarSpec.guard) return [16,0];
        if (n+1e-9<roarSpec.close) return [17,0];
        return [n+1e-9<.72?18:19,0];
      }
      if (p.hero.ability==='rail') {
        if (n+1e-9<railSpec.aim) return [16,-.57+n*2.28];
        if (n+1e-9<railSpec.wind) return [17,.16];
        if (n<.71) return [18,.34-1.65*(n-.5)];
        return [19,-.9];
      }
      if (p.hero.ability==='grapple') {
        if (n<.39) return [16,0];
        if (n+1e-9<grappleSpec.wind || p.grapple && n<.63) return [17,0];
        if (p.grapple || n+1e-9>=grappleSpec.wind+grappleSpec.duration && p.grappleLanded)
          return [n<.84?18:19,0];
        return [n<.75?17:16,0];
      }
      if (p.hero.ability==='pearl') {
        if (n+1e-9<pearlSpec.wind) return [16,0];
        return n<.39?[17,0]:n<.56?[18,0]:[19,0];
      }
      if (p.hero.ability==='surge') {
        if (n+1e-9<surgeSpec.wind) return [16,-.34+n*.85];
        if (n<.49) return [17,-.07];
        if (n+1e-9<surgeSpec.second) return [18,-.95+(n-.49)*7];
        return n<.87?[19,.055]:[16,-.28];
      }
      if (p.hero.ability==='falcon') {
        if (n+.000001<falconSpec.wind) return [16,-1.1];
        return n<.345?[17,-.58]:n<.54?[18,-.28]:[19,.3];
      }
      if (p.hero.ability==='claw') {
        if (n+1e-9<clawSpec.guard) return [16,-.2];
        const strike=attackFor(p).wind;
        if (n+1e-9<strike) return p.clawBoost?[19,-.13]:[17,-.85];
        return n<strike+.24?[18,-1.4+(n-strike)*2.2]:[16,.08];
      }
      if (p.hero.ability==='cannon') {
        if (n<.1) return [16,-1.1+n*8];
        if (n+1e-9<cannonSpec.wind) return [17,-.06];
        return n<cannonSpec.wind+.15?[18,-.68+3*(n-cannonSpec.wind)]:[19,.22];
      }
      if (p.hero.ability==='anchor') {
        if (n+1e-9<anchorSpec.guard) return [16,-1.88+6*n];
        if (n+1e-9<anchorSpec.wind) return [17,p.reflected?-1.25:-.48];
        return n<anchorSpec.wind+.21?[18,-.28]:[19,-1.06];
      }
      if (p.hero.ability==='recall') {
        if (n+1e-9<recallSpec.start) return [16,-1.86];
        if (n+1e-9<recallSpec.wind) return [17,-2.94+.73*(n-recallSpec.start)];
        if (n<recallSpec.wind+.2) return [18,-.51+3.2*(n-recallSpec.wind)];
        if (p.recall) return [19,-.5-4*(n-recallSpec.wind-.2)];
        return [0,-.83];
      }
      if (p.hero.ability==='chime') {
        if (n<.14) return [16,.28];
        if (n+1e-9<chimeSpec.wind) return [17,-.33];
        return n<chimeSpec.wind+.16?[18,-1.59]:[19,-.38];
      }
      if (p.hero.ability==='gear' || p.hero.ability==='piston') {
        const spec=p.hero.ability==='gear'?gearSpec:pistonSpec;
        if (n<.145) return [16,0];
        if (n+1e-9<spec.wind) return [17,0];
        return n<spec.wind+.17?[18,0]:[19,0];
      }
      if (p.hero.ability==='wheel') {
        if (n+1e-9<wheelSpec.start) return [16,-2.83];
        if (p.wheel) return [p.wheel.progress<.2?17:p.wheel.progress<.74?18:19,0];
        return n<1.04?[6,-.58]:[1,-.85];
      }
      if (p.hero.ability==='trump') {
        if (n<.12) return [16,-2.4];
        if (n<.35) return [17,-1.2];
        if (n<trumpSpec.drop) return [18,-1.15];
        if (n<.98) return [19,.26];
        return [0,-.83];
      }
      if (p.hero.ability==='slide') {
        if (n<.10) return [4,-2.44];
        if (n+1e-9<slideSpec.start) return [16,-1.75];
        if (n<.39) return [17,-.32];
        if (n+1e-9<slideSpec.wind) return [18,-.12];
        if (n+1e-9<slideSpec.lowEnd) return [18,-.1-(n-slideSpec.wind)*5.4];
        if (n<.89) return [19,-.76-(n-slideSpec.lowEnd)*4];
        return [1,-1.5+(n-.89)*5];
      }
      if (p.hero.ability==='mine') {
        if (n<.09) return [16,-.54];
        if (n<.18) return [17,-2];
        if (n<.41) return [18,-.44];
        if (n<.62) return [19,-1.05];
        return [0,-.8];
      }
      if (p.hero.ability==='harpoon') {
        if (n<.16) return [4,-2.65];
        if (n<harpoonSpec.wind) return [7,-1.2+8*(n-.16)];
        if (p.harpoon?.hooked) return [p.harpoon.elapsed<.08?5:4,-.14];
        if (p.harpoon || n<.57) return [5,-.14];
        return [0,-.2-.5*(n-.57)/.28];
      }
      if (p.hero.ability==='icebreaker') {
        const dt=n-icebreakerSpec.wind;
        if (n<.17) return [4,-1.32-7*n];
        if (dt<-.16) return [8,-2.85+.18*Math.cos(n*19)];
        if (dt<0) return [7,-.1+dt*16];
        if (dt<.21) return [6,.13];
        return [5,.13-(dt-.21)*3.7];
      }
      if (p.hero.ability==='tempo') {
        if (n<.12) return [4,-2.4];
        if (n<.22) return [8,-2.68];
        if (n<.3) return [7,-2.3+24*(n-.22)];
        if (n<.38) return [5,-.32+7*(n-.3)];
        if (p.tempoQueued) {
          if (n<.77) return [4,-2.46];
          if (n<.918) return [8,-2.9+.13*Math.sin(n*34)];
          if (n<1) return [7,-2.45+25*(n-.918)];
          if (n<1.12) return [14,-.46+(n-1)*6];
          return n<1.23?[6,-.21]:[0,-.84];
        }
        return n<.85?[6,-.46]:[1,-.65];
      }
      if (p.hero.ability==='hourglass') {
        if (n<.15) return [3,-1.36];
        if (n<.31) return [7,-1.68];
        if (n<.4) return [5,-1.39+(n-.31)*13];
        return n<.62?[14,-.18]:[1,-1.03];
      }
      if (p.hero.ability==='forgeHammer') {
        const {wind}=attackFor(p),delta=n-wind;
        if(n<.12) return [4,-2.21-n*4];
        if(delta<-.11) return [8,-2.95+.1*Math.sin(n*20)];
        if(delta<-.042) return [7,-2.76+22*(delta+.11)];
        if(delta<0) return [5,-1.26+29*(delta+.042)];
        return delta<.28?[6,-.24]:[1,-.75];
      }
      if (p.hero.ability==='thorn') {
        if(n<.06) return [3,-.25];
        if(n<thornSpec.wind) return [5,.02];
        if(n<.47) return [14,-.19];
        return [1,-.48];
      }
      if(p.hero.ability==='dive'){
        if(n<.10) return [9,-.25];
        if(n<diveSpec.apex) return [2,-1.18];
        if(n<.45) return [8,-.93+(n-diveSpec.apex)*10];
        if(n<diveSpec.wind) return [10,.45];
        return n<.87?[6,.16]:[1,-.53];
      }
      if(p.hero.ability==='phantom'){
        if(n<.13) return [3,-1.25];
        if(n<phantomSpec.wind) return [14,-.25];
        return n<.44?[4,-2.18]:[1,-.54];
      }
      if (p.hero.ability==='fans') {
        if(n<.10) return [4,-2.08];
        if(n<.235) return [10,-1.2];
        if(n<.39) return [5,clamp((n-fansSpec.wind)*15,-1.25,.71)];
        if(n<.54) return [6,.18];
        if(n<.70) return [5,clamp((fansSpec.second-n)*15,-1.12,.64)];
        return n<.85 ? [7,-1.45]:[1,-.7];
      }
      if (p.hero.ability==='ridge') {
        const u=n/ridgeSpec.wind;
        if(u<.29) return [4,0];
        if(u<.84) return [8,0];
        if(u<1) return [6,0];
        return u<1.68?[9,0]:[14,0];
      }
      if (p.hero.ability==='geyser') {
        const u=n/geyserSpec.wind;
        if(u<.28) return [4,-1.1-u*3.6];
        if(u<.78) return [8,-1.78+.09*Math.sin(u*9)];
        if(u<1) return [7,-1.9+(u-.78)*8];
        return u<1.4?[9,-.08]:[14,-.65];
      }
      if (p.hero.ability==='aegis') {
        if(n<aegisSpec.guard) return p.caught?[4,-2.2]:[3,-1.26];
        if(n<aegisSpec.wind) return [8,-2.3];
        return n<.71?[14,-.04]:[6,.3];
      }
      if (p.hero.ability==='thunder') {
        const u=n/thunderSpec.wind;
        if (u<.24) return [4,-1.7-u*2];
        if (u<.78) return [8,-2.32+.22*u];
        if (u<1) return [7,-2.1+8*(u-.78)];
        return u<1.54 ? [9,.07]:[6,-.15];
      }
      if (p.hero.ability==='crescent') {
        if (n<.12) return [6,-.3-n*5];
        if (n<.26) return [4,-2.5+(n-.12)*5];
        if (n<.35) return [5,-1.8+20*(n-.26)];
        return n<.62 ? [14,.22]:[1,-.35];
      }
      if (p.hero.ability==='beacon') return n<.2 ? [8,-2.35] : n<.35 ? [7,-.7] : [14,-2.5];
      if (n<.31) return [15,-2.3];
      if (p.hero.ability==='quake') return [9,0];
      if (['lunge','warp'].includes(p.hero.ability)) return [10,-.2];
      return [14,-2.3];
    default: return [0,-.79+.055*Math.sin(t*3+p.side)];
  }
}
function line(x,y,x2,y2,width,color) {
  ctx.beginPath();
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.moveTo(x,y);
  ctx.lineTo(x2,y2);
  ctx.stroke();
}
// Reuse local, unscaled gradients under the current camera transform. Keep
// animated radii / positions out of the cache and bound it across new heroes.
const glowFills=new Map();
function glow(x,y,r,color,gfx=ctx) {
  const key=Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(r)
    ? x+','+y+','+r+color:null;
  let g=glowFills.get(key);
  if (!g) {
    g=gfx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,color.slice(0,7)+'00');
    if (key) {
      if (glowFills.size>=64) glowFills.clear();
      glowFills.set(key,g);
    }
  }
  gfx.fillStyle=g;
  gfx.fillRect(x-r,y-r,2*r,2*r);
}
// Local coordinates start at the grip. The two bevels remain readable
// against both the luminous upper gardens and the dark forge.
function stormWeapon(p,color) {
  ctx.lineJoin='round';
  if (p.hero.ability==='thunder') {
    line(3,0,102,0,26,color+'44');
    ctx.beginPath();
    ctx.moveTo(9,-6);ctx.lineTo(22,-14);ctx.lineTo(32,-9);
    ctx.lineTo(94,-15);ctx.lineTo(106,-8);ctx.lineTo(89,12);
    ctx.lineTo(28,9);ctx.lineTo(22,14);ctx.lineTo(9,6);ctx.closePath();
    ctx.fillStyle='#101f39';ctx.fill();
    ctx.strokeStyle='#e9b967';ctx.lineWidth=2;ctx.stroke();
    line(28,-5,94,-10,2,'#939eb3');
    line(29,5,88,7,6,color);line(88,7,102,-8,5,color);
    line(28,6,88,8,2,'#fffadd');line(88,8,102,-8,2,'#fffadd');
    for (const x of [34,45,56]) line(x,-1,x+4,-4,2,color);
    glow(20,0,18,color+'cf');
    ctx.beginPath();ctx.arc(20,0,5,0,TAU);ctx.fillStyle='#fff4ad';ctx.fill();
  } else {
    line(11,-8,11,8,2,'#fff2c8');
    // A short hilt remains when the cutting edge is in flight.
    line(15,0,51,0,5,'#443465');line(15,0,51,0,2,'#ffe7fa');
    if (!p.crescent || (moves[p.action] && p.action!=='special')) {
      ctx.translate(53,0);
      for (const [width,tint] of [[14,color+'59'],[8,'#46306b'],[5,color],[2,'#fffbff']]) {
        ctx.strokeStyle=tint;ctx.lineWidth=width;ctx.beginPath();
        ctx.moveTo(-19,18);ctx.bezierCurveTo(-8,-6,26,-15,49,-16);
        ctx.quadraticCurveTo(22,-7,0,10);ctx.stroke();
      }
    }
    glow(0,0,20,color+'ba');
  }
}
function thunderTell(p,color) {
  const {advance,range,wind,height}=thunderSpec;
  const extent=advance+range,progress=clamp(p.time/wind,0,1);
  ctx.save();
  ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  const band=ctx.createLinearGradient(0,0,0,-height);
  band.addColorStop(0,color+'89');band.addColorStop(1,color+'0c');
  ctx.fillStyle=band;ctx.fillRect(0,-height,extent,height);
  line(0,0,extent,0,3,color);line(0,0,extent*progress,0,5,'#fff6ba');
  line(extent,-height,extent,0,3,color);
  ctx.setLineDash([8,6]);line(0,-height,extent,-height,1.5,'#fff6cd');ctx.setLineDash([]);
  for (let x=10+progress*38;x<extent-12;x+=38) {
    line(x,-31,x+9,-22,3,color);
    line(x,-13,x+9,-22,3,color);
  }
  ctx.restore();
}
function thunderArc(seed,u,color,dir) {
  ctx.scale(dir,1);
  const reach=thunderSpec.range;
  glow(56,-28,160*(1-u),color+'c8');
  for(let k=0;k<3;k++){
    ctx.beginPath();ctx.moveTo(0,-15);
    for(let i=1;i<=14;i++){
      const jag=Math.sin(seed+i*5.61+k*17+Math.floor(u*9));
      ctx.lineTo(reach*i/14,-(14+k*16+jag*18)*(1-u));
    }
    ctx.strokeStyle=color;ctx.lineWidth=7*(1-u);ctx.stroke();
    ctx.strokeStyle='#fff7d6';ctx.lineWidth=2*(1-u);ctx.stroke();
  }
  for(let i=0;i<12;i++) {
    const x=reach*i/12;
    const h=(1-u)*(22+77*Math.abs(Math.cos(i*3.5+seed)));
    line(x,0,x+13,-h*.4,4,color);
    line(x+13,-h*.4,x+9,-h*.62,3,'#fff4b2');
    line(x+9,-h*.62,x+21,-h,2,color);
  }
}
function flyingCrescent(c,color) {
  ctx.save();ctx.translate(c.x,floorY-c.y);ctx.scale(c.dir,1);
  glow(0,0,61,color+'a3');
  if (!c.delay) {
    for (const off of [-1,1]) {
      ctx.beginPath();ctx.moveTo(-112,off*12);
      ctx.quadraticCurveTo(-48,off*29,0,off*20);
      ctx.strokeStyle=color+'bc';ctx.lineWidth=2;ctx.stroke();
    }
  }
  // A double point indicates the low return pass, including with sound off.
  for(let k=0;k<(c.returning?2:1);k++) {
    line(22-k*11,-9,31-k*11,0,3,'#fff');
    line(31-k*11,0,22-k*11,9,3,'#fff');
  }
  ctx.rotate(c.elapsed*14);
  const r=crescentSpec.radius;
  for (const width of [11,6,2]) {
    ctx.beginPath();ctx.arc(0,0,r-6,-2.6,.9);
    ctx.quadraticCurveTo(37,-23,-14,-28);
    ctx.strokeStyle=width===2?'white':width===6?color:'#352148';ctx.lineWidth=width;ctx.stroke();
  }
  ctx.restore();
}
// Local weapon coordinates share the grip and stroke angle of the pose.
function tideWeapon(p,color) {
  ctx.lineJoin='round';
  if (p.hero.ability==='geyser') {
    line(-32,0,74,0,7,'#092131');line(-32,0,74,0,3,'#ebc070');
    line(-31,0,-24,0,6,color);
    ctx.beginPath();
    ctx.moveTo(49,0);ctx.lineTo(65,-5);ctx.lineTo(55,-15);
    ctx.lineTo(80,-11);ctx.lineTo(98,-18);ctx.lineTo(85,-6);
    ctx.lineTo(72,-6);ctx.lineTo(79,-2);ctx.lineTo(113,0);
    ctx.lineTo(79,2);ctx.lineTo(72,6);ctx.lineTo(85,6);
    ctx.lineTo(98,18);ctx.lineTo(80,11);ctx.lineTo(55,15);ctx.lineTo(65,5);ctx.closePath();
    ctx.fillStyle='#06566c';ctx.fill();
    ctx.strokeStyle='#051224';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=2.4;ctx.stroke();
    line(68,0,112,0,2,'#f0ffff');
    glow(68,0,21,color+'99');
  } else {
    // Gold hook blade with a dark spine and white-hot cutting edge.
    ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(30,-9);
    ctx.bezierCurveTo(69,-7,72,-28,108,-5);
    ctx.quadraticCurveTo(82,-8,68,3);ctx.lineTo(25,6);ctx.closePath();
    ctx.fillStyle='#6b2813';ctx.fill();
    ctx.lineWidth=5;ctx.strokeStyle='#2c1723';ctx.stroke();
    ctx.lineWidth=2.4;ctx.strokeStyle=color;ctx.stroke();
    ctx.beginPath();ctx.moveTo(26,2);ctx.quadraticCurveTo(77,1,98,-9);
    ctx.lineWidth=2.4;ctx.strokeStyle='#fff5b1';ctx.stroke();
    line(15,-11,15,10,4,'#ffcc5b');
    glow(17,0,17,'#ffb148ab');
  }
}
function waterTell(p,color) {
  const u=clamp(p.time/geyserSpec.wind,0,1),r=geyserSpec.radius;
  ctx.save();
  ctx.translate(p.geyserX,floorY);
  const wash=ctx.createLinearGradient(0,0,0,-geyserSpec.height);
  wash.addColorStop(0,color+'79');wash.addColorStop(1,color+'00');
  ctx.fillStyle=wash;ctx.fillRect(-r,-geyserSpec.height,r*2,geyserSpec.height);
  for(const side of [-1,1]){
    const x=side*r,tip=-18-u*118;
    line(x,0,x,tip,3,color);
    line(x-9,tip+12,x,tip,3,'white');
    line(x+9,tip+12,x,tip,3,'white');
  }
  for(const k of [1,1-u]){
    ctx.strokeStyle=k===1?color:'white';ctx.lineWidth=k===1?5:3;
    ctx.beginPath();ctx.ellipse(0,0,r*k,22*k,0,0,TAU);ctx.stroke();
  }
  for(let i=0;i<16;i++){
    const v=(u*1.8+i*.618)%1;
    ctx.fillStyle='#bbffff';ctx.beginPath();ctx.arc(83*Math.sin(i*2+v*.5),-7-130*v,3.7*(1-v),0,TAU);ctx.fill();
  }
  ctx.restore();
}
function waterBurst(u,color) {
  const h=geyserSpec.height*(1+.21*Math.sin(u*Math.PI));
  const g=ctx.createLinearGradient(0,0,0,-h);
  g.addColorStop(0,color+'cf');g.addColorStop(.45,'#0399c697');g.addColorStop(1,color+'34');
  for(let i=-2;i<=2;i++){
    const x=i*36,tip=i*44*(1+u*.35),top=-h*(1-.13*Math.abs(i));
    ctx.beginPath();ctx.moveTo(x-14,0);
    ctx.bezierCurveTo(x+20,-80,x-25,top*.91,tip,top);
    ctx.quadraticCurveTo(tip+8,top*.85,x+16,0);
    ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=i%2?color:'#dcffff';
    ctx.lineWidth=3;ctx.stroke();
  }
  for(let i=0;i<30;i++){
    const x=Math.sin(i*7.98)*(60+135*u);
    const y=-h*(.26+.74*Math.abs(Math.sin(i*4.3)))-245*u+416*u*u;
    line(x,y,x+3*Math.cos(i),y+10,2+i%3,i%3?color:'#ffffff');
  }
}
function sunShield(p,color) {
  const range=p.caught ? aegisSpec.boostRange:aegisSpec.range;
  ctx.save();
  ctx.translate(p.x,floorY-p.y);
  line(-range,0,range,0,3,color);
  for(const x of [-range,range]) line(x,-20,x,0,4,'#fff9ca');
  if (p.caught || aegisOpen(p)) {
    ctx.translate(p.dir*62,-108);ctx.scale(.65,1);
    ctx.rotate(p.time*3.8);
    const rim=p.caught?'#fff3a0':color;
    glow(0,0,135,rim+(p.caught?'cb':'69'));
    ctx.beginPath();
    for(let i=0;i<32;i++){
      const angle=i*TAU/32,r=i%2?78:104;
      ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    ctx.closePath();ctx.fillStyle=p.caught?'#ff931697':'#48210d99';ctx.fill();
    ctx.strokeStyle=rim;ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,69,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,54,0,TAU*(p.caught?1:1-p.time/aegisSpec.guard));
    ctx.lineWidth=7;ctx.strokeStyle='#fff8d2';ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,p.caught?38:17,0,TAU);
    ctx.fillStyle=rim;ctx.fill();
  }
  ctx.restore();
}
function sunWave(u,color,type) {
  const charged=type==='sunburst',r=type==='catch'?95:charged?aegisSpec.boostRange:aegisSpec.range;
  const expand=.77+.23*Math.min(1,u*6);
  ctx.scale(expand,expand);
  glow(0,0,r*.79,color+(charged?'de':'ad'));
  for (let i=0;i<18;i++) {
    const a=i*TAU/18+.24*u,cos=Math.cos(a),sin=Math.sin(a);
    line(r*.67*cos,75*sin,r*cos,115*sin,charged?5:3,i%2?color:'#fff5bd');
  }
  for(const f of [1,.91]) {
    ctx.beginPath();ctx.ellipse(0,0,r*f,109*f,0,0,TAU);
    ctx.lineWidth=f===1?5:2;ctx.strokeStyle=f===1?color:'#fffadb';ctx.stroke();
  }
}
// Black iron head with a furnace window. The power comes from simulation
// time, so the glow freezes along with the attack and the button ring.
const hammerHead=new Path2D('M48 -29 L78 -29 84 -23 80 -12 80 16 85 23 80 30 46 30 41 24 46 16 46 -15 42 -22 Z');
const hammerCore=new Path2D('M47 0 L63 -15 79 0 63 15 Z');
const bowLimb=new Path2D('M0 0 Q12 -10 5 -27 Q1 -36 -16 -44 Q-27 -49 -23 -64 Q-38 -49 -22 -38 Q7 -24 -5 -8 Z');
const arrowHead=new Path2D('M24 0 L-6 -11 -1 -4 -10 0 -1 4 -6 11 Z');
function fireHammer(p,color) {
  const u=p.hammerCharged && !p.struck ? 1:p.hammerHold ? p.time/hammerSpec.hold:0;
  const hot=u===1?'#fff4a5':color;
  line(-25,0,66,0,10,'#27151a');
  line(-24,0,66,0,5,'#9b6543');
  line(-24,-1,40,-1,1.5,'#f7cd86');
  for(let i=0;i<4;i++) line(9+i*6,-4,11+i*6,4,2,'#301e24');
  line(-24,0,-18,0,13,'#ffb45a');
  ctx.lineJoin='round';
  ctx.lineWidth=4;
  ctx.strokeStyle='#1f1020';
  ctx.stroke(hammerHead);
  ctx.fillStyle='#393341';
  ctx.fill(hammerHead);
  ctx.lineWidth=1.7;
  ctx.strokeStyle='#eba052';
  ctx.stroke(hammerHead);
  for(const s of [-1,1]) {
    line(46,s*23,80,s*23,5,'#a6673b');
    line(44,s*24,82,s*24,2,hot);
    line(52,s*12,52,s*19,2,color);
    line(74,s*12,74,s*19,2,color);
  }
  ctx.fillStyle='#812a16';
  ctx.fill(hammerCore);
  ctx.strokeStyle=hot;
  ctx.stroke(hammerCore);
  glow(63,0,23,color+'bf');
  ctx.translate(63,0);
  ctx.rotate(Math.PI/4);
  ctx.fillStyle=hot;
  ctx.fillRect(-5,-5,10,10);
  if(u) {
    ctx.globalAlpha=clamp(u,0,1);
    glow(0,0,50,color+'ee');
    glow(0,0,21,'#fff8cadd');
  }
}
function vineBow(p,frame,color) {
  const aiming=p.action==='special' && frame===5 && !p.struck;
  const pull=aiming?clamp((p.time-.06)/.19,0,1):0;
  for(const d of [-1,1]) {
    ctx.save();
    ctx.scale(1,d);
    line(-23,-62,-23-51*pull,0,1.25,aiming?'#ffffff':'#fdffb2');
    ctx.lineJoin='round';
    ctx.strokeStyle='#111b29';ctx.lineWidth=4;ctx.stroke(bowLimb);
    ctx.fillStyle='#135438';ctx.fill(bowLimb);
    ctx.strokeStyle='#ffdf87';ctx.lineWidth=1.7;ctx.stroke(bowLimb);
    line(1,-29,-15,-41,2,color);
    ctx.restore();
  }
  line(0,-7,0,7,7,'#63361b');
  if (aiming) {
    line(-23-51*pull,0,64-51*pull,0,3,'#ffea93');
    ctx.translate(64-51*pull,0);
    ctx.fillStyle=color;
    ctx.fill(arrowHead);
    glow(0,0,26,color+'bc');
  }
}
function thornFlight(a,color) {
  ctx.save();
  ctx.translate(a.x,a.y*-1+floorY);
  ctx.scale(a.dir,1);
  line(-129,0,12,0,12,color+'40');
  line(-88,0,15,0,6,'#164428');
  line(-86,0,11,0,3,'#fff9be');
  for(const d of [-1,1]) {
    line(-60,0,-86,d*10,4,color);
    line(-46,0,-68,d*10,4,'#f7d46a');
  }
  ctx.strokeStyle='#173121';ctx.lineWidth=5;ctx.stroke(arrowHead);
  ctx.fillStyle=color;ctx.fill(arrowHead);
  line(-6,0,22,0,2,'#fff');
  glow(0,0,41,color+'ad');
  ctx.restore();
}
function bindVines(p) {
  const left=p.rootTime/thornSpec.root;
  const height=Math.min(1,(1-left)*6+.12,left*7);
  ctx.save();
  ctx.translate(p.x,floorY-p.y);
  ctx.lineCap='round';
  for (const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    ctx.beginPath();
    ctx.moveTo(-61,3);
    ctx.bezierCurveTo(-105,-56*height,101,-22*height,42,-99*height);
    ctx.strokeStyle='#163a2e';ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle='#76e075';ctx.lineWidth=5;ctx.stroke();
    for(let i=0;i<4;i++){
      ctx.beginPath();
      const x=i*29-46,y=-(i*12+21)*height;
      ctx.moveTo(x,y);ctx.quadraticCurveTo(x-2,y-19,x+23,y-24);
      ctx.quadraticCurveTo(x+20,y-3,x,y);
      ctx.fillStyle=i%2?'#7cdd67':'#d6ff92';ctx.fill();
    }
    ctx.restore();
  }
  // A shrinking arc under the fighter shows when movement returns.
  ctx.beginPath();ctx.ellipse(0,-3,96,17,0,0,Math.PI*left);
  ctx.lineWidth=5;ctx.strokeStyle='#cfff98';ctx.stroke();
  ctx.restore();
}
function hammerZone(p,color) {
  const a=attackFor(p),r=a.radius;
  const progress=clamp(p.time/a.wind,0,1);
  const heated=p.hammerCharged;
  const c=heated?'#ffeb9b':color;
  ctx.save();
  ctx.translate(p.x,floorY);
  ctx.fillStyle=color+'33';
  // The warning must also be visible when a defender stands on the edge.
  ctx.fillRect(-r,-11,r*2,28);
  line(-r,13,r,13,9,'#191424cc');
  line(-r,13,r,13,3,c+'88');
  line(-r*progress,13,r*progress,13,5,c);
  for (const d of [-1,1]) {
    const x=d*r;
    ctx.fillStyle='#28192c';
    ctx.strokeStyle=c;
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(x,3);
    ctx.lineTo(x-9,13);
    ctx.lineTo(x,23);
    ctx.lineTo(x+9,13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    line(x,1,x,-a.height,3,c);
    for(let k=0;k<(heated?3:1);k++) {
      const y=-a.height+k*18;
      line(x-d*12,y+10,x,y,3,c);
      line(x+d*12,y+10,x,y,3,c);
    }
  }
  ctx.restore();
}
function emberBurst(type,u,color) {
  const slam=type==='hammerBurst' || type==='hammerSlam';
  const plant=type.startsWith('thorn');
  if(slam) {
    const r=type==='hammerBurst'?hotHammerSpec.radius:hammerSpec.radius;
    const width=r*(1-(1-u)**5);
    ctx.beginPath();ctx.ellipse(0,0,width,15+18*u,0,0,TAU);
    ctx.lineWidth=8*(1-u);ctx.strokeStyle='#ffcc74';ctx.stroke();
    for(let i=-6;i<=6;i++) {
      const x=i*width/6, h=(i%2?161:91)*Math.sin(Math.sqrt(u)*Math.PI);
      ctx.beginPath();ctx.moveTo(x-26,0);ctx.quadraticCurveTo(x+18,-h*.34,x+x*.11,-h);
      ctx.quadraticCurveTo(x+6,-h*.39,x+26,0);
      ctx.fillStyle=i%2?'#ff8928b9':'#ffed8add';ctx.fill();
    }
  } else {
    const dist=type==='thornBind' ? 110*u : (1-u)*103;
    for(let i=0;i<9;i++) {
      const a=TAU*i/9+u*2;
      const x=Math.cos(a)*dist,y=Math.sin(a)*dist*(plant?.45:.83);
      ctx.fillStyle=i%2?color:'#fffbb4';
      ctx.beginPath();
      ctx.ellipse(x,y-(type==='thornBind'?95*u:0),plant?9:6,plant?4:2,a,0,TAU);
      ctx.fill();
    }
  }
}
function skyBlade(ability,color) {
  const lance=ability==='dive';
  if (lance) {
    line(-37,0,78,0,6,'#1d2435');
    line(-37,0,78,0,2.5,'#ffd685');
    line(-40,0,-30,0,5,color);
  }
  const foot=lance?55:12,tip=lance?114:98;
  ctx.save();
  ctx.translate(foot,0);
  ctx.lineJoin='round';
  const length=tip-foot;
  ctx.beginPath();
  ctx.moveTo(-5,0);ctx.lineTo(13,-8);ctx.lineTo(6,-17);ctx.lineTo(29,-7);
  ctx.lineTo(length,0);ctx.lineTo(29,7);ctx.lineTo(6,17);ctx.lineTo(13,8);ctx.closePath();
  ctx.fillStyle=lance?'#8e591f':'#411565';ctx.fill();
  ctx.strokeStyle='#110e1e';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=2.1;ctx.stroke();
  ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(27,-5);ctx.lineTo(length,0);ctx.closePath();
  ctx.fillStyle='#fff8e9';ctx.fill();
  line(7,0,length-3,0,2,color);
  glow(17,0,22,color+'ab');
  ctx.restore();
}
// The three fins pivot from the harness instead of scaling the character.
function wingFins(p,color) {
  const lift=Math.min(1,p.time/.22);
  const dive=clamp((p.time-diveSpec.apex)/(diveSpec.wind-diveSpec.apex),0,1);
  ctx.save();
  ctx.translate(-18,-87);
  for(let i=0;i<3;i++) {
    const size=(89-i*11)*(1-.38*dive);
    ctx.save();
    ctx.rotate(Math.PI+(.98-i*.54)*lift-.43+dive*.62);
    ctx.beginPath();
    ctx.moveTo(0,0);ctx.lineTo(27,-8);ctx.lineTo(size,-10);ctx.lineTo(39,5);
    ctx.lineTo(12,6);ctx.closePath();
    ctx.fillStyle=i%2?'#31425c':'#845026';ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle='#ffe6a0';ctx.stroke();
    line(17,0,size-6,-8,3,color);
    line(34,-4,size,-10,1.6,'#fff');
    ctx.restore();
  }
  ctx.restore();
}
function diveMark(p,color) {
  const {radius,wind,apex}=diveSpec;
  const progress=clamp(p.time/wind,0,1),r=radius*(1-progress);
  const turn=p.time>=apex;
  ctx.save();
  ctx.translate(p.dive.x,floorY);
  ctx.fillStyle=color+'47';
  ctx.strokeStyle=turn?'#fff6b9':color;
  ctx.lineWidth=4;
  ctx.beginPath();ctx.ellipse(0,0,radius,19,0,0,TAU);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,0,r,r*.22,0,0,TAU);ctx.stroke();
  for (const sign of [-1,1]) {
    const x=sign*radius;
    line(x,4,x,-34,3,color);line(x,-34,x-sign*9,-24,3,'#fff8c9');
    line(0,-44-r*1.6,sign*16,-60-r*1.6,5,'#fff6bb');
  }
  if (turn) {
    const g=ctx.createLinearGradient(0,0,0,-260);
    g.addColorStop(0,color+'80');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(-radius,-260,radius*2,260);
  }
  ctx.restore();
}
function ghostArt(p,color) {
  const c=p.phantom;
  const u=c?clamp(c.elapsed/phantomSpec.delay,0,1):0;
  const x=c?c.x:p.phantomX,dir=c?c.dir:p.dir;
  ctx.save();ctx.translate(x,floorY);ctx.scale(dir,1);
  const reach=phantomSpec.range;
  line(0,0,reach,0,3,color);
  line(reach,0,reach,-phantomSpec.height,3,color);
  for(let i=0;i<4;i++){
    const v=reach*((u+i)/4);
    line(v-14,-17,v,-10,3,color);line(v-14,-3,v,-10,3,color);
  }
  const frame=c?(u<.72?4:10):1;
  glow(0,-93,148,color+'83');
  ctx.globalAlpha=c ? .48+u*.39:.32;
  ctx.globalCompositeOperation='lighter';
  ctx.drawImage(sheetImage(p.hero),frame%4*384,Math.floor(frame/4)*384,384,384,-117,-230,234,234);
  ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=1;
  const ring=37*(1-u)+9;
  ctx.beginPath();ctx.arc(49,-106,ring,0,TAU);
  ctx.strokeStyle=u>.62?'#fff5a4':color;ctx.lineWidth=3;ctx.stroke();
  line(49,-106,80+135*u,-106,5,color);
  line(49,-106,80+135*u,-106,2,'#fff');
  ctx.restore();
}
function skyBurst(type,u,dir,color) {
  ctx.scale(dir,1);
  if (type==='phantomStrike') {
    const r=phantomSpec.range,h=7+60*(1-u);
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(190,-h*.6);
    ctx.lineTo(r,0);ctx.lineTo(190,h*.6);ctx.closePath();
    ctx.fillStyle=color+'9d';ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle='#efdfff';ctx.stroke();
    line(0,0,r,0,8,color);
    line(30,0,r,0,3,'#fff');
    glow(167,0,93,color+'be');
  } else if (type==='diveLand' || type==='diveLift') {
    const hit=type==='diveLand';
    ctx.beginPath();
    ctx.ellipse(0,0,diveSpec.radius*(.4+1.3*u),19+12*u,0,0,TAU);
    ctx.lineWidth=6*(1-u);ctx.strokeStyle=color;ctx.stroke();
    for(let i=-8;i<=8;i++) {
      const end=i*(6+u*14);
      const y=-(hit?224:115)*(1-.09*Math.abs(i))*Math.sin(Math.PI*(.2+.79*u));
      line(i*4,0,end,y,i%2?2:4,i%3?color:'#fff4db');
    }
    glow(0,-50,145,color+'d3');
  } else {
    const turn=type==='diveTurn';
    const size=turn?90:117;
    for(let i=0;i<10;i++) {
      const a=TAU*i/10+u;
      const x=size*Math.cos(a)*(.55+u),y=size*Math.sin(a)*(.55+u);
      ctx.beginPath();ctx.moveTo(x,y-16);ctx.lineTo(x+5,y);ctx.lineTo(x,y+15);
      ctx.lineTo(x-5,y);ctx.closePath();ctx.fillStyle=i%2?color:'#fff9eb';ctx.fill();
    }
    if(turn) glow(0,0,97,'#fffbd683');
  }
}
function paperFan(p,color) {
  const attacking=p.action==='special';
  const open=attacking ? .2+.8*clamp(p.time/.22,0,1) :
    p.action==='block' || p.action==='win' ? 1:moves[p.action]?.wind ? .7:.36;
  const radius=attacking ? 79:66;
  const half=open*1.08,steps=10;
  for (let i=0;i<steps;i++) {
    const a=half*(2*i/steps-1),b=a+2*half/steps;
    const x=radius*Math.cos(a),y=radius*Math.sin(a);
    const bx=radius*Math.cos(b),by=radius*Math.sin(b);
    ctx.beginPath();
    ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.lineTo(bx,by);ctx.closePath();
    ctx.fillStyle=i%2?'#8d0a2b':'#dc213e';ctx.fill();
    line(0,0,x,y,i?1.5:3,i%2?'#601628':'#f5ab52');
    if(i===steps-1) line(0,0,bx,by,3,'#ffd584');
    line(x,y,bx,by,2.5,'#fff8cb');
    line(x*.86,y*.86,bx*.86,by*.86,2,color);
    if (i%2) line(x*.63,y*.63,bx*.63,by*.63,3,'#ffc479');
  }
  line(-7,0,13,0,5,'#39141c');
  glow(9,0,17,color+'d0');
}
function fanSweep(u,dir,color,finish) {
  const r=finish?fansSpec.finishRange:fansSpec.range;
  ctx.scale(dir,finish ? -1:1);
  const start=-1.2+u*.9,tip=Math.min(1.18,-.12+u*5.2);
  ctx.scale(1,.61);
  for(let i=0;i<4;i++){
    const edge=r*(1-.061*i);
    ctx.beginPath();
    ctx.arc(0,0,edge,start,tip);
    ctx.arc(0,0,edge-(i?5:13),tip,start,true);
    ctx.fillStyle=i===0?'#fff7c2':i%2?color:'#ff9938';ctx.fill();
  }
  for(let i=0;i<14;i++){
    const a=start+(tip-start)*i/14;
    const dist=r*(.83+.09*Math.sin(11*i)+u*.42);
    ctx.fillStyle=i%2?color:'#ffe5c0';
    ctx.beginPath();
    ctx.ellipse(Math.cos(a)*dist,Math.sin(a)*dist,3,9,a+i+5*u,0,TAU);ctx.fill();
  }
}
function stoneShard(x,y,w,h,color) {
  // Three facets share an incandescent seam.
  ctx.beginPath();ctx.moveTo(x-w,y);ctx.lineTo(x-w*.6,y-h*.62);ctx.lineTo(x+w*.5,y-h);
  ctx.lineTo(x+w,y-h*.48);ctx.lineTo(x+w*.76,y);ctx.closePath();
  ctx.fillStyle='#0d3732';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-w*.6,y-h*.62);ctx.lineTo(x+w*.5,y-h);
  ctx.lineTo(x+w*.2,y-h*.42);ctx.lineTo(x-1,y);ctx.closePath();
  ctx.fillStyle='#36ab87';ctx.fill();
  line(x+w*.2,y-h*.42,x+w*.5,y-h,3,'#d8fff2');
}
function jadeRidge(r,color,target) {
  const {height,radius}=ridgeSpec;
  ctx.save();
  ctx.translate(r.x,floorY);ctx.scale(r.dir,1);
  glow(0,-18,103,color+'99');
  if (canParryRidge(target,r)) {
    color='#ffda62';
    glow(0,-48,104,'#ffcf50cb');
    line(-24,-99,24,-99,3,'#fffde2');
    line(0,-117,0,-81,3,'#fffde2');
  }
  const beat=r.elapsed*26;
  line(-radius,1,radius,1,5,'#ffffff');
  for (let i=0;i<4;i++) {
    const x=radius*(.64-i*.46);
    const h=height*(.63+.32*Math.sin(beat+i*1.72));
    stoneShard(x,0,16,h,color);
  }
  for(let i=0;i<12;i++) {
    const u=(beat*.24+i*.37)%1;
    const y=-9-148*u*(1-u)-i%4*9;
    ctx.fillStyle=i%3?color:'#ffffff';ctx.fillRect(31-u*120,y,3+i%4,4);
  }
  ctx.restore();
}
function rockSpray(u,color,impact) {
  const width=impact?153:92;
  glow(0,-14,width,color+'91');
  for (let i=-5;i<=5;i++) {
    const x=width*(i/5)*(.22+u);
    const y=Math.min(0,(-510+Math.abs(i)*48)*u+508*u*u);
    const w=(1-u)*(i%2?10:6);
    stoneShard(x,y,w,w*1.7,color);
  }
}
// Separate strokes preserve the brighter overlapping edges of each swing.
const swingArcs=Array.from({length:15},(_,i)=>{
  const path=new Path2D();
  path.arc(-36,0,133-i*1.8,0,1.45-i*.063);
  return path;
});
// A backward-curved edge catches the light on the return stroke.
const sunBlade=new Path2D('M8 -4 Q74 1 107 -34 Q103 -7 76 3 Q51 11 8 4 Z');
const sunEdge=new Path2D('M12 3 Q76 9 107 -34 Q103 -7 76 3 Q48 11 12 4 Z');
const moonCrown=new Path2D('M57 0 Q63 -19 84 -17 Q58 0 84 17 Q63 19 57 0 Z');
function sandsWeapon(p,color) {
  const zar=p.hero.ability==='tempo';
  const active=p.action==='special' && !p.struck;
  const lit=p.tempoReady || p.tempoQueued;
  const base=zar?-15:-38;
  const tip=zar?10:64;
  line(base,0,tip,0,8,'#281d35');
  line(base,0,tip,0,5,'#eb9f48');
  line(base,-1,tip,-1,1.6,'#fff6ba');
  line(-8,0,6,0,6,'#6b3c31');
  if (zar) {
    ctx.strokeStyle='#5d261b';ctx.lineWidth=3;ctx.stroke(sunBlade);
    ctx.fillStyle=lit?'#ff9145':'#e3a544';ctx.fill(sunBlade);
    ctx.fillStyle='#fff4bf';ctx.fill(sunEdge);
    for (const side of [-1,1]) {
      line(8,0,12,side*14,5,'#86442b');
      line(8,0,12,side*14,2,'#ffef8a');
    }
    glow(11,0,11,'#2cefff');
    if (lit) {
      glow(77,-7,32,'#ff9949b0');
      ctx.strokeStyle='#fffcbb';ctx.lineWidth=2;ctx.stroke(sunBlade);
    }
  } else {
    ctx.strokeStyle='#39204b';ctx.lineWidth=3;ctx.stroke(moonCrown);
    ctx.fillStyle='#ffdc7f';ctx.fill(moonCrown);
    ctx.translate(80,0);
    glow(0,0,active?31:19,color+'eb');
    ctx.rotate(Math.PI/4+p.time*(active?5:.65));
    ctx.fillStyle='#6838bd';ctx.fillRect(-7,-7,14,14);
    ctx.strokeStyle='#fff0ac';ctx.lineWidth=1.8;ctx.strokeRect(-7,-7,14,14);
    glow(0,0,7,'#fff3ff');
  }
}
// The narrow ends of the hourglass meet at the centre. Show the remaining
// time in both the sand and the surrounding arc, at either side of the stage.
function sandClock(p) {
  const left=p.sandTime/hourglassSpec.delay;
  const color=p.sandTime<.35?'#ff885f':'#f6ceff';
  ctx.save();
  // A marked Zar can start a second swing before the timer runs out.
  const paired=p.tempoReady || (p.tempoQueued && !p.struck);
  ctx.translate(p.x-(paired?38:0),floorY-p.y-267);
  ctx.beginPath();ctx.arc(0,0,32,0,TAU);
  ctx.fillStyle='#150e32ee';ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#a56ce0';ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,32,-Math.PI/2,TAU*left-Math.PI/2);
  ctx.lineWidth=5;ctx.strokeStyle=color;ctx.stroke();
  for(const d of [-1,1]) {
    const level=d<0?left:1-left;
    const edge=d*16;
    const y=d<0?edge*level:edge*(1-level);
    const w=d<0?12*level:12*(1-level);
    ctx.beginPath();ctx.moveTo(-12,edge);ctx.lineTo(0,0);ctx.lineTo(12,edge);
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();
    if (d<0) ctx.moveTo(0,0);
    else {ctx.moveTo(12,edge);ctx.lineTo(-12,edge);}
    ctx.lineTo(-w,y);ctx.lineTo(w,y);
    ctx.fillStyle='#ffc663';ctx.fill();
    line(-16,edge,16,edge,4,'#fff5bc');
  }
  line(0,0,0,15,1.5,'#ffdb71');
  ctx.restore();
}
function sandsTell(p,color) {
  const attack=attackFor(p);
  const veil=p.hero.ability==='hourglass';
  const second=attack===tempoFinish;
  const r=attack.range;
  ctx.save();
  ctx.translate(p.x,floorY-p.y);
  ctx.scale(p.dir,1);
  if (!p.struck) {
    const progress=clamp(second?(p.time-tempoSpec.open)/(tempoFinish.wind-tempoSpec.open):p.time/attack.wind,0,1);
    line(0,12,r,12,7,'#23172ca0');
    line(0,12,r,12,3,color+'9d');
    line(0,12,r*progress,12,4,veil?'#fcd9ff':'#fff7b3');
    line(r,19,r,-25,4,color);
    for (let i=0;i<3;i++) {
      const x=r*(progress+i)/3;
      line(x-7,-5,x,3,3,color);line(x,3,x-7,10,3,color);
    }
  }
  if (p.tempoReady || second && !p.struck) {
    const left=second?1:(tempoSpec.close-p.time)/(tempoSpec.close-tempoSpec.open);
    if (p.sandTime) ctx.translate(38*p.dir,0);
    ctx.beginPath();ctx.arc(0,-265,32,0,TAU);
    ctx.fillStyle='#301708eb';ctx.fill();
    ctx.beginPath();ctx.arc(0,-265,32,-Math.PI/2,TAU*left-Math.PI/2);
    ctx.lineWidth=4;ctx.strokeStyle=second?'#aaffdf':'#ffe799';ctx.stroke();
    ctx.scale(p.dir,1);
    ctx.fillStyle='#fff4c8';ctx.textAlign='center';ctx.font='30px Russo, sans-serif';
    ctx.fillText('×2',0,-254);
  }
  ctx.restore();
}
function sandsEffect(effect,u,color) {
  const {type}=effect;
  if (type==='tempoCut' || type==='tempoFinish' || type==='sandCast') {
    const veil=type==='sandCast',finish=type==='tempoFinish';
    const r=(veil?hourglassSpec:finish?tempoFinish:tempoSpec).range;
    ctx.scale(effect.dir,finish?-1:1);
    ctx.globalAlpha=(1-u)**2;
    const reach=r*(.94+.06*Math.sin(u*Math.PI));
    for(let i=0;i<3;i++) {
      const h=(veil?0:70)*(1-u)+i*17;
      ctx.beginPath();ctx.moveTo(45,-108+i*28);
      ctx.quadraticCurveTo(reach*.53,h,reach,42-i*13);
      ctx.quadraticCurveTo(reach*.56,h+49-i*15,45,-108+i*28);
      ctx.fillStyle=i===1?'#fffadc':color+(i?'ac':'75');ctx.fill();
    }
    glow(reach,33,68,color+'ae');
    return;
  }
  const inward=type.endsWith('Wind');
  const burst=type==='sandBurst';
  const cleanse=type==='sandCleanse';
  const radius=burst?195:116;
  const a=inward?1-u:u;
  const r=radius*(.2+a*.85);
  for (let i=0;i<(burst?18:10);i++) {
    const angle=i*2.4+u*(cleanse?-1:1)*1.7;
    const x=Math.cos(angle)*r,y=Math.sin(angle)*r;
    line(x,y,x*.84,y*.84,burst?6:4,i%2?'#fff2c2':color);
  }
  if (burst || cleanse || type==='sandMark') {
    ctx.beginPath();ctx.arc(0,0,r,0,TAU);
    ctx.strokeStyle=cleanse?'#9dffe6':color;ctx.lineWidth=6*(1-u);ctx.stroke();
    if (burst) glow(0,0,r,'#ffdda882');
  }
}
// Harpoon and axe share the wrist anchor and use their actual combat timers.
const hookHead=new Path2D('M-12 0 L-26 -12 L2 -9 L25 0 L2 9 L-26 12 Z');
const axeEdge=new Path2D('M46 -11 L67 -17 Q92 4 87 35 Q58 44 28 24 Q49 21 46 -11');
const axeGold=new Path2D('M46 -11 L67 -17 Q86 -3 83 28 Q58 37 35 24 Q57 20 46 -11');
function hookTip(color) {
  ctx.lineWidth=4;
  ctx.strokeStyle='#072137';ctx.stroke(hookHead);
  ctx.fillStyle=color;ctx.fill(hookHead);
  line(-13,0,21,0,3,'#fff');
  line(-15,0,-2,-7,2,'#fff');
}
function polarWeapon(p,color) {
  const hook=p.hero.ability==='harpoon';
  const casting=p.action==='special',ready=casting && !p.struck;
  if (hook && p.harpoon) return;
  if (ready) glow(59,0,50,color+'ad');
  const end=hook?73:65;
  line(-21,0,end,0,8,'#161223');
  line(-21,0,end,0,5,hook?'#158794':'#91281b');
  line(-17,-1,end,-1,1.4,'#ffd67d');
  for (let k=-18;k<=42;k+=15) line(k,-3,k,3,3,'#ffbd5c');
  if (hook) {
    ctx.translate(75,0);
    hookTip(color);
  } else {
    ctx.lineWidth=4;ctx.strokeStyle='#2b111d';ctx.stroke(axeEdge);
    ctx.fillStyle='#fff4d1';ctx.fill(axeEdge);
    ctx.fillStyle=ready?color:'#b56730';ctx.fill(axeGold);
    ctx.fillStyle='#452531';
    ctx.beginPath();ctx.moveTo(57,-9);ctx.lineTo(78,22);ctx.lineTo(61,26);ctx.closePath();ctx.fill();
    line(62,4,72,18,2,'#ffcd62');
    line(72,18,64,19,2,'#ffcd62');
    line(45,-10,66,-17,5,'#f7c266');
    line(58,-14,55,-26,5,'#fff1b2');
  }
}
function harpoonLine(p,frame,color) {
  const spear=p.harpoon;
  const [hx,hy]=hands[p.hero.id][frame];
  const y=floorY-p.y+1.56*(hy-148);
  const skew=p.action==='special' ? .08*Math.cos(TAU*p.time/harpoonSpec.end):0;
  const x=p.x+p.dir*1.56*(hx-75+skew*(hy-148));
  const tipY=floorY-spear.y;
  const bend=spear.hooked?2:Math.min(41,Math.abs(x-spear.x)*.1);
  ctx.save();
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.quadraticCurveTo((spear.x+x)/2,(y+tipY)/2+bend,spear.x,tipY);
  ctx.lineWidth=7;ctx.strokeStyle='#061b33';ctx.stroke();
  ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();
  ctx.lineWidth=2;ctx.strokeStyle='#faffff';ctx.setLineDash([8,13]);
  ctx.lineDashOffset=spear.elapsed*(spear.hooked?-370:370);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(spear.x,tipY);
  ctx.scale(spear.dir,1);
  glow(0,0,57,color+'ad');
  line(-66,0,-6,0,10,'#102846');line(-66,0,-6,0,5,'#ffdf99');
  hookTip(color);
  if (spear.hooked) {
    ctx.lineWidth=4;ctx.strokeStyle='#dcfbff';
    ctx.beginPath();ctx.ellipse(0,0,55,24,-.24,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.ellipse(0,0,55,24,.24,0,TAU);ctx.stroke();
  }
  ctx.restore();
}
function polarWindup(p,color) {
  const axe=p.hero.ability==='icebreaker';
  const reach=axe?icebreakerSpec.range:harpoonSpec.reach;
  const u=p.time/(axe?icebreakerSpec.wind:harpoonSpec.wind);
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  const y=axe?0:-harpoonSpec.y;
  line(0,y,reach,y,6,color+'62');
  line(0,y,reach*u,y,3,'#fff4cc');
  for (const sign of [-1,1]) line(reach-13,y+sign*12,reach,y,4,color);
  if (axe) {
    const h=icebreakerSpec.height;
    ctx.fillStyle=color+'35';ctx.fillRect(0,-h,reach,h);
    for (let k=1;k<=7;k++) {
      const x=reach*k/7;
      line(x,0,x-9,-(11+24*u),3,color);
    }
  }
  ctx.restore();
}
function wolfArmor(p,color) {
  ctx.save();
  const u=(p.time-icebreakerSpec.armorStart)/(icebreakerSpec.armorEnd-icebreakerSpec.armorStart);
  ctx.translate(5,-76);
  for (let i=0;i<6;i++) {
    const a=i*TAU/6+u;
    ctx.save();ctx.rotate(a);
    ctx.beginPath();ctx.moveTo(66,-31);ctx.lineTo(81,0);ctx.lineTo(66,31);ctx.lineTo(70,0);
    ctx.closePath();ctx.fillStyle=color+'cc';ctx.fill();
    ctx.lineWidth=1.5;ctx.strokeStyle='#ffe8a1';ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
function polarImpact(effect,u,color) {
  const {type,dir}=effect;
  ctx.scale(dir,1);
  if (type==='axeSlam') {
    const reach=icebreakerSpec.range;
    ctx.beginPath();ctx.arc(0,0,reach-16,-1.18+u*.96,0);
    ctx.strokeStyle=color+'91';ctx.lineWidth=27*(1-u);ctx.stroke();
    ctx.strokeStyle='#fff4ac';ctx.lineWidth=4;ctx.stroke();
    for (let i=0;i<8;i++) {
      const x=36+i*34, h=(52+38*(i%3))*Math.sin(Math.PI*(.15+.85*u));
      ctx.beginPath();ctx.moveTo(x-21,0);ctx.lineTo(x+23,-h);
      ctx.lineTo(x+14,0);ctx.closePath();ctx.fillStyle=color;ctx.fill();
      line(x-21,0,x+23,-h,4,'#fff4cb');
    }
    line(0,-2,reach,0,8,'#fff9e8');
  } else {
    const armor=type==='axeArmor';
    const wind=type.endsWith('Wind');
    const dist=wind?145*(1-u):34+u*(armor?183:90);
    for (let i=0;i<10;i++) {
      const a=i*.628+u, x=Math.cos(a), y=Math.sin(a);
      line(dist*x,dist*y,(dist+25)*x,(dist+25)*y,armor?9:4,i%2?color:'#fffbc7');
    }
    if (!wind) glow(0,0,86,color+'ba');
  }
}
// Weapons and cues use combat coordinates. The mine keeps its owner's tint
// and stays on the deck even when Volt crosses over the opponent.
const skateBlade=new Path2D('M5 -5 L71 -6 94 -12 81 1 17 7 2 3 Z');
const runnerEdge=new Path2D('M8 3 L75 -1 94 -12 81 2 16 8 Z');
const coilCase=new Path2D('M5 -6 L29 -12 51 -8 43 0 51 8 29 12 5 6 Z');
const mineCase=new Path2D('M-30 0 L-20 -11 -8 -15 8 -15 20 -11 30 0 24 6 -24 6 Z');
function neonWeapon(p,color,frame) {
  const skate=p.hero.ability==='slide';
  line(-14,0,12,0,8,'#101428');
  line(-14,-2,12,-2,2,'#b0cced');
  line(-15,-3,-15,3,4,color);
  if (skate) {
    ctx.fillStyle='#0f2d44';ctx.fill(skateBlade);
    ctx.strokeStyle='#071122';ctx.lineWidth=3;ctx.stroke(skateBlade);
    ctx.fillStyle=color;ctx.fill(runnerEdge);
    line(15,6,76,1,2,'#f5ffff');
    line(11,-4,64,-5,2,color);
    for (let i=0;i<3;i++) line(20+i*8,-4,16+i*8,1,2,'#c0fdff');
    line(5,-10,11,9,5,'#f7b736');
    if (isSliding(p)) glow(74,0,33,color+'bb');
  } else if (frame>=16) {
    if (frame<18) {
      ctx.scale(.62,.62);glow(1,0,40,color+'cc');drawNode(color,false);
    }
  } else {
    ctx.lineWidth=3;ctx.strokeStyle='#150925';ctx.stroke(coilCase);
    ctx.fillStyle='#3f3257';ctx.fill(coilCase);
    for(const side of [-1,1]) {
      line(18,side*8,43,side*7,3,'#f9eaff');
      line(42,side*7,71,side*12,5,'#28213a');
      line(45,side*7,73,side*12,3,color);
      line(73,side*12,80,side*9,2,'#fff');
    }
    line(20,0,57,0,5,color);
    const shift=Math.sin(75*p.time)*5;
    line(73,-11,63+shift,0,2,'#fff');
    line(63+shift,0,73,11,2,'#fff');
    glow(69,0,24,color+'a6');
  }
}
function drawNode(color,armed) {
  ctx.fillStyle='#16192e';ctx.strokeStyle=color;ctx.lineWidth=3;
  ctx.fill(mineCase);ctx.stroke(mineCase);
  line(-20,-2,20,-2,3,color);
  for (const side of [-1,1]) {
    line(side*25,4,side*33,9,5,'#11152a');
    line(side*25,2,side*33,7,2,'#ffdeff');
    if (armed) line(side*18,-10,side*23,-21,4,color);
  }
  ctx.fillStyle=armed?'#fff6c4':color;
  ctx.beginPath();ctx.arc(0,-11,6,0,TAU);ctx.fill();
}
function mineArt(p,color) {
  const r=p.mine;
  const x=r?r.x:mineX(p.x,p.dir);
  const radius=mineSpec.radius;
  ctx.save();ctx.translate(x,floorY);
  const armed=r?.armed;
  const fill=!r?0:armed?1-(r.elapsed-mineSpec.delay)/mineSpec.life:r.elapsed/mineSpec.delay;
  // Floor projection shows the real trigger width. The outer clock fills
  // to arming and unwinds until expiry, including at 30 Hz and on pause.
  ctx.beginPath();ctx.ellipse(0,0,radius,25,0,0,TAU);
  ctx.fillStyle=color+(armed?'60':'2b');ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();
  if (r) {
    ctx.beginPath();ctx.ellipse(0,0,radius,25,0,-Math.PI/2,-Math.PI/2+TAU*clamp(fill,0,1));
    ctx.strokeStyle='#fff8df';ctx.lineWidth=5;ctx.stroke();
    glow(0,-6,60,color+'a8');
    if (armed) {
      const h=mineSpec.height;
      for (const side of [-1,1]) {
        const end=side*radius;
        line(end,0,end,-h,3,color);
        line(end,-h,end-side*10,-h+10,4,'#fff0bf');
        line(end,-h,end+side*10,-h+10,4,'#fff0bf');
        for(let i=0;i<5;i++) {
          const y=Math.cos(i*3+r.elapsed*19)*7;
          line(side*(20+i*17),-14+y,side*(37+i*17),-14-y,2,'#ffdcfa');
        }
      }
    }
    drawNode(color,armed);
  } else if (p.time>=.18) {
    // Project a short underhand throw, arriving on the simulation's drop tick.
    const u=clamp((p.time-.18)/(mineSpec.wind-.18),0,1);
    ctx.translate((p.x+p.dir*92-x)*(1-u),-(1-u)*(100+p.y)-42*Math.sin(u*Math.PI));
    ctx.rotate(2*TAU*u*p.dir);
    drawNode(color,false);
  }
  ctx.restore();
}
function slideTrail(p,color) {
  const left=Math.max(0,slideSpec.wind-Math.max(p.time,slideSpec.start));
  const reach=left*slideSpeed+slideSpec.range;
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  if (!p.struck) {
    line(0,0,reach,0,3,color+'b6');
    for (let i=0;i<5;i++) {
      const x=(i+1)*reach/5;
      line(x-12,-24,x,-14,4,color);
      line(x-12,-4,x,-14,4,color);
    }
    line(reach,-slideSpec.height,reach,-2,3,color+'95');
    line(reach-12,-slideSpec.height,reach+4,-slideSpec.height,4,'#f5ffff');
  }
  if (isSliding(p)) {
    for (let i=0;i<7;i++) {
      const length=80+(i*29+p.time*452)%140;
      const y=-5-i*8;
      line(-length,y,-41,y,3,i%2?color+'9a':'#eaffff80');
    }
    for(const x of [-56,65]) {
      glow(x,-6,46,color+'99');
      line(x-68,-4,x+20,-4,5,color);
      line(x-38,-4,x+15,-4,2,'#fff');
    }
  }
  ctx.restore();
}
function neonEffect(effect,u,color) {
  const {type,dir,seed}=effect;
  ctx.scale(dir,1);
  if (type==='slideHit') {
    const r=slideSpec.range;
    const a=-.24-u*1.12;
    ctx.beginPath();ctx.arc(0,0,r-12,a,.01);
    ctx.lineWidth=19*(1-u);ctx.strokeStyle=color+'c0';ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle='#fbfff4';ctx.stroke();
    for(let i=0;i<4;i++) line(50+i*35,-2,105+i*22,-12-u*(128+i*24),3,color);
  } else if (type==='mineBurst') {
    const height=100+190*u;
    for(let i=-2;i<=2;i++) {
      ctx.beginPath();ctx.moveTo(0,0);
      for(let j=1;j<=6;j++) ctx.lineTo(i*j*10+Math.sin(seed+i*2+j*4+u*8)*22,-height*j/6);
      ctx.lineWidth=10;ctx.strokeStyle=color;ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle='#fffadd';ctx.stroke();
    }
    glow(0,-25,120,color+'ca');
  } else if (type==='mineDrop' || type==='mineArmed') {
    ctx.beginPath();ctx.ellipse(0,0,30+u*120,8+u*25,0,0,TAU);
    ctx.lineWidth=4;ctx.strokeStyle=type==='mineDrop'?color:'#fff';ctx.stroke();
  } else if (type==='slideRush' || type==='slideSlip') {
    for(let i=0;i<9;i++) {
      const x=-u*(84+13*i),y=-u*(i%4+1)*31;
      line(x,y,x-21,y-6,4,i%2?'#ffe28e':color);
    }
  } else {
    for (let i=0;i<6;i++) {
      const a=TAU*i/6+u*2,r=17+103*(1-u);
      line(r*Math.cos(a),r*Math.sin(a),(r+25)*Math.cos(a),(r+25)*Math.sin(a),4,color);
    }
  }
}
// Lyra's hoop expands around her centre of mass on take-off. The rotation
// accelerates as she tucks in and slows as she stretches out for the kick.
const glint=new Path2D('M0 -10 L2 -2 L8 0 L2 2 L0 10 L-2 2 L-8 0 L-2 -2 Z');
const suit=new Path2D('M0 -19 L13 0 L0 19 L-13 0 Z');
function ringBlade(r,color,hot) {
  ctx.beginPath();ctx.arc(0,0,r,0,TAU);
  ctx.lineWidth=hot?16:7;ctx.strokeStyle=hot?color+'66':'#3d100c';ctx.stroke();
  ctx.lineWidth=hot?7:4;ctx.strokeStyle=color;ctx.stroke();
  ctx.lineWidth=hot?3:1.4;ctx.strokeStyle='#ffffbe';ctx.stroke();
  for (let i=0;i<5;i++) {
    ctx.rotate(TAU/5);
    ctx.beginPath();ctx.arc(0,0,r-4,.1,.61);
    ctx.lineWidth=2;ctx.strokeStyle='#ff663f';ctx.stroke();
    ctx.save();ctx.translate(r,0);
    ctx.fillStyle='#fff4b0';ctx.fill(glint);
    ctx.restore();
  }
}
function trumpCard(color) {
  ctx.fillStyle='#08102c';ctx.fillRect(-32,-45,64,90);
  ctx.lineWidth=4;ctx.strokeStyle=color;ctx.strokeRect(-32,-45,64,90);
  ctx.lineWidth=1.5;ctx.strokeStyle='#ebfaff';ctx.strokeRect(-27,-40,54,80);
  ctx.fillStyle=color;ctx.fill(suit);
  ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(-4,0);ctx.lineTo(0,19);ctx.lineTo(-13,0);
  ctx.fillStyle='#fff';ctx.fill();
  ctx.fillStyle='#ffd385';
  for (const sign of [-1,1]) {
    ctx.save();ctx.translate(sign*17,sign*28);ctx.scale(.7,.72);ctx.fill(glint);ctx.restore();
  }
}
function circusWeapon(p,color,frame) {
  if (p.hero.ability==='wheel') {
    if (p.wheel && p.time+1e-9>=wheelSpec.start) return;
    ctx.translate(36,0);
    ringBlade(36,color,frame===16);
    return;
  }
  if (frame>=17) return;
  ctx.scale(.58,.58);
  for (let i=-1;i<=1;i++) {
    ctx.save();ctx.rotate(1.57+i*.5);ctx.translate(0,-39);
    trumpCard(color);ctx.restore();
  }
}
function wheelFlight(p,color) {
  const u=p.wheel.progress;
  const spin=TAU*u-.74*Math.sin(TAU*u);
  ctx.translate(0,-68);
  ctx.save();
  ctx.rotate(spin*1.5);
  const r=77-14*Math.sin(Math.PI*u);
  glow(0,0,104,'#ef552372');
  for (let i=0;i<3;i++) {
    ctx.rotate(TAU/3);
    ctx.beginPath();ctx.arc(0,0,r+7,0,1.23);
    ctx.strokeStyle='#ff511c';ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,r+10,.18,1.43);
    ctx.strokeStyle='#ffd874';ctx.lineWidth=1.5;ctx.stroke();
  }
  ringBlade(r,color,true);
  ctx.restore();
  ctx.rotate(spin);
  ctx.translate(0,u<.2?70:u<.74?54:64);
}
function trumpField(p,color) {
  const s=trumpSpec,t=p.time,r=s.radius;
  const drop=clamp((t-s.drop)/(s.wind-s.drop),0,1);
  const charge=clamp((t-s.mark)/(s.drop-s.mark),0,1);
  ctx.save();ctx.translate(p.trumpX,floorY);
  ctx.fillStyle=color+(drop?'34':'16');ctx.fillRect(-r,-378,r*2,378);
  ctx.fillStyle='#051934dc';ctx.fillRect(-r,-6,r*2,14);
  line(-r*charge,0,r*charge,0,5,drop?'#fff':color);
  for (const side of [-1,1]) {
    const edge=side*r;
    line(edge,0,edge,-368,3,color+'9e');
    line(edge,0,side*(r-12),-20,5,color);
    line(edge,0,side*(r+12),-20,5,color);
  }
  ctx.restore();
}
// Keep the falling card in front of the opponent while the lane stays behind.
function fallingTrump(p,color) {
  const s=trumpSpec;
  const v=clamp((p.time-s.drop)/(s.wind-s.drop),0,1);
  const u=clamp((p.time-s.mark)/(s.drop-s.mark),0,1);
  const y=-340-18*Math.sin(u*Math.PI)+295*v*v;
  ctx.save();ctx.translate(p.trumpX,floorY+y);
  if (v>0) {
    for (let i=-2;i<=2;i++) line(17*i,0,17*i,-80-124*v+Math.abs(i)*26,5,color+'94');
  }
  glow(0,0,114,color+'c9');
  ctx.rotate((1-u)*-1.8);
  ctx.scale(.5+u*.88,1.38);
  trumpCard(color);
  ctx.restore();
}
function circusImpact(effect,u,color) {
  const {type}=effect;
  if (type==='trumpWind' || type==='wheelWind') {
    glow(0,0,115,color+'89');
    return;
  }
  if (type==='trumpMark' || type==='trumpDrop') {
    const radius=trumpSpec.radius;
    ctx.strokeStyle=color;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(0,-u*235,radius,13,0,0,TAU);ctx.stroke();
    return;
  }
  const wheel=type.startsWith('wheel');
  const size=type==='wheelLand' ? wheelSpec.range:type==='trumpHit'?trumpSpec.radius:78;
  if (type==='wheelClear') ctx.translate(0,-94);
  const r=size*(.45+.95*u);
  ctx.beginPath();ctx.ellipse(0,0,r,10+39*u,0,0,TAU);
  ctx.strokeStyle='#fff6b8';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=3;ctx.translate(0,-7);ctx.stroke();
  for (let i=0;i<12;i++) {
    const vx=((i*7)%12-5.5)/5.5;
    const h=112+i*23%141;
    ctx.save();
    ctx.translate(vx*r,-(h*u*(2.8-2.1*u)));
    ctx.rotate(i+vx*u*6);
    ctx.fillStyle=i%2?color:'#fff6cc';
    if (wheel) ctx.fill(glint);
    else {ctx.scale(.55,.55);ctx.fill(suit);}
    ctx.restore();
  }
}
// Teeth and the cut-outs share a single path, reused by the throw and the rolling gear.
const flywheelPlate=new Path2D();
for (let i=0;i<12;i++) {
  for (const [offset,r] of [[0,30],[.14,36],[.55,36],[.7,30]]) {
    const a=(i+offset)*TAU/12;
    flywheelPlate.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
}
flywheelPlate.closePath();
for (let i=0;i<6;i++) {
  const a=i*TAU/6;
  flywheelPlate.moveTo(19*Math.cos(a)+5.5,19*Math.sin(a));
  flywheelPlate.arc(19*Math.cos(a),19*Math.sin(a),5.5,0,TAU);
}
const wrenchHead=new Path2D('M 31 -5 Q 40 -18 52 -11 L 42 -5 L 42 5 L 52 11 Q 40 18 31 5 Z');
// Both weapons are drawn around a different hand position in each pose.
// The bird banks at the position used by combat. Let the wing beats and
// warning ring run off the same clock so they also freeze on hit stop.
const pinion=new Path2D('M8 2 Q19 -26 8 -47 Q-4 -62 -49 -69 L-14 -52 L-52 -58 L-16 -43 L-48 -45 L-18 -30 L-43 -32 L-13 -14 L-27 -15 Q-19 0 8 2Z');
const hawkBody=new Path2D('M-52 16 L-57 5 L-22 0 Q-11 -14 19 -14 Q37 -26 45 -6 L35 -4 Q20 18 -16 11 L-42 25 L-36 13Z');
function huntingBird(r,color) {
  const dive=r.returning,phase=clamp((r.elapsed-falconSpec.turn)/falconSpec.dive,0,1);
  const beat=Math.cos(r.elapsed*34);
  ctx.save();
  ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  ctx.rotate(dive?.2+.94*phase:-.42*(1-r.elapsed/falconSpec.turn));
  ctx.lineJoin='round';
  glow(0,0,80,color+'ad');
  for (let i=-1;i<=1;i++) {
    const y=9*i;
    line(-58,y+8,-85-21*Math.sin(i+2.4),y+13,4,color+'bf');
  }
  function wing(back) {
    ctx.save();
    ctx.translate(back?10:-4,back?-6:0);
    ctx.rotate(dive?-.8+phase*.57:beat*.22);
    ctx.scale(back?.83:1,(back?.8:1)*(dive?.65:.36+.82*beat));
    ctx.strokeStyle='#321525';ctx.lineWidth=6;ctx.stroke(pinion);
    ctx.fillStyle=back?'#bc472e':'#f57929';ctx.fill(pinion);
    ctx.strokeStyle=back?'#f78e45':'#ffe8a0';ctx.lineWidth=2;ctx.stroke(pinion);
    for (let i=0;i<4;i++) line(4,-12-i*10,-21,-27-i*10,4,back?'#8b2c32':'#923025');
    ctx.restore();
  }
  wing(true);
  ctx.lineWidth=7;ctx.strokeStyle='#2c1425';ctx.stroke(hawkBody);
  ctx.fillStyle='#ee7123';ctx.fill(hawkBody);
  line(-11,9,23,4,9,'#ffe8ac');
  ctx.fillStyle='#ffe379';ctx.beginPath();ctx.moveTo(38,-11);
  ctx.quadraticCurveTo(54,-10,46,3);ctx.lineTo(36,-5);ctx.fill();
  line(23,-12,36,-9,7,'#2d1430');line(29,-12,33,-12,3,'#fffaca');
  if (dive) for (let y of [10,18]) {
    line(4,y-5,29,y,5,'#ffe080');line(29,y,30,y+6,3,'#651832');
  }
  wing(false);ctx.restore();
}
function falconMark(r,color) {
  const x=r.mark,w=falconSpec.radius;
  const remaining=1-r.elapsed/(falconSpec.turn+falconSpec.dive);
  ctx.save();ctx.translate(x,floorY);
  ctx.beginPath();ctx.ellipse(0,0,w,14,0,0,TAU);
  ctx.fillStyle=color+'54';ctx.fill();
  ctx.lineWidth=4;ctx.strokeStyle=r.returning?'#fff0ad':color;ctx.stroke();
  for (const side of [1,-1]) {
    const start=side*w*(.28+.72*remaining);
    line(start,-24,start-side*12,-11,5,'#ffe596');
    line(start,-24,start+side*12,-23,4,'#ffe596');
  }
  ctx.restore();
}
// Share the profile of the carved head on Lin's staff with the spirit it summons.
const jadeHead=new Path2D('M-36 24 Q-12 1 -33 -8 L-20 -8 L-40 -29 L-7 -14 L-15 -30 L7 -16 L24 -13 L19 -5 L33 -1 L45 -5 L50 6 L43 12 L21 9 L13 14 L38 19 L30 25 L3 20 L-8 13 L-10 29 L-20 22 L-33 35 Z');
const jadeHorn=new Path2D('M2 -13 L-38 -41 L-26 -23 L-55 -29 L-14 -9 Z M8 -3 L24 -6 L13 2 Z M26 8 L30 16 L34 8 Z');
function dragonHead(c) {
  ctx.lineWidth=4;ctx.lineJoin='round';ctx.strokeStyle='#09252d';
  ctx.fillStyle='#0b494b';ctx.stroke(jadeHead);ctx.fill(jadeHead);
  ctx.strokeStyle=c;ctx.lineWidth=2.6;ctx.stroke(jadeHead);
  ctx.fillStyle='#ffdc7a';ctx.fill(jadeHorn);
  line(9,-1,15,-1,3,'#fff7f1');
  ctx.beginPath();ctx.moveTo(39,6);ctx.bezierCurveTo(42,27,80,-15,71,-32);
  ctx.strokeStyle='#fff0b4';ctx.lineWidth=2;ctx.stroke();
}
function templeWeapon(p,frame,c) {
  if (p.hero.ability==='roar') {
    if (frame===17 || frame===18 || attackFor(p) && frame<16) {
      glow(0,0,p.roarBoost?43:26,c+'df');
      if (roarOpen(p)) {
        ctx.strokeStyle='#fff2c1';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(0,0,21,-1.5,1.2);ctx.stroke();
      }
    }
    return;
  }
  // Her staff turns into the three columns when her fist meets the floor.
  if (frame===18 || frame===19) {
    glow(0,0,25,c+'dd');
    return;
  }
  const reach=frame===17?64:76;
  line(-40,0,reach,0,6,'#101129');
  line(-40,-1,reach,-1,2,'#d28c41');
  for (const x of [-38,13,17,reach-16,reach-12]) line(x,-3,x,3,3,'#ffe78d');
  ctx.translate(reach,0);
  glow(1,0,frame>=16?31:16,c+'ed');
  ctx.rotate(-.35);
  ctx.scale(.32,.32);
  dragonHead('#ffdc73');
  glow(40,13,31,c);
  line(36,14,38,12,11,'#e5ffff');
}
function pillarTell(r,c) {
  if (r.spent) return;
  const {radius,wind,interval}=wyrmSpec;
  ctx.save();
  for (let i=r.next;i<r.xs.length;i++) {
    const x=r.xs[i],u=clamp(1-(wind+i*interval-r.elapsed)/wind,0,1);
    ctx.globalAlpha=i===r.next?1:.56;
    ctx.beginPath();ctx.ellipse(x,floorY,radius,18,0,0,TAU);
    ctx.fillStyle=c+'52';ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.ellipse(x,floorY,radius-7,14,0,-Math.PI/2,-Math.PI/2+TAU*u);
    ctx.strokeStyle='#fff3ac';ctx.stroke();
    for (let j=0;j<=i;j++) {
      const tip=x+22*(j-i/2);
      line(tip-7,floorY-38,tip,floorY-48,5,c);
      line(tip,floorY-48,tip+7,floorY-38,5,c);
    }
  }
  ctx.restore();
}
function lionTell(p,c) {
  const r=p.roarBoost?roarSpec.boostRange:roarSpec.range;
  ctx.save();ctx.translate(p.x,floorY);
  const tint=p.roarBoost?'#fff090':c;
  ctx.beginPath();ctx.ellipse(0,0,r,32,0,0,TAU);
  ctx.fillStyle=c+'36';ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=tint;ctx.stroke();
  for (let sign of [-1,1]) {
    line(sign*r,0,sign*r,-roarSpec.height,4,tint);
    line(0,0,sign*r*p.time/roarSpec.wind,0,5,'#fffcec');
  }
  if (roarOpen(p) || p.roarBoost) {
    ctx.translate(0,-109);
    glow(0,0,158,tint+'bb');
    ctx.beginPath();ctx.arc(0,0,118,0,TAU);
    ctx.strokeStyle=tint;ctx.lineWidth=p.roarBoost?9:4;ctx.stroke();
    for(let i=0;i<12;i++){
      line(-9,-118,0,-134,4,'#ffedab');
      line(0,-134,9,-118,4,tint);
      ctx.rotate(TAU/12);
    }
  }
  ctx.restore();
}
function jadeFire(u,rank,c) {
  const rise=reduceWharfMotion.matches?1:Math.min(1,.46+u*3.6);
  const h=rise*(132+rank*50),sway=27*Math.sin(u*6+rank);
  glow(0,-h*.44,155,c+'bc');
  for(let i=-1;i<2;i++) {
    const x=i*51,tip=h*(i?.76:1);
    ctx.beginPath();
    ctx.moveTo(x-49,1);
    ctx.bezierCurveTo(x+18,-tip*.25,x-69,-tip*.6,x+sway,-tip);
    ctx.bezierCurveTo(x+sway-18,-tip*.6,x+68,-tip*.38,x+49,1);
    ctx.fillStyle=i?c+'91':'#eafff5da';ctx.fill();
    ctx.strokeStyle=c;ctx.lineWidth=5;ctx.stroke();
  }
  ctx.beginPath();ctx.ellipse(0,0,wyrmSpec.radius,20,0,0,TAU);
  ctx.lineWidth=6;ctx.strokeStyle='#fff4b3';ctx.stroke();
  ctx.translate(sway,-h+4);
  ctx.rotate(-.35);
  const k=1+rank*.17;
  ctx.scale(k,k);
  dragonHead(c);
}
function templeImpact({type,dir,seed},u,c) {
  ctx.scale(dir,1);
  if (type==='wyrmFirst' || type==='wyrmSecond' || type==='wyrmThird') {
    jadeFire(u,type==='wyrmFirst'?0:type==='wyrmSecond'?1:2,c);
    return;
  }
  if (type==='roarWave' || type==='roarBoost') {
    const boost=type==='roarBoost',radius=boost?roarSpec.boostRange:roarSpec.range;
    const phase=reduceWharfMotion.matches?1:Math.min(1,u*3.5);
    ctx.translate(0,-88);
    for(let i=0;i<3;i++) {
      const w=radius*(.75+.25*phase-i*.16);
      ctx.beginPath();ctx.ellipse(0,0,w,90+i*10,0,0,TAU);
      ctx.strokeStyle=i===1?'#fffbce':c;
      ctx.lineWidth=i===1?6:boost?19:11;ctx.stroke();
    }
    for (let i=0;i<20;i++) {
      const angle=TAU*i/20,x=Math.cos(angle)*radius,y=Math.sin(angle)*82;
      line(x*.62,y*.6,x*(.93+phase*.18),y*1.1,4,'#fff5b7');
    }
    return;
  }
  const charge=type.endsWith('Wind') || type==='roarGuard';
  const radius=charge?94*(1-u):35+103*u;
  if (!charge) glow(0,0,118,c);
  for (let i=0;i<12;i++) {
    const a=seed+i*TAU/12,dx=Math.cos(a),dy=Math.sin(a);
    line(dx*radius,dy*radius,dx*(radius+18),dy*(radius+18),4,i%2?c:'#ffffd0');
  }
}
// The inner ellipse and outer rim use the actual two damage radii.
const thunderGlyph=new Path2D('M5 -28L-20 4H-3L-8 30L20 -5H3L14 -28Z');
const skyBolt=new Path2D('M-12 -805L44 -605L9 -620L56 -430L10 -447L34 -312L-18 -243L26 -254L-17 -115L5 -128L0 0 M31 -310L124 -410L112 -378L178 -450 M-12 -120L-108 -226L-94 -218L-151 -314');
// A bud opens as the target enters the cloud. The two marks on the floor
// show the full blast and the smaller, high damage zone independently.
const lotusPetal=new Path2D('M0 1Q-20 -8 0 -35Q20 -8 0 1Z');
const lotusVein=new Path2D('M0 -2L-2 -12 0 -29 3 -13Z');
function lotusBud(c,open,hot) {
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineWidth=2.5;
  for (let i=0;i<6;i++) {
    ctx.rotate(TAU/6);
    ctx.save();ctx.scale(.48+open*.65,.58+open*.5);
    ctx.fillStyle=hot?'#ffae1d':c;
    ctx.strokeStyle='#052542';
    ctx.fill(lotusPetal);ctx.stroke(lotusPetal);
    ctx.fillStyle='#fffcc9';ctx.fill(lotusVein);
    ctx.restore();
  }
  ctx.beginPath();ctx.arc(0,0,9,0,TAU);
  ctx.fillStyle=hot?'#fffde4':'#ffbb2c';ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#80431c';ctx.stroke();
  ctx.restore();
}
// The inner ring and the edge of the beam correspond to the two damage zones.
function lighthouseAim(p,o,tint) {
  const s=lensSpec,x=p.lensX??lensCenter(p),zone=lensZone(p,o,x);
  const hot=zone===2,c=hot?'#ffd14a':tint;
  const u=clamp(p.time/s.wind,0,1);
  const r=s.radius,core=s.core;
  ctx.save();
  ctx.translate(x,floorY-3);
  ctx.globalAlpha=.35+.65*u;
  if (p.time>=.12) {
    // Frame 17 holds the lantern at (115,73) on the 150-unit sprite.
    const source=p.x+p.dir*62-x,y=-113-p.y;
    ctx.beginPath();
    ctx.moveTo(source,y-5);
    ctx.lineTo(0,-s.height);
    ctx.lineTo(0,0);
    ctx.lineTo(source,y+5);
    ctx.closePath();
    ctx.fillStyle=c+'36';ctx.fill();
    for(let i=0;i<=4;i++) line(source,y,0,-s.height*i/4,i%2?1:2,c+'88');
  }
  ctx.fillStyle=c+(hot?'42':'20');
  ctx.fillRect(-core,-s.height,2*core,s.height);
  ctx.lineCap='round';
  for(const dir of [-1,1]) {
    const edge=dir*r;
    line(edge,0,edge,-s.height,2,c+'98');
    line(edge,0,edge,-22,6,c);
    line(edge,-s.height,edge-dir*22,-s.height,5,c);
    line(dir*core,-s.height,dir*core,0,2,'#ffe18bad');
  }
  ctx.save();ctx.scale(1,.21);
  for(const radius of [r,core]) {
    ctx.beginPath();ctx.arc(0,0,radius,0,TAU);
    ctx.strokeStyle='#041226';ctx.lineWidth=13;ctx.stroke();
    ctx.strokeStyle=radius===core?'#ffc740':c;
    ctx.lineWidth=7;ctx.stroke();
  }
  ctx.restore();
  // Compass above the target remains readable when the fighter covers the light.
  ctx.translate(0,-s.height-18);
  ctx.beginPath();ctx.arc(0,0,24,0,TAU);
  ctx.fillStyle='#061f36ee';ctx.fill();
  ctx.strokeStyle=c;ctx.lineWidth=3;ctx.stroke();
  const progress=clamp((p.time-s.wind)/s.sweep,0,1);
  ctx.beginPath();ctx.arc(0,0,29,-Math.PI/2,TAU*(progress-.25));
  ctx.strokeStyle='#fff5cc';ctx.lineWidth=4;ctx.stroke();
  ctx.beginPath();
  for(let i=0;i<8;i++) {
    const a=i*TAU/8,length=i%2?6:hot?22:16;
    ctx.lineTo(length*Math.cos(a),length*Math.sin(a));
  }
  ctx.closePath();ctx.fillStyle=hot?'#ffed96':zone?c:'#80a7bd';ctx.fill();
  ctx.restore();
}
function lighthouseFlash(type,u,tint) {
  if (type==='lensWind') {
    ctx.strokeStyle=tint;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,51*(1-u)+8,0,TAU);ctx.stroke();
    return;
  }
  const hot=type==='lensCore';
  const c=hot?'#ffcd47':tint;
  if (!hot) {
    const width=lensSpec.radius*(1-u)**3;
    ctx.fillStyle=c+'65';ctx.fillRect(-width,-lensSpec.height,width*2,lensSpec.height);
    line(0,-lensSpec.height,0,0,12*(1-u)+1,'#faffff');
    for(const sign of [-1,1]) {
      const x=sign*lensSpec.radius;
      line(x*(1-u),0,x,-lensSpec.height,6*(1-u)+1,c);
    }
  }
  ctx.translate(0,-116);
  if (hot) glow(0,0,134,'#ffb526db');
  const e=1-(1-u)**3;
  ctx.strokeStyle=c;ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(0,0,15+e*(hot?173:100),0,TAU);ctx.stroke();
  for(let i=0;i<12;i+=sceneryStep(i)) {
    const a=i*TAU/12+(hot?0:TAU/24);
    const x=Math.cos(a),y=Math.sin(a);
    const r=e*(hot?170:107),l=(i%3?20:63)*(1-u);
    line(x*r,y*r,x*(r+l),y*(r+l),i%3?3:6,hot?'#ffe782':'#c2faff');
  }
}
function lighthouseWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  const storm=stage==='lighthouse';
  ctx.save();ctx.translate(-dx,0);
  if (storm) {
    ctx.save();ctx.translate(290,70);
    ctx.rotate(.13+.19*Math.sin(.87*t));
    ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(1530,-98);
    ctx.lineTo(1530,98);ctx.lineTo(0,5);ctx.closePath();
    ctx.fillStyle='#ffe78e29';ctx.fill();
    ctx.restore();
    // Only the beam rotates. Keep the radial light in stage coordinates.
    stageLight(290,70,88,'#ffce4da8');
    ctx.beginPath();
    for(let i=0;i<62;i+=sceneryStep(i)) {
      const y=(i*137+t*(740+i%5*30))%756-32;
      const x=(i*359)%1800-130-y*.22;
      ctx.moveTo(x,y);ctx.lineTo(x-5,y+22);
    }
    ctx.strokeStyle='#a6dcff60';ctx.lineWidth=1.6;ctx.stroke();
  } else {
    ctx.globalAlpha=.68+.22*Math.sin(t*2.2);
    stageLight(1250,255,192,'#ffdb69cf');
    for(let i=0;i<32;i+=sceneryStep(i)) {
      const u=(i*.618+t*.10)%1;
      const x=i*683%1680-190+32*Math.sin(TAU*u+i);
      const y=550-500*u;
      ctx.globalAlpha=Math.sin(u*Math.PI)**2;
      line(x-2,y,x+2,y-3,3,'#fff1a1');
    }
  }
  ctx.restore();
}
function pollenRange(p,o,tint) {
  const r=p.pollen,s=pollenSpec;
  const near=Math.abs(r.x-o.x)<=s.core && o.y<=s.height;
  const c=near?'#ffd04f':tint;
  ctx.save();ctx.translate(r.x,floorY-3);
  ctx.lineCap='round';
  line(-s.radius,0,s.radius,0,8,'#08243bac');
  line(-s.radius,0,s.radius,0,3,c);
  line(-s.core,0,s.core,0,6,'#ffe488');
  for(const k of [-1,1]) {
    line(k*s.radius,0,k*s.radius,-12,4,c);
    line(k*s.core,0,k*s.core,-8,4,'#fff9c9');
  }
  ctx.restore();
}
function pollenFlight(r,o,c) {
  const s=pollenSpec;
  const motion=!reduceWharfMotion.matches;
  const t=motion?r.elapsed:0;
  const gap=Math.abs(r.x-o.x);
  const hot=gap<=s.core && o.y<=s.height;
  const color=hot?'#ffbf27':c;
  const spread=clamp(1-gap/s.radius,0,1);
  ctx.save();ctx.translate(r.x,floorY-r.y);
  glow(0,0,64+spread*25,color+'cb');
  for(let j=0;j<18;j+=sceneryStep(j)) {
    const f=(j*.618+t*1.85)%1;
    const a=2.4*j+t*7,h=20+f*32;
    const x=-r.dir*f*Math.min(132,Math.abs(r.x-r.start))+Math.cos(a)*h;
    const y=Math.sin(a)*h;
    const l=(1-f)*5+1;
    line(x-l,y,x+l,y,l,j%3?'#ffda54':'#fffce3');
    line(x,y-l,x,y+l,l*.65,'#fffde9');
  }
  if (r.primed) {
    // Time until the automatic burst, including in reduced-motion mode.
    ctx.beginPath();ctx.arc(0,0,47,0,TAU);
    ctx.lineWidth=6;ctx.strokeStyle='#122343ba';ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,47,-TAU/4,TAU*(.75-r.timer/s.delay));
    ctx.lineWidth=4;ctx.strokeStyle=hot?'#ffed78':'#fffaf0';ctx.stroke();
  }
  ctx.rotate(t*2*r.dir);
  lotusBud(c,spread,hot);
  ctx.restore();
}
const hornSwipe=new Path2D('M0 0Q38 -2 75 -46L60 -24L87 -39Q55 4 0 11Z');
function antlerTell(p,c) {
  const u=clamp(p.time/antlerSpec.wind,0,1);
  const reach=Math.min(antlerSpec.range,p.dir===1?1280-p.x:p.x);
  ctx.save();ctx.translate(p.x,floorY-4);ctx.scale(p.dir,1);
  ctx.fillStyle=c+'47';ctx.fillRect(0,-antlerSpec.height,reach,antlerSpec.height);
  line(0,0,reach,0,6,'#36181b');line(0,0,reach*u,0,4,'#ffdf8c');
  line(reach,0,reach,-antlerSpec.height,4,'#fff1ab');
  // Two converging pointers distinguish the grab from an ordinary strike.
  for(const sign of [-1,1]){
    const x=reach*.5+sign*(15+42*(1-u));
    line(x,-14,x-10*sign,-24,5,c);line(x,-34,x-10*sign,-24,5,c);
  }
  ctx.restore();
}
function antlerThrow(p,o,c) {
  const r=p.grapple,u=r.progress;
  ctx.save();
  // The landing spot stays pinned even while the beetle changes sides.
  const x=r.endX;
  ctx.translate(x,floorY-3);
  ctx.beginPath();ctx.ellipse(0,0,70-27*u,10,0,0,TAU);
  ctx.lineWidth=4;ctx.strokeStyle='#ffe787';ctx.stroke();
  line(-14,-6,14,6,4,c);line(-14,6,14,-6,4,c);
  ctx.restore();
  ctx.save();
  ctx.translate(o.x,floorY-o.y-43);
  ctx.scale(r.dir,1);
  ctx.rotate(-Math.PI*u);
  for (let i=0;i<2;i++) {
    ctx.save();ctx.scale(i?1:-1,1);
    ctx.fillStyle='#ffbf46';ctx.fill(hornSwipe);
    ctx.lineWidth=3;ctx.strokeStyle='#602118';ctx.stroke(hornSwipe);
    line(10,4,45,-6,3,'#fff9b9');
    ctx.restore();
  }
  ctx.restore();
}
function gardenImpact(effect,u,c) {
  const {type,seed}=effect;
  const pollen=type.startsWith('pollen');
  const hot=type==='pollenGold' || type==='antlerSlam';
  const burst=hot || type==='pollenPop' || type==='pollenBurst';
  const wind=type.endsWith('Wind');
  const f=wind ? 1-u:1-(1-u)**3;
  const reach=burst ? pollenSpec.radius:62;
  const radius=f*reach;
  if (burst) {
    ctx.beginPath();ctx.ellipse(0,0,radius,pollen?radius*.84:radius*.32,0,0,TAU);
    ctx.lineWidth=6*(1-u)+1;ctx.strokeStyle=hot?'#ffdc56':'#fffbd7';ctx.stroke();
  }
  glow(0,0,(burst?97:53)*(1-u)+7,hot?'#ffcc61dd':c+'b4');
  for(let i=0;i<12;i+=sceneryStep(i)) {
    const a=i*TAU/12+seed;
    const dist=radius*(1+.19*Math.sin(23*i));
    ctx.save();ctx.translate(dist*Math.cos(a),dist*Math.sin(a)+(wind?0:u*u*54));
    ctx.rotate(a+Math.PI/2+u*.6);
    if (pollen) {
      const size=(burst ? .92:.48)*(1-.6*u);
      ctx.scale(size,size);
      ctx.fillStyle=i%2?hot?'#ffc539':c:'#fff5a8';ctx.fill(lotusPetal);
      ctx.fillStyle='#fff';ctx.fill(lotusVein);
    } else {
      line(0,0,0,-(hot?44:22)*(1-u),5,i%2?c:'#fff195');
    }
    ctx.restore();
  }
}
function gardenWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  const lake=stage==='lotus';
  ctx.save();ctx.translate(-dx,0);
  ctx.globalAlpha=.46+.12*Math.sin(t*1.9);
  if(lake)stageLight(790,68,152,'#93eeffb3');
  else stageLight(640,270,242,'#ffb3409e');
  for (let i=0;i<25;i+=sceneryStep(i)) {
    const phase=t*.095+i*.618;
    const u=phase%1;
    const x=i*379%1800-260+36*Math.sin(i+TAU*u);
    const y=lake?130+i*131%390+36*Math.cos(i+TAU*u):535-482*u;
    ctx.globalAlpha=Math.sin(Math.PI*u)**2;
    if (lake) {
      const size=2.5+1.5*Math.sin(6*t+i);
      line(x-1,y,x+1,y,3*size,'#b0ff693f');
      line(x-1,y,x+1,y,size,'#eeff9b');
    } else {
      ctx.beginPath();ctx.ellipse(x,y,2.4,5,3*u+i,0,TAU);
      ctx.fillStyle=i%2?'#fff9cb':'#ffdd64';ctx.fill();
    }
  }
  if(lake)for(let i=0;i<18;i+=sceneryStep(i)){
    const x=789+111*Math.sin(i*4.2)+18*Math.sin(i+t*2),y=453+6*i;
    ctx.globalAlpha=.32+.3*Math.sin(3*t+i);
    line(x-6,y,x+9+8*Math.sin(i+t),y,2,'#ceffff');
  }
  ctx.restore();
}
// Cut glass shares a silhouette across the cast, projectile and impact chips.
// The bright ridge stays on one edge as the prism tumbles.
const facetOutline=new Path2D('M-40 0L-13 -24H16L40 0L13 24H-16Z');
const facetTop=new Path2D('M-40 0L-13 -24H16L-5 0Z');
const facetSide=new Path2D('M-5 0L16 -24L40 0L13 24Z');
const facetBottom=new Path2D('M-40 0H-5L13 24H-16Z');
const facetEdge=new Path2D('M-30 -3L-12 -20H7L-10 -13Z');
function cutCrystal(tint,gold=false) {
  ctx.lineJoin='round';
  ctx.fillStyle=gold?'#ffca41':tint;ctx.fill(facetOutline);
  ctx.fillStyle='#fff9';ctx.fill(facetTop);
  ctx.fillStyle=gold?'#ff853c':'#8029c4';ctx.fill(facetBottom);
  ctx.fillStyle=gold?'#f49217':'#702aaea6';ctx.fill(facetSide);
  ctx.fillStyle='#fff';ctx.fill(facetEdge);
  ctx.strokeStyle=gold?'#5c190f':'#2a1049';ctx.lineWidth=7;ctx.stroke(facetOutline);
  ctx.strokeStyle=gold?'#fff59c':'#ffecff';ctx.lineWidth=3;ctx.stroke(facetOutline);
  line(-5,0,37,0,2.5,'#fffbd9');
  line(-5,0,14,22,2,'#fffb');
}
function prismFlight(p,tint) {
  const r=p.prism,gold=r.boosted,c=gold?'#ffbf27':tint;
  const sign=r.dir;
  const length=Math.min(147,Math.abs(r.x-(r.returning?r.turn:r.start)));
  ctx.save();
  ctx.translate(r.x,floorY-r.y);
  ctx.scale(sign,1);
  if (length>3) {
    for (let j=-1;j<=1;j++) {
      ctx.beginPath();
      ctx.moveTo(-length,16*j);
      ctx.quadraticCurveTo(-length*.6,j*35*Math.cos(15*r.elapsed),0,0);
      ctx.lineWidth=j===0?10:4;ctx.strokeStyle=j===0?c+'ac':'#fff2ffb0';ctx.stroke();
    }
    for (let i=0;i<6;i+=sceneryStep(i)) {
      const u=(r.elapsed*3+i*.17)%1;
      const x=-u*length,y=(i%2===0?1:-1)*(11+12*Math.sin(i+u*6));
      line(x,y,x-9,y,5-u*3,i%2?'#fff':c);
    }
  }
  glow(0,0,gold?93:76,c+'cc');
  if (gold || p.prismReady) {
    ctx.save();ctx.rotate(-r.elapsed*6);
    for (let n=0;n<4;n++) {
      ctx.rotate(Math.PI/2);
      ctx.beginPath();ctx.arc(0,0,46,.2,1.14);
      ctx.lineWidth=8;ctx.strokeStyle=gold?'#ff7c16':'#602995';ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle=gold?'#fff6a9':'#ffdc60';ctx.stroke();
      if (gold) {
        line(52,0,66,0,6,'#ffe673');
        line(58,-6,58,6,3,'#fff');
      }
    }
    ctx.restore();
  }
  ctx.rotate((reduceWharfMotion.matches ? .05:r.elapsed*8)*(r.returning?-1:1));
  cutCrystal(c,gold);
  ctx.restore();
}
function prismTell(p,tint) {
  const r=p.prism,x=r?.turn??clamp(p.x+p.dir*prismSpec.reach,30,1250);
  if (r?.returning) return;
  const c=r?.boosted?'#ffd144':p.prismReady?'#fff7af':tint;
  ctx.save();ctx.translate(x,floorY-prismSpec.y);ctx.scale(p.dir,1);
  ctx.lineCap='round';
  // The hooked arrow points back to the caster at the turn.
  ctx.beginPath();ctx.moveTo(-31,-47);ctx.bezierCurveTo(38,-47,38,47,-31,47);
  ctx.lineWidth=8;ctx.strokeStyle='#140c39b8';ctx.stroke();
  ctx.lineWidth=3.5;ctx.strokeStyle=c;ctx.stroke();
  line(-32,47,-17,34,4,c);line(-32,47,-17,60,4,c);
  ctx.restore();
}
// Roll by distance travelled. The contact point is one radius below the hub.
// The shell art remains legible at reduced motion and at the low pixel tier.
function rollingShell(p,sheet,tint) {
  const r=p.shell,gold=r.boosted,c=gold?'#ffce4d':tint;
  ctx.save();ctx.translate(0,-48);
  glow(0,0,74,c+'b2');
  for (let i=0;i<5;i++) {
    const x=(r.travel*.22+i*21)%64, y=-30+i*14;
    line(-27-x,y,-55-x,y,2+i%2*2,i%2?'#efffff':c);
  }
  ctx.rotate(reduceWharfMotion.matches?0:r.travel/76);
  ctx.beginPath();ctx.arc(0,0,48,0,TAU);
  ctx.fillStyle='#082834';ctx.fill();
  ctx.save();ctx.clip();
  ctx.drawImage(sheet,384,1536,384,384,-72,-96,144,144);
  ctx.restore();
  ctx.lineJoin='round';
  for (let j=0;j<10;j++) {
    ctx.rotate(TAU/10);
    ctx.beginPath();ctx.moveTo(36,-13);ctx.lineTo(54,-5);ctx.lineTo(45,15);ctx.lineTo(36,7);ctx.closePath();
    ctx.fillStyle=j%2?'#0b2335':'#1e4351';ctx.fill();
    ctx.lineWidth=1.4;ctx.strokeStyle=c;ctx.stroke();
    line(43,-8,50,-5,2.6,'#fff');
    line(50,-5,45,7,3,c);
  }
  ctx.restore();
}
function shellTell(p,tint) {
  const r=p.shell,s=shellSpec;
  const remaining=s.advance-(r?.travel||0);
  const reach=Math.min(p.dir>0?1280-p.x:p.x,remaining+s.range);
  const color=r?.boosted?'#ffcb45':tint;
  ctx.save();ctx.translate(p.x,floorY-4);ctx.scale(p.dir,1);
  line(0,0,reach,0,7,'#042437bd');line(0,0,reach,0,3,color);
  for (let x=94;x<reach;x+=88) {
    const c=x+(r?.travel||0)>=s.boostAt+s.range?'#ffe68a':color;
    line(x,-28,x+11,-16,4,c);line(x,-4,x+11,-16,4,c);
  }
  ctx.restore();
}
function crystalImpact(effect,u,tint) {
  const {type,seed}=effect;
  const hot=type==='prismBoost'||type==='shellReady'||type==='shellGold';
  const c=hot?'#ffcf34':tint;
  const wind=type==='prismWind'||type==='shellWind',f=wind?1-u:1-(1-u)**3;
  glow(0,0,70*(1-u)+25,c+'c0');
  for (let i=0;i<9;i+=sceneryStep(i)) {
    const a=i*TAU/9+seed;
    const v=f*(88+32*Math.sin(i*19+seed));
    const x=Math.cos(a)*v,y=Math.sin(a)*v+(wind?0:u*u*52);
    ctx.save();ctx.translate(x,y);ctx.rotate(a+u*4);
    const w=(.12+.1*(i%3))*(1-u*.75);
    ctx.scale(w,w*.8);cutCrystal(c,hot);ctx.restore();
  }
}
// Match the painted highlights on the fighters’ portraits.
// Cache silhouettes once. The projectile pose is driven by simulation progress.
const chiliBody=new Path2D('M-29 -6C-31 -22 -16 -28 -4 -17C9 -4 14 7 33 5Q41 4 34 10C12 29 -25 20 -29 -6Z');
const chiliCalyx=new Path2D('M-31 0Q-40 -17 -28 -22Q-38 -33 -25 -41L-21 -36Q-31 -31 -21 -22Q-10 -26 -5 -16L-15 -16L-9 -6L-21 -10L-21 -1L-26 -6Z');
const chiliShine=new Path2D('M-15 -13Q-8 -16 5 2Q-8 -8 -15 -9Z');
const flarePetal=new Path2D('M0 1C-19 -13 -26 -37 -13 -65Q-13 -49 -5 -45Q-9 -78 11 -97Q5 -73 15 -50Q21 -54 23 -64C33 -40 21 -10 0 1Z');
const wokBowl=new Path2D('M-34 0Q-25 24 0 24Q25 24 34 0Z');
const wokGleam=new Path2D('M-26 5Q-20 18 -3 20Q-16 14 -17 7Z');
function kitchenFill(path,fill,edge,width=3) {
  ctx.fillStyle=fill;ctx.fill(path);
  if (edge) {ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke(path);}
}
function chili(hot,tint) {
  ctx.lineJoin='round';
  kitchenFill(chiliBody,hot?'#ffbd19':'#fa2924','#441021',4);
  kitchenFill(chiliBody,'#0000',hot?'#fff6a0':tint,1.5);
  kitchenFill(chiliCalyx,'#6ce65a','#16432f');
  kitchenFill(chiliShine,'#fff5ce');
  ctx.beginPath();ctx.moveTo(-20,2);ctx.quadraticCurveTo(-3,20,26,10);
  ctx.lineWidth=4;ctx.strokeStyle=hot?'#ff7618':'#b40f27';ctx.stroke();
}
function pepperFlight(r,tint) {
  const hot=r.boosted,u=r.progress,c=hot?'#ffcd32':tint;
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  glow(0,0,hot?104:71,c+'db');
  // Sample the parabola behind the fruit so the embers climb and fall with it.
  for (let i=1;i<=9;i+=sceneryStep(i)) {
    const v=u-i*.021;
    if (v<0) break;
    const x=(r.end-r.start)*r.dir*(v-u),y=r.y-(1-v)*(135+650*v);
    ctx.globalAlpha=1-.08*i;
    ctx.fillStyle=i%2?c:'#fff0a1';
    ctx.beginPath();ctx.arc(x,y+7*Math.sin(i+u*18),(hot?15:9)*(1-.09*i),0,TAU);ctx.fill();
  }
  ctx.globalAlpha=1;
  if (hot) {
    ctx.save();ctx.rotate(u*TAU*2);
    for (let j=0;j<3;j++) {
      ctx.rotate(TAU/3);
      ctx.beginPath();ctx.arc(0,0,41,.1,1.7);
      ctx.strokeStyle='#ff8220';ctx.lineWidth=9;ctx.stroke();
      ctx.strokeStyle='#fff4ab';ctx.lineWidth=4;ctx.stroke();
    }
    ctx.restore();
  }
  ctx.rotate(u*TAU*1.5-.55);chili(hot,c);
  ctx.restore();
}
function chefWok(p,frame,c) {
  const special=p.action==='special',s=wokSpec;
  const f=clamp((p.time-s.wind+.085)/.24,0,1);
  const angle=special?frame===16?-.45:frame===19?-.17:-.39-.49*f:
    frame===13 || frame===6?-.46:frame===15?-.65:-.16;
  ctx.rotate(angle);
  ctx.lineCap='round';
  line(0,0,33,0,8,'#201c32');line(1,-.4,32,-.4,4,'#c56a22');
  line(7,-2,20,-2,1.6,'#ffe7aa');
  ctx.translate(56,0);
  if (special && (frame===17 || frame===18)) {
    glow(0,0,54,c+'bb');
    for (let j=-2;j<=2;j++) {
      ctx.save();ctx.translate(j*10,1-4*Math.cos(j)-Math.sin(f*Math.PI)*(40-3*j*j));
      ctx.rotate(j+f*5);
      ctx.fillStyle=['#65ff51','#ffd642','#fa5134','#f8efd8','#91f753'][j+2];
      ctx.fillRect(-3,-5,6,10);ctx.restore();
    }
  }
  kitchenFill(wokBowl,'#34486b','#101424');
  kitchenFill(wokGleam,'#a7d9ef');
  ctx.beginPath();ctx.ellipse(0,0,34,6,0,0,TAU);
  ctx.fillStyle='#0f1830';ctx.fill();
  ctx.strokeStyle='#e6f6ff';ctx.lineWidth=2;ctx.stroke();
  line(-28,-1,-20,1,2,c);
}
function kitchenTell(p,c) {
  if (p.hero.ability==='pepper') {
    const r=p.pepper,s=pepperSpec,x=r?.end??pepperX(p.x,p.dir);
    const hot=r?.boosted,tint=hot?'#ffd236':c;
    ctx.save();ctx.translate(x,floorY);
    if (!r) {
      const start=clamp(p.x+p.dir*s.offset,70,1210);
      for (let j=1;j<14;j++) {
        const v=j/14,dx=(start-x)*(1-v),y=-(1-v)*(135+650*v);
        line(dx-3,y,dx+3,y,5,'#fff0bd');
      }
    }
    // These ticks stay at the actual damage limits even when the centre
    // is clamped against a wall. The inner ring counts down to impact.
    const radius=s.radius;
    ctx.beginPath();ctx.ellipse(0,0,radius,22,0,0,TAU);
    ctx.fillStyle=tint+'40';ctx.fill();
    ctx.strokeStyle='#24122c';ctx.lineWidth=7;ctx.stroke();
    ctx.strokeStyle=tint;ctx.lineWidth=4;ctx.stroke();
    for (const side of [-1,1]) {
      line(side*radius,-17,side*radius,9,5,'#fff7bd');
      if (hot) line(side*(radius-11),-13,side*(radius-11),6,5,'#fff7bd');
    }
    const left=1-(r?.progress??0);
    ctx.beginPath();ctx.ellipse(0,0,8+(radius-16)*left,3+13*left,0,0,TAU);
    ctx.strokeStyle='#fff4c7';ctx.lineWidth=3;ctx.stroke();
    ctx.restore();
  } else {
    const s=wokSpec;
    ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
    const reach=s.range+s.advance*(1-clamp((p.time-s.start)/(s.wind-s.start),0,1));
    line(0,0,reach,0,5,c);
    for (let j=0;j<3;j++) {
      const x=reach-j*26;
      line(x-13,-24,x,-12,4,c);line(x,-12,x-13,0,4,c);
    }
    ctx.restore();
  }
}
function kitchenImpact({type,seed,dir},u,c) {
  if (type.endsWith('Wind')) return;
  const burst=type==='pepperBurst' || type==='pepperGold';
  const hot=type==='pepperGold' || type==='pepperBoost' || type==='wokBreak';
  const tint=hot?'#ffcd37':c,f=u*(2-u);
  if (burst) {
    const wave=.78+.36*Math.sin(f*Math.PI);
    glow(0,-55,155,tint+'da');
    for (let i=-2;i<=2;i++) {
      ctx.save();ctx.translate(i*47,0);
      ctx.rotate(i*.22+.06*Math.sin(u*21+i));
      ctx.scale(1.1-.45*u,(1.55-.16*Math.abs(i))*wave*(1-u));
      kitchenFill(flarePetal,hot?'#ff8221':'#ee3420','#4b132e',2.5);
      ctx.scale(.62,.74);kitchenFill(flarePetal,hot?'#fffabe':'#ffcb49');ctx.restore();
    }
  } else if (type==='wokSwing') {
    ctx.save();ctx.scale(dir,1);ctx.translate(-45,-1);
    const end=.68-Math.min(1,u*3)*2.1;
    ctx.beginPath();ctx.arc(0,0,135,end,end+1.75);
    ctx.arc(0,0,108,end+1.75,end,true);ctx.closePath();
    ctx.fillStyle=c+'b5';ctx.fill();ctx.strokeStyle='#fff9df';ctx.lineWidth=3;ctx.stroke();
    ctx.restore();
    return;
  } else glow(0,0,hot?93:57,tint+'cc');
  const step=type==='wokStep',r=f*(burst?165:step?52:82);
  for (let i=0;i<12;i+=sceneryStep(i)) {
    const a=i*TAU/12+seed,dx=r*Math.cos(a),dy=r*Math.sin(a);
    const x=step?dx-dir*r*2:dx,y=burst?-Math.abs(dy)-25:step?-Math.abs(dy):dy;
    ctx.save();ctx.translate(x,y);ctx.rotate(i+u*9);
    ctx.fillStyle=i%2?tint:'#fff6ce';ctx.fillRect(-3,-7,6,14);ctx.restore();
  }
}
// A clockwork rabbit. Animate the key, ears and feet from elapsed fight time.
const toyStar=new Path2D('M0 -13L3 -4L13 -4L5 2L8 12L0 6L-8 12L-5 2L-13 -4L-3 -4Z');
const toyGlove=new Path2D('M-25 -23Q-11 -38 15 -35Q39 -33 41 -8L39 12Q34 32 12 32L-20 26Q-41 23 -33 8Q-42 1 -25 -23Z');
const gloveShine=new Path2D('M-19 -20Q6 -39 26 -24L31 -14Q5 -23 -19 -13Z');
function toyEllipse(x,y,w,h,rot,fill,edge='#271939') {
  ctx.beginPath();ctx.ellipse(x,y,w,h,rot,0,TAU);
  ctx.fillStyle=fill;ctx.fill();
  if (edge) {ctx.lineWidth=3;ctx.strokeStyle=edge;ctx.stroke();}
}
function clockBunny(t,swing,c) {
  ctx.save();
  ctx.lineCap='round';
  const gold='#ffd662',cream='#fff7e5';
  glow(0,-35,87,c+'c7');
  // Brass winding key and pompom behind the haunches.
  line(-16,-24,-34,-48,6,'#381736');line(-16,-24,-34,-48,3,gold);
  ctx.save();ctx.translate(-34,-48);ctx.rotate(-.68);
  ctx.scale(Math.max(.16,Math.abs(Math.cos(t*28))),1);
  for (const side of [-1,1]) toyEllipse(side*7,0,7,7,0,'#592a4c',gold);
  ctx.restore();
  toyEllipse(-29,-17,10,10,0,cream);
  toyEllipse(-6,-22,24,18,.12,cream);
  toyEllipse(-11,-10,16,10,.1,c);
  toyEllipse(-6-swing*13,-6,14,6,-.24*swing,cream);
  toyEllipse(17+swing*6,-13-swing*6,11,7,-.4*swing,cream);
  for (const i of [-1,1]) {
    const a=i*.29-.38-.43*swing;
    const x=9+Math.sin(a)*24,y=-50-Math.cos(a)*23;
    toyEllipse(x,y,8,24,a,cream);
    toyEllipse(x,y,3,17,a,'#ff7998',null);
  }
  toyEllipse(10,-32,16,7,0,c);
  toyEllipse(13,-48,23,19,.04,cream);
  toyEllipse(20,-50,4,6,0,'#301e42',null);
  toyEllipse(21,-52,1.6,2,0,'white',null);
  toyEllipse(32,-44,4,3,0,'#271939',null);
  toyEllipse(10,-43,5,3,0,'#ff99ad',null);
  toyEllipse(0,-29,5,5,0,gold);
  ctx.restore();
}
function bunnyFlight(r,c) {
  const u=r.progress,bright=r.phase===2,edge=bright?'#ffdb58':c;
  ctx.save();ctx.translate(r.x,floorY);ctx.scale(r.dir,1);
  toyEllipse(0,0,32-r.y*.08,6,0,'#0d12258a',null);
  ctx.translate(0,-r.y-34);
  ctx.rotate((2*u-1)*.27);
  if (bright) {
    for (let i=0;i<3;i++) {
      ctx.save();ctx.translate(-44-i*18,Math.sin(i+u*9)*15);
      ctx.rotate(u*8+i);ctx.fillStyle=i%2?'#fff':edge;ctx.fill(toyStar);ctx.restore();
    }
  }
  ctx.translate(0,34);
  clockBunny(r.elapsed,Math.sin(Math.PI*u),edge);
  ctx.restore();
}
// Both endpoints follow the fighter and the collision glove, including recoil.
function springFlight(p,c) {
  const r=p.spring,[hx,hy]=hands[p.hero.id][18];
  const grip=(hx-75-.08*Math.sin(p.time/springSpec.end*TAU-Math.PI*.5)*(hy-148))*1.56;
  const x0=p.x+r.dir*grip,y0=floorY-p.y+(hy-148)*1.56;
  const dx=(r.x-x0)*r.dir,dy=floorY-r.y-y0;
  const width=Math.hypot(dx,dy),active=!r.returning,edge=r.boosted?'#ffdb58':c;
  ctx.save();ctx.translate(x0,y0);ctx.scale(r.dir,1);
  ctx.rotate(Math.atan2(dy,dx));
  if (dx>15) {
    const pitch=width/13;
    ctx.beginPath();ctx.moveTo(0,0);
    for (let i=1;i<=13;i++) {
      const x=i*pitch;
      ctx.bezierCurveTo(x+9,-51,x-pitch-9,51,x,0);
    }
    ctx.lineCap='round';
    ctx.lineWidth=10;ctx.strokeStyle='#16213c';ctx.stroke();
    ctx.lineWidth=5;ctx.strokeStyle=active?edge:'#9296ad';ctx.stroke();
    ctx.lineWidth=1.8;ctx.strokeStyle=active?'#fffaec':'#c4c6cd';ctx.stroke();
  }
  ctx.restore();
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  if (active) glow(0,0,80,edge);
  else ctx.globalAlpha=.76;
  ctx.lineWidth=5;ctx.strokeStyle='#191832';ctx.stroke(toyGlove);
  ctx.fillStyle=active?edge:'#7d879c';ctx.fill(toyGlove);
  ctx.fillStyle='#ebffffa6';ctx.fill(gloveShine);
  line(-28,-23,-28,23,22,'#211528');line(-28,-22,-28,22,14,'#d78329');
  line(-28,-19,-28,-5,12,'#ffe59c');
  ctx.fillStyle=active?'#212245':'#444a66';ctx.fill(toyStar);
  ctx.restore();
}
function toyboxTell(p,c) {
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  if (p.hero.ability==='bunny') {
    const s=bunnySpec;
    for (const second of [false,true]) {
      const x0=second?s.offset+s.first:s.offset;
      const n=second?16:10;
      for (let j=0;j<=n;j++) {
        const u=j/n,x=x0+(second?s.second:s.first)*u;
        const y=-4*u*(1-u)*(second?s.high:s.low);
        line(x-4,y,x+4,y,5,second?'#ffda68':c);
      }
    }
    line(s.offset+s.first,-18,s.offset+s.first,7,5,'#ffefda');
  } else {
    const s=springSpec;
    for (let x=s.offset;x<s.reach;x+=31) {
      line(x,-s.y,x+14,-s.y,5,x<s.boostAt?c:'#ffdb58');
    }
    line(s.boostAt,-s.y-14,s.boostAt,-s.y+14,6,'#ffdb58');
  }
  ctx.restore();
}
function toyboxImpact({type,seed},u,c) {
  if (type.endsWith('Wind') || type==='springBack') return;
  const hit=type.endsWith('Hit') || type.endsWith('Gold');
  const gold=type==='bunnyHop' || type==='springReady' || type.endsWith('Gold');
  const tint=gold?'#ffdb58':c;
  const f=u*(2-u),r=f*(hit?126:77);
  glow(0,0,hit?100:64,tint);
  for (let j=0;j<10;j++) {
    const a=TAU*j/10+seed,x=Math.cos(a)*r,y=Math.sin(a)*r;
    ctx.save();
    ctx.translate(x,type==='bunnyHop' || type==='bunnyGo'?-Math.abs(y):y);
    ctx.rotate(a+6*u);ctx.fillStyle=j%2?tint:'#fff5cd';
    if (hit || j%3===0) ctx.fill(toyStar);
    else ctx.fillRect(-4,-7,8,14);
    ctx.restore();
  }
}
// The swarm flaps around one collision centre. Keep the leading bat level.
const nocturneWing=new Path2D('M0 0Q11 -21 33 -17Q24 -12 27 -2Q17 -7 15 4Q8 0 3 9Z');
const nocturneStone=new Path2D('M-41 -10L-25 -34L9 -40L35 -23L43 9L23 31L-9 40L-32 25Z');
const stoneFacet=new Path2D('M-41 -10L-25 -34L9 -40L35 -23L15 -25L-7 -5L-26 -9L-32 25Z');
const stoneRune=new Path2D('M-16 -33L-6 -17L14 -13L2 1L11 22L0 34M2 1L-20 4L-26 17M14 -13L31 -18');
function nightBat(x,y,t,size,c) {
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.strokeStyle=c;ctx.fillStyle='#210b29';ctx.lineWidth=3;
  const flap=.21+.91*Math.sin(t*27);
  for (const sign of [-1,1]) {
    ctx.save();ctx.scale(sign,flap);ctx.fill(nocturneWing);ctx.stroke(nocturneWing);ctx.restore();
  }
  ctx.beginPath();ctx.ellipse(0,0,6,10,0,0,TAU);ctx.fill();
  line(-3,-3,4,-3,3,'#ffda87');
  ctx.restore();
}
function flockFlight(r,c) {
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  glow(0,0,92,c+'de');
  for (let j=5;j>=0;j--) {
    const y=j?Math.sin(j*2.4+r.elapsed*13)*(24+5*j):0;
    const x=j?25-j*14:24;
    line(x-44,y,x,y,5,c+'bc');
    nightBat(x,y,r.elapsed+j*.16,j ? .63:1,c);
  }
  ctx.restore();
}
function vaultStone(t,c) {
  ctx.save();ctx.rotate(t*9);
  glow(0,0,78,c);
  ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle=c;ctx.stroke(nocturneStone);
  ctx.fillStyle='#1c1d35';ctx.fill(nocturneStone);
  ctx.fillStyle='#68758b';ctx.fill(stoneFacet);
  ctx.lineWidth=6;ctx.stroke(stoneRune);
  ctx.lineWidth=2;ctx.strokeStyle='#fffbe5';ctx.stroke(stoneRune);
  ctx.restore();
}
function vaultFlight(r,c) {
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  ctx.rotate(Math.atan2(1200*r.progress-430,Math.abs(r.end-r.start)));
  for (let i=-1;i<=1;i++) line(-89+i*16,i*23,0,i*14,9,c+'a2');
  vaultStone(r.elapsed,c);
  ctx.restore();
}
function nocturneTell(p,c) {
  ctx.save();ctx.translate(0,floorY);
  if (p.hero.ability==='flock') {
    const end=clamp(p.x+p.dir*flockSpec.reach,30,1250);
    for (let dx=80;dx<Math.abs(end-p.x);dx+=39) {
      const x=p.x+p.dir*dx;
      line(x,-flockSpec.y,x+p.dir*16,-flockSpec.y,4,c+'ce');
    }
  } else {
    const r=p.rock || vaultPath(p.x,p.dir);
    for (let j=1;j<20;j++) {
      const u=j/20;
      if (u<=r.progress) continue;
      const x=r.start+(r.end-r.start)*u,y=-(1-u)*(170+600*u);
      line(x-3,y,x+3,y,5,c);
    }
    const lo=Math.max(0,r.end-vaultSpec.ground),hi=Math.min(1280,r.end+vaultSpec.ground);
    line(lo,0,hi,0,14,'#10243a');line(lo,0,hi,0,7,c);
    line(lo,3,lo,-19,5,c);line(hi,3,hi,-19,5,c);
    line(r.end,-17,r.end,8,7,'#fffce2');
  }
  ctx.restore();
}
function nocturneImpact({type},u,c) {
  if (type==='flockWind' || type==='vaultWind') return;
  const f=u*(2-u);
  if (type==='flockHeal') {
    for (let i=-1;i<=1;i++) {
      const x=i*56,y=-f*84+Math.abs(i)*33;
      line(x-13,y,x+13,y,9,'#75ffb8');line(x,y-13,x,y+13,9,'#75ffb8');
    }
    return;
  }
  const bats=type.startsWith('flock'),floor=type==='vaultShatter'||type==='vaultSplash';
  const radius=f*(floor?vaultSpec.ground:90);
  glow(0,0,84,c);
  for (let i=0;i<10;i++) {
    const a=TAU*i/10,x=Math.cos(a)*radius,y=Math.sin(a)*radius;
    if (bats && i%2===0) nightBat(x,y,u+i,.7,c);
    else {
      const h=floor?-Math.abs(y)*(1.7-u):y;
      line(x,h,x*.74,h*.72,7,i%3?c:'#fff9bc');
    }
  }
}
// Street fighters. The bright edge is live, dull spilled paint is harmless.
const paintStar=new Path2D('M0 -25L6 -7L28 -6L11 6L15 25L0 14L-16 24L-10 5L-27 -7L-6 -7Z');
const gloveWake=new Path2D('M-52 68Q70 68 32 -141Q119 13 2 88L14 67Z');
function streetTell(p,c) {
  const spray=p.hero.ability==='graffiti';
  const s=spray?graffitiSpec:uppercutSpec;
  const reach=spray ? s.reach:s.range+s.advance*clamp((s.wind-p.time)/(s.wind-s.start),0,1);
  const width=Math.min(reach,p.dir>0?1210-p.x:p.x-70);
  const u=clamp(p.time/s.wind,0,1);
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  line(0,1,width,1,11,'#160c28');
  line(0,1,width,1,5,c);
  line(0,1,width*u,1,5,'#fff9e5');
  line(width,-23,width,6,5,c);
  if (spray) {
    // Fixed preview shows where the paint can make contact at release.
    for (let x=0;x<width-13;x+=28) line(x,-s.height,x+12,-s.height,3,c+'cf');
    for (let i=0;i<4;i++) {
      const x=width*((u+i)*.25);
      line(x-8,-20,x,-11,4,c);line(x,-11,x-8,-2,4,c);
    }
  } else {
    ctx.translate(width,0);
    const dy=-u*55;
    for (let j=0;j<3;j++) {
      const y=dy-j*36-30;
      line(-31,y+14,-13,y,6,c);line(-13,y,5,y+14,6,c);
    }
    for (let y=143;y<s.height;y+=28) line(0,-y,0,-y-10,3,c+'99');
  }
  ctx.restore();
}
function paintStrip(r,c) {
  const width=Math.abs(r.end-r.start);
  const left=clamp(1-r.elapsed/(r.spent?graffitiSpec.fade:graffitiSpec.life),0,1);
  ctx.save();ctx.translate(r.start,floorY);ctx.scale(r.dir,1);
  if (r.spent) ctx.globalAlpha=.73*left;
  ctx.fillStyle='#260f33';ctx.fillRect(0,-11,width,24);
  ctx.fillStyle=c;ctx.fillRect(0,-7,width,16);
  ctx.lineCap='round';
  for (let x=12;x<width-8;x+=19) {
    const h=x*37%21;
    line(x,-h,x-6,12+h*.5,7,c);
    if (h%3) line(x-9,19+h,x-9,20+h,4,c);
  }
  if (!r.spent) {
    line(0,1,width*left,1,5,'#fffcc6');
    for (let x=32;x<width-15;x+=90) {
      const phase=r.elapsed*3+x;
      glow(x,-12,38,c+'9e');
      const y=-25-(reduceWharfMotion.matches?0:7*Math.sin(phase));
      line(x,y-5,x,y,6,'#fffbd2');
      line(x+9,y-13,x+9,y-10,4,c);
    }
  }
  ctx.restore();
}
// The diminishing bar follows the affected fighter, including in the air.
function paintStatus(p,c) {
  const left=clamp(p.paintTime/graffitiSpec.slow,0,1);
  ctx.save();ctx.translate(p.x,floorY-p.y);
  ctx.lineCap='round';
  line(-51,12,51,12,15,'#180d24');
  line(-51,12,102*left-51,12,9,c);
  for (let i=0;i<6;i++) {
    const x=i*17-42,y=-6-(i*23%17);
    line(x,y,x-3,y+11,6,c);line(x+6,y-8,x+6,y-6,4,'#fff8c8');
  }
  ctx.restore();
}
function streetImpact(effect,u,c) {
  const {type,dir,seed}=effect;
  if (type==='graffitiWind' || type==='uppercutWind') return;
  const boost=type==='uppercutSky',tint=boost?'#ffcf54':c;
  ctx.scale(dir||1,1);
  if (type==='uppercutSwing') {
    ctx.translate(5,-42*u);ctx.rotate(-.28*u);
    ctx.fillStyle=c;ctx.fill(gloveWake);
    ctx.scale(.81,.92);ctx.fillStyle='#fff6c6';ctx.fill(gloveWake);
    return;
  }
  const spray=type.startsWith('graffiti');
  const hit=type==='graffitiHit' || type==='uppercutHit' || boost;
  const size=hit?136:70;
  const f=1-(1-u)*(1-u);
  glow(0,0,hit?116:62,tint+'c9');
  ctx.lineCap='round';
  for (let j=0;j<(hit?15:8);j++) {
    const a=seed+j*2.4,dx=Math.cos(a),dy=Math.sin(a);
    const r=12+f*(size+(37*j%46));
    const x=dx*r,y=spray ? -Math.abs(dy)*r*(1.4-u):type==='uppercutStep'?dy*r*.25:dy*r-70*f;
    line(x,y,x-dx*18,y+(spray?12:-dy*21),spray?6+j%9:4+j%4,j%4?tint:'#fff9c7');
  }
  if (hit) {
    ctx.translate(0,-47*f);ctx.rotate(-.3+u);ctx.scale(1.65-f,1.65-f);
    ctx.lineWidth=4;ctx.strokeStyle='#2d144a';ctx.stroke(paintStar);
    ctx.fillStyle=boost?'#ffe05b':'#fffee3';ctx.fill(paintStar);
  }
}
// Nefra and Sebek. Fixed silhouettes, animated by the simulation clock.
const khopesh=new Path2D('M10 -4L37 -4Q68 -32 95 -8Q83 -12 70 1Q55 15 37 5L10 4Z');
const beetleWing=new Path2D('M-9 -7Q-33 -37 -69 -30Q-62 -8 -9 0Z');
const beetleShell=new Path2D('M-26 0Q-17 -27 9 -19L24 -8L24 8L9 19Q-17 27 -26 0Z');
const fangLine=new Path2D('M-72 -13Q-20 -39 66 -5L45 -5L38 9L31 -8L13 -11L5 6L-3 -13L-21 -12L-29 1L-35 -10Z');
function nileWeapon(p,frame,c) {
  if (p.hero.ability==='scarab' && frame<16 && frame!==13 && frame!==15) {
    ctx.lineJoin='round';
    ctx.strokeStyle='#3b1b11';ctx.lineWidth=3;ctx.stroke(khopesh);
    ctx.fillStyle='#ffb435';ctx.fill(khopesh);
    ctx.beginPath();ctx.moveTo(20,-1);ctx.lineTo(38,-1);
    ctx.quadraticCurveTo(64,-21,86,-11);ctx.lineWidth=3;ctx.strokeStyle='#fff5ad';ctx.stroke();
    line(14,-10,14,10,5,'#422014');line(14,-9,14,9,3,'#ffd276');
    line(44,2,58,0,3,c);
  } else if (frame<16 && attackFor(p)) {
    glow(0,0,28,c+'cb');
  } else if (p.hero.ability==='scarab' && (frame===16 || frame===17)) {
    glow(0,0,38,c);
    ctx.scale(.42,.42);
    scarabBody(c,0);
  }
}
function scarabBody(c,t) {
  const beat=reduceWharfMotion.matches?1:.7+.5*Math.cos(t*38);
  ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#402b28';
  for (const sign of [-1,1]) {
    ctx.save();ctx.scale(1,sign*beat);ctx.fillStyle='#ffc64d';
    ctx.stroke(beetleWing);ctx.fill(beetleWing);
    for (let j=0;j<3;j++) line(-18-j*10,-7-j*2,-36-j*12,-25-j*2,3,'#fffadb');
    ctx.restore();
  }
  ctx.stroke(beetleShell);ctx.fillStyle='#112336';ctx.fill(beetleShell);
  ctx.strokeStyle='#ffe399';ctx.lineWidth=2;ctx.stroke(beetleShell);
  for (const sign of [-1,1]) {
    ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(-6,sign*8,13,5,sign*.2,0,TAU);ctx.fill();
    line(10,sign*13,10,0,2,'#ffe095');
  }
  ctx.fillStyle='#fff9c9';ctx.beginPath();ctx.arc(21,0,7,0,TAU);ctx.fill();
}
function scarabFlight(r,c) {
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  const tint=r.rising?'#ffd454':c;
  // Retrace the actual arc so the trail always points back to the caster.
  for (let j=1;j<=5;j++) {
    const past=r.travel-j*23;
    if (past<scarabSpec.offset) break;
    const dy=r.y-scarabHeight(past);
    line(-j*23,dy,23-j*23,r.y-scarabHeight(past+23),17-j*2,tint+'9e');
  }
  glow(0,0,r.rising?103:72,tint+'d5');
  ctx.rotate(Math.atan2(scarabHeight(r.travel-1)-scarabHeight(r.travel+1),2));
  if (r.rising) {
    ctx.beginPath();ctx.arc(0,0,36,0,TAU);ctx.strokeStyle='#fff9bf';ctx.lineWidth=3;ctx.stroke();
  }
  scarabBody(tint,r.elapsed);
  ctx.restore();
}
function nileTell(p,c) {
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  if (p.hero.ability==='scarab') {
    // Gold marks the rising segment. The final target can still move or block.
    const s=scarabSpec;
    for (let x=s.offset;x<s.reach;x+=24) {
      const y=-scarabHeight(x);
      const up=x>=s.rise && x<=s.peak;
      line(x,y,x+8,-scarabHeight(x+8),up?7:4,up?'#ffe781':c+'c6');
    }
    // The projectile touches a standing target one radius before its centre.
    const near=s.rise+s.radius,far=s.peak+s.radius;
    line(near,0,far,0,6,'#ffce48');
    for (const x of [near,far]) line(x,0,x,-16,5,'#fff09f');
  } else {
    const s=jawsSpec;
    const remaining=clamp((s.wind-p.time)/(s.wind-s.start),0,1);
    const reach=s.range+s.advance*remaining;
    line(0,0,reach,0,10,'#27122098');line(0,0,reach,0,5,c);
    for (const x of [reach-62,reach-31,reach]) {
      line(x-12,-25,x,0,5,c);line(x,0,x+5,-22,5,c);
    }
    if (p.time>=s.start) {
      ctx.translate(70,-p.y-135);
      ctx.scale(.92,.92);
      for (const side of [-1,1]) {
        ctx.save();ctx.scale(1,side);ctx.rotate(-remaining*.64);
        ctx.fillStyle=c+'cc';ctx.fill(fangLine);ctx.restore();
      }
    }
  }
  ctx.restore();
}
function nileImpact(effect,u,c) {
  const {type,dir,seed}=effect;
  if (type==='scarabWind' || type==='jawsWind') return;
  const boost=type==='scarabGold' || type==='jawsFang';
  const tint=boost?'#ffdb62':c;
  ctx.scale(dir || 1,1);
  if (type==='jawsSnap' || type==='jawsFang' || type==='jawsHit') {
    for (const side of [-1,1]) {
      ctx.save();ctx.scale(1.4,side*1.4);ctx.rotate(-.23*u);
      ctx.fillStyle=tint;ctx.fill(fangLine);ctx.restore();
    }
  }
  if (type==='jawsLeap') ctx.scale(1,.42);
  glow(0,0,boost?163:91,tint+'bb');
  const count=boost?14:8;
  for (let j=0;j<count;j++) {
    const a=seed+j*TAU/count, x=Math.cos(a),y=Math.sin(a);
    const r=17+(boost?128:86)*(2*u-u*u);
    line(x*r,y*r,x*(r+25),y*(r+25),4+j%3,j%2?tint:'#fffce2');
  }
}
const spearhead=new Path2D('M55 -11L102 0L55 11L62 0Z');
function thunderSpear(c) {
  line(-38,0,67,0,7,'#162145');
  line(-38,-1,67,-1,3,'#ffcd58');
  for (const x of [-35,-7,8,52]) line(x,-4,x,4,4,'#fff4af');
  ctx.fillStyle=c;ctx.fill(spearhead);
  ctx.strokeStyle='#113856';ctx.lineWidth=2;ctx.stroke(spearhead);
  line(58,0,93,0,3,'white');
}
function thunderMark(p,c) {
  const {mark,wind,radius,core}=javelinSpec;
  const u=clamp((p.time-mark)/(wind-mark),0,1);
  ctx.save();ctx.translate(p.javelinX,floorY);
  ctx.fillStyle='#091931c9';
  ctx.beginPath();ctx.ellipse(0,0,radius,27,0,0,TAU);ctx.fill();
  for (const r of [radius,core]) {
    ctx.beginPath();ctx.ellipse(0,0,r,r===core?16:27,0,0,TAU);
    ctx.strokeStyle=r===core?'#fff8a9':c;ctx.lineWidth=5;ctx.stroke();
    if (r===core) {ctx.fillStyle='#ffce4677';ctx.fill();}
    for (const x of [-r,r]) line(x,0,x,-25-u*52,4,r===core?'#ffdd76':c);
  }
  // Keep the countdown outside the opponent's silhouette.
  ctx.translate(0,-276);
  ctx.fillStyle='#071934ed';
  ctx.beginPath();ctx.arc(0,0,43,0,TAU);ctx.fill();
  ctx.strokeStyle=c;ctx.lineWidth=6;
  ctx.beginPath();ctx.arc(0,0,38,-TAU/4,TAU*(.75-u));ctx.stroke();
  ctx.fillStyle=u>.79?'#ffda59':'#fff';ctx.fill(thunderGlyph);
  ctx.restore();
}
function stompTell(p,c) {
  const ready=p.tempoReady,second=p.tempoQueued && !p.struck;
  if (!ready && !second && p.struck) return;
  const s=second||ready?stompWave:stompSpec;
  const range=Math.min(s.range,p.dir>0?1210-p.x:p.x-70);
  const color=second?'#93ffda':ready?'#ffdb53':c;
  ctx.save();ctx.translate(p.x,floorY+7);
  ctx.save();ctx.scale(p.dir,1);
  line(0,0,range,0,15,'#1d1025ce');
  line(0,0,range,0,5,color);
  line(range,6,range,-s.height,4,color);
  for (let x=60;x<range-15;x+=57) {
    line(x,-13,x+12,0,4,color);line(x+12,0,x,13,4,color);
  }
  ctx.restore();
  if (ready || second) {
    const left=ready?clamp((stompSpec.close-p.time)/(stompSpec.close-stompSpec.open),0,1):1;
    ctx.translate(0,-279);
    ctx.fillStyle='#21152aec';
    ctx.beginPath();ctx.arc(0,0,46,0,TAU);ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=6;
    ctx.beginPath();ctx.arc(0,0,41,-TAU/4,TAU*(left-.25));ctx.stroke();
    if (ready) caption('×2',0,14,39,color);
    else {
      line(-18,0,-4,14,8,color);line(-4,14,20,-15,8,color);
    }
  }
  ctx.restore();
}
const lavaCrest=new Path2D('M-59 2L-48 -12L-58 -43L-33 -28L-44 -62L-20 -52L-24 -77L-9 -68L-9 -90L26 -67L35 -43L49 -49L60 -15L57 1Z');
const faultRock=new Path2D('M0 5L-9 -37L-2 -48L9 -30L8 2Z');
function stompFront(r,c) {
  ctx.save();ctx.translate(r.x,floorY);ctx.scale(r.dir,1);
  const tail=Math.min(Math.abs(r.x-r.start),196);
  line(-tail,0,0,0,16,'#f34b27b8');
  for (let x=20;x<tail;x+=41) {
    const height=76*(1-x/206);
    line(-x,0,-x-18,-height,8,c);
    line(-x+7,2,-x-7,-height*.75,3,'#fff6b7');
  }
  ctx.scale(stompWave.radius/60,stompWave.height/90);
  ctx.fillStyle='#b0271d';ctx.fill(lavaCrest);
  ctx.strokeStyle=c;ctx.lineWidth=6;ctx.stroke(lavaCrest);
  ctx.scale(.8,.74);ctx.fillStyle='#ffcf46';ctx.fill(lavaCrest);
  ctx.scale(.77,.72);ctx.fillStyle='#fff9ce';ctx.fill(lavaCrest);
  ctx.restore();
  // Shards lifted by the front drop back at the same point on the floor.
  ctx.save();ctx.translate(r.start,floorY);ctx.scale(r.dir,1);
  const travelled=Math.abs(r.x-r.start);
  for (let i=Math.max(0,Math.ceil((travelled-215)/31));i*31<travelled;i++) {
    const d=travelled-i*31;
    const lift=Math.sin(Math.PI*d/215);
    ctx.save();ctx.translate(i*31,-lift*(10+i%3*6));
    ctx.rotate((i%3-1)*.43-.24);
    ctx.scale(.85,lift*(.82+.26*(i%4)));
    ctx.fillStyle='#492537';ctx.fill(faultRock);
    ctx.strokeStyle=c;ctx.lineWidth=2.8;ctx.stroke(faultRock);
    line(-2,-41,3,-26,3,'#ffdd92');
    ctx.fillStyle='#ffd792';ctx.fillRect(-11,-60-(i*23)%31,6,7);
    ctx.restore();
  }
  ctx.restore();
}
function olympusImpact(effect,u,c) {
  const {type,dir,seed,age}=effect;
  if (type==='javelinMark' || type==='stompReady') return;
  if (type==='javelinThrow') {
    if (age>.19) return;
    ctx.scale(dir,1);ctx.translate(82+age*790,-75-age*3130);
    ctx.rotate(-1.32);ctx.scale(1.5,1.5);
    line(-196,0,0,0,14,c+'88');thunderSpear(c);
    return;
  }
  if (type==='javelinBolt') {
    ctx.lineJoin='bevel';
    ctx.globalAlpha*=clamp(1.25-u*1.95,0,1);
    for (const width of [38,18,7]) {
      ctx.strokeStyle=width===7?'#fff':width===18?c:c+'55';
      ctx.lineWidth=width;ctx.stroke(skyBolt);
    }
    glow(0,-16,194,c);
    ctx.scale(1,.22);glow(0,0,javelinSpec.radius*1.3,'#ffffff');
    return;
  }
  ctx.scale(dir,1);
  if (type.endsWith('Wind')) {
    ctx.translate(30,0);glow(0,0,75,c+'80');
    const r=86*(1-u);
    for (let i=0;i<8;i++) {
      ctx.rotate(TAU/8);line(r,0,r+15,-9,4,c);
    }
    return;
  }
  if (type==='stompFirst' || type==='stompSecond') {
    const size=type==='stompFirst'?stompSpec.range:132;
    ctx.globalAlpha*=Math.max(0,1-u*1.3);
    ctx.translate(size/2,0);
    const radius=size*.5*Math.min(1,u*5+.42);
    ctx.beginPath();ctx.ellipse(0,0,radius,26,0,0,TAU);
    ctx.strokeStyle='#ffbf50';ctx.lineWidth=6;ctx.stroke();
    for(let i=0;i<12;i++) {
      const dx=(i/11-.5)*size;
      const y=Math.min(0,u*(310*u-200-13*(i%5)));
      ctx.fillStyle=i%2?'#ff9742':'#ffe88e';
      ctx.fillRect(dx,y,5+i%4,12);
    }
    return;
  }
  const core=type==='javelinCenter';
  glow(0,0,core?166:93,core?'#fff5a1':c);
  for (let i=0;i<12;i++) {
    const r=30+(1-(1-u)**2)*(62+i%4*22);
    ctx.rotate(TAU/12+seed*.05);
    line(r,0,r+17,0,4+i%4,i%2?'#ffefad':c);
  }
}
// The ring above Jess stays visible when the thumb covers the lightning key.
// The gold sector and progress marker use the same clock as releaseDraw.
const badgeStar=new Path2D('M0 -25L7 -9L24 -8L11 4L15 21L0 12L-15 21L-11 4L-24 -8L-7 -9Z');
function drawSight(p,o,c) {
  const gold=drawReady(p);
  const color=gold?'#ffe264':c;
  const d=(o.x-p.x)*p.dir;
  ctx.save();ctx.translate(p.x,floorY-drawSpec.y);
  if (d>130) {
    ctx.setLineDash([12,11]);
    const stop=p.dir*Math.min(d,drawSpec.range);
    line(p.dir*108,-19,stop,0,4,'#271531');
    line(p.dir*108,-19,stop,0,2,color);
    ctx.setLineDash([]);
    if (d<=drawSpec.range && o.y<=drawSpec.height) {
      ctx.save();ctx.translate(stop,0);
      const r=gold?25:40-p.time*13;
      ctx.lineWidth=4;ctx.strokeStyle=color;
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
      for (let i=0;i<4;i++) {line(r-9,0,r+13,0,4,'#fff7cb');ctx.rotate(TAU/4);}
      ctx.restore();
    }
  }
  if (!p.draw.released) {
    ctx.translate(clamp(p.x,52,1228)-p.x,-154);
    const phi=t=>-TAU/4+TAU*t/drawSpec.auto;
    const arc=(r,a,b,w,col)=>{
      ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
    };
    if (gold) glow(0,0,80,'#ffd636cf');
    ctx.beginPath();ctx.arc(0,0,43,0,TAU);ctx.fillStyle='#171222e6';ctx.fill();
    arc(34,0,TAU,7,'#695044');
    arc(34,phi(drawSpec.open),phi(drawSpec.close),10,'#ffd428');
    ctx.fillStyle=gold?'#ffed8c':'#cc9f67';ctx.fill(badgeStar);
    ctx.save();ctx.rotate(phi(p.time));
    line(24,0,45,0,10,'#311c14');line(24,0,45,0,6,'#fff');
    ctx.restore();
  }
  ctx.restore();
}
function ramTrack(p,c) {
  const r=p.ram;
  const end=ramSpec.advance+ramSpec.range,mark=ramSpec.boostAt+ramSpec.range;
  const edge=Math.min(end,p.dir>0?1210-r.startX:r.startX-70);
  const surge=r.boosted?'#ffe271':c;
  ctx.save();ctx.translate(r.startX,floorY+8);ctx.scale(p.dir,1);
  ctx.lineCap='round';
  line(0,0,edge,0,18,'#071c31c7');
  line(0,0,Math.min(edge,mark),0,5,c);
  if (edge>=mark) {
    line(mark,0,edge,0,6,'#ffce60');
    for (let x=mark;x<edge-15;x+=48) {
      line(x,-12,x+12,0,5,'#ffe4a2');line(x,12,x+12,0,5,'#ffe4a2');
    }
  }
  const front=Math.min(edge,r.travel+ramSpec.range);
  line(front,6,front,-ramSpec.height,4,surge);
  ctx.translate(r.travel,0);
  if (p.time>=ramSpec.start) {
    for(let i=0;i<9;i++) {
      const y=-15-i*20,dx=(r.travel+i*29)%125;
      line(-36-dx,y,-90-dx-i%4*23,y+3,3+i%4,surge+'b4');
    }
    ctx.beginPath();ctx.ellipse(18,-88,107,90,-.19,-1.12,1.37);
    ctx.lineWidth=r.boosted?13:5;ctx.strokeStyle=surge;ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();
  }
  ctx.restore();
}
function westImpact(effect,u,c) {
  const {type,dir,seed}=effect;
  ctx.scale(dir,1);
  if (type==='drawShot' || type==='drawGold') {
    const gold=type==='drawGold',tip=drawSpec.range;
    const tint=gold?'#ffcf35':c;
    ctx.globalAlpha*=Math.max(0,1-u*1.9);
    line(105,-22,tip,6,gold?26:14,tint+'7c');
    line(105,-22,tip,6,gold?10:5,'#fff9db');
    ctx.translate(108,-22);glow(0,0,95,'#ffab27');
    ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(51,-36);ctx.lineTo(40,-10);
    ctx.lineTo(167,0);ctx.lineTo(40,10);ctx.lineTo(51,36);ctx.closePath();
    ctx.fillStyle='#fff4bb';ctx.fill();
    if (gold) for (let i=0;i<4;i++) {
      ctx.translate(68,0);ctx.strokeStyle='#fff092';ctx.lineWidth=4;
      ctx.beginPath();ctx.ellipse(0,0,13,29+i*8,0,0,TAU);ctx.stroke();
    }
    return;
  }
  const sand=type==='ramRush' || type==='ramReady';
  const heavy=type==='ramBreak' || type==='ramReady';
  const start=type.endsWith('Wind') || type==='drawReady';
  if (start) {
    if(type==='drawReady') ctx.translate(105,-22);
    ctx.globalAlpha*=Math.max(0,1-u*2.5);
  }
  const col=heavy?'#ffec83':c;
  glow(0,0,heavy?138:74,col+'cd');
  for(let i=0;i<(heavy?18:10);i++) {
    const a=seed+i*2.4,x=Math.cos(a),y=Math.sin(a);
    const size=(start?28:61)+14*(i%6);
    const r=start?size*(1-u*2):20+size*u;
    const h=sand?-Math.abs(y):y;
    line(x*r,h*r,x*(r+26),h*(r+26),i%4+2,i%2?col:'#fff6d2');
  }
  if (type==='drawHit' || type==='ramBreak') {
    ctx.rotate(u*1.2);ctx.scale(1+u*2,1+u*2);
    ctx.strokeStyle='#ffffca';ctx.lineWidth=3;ctx.stroke(badgeStar);
  }
}
// Vega folds the bayonet under the rail while sighting. Local origin is the trigger.
const railBody=new Path2D('M-32 -7L-37 -14H-11L-7 -19H23L27 -13H53L60 -8H74V-2H55L50 4H22L16 0H-12L-20 -5L-31 1Z');
const railBlade=new Path2D('M35 4L64 3L93 -3L77 7L47 12Z');
function orbitWeapon(p,frame,color) {
  if (p.hero.ability==='grapple') {
    // The fist is already part of the frame. Charge its three knuckles.
    if (frame<16 && !attackFor(p)) return;
    glow(0,0,frame<16?18:32,color+'a0');
    for (let i=-1;i<2;i++) line(4,i*6,10,i*6-2,3,'#fff2ac');
    return;
  }
  const fire=frame===17 || frame===18;
  ctx.lineJoin='round';
  if (!fire) {
    ctx.scale(.83,.83);
    ctx.strokeStyle='#14142e';ctx.lineWidth=3;ctx.stroke(railBlade);
    ctx.fillStyle='#f6f9fe';ctx.fill(railBlade);
    line(54,10,86,0,2.4,color);
  }
  ctx.fillStyle='#19304a';ctx.fill(railBody);
  ctx.strokeStyle='#111329';ctx.lineWidth=3;ctx.stroke(railBody);
  line(-30,-10,20,-10,9,'#f6f7ee');
  line(24,-8,52,-8,8,'#d2e3e2');
  line(3,-13,17,-13,6,'#25344d');
  line(10,-15,18,-15,2,color);
  line(24,-5,68,-5,3.7,color);
  for (let i=0;i<3;i++) line(29+6*i,-11,32+6*i,-11,2,'#18314d');
  if (frame===16 || fire) {
    const charge=frame===16?p.time/railSpec.wind:1;
    glow(73,-6,13+charge*14,color+'c2');
    line(64,-5,75,-5,4,'white');
  }
}
function targeting(p) {
  return p.action==='special' && !p.struck && p.hero.ability==='rail';
}
// Show the full power band throughout the wind-up, even on a miss.
function railSight(p,o,color) {
  const {near,far,range,wind,height}=railSpec;
  const distance=(o.x-p.x)*p.dir;
  const centered=distance>=near && distance<=far && o.y<=height;
  const u=clamp(p.time/wind,0,1),x=(near+far)/2;
  ctx.save();
  ctx.translate(p.x,floorY);
  ctx.scale(p.dir,1);
  ctx.lineJoin='round';
  const c=centered?'#ffe471':color;
  ctx.fillStyle=centered?'#ffd3494d':color+'36';
  ctx.fillRect(near,-height,far-near,height);
  line(near,-2,far,-2,9,c);
  line(near,-2,near+u*(far-near),-2,4,'#fff');
  for (const edge of [near,far]) {
    const step=edge===near?1:-1;
    line(edge,0,edge,-height,4,c);
    line(edge,-height,edge+26*step,-height,4,c);
    line(edge,-21,edge+14*step,-6,5,c);
  }
  // Keep the weapon and firing line at the same height.
  ctx.globalAlpha=.5+.4*u;
  line(170,-railSpec.y,range,-railSpec.y,5,'#09122c');
  line(170,-railSpec.y,range,-railSpec.y,2.6,c);
  ctx.translate(x,-railSpec.y);
  const r=45-21*u;
  ctx.lineWidth=4;
  ctx.strokeStyle=c;
  ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
  for (let k=0;k<4;k++) {
    ctx.rotate(Math.PI/2);
    line(0,r-6,0,r+13,3,'#fff');
  }
  ctx.restore();
}
function grappleZone(p,color) {
  const reach=grappleSpec.range;
  const u=clamp(p.time/grappleSpec.wind,0,1);
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  ctx.fillStyle=color+'50';ctx.fillRect(0,-grappleSpec.height,reach,grappleSpec.height);
  for (let i=0;i<6;i++) {
    const x=reach-i*37;
    line(x-14,-4,x,-32,7,color);
  }
  line(reach,2,reach,-grappleSpec.height,5,'#ffefb9');
  line(0,0,reach*u,0,5,'#fff6da');
  ctx.restore();
}
// Magnetic field stretches from the illustrated fist to the moving target.
function grappleField(p,o,color) {
  const [f]=pose(p,0);
  const [gx,gy]=hands[p.hero.id][f];
  const x=p.x+(gx-75)*1.56*p.dir,y=floorY+(gy-148)*1.56;
  const tx=o.x,ty=floorY-o.y-89;
  ctx.save();
  line(x,y,tx,ty,13,color+'a6');
  line(x,y,tx,ty,4,'#fff7d1');
  ctx.translate(tx,ty);
  ctx.rotate(p.grapple.progress*Math.PI);
  for (let i=0;i<2;i++) {
    ctx.beginPath();ctx.arc(0,0,60,-1.1,1.1);
    ctx.strokeStyle=color;ctx.lineWidth=9;ctx.stroke();
    ctx.strokeStyle='#fff8c7';ctx.lineWidth=3;ctx.stroke();
    ctx.rotate(Math.PI);
  }
  ctx.restore();
}
function orbitImpact({type,dir,seed},u,color) {
  ctx.scale(dir,1);
  if (type==='railShot') {
    const v=Math.min(1,u*2.4);
    ctx.globalAlpha*=1-v;
    const x=railSpec.range;
    line(170,0,x,0,40*(1-v)+2,color+'65');
    line(170,0,x,0,16*(1-v)+1,color);
    line(170,0,x,0,7*(1-v)+1,'white');
    for(let i=0;i<10;i++) {
      const left=139+80*i+95*v;
      line(left,19*Math.sin(i),left+60,15*Math.sin(i),2,'#e6ffff');
    }
    return;
  }
  if (type.endsWith('Wind') || type==='railAim' || type==='grappleReach') {
    ctx.translate(type==='railAim'?167:68,0);
    const r=66*(1-u);
    for(let i=0;i<7;i++) {
      const a=i*TAU/7+u;
      line(Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*(r+14),Math.sin(a)*(r+14),4,color);
    }
    return;
  }
  const slam=type==='grappleSlam',crit=type==='railCrit';
  glow(0,0,crit || slam?136:84,color+'cb');
  if (slam) {
    ctx.beginPath();ctx.ellipse(0,0,211*u,38*u,0,0,TAU);
    ctx.strokeStyle='#ffecbd';ctx.lineWidth=9-7*u;ctx.stroke();
  }
  const count=slam?17:crit?14:8;
  for(let i=0;i<count;i++) {
    const a=seed+i*2.4,dx=Math.cos(a),dy=slam?-Math.abs(Math.sin(a)):Math.sin(a);
    const r=14+u*(76+i%5*24);
    const drop=slam?90*u*u:0;
    if (dy*r+drop>4 && slam) continue;
    const d=i%2?24:41;
    line(dx*r,dy*r+drop,dx*(r+d),dy*(r+d)+drop,i%2?5:3,i%2?color:'#fff4b3');
  }
}
const shellEdge=new Path2D('M4 5 Q23 9 37 3 L32 -1 L49 -1 L44 -5 L57 -9 L46 -18 L43 -12 Q14 -11 4 -5 Z');
const tridentHead=new Path2D('M52 -4 Q59 -15 78 -14 L76 -19 L95 -11 L75 -6 L79 -10 Q66 -10 61 -3 L92 -3 L88 -7 L108 0 L88 7 L92 3 L61 3 Q66 10 79 10 L75 6 L95 11 L76 19 L78 14 Q59 15 52 4 Z');
function pearlOrb(r,color) {
  glow(0,0,68,color+'bb');
  ctx.scale(r/24,r/24);
  ctx.fillStyle='#7e365e';
  ctx.beginPath();ctx.arc(0,0,24,0,TAU);ctx.fill();
  ctx.strokeStyle='#fff3c8';ctx.lineWidth=2.8;ctx.stroke();
  glow(-7,-8,34,'#ffd5fc');
  ctx.beginPath();ctx.arc(0,0,18,.17,Math.PI*.83);
  ctx.lineWidth=5;ctx.strokeStyle='#a9f9fe';ctx.stroke();
  ctx.fillStyle='#fffaf1';
  ctx.beginPath();ctx.ellipse(-6,-8,10,6,-.7,0,TAU);ctx.fill();
}
function depthsWeapon(p,frame,color) {
  ctx.lineJoin='round';
  const pearl=p.hero.ability==='pearl';
  if (pearl && frame>=16) {
    if (frame===16) pearlOrb(7+Math.min(1,p.time/pearlSpec.wind)*11,color);
    else if (p.pearl) glow(0,0,28,color+'dd');
    return;
  }
  if (!pearl) {
    if (p.surgeBoost && frame>=17) glow(79,0,52,color+'bf');
    line(-44,0,63,0,7,'#14162d');
    line(-44,0,63,0,4,'#ffc662');
    line(-34,-1,48,-1,2,'#29a8b1');
    for (let i=-2;i<=2;i++) line(i*4-1,-3,i*4+1,3,3,'#39222c');
  }
  const blade=pearl?shellEdge:tridentHead;
  ctx.strokeStyle='#201529';ctx.lineWidth=4;ctx.stroke(blade);
  ctx.fillStyle=pearl?'#fff2dd':'#ffe098';ctx.fill(blade);
  ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.stroke(blade);
  if (pearl) {
    line(3,0,40,-7,2,color);
    line(3,-10,4,9,4,'#edab5b');
  } else line(58,0,97,0,2,'#168396');
}
// Before the second tap the ring marks the automatic burst. A queued
// detonation moves it to the first armed position even during wind-up.
const pearlPending=p=>p.pearl || (p.action==='special' && p.hero.ability==='pearl' && !p.struck);
function pearlMark(p,o,color) {
  const r=p.pearl;
  const start=r?r.start:p.x;
  const x=pearlTarget(p,o);
  const w=pearlSpec.radius;
  const progress=r?clamp(Math.abs(r.x-start)/Math.max(1,Math.abs(x-start)),0,1):0;
  ctx.save();ctx.translate(x,floorY-3);
  ctx.fillStyle=color+'42';ctx.lineWidth=3;ctx.strokeStyle=color;
  ctx.beginPath();ctx.ellipse(0,0,w,16,0,0,TAU);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#fff9db';ctx.lineWidth=5;
  ctx.beginPath();ctx.ellipse(0,0,w,16,0,-Math.PI/2,-Math.PI/2+TAU*progress);ctx.stroke();
  for (const sign of [-1,1]) {
    line(sign*w,-17,sign*w,4,4,'#fff4d5');
    line(sign*w,-17,sign*(w-13),-12,4,color);
  }
  ctx.restore();
}
function pearlFlight(r,color) {
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  for (let i=1;i<=5;i++) {
    const y=Math.sin(4*i+16*r.elapsed)*13;
    line(-16*i,y,-16*i-8,y,8-i,i%2?color:'#fffae0');
  }
  ctx.rotate(r.elapsed*4);
  ctx.beginPath();ctx.ellipse(0,0,42,14,-.6,0,TAU);
  ctx.strokeStyle='#fff9bb';ctx.lineWidth=2;ctx.stroke();
  pearlOrb(23,color);
  ctx.restore();
}
const waveLip=new Path2D('M0 0 Q72 -11 152 -72 C217 -120 213 -199 302 -175 Q349 -158 336 -83 C330 -126 291 -138 284 -113 Q273 -84 338 0Z');
function depthsImpact({type,dir,seed},u,color) {
  ctx.scale(dir,1);
  if (type==='surgeWave' || type==='surgeCrest') {
    const strong=type==='surgeCrest';
    ctx.save();
    ctx.scale(.91+.09*Math.min(1,7*u),(strong?1:.66)*(1-u*u));
    ctx.fillStyle=strong?'#008cb599':'#12648194';ctx.fill(waveLip);
    ctx.strokeStyle=color;ctx.lineWidth=9;ctx.stroke(waveLip);
    ctx.strokeStyle='#edffff';ctx.lineWidth=4;ctx.stroke(waveLip);
    for (let i=0;i<11;i++) {
      const x=114+Math.sin(seed+11*i)*94+123*u;
      ctx.beginPath();ctx.moveTo(x,-6);
      ctx.quadraticCurveTo(x+65,-37,x+88,-91-i%3*21);
      ctx.lineWidth=3;ctx.strokeStyle=i%2?'#d9ffff':color;ctx.stroke();
    }
    ctx.restore();
    ctx.translate(252,-93);
  } else if(type==='surgeThrust') {
    for (let i=-1;i<=1;i++) {
      const l=i?173:surgeSpec.range;
      line(44,i*21,l+u*48,i*28,9,color+'cd');
      line(57,i*21,l+u*48,i*28,3,'#fffee4');
    }
    return;
  } else if(type.endsWith('Wind')) {
    // Converging motes during preparation.
    for (let i=0;i<6;i++) {
      const a=i*TAU/6+u*3,d=98*(1-u);
      line(48+Math.cos(a)*d,Math.sin(a)*d,48+Math.cos(a)*(d+14),Math.sin(a)*(d+14),4,color);
    }
    return;
  }
  const burst=type==='pearlPop' || type==='pearlBurst';
  const r=burst?pearlSpec.radius:type==='pearlPrime'?55:74;
  const spread=1-(1-u)**3;
  if (burst || type==='pearlPrime') {
    glow(0,0,burst?163:61,color+'dc');
    ctx.lineWidth=5*(1-u);
    ctx.beginPath();ctx.arc(0,0,r*(.62+.38*spread),0,TAU);
    ctx.strokeStyle=type==='pearlPop'?'#7dffec':'#fff4dd';ctx.stroke();
    if (burst) for (let i=0;i<8;i++) {
      const a=i*Math.PI/4+u;
      const k=r*(i%2?.74:1);
      line(Math.cos(a)*k*.3,Math.sin(a)*k*.3,Math.cos(a)*k,Math.sin(a)*k,6,'#fff8ed');
    }
  }
  for (let i=0;i<10;i++) {
    const a=seed+i*TAU/10,d=(r+i%4*12)*spread;
    ctx.beginPath();ctx.arc(Math.cos(a)*d,Math.sin(a)*d-42*u,3+i%5,0,TAU);
    ctx.strokeStyle=i%2?color:'#fafafa';ctx.lineWidth=2.6;ctx.stroke();
  }
}
const plumeBlade=new Path2D('M0 -5 Q38 -2 56 -22 Q47 7 0 6Z');
function huntWeapon(p,frame,color) {
  ctx.lineJoin='round';
  if (p.hero.ability==='falcon') {
    // Keep her hand free for the call and release.
    if (frame>=16) {
      if (frame<=17) glow(0,0,26,color+'dc');
      return;
    }
    ctx.strokeStyle='#241028';ctx.lineWidth=6;ctx.stroke(plumeBlade);
    ctx.fillStyle='#ffcb64';ctx.fill(plumeBlade);
    ctx.strokeStyle='#fff7ca';ctx.lineWidth=1.5;ctx.stroke(plumeBlade);
    line(6,0,35,-4,4,'#a94c32');
    line(5,-11,5,11,5,'#ff9c32');line(6,-6,6,6,4,'#55efda');
  } else {
    const power=p.clawBoost || frame===18;
    if (power) glow(15,0,45,color+'bb');
    for (let i=-1;i<=1;i++) {
      ctx.save();ctx.translate(3,i*6);ctx.scale(power?.95:.63,.52);ctx.rotate(.15*i);
      ctx.strokeStyle='#24162a';ctx.lineWidth=6;ctx.stroke(plumeBlade);
      ctx.fillStyle=power?'#e9ffa4':'#ffdf7d';ctx.fill(plumeBlade);
      ctx.strokeStyle=power?color:'#ffb336';ctx.lineWidth=2;ctx.stroke(plumeBlade);
      ctx.restore();
    }
  }
}
function clawRange(p,color) {
  ctx.save();ctx.translate(p.x,floorY-p.y);ctx.scale(p.dir,1);
  if (clawOpen(p)) {
    const u=(p.time-clawSpec.guard)/(clawSpec.wind-clawSpec.guard);
    ctx.beginPath();ctx.ellipse(0,-105,120,105,0,Math.PI,TAU);
    ctx.strokeStyle=color+'99';ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.ellipse(0,-105,120,105,0,Math.PI+Math.PI*u,TAU);
    ctx.strokeStyle='#fbffce';ctx.lineWidth=5;ctx.stroke();
    for (let i=-1;i<=1;i++) line(i*29,-220,i*24,-195,5,color);
  } else if (p.clawBoost) {
    for (let i=0;i<6;i++) {
      const y=-30-i*25;
      line(-28,y,-100-54*Math.sin(i*17+21*p.time),y+10,5,i%2?color:'#f9ffdd');
    }
  }
  line(0,-2,clawSpec.range,-2,4,color+'c8');
  ctx.restore();
}
function huntImpact({type,dir,seed},u,color) {
  ctx.scale(dir,1);
  if (type==='clawStrike' || type==='clawHit') {
    if (type==='clawStrike') {
      const rise=Math.min(1,u*3.5);
      for(let i=-1;i<=1;i++) {
        ctx.beginPath();ctx.moveTo(32+i*26,74);
        ctx.quadraticCurveTo(149+i*28,46-110*rise,187+i*28,65-rise*258);
        ctx.lineWidth=14;ctx.strokeStyle=color+'b8';ctx.stroke();
        ctx.lineWidth=5;ctx.strokeStyle='#fffede';ctx.stroke();
      }
    }
    glow(0,0,100,color+'a6');
  }
  const wind=type.endsWith('Wind') || type==='clawGuard';
  const caught=type==='clawCatch';
  if (caught || type==='falconHit') {
    glow(0,0,134,color+'bf');
    ctx.beginPath();ctx.arc(0,0,12+u*124,0,TAU);
    ctx.lineWidth=7*(1-u);ctx.strokeStyle='#fff7bc';ctx.stroke();
  }
  if (wind) ctx.translate(45,-46);
  const pieces=wind?6:caught?16:10;
  for (let i=0;i<pieces;i++) {
    const a=i*TAU/pieces+seed;
    const r=wind?75*(1-u):15+u*(80+i%5*25);
    ctx.save();ctx.translate(Math.cos(a)*r,Math.sin(a)*r+(wind?0:64*u*u));
    ctx.rotate(a+u*2);
    ctx.fillStyle=i%2?color:caught?'#ff9c3b':'#fff2a7';
    ctx.beginPath();ctx.moveTo(-13,0);ctx.quadraticCurveTo(0,-10,13,0);
    ctx.quadraticCurveTo(4,4,-13,0);ctx.fill();ctx.restore();
  }
}
const anchorIron=new Path2D('M-9 -4 H11 V-20 H18 V-4 H53 Q52 -17 39 -23 L38 -16 L28 -34 L51 -34 L45 -29 Q67 -19 67 0 Q67 19 45 29 L51 34 L28 34 L38 16 L39 23 Q52 17 53 4 H18 V20 H11 V4 H-9Z');
const gunBarrel=new Path2D('M-9 0 L-9 -11 L12 -12 L38 -14 L45 -17 V13 L34 10 L8 8 L4 17 L-6 15 L-4 4Z');
function fleetWeapon(p,color,frame) {
  ctx.lineJoin='round';
  if (p.hero.ability==='cannon') {
    // The pistol kicks back just after the round clears the barrel.
    const recoil=frame===18;
    if (recoil) ctx.translate(-7,0);
    ctx.strokeStyle='#201728';ctx.lineWidth=5;ctx.stroke(gunBarrel);
    ctx.fillStyle='#562637';ctx.fill(gunBarrel);
    line(-5,-5,41,-6,9,'#975134');
    line(-5,-7,39,-9,3,'#ffe098');
    line(2,6,39,8,2,'#efaa50');
    for (const i of [0,12,35,43]) {
      const h=i===43?14:10;
      line(i,-h-2,i,h-2,5,'#b97434');
      line(i-1,-h-2,i-1,h-2,2,'#ffdb74');
    }
    ctx.beginPath();ctx.ellipse(46,-2,4,14,0,0,TAU);
    ctx.fillStyle='#28152d';ctx.fill();ctx.strokeStyle='#ffc264';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=color;ctx.fillRect(18,-4,10,6);
    if (recoil || frame===17) {
      glow(45,-2,31,color+'f0');
      line(46,-10,46,6,3,'#fff9cc');
    }
    return;
  }
  const power=frame>=16;
  if (!power) ctx.scale(.72,.72);
  // Short chain hanging under gravity even as the shaft turns.
  const m=ctx.getTransform();
  const turn=Math.atan2(m.b,m.a);
  ctx.save();ctx.translate(-11,0);ctx.rotate(m.a*m.d<m.b*m.c?turn-Math.PI:-turn);
  for(let i=0;i<4;i++) {
    ctx.beginPath();ctx.ellipse(i*1.3,6+i*8,i%2?2:4,6,0,0,TAU);
    ctx.lineWidth=3;ctx.strokeStyle=i%2?'#efa65d':'#af754b';ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();ctx.arc(-11,0,8,0,TAU);ctx.lineWidth=6;ctx.strokeStyle='#231a2a';ctx.stroke();
  ctx.lineWidth=3;ctx.strokeStyle='#ffd279';ctx.stroke();
  ctx.lineWidth=5;ctx.strokeStyle='#151b30';ctx.stroke(anchorIron);
  ctx.fillStyle='#32556a';ctx.fill(anchorIron);
  ctx.lineWidth=1.8;ctx.strokeStyle=power?color:'#a7eaf0';ctx.stroke(anchorIron);
  line(5,0,49,0,3,'#aadfe7');
  line(14,-19,14,19,5,'#faba62');
  for(const x of [26,31,36]) line(x,-4,x,4,2,'#ffd481');
  ctx.beginPath();ctx.arc(60,0,6,0,TAU);ctx.fillStyle=color;ctx.fill();
  if (power) glow(60,0,38,color+'bc');
}
// Frame 17 puts the muzzle 132 units in front of the lead foot. Combat
// starts at the wrist so a point-blank shot still connects inside the barrel.
const barrelTravel=132-cannonSpec.offset;
function roundShot(r,color) {
  ctx.save();ctx.translate(r.x,floorY-r.y);ctx.scale(r.dir,1);
  const hot=r.bounced || r.reflected,fire=r.reflected?color:r.bounced?'#ffb73c':color;
  // Trail and the floor cue use the combat trajectory, including the bounce.
  const dist=Math.abs(r.x-r.start);
  if (!hot && Math.abs(r.end-r.start)>=cannonSpec.bounce) {
    const to=cannonSpec.bounce-dist;
    ctx.beginPath();ctx.ellipse(to,r.y-2,40,8,0,0,TAU);
    ctx.fillStyle='#ff842648';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#ffe18f';ctx.stroke();
    line(to-12,r.y-23,to,r.y-12,4,'#ffe18f');
    line(to,r.y-12,to+12,r.y-23,4,'#ffe18f');
  }
  const visibleTravel=r.reflected?dist:dist-barrelTravel;
  if (visibleTravel<0) {
    ctx.restore();
    return; // The muzzle flash covers the ball until it leaves the gun.
  }
  for(let i=5;i>=1;i--) {
    const back=Math.min(visibleTravel,i*(r.reflected?26:18));
    const y=r.reflected?0:r.y-cannonHeight(dist-back);
    ctx.beginPath();ctx.arc(-back,y,22-i*3,0,TAU);
    ctx.globalAlpha=(6-i)*.16;ctx.fillStyle=i>2?fire:'#fff9ac';ctx.fill();
  }
  ctx.globalAlpha=1;
  glow(0,0,hot?81:50,fire+'ec');
  ctx.rotate(dist/22);
  ctx.beginPath();ctx.arc(0,0,22,0,TAU);
  ctx.fillStyle='#1a162b';ctx.fill();ctx.lineWidth=5;ctx.strokeStyle='#220e20';ctx.stroke();
  ctx.lineWidth=3.5;ctx.strokeStyle=hot?'#fffaca':fire;ctx.stroke();
  ctx.beginPath();ctx.arc(-3,-3,13,Math.PI,Math.PI*1.7);ctx.stroke();
  ctx.fillStyle=fire;ctx.fillRect(-6,-6,12,12);
  if (hot) {
    ctx.beginPath();ctx.arc(0,0,29,.5,4);ctx.strokeStyle=fire;ctx.lineWidth=4;ctx.stroke();
  }
  ctx.restore();
}
function anchorField(p,color) {
  const open=anchorOpen(p);
  ctx.save();ctx.translate(p.x,floorY);ctx.scale(p.dir,1);
  // The exact parry boundary is vertical. The floor marks the later slam.
  line(0,-2,anchorSpec.range,-2,3,color+'ac');
  if (open) {
    const x=anchorSpec.reflectRange;
    ctx.beginPath();ctx.moveTo(x,-2);ctx.lineTo(x,-169);ctx.lineTo(x-34,-141);ctx.lineTo(x-34,-24);ctx.closePath();
    ctx.fillStyle=color+'4d';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle=color;ctx.stroke();
    for(let i=0;i<4;i++) {
      const y=-29-i*35;
      line(x-21,y+9,x-8,y,4,'#e6fffc');line(x-21,y-9,x-8,y,4,'#e6fffc');
    }
    const fraction=(p.time-anchorSpec.guard)/(anchorSpec.close-anchorSpec.guard);
    line(x,0,x,-168*(1-fraction),4,'#fff9bd');
  }
  ctx.restore();
}
function fleetImpact({dir,type},u,color) {
  ctx.scale(dir||1,1);
  if(type==='cannonWind' || type==='anchorWind' || type==='anchorGuard') {
    const guard=type==='anchorGuard';
    const x=guard?anchorSpec.reflectRange:72;
    ctx.translate(x,0);
    for(let i=0;i<6;i++) {
      const a=TAU*(i/6+u*.37),w=guard?27*u:60*(1-u);
      line(w*Math.cos(a),w*Math.sin(a),(w+16)*Math.cos(a),(w+16)*Math.sin(a),3,color);
    }
    return;
  }
  if(type==='anchorSlam') {
    ctx.translate(166,0);
    ctx.beginPath();ctx.ellipse(0,0,156*u,30*u,0,0,TAU);
    ctx.lineWidth=7;ctx.strokeStyle=color;ctx.stroke();
    for(let i=-4;i<=4;i++) {
      const y=(1-u)*(125-19*Math.abs(i));
      line(i*9,0,i*(23+u*18),-y,7,i%2?color:'#fff9b9');
    }
    return;
  }
  if (type==='cannonFire') {
    ctx.translate(barrelTravel,0);
    const burst=Math.max(0,1-u*5);
    if (burst) {
      glow(0,0,76*burst,'#ffb737ef');
      for (let i=-1;i<=1;i++)
        line(-8,0,(i?52:97)*burst,(i*28-12)*burst,(i?12:22)*burst,i?'#ffad3a':'#fffad8');
    }
  }
  const bounce=type==='cannonBounce',reflect=type==='anchorReflect';
  const shade=bounce?'#ffb03c':color;
  glow(0,0,96,shade+'d9');
  if (reflect) {
    for (let i=1;i<=3;i++) {
      ctx.beginPath();ctx.ellipse(-u*45*i,0,14+u*9,44+u*50,0,0,TAU);
      ctx.lineWidth=4;ctx.strokeStyle=i===2?'#ffffff':shade;ctx.stroke();
    }
  }
  for(let i=0;i<14;i++) {
    const a=i*TAU/14,x=Math.cos(a),y=bounce?-Math.abs(Math.sin(a)):Math.sin(a);
    const r=(i%3===0?141:85)*u;
    line(x*r,y*r,x*(r+19),y*(r+19),i%2?3:6,i%2?shade:'#fff2b0');
  }
}
// The shaft rotates around the leading hand. Keep the blade edge legible
// when a pose turns the pale steel towards a bright part of the backdrop.
const glaiveTip=new Path2D('M42 -4 Q60 -2 81 -18 Q73 3 42 5 Z');
const templeBell=new Path2D('M-6 8 Q-21 13 -20 30 L-23 40 L23 40 L20 30 Q21 13 6 8 Z');
function forestWeapon(p,color,frame) {
  if (p.hero.ability==='recall') {
    line(-26,0,48,0,6,'#29152b');
    line(-25,0,47,0,3,'#b54126');
    for(const x of [-25,7,19,39]) line(x,-2,x,2,3,'#ffe4a2');
    ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#35213b';ctx.stroke(glaiveTip);
    ctx.fillStyle=frame===18?'#fff8b3':'#b7d2e8';ctx.fill(glaiveTip);
    ctx.beginPath();ctx.moveTo(43,4);ctx.quadraticCurveTo(72,1,80,-16);
    ctx.strokeStyle='#fff';ctx.lineWidth=1.9;ctx.stroke();
    line(42,-6,42,6,3,'#ffc25d');
    if (frame===18) glow(62,-4,34,color+'c0');
    return;
  }
  // A small jade bead on his wrapped hand gives way to the bronze bell.
  if (frame<16) {
    glow(0,0,13,color+'70');
    return;
  }
  ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='#20162b';
  ctx.beginPath();ctx.arc(0,2,7,0,TAU);ctx.stroke();
  ctx.strokeStyle='#ffe8ad';ctx.lineWidth=2;ctx.stroke();
  ctx.strokeStyle='#28152c';ctx.lineWidth=4;ctx.stroke(templeBell);
  ctx.fillStyle='#91532b';ctx.fill(templeBell);
  ctx.fillStyle='#d69042';ctx.fillRect(-13,16,23,21);
  line(-11,18,-12,34,4,'#ffcb6e');
  for(const y of [15,33,38]) {
    const w=y===15?14:20;
    line(-w,y,w,y,3,'#633733');line(-w,y-1,w,y-1,1.5,'#ffe79d');
  }
  ctx.beginPath();ctx.ellipse(0,40,22,4,0,0,TAU);
  ctx.fillStyle='#2d1930';ctx.fill();
  ctx.beginPath();ctx.arc(0,42,4,0,TAU);ctx.fillStyle=color;ctx.fill();
  glow(0,36,33,color+'7f');
  ctx.translate(0,24);ctx.rotate(Math.PI/4);
  ctx.fillStyle='#3b2437';ctx.fillRect(-5,-5,10,10);
  ctx.fillStyle=color;ctx.fillRect(-3,-3,6,6);
}
function foxFlame(x,y,phase,color) {
  ctx.save();ctx.translate(x,y);
  glow(0,-7,39,color+'b0');
  ctx.rotate(.2*Math.sin(phase));
  ctx.beginPath();ctx.moveTo(0,6);
  ctx.bezierCurveTo(-22,3,-6,-13,2,-32);
  ctx.bezierCurveTo(-2,-16,21,0,0,6);
  ctx.fillStyle=color;ctx.fill();
  ctx.scale(.54,.68);ctx.fillStyle='#fff4b8';ctx.fill();
  ctx.restore();
}
function recallAnchor(p,color) {
  const r=p.recall;
  ctx.save();ctx.translate(r.x,floorY);ctx.scale(r.dir,1);
  const distance=(p.x-r.x)*r.dir;
  if (distance>45) {
    // The empty silhouette and silk trails mark the return point.
    const sheet=sheetImage(p.hero);
    ctx.globalAlpha=.31;
    ctx.drawImage(sheet,0,1536,384,384,-117,-231,234,234);
    ctx.globalAlpha=1;
    for (let i=0;i<3;i++) {
      const y=-48-19*i;
      ctx.beginPath();ctx.moveTo(0,y);
      ctx.bezierCurveTo(distance*.32,y+62,distance*.76,y-78,distance,y);
      ctx.strokeStyle=i===1?'#ffe9abaf':color+'b5';
      ctx.lineWidth=i===1?2:4;ctx.stroke();
    }
    for (let i=0;i<3;i++) {
      const u=(p.time*1.75+i/3)%1;
      foxFlame((1-u)*distance,-39-32*Math.sin(u*TAU),i+p.time*7,color);
    }
  }
  ctx.beginPath();ctx.ellipse(0,-3,75,13,0,0,TAU);
  ctx.lineWidth=3;ctx.strokeStyle='#ffefa9';ctx.stroke();
  ctx.beginPath();ctx.ellipse(0,-3,84,18,0,0,TAU*p.time/recallSpec.back);
  ctx.lineWidth=5;ctx.strokeStyle=color;ctx.stroke();
  ctx.restore();
}
function chimeWave(r,color) {
  const hot=r.boosted;
  const pulse=hot?'#ffd564':color;
  ctx.save();ctx.translate(r.x,floorY-chimeSpec.height/2);ctx.scale(r.dir,1);
  glow(0,0,hot?93:66,pulse+'bc');
  for(let i=2;i>=0;i--) {
    const x=-i*22,h=chimeSpec.height/2-i*5;
    ctx.beginPath();ctx.ellipse(x,0,chimeSpec.radius-i*5,h,0,-1.48,1.48);
    ctx.strokeStyle='#173448bd';ctx.lineWidth=9-i;ctx.stroke();
    ctx.lineWidth=6-i;ctx.strokeStyle=i===0?'#fffbd9':pulse;ctx.stroke();
    line(x-57,-h,x,-h,2,pulse);
    line(x-57,h,x,h,2,pulse);
  }
  if (hot) {
    ctx.scale(.63,.63);
    brassGear(color,true,r.elapsed*12);
  } else {
    ctx.rotate(Math.PI/4);
    ctx.fillStyle=color;ctx.fillRect(-11,-11,22,22);
    ctx.fillStyle='#fffddb';ctx.fillRect(-6,-6,12,12);
  }
  ctx.restore();
}
function forestImpact({dir,type},u,color) {
  ctx.scale(dir||1,1);
  if (type==='recallWind' || type==='chimeWind') {
    for(let i=0;i<7;i++) {
      const a=i*TAU/7+u*3,r=125*(1-u);
      ctx.save();ctx.translate(r*Math.cos(a),r*Math.sin(a));ctx.rotate(a);
      ctx.fillStyle=i%2?color:'#fff5b7';
      if(type==='recallWind') ctx.fill(mapleLeaf);
      else ctx.fillRect(-6,-6,12,12);
      ctx.restore();
    }
  } else if (type==='recallHit') {
    ctx.rotate(-1+1.65*u);
    ctx.translate(17,0);
    ctx.beginPath();ctx.moveTo(-56,-136);
    ctx.bezierCurveTo(167,-141,228,43,125,108);
    ctx.bezierCurveTo(209,15,117,-131,-56,-136);
    ctx.fillStyle='#fff3ac';ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();
  } else if (type.startsWith('recall')) {
    for(let i=-2;i<=2;i++) {
      const h=type==='recallBack'?189:89;
      foxFlame(33*i,-12-u*h*(1-.24*Math.abs(i)),u*5+i,color);
    }
  } else if (type==='chimeRing') {
    for(let i=1;i<=3;i++) {
      ctx.beginPath();ctx.ellipse(0,0,37+u*i*90,8+u*i*9,0,0,TAU);
      ctx.strokeStyle=i===2?'#fffac5':color;ctx.lineWidth=5-i;ctx.stroke();
    }
  } else {
    ctx.translate(0,-41);
    const glowColor=type==='chimeBoost'?'#ffbe46':color;
    glow(0,0,112,glowColor+'da');
    for(let i=0;i<12;i++) {
      const a=i*TAU/12,r=u*(i%3===0?160:111);
      const x=Math.cos(a),y=Math.sin(a);
      line(r*x,r*y,r*x+23*x,r*y+23*y,6,i%2?'#fff9db':glowColor);
    }
  }
}
function steamWeapon(p,color,frame) {
  if (p.hero.ability==='piston') {
    // The piston housings are part of the sprite. Light follows the leading fist.
    if (p.action==='special' || frame===5 || frame===7) {
      glow(0,0,frame===18?36:21,color+'a6');
      if (frame===17) {
        ctx.strokeStyle='#e3feff';ctx.lineWidth=1.3;ctx.beginPath();
        ctx.arc(0,0,23,0,TAU*clamp(p.time/pistonSpec.wind,0,1));ctx.stroke();
      }
    }
    return;
  }
  if (frame>=16) {
    if (frame<18) {
      ctx.scale(.57,.57);
      brassGear(color,false,p.time*14);
    }
    return;
  }
  // Open jaw, polished spine, inset dark channel and a leather grip.
  line(-12,0,36,0,10,'#221521');
  line(-12,0,35,0,7,'#e69944');
  line(8,-2,33,-2,2,'#fff3bb');
  line(10,1,29,1,2,'#79413b');
  line(-9,0,3,0,7,'#552535');
  ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#281825';ctx.stroke(wrenchHead);
  ctx.fillStyle='#ffc066';ctx.fill(wrenchHead);
  line(34,-6,43,-11,2,'#fff6b5');
  line(35,5,43,10,2,'#ae5832');
}
function brassGear(color,hot,angle) {
  ctx.rotate(angle);
  ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle=hot?'#ff6131':'#311822';
  ctx.stroke(flywheelPlate);
  ctx.fillStyle=hot?'#fff493':'#ffba58';ctx.fill(flywheelPlate,'evenodd');
  ctx.lineWidth=2;ctx.strokeStyle=hot?'#ffffff':'#fff4bb';ctx.stroke(flywheelPlate);
  ctx.beginPath();ctx.arc(0,0,10,0,TAU);ctx.fillStyle='#452437';ctx.fill();
  line(-7,0,7,0,8,hot?'#fff':color);
}
function rollingGear(g,color) {
  const hot=g.boosted;
  ctx.save();ctx.translate(g.x,floorY-36);ctx.scale(g.dir,1);
  if (hot) {
    glow(0,0,90,color+'cf');
    for (let i=-2;i<=2;i++) {
      const length=122-15*Math.abs(i)+26*Math.sin(g.elapsed*42+i);
      line(-length,i*13,-15,i*13,12,color+'66');
      line(-length*.87,i*13,-15,i*13,4,'#fff7a8');
    }
  } else {
    glow(0,0,56,color+'96');
    // A double arrow on the floor shows the exact acceleration point.
    const x=gearSpec.boostAt-Math.abs(g.x-g.start);
    if ((g.end-g.x)*g.dir>x) {
      for (let i=0;i<=14;i+=14) {
        line(x-14+i,11,x+i,22,4,color);
        line(x-14+i,33,x+i,22,4,color);
      }
    }
  }
  brassGear(color,hot,Math.abs(g.x-g.start)/36);
  ctx.restore();
}
function pressureGauge(p,color) {
  const u=Math.min(p.time/pistonSpec.wind,1);
  ctx.save();ctx.translate(p.x,floorY-p.y);ctx.scale(p.dir,1);
  const end=pistonSpec.range;
  line(0,0,end,0,3,color+'77');
  line(0,0,end*u,0,5,color);
  for(let i=0;i<6;i++) {
    const x=end-i*8;
    line(x,-7,x,-(i?15:27),3,color);
  }
  ctx.restore();
}
function steamImpact(effect,u,color) {
  const {type,dir}=effect;
  ctx.scale(dir,1);
  if (type==='pistonWind' || type==='gearWind') {
    const radius=104*(1-u);
    ctx.strokeStyle=color+'a8';ctx.lineWidth=3;
    ctx.beginPath();
    for(let i=0;i<4;i++) {
      const a=u*5+i*TAU/4;
      ctx.moveTo(radius*Math.cos(a),radius*Math.sin(a));
      ctx.arc(0,0,radius,a,a+.76);
    }
    ctx.stroke();
    return;
  }
  if (type==='pistonBlast') {
    const end=pistonSpec.range;
    for (let i=0;i<3;i++) {
      const x=end-41*i+78*u;
      ctx.strokeStyle=i?'#f4ffffaf':color;ctx.lineWidth=6*(1-u);
      ctx.beginPath();ctx.ellipse(x,-6,20+16*u,54+55*u-i*8,0,0,TAU);ctx.stroke();
      line(61+u*120,(i-1)*26,x,(i-1)*32,6-i,'#e5ffffcf');
    }
    return;
  }
  const wall=type==='pistonWall',blast=type==='gearBreak' || wall || type==='pistonHit';
  if (type.startsWith('gear')) ctx.translate(0,-28);
  if (wall) {
    line(41,-175,41,96,16,color+'72');line(41,-166,41,92,4,'#fff');
    for (let i=-4;i<3;i++) line(41,i*31,55,i*31-13,6,color);
  }
  glow(0,0,blast?106:68,color+'bb');
  for (let i=0;i<(blast?16:8);i++) {
    const a=effect.seed+i*2.4;
    const x=Math.cos(a)*(wall?-1:1),y=Math.sin(a);
    const r=18+(42+i%5*28)*(2*u-u*u);
    const dx=wall?-Math.abs(x):x,dy=type.startsWith('gear')?-Math.abs(y):y;
    line(dx*r,dy*r,dx*(r+21),dy*(r+21),i%2?5:3,i%2?color:'#fff5bc');
  }
}
function blade(p,frame,angle,color) {
  const [x,y]=hands[p.hero.id][frame];
  ctx.save();
  ctx.translate(x-75,y-148);
  ctx.rotate(angle);
  if (moves[p.action] && p.action!=='special' && Math.abs(p.time-moves[p.action].wind)<.11) {
    const sign=['second','third'].includes(p.action) ? 1:-1;
    ctx.save();
    ctx.scale(1,sign);
    ctx.lineWidth=2.5;
    ctx.strokeStyle=color+'be';
    ctx.stroke(swingArcs[0]);
    ctx.strokeStyle=color+'38';
    for (let i=1;i<swingArcs.length;i++) ctx.stroke(swingArcs[i]);
    ctx.restore();
  }
  ctx.lineCap='round';
  if (p.hero.ability==='lens') {
    if (frame>=16) {
      glow(0,0,frame===18?47:27,'#ffcf4fe8');
      glow(0,0,12,'#fffffa');
    } else if (attackFor(p)) glow(0,0,19,color+'aa');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='pollen' || p.hero.ability==='antler') {
    if (p.hero.ability==='pollen' && frame===17) {
      glow(0,0,38,'#ffe09dcc');
      ctx.scale(.56,.56);
      lotusBud(color,.42,false);
    } else if (attackFor(p)) glow(0,0,frame<16?18:25,color+'aa');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='prism' || p.hero.ability==='shell') {
    if (p.hero.ability==='prism' && (frame===16 || frame===17)) {
      glow(0,0,41,color+'cc');ctx.scale(.52,.52);ctx.rotate(p.time*7);
      cutCrystal(color);
    } else if (attackFor(p) && frame<16) glow(0,0,21,color+'bb');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='pepper' || p.hero.ability==='wok') {
    if (p.hero.ability==='wok') {
      if (p.action!=='special' && (!attackFor(p) || frame===6)) ctx.rotate(-angle);
      chefWok(p,frame,color);
    } else if (frame===16 || frame===17) {
      glow(0,0,42,color+'e5');
      ctx.scale(.68,.68);ctx.rotate(-.52);
      chili(false,color);
    } else if (attackFor(p) && frame<16) glow(0,0,21,color+'bb');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='bunny' || p.hero.ability==='spring') {
    if (attackFor(p) && frame!==19) glow(0,0,frame===17?41:21,color+'c5');
    if (frame===17 && p.hero.ability==='bunny') {
      ctx.translate(8,10);ctx.scale(.56,.56);
      clockBunny(p.time,0,color);
    }
    ctx.restore();
    return;
  }
  if (p.hero.ability==='flock' || p.hero.ability==='vaultFall') {
    if (attackFor(p) && frame!==19) glow(0,0,frame===17?47:24,color+'c5');
    if (frame===17) {
      if (p.hero.ability==='flock') nightBat(0,-9,p.time,.8,color);
      else {
        ctx.translate(0,-25);
        ctx.scale(.6,.6);
        vaultStone(0,color);
      }
    }
    ctx.restore();
    return;
  }
  if (p.hero.ability==='graffiti' || p.hero.ability==='uppercut') {
    if (attackFor(p) && frame!==19) glow(0,0,frame===18?52:29,color+'c5');
    if (p.hero.ability==='graffiti' && (frame===17 || frame===18)) {
      const spray=frame===18;
      for (let j=0;j<7;j++) {
        const length=(spray?82:22)+j%3*6;
        line(3,3,length,spray?j*5-12:j*3+8,5,j%2?color+'bc':'#fff7bf9f');
      }
    }
    ctx.restore();
    return;
  }
  if (p.hero.ability==='scarab' || p.hero.ability==='jaws') {
    nileWeapon(p,frame,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='javelin' || p.hero.ability==='stomp') {
    if (frame<16 && p.hero.ability==='javelin' && frame!==13 && frame!==15) {
      if (p.action==='idle') ctx.rotate(-1.28-angle);
      thunderSpear(color);
    } else if (frame<16 && attackFor(p)) glow(0,0,32,color+'cf');
    else if (frame===17 && p.tempoReady) glow(0,0,32,'#ffc849bc');
    else if (frame===18 && !p.struck) glow(0,0,40,color+'dd');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='draw' || p.hero.ability==='ram') {
    if (frame===18 && drawReady(p)) glow(0,0,36,'#ffeb81eb');
    if (frame<16 && attackFor(p)) glow(0,0,24,color+'c9');
    ctx.restore();
    return;
  }
  if (p.hero.ability==='wyrm' || p.hero.ability==='roar') {
    templeWeapon(p,frame,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='rail' || p.hero.ability==='grapple') {
    orbitWeapon(p,frame,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='pearl' || p.hero.ability==='surge') {
    depthsWeapon(p,frame,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='falcon' || p.hero.ability==='claw') {
    huntWeapon(p,frame,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='cannon' || p.hero.ability==='anchor') {
    fleetWeapon(p,color,frame);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='recall' || p.hero.ability==='chime') {
    forestWeapon(p,color,frame);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='gear' || p.hero.ability==='piston') {
    steamWeapon(p,color,frame);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='wheel' || p.hero.ability==='trump') {
    circusWeapon(p,color,frame);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='slide' || p.hero.ability==='mine') {
    neonWeapon(p,color,frame);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='icebreaker' || p.hero.ability==='harpoon') {
    polarWeapon(p,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='tempo' || p.hero.ability==='hourglass') {
    sandsWeapon(p,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='forgeHammer' || p.hero.ability==='thorn') {
    if (p.hero.ability==='forgeHammer') fireHammer(p,color);
    else {
      if (p.action!=='special') ctx.rotate(-angle*.64);
      vineBow(p,frame,color);
    }
    ctx.restore();
    return;
  }
  if (p.hero.ability==='fans') {
    paperFan(p,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='ridge') {
    const u=p.action==='special' && !p.struck ? clamp(p.time/ridgeSpec.wind,0,1):0;
    if (u || moves[p.action]) {
      glow(0,0,22+u*36,color+'9f');
      ctx.beginPath();ctx.arc(0,0,14+12*u,0,TAU);
      ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.stroke();
    }
    ctx.restore();
    return;
  }
  line(-14,0,15,0,7,'#080c19');
  line(-13,0,14,0,3,'#9ba2ae');
  line(-8,0,5,0,5,'#20252e');
  line(11,-6,11,6,3,'#e9e5d9');
  if (p.hero.ability==='dive' || p.hero.ability==='phantom') {
    skyBlade(p.hero.ability,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='geyser' || p.hero.ability==='aegis') {
    tideWeapon(p,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='thunder' || p.hero.ability==='crescent') {
    stormWeapon(p,color);
    ctx.restore();
    return;
  }
  if (p.hero.ability==='beacon') {
    // Gaff head, with a broad brass spine and a recurved luminous tip.
    line(12,-9,12,9,3,'#ffcd79');
    for (const [width,tint] of [[17,color+'35'],[9,'#594330'],[6,color],[2,'#fffde1']]) {
      ctx.beginPath();
      ctx.moveTo(15,0);
      ctx.lineTo(70,-3);
      ctx.bezierCurveTo(97,-4,99,18,76,21);
      ctx.lineTo(81,14);
      ctx.lineJoin='round';
      ctx.lineWidth=width;
      ctx.strokeStyle=tint;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  for (const [w,alpha] of [[22,'19'],[14,'38'],[9,'80'],[6,'ff']]) line(15,0,99,0,w,color+alpha);
  line(14,0,100,0,3,'#fff');
  glow(16,0,22,color+'92');
  ctx.restore();
}
// Canvas filters can allocate an intermediate surface covering the entire
// current clip. Limit the flash to the transformed sprite, rounded outwards
// to device pixels. A brightness filter doesn't spread beyond the image.
function clipHitFlash() {
  const m=ctx.getTransform();
  // The 150 by 150 sprite spans [-75,75] by [-148,2]. Transform its centre
  // and half extents after camera motion, facing and the tilt from the hit.
  const x=m.e-73*m.c,y=m.f-73*m.d;
  const w=75*(Math.abs(m.a)+Math.abs(m.c)),h=75*(Math.abs(m.b)+Math.abs(m.d));
  const box=new Path2D();
  box.rect(Math.floor(x-w)-1,Math.floor(y-h)-1,Math.ceil(w*2)+3,Math.ceil(h*2)+3);
  ctx.resetTransform();
  ctx.clip(box);
  ctx.setTransform(m);
}
const mirrorTint=p=>['recall','grapple','roar','draw','stomp','antler'].includes(p.hero.ability)?'#77d9ff':'#ff6845';
const matchTint=(p,match)=>p.side && match.ids[0]===match.ids[1]?mirrorTint(p):p.hero.color;
// A slow device may simulate the entire 200 ms dash between two paints.
// Preserve its actual path until the next paint without delaying the match.
const unseenDashes=new WeakMap();
function rememberDash(p) {
  if (p.time===0) unseenDashes.set(p,{x:p.x,y:p.y,end:p.x,top:p.y,dir:p.heading});
  else {
    const trace=unseenDashes.get(p);
    if (trace) {trace.end=p.x;trace.top=p.y;}
  }
}
function showMissedDash(p,clock,color) {
  const trace=unseenDashes.get(p);
  if (!trace) return;
  if (p.action==='dash' || reduceWharfMotion.matches || (trace.end-trace.x)*trace.dir<32) {
    unseenDashes.delete(p);
    return;
  }
  trace.shown??=clock;
  const fade=1-(clock-trace.shown)/.14;
  if (fade<=0) {
    unseenDashes.delete(p);
    return;
  }
  ctx.save();
  ctx.globalAlpha=.66*fade;
  ctx.lineCap='round';
  for (let n=0;n<5;n++) {
    const y=floorY-40-n*26;
    const inset=(n-2)**2*9;
    line(trace.x+trace.dir*inset,y-trace.y,trace.end-trace.dir*(30+inset),y-trace.top,6-n%2*3,n===2?'#fff':color);
  }
  ctx.restore();
}
function fighterArt(p,t,mirror) {
  const color=mirror ? mirrorTint(p):p.hero.color;
  const sheet=sheetImage(p.hero);
  const [frame,angle]=pose(p,t);
  ctx.save();
  ctx.translate(p.x,floorY);
  ctx.scale(1,.15);
  glow(0,0,146,'#030713ed');
  glow(0,0,112,color+'55');
  ctx.restore();
  ctx.save();
  // Keep the lifted silhouette inside the stage without moving the hitbox.
  const wallRoom=Math.min(p.x,1280-p.x);
  const roll=p.grabbed && !reduceWharfMotion.matches ?
    -1.32*Math.sin(Math.PI*p.grabbed.progress)*clamp((wallRoom-70)/80,0,1):0;
  const margin=p.grabbed?117*(Math.cos(roll)-Math.sin(roll)):0;
  ctx.translate(clamp(p.x,margin,1280-margin),floorY-p.y);
  const bob=p.action==='idle' ? Math.sin(t*3+p.side)*.017:0;
  ctx.scale(p.dir*1.56,1.56*(1+bob));
  if (p.action==='walk') {
    const stride=Math.sin(p.time*18);
    ctx.translate(stride*3,-Math.abs(stride)*5);
    ctx.transform(1,0,.045*stride,1,0,0);
  }
  const attack=attackFor(p);
  if (attack) {
    const phase=p.time/attack.end;
    const reach=Math.sin(phase*Math.PI*2-Math.PI*.5);
    ctx.transform(1,0,-.08*reach,1,0,0);
  }
  if (p.grabbed) {
    ctx.translate(0,-73);
    ctx.rotate(roll);
    ctx.translate(0,73);
  } else if (p.action==='hurt') ctx.rotate(-.12*Math.sin(Math.min(1,p.time/.24)*Math.PI));
  if (p.shell && frame===18) {
    rollingShell(p,sheet,color);
    ctx.restore();
    return;
  }
  if (p.wheel && frame>=17) wheelFlight(p,color);
  else if (p.piston || p.action==='dash' ||
      (p.action==='special' && !['mine','trump','gear','piston','recall','chime','cannon','anchor','falcon','claw','pearl','surge','rail','grapple','wyrm','roar','draw','ram','javelin','stomp','scarab','jaws','graffiti','uppercut','flock','vaultFall','bunny','spring','pepper','wok','prism','shell','pollen','antler','lens'].includes(p.hero.ability))) {
    glow(0,-78,123,color+'77');
    for (let i=1;i<=3;i++) {
      ctx.globalAlpha=.21/i;
      ctx.drawImage(sheet,(frame%4)*384,Math.floor(frame/4)*384,384,384,-75-i*26*(p.piston?p.piston.dir*p.dir:1),-148,150,150);
    }
    ctx.globalAlpha=1;
  }
  if (p.action==='block' || p.shield>0) {
    ctx.beginPath();
    ctx.ellipse(6,-68,71,87,0,-1.25,1.25);
    const parry=p.action==='block' && p.time<parryWindow;
    ctx.strokeStyle=parry ? '#fff5aa':'#c4faff';
    ctx.fillStyle=parry ? '#ffcb4277':'#6caaff44';
    ctx.lineWidth=2;
    ctx.fill();
    ctx.stroke();
  }
  if (p.dive) wingFins(p,color);
  const flashing=p.flash>0 && p.action==='hurt' && 'filter' in ctx;
  if (flashing) {
    ctx.save();
    clipHitFlash();
    ctx.filter='brightness(2.8)';
  }
  // The brass cuff stays on Otto's wrist. Draw the detached glove at its contact point.
  const width=p.spring && frame===18 ? hands[p.hero.id][frame][0]:150;
  ctx.drawImage(sheet,frame%4*384,Math.floor(frame/4)*384,width*384/150,384,-75,-148,width,150);
  if (flashing) ctx.restore();
  if (p.hero.ability==='beacon' && p.retreating && p.action==='walk') {
    const [x,y]=hands[p.hero.id][frame];
    ctx.beginPath();
    ctx.moveTo(x-75,y-148);
    ctx.quadraticCurveTo(44,25,83+Math.sin(p.time*9)*15,-7);
    ctx.strokeStyle='#efbf6d';
    ctx.lineWidth=1.6;
    ctx.stroke();
  }
  if (axeArmored(p)) wolfArmor(p,color);
  blade(p,frame,angle,color);
  if (attack?.breaker && p.time<attack.wind) {
    const flash=p.time>=attack.wind-warningTime;
    const [x,y]=hands[p.hero.id][frame];
    ctx.translate(x-75,y-148);
    const precise=p.time>=attack.wind-parryWindow;
    glow(0,0,precise?42:flash?66:27,precise?'#fff397':'#ff772d');
    if (precise) {
      ctx.beginPath();
      ctx.arc(0,0,8+18*(attack.wind-p.time)/parryWindow,0,TAU);
      ctx.strokeStyle='#fff6a4';
      ctx.lineWidth=2;
      ctx.stroke();
      line(-41,0,41,0,2,'white');
      line(0,-18,0,18,2,'white');
    }
  }
  ctx.restore();
}
// The outer teeth mark the danger boundary. The fracture closes in on the blade.
function frostLine(x,progress,y=floorY) {
  ctx.save();
  ctx.translate(x,y);
  for (const direction of [-1,1]) {
    ctx.scale(direction,1);
    const edge=quakeRange;
    const end=edge*(1-progress);
    const fill=ctx.createLinearGradient(0,-quakeHeight,0,5);
    fill.addColorStop(0,'#68dbff00');
    fill.addColorStop(1,'#2a90ff70');
    ctx.fillStyle=fill;
    ctx.fillRect(0,-quakeHeight,edge,quakeHeight+5);
    line(edge,0,edge,-quakeHeight,4,'#dcfaff');
    line(edge,-quakeHeight,edge-12,-quakeHeight+13,4,'#dcfaff');
    line(0,2,edge,2,2,'#66ccff');
    ctx.beginPath();
    ctx.moveTo(edge,0);
    for (let d=edge-16;d>end;d-=16) ctx.lineTo(d,Math.sin(d*9)*7);
    ctx.lineTo(end,0);
    ctx.strokeStyle='#ddfaff';
    ctx.lineWidth=3;
    ctx.stroke();
    glow(end,0,32,'#97f2ffee');
    ctx.scale(direction,1);
  }
  ctx.restore();
}
function drawBeacon(p,mirror) {
  const {x,pulses,elapsed}=p.beacon;
  const color=mirror ? '#ff8155' : p.hero.color;
  const {radius,height,delay}=beaconSpec;
  ctx.save();
  ctx.translate(x,floorY);
  // The triangle is the signal. Jump clearance is constant across the full span.
  ctx.fillStyle=color+'24';
  ctx.fillRect(-radius,-height,2*radius,height);
  ctx.strokeStyle=color;
  ctx.lineWidth=1.6;
  ctx.strokeRect(-radius,-height,2*radius,height);
  for (const dir of [-1,1]) {
    const edge=dir*radius;
    line(edge,-height,edge-dir*12,-height,4,color);
    line(edge,-height,edge,-height+10,4,color);
  }
  ctx.fillStyle='#041825bc';
  ctx.beginPath();
  ctx.moveTo(-radius,0);
  ctx.lineTo(0,-height);
  ctx.lineTo(radius,0);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth=3;
  ctx.strokeStyle=color;
  ctx.stroke();
  const left=1-elapsed/delay;
  glow(0,-12,50-24*left,color+'ba');
  for (let i=0;i<3;i++) {
    const cx=(i-1)*28;
    line(cx-10,-9,cx+10,-9,6,i<pulses?'#596471':'#ffde85');
  }
  // One or two gold rings also identify the owner in mirror matches.
  for (let i=0;i<=p.side;i++) {
    ctx.beginPath();
    ctx.arc(0,-25,6+i*4,0,TAU);
    ctx.strokeStyle='#fff4c4';
    ctx.lineWidth=2;
    ctx.stroke();
  }
  ctx.restore();
}
function particles(effect) {
  const {x,y,age,color,seed,type}=effect;
  const u=age/.52;
  ctx.save();
  ctx.translate(x,floorY-y);
  ctx.globalAlpha=1-u;
  if (type.startsWith('tempo') || type.startsWith('sand')) {
    sandsEffect(effect,u,color);
  } else if (type.startsWith('lens')) {
    lighthouseFlash(type,u,color);
  } else if (type.startsWith('pollen') || type.startsWith('antler')) {
    gardenImpact(effect,u,color);
  } else if (type.startsWith('prism') || type.startsWith('shell')) {
    crystalImpact(effect,u,color);
  } else if (type.startsWith('pepper') || type.startsWith('wok')) {
    kitchenImpact(effect,u,color);
  } else if (type.startsWith('bunny') || type.startsWith('spring')) {
    toyboxImpact(effect,u,color);
  } else if (type.startsWith('flock') || type.startsWith('vault')) {
    nocturneImpact(effect,u,color);
  } else if (type.startsWith('graffiti') || type.startsWith('uppercut')) {
    streetImpact(effect,u,color);
  } else if (type.startsWith('scarab') || type.startsWith('jaws')) {
    nileImpact(effect,u,color);
  } else if (type.startsWith('javelin') || type.startsWith('stomp')) {
    olympusImpact(effect,u,color);
  } else if (type.startsWith('draw') || type.startsWith('ram')) {
    westImpact(effect,u,color);
  } else if (type.startsWith('wyrm') || type.startsWith('roar')) {
    templeImpact(effect,u,color);
  } else if (type.startsWith('rail') || type.startsWith('grapple')) {
    orbitImpact(effect,u,color);
  } else if (type.startsWith('pearl') || type.startsWith('surge')) {
    depthsImpact(effect,u,color);
  } else if (type.startsWith('falcon') || type.startsWith('claw')) {
    huntImpact(effect,u,color);
  } else if (type.startsWith('cannon') || type.startsWith('anchor')) {
    fleetImpact(effect,u,color);
  } else if (type.startsWith('chime') || type.startsWith('recall')) {
    forestImpact(effect,u,color);
  } else if (type.startsWith('gear') || type.startsWith('piston')) {
    steamImpact(effect,u,color);
  } else if (type.startsWith('wheel') || type.startsWith('trump')) {
    circusImpact(effect,u,color);
  } else if (type.startsWith('slide') || type.startsWith('mine')) {
    neonEffect(effect,u,color);
  } else if (type.startsWith('axe') || type.startsWith('harpoon')) {
    polarImpact(effect,u,color);
  } else if (type.startsWith('hammer') || type.startsWith('thorn')) {
    emberBurst(type,u,color);
  } else if (type==='dodge') {
    ctx.scale(effect.dir,1);
    const shift=140*u;
    for (let i=-2;i<=2;i++) {
      const y=i*27;
      const x=shift-14*Math.abs(i);
      line(x-135,y,x,y,3*(1-u),i%2?'#ffdb75':'#92faff');
    }
    for (let i=0;i<3;i++) {
      const x=shift-i*35;
      const tint=i===0?'#ffdb75':'#d4ffff';
      for (const side of [-1,1]) line(x-22,side*34,x,0,7*(1-u),tint);
    }
  } else if (type.startsWith('dive') || type.startsWith('phantom')) {
    skyBurst(type,u,effect.dir,color);
  } else if (type==='fanOpen' || type==='fanFinish') {
    fanSweep(u,effect.dir,color,type==='fanFinish');
  } else if (type==='ridgeBreak' || type==='ridgeLaunch') {
    rockSpray(u,color,type==='ridgeBreak');
  } else if (type==='geyser') {
    waterBurst(u,color);
  } else if (type==='aegis' || type==='sunburst' || type==='catch') {
    sunWave(u,color,type);
  } else if (type==='thunder') {
    thunderArc(seed,u,color,effect.dir);
  } else if (type==='gust') {
    for(let i=0;i<3;i++){
      ctx.beginPath();
      ctx.ellipse(0,0,8+u*56,20+u*78,.45,seed+i*2+u*7,seed+i*2+u*7+1.55);
      ctx.strokeStyle=i===0 ? '#ffefff':color;
      ctx.lineWidth=5*(1-u);
      ctx.stroke();
    }
  } else if (type==='pulse') {
    for (const side of [-1,1]) {
      const x=side*beaconSpec.radius;
      line(x,0,0,-beaconSpec.height-80*u,7*(1-u),color);
      line(0,-8,x,-100*u,4*(1-u),'#ffe796');
    }
    glow(0,-20,90*(1-u),'#fff9bfba');
  } else if (type==='damage') {
    caption('−'+effect.damage,0,-u*66,26,'#ffeec0');
  } else if (type==='sparks') {
    if (u<.32) glow(0,0,113*(1-u),'#fff9df');
    for (let i=0;i<30;i++) {
      const angle=seed+i*2.4;
      const speed=50+180*Math.abs(Math.sin(i*34+seed));
      const dx=Math.sin(angle)*speed;
      const dy=Math.cos(angle)*speed;
      line(dx*u,dy*u+78*u*u,dx*(u+.13),dy*(u+.13)+78*u*u,i%3+1,i%2 ? '#fff4bf':color);
    }
  } else if (type==='dash') {
    for (let i=0;i<16;i++) {
      const h=Math.sin(i*17)*87;
      line(0,h,(i*12+65)*effect.dir,h,2,color+'94');
    }
  } else if (type==='quake') {
    frostLine(0,1,0);
  } else if (type==='ice') {
    for (let i=-4;i<=4;i++) {
      const x=i*(15+20*u);
      const h=(1-u)*(54+53*Math.abs(Math.cos(i*4)));
      ctx.beginPath();
      ctx.moveTo(x-10,0);
      ctx.lineTo(x*1.55,-h);
      ctx.lineTo(x+10,0);
      ctx.fillStyle='#63c9ffbc';
      ctx.fill();
      line(x-10,0,x*1.55,-h,3,'#e7ffff');
    }
  } else {
    const r=type==='ring' ? 350*u:140*Math.abs(1-u*1.5);
    ctx.beginPath();
    ctx.arc(0,0,r,0,TAU);
    ctx.strokeStyle=color;
    ctx.lineWidth=10*(1-u);
    ctx.stroke();
    glow(0,0,r+1,color+'88');
  }
  ctx.restore();
}
const reduceWharfMotion=matchMedia('(prefers-reduced-motion: reduce)');
const wharfOpenings=new WeakMap();
function wharfPhase(match) {
  // Survival numbers bouts across different maps, not rounds on this one.
  if (match.mode==='survival' || match.practice || match.round===1) return 0;
  if (!wharfOpenings.has(match)) wharfOpenings.set(match,match.clock);
  return reduceWharfMotion.matches ? 8 : match.clock-wharfOpenings.get(match);
}
function cabin(x,y,slant,open) {
  ctx.save();
  ctx.translate(x,y);
  ctx.transform(1,slant,0,1,0,0);
  ctx.fillStyle='#251623';
  ctx.fillRect(-13,-6,26,13);
  ctx.fillStyle='#ffda80';
  ctx.fillRect(-12,-5,24,11);
  for (const i of [-6,0,6]) line(i,-6,i,6,1.3,'#7a3e24');
  for (const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    const edge=12*open;
    ctx.fillStyle='#221f32';
    ctx.fillRect(edge,-6,12-edge*.68,13);
    for (let j=-4;j<7;j+=3) line(edge,j,12+edge*.32,j,1,'#684235');
    line(edge,-6,edge,7,1.2,'#bb7946');
    ctx.restore();
  }
  if (open) {
    ctx.globalAlpha=open;
    glow(0,1,49,'#ff852c99');
    glow(0,2,18,'#fff1929e');
  }
  ctx.restore();
}
function skyLantern(x,y,scale,tilt,alpha) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(tilt);
  ctx.scale(scale,scale);
  ctx.globalAlpha=alpha;
  glow(0,1,44,'#ff6f2385');
  const paper=ctx.createLinearGradient(0,-14,0,12);
  paper.addColorStop(0,'#ea5a39');
  paper.addColorStop(.48,'#ff9f43');
  paper.addColorStop(1,'#fff2a2');
  ctx.fillStyle=paper;
  ctx.beginPath();
  ctx.moveTo(-7,10);
  ctx.quadraticCurveTo(-13,-11,-8,-13);
  ctx.quadraticCurveTo(0,-16,8,-13);
  ctx.quadraticCurveTo(13,-11,7,10);
  ctx.quadraticCurveTo(0,14,-7,10);
  ctx.fill();
  line(-5,-13,-3,10,1,'#ffeba370');
  line(6,-13,4,10,1,'#bc4a3070');
  ctx.beginPath();
  ctx.ellipse(0,10,7,2,0,0,TAU);
  ctx.fillStyle='#ffde87';
  ctx.fill();
  ctx.strokeStyle='#a9422f';
  ctx.lineWidth=1.5;
  ctx.stroke();
  glow(0,6,10,'#fff8c0ee');
  ctx.restore();
}
// Sample two of every five decorative particles. Alternating the stride
// preserves both sides and the three colour bands in patterned effects.
// Never thin out combat warnings, attacks or the interactive HUD.
function sceneryStep(i=0) {
  const sparse=save.lightGraphics===true ||
    (view==='fight' && fieldTier[fieldLayout]===2);
  return sparse ? (i%5===0 ? 3:2):1;
}
function wharfBackdrop(bg,match,dx,portrait=false) {
  bg=bg.image || bg;
  const still=reduceWharfMotion.matches;
  const t=still ? 0:match.clock;
  const age=wharfPhase(match);
  const open=clamp(age/.95,0,1);
  ctx.save();
  if (still && !portrait) ctx.setTransform(canvas.width/1280,0,0,canvas.height/720,0,0);
  else if (!still) ctx.translate(-dx,0);
  // Frame both boats. Split at the waterline and quay to keep the skyline
  // proportional while bringing the deck up behind the fighters' feet.
  ctx.drawImage(bg,0,0,1912,386,-247,-8,1660,366);
  ctx.drawImage(bg,0,386,1912,99,-247,358,1660,162);
  ctx.drawImage(bg,0,485,1912,152,-247,520,1660,208);
  // Mist softens the dark pilings behind fighters at the edges of the quay.
  glow(61,461,188,'#a0ceff40');
  glow(1227,461,188,'#a0ceff40');
  cabin(143,225,.19,open);
  cabin(1138,253,-.21,open);
  for (let i=0;i<84;i+=sceneryStep(i)) {
    const wave=t*(1.1+i%6*.13)+i*7.17;
    const x=202+(i*263)%899+9*Math.cos(wave);
    ctx.fillStyle=i%4 ? '#76dcfc':'#ffb461';
    ctx.globalAlpha=.08+.08*Math.sin(wave*1.3);
    ctx.fillRect(x,362+(i*137)%151,6+4*Math.sin(wave),1.4);
  }
  ctx.globalAlpha=1;
  if (age>0) for (let i=0;i<18;i+=sceneryStep(i)) {
    const side=i%2 ? -1:1;
    const start=age-.46-i*.58;
    if (start<0) break;
    const u=(start%(10+i%4))/(10+i%4);
    const lift=u*(.65+.35*u);
    const spread=74+(i*89)%244;
    const x=side>0?202:1081;
    const y=side>0?231:256;
    skyLantern(x+side*spread*u+15*Math.sin(i+u*6),y-240*lift,
      (.38+(i*17)%11*.065)*(1-.42*u),.15*Math.sin(i*5+u*8),
      Math.min(1,u*14,(1-u)*6));
  }
  ctx.restore();
}
// Fixed light pools flicker by opacity alone. When the mobile camera
// holds, rasterize just the visible part once in native canvas pixels.
// Keep animated or rotating gradients on their normal drawing path.
function clearStageLights(view) {
  if (!view?.lights) return;
  for (const tile of view.lights.values()) tile.layer.width=0;
  view.lights.clear();
  view.lightPixels=0;
}
function stageLight(sourceX,y,r,color,dx=0) {
  const x=sourceX-dx;
  const view=stillView || wideView;
  if (!view?.valid || view.lightsDisabled) return glow(x,y,r,color);
  const tiles=view.lights??=new Map();
  // The landscape camera can settle by subpixel amounts. Use the fixed
  // location in the artwork so this drift never allocates another tile.
  const key=sourceX+','+y+','+r+color;
  let tile=tiles.get(key);
  if (!tile) {
    const m=ctx.getTransform();
    if (m.b || m.c || m.a<=0 || m.d<=0) return glow(x,y,r,color);
    const left=Math.max(0,Math.floor(m.a*(x-r)+m.e));
    const top=Math.max(0,Math.floor(m.d*(y-r)+m.f));
    const w=Math.min(canvas.width,Math.ceil(m.a*(x+r)+m.e))-left;
    const h=Math.min(canvas.height,Math.ceil(m.d*(y+r)+m.f))-top;
    if (w<=0 || h<=0) return;
    // At most 1 MiB of extra RGBA pixels for the active stage.
    const pixels=(view.lightPixels||0)+w*h;
    if (pixels>262144) return glow(x,y,r,color);
    const layer=document.createElement('canvas');
    layer.width=w;
    layer.height=h;
    const g=layer.getContext('2d');
    const disable=()=>{
      view.lightsDisabled=true;
      clearStageLights(view);
    };
    if (!g || g.isContextLost?.()) {
      layer.width=0;
      disable();
      return glow(x,y,r,color);
    }
    layer.addEventListener('contextlost',disable);
    g.setTransform(m.a,0,0,m.d,m.e-left,m.f-top);
    glow(x,y,r,color,g);
    tile={layer,left,top};
    tiles.set(key,tile);
    view.lightPixels=pixels;
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(tile.layer,tile.left,tile.top);
  ctx.restore();
}
// Keep all motion above the playing surface and use the match clock, so
// pausing the game also stops wind and the distant induction arcs.
function mountainWeather(stage,time) {
  const t=reduceWharfMotion.matches ? 0:time;
  ctx.save();
  if (stage==='forge') {
    const phase=t%6.4;
    for (const x of [130,1120]) {
      stageLight(x,490,247,'#ff5b183e');
      for (let i=0;i<24;i+=sceneryStep(i)) {
        const u=(t*(.18+.01*(i%4))+i*.618)%1;
        ctx.globalAlpha=(1-u)*.85;
        const px=x+(i*113%270)-135+18*Math.sin(t*1.6+i+u*7);
        const y=526-u*380;
        line(px,y,px+2,y-3-i%7,1.2+i%2,i%3?'#ff9540':'#fff8b3');
      }
    }
    if (phase>5.8) {
      const a=(phase-5.8)/.6;
      ctx.globalAlpha=Math.sin(a*Math.PI)*.54;
      const x=Math.floor(t/6.4)%2 ? 328:980;
      stageLight(x,95,225,'#96caff99');
      let px=x,py=-20;
      for(let i=1;i<13;i++){
        const nx=x+Math.sin(i*9.1+Math.floor(a*4))*19+4*i;
        line(px,py,nx,i*17,2,'#c5f0ff');
        px=nx;py=i*17;
      }
    }
  } else {
    // Petals at three depths follow the same crosswind.
    for(let i=0;i<45;i+=sceneryStep(i)) {
      const layer=i%3,phase=t*(.95+layer*.2)+i;
      const x=(i*407+(51+layer*35)*t+24*Math.sin(phase))%1370-40;
      const y=20+(i*113+t*(16+6*layer))%485+16*Math.sin(phase);
      ctx.globalAlpha=.36+.2*layer;
      ctx.fillStyle=i%2?'#fee1f3':'#ff89c1';
      ctx.beginPath();
      ctx.ellipse(x,y,1.3+layer*.6,3+layer,phase,0,TAU);
      ctx.fill();
    }
    for(let i=0;i<3;i++){
      const u=(t*.24+i*.36)%1,x=2000*u-400;
      const y=188+i*122+16*Math.sin(t+i);
      ctx.globalAlpha=Math.sin(u*Math.PI)*.42;
      ctx.beginPath();
      ctx.moveTo(x-250,y-14);
      ctx.quadraticCurveTo(x-124,y+22,x,y);
      ctx.strokeStyle='#fff';ctx.lineWidth=1.3;
      ctx.stroke();
    }
  }
  ctx.restore();
}
// Two distant layers. Motion follows the match clock, including pauses.
function tideWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  if (stage==='lagoon') {
    // A shoal passes behind the plaza. Tails move independently.
    ctx.fillStyle='#011d34b5';
    ctx.beginPath();
    for (let i=0;i<18;i+=sceneryStep(i)) {
      const x=(t*65+103*i%273)%1720-360-dx*.5;
      const y=260+Math.sin(t*.82+i)*31+Math.cos(i*5.1)*40;
      const tail=Math.sin(9*t+i)*3;
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x-6,y-6,x-16,y);
      ctx.lineTo(x-21,y-3+tail);ctx.lineTo(x-21,y+3+tail);ctx.lineTo(x-16,y);
      ctx.quadraticCurveTo(x-6,y+6,x,y);
    }
    ctx.fill();
    ctx.beginPath();
    for (let i=0;i<28;i+=sceneryStep(i)) {
      const x=(i*417)%1280+9*Math.sin(t*1.4+i),y=550-(i*307+t*(32+i%20))%570;
      const r=1.5+i%4;
      ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);
    }
    ctx.strokeStyle='#abfff88c';ctx.lineWidth=1.3;ctx.stroke();
    for(let i=0;i<23;i+=sceneryStep(i)){
      const x=(i*271)%1140+80+Math.sin(t+i*2)*36;
      const y=535+i*79%39;
      line(x,y,x+10+8*Math.sin(t*3+i),y,1.5,'#a7fffa87');
    }
  } else {
    const cx=1060,cy=148;
    ctx.globalAlpha=.4+.21*Math.sin(t*1.8);
    stageLight(cx,cy,173,'#ffb83a90',dx);
    ctx.translate(cx-dx,cy);
    ctx.rotate(t*.13);
    ctx.beginPath();
    for (let i=0;i<36;i++) {
      const cos=Math.cos(i*TAU/36),sin=Math.sin(i*TAU/36);
      const radius=i%3?108:128;
      ctx.moveTo(91*cos,91*sin);ctx.lineTo(radius*cos,radius*sin);
    }
    ctx.lineWidth=2;ctx.strokeStyle='#fff2a4';ctx.stroke();
    ctx.rotate(-t*.13);ctx.translate(-cx,-cy);
    ctx.globalAlpha=.78;
    for (let i=0;i<54;i+=sceneryStep(i)) {
      const x=(i*179+t*(45+i%17))%1350-25;
      const y=556-(i*113+t*(16+i%25))%551+12*Math.sin(t+i);
      ctx.fillStyle=i%3?'#ffd995':'#f48c4e';
      ctx.fillRect(x,y,2+i%4,1.5);
    }
  }
  ctx.restore();
}
// The panorama and the lights use the same camera offset. Only the nearer
// leaves have parallax. Nothing here changes the simulation.
function maskWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  const night=stage==='festival';
  ctx.save();
  if (night) {
    // Two fireworks above the distant roofs, staggered to leave quiet gaps.
    for(let k=0;k<2;k++){
      const u=(t+1.8*k)%4.7;
      if (u>1.45) continue;
      const x=(k?897:508)-dx,y=k?204:160;
      const r=111*(1-Math.exp(-u*2));
      ctx.globalAlpha=.86*Math.sin(Math.PI*u/1.45);
      ctx.beginPath();
      for(let i=0;i<32;i+=sceneryStep(i)){
        const a=i*TAU/32,cs=Math.cos(a),sn=Math.sin(a);
        const reach=r*(i%2?.72:1);
        ctx.moveTo(x+reach*cs,y+reach*sn+31*u*u);
        ctx.lineTo(x+(reach-9)*cs,y+(reach-9)*sn+27*u*u);
      }
      ctx.strokeStyle=k?'#ffc6b9':'#ffdf7c';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.globalAlpha=.42+.17*Math.sin(t*2);
    glow(844-dx,96,85,'#ffd89e82');
  } else {
    ctx.globalAlpha=.53+.28*Math.sin(1.65*t);
    glow(1118-dx,146,103,'#55ffbd');
    glow(1053-dx,195,55,'#36ffae');
    // Sunlit spray drifting off the waterfall.
    ctx.beginPath();
    for(let i=0;i<40;i+=sceneryStep(i)){
      const x=(i*79%202)-14-dx;
      const y=185+(i*219+t*(185+i%8))%321;
      ctx.moveTo(x,y);ctx.lineTo(x-1,y+9+i%21);
    }
    ctx.strokeStyle='#d3fffecd';ctx.lineWidth=1.6;ctx.stroke();
  }
  ctx.globalAlpha=.72;
  for(let i=0;i<24;i+=sceneryStep(i)) {
    const y=(i*351+t*(39+i%17))%610-30;
    const x=(i*223+t*(43+i%13))%1510-85-dx*1.34+25*Math.sin(i+t);
    ctx.fillStyle=night?(i%2?'#ff9b9b':'#ff4760'):(i%2?'#c9ee64':'#236649');
    ctx.beginPath();
    ctx.ellipse(x,y,2.7,4+1.7*Math.sin(t*3+i),i+t,0,TAU);
    ctx.fill();
  }
  ctx.restore();
}
// Air currents and crystal motes share the fight clock. The portal ring
// and sun are fixed in the panorama, while nearby particles have parallax.
function skyWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  if (stage==='clouds') {
    ctx.globalAlpha=.5+.2*Math.sin(t*1.8);
    stageLight(961,114,121,'#fffba9c9',dx);
    ctx.globalAlpha=.65;
    ctx.beginPath();
    for(let i=0;i<9;i+=sceneryStep(i)) {
      const u=(t*24+i*971)%1610-214;
      const v=284+42*Math.sin(t*.6+i)+Math.sin(3*i)*59;
      const span=5+3*Math.cos(i),flap=span*Math.sin(t*5+i);
      ctx.moveTo(u-span,v-flap);
      ctx.quadraticCurveTo(u-1,v-1-flap,u,v);
      ctx.quadraticCurveTo(u+2,v-1-flap,u+span,v-flap);
    }
    ctx.lineWidth=2;ctx.strokeStyle='#26354c';ctx.stroke();
    ctx.beginPath();
    for(let i=0;i<23;i+=sceneryStep(i)) {
      const x=(i*601+t*(91+11*(i%6)))%1512-110-dx*.7;
      const y=234+i*103%346+Math.sin(i+t*.91)*9;
      ctx.moveTo(x,y);ctx.lineTo(x+14+i%7*3,y-2);
    }
    ctx.lineWidth=1.7;ctx.strokeStyle='#fff8e177';ctx.stroke();
  } else {
    const x=1075;
    ctx.globalAlpha=.47+.2*Math.sin(2*t);
    stageLight(x,247,154,'#d79affb8',dx);
    for(let i=0;i<28;i+=sceneryStep(i)) {
      const y=586-(t*(19+i%11)+163*i)%584;
      const cx=(i*2053%1320)-dx*.6+Math.sin(i+t*.61)*17;
      const r=2+i%5;
      ctx.fillStyle=i%2?'#ffbcff':'#a6dbff';
      ctx.beginPath();
      ctx.moveTo(cx,y-r*1.9);ctx.lineTo(cx+r*.72,y);
      ctx.lineTo(cx,y+r*1.9);ctx.lineTo(cx-r*.72,y);ctx.fill();
    }
    ctx.globalAlpha=.78;
    ctx.strokeStyle='#f7dfffbd';ctx.lineWidth=1.6;
    ctx.beginPath();
    for(let i=0;i<17;i+=sceneryStep(i)) {
      const cx=x-dx+62*Math.sin(i*9+t*.95),y=488+i*5;
      ctx.moveTo(cx-8,y);
      ctx.lineTo(cx+10+7*Math.sin(t+i),y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
// Link the firelight and reflected sparks to the lava stream in the panorama.
function emberWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  if (stage==='caldera') {
    const source=136-dx;
    ctx.globalAlpha=.69+.15*Math.cos(t*8)+.07*Math.sin(t*19);
    ctx.translate(source,568);
    glow(0,0,104,'#ff7d28dd');
    for (let i=0;i<22;i+=sceneryStep(i)) {
      const age=(t*.57+i*.31)%1;
      const speed=63+(i*97)%172;
      const side=i%2 ? -1:1;
      const x=side*speed*age;
      const y=-(i*73%130+40)*4*age*(1-age);
      ctx.globalAlpha=.95-age*.91;
      line(x,y,x+side*3,y+10*(age-.5),2+i%3,i%3?'#ff9e32':'#ffee9c');
    }
    for(let i=0;i<12;i+=sceneryStep(i)) {
      const x=Math.sin(t*2.2+i*11)*36;
      const r=16+11*Math.sin(t+i*7);
      ctx.globalAlpha=.4-i*.026;
      line(x-r,11+i*8,x+r,11+i*8,2,'#ffac39');
    }
    ctx.translate(-source,-568);
    for (let i=0;i<26;i+=sceneryStep(i)) {
      const u=(.12*t+i*.27)%1;
      const x=i*383%1450-120+154*u+21*Math.sin(t+i)-dx*.45;
      const y=560-454*u;
      ctx.globalAlpha=.86*Math.sin(u*Math.PI);
      line(x,y,x+3,y-7,1+i%3,'#ffb955');
    }
  } else {
    // Drifting petals turn on their long axis. Fireflies pulse independently.
    for (let i=0;i<15;i+=sceneryStep(i)) {
      const age=(i*.33+t*(.07+.006*(i%7)))%1;
      const x=(i*941+age*250)%1460-110-dx*.58+Math.sin(t*1.7+i)*28;
      ctx.globalAlpha=.91*Math.sin(age*Math.PI);
      ctx.beginPath();
      ctx.ellipse(x,age*612,7,1+Math.abs(3*Math.sin(t*2+i)),Math.cos(t+i)*1.32,0,TAU);
      ctx.fillStyle=i%2?'#ffceb1':'#e8ffa8';
      ctx.fill();
    }
    for (let i=0;i<23;i+=sceneryStep(i)) {
      ctx.globalAlpha=.28+.7*Math.abs(Math.sin(t*1.4+i));
      ctx.save();
      ctx.translate(i*329%1370-25-dx*.7+32*Math.sin(i+t),540-i*67%379+19*Math.cos(t*1.6+i));
      glow(0,0,13,'#adff77dc');
      ctx.fillStyle='#fcffb4';
      ctx.fillRect(-1.6,-1.6,3.2,3.2);
      ctx.restore();
    }
  }
  ctx.restore();
}
// The clock's hand is anchored to the jewel in the painted dial. Use the
// same world transform as the background when the portrait camera moves.
function sandsWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  if (stage==='clocktower') {
    ctx.translate(638-dx,182);
    ctx.rotate(t*TAU/60);
    const point=-176;
    ctx.beginPath();
    ctx.moveTo(0,point);
    ctx.lineTo(9,point+38);
    ctx.lineTo(3,point+32);
    ctx.lineTo(4,0);
    ctx.lineTo(-4,0);
    ctx.lineTo(-3,point+32);
    ctx.lineTo(-9,point+38);
    ctx.closePath();
    ctx.fillStyle='#ffedac';
    ctx.strokeStyle='#633768';
    ctx.lineWidth=2;ctx.stroke();ctx.fill();
    glow(0,point,27,'#ffe99add');
    ctx.beginPath();ctx.arc(0,0,19,0,TAU);
    ctx.fillStyle='#7a29a6';ctx.fill();
    ctx.strokeStyle='#ffd884';ctx.lineWidth=4;ctx.stroke();
    glow(0,0,39+6*Math.sin(t*4),'#fff0ff');
    for(let i=0;i<11;i+=sceneryStep(i)) {
      const a=t*.14+TAU*i/11;
      const r=151+i%3*23;
      ctx.globalAlpha=.5+.4*Math.sin(t*2+i);
      glow(r*Math.cos(a),r*Math.sin(a),8,'#fff6c9');
    }
  } else {
    // Sunlit sand moves in low, trailing gusts across the gate.
    ctx.globalAlpha=.4+.12*Math.sin(t*2);
    stageLight(646,99,202,'#ffe183',dx);
    ctx.strokeStyle='#ffe196';
    ctx.beginPath();
    for(let i=0;i<43;i+=sceneryStep(i)) {
      const x=(t*(93+i*7%100)+i*437)%1640-180-dx;
      const y=537-(i*59%265)+17*Math.sin(t*2+i);
      ctx.moveTo(x,y);
      ctx.lineTo(x+2+i%9,y-1);
    }
    ctx.lineWidth=2;ctx.stroke();
    for(let i=0;i<6;i++) {
      const x=(t*128+i*281)%1780-220-dx;
      const y=565+7*Math.sin(t*1.7+i);
      ctx.globalAlpha=.32;
      ctx.save();ctx.translate(x,y);ctx.scale(1,.1);
      glow(0,0,184,'#ffd49c');ctx.restore();
    }
  }
  ctx.restore();
}
// Stage coordinates track the background pan. The simulation clock also
// freezes snow and sparks when the player pauses or enters hit stop.
function northWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  ctx.translate(-dx,0);
  if (stage==='fjord') {
    ctx.globalAlpha=.48+.14*Math.sin(t*1.55);
    ctx.beginPath();
    for (let i=0;i<62;i+=sceneryStep(i)) {
      const x=(i*317+53*t)%1712-210;
      const y=(i*193+t*(41+i%5*13))%600;
      const r=i%3+1;
      ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);
    }
    ctx.fillStyle='#e0ffff';ctx.fill();
    for (let i=0;i<12;i+=sceneryStep(i)) {
      const x=612+Math.sin(t*.36+i*43)*74;
      line(x,527+i*4,x+38+Math.cos(t*3+i)*21,527+i*4,2,'#baf5ff');
    }
  } else {
    for (const x of [204,1081]) {
      ctx.globalAlpha=.86+.12*Math.cos(t*9+x);
      stageLight(x,432,112,'#ff84049d');
      stageLight(x,442,46,'#ffec79e3');
      for (let i=0;i<21;i+=sceneryStep(i)) {
        const a=(t*(.45+.05*(i%5))+i*.381)%1;
        const pos=x+32*Math.cos(7*a+i*9);
        ctx.globalAlpha=1-a;
        line(pos,441-a*160,pos+2,436-a*160,2.5,i%2?'#ff9f19':'#fff2a6');
      }
    }
  }
  ctx.restore();
}
const mapleLeaf=new Path2D('M0 7L-1 2L-8 2L-5 0L-9 -4L-3 -3L-2 -7L0 -4L3 -11L4 -3L9 -5L6 0L8 1L1 3Z');
// One shoal crosses the reef. The gate's current follows the carved ring.
// The arena clock also pauses during hit stop.
const reefFish=new Path2D('M-15 1 Q-3 -12 17 -1 Q6 9 -8 4 L-19 8 L-16 1 L-20 -7 L-9 -3Z');
// The ships and ice fragments live on the same plane as the launch towers.
const orbitShip=new Path2D('M-42 -4 L-51 -16 L-40 -16 L-17 -5 L1 -8 L30 -4 L49 2 L-12 6 L-37 17 L-46 14 L-32 5 L-44 4Z');
const moonRock=new Path2D('M-9 -14 L4 -15 L14 -5 L11 8 L-4 13 L-12 6 L-14 -4Z');
// Wind carries bamboo leaves over the water and lanterns above the palace.
const bambooLeaf=new Path2D('M-22 0Q-2 -11 22 0Q-4 8 -22 0Z');
// Both panoramas move with the camera. Keep particles above the combat lane.
const petal=new Path2D('M-8 0Q-3 -8 9 -2Q6 5 -8 0Z');
function crystalWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='geode') {
    ctx.globalAlpha=.42+.19*Math.sin(t*2.5);
    stageLight(638,147,178,'#ff92d6bf');
    stageLight(630,440,124,'#ffc6ff91');
    for (let i=0;i<25;i+=sceneryStep(i)) {
      const u=i*.56+t*.33;
      const shine=Math.max(0,Math.sin(u*TAU))**6;
      if (shine<.07) continue;
      const x=i*283%1744-235,y=60+i*163%334,w=3+8*shine;
      ctx.globalAlpha=shine;
      line(x-w,y,x+w,y,1.8,'#ffe5ff');
      line(x,y-w*1.4,x,y+w*1.4,2,'#fff9e9');
    }
    for (let i=0;i<24;i+=sceneryStep(i)) {
      const x=155+(i*169)%920+14*Math.cos(i+t*2),y=448+i*29%105;
      ctx.globalAlpha=.34+.28*Math.sin(i+t*4);
      line(x,y,x+9+18*Math.sin(i),y,3,i%2?'#ffc6fe':'#82e8ff');
    }
  } else {
    ctx.globalAlpha=.44+.12*Math.sin(t*1.7);
    stageLight(1140,95,164,'#ffbb419e');
    // Wind over the valley blows the maple leaves away from the temple.
    for (let i=0;i<26;i+=sceneryStep(i)) {
      const u=(t*.085+i*.618)%1;
      const x=i*81%1632-343+u*320+42*Math.sin(i+5*u);
      const y=540*u+24*Math.sin(t*2+i);
      ctx.globalAlpha=.9*Math.sin(Math.PI*u);
      ctx.fillStyle=i%2?'#f34125':'#ff9034';
      ctx.beginPath();ctx.ellipse(x,y,8,2.8,3*u+i+Math.sin(i+t*3),0,TAU);ctx.fill();
    }
  }
  ctx.restore();
}
function kitchenWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='bistro') {
    const light=.62+.13*Math.sin(t*9)+.11*Math.cos(t*13);
    ctx.globalAlpha=light;
    stageLight(709,331,174,'#ff9e32E6');
    for (let i=0;i<7;i+=sceneryStep(i)) {
      ctx.save();ctx.translate(615+31*i,378+7*Math.sin(i));
      ctx.rotate(.14*Math.sin(t*7+i));ctx.scale(.58,.8+.24*Math.sin(t*8+i)-.06*Math.abs(i-3));
      kitchenFill(flarePetal,'#fff687');ctx.restore();
    }
    for (let i=0;i<21;i+=sceneryStep(i)) {
      const u=(i*.718+t*.55)%1;
      ctx.globalAlpha=Math.sin(Math.PI*u);
      const x=581+i*71%251+13*Math.cos(i+t*4),y=388-u*(142+48*Math.sin(i));
      line(x,y,x+2,y+5,3,'#fff4aa');
    }
  } else {
    ctx.globalAlpha=.48+.22*Math.sin(3*t);
    stageLight(405,98,122,'#91e6ffe3');
    for (const x of [143,1188]) {
      ctx.globalAlpha=.6+.16*Math.sin(t*4+x);
      stageLight(x,357,80,'#ffb33abb');
    }
    for (let i=0;i<34;i+=sceneryStep(i)) {
      const u=(i*.617+t*.12)%1;
      const x=i*151%1670-156+42*Math.cos(i+t*2)+u*62;
      ctx.globalAlpha=.84*Math.sin(Math.PI*u);
      ctx.beginPath();ctx.ellipse(x,u*589,6,2.6,t*3+i,0,TAU);
      ctx.fillStyle=i%2?'#ffc4dc':'#ff749b';ctx.fill();
    }
    // Broken highlights on moving water between the stalls.
    for (let i=0;i<15;i+=sceneryStep(i)) {
      const x=239+(i*163)%870+Math.sin(t*3+i)*12,y=504+i*17%61;
      ctx.globalAlpha=.34+.24*Math.cos(t*6+i);
      line(x,y,x+16,y,3,i%3?'#abecff':'#ffdc91');
    }
  }
  ctx.restore();
}

function toyboxWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  const shop=stage==='workshop';
  if (shop) {
    ctx.globalAlpha=.58+.19*Math.cos(2*t);
    stageLight(167,255,227,'#ffb451b5');
    stageLight(640,153,77,'#ffb72c8a');
    const a=t*TAU/60;
    ctx.strokeStyle='#6f3118';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(640,153);ctx.lineTo(640+111*Math.sin(a),153-111*Math.cos(a));ctx.stroke();
  } else {
    ctx.globalAlpha=.62+.2*Math.cos(3*t);
    stageLight(1160,228,77,'#ffae2fc4');
    stageLight(709,292,94,'#ffaf30ad');
    for (let i=0;i<6;i+=sceneryStep(i)) {
      const u=(t*.46+i/6)%1;
      ctx.globalAlpha=.41*Math.sin(u*Math.PI);
      glow(1089-u*234,146-u*161+Math.sin(i+t*4)*8,36+42*u,'#f6e1ffde');
    }
  }
  ctx.fillStyle=shop?'#fff1a5':'#e8fbff';
  for (let i=0;i<46;i+=sceneryStep(i)) {
    const u=(i*.431+t*(shop?.077:.19))%1;
    const x=i*181%1640-180+Math.sin(t*2+i)*22-u*56;
    const y=shop?546-u*452:u*629;
    ctx.globalAlpha=Math.sin(Math.PI*u)*(.72+.2*Math.sin(i+t*4));
    ctx.beginPath();ctx.arc(x,y,1+i%3,0,TAU);ctx.fill();
  }
  ctx.restore();
}

function nocturneWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  const bridge=stage==='castle';
  if (bridge) {
    for (const x of [63,1219]) {
      ctx.globalAlpha=.69+.15*Math.sin(8*t+x)+.11*Math.cos(17*t);
      stageLight(x,342,124,'#ff8128e2');
    }
  } else {
    ctx.globalAlpha=.56+.22*Math.sin(2*t);
    stageLight(640,143,181,'#fff6b8b2');
    for (const x of [193,337,519,640,761,943,1087]) {
      ctx.globalAlpha=.49+.17*Math.sin(5*t+x);
      stageLight(x,504,63,'#ffb64cd2');
    }
  }
  for (let j=0;j<28;j+=sceneryStep(j)) {
    const u=(j*.431+t*(bridge ? .12:.064))%1;
    const x=j*181%1640-180+Math.sin(t*2+j)*33;
    const y=bridge?181+u*407:535-u*431;
    ctx.globalAlpha=.85*Math.sin(Math.PI*u);
    ctx.fillStyle=bridge?'#ff4271':'#fff5d0';
    ctx.beginPath();ctx.ellipse(x,y,bridge?7:2.5,bridge?3:2.5,t*3+j,0,TAU);ctx.fill();
  }
  ctx.restore();
}
function streetWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='yard') {
    ctx.globalAlpha=.6+.12*Math.cos(1.9*t);
    stageLight(681,76,178,'#ffd273ae');
    // Drifting leaves against the fence and the painted concrete wall.
    for (let i=0;i<23;i+=sceneryStep(i)) {
      const u=(i*.337+t*(.086+i%5*.014))%1;
      const x=(i*131+u*424)%1780-250+Math.cos(t*1.9+i)*32;
      const y=167+u*388+Math.sin(t*4+i)*15;
      ctx.globalAlpha=.9*Math.sin(Math.PI*u);
      ctx.save();ctx.translate(x,y);ctx.rotate(i+t*3);
      ctx.scale(.56+i%4*.1,.55+i%3*.2);
      ctx.fillStyle=i%3?'#ffc060':'#fffbc3';ctx.fill(petal);ctx.restore();
    }
  } else {
    // Slow sweeps of rooftop spotlights behind the ropes.
    for (const side of [-1,1]) {
      const x=640+side*785,focus=640+side*334+Math.sin(t*1.6+side)*160;
      ctx.globalAlpha=.12+.04*Math.cos(t*3+side);
      ctx.beginPath();ctx.moveTo(x,45);ctx.lineTo(focus-98,578);
      ctx.lineTo(focus+98,578);ctx.closePath();ctx.fillStyle='#8ddeff';ctx.fill();
      ctx.globalAlpha=.28;glow(focus,578,126,'#83e9ff9a');
    }
    for (let i=0;i<30;i+=sceneryStep(i)) {
      const x=(i*293)%1540-130,y=278+i*43%110;
      ctx.globalAlpha=.46+.37*Math.sin(2*t+i*7);
      line(x,y,x,y-4,2,i%3?'#b8fbff':'#f59780');
    }
  }
  ctx.restore();
}
function nileWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='delta') {
    // Sun and wake are anchored to the perspective of the shoreline.
    ctx.globalAlpha=.56+.14*Math.sin(t*1.7);
    stageLight(565,305,164,'#ffce59ce');
    for (let i=0;i<36;i+=sceneryStep(i)) {
      const y=458+i*53%104,x=565+Math.sin(i*2.6+t*.62)*(24+i%6*14);
      ctx.globalAlpha=.42+.35*Math.sin(i+t*4);
      line(x-12-i%10,y,x+15+i%17,y,2+i%3,'#fff9c9');
    }
    ctx.globalAlpha=.86;
    for (let j=0;j<3;j++) {
      const x=(t*55+50*j+535)%1830-220,y=212+j*19+11*Math.sin(t+j);
      const flap=11*Math.sin(4*t+j)-3;
      ctx.beginPath();ctx.moveTo(x-17,y+flap);ctx.quadraticCurveTo(x-6,y-6,x,y);
      ctx.quadraticCurveTo(x+5,y-6,x+17,y+flap);ctx.strokeStyle='#422141';ctx.lineWidth=3;ctx.stroke();
    }
  } else {
    ctx.globalAlpha=.5+.25*Math.sin(t*2.3);
    stageLight(640,215,116,'#ff872cc7');
    ctx.globalAlpha=.67+.16*Math.cos(9*t)+.12*Math.sin(t*6);
    for (const x of [104,249,1031,1176]) stageLight(x,320,121,'#35dfffa2');
    for (let i=0;i<30;i+=sceneryStep(i)) {
      const h=(t*(55+i%7*11)+i*43)%210;
      const x=(i%2?1031:249)+14*Math.sin(i+t*4)+i%9*4-16;
      ctx.globalAlpha=1-h/210;
      line(x,340-h,x+Math.sin(t+i)*5,331-h,3,'#94fbff');
    }
  }
  ctx.restore();
}
function olympusWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='summit') {
    // Three distant birds riding the same updraft at slightly different heights.
    ctx.strokeStyle='#344462c7';ctx.lineWidth=2.4;
    for (let i=0;i<3;i++) {
      const x=(t*48+350+i*47)%1830-224,y=180+Math.sin(t*.95+i)*18+i*11;
      const w=14-2*i,a=Math.cos(t*4+i)*8-2;
      ctx.beginPath();ctx.moveTo(x-w,y+a);ctx.quadraticCurveTo(x-3,y-4,x,y);
      ctx.quadraticCurveTo(x+4,y-3,x+w,y+a);ctx.stroke();
    }
    for (let i=0;i<22;i+=sceneryStep(i)) {
      const x=(t*(50+i%5*13)+i*419)%1800-220;
      const y=(i*223+t*(17+i%3*9))%696-105+Math.cos(i+t)*10;
      ctx.save();ctx.translate(x,y);ctx.rotate(t*1.6+i);
      ctx.scale(1,.22+Math.abs(Math.sin(t*2+i)));
      ctx.fillStyle=i%2?'#ffc3e7dc':'#ff709ccb';ctx.fill(petal);ctx.restore();
    }
  } else {
    ctx.globalAlpha=.77+.16*Math.sin(4*t)+.06*Math.cos(9*t);
    for (const x of [234,1046]) stageLight(x,470,139,'#ff5e20b0');
    stageLight(640,478,142,'#ff88349a');
    for (let i=0;i<32;i+=sceneryStep(i)) {
      const lift=(i*73+t*(56+i%5*12))%455;
      const x=136+(i*229%1030)+24*Math.sin(t+i);
      ctx.fillStyle=i%3?'#ffc849':'#ff6928';
      ctx.globalAlpha=.9*(1-lift/455);
      ctx.fillRect(x,524-lift,2+i%3,3+i%6);
    }
  }
  ctx.restore();
}
// Keep dust, cards and lamp light behind the combat layer.
const tumble=new Path2D('M-24 -7Q15 -29 21 4Q-6 36 -23 -1Q-14 -29 16 -18Q29 -5 6 20Q-32 19 -16 -13L15 12M-18 6L14 -10M-10 19L3 -22M-8 -14L23 5M-20 -15Q-32 31 16 13L-17 -8M9 24L-7 -22');
function westWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='canyon') {
    ctx.globalAlpha=.58+.08*Math.sin(t);
    stageLight(196,175,126,'#ffc475b4');
    ctx.globalAlpha=.68;
    for (let i=0;i<30;i+=sceneryStep(i)) {
      const x=(i*379+t*(88+i%4*43))%1580-152;
      const y=343+i*127%248+Math.sin(i+t)*21;
      line(x,y,x+6+i%5*3,y-1,1+i%3,'#ffe8a3ba');
    }
    const x=(t*184+410)%2310-223;
    const h=Math.abs(Math.sin(t*4.1));
    ctx.translate(x,559-h*33);ctx.rotate(t*6.3);
    ctx.strokeStyle='#6d3418';ctx.lineWidth=3;ctx.stroke(tumble);
  } else {
    ctx.globalAlpha=.53+.09*Math.cos(t*4);
    for (const x of [44,312,969,1228]) stageLight(x,x<100||x>1130?78:123,90,'#ffad4ab3');
    ctx.globalAlpha=.78;
    for (let i=0;i<8;i+=sceneryStep(i)) {
      const x=125+i*389%1020+24*Math.sin(t+i);
      const y=(i*261+t*(65+i%3*21))%850-267;
      ctx.save();ctx.translate(x,y);ctx.rotate(.8*Math.sin(t*2+i));
      ctx.scale(.43*Math.cos(3*t+i),.43);
      ctx.fillStyle='#f8dfb1';ctx.fillRect(-15,-21,30,42);
      ctx.rotate(Math.PI/4);ctx.fillStyle=i%2?'#cf2727':'#231833';ctx.fillRect(-7,-7,14,14);
      ctx.restore();
    }
  }
  ctx.restore();
}
function templeWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='bamboo') {
    ctx.globalAlpha=.55+.19*Math.cos(1.5*t);
    stageLight(162,116,161,'#fff1a483');
    ctx.globalAlpha=1;
    for(let i=0;i<21;i+=sceneryStep(i)) {
      const x=(i*227+t*(78+i%4*21))%1870-287;
      const y=(i*397+t*43)%644-36+15*Math.sin(t*2+i);
      ctx.save();ctx.translate(x,y);ctx.rotate(.8*Math.sin(i+t*1.6)-.4);
      ctx.scale(.6+.08*(i%5),.82*Math.sin(3*t+i));
      ctx.fillStyle=['#a5df47','#f0ef7c','#266735'][i%3];ctx.fill(bambooLeaf);ctx.restore();
    }
    for (let i=0;i<20;i+=sceneryStep(i)) {
      const x=i*179%1320+Math.sin(i+t)*11;
      line(x,535+i*7%32,x+14+i%9,535+i*7%32,1.8,'#d3ffec70');
    }
  } else {
    ctx.globalAlpha=.6+.22*Math.sin(2*t);
    stageLight(150,212,158,'#ffca588e');
    stageLight(1148,117,47,'#ffdf56bd');
    ctx.globalAlpha=1;
    for(let i=0;i<9;i+=sceneryStep(i)) {
      const x=i*407%1650-134+Math.sin(i+t*.67)*38;
      const y=535-(i*193+t*(19+i%3*6))%630;
      const k=i%3*.27+.56;
      ctx.save();ctx.translate(x,y);ctx.scale(k,k);ctx.rotate(.11*Math.sin(t+i));
      glow(0,1,38,'#ff9c26b2');
      ctx.fillStyle='#ed392a';ctx.beginPath();ctx.ellipse(0,0,12,16,0,0,TAU);ctx.fill();
      ctx.fillStyle='#ffca57';ctx.fillRect(-7,-15,14,3);ctx.fillRect(-7,12,14,3);
      ctx.fillStyle='#fffda8';ctx.fillRect(-5,-9,5,17);
      line(0,15,2,25,3,'#ffab37');ctx.restore();
    }
  }
  ctx.restore();
}
function orbitWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='launch') {
    ctx.globalAlpha=.52+.21*Math.cos(1.7*t);
    stageLight(198,274,137,'#ffd070a2');
    stageLight(1081,121,68,'#fcf5b8b3');
    ctx.globalAlpha=1;
    for(let i=0;i<3;i++) {
      const x=(t*194+i*112+770)%2180-440;
      ctx.save();
      ctx.translate(x,282-116*i%161-x*.094+8*Math.sin(t+2*i));
      ctx.scale(.9-i*.19,.9-i*.19);ctx.rotate(-.13);
      line(-140+4*Math.sin(30*t),0,-40,0,5,'#b5f2ff98');
      line(-93,0,-41,0,3,'#e7ffff');
      ctx.fillStyle='#3d2f54';ctx.fill(orbitShip);
      line(-30,-3,10,-5,4,'#ffe9c9');
      line(-31,4,18,2,3,'#cf524c');
      glow(-43,0,23,'#7ceaffdd');ctx.restore();
    }
  } else {
    ctx.globalAlpha=.49+.28*Math.sin(2*t);
    stageLight(623,210,92,'#87edffa8');
    stageLight(1241,379,51,'#ce83ffcd');
    ctx.globalAlpha=1;
    for (let i=0;i<7;i+=sceneryStep(i)) {
      const x=1450-(t*(16+i%3*6)+i*217)%1590;
      ctx.save();
      ctx.translate(x,43+i*53+13*Math.sin(i+.65*t));
      ctx.rotate(.3*t+i*5);
      const s=.32+.13*(i%4);
      ctx.scale(s,s);
      ctx.fillStyle='#26263d';ctx.fill(moonRock);
      ctx.strokeStyle='#95cbff';ctx.lineWidth=2;ctx.stroke(moonRock);
      line(-9,-9,-2,-10,4,'#7893be');
      ctx.restore();
    }
    const x=1430-(t*310)%1800,y=18+(1430-x)*.206;
    line(x,y,x+150,y-31,2,'#a5fdffbd');
    glow(x,y,20,'#eefbff');
  }
  ctx.restore();
}
function depthsWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  ctx.translate(-dx,0);
  const reef=stage==='reef';
  if (reef) {
    ctx.fillStyle='#0b4262';
    for(let i=0;i<10;i+=sceneryStep(i)) {
      const x=(47*t+i*41)%1860-250, y=230+Math.sin(8*i)*45+Math.cos(1.8*t+i)*11;
      ctx.save();
      ctx.translate(x,y);ctx.globalAlpha=.63;
      ctx.scale(.72+.19*Math.cos(i*7.7+t*7),.48+i%4*.1);
      ctx.fill(reefFish);
      ctx.fillStyle='#ffd572';ctx.fillRect(7,-3,3,3);
      ctx.restore();
    }
  } else {
    ctx.save();ctx.translate(640,376);
    ctx.scale(1,1.23);ctx.rotate(-.7*t);
    for(let i=0;i<3;i++) {
      ctx.rotate(TAU/3);
      ctx.beginPath();ctx.arc(0,0,164,0,.91);
      ctx.strokeStyle='#ffd8a9ab';ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#fffbe2';ctx.fillRect(161,-3,6,6);
      glow(164,0,26,'#ffa4f8dd');
    }
    ctx.restore();
  }
  ctx.lineWidth=1.8;
  ctx.strokeStyle=reef?'#f3ffffa6':'#bea7ffb8';
  ctx.beginPath();
  for(let i=0;i<26;i+=sceneryStep(i)) {
    const y=578-(t*(25+(i%4)*9)+i*149)%608;
    const x=(i*293)%1470-105+Math.sin(2.4*i+t)*11;
    const r=2+(i%4);
    ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);
  }
  ctx.stroke();
  ctx.restore();
}
function huntWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='canopy') {
    ctx.globalAlpha=.52+.22*Math.sin(t*1.6);
    stageLight(699,112,133,'#ffc362b3');
    // A distant flock rises out of the valley.
    for (let i=0;i<7;i+=sceneryStep(i)) {
      const x=1450-(t*34+i*29)%1700,y=155+19*Math.sin(i*6+t*.9)+i*6;
      const wing=6*Math.sin(i*1.4+t*5);
      line(x-9,y-wing,x,y,2.5,'#39151f');line(x,y,x+9,y-wing,2.5,'#39151f');
    }
    for(let i=0;i<23;i+=sceneryStep(i)) {
      const x=(i*317+t*(28+i*2))%1370-50,y=(i*83+t*(31+i%4*15))%612-24;
      ctx.beginPath();ctx.ellipse(x,y,7,2.3,i+t*2,0,TAU);
      ctx.fillStyle=i%2?'#ffce5c':'#ff773b';ctx.fill();
    }
  } else {
    ctx.globalAlpha=.63+.15*Math.sin(t*2);
    stageLight(678,133,146,'#a0eeffbb');
    // Moonlight breaks into little bands on the rippling water.
    for (let i=0;i<34;i+=sceneryStep(i)) {
      const y=434+i*73%136,x=677+Math.sin(11*i)*151+Math.sin(t*2+i)*10;
      ctx.globalAlpha=.36+.33*Math.sin(4*t+i);
      line(x-13,y,x+12+8*Math.cos(t+i),y,2.4,i%3?'#7ffaff':'#cdefff');
    }
    for (let i=0;i<31;i+=sceneryStep(i)) {
      const x=i*461%1370-50+17*Math.cos(i+t),y=566-(i*33+t*23)%414;
      ctx.globalAlpha=.54+.4*Math.cos(i+t*3);
      ctx.fillStyle=i%2?'#a3ffd0':'#76ebff';ctx.fillRect(x,y,4,4);
    }
  }
  ctx.restore();
}
function fleetWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='flagship') {
    // Wind across the deck. Bright embers pass the ships in the distance.
    for (let i=0;i<32;i+=sceneryStep(i)) {
      const x=1520-(t*(118+i%7*22)+413*i)%1850;
      const y=142+367*i%385+13*Math.sin(i+t*2);
      ctx.globalAlpha=.54+.3*Math.sin(i+t*2.1);
      line(x,y,x+5+i%11,y+1,1+i%3,i%2?'#ffe4a4':'#ff994c');
    }
    ctx.globalAlpha=.56+.17*Math.sin(t*2);
    glow(304,118,114,'#ffb7529f');
  } else {
    // The stationary origin follows the lamp in the source panorama.
    ctx.save();ctx.translate(709,80);ctx.rotate(.14+.17*Math.sin(.8*t));
    ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(350,-34);
    ctx.lineTo(350,34);ctx.lineTo(0,5);ctx.closePath();
    ctx.fillStyle='#fffab928';ctx.fill();ctx.restore();
    ctx.globalAlpha=.67+.29*Math.cos(1.55*t);
    glow(709,80,64,'#fff9acda');
    for (let i=0;i<40;i+=sceneryStep(i)) {
      const x=i*337%1570-160+8*Math.cos(i+t*2),y=452+i*79%116;
      ctx.globalAlpha=.38+.3*Math.cos(t*3+i);
      line(x,y,x+16+8*Math.sin(t+i),y,2,i%4?'#75f2ff':'#ffdf8d');
    }
  }
  ctx.restore();
}
function forestWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  // Both the lanterns and the mist move with the parallax layer.
  const light=stillView?.stage.id===stage && stillView.dx===dx ? stageLight:glow;
  ctx.save();ctx.translate(-dx,0);
  if (stage==='shrine') {
    // The weather layer has an axis-aligned camera. Allow for the entire
    // rotating leaf at each screen edge, including its antialiased fringe.
    const m=ctx.getTransform();
    const left=-m.e/m.a-16,right=(canvas.width-m.e)/m.a+16;
    const top=-m.f/m.d-16,bottom=(canvas.height-m.f)/m.d+16;
    for (let i=0;i<24;i+=sceneryStep(i)) {
      const y=(i*179+t*(49+i%8*7))%652-58;
      if (y<top || y>bottom) continue;
      const v=i*2.64+t*(.97+i%3*.35),c=Math.cos(v);
      const x=(i*437+83*t+32*c)%1710-246;
      if (x<left || x>right) continue;
      const s=Math.sin(v),w=.37+.57*Math.abs(s);
      // Compose translation, rotation and scale in a single canvas call.
      ctx.setTransform(m.a*c*w,m.d*s*w,-m.a*s*.85,m.d*c*.85,m.e+m.a*x,m.f+m.d*y);
      ctx.fillStyle=i%3===0?'#ffb354db':i%3===1?'#f04129bc':'#ff7829b3';
      ctx.fill(mapleLeaf);
    }
    ctx.setTransform(m);
    ctx.globalAlpha=.6+.23*Math.sin(t*3);
    for (const x of [312,658,975]) light(x,438,35,'#ff944e99');
  } else {
    // Water runs over both cliff faces and breaks into ripples at the pool.
    for(const side of [-1,1]) {
      const base=640+side*490;
      ctx.beginPath();
      for(let i=0;i<16;i+=sceneryStep(i)) {
        const y=122+(i*211+t*(328+17*i))%333;
        const x=base+((i*41)%105-49)+6*Math.sin(t+i);
        ctx.moveTo(x,y);ctx.lineTo(x-2,y+13+2*(i%9));
      }
      ctx.lineWidth=2;ctx.strokeStyle='#d5fff852';ctx.stroke();
      for(let i=0;i<3;i++) {
        const u=(i/3+.7*t)%1;
        ctx.beginPath();ctx.ellipse(base,500+26*u,104*u,8*u,0,0,TAU);
        ctx.globalAlpha=1-u;ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    light(640,303,86,'#7fffff3d');
    for(let i=0;i<26;i+=sceneryStep(i)) {
      const x=i*547%1530-125+21*Math.sin(i+t);
      const y=565-(i*389+t*(22+i%6*4))%456;
      ctx.fillStyle=i%2?'#d7ffdc':'#52fce4';
      ctx.globalAlpha=.64+.28*Math.sin(i+3*t);
      ctx.fillRect(x,y,3,3);
    }
  }
  ctx.restore();
}
function railwayWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  ctx.translate(-dx,0);
  if (stage==='depot') {
    // Reflections on the running boards follow the three locomotive lights.
    ctx.globalAlpha=.7+.18*Math.sin(4*t)+.07*Math.sin(9*t);
    glow(640,361,123,'#ffbf57ad');
    for (const x of [521,761]) glow(x,452,54,'#ffc144ab');
    for (let i=0;i<14;i+=sceneryStep(i)) {
      const u=(i/14+t*.24)%1;
      ctx.globalAlpha=Math.sin(u*Math.PI)*.21;
      ctx.save();
      ctx.translate(640+(i%2?-1:1)*(207+u*210),543-135*u+14*Math.sin(i));
      ctx.scale(1+u,.65+u);
      glow(0,0,89,'#ffecd9');ctx.restore();
    }
  } else {
    // Two rows of passing lamps and a guard rail move faster than the valley.
    const span=416;
    line(-315,528,1595,528,7,'#142445');
    line(-315,524,1595,524,2,'#b8cbff94');
    for (let i=0;i<6;i++) {
      const x=-302+i*span-(t*279)%span;
      ctx.fillStyle='#17233b';ctx.fillRect(x,502,16,73);
      ctx.fillStyle='#c9ecff';ctx.fillRect(x,509,16,10);
      glow(Math.round(x)+8,514,36,'#57ddffbc');
    }
    for(let i=0;i<12;i+=sceneryStep(i)) {
      const x=1490-(i*651+t*(336+i*21))%1878;
      line(x,257+i*26,x-24-i*3,257+i*26,2,'#fff9d337');
    }
  }
  ctx.restore();
}
function circusWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  ctx.translate(-dx,0);
  if (stage==='ring') {
    // Moving pools of light on the boards and drifting gold dust.
    for (const side of [-1,1]) {
      const x=640+side*(295+228*Math.sin(t*.56));
      const source=640-side*446;
      ctx.fillStyle='#fff4c50d';ctx.beginPath();
      ctx.moveTo(source,-10);ctx.lineTo(x+173,616);ctx.lineTo(x-173,616);ctx.fill();
      ctx.fillStyle='#ffd57717';ctx.beginPath();ctx.ellipse(x,616,173,22,0,0,TAU);ctx.fill();
    }
    ctx.fillStyle='#ffe1a8bb';
    for(let i=0;i<43;i+=sceneryStep(i)) {
      const x=(i*587)%1550-135+28*Math.sin(i+1.05*t);
      ctx.fillRect(x,(i*113+(25+i%17)*t)%575,2+i%3,3);
    }
  } else {
    // Chasing bulbs use the ellipse of the wheel in the painted panorama.
    ctx.translate(640,215);
    glow(0,0,68,'#afeeff9c');
    ctx.fillStyle='#fff6c8';
    const step=Math.floor(t*6);
    for (let n=0;n<12;n++) {
      const a=TAU*(n*4+step)/48;
      const x=Math.cos(a)*203,y=Math.sin(a)*198;
      ctx.fillRect(x-3,y-3,6,6);
    }
    for(const side of [-1,1]) {
      const phase=t*.42+(side<0 ? .6:0),u=phase%1;
      const x=side*(386+Math.sin(Math.floor(phase)*37)*120),y=-124+65*Math.cos(Math.floor(phase)*19);
      ctx.beginPath();
      for(let i=0;i<21;i+=sceneryStep(i)) {
        const a=TAU*i/21,r=126*(1-(1-u)**3),tail=r*(.66+.31*u);
        ctx.moveTo(x+Math.sin(a)*r,y+Math.cos(a)*r+106*u*u);
        ctx.lineTo(x+Math.sin(a)*tail,y+Math.cos(a)*tail+79*u*u);
      }
      ctx.globalAlpha=1-u;
      ctx.lineWidth=2.6;ctx.strokeStyle=side<0?'#ffacbe':'#96eaff';ctx.stroke();
    }
  }
  ctx.restore();
}
function neonWeather(stage,t,dx) {
  if (reduceWharfMotion.matches) return;
  ctx.save();
  ctx.translate(-dx,0);
  if (stage==='neon') {
    // Two depths of rain, batched as two paths instead of individual strokes.
    for (let layer=0;layer<2;layer++) {
      ctx.beginPath();
      const drift=105+75*layer,fall=390+290*layer;
      for(let i=0;i<66;i+=sceneryStep(i)) {
        const x=(i*397+t*drift)%1920-320;
        const y=(i*151+t*fall)%595-16;
        ctx.moveTo(x,y);ctx.lineTo(x+3+2*layer,y+11+7*layer);
      }
      ctx.strokeStyle=layer?'#c0eeff67':'#92d9fe45';ctx.lineWidth=layer?2:1.5;ctx.stroke();
    }
    ctx.beginPath();
    for(let i=0;i<22;i+=sceneryStep(i)) {
      const phase=i*.675+t*1.6;
      const u=phase%1,x=(i*853+Math.floor(phase)*151)%1920-320;
      const y=580+(i*547)%138;
      ctx.moveTo(x+u*25,y);ctx.ellipse(x,y,u*25,u*4,0,0,TAU);
    }
    ctx.strokeStyle='#aeeaff92';ctx.lineWidth=1.8;ctx.stroke();
  } else {
    ctx.translate(640,283);ctx.scale(1,1.36);
    ctx.globalAlpha=.76+.24*Math.cos(t*3.5);
    glow(0,0,107,'#ff4f988d');
    for(let ring=0;ring<2;ring++) {
      const base=t*(ring?-.42:.83),radius=ring?141:88;
      ctx.beginPath();
      for(let k=0;k<6;k++) {
        const a=base+k*TAU/6;
        ctx.moveTo(radius*Math.cos(a),radius*Math.sin(a));
        ctx.arc(0,0,radius,a,a+.21);
      }
      ctx.strokeStyle=ring?'#ff6da674':'#ffe5fa9e';
      ctx.lineWidth=ring?5:3;ctx.stroke();
    }
  }
  ctx.restore();
}
function weather(stage,t,dx) {
  if (stage==='lighthouse' || stage==='lantern') return lighthouseWeather(stage,t,dx);
  if (stage==='lotus' || stage==='hive') return gardenWeather(stage,t,dx);
  if (stage==='geode' || stage==='terrace') return crystalWeather(stage,t,dx);
  if (stage==='bistro' || stage==='market') return kitchenWeather(stage,t,dx);
  if (stage==='workshop' || stage==='railway') return toyboxWeather(stage,t,dx);
  if (stage==='castle' || stage==='chapel') return nocturneWeather(stage,t,dx);
  if (stage==='yard' || stage==='rooftop') return streetWeather(stage,t,dx);
  if (stage==='delta' || stage==='crypt') return nileWeather(stage,t,dx);
  if (stage==='summit' || stage==='maze') return olympusWeather(stage,t,dx);
  if (stage==='canyon' || stage==='saloon') return westWeather(stage,t,dx);
  if (stage==='bamboo' || stage==='palace') return templeWeather(stage,t,dx);
  if (stage==='launch' || stage==='lunar') return orbitWeather(stage,t,dx);
  if (stage==='reef' || stage==='abyss') return depthsWeather(stage,t,dx);
  if (stage==='canopy' || stage==='cenote') return huntWeather(stage,t,dx);
  if (stage==='flagship' || stage==='haven') return fleetWeather(stage,t,dx);
  if (stage==='shrine' || stage==='falls') return forestWeather(stage,t,dx);
  if (stage==='depot' || stage==='express') return railwayWeather(stage,t,dx);
  if (stage==='ring' || stage==='carnival') return circusWeather(stage,t,dx);
  if (stage==='neon' || stage==='reactor') return neonWeather(stage,t,dx);
  if (stage==='fjord' || stage==='wolfhall') return northWeather(stage,t,dx);
  if (stage==='sungate' || stage==='clocktower') return sandsWeather(stage,t,dx);
  if (stage==='caldera' || stage==='grove') return emberWeather(stage,t,dx);
  if (stage==='clouds' || stage==='prism') return skyWeather(stage,t,dx);
  if (stage==='festival' || stage==='jade') return maskWeather(stage,t,dx);
  if (stage==='sun' || stage==='lagoon') return tideWeather(stage,t,dx);
  if (stage==='forge' || stage==='heights') return mountainWeather(stage,t);
  const rain=stage==='roofs';
  if (stage==='dock') {
    const beacon=.45+.3*Math.sin(t*3);
    ctx.globalAlpha=beacon;
    for (let i=0;i<6;i++) glow(40+240*i,586,32,'#87ecff');
    ctx.globalAlpha=1;
    return;
  }
  if (rain) ctx.beginPath();
  for (let i=0;i<95;i+=sceneryStep(i)) {
    const x=(i*1973+(stage==='archive' ? 33:77)*t)%1280;
    const y=((i*337+(rain ? 860:stage==='archive' ? 42:-68)*t)%720+720)%720;
    if (rain) {
      ctx.moveTo(x,y);
      ctx.lineTo(x-3,y+18);
    } else if (stage==='garden') {
      ctx.fillStyle=i%2 ? '#ff94cec2':'#ffd1e5ba';
      ctx.beginPath();
      ctx.ellipse(x+30*Math.sin(i+t),720-y,2,5,i+t*1.5,0,TAU);
      ctx.fill();
    } else {
      ctx.fillStyle=stage==='archive' ? '#dffaff99':'#ffad54cb';
      ctx.fillRect(x,y,1+i%3,1+i%3);
    }
  }
  if (rain) {
    ctx.lineWidth=1;
    ctx.strokeStyle='#c4e6ff59';
    ctx.stroke();
  }
}
function caption(text,x,y,size,color='#fff',align='center',maxWidth) {
  ctx.font=size+'px Russo, sans-serif';
  ctx.fillStyle=color;
  ctx.textAlign=align;
  ctx.shadowColor='#03050c';
  if (canvas.width===fullWidth) ctx.shadowBlur=6;
  else ctx.shadowOffsetY=1;
  if (maxWidth) ctx.fillText(text,x,y,maxWidth);
  else ctx.fillText(text,x,y);
  ctx.shadowBlur=0;
  ctx.shadowOffsetY=0;
}
function powerBanner(p,compact) {
  const color=p.hero.color;
  ctx.save();
  const progress=clamp(p.time/.61,0,1);
  const reveal=Math.min(progress*7,(1-progress)*4,1);
  ctx.translate(p.side ? 1280:0,compact?14:138);
  if (compact) ctx.scale(1.25,1.25);
  if (p.side) ctx.scale(-1,1);
  ctx.translate((reveal-1)*502,0);
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.lineTo(500,0);
  ctx.lineTo(427,84);
  ctx.lineTo(0,84);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle='#07101ef2';
  ctx.fillRect(0,0,500,84);
  const portrait=fightPortrait(p.hero);
  const crop=portrait.naturalWidth/504;
  ctx.drawImage(portrait,0,(p.hero.bannerTop??104)*crop,500*crop,250*crop,0,0,189,91);
  const fade=ctx.createLinearGradient(100,0,204,0);
  fade.addColorStop(0,'#07101e00');
  fade.addColorStop(1,'#07101e');
  ctx.fillStyle=fade;
  ctx.fillRect(100,0,103,84);
  line(0,1,500,1,3,color);
  line(0,83,430,83,3,color);
  ctx.translate(310,0);
  if (p.side) ctx.scale(-1,1);
  caption(p.hero.special.toUpperCase(),0,51,compact?28:(p.hero.special.length>13?21:24),color,'center',244);
  ctx.restore();
}
function dashSegments(p) {
  return Math.floor(3*(1-p.cooldown/.86));
}
// Keep both halves of each arrow separate to preserve antialiasing.
const dashMarks=Array.from({length:3},(_,n)=>{
  const upper=new Path2D(),lower=new Path2D(),x=502+n*15;
  upper.moveTo(x,91);upper.lineTo(x+6,96);
  lower.moveTo(x+6,96);lower.lineTo(x,101);
  return [upper,lower];
});
function drawMeters(match,p,i,digits) {
  const color=i ? '#ff754c':'#40eaff';
  const align=i ? 'right':'left';
  const portrait=fightPortrait(p.hero);
  ctx.save();
  if (i) {
    ctx.translate(1280,0);
    ctx.scale(-1,1);
  }
  ctx.fillStyle=color;
  ctx.fillRect(32,27,84,84);
  ctx.drawImage(portrait,34,29,80,80);
  ctx.fillStyle='#080e1cd9';
  ctx.fillRect(116,55,431,31);
  const length=333-Math.max(0,digits-20)*2;
  ctx.fillRect(116,88,length+4,13);
  ctx.fillStyle='#ffc37b';
  ctx.fillRect(117,58,427*p.trailHp/100,25);
  ctx.fillStyle=p.hp<=25 ? '#ff4449':color;
  ctx.fillRect(117,58,427*p.hp/100,25);
  ctx.fillStyle='#ffffff7a';
  ctx.fillRect(117,58,427*p.hp/100,4);
  ctx.fillStyle=p.energy>=60 ? '#ffc55c':'#a0b2ca';
  ctx.fillRect(117,90,length*p.energy/100,9);
  ctx.fillStyle='#101522';
  ctx.fillRect(117+length*.6-2,90,3,9);
  ctx.strokeStyle=p.cooldown>0 ? '#f6f9ff6b':color;
  ctx.lineWidth=3;
  const count=dashSegments(p);
  for (let n=0;n<count;n++) {
    ctx.stroke(dashMarks[n][0]);
    ctx.stroke(dashMarks[n][1]);
  }
  if (match.mode==='survival') {
    if (!i) caption('БОЙ '+match.round,540,45,18,'#ffd184','right');
  } else if (!match.practice) {
    for (let q=0;q<match.targetWins;q++) {
      ctx.save();
      ctx.translate(535-q*24,39);
      ctx.rotate(Math.PI/4);
      ctx.strokeStyle='#fff';
      ctx.lineWidth=1.5;
      ctx.strokeRect(-6,-6,12,12);
      if (q<match.wins[i]) {
        ctx.fillStyle='#ffae44';
        ctx.fillRect(-6,-6,12,12);
      }
      ctx.restore();
    }
  }
  ctx.restore();
  caption(p.hero.name.toUpperCase(),i ? 1154:126,48,24,'white',align);
  caption(p.hp,i ? 1148:132,78+Math.max(0,digits-18)*.35,Math.max(18,digits),'#fff',align);
  caption(Math.floor(p.energy),i ? 1153-length:127+length,102+(digits-16)*.65,digits,p.energy>=60 ? '#ffd478':'#e4eeff',align);
}
const meterShade=ctx.createLinearGradient(0,0,0,160);
meterShade.addColorStop(0,'#040914fb');
meterShade.addColorStop(1,'#04091400');
const fightCueTime=.6;
function paintMeterShade(g=ctx) {
  g.fillStyle=meterShade;
  g.fillRect(0,0,1280,160);
}
// The backdrop under the landscape meters never animates. Rasterize it once
// at the actual HUD resolution. Nothing else (bars, icons, labels) is cached.
let meterLayer;
function shadeMeters() {
  if (!phoneBattle.matches) return paintMeterShade();
  const height=Math.ceil(canvas.height*160/720);
  if (meterLayer?.width!==canvas.width || meterLayer.height!==height) {
    const layer=document.createElement('canvas');
    layer.width=canvas.width;
    layer.height=height;
    const g=layer.getContext('2d');
    if (!g) return paintMeterShade();
    g.scale(canvas.width/1280,canvas.height/720);
    paintMeterShade(g);
    layer.addEventListener('contextlost',()=>{if (meterLayer===layer) meterLayer=null;});
    meterLayer=layer;
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(meterLayer,0,0);
  ctx.restore();
}
function hud(match,portrait,lens,height) {
  const hasBanner=portrait && match.f.some(p=>p.action==='special' && p.time<.61);
  // On phones in portrait, the DOM above the arena has room for full-size meters.
  if (!portrait) shadeMeters();
  const digits=portrait ? 0:clamp(Math.ceil(14/Math.min(innerWidth/1280,innerHeight/720)),16,32);
  match.f.forEach((p,i)=>{
    if (!portrait) drawMeters(match,p,i,digits);
    if (p.action==='special' && p.time<.61) powerBanner(p,portrait);
    else if (p.labelTime>0 && !match.outro) {
      const x=(p.x-lens.left)*lens.zoom;
      const y=portrait ? (hasBanner?172:78+i*53) : Math.max(155,286-p.y-i*30);
      const margin=portrait?285:135;
      caption(p.label,clamp(x,margin,1280-margin),y,portrait?39:21,'#fff2c9','center',portrait?540:undefined);
    }
  });
  if (!portrait) caption(match.practice ? '∞':Math.ceil(match.time),640,83,54,match.time<=10?'#ff8155':'#fff');
  if (match.intro>0 || match.outro>0) {
    const intro=match.mode==='storm'?match.trial.title.toUpperCase():
      (match.mode==='survival'?'ВЫЖИВАНИЕ · ':'РАУНД ')+match.round;
    const msg=match.intro>0 ? (match.intro>fightCueTime ? intro:'БОЙ!'):
      (match.winner===-1 ? 'НИЧЬЯ':match.f[match.winner].hero.name.toUpperCase()+' ПОБЕЖДАЕТ');
    ctx.fillStyle='#04091495';
    const top=portrait?Math.round(height*.41-53):243;
    ctx.fillRect(0,top,1280,105);
    caption(msg,640,top+74,56,'#fff1d7','center',1220);
  }
}
// Keep camera state out of the simulation. Use the match clock, not paint count,
// so a pause or the 30 Hz mode cannot change the speed of the camera.
const portraitCameras=new WeakMap();
function fightLens(match,portrait,height=1280*canvas.height/canvas.width) {
  if (!portrait) {
    // A teleport back to a corner can outrun the smoothed camera.
    const [a,b]=match.f;
    let low=Math.max(0,Math.min(a.x,b.x,a.recall?.x??1280,b.recall?.x??1280)-117);
    let high=Math.min(1280,Math.max(a.x,b.x,a.recall?.x??0,b.recall?.x??0)+117);
    for (const p of match.f) if (p.wyrm && !p.wyrm.spent) {
      for (const x of p.wyrm.xs) {
        low=Math.max(0,Math.min(low,x-wyrmSpec.radius));
        high=Math.min(1280,Math.max(high,x+wyrmSpec.radius));
      }
    }
    for (const p of match.f) {
      if (p.paint && !p.paint.spent) {
        low=Math.min(low,p.paint.start,p.paint.end);
        high=Math.max(high,p.paint.start,p.paint.end);
      }
      if (p.rock || (p.action==='special' && !p.struck && p.hero.ability==='vaultFall')) {
        const end=p.rock?.end??vaultPath(p.x,p.dir).end;
        low=Math.max(0,Math.min(low,end-vaultSpec.ground));
        high=Math.min(1280,Math.max(high,end+vaultSpec.ground));
      }
      if (p.pepper || (p.action==='special' && !p.struck && p.hero.ability==='pepper')) {
        const end=p.pepper?.end??pepperX(p.x,p.dir);
        low=Math.max(0,Math.min(low,end-pepperSpec.radius));
        high=Math.min(1280,Math.max(high,end+pepperSpec.radius));
      }
      if (p.prism || (p.action==='special' && !p.struck && p.hero.ability==='prism')) {
        const turn=p.prism?.turn??clamp(p.x+p.dir*prismSpec.reach,30,1250);
        low=Math.max(0,Math.min(low,turn-65));
        high=Math.min(1280,Math.max(high,turn+65));
      }
      if (p.lens) {
        const aim=p.lensX??lensCenter(p);
        low=Math.max(0,Math.min(low,aim-lensSpec.radius));
        high=Math.min(1280,Math.max(high,aim+lensSpec.radius));
      }
      const x=p.pollen?.x??p.prism?.x??p.pepper?.x??p.spring?.x??p.bunny?.x??p.flock?.x??p.rock?.x??p.javelinX??p.aftershock?.x??p.scarab?.x;
      if (x==null) continue;
      const r=p.pollen?pollenSpec.radius:p.prism?65:p.pepper?47:p.spring?springSpec.radius:p.bunny?bunnySpec.radius:
        p.flock?flockSpec.radius:p.rock?vaultSpec.radius:p.scarab?scarabSpec.radius:p.aftershock?stompWave.radius:javelinSpec.radius;
      low=Math.max(0,Math.min(low,x-r));
      high=Math.min(1280,Math.max(high,x+r));
    }
    for (const p of match.f) if (targeting(p)) {
      const x=clamp(p.x+p.dir*railSpec.far,0,1280);
      low=Math.min(low,x);
      high=Math.max(high,x);
    }
    for (const p of match.f) if (pearlPending(p)) {
      const x=pearlTarget(p,match.f[1-p.side]);
      low=Math.max(0,Math.min(low,Math.min(x,p.pearl?.x??x)-pearlSpec.radius));
      high=Math.min(1280,Math.max(high,Math.max(x,p.pearl?.x??x)+pearlSpec.radius));
    }
    // Leave room below the health bars for a high launch. Keep both feet
    // and fists visible without changing the reach or height of any move.
    const peak=Math.max(a.y,b.y);
    const clearance=Math.min(1,(peak+234)/(floorY-120));
    const width=Math.max(high-low,1280/match.zoom,1280*clearance);
    const left=clamp(match.focus*(1-width/1280),Math.max(0,high-width),Math.min(low,1280-width));
    return {left,zoom:1280/width};
  }
  if (reduceWharfMotion.matches) {
    portraitCameras.delete(match);
    return {left:0,zoom:1};
  }
  let low=1280,high=0,peak=0;
  function include(x,margin) {
    if (!Number.isFinite(x)) return;
    low=Math.min(low,x-margin);
    high=Math.max(high,x+margin);
  }
  for (const p of match.f) {
    include(p.x,121);
    // A short look ahead starts the pullback before the head reaches the top.
    peak=Math.max(peak,(p.y||0)+Math.max(0,p.vy||0)*.11);
    include(p.crescent?.x,86);
    include(p.beacon?.x,beaconSpec.radius);
    include(p.ridge?.x,86);
    if (!p.struck) include(p.geyserX,geyserSpec.radius);
    include(p.dive?.x,100);
    include(p.phantomX,121);
    include(p.phantom?.x,121);
    include(p.thorn?.x,105);
    if (p.mine) include(p.mine.x,mineSpec.radius);
    else if (p.action==='special' && p.hero.ability==='mine' && !p.struck)
      include(mineX(p.x,p.dir),mineSpec.radius);
    if (p.trumpX!=null) {
      include(p.trumpX,trumpSpec.radius+12);
      peak=Math.max(peak,164);
    }
    if (p.wheel) peak=Math.max(peak,wheelSpec.peak*Math.sin(Math.PI*Math.min(.5,p.wheel.progress+.14)));
    if (p.paint && !p.paint.spent) {
      include(p.paint.start,12);include(p.paint.end,12);
    } else if (p.action==='special' && !p.struck && p.hero.ability==='graffiti') {
      include(clamp(p.x+p.dir*graffitiSpec.reach,70,1210),12);
    }
    if (p.pepper || (p.action==='special' && !p.struck && p.hero.ability==='pepper')) {
      include(p.pepper?.x,47);
      include(p.pepper?.end??pepperX(p.x,p.dir),pepperSpec.radius);
    }
    if (p.prism || (p.action==='special' && !p.struck && p.hero.ability==='prism')) {
      include(p.prism?.x,65);
      include(p.prism?.turn??clamp(p.x+p.dir*prismSpec.reach,30,1250),65);
    }
    if (p.lens) include(p.lensX??lensCenter(p),lensSpec.radius);
    include(p.pollen?.x,pollenSpec.radius);
    include(p.bunny?.x,bunnySpec.radius);
    include(p.spring?.x,springSpec.radius);
    include(p.flock?.x,flockSpec.radius);
    if (p.rock || (p.action==='special' && !p.struck && p.hero.ability==='vaultFall')) {
      const r=p.rock || vaultPath(p.x,p.dir);
      include(r.x,vaultSpec.radius);
      include(r.end,vaultSpec.ground);
    }
    include(p.scarab?.x,scarabSpec.radius);
    if (p.jaws) peak=Math.max(peak,jawsSpec.peak);
    include(p.javelinX,javelinSpec.radius);
    include(p.aftershock?.x,stompWave.radius);
    include(p.gear?.x,gearSpec.radius);
    include(p.recall?.x,121);
    if (p.ball) include(p.ball.x,cannonSpec.radius);
    if (p.wyrm && !p.wyrm.spent) for (const x of p.wyrm.xs) include(x,wyrmSpec.radius);
    if (p.action==='special' && p.hero.ability==='roar') include(p.x,p.roarBoost?roarSpec.boostRange:roarSpec.range);
    if (targeting(p)) include(clamp(p.x+p.dir*railSpec.far,0,1280),8);
    if (p.grapple) {
      include(p.grapple.endX,121);
      peak=Math.max(peak,p.grapple.antler?antlerSpec.peak:grappleSpec.peak);
    }
    if (pearlPending(p)) {
      include(pearlTarget(p,match.f[1-p.side]),pearlSpec.radius);
      include(p.pearl?.x,pearlSpec.radius);
    }
    if (p.falcon) {
      include(p.falcon.x,76);
      include(p.falcon.mark,falconSpec.radius);
      include(p.falcon.turn,76);
      peak=Math.max(peak,44);
    }
    // Ignore the outgoing echo once it is moving away from the opponent.
    if (p.chimes) for (const wave of p.chimes) {
      if (!wave.spent && (match.f[1-p.side].x-wave.x)*wave.dir>=-chimeSpec.radius)
        include(wave.x,chimeSpec.radius);
    }
    include(p.harpoon?.x,72);
  }
  for (const bolt of match.bolts||[]) {
    if (bolt.x>=0 && bolt.x<=1280) include(bolt.x,55);
  }
  for (const effect of match.effects||[]) {
    if (effect.type==='phantomStrike') include(effect.x,121);
  }
  low=Math.max(0,low);
  high=Math.min(1280,high);
  const floor=height*floorY/720;
  const required=Math.min(1280,Math.max(high-low,1280*(peak+309)/floor));
  const target=Math.min(1280,Math.max(592,high-low+86,1280*(peak+350)/floor));
  const center=(low+high)*.5;
  const previous=portraitCameras.get(match);
  const dt=previous ? match.clock-previous.time:Infinity;
  let width=target,focus=center;
  if (dt>=0 && dt<.5 && previous.fighters===match.f && previous.height===height) {
    // Ease in slowly. On rapid retreats the hard bounds always win over easing.
    width=target+(previous.width-target)*Math.exp(-dt*(target>previous.width ? 10:4.5));
    focus=center+(previous.focus-center)*Math.exp(-dt*8);
  }
  width=Math.max(required,width);
  const left=clamp(focus-width/2,Math.max(0,high-width),Math.min(1280-width,low));
  portraitCameras.set(match,{time:match.clock,fighters:match.f,height,width,focus:left+width/2});
  return {left,zoom:1280/width};
}
// Source Y where the far edge of the playable floor begins in each panorama.
const boardEdges={lighthouse:390,lantern:365,lotus:348,hive:354,geode:360,terrace:381,bistro:387,market:385,workshop:387,railway:376,castle:426,chapel:410,yard:432,rooftop:407,delta:423,crypt:387,summit:426,maze:388,canyon:386,saloon:353,bamboo:450,palace:446,launch:476,lunar:476,reef:457,abyss:458,canopy:475,cenote:465,flagship:463,haven:463,shrine:507,falls:475,depot:492,express:434,ring:479,carnival:434,neon:433,reactor:414,fjord:428,wolfhall:464,sungate:510,clocktower:491};
function paintPanorama(g,stage,bg,dx) {
  if (boardEdges[stage.id]) {
    const edge=boardEdges[stage.id];
    if (stage.id==='lotus') {
      // Preserve the round moon. Stretch the reflection on the lake instead.
      g.drawImage(bg,0,0,bg.width,124,-299-dx,-8,1878,152);
      g.drawImage(bg,0,124,bg.width,130,-299-dx,144,1878,204);
      g.drawImage(bg,0,254,bg.width,edge-254,-299-dx,348,1878,228);
    } else g.drawImage(bg,0,0,bg.width,edge,-299-dx,-8,1878,584);
    g.drawImage(bg,0,edge,bg.width,bg.height-edge,-299-dx,576,1878,152);
  }
  else if (stage.id==='caldera' || stage.id==='grove') {
    const left=(stage.id==='caldera'?-260:-266)-dx;
    const edge=stage.id==='caldera'?479:501;
    g.drawImage(bg,0,0,bg.width,edge,left,-8,1878,584);
    g.drawImage(bg,0,edge,bg.width,bg.height-edge,left,576,1878,152);
  }
  else if (stage.id==='clouds' || stage.id==='prism') {
    const left=(stage.id==='clouds'?-238:-383)-dx;
    const edge=stage.id==='clouds'?508:519;
    g.drawImage(bg,0,0,bg.width,edge,left,-8,1878,584);
    g.drawImage(bg,0,edge,bg.width,bg.height-edge,left,576,1878,152);
  }
  else if (stage.id==='festival' || stage.id==='jade') {
    const left=(stage.id==='festival'?-156:-324)-dx;
    g.drawImage(bg,0,0,bg.width,520,left,-8,1878,584);
    g.drawImage(bg,0,520,bg.width,bg.height-520,left,576,1878,152);
  }
  else if (stage.id==='sun') {
    // Keep both the observatory and the edge of the playable floor in frame.
    const edge=Math.round(bg.height*.835);
    g.drawImage(bg,0,0,bg.width,edge,-399-dx,-8,1878,589);
    g.drawImage(bg,0,edge,bg.width,bg.height-edge,-399-dx,581,1878,147);
  }
  else if (stage.id==='lagoon' || stage.id==='forge' || stage.id==='heights') g.drawImage(bg,-299-dx,-8,1878,736);
  else g.drawImage(bg,-457-dx,-8,2194,736);
}
// Keep only one native projection across both orientations. At the largest
// phone buffer this costs 1600 × 900 × 4 bytes (5.5 MiB), released on exit,
// rotation or rescaling. The first four maps require a transparent surface.
let stillView,wideView;
function releasePanorama() {
  const view=stillView || wideView;
  clearStageLights(view);
  if (view?.surface) view.surface.canvas.width=0;
  stillView=wideView=null;
}
function holdsProjection(view,m,dx) {
  const p=view.matrix;
  if (!p) return false;
  // Zoom and focus approach a resting point asymptotically.
  // Bound the change across the entire stage against the *painted* matrix,
  // never the previous frame. Actors and weather keep their exact positions.
  if (p.b || p.c || m.b || m.c) return false;
  const x=Math.abs(m.e-p.e)+Math.abs(m.a-p.a)*1400+Math.abs(dx-view.dx)*m.a;
  const y=Math.abs(m.f-p.f)+Math.abs(m.d-p.d)*800;
  return Math.max(x,y)<=1/128;
}
function drawPanorama(stage,bg,dx,portrait=false) {
  const w=canvas.width,h=canvas.height;
  const active=stillView || wideView;
  const enabled=portrait || (phoneBattle.matches && w*h<=1600*900);
  if (active && (!enabled || !!stillView!==portrait || active.bg!==bg || active.w!==w || active.h!==h))
    releasePanorama();
  if (!enabled) return paintPanorama(ctx,stage,bg,dx);
  const view=portrait ? (stillView??={bg,w,h}):(wideView??={bg,w,h});
  // During an active pan the parallax alone rules out reuse. Avoid even
  // reading back a transform on these frames.
  if (!portrait && Math.abs(view.dx-dx)>.02) {
    clearStageLights(view);
    view.dx=dx;
    view.matrix=null;
    view.valid=false;
    return paintPanorama(ctx,stage,bg,dx);
  }
  const m=ctx.getTransform();
  if (view.stage!==stage || !holdsProjection(view,m,dx)) {
    clearStageLights(view);
    view.matrix=m;
    view.stage=stage;
    view.dx=dx;
    view.frames=0;
    view.valid=false;
  }
  // Don't rebuild the layer on every step of a pan, jump or screen shake.
  if (view.frames<3) {
    view.frames++;
    return paintPanorama(ctx,stage,bg,dx);
  }
  if (view.surface===undefined) {
    const layer=document.createElement('canvas');
    layer.width=w;
    layer.height=h;
    layer.addEventListener('contextlost',()=>{view.valid=false;});
    view.surface=layer.getContext('2d');
  }
  const g=view.surface;
  if (!g || g.isContextLost?.()) return paintPanorama(ctx,stage,bg,dx);
  if (!view.valid) {
    view.matrix=m;
    view.dx=dx;
    g.resetTransform();
    g.clearRect(0,0,w,h);
    g.setTransform(m);
    paintPanorama(g,stage,bg,dx);
    view.valid=true;
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(g.canvas,0,0);
  ctx.restore();
}
function drawMatch(match,shake,portrait=false) {
  const height=portrait ? 1280*canvas.height/canvas.width:720;
  ctx.setTransform(canvas.width/1280,0,0,canvas.height/height,0,0);
  ctx.save();
  const j=shake && !reduceWharfMotion.matches ? match.shake:0;
  ctx.translate((Math.random()-.5)*j,(Math.random()-.5)*j);
  const lens=fightLens(match,portrait,height);
  // At full width a rising uppercut can still carry a jumper above the
  // bars. Use the lower strip of the stage, preserving a margin for shadows.
  const drop=portrait?0:clamp(Math.max(match.f[0].y,match.f[1].y)+234+120-floorY,0,75);
  ctx.translate(0,floorY*height/720+drop);
  ctx.scale(lens.zoom,lens.zoom);
  ctx.translate(-lens.left,-floorY);
  // Cover the taller viewport with scenery without stretching or moving the floor.
  ctx.save();
  if (drop || (portrait && height>720*lens.zoom)) {
    const center=lens.left+640/lens.zoom;
    const fill=drop?1+drop/floorY:height/(720*lens.zoom);
    ctx.translate(center,floorY);
    ctx.scale(fill,fill);
    ctx.translate(-center,-floorY);
  }
  const stage=arenas[match.arena];
  const bg=battleImage(stage.art);
  const dx=portrait && reduceWharfMotion.matches ? 0:(match.focus-640)*.21;
  if (stage.id==='wharf') wharfBackdrop(bg,match,dx,portrait);
  else drawPanorama(stage,bg,dx,portrait);
  const charging=match.f.some(p=>p.action==='special' && p.time<attackFor(p).wind);
  ctx.fillStyle=charging?'#04071294':'#04071238';
  ctx.fillRect(-10,-10,1300,740);
  if (stage.id!=='wharf') weather(stage.id,match.clock,dx);
  ctx.restore();
  for (const p of match.f) {
    const tint=matchTint(p,match);
    showMissedDash(p,match.clock,tint);
    if (p.lens && !p.struck) lighthouseAim(p,match.f[1-p.side],tint);
    if (p.pollen) pollenRange(p,match.f[1-p.side],tint);
    if (p.hero.ability==='antler' && p.action==='special' && !p.struck) antlerTell(p,tint);
    if (p.prism || (p.action==='special' && !p.struck && p.hero.ability==='prism')) prismTell(p,tint);
    if (p.shell && !p.struck) shellTell(p,tint);
    if (p.pepper || (p.action==='special' && !p.struck &&
        (p.hero.ability==='pepper' || p.hero.ability==='wok'))) kitchenTell(p,tint);
    if (p.action==='special' && !p.struck &&
        (p.hero.ability==='bunny' || p.hero.ability==='spring')) toyboxTell(p,tint);
    if (p.rock || (p.action==='special' && !p.struck &&
        (p.hero.ability==='flock' || p.hero.ability==='vaultFall'))) nocturneTell(p,tint);
    if (p.action==='special' && !p.struck &&
        (p.hero.ability==='graffiti' || p.hero.ability==='uppercut')) streetTell(p,tint);
    if (p.paint) paintStrip(p.paint,tint);
    if (p.action==='special' && !p.struck &&
        (p.hero.ability==='scarab' || p.hero.ability==='jaws')) nileTell(p,tint);
    if (p.javelinX!=null) thunderMark(p,tint);
    if (p.action==='special' && p.hero.ability==='stomp') stompTell(p,tint);
    if (p.draw && !p.struck) drawSight(p,match.f[1-p.side],tint);
    if (p.ram && !p.struck) ramTrack(p,tint);
    if (p.wyrm) pillarTell(p.wyrm,tint);
    if (p.action==='special' && p.hero.ability==='roar' && !p.struck) lionTell(p,tint);
    if (targeting(p)) railSight(p,match.f[1-p.side],tint);
    if (p.action==='special' && p.hero.ability==='grapple' && !p.struck) grappleZone(p,tint);
    if (pearlPending(p))
      pearlMark(p,match.f[1-p.side],tint);
    if (p.falcon) falconMark(p.falcon,tint);
    if (p.action==='special' && p.hero.ability==='claw' && !p.struck) clawRange(p,tint);
    if (p.action==='special' && p.hero.ability==='anchor' && !p.struck) anchorField(p,tint);
    if (p.recall) recallAnchor(p,tint);
    if (p.action==='special' && p.hero.ability==='slide') slideTrail(p,tint);
    if (p.action==='special' && p.hero.ability==='piston' && !p.struck) pressureGauge(p,tint);
    if (p.trumpX!=null) trumpField(p,tint);
    if (p.mine || (p.action==='special' && p.hero.ability==='mine' && !p.struck)) mineArt(p,tint);
    if (p.action==='special' && p.hero.ability==='forgeHammer' && !p.struck) hammerZone(p,tint);
    if (p.action==='special' && (p.hero.ability==='tempo' || p.hero.ability==='hourglass')) sandsTell(p,tint);
    if (p.action==='special' && !p.struck && (p.hero.ability==='harpoon' || p.hero.ability==='icebreaker'))
      polarWindup(p,tint);
    if (p.dive) diveMark(p,tint);
    if (p.phantom || p.phantomX!=null) ghostArt(p,tint);
    if (p.hero.ability==='ridge' && p.action==='special' && !p.struck) {
      const u=clamp(p.time/ridgeSpec.wind,0,1);
      const color=matchTint(p,match);
      const start=p.x+p.dir*ridgeSpec.offset;
      const end=clamp(p.x+p.dir*ridgeSpec.reach,0,1280);
      line(start,floorY,end,floorY,3,color+'ac');
      for(let i=0;i<5;i++) {
        const x=start+(end-start)*((i+u)/5);
        line(x-p.dir*10,floorY-17,x,floorY-10,3,color);
        line(x-p.dir*10,floorY-3,x,floorY-10,3,color);
      }
    }
    if (p.geyserX!=null && !p.struck)
      waterTell(p,matchTint(p,match));
    if (p.hero.ability==='thunder' && p.action==='special' && !p.struck)
      thunderTell(p,matchTint(p,match));
    if (p.hero.ability==='quake' && p.action==='special' && !p.struck)
      frostLine(p.x,clamp(p.time/moves.special.wind,0,1));
  }
  for (const p of match.f) fighterArt(p,match.clock,p.side && match.ids[0]===match.ids[1]);
  for (const p of match.f) {
    if (p.hero.ability==='aegis' && p.action==='special' && !p.struck)
      sunShield(p,matchTint(p,match));
    if (p.trumpX!=null) fallingTrump(p,matchTint(p,match));
    for (const r of p.chimes) chimeWave(r,matchTint(p,match));
    if (p.grapple?.antler) antlerThrow(p,match.f[1-p.side],matchTint(p,match));
    else if (p.grapple) grappleField(p,match.f[1-p.side],matchTint(p,match));
    if (p.pearl) pearlFlight(p.pearl,matchTint(p,match));
    if (p.falcon) huntingBird(p.falcon,matchTint(p,match));
    if (p.ball) roundShot(p.ball,matchTint(p,match));
    if (p.paintTime>0) paintStatus(p,matchTint(match.f[1-p.side],match));
    if (p.pollen) pollenFlight(p.pollen,match.f[1-p.side],matchTint(p,match));
    if (p.prism) prismFlight(p,matchTint(p,match));
    if (p.pepper) pepperFlight(p.pepper,matchTint(p,match));
    if (p.bunny) bunnyFlight(p.bunny,matchTint(p,match));
    if (p.spring) springFlight(p,matchTint(p,match));
    if (p.flock) flockFlight(p.flock,matchTint(p,match));
    if (p.rock) vaultFlight(p.rock,matchTint(p,match));
    if (p.scarab) scarabFlight(p.scarab,matchTint(p,match));
    if (p.aftershock) stompFront(p.aftershock,matchTint(p,match));
    if (p.gear) rollingGear(p.gear,matchTint(p,match));
    if (p.sandTime>0) sandClock(p);
    if (p.rootTime>0) bindVines(p);
    if (p.harpoon) harpoonLine(p,pose(p,match.clock)[0],matchTint(p,match));
    if (p.thorn) thornFlight(p.thorn,matchTint(p,match));
    if (p.ridge) jadeRidge(p.ridge,matchTint(p,match),match.f[1-p.side]);
    if (p.crescent) flyingCrescent(p.crescent,matchTint(p,match));
    if (p.beacon) drawBeacon(p,p.side && match.ids[0]===match.ids[1]);
  }
  for (const effect of match.effects) particles(effect);
  for (const b of match.bolts) {
    if (b.delay>0) continue;
    glow(b.x,floorY-b.y,44,b.p.hero.color);
    line(b.x,floorY-b.y,b.x-b.dir*45,floorY-b.y,7,'#fff8c2');
  }
  ctx.restore();
  hud(match,portrait,lens,height);
}
