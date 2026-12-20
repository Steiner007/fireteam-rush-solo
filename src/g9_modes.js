// ===== Build 14: more kinds of rounds. Every stage now mixes them up:
// round 3 clears a dark house room by room, round 4 is a sabotage raid (odd stages) or a supply
// convoy escort (even stages), round 5 rides a vehicle, round 7 is the invasion, round 10 the boss.
// Short cutscenes with a quick-time tap pop up now and then. =====
const houseRound = () => !!(S.run && !S.run.hold && S.run.room === 3);
const sabRound = () => !!(S.run && !S.run.hold && S.run.room === 4 && (S.run.stage || 1) % 2 === 1);
const escRound = () => !!(S.run && !S.run.hold && S.run.room === 4 && (S.run.stage || 1) % 2 === 0);
const ESC_K = 2;
function modeArena() { if (invRound()) setArenaTall(INV_K); else if (escRound()) setArenaTall(ESC_K); else if (driveRound()) setArenaTall(DRV_K); }

// ---------- house clearing: dark rooms off a long hallway, enemies waiting inside ----------
function genHouseRoom(seed, chap) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const r = rng(seed * 13 + chap * 211 + attempt * 97 + 3);
    const mid = (GCOLS - 1) / 2, last = GROWS - 1, cells = Array.from({ length: GROWS }, () => Array(GCOLS).fill(0));
    const wl = mid - 2, wr = mid + 2, top = 2, bot = last - 3;
    const zones = [];
    for (const side of [-1, 1]) {
      const wc = side < 0 ? wl : wr, c0 = side < 0 ? 0 : wr + 1, c1 = side < 0 ? wl - 1 : GCOLS - 1;
      for (let rw = top; rw <= bot; rw++) cells[rw][wc] = 5;
      const nR = 3 + (GROWS > 22 ? 1 : 0), span = bot - top + 1, cuts = [top];
      for (let i = 1; i < nR; i++) cuts.push(top + Math.round(i * span / nR));
      cuts.push(bot + 1);
      for (let i = 0; i < nR; i++) {
        const r0 = cuts[i], r1 = cuts[i + 1] - 1;
        if (i > 0) { for (let c = c0; c <= c1; c++) cells[r0][c] = 5; if (r() < .5) cells[r0][c0 + Math.floor(r() * (c1 - c0 + 1))] = 0; }
        // a doorway from the hallway into this room
        const dr = Math.min(r1, r0 + 1 + Math.floor(r() * Math.max(1, r1 - r0 - 1)));
        cells[dr][wc] = 0; if (dr + 1 <= r1 && r() < .6) cells[dr + 1][wc] = 0;
        // a little furniture
        const fc = c0 + Math.floor(r() * (c1 - c0 + 1)), fr = r0 + 1 + Math.floor(r() * Math.max(1, r1 - r0));
        if (fr <= r1 && fc !== c0 && fc !== c1 && cells[fr][fc] === 0) cells[fr][fc] = 2;
        zones.push({ x0: GX0 + c0 * GC, x1: GX0 + (c1 + 1) * GC, y0: GY0 + (r0 + (i > 0 ? 1 : 0)) * GC, y1: GY0 + (r1 + 1) * GC });
      }
    }
    // the far end of the hallway is a room of its own
    zones.push({ x0: GX0 + (wl + 1) * GC, x1: GX0 + wr * GC, y0: GY0 + top * GC, y1: GY0 + (top + 4) * GC });
    const obs = [];
    for (let rw = 0; rw < GROWS; rw++) for (let c = 0; c < GCOLS; c++) if (cells[rw][c]) obs.push({ x: GX0 + c * GC, y: GY0 + rw * GC, w: GC, h: GC, k: cells[rw][c] });
    const rm = { seed, chap, room: 3, g: (chap - 1) * 10 + 3, boss: false, obs, cells, house: true, zones };
    buildNav(rm);
    const dist = bfs(rm, [navCell(SPAWN.x, SPAWN.y)]);
    let ok = dist[navCell(CXA, 48)] < 1e9;
    for (const z of zones) if (dist[navCell((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2)] >= 1e9 && !rm.block[navCell((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2)]) ok = false;
    if (ok) return rm;
  }
  return genRoom(seed, chap, 3);
}
function housePlan(n) {
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1 + 1);
  const pool = ['grunt', 'grunt', 'rusher', 'gunner', 'shield', 'sniper', 'pyro', 'officer', 'medicE', 'sapper', 'smgE', 'smgE', 'dogh', 'heavy'].filter(t => EN[t].from <= lvl + 2);
  let budget = 1.5 * (7 + stg() * .5 + (S.run.chap - 1) * 1.4) * (1 + .5 * (n - 1)) * vetK('budget');
  const Z = S.rm.zones || []; let zi = Math.floor(R() * Math.max(1, Z.length)), i = 0;
  while (budget > 0 && i < 60) {
    const t = pool[Math.floor(R() * pool.length)]; budget -= EN[t].cost;
    const z = Z[zi++ % Math.max(1, Z.length)]; if (!z) break;
    let s = null;
    for (let k = 0; k < 12 && !s; k++) { const x = rnd(z.x0 + 14, z.x1 - 14), y = rnd(z.y0 + 14, z.y1 - 14); if (!S.rm.block[navCell(x, y)] && dist2(x, y, SPAWN.x, SPAWN.y) > 160 * 160) s = { x, y }; }
    if (s) S.spawnQ.push({ t: .3 + i * .04, type: t, x: s.x, y: s.y, hold: 9, nofl: 1 });
    i++;
  }
}
// is this spot lit by someone's flashlight (or right next to a soldier)?
function houseLit(x, y) {
  const ps = []; if (S.me && !S.me.dn) ps.push(S.me); for (const m of S.mates.values()) if (m.inGame && !m.dn && m.x != null) ps.push(m);
  for (const p of ps) {
    const dx = x - p.x, dy = y - p.y, d2 = dx * dx + dy * dy;
    if (d2 < 80 * 80 || (S.fightT > 60 && d2 < 170 * 170)) return true;
    if (d2 < 265 * 265 && Math.abs(angDiff(p.aim != null ? p.aim : -Math.PI / 2, Math.atan2(dy, dx))) < .62 && los(S.rm, p.x, p.y, x, y)) return true;
  }
  return false;
}
function litE(e) { if (e.litT !== S.time) { e.litT = S.time; e.lit = houseLit(e.x, e.y) || e.flash > 0; } return e.lit; }
// the dark: a flashlight cone in front of each soldier, a little glow around them
let dkC = null;
function drawDark(g, T) {
  const w = V.cw, h = V.ch; if (!w || !h) return;
  if (!dkC) dkC = document.createElement('canvas');
  const sc = .5, cw = Math.ceil(w * sc), ch = Math.ceil(h * sc); if (dkC.width !== cw || dkC.height !== ch) { dkC.width = cw; dkC.height = ch; }
  const d = dkC.getContext('2d'); d.setTransform(sc, 0, 0, sc, 0, 0);
  d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, w, h);
  d.fillStyle = S.phase === 'fight' ? 'rgba(3,5,9,.94)' : 'rgba(3,5,9,.5)'; d.fillRect(0, 0, w, h);
  d.globalCompositeOperation = 'destination-out';
  const ps = []; if (S.me && !S.me.dn) ps.push(S.me); for (const m of S.mates.values()) if (m.inGame && !m.dn && m.x != null) ps.push(m);
  for (const p of ps) {
    const a = p.aim != null ? p.aim : -Math.PI / 2, R0 = 265, [cx, cy] = T(p.x, p.y, 1), [ex, ey] = T(p.x + Math.cos(a) * R0, p.y + Math.sin(a) * R0, 1), L = Math.max(20, Math.hypot(ex - cx, ey - cy));
    const gr = d.createRadialGradient(cx, cy, 8, cx, cy, L); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.72, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = gr; d.beginPath(); d.moveTo(cx, cy);
    for (let i = 0; i <= 12; i++) { const b = a - .62 + i * (1.24 / 12), [x, y] = T(p.x + Math.cos(b) * R0, p.y + Math.sin(b) * R0, 1); d.lineTo(x, y); }
    d.closePath(); d.fill();
    const [rx] = T(p.x + 75, p.y, 1), rr = Math.max(10, Math.abs(rx - cx)), g2 = d.createRadialGradient(cx, cy, 0, cx, cy, rr);
    g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g2; d.beginPath(); d.arc(cx, cy, rr, 0, TAU); d.fill();
  }
  // muzzle flashes of enemies you can't see still give them away for a moment
  for (const e of S.en) if (e.flash > 0 || (e.t !== 'rusher' && e.st === 1 && !e.hold)) { const [x, y] = T(e.x, e.y, 1); const g3 = d.createRadialGradient(x, y, 0, x, y, 26); g3.addColorStop(0, 'rgba(0,0,0,.7)'); g3.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g3; d.beginPath(); d.arc(x, y, 26, 0, TAU); d.fill(); }
  d.globalCompositeOperation = 'source-over';
  g.drawImage(dkC, 0, 0, w, h);
}

// ---------- sabotage: three artillery guns to blow up; stand next to one to plant a charge ----------
function sabPlan(n) {
  S.sab = { done: false };
  const spots = [[.22, .2], [.78, .2], [.5, .38]];
  spots.forEach(([fx, fy], i) => {
    let x = W * fx, y = H * fy;
    for (let k = 0; k < 10 && S.rm.block[navCell(x, y)]; k++) { x += rnd(-30, 30); y += rnd(-30, 30); }
    S.spawnQ.push({ t: .4 + i * .1, type: 'arty', x: clamp(x, WALL + 30, W - WALL - 30), y: clamp(y, DOOR_Y + 40, H * .6) });
  });
  setTimeout(() => toast('Sabotage! Stand next to each big gun to plant a charge', 2.6), 60);
}
function artyAI(e, p, toP, dp, dt) {
  e.ang += angDiff(e.ang, toP) * Math.min(1, dt * .8);
  if (e.cd <= 0 && dp < 560) { e.cd = rnd(5.6, 6.8); lobShell(e.x + Math.cos(toP) * 30, e.y + Math.sin(toP) * 30, p.x + rnd(-24, 24), p.y + rnd(-24, 24), 52, 1.5); sfx('boom'); S.shake = Math.max(S.shake, 3); }
  // a charge: stand next to the gun for a couple of seconds
  if (e.bombT > 0) { e.bombT -= dt; if (e.bombT <= 0) { boom(e.x, e.y, 70); S.shake = 10; e.hp -= e.mhp * .8; addNum(e.x, e.y - 30, 'BOOM', '#ffb12b', true); if (e.hp <= 0 && !e.dead) killEnemy(e, true); } return; }
  const near = playersAlive().some(q => dist2(q.x, q.y, e.x, e.y) < (e.r + 30) ** 2);
  e.chg = near ? (e.chg || 0) + dt : Math.max(0, (e.chg || 0) - dt * .5);
  if (e.chg >= 2.2) { e.chg = 0; e.bombT = 2.6; toast('Charge set! Get clear', 1.2); sfx('door'); }
}
function sabTick() {
  if (!S.sab || S.sab.done || S.spawnQ.some(q => q.type === 'arty')) return;
  if (!S.en.some(e => e.t === 'arty' && !e.dead)) { S.sab.done = true; toast('All guns destroyed! The rest are running', 2.2); sfx('stageclr'); S.spawnQ = []; S.wave2 = null; for (const e of S.en.slice()) if (!e.dead) killEnemy(e, true); }
}

// ---------- escort: get the supply truck up the road to the gate ----------
function escSetup() {
  S.esc = null; if (!escRound()) return;
  // keep the road up the middle clear
  S.rm.obs = S.rm.obs.filter(o => Math.abs(o.x + o.w / 2 - CXA) > 50 || o.k === 3);
  buildNav(S.rm);
  const n = (window.ARENA && window.ARENA.n) || 1, mhp = Math.round((650 + S.run.chap * 90) * (1 + .35 * (n - 1)));
  S.esc = { x: CXA, y: H - 140, hp: mhp, mhp, done: false, dead: false, mv: 0 };
  setTimeout(() => toast('Convoy! Keep the supply truck alive to the gate', 2.6), 60);
}
function escPlan(n) { S.escW = { t: 2, n }; }
function escTick(dt) {
  const E = S.esc; if (!E || E.done) return;
  const pl = playersAlive(), foes = S.en.some(e => !e.spawnT && !e.dead && dist2(e.x, e.y, E.x, E.y) < 105 * 105), near = pl.some(p => dist2(p.x, p.y, E.x, E.y) < 230 * 230);
  E.mv = !foes && near ? 1 : 0;
  if (E.mv) E.y -= 30 * dt;
  // bullets and enemies that reach the truck hurt it
  for (const b of S.eb) if (!b.gone && Math.abs(b.x - E.x) < 22 && Math.abs(b.y - E.y) < 40) { E.hp -= (EB_KIND[b.k] ? EB_KIND[b.k].dmg : 10) * (S.run.dmgS || 1) * .45; b.gone = true; }
  for (const e of S.en) if (!e.spawnT && !e.dead && Math.abs(e.x - E.x) < 24 + e.r && Math.abs(e.y - E.y) < 42 + e.r) E.hp -= EN[e.t].touch * (S.run.dmgS || 1) * dt * .6;
  if (E.hp <= 0) { E.hp = 0; E.dead = true; E.done = true; boom(E.x, E.y, 70); S.shake = 10; toast('The supply truck is gone! Clear them out', 2.4); return; }
  if (E.y <= DOOR_Y + 70) { E.done = true; toast('Supplies delivered!', 2.2); sfx('stageclr'); S.run.coins = (S.run.coins || 0) + 20 + 8 * S.run.chap; S.spawnQ = []; S.wave2 = null; for (const e of S.en.slice()) if (!e.dead) killEnemy(e, true); return; }
  // enemies keep coming at the convoy from the sides and from up the road
  const W8 = S.escW; if (!W8) return;
  W8.t -= dt;
  const cap = 8 + 3 * ((W8.n || 1) - 1) + Math.min(3, Math.floor(S.run.chap / 3));
  if (W8.t <= 0 && S.en.length < cap) {
    W8.t = rnd(4.5, 6.5) / (1 + .25 * ((W8.n || 1) - 1));
    const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), foot = invFoot(lvl), k = 2 + (R() < .4 ? 1 : 0), side = [-1, 1, 0][Math.floor(R() * 3)];
    for (let i = 0; i < k; i++) {
      const x = side === 0 ? CXA + rnd(-80, 80) : side < 0 ? WALL + 20 : W - WALL - 20, y = clamp(side === 0 ? E.y - rnd(280, 360) : E.y + rnd(-260, 60), DOOR_Y + 30, H - 60);
      if (!S.rm.block[navCell(x, y)] && !pl.some(p => dist2(p.x, p.y, x, y) < 140 * 140)) S.spawnQ.push({ t: .1 + i * .3, type: foot[Math.floor(R() * foot.length)], x, y });
    }
    if (S.run.chap >= 3 && R() < .18) { const s = R() < .5 ? -1 : 1, y = clamp(E.y - rnd(120, 260), DOOR_Y + 40, H - 80); S.spawnQ.push({ t: .5, type: R() < .5 ? 'acar' : 'moto', x: s < 0 ? WALL + 30 : W - WALL - 30, y }); }
  }
}
function escBot(p) {
  const E = S.esc; if (!E || E.done) return null;
  const d = Math.hypot(E.x - p.x, E.y - 40 - p.y);
  return d > 150 ? { x: E.x - p.x, y: E.y - 40 - p.y } : null;
}
function modeSetup() {
  S.sab = null; S.escW = null;
  if (houseRound()) { S.rm = genHouseRoom(S.run.seed + (S.run.stage || 1) * 7919, S.run.chap); if (S.rm.house) setTimeout(() => toast('House to house! Clear every room. Stay sharp in the dark', 2.6), 60); }
  escSetup(); driveSetup();
}
function modeTick(dt) { sabTick(); escTick(dt); drvTick(dt); }
const modeBlocksClear = () => !!(S.esc && !S.esc.done) || drvBlocks();

// ---------- quick-time cutscenes ----------
const QTE_KINDS = {
  grenade: { h: 'Grenade!', p: 'Tap to throw it back', t: 1.6, taps: 1 },
  ambush: { h: 'Ambush!', p: 'Tap to dive for cover', t: 1.4, taps: 1 },
  wire: { h: 'Barbed wire!', p: 'Tap 3 times to cut through', t: 2.2, taps: 3 },
  ramp: { h: 'Ramp down!', p: 'Tap to jump clear of the boat', t: 1.6, taps: 1 },
  mine: { h: 'Mine under your boot!', p: 'Tap to roll away', t: 1.3, taps: 1 }
};
const Q = { on: false };
function qteFor() {
  if (!S.run || S.run.hold) return null;
  const r = rng(S.run.seed * 3 + (S.run.stage || 1) * 101 + S.run.chap * 17)();
  const st = S.run.stage || 1, rm = S.run.room;
  if (CHAPS[S.run.chap - 1].kind === 'beach' && st === 1 && rm === 1) return 'ramp';
  const pick = [2, 6, 8, 9][Math.floor(r * 4)];
  if (rm !== pick) return null;
  return ['grenade', 'ambush', 'wire', 'mine'][Math.floor(r * 97) % 4];
}
function qteStart() {
  return; // quick-time events are switched off (Jordan didn't like them)
  if (S.harness) return; const k = qteFor(); if (!k || Q.on) return;
  setTimeout(() => qteShow(k), k === 'ramp' ? 500 : 1400);
}
function qteShow(k) {
  if (Q.on || S.phase !== 'fight' || !S.me || S.me.dn) return;
  const D = QTE_KINDS[k], el = $('#qte'); if (!el) return;
  Q.on = true; Q.k = k; Q.left = D.taps; Q.t0 = performance.now(); Q.dur = D.t * 1000;
  if (!S.net) { S.paused = true; S.qtePause = true; }
  el.innerHTML = `<div class="qbar t"></div><div class="qbar b"></div><div class="qbox"><b>${D.h}</b><span>${D.p}</span><button id="qteB"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/></svg><em>${D.taps > 1 ? D.taps : 'TAP'}</em></button></div>`;
  el.classList.add('on'); sfx(k === 'grenade' || k === 'mine' ? 'whistle' : 'door');
  const b = $('#qteB'), ring = b.querySelector('circle');
  const press = ev => { if (ev) ev.preventDefault(); if (!Q.on) return; Q.left--; b.querySelector('em').textContent = Q.left > 0 ? Q.left : '✓'; sfx('pick'); if (Q.left <= 0) qteEnd(true); };
  b.addEventListener('pointerdown', press);
  const tick = () => { if (!Q.on) return; const f = (performance.now() - Q.t0) / Q.dur; ring.style.strokeDashoffset = (276 * Math.min(1, f)).toFixed(1); if (f >= 1) return qteEnd(false); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  if (S.bot) setTimeout(() => { if (Q.on) { if (Math.random() < .6) { Q.left = 0; qteEnd(true); } else qteEnd(false); } }, 400);
}
function qteEnd(ok) {
  if (!Q.on) return; Q.on = false;
  const el = $('#qte'); el.classList.remove('on'); el.innerHTML = '';
  if (S.qtePause) { S.paused = false; S.qtePause = false; }
  const p = S.me; if (!p) return;
  const k = Q.k;
  if (ok) {
    if (k === 'grenade') { const t = nearestEnemy(p.x, p.y, 400, false, true); const x = t ? t.x : p.x, y = t ? t.y : p.y - 160; boom(x, y, 60); if (S.net !== 'guest') for (const e of S.en) if (!e.spawnT && dist2(e.x, e.y, x, y) < 70 * 70) hitEnemy(e, 60 * hpScale(), { boom: 1 }); toast('Thrown back!', 1.2); }
    else if (k === 'ambush' || k === 'mine') { p.iframe = Math.max(p.iframe, 2.5); ring(p.x, p.y, '#9fe3ff', 28); toast(k === 'mine' ? 'Rolled clear!' : 'Took cover!', 1.2); }
    else if (k === 'wire') { p.ult = Math.min(100, (p.ult || 0) + 35); toast('Through the wire! Squad call charged up', 1.4); }
    else if (k === 'ramp') { p.iframe = Math.max(p.iframe, 3); toast('Clear of the boat!', 1.2); }
    msBump('qte', 1);
  } else {
    if (k === 'grenade' || k === 'mine') { boom(p.x, p.y, 40); p.hp = Math.max(1, p.hp - p.mhp * .22); S.shake = 10; toast('Too slow!', 1.2); }
    else if (k === 'ambush' || k === 'ramp') { p.hp = Math.max(1, p.hp - p.mhp * .15); S.shake = 6; toast('Caught in the open!', 1.2); }
    else toast('The wire held', 1.2);
  }
}
