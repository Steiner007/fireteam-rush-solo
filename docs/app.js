// Fireteam Rush iPhone app extras (loaded after game.js).
// 1) Every save is also written to the app's own storage, so iOS clearing web storage can't wipe progress.
// 2) The phone buzzes for the moments that matter: hits, bosses, stage clears, wins and losses.
(function () {
  const plug = n => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[n];
  if (typeof store === 'object' && window.__frMirror) {
    const s0 = store.set, d0 = store.del;
    store.set = function (k, v) { s0.call(store, k, v); try { window.__frMirror(k, JSON.stringify(v)); } catch (e) { } };
    store.del = function (k) { d0.call(store, k); try { window.__frMirror(k, null); } catch (e) { } };
  }
  const KIND = { hurt: ['impact', 'LIGHT', .12], bosshorn: ['impact', 'HEAVY', .5], stageclr: ['note', 'SUCCESS', .5], win: ['note', 'SUCCESS', .5], lose: ['note', 'ERROR', .5], shield: ['impact', 'MEDIUM', .3], elite: ['impact', 'MEDIUM', .4], combo: ['impact', 'MEDIUM', .3], pick: ['sel', null, .08], tick: ['sel', null, .08] };
  const last = {};
  window.hap = k => {
    const h = plug('Haptics'), d = KIND[k]; if (!h || !d || (typeof S === 'object' && S.harness)) return;
    const now = performance.now() / 1000; if (now - (last[k] || 0) < d[2]) return; last[k] = now;
    try { if (d[0] === 'impact') h.impact({ style: d[1] }); else if (d[0] === 'note') h.notification({ type: d[1] }); else h.selectionChanged(); } catch (e) { }
  };
  if (typeof sfx === 'function' && plug('Haptics')) { const s1 = sfx; sfx = function (k) { const r = s1.apply(this, arguments); window.hap(k); return r; }; }
  // after the app was in the background, wake the sound on the next touch
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { const wake = () => { try { audioOn(); } catch (e) { } window.removeEventListener('pointerdown', wake, true); }; window.addEventListener('pointerdown', wake, true); } });
})();
