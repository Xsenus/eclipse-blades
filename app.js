'use strict';

const $=selector=>document.querySelector(selector);
const screenEl=$('#screen'), overlay=$('#overlay'), game=$('#game'), backdrop=$('#backdrop');
const save={music:54,fx:75,muted:false,shake:true,chapter:0,started:false,finals:[],level:1,records:[0,0,0]};
const slot='eclipse-v1';
try { Object.assign(save,JSON.parse(localStorage.getItem(slot))); } catch {}
// Persist catalog IDs. A missing or malformed list is harmless to the other one.
function favoriteIds(kind,items,source=save) {
  const saved=source.favorites?.[kind];
  return Array.isArray(saved) ? items.filter(item=>saved.includes(item.id)).map(item=>item.id) : [];
}
save.favorites={hero:favoriteIds('hero',heroes),stage:favoriteIds('stage',arenas)};
const tapIntervals=new Map([[180,'Быстро'],[240,'Обычно'],[320,'Спокойно']]);
if (!tapIntervals.has(save.tapInterval)) save.tapInterval=240;
const maxArrowPress=170;
const bufferChoices=new Map([[0,'Выкл.'],[120,'Короткий'],[190,'Обычный']]);
if (!bufferChoices.has(save.attackBuffer)) save.attackBuffer=190;
// Older eclipse-v1 slots used only chapter numbers. Keep writing both forms.
function chapterNumber(id,legacy) {
  const index=chapters.findIndex(chapter=>chapter.id===id);
  return index>=0 ? index : clamp(Number.isInteger(legacy) ? legacy : 0,0,chapters.length-1);
}
save.chapter=chapterNumber(save.chapterId,save.chapter);
if (!save.storm || typeof save.storm!=='object' || Array.isArray(save.storm)) save.storm={};
if (save.resume) {
  save.resume.chapter=chapterNumber(save.resume.chapterId,save.resume.chapter);
  const lines=chapters[save.resume.chapter].lines;
  if (!lines[save.resume.line]) save.resume.line=0;
}
function persist() {
  save.chapterId=chapters[save.chapter].id;
  try { localStorage.setItem(slot,JSON.stringify(save)); } catch {}
}
const icons={
  offline:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  settings:'<path d="M10 2h4l.7 2.5 2 .9 2.4-1.2 2.2 3.4-1.8 2 .3 2.4 2 1.5-1.1 4-2.7.1-1.7 1.6-.4 2.4H8.1l-.4-2.4L6 17.6l-2.7-.1-1.1-4 2-1.5.3-2.4-1.8-2 2.2-3.4 2.4 1.2 2-.9z"/><circle cx="12" cy="12" r="3.5"/>',
  story:'<path fill="currentColor" stroke="none" d="M6 3.5Q6 2 7.5 3l13 8q1.5 1 0 2l-13 8Q6 22 6 20z"/>',
  storm:'<path d="M3 12a9 9 0 0 1 10-9M21 12a9 9 0 0 1-10 9M2 8l1 4 4-1m15 5-1-4-4 1"/><path fill="currentColor" stroke="none" d="m16 2-9 12h4l-3 8 9-12h-4z"/>',
  survival:'<path d="M6 3h12v5c0 5-3 7-6 7s-6-2-6-7zM6 5H2v2q0 5 6 5m10-7h4v2q0 5-6 5m-4 3v5m-5 1h10"/>',
  duel:'<path d="M3 3l4 1 11 12-2 2L4 7zM14 19l5-5m-2 3 4 4M14 8l3-4 4-1-1 4-4 4M5 14l5 5m-3-2-4 4m3-5 3-3"/>',
  versus:'<circle cx="9" cy="8" r="3.4"/><path d="M2 20v-2q0-5 7-5t7 5v2m-1-15q5 0 4 4-.4 2-3 2m2 3q4 1 4 5v1"/>',
  record:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  reset:'<path d="M4 11a8.2 8.2 0 1 1 2 7M4 5v6h6"/>',
  training:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  arrow:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="M21 12H3m7-7-7 7 7 7"/>',
  controls:'<path d="M6 6h12q3 0 4 11 .2 5-6-1H8q-6 6-6 1Q3 6 6 6zM6 11h4m-2-2v4m7-1h.2M18 10h.2"/>',
  close:'<path d="m5 5 14 14M5 19 19 5"/>',
  find:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  shuffle:'<path d="M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3"/>',
  star:'<path d="m12 2 3.1 6.5 7 1-5.1 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5.1-5 7-1Z"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  health:'<path fill="currentColor" stroke="none" d="M12 22 3 13Q-3 4 6 2q3 0 6 3 3-3 6-3 9 2 3 11Z"/>',
  pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  left:'<path d="m15 5-7 7 7 7"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  jump:'<path d="m5 14 7-7 7 7M12 7v14"/>',
  block:'<path d="m12 2 8 3v6q0 6-8 11-8-5-8-11V5z"/>',
  light:'<path d="m7 14 11-11 3-1-1 4L9 17m-5-5 8 8m-5-4-5 5"/>',
  heavy:'<path d="m5 12 12-10h5v5L12 18m-9-8 11 11m-7-5-5 5m9-10 6-5"/>',
  dash:'<path d="m4 5 7 7-7 7M13 5l7 7-7 7"/>',
  special:'<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>'
};
const icon=id=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[id]}</svg>`;
const roundBtn=(id,label,img=id)=>`<button class="round" data-do="${id}" aria-label="${label}" title="${label}">${icon(img)}</button>`;
const btn=(id,label,primary=false,img='')=>`<button class="bar ${primary?'gold':''}" data-do="${id}">${img?icon(img):''}<span>${label}</span>${icon('arrow')}</button>`;
const toolset=(start=false)=>`<div class="tools">${start && window.offlineGame?.available ? roundBtn('offline','Игра без сети'):''}${roundBtn('sound',save.muted?'Включить звук':'Выключить звук',save.muted?'mute':'sound')}${roundBtn('settings','Настройки')}${document.fullscreenEnabled ? roundBtn('expand','Полный экран'):''}</div>`;
const helpBtn=`<button class="plain help" data-do="controls">${icon('controls')} Управление</button>`;
const emblem=`<svg viewBox="0 0 300 64" class="emblem" fill="currentColor" aria-hidden="true">
  <path d="M0 32l117-1 10 2H25zm300 0-117-1-10 2h102zM106 26l20 1 3 2zM194 26l-20 1-3 2z"/>
  <path d="M144 11a21 21 0 0 0-8 37l2-4a18 18 0 0 1 6-33M156 11a21 21 0 0 1 8 37l-2-4a18 18 0 0 0-6-33"/>
  <path d="M150 0l4 31 11 24-15-11-15 11 11-24zm-3 50 3 14 3-14-3-2z"/>
  </svg>`;
let view='',dialog='',mode='duel',ids=[heroIndex('reina'),heroIndex('nox')],arena=0,selecting=0,match=null;
let sceneLine=0,ending=-1,previousDialog='',loadToken=0;
let run=null;
const inputs=[{},{}], fingers=new Map();
const heldKeys=new Set();
let stick=null,arrowTap=null;
const taps=[{},{}];
let cancelledOpening=false;
function clearInput() {
  cancelledOpening=false;
  inputs[0]={};
  inputs[1]={};
  taps[0]={};
  taps[1]={};
  resetStick();
  clearArrowTap();
  fingers.clear();
  heldKeys.clear();
  for (const p of match?.f||[]) {
    p.buffer='';
    if (p.nextDash) p.nextDash=0;
    if (p.nextJump) p.nextJump=null;
    if (!p.side || match.mode==='versus') {
      p.tempoDown=false;
      p.pearlDown=false;
      p.pepperDown=p.prismDown=p.pollenDown=p.lensDown=false;
    }
  }
  combatPads.forEach(pad=>queueCue(pad,''));
  document.querySelectorAll('.held').forEach(el=>el.classList.remove('held','edgeHit'));
}
let portraitTimer,fighterTimer,arenaTimer;
const smallDisplay=matchMedia('(max-width:950px)');
function change(next,html,bg=smallDisplay.matches?'cover-phone':'cover') {
  clearTimeout(portraitTimer);
  clearTimeout(arenaTimer);
  if (view==='stages' && next!=='loading') {
    // Cancel the previous map even if its bitmap is still decoding.
    const selected=next==='stages' && arenas[arena].art;
    for (const {art:key} of arenas) if (art[key] && key!==selected) {
      art[key].close?.();
      delete art[key];
    }
  }
  if (next!=='stages') clearTimeout(fighterTimer);
  if (view==='fight') {
    releasePanorama();
    combatPads=[];
  }
  if (view==='loading' && next!=='loading' && next!=='fight') keepArt(new Set());
  if (view==='scene' && next!=='scene') backdrop.getAnimations().forEach(animation=>animation.cancel());
  loadToken++;
  view=next;
  game.className=next;
  clearInput();
  // Keep the preview while loading. Reuse the same margin layer on a rematch.
  if (next==='fight' && art[bg]?.margins) {
    backdrop.style.backgroundImage='none';
    backdrop.replaceChildren(art[bg].margins());
  } else if (next!=='loading') {
    backdrop.replaceChildren();
    backdrop.style.backgroundImage=bg ? 'url("assets/'+bg+'.webp")':'none';
  }
  canvas.hidden=view!=='fight';
  screenEl.innerHTML=html;
  banner=null;
  closeDialog();
}
function closeDialog() {
  if (dialog==='offline') offlineGame.close();
  dialog='';
  last=null;
  openingPainted=false;
  nextPaint=null;
  acc=0;
  overlay.hidden=true;
  overlay.innerHTML='';
  screenEl.inert=false;
  if (view==='fight') combatFeedback(true);
  syncMusic();
  requestDraw();
}
function home() {
  match=null;
  change('home',`<div class="top">${toolset(true)}</div>
    <div class="menu">
      <h1>${emblem}<span>Клинки</span><b>Затмения</b></h1>
      <nav aria-label="Режимы игры">
        ${btn('story','Кампания',true,'story')}
        ${btn('storm','Испытания',false,'storm')}
        ${btn('duel','Дуэль с ИИ',false,'duel')}
        ${btn('versus','Два игрока',false,'versus')}
        ${btn('survival','Выживание',false,'survival')}
        ${btn('training','Тренировка',false,'training')}
      </nav>
    </div>${helpBtn}`);
}
function panel(name,title,content,closable=true) {
  clearInput();
  dialog=name;
  screenEl.inert=true;
  overlay.hidden=false;
  overlay.innerHTML=`<div role="dialog" aria-label="${title}" class="panel ${name}">
    ${closable?roundBtn('close','Закрыть','close'):''}<h2>${title}</h2>${content}</div>`;
  syncMusic();
}
const controlNames=['Влево','Вправо','Прыжок','Блок','Удар','Тяжёлый удар','Рывок','Спецприём'];
function controls() {
  previousDialog=dialog;
  const movement=save.padStick && save.padFloating
    ? 'Коснись джойстика и веди палец вбок.' + (save.padGestures
        ? ' Для прыжка веди вверх, для рывка — резко вбок.'
        : ' Для прыжка или рывка веди палец на кнопку.')
    : save.padStick && save.padGestures
      ? 'На джойстике веди вверх для прыжка или резко за боковой край для рывка.'
      : 'Веди палец со стрелки или джойстика на прыжок или рывок.';
  panel('controls','Управление',`<div class="guide">
    <div class="keys"><div>Приём<b>Игр. 1</b><b>Игр. 2</b></div>
    ${controlNames.map((name,i)=>`<div>${icon(actions[i])}${name}<kbd>${labels[0][i]}</kbd><kbd>${labels[1][i]}</kbd></div>`).join('')}</div>
    <div class="tips"><h3>Тактика боя</h3>
    <p>Три быстрых удара подбросят врага. Для «Раскола» нанеси два быстрых удара, затем один тяжёлый. Одновременные удары клинков отбросят обоих.</p>
    <p>Для защиты держи блок. Тяжёлый удар пробивает блок. Для парирования нажми блок в момент золотой вспышки.</p>
    <p>Рывок даёт краткую неуязвимость. Пройди сквозь удар и получи 15 энергии. Три стрелки под здоровьем показывают готовность рывка.</p>
    <p>Спецприём стоит 60 энергии. Полоса под здоровьем станет золотой, когда он готов.</p>
    <p>${movement} Раскладка меняется в настройках. Пауза — Esc.</p></div></div>`);
}
function applyPadOptions() {
  save.padSize=clamp(Number(save.padSize)||100,85,115);
  game.style.setProperty('--pad-scale',save.padSize/100);
  game.toggleAttribute('data-mirror',save.padMirror===true);
  game.toggleAttribute('data-stick',save.padStick===true);
  game.toggleAttribute('data-floating',save.padStick===true && save.padFloating===true);
  game.toggleAttribute('data-gestures',save.padGestures===true);
}
applyPadOptions();
// Coordinates are fractions of each safe zone, so resizing never pushes a pad offscreen.
const tallScreen=matchMedia('(orientation:portrait)');
const layoutKey=()=>tallScreen.matches?'portrait':'landscape';
let padDraft=null,padDrag=null;
// Slots are named by their default occupants. Never use arbitrary save data
// as a CSS value or selector. Movement and attack keep separate thumb zones.
const padSlots=['jump','dash','block','special','light','heavy'];
function layoutProfile(source={}) {
  const order=source?.order;
  const valid=Array.isArray(order) && order.length===padSlots.length &&
    padSlots.every((key,i)=>order.includes(key) && (i<2)===(order.indexOf(key)<2));
  const numeric=n=>typeof n==='number' || typeof n==='string' ? Number(n)||0:0;
  const unit=n=>clamp(numeric(n),0,1);
  return {order:valid ? order.slice():padSlots.slice(),
    moveX:unit(source?.moveX),moveY:unit(source?.moveY),
    attackX:unit(source?.attackX),attackY:unit(source?.attackY),
    opacity:clamp(numeric(source?.opacity)||100,40,100)};
}
function positionPads(profile) {
  for (const name of ['moveX','moveY','attackX','attackY']) game.style.setProperty('--'+name,profile[name]);
}
function displayLayout() {
  const key=layoutKey();
  const profile=padDraft?.[key] || layoutProfile(save.padLayout?.[key]);
  positionPads(profile);
  // Only solo grids use these slots. Buttons keep their action, cue and label.
  profile.order.forEach((action,i)=>game.style.setProperty('--slot-'+action,padSlots[i]));
  game.style.setProperty('--pad-opacity',profile.opacity/100);
  if (dialog==='layout') {
    const slider=$('.layout input');
    slider.value=profile.opacity;
    slider.nextElementSibling.value=profile.opacity+'%';
    $('.layout .orientation').textContent=tallScreen.matches?'Вертикальная':'Горизонтальная';
    profile.order.forEach((action,i)=>{
      const group=i<2?'Движение':'Атака';
      const row=i<4?'верхний':'нижний';
      const side=(i%2===1)!==(save.padMirror===true)?'справа':'слева';
      $('.previewPad .'+action).setAttribute('aria-description',group+', '+row+' ряд, '+side);
    });
  }
}
function editLayout() {
  padDraft={portrait:layoutProfile(save.padLayout?.portrait),landscape:layoutProfile(save.padLayout?.landscape)};
  panel('layout','Раскладка',`
    <div class="layoutTools">
      <strong class="orientation"></strong>
      <div class="layoutModes" role="group" aria-label="Что настроить">
        <button data-do="layoutMode:groups">Группы</button>
        <button data-do="layoutMode:keys">Расстановка кнопок</button>
      </div>
      <p class="layoutHint" role="status"></p>
      <label>Видимость<input type="range" min="40" max="100" step="5"><output></output></label>
      <div class="layoutActions">${btn('resetLayout','Сбросить')}${btn('saveLayout','Сохранить',true)}</div>
      <p class="rotateTip">Поверни телефон, чтобы настроить вторую раскладку.</p>
    </div>
    <div class="layoutStage">
      <div class="previewPad"><div class="boundary"></div><div class="boundary"></div>${pad(0,true)}</div>
    </div>`);
  $('.layout input').oninput=event=>{
    padDraft[layoutKey()].opacity=Number(event.target.value);
    displayLayout();
  };
  // Keyboard and assistive activation have no pointer sequence.
  $('.previewPad').onclick=event=>{
    const key=event.target.closest('.padkey:enabled');
    if (!event.detail && key) pickButton(key);
  };
  layoutMode(false);
  displayLayout();
}
function layoutMode(reorder) {
  endDrag();
  const editor=$('.layout');
  editor.classList.toggle('reorder',reorder);
  for (const button of editor.querySelectorAll('.layoutModes button')) {
    button.setAttribute('aria-pressed',String(button.dataset.do===(reorder?'layoutMode:keys':'layoutMode:groups')));
  }
  const reset=$('.layout [data-do=resetLayout]');
  reset.title=reorder?'Сбросить порядок кнопок':'Сбросить положение и видимость групп';
  reset.setAttribute('aria-label',reset.title);
  for (const key of editor.querySelectorAll('.padkey')) {
    key.disabled=!reorder || !padSlots.includes(key.dataset.control);
    if (key.disabled) key.removeAttribute('aria-pressed');
    else key.setAttribute('aria-pressed','false');
  }
  layoutHint();
}
function layoutHint(message) {
  const reorder=$('.layout.reorder');
  $('.layoutHint').textContent=message || (reorder
    ? 'В одной группе нажми две кнопки или перетащи одну на другую.'
    : 'Перетащи группы внутри рамок.');
}
function pickButton(key) {
  const first=$('.previewPad [aria-pressed=true]');
  if (first===key) {
    first.setAttribute('aria-pressed','false');
    layoutHint();
  } else if (first && first.parentElement===key.parentElement) swapButtons(first,key);
  else {
    first?.setAttribute('aria-pressed','false');
    key.setAttribute('aria-pressed','true');
    layoutHint('«'+key.getAttribute('aria-label')+'» · Нажми другую кнопку в этой группе.');
  }
}
function swapButtons(first,second) {
  const order=padDraft[layoutKey()].order;
  const i=order.indexOf(first.dataset.control),j=order.indexOf(second.dataset.control);
  [order[i],order[j]]=[order[j],order[i]];
  $('.previewPad [aria-pressed=true]')?.setAttribute('aria-pressed','false');
  layoutHint('Обмен · '+first.getAttribute('aria-label')+' ↔ '+second.getAttribute('aria-label'));
  displayLayout();
}
function dropTarget(drag,event) {
  const key=document.elementFromPoint(event.clientX,event.clientY)?.closest('.padkey:enabled');
  return key && key!==drag.key && key.parentElement===drag.group ? key:null;
}
function moveButton(drag,event) {
  if (!drag.ghost) {
    if (Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<8) return;
    $('.previewPad [aria-pressed=true]')?.setAttribute('aria-pressed','false');
    drag.key.classList.add('moving');
    const ghost=document.createElement('span');
    ghost.className='dragIcon';
    ghost.innerHTML=icon(drag.key.dataset.control);
    $('.layout').append(ghost);
    drag.ghost=ghost;
  }
  drag.ghost.style.left=event.clientX+'px';
  drag.ghost.style.top=event.clientY+'px';
  const target=dropTarget(drag,event);
  if (target===drag.target) return;
  drag.target?.classList.remove('dropHere');
  drag.target=target;
  target?.classList.add('dropHere');
  layoutHint(target ? 'Отпусти для обмена · '+target.getAttribute('aria-label') : 'Перетащи на кнопку в той же группе.');
}
// After captured drags Chromium may suppress the next synthetic click.
game.addEventListener('touchend',event=>{
  // Pad actions are already handled by pointer events. A synthetic click
  // after a pause can otherwise land on the newly opened menu underneath.
  if (event.target.closest('#pads,.previewPad')) {
    event.preventDefault();
    return;
  }
  const button=event.target.closest('.layout [data-do],.battleTools [data-do=pause],.sparBar [data-do]');
  // Allow a second thumb to use the sparring controls during a held action.
  if (!button || (event.touches.length && !button.closest('.sparBar'))) return;
  event.preventDefault();
  const {clientX,clientY}=event.changedTouches[0];
  if (button.contains(document.elementFromPoint(clientX,clientY))) button.click();
},{passive:false});
function finishLayout(commit) {
  endDrag();
  if (commit) {
    save.padLayout=padDraft;
    persist();
  }
  padDraft=null;
  settings();
  displayLayout();
}
function endDrag(event) {
  if (!padDrag || (event && event.pointerId!==padDrag.id)) return;
  const drag=padDrag;
  padDrag=null;
  if (drag.key) {
    drag.key.classList.remove('moving');
    drag.ghost?.remove();
    drag.target?.classList.remove('dropHere');
    if (event?.type==='pointerup' && drag.profile===padDraft[layoutKey()]) {
      const other=dropTarget(drag,event);
      if (other) return swapButtons(drag.key,other);
      if (!drag.ghost && drag.key.contains(document.elementFromPoint(event.clientX,event.clientY))) {
        return pickButton(drag.key);
      }
    }
    return layoutHint();
  }
  const {group,profile,name,x,y}=drag;
  if (event?.type!=='pointerup') {
    profile[name+'X']=x;
    profile[name+'Y']=y;
    displayLayout();
  }
  group.classList.remove('dragging');
}
tallScreen.addEventListener('change',()=>{
  if (view==='fight') clearInput();
  endDrag();
  if (dialog==='layout') layoutMode(!!$('.layout.reorder'));
  displayLayout();
});
game.addEventListener('pointerdown',event=>{
  const group=event.target.closest('.previewPad [data-cluster]');
  if (!group || padDrag) return;
  event.preventDefault();
  if ($('.layout.reorder')) {
    const key=event.target.closest('.padkey:enabled');
    if (!key) return;
    group.setPointerCapture(event.pointerId);
    padDrag={group,key,profile:padDraft[layoutKey()],id:event.pointerId,startX:event.clientX,startY:event.clientY};
    return;
  }
  const name=group.dataset.cluster;
  const profile=padDraft[layoutKey()];
  const zone=$('.previewPad .boundary').getBoundingClientRect();
  const bounds=group.getBoundingClientRect();
  group.setPointerCapture(event.pointerId);
  group.classList.add('dragging');
  padDrag={group,id:event.pointerId,profile,name,startX:event.clientX,startY:event.clientY,
    x:profile[name+'X'],y:profile[name+'Y'],sign:bounds.left<innerWidth/2?1:-1,
    width:zone.width-bounds.width,height:zone.height-bounds.height};
});
game.addEventListener('pointermove',event=>{
  if (!padDrag || event.pointerId!==padDrag.id) return;
  if (padDrag.key) return moveButton(padDrag,event);
  const {profile,name,x,y,startX,startY,sign,width,height}=padDrag;
  if (width>0) profile[name+'X']=clamp(x+sign*(event.clientX-startX)/width,0,1);
  if (height>0) profile[name+'Y']=clamp(y+(startY-event.clientY)/height,0,1);
  positionPads(profile);
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) game.addEventListener(type,endDrag);
window.addEventListener('blur',()=>endDrag());
displayLayout();
function padTools() {
  const layout=btn('layout','Раскладка',false,'controls');
  if (save.padStick===true) return layout+btn('stickOptions','Отклик');
  return `<label class="doubleTapOption"><span>Рывок двойным тапом<small>Дважды нажми одну стрелку</small></span>
    <input type="checkbox" data-option="doubleTap" ${save.doubleTap===true?'checked':''}></label>
    ${layout}<button class="bufferSetting" data-do="tapOptions">
      <span>Темп тапа<small><span>${tapIntervals.get(save.tapInterval)} · </span>${save.tapInterval} мс</small></span>${icon('arrow')}
    </button>`;
}
function showFieldSize() {
  const label=$('#fieldSize');
  if (label) label.textContent=(save.lightGraphics?'Вкл':'Авто')+' · '+canvas.width+'×'+canvas.height;
}
function settings() {
  const returnTo=['attackBuffer','stickOptions','tapOptions'].includes(dialog)?dialog:null;
  if (!returnTo && dialog!=='layout') previousDialog=dialog;
  panel('settings','Настройки',`<div class="settingsGrid"><div class="preferences">
    ${[['music','Музыка'],['fx','Эффекты']].map(([key,text])=>`<label>${text}<input type="range" data-option="${key}" value="${save[key]}" min="0" max="100"><output>${save[key]}</output></label>`).join('')}
    <label>Звук<input type="checkbox" data-option="muted" ${!save.muted?'checked':''}></label>
    <label>Тряска камеры<input type="checkbox" data-option="shake" ${save.shake?'checked':''}></label>
    <div class="graphicsOptions">
      <label><span>Лёгкая графика${view==='fight'?'<small id="fieldSize" role="status"></small>':''}</span>
        <input type="checkbox" aria-label="Лёгкая графика" data-option="lightGraphics" ${save.lightGraphics===true?'checked':''}></label>
      <label title="Энергосбережение">30 FPS<input type="checkbox" data-option="eco" aria-label="Энергосбережение · 30 FPS" ${save.eco===true?'checked':''}></label>
    </div>
    ${typeof navigator.vibrate==='function' ? `<label>Вибрация в бою<input type="checkbox" data-option="vibration" ${save.vibration===true?'checked':''}></label>`:''}
    </div><div class="preferences padOptions">
    <h3>Кнопки · 1 игрок</h3>
    <label>Размер<input type="range" data-option="padSize" value="${save.padSize}" min="85" max="115" step="5"><output>${save.padSize}%</output></label>
    <label>Движение справа<input type="checkbox" data-option="padMirror" ${save.padMirror===true?'checked':''}></label>
    <label>Виртуальный джойстик<input type="checkbox" data-option="padStick" ${save.padStick===true?'checked':''}></label>
    <label class="floatingOption"><span>Плавающий джойстик<small>Центр в месте касания</small></span>
      <input type="checkbox" data-option="padFloating" ${save.padFloating===true?'checked':''}></label>
    <label class="gestureOption"><span>Жесты джойстика<small>↑ Прыжок · ↔ Рывок</small></span>
      <input type="checkbox" data-option="padGestures" ${save.padGestures===true?'checked':''}></label>
    <div class="padTools">${padTools()}</div>
    </div></div><div class="settingsFooter">
      <button class="bufferSetting" data-do="attackBuffer">
        <span>Атаки и блок<small>Свайп и буфер</small></span>${icon('arrow')}
      </button>
      ${btn('close','Готово',true)}
    </div>`);
  if (view==='fight') showFieldSize();
  if (returnTo) $('.settings [data-do="'+returnTo+'"]')?.focus({preventScroll:true});
}
function tapOptions() {
  panel('tapOptions','Темп тапа',`
    <p>Отпусти стрелку и нажми её снова за выбранное время. Каждое касание — до ${maxArrowPress} мс.</p>
    <div class="bufferChoices" role="group" aria-label="Пауза между касаниями">
      ${[...tapIntervals].map(([ms,label])=>`<button data-interval="${ms}" aria-pressed="${save.tapInterval===ms}">
        ${label}<small>${ms} мс</small></button>`).join('')}
    </div>
    <button class="tapDemo" aria-label="Проверить двойной тап">
      ${icon('right')}<span>Нажми дважды<output role="status"></output></span>
    </button>
    ${btn('close','Готово',true)}`);
  const demo=$('.tapDemo'),status=demo.querySelector('output');
  let sample;
  const reset=()=>{
    clearTapCue(sample);
    sample=null;
    status.textContent=save.doubleTap===true?'Проверь ритм рывка':'В бою двойной тап выключен';
  };
  const start=event=>{
    const previous=sample;
    reset();
    if (previous?.id!=null) return;
    sample={button:demo,id:event.pointerId,start:event.timeStamp,x:event.clientX,y:event.clientY,
      gap:previous?.end==null?null:event.timeStamp-previous.end};
    if (event.pointerId!=null) demo.setPointerCapture(event.pointerId);
  };
  const finish=event=>{
    if (!sample || sample.id!==event.pointerId) return;
    const tap=sample;
    reset();
    if (event.pointerId!=null && (arrowMoved(event,tap) ||
      !demo.contains(document.elementFromPoint(event.clientX,event.clientY)))) return;
    if (event.timeStamp-tap.start>maxArrowPress) {
      status.textContent='Коснись короче';
    } else if (tap.gap!=null && withinTapInterval(tap.gap)) {
      status.textContent='Рывок! Пауза '+Math.round(tap.gap)+' мс';
    } else {
      sample=tap;
      // A late second tap can start another pair. Keep its measurement
      // visible after the cue expires so the player can choose a preset.
      if (tap.gap!=null) {
        const ms=Math.max(save.tapInterval+1,Math.round(tap.gap));
        status.textContent='Поздно · '+ms+' мс';
        showTapCue(tap,event.timeStamp);
      } else {
        status.textContent='Ещё раз!';
        showTapCue(tap,event.timeStamp,()=>{status.textContent='Чуть быстрее. Попробуй ещё';});
      }
    }
  };
  demo.onpointerdown=start;
  demo.onpointerup=finish;
  demo.onpointermove=event=>{
    if (sample?.id===event.pointerId && arrowMoved(event,sample)) reset();
  };
  demo.onlostpointercapture=demo.onpointercancel=event=>{
    if (sample?.id===event.pointerId) reset();
  };
  demo.onkeydown=demo.onkeyup=event=>{
    if (!['Enter',' '].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) (event.type==='keydown'?start:finish)(event);
  };
  demo.onblur=demo.onresize=reset;
  $('.tapOptions .bufferChoices').onclick=event=>{
    const button=event.target.closest('[data-interval]');
    if (!button) return;
    save.tapInterval=Number(button.dataset.interval);
    persist();
    for (const el of button.parentElement.children) el.setAttribute('aria-pressed',el===button);
    reset();
  };
  reset();
  $('.tapOptions [aria-pressed=true]').focus({preventScroll:true});
}
// The middle preset is the original scaled threshold, including both clamps.
const stickZones=new Map([[.5,'Малая'],[1,'Обычная'],[1.6,'Широкая']]);
function stickDead(width,factor=save.padZone) {
  return clamp(width*.075,6,11)*(stickZones.has(factor)?factor:1);
}
function stickOptions() {
  panel('stickOptions','Отклик джойстика',`
    <p>Чем меньше нейтральная зона, тем короче движение до первого шага.</p>
    <div class="bufferChoices" role="group" aria-label="Нейтральная зона">
      ${[...stickZones].map(([factor,label])=>`<button data-zone="${factor}">${label}<small></small></button>`).join('')}
    </div>
    ${save.padGestures===true?`<label class="repeatOption"><span>Повтор жестов
      <small>Верни палец ${save.padFloating===true?'к точке касания':'в центр'} на 0,1 с. Бирюзовый контур — жест готов.</small></span>
      <input type="checkbox" data-option="padRepeat" ${save.padRepeat===true?'checked':''}></label>`:''}
    <div class="stickDemo">
      <div class="joystick" role="group" aria-label="Проверка джойстика">
        <span class="padkey left">${icon('left')}</span><span class="padkey right">${icon('right')}</span><i></i>
      </div>
      <output role="status"></output>
    </div>
    ${btn('close','Готово',true)}`);
  const track=$('.stickDemo .joystick'),status=$('.stickDemo output');
  let sample;
  const stop=()=>{
    clearTrack(track,sample);
    sample=null;
    for (const key of track.children) key.classList.remove('held');
    status.textContent='Проведи по джойстику';
  };
  const move=event=>{
    if (sample?.id!==event.pointerId) return;
    const intent=stickIntent(sample,event);
    if (!intent) return;
    const direction=steerTrack(sample,sample.direction,intent.x);
    if (direction===sample.direction) return;
    sample.direction=direction;
    for (const side of ['left','right']) track.querySelector('.'+side).classList.toggle('held',direction===side);
    if (sample.swipe?.action && sample.swipe.centerY!=null) return;
    status.textContent=direction==='left'?'← Влево':direction==='right'?'Вправо →':'Нейтраль';
  };
  track.onpointerdown=event=>{
    event.preventDefault();
    if (sample) return;
    sample=startTrack(track,event);
    sample.status=status;
    move(event);
  };
  track.onpointermove=move;
  track.onpointerup=track.onlostpointercapture=track.onpointercancel=event=>{
    if (sample?.id===event.pointerId) stop();
  };
  const refresh=()=>{
    stop();
    const width=track.getBoundingClientRect().width;
    track.style.setProperty('--zone',2*stickDead(width)+'px');
    for (const el of document.querySelectorAll('[data-zone]')) {
      const value=Number(el.dataset.zone);
      el.setAttribute('aria-pressed',String(value===(stickZones.has(save.padZone)?save.padZone:1)));
      el.querySelector('small').textContent='≈ '+Math.round(stickDead(width,value))+' px';
    }
  };
  $('.stickOptions .bufferChoices').onclick=event=>{
    const key=event.target.closest('[data-zone]');
    if (!key) return;
    save.padZone=Number(key.dataset.zone);
    persist();
    refresh();
  };
  track.onresize=refresh;
  refresh();
}
function bufferSettings() {
  panel('attackBuffer','Атаки и блок',`
    <div class="padToggles">
      <label class="inputOption slideOption">
        <span>Скольжение<small>Веди палец в центр другой кнопки атаки или блока.</small></span>
        <input type="checkbox" data-option="padSlide" ${save.padSlide===true?'checked':''}>
      </label>
      <label class="inputOption">
        <span>У края кнопки<small><strong>1 игрок</strong> · Сработает ближайший удар или блок.</small></span>
        <input type="checkbox" data-option="padEdge" ${save.padEdge===true?'checked':''}>
      </label>
      <label class="inputOption">
        <span>Буфер рывка<small><strong>1 игрок</strong> · За 150 мс до конца удара или перезарядки.</small></span>
        <input type="checkbox" data-option="dashBuffer" ${save.dashBuffer===true?'checked':''}>
      </label>
      <label class="inputOption">
        <span>Буфер прыжка<small><strong>1 игрок</strong> · За 150 мс до приземления или конца удара. Без повтора.</small></span>
        <input type="checkbox" data-option="jumpBuffer" ${save.jumpBuffer===true?'checked':''}>
      </label>
    </div>
    <p><strong>Буфер удара и спецприёма</strong> · Как рано нажать?</p>
    <div class="bufferChoices" role="group" aria-label="Насколько рано можно нажать">
      ${[...bufferChoices].map(([ms,label])=>
        `<button data-do="buffer:${ms}" aria-pressed="${ms===save.attackBuffer}">
          ${label}<small>${ms?ms+' мс':'Без очереди'}</small>
        </button>`).join('')}
    </div>
    <p class="bufferHint">${icon('light')}<span>Блок отменяет очередь. В испытаниях жми молнию на «БОЙ!».</span></p>`);
  $('.attackBuffer input').focus({preventScroll:true});
}
function otherTrainingSide() {
  // A jump can put the player on the opposite side of the original spawn.
  const [player,trainer]=match.f;
  return player.x===trainer.x ? !match.trainingRight : player.x<trainer.x;
}
function changeTrainingSide() {
  if (!match?.practice || dialog!=='pause') return;
  clearInput();
  match.trainingRight=otherTrainingSide();
  // Reset the active exchange (including projectiles and grabs), not the
  // lesson, finished attempts, score or the selected sparring behaviour.
  if (match.drill==='sparring') startSparring(true);
  else {
    if (match.lesson<lessons.length) match.reset(false);
    else match.startDrill(match.drill,true);
    delete $('.lesson').dataset.step;
    closeDialog();
    showLesson();
    drawFight();
  }
  rememberTraining();
}
function pause() {
  if (view!=='fight' || match.done) return;
  const restart=mode==='survival'?btn('run','Новая серия'):btn('retry','Начать заново');
  let options=restart+(mode==='storm' ? btn('storm','К уровням') : '');
  if (match.practice) {
    const side=otherTrainingSide() ? 'справа':'слева';
    options=`<button data-do="trainingSide" aria-label="Встать ${side}. Сбросить позиции и продолжить тренировку">
      <span>Встать ${side}</span><small>Сброс позиций</small>
    </button>`+btn('sparring','Спарринг')+btn('exercises','Упражнения')+restart;
  }
  panel('pause','Пауза',`${btn('close','Продолжить',true,'story')}${options}${btn('controls','Управление')}${btn('settings','Настройки')}${btn('home','Главное меню')}`);
}
function exercises() {
  if (dialog!=='sparring' && dialog!=='recorder') previousDialog=dialog;
  panel('exercises','Упражнения',btn('recording','Запись команд',true,'record')+btn('parry','Парирование · 3 из 5')+
    btn('series','Два быстрых удара')+btn('sparring','Спарринг')+btn('free','Свободный бой')+btn('retry','Все уроки'));
}
// Store only a complete take. A recording in progress never replaces a
// previous exercise or the last working shortcut, even across a reload.
// The highlighted slot is just a draft until playback starts or all 480
// ticks have been captured. Closing the picker never retargets a live take.
let recordSource='',recordChoice=0,recordLoopDraft=false;
function canCycleRecordings() {
  return [0,1,2].filter(i=>recordingAt(save,i)).length>1;
}
function chooseRecordMode(loop) {
  if (dialog!=='recorder') return;
  recordLoopDraft=loop;
  for (const b of overlay.querySelectorAll('.recMode button'))
    b.setAttribute('aria-pressed',String((b.dataset.do==='recordMode:cycle')===loop));
}
// Advance only after the recovery pause. Use the saved starting slot on a
// fresh launch, without persisting a new checkpoint every six seconds.
function cycleRecording() {
  if (!match.recordLoop) return;
  for (const offset of [1,2]) {
    const index=(match.recordSlot+offset)%3;
    const tape=recordingAt(save,index);
    if (tape) {
      match.recordSlot=index;
      match.recordTape=tape.slice();
      return;
    }
  }
  match.recordLoop=false;
}
function recordEvents(tape,mirror=false) {
  const events=[];
  for (let tick=0;tick<tape.length;tick++) {
    const pressed=tape[tick] & ~tape[tick-1] & 255;
    if (!pressed) continue;
    const command=recordingInput(pressed,mirror);
    for (let key=0;key<actions.length;key++)
      if (command[actions[key]]) events.push({tick,key});
  }
  return events;
}
function recordSlotCard(index) {
  const tape=recordingAt(save,index);
  const events=tape ? recordEvents(tape):[];
  const first=events.slice(0,3);
  const names=first.map(e=>controlNames[e.key]).join(', ');
  const label='Запись '+(index+1)+'. '+(tape?names+(events.length>3?' и другие команды':''):'Свободно');
  const preview=tape?first.map(e=>icon(actions[e.key])).join(''):'Свободно';
  return `<button data-do="recordSlot:${index}" aria-label="${label}" aria-pressed="${index===recordChoice}">
    <b>Запись ${index+1}</b><span>${preview}</span></button>`;
}
function selectRecordSlot(index) {
  if (dialog!=='recorder' || ![0,1,2].includes(index)) return;
  recordChoice=index;
  const tape=recordingAt(save,index);
  const panel=$('.recorder');
  for (const [i,b] of panel.querySelectorAll('.recSlots button').entries())
    b.setAttribute('aria-pressed',String(i===index));
  const preview=panel.querySelector('.recPreview');
  if (tape) {
    const events=recordEvents(tape);
    // Keep even an alternating input stream within a fixed drawing budget.
    const marks=new Set(events.map(e=>Math.floor(e.tick/3)));
    const pattern=[...marks].map(x=>`M${x+.5} 0v8`).join('');
    const options=canCycleRecordings() ? `<div class="recMode" role="group" aria-label="Какие записи повторять">
        <button data-do="recordMode:one" aria-pressed="${!recordLoopDraft}">Одну</button>
        <button data-do="recordMode:cycle" aria-pressed="${recordLoopDraft}">По очереди</button>
      </div>` : `<p>${icon('block')}<span>Жёлтый значок подскажет следующую команду соперника.</span></p>`;
    preview.innerHTML=`<div class="recScale">
      <div><b>Запись ${index+1}</b><span>Нажатий · ${events.length}</span><time>4 с</time></div>
      <svg preserveAspectRatio="none" viewBox="0 0 160 8" aria-hidden="true"><path d="${pattern}" stroke="currentColor" stroke-width="1.6"/></svg>
    </div>${options}`;
  } else {
    preview.innerHTML=`<p>${icon('light')}<span>Ударь дважды. С первого нажатия запишутся <strong>4 секунды</strong> команд.</span></p>
      <p>${icon('block')}<span>Соперник повторит их по кругу. Попробуй поставить блок вовремя.</span></p>`;
  }
  panel.querySelector('.recActions').innerHTML=(tape?btn('playRecord','Повторить',true,'story'):'')+
    btn('newRecord',tape?'Заменить №'+(index+1):'Начать запись',!tape,'record');
}
function recordingMenu() {
  recordSource=dialog;
  const live=view==='fight' && match?.drill==='recording';
  recordChoice=live ? match.recordSlot:latestRecording(save);
  recordLoopDraft=canCycleRecordings() && (live?!!match.recordLoop:save.lastTraining?.recordLoop===true);
  const [player,enemy]=view==='home' ? ['bao','shen'].map(id=>heroes[heroIndex(id)]):
    view==='stages' ? ids.map(id=>heroes[id]):match.f.map(p=>p.hero);
  const face=h=>`<img src="assets/thumbs/${h.portrait}.webp" alt="">`;
  panel('recorder','Запись команд',`
    <div class="recDuel">
      ${face(player)}<div><b>${player.name}</b><small>Ты</small></div>
      ${icon('arrow')}
      <div><b>${enemy.name}</b><small>Соперник</small></div>${face(enemy)}
    </div>
    <div class="recSlots" role="group" aria-label="Выбери запись">${[0,1,2].map(recordSlotCard).join('')}</div>
    <div class="recPreview" aria-live="polite"></div>
    <div class="recActions"></div>`);
  selectRecordSlot(recordChoice);
}
function beginRecording(play,index=recordChoice,loop=recordLoopDraft) {
  const tape=play && recordingAt(save,index);
  if (play && !tape) return;
  const recordLoop=play && loop && canCycleRecordings();
  if (view==='home') {
    mode='training';
    ids=[heroIndex('bao'),heroIndex('shen')];
    selecting=0;
    arena=arenaIndex('market');
  }
  if (view==='home' || view==='stages') {
    launch({drill:'recording',recordSlot:index,recordLoop,fromLink:view==='home',fromArena:view==='stages',fresh:!play});
    return;
  }
  if (!match?.practice) return;
  delete match.resumeLesson;
  clearInput();
  match.recordSlot=index;
  match.recordLoop=recordLoop;
  if (play) {
    match.startPlayback(tape);
    rememberTraining();
  } else match.startDrill('recording');
  closeDialog();
  showLesson();
  drawFight();
}
// Read only newly pressed buttons on each simulated step. A quick double
// tap must leave two marks even if it fits into a single paint interval.
function trackRecording() {
  const {recordTick:tick,recordTape:tape,recordPhase:phase}=match;
  if (phase==='ready'||phase==='wait') {
    match.recordTrail='';
    return;
  }
  const n=phase==='tail'?recordingTicks:tick;
  if (!n || !(tape[n-1] & 255)) return;
  const pressed=tape[n-1] & ~tape[n-2] & 255;
  if (!pressed) return;
  const cue=recordingInput(pressed,phase!=='capture');
  for (let i=0;i<actions.length;i++) if (cue[actions[i]]) {
    match.recordTrail=((match.recordTrail||'')+i).slice(-3);
  }
}
const recordCaptions={wait:'Твой первый ход',capture:'Идёт запись',ready:'Приготовься',play:'Защищайся',tail:'Ещё раз'};
// The sequence is immutable on playback. Walk it once per loop, even when
// several simulation steps occur between paints or a hit pauses the fight.
function nextRecordKey() {
  const m=match;
  if (m.recordPhase!=='play' && m.recordPhase!=='ready') return -1;
  if (m.previewTape!==m.recordTape) {
    m.previewTape=m.recordTape;
    m.previewEvents=recordEvents(m.recordTape,true);
    m.previewCursor=0;
  }
  const ready=m.recordPhase==='ready';
  if (ready) m.previewCursor=0;
  const tick=ready?0:m.recordTick;
  const events=m.previewEvents;
  while (m.previewCursor<events.length && events[m.previewCursor].tick<tick) m.previewCursor++;
  const next=events[m.previewCursor];
  return next && (ready || next.tick-tick<=60) ? next.key:-1;
}
function showRecording(lesson) {
  const {recordPhase:phase,recordTick:tick,recordSlot:index}=match;
  if (phase==='wait'||phase==='ready') match.recordTrail='';
  const trail=match.recordTrail||'';
  const seconds=Math.ceil(((phase==='ready'||phase==='tail'?recordingDelay:recordingTicks)-tick)/12);
  const upcoming=nextRecordKey();
  const defense=phase==='play'||phase==='tail'?match.recordDefense:null;
  const stopped=defense?defense.blocks+defense.parries:0;
  const total=stopped+(defense?.hits||0);
  const key=index+'-'+phase+'-'+seconds+'-'+trail+'-'+upcoming+'-'+total;
  if (lesson.dataset.step===key) return;
  lesson.dataset.step=key;
  if (!lesson.classList.contains('recBar') || lesson.dataset.slot!==String(index)) {
    lesson.classList.add('recBar');
    lesson.classList.remove('sparBar');
    delete lesson.dataset.goal;
    delete lesson.dataset.phase;
    lesson.dataset.slot=index;
    lesson.innerHTML=`<div class="recStatus"><strong></strong><time></time><i></i></div>
      <div class="recInput"><div></div><button data-do="recording" data-slot="${index+1}" aria-label="Открыть записи. Выбрана запись ${index+1}">${icon('record')}${index+1}</button></div>`;
    for (const pad of document.querySelectorAll('.padkey.hint')) pad.classList.remove('hint');
  }
  const status=lesson.querySelector('.recStatus');
  const caption=total?'Защита '+stopped+'/'+total:phase==='tail'?'Без контакта':recordCaptions[phase];
  if (lesson.dataset.phase!==phase || lesson.dataset.caption!==caption) {
    lesson.dataset.phase=phase;
    lesson.dataset.caption=caption;
    status.querySelector('strong').textContent=caption;
    if (total) lesson.dataset.defense=stopped===total?'clean':'hit';
    else delete lesson.dataset.defense;
  }
  const timed=phase==='capture'||phase==='play';
  status.querySelector('time').textContent=timed ? (seconds/10).toFixed(1).replace('.',',')+' с':'';
  status.style.setProperty('--elapsed',phase==='wait'?1:1-seconds/(timed?40:10));
  const keys=lesson.querySelector('.recInput div');
  const cue=phase+'-'+trail+'-'+upcoming+'-'+(phase==='tail'?total:0);
  if (keys.dataset.cue===cue) return;
  keys.dataset.cue=cue;
  if (phase==='tail' && total) {
    keys.textContent='Парировано '+defense.parries;
    return;
  }
  if (!trail && upcoming<0) {
    keys.textContent=phase==='wait'?'Ударь дважды':phase==='ready'?'Жди атаки':'…';
    return;
  }
  const past=Array.from(upcoming<0?trail:trail.slice(-2),i=>
    `<kbd aria-label="${controlNames[i]}">${icon(actions[i])}</kbd>`).join('');
  const next=upcoming<0?'':`<kbd class="recNext" aria-label="Дальше · ${controlNames[upcoming]}">${icon(actions[upcoming])}</kbd>`;
  keys.innerHTML=past+next;
}
const sparModes={
  idle:['training','Стоит','Без защиты'],
  block:['block','Блок','Держит защиту'],
  jump:['jump','Прыжки','Прыгает на месте'],
  light:['light','Быстрый','Повторяет удар'],
  heavy:['heavy','Тяжёлый','Для парирования'],
  ai:['duel','Бой с ИИ']
};
const sparDistances={near:160,far:540};
const trainingNames={recording:'Запись команд',lessons:'Уроки',parry:'Парирование',series:'Два быстрых удара',free:'Свободный бой',sparring:'Спарринг'};
// Only a completed load or an applied exercise changes the shortcut. Do not
// store HP, timers, unfinished attempts or indices into an evolving catalog.
function rememberTraining() {
  const [player,enemy]=match.f;
  const drill=match.drill || (match.lesson<lessons.length?'lessons':'free');
  if (drill==='recording' && ['wait','capture'].includes(match.recordPhase)) return;
  const last={player:player.hero.id,enemy:enemy.hero.id,stage:arenas[match.arena].id,drill};
  if (match.trainingRight) last.right=true;
  if (drill==='recording') {
    save.recordSlot=match.recordSlot;
    // A missing index on a legacy shortcut always means the first take.
    if (match.recordSlot) last.recordSlot=match.recordSlot;
    if (match.recordLoop) last.recordLoop=true;
  }
  if (drill==='sparring') {
    last.sparMode=match.sparMode;
    last.sparRange=match.sparRange;
    if (match.sparMode==='ai') last.level=match.level;
  }
  save.lastTraining=last;
  persist();
}
function lastTraining() {
  const last=save.lastTraining;
  if (!last || !Object.keys(trainingNames).includes(last.drill)) return;
  const index=last.recordSlot===undefined?0:last.recordSlot;
  if (last.drill==='recording' && !recordingAt(save,index)) return;
  const player=heroIndex(last.player),enemy=heroIndex(last.enemy),stage=arenaIndex(last.stage);
  if (player<0 || enemy<0 || stage<0) return;
  const setup={player,enemy,stage,drill:last.drill,right:last.right===true};
  if (last.drill==='recording') {
    setup.recordSlot=index;
    setup.recordLoop=last.recordLoop===true && canCycleRecordings();
  }
  if (last.drill==='sparring') {
    if (!Object.keys(sparModes).includes(last.sparMode) || !Object.keys(sparDistances).includes(last.sparRange)) return;
    setup.sparMode=last.sparMode;
    setup.sparRange=last.sparRange;
    if (last.sparMode==='ai' && Number.isInteger(last.level) && levels[last.level]) setup.level=last.level;
  }
  return setup;
}
function replayButton(last) {
  const pair=heroes[last.player].name+' · '+heroes[last.enemy].name;
  const stage=arenas[last.stage].name;
  let activity=trainingNames[last.drill];
  if (last.drill==='recording') activity+=' №'+(last.recordSlot+1)+(last.recordLoop?' · По очереди':'');
  if (last.sparMode) activity+=' · '+sparModes[last.sparMode][1]+(last.sparRange==='far'?' издали':' вблизи');
  if (last.right) activity+=' · Игрок справа';
  const label='Повторить тренировку · '+pair+' · '+stage+' · '+activity;
  return `<button class="trainingReplay" data-do="trainingReplay" aria-label="${label}" title="${label}">
    <strong>${icon('reset')}Повторить</strong><span>${pair}</span><small>${stage}</small></button>`;
}
let sparDraft;
function sparringMenu() {
  const {sparMode='idle',sparRange='near'}=match;
  sparDraft={from:dialog,sparMode,sparRange};
  const options=Object.entries(sparModes).map(([id,[image,title,tip]])=>
    `<button data-do="sparMode:${id}" aria-pressed="${id===sparMode}">
      ${icon(image)}<strong>${title}</strong><small>${tip || levels[match.level]}</small>
    </button>`).join('');
  panel('sparring','Спарринг',`
    <div class="sparModes" role="group" aria-label="Поведение соперника">${options}</div>
    <div class="sparRange" role="group" aria-label="Начальная дистанция">
      <span>Дистанция</span>
      <button data-do="sparRange:near" aria-pressed="${sparRange==='near'}">Вблизи</button>
      <button data-do="sparRange:far" aria-pressed="${sparRange==='far'}">Издали</button>
    </div>
    ${btn('sparStart',match.drill==='sparring'?'Применить':'Начать спарринг',true,'story')}`);
}
function sparChoice(key,value) {
  sparDraft[key]=value;
  for (const button of overlay.querySelectorAll('[data-do^="'+key+':"]')) {
    button.setAttribute('aria-pressed',button.dataset.do===key+':'+value);
  }
}
function startSparring(reset=false) {
  clearInput();
  delete match.resumeLesson;
  if (!reset) {
    reset=match.drill!=='sparring' || match.sparRange!==sparDraft.sparRange;
    match.sparMode=sparDraft.sparMode;
    match.sparRange=sparDraft.sparRange;
  }
  if (reset) {
    // Keep the arena, art, clock and selected behaviour. Clear active moves,
    // stun, projectiles and effects together, through the normal round reset.
    match.startDrill('sparring',true);
    const half=sparDistances[match.sparRange]/2;
    match.placeTraining(640-half,640+half);
    match.f[1].energy=100;
  } else {
    // Switching the dummy alone preserves both positions and the player's charge.
    match.drillTime=0;
    match.f[1].think=0;
    match.f[1].intent={};
  }
  if (dialog) closeDialog();
  showLesson();
  drawFight();
}
function sparBar() {
  const [image,title]=sparModes[match.sparMode];
  return `<button data-do="sparSettings" aria-label="Соперник: ${title}. Настроить спарринг" title="Настроить спарринг">
    ${icon(image)}${title}${icon('arrow')}</button>
    <div class="sparTools">
      <button data-do="sparEnergy" title="Полная энергия" aria-label="Восстановить энергию">${icon('special')}100</button>
      <button data-do="sparReset" title="Сбросить позиции и восстановить силы">${icon('reset')}Сброс</button>
    </div>`;
}
function wharfUnlocked() {
  const required=chapters.findIndex(c=>c.id===wharfChapter.after);
  return (required>=0 && save.chapter>required) || save.choiceReady || save.finals.length>0;
}
function journal() {
  if (!save.wharfLog) return;
  change('journal',`<header>${roundBtn('campaign','К главам','back')}<h2>Журнал экипажа</h2></header>
    <article><div><h3>Сайра · Верфь фонарей</h3><p>${wharfChapter.log}</p></div>
    <aside>${btn('campaign','К главам',true)}</aside></article>`,wharfChapter.cover);
}
function campaign() {
  mode='story';
  chapterIndex=save.chapter;
  const episode=wharfUnlocked() ? `<div class="episode">
    <button data-do="sideStory"><img src="assets/${wharfChapter.cover}.webp" alt="">
      <span>${save.wharfLog?'Пройдено':'Эпизод'}</span><strong>${wharfChapter.title}</strong>${icon('arrow')}</button>
    ${save.wharfLog?btn('journal','Журнал'):''}</div>` : '';
  change('campaign',`<header>${roundBtn('home','Главное меню','back')}<h2>Кампания</h2>${toolset()}</header>
    <div class="chapters${episode?' extra':''}" style="--count:${chapters.length}">
    ${chapters.map((chapter,i)=>`<button class="chapter ${i===save.chapter?'current':''}" data-do="chapter:${i}" ${i>save.chapter?'disabled':''}>
      <img src="assets/${chapter.cover}.webp" style="object-position:${chapter.focus}% center"><span>Глава ${i+1}</span><strong>${chapter.title}</strong>
      <small>${i>save.chapter?'Закрыто':i<save.chapter || save.choiceReady?'Пройдено':save.started?'Продолжить':'Начать'}</small></button>`).join('')}</div>
    ${episode}
    <footer>${difficulty()}<div class="endings">Открыто финалов <b>${save.finals.length} / ${endings.length}</b></div>${btn('continue','К финалу',true)}</footer>`, 's0');
  const next=$('[data-do="continue"]');
  if (!save.finals.length && !save.choiceReady) {
    next.querySelector('span').textContent=save.started?'Продолжить':'Начать';
  }
}
let chapterIndex=0;
const currentChapter=()=>chapterIndex===null ? wharfChapter : chapters[chapterIndex];
function startChapter(i,resume=false) {
  chapterIndex=i;
  const chapter=currentChapter();
  if (i!==null) save.started=true;
  const checkpoint=resume && save.resume?.chapter===i ? save.resume:null;
  sceneLine=checkpoint?.line??0;
  ending=-1;
  ids=[heroIndex('reina'),heroIndex(chapter.enemy)];
  arena=arenaIndex(chapter.stage);
  if (checkpoint?.battle) launch();
  else scene();
}
function saveChapter(battle) {
  if (mode!=='story' || chapterIndex===null || chapterIndex!==save.chapter || save.choiceReady) return;
  save.resume={chapter:chapterIndex,chapterId:chapters[chapterIndex].id,line:sceneLine,battle};
  persist();
}
function scene() {
  if (ending===-1) saveChapter(false);
  const chapter=currentChapter();
  const choice=ending===-2;
  const current=choice ? endingIntro:ending>=0 ? endings[ending][sceneLine]:chapter.lines[sceneLine];
  const [pic,speaker,text]=current;
  const title=choice ? 'Последний выбор':ending>=0 ? 'Эпилог':
    chapterIndex===null ? chapter.title : `Глава ${chapterIndex+1} · ${chapter.title}`;
  const last=ending>=0 && sceneLine===endings[ending].length-1;
  const count=choice?0:ending>=0?endings[ending].length:chapter.lines.length;
  const previous=sceneLine>0 && !choice ? roundBtn('previous','Предыдущая реплика','left'):'';
  const progress=count ? `<div class="sceneProgress">${Array.from({length:count},(_,i)=>`<i class="${i<=sceneLine?'lit':''}"></i>`).join('')}</div>`:'';
  const changed=view!=='scene' || backdrop.dataset.pic!==String(pic);
  change('scene',`<header>${roundBtn('campaign','К главам','back')}<span>${title}</span>
    ${ending===-1?'<button class="plain" data-do="battle">К бою '+icon('dash')+'</button>':''}</header>
    <article><div>${progress}<h3>${speaker}</h3><p>${text}</p></div>
    <aside>${choice ? btn('final:0','Отпустить',true)+btn('final:1','Остаться'):`<div class="sceneNav">${previous}${btn('next',last?'К главам':'Далее',true)}</div>`}</aside></article>`,'s'+pic);
  backdrop.dataset.pic=pic;
  if (changed) {
    sound([1,9,10].includes(pic)?'memory':'reveal');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      backdrop.getAnimations().forEach(animation=>animation.cancel());
      backdrop.animate([{opacity:.25,transform:'scale(1)'},{opacity:1,offset:.055},{opacity:1,transform:'scale(1.105)'}],{duration:11500,fill:'forwards'});
    }
  }
  if (!choice && sceneLine+1<count) {
    const lines=ending>=0 ? endings[ending]:chapter.lines;
    loadArt('s'+lines[sceneLine+1][0]);
  }
}
function nextScene() {
  if (ending===-2) return;
  sceneLine++;
  if (ending>=0 && sceneLine>=endings[ending].length) campaign();
  else if (ending===-1 && sceneLine>=currentChapter().lines.length) launch();
  else scene();
}
function difficulty() {
  return `<div class="level"><small>Сложность</small><button data-do="level">${levels[save.level]} ${icon('arrow')}</button></div>`;
}
let trialIndex=0;
const grade=trial=>save.storm[trial.id]||0;
// Prefer an explicit choice, then unfinished levels from a legacy save.
let route=trialRoutes.find(r=>r.id===save.trialRoute) ||
  trialRoutes.find(r=>r.stages.some(grade) && !r.stages.every(grade)) ||
  trialRoutes[trialRoutes.length-1];
const canPlay=i=>!!route.stages[i] && (i===0 || grade(route.stages[i-1])>0);
const arenaPreview=stage=>stage.thumb || stage.art;
function stormMenu() {
  mode='storm';
  const current=route.stages.findIndex(t=>!grade(t));
  const cards=route.stages.map((t,i)=>{
    const player=heroes[heroIndex(t.player)],enemy=heroes[heroIndex(t.enemy)];
    const stage=arenas[arenaIndex(t.stage)],unlocked=canPlay(i),won=grade(t)>0;
    const label=won?'Пройдено':unlocked?'В бой':'Закрыто';
    return `<button data-do="trial:${i}" class="trial ${current===i?'current':''}" ${unlocked?'':'disabled'}>
      <img alt="" class="sky" src="assets/${arenaPreview(stage)}.webp">
      <img alt="" class="rival" src="assets/${enemy.portrait}.webp">
      <span class="trialStatus">0${i+1} · ${label} ${icon(unlocked?'arrow':'lock')}</span>
      <strong>${t.title}</strong>
      <span class="pair"><b>${player.name}</b> ${icon('duel')} ${enemy.name}</span>
      <span class="tip">${t.hint}</span>
      <span class="bonus ${grade(t)===2?'earned':''}">${icon('star')}${t.goal}</span>
    </button>`;
  }).join('');
  const tabs=trialRoutes.map(r=>{
    const earned=r.stages.filter(t=>grade(t)===2).length;
    const name=r.title.includes(r.short)?r.title:r.short+' · '+r.title;
    const marks=r.stages.map(t=>`<i class="${grade(t)===2?'earned':grade(t)?'won':''}">${icon('star')}</i>`).join('');
    const image=arenaPreview(arenas[arenaIndex(r.stages[0].stage)]);
    return `<button data-do="route:${r.id}" data-scenery="${image}" aria-pressed="${route===r}"
      aria-label="${name}, звёзд ${earned} из ${r.stages.length}">
      <span>${r.title}</span><span class="compactRoute">${r.short}</span>
      <span class="routeProgress" aria-hidden="true">${marks}</span></button>`;
  }).join('');
  change('storm',`<header>${roundBtn('home','Главное меню','back')}
    <nav class="routeStrip" aria-label="Серии испытаний">
      <button class="routePrev" aria-label="Листать серии назад">${icon('back')}</button>
      <div role="group" aria-label="Испытания" class="routeTabs">${tabs}</div>
      <button class="routeNext" aria-label="Листать серии вперёд">${icon('arrow')}</button>
    </nav>
    </header>
    <div class="trialRules"><div><b class="compactRoute">${route.title}</b>1 раунд · ${stormRules.time} с · ${stormRules.energy} энергии</div>
    <div class="starCount">${icon('star')}${route.stages.filter(t=>grade(t)===2).length} / ${route.stages.length}</div></div>
    <div class="trials">${cards}</div>
    <footer>${difficulty()}
      <button class="routeKey" data-do="findRoute" aria-haspopup="dialog">
        ${icon('find')}Все серии <b>${trialRoutes.length}</b>
      </button>
      ${helpBtn}</footer>`,arenaPreview(arenas[arenaIndex(route.stages[0].stage)]));
  const rail=$('.routeTabs');
  const prev=$('.routePrev'),next=$('.routeNext');
  const update=()=>{
    const left=rail.scrollLeft<=1;
    const right=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-1;
    // Only fetch art for visible series and one neighbour on each side.
    const shown=Number(rail.style.getPropertyValue('--shown'));
    const offset=rail.scrollLeft*shown/(rail.clientWidth+5);
    const last=Math.min(rail.children.length,Math.ceil(offset+shown)+1);
    for (let i=Math.max(0,Math.floor(offset)-1);i<last;i++) {
      const tile=rail.children[i];
      if (!tile.style.getPropertyValue('--scenery'))
        tile.style.setProperty('--scenery','url(assets/'+tile.dataset.scenery+'.webp)');
    }
    // Transfer focus before disabling the button at either end.
    if (left && document.activeElement===prev) rail.firstElementChild.focus({preventScroll:true});
    if (right && document.activeElement===next) rail.lastElementChild.focus({preventScroll:true});
    prev.disabled=left;
    next.disabled=right;
  };
  const scroll=side=>{
    const step=rail.children[0].getBoundingClientRect().width+5;
    rail.scrollLeft+=side*step*Math.max(1,Number(rail.style.getPropertyValue('--shown')));
    update();
  };
  prev.onclick=()=>scroll(-1);
  next.onclick=()=>scroll(1);
  rail.onscroll=update;
  rail.onkeydown=event=>{
    const n=[...rail.children].indexOf(event.target);
    const index={ArrowLeft:n-1,ArrowRight:n+1,Home:0,End:rail.children.length-1}[event.key];
    if (Number.isInteger(index)) {
      event.preventDefault();
      event.stopPropagation();
      rail.children[clamp(index,0,rail.children.length-1)].focus();
    }
  };
  centerTrialRoute();
}
function centerTrialRoute() {
  const rail=$('.routeTabs');
  if (!rail) return;
  const item=rail.querySelector('[aria-pressed=true]');
  // Use whole tiles, including after rotation. Avoid a clipped label at either edge.
  const count=rail.children.length, width=rail.clientWidth;
  // Full series names need more space than compact labels. Keep paging
  // available on large screens as the route count grows.
  const tile=innerWidth>=1580 ? clamp(innerWidth*.075,130,164):
    Math.max(innerWidth<=520?68:79,Math.ceil(parseFloat(getComputedStyle(item).fontSize)*5.3)+7);
  const shown=Math.min(count,Math.max(1,Math.floor((width+5)/tile)));
  rail.style.setProperty('--shown',shown);
  const index=[...rail.children].indexOf(item);
  // Use the laid-out tiles. Multiplying a rounded width drifts on long strips.
  const first=clamp(index-Math.floor(shown/2),0,count-shown);
  rail.scrollLeft=first===count-shown?rail.scrollWidth:rail.children[first].offsetLeft;
  rail.onscroll();
}
function openRoutePicker() {
  const normalize=text=>text.toLowerCase().replaceAll('ё','е');
  // Keep the active route and unfinished runs handy, then show recent releases.
  // All results are text. Only choosing a route requests its scenery and rivals.
  const items=trialRoutes.slice().reverse().map(r=>{
    const wins=r.stages.filter(grade).length;
    const stars=r.stages.filter(t=>grade(t)===2).length;
    const total=r.stages.length;
    const players=[...new Set(r.stages.map(t=>heroes[heroIndex(t.player)].name))];
    const details=r.stages.flatMap(t=>[t.title,heroes[heroIndex(t.enemy)].name,arenas[arenaIndex(t.stage)].name]);
    const names=normalize([r.title,r.short,r.id].join(' '));
    const terms=normalize([names,...players,...details].join(' '));
    const rank=r===route?0:wins && wins<total?1:2;
    return {r,wins,stars,total,players,details,names,terms,rank};
  });
  const hint='Серия, боец или арена';
  const {input:field,status,list,recent}=finderPanel('Все серии',hint,'routeMatches','Серии испытаний');
  function result({r,wins,stars,total,players,details,names},words) {
    // If a level or an opponent matched, show why this series was found.
    const visible=names+' '+normalize(players.join(' '));
    const missing=words.find(word=>!visible.includes(word));
    const caption=missing?details.find(text=>normalize(text).includes(missing)):players.join(' и ');
    const color=wins===total?'#81efc5':wins?'var(--blue)':'#52687d';
    return `<button data-do="pickRoute:${r.id}" aria-pressed="${r===route}" style="--tint:${color}"
      aria-label="${r.title}, ${caption}, пройдено ${wins} из ${total}, звёзд ${stars} из ${total}">
      <span>${r.title}<small>Пройдено ${wins}/${total} · ${caption}</small></span>
      <b class="routeScore ${stars?'earned':''}">${icon('star')}${stars}/${total}</b>
    </button>`;
  }
  function filter() {
    const words=normalize(field.value.trim()).split(/\s+/);
    // Enter should prefer the route name to a match inside another route.
    const byName=item=>words.every(word=>item.names.includes(word));
    const newest=recent();
    const found=items.filter(item=>words.every(word=>item.terms.includes(word)))
      .sort((a,b)=>byName(b)-byName(a) || (newest?0:a.rank-b.rank));
    status.textContent=found.length+' / '+items.length;
    list.innerHTML=found.map(item=>result(item,words)).join('') || '<p>Серии не найдены. Попробуй другое название.</p>';
    list.scrollTop=0;
  }
  field.addEventListener('input',filter);
  filter();
  fitFinder();
  field.focus({preventScroll:true});
}
function playTrial(i) {
  if (!canPlay(i)) return;
  mode='storm';
  trialIndex=i;
  const t=route.stages[i];
  ids=[heroIndex(t.player),heroIndex(t.enemy)];
  arena=arenaIndex(t.stage);
  launch();
}
// Stable list indices are shared with saved matches, direct starts and the AI.
// Keep every button in order but fetch previews only when its page comes into view.
function catalogTools(kind) {
  const hero=kind==='hero';
  const item=hero?heroes[ids[selecting]]:arenas[arena];
  const marked=save.favorites[kind].includes(item.id);
  const label='Избранное · '+item.name;
  return `<button class="round favoriteKey" data-do="favorite:${kind}" aria-label="${label}"
    aria-pressed="${marked}" title="${label}. Список в поиске">${icon('star')}</button>`+
    roundBtn('find:'+kind,hero?'Найти бойца':'Найти арену','find')+
    roundBtn('shuffle:'+kind,hero?'Случайный боец':'Случайная арена','shuffle');
}
function toggleFavorite(kind) {
  const item=kind==='hero'?heroes[ids[selecting]]:arenas[arena];
  const active=!save.favorites[kind].includes(item.id);
  // A second tab may have reached a new checkpoint or starred another card.
  // Apply just this button's intended state to the latest stored lists.
  let current=save;
  try {
    const stored=JSON.parse(localStorage.getItem(slot));
    if (stored && typeof stored==='object' && !Array.isArray(stored)) current=stored;
  } catch {}
  const favorites={hero:favoriteIds('hero',heroes,current),stage:favoriteIds('stage',arenas,current)};
  const list=favorites[kind],pos=list.indexOf(item.id);
  if (active && pos<0) list.push(item.id);
  if (!active && pos>=0) list.splice(pos,1);
  save.favorites=favorites;
  try { localStorage.setItem(slot,JSON.stringify({...current,favorites})); } catch {}
  // Keep focus, in-flight previews and the current swipe intact.
  $('.favoriteKey').setAttribute('aria-pressed',active);
  const items=kind==='hero'?heroes:arenas;
  const cards=document.querySelectorAll('#catalog [data-preview]');
  cards.forEach((card,i)=>card.classList.toggle('favorite',list.includes(items[i].id)));
}
// The on-screen keyboard can shrink and pan the visual viewport without
// resizing the game. Keep the search field and the results in that viewport.
function fitFinder() {
  if (dialog!=='finder') return;
  const box=$('.finder'),viewport=window.visualViewport;
  const height=viewport?.height??innerHeight;
  box.style.setProperty('--visible',height+'px');
  box.style.setProperty('--offset',(viewport?.pageTop||0)+'px');
  // The keyboard itself covers the home indicator. Keep a complete
  // touch target under the field even in a very short landscape viewport.
  box.classList.toggle('keyboard',height<innerHeight-80);
  box.classList.toggle('compact',height<280);
}
window.visualViewport?.addEventListener('resize',fitFinder);
window.visualViewport?.addEventListener('scroll',fitFinder);
// Keep all results searchable. The order belongs to this picker only, so
// reopening it always brings the player's favourites or progress back.
function finderPanel(title,hint,id,label) {
  panel('finder',title,`
    <span role="status" aria-live="polite"></span>
    <button class="recentSort" data-do="sortRecent" aria-controls="${id}" aria-pressed="false">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 5h9M4 11h6M4 17h3m10-12v15m-4-4 4 4 4-4"/>
      </svg>Сначала новые
    </button>
    <input type="search" aria-label="${hint}" placeholder="${hint}" enterkeyhint="go"
      autocomplete="off" autocapitalize="off" spellcheck="false" aria-controls="${id}">
    <div id="${id}" class="finderResults" role="group" aria-label="${label}"></div>`);
  const box=$('.finder');
  if (id==='routeMatches') box.classList.add('routePicker');
  return {input:box.querySelector('input'),status:box.querySelector('[role=status]'),
    list:box.querySelector('.finderResults'),recent:()=>box.querySelector('.recentSort').getAttribute('aria-pressed')==='true'};
}
// Derive the pairs from stable IDs, not the positions of the last two cards.
// A fighter or arena featured in several trials gets just one button.
function recentGroups(found,hero,result,others) {
  const rest=new Map(found.map(entry=>[entry.item.id,entry]));
  let html='';
  for (const series of trialRoutes.slice().reverse()) {
    let group='';
    for (const level of series.stages) {
      const id=hero?level.player:level.stage;
      if (rest.has(id)) {
        group+=result(rest.get(id));
        rest.delete(id);
      }
    }
    if (group) html+='<h3>'+series.title+'</h3>'+group;
  }
  if (rest.size) html+='<h3>'+others+'</h3>'+[...rest.values()].map(result).join('');
  return html;
}
function openFinder(kind) {
  const hero=kind==='hero';
  const title=hero?'Поиск бойца':'Поиск арены';
  const hint=hero?'Имя, звание, приём или ID':'Название или ID арены';
  const selected=hero?ids[selecting]:arena;
  const normalize=text=>text.toLowerCase().replaceAll('ё','е');
  const favorites=save.favorites[kind];
  const items=(hero?heroes:arenas).map((item,index)=>({
    item,index,marked:favorites.includes(item.id),terms:normalize([item.name,item.id,item.title,item.special].join(' '))
  })).sort((a,b)=>a.item.name.localeCompare(b.item.name,'ru'));
  const {input,status,list,recent}=finderPanel(title,hint,'matches','Результаты поиска');
  function result({item,index,marked}) {
    return `<button data-do="pick:${index}" aria-pressed="${index===selected}" style="--tint:${item.color||'var(--blue)'}">
      ${marked?icon('star'):''}
      <span>${item.name}${hero?`<small>${item.title} · ${item.special}</small>`:''}</span>
      ${index===selected?'<b aria-label="Выбрано">✓</b>':icon('arrow')}
    </button>`;
  }
  function filter() {
    const query=normalize(input.value.trim()),terms=query.split(/\s+/);
    const found=items.filter(entry=>terms.every(term=>entry.terms.includes(term)));
    status.textContent=found.length+' / '+items.length;
    // Enter must choose the exact ID/name, e.g. sun before sungate,
    // even when the partial match belongs to a more recent series.
    const exact=query ? found.findIndex(({item})=>normalize(item.name)===query || item.id===query):-1;
    const first=exact<0?'':result(found.splice(exact,1)[0]);
    const others=hero?'Другие бойцы':'Другие арены';
    if (found.length && recent()) {
      list.innerHTML=first+recentGroups(found,hero,result,others);
    } else if (!query && favorites.length) {
      const rest=found.filter(entry=>!entry.marked);
      list.innerHTML=`<h3>Избранное · ${favorites.length}</h3>`+found.filter(entry=>entry.marked).map(result).join('')+
        (rest.length?`<h3>${others}</h3>`+rest.map(result).join(''):'');
    } else {
      list.innerHTML=first+found.map(result).join('') || '<p>Ничего не найдено. Попробуй другой запрос.</p>';
    }
    list.scrollTop=0;
  }
  input.addEventListener('input',filter);
  filter();
  fitFinder();
  input.focus({preventScroll:true});
}
function randomOther(items,current) {
  return (current+1+Math.floor(Math.random()*(items.length-1)))%items.length;
}
function catalog(items,kind,selected) {
  const hero=kind==='hero';
  const pages=[];
  // Balance whole pages once, before any previews are requested. A rotation
  // then changes only the shape of the grid, never the cards in a page.
  const limit=smallDisplay.matches || matchMedia('(any-pointer:coarse)').matches ? 12:15;
  const total=Math.ceil(items.length/limit);
  const base=Math.floor(items.length/total),extra=items.length%total;
  for (let start=0;start<items.length;) {
    const count=base+(pages.length<extra?1:0);
    const rows=count<=10 ? 2:3;
    const cols=Math.ceil(count/rows);
    const cards=items.slice(start,start+count).map((item,k)=>{
      const i=start+k,picked=i===selected;
      const preview=hero?'thumbs/'+item.portrait:arenaPreview(item);
      const marks=hero?ids.map((id,j)=>id===i && (!j || mode!=='survival') ?
        `<b class="mark m${j}" aria-hidden="true">${j+1}</b>`:'').join(''):'';
      const favorite=save.favorites[kind].includes(item.id);
      return `<button class="${hero?'face':''} ${picked?'picked':''} ${favorite?'favorite':''}" data-do="${kind}:${i}"
        aria-pressed="${picked}" data-preview="${preview}"><span>${item.name}</span>${marks}</button>`;
    }).join('');
    pages.push(`<div class="catalogPage" role="group" aria-label="${start+1}–${start+count} из ${items.length}"
      style="--cols:${cols};--rows:${rows}">${cards}</div>`);
    start+=count;
  }
  return `<div id="catalog" class="${hero?'faces':'maps'} catalog" role="group"
    aria-label="${hero?'Бойцы':'Арены'}">${pages.join('')}</div>`;
}
function catalogNav() {
  return `<nav class="catalogNav" aria-label="Страницы">
    ${roundBtn('page:-1','Предыдущая страница','back')}
    <button class="pageKey" data-do="openPages" aria-haspopup="dialog" title="Выбрать страницу">
      <span role="status" aria-live="polite" aria-atomic="true"></span>
    </button>
    ${roundBtn('page:1','Следующая страница','arrow')}
  </nav>`;
}
function openPages() {
  const strip=$('#catalog'),current=Number(strip.dataset.page);
  const items=view==='select'?heroes:arenas;
  const links=[...strip.children].map((page,i)=>{
    const first=Number(page.firstElementChild.dataset.do.split(':')[1]);
    const last=first+page.childElementCount-1;
    return `<button data-do="jumpPage:${i}" aria-current="${current===i?'page':'false'}">
      <strong>${i+1}</strong><span><b>${first+1}–${last+1}</b>
      <small>${items[first].name} … ${items[last].name}</small></span>
    </button>`;
  });
  panel('pagePicker','Выбор страницы',`<div class="pageLinks">${links.join('')}</div>`);
  $('.pageLinks [aria-current="page"]').focus();
}
function openCatalog() {
  const strip=$('#catalog'),pages=[...strip.children],nav=$('.catalogNav');
  const [prev,next]=nav.querySelectorAll('.round');
  const counter=nav.querySelector('span');
  nav.hidden=pages.length<2;
  function load(page) {
    if (!page || page.dataset.loaded) return;
    page.dataset.loaded='true';
    for (const button of page.children) {
      const img=new Image();
      img.alt='';
      img.src='assets/'+button.dataset.preview+'.webp';
      button.prepend(img);
    }
  }
  // Some touch browsers fling past scroll-snap-stop even after a drag
  // shorter than one page. Keep native tracking, but stop momentum at
  // the first neighbour. A new gesture always gets its own starting page.
  let origin=null;
  const resetSwipe=()=>{origin=null;};
  strip.addEventListener('touchstart',event=>{
    origin=event.touches.length===1 ? Number(strip.dataset.page):null;
  },{passive:true});
  for (const name of ['touchcancel','scrollend','wheel','keydown','focusin','pointerdown'])
    strip.addEventListener(name,resetSwipe,{passive:true});
  nav.addEventListener('click',resetSwipe);
  function update() {
    const width=strip.scrollWidth/pages.length;
    if (!width) return;
    if (origin!=null) {
      const low=pages[Math.max(0,origin-1)].offsetLeft;
      const high=pages[Math.min(pages.length-1,origin+1)].offsetLeft;
      if (strip.scrollLeft<low-1 || strip.scrollLeft>high+1) {
        strip.scrollLeft=clamp(strip.scrollLeft,low,high);
      }
    }
    const pos=clamp(strip.scrollLeft/width,0,pages.length-1);
    const current=Math.round(pos);
    // Small rounding errors occur at fractional CSS widths.
    load(pages[current]);
    if (Math.abs(pos-current)>.01) load(pages[current+Math.sign(pos-current)]);
    if (Number(strip.dataset.page)===current) return;
    strip.dataset.page=current;
    // Disabling the focused arrow would send Enter to the footer shortcut.
    const focusGrid=(current===0 && document.activeElement===prev) ||
      (current===pages.length-1 && document.activeElement===next);
    prev.disabled=current===0;
    next.disabled=current===pages.length-1;
    counter.textContent=(current+1)+' / '+pages.length;
    counter.parentElement.setAttribute('aria-label','Выбрать страницу. Страница '+(current+1)+' из '+pages.length);
    for (const [i,page] of pages.entries()) {
      for (const button of page.children) button.tabIndex=i===current?0:-1;
    }
    if (focusGrid) {
      const page=pages[current];
      (page.querySelector('.picked') || page.firstElementChild).focus({preventScroll:true});
    }
  }
  strip.addEventListener('scroll',update,{passive:true});
  strip.addEventListener('keydown',event=>{
    if (event.key!=='PageDown' && event.key!=='PageUp') return;
    event.preventDefault();
    const delta=event.key==='PageDown'?1:-1;
    const page=pages[Number(strip.dataset.page)+delta];
    if (page) {
      // WebKit can reveal only a single card when focus scrolls implicitly,
      // causing scroll snap to return to the page the player just left.
      strip.scrollLeft=page.offsetLeft;
      update();
      page.firstElementChild.focus({preventScroll:true});
    }
  });
  strip.scrollLeft=strip.querySelector('.picked').parentElement.offsetLeft;
  update();
}
function select() {
  const last=mode==='training' && lastTraining();
  const hero=heroes[ids[selecting]];
  const survival=mode==='survival';
  const player=mode==='versus'?'Игрок '+(selecting+1):selecting ? 'Соперник':'Ваш боец';
  change('select',`<header>${roundBtn('home','Назад','back')}<h2>${modes[mode]}</h2>${catalogTools('hero')}${toolset()}</header>
    <div class="choices"><div class="roster">
      ${survival ? `<div class="rules">Один раунд на соперника. После победы +18 здоровья. <strong>Рекорд · ${save.records[save.level]}</strong></div>`:
      `<div class="tabs">${ids.map((id,i)=>`<button class="${i===selecting?'active':''}" aria-pressed="${i===selecting}" data-do="player:${i}">${mode==='versus'?'Игрок '+(i+1):i?'Соперник':'Ваш боец'} <b>${heroes[id].name}</b></button>`).join('')}</div>`}
      ${catalog(heroes,'hero',ids[selecting])}
    </div>
    <div class="profile" style="--hero:${hero.color}">
      <img alt="" src="assets/thumbs/${hero.portrait}.webp">
      <div><small>${player} · ${hero.title}</small><h2>${hero.name}</h2>
      <h3>${icon('special')}${hero.special}</h3><p>${hero.skill}</p></div>
    </div></div>
    <footer class="${last?'trainingFooter':''}">${mode==='duel'||survival?difficulty():helpBtn}${catalogNav()}
      ${last?replayButton(last):''}${survival?btn('run','Начать серию',true):btn('arena','Выбор арены',true)}</footer>`, arenaPreview(arenas[arena]));
  openCatalog();
  // Reuse the grid image immediately. A quick change of selection or screen
  // cancels the pending upgrade before a full portrait is requested.
  const profile=$('.profile img');
  portraitTimer=setTimeout(()=>{profile.src='assets/'+hero.portrait+'.webp';},150);
}
// Direct starts (campaign, trials, survival) may never open the roster.
// Widths of the shipped previews are checked against the files by direct-fight.
// An unknown portrait uses its full image until the roster supplies its size.
const portraitSizes=new Map([
  ...['p0','p1','p2','p3','p4','p5','p6','p7','p8','p9','p10'].map(key=>[key,216]),
  ...['p11','p12','p13','p14','p15','p16'].map(key=>[key,184]),
  ...Array.from({length:41},(_,i)=>['p'+(17+i),208]) // p17–p57
]);
function fighterArtKeys() {
  // Allow for a rotation, the 16px canvas grid and the 500/504 portrait crop.
  // The 189-unit special banner needs more detail than either player's HUD.
  const short=Math.min(innerWidth,innerHeight);
  const landscape=Math.ceil(short*devicePixelRatio/9)*16;
  const required=Math.max(landscape,720*1.25)*189/1280*504/500;
  return ids.flatMap(id=>{
    const {sheet,portrait}=heroes[id];
    // Reuse an existing full portrait, e.g. a rival on a trial card, instead
    // of downloading its thumbnail as well. Rematches keep the same choice.
    const full=art[portrait] || document.querySelector('img[src="assets/'+portrait+'.webp"]');
    const small=!full && smallDisplay.matches && portraitSizes.get(portrait)>=required;
    return [sheet,small?'thumbs/'+portrait:portrait];
  });
}
function keepArt(keys) {
  for (const key in art) if (!keys.has(key)) {
    art[key].close?.();
    delete art[key];
  }
}
function prepareArt(key) {
  const image=loadArt(key);
  image.decode().then(()=>{
    if (view==='stages' && !dialog && !document.hidden && art[key]===image &&
        key===arenas[arena].art && ready(image)) image.margins?.();
  }).catch(()=>{
    // Drop only this failed speculative load so a later launch can retry.
    if (view==='stages' && art[key]===image && !ready(image)) delete art[key];
  });
}
function stages() {
  const picked=view==='stages';
  // Remember only the sizes of loaded thumbnails. No extra fetch or retained DOM.
  if (view==='select') for (const id of ids) {
    const thumb=$('.faces [data-do="hero:'+id+'"] img');
    if (thumb?.naturalWidth) portraitSizes.set(heroes[id].portrait,thumb.naturalWidth);
  }
  // The pair is already settled, even when the player is browsing arenas.
  // Skip very short visits, metered data saving and slow cellular networks.
  if (view!=='stages') fighterTimer=setTimeout(()=>{
    const network=navigator.connection;
    if (view!=='stages' || document.hidden || network?.saveData || /2g/.test(network?.effectiveType)) return;
    const pair=new Set(fighterArtKeys());
    keepArt(pair);
    pair.forEach(prepareArt);
  },200);
  const start=btn('battle','Начать бой',true,'duel');
  const controls=mode==='training'
    ? `<div class="practiceStart">${btn('arenaRecord','Записи',false,'record')}${start}</div>` : start;
  change('stages',`<header>${roundBtn('select','К бойцам','back')}<h2>Выбор арены</h2>${catalogTools('stage')}${toolset()}</header>
    ${catalog(arenas,'stage',arena)}
    <footer><div class="chosenArena"><small>${heroes[ids[0]].name} <em>VS</em> ${heroes[ids[1]].name}</small>
      <b>${arenas[arena].name}</b></div>${catalogNav()}${controls}</footer>`, arenaPreview(arenas[arena]));
  openCatalog();
  // Only a deliberate selection starts a full panorama. Scrolling, opening
  // the catalogue and several quick changes only need the small previews.
  if (picked) arenaTimer=setTimeout(()=>{
    const network=navigator.connection;
    if (view!=='stages' || dialog || document.hidden || network?.saveData ||
        /[23]g/.test(network?.effectiveType)) return;
    prepareArt(arenas[arena].art);
  },320);
}
function pad(i,preview=false) {
  const buttons=actions.map((action,k)=>`<button data-control="${action}" data-side="${i}" class="padkey ${action}" aria-label="${controlNames[k]}">${icon(action)}<small>${labels[i][k]}</small></button>`);
  if (!preview && mode==='versus') return `<div class="pad pad${i}">${buttons.join('')}</div>`;
  const [left,right,jump,block,light,heavy,dash,special]=buttons;
  return `<div class="pad pad${i} solo">
    <div data-cluster="move">
      <div class="joystick" role="group" aria-label="Движение">${left}${right}<i aria-hidden="true"></i></div>
      ${jump}${dash}
    </div>
    <div data-cluster="attack">${block}${light}${heavy}${special}</div>
  </div>`;
}
const portraitFight=matchMedia('(max-aspect-ratio: 9/10)');
function duelBanner() {
  const sides=ids.map(id=>`<div class="vitals">
    <div class="identity"><img alt="" src="${fightPortrait(heroes[id]).src}">
      <div><b>${heroes[id].name}</b><small>${heroes[id].special}</small></div>
    </div>
    <div class="meters">
      <span class="hp" role="meter" aria-label="Здоровье">${icon('health')}<b></b></span>
      <span class="energy" role="meter" aria-label="Энергия">${icon('special')}<b></b></span>
      <span class="speed" role="meter" aria-valuemax="3" aria-label="Рывок">${icon('arrow').repeat(3)}</span>
    </div>
    <div class="lifeTrack"><i></i></div><div class="powerTrack"><i></i></div>
  </div>`);
  return `<div class="duelBanner">${sides[0]}
    <div class="fightTime"><b></b><small></small></div>${sides[1]}</div>`;
}
// Cache only for the current screen. A trailing health bar can move on
// every frame without changing any text, icons or accessibility values.
let banner;
function bindBanner() {
  const clock=$('.fightTime b');
  const sides=Array.from(document.querySelectorAll('.vitals'),side=>{
    const hp=side.querySelector('.hp'),energy=side.querySelector('.energy'),dash=side.querySelector('.speed');
    return {side,hp,energy,dash,arrows:dash.querySelectorAll('svg'),
      hpText:hp.querySelector('b'),energyText:energy.querySelector('b'),
      life:side.querySelector('.lifeTrack'),power:side.querySelector('.powerTrack'),last:{}};
  });
  return {clock,score:clock.nextElementSibling,sides,goal:$('.trialGoal')};
}
function updateBanner() {
  banner??=bindBanner();
  const {clock,score,sides,goal}=banner;
  if (goal) {
    const earned=match.trial.earned(match);
    if (banner.earned!==earned) {
      goal.classList.toggle('earned',earned);
      banner.earned=earned;
    }
  }
  const time=match.practice?'∞':String(Math.ceil(match.time));
  if (clock.textContent!==time) {
    clock.textContent=time;
    clock.classList.toggle('urgent',match.time<=10);
  }
  const text=mode==='survival'?'Бой '+match.round:
    mode==='storm'?(trialIndex+1)+' / '+route.stages.length:match.practice?'':match.wins.join(' : ');
  if (score.textContent!==text) score.textContent=text;
  match.f.forEach((p,i)=>{
    const ui=sides[i],last=ui.last;
    const energy=Math.floor(p.energy),trail=Math.ceil(p.trailHp),dash=dashSegments(p);
    if (p.hp!==last.hp) {
      ui.hpText.textContent=p.hp;
      ui.hp.setAttribute('aria-valuenow',p.hp);
      ui.side.classList.toggle('critical',p.hp<=25);
      ui.life.style.setProperty('--hp',p.hp+'%');
      last.hp=p.hp;
    }
    if (trail!==last.trail) {
      ui.life.style.setProperty('--trail',trail+'%');
      last.trail=trail;
    }
    if (energy!==last.energy) {
      ui.energyText.textContent=energy;
      ui.energy.setAttribute('aria-valuenow',energy);
      ui.side.classList.toggle('charged',energy>=60);
      ui.power.style.setProperty('--energy',energy+'%');
      last.energy=energy;
    }
    if (dash!==last.dash) {
      ui.dash.setAttribute('aria-valuenow',dash);
      ui.arrows.forEach((el,n)=>el.classList.toggle('lit',n<dash));
      last.dash=dash;
    }
  });
}
// Use simulation time for the ring and restrictions, even in 30 FPS mode.
let combatPads=[];
// One tick to start the quick strike, then whole ticks until contact.
const quickContact=(1+Math.ceil(moves.light.wind*120))/120;
function queueCue(pad,queued,heading=0) {
  if (pad.heading!==heading) {
    pad.el.classList.toggle('dashLeft',heading<0);
    pad.heading=heading;
  }
  if (pad.queued===queued) return;
  if (pad.queued) pad.el.querySelector('.'+pad.queued).classList.remove('queued');
  if (queued) pad.el.querySelector('.'+queued).classList.add('queued');
  pad.queued=queued;
}
function updateConvoy(pad) {
  const t=match.trial,stats=match.stats[0];
  const n=stats[t.trigger]?stats.escorts:-1;
  if (pad.escorts===n) return;
  pad.escorts=n;
  const goal=$('.trialGoal'),done=n===t.required;
  if (!goal.classList.contains('convoy')) {
    goal.classList.add('convoy');
    const track=document.createElement('div');
    track.className='convoyTrack';
    track.setAttribute('aria-hidden','true');
    track.innerHTML='<svg viewBox="0 0 36 28" fill="currentColor"><path d="M1 20L34 18L27 25H8Z M16 1H18V19H16Z M14 5V17H4Z M20 3L31 16H20Z"/></svg>';
    for(let i=0;i<=t.required;i++) track.append(document.createElement('i'));
    goal.prepend(track);
  }
  const track=goal.querySelector('.convoyTrack');
  track.style.setProperty('--sail',((n+1)/(t.required+1)*100)+'%');
  for(let i=1;i<track.children.length;i++) track.children[i].classList.toggle('lit',i<=n+1);
  goal.classList.toggle('delivered',done);
  pad.el.classList.toggle('escort',n>=0 && !done);
  goal.querySelector('span').innerHTML=icon('star')+(done?'Конвой прошёл':
    n<0?t.call:'Быстрый удар · '+n+'/'+t.required);
  goal.querySelector('p').textContent=done?'Победи, чтобы получить звезду.':
    n<0?t.hint:'Зажми подсвеченную кнопку удара.';
}
function updatePadCues(pad,i) {
  if (!i && match.trial?.trigger) updateConvoy(pad);
  const p=match.f[i];
  const opening=i===0 && canPrimeSpecial() && !inputs[0].block && !cancelledOpening;
  if (pad.opening!==opening) {
    pad.special.classList.toggle('opening',opening);
    pad.opening=opening;
  }
  const next=attackFor(p) && strikeKeys.includes(p.buffer) ? p.buffer:'';
  if (p.nextJump) queueCue(pad,'jump');
  else if (p.nextDash) queueCue(pad,'dash',p.nextDash);
  else queueCue(pad,opening && taps[i].special ? 'special':next);
  const rooted=p.rootTime>0;
  // A short reel may finish while Siv is still recovering. Show the prompt
  // only when a single tap will register at the selected buffer length.
  const follow=p.hookTime>quickContact+1e-9 && (p.action==='idle' || p.action==='walk' ||
    (attackFor(p)===harpoonSpec && bufferOpen(harpoonSpec,attackTime(p,harpoonSpec))));
  if (follow!==pad.follow) {
    pad.el.classList.toggle('reeled',follow);
    pad.follow=follow;
  }
  const ability=p.hero.ability;
  if (ability==='rail' || ability==='grapple' || ability==='wyrm' || ability==='roar' || ability==='ram' ||
      ability==='javelin' || ability==='stomp' || ability==='scarab' || ability==='jaws' ||
      ability==='graffiti' || ability==='uppercut' || ability==='flock' || ability==='vaultFall' ||
      ability==='bunny' || ability==='spring' || ability==='pepper' || ability==='wok' ||
      ability==='prism' || ability==='shell' || ability==='pollen' || ability==='antler' || ability==='lens') {
    // These hints use the current positions. The enemy can still dodge or defend.
    const o=match.f[1-i],gap=Math.abs(o.x-p.x);
    let cue='';
    if (!match.outro && p.energy>=60 && !p.y && !p.stun &&
        (p.action==='idle' || p.action==='walk')) {
      if (ability==='lens' && gap<=lensSpec.range+lensSpec.radius && o.y<=lensSpec.height)
        cue=' · цель в пределах луча';
      if (ability==='antler' && gap<=antlerSpec.range && o.y<=antlerSpec.height)
        cue=' · можно перебросить';
      if (ability==='pollen' && !p.pollen && gap<=pollenSpec.reach+pollenSpec.radius && o.y<=pollenSpec.height)
        cue=' · на пути пыльцы';
      if (ability==='prism' && !p.prism && gap<=prismSpec.reach+prismSpec.radius && o.y<=prismSpec.height)
        cue=' · на пути призмы';
      if (ability==='shell' && !p.rootTime && gap<=shellSpec.advance+shellSpec.range && o.y<=shellSpec.height)
        cue=gap>=shellSpec.boostAt+shellSpec.range?' · с разгоном':' · в зоне удара';
      if (ability==='pepper' && !p.pepper &&
          Math.abs(pepperX(p.x,Math.sign(o.x-p.x)||p.dir)-o.x)<=pepperSpec.radius)
        cue=' · в зоне взрыва';
      if (ability==='wok' && !p.rootTime && gap<=wokSpec.advance+wokSpec.range && o.y<=wokSpec.height)
        cue=o.action==='block' ? ' · пробой блока':' · в зоне удара';
      if (ability==='bunny' && !p.bunny) {
        const first=bunnySpec.offset+bunnySpec.first+bunnySpec.radius;
        if (gap<=first+bunnySpec.second) cue=gap>first ? ' · второй прыжок':' · первый прыжок';
      }
      if (ability==='spring' && gap<=springSpec.reach+springSpec.radius && o.y<=springSpec.height)
        cue=gap>=springSpec.boostAt+springSpec.radius ? ' · на кончике':' · в зоне удара';
      if (ability==='flock' && !p.flock && gap<=flockSpec.reach+flockSpec.radius && o.y<=flockSpec.height)
        cue=p.hp<100 ? ' · лечение':' · в зоне роя';
      if (ability==='vaultFall' && !p.rock) {
        const aim=vaultForecast(vaultPath(p.x,Math.sign(o.x-p.x)||p.dir),o);
        if (aim) cue=aim.direct ? ' · прямой удар':' · осколки';
      }
      if (ability==='graffiti' && !p.paint && gap<=graffitiSpec.reach && o.y<=graffitiSpec.height)
        cue=' · в зоне краски';
      if (ability==='uppercut' && !p.rootTime && gap<=uppercutSpec.advance+uppercutSpec.range && o.y<=uppercutSpec.height)
        cue=rising(o) ? ' · на подъёме':' · в зоне удара';
      if (ability==='scarab' && !p.scarab && gap<=scarabSpec.reach+scarabSpec.radius) {
        const impact=gap-scarabSpec.radius;
        cue=impact>=scarabSpec.rise && impact<=scarabSpec.peak ? ' · на взлёте':' · в полёте';
      }
      if (ability==='jaws' && !p.rootTime && gap<=jawsSpec.advance+jawsSpec.range)
        cue=' · в зоне укуса';
      if (ability==='javelin' && gap<=javelinSpec.reach+javelinSpec.radius)
        cue=gap<=javelinSpec.reach+javelinSpec.core ? ' · центр метки':' · край метки';
      if (ability==='stomp' && gap<=stompWave.range && o.y<=stompWave.height)
        cue=gap<=stompSpec.range && o.y<=stompSpec.height ? ' · вблизи':' · в зоне волны';
      if (ability==='ram' && o.y<=ramSpec.height && gap<=ramSpec.advance+ramSpec.range)
        cue=gap>=ramSpec.range+ramSpec.boostAt ? ' · с разгоном':' · вблизи';
      if (ability==='rail' && o.y<=railSpec.height && gap>=railSpec.near && gap<=railSpec.far)
        cue=' · в прицеле';
      if (ability==='grapple' && o.y<=grappleSpec.height && gap<=grappleSpec.range)
        cue=' · в зоне захвата';
      if (ability==='roar' && o.y<=roarSpec.height && gap<=roarSpec.range)
        cue=' · в зоне рыка';
      if (ability==='wyrm' && !p.wyrm && o.y<=wyrmSpec.height) {
        const xs=wyrmCenters(p.x,p.dir);
        for (let j=0;j<xs.length;j++) if (Math.abs(o.x-xs[j])<=wyrmSpec.radius) {
          cue=' · столб '+(j+1);
          break;
        }
      }
    }
    if (ability==='lens') {
      const zone=p.lensReady ? lensZone(p,o):-1;
      if (zone!==pad.lensZone) {
        pad.lensZone=zone;
        pad.special.classList.toggle('lensWait',zone===0);
        pad.special.classList.toggle('lensNear',zone===1);
        pad.special.classList.toggle('lensCore',zone===2);
      }
      if (zone>=0) cue=zone===2 ? ' · в центре, стреляй сейчас':
        zone===1 ? ' · край луча, можно стрелять':' · цель вне луча';
    }
    if (p.pollenReady && p.pollen) {
      const distance=Math.abs(o.x-p.pollen.x);
      cue=o.y>pollenSpec.height || distance>pollenSpec.radius ? ' · дождись сближения':
        distance<=pollenSpec.core ? ' · в центре, взорви сейчас':' · можно взорвать';
    }
    if (ability==='prism') {
      if (p.prismReady) cue=' · нажми ещё раз';
      else if (p.prism?.boosted) cue=' · усилена';
    }
    if (ability==='pepper') {
      if (p.pepperReady) cue=' · нажми ещё раз';
      else if (p.pepper?.boosted) cue=' · усилен';
    }
    if (ability==='stomp') {
      if (p.tempoReady) cue=' · нажми ещё раз';
      else if (p.tempoQueued && !p.struck) cue=' · волна готова';
    }
    if (pad.lock!==cue) {
      if (ability==='bunny' || ability==='spring')
        pad.special.classList.toggle('direct',cue===' · второй прыжок' || cue===' · на кончике');
      if (ability==='pollen') {
        pad.special.classList.toggle('pollenNear',cue===' · можно взорвать');
        pad.special.classList.toggle('pollenWait',cue===' · дождись сближения');
        pad.special.classList.toggle('pollenCore',cue===' · в центре, взорви сейчас');
      }
      if (ability==='shell') pad.special.classList.toggle('direct',cue===' · с разгоном');
      if (ability==='wok') pad.special.classList.toggle('direct',cue===' · пробой блока');
      if (ability==='flock') pad.special.classList.toggle('healing',cue===' · лечение');
      if (ability==='vaultFall') pad.special.classList.toggle('direct',cue===' · прямой удар');
      if (ability==='scarab') pad.special.classList.toggle('sunrise',cue===' · на взлёте');
      pad.special.classList.toggle('inRange',!!cue && p.action!=='special');
      pad.special.setAttribute('aria-label',p.hero.special+cue);
      pad.lock=cue;
    }
  }
  if (p.hero.ability==='pearl') {
    // The second tap is optional. Before arming it queues the close burst.
    const pending=p.pearl || (p.action==='special' && !p.struck);
    const cue=!pending ? 0:p.pearlQueued ? 2:1;
    if (pad.pearl!==cue) {
      pad.special.classList.toggle('detonate',cue===1);
      pad.special.classList.toggle('primed',cue===2);
      pad.special.setAttribute('aria-label',cue===1?'Взорвать жемчужину':cue===2?'Подрыв принят':'Жемчужина');
      pad.pearl=cue;
    }
  }
  const confirmed=(p.tempoQueued && !p.struck) || p.pepper?.boosted || p.prism?.boosted;
  const beat=p.tempoReady || p.pepperReady || p.prismReady || p.pollenReady || p.lensReady ? 1:confirmed ? 2:0;
  if (beat!==pad.beat) {
    pad.special.classList.toggle('repeat',beat===1);
    pad.special.classList.toggle('confirmed',beat===2);
    pad.beat=beat;
  }
  const gold=drawReady(p);
  if (ability==='draw' && pad.gold!==gold) {
    pad.gold=gold;
    pad.special.setAttribute('aria-label',gold?'Отпусти для точного выстрела':'Дуэль');
    pad.special.classList.toggle('goldShot',gold);
  }
  const charge=p.draw && !p.draw.released ? (gold ? 12:
    p.time<drawSpec.open ? Math.floor(12*p.time/drawSpec.open):0):
    p.hammerCharged && !p.struck ? 12:
    p.hammerHold ? Math.min(11,Math.floor(12*p.time/hammerSpec.hold)):0;
  if (rooted!==pad.rooted) {
    pad.el.classList.toggle('bound',rooted);
    pad.special.classList.toggle('immobile',rootedSpecial(p));
    pad.rooted=rooted;
  }
  if (charge!==pad.charge) {
    pad.special.classList.toggle('ignited',charge===12);
    if (charge) pad.special.style.setProperty('--heat',charge*30+'deg');
    else pad.special.style.removeProperty('--heat');
    pad.charge=charge;
  }
}
function drawFight() {
  combatPads.forEach(updatePadCues);
  const portrait=portraitFight.matches;
  if (portrait) updateBanner();
  // Project the wave from its current position, including either direction.
  const [player,enemy]=match.f;
  game.classList.toggle('ridgeCue',mode!=='versus' && canParryRidge(player,enemy.ridge));
  drawMatch(match,save.shake,portrait);
}
portraitFight.addEventListener('change',()=>{
  if (view!=='fight') return;
  clearInput();
  // WebKit can fire resize while the media query still has its old value.
  fitBattleCanvas();
  drawFight();
});
function startRun() {
  run={wins:0,hp:100,energy:40,order:[],best:save.records[save.level]};
  nextOpponent();
}
function nextOpponent() {
  if (!run.order.length) {
    run.order=heroes.map((_,i)=>i).filter(id=>id!==ids[0]);
    for (let i=run.order.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [run.order[i],run.order[j]]=[run.order[j],run.order[i]];
    }
    if (run.wins>0 && run.order.at(-1)===ids[1]) run.order.reverse();
  }
  ids=[ids[0],run.order.pop()];
  arena=(arenaIndex('garden')+run.wins)%arenas.length;
  launch();
}
async function launch(replay=null) {
  const sprites=new Set([arenas[arena].art,...fighterArtKeys()]);
  change('loading',`<div class="loadingText">${emblem}<h2>${arenas[arena].name}</h2><p>Подготовка арены…</p></div>`);
  const token=loadToken;
  // Release old atlases before loading the next opponent in a long session.
  // A rematch reuses every image. The browser manages its own HTTP cache.
  keepArt(sprites);
  try {
    await Promise.all(Array.from(sprites,key=>loadArt(key).decode()));
  } catch {
    if (token===loadToken) {
      keepArt(new Set(Object.keys(art).filter(key=>ready(art[key]))));
      panel('error','Ошибка загрузки',btn(replay?.fromLink?'recordLink':replay?.fromArena?'recoverArena':replay?'trainingReplay':'battle','Повторить',true)+btn('home','Главное меню'),false);
    }
    return;
  }
  if (loadToken!==token) return;
  saveChapter(true);
  const trial=mode==='storm'?route.stages[trialIndex]:null;
  const right=mode==='training' && (replay ? replay.right:match?.trainingRight);
  match=new Match(mode,ids,arena,replay?.level??save.level,sound,mode==='survival'?run:null,trial);
  if (right) {
    match.trainingRight=true;
    match.placeTraining();
  }
  change('fight',`<div class="battleTools">${roundBtn('pause','Пауза','pause')}</div>${duelBanner()}
    ${mode==='training'?'<div class="lesson"></div>':''}
    ${mode==='storm'?`<div class="trialGoal"><span>${icon('star')}${match.trial.goal}</span><p>${match.trial.hint}</p></div>`:''}
    <div id="pads" class="${mode==='versus'?'double':''}">${pad(0)}${mode==='versus'?pad(1):''}</div>`,arenas[arena].art);
  combatPads=Array.from(screenEl.querySelectorAll('.pad'),el=>({
    el,special:el.querySelector('.special'),charge:0,rooted:false,beat:0,queued:''
  }));
  adjustResolution(0);
  if (replay?.drill==='sparring') {
    match.sparMode=replay.sparMode;
    match.sparRange=replay.sparRange;
    startSparring(true);
  } else {
    if (replay && replay.drill!=='lessons') {
      // The constructor already announced this round. Start the drill silently.
      match.tries=match.successes=0;
      if (replay.drill==='recording') {
        match.recordSlot=replay.recordSlot;
        match.recordLoop=replay.recordLoop;
      }
      if (replay.drill==='recording' && !replay.fresh) {
        match.startPlayback(recordingAt(save,match.recordSlot));
        rememberTraining();
      } else match.startDrill(replay.drill==='free'?null:replay.drill,true);
      showLesson();
    }
    drawFight();
    if (match.practice && !replay) rememberTraining();
  }
  // launch and startSparring already painted the initial state. The first
  // animation callback establishes the clock without advancing the fight.
  openingPainted=true;
  if (document.hidden) pause();
}
function results() {
  const win=match.winner===0;
  const story=mode==='story';
  const title=mode==='versus'?'Победа игрока '+(match.winner+1):win?'Победа':'Поражение';
  const wharfWin=story && win && chapterIndex===null;
  if (wharfWin) {
    save.wharfLog=true;
    persist();
  } else if (story && win) {
    if (chapterIndex===save.chapter) delete save.resume;
    save.chapter=Math.max(save.chapter,Math.min(chapterIndex+1,chapters.length-1));
    if (chapterIndex===chapters.length-1) save.choiceReady=true;
    persist();
  }
  const rows=[['hits','Попадания'],['best','Лучшая серия'],['parries','Парирования'],['specials','Спецприёмы']];
  const summary=`<div class="score">${heroes[ids[0]].name} <strong>${match.wins.join(' : ')}</strong> ${heroes[ids[1]].name}</div>
    <div class="stats">${rows.map(([key,name])=>`<div><b>${match.stats[0][key]}</b>${name}<b>${match.stats[1][key]}</b></div>`).join('')}</div>`;
  if (mode==='storm') {
    const t=match.trial,star=win && t.earned(match);
    const last=win && trialIndex===route.stages.length-1;
    const next=win&&!last ? btn('trial:'+(trialIndex+1),'Следующий уровень',true) : '';
    const message=star?'Звезда получена':win?'Задача на звезду':'Подсказка';
    panel('result',last?'Путь пройден':title,`${summary}
      <h3 class="bonus ${star?'earned':''}">${win?icon('star'):''}${message}</h3>
      <p>${star?t.report(match):win?t.goal:t.hint}</p>
      ${next}${btn('retry','Ещё раз',!win)}${btn('storm','К уровням',last)}`,false);
    return;
  }
  if (mode==='survival') {
    if (win) {
      run.wins++;
      run.hp=Math.min(100,match.f[0].hp+18);
      run.energy=match.f[0].energy;
      save.records[save.level]=Math.max(run.wins,save.records[save.level]);
      persist();
    }
    const record=run.wins>run.best ? 'Новый рекорд':'Побед подряд';
    panel('result',win?'Победа':'Серия окончена',`${summary}
      <h3>${record} · ${run.wins}</h3>
      ${win?`<p>Здоровье в следующем бою · ${run.hp}</p>`+btn('advance','Следующий бой',true):btn('run','Новая серия',true)}
      ${btn('home','Главное меню')}`,false);
    return;
  }
  const primary=wharfWin ? btn('journal','Журнал экипажа',true) :
    story && win ? btn('after',chapterIndex===chapters.length-1?'Финал':'Следующая глава',true) : btn('retry','Реванш',true);
  panel('result',title,`${summary}
    ${primary}
    ${story ? btn('campaign','К главам'):btn('select','Выбрать бойцов')}${btn('home','Главное меню')}`,false);
}
function dismiss() {
  if (dialog==='recorder' && recordSource==='exercises') return exercises();
  if (dialog==='pagePicker') {
    closeDialog();
    $('.pageKey')?.focus({preventScroll:true});
    return;
  }
  if (dialog==='finder') {
    closeDialog();
    $('header [data-do^="find:"],.routeKey')?.focus({preventScroll:true});
    return;
  }
  if (['attackBuffer','stickOptions','tapOptions'].includes(dialog)) return settings();
  if (dialog==='sparring') {
    if (sparDraft.from==='exercises') return exercises();
    if (sparDraft.from==='pause') return pause();
  }
  if (dialog==='layout') return finishLayout(false);
  if (['error','result'].includes(dialog)) return;
  if (['controls','settings','exercises'].includes(dialog) && previousDialog==='pause') pause();
  else closeDialog();
}
function back() {
  if (dialog) dismiss();
  else if (view==='fight') pause();
  else if (view==='stages') select();
  else if (view==='scene' || view==='journal') campaign();
  else if (view!=='home') home();
}
function refreshSound() {
  const button=$('[data-do="sound"]');
  if (button) button.outerHTML=roundBtn('sound',save.muted?'Включить звук':'Выключить звук',save.muted?'mute':'sound');
  syncMusic();
  persist();
}
function finalChoice() {
  ending=-2;
  scene();
}
function activate(command) {
  const [action,index]=command.split(':');
  const n=Number(index);
  switch (action) {
    case 'home': home(); break;
    case 'expand':
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(()=>{});
      break;
    case 'offline': offlineGame.handle(index); break;
    case 'sound': save.muted=!save.muted; refreshSound(); break;
    case 'controls': controls(); break;
    case 'settings': settings(); break;
    case 'attackBuffer': bufferSettings(); break;
    case 'stickOptions': stickOptions(); break;
    case 'tapOptions': tapOptions(); break;
    case 'buffer':
      if (bufferChoices.has(n)) {
        save.attackBuffer=n;
        persist();
        settings();
      }
      break;
    case 'layout': editLayout(); break;
    case 'layoutMode': layoutMode(index==='keys'); break;
    case 'saveLayout': finishLayout(true); break;
    case 'resetLayout': {
      const reorder=!!$('.layout.reorder');
      layoutMode(reorder);
      const key=layoutKey();
      if (reorder) padDraft[key].order=padSlots.slice();
      else padDraft[key]=layoutProfile({order:padDraft[key].order});
      layoutHint(reorder?'Порядок кнопок сброшен.':'Положение и видимость групп сброшены.');
      displayLayout();
      break;
    }
    case 'close': dismiss(); break;
    case 'pause': pause(); break;
    case 'story':
    case 'campaign': campaign(); break;
    case 'chapter': startChapter(n); break;
    case 'sideStory': if (wharfUnlocked()) startChapter(null); break;
    case 'journal': journal(); break;
    case 'continue':
      if (save.choiceReady || save.finals.length) finalChoice();
      else startChapter(save.chapter,true);
      break;
    case 'next': nextScene(); break;
    case 'previous': if (sceneLine>0 && ending!==-2) {sceneLine--;scene();} break;
    case 'after':
      if (chapterIndex===chapters.length-1) finalChoice();
      else startChapter(chapterIndex+1);
      break;
    case 'final':
      ending=n;
      sceneLine=0;
      if (!save.finals.includes(n)) save.finals.push(n);
      persist();
      scene();
      break;
    case 'level':
      save.level=(save.level+1)%3;
      persist();
      $('.level').outerHTML=difficulty();
      if (mode==='survival') $('.rules strong').textContent='Рекорд · '+save.records[save.level];
      break;
    case 'exercises': exercises(); break;
    case 'recoverArena': stages(); recordingMenu(); break;
    case 'arenaRecord': if (view==='stages' && mode==='training') recordingMenu(); break;
    case 'recordLink': home(); recordingMenu(); break;
    case 'recording': recordingMenu(); break;
    case 'recordMode': chooseRecordMode(index==='cycle'); break;
    case 'recordSlot': selectRecordSlot(n); break;
    case 'newRecord': beginRecording(false); break;
    case 'playRecord': beginRecording(true); break;
    case 'sparring':
    case 'sparSettings': sparringMenu(); break;
    case 'sparMode':
    case 'sparRange': sparChoice(action,index); break;
    case 'trainingSide': changeTrainingSide(); break;
    case 'sparStart': startSparring(); rememberTraining(); break;
    case 'sparReset': startSparring(true); break;
    case 'sparEnergy':
      match.f[0].energy=100;
      drawFight();
      break;
    case 'resumeLesson':
      match.startDrill(null);
      match.lesson=match.resumeLesson;
      delete match.resumeLesson;
      rememberTraining();
      closeDialog();
      break;
    case 'parry':
    case 'series':
    case 'free':
      if (dialog==='challenge') match.resumeLesson=match.lesson;
      else if (action!=='parry') delete match.resumeLesson;
      clearInput();
      match.startDrill(action==='free' ? null : action);
      rememberTraining();
      closeDialog();
      break;
    case 'storm': stormMenu(); break;
    case 'findRoute': openRoutePicker(); break;
    case 'pickRoute':
      if (dialog==='finder' && view==='storm') {
        activate('route:'+index);
        $('.routeTabs [aria-pressed=true]').focus({preventScroll:true});
      }
      break;
    case 'route':
      route=trialRoutes.find(r=>r.id===index)||route;
      save.trialRoute=route.id;
      persist();
      stormMenu();
      break;
    case 'trial': playTrial(n); break;
    case 'run': startRun(); break;
    case 'advance': nextOpponent(); break;
    case 'duel':
    case 'versus':
    case 'survival':
    case 'training':
      mode=action;
      ids=[heroIndex('reina'),heroIndex(mode==='training' ? 'ion':'nox')];
      selecting=0;
      arena=0;
      select();
      break;
    case 'trainingReplay': {
      const last=mode==='training' && lastTraining();
      if (!last) break;
      ids=[last.player,last.enemy];
      arena=last.stage;
      launch(last);
      break;
    }
    case 'player': selecting=n; select(); break;
    case 'openPages': openPages(); break;
    case 'jumpPage': {
      const strip=$('#catalog'),page=strip.children[n];
      if (dialog==='pagePicker' && page) {
        closeDialog();
        strip.scrollLeft=page.offsetLeft;
        (page.querySelector('.picked') || page.firstElementChild).focus({preventScroll:true});
      }
      break;
    }
    case 'page': {
      const strip=$('#catalog');
      const page=strip.children[Number(strip.dataset.page)+n];
      if (page) strip.scrollLeft=page.offsetLeft;
      break;
    }
    case 'favorite': toggleFavorite(index); break;
    case 'find': openFinder(index); break;
    case 'sortRecent': {
      if (dialog!=='finder') break;
      const button=$('.recentSort');
      button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
      $('.finder input').dispatchEvent(new Event('input'));
      break;
    }
    case 'pick':
      if (dialog==='finder' && (view==='select'?heroes:arenas)[n]) {
        activate((view==='select'?'hero:':'stage:')+n);
        $('#catalog .picked').focus({preventScroll:true});
      }
      break;
    case 'shuffle':
      if (index==='hero') {
        ids[selecting]=randomOther(heroes,ids[selecting]);
        select();
      } else {
        arena=randomOther(arenas,arena);
        stages();
      }
      break;
    case 'hero':
      ids[selecting]=n;
      select();
      break;
    case 'select': select(); break;
    case 'arena': stages(); break;
    case 'stage': arena=n; stages(); break;
    case 'retry':
      // The pause menu restarts this drill. “Все уроки” deliberately opens lesson one.
      if (dialog==='pause' && match?.drill==='recording') {
        beginRecording(!['wait','capture'].includes(match.recordPhase),match.recordSlot,match.recordLoop);
      } else if (dialog==='pause' && match?.practice) activate('trainingReplay');
      else launch();
      break;
    case 'battle': launch(); break;
  }
}
game.addEventListener('click',event=>{
  const button=event.target.closest('[data-do]');
  if (button && !button.disabled) {
    enableSound();
    sound('click');
    const previous=view;
    activate(button.dataset.do);
    if (!event.detail && previous===view && !button.isConnected) {
      (dialog ? overlay:screenEl).querySelector('[data-do="'+button.dataset.do+'"]')?.focus();
    }
  } else if (event.target===overlay) dismiss();
});
game.addEventListener('pointerover',event=>{
  if (event.pointerType==='mouse' && event.target.closest('.bar') && !event.relatedTarget?.closest('.bar')) sound('tick');
});
game.addEventListener('input',event=>{
  const el=event.target,key=el.dataset.option;
  if (!key) return;
  save[key]=el.type==='range'?Number(el.value):key==='muted'?!el.checked:el.checked;
  if (el.type==='range') el.nextElementSibling.value=el.value+(key==='padSize'?'%':'');
  if (['padSize','padMirror','padStick','padFloating','padGestures'].includes(key)) {
    applyPadOptions();
    if (key==='padStick') $('.padTools').innerHTML=padTools();
    persist();
  } else if (key==='lightGraphics') {
    persist();
    // Repaint the paused arena at the new resolution without stepping the match.
    if (view==='fight') {
      adjustResolution(0);
      drawFight();
    }
  } else if (key==='padRepeat') {
    $('.stickDemo .joystick').onresize();
    persist();
  } else if (['eco','shake','vibration','padSlide','padEdge','dashBuffer','jumpBuffer','doubleTap'].includes(key)) persist();
  else refreshSound();
});
// A tap during the visible “БОЙ!” cue starts the trial on the first active tick.
// Reuse the one-shot latch so blur, pause and pointercancel all revoke it.
function canPrimeSpecial() {
  return mode==='storm' && save.attackBuffer>0 && match.intro>0 &&
    match.intro<=fightCueTime && match.f[0].energy>=60;
}
function cancelPrime() {
  delete taps[0].special;
  // A held finger is independent of the tap queue. Ignore that press until
  // its last owner releases it, even when the shield is released first.
  cancelledOpening=!!inputs[0].special;
}
function keyState(side,action,down,pointerId) {
  if (arrowTap && !side && down && (['dash','jump','block'].includes(action) ||
      (pointerId==null && (action==='left' || action==='right')))) clearArrowTap();
  if (!down && (heldKeys.has(mappings[side][actions.indexOf(action)]) ||
      Array.from(fingers.values()).some(pair=>pair[0]===side && pair.includes(action)))) return;
  // A release and the next press can fall between two simulation ticks.
  // Only release the latch after the last finger or key has let go.
  if (!down && action==='special') {
    match.f[side].drawLatched=false;
    match.f[side].tempoDown=false;
    match.f[side].pearlDown=false;
    match.f[side].pepperDown=match.f[side].prismDown=match.f[side].pollenDown=match.f[side].lensDown=false;
    if (!side) cancelledOpening=false;
  }
  if (down && inputs[side][action] && (strikeKeys.includes(action) ||
      (!side && action==='jump' && jumpBufferOn()))) return;
  inputs[side][action]=down;
  if (down && match.intro<=0 && match.outro<=0) {
    if (!side && match.f[0].nextJump && action!=='left' && action!=='right') match.f[0].nextJump=null;
    if (!side && action==='jump' && jumpBufferOn()) requestJump(pointerId);
    else if (!side && action==='dash' && dashBufferOn()) requestDash(0,pointerId);
    else {
      if (!side && match.f[0].nextDash && action!=='left' && action!=='right') match.f[0].nextDash=0;
      taps[side][action]=true;
    }
  } else if (down && !side && mode==='storm' && match.intro>0 && save.attackBuffer>0) {
    if (action==='special') {
      if (inputs[0].block || inputs[0].jump || inputs[0].dash) cancelPrime();
      else if (canPrimeSpecial()) taps[0].special=true;
    } else if (action!=='left' && action!=='right') cancelPrime();
  }
  const button=$('[data-side="'+side+'"][data-control="'+action+'"]');
  if (button) {
    button.classList.toggle('held',down);
    if (!down) button.classList.remove('edgeHit');
  }
}
function navigateMenu(code) {
  const root=dialog ? overlay:screenEl;
  const controls=[...root.querySelectorAll('button:enabled,input')];
  const active=document.activeElement;
  if (!controls.includes(active)) {
    const first=root.querySelector('.bar.gold')||root.querySelector('.active,.current,.picked')||controls[0];
    first?.focus();
    return;
  }
  const horizontal=code==='ArrowLeft'||code==='ArrowRight';
  const sign=code==='ArrowDown'||code==='ArrowRight'?1:-1;
  const center=el=>{
    const r=el.getBoundingClientRect();
    return horizontal?[r.x+r.width/2,r.y+r.height/2]:[r.y+r.height/2,r.x+r.width/2];
  };
  const [from,axis]=center(active);
  let closest=null,best=Infinity;
  for (const control of controls) {
    const [to,offset]=center(control);
    const distance=(to-from)*sign;
    if (distance<1) continue;
    const score=distance+Math.abs(offset-axis)*2;
    if (score<best) {
      best=score;
      closest=control;
    }
  }
  closest?.focus();
}
function keyboard(event) {
  const down=event.type==='keydown';
  if (down && event.repeat) return;
  if (down) enableSound();
  if (dialog==='finder' && event.isComposing) return;
  if (event.code==='Escape' && down) {
    if (dialog==='finder') event.preventDefault();
    back();
    return;
  }
  if (dialog==='finder' && event.target.type==='search') {
    if (!down) return;
    if (event.key==='Enter') {
      event.preventDefault();
      $('.finderResults button')?.click();
    } else if (event.key==='ArrowDown' || event.key==='ArrowUp') {
      event.preventDefault();
      $(event.key==='ArrowDown'?'.finderResults button':'.finderResults button:last-child')?.focus();
    }
    return;
  }
  if (view==='scene' && !dialog && down && ending!==-2 && !event.target.closest?.('button')) {
    if (['Space','Enter','ArrowRight','ArrowLeft'].includes(event.code)) {
      event.preventDefault();
      activate(event.code==='ArrowLeft'?'previous':'next');
    }
    return;
  }
  if (view!=='fight' || dialog) {
    if (!down || event.target.type==='range') return;
    if (event.code.startsWith('Arrow')) {
      event.preventDefault();
      navigateMenu(event.code);
    } else if (event.code==='Enter' && event.target===document.body) {
      event.preventDefault();
      (dialog ? overlay:screenEl).querySelector('.bar.gold')?.click();
    }
    return;
  }
  mappings.forEach((map,side)=>{
    const k=map.indexOf(event.code);
    if (k<0 || (side && mode!=='versus')) return;
    event.preventDefault();
    if (down) heldKeys.add(event.code);
    else heldKeys.delete(event.code);
    keyState(side,actions[k],down);
  });
}
window.addEventListener('keydown',keyboard);
window.addEventListener('keyup',keyboard);
// A single captured pointer owns the stick. Other fingers can still attack or pause.
function clearTrack(track,state) {
  clearTimeout(state?.swipe?.timer);
  delete track.dataset.repeat;
  track.classList.remove('engaged');
  for (const prop of ['--offset','--origin-x','--origin-y']) track.style.removeProperty(prop);
}
function resetStick() {
  if (!stick) return;
  clearTrack(stick.track,stick);
  stick=null;
}
function startTrack(track,event) {
  const {left,width,height,top}=track.getBoundingClientRect();
  const floating=save.padFloating===true;
  const center=floating ? event.clientX:left+width/2;
  const swipeY=floating ? event.clientY-height*.28:Math.min(top+height*.34,event.clientY-height*.16);
  const state={track,id:event.pointerId,center,limit:floating?width:(width-height)/2,
    dead:stickDead(width),swipeY,width,height,floating};
  if (floating) {
    track.style.setProperty('--origin-x',event.clientX-left-track.clientLeft+'px');
    track.style.setProperty('--origin-y',event.clientY-top-track.clientTop+'px');
  }
  if (save.padGestures===true && event.pointerType==='touch') {
    state.swipe={x:event.clientX,y:event.clientY,samples:[],
      lift:clamp(height*.48,22,36),edge:floating?clamp(height*.85,36,64):width/2+3,
      travel:Math.min(width*.2,24)};
    if (save.padRepeat===true) {
      state.swipe.centerY=floating?event.clientY:top+height/2;
      track.dataset.repeat='ready';
    }
  }
  track.setPointerCapture(event.pointerId);
  track.classList.add('engaged');
  return state;
}
// Detect the flick at the edge, including after a long walk. A stationary
// finger emits no move events, so keep the last position as the next origin.
function dashFlick(swipe,x,y,time) {
  const points=swipe.samples;
  while (points.length>1 && time-points[0].time>220) points.shift();
  const last=points.at(-1);
  if (last && time-last.time>220) last.time=time;
  // A short first step across the edge may be followed by the rest of
  // the same flick. Measure from recent points inside the stick only.
  const flick=Math.abs(x)>=swipe.edge && points.some(point=>{
    if (Math.abs(point.x)>=swipe.edge) return false;
    const dx=x-point.x,distance=Math.abs(dx);
    return dx*x>0 && Math.abs(y-point.y)<distance*.5 &&
      distance>=Math.max(swipe.travel,(time-point.time)*.33);
  });
  points.push({x,y,time});
  return flick;
}
// A quick pass across the middle is still a direction change. Re-arm only
// after resting at the anchor, even when a stationary finger sends no events.
function repeatGesture(state,x,event) {
  const {swipe,track,status}=state;
  const held=state===stick?fingers.get(state.id)?.[1]:state.direction;
  if (stickDirection(state.dead,held,x) || Math.abs(event.clientY-swipe.centerY)>state.height*.22) {
    if (swipe.timer) {
      clearTimeout(swipe.timer);
      swipe.timer=null;
      track.dataset.repeat='spent';
      if (status) status.textContent='Верни палец в центр';
    }
    return false;
  }
  swipe.x=event.clientX;
  swipe.y=event.clientY;
  if (!swipe.timer) {
    track.dataset.repeat='waiting';
    if (status) status.textContent='Задержи палец';
    swipe.timer=setTimeout(()=>{
      swipe.timer=null;
      swipe.action=null;
      // The anchor is stationary. Discard the prior flick's speed and path.
      swipe.samples=[{x:swipe.x-state.center,y:swipe.y,time:-Infinity}];
      track.dataset.repeat='ready';
      if (status) status.textContent='Жест готов';
    },100);
  }
  return true;
}
// Both the sample and the real stick lock steering above the slide
// threshold. The first sample that triggers a gesture also carries its aim.
function stickIntent(state,event) {
  const x=event.clientX-state.center,swipe=state.swipe;
  if (swipe?.action && swipe.centerY!=null && repeatGesture(state,x,event)) return {x:0};
  if (swipe && !swipe.action) {
    const dx=event.clientX-swipe.x,up=swipe.y-event.clientY;
    const jump=up>=swipe.lift && up>=Math.abs(dx)*.55;
    if (jump || dashFlick(swipe,x,event.clientY,event.timeStamp)) {
      swipe.action=jump?'jump':'dash';
      if (swipe.centerY!=null) {
        // A jump starting low can finish in the center in one motion.
        // Deliver that jump while starting the next gesture's dwell.
        if (jump && repeatGesture(state,x,event)) return {x:0,action:swipe.action};
        state.track.dataset.repeat='spent';
        if (state.status) state.status.textContent=jump?'Прыжок · верни палец':'Рывок · верни палец';
      }
      return {x,action:swipe.action};
    }
  }
  return event.clientY<state.swipeY ? null:{x};
}
function moveStick(event) {
  const keys=fingers.get(stick.id);
  const intent=stickIntent(stick,event);
  if (stick.swipe) {
    if (!intent) return;
    const {x,action}=intent;
    if (action) {
      const jump=action==='jump';
      // A diagonal can cross the full threshold in one touch sample.
      // Submit the direction first, then queue one tap for the next step.
      steerStick(keys,x);
      if (canPrimeSpecial()) cancelPrime();
      if (match.intro<=0 && match.outro<=0) {
        // A long hit stop can outlast the dwell. Do not stack two gestures
        // on the same simulation step or lose the first on pointercancel.
        if (stick.swipe.pending?.queue===taps[0]) return;
        if (jump && jumpBufferOn()) return requestJump(event.pointerId);
        if (!jump && match.f[0].nextJump) match.f[0].nextJump=null;
        if (!jump && dashBufferOn()) return requestDash(Math.sign(x),event.pointerId);
        if (stick.swipe.centerY!=null) stick.swipe.pending={queue:taps[0],action};
        if (jump && match.f[0].nextDash) match.f[0].nextDash=0;
        taps[0][action]=true;
        // A finger can lift or recenter before the buffered action executes.
        if (!jump) taps[0].dashDirection=Math.sign(x);
        else if (keys[1]) taps[0][keys[1]]=true;
      }
      return;
    }
    steerStick(keys,x);
    return;
  }
  // Lock the horizontal direction early on an upward swipe, even on a diagonal.
  if (!intent) {
    const button=document.elementFromPoint(event.clientX,event.clientY)?.closest('.solo .jump,.solo .dash');
    if (button && !keys.includes('jump') && !keys.includes('dash')) {
      keys.push(button.dataset.control);
      keyState(0,button.dataset.control,true,event.pointerId);
    }
    return;
  }
  if (keys.includes('jump') || keys.includes('dash')) releaseControl([0,keys.pop()],true);
  steerStick(keys,intent.x);
}
function stickDirection(dead,held,x) {
  // A smaller release threshold prevents chatter near the edge of the dead zone.
  const side=x<0?'left':'right';
  return Math.abs(x)<(held===side ? dead*.6 : dead) ? null : side;
}
function steerTrack({track,limit,dead},held,x) {
  const direction=stickDirection(dead,held,x);
  track.style.setProperty('--offset',direction ? clamp(x,-limit,limit)+'px' : '0px');
  return direction;
}
function steerStick(keys,x) {
  const direction=steerTrack(stick,keys[1],x);
  if (direction===(keys[1]||null)) return;
  stick.firstStep=!!direction && save.eco===true && match.f[0].action==='idle';
  if (keys[1]) releaseControl([0,keys.pop()],true);
  if (direction) {
    keys.push(direction);
    keyState(0,direction,true);
  }
}
// Commit on the second release. Both presses must be deliberate short taps,
// so holding an arrow to walk or sliding to another control never dashes.
function withinTapInterval(gap) {
  return gap>=0 && gap<=save.tapInterval;
}
function clearTapCue(tap) {
  if (!tap) return;
  clearTimeout(tap.timer);
  tap.button.classList.remove('tapReady');
}
function showTapCue(tap,stamp,onExpire) {
  tap.id=null;
  tap.end=stamp;
  // Even after a busy frame the cue ends at the original input deadline.
  // Never let a UI timer reject a queued pointer event with a valid timestamp.
  const ms=save.tapInterval,age=clamp(performance.now()-stamp,0,ms);
  tap.button.style.setProperty('--tap-time',ms+'ms');
  tap.button.style.setProperty('--tap-age',-age+'ms');
  tap.button.classList.add('tapReady');
  tap.timer=setTimeout(()=>{
    tap.button.classList.remove('tapReady');
    onExpire?.();
  },onExpire ? ms-age:ms);
}
function clearArrowTap() {
  clearTapCue(arrowTap);
  arrowTap=null;
}
function arrowAvailable(p) {
  const input=inputs[0];
  return !match.done && match.intro<=0 && match.outro<=0 && p.hp>0 && !p.rootTime && !p.stun &&
    !input.block && !input.jump && !input.dash && !taps[0].block && !taps[0].jump && !taps[0].dash;
}
function startArrowTap(event,button) {
  const last=arrowTap;
  clearArrowTap();
  const p=match.f[0];
  if (event.pointerType!=='touch' || inputs[0].left || inputs[0].right || !arrowAvailable(p) ||
      !button.contains(document.elementFromPoint(event.clientX,event.clientY))) return;
  const repeat=last?.end!=null && last.button===button && last.fighter===p &&
    withinTapInterval(event.timeStamp-last.end);
  arrowTap={button,fighter:p,repeat,id:event.pointerId,start:event.timeStamp,x:event.clientX,y:event.clientY};
}
function arrowMoved(event,tap=arrowTap) {
  return Math.hypot(tap.x-event.clientX,tap.y-event.clientY)>12;
}
function endArrowTap(event) {
  const tap=arrowTap;
  if (event.type!=='pointerup' || event.timeStamp<tap.start || event.timeStamp-tap.start>maxArrowPress || arrowMoved(event) ||
      tap.fighter!==match.f[0] || !arrowAvailable(tap.fighter) ||
      !tap.button.contains(document.elementFromPoint(event.clientX,event.clientY))) return clearArrowTap();
  if (!tap.repeat) {
    showTapCue(tap,event.timeStamp);
    return;
  }
  clearArrowTap();
  const heading=tap.button.dataset.control==='left'?-1:1;
  if (match.f[0].nextJump) match.f[0].nextJump=null;
  if (dashBufferOn()) requestDash(heading,null);
  else {
    taps[0].dash=true;
    taps[0].dashDirection=heading;
  }
}
game.addEventListener('pointerdown',event=>{
  // Browsers do not emit a click for the second finger while the first holds a pad.
  if (event.pointerType==='touch' && !event.isPrimary && !dialog && event.target.closest('[data-do="pause"]')) {
    event.preventDefault();
    pause();
    return;
  }
  if (dialog) return;
  const track=event.target.closest('[data-stick] .joystick');
  if (track?.clientWidth) {
    event.preventDefault();
    if (stick) return;
    enableSound();
    stick=startTrack(track,event);
    fingers.set(event.pointerId,[0]);
    moveStick(event);
    return;
  }
  const direct=event.target.closest('[data-control]');
  const button=save.padEdge===true && event.pointerType==='touch' && view==='fight' && mode!=='versus'
    ? edgeButton(event,direct):direct;
  if (!button) return;
  event.preventDefault();
  enableSound();
  button.setPointerCapture(event.pointerId);
  const pair=[Number(button.dataset.side),button.dataset.control];
  if (save.doubleTap===true && save.padStick!==true && mode!=='versus' &&
      (pair[1]==='left' || pair[1]==='right')) startArrowTap(event,button);
  fingers.set(event.pointerId,pair);
  keyState(...pair,true,event.pointerId);
});
// Touch browsers may already retarget a near miss to a button, even the
// farther one in a narrow gap. Inspect the physical point on initial contact
// only. Captured movement still uses the original, stricter slide threshold.
function edgeButton(event,direct) {
  if ((direct && !canSlide(direct.dataset.control)) || event.target.closest('[data-do],.lesson')) return direct;
  const {clientX:x,clientY:y}=event;
  const hit=document.elementFromPoint(x,y);
  const exact=hit?.closest('#pads [data-control]');
  if (exact) return exact;
  if (!hit || hit.closest('button,input,a,.lesson,.battleTools,.joystick')) return null;
  const group=combatPads[0].el.querySelector('[data-cluster=attack]');
  const bounds=group.getBoundingClientRect(),extra=10;
  if (!bounds.width || x<bounds.left-extra || x>bounds.right+extra ||
      y<bounds.top-extra || y>bounds.bottom+extra ||
      Math.abs(x-innerWidth/2)<3 || (x<innerWidth/2)!==(bounds.left<innerWidth/2)) return null;
  const style=getComputedStyle(group);
  const inset=side=>parseFloat(style.getPropertyValue('--safe-'+side))||0;
  if (x<inset('left') || x>innerWidth-inset('right') || y>innerHeight-inset('bottom')) return null;

  let nearest=null,best=Infinity,second=Infinity;
  for (const key of group.children) {
    if (!canSlide(key.dataset.control)) continue;
    const r=key.getBoundingClientRect();
    const distance=Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2)-Math.min(r.width,r.height)/2;
    if (distance<best) {
      second=best;
      best=distance;
      nearest=key;
    } else second=Math.min(second,distance);
  }
  // A one-pixel drift at a midpoint must not choose between guard and attack.
  if (best>extra || second-best<=2) return null;
  nearest.classList.add('edgeHit');
  return nearest;
}
function canSlide(action) {
  return action==='block' || strikeKeys.includes(action);
}
function slideAttack(event,pair) {
  const {clientX:x,clientY:y}=event;
  const target=document.elementFromPoint(x,y)?.closest('#pads [data-control]');
  if (!target || Number(target.dataset.side)!==pair[0]) return;
  const action=target.dataset.control;
  if (action===pair[1] || !canSlide(action)) return;

  // Stay on the old control across gaps and along the rim. Use the actual
  // on-screen circle after resizing, mirroring or moving a thumb group.
  const r=target.getBoundingClientRect();
  const dx=x-r.left-r.width/2,dy=y-r.top-r.height/2;
  if (Math.hypot(dx,dy)>Math.min(r.width,r.height)*.34) return;

  switchFinger(event.pointerId,pair,action);
}
function switchFinger(id,pair,action) {
  // Keep capture on the original element. Move just this finger's ownership
  // before releasing, so another finger or the keyboard can keep holding.
  fingers.set(id,[pair[0],action]);
  releaseControl(pair,true);
  keyState(pair[0],action,true);
}
game.addEventListener('pointermove',event=>{
  if (stick?.id===event.pointerId) return moveStick(event);
  const pair=fingers.get(event.pointerId);
  if (!pair) return;
  if (save.padSlide===true && event.pointerType==='touch' && canSlide(pair[1])) {
    return slideAttack(event,pair);
  }
  if (!['left','right'].includes(pair[1])) return;
  if (arrowTap?.id===event.pointerId && arrowMoved(event)) clearArrowTap();
  const el=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-control]');
  if (!el || Number(el.dataset.side)!==pair[0]) return;
  const action=el.dataset.control;
  // A thumb sliding off an arrow can jump or dash without losing direction.
  if (event.pointerType==='touch' && mode!=='versus' && (action==='jump' || action==='dash')) {
    if (!pair[2]) {
      pair.push(action);
      keyState(pair[0],action,true,event.pointerId);
    }
    return;
  }
  if (action!=='left' && action!=='right') return;
  if (pair[2]) releaseControl([pair[0],pair.pop()],true);
  if (action===pair[1]) return;
  switchFinger(event.pointerId,pair,action);
});
function releaseControl([side,...keys],discardTap) {
  // keyState keeps an action held if another finger or a keyboard key owns it.
  for (const action of keys) {
    keyState(side,action,false);
    if (discardTap && !inputs[side][action]) {
      delete taps[side][action];
      const p=match.f[side];
      if (p.buffer===action && strikeKeys.includes(action)) p.buffer='';
    }
  }
}
function release(event) {
  const pair=fingers.get(event.pointerId);
  fingers.delete(event.pointerId);
  if (arrowTap?.id===event.pointerId) endArrowTap(event);
  // Sliding back to movement releases a virtual key, not the queued command.
  // Keep the original owner until that pointer ends or cancels.
  if (pair && match.f[0].nextJump?.pointer===event.pointerId) {
    if (event.type==='pointerup') match.f[0].nextJump.pointer=null;
    else match.f[0].nextJump=null;
  }
  if (pair && match.f[0].dashPointer===event.pointerId) {
    if (event.type!=='pointerup') match.f[0].nextDash=0;
    match.f[0].dashPointer=null;
  }
  if (stick?.id===event.pointerId) {
    const swipe=stick.swipe;
    const action=swipe?.centerY==null?swipe?.action:
      swipe.pending?.queue===taps[0]?swipe.pending.action:null;
    if (event.type!=='pointerup' && action) {
      if (action==='dash') delete taps[0].dashDirection;
      if (!inputs[0][action]) delete taps[0][action];
    }
    resetStick();
  }
  if (pair) releaseControl(pair,event.type!=='pointerup');
}
game.addEventListener('lostpointercapture',release);
game.addEventListener('pointerup',release);
game.addEventListener('pointercancel',release);
game.addEventListener('contextmenu',e=>e.preventDefault());
function blurGame() {
  clearInput();
  if (view==='fight' && !dialog) pause();
}
window.addEventListener('blur',blurGame);
window.addEventListener('pagehide',()=>{
  pageAway=true;
  document.documentElement.inert=true;
  blurGame();
  cancelAnimationFrame(pendingDraw);
  pendingDraw=null;
  syncMusic();
});
window.addEventListener('pageshow',()=>{
  if (!pageAway) return;
  pageAway=false;
  document.documentElement.inert=false;
  syncMusic();
  requestDraw();
});
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    blurGame();
    cancelAnimationFrame(pendingDraw);
    pendingDraw=null;
  } else requestDraw();
  syncMusic();
});
const effects=$('#effects'),fx=effects.getContext('2d');
function resize() {
  if (view==='storm') centerTrialRoute();
  if (dialog==='stickOptions') $('.stickDemo .joystick').onresize();
  if (dialog==='tapOptions') $('.tapDemo').onresize();
  const w=game.clientWidth,h=game.clientHeight;
  if (effects.width!==w) effects.width=w;
  if (effects.height!==h) effects.height=h;
  if (view==='fight') {
    fitBattleCanvas();
    openingPainted=false;
    nextPaint=null;
    if (dialog) drawFight();
  }
}
window.addEventListener('resize',resize);
function embers(t) {
  const w=effects.width,h=effects.height;
  fx.clearRect(0,0,w,h);
  for (let i=0;i<65;i+=sceneryStep(i)) {
    // Keep particles inside the canvas even after a long play session.
    const x=((w*1.3+i*149.47-t*(10+i%7))%w+w)%w;
    const y=h-((i*183.7+t*(12+i%23))%h);
    const size=(1+i%3)*h/1050;
    fx.fillStyle=i%5 ? '#ff9c43':'#9eefff';
    fx.globalAlpha=(.45+.38*Math.sin(i+t*2))*(x<w*.4 ? .35:1);
    fx.fillRect(x,y,size*1.6,size);
  }
}
function lessonKey(action) {
  const i=actions.indexOf(action);
  return `<kbd aria-label="${controlNames[i]}">${icon(action)}<small>${labels[0][i]}</small></kbd>`;
}
function showLesson() {
  const lesson=$('.lesson');
  if (match.drill==='recording') return showRecording(lesson);
  const index=match.lesson;
  const key=[index,match.drill,match.tries,match.seriesStage,match.sparMode].join('-');
  if (lesson.dataset.step===key) return;
  lesson.dataset.step=key;
  const step=lessons[index];
  lesson.classList.remove('recBar');
  delete lesson.dataset.phase;
  lesson.classList.toggle('sparBar',match.drill==='sparring');
  if (match.drill==='sparring') lesson.innerHTML=sparBar();
  else if (step) {
    const keys=step.keys.map(lessonKey).join('');
    const powers={lens:'Жми молнию и повтори на золотом ×2',
      pollen:'Взорви пыльцу на золотом ×2',antler:'Подойди вплотную и нажми молнию',
      prism:'Усиль призму на ×2',shell:'Начни разгон издали',
      pepper:'Усиль бросок на ×2',wok:'Подбрось соперника воком',
      bunny:'Запусти зайца издали',spring:'Достань цель перчаткой',
      flock:'Попади роем летучих мышей',vaultFall:'Брось глыбу с расстояния',
      graffiti:'Накрой соперника краской',uppercut:'Подбрось соперника вблизи',
      scarab:'Брось скарабея издали',jaws:'Подойди на дистанцию наскока',
      javelin:'Попади молнией по метке',stomp:'Нажми ещё раз на ×2',
      draw:'Отпусти молнию на золотой вспышке',ram:'Начни разбег издалека',
      wyrm:'Наведи одну из трёх печатей',roar:'Подойди ближе и прими удар',
      rail:'Поймай цель в прицел',grapple:'Схвати соперника вблизи',
      pearl:'Вблизи нажми молнию дважды',surge:'Начни Прибой с близкой дистанции',
      tempo:'Нажми ещё раз на ×2',harpoon:'Подтяни соперника гарпуном',icebreaker:'Попади Ледоколом',
      slide:'Попади подкатом',mine:'Подорви мину под соперником'};
    const text=step.goal==='walk' ?
      `<em class="walkKeys">${step.text}</em><em class="walkTap">Зажми стрелку к сопернику</em><em class="walkStick">Веди джойстик к сопернику</em>` :
      step.goal==='power' ? powers[match.f[0].hero.ability]||step.text:step.text;
    lesson.innerHTML=`<b>${index+1}/${lessons.length}</b>${keys}<span>${text}</span>`;
    if (lesson.dataset.goal==='parry' && step.goal==='power') {
      panel('challenge','Парирование',`<p>Точно в цель! Сможешь отразить три удара из пяти?</p>
        ${btn('parry','Пройти испытание',true)}${btn('close','К следующему уроку')}`,false);
    }
  } else if (match.drill==='series') {
    const cue=match.seriesStage==='stun' ? 'Оглушение · зажми блок' :
      match.seriesStage==='ready' ? 'Блок доступен!' : 'Пропусти первый, парируй второй';
    const score=match.tries ? `Успехи · ${match.successes}/${match.tries}` : 'Два быстрых удара';
    lesson.innerHTML=`<b>${score}</b>${lessonKey('block')}<span>${match.feedback || cue}</span>`;
  } else if (match.drill==='parry') {
    lesson.innerHTML=`<b>${match.tries}/5 · Успехи ${match.successes}</b><span>${match.feedback || 'Блок на золотой вспышке'}</span>`;
    if (match.tries===5) {
      panel('result',match.successes>=3?'Испытание пройдено':'Попробуй ещё',
        `<p>Парирования · ${match.successes} из 5</p><p>${match.feedback}</p>`+
        (match.resumeLesson!=null ? btn('resumeLesson','К следующему уроку',true) : '')+
        btn('parry','Повторить',match.resumeLesson==null)+btn('free','Свободный бой'),false);
    }
  } else lesson.innerHTML='Свободный бой <button class="plain" data-do="exercises">Упражнения ›</button>';
  lesson.dataset.goal=step?.goal||'';
  document.querySelectorAll('.padkey').forEach(button=>{
    button.classList.toggle('hint',Boolean(step?.keys.includes(button.dataset.control) ||
        (button.dataset.control==='block' &&
          (match.drill==='parry' || ['stun','ready'].includes(match.seriesStage)))));
  });
}
let last=null,acc=0,pendingDraw=null,nextPaint=null,openingPainted=false;
// Limit painting only. Keep input, simulation and sound on every animation
// tick. Anchor to the previous deadline for 60/90/120 Hz and uneven frames.
function paintDue(now,firstStep=false) {
  const quietMenu=view!=='fight' && save.lightGraphics===true;
  if (save.eco!==true && !quietMenu) return true;
  const interval=1000/30;
  // Let the first stride or dash use the next slot up to half a frame early. Keep
  // the regular deadline below, so repeated presses cannot add extra paints.
  if (nextPaint!==null && now+.5<nextPaint-(firstStep?interval/2:0)) return false;
  if (nextPaint===null || now-nextPaint>=interval) nextPaint=now;
  nextPaint+=interval;
  return true;
}
// The only continuously animated canvas outside a match is the ember layer.
// If reduced motion changes live, clear the previous frame and let the loop
// go idle. Combat input and rendering still need animation frames.
function animateEmbers() {
  return (view==='home' || view==='scene') && !reduceWharfMotion.matches;
}
function syncEmbers() {
  if (reduceWharfMotion.matches) fx.clearRect(0,0,effects.width,effects.height);
  else if (animateEmbers()) requestDraw();
}
if (reduceWharfMotion.addEventListener) reduceWharfMotion.addEventListener('change',syncEmbers);
else reduceWharfMotion.addListener?.(syncEmbers);
function requestDraw() {
  if (pageAway || document.hidden || pendingDraw!==null) return;
  if (!dialog && (view==='fight' || animateEmbers())) {
    pendingDraw=requestAnimationFrame(animate);
  }
}
// Hits belong to the attacker. Only a human target receives impact feedback.
// Prime on resume so enabling vibration midway through a fight is silent.
const feedback={hits:0,parries:0,dodges:0};
function combatFeedback(prime=false) {
  if (save.vibration!==true || typeof navigator.vibrate!=='function' || dialog ||
      view!=='fight' || document.hidden || match.done) return;
  const [a,b]=match.stats,both=mode==='versus';
  const hits=b.hits+(both?a.hits:0);
  const parries=a.parries+(both?b.parries:0);
  const dodges=a.dodges+(both?b.dodges:0);
  const duration=parries>feedback.parries?18:dodges>feedback.dodges?10:hits>feedback.hits?30:0;
  feedback.hits=hits;
  feedback.parries=parries;
  feedback.dodges=dodges;
  if (!prime && duration) {
    // Browser policy and the OS may deny vibration, even after user input.
    try { navigator.vibrate(duration); } catch {}
  }
}
// Only a new press during an attack can queue a follow-up. Keep movement,
// hitstun and dash timing in Match.control, along with the actual attack cost.
const strikeKeys=['light','heavy','special'];
const stepInputs=[null,null];
function bufferOpen(attack,elapsed) {
  return save.attackBuffer>0 && elapsed>=attack.wind && attack.end-elapsed<=save.attackBuffer/1000+1e-9;
}
// Match.control normally treats a held jump as another press on every step.
// Opt-in solo jumps instead consume one edge, including a released stick flick.
function jumpBufferOn() {
  return save.jumpBuffer===true && mode!=='versus';
}
function canQueueJump(p) {
  return !match.done && match.intro<=0 && match.outro<=0 && p.hp>0 && !p.stun && !p.rootTime &&
    !inputs[0].block && !taps[0].block && p.action!=='hurt' && p.action!=='dash' &&
    (!p.nextJump || p.hp>=p.nextJump.hp);
}
const jumpBufferSteps=18;
function requestJump(pointer) {
  const p=match.f[0],attack=attackFor(p);
  // Leave a queued air strike or dash intact when landing is still too far away.
  if (!canQueueJump(p) || !landsWithin(p,jumpBufferSteps,1/120)) return;
  if (attack) {
    const elapsed=attackTime(p,attack);
    if (elapsed<attack.wind || attack.end-elapsed>jumpBufferSteps/120+1e-9) return;
  }
  p.buffer='';
  p.nextDash=0;
  p.nextJump={pointer,hp:p.hp,ticks:jumpBufferSteps};
}
// An ordinary dash tap lives in Match.control for 190 ms during attacks but is
// consumed immediately on cooldown. Opt-in solo input instead submits one tap
// on the first legal tick. The fighter (and its pending direction) is replaced
// on each round reset. No cooldown or invulnerability timers are edited here.
function dashBufferOn() {
  return save.dashBuffer===true && mode!=='versus';
}
function dashWindow(p) {
  const attack=attackFor(p),limit=.15+1e-9;
  // Only a fresh jump cancels a pending dash. Landing with the original
  // jump still held must not revoke a command accepted in the air.
  const heldJump=inputs[0].jump && !jumpBufferOn() && !p.y && !p.nextDash;
  return !match.done && match.intro<=0 && match.outro<=0 && p.hp>0 && !p.stun && !p.rootTime &&
    !inputs[0].block && !heldJump && !taps[0].block && !taps[0].jump &&
    p.action!=='hurt' && p.action!=='dash' && p.action!=='special' && p.cooldown<=limit &&
    (!attack || (p.time>=attack.wind && attack.end-p.time<=limit));
}
function requestDash(heading,pointerId) {
  const p=match.f[0],input=inputs[0];
  if (!dashWindow(p)) return;
  p.buffer='';
  p.dashPointer=pointerId;
  p.nextDash=heading || Number(!!input.right)-Number(!!input.left) || p.dir;
}
function movementInput(p,input,jump,dash,heading) {
  // Keep cast latches until the real release. A false release here can
  // detonate a pearl or trigger a second special after the queued move.
  const special=input.special && (p.hammerLatched || p.drawLatched || p.tempoDown || p.pearlDown || p.pepperDown || p.prismDown || p.pollenDown || p.lensDown || !!p.pollen || !!p.prism || !!p.pearl);
  return {...input,light:false,heavy:false,special,jump,dash,dashDirection:heading};
}
function playerControls(side,attack,withTaps) {
  const held=!side && cancelledOpening ? {...inputs[0],special:false}:inputs[side];
  const fresh=withTaps && taps[side];
  let input=fresh ? {...held,...fresh}:held;
  const p=match.f[side];
  if (!side && jumpBufferOn()) {
    if (p.nextJump && !canQueueJump(p)) p.nextJump=null;
    if (p.nextJump) {
      // Physics and attack time advance before Match.control reads the jump.
      // Wait at most 18 active ticks (150 ms) for the feet to touch down.
      const landing=p.y+p.vy*(1/120)<=0;
      const ready=landing && (!attack || attackTime(p,attack)+1/120>=attack.end);
      if (!landing) p.nextJump.ticks--;
      if (ready || !p.nextJump.ticks) p.nextJump=null;
      return movementInput(p,input,ready,false,0);
    }
    if (input.jump) input={...input,jump:false};
  }
  if (!side && dashBufferOn()) {
    if (p.nextDash && !dashWindow(p)) p.nextDash=0;
    if (p.nextDash) {
      // Match.control advances both clocks before checking the action.
      const ready=p.cooldown<=1/120 && (!attack || p.time+1/120>=attack.end);
      const heading=p.nextDash;
      if (ready) p.nextDash=0;
      return movementInput(p,input,false,ready,heading);
    }
    // Holding the button cannot renew a rejected, cancelled or spent tap.
    if (input.dash) input={...input,dash:false};
  }
  if (!attack) return input;
  const defend=input.block || (!p.rootTime && (input.jump || input.dash));
  if (defend && strikeKeys.includes(p.buffer)) p.buffer='';
  if (!input.light && !input.heavy && !input.special) return input;

  const elapsed=attackTime(p,attack);
  const opening=fresh && !defend && bufferOpen(attack,elapsed);
  // Sustained attacks still repeat on the first free tick. Releasing early
  // must not leave a fresh 190 ms buffer on every tick the key was held.
  const repeat=!defend && !p.buffer && elapsed+1/120>=attack.end;
  // Keep a held, buffered pearl latched until the physical release. A
  // filtered frame here would turn the hold into a second tap at launch.
  const cast=p.drawLatched || p.tempoDown || p.pearlDown || p.pepperDown || p.prismDown || p.pollenDown || p.lensDown || !!p.pollen || !!p.prism || !!p.pearl || (p.action==='special' &&
    (doubleTap(p) || p.hero.ability==='pearl' || p.hero.ability==='pepper' || p.hero.ability==='prism' || p.hero.ability==='pollen' || p.hero.ability==='lens' || p.hammerLatched));
  // On normal timing Siv can also call the quick cut during a successful reel.
  const reel=save.attackBuffer===190 && p.harpoon?.hooked && !defend && fresh.light;
  const out=fresh ? input:{...input};
  for (const key of strikeKeys) {
    // Zar, Minos, Mari and Rosa read the second edge. Jess and Magn need the entire hold.
    if ((key==='special' && cast) || (key==='light' && reel)) continue;
    if (input[key] && !(opening && fresh[key]) && !(repeat && held[key])) out[key]=false;
  }
  return out;
}
function fightStep() {
  const paused=match.freeze>0 || match.intro>0 || match.outro>0;
  const withTaps=!paused && hasTaps();
  const [a,b]=match.f;
  const first=attackFor(a),second=mode==='versus' && attackFor(b);
  if (paused) match.step(1/120,inputs);
  else {
    stepInputs[0]=playerControls(0,first,withTaps);
    stepInputs[1]=mode==='versus' ? playerControls(1,second,withTaps):inputs[1];
    const phase=match.recordPhase;
    match.step(1/120,stepInputs);
    if (phase==='tail' && match.recordPhase==='ready') cycleRecording();
    if (phase && (phase!=='tail' || match.recordPhase==='ready')) trackRecording();
    if (phase==='capture' && match.recordPhase==='ready' &&
        storeRecording(save,match.recordSlot,match.recordTape)) {
      rememberTraining();
    }
    if (a.action==='dash') rememberDash(a);
    if (b.action==='dash') rememberDash(b);
  }
  if (arrowTap && (arrowTap.fighter!==match.f[0] || !arrowAvailable(arrowTap.fighter))) clearArrowTap();
  if (a.nextDash && !dashWindow(a)) a.nextDash=0;
  if (a.nextJump && (!canQueueJump(a) || (attackFor(a) && attackFor(a)!==first))) a.nextJump=null;
  // A hit, clash or a change of phase (Zar ×2) invalidates the old recovery.
  if (first && a.buffer && strikeKeys.includes(a.buffer) && attackFor(a)!==first) a.buffer='';
  if (second && b.buffer && strikeKeys.includes(b.buffer) && attackFor(b)!==second) b.buffer='';
  if (withTaps) {
    taps[0]={};
    taps[1]={};
  }
}
function hasTaps() {
  for (const side of taps) for (const key in side) if (side[key]) return true;
  return false;
}
function animate(now) {
  pendingDraw=null;
  if (document.hidden) return;
  if (view==='fight' && !dialog) {
    const previousClock=match.clock;
    const firstDashing=match.f[0].action==='dash',secondDashing=match.f[1].action==='dash';
    // Keep the 120 Hz simulation in sync even when rendering misses frames.
    const elapsed=last===null ? 0:Math.min(1,(now-last)/1000);
    last=now;
    const resized=elapsed>0 && adjustResolution(elapsed);
    acc+=elapsed;
    // A 350 ms frame spans exactly 42 steps, even after repeated subtraction.
    while (acc+1e-9>=1/120 && !match.done) {
      const round=match.round;
      fightStep();
      if (round!==match.round) syncMusic();
      acc=Math.max(0,acc-1/120);
    }
    // The victory banner is already actionable. Save before showing its first frame.
    if (mode==='storm' && match.winner===0) {
      const t=match.trial,result=t.earned(match)?2:1;
      if (result>grade(t)) {
        save.storm[t.id]=result;
        persist();
      }
    }
    if (arenas[match.arena].id==='wharf' && !match.done && match.outro<=0 && match.intro<=0 &&
        !match.f.some(p=>moves[p.action])) wharfAmbience(previousClock,match.clock);
    combatFeedback();
    const firstStep=stick?.firstStep && match.f[0].action==='walk';
    // Give a new dash the same early slot as the first stick movement.
    const dashStarted=(!firstDashing && match.f[0].action==='dash') ||
      (mode==='versus' && !secondDashing && match.f[1].action==='dash');
    if (paintDue(now,firstStep || dashStarted) || resized || match.done) {
      if (firstStep) stick.firstStep=false;
      if (!openingPainted || elapsed || resized || match.done) drawFight();
    }
    openingPainted=false;
    if (mode==='training') showLesson();
    if (match.done) results();
  } else if (!dialog && animateEmbers() && paintDue(now)) embers(now/1000);
  requestDraw();
}
// A shared link opens the series, leaving the saved tab and all locks intact.
// Consume the fragment once so a later reload respects the player's choice.
function openTrialLink() {
  if (location.hash==='#training/record' && !dialog && (!view || view==='home')) {
    activate('recordLink');
    try { history.replaceState(history.state,'',location.href.split('#')[0]); } catch {}
    return true;
  }
  const series=trialRoutes.find(r=>location.hash==='#trials/'+r.id);
  if (!series || dialog || (view && view!=='home' && view!=='storm')) return false;
  route=series;
  stormMenu();
  try { history.replaceState(history.state,'',location.href.split('#')[0]); } catch {}
  return true;
}
window.addEventListener('hashchange',openTrialLink);
resize();
if (!openTrialLink()) home();
