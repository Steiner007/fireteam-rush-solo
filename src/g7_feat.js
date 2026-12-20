// ===== Build 11: revive, squad ultimate, vehicle rounds, base camp, missions, uniforms, Hold the Line =====

// ---------- vehicle rounds: round 5 of every stage you ride a jeep (odd stages) or a Sherman (even stages) ----------
const vehRound = () => S.run && !S.run.hold && S.run.room === 5 && !(S.rm && S.rm.boss) ? ((S.run.stage || 1) % 2 ? 'jeep' : 'tank') : null;
function vehHp() { const c = META.camp || {}; return Math.round((260 + (S.run.chap - 1) * 90) * (1 + .1 * (c.motor || 0)) * (S.run.vet ? 1.1 : 1) * (1 + (metaStats().veh || 0)) * (1 + .4 * ((S.me && S.me.up.motor) || 0))); }
function startVehicle(me) {
  const vr = vehRound(); if (vr) me.veh = vr;
  if (vr) { me.tankT = 9999; me.vhp = me.vmhp = vehHp(); me.hull = -Math.PI / 2; setTimeout(() => toast(vr === 'tank' ? 'Vehicle round: Sherman tank!' : 'Vehicle round: jeep with a machine gun!', 1.8), 50); }
}
function updateJeep(p, dt, st) {
  const v = (S.phase === 'over' || S.phase === 'win') ? { x: 0, y: 0, m: 0 } : inputVec();
  p.moving = v.m > .12;
  if (p.moving) { p.x += v.x * 150 * dt; p.y += v.y * 150 * dt; p.tread = (p.tread || 0) + dt * 90; p.hull = (p.hull == null ? p.aim : p.hull) + angDiff(p.hull == null ? p.aim : p.hull, Math.atan2(v.y, v.x)) * Math.min(1, dt * 8); }
  collideCircle(S.rm, p, 15, false, S.doorOpen);
  const tgt = S.phase === 'fight' ? nearestEnemy(p.x, p.y, 340, true) : null;
  if (tgt) p.aim += angDiff(p.aim, Math.atan2(tgt.y - p.y, tgt.x - p.x)) * Math.min(1, dt * 12);
  p.jCd = (p.jCd || 0) - dt;
  const mk = (1 + .15 * ((META.camp || {}).motor || 0)) * (1 + (metaStats().veh || 0));
  if (tgt && p.jCd <= 0) { p.jCd = .11; p.shots++; const a = p.aim + rnd(-.05, .05); addPB({ x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, life: .75, dmg: 7 * st.dmg * mk, r: 3, kind: 'smg', pierce: 0, bounce: 0, real: true, owner: p }); if (S.time - (p.jS || 0) > .07) { p.jS = S.time; sfx('w_bar'); } }
  for (const e of S.en) if (!e.spawnT && !EN[e.t].fly && dist2(p.x, p.y, e.x, e.y) < (16 + e.r) ** 2 && S.time > (p.orbHit[e.id] || 0)) { p.orbHit[e.id] = S.time + .3; hitEnemy(e, EN[e.t].boss ? 6 : 14 * st.dmg * mk, { x: p.x, y: p.y }); }
}
// vehicles take hits for you until they're wrecked
function vehicleHit(p, d) {
  if (p.vhp == null) { p.vhp = p.vmhp = Math.round(vehHp() * .55); }
  if (!isFinite(p.vhp) || !isFinite(p.vmhp) || p.vmhp <= 0) { p.vmhp = Math.max(100, Math.round(vehHp() * .55) || 200); p.vhp = p.vmhp; }
  p.vhp -= d; p.hp = Math.max(1, p.hp - d * .15); if (S.sst) S.sst.tk += d * .5; if (S.rst) S.rst.tk += d * .5; p.iframe = .12; spark(p.x, p.y, '#ccc'); sfx('clank'); S.shake = Math.max(S.shake, 3); addNum(p.x, p.y - 22, '-' + Math.round(d), '#ffb08a');
  if (p.vhp <= 0) { p.vhp = 0; p.tankT = 0; p.veh = null; boom(p.x, p.y, 34); S.shake = 8; p.hp = Math.max(1, p.hp - p.mhp * .2); addNum(p.x, p.y - 18, '-' + Math.round(p.mhp * .2), '#ff5a4a'); toast('Vehicle wrecked. On foot!', 1.4); p.iframe = 1.2; }
}

// ---------- revive: stand next to a downed squadmate to get them back up ----------
S.rvT = {}; S.rvSend = null;
function reviveTick(p, dt) {
  if (!S.net || p.dn || S.phase === 'over') return;
  let near = null;
  for (const m of S.mates.values()) {
    if (!m.inGame || !m.dn || m.x == null) { S.rvT[m.peer] = 0; continue; }
    if (dist2(m.x, m.y, p.x, p.y) < 36 * 36) { near = m; S.rvT[m.peer] = (S.rvT[m.peer] || 0) + dt; if (S.rvT[m.peer] >= 2.2) { S.rvT[m.peer] = 0; S.rvSend = { p: m.peer, t: S.time, id: (Date.now() % 1e9) + Math.floor(Math.random() * 1000) }; m.dn = false; ring(m.x, m.y, '#6fdc4e', 30); sfx('pick'); statAdd('revives'); if (S.sst) S.sst.rv++; if (S.rst) S.rst.rv++; toast('You got ' + m.name + ' back up!', 1.6); msBump('revive', 1); } }
    else S.rvT[m.peer] = Math.max(0, (S.rvT[m.peer] || 0) - dt * 2);
  }
  S.rvNear = near;
}
function reviveRead(pr, m) {
  // each revive is a one-time signal: a stale one left in a squadmate's data never stands you back up again
  if (pr.rv && pr.rv === NET.myPeer && pr.rvi) { S.rvSeen = S.rvSeen || new Set(); const key = (m ? m.peer : '') + ':' + pr.rvi; if (S.rvSeen.has(key)) return; if (!(S.me && S.me.dn)) { S.rvSeen.add(key); return; } S.rvSeen.add(key); }
  else if (pr.rv) return;
  if (pr.rv && pr.rv === NET.myPeer && S.me && S.me.dn && S.phase !== 'over') { const me = S.me; me.dn = false; me.hp = Math.round(me.mhp * (.4 + (metaStats().revHp || 0))); me.iframe = 2.5; ring(me.x, me.y, '#6fdc4e', 30); toast((m ? m.name : 'A squadmate') + ' got you back up!', 1.8); sfx('pick'); }
}

// ---------- squad ultimate: an artillery barrage once everyone's meter is full ----------
function ultAdd(n) { const p = S.me; if (!p || p.dn) return; const was = p.ult || 0; p.ult = Math.min(100, was + n * (1 + (metaStats().ult || 0))); if (was < 100 && p.ult >= 100) toast(S.net ? 'Your ultimate meter is full' : ultName(window.myUlt()) + ' ready!', 1.4); }
function ultReady() {
  if (!S.me || (S.me.ult || 0) < 100 || S.phase !== 'fight') return false;
  for (const m of S.mates.values()) if (m.inGame && !m.dn && (m.ult || 0) < 100) return false;
  return true;
}
// pick your squad ultimate in the Armory; more unlock as you beat commanders
const ULTS = [
  { id: 'barrage', n: 'Artillery barrage', d: '16 big shells land on the enemy.', from: 0 },
  { id: 'strafe', n: 'Strafing run', d: 'Fighter planes rake two lines of explosions across the field.', from: 2 },
  { id: 'supply', n: 'Supply drop', d: 'Heals the whole squad 60% and shields everyone for 3 seconds.', from: 4 },
  { id: 'rally', n: 'Rally cry', d: 'The squad hits 60% harder and moves 25% faster for 8 seconds.', from: 6 }
];
const ultOpen = u => !u.from || prog().unl > u.from;
window.myUlt = () => { const u = ULTS.find(x => x.id === META.ult); return u && ultOpen(u) ? u.id : 'barrage'; };
const ultName = id => (ULTS.find(u => u.id === id) || ULTS[0]).n;
function ultPress() {
  if (!ultReady()) return;
  if (S.net === 'guest') { S.ultReq = (S.ultReq || 0) + 1; S.ultType = window.myUlt(); toast('Calling it in…', 1); return; }
  barrage(window.myUlt());
}
function barrage(type) {
  S.barId = (S.barId || 0) + 1; S.barT = S.time; S.barType = ULTS.some(u => u.id === type) ? type : 'barrage';
  doBarrage(true, S.barType);
}
function doBarrage(real, type) {
  type = type || 'barrage';
  if (S.me) S.me.ult = 0;
  for (const m of S.mates.values()) m.ult = 0;
  toast(ultName(type) + '!', 1.6); sfx('bosshorn'); S.shake = 6; msBump('ult', 1);
  const targets = S.en.filter(e => !e.spawnT && !EN[e.t].fly), dmg = 40 * hpScale() * (S.run.vet ? .9 : 1);
  if (type === 'barrage') for (let i = 0; i < 16; i++) {
    const e = targets.length ? targets[i % targets.length] : null;
    const x = e ? e.x + rnd(-25, 25) : rnd(WALL + 30, W - WALL - 30), y = e ? e.y + rnd(-25, 25) : rnd(DOOR_Y + 40, H * .6);
    S.gren.push({ x0: x, y0: -80, x1: clamp(x, WALL, W - WALL), y1: clamp(y, DOOR_Y, H - WALL), t: 0, T: .45 + i * .11, real, dmg, splash: 58, mine: false });
  }
  if (type === 'strafe') for (let l = 0; l < 2; l++) {
    const e = targets.length ? targets[Math.floor(R() * targets.length)] : null, y = e ? e.y : rnd(DOOR_Y + 60, H * .55), dir = l ? -1 : 1;
    for (let i = 0; i < 11; i++) { const x = dir > 0 ? WALL + 20 + i * (W - 2 * WALL - 40) / 10 : W - WALL - 20 - i * (W - 2 * WALL - 40) / 10; S.gren.push({ x0: x, y0: -80, x1: x, y1: clamp(y + rnd(-12, 12), DOOR_Y, H - WALL), t: 0, T: .35 + l * .7 + i * .045, real, dmg: dmg * .8, splash: 44, mine: false }); }
  }
  if (type === 'supply') { const p = S.me; if (p && !p.dn) { p.hp = Math.min(p.mhp, p.hp + p.mhp * .6); p.iframe = 3; ring(p.x, p.y, '#6fdc4e', 40); addNum(p.x, p.y - 20, '+' + Math.round(p.mhp * .6), '#6fdc4e', true); } }
  if (type === 'rally') { S.rallyT = S.time + 8; if (S.me) ring(S.me.x, S.me.y, '#ffd65a', 40); }
}
function openUltPick() {
  const cur = window.myUlt();
  openOv(`<h2>Squad ultimate</h2><p class="muted" style="margin:0 0 8px">Fill the meter by taking enemies down, then call it in. In a squad, everyone's meter has to be full and the one who calls it picks what comes.</p><div class="ults">${ULTS.map(u => { const open = ultOpen(u); return `<button class="ulc${u.id === cur ? ' sel' : ''}" data-u="${u.id}" ${open ? '' : 'disabled'}><b>${u.n}</b><small>${open ? u.d : 'Beat ' + CHAPS[u.from - 1].gen + ' to unlock'}</small></button>`; }).join('')}</div><div class="row"><button class="main" id="ulOk">Done</button></div>`);
  document.querySelectorAll('.ulc').forEach(b => b.onclick = () => { META.ult = b.dataset.u; saveMeta(); sfx('pick'); openUltPick(); if (typeof drawArmory === 'function' && S.scr === 'armory') drawArmory(); });
  $('#ulOk').onclick = () => { closeOv(); if (S.scr === 'armory') drawArmory(); };
}

// ---------- base camp: lasting upgrades bought with coins ----------
const CAMP = [
  { id: 'arm', n: 'Armory', d: '+4% damage for every soldier, per level', col: '#8a6a3a' },
  { id: 'med', n: 'Medic tent', d: '+10 max health and heal 2% more after each round, per level', col: '#e8e4d6' },
  { id: 'motor', n: 'Motor pool', d: 'Vehicles hit 15% harder and have 10% more armor, +1 second of tank call-in, per level', col: '#5d6a3a' }
];
const CAMP_MAX = 10;
const campCost = lv => Math.round(450 * Math.pow(lv + 1, 1.7) / 10) * 10;
function campStats(o) { const c = META.camp || {}; if (c.arm) o.atk = (o.atk || 0) + .04 * c.arm; if (c.med) { o.hp = (o.hp || 0) + 10 * c.med; o.clearHeal = (o.clearHeal || 0) + .02 * c.med; } if (c.motor) o.tank = (o.tank || 0) + c.motor; }
function campIcon(cv, id) {
  const d = Math.min(2, window.devicePixelRatio || 1); cv.width = 120 * d; cv.height = 90 * d; const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  g.fillStyle = '#c9b27a'; g.fillRect(0, 70, 120, 20); g.strokeStyle = '#0008'; g.lineWidth = 2.5;
  const f = (c, fn) => { g.fillStyle = c; g.beginPath(); fn(); g.fill(); g.stroke(); };
  if (id === 'arm') { f('#7a5a32', () => g.rect(18, 34, 84, 40)); f('#5a3f22', () => { g.moveTo(10, 36); g.lineTo(60, 12); g.lineTo(110, 36); g.closePath(); }); f('#3d4348', () => g.rect(46, 48, 28, 26)); g.strokeStyle = '#c9ccd1'; g.beginPath(); g.moveTo(30, 52); g.lineTo(40, 42); g.moveTo(80, 52); g.lineTo(90, 42); g.stroke(); }
  else if (id === 'med') { f('#e8e4d6', () => { g.moveTo(8, 74); g.lineTo(60, 18); g.lineTo(112, 74); g.closePath(); }); f('#c9c4b4', () => { g.moveTo(48, 74); g.lineTo(60, 44); g.lineTo(72, 74); g.closePath(); }); g.fillStyle = '#d33'; g.fillRect(55, 26, 10, 22); g.fillRect(49, 32, 22, 10); }
  else { f('#4e5a32', () => g.rect(10, 30, 100, 44)); f('#3b4527', () => g.rect(10, 26, 100, 8)); f('#2a2d26', () => g.rect(24, 44, 72, 30)); f('#6f8a3a', () => g.roundRect(30, 52, 56, 16, 4)); f('#222', () => g.arc(40, 70, 6, 0, TAU)); f('#222', () => g.arc(76, 70, 6, 0, TAU)); }
}
function openCamp() { go('camp'); drawCamp(); }
function drawCamp() {
  META.camp = META.camp || {};
  $('#cpCoins').textContent = META.coins.toLocaleString();
  $('#cpList').innerHTML = CAMP.map(b => { const lv = META.camp[b.id] | 0, cost = campCost(lv), max = lv >= CAMP_MAX; return `<div class="camp"><canvas data-c="${b.id}"></canvas><div><b>${b.n} <em>Level ${lv}</em></b><small>${b.d}</small><div class="xpbar"><u style="width:${lv / CAMP_MAX * 100}%"></u></div><button class="${max ? 'ghost' : 'main'}" data-up="${b.id}" ${max || META.coins < cost ? 'disabled' : ''}>${max ? 'Fully built' : 'Upgrade · ' + cost.toLocaleString() + ' coins'}</button></div></div>`; }).join('');
  document.querySelectorAll('#cpList canvas').forEach(c => campIcon(c, c.dataset.c));
  document.querySelectorAll('#cpList [data-up]').forEach(b => b.onclick = () => { const id = b.dataset.up, lv = META.camp[id] | 0, cost = campCost(lv); if (lv >= CAMP_MAX || META.coins < cost) return; META.coins -= cost; META.camp[id] = lv + 1; metaChanged(); sfx('combo'); drawCamp(); });
}

// ---------- daily and weekly missions ----------
const MS_DAY = [
  { id: 'd_kill', n: 'Take down 150 enemies', k: 'kill', g: 150 },
  { id: 'd_stage', n: 'Clear 3 stages', k: 'stage', g: 3 },
  { id: 'd_elite', n: 'Take down 6 elite enemies', k: 'elite', g: 6 },
  { id: 'd_boss', n: 'Beat 2 bosses', k: 'boss', g: 2 },
  { id: 'd_melee', n: 'Get 30 melee kills', k: 'melee', g: 30 },
  { id: 'd_hold', n: 'Hold the Line for 8 waves in one game', k: 'holdbest', g: 8 },
  { id: 'd_ult', n: 'Call in an artillery barrage', k: 'ult', g: 1 },
  { id: 'd_coin', n: 'Bank 600 coins from missions', k: 'coin', g: 600 }
];
const MS_WEEK = [
  { id: 'w_gen', n: 'Beat a commander', k: 'gen', g: 1 },
  { id: 'w_stage', n: 'Clear 20 stages', k: 'stage', g: 20 },
  { id: 'w_kill', n: 'Take down 2,000 enemies', k: 'kill', g: 2000 },
  { id: 'w_vet', n: 'Clear 5 stages on Veteran', k: 'vstage', g: 5 },
  { id: 'w_hold', n: 'Hold the Line for 20 waves in one game', k: 'holdbest', g: 20 },
  { id: 'w_combo', n: 'Unlock 3 upgrade combos', k: 'combo', g: 3 }
];
const MS_DAY_PAY = 150, MS_WEEK_PAY = 1000;
function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function weekKey() { const d = new Date(); const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return 'w' + dayKey(m); }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function pickN(list, n, seed) { const a = list.slice(); let h = seed; const out = []; while (out.length < n && a.length) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; out.push(a.splice(h % a.length, 1)[0].id); } return out; }
function msState() {
  const ms = META.ms || (META.ms = {});
  const dk = dayKey(), wk = weekKey();
  if (ms.d !== dk) { ms.d = dk; ms.dl = pickN(MS_DAY, 3, hashStr(dk)); ms.dp = {}; ms.dd = {}; }
  if (ms.w !== wk) { ms.w = wk; ms.wl = pickN(MS_WEEK, 2, hashStr(wk)); ms.wp = {}; ms.wd = {}; }
  return ms;
}
const MS_ALL = Object.fromEntries(MS_DAY.concat(MS_WEEK).map(m => [m.id, m]));
function msBump(k, n) {
  if (S.harness) return;
  const ms = msState(); let changed = false;
  for (const [list, prog, done, pay] of [[ms.dl, ms.dp, ms.dd, MS_DAY_PAY], [ms.wl, ms.wp, ms.wd, MS_WEEK_PAY]]) for (const id of list) {
    const m = MS_ALL[id]; if (m.k !== k || done[id]) continue;
    prog[id] = k === 'holdbest' ? Math.max(prog[id] || 0, n) : (prog[id] || 0) + n; changed = true;
    if (prog[id] >= m.g) { done[id] = 1; META.coins += pay; if (pay === MS_WEEK_PAY) rollItem(Math.max(1, (S.run && S.run.chap) || 1), 2); toast('Mission done: ' + m.n + ' · +' + pay + ' coins', 2.4); sfx('combo'); if (k !== 'coin') msBump('coin', pay); }
  }
  if (changed) { metaCache = null; msSaveT = 1; }
}
let msSaveT = 0;
function msTick(dt) { if (msSaveT > 0) { msSaveT -= dt; if (msSaveT <= 0) saveMeta(); } }
function openMissions() {
  const ms = msState(); saveMeta();
  const row = (id, prog, done, pay) => { const m = MS_ALL[id], v = Math.min(m.g, prog[id] || 0); return `<div class="msn${done[id] ? ' done' : ''}"><b>${m.n}</b><div class="xpbar"><u style="width:${v / m.g * 100}%"></u><span>${done[id] ? 'Done' : v.toLocaleString() + ' / ' + m.g.toLocaleString()}</span></div><small>${done[id] ? 'Paid' : '+' + pay.toLocaleString() + ' coins' + (pay === MS_WEEK_PAY ? ' and a Rare item' : '')}</small></div>`; };
  openOv(`<h2>Missions</h2><p class="muted" style="margin:0 0 6px">Daily missions change at midnight, weekly ones on Monday.</p><p style="margin:8px 0 4px;text-align:left"><b>Today</b></p>${ms.dl.map(id => row(id, ms.dp, ms.dd, MS_DAY_PAY)).join('')}<p style="margin:12px 0 4px;text-align:left"><b>This week</b></p>${ms.wl.map(id => row(id, ms.wp, ms.wd, MS_WEEK_PAY)).join('')}<div class="row"><button class="main" id="msOk">Back</button></div>`);
  $('#msOk').onclick = () => { closeOv(); refreshMenu(); };
}

// ---------- uniforms and helmets: one look from each commander you beat ----------
const LOOKS = [
  { n: 'Standard issue', d: 'Your soldier\u2019s own colors' },
  { n: 'Desert tan', uni: '#b59a62', dk: '#7d6a3e', helm: '#a8905a', from: 1 },
  { n: 'Hedgerow camo', uni: '#4f6a34', dk: '#2f4220', helm: '#3d5228', net: 1, from: 2 },
  { n: 'Tanker coveralls', uni: '#6b6a4a', dk: '#44432c', helm: '#5a4630', style: 'tanker', from: 3 },
  { n: 'Winter whites', uni: '#e8ecef', dk: '#b8c2ca', helm: '#f2f5f7', from: 4 },
  { n: 'Paratrooper', uni: '#8a8a5a', dk: '#5a5a38', helm: '#4f5a2e', net: 1, from: 5 },
  { n: 'Flight jacket', uni: '#7a4e2e', dk: '#4e301c', helm: '#5a3a22', style: 'aviator', from: 6 },
  { n: 'Officer khaki', uni: '#a8956a', dk: '#6e6040', helm: '#5f6e36', from: 7 },
  { n: 'Dress greens', uni: '#5a6040', dk: '#3a3f28', helm: '#4a5030', from: 8 },
  { n: 'Night ops', uni: '#2e3236', dk: '#1a1c1f', helm: '#24282b', from: 9 },
  { n: 'Navy blue', uni: '#2e4468', dk: '#1c2a42', helm: '#33496e', from: 10 },
  { n: 'Victory gold', uni: '#7a6a3a', dk: '#4a3f22', helm: '#d8b040', gold: 1, from: 11 }
];
window.LOOKS = LOOKS;
const lookOpen = i => !LOOKS[i].from || prog().unl > LOOKS[i].from;
window.myLook = () => { const i = META.look | 0; return LOOKS[i] && lookOpen(i) ? i : 0; };
function openLocker() {
  const cur = window.myLook();
  openOv(`<h2>Locker</h2><button class="main" id="lkCust" style="width:100%;margin:0 0 10px">Customize face, helmet and scarf</button><p class="muted" style="margin:0 0 8px">Beat each commander to unlock a new uniform and helmet.</p><div class="looks">${LOOKS.map((l, i) => { const open = lookOpen(i); const prev = open && window.R3D && window.R3D.portrait && use3D() ? window.R3D.portrait(UI.cls, i, myWeapon(), window.myGear()) : null; return `<button class="lk${i === cur ? ' sel' : ''}" data-l="${i}" ${open ? '' : 'disabled'}>${prev ? `<img src="${prev}" alt="">` : `<i style="background:${l.uni || CLASSES[UI.cls].col}"></i>`}<b>${l.n}</b><small>${open ? (i === cur ? 'Wearing' : 'Tap to wear') : 'Beat ' + CHAPS[l.from - 1].gen}</small></button>`; }).join('')}</div><div class="row"><button class="main" id="lkOk">Done</button></div>`);
  document.querySelectorAll('.lk').forEach(b => b.onclick = () => { META.look = +b.dataset.l; saveMeta(); openLocker(); });
  $('#lkOk').onclick = () => { closeOv(); refreshMenu(); };
  $('#lkCust').onclick = () => openCust(UI.cls);
}

// ---------- Hold the Line: endless waves, with a high score board ----------
const holdBoard = () => store.get('fr_hold') || [];
function holdRecord(waves) {
  const names = [NET.name || myName() || 'You'].concat([...S.mates.values()].map(m => m.name)).filter(Boolean).slice(0, 4);
  const b = holdBoard(); b.push({ n: names.join(', '), w: waves, l: S.run.chap, v: S.run.vet ? 1 : 0, d: dayKey() });
  b.sort((a, c) => c.w - a.w); store.set('fr_hold', b.slice(0, 10));
  msBump('holdbest', waves);
}
function holdBoardHtml(hi) {
  const b = holdBoard(); if (!b.length) return '<p class="muted">No scores yet. Hold the line to set the first one.</p>';
  return `<table class="board"><tr><th>#</th><th>Soldier</th><th>Waves</th><th>Place</th></tr>${b.map((r, i) => `<tr class="${hi === i ? 'hi' : ''}"><td>${i + 1}</td><td>${esc(r.n)}</td><td><b>${r.w}</b>${r.v ? ' V' : ''}</td><td>${esc(CHAPS[r.l - 1] ? CHAPS[r.l - 1].name : '')}</td></tr>`).join('')}</table>`;
}
const holdWaves = () => S.run ? ((S.run.stage || 1) - 1) * 10 + S.run.room - (S.roomCleared ? 0 : 1) : 0;

// ---------- hooks used every frame ----------
function featTick(p, dt) {
  reviveTick(p, dt);
  if (S.phase === 'fight' && !p.dn) p.ult = Math.min(100, (p.ult || 0) + dt * .6);
  if (S.bot && ultReady()) ultPress();
  msTick(dt);
}

// ---------- menu buttons ----------
$('#bHold').onclick = () => { audioOn(); UI.clsMode = 'hold'; openClasses(); };
$('#bCamp').onclick = () => { audioOn(); openCamp(); };
$('#bMis').onclick = () => { audioOn(); openMissions(); };
$('#bLock').onclick = () => { audioOn(); openLocker(); };
$('#ultB').onclick = () => ultPress();
$('#ultB').addEventListener('pointerdown', e => e.stopPropagation());
$('#arUlt').onclick = () => openUltPick();
