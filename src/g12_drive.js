// ===== Build 16: Breakout run. Round 8 of every stage one squadmate drives an open truck up a long road =====
// The others ride in the back and shoot. Solo (or a squad of two) gets an extra machine gunner in the bed.
const DRV_K = 3;
const driveRound = () => !!(S.run && !S.run.hold && S.run.room === 8);
const DRV_SEATS = [[-6, -3], [6, -14], [0, -24]];   // [sideways, forward] in pixels, truck facing forward
// who drives: the host on stage 1, then the next squadmate each stage, skipping anyone who left
function drvOrder() { if (!S.net) return [null]; const r = NET.run || {}; return [S.net === 'host' ? NET.myPeer : r.host, ...(r.seats || []).filter(Boolean)]; }
function drvHere(pid) { if (!S.net) return true; if (pid === NET.myPeer) return true; const m = S.mates.get(pid); return !!(m && m.inGame); }
function drvPeer() { const o = drvOrder(), k = (S.run.stage || 1) - 1; for (let i = 0; i < o.length; i++) { const pid = o[(k + i) % o.length]; if (pid !== undefined && drvHere(pid)) return pid; } return S.net ? NET.myPeer : null; }
const iDrive = () => !S.net || drvPeer() === NET.myPeer;
// riders in seat order: everyone here but the driver
function drvRiders() { if (!S.net) return []; const d = drvPeer(); return drvOrder().filter(pid => pid !== undefined && pid !== d && drvHere(pid)); }
// the truck as this phone sees it: my own if I drive, otherwise the driver's position
function drvTruck() {
  const D = S.drv; if (!D) return null;
  if (iDrive()) { const p = S.me; return p && p.veh === 'run' ? { x: p.x, y: p.y, h: p.hull, mv: p.moving, vp: p.vmhp ? p.vhp / p.vmhp : 1 } : null; }
  const m = S.mates.get(drvPeer()); return m && m.inGame && m.veh === 'run' && m.x != null ? { x: m.x, y: m.y, h: m.aim, mv: true, vp: m.vp != null ? m.vp / 100 : 1 } : null;
}
function seatPos(T, i) { const s = DRV_SEATS[Math.min(i, 2)], c = Math.cos(T.h), n = Math.sin(T.h); return { x: T.x + c * s[1] - n * s[0], y: T.y + n * s[1] + c * s[0] }; }
// a gunner the squad is short of rides along for free
const drvNpc = () => S.drv && drvRiders().length < 2;
function driveSetup() {
  S.drv = null; if (!driveRound()) return;
  const rm = S.rm, r = rng(rm.seed + 4242), n = (window.ARENA && window.ARENA.n) || 1;
  rm.drive = 1;
  rm.obs = rm.obs.filter(o => Math.abs(o.x + o.w / 2 - CXA) > 130);
  // tank traps on the road: the driver weaves between them (always a gap the truck fits through)
  for (let y = H - 330; y > 260; y -= 150 + Math.floor(r() * 80)) {
    const side = r() < .5 ? -1 : 1;
    rm.obs.push({ x: Math.round(CXA + side * (30 + r() * 25) - 15), y, w: 30, h: 30, k: 4 });
    if (r() < .4) rm.obs.push({ x: Math.round(CXA - side * (55 + r() * 20) - 15), y: y - 90, w: 30, h: 30, k: 4 });
  }
  buildNav(rm);
  const d = bfs(rm, [navCell(CXA, 30)]);
  if (d[navCell(CXA, H - 100)] >= 1e9) { rm.obs = rm.obs.filter(o => o.k !== 4); buildNav(rm); }
  // mines buried in the road
  const mines = [], nm = 5 + Math.min(7, S.run.chap);
  for (let i = 0, tries = 0; i < nm && tries < 200; tries++) {
    const x = CXA + (r() - .5) * 140, y = 280 + r() * (H - 680);
    if (solidAt(rm, x, y) || solidAt(rm, x + 14, y) || solidAt(rm, x - 14, y) || mines.some(m => dist2(m.x, m.y, x, y) < 60 * 60)) continue;
    mines.push({ x, y, gone: false }); i++;
  }
  const mhp = Math.round(vehHp() * 1.25 * (1 + .3 * (n - 1)));
  S.drv = { mhp, mines, done: false, wreck: false, seen: false, park: null, npcCd: 0, npcA: -Math.PI / 2, npcShots: 0 };
  const who = iDrive() ? 'You drive' : 'Ride and shoot';
  setTimeout(() => toast('Breakout run! ' + who + '. Get the truck to the gate', 2.6), 60);
}
function drvPlan(n) { S.drvW = { t: 2.5, n }; drvGarrisons(n); }
// enemy squads waiting along both sides of the road
function drvGarrisons(n) {
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), foot = invFoot(lvl);
  for (let y = H - 520; y > 200; y -= 230 + rnd(0, 70)) for (const side of [-1, 1]) {
    if (R() < .25) continue;
    const k = 2 + (R() < .5 ? 1 : 0) + (n > 1 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const x = clamp(side < 0 ? rnd(WALL + 24, CXA - 110) : rnd(CXA + 110, W - WALL - 24), WALL + 20, W - WALL - 20), yy = y + rnd(-50, 50);
      if (!S.rm.block[navCell(x, yy)]) S.spawnQ.push({ t: .3 + i * .1, type: R() < .2 && lvl > 3 ? 'gunner' : foot[Math.floor(R() * foot.length)], x, y: yy, hold: 1 });
    }
  }
}
function driveStart(me) {
  me.ride = false; if (me.veh === 'run') { me.veh = null; me.tankT = 0; }
  if (!S.drv) return;
  if (iDrive()) { me.veh = 'run'; me.tankT = 9999; me.vhp = me.vmhp = S.drv.mhp; me.hull = -Math.PI / 2; me.aim = me.hull; me.x = CXA; me.y = H - 110; me.orbHit = me.orbHit || {}; }
  else { me.ride = true; me.veh = null; me.tankT = 0; const T = { x: CXA, y: H - 110, h: -Math.PI / 2 }, s = seatPos(T, Math.max(0, drvRiders().indexOf(NET.myPeer))); me.x = s.x; me.y = s.y; }
}
// the driver: steer the truck, ram anyone in the way, and keep it in one piece
function updateRun(p, dt, st) {
  const v = (S.phase === 'over' || S.phase === 'win') ? { x: 0, y: 0, m: 0 } : inputVec();
  p.moving = v.m > .12;
  const mk = (1 + .15 * ((META.camp || {}).motor || 0)) * (1 + (metaStats().veh || 0)), spd = 80 * (1 + .08 * ((META.camp || {}).motor || 0));
  if (p.moving) { p.x += v.x * spd * v.m * dt; p.y += v.y * spd * v.m * dt; p.tread = (p.tread || 0) + dt * 90; p.hull = (p.hull == null ? -Math.PI / 2 : p.hull) + angDiff(p.hull == null ? -Math.PI / 2 : p.hull, Math.atan2(v.y, v.x)) * Math.min(1, dt * 5); }
  collideCircle(S.rm, p, 16, false, S.doorOpen);
  p.aim = p.hull;
  const D = S.drv; if (!D) return;
  for (const m of D.mines) if (!m.gone && dist2(m.x, m.y, p.x, p.y) < 19 * 19) { m.gone = true; boom(m.x, m.y, 46); S.shake = 9; sfx('boom'); vehicleHit(p, (38 + 9 * S.run.chap) * (S.run.dmgS || 1)); if (!p.veh) return; }
  for (const e of S.en) if (!e.spawnT && !e.dead && !EN[e.t].fly && dist2(p.x, p.y, e.x, e.y) < (20 + e.r) ** 2 && S.time > (p.orbHit[e.id] || 0)) { p.orbHit[e.id] = S.time + .35; hitEnemy(e, EN[e.t].boss ? 6 : 18 * st.dmg * mk, { x: p.x, y: p.y }); }
  // the bed and the hood take hits too, not only the driver's seat
  const c = Math.cos(p.hull), n = Math.sin(p.hull);
  for (const b of S.eb) { if (b.gone) continue; const dx = b.x - p.x, dy = b.y - p.y, f = dx * c + dy * n, s = -dx * n + dy * c; if (f > -30 && f < 26 && Math.abs(s) < 12 && dx * dx + dy * dy > 18 * 18) { b.gone = true; spark(b.x, b.y, '#ccc'); if (p.iframe <= 0) vehicleHit(p, (EB_KIND[b.k] ? EB_KIND[b.k].dmg : 10) * (S.run.dmgS || 1) * .5); if (!p.veh) return; } }
  // the extra gunner in the bed
  if (drvNpc() && S.phase === 'fight') {
    const sp = seatPos({ x: p.x, y: p.y, h: p.hull }, drvRiders().length), tgt = nearestEnemy(sp.x, sp.y, 330, true);
    if (tgt) D.npcA += angDiff(D.npcA, Math.atan2(tgt.y - sp.y, tgt.x - sp.x)) * Math.min(1, dt * 12);
    D.npcCd -= dt;
    if (tgt && D.npcCd <= 0) { D.npcCd = .13; D.npcShots++; const a = D.npcA + rnd(-.05, .05); addPB({ x: sp.x + Math.cos(a) * 14, y: sp.y + Math.sin(a) * 14, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, life: .7, dmg: 6.5 * st.dmg * mk, r: 3, kind: 'smg', pierce: 0, bounce: 0, real: true, owner: p }); if (S.time - (p.jS || 0) > .07) { p.jS = S.time; sfx('w_bar'); } }
  }
}
// a rider: sit in your seat in the back; your gun fires on its own
function rideTick(p) {
  const D = S.drv; if (!p.ride || !D) { p.ride = false; return false; }
  const T = drvTruck();
  if (T) { D.seen = true; if (T.y <= DOOR_Y + 100) { p.ride = false; p.iframe = 1; return false; } const s = seatPos(T, Math.max(0, drvRiders().indexOf(NET.myPeer))); p.x = s.x; p.y = s.y; return true; }
  if (D.seen || S.time - (S.phaseStart || 0) > 6) { p.ride = false; p.iframe = 1.2; toast(D.done ? 'Everybody out!' : 'The truck is gone! On foot', 1.6); return false; }
  return true;
}
// every phone: mines the truck rolls over go off, and the truck parks at the gate
function driveLocal() {
  const D = S.drv; if (!D) return;
  const me = S.me;
  // squadmates can disagree for a moment about who drives: the one who shouldn't climbs in the back
  if (me && me.veh === 'run' && !iDrive() && !D.park) { me.veh = null; me.tankT = 0; me.ride = true; }
  // the driver left the mission: the next squadmate takes the wheel
  else if (me && me.ride && !me.dn && iDrive() && !D.wreck && !D.park && S.phase === 'fight') { const L = D.last; me.ride = false; me.veh = 'run'; me.tankT = 9999; me.vmhp = D.mhp; me.vhp = Math.max(1, D.mhp * (L ? L.vp : 1)); me.hull = L ? L.h : -Math.PI / 2; me.aim = me.hull; if (L) { me.x = L.x; me.y = L.y; } me.orbHit = me.orbHit || {}; toast('You take the wheel!', 1.6); }
  const T = drvTruck();
  if (T) {
    D.seen = true; D.last = T;
    if (!iDrive()) for (const m of D.mines) if (!m.gone && dist2(m.x, m.y, T.x, T.y) < 21 * 21) { m.gone = true; boom(m.x, m.y, 46); S.shake = Math.max(S.shake, 6); }
    if (iDrive() && T.y <= DOOR_Y + 100 && !D.park) { const p = S.me; D.park = { x: p.x, y: p.y, h: p.hull }; p.veh = null; p.tankT = 0; p.iframe = 1; toast('Made it! Everybody out', 1.6); }
  } else if (D.seen && D.last && D.last.y <= DOOR_Y + 110 && !D.park) D.park = { x: D.last.x, y: D.last.y, h: D.last.h };
}
// the host: keep the ambush coming and decide when the run is over
function drvTick(dt) {
  const D = S.drv; if (!D || D.done || D.wreck) return;
  const T = drvTruck();
  if (!T) {
    if (D.park) { drvDone(); return; }
    D.lost = (D.lost || 0) + dt;
    if (D.seen ? D.lost > 1.5 : S.fightT > 8) { D.wreck = true; S.spawnQ = S.spawnQ.filter(q => q.hold); S.drvW = null; toast('The truck is wrecked! Clear them out on foot', 2.2); }
    return;
  }
  D.lost = 0;
  if (T.y <= DOOR_Y + 100) { drvDone(); return; }
  const W8 = S.drvW; if (!W8) return;
  W8.t -= dt;
  const n = W8.n || 1, cap = 10 + 4 * (n - 1) + Math.min(4, Math.floor(S.run.chap / 3));
  if (W8.t <= 0 && S.en.length < cap) {
    W8.t = rnd(3.2, 4.6) / (1 + .25 * (n - 1));
    const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), foot = invFoot(lvl), k = 2 + (R() < .5 ? 1 : 0), side = R() < .5 ? -1 : 1, pl = playersAlive();
    for (let i = 0; i < k; i++) {
      const x = side < 0 ? rnd(WALL + 20, CXA - 105) : rnd(CXA + 105, W - WALL - 20), y = clamp(T.y - rnd(160, 340), DOOR_Y + 30, H - 60);
      if (!S.rm.block[navCell(x, y)] && !pl.some(p => dist2(p.x, p.y, x, y) < 120 * 120)) S.spawnQ.push({ t: .1 + i * .25, type: foot[Math.floor(R() * foot.length)], x, y });
    }
    // chasers from behind
    if (lvl >= 4 && R() < .35) S.spawnQ.push({ t: .6, type: lvl >= 9 && R() < .4 ? 'acar' : 'moto', x: CXA + rnd(-60, 60), y: clamp(T.y + rnd(260, 360), DOOR_Y + 60, H - 40) });
  }
}
function drvDone() {
  const D = S.drv; D.done = true; toast('Breakout! The truck got through', 2.2); sfx('stageclr');
  S.run.coins = (S.run.coins || 0) + 25 + 9 * S.run.chap; S.spawnQ = []; S.drvW = null;
  for (const e of S.en.slice()) if (!e.dead) killEnemy(e, true);
}
const drvBlocks = () => !!(S.drv && !S.drv.done && !S.drv.wreck);
// test bots: follow the road to the gate and swerve around mines
function drvBot(p) {
  let ax = 0, ay = 0;
  for (const m of S.drv.mines) { if (m.gone) continue; const dy = p.y - m.y, dx = p.x - m.x; if (dy > -10 && dy < 75 && Math.abs(dx) < 34) { ax += (dx >= 0 ? 1 : -1) * 1.6; } }
  const f = S.botPath ? followPath(p, S.botPath, CXA, 20) : { x: 0, y: -1 }, m = Math.hypot(f.x, f.y) || 1;
  return { x: f.x / m + ax, y: f.y / m };
}
