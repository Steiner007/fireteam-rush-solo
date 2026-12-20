// ===== game state and simulation =====
const S = {
  scr: 'menu', net: null, run: null, rm: null, phase: 'idle', me: null, mates: new Map(),
  en: [], eb: [], pb: [], hz: [], fx: [], nums: [], cos: [], gren: [], spawnQ: [],
  nextId: 1, time: 0, shake: 0, paused: false, pk: 0, myPk: 0, rid: 0, doorOpen: false, fade: 0, fadeDir: 0,
  flow: null, flowT: 0, waveT: 0, wave2: null, ebId: 1, hzId: 1, tally: {}, burns: {}, slows: {}, bot: false, trans: null
};
const nPlayers = () => S.net ? 1 + [...S.mates.values()].filter(m => m.inGame).length : 1;
// in Short levels each stage counts as about two, so difficulty still climbs to the same top
const stg = () => ((S.run.stage || 1) - 1) * (S.run.hold ? 3 : S.run.short ? 2.25 : 1);
const gRoom = () => ((S.run.chap - 1) * 10 + Math.floor(stg())) * 10 + S.run.room;
// Veteran: tougher, harder-hitting, more of them, better pay
const VET = { hp: 1.25, dmg: 1.22, budget: 1.15, coins: 1.5, xp: 1.5 };
const vetK = k => S.run && S.run.vet ? VET[k] : 1;
// each chapter starts tougher than the last, and gets harder stage by stage
// Hold the Line keeps getting harder: enemies gain health and hit harder every 10 waves
const holdK = (h, d) => { if (!S.run.hold) return 1; const k = (S.run.stage || 1) - 1; return h ? 1 + .3 * k + .02 * k * k : 1 + .15 * k; };
function hpScale() { const n = S.run.n || 1; return holdK(1) * 1.08 * (1 + (S.run.chap - 1) * .36 + stg() * .07 + (S.run.room - 1) * .03) * (1 + .55 * (n - 1)) * vetK('hp'); }
function dmgScale() { const n = S.run.n || 1; return holdK(0) * 1.15 * (1 + .12 * (n - 1)) * (1 + (S.run.chap - 1) * .3 + stg() * .04 + (S.run.room - 1) * .01) * vetK('dmg'); }
const MZ = {};
const mstat = p => p === S.me ? metaStats() : MZ;

// ---------- players ----------
function newPlayer(cls) {
  const c = CLASSES[cls], m = metaStats(), sq = m.sqHp || 0; // single player: you lead the squad, so squad skills always count
  const hp = Math.round(c.hp + (m.hp || 0) + sq);
  return { tankT: 0, cls, wp: myWeapon(), x: SPAWN.x, y: SPAWN.y, r: 11, hp, mhp: hp, picks: [], up: {}, aim: -Math.PI / 2, fireCd: .3, moving: false, iframe: 0, dn: false, shieldCd: 0, droneCd: 1, fragCd: 2, orbA: 0, shots: 0, walk: 0, orbHit: {}, healAcc: 0, pets: [], furyN: 0, lungeCd: 2, mortCd: 3, airCd: 6, thornHit: {} };
}
const wpOf = p => { const w = WEAPONS[p.wp] || WEAPONS[CLASSES[p.cls] ? CLASSES[p.cls].sig : 'garand'] || WEAPONS.garand; return p.ride && w.melee ? WEAPONS.carbine : w; };
function pst(p) {
  const c = CLASSES[p.cls], u = p.up, w = wpOf(p), m = mstat(p), sq = m.sqAtk || 0;
  return {
    dmg: (1 + .15 * (u.dmg || 0) + .06 * (u.vet || 0)) * (1 + (m.atk || 0) + sq) * (S.rallyT > S.time ? 1.6 : 1), rate: w.rate * (1 + .13 * (u.rate || 0) + .08 * (u.quick || 0)) * (1 + (m.rate || 0)) * (w.melee ? 1 + .04 * (p.furyN || 0) : 1),
    crit: .12 * (u.crit || 0) + .08 * (u.scope || 0) + (m.crit || 0) + (p.cls === 'rifle' ? .1 : 0), critD: 2 + (m.critd || 0) + (p.cls === 'sniper' ? .3 : 0),
    melee: (1 + .3 * (u.blade || 0)) * (1 + (m.melee || 0)), reach: (1 + .15 * (u.blade || 0)) * (1 + (m.reach || 0)), range: 1 + .3 * (u.scope || 0) + (m.reach || 0) * .5,
    close: 1 + (m.close || 0), long: 1 + (m.long || 0), boom: (1 + .3 * (u.demo || 0)) * (1 + (m.boom || 0)), pet: (1 + (m.pet || 0)) * (p.cls === 'handler' ? 1.1 : 1) * (u.pack ? 1.5 : 1),
    pierce: (w.pierce || 0) + (u.pierce || 0) + (p.cls === 'sniper' ? 1 : 0), bossDmg: 1 + (m.bossDmg || 0),
    bounce: u.bounce || 0, spd: c.spd * (S.rallyT > S.time ? 1.25 : 1) * (1 + .12 * (u.speed || 0) + .08 * (u.quick || 0)) * (1 + (m.spd || 0) + (w.spdB || 0) + (p.cls === 'ranger' ? .08 : 0)), dodge: Math.min(.7, .12 * (u.dodge || 0) + (m.dodge || 0) + (p.reflexT > S.time ? .25 * (u.reflex || 0) : 0)),
    armor: Math.min(.6, (m.armor || 0) + (p.cls === 'guard' ? .2 : 0)), regen: (m.regen || 0) + 1.2 * (u.regen || 0), guard: m.guard || 0
  };
}
const UPC_TAGS = ['gun', 'tank', 'boom', 'melee', 'long', 'close', 'sup', 'gen', 'combo'];
function upCode(picks) { const c = Array(9).fill(0); for (const id of picks) { const u = UP[id]; if (!u || id === 'cash' || id === 'heal') continue; const i = UPC_TAGS.indexOf(u.tag || 'gen'); if (i >= 0) c[i] = Math.min(3, c[i] + 1); } return c.reduce((a, v, i) => a | (v << (i * 2)), 0); }
function applyPick(p, id, silent) {
  p.picks.push(id); p.up[id] = (p.up[id] || 0) + 1; p.upc = upCode(p.picks);
  if (id === 'hp') { p.mhp += 20; p.hp += 20; }
  if (id === 'heal') p.hp = Math.min(p.mhp, p.hp + p.mhp * .45);
  if (id === 'shield') p.shieldCd = 0;
  if (id === 'cash' && !silent && S.run && p === S.me) S.run.coins = (S.run.coins || 0) + 15 + 5 * S.run.chap;
  if (UP[id] && UP[id].tag === 'combo' && !silent) msBump('combo', 1);
  if (!silent) sfx(UP[id] && UP[id].tag === 'combo' ? 'combo' : 'pick');
}
function offerPicks(p) {
  const comboOk = u => !u.req || Object.entries(u.req).every(([k, v]) => (p.up[k] || 0) >= v);
  const pool = UPS.filter(u => !u.filler && (p.up[u.id] || 0) < u.max && (!u.only || (u.only === 'melee' ? !!wpOf(p).melee : u.only === 'nomelee' ? !wpOf(p).melee && !wpOf(p).lob : STY[p.wp] === u.only)) && !(u.id === 'heal' && p.hp > p.mhp * .7) && comboOk(u));
  // once most upgrades are maxed, fill the choices with steady extras
  for (const f of ['vet', 'cash', 'heal']) if (pool.length < 3 && !pool.find(u => u.id === f)) pool.push(UP[f]);
  // upgrades that fit your gun or soldier, or that you already lean into, come up more often
  const w = wpOf(p), mine = { [STY[p.wp] || 'gun']: 1, [(CLASSES[p.cls] || {}).sty || '-']: 1 }, lean = {};
  for (const id of p.picks) { const t = (UP[id] || {}).tag; if (t) lean[t] = (lean[t] || 0) + 1; }
  const wt = u => { const t = u.tag; if (!t) return 1; let k = 1 + (mine[t] ? 3.2 : 0) + Math.min(2, (lean[t] || 0) * .35); if (w.melee && (t === 'gun' || t === 'long')) k *= .25; if (w.lob && (t === 'gun' || t === 'long' || t === 'melee')) k *= .4; if (t === 'gun' && !w.melee && !w.lob) k *= 1.2; return k; };
  const out = [];
  // a combo you've earned is always one of the three
  const ci = pool.findIndex(u => u.req); if (ci >= 0) out.push(pool.splice(ci, 1)[0].id);
  while (out.length < 3 && pool.length) {
    let x = R() * pool.reduce((a, u) => a + wt(u), 0), i = 0;
    while (i < pool.length - 1 && x > wt(pool[i])) { x -= wt(pool[i]); i++; }
    out.push(pool.splice(i, 1)[0].id);
  }
  return out;
}
function playersAlive() {
  const out = [];
  if (S.me && !S.me.dn) out.push(S.me);
  for (const m of S.mates.values()) if (m.inGame && !m.dn && m.x != null) out.push(m);
  return out;
}

// ---------- input ----------
const IN = { jx: 0, jy: 0, active: false, ox: 0, oy: 0, px: 0, py: 0, id: null, keys: {} };
function inputVec() {
  let x = IN.jx, y = IN.jy;
  const k = IN.keys;
  if (k.ArrowLeft || k.a) x -= 1; if (k.ArrowRight || k.d) x += 1; if (k.ArrowUp || k.w) y -= 1; if (k.ArrowDown || k.s) y += 1;
  if (S.bot) { const b = botInput(); x = b.x; y = b.y; }
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  return { x, y, m: Math.min(1, m) };
}

// ---------- targeting ----------
function nearestEnemy(x, y, maxD, needLos, any) {
  let best = null, bd = maxD * maxD, bestL = null, bdl = maxD * maxD;
  const dark = !any && S.rm && S.rm.house;
  for (const e of S.en) {
    if (e.spawnT > 0 || e.dead) continue;
    if (dark && !litE(e)) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
    if (needLos && d < bdl && los(S.rm, x, y, e.x, e.y)) { bdl = d; bestL = e; }
  }
  return needLos ? (bestL || best) : best;
}

// ---------- my player ----------
function updateMe(dt) {
  const p = S.me; if (!p) return;
  const st = pst(p);
  p.iframe = Math.max(0, p.iframe - dt);
  driveLocal(); const riding = rideTick(p);
  if (p.dn) return;
  if (p.tankT > 0) { if (p.veh === 'jeep') updateJeep(p, dt, st); else if (p.veh === 'run') updateRun(p, dt, st); else updateTank(p, dt, st); featTick(p, dt); if (p.tankT > 0 && S.time > (p.vtT || 0)) for (const e of S.en) { if (e.spawnT > 0) continue; if (dist2(p.x, p.y, e.x, e.y) < (19 + e.r - 3) ** 2) { p.vtT = S.time + .5; hurtMe(EN[e.t].touch * (S.run.dmgS || 1), e.x, e.y); break; } } return; }
  if (riding) p.dashT = 0;
  if (p.dashT > 0) { // bayonet charge
    p.dashT -= dt; p.x += Math.cos(p.dashA) * 520 * dt; p.y += Math.sin(p.dashA) * 520 * dt; p.aim = p.dashA; p.moving = true; p.walk += dt * 20;
    collideCircle(S.rm, p, p.r, false, S.doorOpen);
    if (p.dashT <= 0) {
      ring(p.x, p.y, '#ffffff', 30); sfx('w_shovel'); S.shake = Math.max(S.shake, 3);
      for (const e of S.en) if (!e.spawnT && dist2(p.x, p.y, e.x, e.y) < (34 + e.r) ** 2) { hitEnemy(e, 34 * st.dmg * st.melee * p.up.lunge, { melee: 1, x: p.x, y: p.y, crit: st.crit, critD: st.critD, bossDmg: st.bossDmg }); if (!EN[e.t].boss && S.net !== 'guest') { const a = Math.atan2(e.y - p.y, e.x - p.x); e.x += Math.cos(a) * 14; e.y += Math.sin(a) * 14; } }
    }
    sideWeapons(p, dt, st); updatePets(p, dt, st);
    return;
  }
  const v = (S.phase === 'over' || S.phase === 'win' || S.fadeDir || riding) ? { x: 0, y: 0, m: 0 } : inputVec();
  const wasMoving = p.moving;
  p.moving = v.m > .12;
  if (p.moving) {
    p.x += v.x * st.spd * dt; p.y += v.y * st.spd * dt; p.walk += dt * 10;
    const ta = Math.atan2(v.y, v.x); p.aim += angDiff(p.aim, ta) * Math.min(1, dt * 14);
  }
  if (!riding) collideCircle(S.rm, p, p.r, false, S.doorOpen);
  if (!p.moving && wasMoving) p.fireCd = Math.max(p.fireCd, .1);
  // auto fire when standing still
  p.fireCd -= dt;
  const tgt = S.phase === 'fight' ? nearestEnemy(p.x, p.y, 1e4, true) : null;
  // melee swings whenever someone is in reach, even on the move; guns fire only when you stand still
  const wm = wpOf(p), inReach = wm.melee && tgt && dist2(tgt.x, tgt.y, p.x, p.y) < (wm.bs * wm.life * st.reach + 10 + tgt.r) ** 2;
  if (tgt && (wm.melee ? inReach || !p.moving : !p.moving)) {
    const ta = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    p.aim += angDiff(p.aim, ta) * Math.min(1, dt * 20);
    if (p.fireCd <= 0 && Math.abs(angDiff(p.aim, ta)) < .5 && (!wm.melee || inReach)) { fireVolley(p, p.aim, true); p.shots++; p.fireCd = Math.max(p.fireCd + 1 / st.rate, -.05); if (p.up.dual) p.dualT = .09; }
  }
  if (p.dualT > 0) { p.dualT -= dt; if (p.dualT <= 0 && tgt && (!p.moving || inReach)) { fireVolley(p, p.aim + .05, true); if (p.up.storm && !p.stormed) { p.stormed = 1; p.dualT = .09; } else p.stormed = 0; } }
  sideWeapons(p, dt, st);
  if (p.fireCd < 0 && !tgt) p.fireCd = 0;
  // medic heal (self) and auras from medic squadmates
  const c = CLASSES[p.cls];
  let heal = c.heal || 0;
  for (const m of S.mates.values()) if (m.inGame && !m.dn && m.cls === 'medic' && dist2(m.x, m.y, p.x, p.y) < 95 * 95) heal += CLASSES.medic.aura;
  heal += st.regen;
  if (heal && p.hp < p.mhp && S.phase === 'fight') { p.hp = Math.min(p.mhp, p.hp + heal * dt); }
  // shield, drones, frags, blades
  if (p.up.shield) p.shieldCd = Math.max(0, p.shieldCd - dt);
  if (p.up.drone && S.phase === 'fight') {
    p.droneCd -= dt;
    if (p.droneCd <= 0) {
      p.droneCd = .85;
      for (let i = 0; i < p.up.drone; i++) {
        const dp = dronePos(p, i), e = nearestEnemy(dp.x, dp.y, 320);
        if (e) { const a = Math.atan2(e.y - dp.y, e.x - dp.x); addPB({ x: dp.x, y: dp.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 1, dmg: 9 * st.dmg, r: 3, kind: 'smg', pierce: 0, bounce: 0, real: true }); }
      }
    }
  }
  if (p.up.frag && S.phase === 'fight') {
    p.fragCd -= dt;
    if (p.fragCd <= 0) {
      p.fragCd = 4;
      for (let i = 0; i < p.up.frag; i++) {
        const cand = S.en.filter(e => !e.spawnT && dist2(e.x, e.y, p.x, p.y) < 280 * 280);
        if (cand.length) { const e = cand[Math.floor(R() * cand.length)]; S.gren.push({ x0: p.x, y0: p.y, x1: e.x + rnd(-10, 10), y1: e.y + rnd(-10, 10), t: 0, T: .7, real: true, dmg: 30 * st.dmg }); }
      }
    }
  }
  p.orbA += dt * 3.4;
  if (p.up.orb && S.phase === 'fight') {
    const n = p.up.orb * 2;
    for (let i = 0; i < n; i++) {
      const a = p.orbA + i * TAU / n, ox = p.x + Math.cos(a) * 44, oy = p.y + Math.sin(a) * 44;
      for (const e of S.en) {
        if (e.spawnT > 0) continue;
        if (dist2(ox, oy, e.x, e.y) < (e.r + 9) ** 2 && S.time > (p.orbHit[e.id] || 0)) { p.orbHit[e.id] = S.time + .35; hitEnemy(e, 9 * st.dmg, { x: ox, y: oy }); }
      }
    }
  }
  styleExtras(p, dt, st);
  updatePets(p, dt, st);
  featTick(p, dt);
  // touching enemies
  for (const e of S.en) {
    if (e.spawnT > 0) continue;
    if (dist2(p.x, p.y, e.x, e.y) < (p.r + e.r - 3) ** 2) {
      hurtMe(EN[e.t].touch * (S.run.dmgS || 1), e.x, e.y);
      if (p.up.thorns && S.time > (p.thornHit[e.id] || 0)) { p.thornHit[e.id] = S.time + .5; hitEnemy(e, 25 * p.up.thorns * st.dmg, { x: p.x, y: p.y }); }
    }
  }
}
// bayonet charge, mortar team and air strikes
function styleExtras(p, dt, st) {
  if (S.phase !== 'fight') return;
  const u = p.up;
  if (u.lunge) {
    p.lungeCd -= dt;
    if (p.lungeCd <= 0) {
      const e = nearestEnemy(p.x, p.y, 150, true);
      if (e && !EN[e.t].fly) { p.lungeCd = u.lunge > 1 ? 2.8 : 4; p.dashA = Math.atan2(e.y - p.y, e.x - p.x); p.dashT = Math.min(.28, Math.max(.08, (Math.sqrt(dist2(p.x, p.y, e.x, e.y)) - e.r - 8) / 520)); p.iframe = Math.max(p.iframe, .35); }
      else p.lungeCd = .3;
    }
  }
  if (u.mortar) {
    p.mortCd -= dt;
    if (p.mortCd <= 0) {
      p.mortCd = u.mortar > 1 ? 3.5 : 5;
      let best = null, bn = 0;
      for (const e of S.en) { if (e.spawnT || EN[e.t].fly) continue; let n = 0; for (const o of S.en) if (dist2(o.x, o.y, e.x, e.y) < 60 * 60) n++; if (n > bn) { bn = n; best = e; } }
      if (best) for (let k = 0; k < (u.carpet ? 3 : 1); k++) S.gren.push({ x0: p.x, y0: p.y + 20, x1: clamp(best.x + (k ? rnd(-45, 45) : 0), WALL, W - WALL), y1: clamp(best.y + (k ? rnd(-45, 45) : 0), DOOR_Y, H - WALL), t: 0, T: 1 + k * .15, real: true, dmg: 36 * st.dmg * st.pet, splash: 60 });
    }
  }
  if (u.air) {
    p.airCd -= dt;
    if (p.airCd <= 0 && S.en.some(e => !e.spawnT)) {
      p.airCd = 12;
      const c = S.en.filter(e => !e.spawnT); const e = c[Math.floor(R() * c.length)], a = R() * TAU;
      toast('Air strike!', 1); sfx('bosshorn');
      for (let i = 0; i < 6; i++) { const k = (i - 2.5) * 34; S.gren.push({ x0: clamp(e.x + Math.cos(a) * k, WALL, W - WALL), y0: -60, x1: clamp(e.x + Math.cos(a) * k, WALL, W - WALL), y1: clamp(e.y + Math.sin(a) * k, DOOR_Y, H - WALL), t: 0, T: .55 + i * .12, real: true, dmg: 45 * st.dmg * st.pet, splash: 46 }); }
    }
  }
}
// dogs and a squadmate that fight beside you
function updatePets(p, dt, st) {
  const want = [];
  for (let i = 0; i < Math.min(5, (p.up.dog || 0) + (p.cls === 'handler' ? 1 : 0) + (p.up.pack ? 2 : 0)); i++) want.push('dog');
  if (p.up.buddy) want.push('gi');
  while (p.pets.length < want.length) { const t = want[p.pets.length]; p.pets.push({ t, x: p.x - 20, y: p.y + 16, a: -Math.PI / 2, cd: .5, st: 0, mv: 0 }); }
  const fight = S.phase === 'fight';
  p.pets.forEach((q, i) => {
    const hx = p.x + (i % 2 ? 22 : -22), hy = p.y + 18 + (i >> 1) * 14;
    q.cd -= dt; q.st = 0;
    let tx = hx, ty = hy, spd = 120;
    if (q.t === 'dog') {
      const e = fight ? nearestEnemy(q.x, q.y, 340, false) : null;
      if (e && !EN[e.t].fly && dist2(e.x, e.y, p.x, p.y) < 400 * 400) {
        tx = e.x; ty = e.y; spd = 175;
        if (dist2(q.x, q.y, e.x, e.y) < (e.r + 14) ** 2) { tx = q.x; ty = q.y; q.a = Math.atan2(e.y - q.y, e.x - q.x); q.st = 1; if (q.cd <= 0) { q.cd = .55; hitEnemy(e, 11 * st.dmg * st.pet, { pet: 1, x: q.x, y: q.y, crit: st.crit, critD: st.critD, bossDmg: st.bossDmg }); sfx('bite'); } }
      }
    } else {
      const e = fight ? nearestEnemy(q.x, q.y, 380, true) : null;
      if (e) { q.a = Math.atan2(e.y - q.y, e.x - q.x); if (q.cd <= 0) { q.cd = .42; q.shots = (q.shots || 0) + 1; addPB({ x: q.x + Math.cos(q.a) * 12, y: q.y + Math.sin(q.a) * 12, vx: Math.cos(q.a) * 450, vy: Math.sin(q.a) * 450, life: 1.1, dmg: 8 * st.dmg * st.pet, r: 3, kind: 'b', pierce: 0, bounce: 0, real: true, owner: p }); sfx('w_carbine'); } }
    }
    const dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy);
    q.mv = d > 6 ? 1 : 0;
    if (d > 6) { const k = Math.min(d, spd * (d > 120 ? 1.5 : 1) * dt) / d; q.x += dx * k; q.y += dy * k; if (q.st !== 1 && !(q.t === 'gi' && fight && nearestEnemy(q.x, q.y, 380, true))) q.a = Math.atan2(dy, dx); }
    q.x = clamp(q.x, WALL + 6, W - WALL - 6); q.y = clamp(q.y, DOOR_Y + 6, H - WALL - 6);
  });
}
function sideWeapons(p, dt, st) {
  if (S.phase !== 'fight') return;
  if (p.up.sniper) {
    p.snCd = (p.snCd == null ? 1 : p.snCd) - dt;
    if (p.snCd <= 0) { const e = nearestEnemy(p.x, p.y, 1e4, true); if (e) { p.snCd = p.up.sniper > 1 ? 1.05 : 1.5; const a = Math.atan2(e.y - p.y, e.x - p.x); addPB({ x: p.x, y: p.y - 4, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, life: 1.1, dmg: 32 * st.dmg, r: 3, kind: 'snipe', pierce: 3, bounce: 0, real: true, crit: st.crit, owner: p }); sfx('sniper'); } }
  }
  if (p.up.launcher) {
    p.rkCd = (p.rkCd == null ? 1.5 : p.rkCd) - dt;
    if (p.rkCd <= 0) { const e = nearestEnemy(p.x, p.y, 1e4, true); if (e) { p.rkCd = p.up.launcher > 1 ? 1.4 : 2; const a = Math.atan2(e.y - p.y, e.x - p.x); addPB({ x: p.x, y: p.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, life: 2.4, dmg: 22 * st.dmg, r: 5, kind: 'rocket', pierce: 0, bounce: 0, splash: 46, sdmg: 18 * st.dmg, real: true, crit: st.crit, owner: p }); sfx('rocket'); } }
  }
}
// tank: no damage taken, big cannon, runs bots over
function updateTank(p, dt, st) {
  p.tankT -= dt;
  const v = (S.phase === 'over' || S.phase === 'win') ? { x: 0, y: 0, m: 0 } : inputVec();
  p.moving = v.m > .12;
  if (p.moving) { p.x += v.x * 88 * dt; p.y += v.y * 88 * dt; p.tread = (p.tread || 0) + dt * 60; p.hull = (p.hull == null ? p.aim : p.hull) + angDiff(p.hull == null ? p.aim : p.hull, Math.atan2(v.y, v.x)) * Math.min(1, dt * 6); }
  collideCircle(S.rm, p, 16, false, S.doorOpen);
  const tgt = S.phase === 'fight' ? nearestEnemy(p.x, p.y, 1e4, true) : null;
  if (tgt) p.aim += angDiff(p.aim, Math.atan2(tgt.y - p.y, tgt.x - p.x)) * Math.min(1, dt * 8);
  p.tankCd = (p.tankCd || 0) - dt;
  if (tgt && p.tankCd <= 0) { p.tankCd = .7; p.shots++; const a = p.aim; addPB({ x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, life: 2, dmg: 34 * st.dmg * (1 + (metaStats().veh || 0)), r: 6, kind: 'rocket', pierce: 0, bounce: 0, splash: 56, sdmg: 30 * st.dmg * (1 + (metaStats().veh || 0)), real: true, owner: p }); muzzle(p, a); S.shake = Math.max(S.shake, 2); sfx('boom'); }
  for (const e of S.en) if (!e.spawnT && dist2(p.x, p.y, e.x, e.y) < (20 + e.r) ** 2 && S.time > (p.orbHit[e.id] || 0)) { p.orbHit[e.id] = S.time + .25; hitEnemy(e, EN[e.t].boss ? 8 : 16 * st.dmg, { x: p.x, y: p.y }); }
  if (p.tankT <= 0) { p.tankT = 0; p.veh = null; boom(p.x, p.y, 30); toast('Tank call-in is over. On foot again!', 1.2); p.iframe = 1; }
}
function dronePos(p, i) { const a = S.time * 1.6 + i * Math.PI; return { x: p.x + Math.cos(a) * 26, y: p.y - 22 + Math.sin(a) * 8 }; }

function hurtMe(d, sx, sy, soft, ap) {
  const p = S.me; if (!p || p.dn || p.iframe > 0 || S.phase === 'over' || S.phase === 'win') return;
  const st = pst(p);
  if (st.dodge && R() < st.dodge) { p.iframe = .35; addNum(p.x, p.y - 18, 'Dodge', '#9fe3ff'); return; }
  if (p.tankT > 0) { vehicleHit(p, d * (ap ? 2.5 : 1)); return; }
  if (p.ride) d *= .7; // the truck's side rails take some of it
  if (p.up.shield && p.shieldCd <= 0) { p.shieldCd = 8; p.iframe = .5; ring(p.x, p.y, '#7fd4ff', 26); sfx('shield'); return; }
  if (p.up.riot && sx != null && Math.abs(angDiff(p.aim, Math.atan2(sy - p.y, sx - p.x))) < 1.1 && R() < (p.up.fortress && !p.moving ? .6 : .3)) { p.iframe = .2; spark(p.x + Math.cos(p.aim) * 14, p.y + Math.sin(p.aim) * 14, '#cfd6dc'); sfx('clank'); return; }
  const still = !p.moving, cw = wpOf(p);
  if (cw.melee) d *= .82; else if (STY[p.wp] === 'close') d *= .85;
  d *= (1 - .15 * (p.up.plate || 0)) * (1 - st.armor) * (still && p.up.digin ? (p.up.fortress ? .4 : .65) : 1) * (still && p.cls === 'guard' ? .85 : 1) * (still ? 1 - Math.min(.3, st.guard) : 1);
  p.hp -= d; statAdd('taken', d); if (S.sst) S.sst.tk += d; if (S.rst) S.rst.tk += d; p.iframe = soft ? .15 : .6; S.shake = Math.max(S.shake, soft ? 2 : 6); sfx('hurt');
  addNum(p.x, p.y - 18, '-' + Math.round(d), '#ff5a4a');
  if (sx != null) { const a = Math.atan2(p.y - sy, p.x - sx); p.x += Math.cos(a) * 6; p.y += Math.sin(a) * 6; }
  if (p.up.reflex) p.reflexT = S.time + 1.2;
  if (p.hp <= 0 && p.up.second && !p.secUsed) { p.secUsed = 1; p.hp = Math.round(p.mhp * .3); p.iframe = 1.5; ring(p.x, p.y, '#ffe14d', 30); addNum(p.x, p.y - 26, 'Second wind!', '#ffe14d', true); sfx('shield'); }
  if (p.hp <= 0) { p.hp = 0; p.dn = true; burst(p.x, p.y, '#888', 20); onMeDown(); }
}

// ---------- my shooting ----------
function fireVolley(p, ang, real) {
  const u = p.up, dirs = [[0, 1]];
  if ((u.diag || 0) >= 1) dirs.push([.7, .8], [-.7, .8]);
  if ((u.diag || 0) >= 2) dirs.push([.35, .8], [-.35, .8]);
  if (u.side) dirs.push([Math.PI / 2, .8], [-Math.PI / 2, .8]);
  if (u.rear) dirs.push([Math.PI, .8]);
  const nf = 1 + (u.front || 0);
  for (const [off, f] of dirs) {
    const n = off === 0 ? nf : 1;
    for (let i = 0; i < n; i++) shot(p, ang + off, (i - (n - 1) / 2) * 9, f, real);
  }
  if (real) sfx('w_' + (p.ride && WEAPONS[p.wp] && WEAPONS[p.wp].melee ? 'carbine' : (p.wp || 'garand')));
  muzzle(p, ang);
  if (real && u.deadeye) p.deadN = (p.deadN || 0) + 1;
}
function shot(p, a, lat, f, real) {
  const w = wpOf(p), st = real ? pst(p) : { dmg: 1, crit: 0, critD: 2, pierce: w.pierce || 0, bounce: 0, bossDmg: 1 };
  const ox = p.x + Math.cos(a) * 16 - Math.sin(a) * lat, oy = p.y + Math.sin(a) * 16 + Math.cos(a) * lat;
  const isFlame = !!w.burn;
  const base = { real, crit: st.crit, critD: st.critD, bossDmg: st.bossDmg, bounce: st.bounce, owner: p, fire: !!p.up.fire || isFlame, freeze: !!p.up.freeze, boom: !!p.up.boom };
  const kb = (w.kb || 0) + (p.cls === 'breach' ? 70 : 0), u = p.up;
  if (real && u.deadeye && (p.deadN || 0) % 4 === 3) { base.crit = 1; base.deadeye = 1; }
  if (u.dragon && w.pel) base.fire = true;
  base.ox = p.x; base.oy = p.y; base.close = st.close; base.long = st.long; base.pointb = u.pointb || 0; base.longshot = u.longshot || 0;
  if (w.melee) { // a swing: short slashes fanned out in an arc, each enemy is hit once per swing
    const n = (w.arc + 2 * (u.cleave || 0)) * (u.whirl ? 2 : 1), spr = u.whirl ? TAU * (1 - 1 / ((w.arc + 2 * (u.cleave || 0)) * 2)) : w.spread * (1 + .3 * (u.cleave || 0)), hit = new Set(), mx = p.x + Math.cos(a) * 6, my = p.y + Math.sin(a) * 6;
    for (let k = 0; k < n; k++) {
      const aa = a + (k / (n - 1) - .5) * spr, b = Object.assign({ x: mx, y: my, vx: Math.cos(aa) * w.bs, vy: Math.sin(aa) * w.bs, life: w.life * st.reach, dmg: w.dmg * st.dmg * st.melee * f, r: 7, kind: 'slash', pierce: 99, kb, freeze: base.freeze || p.wp === 'shovel' }, base);
      addPB(b); b.hit = hit;
    }
    return;
  }
  if (w.lob) { // grenades: thrown at the target's distance, burst on landing
    const tg = nearestEnemy(p.x, p.y, 1e4, false), dd = tg ? clamp(Math.hypot(tg.x - p.x, tg.y - p.y), 60, 320) : 160;
    const x1 = clamp(p.x + Math.cos(a) * dd + lat, WALL, W - WALL), y1 = clamp(p.y + Math.sin(a) * dd, DOOR_Y, H - WALL);
    S.gren.push({ x0: p.x, y0: p.y, x1, y1, t: 0, T: .5, real, dmg: w.sdmg * st.dmg * f * (p.cls === 'rocket' ? 1.3 : 1), splash: w.splash * (p.cls === 'rocket' ? 1.3 : 1), mine: real });
    return;
  }
  if (w.pel) {
    const np = w.pel + 2 * (u.buck || 0);
    for (let k = 0; k < np; k++) {
      const aa = a + (k / (np - 1) - .5) * w.spread * (1 + .12 * (u.buck || 0)) + rnd(-.04, .04), sp = w.bs * rnd(.88, 1.08);
      addPB(Object.assign({ x: ox, y: oy, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: w.life * rnd(.9, 1.1) * st.range, dmg: w.dmg * st.dmg * f, r: 3, kind: 'pel', pierce: st.pierce, kb }, base));
    }
  } else if (isFlame) {
    for (let k = 0; k < 2 + (u.buck || 0); k++) {
      const aa = a + rnd(-.16, .16), sp = w.bs * rnd(.85, 1.1);
      addPB(Object.assign({ x: ox, y: oy, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: w.life * rnd(.85, 1.1) * (st.range * .5 + st.reach * .5), dmg: w.dmg * st.dmg * f, r: 5, kind: 'flame', pierce: 99, kb }, base));
    }
  } else {
    const kind = w.splash ? 'rocket' : w.dmg >= 30 ? 'snipe' : w.spread ? 'smg' : 'b';
    const aa = a + (w.spread ? rnd(-w.spread, w.spread) * .5 : 0);
    const big = p.cls === 'rocket' ? 1.3 : 1;
    addPB(Object.assign({ x: ox, y: oy, vx: Math.cos(aa) * w.bs, vy: Math.sin(aa) * w.bs, life: w.life * st.range * (base.deadeye ? 1.4 : 1), dmg: w.dmg * st.dmg * f, r: kind === 'rocket' ? 5 : 3, kind, pierce: base.deadeye ? 99 : st.pierce, splash: w.splash ? w.splash * big : 0, sdmg: w.sdmg ? w.sdmg * st.dmg * big : 0, kb }, base));
  }
}
function addPB(b) {
  // weapon upgrades from Build 15: bank shots off walls and cover, shots through cover
  if (b.real && S.me && (!b.owner || b.owner === S.me) && b.kind !== 'slash' && b.kind !== 'flame' && b.kind !== 'rocket') { const u = S.me.up; b.wb = (u.wallb || 0) + (b.kind === 'pel' ? (u.ricpel || 0) : 0); if (u.thru) b.thru = 1; }
  b.hit = b.pierce || b.bounce || b.wb ? new Set() : null; b.age = 0; (b.real === false ? S.cos : S.pb).push(b); }
// other players' shots: just for show, no damage
function updateCosmetic(dt) {
  const out = [];
  for (const b of S.cos) {
    b.age += dt; b.life -= dt;
    if (b.kind === 'flame') { b.vx *= 1 - dt * 2.2; b.vy *= 1 - dt * 2.2; b.r += dt * 18; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    let dead = b.life <= 0 || solidAt(S.rm, b.x, b.y);
    if (!dead && b.kind !== 'flame') for (const e of S.en) if (!e.spawnT && dist2(b.x, b.y, e.x, e.y) < (e.r + b.r) ** 2) { if (b.kind === 'rocket') boom(b.x, b.y, 40); else spark(b.x, b.y); if (!(b.pierce > 0)) { dead = true; break; } }
    else if (dead && b.kind === 'rocket') boom(b.x, b.y, 40);
    if (!dead) out.push(b);
  }
  S.cos = out.length > 300 ? out.slice(-300) : out;
  if (S.net) updateMates(dt);
  // pickups (only you see yours)
  const p = S.me; if (!p || p.dn) return;
  S.drops = (S.drops || []).filter(d => {
    d.t += dt; if (d.t > 12) return false;
    if (dist2(d.x, d.y, p.x, p.y) < 22 * 22) { p.tankT = 8; p.veh = 'tank'; p.vhp = p.vmhp = Math.round(vehHp() * .55); toast('Tank!', 1); sfx('door'); ring(p.x, p.y, '#ffd65a', 26); return false; }
    return true;
  });
}
function maybeDrop(x, y) { if (S.phase === 'fight' && R() < .035 && !(S.me && S.me.tankT > 0)) (S.drops = S.drops || []).push({ x, y, t: 0 }); }


function updatePB(dt) {
  const out = [];
  for (const b of S.pb) {
    b.age += dt; b.life -= dt;
    if (b.kind === 'flame') { b.vx *= 1 - dt * 2.2; b.vy *= 1 - dt * 2.2; b.r += dt * 18; }
    if (b.kind === 'rocket' && R() < .7) S.fx.push({ k: 'smoke', x: b.x, y: b.y, vx: rnd(-10, 10), vy: rnd(-10, 10), t: 0, T: .5, r: 4 });
    b.x += b.vx * dt; b.y += b.vy * dt;
    let dead = b.life <= 0;
    if (!dead && b.wb > 0) { // bank shot: bounce off the arena walls and cover
      const hx = b.x < WALL + 2 || b.x > W - WALL - 2, hy = b.y < WALL + 8 || b.y > H - WALL - 2, so = !b.thru && solidAt(S.rm, b.x, b.y);
      if (hx || hy || so) {
        const px = b.x - b.vx * dt, py = b.y - b.vy * dt;
        if (so) { if (!solidAt(S.rm, px, b.y)) { b.vx = -b.vx; b.x = px; } else if (!solidAt(S.rm, b.x, py)) { b.vy = -b.vy; b.y = py; } else { b.vx = -b.vx; b.vy = -b.vy; b.x = px; b.y = py; } }
        else { if (hx) { b.vx = -b.vx; b.x = clamp(b.x, WALL + 2, W - WALL - 2); } if (hy) { b.vy = -b.vy; b.y = clamp(b.y, WALL + 8, H - WALL - 2); } }
        b.wb--; b.life = Math.max(b.life, .3); b.dmg *= 1.1; if (b.hit) b.hit.clear(); spark(b.x, b.y, '#ffe08a');
      }
    }
    if (!dead && b.kind === 'slash' && S.me && S.me.up.parry && b.real) for (const eb of S.eb) if (!eb.gone && dist2(eb.x, eb.y, b.x, b.y) < (b.r + 10) ** 2) { eb.gone = true; spark(eb.x, eb.y, '#9fe3ff'); }
    if (!dead && b.kind !== 'slash' && !b.thru && solidAt(S.rm, b.x, b.y)) { dead = true; if (b.kind === 'rocket') explode(b, b.x, b.y); else if (b.kind !== 'flame') spark(b.x, b.y); }
    if (!dead) for (const e of S.en) {
      if (e.spawnT > 0 || e.dead || (b.hit && b.hit.has(e.id))) continue;
      if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.r) ** 2) {
        // a shield trooper's shield stops shots from the front until it breaks; blades, fire and blasts get past
        if (e.t === 'shield' && e.shp > 0 && b.kind !== 'rocket' && b.kind !== 'flame' && b.kind !== 'slash' && Math.abs(angDiff(e.ang || 0, Math.atan2(b.y - e.y, b.x - e.x))) < 1.15) {
          spark(b.x, b.y, '#cfd6dc'); if (S.time - (e.clT || 0) > .08) { e.clT = S.time; sfx('clank'); }
          if (b.real && S.net !== 'guest') { e.shp -= b.dmg; if (e.shp <= 0) { burst(e.x, e.y, '#9aa3ab', 16); addNum(e.x, e.y - 20, 'Shield broken', '#cfd6dc'); sfx('shbreak'); } }
          if (b.bounce > 0 && b.hit) { b.hit.add(e.id); b.vx = -b.vx; b.vy = -b.vy; b.bounce--; continue; }
          dead = true; break;
        }
        if (b.real) {
          let dm = b.dmg;
          if (b.ox != null && b.kind !== 'rocket') {
            const od = Math.hypot(e.x - b.ox, e.y - b.oy);
            if (od < 100) dm *= (1 + .4 * b.pointb) * (b.kind === 'pel' || b.kind === 'flame' || b.kind === 'smg' ? b.close : 1);
            if (od > 150 && b.kind !== 'slash') dm *= (1 + Math.min(1, (od - 150) / 200) * .3 * b.longshot) * (b.kind === 'snipe' || b.kind === 'b' ? b.long : 1);
          }
          if (EN[e.t].boss && !e.foot && !EN[e.t].fly && b.kind !== 'flame') { const ba = Math.atan2(b.vy, b.vx); if (Math.abs(angDiff(ba, e.ang || 0)) < .95) { dm *= 1.6; if (S.time - (e.wkT || 0) > .5) { e.wkT = S.time; addNum(e.x, e.y - e.r - 14, 'Weak spot!', '#ffd65a', true); } } }
          if (b.owner && b.owner.up && b.owner.up.dragon && (e.burnT > 0 || (S.burns && S.burns[e.id])) && (b.kind === 'pel' || b.kind === 'flame')) dm *= 1.5;
          hitEnemy(e, dm, b);
          if (b.kind === 'slash' && b.owner === S.me && S.me) {
            const me = S.me;
            if (me.cls === 'ranger' && !me.dn) me.hp = Math.min(me.mhp, me.hp + 1);
            if ((e.dead || (e.predHp != null && e.predHp <= 0)) && !e._furied) { e._furied = 1; msBump('melee', 1); if (me.up.fury) me.furyN = Math.min(8 * me.up.fury, (me.furyN || 0) + 1); }
          }
          if (b.fire) addBurn(e, (b.owner && b.owner.wp === 'flamer' ? WEAPONS.flamer.burn : 4) * (b.owner && b.owner.cls === 'flame' ? 1.5 : 1));
          if (b.freeze) addSlow(e);
          if (b.kb && !EN[e.t].boss && S.net !== 'guest') { const l = Math.hypot(b.vx, b.vy) || 1; e.x += b.vx / l * b.kb * .06; e.y += b.vy / l * b.kb * .06; }
          if (b.boom && b.kind !== 'rocket') explode({ splash: 30, sdmg: b.dmg * .5, real: true }, b.x, b.y, true);
        }
        if (b.kind === 'rocket') { explode(b, b.x, b.y); dead = true; break; }
        if (b.kind !== 'flame' && b.kind !== 'slash') spark(b.x, b.y);
        if (b.hit) b.hit.add(e.id);
        if (b.pierce > 0) { b.pierce--; continue; }
        if (b.bounce > 0) {
          b.bounce--;
          let nb = null, nd = 160 * 160;
          for (const o of S.en) if (o !== e && !o.spawnT && !b.hit.has(o.id)) { const d = dist2(b.x, b.y, o.x, o.y); if (d < nd) { nd = d; nb = o; } }
          if (nb) { const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(nb.y - b.y, nb.x - b.x); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.life = Math.max(b.life, .6); continue; }
        }
        if (b.kind !== 'flame') { dead = true; break; }
      }
    }
    if (!dead) out.push(b);
  }
  S.pb = out;
  // grenades
  const g2 = [];
  for (const g of S.gren) {
    g.t += dt;
    if (g.t >= g.T) explode({ splash: g.splash || 52, sdmg: g.dmg, real: g.real, sub: g.sub, mine: g.mine !== false }, g.x1, g.y1, !!g.sub, !g.sub); else g2.push(g);
  }
  S.gren = g2;
}
function explode(b, x, y, small, big) {
  const mine = b.real && b.mine !== false && S.me, u = mine ? S.me.up : {}, bm = mine && !b.sub ? (1 + .3 * (u.demo || 0)) * (1 + (metaStats().boom || 0)) : 1;
  const r = (b.splash || 40) * (b.sub ? 1 : Math.sqrt(bm));
  if (mine && u.cluster && !b.sub && !small) for (let i = 0; i < 3; i++) { const a = R() * TAU, d = rnd(30, 60); S.gren.push({ x0: x, y0: y, x1: clamp(x + Math.cos(a) * d, WALL, W - WALL), y1: clamp(y + Math.sin(a) * d, DOOR_Y, H - WALL), t: 0, T: .35, real: true, dmg: (b.sdmg || 15) * .35, splash: 26, sub: 1 }); }
  if (bm !== 1) b = Object.assign({}, b, { sdmg: (b.sdmg || 15) * bm });
  boom(x, y, r, small);
  S.shake = Math.max(S.shake, small ? 1.5 : big ? 5 : 3.5);
  if (!small) sfx('boom');
  if (!b.real) return;
  for (const e of S.en) if (!e.spawnT && dist2(x, y, e.x, e.y) < (r + e.r) ** 2) { hitEnemy(e, b.sdmg || 15, { x, y, splash: 1, crit: b.crit, critD: b.critD, bossDmg: b.bossDmg }); if (mine && u.inferno) addBurn(e, 6); }
}
// damage that makes sense: knives and bullets shred soldiers but barely dent tanks,
// rockets and grenades are so-so on soldiers but wreck tanks, trucks and MG nests
const DMG_VS = {
  bullet: { inf: 1, armor: .55, heavy: 1, air: 1, fort: .7 },
  pellet: { inf: 1.15, armor: .4, heavy: .85, air: .9, fort: .5 },
  snipe: { inf: 1.1, armor: .85, heavy: 1.1, air: 1, fort: .85 },
  melee: { inf: 1.42, armor: .3, heavy: .7, air: .6, fort: .55 },
  flame: { inf: 1.2, armor: .35, heavy: .8, air: .6, fort: 1.3 },
  boom: { inf: .8, armor: 2.2, heavy: 1.6, air: .8, fort: 1.6 },
  pet: { inf: 1.15, armor: .3, heavy: .65, air: .5, fort: .5 }
};
function dmgType(src) { if (!src) return 'bullet'; if (src.splash || src.kind === 'rocket') return 'boom'; if (src.pet) return 'pet'; if (src.melee || src.kind === 'slash') return 'melee'; return src.kind === 'pel' ? 'pellet' : src.kind === 'flame' ? 'flame' : src.kind === 'snipe' ? 'snipe' : 'bullet'; }
function armorOf(e) { const t = e.t; if (t === 'truck' || t === 'panzer' || t === 'acar' || t === 'htrack') return 'armor'; if (t === 'flak' || t === 'arty') return 'fort'; if (t === 'drone' || t === 'gunship') return 'air'; if (t === 'turret') return 'fort'; if (t === 'dozer' || t === 'walker') return 'heavy'; if (t === 'general' || t === 'fuhrer') return e.st >= 5 ? 'inf' : 'heavy'; return 'inf'; }
function hitEnemy(e, d, src) {
  const dt0 = dmgType(src), ac = armorOf(e), raw = d;
  if (dt0 === 'boom') e.boomT = S.time;
  d *= DMG_VS[dt0][ac];
  // close-quarters fighters slap a charge on armor every 3rd hit
  if (dt0 === 'melee' && ac !== 'inf' && ac !== 'air') { e.sat = (e.sat || 0) + 1; if (e.sat % 3 === 0) { d += raw * 2.4 * (1 + (metaStats().boom || 0)); boom(e.x, e.y, 22, true); addNum(e.x, e.y - e.r - 16, 'Charge!', '#ffb12b', true); } }
  const crit = src && src.crit && R() < src.crit;
  if (crit) d *= src.critD || 2;
  if (src && src.bossDmg && EN[e.t].boss) d *= src.bossDmg;
  if (src && src.bossDmg && e.elite) d *= 1 + (metaStats().eliteDmg || 0);
  const U = src && (src.real || src.melee) && S.me ? S.me.up : null;
  if (U) {
    if (U.exec && e.hp < e.mhp * .3) d *= 1 + .5 * U.exec;
    if (U.giant && (e.elite || EN[e.t].boss || ac === 'armor' || ac === 'heavy' || ac === 'fort')) d *= 1 + .25 * U.giant;
    if (U.berserk) d *= 1 + .45 * U.berserk * clamp(1 - S.me.hp / S.me.mhp, 0, 1);
    if (U.momentum) d *= 1 + Math.min(.15 * U.momentum, .015 * (S.me.momN || 0));
    if (U.mark) e.markT = S.time + 3;
    if (U.stun && R() < .12 * U.stun) addSlow(e);
  }
  if (e.markT > S.time) d *= 1.15;
  if (U) { statAdd('dmg', d); if (S.sst) S.sst.dd += d; if (S.rst) S.rst.dd += d; }
  if (S.time - (e.hitS || 0) > .07) { e.hitS = S.time; sfx(EN[e.t].boss || ['turret', 'dozer', 'walker', 'gunship', 'truck', 'panzer'].includes(e.t) ? 'clank' : 'hit'); }
  e.flash = .08;
  addNum(e.x + rnd(-6, 6), e.y - e.r - 4, Math.round(d) + (crit ? '!' : ''), crit ? '#ffe14d' : '#fff', crit);
  if (S.net === 'guest') { const was = e.predHp == null ? e.hp : e.predHp; S.tally[e.id] = (S.tally[e.id] || 0) + d; e.predHp = was - d; if (was > 0 && e.predHp <= 0) { creditKill(e); if (S.me && S.me.up.napalm && (e.burnT > 0 || S.burns[e.id])) spreadFire(e); } return; }
  e.hp -= d;
  if (e.hp <= 0 && !e.dead) { if (e.burnT > 0 && S.me && S.me.up.napalm) spreadFire(e); killEnemy(e, true); }
}
function creditKill(e) {
  const boss = EN[e.t].boss; ultAdd(boss ? 25 : e.elite ? 9 : 3); msBump('kill', 1);
  if (e.elite) msBump('elite', 1); if (boss) msBump('boss', 1);
}
function spreadFire(e) {
  ring(e.x, e.y, '#ff7a2a', 34);
  for (const o of S.en) if (o !== e && !o.dead && !o.spawnT && dist2(o.x, o.y, e.x, e.y) < 70 * 70) addBurn(o, 6);
}
function addBurn(e, dps) {
  if (S.net === 'guest') { S.burns[e.id] = { t: 2, dps }; return; }
  e.burnT = 2; e.burnDps = Math.max(e.burnDps || 0, dps);
}
function addSlow(e) { if (S.net === 'guest') { S.slows[e.id] = S.time + 1.2; return; } e.slowT = 1.2; }
// chain reaction: an enemy killed by an explosion blows up too
function chainBlast(e) {
  boom(e.x, e.y, 40, true);
  for (const o of S.en) if (o !== e && !o.dead && !o.spawnT && dist2(o.x, o.y, e.x, e.y) < 62 * 62) { o.chainD = 1; hitEnemy(o, 22 * (1 + .12 * (S.run.chap - 1)) * (S.me.up.chain || 1), { splash: 1, real: true }); if (o.hp <= 0 && !o.dead) killEnemy(o, true); o.chainD = 0; }
}
function killEnemy(e, mine) {
  if (e.br) brainEnd(e, true);
  e.dead = true;
  burst(e.x, e.y, EN[e.t].boss ? '#ffb03a' : '#ff8a3a', EN[e.t].boss ? 60 : 14);
  scrap(e.x, e.y, EN[e.t].boss ? 30 : 6);
  if (EN[e.t].boss) { S.shake = 14; boom(e.x, e.y, 80); }
  sfx(e.t === 'rusher' ? 'yelp' : EN[e.t].boss ? 'bossdie' : 'kill');
  S.run.kills++; enemyDied(e);
  if (mine && S.me && S.me.up.leech && !S.me.dn) S.me.hp = Math.min(S.me.mhp, S.me.hp + 3 * S.me.up.leech);
  if (S.me && S.me.up.chain && e.boomT && S.time - e.boomT < .05 && S.net !== 'guest' && !e.chainD) chainBlast(e);
  if (mine) { streakKill(); maybeDrop(e.x, e.y); creditKill(e); if (S.me) S.me.momN = (S.me.momN || 0) + 1; statKill(e); if (S.sst) S.sst.k++; if (S.rst) S.rst.k++; if (S.me && !S.me.dn && wpOf(S.me).melee && S.me.hp < S.me.mhp * .35) S.me.hp = Math.min(S.me.mhp, S.me.hp + 2); }
}

// guest: my burns tick into my damage tally
function updateGuestEffects(dt) {
  for (const id in S.burns) {
    const b = S.burns[id]; b.t -= dt;
    const e = S.en.find(x => x.id == id);
    if (!e || b.t <= 0) { delete S.burns[id]; continue; }
    S.tally[id] = (S.tally[id] || 0) + b.dps * dt; e.burnVis = .2;
  }
}

// ---------- enemies (solo and host run these) ----------
function spawnEnemy(type, x, y, now) {
  const d = EN[type], mk = d.boss ? (type === 'general' || type === 'fuhrer' ? .95 + S.run.chap * .025 : .92 + stg() * .035) + (S.run.chap - 1) * .04 : 1;
  const e = { shp: type === 'shield' ? 45 * hpScale() : 0, id: S.nextId++, t: type, x, y, r: d.r, hp: d.hp * hpScale() * mk, mhp: d.hp * hpScale() * mk, cd: rnd(.8, 2), ang: Math.PI / 2, st: 0, stT: 0, spawnT: now ? 0 : .8, flash: 0, slowT: 0, burnT: 0, mk, ph: 0, phT: 0 };
  if (type === 'gunship') { e.orbit = 0; }
  if (type === 'general') e.veh = CHAPS[S.run.chap - 1].veh;
  // some foot soldiers try to come at you from the side
  if (type === 'grunt' || type === 'rusher' || type === 'shield' || type === 'pyro' || type === 'sapper') e.fl = R() < .45 ? (R() < .5 ? -1 : 1) : 0;
  // elites: bigger, tougher, quicker to fire, worth 3x coins and XP
  if (!d.boss && type !== 'turret' && type !== 'drone' && S.run.chap >= 2 && R() < (S.run.vet ? .09 : .06)) { e.elite = 1; e.hp *= 2.2; e.mhp *= 2.2; e.shp *= 1.6; e.r = Math.round(e.r * 1.15); if (!now) sfx('elite'); }
  if (d.boss) brainStart(e);
  S.en.push(e); return e;
}
function freeSpot(minY, maxY, awayFrom, fly) {
  for (let i = 0; i < 80; i++) {
    const m = fly === 'wide' ? 56 : 20, x = rnd(WALL + m, W - WALL - m), y = rnd(Math.max(minY, fly === 'wide' ? 90 : 0), maxY), c = navCell(x, y);
    if (fly === 'wide') fly = false;
    if (!fly && (S.rm.block[c] || !S.flowAll || S.flowAll[c] >= 1e9)) continue;
    if (awayFrom.some(p => dist2(p.x, p.y, x, y) < 150 * 150)) continue;
    if (S.en.some(e => dist2(e.x, e.y, x, y) < 26 * 26) || S.spawnQ.some(q => dist2(q.x, q.y, x, y) < 26 * 26)) continue;
    return { x, y };
  }
  return { x: rnd(60, W - 60), y: rnd(80, 200) };
}
function planRoom() {
  const g = gRoom(), n = S.run.n || 1;
  S.spawnQ = []; S.wave2 = null;
  S.flowAll = bfs(S.rm, [navCell(SPAWN.x, SPAWN.y)]);
  if (S.rm.boss) {
    const t = bossFor(S.run.chap, S.run.stage || 1, S.run.short);
    S.spawnQ.push({ t: 1.2, type: t, x: CXA, y: 160 + (H - 620) * .3 });
    const adds = Math.min(4, Math.floor((S.run.chap - 1) / 2) + (n > 1 ? 1 : 0) + (t === 'general' || t === 'fuhrer' ? 1 : 0));
    for (let i = 0; i < adds; i++) { const s = freeSpot(80, H * .42, [SPAWN]); S.spawnQ.push({ t: 2, type: S.run.chap > 3 && i % 2 ? 'gunner' : 'grunt', x: s.x, y: s.y }); }
    return;
  }
  if (S.drv) { drvPlan(n); return; }
  if (S.rm.house) { housePlan(n); return; }
  if (S.esc) { escPlan(n); return; }
  if (sabRound()) sabPlan(n);
  if (S.cap) invPlan();
  // more enemies as you go: the room number inside the chapter matters most
  // rounds are short: a few enemies early in a stage, more toward its boss
  let budget = 1.35 * (2.5 + S.run.room * .6 + stg() * .35 + (S.run.chap - 1) * 1.2) * (1 + .5 * (n - 1)) * vetK('budget') * (vehRound() ? 1.6 : 1);
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1 + Math.floor(S.run.room / 3));
  const pool = ['grunt', 'rusher', 'drone', 'gunner', 'mortar', 'turret', 'heavy', 'officer', 'shield', 'sniper', 'pyro', 'medicE', 'sapper', 'rkt', 'moto', 'smgE', 'dogh', 'engr', 'acar', 'flak', 'htrack'].filter(t => EN[t].from <= lvl);
  if (CHAPS[S.run.chap - 1].kind === 'snow' || CHAPS[S.run.chap - 1].kind === 'field') pool.push('rusher');
  const list = [];
  while (budget > 0) {
    const opts = pool.filter(t => EN[t].cost <= Math.max(1, budget));
    const t = opts[Math.floor(R() * opts.length)];
    if ((t === 'turret' || t === 'officer') && list.filter(x => x === t).length >= 2) { budget -= .5; continue; }
    list.push(t); budget -= EN[t].cost;
  }
  if (S.cap) list.length = 0;
  const split = S.cap ? list.length : S.run.room >= 4 && list.length > 4 ? Math.ceil(list.length * .6) : list.length;
  const awayFrom = [SPAWN];
  list.slice(0, split).forEach((t, i) => { const s = freeSpot(70, H * .65, awayFrom, t === 'turret' ? 'wide' : EN[t].fly); S.spawnQ.push({ t: .6 + i * .12, type: t, x: s.x, y: s.y }); });
  if (split < list.length) S.wave2 = list.slice(split);
}
function updateSpawns(dt) {
  for (const q of S.spawnQ) q.t -= dt;
  const ready = S.spawnQ.filter(q => q.t <= 0);
  if (ready.length) { S.spawnQ = S.spawnQ.filter(q => q.t > 0); ready.forEach(q => { const e = spawnEnemy(q.type, q.x, q.y); if (!e) return; if (q.hold) e.hold = q.hold; if (q.drop) e.spawnT = 1.4; if (q.nofl) e.fl = 0; if (q.mk) { e.hp *= q.mk; e.mhp *= q.mk; } if (q.elite && !e.elite) { e.elite = 1; e.hp *= 2.2; e.mhp *= 2.2; e.r = Math.round(e.r * 1.15); } }); }
  if (S.wave2) {
    S.waveT += dt;
    const alive = S.en.length;
    if ((alive <= 2 && !S.spawnQ.length) || S.waveT > 14) {
      const pl = playersAlive();
      S.wave2.forEach((t, i) => { const s = freeSpot(70, H * .78, pl.length ? pl : [SPAWN], t === 'turret' ? 'wide' : EN[t].fly); S.spawnQ.push({ t: .2 + i * .12, type: t, x: s.x, y: s.y }); });
      S.wave2 = null; toast('Wave 2');
    }
  }
}
function updateFlow(dt) {
  S.flowT -= dt;
  if (S.flowT > 0 && S.flow) return;
  S.flowT = .35;
  const pl = playersAlive();
  S.flow = bfs(S.rm, pl.length ? pl.map(p => navCell(p.x, p.y)) : [navCell(SPAWN.x, SPAWN.y)]);
}
const flankX = (e, p, toP, dp) => e.fl && dp > 140 && !(S.fightT > 35) ? clamp(p.x + Math.cos(toP + Math.PI / 2) * 90 * e.fl, WALL + 20, W - WALL - 20) : p.x;
const flankY = (e, p, toP, dp) => e.fl && dp > 140 && !(S.fightT > 35) ? clamp(p.y + Math.sin(toP + Math.PI / 2) * 90 * e.fl, DOOR_Y + 20, H - WALL - 20) : p.y;
function steer(e, tx, ty, spd, dt, fly) {
  let dx = tx - e.x, dy = ty - e.y;
  if (!fly && S.flow && !los(S.rm, e.x, e.y, tx, ty)) {
    const i = navCell(e.x, e.y), x = i % NCOLS, y = (i / NCOLS) | 0; let best = S.flow[i], bx = 0, by = 0;
    for (let k = 0; k < 8; k++) {
      const ddx = [1, -1, 0, 0, 1, 1, -1, -1][k], ddy = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = x + ddx, ny = y + ddy; if (nx < 0 || ny < 0 || nx >= NCOLS || ny >= NROWS) continue;
      const v = S.flow[ny * NCOLS + nx]; if (v < best) { best = v; bx = nx; by = ny; }
    }
    if (best < S.flow[i]) { dx = bx * NC + NC / 2 - e.x; dy = by * NC + NC / 2 - e.y; }
  }
  const l = Math.hypot(dx, dy) || 1;
  e.x += dx / l * spd * dt; e.y += dy / l * spd * dt;
  return Math.atan2(dy, dx);
}
function shootEB(x, y, a, sp, kind) {
  const b = { id: S.ebId++, x0: x, y0: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: S.time, k: kind || 0, x, y };
  S.eb.push(b); return b;
}
function lobShell(x, y, tx, ty, r, delay) {
  S.hz.push({ id: S.hzId++, x: clamp(tx, 20, W - 20), y: clamp(ty, 50, H - 20), r: r || 34, land: S.time + (delay || 1.3), sx: x, sy: y, t0: S.time });
}
function nearestPlayer(e) {
  let best = null, bd = 1e12;
  for (const p of playersAlive()) { const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
  return best || { x: SPAWN.x, y: SPAWN.y };
}
// enemies that back away stay out of the corners
const roomy = e => e.x > WALL + 50 && e.x < W - WALL - 50 && e.y > DOOR_Y + 50 && e.y < H - WALL - 50;
function updateEnemies(dt) {
  const ds = dmgScale();
  S.fightT = (S.fightT || 0) + dt;
  // after a while the last few stop hanging back and come to you, so a room never stalls
  const late = S.fightT > 35 && !S.wave2 && !S.spawnQ.length && S.en.filter(e => !EN[e.t].boss).length <= 3;
  for (const e of S.en) {
    e.flash = Math.max(0, e.flash - dt);
    if (e.spawnT > 0) { e.spawnT = Math.max(0, e.spawnT - dt); continue; }
    if (e.burnT > 0) { e.burnT -= dt; e.hp -= (e.burnDps || 4) * dt; if (e.hp <= 0 && !e.dead) killEnemy(e, false); }
    const slow = e.slowT > 0 ? .55 : 1; e.slowT = Math.max(0, e.slowT - dt);
    const d = EN[e.t], p = nearestPlayer(e), toP = Math.atan2(p.y - e.y, p.x - e.x), dp = Math.sqrt(dist2(p.x, p.y, e.x, e.y));
    const sight = los(S.rm, e.x, e.y, p.x, p.y);
    // dug-in defenders on the invasion field wait until you come close or shoot them
    if (e.hold) { if (e.hold === 9 ? ((sight && dp < 235) || e.hp < e.mhp || S.fightT > 80) : (dp < 260 || e.hp < e.mhp || (S.cap && S.cap.i >= e.hold - 1 && dp < 420))) e.hold = 0; else { if (sight && dp < 420) e.ang = toP; continue; } }
    e.cd -= dt * slow * (e.elite ? 1.35 : 1); e.stT -= dt;
    // a straggler wedged behind cover hops over it and comes straight at you
    if (e.ghostT > 0) { e.ghostT -= dt; e.x += Math.cos(toP) * Math.max(d.spd, 45) * dt; e.y += Math.sin(toP) * Math.max(d.spd, 45) * dt; }
    switch (e.t) {
      case 'grunt': // rifleman: walks into range, raises his rifle, then fires
        if (e.st === 1) { e.ang = toP; if (e.stT <= 0) { e.st = 0; shootEB(e.x + Math.cos(toP) * 12, e.y + Math.sin(toP) * 12, toP + rnd(-.06, .06), 150, 0); sfx('eshot'); } break; }
        if (dp > (late ? 70 : 150) || !sight) e.ang = steer(e, flankX(e, p, toP, dp), flankY(e, p, toP, dp), d.spd * slow, dt);
        else { e.ang = toP; e.x += Math.cos(toP + Math.PI / 2) * Math.sin(S.time + e.id) * 16 * dt; }
        if (e.cd <= 0 && sight && dp < 330) { e.cd = rnd(1.9, 2.5); e.st = 1; e.stT = .45; }
        break;
      case 'rusher': // attack dog: runs in, barks, then lunges
        if (e.st === 0) { e.ang = steer(e, p.x, p.y, d.spd * 1.15 * slow, dt); if (dp < 160 && sight && e.cd <= 0) { e.st = 1; e.stT = .45; e.ang = toP; sfx('bark'); } }
        else if (e.st === 1) { e.ang = toP; if (e.stT <= 0) { e.st = 2; e.stT = .45; } }
        else if (e.st === 2) { e.x += Math.cos(e.ang) * 300 * slow * dt; e.y += Math.sin(e.ang) * 300 * slow * dt; if (e.stT <= 0) { e.st = 3; e.stT = .6; } }
        else if (e.stT <= 0) { e.st = 0; e.cd = .9; }
        break;
      case 'drone': { // dive plane: circles, then dives at you and drops a small bomb
        if (e.st === 0) {
          const a = toP + Math.sin(S.time * 2 + e.id) * 1.1;
          e.x += Math.cos(a) * d.spd * slow * dt; e.y += Math.sin(a) * d.spd * slow * dt; e.ang = a;
          if (e.cd <= 0 && dp < 260) { e.st = 2; e.stT = .7; e.ang = toP; sfx('dive'); }
        } else { e.x += Math.cos(e.ang) * 190 * slow * dt; e.y += Math.sin(e.ang) * 190 * slow * dt; if (e.stT <= 0) { e.st = 0; e.cd = rnd(2.4, 3.2); lobShell(e.x, e.y, e.x + Math.cos(e.ang) * 30, e.y + Math.sin(e.ang) * 30, 26, .55); } }
        break;
      }
      case 'gunner': // machine gunner: kneels and fires a burst
        if (e.st === 1) { e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 3); e.bT = (e.bT || 0) - dt; if (e.bT <= 0) { e.bT = .09; shootEB(e.x + Math.cos(e.ang) * 14, e.y + Math.sin(e.ang) * 14, e.ang + rnd(-.1, .1), 160, 0); sfx('emg'); e.bn--; if (e.bn <= 0) { e.st = 0; e.cd = 2.4; } } break; }
        if (dp > (late ? 80 : 200) || !sight) e.ang = steer(e, p.x, p.y, d.spd * slow, dt); else e.ang = toP;
        if (e.cd <= 0 && sight && dp < 340) { e.st = 1; e.bn = S.run.chap > 4 ? 8 : 6; e.bT = .35; }
        break;
      case 'shield': // shield trooper: walks at you behind a steel shield and fires a pistol around it
        e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 4);
        if (dp > (late ? 30 : 110) || !sight) steer(e, flankX(e, p, toP, dp), flankY(e, p, toP, dp), d.spd * slow, dt);
        if (e.cd <= 0 && sight && dp < 300) { e.cd = rnd(1.8, 2.4); shootEB(e.x + Math.cos(toP) * 14, e.y + Math.sin(toP) * 14, toP + rnd(-.05, .05), 150, 0); sfx('eshot'); }
        break;
      case 'sniper': // sniper: hangs back, shows a red aiming line, then one fast, heavy shot
        if (e.st === 1) { if (e.stT > .25) e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 6); if (e.stT <= 0) { e.st = 0; e.cd = rnd(2.8, 3.6); shootEB(e.x + Math.cos(e.ang) * 14, e.y + Math.sin(e.ang) * 14, e.ang, 560, 3); sfx('esnipe'); } break; }
        { const want = late ? 90 : 300; if (dp < want - 60 && roomy(e)) { e.x -= Math.cos(toP) * d.spd * slow * dt; e.y -= Math.sin(toP) * d.spd * slow * dt; } else if (dp > want + 80 || !sight) steer(e, p.x, p.y, d.spd * slow, dt); }
        e.ang = e.st ? e.ang : toP;
        if (e.cd <= 0 && sight && dp < 520) { e.st = 1; e.stT = 1.1; }
        break;
      case 'pyro': // flame trooper: walks up close and sprays fire
        if (e.st === 1) { e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 2.5); e.bT = (e.bT || 0) - dt; if (e.bT <= 0) { e.bT = .08; shootEB(e.x + Math.cos(e.ang) * 14, e.y + Math.sin(e.ang) * 14, e.ang + rnd(-.22, .22), rnd(130, 170), 4); } if (e.stT <= 0) { e.st = 0; e.cd = rnd(2.2, 2.8); } if (S.time - (e.fsT || 0) > .3) { e.fsT = S.time; sfx('w_flamer'); } break; }
        if (dp > (late ? 40 : 85) || !sight) e.ang = steer(e, flankX(e, p, toP, dp), flankY(e, p, toP, dp), d.spd * slow, dt); else e.ang = toP;
        if (e.cd <= 0 && sight && dp < 125) { e.st = 1; e.stT = 1.2; }
        break;
      case 'mortar': { // grenadier: keeps his distance and throws grenades
        const want = late ? 60 : 230;
        if (dp < want - 40 && roomy(e)) { e.x -= Math.cos(toP) * d.spd * slow * dt; e.y -= Math.sin(toP) * d.spd * slow * dt; }
        else if (dp > want + 80 || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
        else { e.x += Math.cos(toP + Math.PI / 2) * Math.sin(S.time * .7 + e.id) * 20 * dt; e.y += Math.sin(toP + Math.PI / 2) * Math.sin(S.time * .7 + e.id) * 20 * dt; }
        e.ang = toP;
        if (e.cd <= 0 && dp < 420) { e.cd = rnd(2.8, 3.4); lobShell(e.x, e.y, p.x + rnd(-14, 14), p.y + rnd(-14, 14), 34, 1.2); e.st = 1; e.stT = .35; }
        if (e.st === 1 && e.stT <= 0) e.st = 0;
        break;
      }
      case 'turret': // MG nest: sweeps back and forth across the room
        e.sw = (e.sw || 0) + dt * slow; e.ang = toP + Math.sin(e.sw * 1.6) * .8;
        if (e.cd <= 0) { e.cd = .16; const n = S.run.chap > 4 ? 2 : 1; for (let i = 0; i < n; i++) shootEB(e.x + Math.cos(e.ang) * 16, e.y + Math.sin(e.ang) * 16, e.ang + (i - (n - 1) / 2) * .2, 125, 0); sfx('emg'); }
        if (e.sw % 4 > 3.2) e.cd = Math.max(e.cd, .2); // short pause to reload
        break;
      case 'heavy': // heavy gunner: slow, fires big rings of rounds
        e.ang = steer(e, p.x, p.y, d.spd * slow, dt);
        if (e.cd <= 0 && dp < 360) { e.cd = 3; const off = R() * TAU; for (let i = 0; i < 10; i++) shootEB(e.x, e.y, off + i * TAU / 10, 100, 1); sfx('eshot'); }
        break;
      case 'officer': // officer: hangs back, shoots his pistol, and whistles up help
        if (dp < 200 && !late && roomy(e)) { e.x -= Math.cos(toP) * d.spd * slow * dt; e.y -= Math.sin(toP) * d.spd * slow * dt; } else if (dp > (late ? 90 : 300) || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
        e.ang = toP;
        if (e.cd <= 0 && sight) { e.cd = 1.4; shootEB(e.x, e.y, toP - .06, 170, 0); shootEB(e.x, e.y, toP + .06, 170, 0); sfx('eshot'); }
        e.phT += dt;
        if (e.phT > 6 && S.en.length < 10 && (e.calls | 0) < 2) { e.calls = (e.calls | 0) + 1; e.phT = 0; e.st = 1; e.stT = .6; sfx('whistle'); for (let i = 0; i < 2; i++) { const sp = freeSpot(60, H * .5, playersAlive(), false); S.spawnQ.push({ t: .5, type: R() < .4 ? 'rusher' : 'grunt', x: sp.x, y: sp.y }); } }
        if (e.st === 1 && e.stT <= 0) e.st = 0;
        break;
      case 'fuhrer': bossFuhrer(e, p, toP, dt, slow, dp); break;
      case 'general': bossGeneral(e, p, toP, dt, slow, dp); break;
      case 'dozer': bossDozer(e, p, toP, dt, slow); break;
      case 'truck': case 'panzer': case 'medicE': case 'sapper': case 'rkt': case 'moto': case 'smgE': case 'dogh': case 'engr': case 'para': case 'acar': case 'flak': case 'htrack': invEnemy(e, p, toP, dp, dt, slow); break;
      case 'arty': artyAI(e, p, toP, dp, dt); break;
      case 'walker': bossWalker(e, p, toP, dt, slow); break;
      case 'gunship': bossGunship(e, p, toP, dt, slow); break;
    }
    if (!d.fly) { if (!(e.ghostT > 0)) collideCircle(S.rm, e, e.r, false, false); } else { e.x = clamp(e.x, WALL + e.r, W - WALL - e.r); e.y = clamp(e.y, DOOR_Y + e.r, H - WALL - e.r); }
  }
  // keep enemies from stacking
  for (let i = 0; i < S.en.length; i++) for (let j = i + 1; j < S.en.length; j++) {
    const a = S.en[i], b = S.en[j]; if (a.spawnT > 0 || b.spawnT > 0) continue;
    const rr = a.r + b.r, d2 = dist2(a.x, a.y, b.x, b.y);
    if (d2 < rr * rr && d2 > .01) {
      const d = Math.sqrt(d2), push = (rr - d) / 2, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
      const wa = EN[a.t].boss || a.t === 'turret' ? 0 : 1, wb = EN[b.t].boss || b.t === 'turret' ? 0 : 1;
      a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * wb; b.y += ny * push * wb;
    }
  }
  // the shove above can push someone into cover, so settle everyone again
  for (const e of S.en) if (!EN[e.t].fly && !(e.ghostT > 0) && e.spawnT <= 0) collideCircle(S.rm, e, e.r, false, false);
  if (late) for (const e of S.en) {
    if (EN[e.t].boss || EN[e.t].fly || e.t === 'turret') continue;
    if (e.mvT == null || Math.hypot(e.x - e.mvX, e.y - e.mvY) > 10) { e.mvX = e.x; e.mvY = e.y; e.mvT = S.fightT; }
    else if (S.fightT - e.mvT > 6) { e.ghostT = 1.4; e.mvT = S.fightT; }
  }
  S.en = S.en.filter(e => !e.dead);
  void ds;
}
function bossDozer(e, p, toP, dt, slow) {
  const fast = e.mk > 1.2 ? .8 : 1;
  if (e.st === 0) { // roll toward the player, lob shells now and then
    e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 2);
    e.x += Math.cos(e.ang) * 30 * slow * dt; e.y += Math.sin(e.ang) * 30 * slow * dt;
    if (e.cd <= 0) { e.cd = 2.4 * fast; for (let i = -1; i <= 1; i++) shootEB(e.x, e.y, toP + i * .25, 150, 1); }
    e.phT += dt; if (e.phT > 3.8 * fast) { e.phT = 0; e.st = 1; e.stT = .9; e.ang = toP; }
  } else if (e.st === 1) { e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 3); if (e.stT <= 0) { e.st = 2; e.stT = 1.3; } }
  else if (e.st === 2) {
    const ox = e.x, oy = e.y;
    e.x += Math.cos(e.ang) * 300 * dt; e.y += Math.sin(e.ang) * 300 * dt;
    collideCircle(S.rm, e, e.r, false, false);
    const blocked = Math.abs(e.x - ox) + Math.abs(e.y - oy) < 300 * dt * .5;
    if (e.stT <= 0 || blocked) {
      e.st = 3; e.stT = .8; S.shake = 9; boom(e.x + Math.cos(e.ang) * 26, e.y + Math.sin(e.ang) * 26, 30);
      const n = e.mk > 1.2 ? 20 : 14; for (let i = 0; i < n; i++) shootEB(e.x, e.y, i * TAU / n, 120, 0);
    }
  } else if (e.stT <= 0) e.st = 0;
}
function bossWalker(e, p, toP, dt, slow) {
  e.phT += dt; e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 3);
  const tx = CXA + Math.sin(S.time * .5) * (W / 2 - 70), ty = 150 + (H - 620) * .3 + Math.sin(S.time * .31) * 40;
  e.x += (tx - e.x) * dt * .8 * slow; e.y += (ty - e.y) * dt * .8 * slow;
  const fast = e.mk > 1.2 ? .75 : 1;
  if (e.ph === 0) { // sweeping stream
    if (e.cd <= 0) { e.cd = .075 * fast / slow; const sw = Math.sin(e.phT * 2.4) * .9; shootEB(e.x + Math.cos(toP + 1.5) * 20, e.y + Math.sin(toP + 1.5) * 20, toP + sw, 165, 0); shootEB(e.x + Math.cos(toP - 1.5) * 20, e.y + Math.sin(toP - 1.5) * 20, toP - sw, 165, 0); }
    if (e.phT > 2.6) { e.ph = 1; e.phT = 0; e.cd = .6; }
  } else if (e.ph === 1) { // spiral
    if (e.cd <= 0) { e.cd = .13 * fast; const a0 = e.phT * 2.2; for (let i = 0; i < 4; i++) shootEB(e.x, e.y, a0 + i * TAU / 4, 115, 1); }
    if (e.phT > 3) { e.ph = 2; e.phT = 0; e.cd = .4; }
  } else { // mortar barrage on every player
    if (e.cd <= 0) { e.cd = .45; for (const pl of playersAlive()) lobShell(e.x, e.y, pl.x + rnd(-30, 30), pl.y + rnd(-30, 30), 36, 1.2); }
    if (e.phT > 2.4) { e.ph = 0; e.phT = 0; e.cd = .8; }
  }
}
function bossGunship(e, p, toP, dt, slow) {
  e.orbit += dt * .55 * slow; e.phT += dt;
  const tx = CXA + Math.cos(e.orbit) * (W / 2 - 95), ty = H * .4 + Math.sin(e.orbit) * H * .2;
  e.x += (tx - e.x) * dt * 1.5; e.y += (ty - e.y) * dt * 1.5; e.ang = toP;
  const fast = e.mk > 1.2 ? .8 : 1;
  if (e.ph === 0) { if (e.cd <= 0) { e.cd = 1.5 * fast; for (let i = -3; i <= 3; i++) shootEB(e.x, e.y, toP + i * .14, 175, 2); } if (e.phT > 4.5) { e.ph = 1; e.phT = 0; } }
  else if (e.ph === 1) { // drop drones
    if (e.cd <= 0) { e.cd = 1.1; if (S.en.filter(x => x.t === 'drone').length < 4) { const d = spawnEnemy('drone', e.x, e.y, true); d.hp = d.mhp = 16 * hpScale(); } for (let i = 0; i < 3; i++) lobShell(e.x, e.y, e.x + rnd(-60, 60), e.y + 40 + i * 50, 32, .9 + i * .15); sfx('dive'); }
    if (e.phT > 2.4) { e.ph = 2; e.phT = 0; e.cd = .3; }
  } else { // bullet rings
    if (e.cd <= 0) { e.cd = .55 * fast; const off = e.phT; for (let i = 0; i < 16; i++) shootEB(e.x, e.y, off + i * TAU / 16, 110, 0); }
    if (e.phT > 2.6) { e.ph = 0; e.phT = 0; e.cd = .5; }
  }
}

// final boss. In his mech he fights like a walker and calls in troops. Under half health he jumps out (st 5+) and runs around with a pistol.
function bossFuhrer(e, p, toP, dt, slow, dp) {
  e.phT += dt;
  if (!e.foot && e.hp < e.mhp * .75 && bossPhase(e, 2, 'The walker overheats: hit it from behind!')) e.cd = 0;
  if (!e.foot && e.bph === 2) e.cd -= dt * .35;
  if (e.foot && e.hp < e.mhp * .2) bossPhase(e, 4, 'Last stand!');
  if (e.bph === 4) e.cd -= dt * .5;
  if (!e.foot && e.hp < e.mhp * .5) { e.foot = 1; e.st = 5; e.stT = 1.4; e.ph = 0; e.phT = 0; e.r = 16; boom(e.x, e.y, 60); S.shake = 12; sfx('boom'); for (let i = 0; i < 18; i++) shootEB(e.x, e.y, i * TAU / 18, 110, 1); return; }
  if (!e.foot) {
    e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 3);
    const tx = CXA + Math.sin(S.time * .45) * (W / 2 - 80), ty = 160 + (H - 620) * .3 + Math.sin(S.time * .3) * 40;
    e.x += (tx - e.x) * dt * .7 * slow; e.y += (ty - e.y) * dt * .7 * slow;
    if (e.ph === 0) { if (e.cd <= 0) { e.cd = .09; const sw = Math.sin(e.phT * 2.2) * .8; shootEB(e.x + Math.cos(toP + 1.4) * 22, e.y + Math.sin(toP + 1.4) * 22, toP + sw, 165, 0); shootEB(e.x + Math.cos(toP - 1.4) * 22, e.y + Math.sin(toP - 1.4) * 22, toP - sw, 165, 0); sfx('emg'); } if (e.phT > 2.8) { e.ph = 1; e.phT = 0; e.cd = .5; } }
    else if (e.ph === 1) { if (e.cd <= 0) { e.cd = .5; for (const pl of playersAlive()) lobShell(e.x, e.y, pl.x + rnd(-30, 30), pl.y + rnd(-30, 30), 38, 1.1); } if (e.phT > 2.5) { e.ph = 2; e.phT = 0; e.cd = .2; } }
    else { if (e.cd <= 0) { e.cd = 9; if (S.en.length < 7) sfx('whistle'); for (let i = 0; i < (S.en.length < 7 ? 3 : 0); i++) { const sp = freeSpot(70, H * .45, playersAlive(), false); S.spawnQ.push({ t: .4 + i * .2, type: i === 2 ? 'gunner' : 'grunt', x: sp.x, y: sp.y }); } } if (e.phT > 1.6) { e.ph = 0; e.phT = 0; e.cd = .6; } }
    return;
  }
  bossFoot(e, p, toP, dt, slow, dp, 'rusher');
}
// a commander fights from his vehicle, then jumps out under half health and fights on foot
function bossPhase(e, n, msg) { if ((e.bph || 1) >= n) return false; e.bph = n; toast(msg, 2); sfx('bosshorn'); S.shake = 8; return true; }
function bossGeneral(e, p, toP, dt, slow, dp) {
  // phase 2: under two thirds health he calls in artillery on you between attacks
  if (!e.foot && e.hp < e.mhp * .66 && bossPhase(e, 2, CHAPS[S.run.chap - 1].gen.split(' ').pop() + ' calls in artillery!')) { for (let i = 0; i < 2; i++) { const sp = freeSpot(70, H * .45, playersAlive(), false); S.spawnQ.push({ t: .4 + i * .3, type: 'grunt', x: sp.x, y: sp.y }); } }
  if (!e.foot && e.bph === 2) { e.artT = (e.artT || 3) - dt; if (e.artT <= 0) { e.artT = 3.4; for (const pl of playersAlive()) lobShell(e.x, e.y, pl.x + rnd(-24, 24), pl.y + rnd(-24, 24), 36, 1.2); } }
  // phase 4: a last stand on foot, faster and angrier
  if (e.foot && e.hp < e.mhp * .2) bossPhase(e, 4, 'Last stand!');
  if (e.bph === 4) e.cd -= dt * .5;
  if (!e.foot && e.hp < e.mhp * .5) { e.bph = 3; e.foot = 1; e.st = 5; e.stT = 1.4; e.ph = 0; e.phT = 0; e.r = 16; boom(e.x, e.y, 60); S.shake = 12; sfx('boom'); for (let i = 0; i < 16; i++) shootEB(e.x, e.y, i * TAU / 16, 110, 1); return; }
  if (!e.foot) { if (e.veh === 'walker') bossWalker(e, p, toP, dt, slow); else bossDozer(e, p, toP, dt, slow); return; }
  e.phT += dt;
  bossFoot(e, p, toP, dt, slow, dp, 'grunt');
}
function bossFoot(e, p, toP, dt, slow, dp, helper) {
  if (e.st === 5) { if (e.stT <= 0) { e.st = 6; e.cd = .6; } return; } // landing
  if (e.br) { brainFoot(e, p, toP, dt, slow, dp, helper); return; }
  // on foot: quick, strafes around you
  const want = 170, side = Math.sin(S.time * .9) > 0 ? 1 : -1;
  let mx = Math.cos(toP + side * Math.PI / 2) * .9, my = Math.sin(toP + side * Math.PI / 2) * .9;
  if (dp > want + 40) { mx += Math.cos(toP); my += Math.sin(toP); } else if (dp < want - 40) { mx -= Math.cos(toP); my -= Math.sin(toP); }
  const l = Math.hypot(mx, my) || 1; e.x += mx / l * 95 * slow * dt; e.y += my / l * 95 * slow * dt; e.ang = toP;
  if (e.ph === 0) { if (e.cd <= 0) { e.cd = .45; for (let i = -1; i <= 1; i++) shootEB(e.x, e.y, toP + i * .16, 185, 0); sfx('eshot'); } if (e.phT > 3) { e.ph = 1; e.phT = 0; e.cd = .3; } }
  else if (e.ph === 1) { if (e.cd <= 0) { e.cd = .6; const off = e.phT; for (let i = 0; i < 14; i++) shootEB(e.x, e.y, off + i * TAU / 14, 120, 0); } if (e.phT > 2.6) { e.ph = 2; e.phT = 0; e.cd = .2; } }
  else { if (e.cd <= 0) { e.cd = 9; sfx(helper === 'rusher' ? 'bark' : 'whistle'); if (S.en.filter(x => x.t === helper).length < 4) for (let i = 0; i < 2; i++) { const sp = freeSpot(70, H * .5, playersAlive(), false); S.spawnQ.push({ t: .3, type: helper, x: sp.x, y: sp.y }); } } if (e.phT > 1.2) { e.ph = 0; e.phT = 0; e.cd = .4; } }
}

// enemy bullets: positions come from spawn point + velocity + time, so guests compute the same path
function updateEB(dt, now) {
  const out = [], p = S.me;
  for (const b of S.eb) {
    const t = now - b.t0;
    b.x = b.x0 + b.vx * t; b.y = b.y0 + b.vy * t;
    if (t > (EB_KIND[b.k] && EB_KIND[b.k].life || 6) || b.x < WALL - 4 || b.x > W - WALL + 4 || b.y < 0 || b.y > H - WALL + 4 || solidAt(S.rm, b.x, b.y)) { if (!b.gone) spark(b.x, b.y, '#ffb12b'); continue; }
    const k = EB_KIND[b.k];
    if (p && !p.dn && dist2(b.x, b.y, p.x, p.y) < (k.r + (p.tankT > 0 ? 19 : p.r) - 2) ** 2 && p.iframe <= 0) { hurtMe(k.dmg * (S.run.dmgS || 1), b.x - b.vx, b.y - b.vy, b.k === 4, b.k === 5); if (S.net !== 'guest') continue; b.gone = true; }
    if (!b.gone) out.push(b);
  }
  S.eb = out;
  const hz = [];
  for (const h of S.hz) {
    if (now >= h.land) {
      boom(h.x, h.y, h.r); sfx('boom'); S.shake = Math.max(S.shake, 3);
      if (p && !p.dn && dist2(h.x, h.y, p.x, p.y) < (h.r + p.r * .5) ** 2) hurtMe(18 * (S.run.dmgS || 1), h.x, h.y);
    } else hz.push(h);
  }
  S.hz = hz;
}

// ---------- effects ----------
function addNum(x, y, s, c, big) { if (S.nums.length > 60) S.nums.shift(); S.nums.push({ x, y, s, c, t: 0, big }); }
function spark(x, y, c) { for (let i = 0; i < 3; i++) S.fx.push({ k: 'sp', x, y, vx: rnd(-80, 80), vy: rnd(-80, 80), t: 0, T: .18, c: c || '#ffe08a' }); }
function burst(x, y, c, n) { for (let i = 0; i < n; i++) { const a = R() * TAU, s = rnd(30, 160); S.fx.push({ k: 'sp', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, T: rnd(.25, .5), c }); } }
function scrap(x, y, n) { for (let i = 0; i < n; i++) { const a = R() * TAU, s = rnd(20, 90); S.fx.push({ k: 'scrap', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, T: rnd(.6, 1.1), rot: R() * TAU, c: R() < .5 ? '#5d6166' : '#8b9096' }); } }
function boom(x, y, r, small) { S.fx.push({ k: 'boom', x, y, r, t: 0, T: small ? .25 : .45 }); if (!small && r >= 34) { for (let i = 0; i < 4; i++) S.fx.push({ k: 'scrap', x, y, vx: rnd(-160, 160), vy: rnd(-160, 160), t: 0, T: rnd(.5, .8), rot: rnd(0, 6) }); for (let i = 0; i < 5; i++) S.fx.push({ k: 'fl', x: x + rnd(-r / 3, r / 3), y: y + rnd(-r / 3, r / 3), vx: rnd(-30, 30), vy: rnd(-50, -10), t: 0, T: rnd(.4, .8) }); S.fx.push({ k: 'shock', x, y, r: r * .6, t: 0, T: .35 }); } if (!small) for (let i = 0; i < 6; i++) S.fx.push({ k: 'smoke', x: x + rnd(-r / 2, r / 2), y: y + rnd(-r / 2, r / 2), vx: rnd(-20, 20), vy: rnd(-30, 0), t: 0, T: rnd(.6, 1), r: r * .35 }); }
function ring(x, y, c, r) { S.fx.push({ k: 'ring', x, y, c, r, t: 0, T: .4 }); }
function muzzle(p, a) { S.fx.push({ k: 'muz', x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20, a, t: 0, T: .06, cls: p.cls }); }
function updateFx(dt) {
  for (const f of S.fx) { f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.k === 'scrap') { f.vx *= 1 - dt * 3; f.vy *= 1 - dt * 3; f.rot += dt * 6; } } }
  S.fx = S.fx.filter(f => f.t < f.T);
  if (S.fx.length > 400) S.fx.splice(0, S.fx.length - 400);
  for (const n of S.nums) { n.t += dt; n.y -= dt * 30; }
  S.nums = S.nums.filter(n => n.t < .8);
  S.shake = Math.max(0, S.shake - dt * 30);
}

// ---------- sound: small synth with noise for gunshots and blasts (starts on first tap) ----------
let AC = null, lastSfx = {}, NOISE = null, MASTER = null, sfxCount = 0;
function audioOn() {
  if (AC) { if (AC.state !== 'running') { try { AC.resume(); } catch (e) { } } return; } // iOS also uses 'interrupted' after a call
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    MASTER = AC.createDynamicsCompressor(); MASTER.threshold.value = -14; MASTER.ratio.value = 6; MASTER.connect(AC.destination);
    const len = AC.sampleRate * 1.5; NOISE = AC.createBuffer(1, len, AC.sampleRate);
    const d = NOISE.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + .02 * w) / 1.02; d[i] = w * .6 + b * 3; }
  } catch (e) { AC = null; }
}
// a burst of filtered noise: the body of every gunshot and explosion
function nz(t, dur, vol, ftype, f0, f1, q) {
  const src = AC.createBufferSource(); src.buffer = NOISE; src.playbackRate.value = .8 + Math.random() * .4;
  const f = AC.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  src.connect(f); f.connect(g); g.connect(MASTER); src.start(t, Math.random() * .5); src.stop(t + dur + .02);
}
function tn(t, dur, vol, type, f0, f1, delay) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type;
  const t0 = t + (delay || 0);
  o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  o.connect(g); g.connect(MASTER); o.start(t); o.stop(t0 + dur + .02);
}
const SFX_GAP = { elite: .6, esnipe: .1, bite: .12, w_knife: .08, w_thompson: .05, w_flamer: .13, w_bar: .06, w_carbine: .05, kill: .05, hurt: .12, hit: .045, clank: .05, emg: .07, eshot: .06, coin: .04, bark: .25, step: .1 };
function sfx(k) {
  if (!AC || S.muted || !NOISE) return;
  const t = AC.currentTime, gap = SFX_GAP[k] || .03;
  if (lastSfx[k] && t - lastSfx[k] < gap) return; lastSfx[k] = t;
  try {
    switch (k) {
      case 'w_garand': nz(t, .16, .55, 'lowpass', 3200, 500); tn(t, .08, .25, 'square', 160, 60); break;
      case 'w_carbine': nz(t, .1, .4, 'lowpass', 4200, 800); tn(t, .05, .15, 'square', 220, 90); break;
      case 'w_thompson': nz(t, .07, .38, 'bandpass', 2000, 900, .8); tn(t, .04, .14, 'square', 180, 80); break;
      case 'w_bar': nz(t, .12, .5, 'lowpass', 2600, 400); tn(t, .06, .22, 'square', 130, 55); break;
      case 'w_trench': nz(t, .28, .8, 'lowpass', 1800, 180); tn(t, .14, .4, 'sine', 110, 40); nz(t + .32, .04, .2, 'highpass', 2500); nz(t + .4, .04, .2, 'highpass', 2000); break;
      case 'w_bazooka': nz(t, .45, .6, 'lowpass', 900, 120); nz(t, .2, .35, 'highpass', 1500, 600); tn(t, .3, .25, 'sawtooth', 90, 40); break;
      case 'w_flamer': nz(t, .2, .28, 'bandpass', 700, 400, .6); nz(t, .14, .1, 'highpass', 3000); break;
      case 'w_knife': nz(t, .09, .35, 'highpass', 2600, 5200); break;
      case 'w_shovel': nz(t, .16, .45, 'bandpass', 900, 1800, .7); break;
      case 'w_nades': nz(t, .12, .2, 'highpass', 1800, 900); tn(t, .05, .1, 'sine', 600, 300); break;
      case 'bite': nz(t, .06, .3, 'bandpass', 1400, 800, 1.2); tn(t, .05, .12, 'square', 300, 200); break;
      case 'esnipe': nz(t, .32, .6, 'lowpass', 6500, 380); tn(t, .1, .26, 'square', 320, 60); nz(t + .35, .05, .12, 'highpass', 2400); break;
      case 'shbreak': nz(t, .28, .6, 'bandpass', 2600, 700, .8); tn(t, .18, .28, 'triangle', 1100, 180); break;
      case 'combo': tn(t, .12, .22, 'square', 523, 523); tn(t, .12, .22, 'square', 659, 659, .11); tn(t, .3, .26, 'square', 784, 1046, .22); break;
      case 'reroll': nz(t, .16, .22, 'highpass', 3200, 1400); tn(t, .1, .14, 'sine', 420, 880); tn(t, .1, .12, 'sine', 600, 1100, .09); break;
      case 'elite': tn(t, .45, .26, 'sawtooth', 130, 70); tn(t, .45, .14, 'square', 98, 60, .05); break;
      case 'stageclr': tn(t, .14, .2, 'triangle', 392, 392); tn(t, .14, .2, 'triangle', 523, 523, .13); tn(t, .14, .2, 'triangle', 659, 659, .26); tn(t, .35, .24, 'triangle', 784, 784, .39); break;
      case 'w_springfield': nz(t, .35, .7, 'lowpass', 5000, 300); tn(t, .12, .3, 'square', 200, 50); nz(t + .45, .05, .18, 'highpass', 2200); break;
      case 'sniper': nz(t, .3, .55, 'lowpass', 5000, 300); tn(t, .1, .25, 'square', 200, 50); break;
      case 'rocket': nz(t, .4, .45, 'lowpass', 1000, 150); tn(t, .25, .2, 'sawtooth', 100, 45); break;
      case 'eshot': nz(t, .1, .22, 'bandpass', 1500, 700, .9); break;
      case 'emg': nz(t, .06, .2, 'bandpass', 1800, 900, 1); break;
      case 'boom': nz(t, .9, 1, 'lowpass', 700, 60); tn(t, .5, .55, 'sine', 80, 28); nz(t, .12, .4, 'highpass', 1200); break;
      case 'hit': nz(t, .04, .16, 'highpass', 2800); tn(t, .03, .08, 'square', 900, 500); break;
      case 'clank': tn(t, .12, .16, 'triangle', 1300, 900); tn(t, .1, .1, 'square', 1900, 1500); nz(t, .05, .12, 'highpass', 3500); break;
      case 'kill': tn(t, .16, .2, 'triangle', 260, 120); nz(t, .1, .15, 'lowpass', 900, 200); break;
      case 'yelp': tn(t, .08, .2, 'sawtooth', 900, 1500); tn(t, .14, .18, 'sawtooth', 1400, 600, .08); break;
      case 'bark': for (let i = 0; i < 2; i++) { tn(t, .09, .22, 'sawtooth', 520, 260, i * .16); nz(t + i * .16, .08, .2, 'bandpass', 900, 500, 2); } break;
      case 'dive': tn(t, .9, .12, 'sawtooth', 900, 300); tn(t, .9, .06, 'square', 920, 310); break;
      case 'whistle': tn(t, .12, .16, 'sine', 2300, 2400); tn(t, .25, .16, 'sine', 2300, 1900, .16); break;
      case 'hurt': nz(t, .15, .35, 'lowpass', 1200, 300); tn(t, .2, .25, 'square', 220, 90); break;
      case 'pick': tn(t, .1, .14, 'triangle', 660); tn(t, .1, .14, 'triangle', 880, 0, .09); tn(t, .2, .14, 'triangle', 1320, 0, .18); break;
      case 'tick': tn(t, .04, .08, 'square', 900, 700); break;
      case 'coin': tn(t, .06, .09, 'square', 1500); tn(t, .14, .08, 'square', 2000, 0, .05); break;
      case 'shield': tn(t, .25, .14, 'sine', 600, 1400); break;
      case 'door': tn(t, .12, .12, 'triangle', 392); tn(t, .12, .12, 'triangle', 523, 0, .12); tn(t, .3, .14, 'triangle', 659, 0, .24); break;
      case 'bosshorn': tn(t, .9, .2, 'sawtooth', 110, 104); tn(t, .9, .14, 'sawtooth', 165, 158); tn(t, .5, .2, 'sawtooth', 98, 0, .9); nz(t, 1.2, .15, 'lowpass', 300); break;
      case 'bossdie': nz(t, 1.6, 1, 'lowpass', 900, 40); tn(t, 1.2, .5, 'sine', 70, 25); nz(t + .3, 1, .5, 'lowpass', 600, 50); break;
      case 'tank': nz(t, .5, .3, 'lowpass', 220, 120); tn(t, .5, .2, 'sawtooth', 48, 40); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tn(t, .3, .14, 'triangle', f, 0, i * .14)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => tn(t, .35, .14, 'triangle', f, 0, i * .2)); break;
      default: tn(t, .05, .08, 'square', 400, 200);
    }
  } catch (e) { }
}
