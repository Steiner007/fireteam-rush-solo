// ===== gear, coins, XP and the skill tree (saved on this phone) =====
const RAR = [
  { n: 'Common', c: '#c9c9c0', m: 1, max: 10 },
  { n: 'Great', c: '#6fdc4e', m: 1.25, max: 20 },
  { n: 'Rare', c: '#4fa8ff', m: 1.55, max: 30 },
  { n: 'Epic', c: '#c46bff', m: 1.9, max: 40 },
  { n: 'Legendary', c: '#ffb12b', m: 2.4, max: 50 }
];
const SLOTS = [
  { id: 'weapon', n: 'Weapon' }, { id: 'helmet', n: 'Helmet' }, { id: 'vest', n: 'Vest' }, { id: 'boots', n: 'Boots' },
  { id: 'pack', n: 'Pack' }, { id: 'charm1', n: 'Charm' }, { id: 'charm2', n: 'Charm' }
];
// gear templates. s = stats at level 1 of a Common item (scaled by rarity and level)
const GEAR = {
  garand: { slot: 'weapon', n: 'M1 Garand', s: { atk: .06 }, d: 'Semi-auto rifle. Hits hard, fires steady.' },
  carbine: { slot: 'weapon', n: 'M1 Carbine', s: { atk: .05, spd: .02 }, d: 'Light and quick. You move a little faster.' },
  thompson: { slot: 'weapon', n: 'Thompson', s: { atk: .05 }, d: 'Fast-firing submachine gun. Short range spray.' },
  bar: { slot: 'weapon', n: 'BAR', s: { atk: .06 }, d: 'Heavy automatic rifle. Long bursts of big rounds.' },
  trench: { slot: 'weapon', n: 'Trench Shotgun', s: { atk: .06, hp: 20 }, d: 'Five pellets a shot. Shoves enemies back.' },
  bazooka: { slot: 'weapon', n: 'Bazooka', s: { atk: .07 }, d: 'Slow rockets that blow up groups.' },
  flamer: { slot: 'weapon', n: 'M2 Flamethrower', s: { atk: .05, hp: 20 }, d: 'Short-range fire that keeps burning.' },
  springfield: { slot: 'weapon', n: 'Springfield', s: { atk: .07, crit: .02 }, d: 'Scoped bolt rifle. Huge shots that go through.' },
  knife: { slot: 'weapon', n: 'Trench Knife', s: { atk: .05, melee: .04 }, d: 'Fast slashes up close. Hits everything in front of you.' },
  shovel: { slot: 'weapon', n: 'Entrenching Shovel', s: { atk: .06, hp: 20 }, d: 'Big slow swings that shove and slow enemies.' },
  nades: { slot: 'weapon', n: 'Grenade Bag', s: { atk: .05, boom: .04 }, d: 'Lob grenades over cover at groups.' },
  m1helm: { slot: 'helmet', n: 'M1 Helmet', s: { hp: 40 }, d: 'Standard steel pot. More health.' },
  parahelm: { slot: 'helmet', n: 'Paratrooper Helmet', s: { hp: 25, dodge: .015 }, d: 'Strapped tight. Health and dodge.' },
  jacket: { slot: 'vest', n: 'Field Jacket', s: { hp: 60 }, d: 'Warm and tough. Lots of health.' },
  flak: { slot: 'vest', n: 'Flak Vest', s: { hp: 30, armor: .04 }, d: 'Steel plates. Takes less damage.' },
  trenchcoat: { slot: 'vest', n: 'Trench Coat', s: { hp: 30, guard: .03 }, d: 'Heavy wool. Take less damage standing still.' },
  jump: { slot: 'boots', n: 'Jump Boots', s: { spd: .04, dodge: .01 }, d: 'Run faster, dodge more.' },
  combat: { slot: 'boots', n: 'Combat Boots', s: { hp: 30, armor: .02 }, d: 'Heavy soles. Health and armor.' },
  ammo: { slot: 'pack', n: 'Ammo Pouch', s: { rate: .04 }, d: 'Faster reloads, faster shooting.' },
  tnt: { slot: 'pack', n: 'Demo Pack', s: { boom: .06 }, d: 'Extra charges. Bigger explosions.' },
  medbag: { slot: 'pack', n: 'Medic Bag', s: { regen: .5, hp: 15 }, d: 'Heals you slowly during fights.' },
  tags: { slot: 'charm', n: 'Dog Tags', s: { hp: 30 }, d: 'Your name, close to your heart.' },
  heart: { slot: 'charm', n: 'Purple Heart', s: { regen: .45 }, d: 'Heal a little every second.' },
  lucky: { slot: 'charm', n: 'Lucky Coin', s: { coin: .12 }, d: 'More coins from every enemy.' },
  rabbit: { slot: 'charm', n: "Rabbit's Foot", s: { dodge: .025 }, d: 'Bullets just miss you more often.' },
  star: { slot: 'charm', n: 'Silver Star', s: { atk: .05 }, d: 'For bravery. More damage.' },
  compass: { slot: 'charm', n: 'Pocket Compass', s: { crit: .025, xp: .05 }, d: 'Crit chance and a bit more XP.' },
  whetstone: { slot: 'charm', n: 'Whetstone', s: { melee: .06 }, d: 'Keeps a blade sharp. More melee damage.' },
  binocs: { slot: 'charm', n: 'Binoculars', s: { long: .06 }, d: 'Spot them early. More damage at range.' },
  whistle: { slot: 'charm', n: 'Dog Whistle', s: { pet: .08 }, d: 'Your dogs, squadmate and strikes hit harder.' },
  shells: { slot: 'charm', n: 'Spent Shell', s: { close: .06 }, d: 'From your first shotgun. More close-range damage.' }
};
const GEAR_IDS = Object.keys(GEAR);
const STAT_N = { atk: 'Damage', rate: 'Fire rate', crit: 'Crit chance', critd: 'Crit damage', hp: 'Health', armor: 'Armor', regen: 'Heal per sec', dodge: 'Dodge', spd: 'Move speed', coin: 'Coins', xp: 'XP', bossDmg: 'Boss damage', luck: 'Better loot', tank: 'Tank time', startPick: 'Starting upgrades', clearHeal: 'Heal on room clear', sqAtk: 'Squad damage', sqHp: 'Squad health', revHp: 'Health when back up', melee: 'Melee damage', close: 'Close-range damage', long: 'Long-range damage', boom: 'Explosion damage', pet: 'Pet and call-in damage', guard: 'Less damage standing still', reach: 'Melee and flame reach' , ult: 'Barrage charge', veh: 'Vehicle power', eliteDmg: 'Elite damage' };
const fmtStat = (k, v) => ['hp', 'sqHp', 'regen', 'tank', 'startPick'].includes(k) ? (k === 'regen' ? '+' + v.toFixed(1) : '+' + Math.round(v)) + (k === 'tank' ? 's' : '') : '+' + Math.round(v * 1000) / 10 + '%';

// skill tree: 4 branches, 10 skills each, 3 ranks each. Skill i needs i*2 points in its branch.
const SKILLS = [
  { id: 'fire', n: 'Firepower', c: '#ff7a1a', list: [['Steady Aim', 'atk', .03], ['Quick Hands', 'rate', .03], ['Sharp Eye', 'crit', .02], ['Hollow Points', 'critd', .1], ['Heavy Rounds', 'atk', .04], ['Trigger Discipline', 'rate', .04], ['Tank Buster', 'bossDmg', .06], ['Marksman Course', 'crit', .03], ['Overkill', 'critd', .15], ['Veteran', 'atk', .06]] },
  { id: 'def', n: 'Defense', c: '#4fa8ff', list: [['Tough', 'hp', 15], ['Thick Skin', 'armor', .02], ['Field Dressing', 'regen', .25], ['Duck and Cover', 'dodge', .015], ['Iron Will', 'hp', 25], ['Flak Lining', 'armor', .03], ['Stubborn', 'revHp', .1], ['Dug In', 'hp', 35], ['Hardened', 'armor', .03], ['Unbreakable', 'hp', 50]] },
  { id: 'sq', n: 'Squad support', c: '#6fdc4e', list: [['Buddy System', 'sqAtk', .03], ['Corpsman', 'clearHeal', .03], ['Stick Together', 'sqHp', 15], ['Medic Training', 'regen', .2], ['Cover Fire', 'sqAtk', .04], ['Back on Your Feet', 'revHp', .1], ['Band of Brothers', 'sqHp', 25], ['Patch Up', 'clearHeal', .04], ['Fire Team', 'sqAtk', .05], ['Never Leave a Man', 'sqHp', 40]] },
  { id: 'ut', n: 'Utility', c: '#ffd65a', list: [['Scavenger', 'coin', .05], ['Quick Study', 'xp', .05], ['Fleet Foot', 'spd', .02], ['Lucky Find', 'luck', .05], ['Tank Crew', 'tank', 1], ['Treasure Hunter', 'coin', .08], ['Head Start', 'startPick', 1], ['Pathfinder', 'spd', .03], ['Field Promotion', 'xp', .1], ['Quartermaster', 'luck', .08]] }
];
SKILLS.push(
  { id: 'cq', n: 'Close quarters', c: '#e2463a', list: [['Hand to Hand', 'melee', .04], ['Buckshot Drills', 'close', .04], ['Bayonet Training', 'reach', .04], ['Hold the Line', 'guard', .03], ['Knife Fighter', 'melee', .05], ['Room Clearer', 'close', .05], ['Dug Foxhole', 'guard', .04], ['Long Arms', 'reach', .05], ['Berserker', 'melee', .08], ['Breacher Elite', 'close', .08]] },
  { id: 'spec', n: 'Specialist', c: '#c46bff', list: [['Range Card', 'long', .04], ['Extra Charges', 'boom', .04], ['K9 Training', 'pet', .05], ['Spotter', 'long', .05], ['Sapper', 'boom', .05], ['Radio Man', 'pet', .06], ['Sharpshooter', 'long', .06], ['Demolition Expert', 'boom', .07], ['Fire Support', 'pet', .08], ['Ghost Sniper', 'long', .08]] }
);
// Build 11: every branch grows to 15 skills, plus three new branches
const SK_MORE = {
  fire: [['Armor Piercing', 'bossDmg', .08], ['Rapid Fire', 'rate', .05], ['Killer Instinct', 'crit', .03], ['Ricochet King', 'critd', .2], ['Master Gunner', 'atk', .08]],
  def: [['Bulletproof', 'armor', .03], ['Second Wind', 'regen', .3], ['Evasion', 'dodge', .02], ['Last Man Standing', 'revHp', .12], ['Mountain', 'hp', 70]],
  sq: [['Rally Point', 'sqAtk', .05], ['Combat Medic', 'clearHeal', .04], ['Medevac', 'revHp', .12], ['Shoulder to Shoulder', 'sqHp', 50], ['Squad Leader', 'sqAtk', .07]],
  ut: [['Supply Run', 'coin', .08], ['Officer School', 'xp', .1], ['Light Pack', 'spd', .03], ['Scrounger', 'luck', .08], ['Field Kitchen', 'clearHeal', .03]],
  cq: [['Brawler', 'melee', .06], ['Point Blank', 'close', .06], ['Spearhead', 'reach', .05], ['Bulwark', 'guard', .04], ['Warlord', 'melee', .1]],
  spec: [['Ballistics', 'long', .07], ['Big Bang', 'boom', .08], ['Pack Leader', 'pet', .08], ['Overwatch', 'long', .08], ['Danger Zone', 'boom', .1]]
};
for (const b of SKILLS) if (SK_MORE[b.id]) b.list.push(...SK_MORE[b.id]);
SKILLS.push(
  { id: 'veh', n: 'Motor pool', c: '#9ab04a', list: [['Driver Ed', 'veh', .04], ['Tank Crew II', 'tank', 1], ['Armor Plating', 'veh', .05], ['Door Gunner', 'veh', .05], ['Road Warrior', 'spd', .02], ['Spare Parts', 'veh', .06], ['Treads', 'veh', .06], ['Heavy Metal', 'veh', .07], ['Quick Call', 'tank', 1], ['Ace Driver', 'veh', .08], ['Overdrive', 'spd', .03], ['Steel Rain', 'veh', .08], ['Armored Column', 'veh', .09], ['Motor Sergeant', 'veh', .09], ['Iron Horse', 'veh', .12]] },
  { id: 'ops', n: 'Special ops', c: '#e85a9a', list: [['Radio Check', 'ult', .05], ['Forward Observer', 'ult', .06], ['Night Training', 'crit', .02], ['Killshot', 'critd', .12], ['Silent Step', 'dodge', .015], ['Fire Mission', 'ult', .08], ['Ambush', 'crit', .03], ['Executioner', 'critd', .15], ['Ghost', 'dodge', .02], ['Danger Close', 'ult', .1], ['Precision Strike', 'crit', .04], ['Deadeye', 'critd', .2], ['Phantom', 'dodge', .025], ['Shock and Awe', 'ult', .12], ['Rolling Thunder', 'ult', .15]] },
  { id: 'hunt', n: 'Big game', c: '#d8a03a', list: [['Tracker', 'eliteDmg', .05], ['Bounty', 'coin', .05], ['Trophy Hunter', 'bossDmg', .05], ['Elite Slayer', 'eliteDmg', .06], ['Field Study', 'xp', .05], ['Spoils of War', 'luck', .05], ['Giant Killer', 'bossDmg', .06], ['Marked Man', 'eliteDmg', .08], ['War Chest', 'coin', .08], ['Loot Hound', 'luck', .08], ['Commander Hunter', 'bossDmg', .08], ['Apex Predator', 'eliteDmg', .1], ['Battle Scholar', 'xp', .1], ['Fortune', 'luck', .1], ['General Killer', 'bossDmg', .12]] }
);
const SK_RANKS = 3;
const xpNeed = lv => 60 + lv * 40;

function freshMeta() { return { v: 1, pts3: 1, coins: 0, xp: 0, lv: 1, pts: 0, sk: {}, inv: [{ u: 1, t: 'garand', r: 0, lv: 1 }], eq: { weapon: 1 }, nid: 2, seen: {} }; }
let META = (() => { const m = store.get('fr_meta'); return m && m.v === 1 && Array.isArray(m.inv) ? m : freshMeta(); })();
// Build 11: a bonus point every 3rd level instead of every 5th; past levels count too
if (!META.pts3) { META.pts3 = 1; const lv = META.lv || 1; META.pts = (META.pts || 0) + Math.max(0, Math.floor(lv / 3) - Math.floor(lv / 5)); }
function saveMeta() { store.set('fr_meta', META); }
// Build 8: everyone gets a Trench Knife and a Grenade Bag to try the new play styles
if (!META.seen || !META.seen.b8) { META.seen = META.seen || {}; META.seen.b8 = 1; for (const t of ['knife', 'nades']) META.inv.push({ u: META.nid++, t, r: 0, lv: 1, nw: 1 }); store.set('fr_meta', META); }
const itemById = u => META.inv.find(i => i.u === u);
function itemStats(it) {
  const g = GEAR[it.t], r = RAR[it.r], k = r.m * (1 + (it.lv - 1) * .035), out = {};
  for (const s in g.s) out[s] = g.s[s] * k;
  return out;
}
const upCost = it => Math.round(80 * it.lv * (1 + it.r * .6) * (1 + it.lv * .06));
const sellVal = it => Math.round(30 * (1 + it.r * 1.5) + it.lv * 12);
function slotOf(it) { return GEAR[it.t].slot; }
// all bonuses from equipped gear and learned skills
let metaCache = null;
function metaStats() {
  if (metaCache) return metaCache;
  const o = {};
  const add = (k, v) => { o[k] = (o[k] || 0) + v; };
  for (const sl in META.eq) { const it = itemById(META.eq[sl]); if (it) { const st = itemStats(it); for (const k in st) add(k, st[k]); } }
  for (const b of SKILLS) b.list.forEach((s, i) => { const r = META.sk[b.id + i] | 0; if (r) add(s[1], s[2] * r); });
  campStats(o);
  metaCache = o; return o;
}
function metaChanged() { metaCache = null; saveMeta(); }
// the gear you have on, packed into one number for the 3D model and for squadmates
const GEAR_CODE = { h: ['', 'm1helm', 'parahelm'], v: ['', 'jacket', 'flak', 'trenchcoat'], b: ['', 'jump', 'combat'], p: ['', 'ammo', 'tnt', 'medbag'] };
window.myGear = () => {
  const g = s => { const it = itemById(META.eq[s]); return it ? it : null; }, ix = (list, it) => it ? Math.max(0, list.indexOf(it.t)) : 0;
  const h = g('helmet'), v = g('vest'), b = g('boots'), p = g('pack');
  return ix(GEAR_CODE.h, h) | ix(GEAR_CODE.v, v) << 2 | ix(GEAR_CODE.b, b) << 4 | ix(GEAR_CODE.p, p) << 6 | (h ? h.r : 0) << 8;
};
function myWeapon() { const it = itemById(META.eq.weapon); return it && WEAPONS[it.t] ? it.t : 'garand'; }
function branchPts(b) { let n = 0; const L = (SKILLS.find(x => x.id === b) || { list: [] }).list.length || 15; for (let i = 0; i < L; i++) n += META.sk[b + i] | 0; return n; }
const branchMax = b => (SKILLS.find(x => x.id === b) || { list: [] }).list.length * SK_RANKS;

// ----- during a run: coins and XP -----
function enemyDied(e) {
  if (!S.run) return;
  const boss = EN[e.t].boss, m = metaStats();
  S.run.xp = (S.run.xp || 0) + (boss ? 30 : (2 + (EN[e.t].cost || 1)) * (e.elite ? 3 : 1));
  const n = boss ? 14 : ((EN[e.t].cost || 1) + (R() < .5 ? 1 : 0)) * (e.elite ? 3 : 1);
  const v = Math.max(1, Math.round((boss ? 3 : 1) * (1 + (S.run.chap - 1) * .25) * (1 + (m.coin || 0))));
  S.coins = S.coins || [];
  for (let i = 0; i < n && S.coins.length < 120; i++) { const a = R() * TAU, s = rnd(30, 110); S.coins.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, v, t: 0 }); }
  if (boss) S.run.loot = (S.run.loot || 0) + 1;
}
function updateCoins(dt) {
  const p = S.me; if (!S.coins || !S.coins.length) return;
  const out = [];
  for (const c of S.coins) {
    c.t += dt;
    const pull = p && !p.dn && (c.t > .45 && (S.phase !== 'fight' || dist2(c.x, c.y, p.x, p.y) < 90 * 90 || c.t > 6));
    if (pull) { const a = Math.atan2(p.y - c.y, p.x - c.x), sp = 260 + c.t * 60; c.vx = Math.cos(a) * sp; c.vy = Math.sin(a) * sp; }
    else { c.vx *= 1 - dt * 4; c.vy *= 1 - dt * 4; }
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (p && dist2(c.x, c.y, p.x, p.y) < 16 * 16 && c.t > .3) { S.run.coins = (S.run.coins || 0) + c.v; sfx('coin'); continue; }
    if (c.t < 25) out.push(c);
  }
  S.coins = out;
}
function addXp(n) {
  META.xp += n; let ups = 0;
  while (META.xp >= xpNeed(META.lv)) { META.xp -= xpNeed(META.lv); META.lv++; META.pts++; ups++; if (META.lv % 3 === 0) META.pts++; }
  return ups;
}
function rollItem(chap, minR) {
  const m = metaStats(), luck = 1 + (m.luck || 0) + (chap - 1) * .18;
  const w = [60, 26 * luck, 10 * luck, 3 * luck * luck, .8 * luck * luck];
  let x = R() * w.reduce((a, b) => a + b), r = 0;
  while (x > w[r] && r < 4) { x -= w[r]; r++; }
  r = Math.max(r, minR || 0);
  const t = GEAR_IDS[Math.floor(R() * GEAR_IDS.length)];
  const it = { u: META.nid++, t, r, lv: 1, nw: 1 };
  META.inv.push(it); return it;
}
// bank what a stage earned: coins, XP and boss loot are kept at every stage checkpoint
function bankStage(bonusXp) {
  const r = S.run; if (!r) return;
  for (const c of S.coins || []) r.coins = (r.coins || 0) + c.v; S.coins = [];
  const m = metaStats();
  const vk = r.vet ? 1.5 : 1, coins = Math.round((r.coins || 0) * vk), xp = Math.round(((r.xp || 0) + (bonusXp == null ? 40 : bonusXp)) * (1 + (m.xp || 0)) * vk);
  // Veteran: one more piece of loot per stage boss, never below Rare
  const items = []; for (let i = 0; i < (r.loot || 0) + (r.vet && r.loot ? 1 : 0); i++) items.push(rollItem(r.chap, r.vet ? 2 : 1));
  META.coins += coins; const ups = addXp(xp); metaChanged();
  r.coins = 0; r.xp = 0; r.loot = 0;
  const g = r.got || (r.got = { coins: 0, xp: 0, ups: 0, items: [] }); g.coins += coins; g.xp += xp; g.ups += ups; g.items.push(...items);
}
// bank what is left when the run ends (win or loss)
function bankRun(win) {
  const r = S.run; if (!r || r.banked) return null;
  r.banked = true;
  if (win) { r.coins = (r.coins || 0) + 100 * r.chap; r.loot = (r.loot || 0) + 1; }
  bankStage((r.room - 1) * 4 + (win ? 200 : 0));
  if (win) { r.got.items.push(rollItem(r.chap, 0)); metaChanged(); }
  return r.got;
}
const itemLine = it => `<span style="color:${RAR[it.r].c}">${RAR[it.r].n} ${GEAR[it.t].n}</span>`;

// ----- Armory screen -----
const AR = { sel: null };
function openArmory() { AR.sel = null; go('armory'); drawArmory(); }
// gear score: used for the power number and the "better than what you wear" arrow
const itemScore = it => Math.round((12 + it.lv * 4) * RAR[it.r].m);
function armPower() { let n = 0; for (const s of SLOTS) { const it = itemById(META.eq[s.id]); if (it) n += itemScore(it); } return n; }
const STAT_C = { atk: '#ff8a3a', rate: '#ffd65a', crit: '#ff5a5a', critd: '#ff5a5a', hp: '#6fdc4e', armor: '#9fb3c8', regen: '#6fdc4e', dodge: '#7fd6ff', spd: '#7fd6ff', coin: '#ffcf4a', xp: '#c46bff', bossDmg: '#ff8a3a', luck: '#ffcf4a', melee: '#ff8a3a', close: '#ff8a3a', long: '#ff8a3a', boom: '#ff8a3a', pet: '#c9a36b' };
function statsSummary() {
  const m = metaStats(), keys = Object.keys(m).filter(k => m[k] && STAT_N[k]);
  return keys.length ? keys.map(k => `<span class="st"><i style="background:${STAT_C[k] || '#c9c9c0'}"></i>${STAT_N[k]}<b>${fmtStat(k, m[k])}</b></span>`).join('') : '<span class="muted" style="grid-column:1/-1">No bonuses yet. Equip gear and learn skills.</span>';
}
// is this bag item better than what you have on in that slot?
function betterThanWorn(it) {
  const sl = slotOf(it); if (sl === 'weapon') return false;
  const worn = sl === 'charm' ? [META.eq.charm1, META.eq.charm2] : [META.eq[sl]];
  if (worn.some(u => !u)) return true;
  return worn.some(u => { const w = itemById(u); return !w || itemScore(it) > itemScore(w); });
}
function itemCard(it, eqSlot) {
  const g = GEAR[it.t], c = RAR[it.r].c, up = eqSlot && it.lv < RAR[it.r].max && META.coins >= upCost(it);
  return `<button class="it r${it.r}${AR.sel === it.u ? ' sel' : ''}" data-u="${it.u}" style="--rc:${c}"><i class="ic" data-t="${it.t}"></i><span class="lv">Lv ${it.lv}</span>${eqSlot ? '' : `<b>${g.n}</b>`}${up ? '<em class="upa" title="Can upgrade">▲</em>' : !eqSlot && it.nw ? '<em class="nw">New</em>' : !eqSlot && betterThanWorn(it) ? '<em class="bt">▲</em>' : ''}</button>`;
}
function slotTile(s) {
  const it = itemById(META.eq[s.id]);
  if (it) return itemCard(it, true).replace('class="it', 'class="it slot');
  return `<div class="it slot empty"><i class="ic ghost" data-t="${s.id === 'weapon' ? 'garand' : s.id === 'helmet' ? 'm1helm' : s.id === 'vest' ? 'jacket' : s.id === 'boots' ? 'combat' : s.id === 'pack' ? 'ammo' : 'lucky'}"></i><span class="lv">${s.n}</span></div>`;
}
function drawArmory() {
  $('#arCoins').textContent = META.coins.toLocaleString();
  const eqd = new Set(Object.values(META.eq));
  $('#arL').innerHTML = SLOTS.slice(0, 4).map(slotTile).join('');
  $('#arR').innerHTML = SLOTS.slice(4).map(slotTile).join('');
  const hero = window.R3D && window.R3D.portrait && use3D() ? window.R3D.portrait(UI.cls, window.myLook ? window.myLook() : 0, myWeapon(), window.myGear()) : null;
  $('#arHero').innerHTML = hero ? `<img src="${hero}" alt="">` : `<canvas></canvas>`;
  $('#arCls').textContent = (CLASSES[UI.cls] || CLASSES.rifle).name;
  $('#arPow').innerHTML = `<small>Power</small>${armPower().toLocaleString()}`;
  $('#arStats').innerHTML = statsSummary();
  $('#arUlt').innerHTML = `<span><small>Squad ultimate</small><b>${ultName(window.myUlt())}</b></span><em>Change</em>`;
  const T = AR.tab || 'all', inTab = i => { const sl = slotOf(i); return T === 'all' || (T === 'weapon' ? sl === 'weapon' : T === 'charm' ? sl === 'charm' : sl !== 'weapon' && sl !== 'charm'); };
  const all = META.inv.filter(i => !eqd.has(i.u)), inv = all.filter(inTab).sort((a, b) => b.r - a.r || b.lv - a.lv || a.t.localeCompare(b.t));
  $('#arCount').textContent = all.length;
  $('#arTabs').innerHTML = [['all', 'All'], ['weapon', 'Weapons'], ['gear', 'Armor'], ['charm', 'Charms']].map(([id, n]) => `<button data-tab="${id}" class="${T === id ? 'on' : ''}">${n}</button>`).join('');
  document.querySelectorAll('#arTabs button').forEach(b => b.onclick = () => { AR.tab = b.dataset.tab; drawArmory(); });
  $('#arInv').innerHTML = inv.length ? inv.map(i => itemCard(i, false)).join('') : `<p class="muted" style="grid-column:1/-1">${all.length ? 'Nothing here yet.' : 'Your bag is empty. Beat bosses and clear stages to find gear.'}</p>`;
  document.querySelectorAll('#armory .it[data-u]').forEach(b => b.onclick = () => { AR.sel = +b.dataset.u; const it = itemById(AR.sel); if (it && it.nw) { delete it.nw; saveMeta(); } sfx('tick'); drawArmory(); });
  document.querySelectorAll('#armory .ic').forEach(drawIcon);
  drawItemInfo();
}
function closeSheet() { AR.sel = null; $('#arSheet').classList.remove('on'); drawArmory(); }
function drawItemInfo() {
  const sh = $('#arSheet'), box = $('#arInfo'), it = AR.sel && itemById(AR.sel);
  if (!it) { sh.classList.remove('on'); box.innerHTML = ''; return; }
  const g = GEAR[it.t], R = RAR[it.r], st = itemStats(it), on = Object.values(META.eq).includes(it.u), max = R.max, cost = upCost(it);
  const same = META.inv.filter(i => i.t === it.t && i.r === it.r && i.u !== it.u);
  const nxt = Object.assign({}, it, { lv: it.lv + 1 }), st2 = itemStats(nxt);
  let sl = slotOf(it); const wornU = sl === 'charm' ? (META.eq.charm1 && META.eq.charm2 ? META.eq.charm1 : null) : META.eq[sl], worn = !on && wornU ? itemById(wornU) : null, wst = worn ? itemStats(worn) : {};
  const rows = Object.keys(st).map(k => { const d = worn ? st[k] - (wst[k] || 0) : 0; return `<div class="srow"><span><i style="background:${STAT_C[k] || '#c9c9c0'}"></i>${STAT_N[k]}</span><b>${fmtStat(k, st[k])}</b>${it.lv < max ? `<em>→ ${fmtStat(k, st2[k])}</em>` : '<em class="mx">Max</em>'}${worn && Math.abs(d) > 1e-9 ? `<small class="${d > 0 ? 'gd' : 'bd'}">${d > 0 ? '▲' : '▼'} vs worn</small>` : ''}</div>`; }).join('');
  box.innerHTML = `<button class="shX" id="aX" aria-label="Close">×</button>
    <div class="shTop" style="--rc:${R.c}"><div class="shIc r${it.r}"><i class="ic" data-t="${it.t}"></i></div>
    <div class="shT"><span class="rpill">${R.n}</span><h3>${g.n}</h3><div class="lvbar"><u style="width:${Math.round(it.lv / max * 100)}%"></u><span>Level ${it.lv} of ${max}</span></div></div></div>
    <p class="muted shD">${g.d}</p>
    <div class="srows">${rows}</div>
    ${sl === 'weapon' ? `${vsHtml(it.t)}<p class="wline">${weaponLine(it.t)}</p>` : ''}
    ${worn ? `<p class="muted cmp">Compared with your ${RAR[worn.r].n} ${GEAR[worn.t].n}, Lv ${worn.lv}</p>` : ''}
    <div class="arb">${on ? '<button id="aUn" class="ghost">Take off</button>' : '<button class="main" id="aEq">Equip</button>'}
    <button id="aUp" class="upb" ${it.lv >= max || META.coins < cost ? 'disabled' : ''}>${it.lv >= max ? 'Max level' : `Upgrade <span>🪙 ${cost.toLocaleString()}</span>`}</button>
    ${it.r < 4 ? `<button id="aMg" ${same.length < 2 ? 'disabled' : ''}>Merge 3 into <span style="color:${RAR[it.r + 1].c}">${RAR[it.r + 1].n}</span>${same.length < 2 ? ` <small>(${same.length + 1} of 3)</small>` : ''}</button>` : ''}
    ${on || META.inv.length <= 1 ? '' : `<button class="ghost" id="aSell">Sell <span>🪙 ${sellVal(it)}</span></button>`}</div>`;
  box.querySelectorAll('.ic').forEach(drawIcon);
  sh.classList.add('on');
  const q = s => box.querySelector(s);
  q('#aX').onclick = closeSheet;
  if (q('#aEq')) q('#aEq').onclick = () => { if (sl === 'charm') sl = !META.eq.charm1 ? 'charm1' : !META.eq.charm2 ? 'charm2' : 'charm1'; META.eq[sl] = it.u; metaChanged(); sfx('pick'); AR.sel = null; drawArmory(); };
  if (q('#aUn')) q('#aUn').onclick = () => { for (const k in META.eq) if (META.eq[k] === it.u) delete META.eq[k]; if (!META.eq.weapon) toast('No weapon on. You will carry an M1 Garand.', 2); metaChanged(); AR.sel = null; drawArmory(); };
  q('#aUp').onclick = () => { if (META.coins < cost || it.lv >= max) return; META.coins -= cost; it.lv++; metaChanged(); sfx('pick'); drawArmory(); const ic = $('#arInfo .shIc'); if (ic) { ic.classList.remove('pop'); void ic.offsetWidth; ic.classList.add('pop'); } };
  if (q('#aMg')) q('#aMg').onclick = () => {
    if (same.length < 2) return;
    const use = same.sort((a, b) => a.lv - b.lv).slice(0, 2);
    for (const u of use) { META.inv = META.inv.filter(i => i !== u); for (const k in META.eq) if (META.eq[k] === u.u) delete META.eq[k]; }
    it.r++; it.lv = Math.max(it.lv, ...use.map(u => u.lv)); metaChanged(); sfx('door'); toast('Merged into ' + RAR[it.r].n + ' ' + g.n + '!', 2); drawArmory();
  };
  if (q('#aSell')) q('#aSell').onclick = () => { META.coins += sellVal(it); META.inv = META.inv.filter(i => i !== it); AR.sel = null; metaChanged(); sfx('coin'); drawArmory(); };
}
$('#arSheet').onclick = e => { if (e.target.id === 'arSheet') closeSheet(); };
// how a weapon does against each kind of target, in plain words
const VS_LBL = [['inf', 'Soldiers'], ['armor', 'Tanks'], ['heavy', 'Bosses'], ['air', 'Planes']];
function wpDtype(t) { const w = WEAPONS[t]; if (!w) return 'bullet'; return w.lob || w.splash ? 'boom' : w.melee ? 'melee' : w.pel ? 'pellet' : t === 'flamer' ? 'flame' : w.dmg >= 30 ? 'snipe' : 'bullet'; }
const VS_NOTE = { bullet: 'Good against soldiers, weak against tanks.', pellet: 'Shreds soldiers up close, barely scratches tanks.', snipe: 'Solid against everything, even armor.', melee: 'Cuts soldiers down fast. On tanks it plants a charge every 3rd hit.', flame: 'Burns soldiers and MG nests, weak against tanks.', boom: 'Wrecks tanks, trucks and nests. So-so against soldiers.' };
function vsHtml(t) {
  const dt = wpDtype(t), row = DMG_VS[dt];
  const word = v => v >= 2 ? ['Amazing', 'gd2'] : v >= 1.15 ? ['Strong', 'gd'] : v >= .95 ? ['Good', 'ok'] : v >= .6 ? ['Fair', 'mid'] : ['Weak', 'bd'];
  return `<div class="vs">${VS_LBL.map(([k, n]) => { const [w, c] = dt === 'melee' && (k === 'armor' || k === 'heavy') ? ['Charges', 'ok'] : word(row[k]); return `<span class="${c}"><small>${n}</small>${w}</span>`; }).join('')}</div><p class="muted vsn">${VS_NOTE[dt]}</p>`;
}
function weaponLine(t) {
  const w = WEAPONS[t]; if (!w) return '';
  return `Base hit ${w.dmg}${w.pel ? ' × ' + w.pel + ' pellets' : ''} · ${w.rate} shots a second${w.splash ? ' · explodes' : ''}${w.burn ? ' · sets on fire' : ''}${w.pierce ? ' · goes through ' + w.pierce : ''}`;
}
$('#arCrate').onclick = () => {
  const cost = 650; if (META.coins < cost) { toast('A supply crate costs 650 coins', 1.6); return; }
  META.coins -= cost; const it = rollItem(prog().unl || 1, 0); metaChanged(); sfx('door');
  AR.sel = it.u; drawArmory(); toast('Got ' + RAR[it.r].n + ' ' + GEAR[it.t].n + '!', 2.2);
};
// small drawn icon for each gear piece
const ICON_URL = {};
const shadeHex = (c, k) => { const n = parseInt(c.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
function drawIcon(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  const t = el.dataset.t, sl = GEAR[t].slot;
  // guns are drawn from the same 3D models the soldiers carry
  if (sl === 'weapon' && WEAPONS[t] && window.R3D && window.R3D.gunIcon && use3D()) { const url = window.R3D.gunIcon(WEAPONS[t].model); if (url) { el.innerHTML = `<img src="${url}" alt="">`; return; } }
  if (ICON_URL[t]) { el.innerHTML = `<img src="${ICON_URL[t]}" alt="">`; return; }
  const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 128;
  const g = cv2.getContext('2d'); g.scale(2, 2); g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(32, 57, 20, 4, 0, 0, TAU); g.fill();
  const fill = (c, f) => {
    let st = c; if (typeof c === 'string' && c[0] === '#' && c.length === 7) { st = g.createLinearGradient(0, 6, 0, 58); st.addColorStop(0, shadeHex(c, .32)); st.addColorStop(.55, c); st.addColorStop(1, shadeHex(c, -.32)); }
    g.fillStyle = st; g.beginPath(); f(); g.fill(); g.strokeStyle = '#000a'; g.lineWidth = 2.2; g.stroke();
    g.save(); g.clip(); g.strokeStyle = '#ffffff40'; g.lineWidth = 3; g.translate(-1.2, -1.6); g.beginPath(); f(); g.stroke(); g.restore();
  };
  drawIconArt(g, t, sl, fill);
  ICON_URL[t] = cv2.toDataURL('image/png'); el.innerHTML = `<img src="${ICON_URL[t]}" alt="">`;
}
function drawIconArt(g, t, sl, fill) {
  if (t === 'knife') { g.translate(32, 32); g.rotate(-.8); fill('#3b2a1a', () => g.roundRect(-22, -5, 16, 10, 3)); fill('#9aa3ab', () => g.rect(-8, -7, 4, 14)); fill('#d8dde2', () => { g.moveTo(-4, -4); g.lineTo(22, -2); g.lineTo(26, 0); g.lineTo(-4, 4); g.closePath(); }); return; }
  if (t === 'shovel') { g.translate(32, 32); g.rotate(-.8); fill('#7a5232', () => g.rect(-26, -3, 30, 6)); fill('#5d6a3a', () => { g.moveTo(4, -11); g.lineTo(24, -9); g.lineTo(28, 0); g.lineTo(24, 9); g.lineTo(4, 11); g.closePath(); }); return; }
  if (t === 'nades') { fill('#6b7a44', () => g.roundRect(10, 26, 44, 28, 6)); for (const x of [20, 32, 44]) { fill('#4e5a2e', () => g.ellipse(x, 22, 7, 9, 0, 0, TAU)); fill('#9aa3ab', () => g.rect(x - 2, 9, 4, 5)); } return; }
  if (sl === 'weapon') {
    g.translate(32, 34); g.rotate(-.5);
    const L = { bazooka: 50, springfield: 52, bar: 48, garand: 46, carbine: 38, thompson: 38, trench: 44, flamer: 42 }[t];
    fill('#7a5232', () => g.rect(-L / 2, -2, 16, 9));
    fill('#3d4348', () => g.rect(-L / 2 + 12, -5, L - 12, t === 'bazooka' ? 11 : 7));
    if (t === 'thompson') fill('#2d3236', () => g.arc(-2, 8, 7, 0, TAU));
    if (t === 'bar') fill('#2d3236', () => g.rect(-4, 2, 6, 12));
    if (t === 'springfield') fill('#22272b', () => g.rect(-6, -11, 18, 5));
    if (t === 'flamer') fill('#c43a2a', () => g.rect(-14, 3, 10, 14));
    if (t === 'bazooka') fill('#4f6a3a', () => g.rect(-L / 2 + 12, -5, L - 12, 11));
  } else if (sl === 'helmet') { fill(t === 'parahelm' ? '#5d6a3a' : '#6b7a44', () => { g.arc(32, 38, 22, Math.PI, 0); g.lineTo(56, 42); g.lineTo(8, 42); }); if (t === 'parahelm') { g.strokeStyle = '#3b2a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 40); g.lineTo(20, 54); g.moveTo(50, 40); g.lineTo(44, 54); g.stroke(); } }
  else if (sl === 'vest') { fill(t === 'flak' ? '#55603a' : t === 'trenchcoat' ? '#6b5a3a' : '#7a8a4e', () => { g.moveTo(14, 14); g.lineTo(26, 10); g.lineTo(32, 18); g.lineTo(38, 10); g.lineTo(50, 14); g.lineTo(52, 54); g.lineTo(12, 54); g.closePath(); }); if (t === 'flak') fill('#3d4348', () => g.rect(20, 26, 24, 18)); }
  else if (sl === 'boots') { fill(t === 'jump' ? '#6b4426' : '#3b2a1a', () => { g.moveTo(18, 10); g.lineTo(34, 10); g.lineTo(34, 40); g.lineTo(54, 44); g.lineTo(54, 54); g.lineTo(16, 54); g.closePath(); }); }
  else if (sl === 'pack') { fill(t === 'medbag' ? '#e8e4d6' : t === 'tnt' ? '#b8402a' : '#6b7a44', () => g.roundRect(12, 16, 40, 36, 6)); if (t === 'tnt') { g.fillStyle = '#ffd65a'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.fillText('TNT', 32, 40); return; } if (t === 'medbag') { g.fillStyle = '#d33'; g.fillRect(28, 22, 8, 24); g.fillRect(20, 30, 24, 8); } else { g.fillStyle = '#4b5a2a'; g.fillRect(14, 18, 36, 10); } }
  else {
    const C = { tags: '#c8ccd0', heart: '#9b4fd6', lucky: '#ffcc33', rabbit: '#e8dcc8', star: '#d8dde2', compass: '#c8a050', whetstone: '#8a8f96', binocs: '#3d4348', whistle: '#d8dde2', shells: '#d84a2a' }[t];
    if (t === 'whetstone') { fill(C, () => g.roundRect(12, 24, 40, 18, 8)); return; }
    if (t === 'binocs') { fill(C, () => g.arc(22, 34, 11, 0, TAU)); fill(C, () => g.arc(42, 34, 11, 0, TAU)); fill('#9fd8ff', () => g.arc(22, 34, 5, 0, TAU)); fill('#9fd8ff', () => g.arc(42, 34, 5, 0, TAU)); return; }
    if (t === 'whistle') { fill(C, () => g.roundRect(14, 26, 30, 14, 6)); fill(C, () => g.arc(44, 38, 9, 0, TAU)); return; }
    if (t === 'shells') { fill(C, () => g.roundRect(22, 14, 20, 30, 4)); fill('#d8b040', () => g.rect(22, 40, 20, 10)); return; }
    if (t === 'tags') { fill(C, () => g.roundRect(16, 18, 22, 30, 6)); fill('#a8adb2', () => g.roundRect(26, 22, 22, 30, 6)); }
    else if (t === 'heart') { fill(C, () => { g.moveTo(32, 54); g.bezierCurveTo(4, 34, 14, 10, 32, 24); g.bezierCurveTo(50, 10, 60, 34, 32, 54); }); }
    else if (t === 'star') { fill(C, () => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 10 : 24; g.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r); } g.closePath(); }); }
    else if (t === 'rabbit') { fill(C, () => g.ellipse(32, 38, 10, 16, 0, 0, TAU)); fill(C, () => g.ellipse(26, 18, 4, 10, -.3, 0, TAU)); }
    else { fill(C, () => g.arc(32, 34, 20, 0, TAU)); if (t === 'compass') { g.fillStyle = '#d33'; g.beginPath(); g.moveTo(32, 18); g.lineTo(36, 34); g.lineTo(28, 34); g.fill(); } else { g.fillStyle = '#a87a10'; g.font = '700 22px sans-serif'; g.textAlign = 'center'; g.fillText('¢', 32, 42); } }
  }
}

// ----- Skills screen: a real branching tree (root at the bottom, branches grow up) -----
// Each skill's parent must have at least 1 rank before you can learn it. Save keys are the same as Build 5 (META.sk[branch + index]).
const SK_PARENT = {
  fire: [-1, 0, 0, 2, 0, 1, 4, 2, 3, 6, 5, 7, 8, 9, 12],
  def: [-1, 0, 0, 2, 0, 1, 2, 4, 5, 7, 3, 6, 8, 9, 11],
  sq: [-1, 0, 0, 1, 0, 1, 2, 3, 4, 6, 5, 7, 8, 9, 10],
  ut: [-1, 0, 0, 0, 2, 3, 1, 2, 1, 5, 4, 6, 9, 7, 12],
  cq: [-1, 0, 0, 1, 0, 1, 3, 2, 4, 5, 6, 7, 8, 9, 11],
  spec: [-1, 0, 0, 1, 0, 2, 1, 4, 5, 6, 3, 7, 8, 9, 12],
  veh: [-1, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  ops: [-1, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  hunt: [-1, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10]
};
const SK_ABBR = { atk: 'DMG', rate: 'ROF', crit: 'CRIT', critd: 'CRIT+', hp: 'HP', armor: 'ARMOR', regen: 'HEAL', dodge: 'DODGE', spd: 'SPEED', coin: 'COINS', xp: 'XP', bossDmg: 'BOSS', luck: 'LOOT', tank: 'TANK', startPick: 'PICK', clearHeal: 'MEND', sqAtk: 'SQ DMG', sqHp: 'SQ HP', revHp: 'REVIVE', melee: 'MELEE', close: 'CLOSE', long: 'LONG', boom: 'BOOM', pet: 'PETS', guard: 'GUARD', reach: 'REACH', ult: 'ULT', veh: 'VEHICLE', eliteDmg: 'ELITE' };
// Build 15: five more skills at the top of every branch, and three new branches
const SK_MORE2 = {
  fire: [['Hot Barrel', 'rate', .04], ['Hollow Point', 'atk', .05], ['Deadshot', 'crit', .03], ['Overkill', 'critd', .25], ['Fire Superiority', 'atk', .06]],
  def: [['Iron Will', 'hp', 40], ['Steel Plate', 'armor', .03], ['Field Surgeon', 'regen', .4], ['Sidestep', 'dodge', .02], ['Unbreakable', 'hp', 60]],
  sq: [['Band of Brothers', 'sqAtk', .05], ['Lifeline', 'revHp', .1], ['Strength in Numbers', 'sqHp', 60], ['Mercy Run', 'clearHeal', .04], ['Brothers in Arms', 'sqAtk', .06]],
  ut: [['Black Market', 'coin', .08], ['War College', 'xp', .1], ['Trail Runner', 'spd', .03], ['Treasure Map', 'luck', .08], ['Head Start', 'startPick', 1]],
  cq: [['Knife Fighter', 'melee', .07], ['Room Clearer', 'close', .07], ['Long Arms', 'reach', .06], ['Shield Wall', 'guard', .05], ['Berserker', 'melee', .1]],
  spec: [['Spotter Scope', 'long', .07], ['Satchel Charges', 'boom', .08], ['Alpha Dog', 'pet', .08], ['Marksman School', 'long', .08], ['Shock and Awe', 'boom', .1]],
  veh: [['Gunner Seat', 'veh', .07], ['Long Haul', 'tank', 1], ['Reactive Armor', 'veh', .08], ['Ace Crew', 'veh', .09], ['Iron Chariot', 'veh', .12]],
  ops: [['Fire Mission', 'ult', .06], ['Silent Step', 'dodge', .02], ['Air Cover', 'ult', .07], ['Sabotage School', 'boom', .06], ['Legend', 'ult', .1]],
  hunt: [['Scalp Hunter', 'eliteDmg', .07], ['Ransom', 'coin', .06], ['Giant Slayer', 'bossDmg', .08], ['Big Game', 'eliteDmg', .08], ['Apex Predator', 'bossDmg', .12]]
};
for (const b of SKILLS) if (SK_MORE2[b.id]) { b.list.push(...SK_MORE2[b.id]); SK_PARENT[b.id].push(13, 14, 15, 16, 17); }
SKILLS.push(
  { id: 'gsm', n: 'Gunsmith', c: '#b8c4cf', list: [['Clean Bore', 'atk', .03], ['Light Trigger', 'rate', .03], ['Iron Sights', 'crit', .02], ['Match Ammo', 'critd', .1], ['Oiled Bolt', 'rate', .03], ['Tracer Rounds', 'crit', .02], ['Heavy Bullets', 'atk', .04], ['Long Barrel', 'long', .05], ['Choke', 'close', .05], ['Extended Mag', 'rate', .04], ['Hand Loads', 'atk', .05], ['Custom Stock', 'crit', .03], ['Gunsmith Pride', 'critd', .2], ['Master Armorer', 'atk', .06], ['Legendary Gun', 'rate', .06]] },
  { id: 'srv', n: 'Survival', c: '#3fc0a0', list: [['Canteen', 'regen', .2], ['Hard Hat', 'hp', 20], ['Foxhole', 'guard', .03], ['First Aid', 'clearHeal', .03], ['Duck and Cover', 'dodge', .02], ['Trench Coat', 'armor', .02], ['Second Wind', 'revHp', .08], ['Rations', 'regen', .25], ['Thick Hide', 'hp', 35], ['Dig Deep', 'guard', .04], ['Walk It Off', 'regen', .3], ['Grit', 'armor', .03], ['Survivor', 'hp', 50], ['Stubborn', 'revHp', .12], ['Immortal', 'hp', 80]] },
  { id: 'dmo', n: 'Demolitions', c: '#ff8a3a', list: [['Short Fuse', 'boom', .04], ['Bigger Bang', 'boom', .04], ['Tank Buster', 'bossDmg', .05], ['Shaped Charge', 'eliteDmg', .05], ['Blast Radius', 'boom', .05], ['Bunker Buster', 'bossDmg', .06], ['Sapper School', 'boom', .05], ['Heavy Ordnance', 'veh', .05], ['Daisy Chain', 'boom', .06], ['Breach and Clear', 'close', .05], ['Danger Close', 'boom', .07], ['Big Guns', 'bossDmg', .07], ['Demolition Man', 'boom', .08], ['Earthshaker', 'eliteDmg', .08], ['Armageddon', 'boom', .1]] }
);
for (const id of ['gsm', 'srv', 'dmo']) SK_PARENT[id] = [-1, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// a fresh start for the skill tree: every point back, for coins
const RESPEC_COST = 500;
function openRespec() {
  const spent = Object.values(META.sk || {}).reduce((a, v) => a + (v | 0), 0);
  openOv(`<h2>Reset your skill points?</h2><p class="muted">You get all ${spent} spent point${spent === 1 ? '' : 's'} back to spend again. It costs 🪙 ${RESPEC_COST} and you have 🪙 ${META.coins.toLocaleString()}.</p>
    <div class="row"><button class="main" id="rspGo" ${spent && META.coins >= RESPEC_COST ? '' : 'disabled'}>${!spent ? 'Nothing to reset' : META.coins >= RESPEC_COST ? 'Reset for 🪙 ' + RESPEC_COST : 'Not enough coins'}</button><button class="ghost" id="rspNo">Cancel</button></div>`);
  $('#rspNo').onclick = () => closeOv();
  $('#rspGo').onclick = () => { if (!spent || META.coins < RESPEC_COST) return; META.coins -= RESPEC_COST; META.pts = (META.pts || 0) + spent; META.sk = {}; metaChanged(); closeOv(); sfx('reroll'); SKU.sel = null; drawSkills(); toast(spent + ' skill points back. Spend them again', 1.8); };
}
const SKU = { b: 0, sel: null, cam: null, L: null };
const skRank = (b, i) => META.sk[b + i] | 0;
function skOpen(b, i) { const p = SK_PARENT[b][i]; return p < 0 || skRank(b, p) > 0 || skRank(b, i) > 0; }
// lay the tree out once: a trunk goes up from Basic Training at the bottom; Firepower and Defense branch off low,
// Squad support and Utility branch off higher up. Each branch is its own tidy tree growing upward.
function skLayout() {
  if (SKU.L) return SKU.L;
  const COL = 124, ROW = 178, GAP = 170, nodes = {}, branches = [];
  // branches come in left/right pairs up the trunk; each pair sits above the tallest branch of the pair below
  const dep = b => { const par = SK_PARENT[b.id], d = i => par[i] < 0 ? 0 : 1 + d(par[i]); return Math.max(...b.list.map((_, i) => d(i))); };
  const rootY = []; for (let k = 0; k * 2 < SKILLS.length; k++) rootY.push(k === 0 ? -200 : rootY[k - 1] - (Math.max(...SKILLS.slice((k - 1) * 2, k * 2).map(dep)) * ROW + 300));
  SKILLS.forEach((b, bi) => {
    const par = SK_PARENT[b.id], kids = b.list.map(() => []);
    par.forEach((p, i) => { if (p >= 0) kids[p].push(i); });
    const depth = i => par[i] < 0 ? 0 : 1 + depth(par[i]);
    let col = 0; const loc = {};
    const place = i => { let x; if (!kids[i].length) x = col++; else { const xs = kids[i].map(place); x = (xs[0] + xs[xs.length - 1]) / 2; } loc[i] = x; return x; };
    place(0);
    const wid = (col - 1) * COL, left = bi % 2 === 0, ox = left ? -GAP / 2 - wid : GAP / 2, ry = rootY[bi >> 1];
    for (const i in loc) nodes[b.id + i] = { b: b.id, bi, i: +i, x: ox + loc[i] * COL, y: ry - depth(+i) * ROW, d: depth(+i) };
    branches.push({ id: b.id, bi, x0: ox, x1: ox + wid, ry });
  });
  const all = Object.values(nodes), x0 = Math.min(...all.map(n => n.x)) - 70, x1 = Math.max(...all.map(n => n.x)) + 70;
  SKU.L = { nodes, branches, hub: { x: 0, y: 0 }, x0, x1, top: Math.min(...all.map(n => n.y)) - 70, h: 90, trunkTop: rootY[rootY.length - 1] + 80 };
  return SKU.L;
}
function skLines(name) { const lines = []; for (const wd of name.split(' ')) { const l = lines[lines.length - 1]; if (l && (l + ' ' + wd).length <= 12) lines[lines.length - 1] = l + ' ' + wd; else lines.push(wd); } return lines; }
function skNodeSvg(n) {
  const b = SKILLS[n.bi], s = b.list[n.i], r = skRank(n.b, n.i), open = skOpen(n.b, n.i), max = r >= SK_RANKS;
  const avail = open && !max && META.pts > 0, cls = 'skn ' + (max ? 'max' : r ? 'got' : open ? 'open' : 'lock') + (avail ? ' avail' : '') + (SKU.sel === n.b + n.i ? ' sel' : '');
  const R = 37, seg = [0, 1, 2].map(k => {
    const a0 = -Math.PI / 2 + k * TAU / 3 + .12, a1 = a0 + TAU / 3 - .24, rr = R + 7;
    return `<path class="pip${k < r ? ' on' : ''}" d="M${(Math.cos(a0) * rr).toFixed(1)} ${(Math.sin(a0) * rr).toFixed(1)}A${rr} ${rr} 0 0 1 ${(Math.cos(a1) * rr).toFixed(1)} ${(Math.sin(a1) * rr).toFixed(1)}"/>`;
  }).join('');
  const lines = skLines(s[0]);
  const ab = SK_ABBR[s[1]] || '';
  return `<g class="${cls}" data-k="${n.b + n.i}" transform="translate(${n.x} ${n.y})" style="--bc:${b.c}">
    <circle class="hit" r="60"/><circle class="glow" r="${R + 12}"/><circle class="disc" r="${R}"/>${seg}
    <text class="ab" y="${max ? -2 : 2}" font-size="${ab.length > 5 ? 14 : 18}">${ab}</text>
    ${max ? '<text class="mx" y="13">MAX</text>' : !open ? '<path class="lk" d="M-7 8h14v10h-14zM-5 8v-4a5 5 0 0 1 10 0v4"/>' : `<text class="rk" y="21">${r}/3</text>`}
    ${lines.map((l, j) => `<text class="nm" y="${R + 26 + j * 19}">${l}</text>`).join('')}</g>`;
}
function skEdge(x1, y1, x2, y2, cls, c) {
  const my = (y1 + y2) / 2;
  return `<path class="edge ${cls}" style="--bc:${c}" d="M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}"/>`;
}
function drawSkills() {
  $('#skLv').textContent = 'Level ' + META.lv;
  $('#skXp').style.width = clamp(META.xp / xpNeed(META.lv) * 100, 0, 100) + '%';
  $('#skXpT').textContent = META.xp + ' / ' + xpNeed(META.lv) + ' XP';
  $('#skPts').textContent = META.pts + (META.pts === 1 ? ' skill point' : ' skill points');
  $('#skTabs').innerHTML = SKILLS.map((b, i) => `<button data-b="${i}" style="--bc:${b.c}">${b.n}<br><small>${branchPts(b.id)}/${branchMax(b.id)}</small></button>`).join('') + '<button data-b="all">Whole<br><small>tree</small></button>';
  document.querySelectorAll('#skTabs button').forEach(x => x.onclick = () => { const v = x.dataset.b; if (v === 'all') skFocusAll(true); else { SKU.b = +v; skFocusBranch(SKU.b, true); } });
  const L = skLayout(), N = L.nodes;
  let edges = '', nodes = '', labels = '';
  edges += `<path class="trunk" d="M0 -30L0 ${L.trunkTop}"/>`;
  for (const br of L.branches) {
    const b = SKILLS[br.bi], root = N[b.id + 0], on = skRank(b.id, 0) > 0, ry = root.y;
    edges += `<path class="edge ${on ? 'on' : 'open'}" style="--bc:${b.c}" d="M0 ${ry + 100}C0 ${ry + 60} ${root.x} ${ry + 100} ${root.x} ${ry + 70}"/>`;
    labels += `<text class="brl" x="${root.x}" y="${ry + 104}" style="--bc:${b.c}">${b.n.toUpperCase()}</text><text class="brn" x="${root.x}" y="${ry + 124}">${branchPts(b.id)} / ${branchMax(b.id)}</text>`;
  }
  for (const k in N) {
    const n = N[k], p = SK_PARENT[n.b][n.i]; if (p < 0) continue;
    const pn = N[n.b + p], c = SKILLS[n.bi].c, st = skRank(n.b, n.i) > 0 ? 'on' : skRank(n.b, p) > 0 ? 'open' : 'lock';
    edges += skEdge(pn.x, pn.y - 48, n.x, n.y + 60 + 19 * skLines(SKILLS[n.bi].list[n.i][0]).length, st, c);
  }
  for (const k in N) nodes += skNodeSvg(N[k]);
  const hub = `<g class="hub" transform="translate(${L.hub.x} ${L.hub.y})"><circle r="38"/><text class="hl" y="-6">LEVEL</text><text class="hv" y="20">${META.lv}</text><text class="nm" y="62">Basic Training</text></g>`;
  $('#skSvg').innerHTML = `<g id="skCam">${edges}${labels}${hub}${nodes}</g>`;
  skApplyCam();
  skInfo();
}
function skInfo() {
  const box = $('#skInfo'), k = SKU.sel, n = k && skLayout().nodes[k];
  if (!n) { box.innerHTML = `<p class="muted">Start at Basic Training and work up. Each skill opens the ones above it. Pinch to zoom, drag to look around, tap a skill to learn it.</p>`; return; }
  const b = SKILLS[n.bi], s = b.list[n.i], r = skRank(n.b, n.i), open = skOpen(n.b, n.i), p = SK_PARENT[n.b][n.i];
  const can = open && r < SK_RANKS && META.pts > 0;
  const kids = SK_PARENT[n.b].map((q, i) => q === n.i ? b.list[i][0] : null).filter(Boolean);
  box.innerHTML = `<div class="sih"><div><b style="color:${b.c}">${s[0]}</b><small>${b.n} · rank ${r} of ${SK_RANKS}</small></div>
    <button class="main" id="skLearn" ${can ? '' : 'disabled'}>${r >= SK_RANKS ? 'Maxed' : !open ? 'Locked' : META.pts > 0 ? 'Learn · 1 point' : 'No points'}</button></div>
    <p>${STAT_N[s[1]]} ${fmtStat(s[1], s[2])} per rank${r ? ` · now ${fmtStat(s[1], s[2] * r)}` : ''}</p>
    <p class="muted">${!open ? 'Learn ' + b.list[p][0] + ' first.' : kids.length ? 'Opens ' + kids.join(' and ') + '.' : 'End of this path.'}</p>`;
  const lb = $('#skLearn'); if (lb) lb.onclick = () => skLearn(n);
}
function skLearn(n) {
  const k = n.b + n.i;
  if (META.pts <= 0 || skRank(n.b, n.i) >= SK_RANKS || !skOpen(n.b, n.i)) return;
  META.sk[k] = skRank(n.b, n.i) + 1; META.pts--; metaChanged(); sfx('pick');
  drawSkills();
}
// ----- camera: drag to pan, pinch or wheel to zoom -----
function skViewSize() { const v = $('#skView'); return { w: v.clientWidth || 360, h: v.clientHeight || 400 }; }
function skApplyCam() { const c = SKU.cam, g = $('#skCam'); if (c && g) g.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.s.toFixed(4)})`); }
function skClampCam() {
  const c = SKU.cam, L = skLayout(), V = skViewSize(); c.s = clamp(c.s, .06, 2.2);
  c.s = clamp(c.s, .06, 2.2);
  const minX = V.w - L.x1 * c.s - V.w * .5, maxX = -L.x0 * c.s + V.w * .5, minY = V.h - L.h * c.s - V.h * .5, maxY = -L.top * c.s + V.h * .5;
  c.x = clamp(c.x, Math.min(minX, maxX), Math.max(minX, maxX));
  c.y = clamp(c.y, Math.min(minY, maxY), Math.max(minY, maxY));
}
function skFit(x0, x1, y0, y1, anim, maxS) {
  const V = skViewSize(), s = Math.min(maxS || 1.1, V.w / (x1 - x0), V.h / (y1 - y0));
  const to = { s, x: V.w / 2 - (x0 + x1) / 2 * s, y: V.h / 2 - (y0 + y1) / 2 * s };
  if (!anim || !SKU.cam) { SKU.cam = to; skClampCam(); skApplyCam(); return; }
  const from = Object.assign({}, SKU.cam), t0 = performance.now(), id = SKU.anim = {};
  const step = now => { if (SKU.anim !== id) return; const t = Math.min(1, (now - t0) / 320), e = t * (2 - t); SKU.cam = { s: from.s + (to.s - from.s) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }; skApplyCam(); if (t < 1) requestAnimationFrame(step); else { skClampCam(); skApplyCam(); } };
  requestAnimationFrame(step);
}
function skFocusBranch(bi, anim) {
  const L = skLayout(), br = L.branches[bi], ns = Object.values(L.nodes).filter(n => n.bi === bi);
  const y0 = Math.min(...ns.map(n => n.y)) - 60, y1 = Math.max(...ns.map(n => n.y)) + 140;
  // keep skills big enough to read on a phone: if the branch doesn't fit, start at its root and let the player drag up
  const V = skViewSize(), fit = Math.min(1.1, V.w / (br.x1 - br.x0 + 140), V.h / (y1 - y0)), s = Math.max(.62, fit);
  if (s === fit) return skFit(br.x0 - 70, br.x1 + 70, y0, y1, anim);
  const root = L.nodes[br.id + 0], cx = clamp(root.x, br.x0 - 70 + V.w / 2 / s, br.x1 + 70 - V.w / 2 / s);
  skFit(cx - V.w / 2 / s, cx + V.w / 2 / s, y1 - V.h / s, y1, anim, s);
}
function skFocusAll(anim) { const L = skLayout(); skFit(L.x0, L.x1, L.top, L.h, anim, 1); }
function openSkills() {
  go('skills'); SKU.sel = null;
  drawSkills();
  requestAnimationFrame(() => { skFocusBranch(SKU.b, false); });
}
(function skTouch() {
  const v = $('#skView'), pts = new Map();
  let start = null, pinch = null, moved = 0;
  const local = e => { const r = v.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  v.addEventListener('pointerdown', e => {
    if (!SKU.cam) return; SKU.anim = null;
    v.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e));
    if (pts.size === 1) { start = { p: local(e), cam: Object.assign({}, SKU.cam), t: performance.now(), tgt: e.target }; moved = 0; pinch = null; }
    else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam: Object.assign({}, SKU.cam) }; moved = 99; }
  });
  v.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, local(e));
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const c = pinch.cam, s = clamp(c.s * d / Math.max(10, pinch.d), .12, 2.2), wx = (pinch.m.x - c.x) / c.s, wy = (pinch.m.y - c.y) / c.s;
      SKU.cam = { s, x: m.x - wx * s, y: m.y - wy * s }; skClampCam(); skApplyCam();
    } else if (start && pts.size === 1) {
      const p = local(e), dx = p.x - start.p.x, dy = p.y - start.p.y; moved = Math.max(moved, Math.hypot(dx, dy));
      if (moved > 8) { SKU.cam = { s: start.cam.s, x: start.cam.x + dx, y: start.cam.y + dy }; skClampCam(); skApplyCam(); }
    }
  });
  const end = e => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    if (pts.size === 0) {
      if (start && moved <= 8 && e.type === 'pointerup') { const g = start.tgt && start.tgt.closest && start.tgt.closest('[data-k]'); SKU.sel = g ? g.dataset.k : null; if (g) sfx('pick'); drawSkills(); }
      start = null; pinch = null;
    } else if (pts.size === 1) { const [p] = [...pts.values()]; start = { p, cam: Object.assign({}, SKU.cam), t: 0, tgt: null }; pinch = null; }
  };
  v.addEventListener('pointerup', end); v.addEventListener('pointercancel', end);
  v.addEventListener('wheel', e => {
    e.preventDefault(); if (!SKU.cam) return; SKU.anim = null;
    const p = local(e), c = SKU.cam, s = clamp(c.s * Math.exp(-e.deltaY * .0015), .12, 2.2), wx = (p.x - c.x) / c.s, wy = (p.y - c.y) / c.s;
    SKU.cam = { s, x: p.x - wx * s, y: p.y - wy * s }; skClampCam(); skApplyCam();
  }, { passive: false });
  const zb = (f) => () => { if (!SKU.cam) return; const V = skViewSize(), c = SKU.cam, s = clamp(c.s * f, .12, 2.2), wx = (V.w / 2 - c.x) / c.s, wy = (V.h / 2 - c.y) / c.s; skFit(wx - V.w / 2 / s, wx + V.w / 2 / s, wy - V.h / 2 / s, wy + V.h / 2 / s, true, 2.2); };
  $('#skZin').onclick = zb(1.4); $('#skZout').onclick = zb(1 / 1.4);
  addEventListener('resize', () => { if (S.scr === 'skills' && SKU.cam) { skClampCam(); skApplyCam(); } });
})();
$('#bArmory').onclick = () => { audioOn(); openArmory(); };
$('#bSkills').onclick = () => { audioOn(); openSkills(); };
$('#skRespec').onclick = () => openRespec();

readSafe(); resize(); go('menu');
requestAnimationFrame(frame);
