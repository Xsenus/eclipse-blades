'use strict';

// This optional feature owns no save data and never starts on a page visit.
window.offlineGame=(()=>{
  const available=window.isSecureContext && /^https?:$/.test(location.protocol) &&
    'serviceWorker' in navigator && 'caches' in window && !!crypto.subtle;
  if (!available) return {available};
  const scope=new URL('./',location.href).href;
  const prefix='eclipse-offline:'+scope+'|';
  const stateKey=scope+'offline.json',workerURL=scope+'offline-sw.js';
  const size=bytes=>(bytes/1e6).toLocaleString('ru-RU',{maximumFractionDigits:1})+' МБ';
  const button=(key,label,primary=false)=>btn('offline:'+key,label,primary);
  let session;

  // Serialize tabs where Web Locks are available. Never delete a cache from
  // another Pages scope, a different application or a concurrent writer.
  async function exclusive(work) {
    if (!navigator.locks) return work();
    return navigator.locks.request(prefix,{ifAvailable:true},lock=>{
      if (!lock) throw new Error('busy');
      return work();
    });
  }
  async function local() {
    const response=await caches.match(stateKey,{cacheName:prefix+'state'});
    if (!response) return null;
    const info=await response.json();
    if (!info.name.startsWith(prefix+'files:') || !await caches.has(info.name)) return null;
    return info;
  }
  async function clean(keep) {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix+'files:') && name!==keep) await caches.delete(name);
    }
  }
  async function registration() {
    const reg=await navigator.serviceWorker.getRegistration(scope);
    if (reg?.scope!==scope) return;
    if ([reg.active,reg.installing,reg.waiting].some(worker=>worker && worker.scriptURL!==workerURL))
      throw new Error('scope');
    return reg;
  }
  async function activateWorker() {
    const reg=await navigator.serviceWorker.register(workerURL,{scope,updateViaCache:'none'});
    const worker=reg.installing || reg.waiting || reg.active;
    if (!worker) throw new Error('worker');
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>finish(false),20000);
      const finish=ok=>{
        clearTimeout(timeout);
        worker.removeEventListener('statechange',check);
        if (ok) resolve();
        else reject(new Error('worker'));
      };
      function check() {
        if (worker.state==='activated') finish(true);
        else if (worker.state==='redundant') finish(false);
      }
      worker.addEventListener('statechange',check);
      check();
    });
  }

  function waitForRetry(signal,ms) {
    return new Promise((resolve,reject)=>{
      const cancel=()=>{
        clearTimeout(timer);
        reject(new Error('cancel'));
      };
      const timer=setTimeout(()=>{
        signal.removeEventListener('abort',cancel);
        resolve();
      },ms);
      if (signal.aborted) cancel();
      else signal.addEventListener('abort',cancel,{once:true});
    });
  }
  // Keep the verified files in staging if a mobile connection briefly drops.
  // Only a user-initiated download retries, never the automatic catalogue check.
  async function downloadFile(url,signal) {
    for (let attempt=0;;attempt++) {
      if (signal.aborted) throw new Error('cancel');
      let response;
      try {
        response=await fetch(url,{cache:'no-store',signal,redirect:'error'});
        if (response.status===200) {
          return {data:await response.arrayBuffer(),type:response.headers.get('Content-Type')};
        }
        response.body?.cancel().catch(()=>{});
      } catch (error) {
        if (signal.aborted || error.name!=='TypeError') throw error;
      }
      if (attempt>=2) throw new Error('network');
      let delay=attempt===0?500:1500;
      if (response && response.status!==200) {
        if (![408,500,502,503,504].includes(response.status)) throw new Error('network');
        const retry=response.headers.get('Retry-After');
        if (retry) {
          const ms=/^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry)-Date.now();
          if (ms>10000) throw new Error('network');
          if (ms>delay) delay=ms;
        }
      }
      await waitForRetry(signal,delay);
    }
  }
  async function digest(data) {
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function catalogue(signal) {
    const response=await fetch(stateKey,{cache:'no-store',signal,redirect:'error'});
    if (response.status!==200) throw new Error('network');
    const pack=await response.json();
    const valid=/^[0-9a-f]{64}$/;
    if (!valid.test(pack.version) || !Array.isArray(pack.files) ||
        !pack.files.every(f=>/^[\w./-]+$/.test(f.url) && !f.url.includes('..') &&
          !f.url.startsWith('/') && valid.test(f.hash) && Number.isSafeInteger(f.bytes) && f.bytes>0) ||
        new Set(pack.files.map(f=>f.url)).size!==pack.files.length ||
        !pack.files.some(f=>f.url==='index.html') ||
        pack.files.reduce((sum,f)=>sum+f.bytes,0)!==pack.bytes ||
        await digest(new TextEncoder().encode(JSON.stringify(pack.files)))!==pack.version)
      throw new Error('catalogue');
    return pack;
  }
  async function store(file,pack,from,to,signal) {
    const url=scope+file.url;
    const prior=await from?.match(url);
    if (prior?.headers.get('X-Eclipse-Hash')===file.hash) return to.put(url,prior);
    const {data,type}=await downloadFile(url+'?offline-pack='+pack.version,signal);
    if (data.byteLength!==file.bytes || await digest(data)!==file.hash) throw new Error('integrity');
    // Store decoded bytes, never the network's Content-Encoding or Vary.
    await to.put(url,new Response(data,{headers:{
      'Content-Type':type || 'application/octet-stream',
      'X-Eclipse-Hash':file.hash
    }}));
  }
  async function install(s) {
    const {pack,control,body}=s,signal=control.signal;
    const old=await local();
    await registration();
    const name=prefix+'files:'+pack.version+'-'+crypto.getRandomValues(new Uint32Array(2)).join('-');
    const staging=await caches.open(name);
    let committed=false;
    try {
      const from=old ? await caches.open(old.name):null;
      let index=0,bytes=0;
      const fill=async()=>{
        while (index<pack.files.length && !signal.aborted) {
          const file=pack.files[index++];
          await store(file,pack,from,staging,signal);
          bytes+=file.bytes;
          body.querySelector('progress').value=bytes;
          body.querySelector('strong').textContent=size(bytes)+' из '+size(pack.bytes);
        }
      };
      const jobs=[fill(),fill(),fill()];
      try { await Promise.all(jobs); }
      catch (error) {
        control.abort();
        await Promise.allSettled(jobs);
        throw error;
      }
      if (signal.aborted) throw new Error('cancel');
      await activateWorker();
      if (signal.aborted) throw new Error('cancel');
      // Publishing this single response is the commit point. A terminated
      // download or a failed update never exposes a partial set to the worker.
      const state=await caches.open(prefix+'state');
      const info={name,bytes,version:pack.version,count:pack.files.length};
      await state.put(stateKey,new Response(JSON.stringify(info)));
      committed=true;
      if (old) await caches.delete(old.name).catch(()=>{});
    } finally {
      if (!committed) {
        await caches.delete(name);
        if (!old) await registration().then(reg=>reg?.unregister()).catch(()=>{});
      }
    }
  }
  async function remove() {
    const reg=await registration();
    await caches.delete(prefix+'state');
    await clean();
    await reg?.unregister();
  }
  function show(s,message='') {
    const {body,pack,saved}=s;
    const update=pack && pack.version!==saved?.version;
    const ready=saved?.version ? '<p>Игра сохранена · <strong>'+size(saved.bytes)+'</strong><br>Копия работает и с сетью, и без неё.</p>':
      saved ? '<p>Копия неполная. Сохраните игру заново.</p>':'';
    const info=update ? '<p>'+(saved?.version?'Обновление':'Все бои, история и музыка')+
      ' · <strong>'+size(pack.bytes)+'</strong><br>'+(saved?'Понадобится столько же свободного места.':'Сохранить игру на этом устройстве?')+'</p>':'';
    body.innerHTML=(message?'<p role="status">'+message+'</p>':'')+ready+info+
      (update ? button('save',saved?.version?'Обновить':'Сохранить',true) :
        saved?.version && (pack || !navigator.onLine) ? btn('close','Готово',true):button('retry','Проверить снова',true))+
      (saved?'<button class="plain" data-do="offline:remove">Удалить копию</button>':'');
  }
  async function open() {
    panel('offline','Игра без сети','<div class="packBody"><p>Проверяем файлы…</p></div>');
    const s=session={body:$('.packBody'),control:new AbortController()};
    try {
      s.saved=await local();
      // A closed tab may have left staging data. Only sweep under a lock.
      if (navigator.locks) await exclusive(async()=>clean((await local())?.name)).catch(()=>{});
      if (s.saved) {
        const files=await caches.open(s.saved.name);
        if ((await files.keys()).length!==s.saved.count || !(await registration())?.active)
          s.saved.version=null;
      }
      const timeout=setTimeout(()=>s.control.abort(),10000);
      try { s.pack=await catalogue(s.control.signal); }
      finally { clearTimeout(timeout); }
      show(s);
    } catch {
      show(s,s.saved ? (navigator.onLine?'Не удалось проверить обновления.':''):
        'Для сохранения нужны интернет и доступ к памяти браузера.');
    }
  }
  async function change(s,erase) {
    s.busy=true;
    s.control=new AbortController();
    s.cancelled=false;
    s.body.innerHTML=erase?'<p>Удаляем копию…</p>':
      '<p>Оставьте страницу открытой</p><strong>0 МБ из '+size(s.pack.bytes)+'</strong>'+
      '<progress value="0" max="'+s.pack.bytes+'" aria-label="Загрузка"></progress>'+button('cancel','Прервать');
    try {
      const replacing=!!s.saved && !erase;
      await exclusive(()=>erase?remove():install(s));
      document.documentElement.classList.remove('packUpdate');
      if (replacing) s.reload=true;
      s.saved=await local();
      show(s,erase?'Копия удалена. Прогресс игры сохранён.':
        replacing?'Игра обновится при закрытии окна.':'');
    } catch (error) {
      if (error.message==='integrity') s.pack=null;
      const message=error.message==='busy'?'Игра уже обновляется в другой вкладке.':
        error.message==='scope'?'Этим адресом управляет другое приложение.':
        error.name==='QuotaExceededError'?'Не хватает памяти. Освободите место и повторите.':
        error.message==='integrity'?'Файлы изменились. Проверьте обновления снова.':
        erase?'Не удалось удалить копию.':
        s.cancelled?'Загрузка прервана.':'Загрузка не удалась. Проверьте подключение и повторите.';
      show(s,message);
    } finally { s.busy=false; }
  }
  function handle(action) {
    if (!action || action==='retry') return open();
    const s=session;
    if (!s) return;
    if (action==='cancel') {
      s.cancelled=true;
      s.control.abort();
    } else if (!s.busy) {
      if (action==='save' && s.pack) change(s,false);
      if (action==='remove') s.body.innerHTML='<p>Удалить только файлы для игры без сети? Настройки и прогресс останутся.</p>'+
        button('delete','Удалить',true)+button('back','Отмена');
      if (action==='back') show(s);
      if (action==='delete') change(s,true);
    }
  }
  function close() {
    session?.control.abort();
    if (session?.reload) location.reload();
    session=null;
  }
  // Only installed copies check the small catalogue on launch. Never
  // download an update until the player presses the button.
  async function check() {
    if (!navigator.serviceWorker.controller || !navigator.onLine || session) return;
    const current=await local();
    if (!current) return;
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),10000);
    try {
      const pack=await catalogue(control.signal);
      document.documentElement.classList.toggle('packUpdate',pack.version!==current.version);
    } finally { clearTimeout(timer); }
  }
  const notify=()=>check().catch(()=>{});
  window.addEventListener('online',notify);
  window.addEventListener('load',notify,{once:true});
  return {available,handle,close};
})();
