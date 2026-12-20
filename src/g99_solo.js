// ===== single-player build extras =====
// Phone buzzes (haptics) in the iPhone app for the moments that matter: getting hit, bosses,
// clearing a stage, winning or losing. On the web nothing changes.
(function () {
  const Hp = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
  const KIND = { hurt: ['impact', 'LIGHT', .12], bosshorn: ['impact', 'HEAVY', .5], stageclr: ['note', 'SUCCESS', .5], win: ['note', 'SUCCESS', .5], lose: ['note', 'ERROR', .5], shield: ['impact', 'MEDIUM', .3], elite: ['impact', 'MEDIUM', .4], combo: ['impact', 'MEDIUM', .3], pick: ['sel', null, .08], tick: ['sel', null, .08] };
  const last = {};
  window.hap = (k) => {
    const h = Hp(), d = KIND[k]; if (!h || !d || S.harness) return;
    const now = performance.now() / 1000; if (now - (last[k] || 0) < d[2]) return; last[k] = now;
    try { if (d[0] === 'impact') h.impact({ style: d[1] }); else if (d[0] === 'note') h.notification({ type: d[1] }); else h.selectionChanged(); } catch (e) { }
  };
  const _sfx = sfx;
  sfx = function (k) { const r = _sfx.apply(this, arguments); if (Hp()) window.hap(k); return r; };
})();
// Coming back to the app after it was in the background: wake the sound back up on the next touch.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { const wake = () => { try { audioOn(); } catch (e) { } window.removeEventListener('pointerdown', wake, true); }; window.addEventListener('pointerdown', wake, true); } });
