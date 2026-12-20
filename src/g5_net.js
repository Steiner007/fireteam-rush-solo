// ===== online squads (2 to 4 phones) over the page's room presence =====
// The host phone runs the enemies. Every phone runs its own soldier, reports where it is,
// and reports the damage it dealt; the host applies that damage and sends back the enemies.
const PH = ['fight', 'pick', 'door', 'over', 'win'];
const NET = { ns: null, nsP: null, nr: null, code: null, role: null, name: '', cls: 'rifle', myPeer: null, sq: [], firstSeen: {}, run: null, lastRun: null, pres: new Map(), snaps: [], gone: new Set(), sendT: 0, hostLeftAt: 0, lobbyKey: '', state: 'idle', findT: 0 };
const LAT = .06;
const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14);
function roomNS() { return Promise.resolve(null); } // single-player build: no online room
function onMsg(s) { $('#onMsg').textContent = s || ''; }

$('#bOnline').onclick = () => {
  audioOn();
  try { $('#onName').value = localStorage.getItem('fr_name') || ''; } catch (e) { }
  if (NET.nr && NET.state !== 'idle') { showLobby(); go('online'); return; }
  netLeave(); onMsg(''); $('#onStart').style.display = ''; $('#onWait').style.display = 'none'; go('online');
};
$('#onBack').onclick = () => { go('menu'); };
function myName() { const n = cleanName($('#onName').value); try { localStorage.setItem('fr_name', n); } catch (e) { } return n; }
$('#onCreate').onclick = async () => {
  NET.name = myName() || 'Player 1'; NET.cls = UI.cls; NET.role = 'host';
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; NET.code = Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
  NET.state = 'lobby'; NET.sq = []; NET.firstSeen = {}; NET.run = null;
  onMsg('Opening the squad…');
  if (!await netJoin()) { NET.state = 'idle'; onMsg('Online play isn\'t part of this version.'); return; }
  onMsg(''); showLobby();
};
$('#onJoin').onclick = async () => {
  const code = String($('#onCode').value || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) { onMsg('The squad code is 4 letters.'); return; }
  NET.name = myName() || 'Player'; NET.cls = UI.cls; NET.role = 'guest'; NET.code = code; NET.state = 'find'; NET.run = null;
  onMsg('Looking for squad ' + code + '…');
  if (!await netJoin()) { NET.state = 'idle'; onMsg('Online play isn\'t part of this version.'); return; }
  NET.findT = performance.now();
};
$('#onCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('#onJoin').click(); });
$('#onLeave').onclick = () => { netLeave(); $('#onStart').style.display = ''; $('#onWait').style.display = 'none'; onMsg(''); };
$('#onClass').onclick = () => { UI.clsMode = 'online'; openClasses(); };
$('#onGo').onclick = () => netHostStart();
$('#onResume').onclick = () => { const s = sqSave(); if (s) netHostStart({ chap: s.chap, stage: s.stage, room: s.room, seed: s.seed, vet: s.vet }); };
function netClassChosen(cls) { NET.cls = cls; go('online'); showLobby(); netPub(true); }
function netLobbyChanged() { netPub(true); }

async function netJoin() {
  const ns = await roomNS(); if (!ns) return null;
  try { NET.nr = await ns.join('fr-' + NET.code.toLowerCase()); } catch (e) { NET.nr = null; return null; }
  NET.nr.onPeers(ch => netPeers(ch), () => { });
  netPub(true);
  return NET.nr;
}
function netLeave() {
  if (NET.nr) { NET.nr.leave().catch(() => { }); }
  NET.nr = null; NET.state = 'idle'; NET.role = null; NET.run = null; NET.pres.clear(); NET.snaps = []; NET.gone.clear();
  S.net = null; S.mates.clear(); S.seat = 0;
}
function netBackToLobby() {
  closeOv();
  if (S.net === 'host') { NET.run = null; }
  S.net = null; S.mates.clear(); NET.state = NET.nr ? 'lobby' : 'idle';
  go('online'); showLobby(); netPub(true);
}

// ---------- presence ----------
const r1 = v => Math.round(v);
function packMe(p) {
  const u = p.up || {};
  return [r1(p.x), r1(p.y), r1(p.aim * 100), Math.ceil(p.hp), p.mhp, (p.dn ? 1 : 0) | (p.tankT > 0 ? 4 : 0) | (u.shield && p.shieldCd <= 0 ? 8 : 0) | (p.tankT > 0 && p.veh === 'jeep' ? 16 : 0) | (p.tankT > 0 && p.veh === 'run' ? 32 : 0) | (p.ride ? 64 : 0), p.shots % 1000, (u.front || 0) + (u.diag || 0) * 4 + (u.side || 0) * 16 + (u.rear || 0) * 32 + (u.sniper ? 64 : 0) + (u.launcher ? 128 : 0) + (u.dual ? 256 : 0), u.orb || 0, u.drone || 0, (p.pets || []).slice(0, 4).map(q => [q.t === 'dog' ? 0 : 1, r1(q.x), r1(q.y), r1(q.a * 100), q.st | 0, q.mv | 0, (q.shots || 0) % 1000]), Math.floor(p.ult || 0), window.myLook ? window.myLook() : 0, p === S.me && window.myGear ? window.myGear() : 0, p.tankT > 0 && p.vmhp ? Math.round(clamp(p.vhp / p.vmhp, 0, 1) * 100) : -1, p.upc | 0, p === S.me && S.sst ? [S.sst.k, Math.round(S.sst.tk), Math.round(S.sst.dd), S.sst.rv, (S.rst || {}).k | 0, Math.round((S.rst || {}).tk || 0), Math.round((S.rst || {}).dd || 0), (S.rst || {}).rv | 0] : 0, window.myCust ? window.myCust(p.cls) : 0];
}
function netPres() {
  const base = { fr: 2, code: NET.code, role: NET.role, name: NET.name, cls: NET.cls, wp: myWeapon() };
  if (S.rvSend && S.time - S.rvSend.t < 1.5) { base.rv = S.rvSend.p; base.rvi = S.rvSend.id; }
  if (S.qcSend && S.time - S.qcSend.t < 4) base.qc = [S.qcSend.id, S.qcSend.k];
  if (NET.role === 'host') {
    base.sq = NET.sq.slice(0, 3); base.chap = UI.chap;
    if (NET.run && S.net === 'host' && S.run) {
      base.run = NET.run;
      base.st = [S.rid, S.run.room, S.run.chap, PH.indexOf(S.phase), S.pk, S.roomCleared ? 1 : 0, S.run.stage || 1];
      base.me = packMe(S.me);
      if (S.barId) { base.br = S.barId; base.bt = S.barType; }
      if (S.esc) base.es = [Math.round(S.esc.x), Math.round(S.esc.y), Math.ceil(S.esc.hp), S.esc.mhp, (S.esc.done ? 1 : 0) | (S.esc.dead ? 2 : 0) | (S.esc.mv ? 4 : 0)];
      if (S.cap) base.cp = Math.round(S.cap.p * 1000) + (S.cap.contested ? 10000 : 0) + (S.cap.i || 0) * 100000 + (S.cap.bossUp ? 1000000 : 0);
      const en = [];
      for (const e of S.en) en.push(e.id, TYPES.indexOf(e.t), r1(e.x), r1(e.y), Math.ceil(e.hp), r1(e.mhp), (e.st | 0) * 1000 + ((r1(e.ang * 57.3) % 360) + 360) % 360, (e.spawnT > 0 ? 1 : 0) | (e.burnT > 0 ? 2 : 0) | (e.slowT > 0 ? 4 : 0) | (e.t === 'shield' && e.shp <= 0 ? 8 : 0) | (e.elite ? 16 : 0));
      base.en = en;
      base.hz = S.hz.flatMap(h => [h.id, r1(h.x), r1(h.y), h.r, r1((h.land - S.time) * 1000), r1(h.sx), r1(h.sy)]);
      let eb = S.eb.slice(-80);
      const pack = l => l.flatMap(b => [b.id, r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), b.k]);
      base.eb = pack(eb);
      while (JSON.stringify(base).length > 3900 && eb.length) { eb = eb.slice(Math.ceil(eb.length * .15)); base.eb = pack(eb); }
      while (JSON.stringify(base).length > 3900 && base.en.length) base.en = base.en.slice(0, base.en.length - 8);
    }
  } else if (NET.role === 'guest' && S.net === 'guest' && S.run && NET.run) {
    base.run = NET.run.id;
    base.me = packMe(S.me);
    const h = {}; for (const id in S.tally) h[id] = r1(S.tally[id]);
    base.dm = { r: S.rid, h };
    base.sl = Object.keys(S.slows).filter(id => S.slows[id] > S.time).map(Number).slice(0, 30);
    base.pk = S.myPk;
    if (S.ultReq) { base.ur = S.ultReq; base.ut = S.ultType; }
  }
  return base;
}
function netPub(now) {
  if (!NET.nr || NET.state === 'idle') return;
  if (!now && NET.sendT > 0) return;
  NET.sendT = S.net && S.scr === 'game' ? .05 : .4;
  try { NET.nr.presence(netPres()).catch(() => { }); } catch (e) { }
}
function netTick(dt) {
  NET.sendT -= dt;
  if (NET.nr && NET.sendT <= 0) netPub(true);
  const now = performance.now();
  if (NET.state === 'find' && now - NET.findT > 12000 && NET.findT) { NET.findT = 0; netLeave(); onMsg('No squad found with that code. Check the code, and make sure your friend still has the squad screen open.'); }
  if (S.net === 'host') {
    for (const m of S.mates.values()) if (m.inGame && m.leftAt && now - m.leftAt > 8000) { m.inGame = false; toast(m.name + ' left the squad', 2); }
  }
  if (S.net === 'guest' && NET.hostLeftAt && now - NET.hostLeftAt > 8000 && S.phase !== 'over') {
    NET.hostLeftAt = 0; setPhase('over'); toast('The squad leader left', 3);
  }
}
function netPeers(ch) {
  const ps = ch.peers || [];
  const me = ps.find(p => p.sameTab); if (me) NET.myPeer = me.peer;
  const now = performance.now();
  for (const p of ch.left || []) { const m = S.mates.get(p.peer); if (m) m.leftAt = now; if (NET.hostPeer === p.peer) NET.hostLeftAt = now; }
  const others = ps.filter(p => !p.sameTab && p.presence && p.presence.fr === 2 && p.presence.code === NET.code);
  for (const p of others) { const m = S.mates.get(p.peer); if (m) m.leftAt = 0; if (NET.hostPeer === p.peer) NET.hostLeftAt = 0; }
  if (NET.role === 'host') {
    // squad list: guests in the order they arrived, up to 3
    const gs = others.filter(p => p.presence.role === 'guest');
    for (const g of gs) if (!NET.firstSeen[g.peer]) NET.firstSeen[g.peer] = now;
    NET.sq = gs.map(g => g.peer).sort((a, b) => NET.firstSeen[a] - NET.firstSeen[b]).slice(0, 3);
    for (const p of gs) {
      if (NET.pres.get(p.peer) === p.presence) continue; NET.pres.set(p.peer, p.presence);
      if (S.net === 'host' && NET.run && p.presence.run === NET.run.id) hostReadGuest(p.peer, p.presence);
    }
  } else if (NET.role === 'guest') {
    const h = others.find(p => p.presence.role === 'host');
    if (h) {
      NET.hostPeer = h.peer;
      if (NET.state === 'find') { NET.state = 'lobby'; NET.findT = 0; onMsg(''); showLobby(); }
      if (NET.pres.get(h.peer) !== h.presence) { NET.pres.set(h.peer, h.presence); guestReadHost(h.peer, h.presence); }
    }
    for (const p of others) {
      if (p.presence.role !== 'guest' || NET.pres.get(p.peer) === p.presence) continue; NET.pres.set(p.peer, p.presence);
      if (S.net === 'guest' && NET.run && p.presence.run === NET.run.id) readMate(p.peer, p.presence, false);
    }
  }
  NET.lobbyPeers = others;
  if (S.scr === 'online') showLobby();
}

// ---------- lobby ----------
function showLobby() {
  if (NET.state === 'idle' || NET.state === 'find') return;
  $('#onStart').style.display = 'none'; $('#onWait').style.display = '';
  $('#onCodeBig').textContent = NET.code;
  const host = NET.role === 'host', others = NET.lobbyPeers || [];
  let list = [];
  if (host) list = [{ name: NET.name, cls: NET.cls, tag: 'You · leader' }].concat(NET.sq.map(pid => { const p = others.find(o => o.peer === pid); return p ? { name: cleanName(p.presence.name) || 'Player', cls: CLASSES[p.presence.cls] ? p.presence.cls : 'rifle', tag: '' } : null; }).filter(Boolean));
  else {
    const h = others.find(p => p.presence.role === 'host');
    if (h) {
      const sq = Array.isArray(h.presence.sq) ? h.presence.sq : [];
      list = [{ name: cleanName(h.presence.name) || 'Leader', cls: CLASSES[h.presence.cls] ? h.presence.cls : 'rifle', tag: 'Leader' }];
      for (const pid of sq) { if (pid === NET.myPeer) list.push({ name: NET.name, cls: NET.cls, tag: 'You' }); else { const p = others.find(o => o.peer === pid); if (p) list.push({ name: cleanName(p.presence.name) || 'Player', cls: CLASSES[p.presence.cls] ? p.presence.cls : 'rifle', tag: '' }); } }
      const inSq = sq.includes(NET.myPeer);
      $('#onHint').textContent = h.presence.run && !inSq ? 'The squad is on a mission right now. You\'ll join the next one.' : inSq ? 'You\'re in. The leader starts the mission.' : sq.length >= 3 ? 'This squad is full (4 players).' : 'Joining…';
    }
  }
  if (host) $('#onHint').textContent = 'Friends tap Play with friends, then type this code. ' + (NET.sq.length ? '' : 'Waiting for at least one friend… You can also start alone.');
  const key = JSON.stringify(list) + host + UI.chap;
  if (key !== NET.lobbyKey) {
    NET.lobbyKey = key;
    $('#squad').innerHTML = list.map(p => `<div class="sq"><canvas></canvas><span>${esc(p.name)}</span><small>${esc(CLASSES[p.cls].name)}${p.tag ? ' · ' + esc(p.tag) : ''}</small></div>`).join('');
    $('#squad').querySelectorAll('canvas').forEach((c, i) => portrait(c, list[i].cls));
    $('#hostOpts').style.display = host ? '' : 'none';
    if (host) { renderChaps($('#chaps2')); renderModes($('#modes2')); }
  }
  $('#onGo').style.display = host ? '' : 'none';
  const sv = sqSave(), rb = $('#onResume'); if (rb) { rb.style.display = host && sv ? '' : 'none'; if (sv) rb.textContent = 'Resume where the squad was: Mission ' + sv.chap + ', stage ' + sv.stage + ', round ' + sv.room; }
}

// ---------- host side ----------
// a squad mission in progress is saved on each phone every round, so a crash or a closed app can pick up again
function sqSave() { const s = store.get('fr_sqsave'); return s && s.t && Date.now() - s.t < 12 * 3600e3 && s.chap >= 1 && s.chap <= NCHAP && CLASSES[s.cls] ? s : null; }
function sqSaveFor(run) { const s = sqSave(); return s && run && s.seed === run.seed && s.chap === run.chap ? s : null; }
function netHostStart(cont) {
  audioOn();
  const seats = NET.sq.slice(0, 3);
  NET.run = { id: (Math.random() * 1e9) | 0, seed: cont ? cont.seed : (Math.random() * 1e9) | 0, chap: cont ? cont.chap : UI.chap, stage: cont ? cont.stage : 1, room: cont && cont.room ? cont.room : 0, n: 1 + seats.length, seats, short: !!UI.opt.short, vet: cont ? !!cont.vet : !!UI.opt.vet, hold: cont && cont.war ? false : !!UI.opt.hold, war: cont && cont.war ? cont.war : null, warDef: !!(cont && cont.warDef) };
  S.net = 'host'; S.seat = 0; S.mates.clear();
  const others = NET.lobbyPeers || [];
  seats.forEach((pid, i) => { const p = others.find(o => o.peer === pid); S.mates.set(pid, newMate(pid, p ? p.presence : {}, i + 1)); });
  startRun({ cls: NET.cls, chap: NET.run.chap, seed: NET.run.seed, stage: NET.run.stage, ck: NET.run.room ? null : netCkFor(NET.run), save: netResumeSave(NET.run), n: NET.run.n, short: NET.run.short, vet: NET.run.vet, hold: NET.run.hold, war: NET.run.war, warDef: NET.run.warDef });
  netPub(true);
}
// your own upgrades at the start of the stage, so a squad that continues keeps them
function netResumeSave(run) { if (!run || !run.room) return null; const s = sqSaveFor(run); return Object.assign({ picks: [], hp: 1e9, kills: 0, coins: 0, xp: 0, loot: 0 }, s && s.stage === run.stage ? s : {}, { room: run.room }); }
function netCkFor(run) { const c = UI.netCk; return run && run.stage > 1 && c && c.chap === run.chap && c.stage === run.stage && c.seed === run.seed ? { picks: c.picks.slice(), stage: c.stage } : null; }
function newMate(peer, pr, seat) { return { peer, name: cleanName(pr.name) || 'Player', cls: CLASSES[pr.cls] ? pr.cls : 'rifle', wp: WEAPONS[pr.wp] ? pr.wp : 'garand', seat, inGame: true, x: null, y: null, aim: -1.57, hp: 100, mhp: 100, dn: false, pk: 0, buf: [], dmPrev: {}, dmRid: 0, shots: null, up: {}, orbA: 0, walk: 0, shieldCd: 1, leftAt: 0, tankT: 0 }; }
function readMate(peer, pr, isHost) {
  let m = S.mates.get(peer);
  if (!m) { m = newMate(peer, pr, isHost ? 0 : 1); S.mates.set(peer, m); }
  qcRead(m, pr);
  const a = pr.me; if (!Array.isArray(a) || a.length < 10) return m;
  const num = v => Number.isFinite(v) ? v : 0;
  const x = clamp(num(a[0]), 0, W), y = clamp(num(a[1]), -40, H), aim = num(a[2]) / 100;
  m.buf.push({ t: S.time, x, y, aim }); if (m.buf.length > 4) m.buf.shift();
  m.rx = x; m.ry = y;
  if (m.x == null) { m.x = x; m.y = y; }
  m.hp = num(a[3]); m.mhp = Math.max(1, num(a[4])); m.dn = !!(a[5] & 1); m.tankT = a[5] & 4 ? 1 : 0; m.shieldCd = a[5] & 8 ? 0 : 1;
  const pat = num(a[7]); m.up = { front: pat & 3, diag: (pat >> 2) & 3, side: (pat >> 4) & 1, rear: (pat >> 5) & 1, sniper: (pat >> 6) & 1, launcher: (pat >> 7) & 1, dual: (pat >> 8) & 1, orb: clamp(num(a[8]), 0, 2), drone: clamp(num(a[9]), 0, 2), shield: a[5] & 8 ? 1 : 0 };
  if (m.shots != null && num(a[6]) !== m.shots && !m.dn && !m.tankT) fireVolley({ x: m.rx, y: m.ry, cls: m.cls, up: m.up, wp: m.wp, ride: !!(a[5] & 64) }, aim, false);
  m.shots = num(a[6]);
  m.gear = clamp(num(a[13]) | 0, 0, 2047); m.ult = clamp(num(a[11]), 0, 100); m.look = clamp(num(a[12]) | 0, 0, 11); m.veh = a[5] & 32 ? 'run' : a[5] & 16 ? 'jeep' : m.tankT ? 'tank' : null; m.ride = !!(a[5] & 64); m.vp = m.tankT && num(a[14]) >= 0 ? clamp(num(a[14]), 0, 100) : null; m.upc = clamp(num(a[15]) | 0, 0, 262143); m.cust = clamp(num(a[17]) | 0, 0, 65535); if (Array.isArray(a[16])) m.sst = { k: Math.max(0, num(a[16][0])), tk: Math.max(0, num(a[16][1])), dd: Math.max(0, num(a[16][2])), rv: Math.max(0, num(a[16][3])) }; if (Array.isArray(a[16]) && a[16].length >= 8) m.rst = { k: Math.max(0, num(a[16][4])), tk: Math.max(0, num(a[16][5])), dd: Math.max(0, num(a[16][6])), rv: Math.max(0, num(a[16][7])) };
  reviveRead(pr, m);
  m.pets = Array.isArray(a[10]) ? a[10].slice(0, 4).filter(Array.isArray).map(q => ({ t: q[0] === 1 ? 'gi' : 'dog', x: clamp(num(q[1]), 0, W), y: clamp(num(q[2]), -40, H), a: num(q[3]) / 100, st: num(q[4]) & 1, mv: num(q[5]) & 1, shots: num(q[6]) })) : [];
  if (CLASSES[pr.cls]) m.cls = pr.cls;
  if (WEAPONS[pr.wp]) m.wp = pr.wp;
  m.name = cleanName(pr.name) || m.name;
  if (typeof pr.pk === 'number') m.pk = pr.pk;
  return m;
}
function hostReadGuest(peer, pr) {
  const m = readMate(peer, pr, false);
  if (!m.inGame) return;
  if (pr.ur && pr.ur !== m.urSeen) { m.urSeen = pr.ur; if (ultReady()) barrage(pr.ut); }
  const dm = pr.dm;
  if (dm && dm.r === S.rid && dm.h && typeof dm.h === 'object') {
    if (m.dmRid !== S.rid) { m.dmRid = S.rid; m.dmPrev = {}; }
    for (const id in dm.h) {
      const v = Number(dm.h[id]); if (!Number.isFinite(v)) continue;
      const delta = Math.min(5000, v - (m.dmPrev[id] || 0)); m.dmPrev[id] = Math.max(v, m.dmPrev[id] || 0);
      if (delta <= 0) continue;
      const e = S.en.find(x => x.id == id);
      if (e && !e.spawnT) { e.hp -= delta; e.flash = .08; if (e.hp <= 0 && !e.dead) killEnemy(e, false); }
    }
  }
  if (Array.isArray(pr.sl)) for (const id of pr.sl.slice(0, 30)) { const e = S.en.find(x => x.id === id); if (e) e.slowT = Math.max(e.slowT, .3); }
}
function netPicksWaiting() {
  if (S.net !== 'host') return false;
  if (S.phaseStart == null) S.phaseStart = S.time;
  if (S.time - S.phaseStart > 30) return false;
  return [...S.mates.values()].some(m => m.inGame && !m.leftAt && m.pk < S.pk);
}

// ---------- guest side ----------
function guestReadHost(peer, pr) {
  if (!pr.run || typeof pr.run !== 'object') return;
  const run = pr.run, seats = Array.isArray(run.seats) ? run.seats : [];
  if (!NET.run || NET.run.id !== run.id) {
    if (!seats.includes(NET.myPeer)) return; // not in this mission
    if (!Number.isInteger(run.seed) || !(run.chap >= 1 && run.chap <= NCHAP)) return;
    NET.run = { id: run.id, seed: run.seed, chap: run.chap, stage: clamp(run.stage | 0 || 1, 1, 10), room: clamp(run.room | 0, 0, 10), n: clamp(run.n | 0, 1, 4), short: !!run.short, vet: !!run.vet, hold: !!run.hold, seats: seats.slice(0, 3), host: peer, war: typeof run.war === 'string' && warSec(run.war) ? run.war : null, warDef: !!run.warDef };
    S.net = 'guest'; S.seat = seats.indexOf(NET.myPeer) + 1; S.mates.clear(); NET.snaps = []; NET.gone.clear();
    S.mates.set(peer, newMate(peer, pr, 0));
    closeOv();
    startRun({ cls: NET.cls, chap: run.chap, seed: run.seed, stage: NET.run.stage, ck: NET.run.room ? null : netCkFor(NET.run), save: netResumeSave(NET.run), n: NET.run.n, short: NET.run.short, vet: NET.run.vet, hold: NET.run.hold, war: NET.run.war, warDef: NET.run.warDef }); S.barSeen = pr.br || 0; S.ultReq = 0;
    S.rid = 0; S.rm = null;
  }
  if (S.net !== 'guest') return;
  readMate(peer, pr, true);
  const st = pr.st; if (!Array.isArray(st)) return;
  const [rid, room, chap, phI, pk, cleared, stage] = st;
  if (rid !== S.rid && room >= 1 && room <= 10 && chap >= 1 && chap <= NCHAP) {
    S.rid = rid; S.run.room = room; S.run.chap = chap; const newStage = (stage | 0) > (S.run.stage || 1); S.run.stage = clamp(stage | 0 || 1, 1, 10); S.run.dmgS = dmgScale();
    if (newStage) bankStage();
    enterRoom(); NET.snaps = []; NET.gone.clear(); S.phase = 'fight';
    const bt = bossFor(chap, S.run.stage);
    if (S.rm.boss) { toast((bt === 'general' || bt === 'fuhrer' ? CHAPS[chap - 1].gen : EN[bt].name) + '!', 1.8); sfx('bosshorn'); } else if (room > 1) toast('Round ' + chap + '-' + S.run.stage + '-' + room, 1.1); else if (S.run.stage > 1) toast('Stage ' + chap + '-' + S.run.stage, 1.6);
    if (room === 1 && S.run.stage === 1) showBrief();
  }
  if (!S.rm) return;
  S.roomCleared = !!cleared;
  if (typeof pk === 'number' && pk > S.pk) S.pk = pk;
  if (PH[phI]) setPhase(PH[phI]);
  // enemies: keep a short buffer and draw them 100 ms behind for smooth motion
  if (pr.br && pr.br !== S.barSeen) { S.barSeen = pr.br; doBarrage(false, pr.bt); }
  if (S.esc && Array.isArray(pr.es) && pr.es.length >= 5) { const E = S.esc, a = pr.es, nn = v => (Number.isFinite(+v) ? +v : 0); E.x = clamp(nn(a[0]), 0, W); E.y = clamp(nn(a[1]), 0, H); E.hp = nn(a[2]); E.mhp = Math.max(1, nn(a[3])); const f = nn(a[4]) | 0; if (f & 2 && !E.dead) { E.dead = true; boom(E.x, E.y, 70); } if (f & 1 && !E.done && !(f & 2)) toast('Supplies delivered!', 2.2); E.done = !!(f & 1); E.mv = !!(f & 4); }
  if (S.cap && typeof pr.cp === 'number') { const ci = Math.floor(pr.cp / 100000) % 10, rem = pr.cp % 100000; if (S.cap.pts && ci > S.cap.i) invNext(ci); S.cap.bossUp = pr.cp >= 1000000; S.cap.p = clamp((rem % 10000) / 1000, 0, 1); S.cap.contested = rem >= 10000; if (S.cap.p >= 1 && !S.cap.done && (!S.cap.pts || S.cap.i >= S.cap.pts.length - 1)) { S.cap.done = true; toast('Strong point taken! The enemy is falling back', 2.4); sfx('stageclr'); } }
  if (Array.isArray(pr.en)) {
    const list = new Map();
    for (let i = 0; i + 7 < pr.en.length + 0; i += 8) {
      const t = TYPES[pr.en[i + 1]]; if (!t) continue;
      list.set(pr.en[i], { t, x: pr.en[i + 2], y: pr.en[i + 3], hp: pr.en[i + 4], mhp: pr.en[i + 5], sa: pr.en[i + 6], f: pr.en[i + 7] });
    }
    NET.snaps.push({ t: S.time, list }); if (NET.snaps.length > 4) NET.snaps.shift();
  }
  if (Array.isArray(pr.eb)) {
    const ids = new Set(), byId = new Map(S.eb.map(b => [b.id, b]));
    for (let i = 0; i + 5 < pr.eb.length + 0; i += 6) {
      const id = pr.eb[i]; ids.add(id); if (NET.gone.has(id)) continue;
      const k = clamp(pr.eb[i + 5] | 0, 0, 5);
      let b = byId.get(id);
      if (!b) { b = { id, k }; S.eb.push(b); sfx('eshot'); }
      b.x0 = pr.eb[i + 1]; b.y0 = pr.eb[i + 2]; b.vx = pr.eb[i + 3]; b.vy = pr.eb[i + 4]; b.t0 = S.time - LAT;
    }
    S.eb = S.eb.filter(b => ids.has(b.id));
  }
  if (Array.isArray(pr.hz)) {
    const hz = [], old = new Map(S.hz.map(h => [h.id, h]));
    for (let i = 0; i + 6 < pr.hz.length + 0; i += 7) {
      const id = pr.hz[i], o = old.get(id);
      const land = S.time + pr.hz[i + 4] / 1000 - LAT;
      hz.push(o ? Object.assign(o, { land }) : { id, x: pr.hz[i + 1], y: pr.hz[i + 2], r: clamp(pr.hz[i + 3], 10, 60), land, t0: land - 1.3, sx: pr.hz[i + 5], sy: pr.hz[i + 6] });
    }
    // shells that just landed explode in updateEB; keep any whose time passed but the host dropped
    for (const h of S.hz) if (!hz.find(x => x.id === h.id) && h.land <= S.time + .05) hz.push(h);
    S.hz = hz;
  }
}
function netGuestStep(dt) {
  // rebuild enemy list from the snapshot buffer
  const sn = NET.snaps; if (!sn.length) return;
  const rt = S.time - .1;
  let a = sn[0], b = sn[sn.length - 1];
  for (let i = 0; i < sn.length - 1; i++) if (sn[i].t <= rt && sn[i + 1].t >= rt) { a = sn[i]; b = sn[i + 1]; break; }
  const k = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
  const latest = sn[sn.length - 1].list, old = new Map(S.en.map(e => [e.id, e])), out = [];
  for (const [id, s] of latest) {
    const e = old.get(id) || { id, t: s.t, r: EN[s.t].r, flash: 0, x: s.x, y: s.y };
    const pa = a.list.get(id), pb = b.list.get(id) || s;
    if (pa && pb) { e.x = lerp(pa.x, pb.x, k); e.y = lerp(pa.y, pb.y, k); } else { e.x = s.x; e.y = s.y; }
    if (e.hp != null && s.hp < e.hp) e.flash = .08;
    e.hp = s.hp; e.mhp = Math.max(1, s.mhp); e.st = Math.floor(s.sa / 1000); e.ang = (s.sa % 1000) / 57.3;
    if (e.t === 'fuhrer' || e.t === 'general') e.r = e.st >= 5 ? 16 : EN[e.t].r;
    if (e.t === 'general') e.veh = CHAPS[S.run.chap - 1].veh;
    e.spawnT = s.f & 1 ? .4 : 0; e.burnT = s.f & 2 ? .1 : 0; e.slowT = s.f & 4 ? .1 : 0; if (e.t === 'shield') e.shp = s.f & 8 ? 0 : 1; e.elite = s.f & 16 ? 1 : 0;
    e.flash = Math.max(0, e.flash - dt); e.burnVis = Math.max(0, (e.burnVis || 0) - dt);
    if (e.predHp != null && e.predHp > e.hp) e.predHp = null;
    out.push(e);
  }
  for (const [id, e] of old) if (!latest.has(id)) {
    burst(e.x, e.y, EN[e.t].boss ? '#ffb03a' : '#ff8a3a', EN[e.t].boss ? 60 : 14); scrap(e.x, e.y, 6); sfx(e.t === 'rusher' ? 'yelp' : EN[e.t].boss ? 'bossdie' : 'kill'); S.run.kills++; enemyDied(e);
    if (EN[e.t].boss) { S.shake = 14; boom(e.x, e.y, 80); }
    if (S.tally[id] > 0 && S.me && S.me.up.leech && !S.me.dn) S.me.hp = Math.min(S.me.mhp, S.me.hp + 3 * S.me.up.leech);
    if (S.tally[id] > 0) maybeDrop(e.x, e.y);
  }
  S.en = out;
}
// smooth other soldiers
function updateMates(dt) {
  for (const m of S.mates.values()) {
    if (!m.buf.length) continue;
    const rt = S.time - .1, bf = m.buf;
    let a = bf[0], b = bf[bf.length - 1];
    for (let i = 0; i < bf.length - 1; i++) if (bf[i].t <= rt && bf[i + 1].t >= rt) { a = bf[i]; b = bf[i + 1]; break; }
    const k = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
    const nx = lerp(a.x, b.x, k), ny = lerp(a.y, b.y, k);
    if (m.x != null && Math.hypot(nx - m.x, ny - m.y) > .5) m.walk += dt * 10;
    m.x = nx; m.y = ny; m.aim = a.aim + angDiff(a.aim, b.aim) * k; m.orbA += dt * 3.4;
  }
}

// handle for automated tests
window.CLASSES = CLASSES; window.CHAPS = CHAPS; window.WEAPONS = WEAPONS; window.paintGround = paintGround; window.dronePos = dronePos;
// re-draw soldier cards once the 3D view is ready
window.addEventListener('r3d-ready', () => { if (S.scr === 'classes') openClasses(); });
window.__FR = { S, NET, UI, startRun, advanceRoom, UP, setPhase, applyPick, simStep, offerPicks, genRoom, EN, CHAPS, WEAPONS, freshMeta, get W() { return W; }, get H() { return H; }, get META() { return META; }, set META(v) { META = v; metaCache = null; }, metaChanged, bankRun, rollItem };
