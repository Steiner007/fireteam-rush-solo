// ===== Build 14: invasion rounds. Round 7 of every stage is a big scrolling battlefield, three times
// as tall as a normal round, with almost no cover. Take three points in a row from the bottom up:
// each one is guarded, troops pour in from every side while you hold it, trucks drop off squads,
// tanks roll in, and an enemy boss guards the headquarters at the top. =====
const INV_K = 3, INV_PTS = [.8, .5, .17];
const invRound = () => !!(S.run && !S.run.hold && S.run.room === 7 && !(S.rm && S.rm.boss));
function invBossType() { return (S.run.stage || 1) % 2 ? 'dozer' : 'walker'; }
function genInvRoom(seed, chap) {
  const beach = CHAPS[chap - 1].kind === 'beach', r = rng(seed * 31 + chap * 977 + 7);
  const mid = (GCOLS - 1) / 2, last = GROWS - 1, cells = Array.from({ length: GROWS }, () => Array(GCOLS).fill(0));
  const put = (c, rw, k) => { if (c < 0 || c >= GCOLS || rw < 0 || rw >= GROWS) return; cells[rw][c] = k; cells[rw][GCOLS - 1 - c] = k; };
  const pts = INV_PTS.map(f => ({ x: CXA, y: Math.round(H * f) }));
  // each point: a small sandbag horseshoe, open toward you
  for (const pt of pts) { const cr = Math.round((pt.y - GY0) / GC - .5); put(mid - 3, cr - 1, 1); put(mid - 3, cr, 1); put(mid - 2, cr - 2, 1); }
  // very little cover in between: a few lone sandbags and craters
  for (let i = 0; i < 5; i++) put(1 + Math.floor(r() * (mid - 2)), 3 + Math.floor(r() * (GROWS - 8)), r() < .3 ? 2 : 1);
  if (beach) {
    for (let i = 0; i < 7; i++) put(Math.floor(r() * (mid - 1)), Math.floor(GROWS * .62) + Math.floor(r() * (GROWS * .28)), 4);
    for (let c = 0; c < mid - 2; c++) { put(c, last, 3); if (c < mid - 3) put(c, last - 1, 3); }
  }
  // keep the points themselves clear
  const obs = [];
  for (let rw = 0; rw < GROWS; rw++) for (let c = 0; c < GCOLS; c++) if (cells[rw][c]) {
    const o = { x: GX0 + c * GC, y: GY0 + rw * GC, w: GC, h: GC, k: cells[rw][c] };
    if (pts.some(pt => Math.abs(o.x + o.w / 2 - pt.x) < 40 && Math.abs(o.y + o.h / 2 - pt.y) < 40)) continue;
    obs.push(o);
  }
  const rm = { seed, chap, room: 7, g: (chap - 1) * 10 + 7, boss: false, obs, cells, inv: true, beach, pts, tall: 1 };
  buildNav(rm);
  const d = bfs(rm, [navCell(SPAWN.x, SPAWN.y)]);
  if (d[navCell(CXA, 48)] >= 1e9 || pts.some(pt => d[navCell(pt.x, pt.y)] >= 1e9)) { rm.obs = rm.obs.filter(o => o.k === 1); buildNav(rm); }
  return rm;
}
function invSetup() {
  S.cap = null; S.inv = null;
  if (!invRound()) return;
  S.rm = genInvRoom(S.run.seed + (S.run.stage || 1) * 7919, S.run.chap);
  const P = S.rm.pts;
  S.cap = { pts: P, i: 0, x: P[0].x, y: P[0].y, r: 52, p: 0, need: (S.run.n || 1) > 1 ? 11 : 9, done: false, contested: false, bossUp: false };
  S.capField = bfs(S.rm, [navCell(S.cap.x, S.cap.y)]);
  setTimeout(() => toast(S.rm && S.rm.beach ? 'Invasion! Storm the beach and take 3 points' : 'Invasion! Push up the field and take 3 points', 2.6), 60);
}
// where a group of soldiers comes in: the sides of the field near the point you're fighting for, or from up ahead
function invEdgeSpot(side) {
  const C = S.cap;
  for (let i = 0; i < 14; i++) {
    const x = side === 0 ? rnd(CXA - 90, CXA + 90) : side < 0 ? WALL + 18 : W - WALL - 18;
    const y = side === 0 ? clamp(C.y - rnd(210, 290), DOOR_Y + 30, H - 60) : clamp(C.y + rnd(-230, 150), DOOR_Y + 30, H - 60);
    if (!S.rm.block[navCell(x, y)] && !playersAlive().some(p => dist2(p.x, p.y, x, y) < 150 * 150) && dist2(C.x, C.y, x, y) > 120 * 120) return { x, y };
  }
  return null;
}
const invFoot = lvl => ['grunt', 'grunt', 'rusher', 'gunner', 'shield', 'pyro', 'officer', 'sapper', 'rkt', 'medicE', 'moto', 'storm', 'smg', 'engr', 'smoke'].filter(t => EN[t] && EN[t].from <= lvl + 3);
// the defenders already dug in at each point; they wait until you come close
function invPlan() {
  const n = S.run.n || 1, C = S.cap;
  S.inv = { t: 0, infT: 4, truckT: 8, trucks: 0, tanks: 0, n, active: false };
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), foot = invFoot(lvl);
  const near = (pt, k, i) => { const a = (i / k) * TAU + rnd(-.3, .3), d = rnd(40, 95); return { x: clamp(pt.x + Math.cos(a) * d * 1.4, WALL + 20, W - WALL - 20), y: pt.y + Math.sin(a) * d * .8 - 20 }; };
  C.pts.forEach((pt, pi) => {
    const k = 2 + pi + (n - 1) * 2 + Math.floor(S.run.chap / 4);
    for (let i = 0; i < k; i++) { const s = near(pt, k, i); if (S.rm.block[navCell(s.x, s.y)]) continue; S.spawnQ.push({ t: .3 + i * .05, type: foot[Math.floor(R() * foot.length)], x: s.x, y: s.y, hold: pi + 1 }); }
    if (pi === 1) { S.spawnQ.push({ t: .5, type: 'heavy', x: pt.x, y: pt.y - 50, hold: 2, elite: 1 }); if (S.run.chap >= 2) S.spawnQ.push({ t: .6, type: 'panzer', x: pt.x + 70, y: pt.y - 80, hold: 2 }); }
    if (pi === 2) S.spawnQ.push({ t: .6, type: invBossType(), x: pt.x, y: pt.y - 60, hold: 3, mk: n > 1 ? .36 : .24 });
  });
}
function invTick(dt) {
  const C = S.cap, I = S.inv; if (!C || !I || C.done) return;
  I.t += dt;
  const last = C.i >= C.pts.length - 1;
  const pl = playersAlive(), inZ = pl.filter(p => dist2(p.x, p.y, C.x, C.y) < C.r * C.r).length;
  const near = pl.some(p => dist2(p.x, p.y, C.x, C.y) < 330 * 330);
  const foes = S.en.filter(e => !e.spawnT && !EN[e.t].fly && dist2(e.x, e.y, C.x, C.y) < (C.r + e.r) ** 2).length;
  C.bossUp = last && S.en.some(e => EN[e.t].boss && !e.dead);
  C.contested = inZ > 0 && (foes > 0 || C.bossUp);
  // enemies in the ring slow the capture; the HQ can't be taken while its boss is still up
  if (inZ && !C.bossUp) { C.p = Math.min(1, C.p + dt / C.need * (1 + .3 * (inZ - 1)) * (foes ? .5 : 1)); I.held = (I.held || 0) + dt; }
  if (C.p >= 1) return last ? invCaptured() : invPointTaken();
  if (!near) return;
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), cap = (I.n > 1 ? 7 : 6) + 3 * (I.n - 1) + Math.min(2, Math.floor(S.run.chap / 4));
  const foot = invFoot(lvl);
  // infantry from every side
  I.infT -= dt;
  if (I.infT <= 0 && S.en.length < cap) {
    I.infT = (I.n > 1 ? rnd(6, 8) : rnd(8, 10)) * (C.bossUp ? (I.n > 1 ? 1.6 : 2.1) : 1) / (1 + .25 * (I.n - 1)) / (S.run.vet ? 1.15 : 1);
    const side = [-1, 1, 0][Math.floor(R() * 3)], k = 2 + (R() < .35 + S.run.chap * .02 + (I.n - 1) * .3 ? 1 : 0);
    for (let i = 0; i < k; i++) { const s = invEdgeSpot(side); if (s) S.spawnQ.push({ t: .1 + i * .35, type: foot[Math.floor(R() * foot.length)], x: s.x, y: s.y }); }
  }
  // troop trucks drive in from the sides and drop off a squad
  I.truckT -= dt;
  if (I.truckT <= 0 && !(C.bossUp && I.n < 2) && S.en.length < cap - 1 && I.trucks < 1 + C.i + Math.min(2, Math.floor(S.run.chap / 4)) + (I.n > 1 ? 1 : 0)) {
    I.truckT = rnd(10, 13);
    const side = R() < .5 ? -1 : 1, kind = S.run.chap >= 3 && R() < .4 && EN.htrack ? 'htrack' : 'truck';
    for (let i = 0; i < 10; i++) {
      const y = clamp(C.y + rnd(-200, 60), DOOR_Y + 40, H - 80), x = side < 0 ? WALL + 26 : W - WALL - 26;
      if (S.rm.block[navCell(x, y)] || playersAlive().some(p => Math.abs(p.y - y) < 40)) continue;
      const e = spawnEnemy(kind, x, y, true); e.side = side; e.ang = side < 0 ? 0 : Math.PI; e.dest = side < 0 ? rnd(W * .2, W * .34) : rnd(W * .66, W * .8);
      I.trucks++; sfx('tank'); toast(kind === 'htrack' ? 'Halftrack coming in!' : 'Trucks coming in!', 1); break;
    }
  }
  // a tank rolls in once you start taking each point after the first
  const wantTanks = (C.i >= 1 && C.p > .4 ? 1 : 0) + (C.i >= 1 && C.p > .75 && (S.run.chap >= 6 || I.n > 1) ? 1 : 0);
  if (I.tanks < wantTanks) { I.tanks++; S.spawnQ.push({ t: .4, type: 'panzer', x: CXA + rnd(-60, 60), y: clamp(C.y - 250, DOOR_Y + 40, H) }); toast('Enemy tank!', 1.4); sfx('bosshorn'); }
}
// a point is taken: the attackers around it fall back, and your squad gets patched up for the push
function invPointTaken() {
  const C = S.cap;
  for (const e of S.en.slice()) if (!e.dead && !e.hold && !EN[e.t].boss && dist2(e.x, e.y, C.x, C.y) < 300 * 300) killEnemy(e, true);
  S.spawnQ = S.spawnQ.filter(q => q.hold);
  invNext(C.i + 1);
}
function invNext(i) {
  const C = S.cap; if (i <= C.i || i >= C.pts.length) return;
  C.i = i; statAdd('points'); C.p = 0; C.x = C.pts[i].x; C.y = C.pts[i].y; C.contested = false;
  if (S.inv) { S.inv.tanks = 0; S.inv.infT = 3; S.inv.truckT = 7; }
  S.capField = bfs(S.rm, [navCell(C.x, C.y)]);
  const me = S.me; if (me && !me.dn) me.hp = Math.min(me.mhp, me.hp + me.mhp * (S.run.n > 1 ? .3 : .45));
  toast(i === C.pts.length - 1 ? 'Point taken! Last push: the HQ' : 'Point taken! Push up to the next one', 2.2); sfx('stageclr'); S.shake = 5;
}
function invCaptured() {
  const C = S.cap; C.done = true; C.p = 1;
  toast('HQ taken! The enemy is falling back', 2.4); sfx('stageclr'); S.shake = 6;
  S.spawnQ = []; S.wave2 = null;
  for (const e of S.en.slice()) if (!e.dead) killEnemy(e, true);
  msBump('stage', 0);
}
// enemy behavior for the invasion's vehicles
function invEnemy(e, p, toP, dp, dt, slow) {
  const d = EN[e.t];
  if (e.t === 'truck') {
    if (e.st === 0) { // drive in
      const dir = e.side < 0 ? 1 : -1, nx = e.x + dir * d.spd * dt;
      if ((dir > 0 ? nx >= e.dest : nx <= e.dest) || solidAt(S.rm, nx + dir * 30, e.y, true)) { e.st = 1; e.stT = .6; }
      else e.x = nx;
      e.ang = dir > 0 ? 0 : Math.PI;
    } else if (e.st === 1 && e.stT <= 0) { // drop the tailgate: a squad jumps out
      e.st = 2;
      const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), squad = ['grunt', 'grunt', lvl >= 5 ? 'shield' : 'rusher'];
      if (S.run.chap >= 3) squad.push(lvl >= 11 ? 'pyro' : lvl >= 3 ? 'gunner' : 'grunt');
      squad.forEach((t, i) => { const a = Math.PI / 2 + (i - squad.length / 2) * .5, x = e.x - (e.side < 0 ? 1 : -1) * 30 + Math.cos(a) * 18, y = e.y + Math.sin(a) * 26; if (!solidAt(S.rm, x, y, true)) S.spawnQ.push({ t: i * .25, type: t, x, y }); });
    }
    return true;
  }
  if (e.t === 'medicE') { // field medic: patches up wounded soldiers, keeps clear of you
    let pat = null, bd = 1e12;
    for (const o of S.en) if (o !== e && !o.dead && !o.spawnT && !EN[o.t].boss && o.hp < o.mhp * .85 && o.t !== 'truck' && o.t !== 'panzer') { const dd = dist2(o.x, o.y, e.x, e.y); if (dd < bd) { bd = dd; pat = o; } }
    if (pat && bd > 34 * 34) e.ang = steer(e, pat.x, pat.y, d.spd * slow, dt);
    else if (!pat && dp < 220) e.ang = steer(e, e.x - Math.cos(toP) * 60, e.y - Math.sin(toP) * 60, d.spd * slow, dt);
    else if (!pat) e.ang = steer(e, p.x, p.y, d.spd * .6 * slow, dt);
    if (pat && bd <= 50 * 50 && e.cd <= 0) { e.cd = 2.8; pat.hp = Math.min(pat.mhp, pat.hp + pat.mhp * .3); ring(pat.x, pat.y, '#6fdc4e', 20); }
    else if (!pat && e.cd <= 0 && dp < 300) { e.cd = rnd(2.2, 3); shootEB(e.x, e.y, toP + rnd(-.08, .08), 150, 0); sfx('eshot'); }
    return true;
  }
  if (e.t === 'sapper') { // sapper: runs in, drops a demolition charge at your feet, then runs off
    if (e.st === 0) { e.ang = steer(e, flankX(e, p, toP, dp), flankY(e, p, toP, dp), d.spd * slow, dt); if (dp < 58 && e.cd <= 0) { e.st = 1; e.stT = 1.4; e.cd = 5; lobShell(e.x, e.y, e.x + Math.cos(toP) * 20, e.y + Math.sin(toP) * 20, 48, 1.15); } }
    else { e.ang = steer(e, e.x - Math.cos(toP) * 80, e.y - Math.sin(toP) * 80, d.spd * 1.1 * slow, dt); if (e.stT <= 0) e.st = 0; }
    return true;
  }
  if (e.t === 'rkt') { // rocket trooper: kneels, aims, fires a slow rocket that hits vehicles very hard
    if (e.st === 1) { e.ang = toP; if (e.stT <= 0) { e.st = 0; shootEB(e.x + Math.cos(toP) * 14, e.y + Math.sin(toP) * 14, toP, 175, 5); sfx('rocket'); } return true; }
    const want = p.tankT > 0 ? 160 : 230;
    if (dp > want + 60 || !los(S.rm, e.x, e.y, p.x, p.y)) e.ang = steer(e, p.x, p.y, d.spd * slow, dt);
    else if (dp < want - 60) e.ang = steer(e, e.x - Math.cos(toP) * 50, e.y - Math.sin(toP) * 50, d.spd * slow, dt);
    else e.ang = toP;
    if (e.cd <= 0 && dp < 340 && los(S.rm, e.x, e.y, p.x, p.y)) { e.cd = rnd(3.6, 4.6); e.st = 1; e.stT = .9; }
    return true;
  }
  if (e.t === 'moto') { // motorcycle scout: circles you fast while the sidecar gunner fires bursts
    e.orb = (e.orb == null ? Math.atan2(e.y - p.y, e.x - p.x) : e.orb) + dt * (e.id % 2 ? 1 : -1) * 1.1;
    const tx = clamp(p.x + Math.cos(e.orb) * 150, WALL + 30, W - WALL - 30), ty = clamp(p.y + Math.sin(e.orb) * 150, DOOR_Y + 30, H - WALL - 30);
    e.ang = steer(e, tx, ty, d.spd * slow, dt);
    if (e.cd <= 0 && dp < 300) { e.cd = rnd(2, 2.6); e.bn = 3; e.bT = 0; }
    if (e.bn > 0) { e.bT -= dt; if (e.bT <= 0) { e.bT = .12; e.bn--; shootEB(e.x, e.y, toP + rnd(-.1, .1), 165, 0); sfx('emg'); } }
    return true;
  }
  if (e.t === 'panzer') {
    e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 1.5);
    if (dp > 170) steer(e, p.x, p.y, d.spd * slow, dt);
    if (e.st === 1) { if (e.stT <= 0) { e.st = 0; } }
    else if (e.cd <= 0) { e.cd = rnd(3.6, 4.6); e.st = 1; e.stT = .5; lobShell(e.x, e.y, p.x + rnd(-20, 20), p.y + rnd(-20, 20), 40, 1.2); sfx('tank'); }
    return true;
  }
  const sight = los(S.rm, e.x, e.y, p.x, p.y);
  if (e.t === 'smgE' || e.t === 'para') { // stormtrooper and paratrooper: rush in close, then spray a burst
    if (dp > 115 || !sight) e.ang = steer(e, flankX(e, p, toP, dp), flankY(e, p, toP, dp), d.spd * slow, dt);
    else { e.ang = toP; e.x += Math.cos(toP + Math.PI / 2) * Math.sin(S.time * 1.3 + e.id) * 24 * dt; }
    if (e.cd <= 0 && sight && dp < 250) { e.cd = rnd(2.2, 2.9); e.bn = 4; e.bT = .25; }
    if (e.bn > 0) { e.bT -= dt; if (e.bT <= 0) { e.bT = .1; e.bn--; shootEB(e.x + Math.cos(toP) * 12, e.y + Math.sin(toP) * 12, toP + rnd(-.16, .16), 170, 0); sfx('emg'); } }
    return true;
  }
  if (e.t === 'dogh') { // dog handler: lets two dogs loose when he sees you, then hangs back with a pistol
    if (!e.dogs && sight && dp < 320) { e.dogs = 1; sfx('bark'); for (let i = 0; i < 2; i++) { const a = toP + (i ? .6 : -.6); S.spawnQ.push({ t: .15 + i * .2, type: 'rusher', x: e.x + Math.cos(a) * 18, y: e.y + Math.sin(a) * 18 }); } }
    if (dp < 190) e.ang = steer(e, e.x - Math.cos(toP) * 60, e.y - Math.sin(toP) * 60, d.spd * slow, dt);
    else if (dp > 280 || !sight) e.ang = steer(e, p.x, p.y, d.spd * slow, dt); else e.ang = toP;
    if (e.cd <= 0 && sight && dp < 300) { e.cd = rnd(1.8, 2.4); shootEB(e.x, e.y, toP + rnd(-.06, .06), 155, 0); sfx('eshot'); }
    return true;
  }
  if (e.t === 'engr') { // combat engineer: digs in a machine-gun nest once, then fights with a pistol
    if (!e.built) {
      if (e.st !== 1) { e.ang = steer(e, p.x, p.y, d.spd * slow, dt); if (dp < 260 && sight) { e.st = 1; e.stT = 2.4; sfx('door'); } }
      else if (e.stT <= 0) { e.built = 1; e.st = 0; const x = e.x + Math.cos(toP) * 22, y = e.y + Math.sin(toP) * 22; if (!solidAt(S.rm, x, y, true) && S.en.filter(o => o.t === 'turret').length < 3) { S.spawnQ.push({ t: .05, type: 'turret', x, y }); toast('Engineer built an MG nest!', 1.2); } }
      else e.ang = toP;
      return true;
    }
    if (dp > 220 || !sight) e.ang = steer(e, p.x, p.y, d.spd * slow, dt); else e.ang = toP;
    if (e.cd <= 0 && sight && dp < 300) { e.cd = rnd(1.9, 2.5); shootEB(e.x, e.y, toP + rnd(-.06, .06), 150, 0); sfx('eshot'); }
    return true;
  }
  if (e.t === 'acar') { // armored car: keeps its distance, slides side to side and rakes you with its machine gun
    const want = 210, side = e.id % 2 ? 1 : -1;
    if (dp > want + 50 || !sight) e.ang = steer(e, p.x, p.y, d.spd * slow, dt);
    else if (dp < want - 60) e.ang = steer(e, e.x - Math.cos(toP) * 60, e.y - Math.sin(toP) * 60, d.spd * slow, dt);
    else { const tx = clamp(e.x + Math.cos(toP + Math.PI / 2 * side) * 60, WALL + 30, W - WALL - 30), ty = clamp(e.y + Math.sin(toP + Math.PI / 2 * side) * 60, DOOR_Y + 30, H - WALL - 30); e.ang = steer(e, tx, ty, d.spd * .6 * slow, dt); if (S.time % 6 < dt) e.id += 0; }
    if (e.cd <= 0 && sight && dp < 330) { e.cd = rnd(2.4, 3); e.bn = 5; e.bT = .2; }
    if (e.bn > 0) { e.bT -= dt; if (e.bT <= 0) { e.bT = .09; e.bn--; shootEB(e.x + Math.cos(toP) * 18, e.y + Math.sin(toP) * 18, toP + rnd(-.09, .09), 185, 1); sfx('emg'); } }
    return true;
  }
  if (e.t === 'flak') { // flak gun: lobs a spread of airburst shells around you
    e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 2);
    if (e.cd <= 0 && dp < 420) { e.cd = rnd(3.8, 4.6); for (let i = 0; i < 3; i++) { const a = R() * TAU, r0 = i ? rnd(30, 70) : 0; lobShell(e.x, e.y, p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0, 30, 1 + i * .25); } sfx('boom'); }
    return true;
  }
  if (e.t === 'htrack') { // halftrack: drives in, drops off a squad, then fights with its machine gun
    if (e.side != null && e.st === 0) { const dir = e.side < 0 ? 1 : -1, nx = e.x + dir * 70 * dt; if ((dir > 0 ? nx >= e.dest : nx <= e.dest) || solidAt(S.rm, nx + dir * 30, e.y, true)) { e.st = 3; } else e.x = nx; e.ang = dir > 0 ? 0 : Math.PI; return true; }
    if (!e.unloaded && (e.st === 3 || e.hp < e.mhp * .6 || (e.side == null && dp < 260))) {
      e.unloaded = 1; const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), squad = ['smgE', 'grunt', lvl >= 6 ? 'rkt' : 'grunt'];
      squad.forEach((t, i) => { const a = e.ang + Math.PI + (i - 1) * .7, x = e.x + Math.cos(a) * 30, y = e.y + Math.sin(a) * 30; if (!solidAt(S.rm, x, y, true)) S.spawnQ.push({ t: i * .25, type: t, x, y }); });
    }
    e.st = 0;
    if (dp > 240 || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
    e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 1.6);
    if (e.cd <= 0 && sight && dp < 340) { e.cd = rnd(2.6, 3.2); e.bn = 6; e.bT = .2; }
    if (e.bn > 0) { e.bT -= dt; if (e.bT <= 0) { e.bT = .09; e.bn--; shootEB(e.x + Math.cos(toP) * 22, e.y + Math.sin(toP) * 22, toP + rnd(-.1, .1), 180, 1); sfx('emg'); } }
    return true;
  }
  return false;
}
// paratroopers drop in around you partway through some rounds
function paraTick() {
  if (S.paraDone || !S.run || S.run.hold || S.rm.boss || S.rm.inv || S.rm.house || S.phase !== 'fight' || (S.fightT || 0) < 7) return;
  S.paraDone = true;
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1);
  if (lvl < 7 || S.run.room < 3 || R() > .3) return;
  const pl = playersAlive(); if (!pl.length) return;
  const n = 3 + ((S.run.n || 1) - 1) * 2 + (lvl >= 15 ? 1 : 0);
  toast('Paratroopers!', 1.3); sfx('dive');
  for (let i = 0; i < n; i++) { const p = pl[i % pl.length], a = R() * TAU, d = rnd(110, 170), x = clamp(p.x + Math.cos(a) * d, WALL + 20, W - WALL - 20), y = clamp(p.y + Math.sin(a) * d, DOOR_Y + 30, H - 40); if (!S.rm.block[navCell(x, y)]) S.spawnQ.push({ t: .2 + i * .25, type: 'para', x, y, drop: 1 }); }
}
// what the bot does in an invasion: get into the ring and hold it
function invBot(p) {
  const C = S.cap; if (!C || C.done || !S.capField) return null;
  if (C.bossUp) { const b = S.en.find(e => EN[e.t].boss && !e.dead && !e.spawnT); if (b) { const w0 = wpOf(p), r0 = w0.lob ? 260 : w0.melee ? w0.bs * w0.life * .8 + 8 : w0.bs * w0.life * .85, dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy); return d > r0 * .75 + b.r ? { x: dx, y: dy } : { x: -dy * .4, y: dx * .4 }; } }
  if (dist2(p.x, p.y, C.x, C.y) > (C.r * .55) ** 2) return followPath(p, S.capField, C.x, C.y);
  // in the ring: only step out of the way of shells, otherwise hold still and shoot
  const w = wpOf(p), reach = w.lob ? 260 : w.melee ? w.bs * w.life * .8 + 8 : w.bs * w.life * .85;
  if (reach < 140) { const t = nearestEnemy(C.x, C.y, C.r + 90, true); if (t && Math.hypot(t.x - p.x, t.y - p.y) > reach * .8 + t.r) return { x: t.x - p.x, y: t.y - p.y }; }
  for (const h of S.hz) if (dist2(h.x, h.y, p.x, p.y) < (h.r + 14) ** 2) return { x: p.x - h.x, y: p.y - h.y };
  return { x: 0, y: 0 };
}
