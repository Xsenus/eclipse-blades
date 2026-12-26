'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const source = readFileSync(join(__dirname, '../tools/portal/save.js'), 'utf8');
const slot = 'eclipse-v1';
const chapter = n => JSON.stringify({ chapter:n, favorites:{ hero:[], stage:[] } });

function origin(initial) {
  const shared = new Map();
  const cloud = {
    snapshot:initial,
    writes:[],
    async load() { return this.snapshot; },
    async save(value) { this.writes.push(value); this.snapshot = value; }
  };
  const unavailable = { ...cloud, async load() { throw Error('offline'); } };
  const key = 'ya:player:' + slot;
  async function launch(sdk = cloud, namespace = 'ya:player', blocked = false) {
    const timers = new Map();
    let number = 0;
    const storage = {
      getItem(k) { if (blocked) throw Error(); return shared.get(k) ?? null; },
      setItem(k, value) { if (blocked) throw Error(); shared.set(k,value); },
      removeItem(k) { if (blocked) throw Error(); shared.delete(k); }
    };
    const context = vm.createContext({
      window:{ localStorage:storage, addEventListener() {} },
      document:{ addEventListener() {} },
      console:{ warn() {} },
      setTimeout(fn,ms) { timers.set(++number,{ fn,ms }); return number; },
      clearTimeout(id) { timers.delete(id); }
    });
    const connect = vm.runInContext(source + '\nplatformSave', context);
    const adapter = await connect(namespace,sdk);
    return {
      get:() => adapter.getItem(slot),
      set:value => adapter.setItem(slot,value),
      capture:value => adapter.capture(value),
      favorite:value => adapter.setItem(slot,value,true),
      async expire() {
        for (const [id,{fn,ms}] of [...timers]) {
          if (ms===5500) { timers.delete(id); fn(); }
        }
        await new Promise(resolve=>setImmediate(resolve));
      },
      async flush() {
        for (const [id,{fn,ms}] of [...timers]) {
          if (ms===800) { timers.delete(id); await fn(); }
        }
      }
    };
  }
  return { cloud, unavailable, shared, key, launch };
}

test('replay offline wins only after the same confirmed profile is read again', async () => {
  const {cloud,unavailable,launch,shared,key} = origin(chapter(2));
  await launch();
  const offline = await launch(unavailable);
  assert.equal(offline.get(), chapter(2));
  offline.set(chapter(3));
  await offline.flush();
  assert.deepEqual(cloud.writes, []);
  const next = await launch();
  assert.equal(next.get(), chapter(3));
  await next.flush();
  assert.deepEqual(cloud.writes, [chapter(3)]);
  assert.equal(shared.has(key+':pending'), false);
  shared.clear();
  assert.equal((await launch()).get(), chapter(3));
});

test('recover several offline launches and update a pending save after a rejected upload', async () => {
  const {cloud,unavailable,launch} = origin(chapter(2));
  const online = await launch({ ...cloud, async save(){ throw Error('no signal'); } });
  online.set(chapter(3));
  await online.flush();
  const first = await launch(unavailable);
  assert.equal(first.get(),chapter(3));
  first.set(chapter(4));
  const second = await launch(unavailable);
  assert.equal(second.get(),chapter(4));
  second.set(chapter(5));
  const next = await launch();
  assert.equal(next.get(),chapter(5));
  await next.flush();
  assert.equal(cloud.snapshot,chapter(5));
});

for (const state of ['changed','unknown','unknown-empty']) {
  test('retain a conflict without writing over a '+state+' cloud baseline', async () => {
    const {cloud,unavailable,launch,shared,key} = origin(chapter(2));
    if (state==='changed') await launch();
    const offline = await launch(unavailable);
    offline.set(chapter(3));
    cloud.snapshot = state==='unknown-empty' ? null : chapter(7);
    const next = await launch();
    if (cloud.snapshot) assert.equal(next.get(),chapter(7));
    assert.equal(shared.get(key+':conflict'),chapter(3));
    await next.flush();
    assert.deepEqual(cloud.writes,[]);
  });
}

test('confirmed empty slot is different from an unknown baseline', async () => {
  const {cloud,unavailable,launch} = origin(null);
  await launch();
  const offline = await launch(unavailable);
  offline.set(chapter(1));
  const next = await launch();
  await next.flush();
  assert.deepEqual(cloud.writes,[chapter(1)]);
});

test('two tabs keep the newer checkpoint when the older tab favorites a fighter', async () => {
  const {cloud,launch,shared} = origin(chapter(2));
  const picker = await launch(), fight = await launch();
  fight.set(chapter(3));
  await fight.flush();
  const profile = JSON.parse(picker.get());
  profile.favorites.hero.push('reina');
  picker.set(JSON.stringify(profile));
  await picker.flush();
  shared.clear();
  const restored = JSON.parse((await launch()).get());
  assert.equal(restored.chapter,3);
  assert.deepEqual(restored.favorites.hero,['reina']);
  assert.equal(cloud.writes.length,2);
});

for (const offline of [true,false]) {
  test('a stale '+(offline?'offline':'online')+' settings edit leaves newer progress intact', async () => {
    const {cloud,unavailable,launch,shared} = origin(chapter(2));
    const fight = await launch(), settings = await launch(offline ? unavailable : cloud);
    const held = JSON.parse(settings.get());
    fight.set(JSON.stringify({...JSON.parse(chapter(3)),chapterId:'new',resume:{line:7}}));
    await fight.flush();
    settings.set(JSON.stringify({...held,muted:true}));
    settings.set(JSON.stringify({...held,muted:true,music:10}));
    assert.equal(JSON.parse(fight.get()).chapter,3);
    await settings.flush();
    const next = await launch();
    await next.flush();
    shared.clear();
    const result = JSON.parse((await launch()).get());
    assert.equal(result.chapter,3);
    assert.equal(result.chapterId,'new');
    assert.equal(result.resume.line,7);
    assert.equal(result.muted,true);
    assert.equal(result.music,10);
  });
}

test('a slow request retains its write guard past the read timeout', async () => {
  const {cloud,launch,shared,key} = origin(chapter(2));
  let complete;
  const requests = [];
  const tab = await launch({...cloud, async save(value) {
    requests.push(value);
    if (requests.length===1) await new Promise(resolve=>{ complete=resolve; });
    cloud.snapshot=value;
  }});
  tab.set(chapter(3));
  const first = tab.flush();
  await tab.expire();
  tab.set(chapter(4));
  await tab.flush();
  assert.deepEqual(requests,[chapter(3)]);
  assert.equal(JSON.parse(shared.get(key+':pending')).value,chapter(4));
  complete();
  await first;
  await tab.flush();
  assert.deepEqual(requests,[chapter(3),chapter(4)]);
  assert.equal(shared.has(key+':pending'),false);
  shared.clear();
  assert.equal((await launch()).get(),chapter(4));
});

test('a favorite read is not a refresh of the whole in-game view', async () => {
  const {cloud,unavailable,launch} = origin(chapter(2));
  const fight = await launch(), older = await launch(unavailable);
  const held = {...JSON.parse(older.get()), chapterId:'old', muted:false, music:54, storm:{}};
  older.capture(JSON.stringify(held));
  fight.set(JSON.stringify({...held, chapter:4,chapterId:'new',music:35,storm:{rank:6}}));
  await fight.flush();
  const favorites = {hero:['reina'], stage:[]};
  older.favorite(JSON.stringify({...JSON.parse(older.get()),favorites}));
  older.set(JSON.stringify({...held, favorites, muted:true}));
  const next = await launch();
  await next.flush();
  const result = JSON.parse(cloud.snapshot);
  assert.equal(result.chapter,4);
  assert.equal(result.chapterId,'new');
  assert.equal(result.music,35);
  assert.equal(result.muted,true);
  assert.deepEqual(result.storm,{rank:6});
  assert.deepEqual(result.favorites,favorites);
});

test('a malformed local slot can be replaced on an offline start', async () => {
  const {shared,key,unavailable,launch} = origin(chapter(1));
  shared.set(key,'{');
  const tab = await launch(unavailable);
  tab.set(chapter(2));
  assert.equal(tab.get(),chapter(2));
});

test('a stale timer from the first tab cannot resend an older save', async () => {
  const {cloud,launch} = origin(chapter(1));
  const first = await launch(), second = await launch();
  first.set(chapter(2));
  second.set(chapter(3));
  await second.flush();
  await first.flush();
  assert.deepEqual(cloud.writes,[chapter(3)]);
});

test('an online tab must not publish another tab’s offline draft before a fresh read', async () => {
  const {cloud,unavailable,launch,shared,key} = origin(chapter(1));
  const first = await launch();
  first.set(chapter(2));
  cloud.snapshot = chapter(7);
  const offline = await launch(unavailable);
  offline.set(chapter(3));
  await first.flush();
  assert.deepEqual(cloud.writes,[]);
  const next = await launch();
  assert.equal(next.get(),chapter(7));
  assert.equal(shared.get(key+':conflict'),chapter(3));
});

test('a write arriving while an upload is in flight remains pending', async () => {
  const {cloud,launch,shared,key} = origin(chapter(1));
  let complete;
  const slow = await launch({ ...cloud, save:async value=>{
    await new Promise(resolve=>{complete=resolve;});
    cloud.snapshot=value;
  }});
  const other = await launch();
  slow.set(chapter(2));
  const pending = slow.flush();
  other.set(chapter(3));
  complete();
  await pending;
  assert.equal(JSON.parse(shared.get(key+':pending')).value,chapter(3));
  await other.flush();
  assert.equal(cloud.snapshot,chapter(3));
});

test('read-modify-write survives storage denial and applies only to the requested profile', async () => {
  const {cloud,launch,shared,key} = origin(chapter(1));
  const isolated = await launch(cloud,'ya:player',true);
  isolated.set(chapter(2));
  assert.equal(isolated.get(),chapter(2));
  await isolated.flush();
  assert.equal(cloud.snapshot,chapter(2));
  assert.equal(shared.has(key),false);
  const guest = await launch(null,'vk:guest');
  guest.set(chapter(4));
  assert.equal((await launch(null,'ok:guest')).get(),null);
  assert.equal((await launch(null,'vk:guest')).get(),chapter(4));
  assert.equal(shared.has('vk:guest:'+slot+':pending'),false);
});
