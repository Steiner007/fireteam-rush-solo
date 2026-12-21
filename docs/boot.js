// Fireteam Rush start-up.
// In the iPhone app, saves are also kept in the app's own storage (Capacitor Preferences),
// so iOS clearing web storage can't wipe progress. On the web, saves live in localStorage.
(function () {
  var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences;
  function load(src, mod, cb) { var s = document.createElement('script'); if (mod) s.type = 'module'; else s.async = false; s.src = src; if (cb) s.onload = cb; document.body.appendChild(s); }
  window.FR_NO_LOBBY = true; // no public lobby: squads join by private code only
  function start() { load('peerjs.min.js', false); load('peer-room.js', false); load('game.js', false); load('app.js', false, function () { load('r3d.js', true); }); }
  if (P) {
    window.__frMirror = function (k, v) { try { if (v == null) P.remove({ key: k }); else P.set({ key: k, value: v }); } catch (e) { } };
    var done = false, go = function () { if (!done) { done = true; start(); } };
    setTimeout(go, 1500); // never hold the game up if storage is slow
    P.keys().then(function (r) {
      var ks = (r && r.keys) || [];
      return Promise.all(ks.map(function (k) { return P.get({ key: k }).then(function (g) { try { if (g && g.value != null && localStorage.getItem(k) == null) localStorage.setItem(k, g.value); } catch (e) { } }); }));
    }).then(function () {
      // first launch after an update: copy anything only in localStorage into app storage
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('fr_') === 0) P.set({ key: k, value: localStorage.getItem(k) }); } } catch (e) { }
    }).then(go, go);
  } else start();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.Capacitor) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }
})();
