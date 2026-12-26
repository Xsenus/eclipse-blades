async function connectPortal() {
  const bridge = window.vkBridge;
  let suspended = false, onPause, cloud;
  let params = new URLSearchParams(location.search);
  try {
    bridge.subscribe(({detail}) => {
      if (detail?.type === 'VKWebAppViewHide' || detail?.type === 'VKWebAppViewRestore') {
        suspended = detail.type === 'VKWebAppViewHide';
        onPause?.(suspended);
      }
    });
    const init = await bounded(bridge.send('VKWebAppInit'));
    if (!init.result) throw Error('Bridge unavailable');
    if (!params.get('vk_user_id')) {
      params = new URLSearchParams(await bounded(bridge.send('VKWebAppGetLaunchParams')));
    }
    const key = params.get('vk_client') === 'ok' ? 'eclipse_ok' : 'eclipse_vk';
    if (params.get('vk_user_id')) {
      cloud = {
        async load() {
          const result = await bridge.send('VKWebAppStorageGet', {keys:[key]});
          if (!Array.isArray(result.keys)) throw Error('Storage unsupported');
          return result.keys.find(row => row.key === key)?.value || null;
        },
        async save(value) {
          const reply = await bridge.send('VKWebAppStorageSet', {key, value});
          if (!reply.result) throw Error('Write rejected');
        }
      };
    }
  } catch { /* Unsupported clients retain a profile on this device. */ }
  const network = params.get('vk_client') === 'ok' ? 'ok' : 'vk';
  const id = params.get('vk_user_id');
  const storage = await platformSave(network + ':' + (/^\d{1,20}$/.test(id) ? id : 'guest'), cloud);
  return {
    storage,
    get suspended() { return suspended; },
    ready(handler) { onPause = handler; if (suspended) handler(true); },
    gameplay() {}
  };
}
