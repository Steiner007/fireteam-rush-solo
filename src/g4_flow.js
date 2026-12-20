// ===== screens, room flow, main loop =====
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// safe-area numbers for the canvas layout
const saProbe = document.createElement('div');
saProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
document.body.appendChild(saProbe);
function readSafe() { const cs = getComputedStyle(saProbe); document.documentElement.style.setProperty('--sat', cs.paddingTop); document.documentElement.style.setProperty('--sab', cs.paddingBottom); }

const UI = { clsMode: 'solo', cls: store.get('fr_cls') || 'rifle', chap: 1, ov: null };
// soldiers unlock one at a time: Rifleman to start, then one for the bosses at the end of stages 1-2, 1-4, 1-6, 1-8 and 1-10
const UNLOCK = ['rifle', 'breach', 'rocket', 'medic', 'flame', 'sniper'];
const unlockedCount = () => clamp((prog().cl | 0) || 1, 1, UNLOCK.length);
// the three newer soldiers unlock at their own stage bosses: [level, stage]
const EXTRA = { ranger: [1, 3], handler: [1, 7], guard: [2, 5] };
const ALL_CLS = UNLOCK.concat(Object.keys(EXTRA));
const isUnlocked = id => EXTRA[id] ? (prog().ex || []).includes(id) || (prog().best | 0) >= ((EXTRA[id][0] - 1) * 10 + EXTRA[id][1]) * 10 : UNLOCK.indexOf(id) < unlockedCount();
function bossRoomName(i) { return 'Stage 1-' + i * 2; }
const lockWhere = id => EXTRA[id] ? 'Stage ' + EXTRA[id][0] + '-' + EXTRA[id][1] : bossRoomName(UNLOCK.indexOf(id));
function unlockFromBoss(chap, stage) {
  if (S.run && S.run.hold) return;
  for (const id in EXTRA) if ((EXTRA[id][0] === chap && stage >= EXTRA[id][1]) || chap > EXTRA[id][0]) { const p = prog(); p.ex = p.ex || []; if (!p.ex.includes(id)) { p.ex.push(id); store.set('fr_prog', p); setTimeout(() => toast('New soldier unlocked: ' + CLASSES[id].name + '!', 2.6), 1500); } }
  const idx = chap === 1 ? stage / 2 : chap > 1 ? UNLOCK.length - 1 : 0; if (!Number.isInteger(idx) || idx < 1 || idx >= UNLOCK.length) return;
  const p = prog(); const have = (p.cl | 0) || 1;
  if (have <= idx) { p.cl = Math.max(have, idx + 1); store.set('fr_prog', p); setTimeout(() => toast('New soldier unlocked: ' + CLASSES[UNLOCK[idx]].name + '!', 2.6), 1500); }
}
if (!isUnlocked(UI.cls)) UI.cls = 'rifle';
function prog() { return store.get('fr_prog') || { unl: 1, best: 0 }; }
function go(scr) {
  // after a squad mission, the Armory and Skills screens lead back to the squad, not the main menu
  if (scr === 'menu' && UI.retLobby && NET.nr) { UI.retLobby = false; S.scr = 'online'; document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === 'online')); $('#hud').classList.remove('on'); closeOv(); showLobby(); netPub(true); return; }
  S.scr = scr;
  document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === scr));
  $('#hud').classList.toggle('on', scr === 'game');
  if (scr !== 'game') closeOv();
  if (scr === 'menu') refreshMenu();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

function refreshMenu() {
  $('#buildLbl').textContent = BUILD;
  const sv = store.get('fr_save'); $('#bCont').style.display = sv && CLASSES[sv.cls] ? '' : 'none';
  if (sv && CLASSES[sv.cls]) $('#bCont').textContent = 'Continue: Mission ' + sv.chap + ', Stage ' + (sv.stage || 1) + ', Round ' + sv.room;
  const p = prog(), beat = Math.min(NGEN, p.unl - 1); $('#best').textContent = (beat > 0 ? beat + ' of ' + NGEN + ' commanders beaten · ' : '') + 'Rank ' + META.lv + ' · ' + META.coins.toLocaleString() + ' coins' + (META.pts ? ' · ' + META.pts + ' skill point' + (META.pts > 1 ? 's' : '') + ' to spend' : '');
  const nw = META.inv.filter(i => i.nw).length; $('#bArmory').textContent = 'Armory' + (nw ? ' (' + nw + ' new)' : ''); $('#bSkills').textContent = 'Skills' + (META.pts ? ' (' + META.pts + ')' : '');
}
$('#bSolo').onclick = () => { audioOn(); UI.clsMode = 'solo'; openClasses(); };
$('#bCont').onclick = () => { audioOn(); const sv = store.get('fr_save'); if (sv) startRun({ cls: sv.cls, chap: sv.chap, stage: sv.stage || 1, seed: sv.seed, save: sv, short: sv.short, vet: sv.vet, war: sv.war, warDef: sv.warDef }); };
// stage checkpoints: the start of every stage is saved per level
const ckAll = () => store.get('fr_ck') || {};
// level options: Short (5 stages) and Veteran (harder, better loot). Each mix keeps its own checkpoints.
UI.opt = Object.assign({ short: true, vet: false }, store.get('fr_opt') || {}); UI.opt.short = true; // every mission is 5 stages of 10 rounds
const ckKey = (chap, m) => chap + (m && m.short ? 's' : '') + (m && m.vet ? 'v' : '');
function ckGet(chap, m) { const c = ckAll()[ckKey(chap, m || UI.opt)]; return c && c.stage > 1 && CLASSES[c.cls] ? c : null; }
function ckSet(chap, v, m) { const a = ckAll(), k = ckKey(chap, m || UI.opt); if (v) a[k] = v; else delete a[k]; store.set('fr_ck', a); }
function renderModes(el) {
  if (!el) return; const o = UI.opt;
  el.innerHTML = `<button id="${el.id}S" class="sel">Mission<small>5 stages of 10 rounds, with invasions</small></button><button id="${el.id}V" class="${o.vet ? 'on' : ''}">${o.vet ? 'Veteran' : 'Normal'}<small>${o.vet ? 'Harder, 50% more coins and XP, extra Rare+ loot' : 'Tap for Veteran: harder, better loot'}</small></button>`;
  if (el.id === 'modes2') { el.style.gridTemplateColumns = '1fr 1fr 1fr'; el.insertAdjacentHTML('beforeend', `<button id="modes2H" class="${o.hold ? 'sel' : ''}">${o.hold ? 'Hold the Line' : 'Mission'}<small>${o.hold ? 'Endless waves' : 'Tap for Hold the Line'}</small></button>`); $('#modes2H').onclick = () => { o.hold = !o.hold; store.set('fr_opt', o); renderModes(el); netLobbyChanged(); }; }
  $('#' + el.id + 'S').onclick = () => { o.short = true; store.set('fr_opt', o); renderChaps($('#chaps')); renderModes($('#modes')); if ($('#chaps2')) { renderChaps($('#chaps2')); renderModes($('#modes2')); } if (el.id === 'modes2') netLobbyChanged(); };
  $('#' + el.id + 'V').onclick = () => { o.vet = !o.vet; store.set('fr_opt', o); renderChaps($('#chaps')); renderModes($('#modes')); if ($('#chaps2')) { renderChaps($('#chaps2')); renderModes($('#modes2')); } if (el.id === 'modes2') netLobbyChanged(); };
}

// ---------- class picker ----------
function openClasses() {
  $('#clsTitle').textContent = UI.clsMode === 'hold' ? 'Hold the Line' : UI.clsMode === 'solo' ? 'Pick your soldier' : 'Pick your soldier for the squad';
  if (!isUnlocked(UI.cls)) UI.cls = 'rifle';
  $('#cgrid').innerHTML = ALL_CLS.map(id => `<button class="cc${id === UI.cls ? ' sel' : ''}${isUnlocked(id) ? '' : ' lock'}" data-c="${id}"><canvas></canvas><b>${CLASSES[id].name}</b><small>${isUnlocked(id) ? CLASSES[id].perk.split(',')[0] : 'Locked'}</small></button>`).join('');
  go('classes');
  document.querySelectorAll('.cc').forEach(b => { portrait(b.querySelector('canvas'), b.dataset.c); b.onclick = () => { if (!isUnlocked(b.dataset.c)) { showClsInfo(b.dataset.c); return; } UI.cls = b.dataset.c; store.set('fr_cls', UI.cls); document.querySelectorAll('.cc').forEach(x => x.classList.toggle('sel', x === b)); showClsInfo(); }; });
  showClsInfo();
  $('#chapWrap').style.display = UI.clsMode === 'solo' || UI.clsMode === 'hold' ? '' : 'none';
  $('#chapLbl').textContent = UI.clsMode === 'hold' ? 'Pick a place to hold. Endless waves, a boss every 10th wave.' : 'Pick a level: each one hunts down one of Hitler\'s commanders';
  $('#holdBoard').innerHTML = UI.clsMode === 'hold' ? '<p style="margin:4px 0"><b>Best squads</b></p>' + holdBoardHtml() : '';
  renderChaps($('#chaps')); renderModes($('#modes'));
}
function renderChaps(el) {
  const p = prog(); UI.chap = Math.min(UI.chap, p.unl);
  el.innerHTML = CHAPS.map((c, i) => { const ck = el.id === 'chaps' && ckGet(i + 1); return `<button data-ch="${i + 1}" class="${UI.chap === i + 1 ? 'sel' : ''}" ${i + 1 > p.unl ? 'disabled' : ''}>${c.final ? 'Final' : 'Mission ' + (i + 1)}: ${c.gen}<br><small>${i + 1 > p.unl ? 'Locked' : c.name + (ck ? ' · Stage ' + ck.stage + ' saved' : '')}</small></button>`; }).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => { UI.chap = +b.dataset.ch; renderChaps(el); if (el.id === 'chaps2') netLobbyChanged(); });
  if (el.id === 'chaps') { const ck = ckGet(UI.chap); $('#bDeploy').textContent = UI.clsMode === 'hold' ? 'Hold the line' : UI.clsMode === 'solo' ? (ck ? 'Deploy at Stage ' + UI.chap + '-' + ck.stage : 'Deploy') : 'Use this soldier'; $('#bFresh').style.display = ck && UI.clsMode === 'solo' ? '' : 'none'; }
}
function showClsInfo(lockedId) {
  const id = lockedId || UI.cls, c = CLASSES[id], lab = ['Health', 'Power', 'Range', 'Speed'];
  const lockLine = lockedId ? `<p style="color:#ffd08a;margin-top:8px">Locked. Beat the boss at the end of ${lockWhere(id)} to unlock.</p>` : '';
  $('#cinfo').innerHTML = `<h3>${c.name}</h3><p class="muted">${c.desc} <b style="color:var(--khaki)">${c.perk}.</b></p><p class="muted" style="font-size:15px">Gun: ${WEAPONS[myWeapon()].name} (change it in the Armory)</p>` + c.st.map((v, i) => `<div class="stat"><span>${lab[i]}</span><i><u style="width:${v * 20}%"></u></i></div>`).join('') + lockLine;
  $('#bDeploy').disabled = !!lockedId;
  if (lockedId) setTimeout(() => { $('#bDeploy').disabled = false; showClsInfo(); }, 2600);
}
$('#bDeploy').onclick = () => {
  audioOn();
  if (UI.clsMode === 'hold') { startRun({ cls: UI.cls, chap: UI.chap, stage: 1, seed: (Math.random() * 1e9) | 0, hold: true, vet: UI.opt.vet }); return; }
  if (UI.clsMode === 'solo') {
    store.del('fr_save');
    const ck = ckGet(UI.chap);
    if (ck) startRun({ cls: UI.cls, chap: UI.chap, stage: ck.stage, seed: ck.seed, ck, short: UI.opt.short, vet: UI.opt.vet });
    else startRun({ cls: UI.cls, chap: UI.chap, stage: 1, seed: (Math.random() * 1e9) | 0, short: UI.opt.short, vet: UI.opt.vet });
  }
  else netClassChosen(UI.cls);
};
$('#bFresh').onclick = () => { audioOn(); store.del('fr_save'); ckSet(UI.chap, null); startRun({ cls: UI.cls, chap: UI.chap, stage: 1, seed: (Math.random() * 1e9) | 0, short: UI.opt.short, vet: UI.opt.vet }); };

// ---------- overlay ----------
function openOv(html) { $('#ovBox').innerHTML = html; $('#ov').classList.add('on'); UI.ov = true; }
function closeOv() { $('#ov').classList.remove('on'); UI.ov = null; }
let toastT = 0;
function toast(s, t) { const el = $('#toast'); el.textContent = s; el.classList.add('on'); toastT = t || 1.6; }

// ---------- runs and rooms ----------
function startRun(o) {
  setArena(o.n || 1);
  if (!o.hold) { o.short = true; o.stage = Math.min(o.stage || 1, CHAPS[o.chap - 1].final ? 1 : 5); }
  S.rst = { k: 0, tk: 0, dd: 0, rv: 0 };
  S.run = { war: o.war || null, warDef: !!o.warDef, hold: !!o.hold, short: !!o.short, vet: !!o.vet, rr: 1, cls: o.cls, chap: o.chap, stage: o.stage || 1, room: 0, seed: o.seed, kills: 0, t0: Date.now(), revived: false, n: o.n || 1, dmgS: 1, coins: 0, xp: 0, loot: 0, got: { coins: 0, xp: 0, ups: 0, items: [] } };
  S.coins = [];
  S.me = newPlayer(o.cls);
  S.en = []; S.eb = []; S.pb = []; S.hz = []; S.fx = []; S.nums = []; S.cos = []; S.gren = []; S.spawnQ = []; S.wave2 = null;
  if (window.R3D && window.R3D.clear) window.R3D.clear();
  S.time = 0; S.botStk = null; S.pk = 0; S.myPk = 0; S.rid = 0; S.paused = false; S.tally = {}; S.burns = {}; S.slows = {};
  if (o.save) {
    o.save.picks.forEach(id => applyPick(S.me, id, true));
    S.me.hp = clamp(o.save.hp, 1, S.me.mhp); S.run.kills = o.save.kills || 0; S.run.revived = !!o.save.revived; S.run.room = o.save.room - 1;
    S.run.coins = o.save.coins || 0; S.run.xp = o.save.xp || 0; S.run.loot = o.save.loot || 0;
    S.pk = S.myPk = S.me.picks.length;
  }
  if (o.ck) { o.ck.picks.forEach(id => applyPick(S.me, id, true)); S.pk = S.myPk = S.me.picks.length; S.me.hp = S.me.mhp; }
  go('game'); resize();
  if (S.net === 'guest') return; // guests wait for the host's first snapshot
  advanceRoom(true);
  if (!o.save) {
    const extra = o.ck ? 0 : Math.min(3, o.chap - 1) + ((metaStats().startPick | 0));
    if (extra > 0) S.pk += extra;
    showBrief(() => { if (extra > 0) { setPhase('pick'); toast('Pick ' + extra + ' starting upgrade' + (extra > 1 ? 's' : ''), 2); } });
  }
}
// mission briefing at the start of each chapter
function showBrief(then) {
  const c = CHAPS[S.run.chap - 1], st = S.run.stage || 1;
  if (S.run.hold) {
    if (S.net) { banner('Hold the Line' + (S.run.vet ? ' · Veteran' : ''), 'Endless waves at ' + c.name + '. A boss every 10th wave.'); then && then(); return; }
    S.paused = true; S.fade = .3;
    openOv(`<p class="muted" style="margin:0">${c.name}${S.run.vet ? ' · Veteran' : ''}</p><h2 style="font-size:34px;color:var(--khaki)">Hold the Line</h2><p style="font-size:17px">The enemy keeps coming. Every wave is a little harder, with a boss every 10th wave. You pick an upgrade every 2 waves. How long can you hold?</p>${holdBoardHtml()}<div class="row"><button class="main" id="bBrief">Start</button></div>`);
    $('#bBrief').onclick = () => { closeOv(); S.paused = false; sfx('door'); then && then(); };
    if (S.bot) setTimeout(() => { const b = $('#bBrief'); if (b) b.click(); }, 120);
    return;
  }
  const head = (S.run.war ? (S.run.warDef ? 'Defend ' : 'Attack on ') + warSec(S.run.war).n + ' · ' : '') + (c.final ? 'Final assault' : 'Mission ' + S.run.chap + ' of ' + NGEN) + (S.run.vet ? ' · Veteran' : ''), ns = stagesOf(S.run.chap, S.run.short);
  if (S.net) { banner(`${head}: ${c.gen}`, c.note); then && then(); return; }
  S.paused = true; S.fade = .3;
  const plan = c.final ? 'One last stage of 10 rounds, with Hitler at the end.' : `${ns} stages of 10 rounds. A boss waits at the end of every stage, and ${c.gen.split(' ').pop()} at the end of Stage ${ns}.`;
  openOv(`<p class="muted" style="margin:0">${head} · ${c.name} · ${c.date}</p><p class="muted" style="margin:10px 0 0;letter-spacing:2px;font-size:14px">TARGET</p>${(() => { const u = window.R3D && window.R3D.genPortrait && use3D() && window.R3D.genPortrait(S.run.chap - 1); return u ? `<img src="${u}" alt="" style="width:120px;height:120px;display:block;margin:4px auto -6px;border-radius:50%;background:radial-gradient(#5a2a20,#2a1410);border:3px solid #8f7b45">` : ''; })()}<h2 style="font-size:34px;color:var(--khaki)">${c.gen}</h2><p style="font-size:18px;text-align:left">${c.note}</p><p style="font-size:17px;text-align:left" class="muted">${c.brief}</p><p class="muted" style="font-size:15px;text-align:left">${plan}${st > 1 ? ' You start at the Stage ' + st + ' checkpoint.' : ''}</p><div class="row"><button class="main" id="bBrief">Start mission</button></div>`);
  $('#bBrief').onclick = () => { closeOv(); S.paused = false; sfx('door'); then && then(); };
  if (S.bot) setTimeout(() => { const b = $('#bBrief'); if (b) b.click(); }, 120);
}
let bannerT = 0;
function banner(h, p) { const el = $('#banner'); el.innerHTML = `<b>${esc(h)}</b><span>${esc(p)}</span>`; el.classList.add('on'); bannerT = 5.5; }
function advanceRoom(first) {
  const newChap = !!first;
  let newStage = false;
  if (S.run.room >= 10) { S.run.stage = (S.run.stage || 1) + 1; S.run.room = 0; newStage = true; }
  S.run.room++; S.rid++;
  S.run.dmgS = dmgScale();
  enterRoom();
  S.roomCleared = false; S.waveT = 0; S.flow = null; S.flowT = 0; S.fightT = 0; S.paraDone = false;
  planRoom();
  setPhase('fight'); qteStart();
  if (S.rm.boss) { const bt = S.spawnQ[0].type; toast((bt === 'general' || bt === 'fuhrer' ? CHAPS[S.run.chap - 1].gen : EN[bt].name) + '!', 2); sfx('bosshorn'); }
  else if (newStage) { toast('Stage ' + S.run.chap + '-' + S.run.stage + '. Checkpoint saved', 1.8); sfx('stageclr'); }
  else if (!newChap) toast('Round ' + S.run.chap + '-' + S.run.stage + '-' + S.run.room, 1.1);
  // a checkpoint at the start of every stage, and the stage's earnings go in the bank
  if (newStage) { msBump('stage', 1); if (S.run.vet) msBump('vstage', 1); }
  if (S.run.hold) { if (S.run.room === 1 && newStage) bankStage(); S.run.rr = S.run.room === 1 ? 1 : S.run.rr; return; }
  if (S.run.room === 1 && S.net && !S.run.hold) UI.netCk = { chap: S.run.chap, stage: S.run.stage, seed: S.run.seed, picks: S.me.picks.slice() };
  if (S.run.room === 1) { if (newStage) bankStage(); if (!S.net) ckSet(S.run.chap, { stage: S.run.stage, cls: S.run.cls, picks: S.me.picks.slice(), seed: S.run.seed }, S.run); S.run.revived = false; S.run.rr = 1; }
  if (!S.net) store.set('fr_save', { war: S.run.war, warDef: S.run.warDef, short: S.run.short, vet: S.run.vet, v: 3, cls: S.run.cls, chap: S.run.chap, stage: S.run.stage, room: S.run.room, seed: S.run.seed, picks: S.me.picks, hp: S.me.hp, kills: S.run.kills, revived: S.run.revived, coins: S.run.coins, xp: S.run.xp, loot: S.run.loot });
  const p = prog(), g = gRoom(); if (g > p.best) { p.best = g; store.set('fr_prog', p); }
}
// both host and guests run this when a new room starts
function enterRoom() {
  setArena((window.ARENA && window.ARENA.n) || 1); modeArena();
  S.rm = genRoom(S.run.seed + (S.run.stage || 1) * 7919, S.run.chap, S.run.room);
  invSetup(); modeSetup();
  if (S.run.room === 1 || !S.sst) S.sst = { k: 0, tk: 0, dd: 0, rv: 0 };
  if (S.net && !S.run.hold) store.set('fr_sqsave', { t: Date.now(), cls: S.run.cls, chap: S.run.chap, stage: S.run.stage || 1, room: S.run.room, seed: S.run.seed, short: S.run.short, vet: S.run.vet, picks: S.me.picks.slice(), hp: S.me.hp, kills: S.run.kills, coins: S.run.coins || 0, xp: S.run.xp || 0, loot: 0 });
  S.en = []; S.eb = []; S.pb = []; S.hz = []; S.gren = []; S.cos = []; S.tally = {}; S.burns = {}; S.slows = {};
  S.doorOpen = false; V.bgKey = ''; S.fade = 1;
  const me = S.me, seat = S.seat || 0;
  me.x = SPAWN.x + [0, -34, 34, -68][seat] * (W > 360 ? 1.4 : 1); me.y = SPAWN.y - (seat === 3 ? 0 : 0); me.aim = -Math.PI / 2; me.iframe = 1; me.furyN = 0; me.momN = 0; me.secUsed = 0; if (me.up.medkit && !me.dn) me.hp = Math.min(me.mhp, me.hp + me.mhp * .1 * me.up.medkit); me.dashT = 0; me.lungeCd = 1.5; me.thornHit = {}; for (const q of me.pets || []) { q.x = me.x + rnd(-20, 20); q.y = me.y + 18; }
  me.tankT = me.up.tank ? 10 + (metaStats().tank || 0) : 0; me.veh = me.tankT > 0 ? 'tank' : null; if (me.tankT > 0) me.vhp = me.vmhp = Math.round(vehHp() * .55); S.drops = [];
  startVehicle(me); S.rvT = {};
  if (me.dn) { me.dn = false; me.hp = Math.round(me.mhp * (.3 + (metaStats().revHp || 0))); toast('Back in the fight', 1.2); }
  driveStart(me);
  S.botPath = bfs(S.rm, [navCell(CXA, 30)]);
}
function setPhase(ph) {
  const old = S.phase; if (old === ph) return;
  S.phase = ph; S.phaseStart = S.time;
  if (ph === 'over') for (const e of S.en) if (e.br) brainEnd(e, false);
  onPhase(old, ph);
}
function onPhase(old, ph) {
  if (ph === 'pick') {
    if (old === 'fight' && S.rm && S.rm.boss) unlockFromBoss(S.run.chap, effStage());
    if (old === 'fight') { statAdd('rounds'); if (S.rm && S.rm.house) statAdd('houses'); if (S.cap && S.cap.done) statAdd('invasions'); if (S.esc && S.esc.done && !S.esc.dead) statAdd('convoys'); if (sabRound()) statAdd('sabotages'); if (vehRound()) statAdd('vehicles'); saveMeta(); }
    if (old === 'fight') { toast(S.rm && S.rm.boss ? 'Stage ' + S.run.chap + '-' + (S.run.stage || 1) + ' clear!' : 'Round clear!', 1.4); if (S.me && !S.me.dn) S.me.hp = Math.min(S.me.mhp, S.me.hp + S.me.mhp * (.1 + (metaStats().clearHeal || 0))); S.eb = []; S.hz = []; }
    if (old === 'fight' && S.rm && S.rm.boss && !S.run.hold) { showMvp(); return; }
    setTimeout(maybePick, old === 'fight' ? 650 : 50);
  }
  if (ph === 'door') { S.doorOpen = true; sfx('door'); if (old === 'pick') toast('Gate open. Move up!', 1.3); }
  if (ph === 'fight') S.doorOpen = false;
  if (ph === 'over' || ph === 'win') { sfx(ph === 'win' ? 'win' : 'lose'); setTimeout(() => showEnd(ph === 'win'), ph === 'win' ? 1800 : 900); }
}
// authority (solo or host) logic each frame
function authorityStep(dt) {
  if (S.phase === 'fight') {
    updateSpawns(dt); updateFlow(dt); updateEnemies(dt); invTick(dt); paraTick(); modeTick(dt);
    if (!S.spawnQ.length && !S.wave2 && !S.en.length && !(S.cap && !S.cap.done) && !modeBlocksClear()) {
      S.roomCleared = true;
      if (S.rm.boss && S.run.war) { warBattleEnd(true); setPhase('win'); return; }
      if (S.rm.boss && (S.run.stage || 1) >= stagesOf(S.run.chap, S.run.short)) { unlockFromBoss(S.run.chap, effStage()); setPhase('win'); return; }
      // an upgrade after every second round and after each stage boss
      if (S.run.room % 3 === 0 || S.rm.boss) S.pk++;
      setPhase('pick');
    }
  } else if (S.phase === 'pick') {
    const waiting = netPicksWaiting();
    if (S.myPk >= S.pk && !waiting) setPhase(S.roomCleared ? 'door' : 'fight');
  } else if (S.phase === 'door') {
    if (S.run.hold) { advanceRoom(); return; }
    const inDoor = playersAlive().some(p => p.y < 26 && p.x > DOOR_X0 && p.x < DOOR_X1);
    if (inDoor) advanceRoom();
  }
  if (S.phase === 'fight' || S.phase === 'door' || S.phase === 'pick') {
    const all = [S.me, ...[...S.mates.values()].filter(m => m.inGame)];
    if (all.length && all.every(p => p.dn)) setPhase('over');
  }
}
function maybePick() {
  if (S.phase !== 'pick' || !S.me || S.myPk >= S.pk || UI.ov) return;
  const opts = offerPicks(S.me), owed = S.pk - S.myPk;
  openOv(`<h2>Pick an upgrade</h2><p class="muted">${owed > 1 ? owed + ' picks left' : 'Your choice stays for the whole run.'}</p><div class="picks">${opts.map(id => { const n = S.me.up[id] || 0; return `<button class="pk" data-up="${id}"><canvas></canvas><span><b>${UP[id].n}${n ? ` <em>level ${n + 1}</em>` : ''}</b><small>${UP[id].tag && UP[id].tag !== 'gun' ? `<span style="color:${STY_C[UP[id].tag]};font-weight:700">${STY_N[UP[id].tag]} · </span>` : ''}${UP[id].d}</small></span></button>`; }).join('')}</div>${S.run && S.run.rr > 0 ? '<button class="ghost" id="bReroll" style="margin-top:10px">Reroll these picks (1 free per stage)</button>' : ''}`);
  const rb = $('#bReroll'); if (rb) rb.onclick = () => { S.run.rr--; closeOv(); sfx('reroll'); setTimeout(maybePick, 60); };
  document.querySelectorAll('.pk').forEach(b => { upIcon(b.querySelector('canvas'), b.dataset.up); b.onclick = () => { closeOv(); applyPick(S.me, b.dataset.up); S.myPk++; netPub(true); if (S.myPk < S.pk) setTimeout(maybePick, 120); else if (S.net && S.phase === 'pick') toast('Waiting for your squad…', 2); }; });
  if (S.bot) setTimeout(() => { const b = document.querySelector('.pk'); if (b) b.click(); }, 150);
}
function onMeDown() {
  statAdd('downs');
  if (!S.net) {
    if (!S.run.revived) {
      S.paused = true;
      openOv(`<h2>You're down</h2><p class="muted">You can get back up once per ${S.run.hold ? 'game in Hold the Line' : 'stage'}.</p><div class="row"><button class="main" id="bRev">Get back up</button><button class="ghost" id="bGive">End the run</button></div>`);
      $('#bRev').onclick = () => { closeOv(); S.paused = false; if (!S.run || !S.me) return; S.run.revived = true; const p = S.me; p.dn = false; p.hp = Math.round(p.mhp * Math.min(1, .5 + (metaStats().revHp || 0))); p.iframe = 2.5; S.eb = S.eb.filter(b => dist2(b.x, b.y, p.x, p.y) > 140 * 140); ring(p.x, p.y, '#6fdc4e', 30); };
      $('#bGive').onclick = () => { closeOv(); S.paused = false; setPhase('over'); };
      if (S.bot) setTimeout(() => { const b = $('#bRev'); if (b) b.click(); }, 200);
    } else setPhase('over');
  } else toast('You\'re down. A squadmate can stand next to you to revive you.', 2.6);
}
function showEnd(win) {
  if (S.scr !== 'game') return;
  const r = S.run, mins = Math.max(1, Math.round((Date.now() - r.t0) / 60000)), c = CHAPS[r.chap - 1];
  if (!S.net) store.del('fr_save'); else store.del('fr_sqsave');
  const p = prog();
  if (win && !r.war && r.chap >= p.unl && r.chap < NCHAP) p.unl = r.chap + 1;
  if (r.war && !win) warBattleEnd(false);
  p.best = Math.max(p.best || 0, gRoom()); store.set('fr_prog', p);
  if (win && !S.net && !r.war) ckSet(r.chap, null, r);
  const held = r.hold ? Math.max(0, holdWaves()) : 0; if (r.hold) holdRecord(held);
  const got = bankRun(win) || { coins: 0, xp: 0, ups: 0, items: [] };
  statAdd('coins', got.coins); statRunEnd(win);
  if (win && !r.hold && !(r.war && (r.stage || 1) < 5 && !CHAPS[r.chap - 1].final)) msBump('gen', 1);
  const wS = r.war ? warSec(r.war) : null;
  const title = wS ? (win ? (r.warDef ? wS.n + ' held!' : wS.n + ' is free!') : (r.warDef ? wS.n + ' has fallen' : 'The attack on ' + wS.n + ' failed')) : r.hold ? 'You held the line for ' + held + ' wave' + (held === 1 ? '' : 's') : win ? (c.final ? 'Victory in Europe!' : c.gen + ' is beaten!') : 'Mission failed';
  const next = CHAPS[r.chap];
  const line = r.hold ? 'Your best stands are on the board below.' : win ? (c.final ? 'Hitler is beaten and the war in Europe is over. Great work, soldier.' : 'Mission ' + r.chap + ' is done. ' + (next.final ? 'All ten commanders are beaten. The final assault on Hitler is open.' : 'Level ' + (r.chap + 1) + ' is open: ' + next.gen + '.')) : 'You made it to round ' + r.chap + '-' + r.stage + '-' + r.room + '. You keep everything you picked up' + (S.net ? '.' : ', and you can retry from the start of Stage ' + r.chap + '-' + r.stage + '.');
  const line2 = r.war ? esc(r.warMsg || (S.net === 'guest' ? 'Your squad leader\'s war map is updated.' : '')) : null;
  const nextB = r.war ? '<button class="main" id="bWarBack">Back to the war map</button>' : win && !c.final && !S.net ? '<button class="main" id="bNext">Next level</button>' : '';
  const retry = !win && !S.net && !r.hold && !r.war ? `<button class="main" id="bRetry">Continue from stage ${r.chap}-${r.stage}</button>` : '';
  const sqCont = !win && S.net === 'host' && !r.hold && !r.war ? `<button class="main" id="bSqCont">Continue squad from stage ${r.chap}-${r.stage}</button>` : !win && S.net === 'guest' && !r.hold && !r.war ? `<p class="muted" style="font-size:15px">Your host can continue the squad from stage ${r.chap}-${r.stage}.</p>` : '';
  openOv(`<h2>${title}</h2><p class="muted">${line2 != null ? line2 : line}</p>
    <div class="loot"><span>🪙 +${got.coins} coins</span><span>⭐ +${got.xp} XP</span>${got.ups ? `<span>Rank up! Now rank ${META.lv}</span>` : ''}</div>
    ${got.items.length ? `<p style="margin-top:10px">Loot:</p><p>${got.items.map(itemLine).join('<br>')}</p>` : ''}${r.hold ? holdBoardHtml(holdBoard().findIndex(x => x.w === held)) : ''}
    <p class="muted" style="font-size:16px">${r.kills} enemies down · ${S.me.picks.length} upgrades · ${mins} min</p>${r.hold ? '' : recapHtml()}
    ${sqCont}<div class="row">${S.net ? '<button class="' + (sqCont.startsWith('<button') ? '' : 'main') + '" id="bSquad">Back to the squad</button>' : nextB + retry + `<button class="${nextB || retry ? '' : 'main'}" id="bAgain">${win ? 'Play again' : 'Pick another soldier'}</button>`}${got.items.length || got.ups ? '<button id="bGear">' + (got.ups ? 'Spend skill points' : 'Open the Armory') + '</button>' : ''}<button class="ghost" id="bMenu">Main menu</button></div>`);
  const a = $('#bAgain'); if (a) a.onclick = () => { UI.clsMode = r.hold ? 'hold' : 'solo'; UI.chap = r.chap; openClasses(); };
  const wb = $('#bWarBack'); if (wb) wb.onclick = () => openWar();
  const n = $('#bNext'); if (n) n.onclick = () => { UI.chap = r.chap + 1; UI.clsMode = 'solo'; openClasses(); };
  const rt = $('#bRetry'); if (rt) rt.onclick = () => { const ck = ckGet(r.chap, r); if (ck) startRun({ cls: ck.cls, chap: r.chap, stage: ck.stage, seed: ck.seed, ck, short: r.short, vet: r.vet }); else startRun({ cls: r.cls, chap: r.chap, stage: 1, seed: r.seed, short: r.short, vet: r.vet }); };
  const gb = $('#bGear'); if (gb) gb.onclick = () => { if (S.net) { clearTimeout(UI.sqT); netBackToLobby(); UI.retLobby = true; } else netLeave(); got.ups ? openSkills() : openArmory(); };
  const sq = $('#bSquad'); if (sq) sq.onclick = () => { clearTimeout(UI.sqT); netBackToLobby(); };
  const sc = $('#bSqCont'); if (sc) sc.onclick = () => { clearTimeout(UI.sqT); netBackToLobby(); netHostStart({ chap: r.chap, stage: r.stage || 1, seed: r.seed, vet: r.vet }); };
  // in a squad everyone heads back to the squad lobby together; the host's next pick is the next mission
  if (S.net) {
    if (S.net === 'host' && win && !c.final && !r.hold) UI.chap = Math.min(NCHAP, r.chap + 1);
    let left = 15; const tick = () => { const b = $('#bSquad'); if (!b || S.scr !== 'game') return; if (--left <= 0) return netBackToLobby(); b.textContent = 'Back to the squad (' + left + ')'; UI.sqT = setTimeout(tick, 1000); };
    clearTimeout(UI.sqT); UI.sqT = setTimeout(tick, 1000);
  }
  $('#bMenu').onclick = () => { netLeave(); go('menu'); };
}
$('#pauseB').onclick = () => {
  if (UI.ov) return;
  if (!S.net) S.paused = true;
  openOv(`<h2>${S.net ? 'Menu' : 'Paused'}</h2>${S.net ? '<p class="muted">The squad keeps playing while this is open.</p>' : ''}<div class="row"><button class="main" id="bRes">Resume</button><button id="bPUps">Your upgrades</button><button id="bPStats">Stats</button><button id="bMute">${S.muted ? 'Sound on' : 'Sound off'}</button><button class="ghost" id="bQuit">${S.net ? 'Leave the squad' : 'Quit to menu'}</button></div>${S.net ? '' : '<p class="muted" style="font-size:15px">Your run is saved from the start of this room.</p>'}`);
  $('#bRes').onclick = () => { closeOv(); S.paused = false; };
  $('#bPStats').onclick = () => { closeOv(); openStats(true); };
  $('#bPUps').onclick = () => { closeOv(); openRunUps(); };
  $('#bMute').onclick = () => { S.muted = !S.muted; $('#bMute').textContent = S.muted ? 'Sound on' : 'Sound off'; };
  $('#bQuit').onclick = () => { closeOv(); S.paused = false; if (S.net) bankRun(false); netLeave(); go('menu'); };
};
document.addEventListener('visibilitychange', () => { if (document.hidden && S.scr === 'game' && !S.net && !UI.ov && S.phase === 'fight') $('#pauseB').click(); });

// ---------- HUD ----------
let hudT = 0;
function hud(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = .1;
  const p = S.me; if (!p) return;
  $('#hpU').style.width = clamp(p.hp / p.mhp * 100, 0, 100) + '%';
  $('#hpT').textContent = Math.ceil(p.hp) + ' / ' + p.mhp;
  $('#roomL').textContent = (S.run.vet ? 'V ' : '') + (S.run.hold ? 'Wave ' + (((S.run.stage || 1) - 1) * 10 + S.run.room) : S.run.chap + '-' + (S.run.stage || 1) + '-' + S.run.room) + (S.rm && S.rm.boss ? ' Boss' : '');
  $('#hpBar').classList.toggle('veh', !!(p.tankT > 0 && p.veh));
  if (p.tankT > 0 && p.veh) { $('#hpU').style.width = clamp(p.vhp / p.vmhp * 100, 0, 100) + '%'; $('#hpT').textContent = (p.veh === 'tank' ? 'Tank ' : p.veh === 'run' ? 'Truck ' : 'Jeep ') + Math.ceil(p.vhp) + ' · You ' + Math.ceil(p.hp); }
  const ur = ultReady(), ub = $('#ultB'); ub.classList.toggle('on', ur); if (ur && ub.dataset.u !== window.myUlt()) { ub.dataset.u = window.myUlt(); ub.textContent = ultName(ub.dataset.u) + '!'; } $('#ultU').style.width = (p.ult || 0) + '%'; $('#ultM').classList.toggle('full', (p.ult || 0) >= 100);
  if (S.rvNear) { const t = S.rvT[S.rvNear.peer] || 0; $('#rvL').textContent = 'Reviving ' + S.rvNear.name + '… ' + Math.round(t / 2.2 * 100) + '%'; $('#rvL').classList.add('on'); } else $('#rvL').classList.remove('on');
  $('#coinL').textContent = '🪙 ' + (S.run.coins || 0);
  const boss = S.en.find(e => EN[e.t].boss && !e.spawnT);
  $('#bossBar').classList.toggle('on', !!boss);
  const C = S.cap; $('#capB').classList.toggle('on', !!C && S.phase === 'fight'); if (C) { $('#capU').style.width = Math.round(C.p * 100) + '%'; { const pre = C.pts ? 'Point ' + (C.i + 1) + ' of ' + C.pts.length + ' · ' : ''; $('#capT').textContent = C.done ? 'HQ taken!' : pre + (C.bossUp ? 'Destroy the ' + EN[invBossType()].name + ' to take the HQ' : C.contested ? 'Clear them out of the ring!' : C.p > 0 ? 'Capturing ' + Math.floor(C.p * 100) + '%' : 'Get to the ring to capture it'); } $('#capB').classList.toggle('hot', C.contested); }
  if (boss) { $('#bossN').textContent = (boss.t === 'general' ? CHAPS[S.run.chap - 1].gen : EN[boss.t].name) + (boss.bph > 1 ? ' · Phase ' + Math.min(3, boss.bph === 4 ? 3 : boss.bph) : ''); $('#bossU').style.width = clamp(boss.hp / boss.mhp * 100, 0, 100) + '%'; }
  const ms = [...S.mates.values()].filter(m => m.inGame);
  const html = ms.map(m => `<div class="mate${m.dn ? ' dn' : ''}">${esc(m.name)}<i${m.vp != null ? ' class="veh"' : ''}><u style="width:${m.vp != null ? m.vp : clamp(m.hp / (m.mhp || 1) * 100, 0, 100)}%"></u></i></div>`).join('');
  if ($('#mates').innerHTML !== html) $('#mates').innerHTML = html;
}

// ---------- input ----------
cv.addEventListener('pointerdown', e => {
  audioOn();
  if (S.scr !== 'game' || IN.id != null) return;
  IN.id = e.pointerId; IN.active = true; IN.ox = e.clientX; IN.oy = e.clientY; IN.jx = IN.jy = 0;
  try { cv.setPointerCapture(e.pointerId); } catch (_) { }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== IN.id) return;
  let dx = e.clientX - IN.ox, dy = e.clientY - IN.oy; const l = Math.hypot(dx, dy), R0 = 52;
  if (l > R0) { IN.ox += dx / l * (l - R0); IN.oy += dy / l * (l - R0); dx = e.clientX - IN.ox; dy = e.clientY - IN.oy; }
  IN.jx = dx / R0; IN.jy = dy / R0;
});
const endPtr = e => { if (e.pointerId !== IN.id) return; IN.id = null; IN.active = false; IN.jx = IN.jy = 0; };
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
window.addEventListener('keydown', e => { IN.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true; if (e.key === 'Escape' && S.scr === 'game') $('#pauseB').click(); });
window.addEventListener('keyup', e => { IN.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
window.addEventListener('blur', () => { IN.keys = {}; IN.id = null; IN.active = false; IN.jx = IN.jy = 0; });
window.addEventListener('resize', () => { readSafe(); resize(); });
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- bot (used by the automated tests) ----------
function botInput() {
  const p = S.me; if (!p || p.dn) return { x: 0, y: 0 };
  // if the bot has been pressing against cover without moving, step aside for a moment
  const B = S.botStk || (S.botStk = { x: p.x, y: p.y, t: S.time, nx: 0, ny: 0, until: 0 });
  if (S.time < B.until) return { x: B.nx, y: B.ny };
  if (Math.hypot(p.x - B.x, p.y - B.y) > 12) { B.x = p.x; B.y = p.y; B.t = S.time; }
  else if (S.time - B.t > (S.phase === 'door' ? 2.5 : p.veh === 'run' ? 1.5 : 8)) { const a = Math.random() * 6.283; B.nx = Math.cos(a); B.ny = Math.sin(a); B.until = S.time + .7; B.t = S.time; }
  if (S.phase === 'door' && S.botPath) return p.y < 70 && p.x > DOOR_X0 + 8 && p.x < DOOR_X1 - 8 ? { x: (CXA - p.x) * .05, y: -1 } : followPath(p, S.botPath, CXA, -20);
  if (S.phase !== 'fight') return { x: 0, y: 0 };
  if (p.veh === 'run' && S.drv) return drvBot(p);
  if (S.cap && !S.cap.done && dist2(p.x, p.y, S.cap.x, S.cap.y) < (S.cap.r * .55) ** 2) return invBot(p);
  // dodge incoming bullets
  let ax = 0, ay = 0;
  for (const b of S.eb) {
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
    if (d < 40 && (b.vx * dx + b.vy * dy) > 0) { const s = Math.sign(b.vx * dy - b.vy * dx) || 1; ax += -b.vy * s / Math.hypot(b.vx, b.vy); ay += b.vx * s / Math.hypot(b.vx, b.vy); }
  }
  for (const h of S.hz) if (dist2(h.x, h.y, p.x, p.y) < (h.r + 14) ** 2) { ax += p.x - h.x; ay += p.y - h.y; }
  for (const e of S.en) { if (e.spawnT > 0) continue; const d = Math.sqrt(dist2(e.x, e.y, p.x, p.y)); if (d < e.r + 20) { ax += (p.x - e.x) / d * 2; ay += (p.y - e.y) / d * 2; } }
  if (Math.hypot(ax, ay) > .3) return { x: ax, y: ay };
  const ib = invBot(p); if (ib) return ib;
  const eb2 = escBot(p); if (eb2) return eb2;
  const t = nearestEnemy(p.x, p.y, 1e4, true, true);
  const w = wpOf(p), reach = w.lob ? 260 : w.melee ? w.bs * w.life * .8 + 8 : w.bs * w.life * .85;
  if (t && (!los(S.rm, p.x, p.y, t.x, t.y) || Math.hypot(t.x - p.x, t.y - p.y) > reach + t.r)) {
    S.botEnT = (S.botEnT || 0) - 1 / 60;
    if (S.botEnT <= 0 || !S.botEn) { S.botEnT = .5; S.botEn = bfs(S.rm, S.en.filter(e => !e.spawnT).map(e => navCell(e.x, e.y))); }
    return followPath(p, S.botEn, t.x, t.y);
  }
  return { x: 0, y: 0 };
}
function followPath(p, field, fx, fy) {
  const i = navCell(p.x, p.y), x = i % NCOLS, y = (i / NCOLS) | 0; let best = field[i], bx = x, by = y;
  const ok = (cx, cy) => cx >= 0 && cy >= 0 && cx < NCOLS && cy < NROWS && field[cy * NCOLS + cx] < 1e8;
  for (let k = 0; k < 8; k++) { const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k]; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= NCOLS || ny >= NROWS) continue; if (dx && dy && !(ok(x + dx, y) && ok(x, y + dy))) continue; const v = field[ny * NCOLS + nx]; if (v < best) { best = v; bx = nx; by = ny; } }
  const tx = best < field[i] ? bx * NC + NC / 2 : fx, ty = best < field[i] ? by * NC + NC / 2 : fy;
  return { x: tx - p.x, y: ty - p.y };
}

// ---------- main loop ----------
let last = performance.now();
// one step of the game rules (also used by the bot test harness, which runs it without drawing)
function simStep(dt) {
  S.time += dt;
  S.fade = Math.max(0, S.fade - dt * 2.5);
  if (S.net === 'guest') netGuestStep(dt); else authorityStep(dt);
  updateMe(dt);
  updatePB(dt);
  updateEB(dt, S.time);
  if (S.net === 'guest') updateGuestEffects(dt);
  updateCosmetic(dt);
  updateCoins(dt);
  updateFx(dt);
  if (NET.nr) netTick(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (S.harness) return;
  let dt = Math.min(.05, (now - last) / 1000); last = now;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('on'); }
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('#banner').classList.remove('on'); }
  if (S.scr === 'game' && S.run && S.rm) {
    if (!S.paused) simStep(dt);
    hud(dt);
  } else if (NET.nr) netTick(dt);
  render();
}
