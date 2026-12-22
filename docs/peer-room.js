// Fireteam Rush, GitHub version: squad play over PeerJS.
// Off claude.ai there is no built-in room service, so this file gives the game the same small room API
// (join, presence, peers, onPeers, leave) over direct phone-to-phone connections.
// The squad leader's phone is the hub: every other phone connects to it, and it passes each phone's updates on.
(function () {
  if (window.claude && window.claude.use) return;
  const PFX = 'fireteamrush-v1-';
  const opts = () => {
    try { const h = localStorage.getItem('fr_peerhost'); if (h) { const [host, port, path] = h.split('|'); return { host, port: +port, path, secure: false, debug: 0 }; } } catch (e) { }
    return { debug: 0 };
  };
  const sameish = (a, b) => a === b;

  function makeRoom(name) {
    const hubId = PFX + String(name).toLowerCase().replace(/[^a-z0-9-]/g, '');
    const wantHub = typeof NET !== 'undefined' && NET.role === 'host';
    let peer = null, myId = 'me-' + Math.random().toString(36).slice(2, 10), isHub = false, hubConn = null, closed = false, retryT = null, hubTries = 0;
    const conns = new Map();            // hub only: peer id -> connection
    const pres = new Map();             // other phones: peer id -> { p, at }
    let myPres = {};
    const hs = []; let pend = null, joined = [], left = [], updated = [];
    let sendT = null, sendPend = false;

    const meObj = () => Object.freeze({ peer: myId, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, myPres)), updatedAt: Date.now() });
    const peerObj = (id, v) => Object.freeze({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: v.p, updatedAt: v.at });
    const list = () => Object.freeze([meObj(), ...[...pres].map(([id, v]) => peerObj(id, v))]);
    const notify = () => {
      if (pend || closed) return;
      pend = setTimeout(() => { pend = null; if (closed) return; const ch = { peers: list(), joined, left, updated }; joined = []; left = []; updated = []; hs.forEach(h => { try { h(ch); } catch (e) { console.error(e); } }); }, 16);
    };
    const setOther = (id, p) => {
      if (id === myId || !p) return;
      const had = pres.has(id), v = { p: Object.freeze(p), at: Date.now() };
      pres.set(id, v); (had ? updated : joined).push(peerObj(id, v)); notify();
    };
    const dropOther = id => { const v = pres.get(id); if (!v) return; pres.delete(id); left.push(peerObj(id, v)); notify(); };
    const dropAll = () => { for (const id of [...pres.keys()]) dropOther(id); };

    const safeSend = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { } };
    const broadcast = (m, except) => { for (const [id, c] of conns) if (id !== except) safeSend(c, m); };
    const flush = () => {
      sendT = null; if (!sendPend || closed) return; sendPend = false;
      const m = { t: 'p', id: myId, p: myPres };
      if (isHub) broadcast(m); else safeSend(hubConn, m);
    };
    const queueSend = () => { sendPend = true; if (!sendT) sendT = setTimeout(flush, 40); };

    // ----- hub (squad leader) -----
    function startHub() {
      if (closed) return;
      peer = new Peer(hubId, opts());
      peer.on('open', id => { isHub = true; myId = id; notify(); queueSend(); });
      peer.on('connection', c => {
        c.on('open', () => {
          conns.set(c.peer, c);
          safeSend(c, { t: 'all', list: [[myId, myPres], ...[...pres].map(([id, v]) => [id, v.p])] });
        });
        c.on('data', m => {
          if (!m || typeof m !== 'object') return;
          if (m.t === 'p' && m.p && typeof m.p === 'object') { setOther(c.peer, m.p); broadcast({ t: 'p', id: c.peer, p: m.p }, c.peer); }
        });
        const gone = () => { if (conns.get(c.peer) === c) { conns.delete(c.peer); dropOther(c.peer); broadcast({ t: 'bye', id: c.peer }); } };
        c.on('close', gone); c.on('error', gone);
      });
      peer.on('error', err => {
        if (closed) return;
        if (err && err.type === 'unavailable-id') {
          // the name is still held, most often by this phone's last visit; try again, then join as a member
          try { peer.destroy(); } catch (e) { }
          if (++hubTries < 6) retryT = setTimeout(startHub, 1500); else startSpoke();
        } else if (err && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')) {
          if (peer && peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) { } }
        }
      });
      peer.on('disconnected', () => { if (!closed && peer && !peer.destroyed) setTimeout(() => { try { if (!closed && peer.disconnected) peer.reconnect(); } catch (e) { } }, 1000); });
    }

    // ----- member -----
    function startSpoke() {
      if (closed) return;
      isHub = false;
      peer = new Peer(opts());
      peer.on('open', id => { myId = id; notify(); connectHub(); });
      peer.on('error', err => {
        if (closed) return;
        if (err && err.type === 'peer-unavailable') { retryT = setTimeout(connectHub, 1500); return; }
        if (peer && peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) { } }
      });
      peer.on('disconnected', () => { if (!closed && peer && !peer.destroyed) setTimeout(() => { try { if (!closed && peer.disconnected) peer.reconnect(); } catch (e) { } }, 1000); });
    }
    function connectHub() {
      if (closed || !peer || peer.destroyed) return;
      if (hubConn && hubConn.open) return;
      const c = peer.connect(hubId, { serialization: 'json', reliable: true });
      hubConn = c;
      let opened = false;
      const t = setTimeout(() => { if (!opened && hubConn === c) { try { c.close(); } catch (e) { } hubConn = null; connectHub(); } }, 9000);
      c.on('open', () => { opened = true; clearTimeout(t); sendPend = true; flush(); });
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'all' && Array.isArray(m.list)) { const seen = new Set(); for (const [id, p] of m.list) { seen.add(id); setOther(id, p); } for (const id of [...pres.keys()]) if (!seen.has(id)) dropOther(id); }
        else if (m.t === 'p' && m.id) setOther(m.id, m.p);
        else if (m.t === 'bye' && m.id) dropOther(m.id);
      });
      const gone = () => { clearTimeout(t); if (hubConn !== c) return; hubConn = null; dropAll(); if (!closed) retryT = setTimeout(connectHub, 1500); };
      c.on('close', gone); c.on('error', gone);
    }

    if (typeof Peer !== 'function') return null;
    if (wantHub) startHub(); else startSpoke();

    return {
      name,
      presence: async p => { for (const k in p) { if (p[k] === null) delete myPres[k]; else myPres[k] = p[k]; } updated.push(meObj()); notify(); queueSend(); },
      peers: () => list(),
      onPeers: h => { hs.push(h); setTimeout(() => { joined = [...list()]; notify(); }, 0); return () => { const i = hs.indexOf(h); if (i >= 0) hs.splice(i, 1); }; },
      on: () => () => { }, emit: async () => { },
      connected: () => !!(peer && peer.open),
      onConnection: h => { setTimeout(() => h(!!(peer && peer.open)), 0); return () => { }; },
      leave: async () => { closed = true; clearTimeout(retryT); clearTimeout(sendT); clearTimeout(pend); try { peer && peer.destroy(); } catch (e) { } conns.clear(); pres.clear(); }
    };
  }

  // Friends (Build 34): every phone keeps one more PeerJS id made from its friend code, and links up with the
  // phones of the friends it has added (and anyone who added it). Presence goes back and forth over those links,
  // so the game's Friends page works the same way it does on claude.ai, just limited to friends.
  const FCH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const myCode = () => { let c = ''; try { c = localStorage.getItem('fr_fcode') || ''; } catch (e) { } if (!/^[A-Z2-9]{6}$/.test(c)) { c = ''; for (let i = 0; i < 6; i++) c += FCH[Math.floor(Math.random() * FCH.length)]; try { localStorage.setItem('fr_fcode', c); } catch (e) { } } return c; };
  const fid = code => PFX + 'f-' + String(code).toLowerCase();
  const F = { peer: null, conns: new Map(), pres: new Map(), my: {}, watch: new Set(), hs: [], tries: 0, started: false, pend: null };
  const fList = () => { const me = Object.freeze({ peer: fid(myCode()), by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, F.my)), updatedAt: Date.now() }); return Object.freeze([me, ...[...F.pres].map(([code, v]) => Object.freeze({ peer: fid(code), by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: v.p, updatedAt: v.at }))]); };
  const fNotify = () => { if (F.pend) return; F.pend = setTimeout(() => { F.pend = null; const ch = { peers: fList(), joined: [], left: [], updated: [] }; F.hs.forEach(h => { try { h(ch); } catch (e) { console.error(e); } }); }, 60); };
  const fSend = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { } };
  const codeOf = id => String(id || '').startsWith(PFX + 'f-') ? String(id).slice((PFX + 'f-').length).toUpperCase() : null;
  function fBind(c) {
    const code = codeOf(c.peer); if (!code || code === myCode()) { try { c.close(); } catch (e) { } return; }
    c.on('open', () => { const old = F.conns.get(code); if (old && old !== c && old.open) { try { c.close(); } catch (e) { } return; } F.conns.set(code, c); fSend(c, { t: 'fp', p: F.my }); });
    c.on('data', m => { if (m && m.t === 'fp' && m.p && typeof m.p === 'object') { F.pres.set(code, { p: Object.freeze(m.p), at: Date.now() }); fNotify(); } });
    const gone = () => { if (F.conns.get(code) === c) F.conns.delete(code); if (F.pres.delete(code)) fNotify(); };
    c.on('close', gone); c.on('error', gone);
  }
  function fStart() {
    if (typeof Peer !== 'function') return;
    try { F.peer = new Peer(fid(myCode()), opts()); } catch (e) { return; }
    F.peer.on('open', () => { F.tries = 0; fDial(); });
    F.peer.on('connection', c => fBind(c));
    F.peer.on('error', err => {
      if (err && err.type === 'unavailable-id') { try { F.peer.destroy(); } catch (e) { } F.peer = null; if (++F.tries < 20) setTimeout(fStart, 4000); return; }
      if (err && err.type === 'peer-unavailable') return; // that friend isn't on right now
      if (F.peer && F.peer.disconnected && !F.peer.destroyed) { try { F.peer.reconnect(); } catch (e) { } }
    });
    F.peer.on('disconnected', () => setTimeout(() => { try { if (F.peer && F.peer.disconnected && !F.peer.destroyed) F.peer.reconnect(); } catch (e) { } }, 1500));
  }
  function fDial() {
    if (!F.peer || !F.peer.open) return;
    for (const code of F.watch) if (code !== myCode() && !F.conns.has(code)) { try { fBind(F.peer.connect(fid(code), { serialization: 'json', reliable: true })); } catch (e) { } }
  }
  setInterval(() => { fDial(); for (const c of F.conns.values()) fSend(c, { t: 'fp', p: F.my }); const now = Date.now(); let ch = false; for (const [k, v] of F.pres) if (now - v.at > 20000) { F.pres.delete(k); ch = true; } if (ch) fNotify(); }, 5000);
  const NS = {
    join: async n => { const r = makeRoom(n); if (!r) throw new Error('no peerjs'); return r; },
    presence: async p => { for (const k in p) { if (p[k] === null) delete F.my[k]; else F.my[k] = p[k]; } if (!F.started) { F.started = true; fStart(); } for (const c of F.conns.values()) fSend(c, { t: 'fp', p: F.my }); },
    onPeers: h => { F.hs.push(h); setTimeout(fNotify, 0); return () => { const i = F.hs.indexOf(h); if (i >= 0) F.hs.splice(i, 1); }; },
    peers: () => fList(),
    friendCode: () => myCode(),
    watch: codes => { F.watch = new Set((codes || []).map(c => String(c).toUpperCase()).filter(c => /^[A-Z2-9]{6}$/.test(c))); fDial(); }
  };
  window.claude = { use: async n => (n === 'room' ? NS : null), _gh: true };
})();
