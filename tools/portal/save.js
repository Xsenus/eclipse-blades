// Only game progress is stored here. Purchases and balances must never be
// authorized from this client-side data.
async function platformSave(namespace, cloud) {
  const key = 'eclipse-v1';
  const localKey = namespace + ':' + key;
  const draftKey = localKey + ':pending';
  const confirmedKey = localKey + ':confirmed';
  const canQueue = Boolean(cloud) || !namespace.endsWith(':guest');
  const memory = new Map();
  let timer, writing = false;

  // Use the shared slot on every read. The game deliberately reads the latest
  // checkpoint before changing favorites in a possibly older tab.
  function read(k) {
    if (memory.has(k)) return memory.get(k);
    try { return window.localStorage.getItem(k); } catch { return null; }
  }
  function write(k, value) {
    try {
      if (value == null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, value);
      memory.delete(k);
    } catch {
      // Restricted storage can still play and save in this session.
      memory.set(k, value);
    }
  }
  function json(k) {
    try { return JSON.parse(read(k) || 'null'); } catch { return null; }
  }
  function confirmed() {
    // undefined means we have never read this profile. null means the SDK
    // explicitly returned an empty slot. They must never be interchanged.
    return json(confirmedKey)?.value;
  }
  function remember(value) {
    write(confirmedKey, JSON.stringify({value}));
  }
  function draft() {
    const pending = json(draftKey);
    return typeof pending?.value === 'string' ? pending : null;
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 800);
  }
  function queue(value, base, needsRead = false) {
    // An already-open online tab must not flush a different tab's offline
    // work until the SDK has confirmed that the profile has not changed.
    write(draftKey, JSON.stringify({base, value, needsRead}));
    if (cloud && !needsRead) schedule();
  }
  // Serialize SDK reads and writes between tabs whenever Web Locks is available.
  // Synchronous gameplay and the local draft stay responsive while the SDK waits.
  function exclusive(action) {
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(localKey, action) : action();
  }
  async function flush() {
    if (!cloud || writing) return;
    writing = true;
    try {
      await exclusive(async () => {
        // A timer in another tab may already have sent or replaced our draft.
        const pending = draft();
        if (!pending || pending.needsRead || pending.base === undefined || pending.base !== confirmed()) return;
        await bounded(cloud.save(pending.value));
        remember(pending.value);
        const latest = draft();
        if (!latest) return;
        if (latest.value === pending.value) write(draftKey, null);
        else if (latest.base === pending.base) queue(latest.value, pending.value, latest.needsRead);
      });
    } catch {
      console.warn('Не удалось отправить сохранение. Повторим при подключении.');
    } finally { writing = false; }
  }

  if (cloud) {
    try {
      await exclusive(async () => {
        const base = (await bounded(cloud.load())) ?? null;
        if (base !== null) {
          const data = JSON.parse(base);
          if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid profile');
        }
        const pending = draft();
        remember(base);
        if (pending && pending.base === base && pending.value !== base) {
          write(localKey, pending.value);
          queue(pending.value, base);
        } else {
          // A different device advanced, or this device has no trusted baseline.
          // Keep the offline save as a separate copy without publishing it.
          if (pending && pending.value !== base) write(localKey + ':conflict', pending.value);
          if (base !== null) write(localKey, base);
          write(draftKey, null);
        }
      });
    } catch {
      // A failed read is NOT an empty cloud profile. Continue keeping a draft
      // relative to the last confirmed snapshot, but do not upload this session.
      cloud = null;
      console.warn('Профиль недоступен. Эта партия сохранится на устройстве.');
    }
  }
  if (cloud) {
    window.addEventListener('online', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }
  return {
    getItem(k) { return k === key ? read(localKey) : null; },
    setItem(k, value) {
      if (k !== key || value === read(localKey)) return;
      write(localKey, value);
      if (canQueue) {
        // Older clients kept the confirmed baseline only inside pending drafts.
        const previous = draft();
        queue(value, previous ? previous.base : confirmed(), !cloud || previous?.needsRead);
      }
    }
  };
}

function bounded(response) {
  let timer;
  return Promise.race([
    response,
    new Promise((_, reject) => { timer = setTimeout(() => reject(Error('SDK timeout')), 5500); })
  ]).finally(() => clearTimeout(timer));
}
