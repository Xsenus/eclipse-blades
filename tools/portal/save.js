// Only game progress is stored here. Purchases and balances must never be
// authorized from this client-side data.
async function platformSave(namespace, cloud) {
  const key = 'eclipse-v1';
  const localKey = namespace + ':' + key;
  const draftKey = localKey + ':pending';
  function read(k) {
    try { return window.localStorage.getItem(k); } catch { return null; }
  }
  function write(k, value) {
    try {
      if (value == null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, value);
    } catch { /* Private mode can still use in-memory state. */ }
  }
  let current = read(localKey), base = null, pending = false, writing = false, timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 800);
  }
  function cacheDraft() {
    write(draftKey, JSON.stringify({base, value:current}));
  }
  async function flush() {
    if (!cloud || writing || !pending) return;
    const captured = current;
    writing = true;
    try {
      await cloud.save(captured);
      base = captured;
      pending = current !== captured;
      if (pending) {
        cacheDraft();
        schedule();
      } else write(draftKey, null);
    } catch {
      // Retain the pending snapshot for the next online event or launch.
      console.warn('Не удалось отправить сохранение. Повторим при подключении.');
    } finally { writing = false; }
  }
  if (cloud) {
    try {
      const stored = await bounded(cloud.load());
      if (stored != null) {
        const data = JSON.parse(stored);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid profile');
      }
      base = stored ?? null;
      const draft = JSON.parse(read(draftKey) || 'null');
      if (draft && draft.base === base && draft.value !== base) {
        current = draft.value;
        pending = true;
        schedule();
      } else {
        if (draft && draft.value !== base) write(localKey + ':conflict', draft.value);
        current = base ?? current;
        write(draftKey, null);
      }
      write(localKey, current);
    } catch {
      // A failed read is NOT an empty cloud profile. Do not overwrite it.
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
    getItem(k) { return k === key ? current : null; },
    setItem(k, value) {
      if (k !== key || value === current) return;
      current = value;
      write(localKey, value);
      if (cloud) {
        pending = true;
        cacheDraft();
        schedule();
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
