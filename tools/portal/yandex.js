async function connectPortal() {
  let sdk, storage, onPause;
  let suspended = false, running = false, ready = false;
  const suspend = value => {
    suspended = value;
    onPause?.(value);
  };
  try {
    sdk = await bounded(window.YaGames.init());
    sdk.on?.('game_api_pause', () => suspend(true));
    sdk.on?.('game_api_resume', () => suspend(false));
    const player = await bounded(sdk.getPlayer());
    const user = player.getUniqueID();
    if (!user) throw Error('No player ID');
    storage = await platformSave('ya:' + user, {
      async load() { return (await player.getData(['eclipseProgress'])).eclipseProgress; },
      save(value) { return player.setData({ eclipseProgress:value }, true); }
    });
  } catch { storage = await platformSave('ya:guest'); }
  return {
    storage,
    get suspended() { return suspended; },
    ready(handler) {
      onPause = handler;
      if (suspended) handler(true);
      ready = true;
      sdk?.features?.LoadingAPI?.ready();
    },
    gameplay(active) {
      active = Boolean(ready && active && !suspended && !document.hidden);
      if (active === running) return;
      running = active;
      if (active) sdk?.features?.GameplayAPI?.start();
      else sdk?.features?.GameplayAPI?.stop();
    }
  };
}
