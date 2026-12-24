'use strict';
// ===== Fireteam Rush: data, helpers, room generation =====
const BUILD = 'App 1.0 · Build 38 · Dec 23';
// arena in world units; squads get a bigger room
let W = 360, H = 620, CXA = 180;
const WALL = 14, DOOR_Y = 44;
let DOOR_X0 = 150, DOOR_X1 = 210;
const SPAWN = { x: 180, y: 572 };
const ARENAS = [[420, 700], [480, 800], [540, 900]];
function setArena(n) {
  const a = ARENAS[n >= 3 ? 2 : n === 2 ? 1 : 0];
  W = a[0]; H = a[1]; CXA = W / 2; DOOR_X0 = CXA - 30; DOOR_X1 = CXA + 30; SPAWN.x = CXA; SPAWN.y = H - 48;
  GCOLS = (W - 30) / 30; GROWS = Math.floor((H - 80) / 30); NCOLS = W / 20; NROWS = H / 20;
  window.ARENA = { W, H, n };
}
// Build 25: a massive open field you can roam in every direction (Hold the Line and war battles)
function setArenaBig(w, h) {
  const k = 1 + .12 * Math.max(0, ((window.ARENA && window.ARENA.n) || 1) - 1);
  W = Math.round(w * k / 60) * 60; H = Math.round(h * k / 20) * 20; CXA = W / 2; DOOR_X0 = CXA - 30; DOOR_X1 = CXA + 30; SPAWN.x = CXA; SPAWN.y = H / 2;
  GCOLS = (W - 30) / 30; GROWS = Math.floor((H - 80) / 30); NCOLS = W / 20; NROWS = H / 20;
  window.ARENA = { W, H, n: window.ARENA.n, tall: 1, big: 1 };
}
// a tall scrolling battlefield (invasion rounds)
function setArenaTall(k) {
  H = Math.round(H * k / 20) * 20; SPAWN.y = H - 48;
  GROWS = Math.floor((H - 80) / 30); NROWS = H / 20;
  window.ARENA = { W, H, n: window.ARENA.n, tall: 1 };
}
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let R = rng(Date.now() & 0xffffff); // cosmetic / local randomness
const rnd = (a, b) => a + R() * (b - a);
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};

// soldiers (American GIs). Each has a perk; the gun comes from the weapon slot.
const CLASSES = {
  rifle: { name: 'Rifleman', perk: '+10% crit chance', hp: 100, spd: 96, col: '#7d8f48', dk: '#4c5a2a', acc: '#5fae3c', sig: 'garand', desc: 'Steady all-rounder. Good at everything.', st: [3, 3, 3, 3], role: 'Assault' },
  breach: { name: 'Breacher', perk: '+35% health, shots knock enemies back', hp: 135, spd: 90, col: '#8a8a4e', dk: '#555a2e', acc: '#e2a85e', sig: 'trench', desc: 'The toughest soldier. Loves close range.', st: [5, 2, 4, 2], role: 'Assault' },
  rocket: { name: 'Rocketeer', perk: 'Explosions are 30% bigger and stronger', hp: 105, spd: 86, col: '#7a8846', dk: '#4a5528', acc: '#f07a32', sig: 'bazooka', desc: 'Blows up whole groups at once.', st: [3, 4, 3, 1], role: 'Specialist' },
  flame: { name: 'Torch', perk: 'Burns last longer and hurt 50% more', hp: 120, spd: 92, col: '#80864a', dk: '#4e5329', acc: '#e8453a', sig: 'flamer', desc: 'Sets everything near him on fire.', st: [4, 2, 4, 3], role: 'Specialist' },
  sniper: { name: 'Marksman', perk: '+30% crit damage, shots pierce 1 more enemy', hp: 85, spd: 96, col: '#6f8148', dk: '#425226', acc: '#4f86c4', sig: 'springfield', desc: 'Huge hits from far away.', st: [2, 5, 2, 3], role: 'Specialist' },
  medic: { name: 'Medic', perk: 'Heals you and squadmates close by', hp: 100, spd: 102, col: '#7f8f4c', dk: '#4c5a2a', acc: '#f4f4f0', sig: 'thompson', desc: 'Keeps the whole squad standing.', st: [3, 3, 2, 4], heal: 1.5, aura: 3, role: 'Support' },
  ranger: { name: 'Ranger', perk: 'Melee hits heal 1 health, +8% speed', hp: 110, spd: 104, col: '#6e7f45', dk: '#434f26', acc: '#2f2f2f', sig: 'knife', desc: 'Gets in close and cuts through.', st: [3, 4, 1, 5], sty: 'melee', role: 'Assault' },
  handler: { name: 'Dog Handler', perk: 'Brings a K9 partner', hp: 100, spd: 98, col: '#7c8a4a', dk: '#4a5528', acc: '#3d7bd6', sig: 'carbine', desc: 'Lets his dog do the dirty work.', st: [3, 3, 3, 3], sty: 'sup', role: 'Support' },
  guard: { name: 'Guardian', perk: '20% less damage, blocks more standing still', hp: 140, spd: 86, col: '#77804a', dk: '#4a5029', acc: '#9aa3ab', sig: 'shovel', desc: 'A walking wall for the squad.', st: [5, 2, 1, 2], sty: 'tank', role: 'Support' },
  scout: { name: 'Scout', perk: '+20% speed and +15% dodge', hp: 90, spd: 100, col: '#7a8a50', dk: '#4a552e', acc: '#c8d86a', sig: 'carbine', desc: 'Fast, slippery and hard to pin down.', st: [2, 3, 3, 5], role: 'Assault' },
  mg: { name: 'Machine Gunner', perk: '+25% fire rate, 10% slower', hp: 120, spd: 90, col: '#76804a', dk: '#4a5228', acc: '#d8c070', sig: 'bar', desc: 'Lays down a wall of lead.', st: [4, 4, 3, 2], role: 'Assault' },
  radioman: { name: 'Radio Operator', perk: 'Calls an artillery strike every 18 seconds, ultimate fills 25% faster', hp: 100, spd: 96, col: '#7a8a4c', dk: '#4b5629', acc: '#6fc8ff', sig: 'carbine', desc: 'One call and the sky falls on them.', st: [3, 3, 4, 3], role: 'Support' },
  engineer: { name: 'Combat Engineer', perk: '+25% damage to vehicles and bunkers, jeeps and tanks get 50% more health', hp: 115, spd: 94, col: '#7c8248', dk: '#4c5229', acc: '#e8a040', sig: 'thompson', desc: 'Cracks armor and keeps the wheels turning.', st: [4, 3, 3, 3], role: 'Specialist' },
  para: { name: 'Paratrooper', perk: 'Starts every mission with 1 extra upgrade, +10% speed', hp: 100, spd: 98, col: '#8a8a5a', dk: '#5a5a38', acc: '#e8e0c0', sig: 'thompson', desc: 'Drops in ready for anything.', st: [3, 3, 3, 4], role: 'Assault' },
  cook: { name: 'Army Cook', perk: 'Every kill heals 2 health, +25% health', hp: 125, spd: 92, col: '#8a8a64', dk: '#5a5a40', acc: '#f4f4f0', sig: 'shovel', desc: 'Swings a frying pan. Nobody skips chow.', st: [4, 3, 1, 3], sty: 'melee', role: 'Silly' },
  bugler: { name: 'Bugle Boy', perk: '+10% damage, squadmates near him hit 15% harder', hp: 95, spd: 98, col: '#80884e', dk: '#50572d', acc: '#e8c040', sig: 'garand', desc: 'Toots the charge. Loudly. All the time.', st: [3, 3, 3, 3], role: 'Silly' },
  grandpa: { name: 'Grandpa Joe', perk: '+50% crit damage, +15% dodge, a little slower', hp: 100, spd: 92, col: '#7a7e5a', dk: '#4c4e38', acc: '#d8d8d0', sig: 'springfield', desc: 'Fought in the last war too. Still a dead shot.', st: [2, 5, 4, 1], role: 'Silly' },
  lucky: { name: 'Lucky Larry', perk: '+20% dodge, +5% crit chance, 50% more coins', hp: 95, spd: 96, col: '#6f8a4a', dk: '#43562c', acc: '#3fae4a', sig: 'garand', desc: 'Found a four-leaf clover in basic training.', st: [3, 3, 3, 3], role: 'Silly' }
};
// WWII weapons for the weapon slot (firing profiles)
const WEAPONS = {
  garand: { name: 'M1 Garand', model: 'rifle', dmg: 12.5, rate: 3.2, bs: 430, life: 1.4 },
  carbine: { name: 'M1 Carbine', model: 'carbine', dmg: 9.2, rate: 4.6, bs: 450, life: 1.2, spdB: .06 },
  thompson: { name: 'Thompson', model: 'smg', dmg: 8.2, rate: 7, bs: 420, life: 1, spread: .1 },
  bar: { name: 'BAR', model: 'bar', dmg: 9, rate: 5, bs: 460, life: 1.4 },
  trench: { name: 'Trench Shotgun', model: 'shotgun', dmg: 9.8, rate: 1.35, bs: 400, life: .42, pel: 5, spread: .55, kb: 110 },
  bazooka: { name: 'Bazooka', model: 'bazooka', dmg: 26, rate: .85, bs: 270, life: 2.4, splash: 46, sdmg: 20 },
  flamer: { name: 'M2 Flamethrower', model: 'flamer', dmg: 5.2, rate: 11, bs: 260, life: .58, burn: 7 },
  springfield: { name: 'Springfield', model: 'sniper', dmg: 36, rate: .8, bs: 900, life: 1.1, pierce: 2 },
  knife: { name: 'Trench Knife', model: 'knife', dmg: 15, rate: 3.0, bs: 420, life: .16, melee: 1, arc: 5, spread: 1.6, spdB: .05 },
  shovel: { name: 'Entrenching Shovel', model: 'shovel', dmg: 19, rate: 1.35, bs: 400, life: .18, melee: 1, arc: 7, spread: 2.2, kb: 150 },
  nades: { name: 'Grenade Bag', model: 'nade', dmg: 0, rate: .95, bs: 0, life: 0, lob: 1, splash: 50, sdmg: 27 }
};
// what each gun is best at; upgrades for that style show up more often
const STY = { garand: 'long', carbine: 'long', bar: 'long', springfield: 'long', thompson: 'close', trench: 'close', flamer: 'close', bazooka: 'boom', knife: 'melee', shovel: 'melee', nades: 'boom' };
const STY_C = { combo: '#ffd65a',  melee: '#ff9a8a', close: '#ffb45a', long: '#9fd8ff', boom: '#ff8a4a', sup: '#9fe36a', tank: '#c9ccd1' };
const STY_N = { combo: 'Combo',  melee: 'Melee', close: 'Close range', long: 'Long range', boom: 'Explosives', sup: 'Support', tank: 'Tank', gun: 'Gun' };
const WP_IDS = Object.keys(WEAPONS);
const CLS_IDS = Object.keys(CLASSES);

const UPS = [
  { id: 'front', n: 'Extra barrel', d: '+1 shot forward', max: 3, tag: 'gun' , only: 'gun' },
  { id: 'diag', n: 'Diagonal fire', d: '+2 shots at an angle', max: 2, tag: 'gun' , only: 'gun' },
  { id: 'side', n: 'Flank fire', d: 'Also shoots left and right', max: 1, tag: 'gun' , only: 'gun' },
  { id: 'rear', n: 'Rear guard', d: 'Also shoots behind you', max: 1, tag: 'gun' , only: 'gun' },
  { id: 'dmg', n: 'Hollow points', d: '+15% damage', max: 5 },
  { id: 'rate', n: 'Hair trigger', d: '+13% fire rate', max: 5 },
  { id: 'crit', n: 'Steady aim', d: '+12% chance of double damage', max: 3 },
  { id: 'pierce', n: 'AP rounds', d: 'Shots go through 1 more enemy', max: 2, tag: 'long' , only: 'gun' },
  { id: 'bounce', n: 'Ricochet', d: 'Shots bounce to a nearby enemy', max: 2, tag: 'gun' , only: 'gun' },
  { id: 'boom', n: 'HE rounds', d: 'Shots explode on hit', max: 1, tag: 'boom' , only: 'gun' },
  { id: 'fire', n: 'Incendiary', d: 'Hits set enemies on fire', max: 1, tag: 'close' },
  { id: 'freeze', n: 'Cryo rounds', d: 'Hits slow enemies down', max: 1, tag: 'gun' },
  { id: 'hp', n: 'Body armor', d: '+20 max health', max: 5, tag: 'tank' },
  { id: 'heal', n: 'Field ration', d: 'Heal 45% of your health', max: 99 },
  { id: 'leech', n: 'Adrenaline', d: 'Heal 3 health for every kill', max: 3 },
  { id: 'speed', n: 'Sprint boots', d: '+12% move speed', max: 3 },
  { id: 'dodge', n: 'Combat roll', d: '+12% chance to dodge a hit', max: 3 },
  { id: 'drone', n: 'Buddy drone', d: 'A drone flies with you and shoots', max: 2, tag: 'sup' },
  { id: 'orb', n: 'Shrapnel ring', d: 'Two blades spin around you', max: 2, tag: 'melee' },
  { id: 'shield', n: 'Bubble shield', d: 'Blocks one hit every 8 seconds', max: 1, tag: 'tank' },
  { id: 'frag', n: 'Frag toss', d: 'Throws a grenade every 4 seconds', max: 2, tag: 'boom' },
  { id: 'sniper', n: 'Gain a sniper', d: 'A sniper rifle on your back fires a piercing shot, even while you move', max: 2, tag: 'long' },
  { id: 'launcher', n: 'Gain a rocket launcher', d: 'Fires a rocket at the closest bot, even while you move', max: 2, tag: 'boom' },
  { id: 'dual', n: 'Double guns', d: 'Every burst fires twice', max: 1, tag: 'gun' , only: 'gun' },
  { id: 'plate', n: 'Plate armor', d: 'Take 15% less damage', max: 2, tag: 'tank' },
  { id: 'tank', n: 'Tank call-in', d: 'Drive a tank for the first 10 seconds of every room', max: 1, tag: 'sup' },
  { id: 'spinr', n: 'Steel cyclone', d: 'A wide ring of heavy blades spins around you', max: 2, tag: 'melee', only: 'melee' },
  { id: 'brawl', n: 'Brawler', d: 'Melee hits 20% harder, +15 max health', max: 3, tag: 'melee', only: 'melee' },
  { id: 'quake', n: 'Ground slam', d: 'Every few swings you slam the ground, hitting and shoving everyone close', max: 2, tag: 'melee', only: 'melee' },
  { id: 'vamp', n: 'Bloodthirst', d: 'Melee kills heal you more', max: 2, tag: 'melee', only: 'melee' },
  { id: 'bulwark', n: 'Heavy shield', d: 'Your riot shield stops more from the front', max: 2, tag: 'melee', only: 'melee' },
  { id: 'reachx', n: 'Long handle', d: 'Melee swings reach 25% further', max: 2, tag: 'melee', only: 'melee' },
  { id: 'blade', n: 'Whetstone', d: 'Melee hits 30% harder and reach further', max: 3, tag: 'melee' },
  { id: 'cleave', n: 'Cleave', d: 'Melee swings cover a wider arc', max: 2, tag: 'melee' },
  { id: 'lunge', n: 'Bayonet charge', d: 'Every few seconds you dash into a close enemy', max: 2, tag: 'melee' },
  { id: 'fury', n: 'Battle fury', d: 'Melee kills make you swing faster this room', max: 2, tag: 'melee' },
  { id: 'buck', n: 'Buckshot', d: 'Shotguns fire 2 more pellets, flamers 1 more stream', max: 2, tag: 'close' , only: 'gun' },
  { id: 'pointb', n: 'Point blank', d: '+40% damage to enemies close to you', max: 2, tag: 'close' },
  { id: 'napalm', n: 'Napalm', d: 'Burning enemies spread fire when they die', max: 1, tag: 'close' },
  { id: 'longshot', n: 'Long shot', d: 'Up to +30% damage on far targets', max: 2, tag: 'long' , only: 'gun' },
  { id: 'scope', n: 'Scope', d: '+30% range and +8% crit chance', max: 2, tag: 'long' , only: 'gun' },
  { id: 'cluster', n: 'Cluster bombs', d: 'Explosions scatter 3 small bomblets', max: 1, tag: 'boom' },
  { id: 'mortar', n: 'Mortar team', d: 'A mortar shell hits the biggest group every few seconds', max: 2, tag: 'boom' },
  { id: 'demo', n: 'Demolitions', d: 'Explosions are 30% bigger and stronger', max: 2, tag: 'boom' },
  { id: 'dog', n: 'K9 partner', d: 'A dog runs down enemies and bites them', max: 2, tag: 'sup' },
  { id: 'buddy', n: 'Squadmate', d: 'A GI follows you and shoots', max: 1, tag: 'sup' },
  { id: 'air', n: 'Air strike', d: 'Bombs fall across the enemies every 12 seconds', max: 1, tag: 'sup' },
  { id: 'digin', n: 'Dig in', d: 'Take 35% less damage while standing still', max: 1, tag: 'tank' },
  { id: 'thorns', n: 'Barbed wire', d: 'Enemies that touch you take damage', max: 2, tag: 'tank' },
  { id: 'riot', n: 'Riot shield', d: 'Blocks 30% of shots from the front', max: 1, tag: 'tank' },
  { id: 'wallb', n: 'Bank shot', d: 'Shots bounce off walls and cover, 10% harder each bounce', max: 2, tag: 'gun', only: 'nomelee' },
  { id: 'ricpel', n: 'Ricochet pellets', d: 'Shotgun pellets bounce off walls and cover', max: 2, tag: 'close', only: 'close' },
  { id: 'thru', n: 'Through cover', d: 'Your shots fly straight through sandbags and crates', max: 1, tag: 'long', only: 'long' },
  { id: 'chain', n: 'Chain reaction', d: 'Enemies killed by explosions blow up too', max: 2, tag: 'boom' },
  { id: 'parry', n: 'Parry', d: 'Melee swings knock enemy bullets out of the air', max: 1, tag: 'melee', only: 'melee' },
  { id: 'regen', n: 'Canteen', d: 'Heal 1.2 health every second', max: 3, tag: 'tank' },
  { id: 'exec', n: 'Finisher', d: '+50% damage to enemies under 30% health', max: 2, tag: 'gun' },
  { id: 'giant', n: 'Giant slayer', d: '+25% damage to elites, bosses, tanks and bunkers', max: 2, tag: 'boom' },
  { id: 'quick', n: 'Quick hands', d: '+8% fire rate and +8% move speed', max: 3 },
  { id: 'second', n: 'Second wind', d: 'Once per round, a hit that would drop you leaves you at 30% health', max: 1, tag: 'tank' },
  { id: 'reflex', n: 'Reflexes', d: 'After you get hit, +25% dodge for a second', max: 2, tag: 'tank' },
  { id: 'stun', n: 'Concussion rounds', d: 'Hits have a 12% chance to stagger and slow', max: 2, tag: 'gun' },
  { id: 'momentum', n: 'Momentum', d: 'Each kill this round adds 1.5% damage, up to +15%', max: 2, tag: 'gun' },
  { id: 'medkit', n: 'Medkit', d: 'Heal 10% of your health at the start of every round', max: 2, tag: 'tank' },
  { id: 'motor', n: 'Motor pool', d: 'Jeeps and tanks get 40% more health', max: 2, tag: 'sup' },
  { id: 'berserk', n: 'Last stand', d: 'Up to +45% damage the lower your health', max: 2, tag: 'close' },
  { id: 'mark', n: 'Spotter', d: 'Enemies you hit take 15% more damage from everyone for 3 seconds', max: 1, tag: 'long' },
  { id: 'rungun', n: 'Run and gun', d: 'Your gun keeps firing while you move, at half speed', max: 1, tag: 'gun', only: 'nomelee' },
  { id: 'belt', n: 'Ammo belt', d: 'Every 10th shot sprays a burst of 5 extra rounds', max: 2, tag: 'gun', only: 'nomelee' },
  { id: 'homing', n: 'Guided rounds', d: 'Your shots curve toward the closest enemy', max: 1, tag: 'gun', only: 'nomelee' },
  { id: 'bigshot', n: 'Heavy rounds', d: 'Bigger shots that are easier to land, +10% damage', max: 1, tag: 'long', only: 'nomelee' },
  { id: 'lucky', n: 'Lucky charm', d: '+6% crit chance and +40% crit damage', max: 2 },
  { id: 'glass', n: 'Glass cannon', d: '+30% damage, but you take 15% more', max: 1, tag: 'close' },
  { id: 'shockw', n: 'Shock grenade', d: 'Every 6 seconds a blast stuns and slows enemies next to you', max: 2, tag: 'tank' },
  { id: 'rest', n: 'Catch your breath', d: 'Standing still for a second heals 3 health a second', max: 2, tag: 'tank' },
  { id: 'coinmag', n: 'Loot bag', d: '+40% coins from kills this run', max: 2 },
  { id: 'fieldpro', n: 'Field promotion', d: '+25% XP from kills this run', max: 2 },
  // combos: show up once both parts are maxed, and always get offered first
  { id: 'whirl', n: 'Whirlwind', d: 'Every swing hits all around you, twice as many slashes', max: 1, tag: 'combo', req: { fury: 2, cleave: 2 } },
  { id: 'dragon', n: "Dragon's breath", d: 'Pellets set enemies on fire, burning enemies take 50% more', max: 1, tag: 'combo', req: { buck: 2, napalm: 1 } },
  { id: 'deadeye', n: 'Deadeye', d: 'Every 4th shot is a sure crit that goes through everyone', max: 1, tag: 'combo', req: { scope: 2, longshot: 2 } },
  { id: 'carpet', n: 'Carpet bombing', d: 'The mortar team fires 3 shells at once', max: 1, tag: 'combo', req: { mortar: 2, cluster: 1 } },
  { id: 'pack', n: 'Wolf pack', d: '2 more dogs, and all your pets hit 50% harder', max: 1, tag: 'combo', req: { dog: 2, buddy: 1 } },
  { id: 'fortress', n: 'Fortress', d: 'Standing still you take 60% less damage and the riot shield blocks twice as much', max: 1, tag: 'combo', req: { digin: 1, riot: 1 } },
  { id: 'inferno', n: 'Inferno', d: 'Every explosion sets enemies on fire', max: 1, tag: 'combo', req: { fire: 1, boom: 1 } },
  { id: 'jugg', n: 'Juggernaut', d: 'Take 30% less damage while above half health', max: 1, tag: 'combo', req: { hp: 3, plate: 2 } },
  { id: 'gunsl', n: 'Gunslinger', d: 'Fire at full speed while you move', max: 1, tag: 'combo', req: { rungun: 1, quick: 2 } },
  { id: 'storm', n: 'Lead storm', d: 'Double guns fire a third burst', max: 1, tag: 'combo', req: { dual: 1, rate: 3 } },
  { id: 'vet', n: 'Veteran', d: '+6% damage', max: 99, filler: 1 },
  { id: 'cash', n: 'Supply drop', d: 'Coins right now', max: 99, filler: 1 }
];
const UP = Object.fromEntries(UPS.map(u => [u.id, u]));

const EN = {
  grunt: { hp: 30, r: 11, spd: 42, cost: 1, from: 1, touch: 8, name: 'Rifleman' },
  rusher: { hp: 22, r: 10, spd: 58, cost: 1, from: 1, touch: 14, name: 'Attack dog' },
  drone: { hp: 16, r: 10, spd: 66, cost: 1, from: 4, fly: 1, touch: 10, name: 'Dive plane' },
  gunner: { hp: 48, r: 12, spd: 24, cost: 2, from: 3, touch: 8, name: 'Machine gunner' },
  mortar: { hp: 40, r: 12, spd: 18, cost: 2, from: 6, touch: 8, name: 'Grenadier' },
  turret: { hp: 75, r: 15, spd: 0, cost: 3, from: 8, touch: 8, name: 'MG nest' },
  heavy: { hp: 130, r: 16, spd: 27, cost: 4, from: 12, touch: 12, name: 'Heavy gunner' },
  officer: { hp: 60, r: 11, spd: 36, cost: 3, from: 15, touch: 8, name: 'Officer' },
  shield: { hp: 55, r: 13, spd: 30, cost: 2, from: 5, touch: 10, name: 'Shield trooper' },
  sniper: { hp: 34, r: 11, spd: 30, cost: 2, from: 8, touch: 8, name: 'Sniper' },
  pyro: { hp: 75, r: 12, spd: 34, cost: 3, from: 11, touch: 10, name: 'Flame trooper' },
  medicE: { hp: 40, r: 11, spd: 36, cost: 2, from: 6, touch: 8, name: 'Field medic' },
  sapper: { hp: 34, r: 11, spd: 64, cost: 2, from: 4, touch: 10, name: 'Sapper' },
  rkt: { hp: 48, r: 12, spd: 26, cost: 3, from: 9, touch: 8, name: 'Rocket trooper' },
  moto: { hp: 70, r: 15, spd: 125, cost: 3, from: 7, touch: 14, name: 'Motorcycle scout' },
  truck: { hp: 110, r: 22, spd: 80, cost: 3, from: 99, touch: 10, name: 'Troop truck' },
  panzer: { hp: 170, r: 24, spd: 22, cost: 6, from: 99, touch: 16, name: 'Panzer' },
  dozer: { hp: 950, r: 30, spd: 30, boss: 1, touch: 20, name: 'Heavy Tank' },
  walker: { hp: 1150, r: 28, spd: 34, boss: 1, touch: 20, name: 'Flak Halftrack' },
  gunship: { hp: 1150, r: 30, spd: 60, boss: 1, fly: 1, touch: 20, name: 'Bomber' },
  general: { hp: 1150, r: 28, spd: 36, boss: 1, touch: 20, name: 'General' },
  fuhrer: { hp: 1050, r: 28, spd: 40, boss: 1, touch: 20, name: 'Hitler' },
  smgE: { hp: 36, r: 11, spd: 52, cost: 2, from: 5, touch: 8, name: 'Stormtrooper' },
  dogh: { hp: 44, r: 11, spd: 34, cost: 3, from: 3, touch: 8, name: 'Dog handler' },
  engr: { hp: 42, r: 11, spd: 40, cost: 3, from: 10, touch: 8, name: 'Combat engineer' },
  para: { hp: 34, r: 11, spd: 50, cost: 2, from: 99, touch: 8, name: 'Paratrooper' },
  acar: { hp: 120, r: 18, spd: 70, cost: 4, from: 9, touch: 14, name: 'Armored car' },
  flak: { hp: 110, r: 17, spd: 0, cost: 4, from: 13, touch: 8, name: 'Flak gun' },
  htrack: { hp: 170, r: 22, spd: 45, cost: 5, from: 14, touch: 14, name: 'Halftrack' },
  arty: { hp: 260, r: 20, spd: 0, cost: 0, from: 99, touch: 10, name: 'Artillery gun' },
  mtn: { hp: 40, r: 11, spd: 66, cost: 2, from: 8, touch: 8, name: 'Mountain trooper' },
  radio: { hp: 38, r: 11, spd: 32, cost: 3, from: 6, touch: 8, name: 'Radio operator' },
  ghost: { hp: 36, r: 11, spd: 34, cost: 3, from: 17, touch: 8, name: 'Hidden sniper' },
  kubel: { hp: 100, r: 17, spd: 115, cost: 4, from: 11, touch: 14, name: 'Kubelwagen' },
  nebel: { hp: 150, r: 18, spd: 0, cost: 4, from: 16, touch: 8, name: 'Rocket launcher' },
  tankette: { hp: 150, r: 19, spd: 42, cost: 5, from: 13, touch: 16, name: 'Light tank' },
  mule: { hp: 26, r: 11, spd: 62, cost: 1, from: 1, touch: 0, name: 'Supply runner' },
  cav: { hp: 26, r: 12, spd: 96, cost: 1, from: 1, touch: 10, name: 'Bicycle scout' },
  nadier: { hp: 34, r: 11, spd: 34, cost: 2, from: 2, touch: 8, name: 'Grenade thrower' },
  bayo: { hp: 44, r: 11, spd: 38, cost: 2, from: 2, touch: 16, name: 'Bayonet charger' },
  raider: { hp: 50, r: 11, spd: 44, cost: 2, from: 3, touch: 18, name: 'Trench raider' }
};
const TYPES = Object.keys(EN);
const EB_KIND = [{ r: 4, dmg: 10, c: '#ffb12b' }, { r: 6, dmg: 16, c: '#ff4d3a' }, { r: 5, dmg: 14, c: '#ffe066' }, { r: 3, dmg: 22, c: '#ff3030' }, { r: 7, dmg: 4, c: '#ff8a2a', life: .6 }, { r: 7, dmg: 22, c: '#ff6a2a' }];

// the places you fight in. kind picks the 3D style.
const ENV_LIST = [
  { name: 'Normandy Beach', kind: 'beach', date: 'June 1944', brief: 'Your squad hits the beach at dawn. Push past the bunkers and knock out the heavy tank holding the road inland.', g1: '#d9c18b', g2: '#ccb27a', g3: '#bfa36c', cover: '#c9b48a', cover2: '#8f7b52', top: '#e8d8a8', crate: '#d08f48', water: '#3fb6e8', wall: '#9a9284', wall2: '#6a6458', t1: '#f1d9a0', t2: '#ead08f', grout: '#cfae6e' },
  { name: 'The Hedgerows', kind: 'field', date: 'July 1944', brief: 'Thick hedges hide machine-gun nests in every field. Clear the farms one at a time.', g1: '#62843d', g2: '#577735', g3: '#4c6a2d', cover: '#4f8a34', cover2: '#2f5a1e', top: '#6fb84a', crate: '#b98040', water: '#2fa8d8', wall: '#5a7a3a', wall2: '#3a5226', t1: '#8ac45c', t2: '#7db852', grout: '#5e9a3c' },
  { name: 'Bombed Town', kind: 'town', date: 'August 1944', brief: 'The enemy dug into a ruined French town. Fight through the rubble street by street.', g1: '#b8b2a6', g2: '#aaa398', g3: '#9c958a', cover: '#c07a58', cover2: '#7e4a34', top: '#d8cfc4', crate: '#a07a52', water: '#4d8fb3', wall: '#b06848', wall2: '#6e4030', t1: '#cfc8bc', t2: '#c3bcaf', grout: '#958e82' },
  { name: 'Ardennes Forest', kind: 'snow', date: 'December 1944', brief: 'A surprise attack in the snowy woods. Hold the line, then push the enemy back through the trees.', g1: '#e6edf2', g2: '#d7e1e8', g3: '#c8d4dd', cover: '#a9daf2', cover2: '#6aa6c8', top: '#ffffff', crate: '#b08456', water: '#3d8fd8', wall: '#8a6a48', wall2: '#5a4430', t1: '#f2f8fc', t2: '#e4eff7', grout: '#c4d8e6' },
  { name: 'Rhine Crossing', kind: 'river', date: 'March 1945', brief: 'Take the last bridge over the Rhine before they blow it. Watch the water and the planes overhead.', g1: '#9aa86a', g2: '#8c9a5e', g3: '#7e8c52', cover: '#8a8676', cover2: '#5e5a4e', top: '#b0ac98', crate: '#9a7044', water: '#3a8fc0', wall: '#7a7466', wall2: '#504a40', t1: '#a8b67a', t2: '#9cab6e', grout: '#7c8a52' },
  { name: 'Berlin Streets', kind: 'city', date: 'April 1945', brief: 'The capital. Every street is a fortress. Get your squad to the government district.', g1: '#c9c6c0', g2: '#bdb9b2', g3: '#b1ada5', cover: '#b86a4a', cover2: '#7a4030', top: '#d9d4cc', crate: '#9a7a52', water: '#4d8fb3', wall: '#8a5a44', wall2: '#5e3e30', t1: '#d2cec7', t2: '#c6c2ba', grout: '#8f8b84' },
  { name: 'The Bunker', kind: 'bunker', date: 'April 30, 1945', brief: 'Down into the concrete bunker under the city. Hitler is waiting at the very end.', g1: '#7a7c80', g2: '#6e7074', g3: '#626468', cover: '#8a8d92', cover2: '#55585c', top: '#a6a9ae', crate: '#7a5a3a', water: '#2f6f9a', wall: '#5a5c60', wall2: '#3a3c40', t1: '#8e9094', t2: '#84868a', grout: '#5c5e62' }
];
const ENVS = Object.fromEntries(ENV_LIST.map(e => [e.kind, e]));
// 10 levels, each hunting one of Hitler's commanders, then the final assault on Hitler.
// Each level has 10 stages of 10 rounds. Notes are short and factual.
const LEVELS = [
  { gen: 'Erwin Rommel', env: 'beach', veh: 'dozer', name: 'Normandy Beach', date: 'June 1944', note: 'Field marshal in charge of the Atlantic Wall defenses on the French coast. Nicknamed the Desert Fox for his North Africa campaign.', brief: 'Your squad hits the beach at dawn. Fight inland through the beach defenses and corner Rommel.', look: { uni: '#8f8a6a', cap: '#7a7458', goggles: 1 } },
  { gen: 'Gerd von Rundstedt', env: 'field', veh: 'walker', name: 'The Hedgerows', date: 'July 1944', note: 'Commander of all German forces in the West when the Allies landed in Normandy. Hitler replaced him that July.', brief: 'Thick hedges hide machine-gun nests in every field. Clear the farms and find his headquarters.', look: { uni: '#7d8579', cap: '#646b60', mustache: '#d8d8d0' } },
  { gen: 'Heinz Guderian', env: 'town', veh: 'dozer', name: 'Bombed Town', date: 'August 1944', note: 'Tank general who built up the German armored forces, and the army chief of staff from July 1944.', brief: 'Guderian\'s tanks hold a ruined French town. Fight through the rubble street by street.', look: { uni: '#2f3134', cap: '#2a2c2e' } },
  { gen: 'Walter Model', env: 'snow', veh: 'walker', name: 'Ardennes Forest', date: 'December 1944', note: 'Field marshal whose army group led the surprise attack in the Ardennes, known as the Battle of the Bulge.', brief: 'A surprise attack in the snowy woods. Hold the line, then push Model\'s forces back through the trees.', look: { uni: '#e2e6e8', cap: '#6e756c', monocle: 1 } },
  { gen: 'Albert Kesselring', env: 'river', veh: 'walker', name: 'Rhine Crossing', date: 'March 1945', note: 'Field marshal who took command in the West in March 1945, as the Allies crossed the Rhine.', brief: 'Take the last bridge over the Rhine before it is blown, and catch Kesselring on the far bank.', look: { uni: '#7d8a99', cap: '#5f6b78' } },
  { gen: 'Hermann Göring', env: 'field', veh: 'walker', name: 'Airfield', date: 'March 1945', note: 'Head of the Luftwaffe, the German air force, and for years Hitler\'s named successor.', brief: 'Göring\'s flak guns guard a captured airfield. Knock them out and take him down.', look: { uni: '#e6e3d6', cap: '#d8d4c4', belly: 1 } },
  { gen: 'Alfred Jodl', env: 'town', veh: 'dozer', name: 'River Town', date: 'April 1945', note: 'Chief of operations on Hitler\'s high command staff, who planned most of the army\'s campaigns.', brief: 'The high command is running. Chase Jodl through a burning river town.', look: { uni: '#7d8579', cap: '#646b60' } },
  { gen: 'Wilhelm Keitel', env: 'city', veh: 'dozer', name: 'Berlin Outskirts', date: 'April 1945', note: 'Head of the armed forces high command and Hitler\'s top military staff officer.', brief: 'You reach the edge of Berlin. Keitel holds the roads into the city.', look: { uni: '#7d8579', cap: '#646b60', mustache: '#3a3530' } },
  { gen: 'Heinrich Himmler', env: 'city', veh: 'walker', name: 'Berlin Streets', date: 'April 1945', note: 'Head of the SS and the Gestapo, and one of the main organizers of the Holocaust.', brief: 'Every street is a fortress. Fight to the government district and stop Himmler before he escapes.', look: { uni: '#3a3c3e', cap: '#2c2e30', glasses: 1 } },
  { gen: 'Karl Dönitz', env: 'river', veh: 'dozer', name: 'The Harbor', date: 'April 1945', note: 'Commander of the German navy and its U-boat fleet. Hitler named him as his successor.', brief: 'Dönitz is at the harbor on the way to the capital. Cut him off at the docks.', look: { uni: '#2c3a5a', cap: '#223050' } },
  { gen: 'Adolf Hitler', env: 'bunker', veh: 'mech', final: 1, stages: 1, name: 'The Bunker', date: 'April 1945', note: 'Dictator of Nazi Germany, who started the war in Europe. His last stand is in a bunker under Berlin.', brief: 'All ten of his commanders are beaten. Go down into the bunker under Berlin and end it.', look: {} }
];
const NGEN = 10;
const CHAPS = LEVELS.map(l => Object.assign({}, ENVS[l.env], { kind: l.env, name: l.name, date: l.date, brief: l.brief, gen: l.gen, note: l.note, veh: l.veh, look: l.look, final: !!l.final, stages: l.stages || 10 }));
// round 10 of every stage has a boss; the level's last stage ends with its commander
const STAGE_BOSSES = ['dozer', 'walker', 'gunship'];
// a level is 10 stages, or 5 when the Short option is on; the final level is always 1 stage
const stagesOf = (chap, short) => S.run && S.run.hold ? 9999 : CHAPS[chap - 1].final ? 1 : short ? 5 : CHAPS[chap - 1].stages;
const effStage = () => S.run ? (S.run.short && !CHAPS[S.run.chap - 1].final ? (S.run.stage || 1) * 2 : (S.run.stage || 1)) : 1;
const bossFor = (chap, stage, short) => { const c = CHAPS[chap - 1]; if (stage >= stagesOf(chap, short)) return c.final ? 'fuhrer' : 'general'; return STAGE_BOSSES[(chap + stage) % 3]; };
const NCHAP = CHAPS.length;

// ---------- room layout (same on every phone for the same seed) ----------
const GC = 30, GX0 = 15, GY0 = 50; let GCOLS = 11, GROWS = 18; // obstacle grid
function genRoom(seed, chap, room) {
  const g = (chap - 1) * 10 + room, boss = room === 10;
  for (let attempt = 0; attempt < 40; attempt++) {
    const r = rng(seed * 7919 + g * 104729 + attempt * 31);
    const cells = Array.from({ length: GROWS }, () => Array(GCOLS).fill(0)); // 0 free, 1 cover, 2 crate, 3 water
    const mid = (GCOLS - 1) / 2, last = GROWS - 1;
    const keep = (c, rw) => (rw >= last - 3 && Math.abs(c - mid) <= 2 + (GCOLS > 11 ? 1 : 0)) || (rw <= 1 && Math.abs(c - mid) <= 1) || (rw >= Math.floor(GROWS / 2) - 2 && rw <= Math.floor(GROWS / 2) && c === mid && boss);
    const put = (c, rw, k) => { if (c < 0 || c >= GCOLS || rw < 0 || rw >= GROWS || keep(c, rw)) return; cells[rw][c] = k; const m = GCOLS - 1 - c; if (!keep(m, rw)) cells[rw][m] = k; };
    if (boss) {
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) put(1 + Math.floor(r() * (mid - 2)), 3 + Math.floor(r() * (GROWS - 8)), 2);
    } else {
      const pieces = Math.round((4 + Math.floor(r() * 4)) * GCOLS * GROWS / 198);
      for (let i = 0; i < pieces; i++) {
        const c = Math.floor(r() * (mid + 1)), rw = 2 + Math.floor(r() * (GROWS - 6)), sh = r();
        const k = r() < .25 ? 2 : 1;
        if (sh < .3) { put(c, rw, k); }
        else if (sh < .55) { put(c, rw, 1); put(c + 1, rw, 1); if (r() < .5) put(c + 2, rw, 1); }
        else if (sh < .75) { put(c, rw, 1); put(c, rw + 1, 1); }
        else if (sh < .9) { put(c, rw, 1); put(c + 1, rw, 1); put(c, rw + 1, 1); }
        else { put(c, rw, 2); put(c + 1, rw + 1, 2); }
      }
      const wet = CHAPS[chap - 1].kind === 'river';
      for (let wp = 0; wp < (wet ? 2 : 1); wp++) if (r() < (wet ? .9 : .55)) { // a pool/trench: blocks walking, bullets fly over
        const c = Math.floor(r() * (mid - 1)), rw = 3 + Math.floor(r() * (GROWS - 9)), w = 1 + Math.floor(r() * 2), h = 1 + Math.floor(r() * 2);
        for (let y = rw; y < rw + h; y++) for (let x = c; x < c + w; x++) put(x, y, 3);
        if (r() < .4) for (let y = rw; y < rw + h; y++) for (let x = mid - Math.floor(w / 2); x < mid - Math.floor(w / 2) + w; x++) if (!keep(x, y)) cells[y][x] = 3;
      }
    }
    const obs = [];
    for (let rw = 0; rw < GROWS; rw++) for (let c = 0; c < GCOLS; c++) if (cells[rw][c]) obs.push({ x: GX0 + c * GC, y: GY0 + rw * GC, w: GC, h: GC, k: cells[rw][c] });
    const room1 = { seed, chap, room, g, boss, obs, cells };
    buildNav(room1);
    // must be able to walk from spawn to door, and most of the floor must be reachable
    const s = navCell(SPAWN.x, SPAWN.y), d = navCell(CXA, 48);
    const dist = bfs(room1, [s]);
    let reach = 0, free = 0;
    for (let i = 0; i < dist.length; i++) if (!room1.block[i]) { free++; if (dist[i] < 1e9) reach++; }
    if (dist[d] < 1e9 && reach >= free * .97) return room1;
  }
  const rm = { seed, chap, room, g, boss, obs: [], cells: [] }; buildNav(rm); return rm;
}
// navigation grid: 20px cells over the whole arena
const NC = 20; let NCOLS = 18, NROWS = 31;
const navCell = (x, y) => clamp(Math.floor(y / NC), 0, NROWS - 1) * NCOLS + clamp(Math.floor(x / NC), 0, NCOLS - 1);
function buildNav(rm) {
  rm.block = new Uint8Array(NCOLS * NROWS); rm.fly = new Uint8Array(NCOLS * NROWS);
  for (let y = 0; y < NROWS; y++) for (let x = 0; x < NCOLS; x++) {
    const cx = x * NC + NC / 2, cy = y * NC + NC / 2, i = y * NCOLS + x;
    const wall = cx < WALL + 4 || cx > W - WALL - 4 || cy > H - WALL - 4 || (cy < DOOR_Y && (cx < DOOR_X0 || cx > DOOR_X1)) || cy < 8;
    let b = wall;
    if (!b) for (const o of rm.obs) if (cx > o.x - 9 && cx < o.x + o.w + 9 && cy > o.y - 9 && cy < o.y + o.h + 9) { b = true; break; }
    rm.block[i] = b ? 1 : 0; rm.fly[i] = wall ? 1 : 0;
  }
}
function bfs(rm, srcs, fly) {
  const blk = fly ? rm.fly : rm.block, n = NCOLS * NROWS, d = new Float32Array(n).fill(1e9), q = new Int32Array(n * 2);
  let h = 0, t = 0;
  for (const s of srcs) { if (s >= 0 && s < n) { d[s] = 0; q[t++] = s; } }
  while (h < t) {
    const i = q[h++], x = i % NCOLS, y = (i / NCOLS) | 0;
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k];
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= NCOLS || ny >= NROWS) continue;
      const j = ny * NCOLS + nx; if (blk[j]) continue;
      if (dx && dy && (blk[y * NCOLS + nx] || blk[ny * NCOLS + x])) continue;
      const nd = d[i] + (dx && dy ? 1.414 : 1);
      if (nd < d[j]) { d[j] = nd; q[t++] = j; }
    }
  }
  return d;
}
// line of sight against cover/crates (water does not block)
function los(rm, ax, ay, bx, by) {
  for (const o of rm.obs) {
    if (o.k === 3 || o.k === 4) continue;
    if (segRect(ax, ay, bx, by, o.x, o.y, o.w, o.h)) return false;
  }
  return true;
}
function segRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
  }
  return true;
}
function solidAt(rm, x, y, water) {
  if (x < WALL || x > W - WALL || y > H - WALL) return true;
  if (y < DOOR_Y && (x < DOOR_X0 || x > DOOR_X1)) return true;
  for (const o of rm.obs) { if ((o.k === 3 || o.k === 4) && !water) continue; if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return true; }
  return false;
}
// push a circle out of walls and obstacles
function collideCircle(rm, e, r, fly, doorOpen) {
  const inDoor = doorOpen && e.x > DOOR_X0 + r * .5 && e.x < DOOR_X1 - r * .5;
  if (!inDoor || e.y > DOOR_Y) e.x = clamp(e.x, WALL + r, W - WALL - r); else e.x = clamp(e.x, DOOR_X0 + r * .5, DOOR_X1 - r * .5);
  e.y = clamp(e.y, inDoor ? -40 : DOOR_Y + r, H - WALL - r);
  if (fly) return;
  for (const o of rm.obs) {
    const cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
    const dx = e.x - cx, dy = e.y - cy, d = dx * dx + dy * dy;
    if (d < r * r) {
      if (d > 0.0001) { const l = Math.sqrt(d); e.x = cx + dx / l * r; e.y = cy + dy / l * r; }
      else { // centre inside: push out along the shortest side
        const l = e.x - o.x, rr = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y, m = Math.min(l, rr, t, b);
        if (m === l) e.x = o.x - r; else if (m === rr) e.x = o.x + o.w + r; else if (m === t) e.y = o.y - r; else e.y = o.y + o.h + r;
      }
    }
  }
}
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
// Build 36: Hold the Line ramps every wave instead of in steps of ten: +5% health a wave, and from wave 12 another 5% on top, compounding; damage +2% a wave, compounding 2% more from wave 15
const holdHpK = w => (1 + .05 * (w - 1)) * Math.pow(1.05, Math.max(0, w - 12));
const holdDmgK = w => (1 + .02 * (w - 1)) * Math.pow(1.02, Math.max(0, w - 15));
function hpScale() { const n = S.run.n || 1; if (S.run.hold) return 1.08 * (1 + (S.run.chap - 1) * .36) * (1 + .55 * (n - 1)) * vetK('hp') * holdHpK(holdWave()) * (1 + .2 * ebN('tough')); return holdK(1) * 1.08 * (1 + (S.run.chap - 1) * .36 + stg() * .07 + (S.run.room - 1) * .03) * (1 + .55 * (n - 1)) * vetK('hp') * areaHpK() * (1 + .2 * ebN('tough')); }
function dmgScale() { const n = S.run.n || 1; if (S.run.hold) return 1.15 * (1 + .12 * (n - 1)) * (1 + (S.run.chap - 1) * .3) * vetK('dmg') * holdDmgK(holdWave()) * (1 + .25 * ebN('mean') + .2 * ebN('fury')); return holdK(0) * 1.15 * (1 + .12 * (n - 1)) * (1 + (S.run.chap - 1) * .3 + stg() * .04 + (S.run.room - 1) * .01) * vetK('dmg') * (1 + .25 * ebN('mean') + .2 * ebN('fury')); }
const MZ = {};
const mstat = p => p === S.me ? metaStats() : MZ;

// ---------- players ----------
function newPlayer(cls) {
  const c = CLASSES[cls], m = metaStats(), sq = S.net ? (m.sqHp || 0) : 0;
  const hp = Math.round((c.hp + (m.hp || 0) + sq) * ascHpK(cls));
  return { tankT: 0, cls, wp: myWeapon(), x: SPAWN.x, y: SPAWN.y, r: 11, hp, mhp: hp, picks: [], up: {}, aim: -Math.PI / 2, fireCd: .3, moving: false, iframe: 0, dn: false, shieldCd: 0, droneCd: 1, fragCd: 2, orbA: 0, shots: 0, walk: 0, orbHit: {}, healAcc: 0, pets: [], furyN: 0, lungeCd: 2, mortCd: 3, airCd: 6, thornHit: {} };
}
const wpOf = p => { const w = WEAPONS[p.wp] || WEAPONS[CLASSES[p.cls] ? CLASSES[p.cls].sig : 'garand'] || WEAPONS.garand; return p.ride ? DRV_LMG : w; };
function pst(p) { return perfPst(p, ascPst(p, up35Pst(p, holdPst(p, pstExtra(p, pst0(p)))))); }
function pst0(p) {
  const c = CLASSES[p.cls], u = p.up, w = wpOf(p), m = mstat(p), sq = S.net ? (m.sqAtk || 0) : 0;
  return {
    dmg: (1 + .15 * (u.dmg || 0) + .06 * (u.vet || 0)) * (1 + (m.atk || 0) + sq) * (S.rallyT > S.time ? 1.6 : 1), rate: w.rate * (1 + .13 * (u.rate || 0) + .08 * (u.quick || 0)) * (1 + (m.rate || 0)) * (w.melee ? 1 + .04 * (p.furyN || 0) : 1),
    crit: .12 * (u.crit || 0) + .08 * (u.scope || 0) + (m.crit || 0) + (p.cls === 'rifle' ? .1 : 0), critD: 2 + (m.critd || 0) + (p.cls === 'sniper' ? .3 : 0),
    melee: (1 + .3 * (u.blade || 0) + .2 * (u.brawl || 0)) * (1 + (m.melee || 0)), reach: (1 + .15 * (u.blade || 0) + .25 * (u.reachx || 0)) * (1 + (m.reach || 0)), range: 1 + .3 * (u.scope || 0) + (m.reach || 0) * .5,
    close: 1 + (m.close || 0), long: 1 + (m.long || 0), boom: (1 + .3 * (u.demo || 0)) * (1 + (m.boom || 0)), pet: (1 + (m.pet || 0)) * (p.cls === 'handler' ? .8 : 1) * (u.pack ? 1.5 : 1),
    pierce: (w.pierce || 0) + (u.pierce || 0) + (p.cls === 'sniper' ? 1 : 0), bossDmg: 1 + (m.bossDmg || 0),
    bounce: u.bounce || 0, spd: c.spd * (S.rallyT > S.time ? 1.25 : 1) * (1 + .12 * (u.speed || 0) + .08 * (u.quick || 0)) * (1 + (m.spd || 0) + (w.spdB || 0) + (p.cls === 'ranger' ? .08 : 0)), dodge: Math.min(.7, .12 * (u.dodge || 0) + (m.dodge || 0) + (p.reflexT > S.time ? .25 * (u.reflex || 0) : 0)),
    armor: Math.min(.6, (m.armor || 0) + (p.cls === 'guard' ? .2 : 0)), regen: (m.regen || 0) + 1.2 * (u.regen || 0), guard: m.guard || 0
  };
}
const UPC_TAGS = ['gun', 'tank', 'boom', 'melee', 'long', 'close', 'sup', 'gen', 'combo'];
function upCode(picks) { const c = Array(9).fill(0); let t = 0; for (const id of picks) { const u = UP[id]; if (!u || id === 'cash' || id === 'heal') continue; t++; const i = UPC_TAGS.indexOf(u.tag || 'gen'); if (i >= 0) c[i] = Math.min(3, c[i] + 1); } return c.reduce((a, v, i) => a | (v << (i * 2)), 0) | (Math.min(63, t) << 18); }
function applyPick(p, id, silent) {
  p.picks.push(id); p.up[id] = (p.up[id] || 0) + 1; p.upc = upCode(p.picks); up35Pick(p, id);
  if (id === 'hp') { p.mhp += 20; p.hp += 20; }
  if (id === 'brawl') { p.mhp += 15; p.hp += 15; }
  if (id === 'heal') p.hp = Math.min(p.mhp, p.hp + p.mhp * .45);
  if (id === 'shield') p.shieldCd = 0;
  if (id === 'cash' && !silent && S.run && p === S.me) S.run.coins = (S.run.coins || 0) + 15 + 5 * S.run.chap;
  if (UP[id] && UP[id].tag === 'combo' && !silent) msBump('combo', 1);
  if (!silent) sfx(UP[id] && UP[id].tag === 'combo' ? 'combo' : 'pick');
}
function offerPicks(p) {
  const comboOk = u => !u.req || Object.entries(u.req).every(([k, v]) => (p.up[k] || 0) >= v);
  const pool = UPS.filter(u => !u.filler && !(S.run && S.run.ban && S.run.ban.includes(u.id)) && (p.up[u.id] || 0) < u.max && (!u.only || (u.only === 'melee' ? !!wpOf(p).melee : u.only === 'gun' ? !wpOf(p).melee : u.only === 'nomelee' ? !wpOf(p).melee && !wpOf(p).lob : STY[p.wp] === u.only)) && !(u.id === 'heal' && p.hp > p.mhp * .7) && comboOk(u));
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
    if (!any && enemyHidden(e, x, y)) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
    if (needLos && d < bdl && los(S.rm, x, y, e.x, e.y)) { bdl = d; bestL = e; }
  }
  return needLos ? (bestL || best) : best;
}

// ---------- my player ----------
function updateMe(dt) {
  holdLocal(dt); survLocal(dt); pboxLocal(dt);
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
      for (const e of S.en) if (!e.spawnT && dist2(p.x, p.y, e.x, e.y) < (34 + e.r) ** 2) { hitEnemy(e, 34 * st.dmg * st.melee * (p.lungeLv || p.up.lunge || 1), { melee: 1, x: p.x, y: p.y, crit: st.crit, critD: st.critD, bossDmg: st.bossDmg }); if (!EN[e.t].boss && S.net !== 'guest') { const a = Math.atan2(e.y - p.y, e.x - p.x); e.x += Math.cos(a) * 14; e.y += Math.sin(a) * 14; } }
    }
    sideWeapons(p, dt, st); updatePets(p, dt, st);
    return;
  }
  const v = (S.phase === 'over' || S.phase === 'win' || S.fadeDir || riding) ? { x: 0, y: 0, m: 0 } : inputVec();
  const wasMoving = p.moving;
  p.moving = v.m > .12;
  if (p.moving) {
    p.x += v.x * st.spd * dt; p.y += v.y * st.spd * dt; p.walk += dt * 10;
    const ta = Math.atan2(v.y, v.x); if (!(p.up.rungun && S.phase === 'fight' && S.en.length)) p.aim += angDiff(p.aim, ta) * Math.min(1, dt * 14);
  }
  if (!riding) collideCircle(S.rm, p, p.r, false, S.doorOpen);
  if (prisonOn()) { prisonMe(p, dt); return; }
  if (!p.moving && wasMoving) p.fireCd = Math.max(p.fireCd, .1);
  // auto fire when standing still
  p.fireCd -= dt;
  if (riding) rideGun(p, dt, st);
  const tgt = S.phase === 'fight' && !riding ? nearestEnemy(p.x, p.y, 1e4, true) : null;
  // melee swings whenever someone is in reach, even on the move; guns fire only when you stand still
  const wm = wpOf(p), inReach = wm.melee && tgt && dist2(tgt.x, tgt.y, p.x, p.y) < (wm.bs * wm.life * st.reach + 10 + tgt.r) ** 2;
  if (tgt && (wm.melee ? inReach || !p.moving : !p.moving || p.up.rungun)) {
    const ta = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    p.aim += angDiff(p.aim, ta) * Math.min(1, dt * 20);
    if (p.fireCd <= 0 && Math.abs(angDiff(p.aim, ta)) < .5 && (!wm.melee || inReach)) { fireVolley(p, p.aim, true); p.shots++; p.fireCd = Math.max(p.fireCd + (p.moving && !p.up.gunsl ? 2 : 1) / st.rate, -.05); if (p.up.belt && p.shots % (p.up.belt > 1 ? 7 : 10) === 0) for (let i = -2; i <= 2; i++) shot(p, p.aim + i * .13, 0, .8, true); if (p.up.dual) p.dualT = .09; }
  }
  if (p.dualT > 0) { p.dualT -= dt; if (p.dualT <= 0 && tgt && (!p.moving || inReach)) { fireVolley(p, p.aim + .05, true); if (p.up.storm && !p.stormed) { p.stormed = 1; p.dualT = .09; } else p.stormed = 0; } }
  sideWeapons(p, dt, st); extraTick(p, dt, st); up35Tick(p, dt, st);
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
  if (p.up.spinr && S.phase === 'fight') { // Build 26 melee: Steel cyclone, a wider ring of heavier blades
    const n = p.up.spinr * 2;
    for (let i = 0; i < n; i++) { const a = -p.orbA * .8 + i * TAU / n, ox = p.x + Math.cos(a) * 72, oy = p.y + Math.sin(a) * 72; for (const e of S.en) { if (e.spawnT > 0) continue; if (dist2(ox, oy, e.x, e.y) < (e.r + 11) ** 2 && S.time > ((p.spHit || (p.spHit = {}))[e.id] || 0)) { p.spHit[e.id] = S.time + .4; hitEnemy(e, 14 * st.dmg * st.melee, { x: ox, y: oy, melee: 1 }); } } }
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
  p.lungeLv = (u.lunge | 0) + (wpOf(p).melee ? 1 : 0); // Build 26: every melee soldier can lunge; Bayonet charge makes it stronger
  if (p.lungeLv) {
    p.lungeCd -= dt;
    if (p.lungeCd <= 0) {
      const e = nearestEnemy(p.x, p.y, wpOf(p).melee ? 175 : 150, true);
      if (e && !EN[e.t].fly) { p.lungeCd = p.lungeLv > 2 ? 2.2 : p.lungeLv > 1 ? 2.8 : 3.6; p.dashA = Math.atan2(e.y - p.y, e.x - p.x); p.dashT = Math.min(.28, Math.max(.08, (Math.sqrt(dist2(p.x, p.y, e.x, e.y)) - e.r - 8) / 520)); p.iframe = Math.max(p.iframe, .35); }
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
  up35Want(p, want);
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
    } else if (q.t === 'medb') {
      if (!p.dn && dist2(q.x, q.y, p.x, p.y) < 90 * 90 && p.hp < p.mhp) p.hp = Math.min(p.mhp, p.hp + (p.up.medevac ? 5 : 2) * dt);
    } else {
      const e = fight ? nearestEnemy(q.x, q.y, 380, true) : null;
      if (e) { q.a = Math.atan2(e.y - q.y, e.x - q.x); if (q.cd <= 0) { q.cd = q.t === 'mgb' ? .15 : .42; q.shots = (q.shots || 0) + 1; addPB({ x: q.x + Math.cos(q.a) * 12, y: q.y + Math.sin(q.a) * 12, vx: Math.cos(q.a) * 450, vy: Math.sin(q.a) * 450, life: 1.1, dmg: (q.t === 'mgb' ? 4.5 : 8) * st.dmg * st.pet, r: 3, kind: 'b', pierce: 0, bounce: 0, real: true, owner: p }); sfx('w_carbine'); } }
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
  if (prisonOn()) { if (S.harness) S.prWhy = (S.prWhy || '') + (soft ? 's' : 'h'); prisonCaught(p); return; } // Build 31: in the prison break any hit means you're caught
  const st = pst(p);
  if (st.dodge && R() < st.dodge) { p.iframe = .35; addNum(p.x, p.y - 18, 'Dodge', '#9fe3ff'); return; }
  if (p.tankT > 0) { vehicleHit(p, d * (ap ? 2.5 : 1)); return; }
  if (p.ride) d *= .7; // the truck's side rails take some of it
  if (p.up.shield && p.shieldCd <= 0) { p.shieldCd = 8; p.iframe = .5; ring(p.x, p.y, '#7fd4ff', 26); sfx('shield'); return; }
  if (p.up.riot && sx != null && Math.abs(angDiff(p.aim, Math.atan2(sy - p.y, sx - p.x))) < 1.1 && R() < (p.up.fortress && !p.moving ? .6 : .3)) { p.iframe = .2; spark(p.x + Math.cos(p.aim) * 14, p.y + Math.sin(p.aim) * 14, '#cfd6dc'); sfx('clank'); return; }
  const still = !p.moving, cw = wpOf(p);
  // Build 26: melee soldiers carry a riot shield; hits from the front do half damage
  if (cw.melee && sx != null && Math.abs(angDiff(p.aim, Math.atan2(sy - p.y, sx - p.x))) < 1.15) { d *= .66 - .08 * (p.up.bulwark || 0); spark(p.x + Math.cos(p.aim) * 14, p.y + Math.sin(p.aim) * 14, '#cfd6dc'); if (S.time - (p.clT || 0) > .12) { p.clT = S.time; sfx('clank'); } }
  if (STY[p.wp] === 'close') d *= .85;
  d *= (p.up.glass ? 1.15 : 1) * (1 - .15 * (p.up.plate || 0)) * (1 - st.armor) * (still && p.up.digin ? (p.up.fortress ? .4 : .65) : 1) * (still && p.cls === 'guard' ? .85 : 1) * (still ? 1 - Math.min(.3, st.guard) : 1);
  p.hp -= d; statAdd('taken', d); if (S.sst) S.sst.tk += d; if (S.rst) S.rst.tk += d; p.iframe = soft ? .15 : .6; S.shake = Math.max(S.shake, soft ? 2 : 6); sfx('hurt');
  addNum(p.x, p.y - 18, '-' + Math.round(d), '#ff5a4a');
  if (sx != null) { const a = Math.atan2(p.y - sy, p.x - sx); p.x += Math.cos(a) * 6; p.y += Math.sin(a) * 6; }
  if (p.up.reflex) p.reflexT = S.time + 1.2;
  up35Hurt(p);
  if (p.hp <= 0 && p.up.second && !p.secUsed) { p.secUsed = 1; p.hp = Math.round(p.mhp * .3); p.iframe = 1.5; ring(p.x, p.y, '#ffe14d', 30); addNum(p.x, p.y - 26, 'Second wind!', '#ffe14d', true); sfx('shield'); }
  if (p.hp <= 0) { p.hp = 0; p.dn = true; burst(p.x, p.y, '#888', 20); perfDowned(); onMeDown(); }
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
  if (real && p.up.chaos && Math.random() < .3 * p.up.chaos) { const k = Math.random() * 4 | 0; if (k === 0) base.fire = true; else if (k === 1) base.freeze = true; else if (k === 2) base.boom = true; else base.bounce = (base.bounce || 0) + 2; } // Build 35: Mad science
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
    if (u.quake && real) { p.swN = (p.swN | 0) + 1; if (p.swN % (6 - u.quake) === 0) { // Ground slam
      ring(p.x, p.y, '#e0c080', 70); S.shake = Math.max(S.shake, 5); sfx('boom');
      for (const e of S.en) if (!e.spawnT && !EN[e.t].fly && dist2(p.x, p.y, e.x, e.y) < (70 + e.r) ** 2) { hitEnemy(e, 22 * st.dmg * st.melee * u.quake, { melee: 1, x: p.x, y: p.y }); if (!EN[e.t].boss && S.net !== 'guest') { const k = Math.atan2(e.y - p.y, e.x - p.x); e.x += Math.cos(k) * 30; e.y += Math.sin(k) * 30; collideCircle(S.rm, e, e.r, false, false); } }
    } }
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
  if (b.real && S.me && (!b.owner || b.owner === S.me) && b.kind !== 'slash' && b.kind !== 'flame' && b.kind !== 'rocket') { const u = S.me.up; b.wb = (u.wallb || 0) + (b.kind === 'pel' ? (u.ricpel || 0) : 0); if (u.thru) b.thru = 1; if (u.homing) b.home = 1; if (u.bigshot) b.r = (b.r || 3) * 1.6; }
  if (S.run && S.run.hold) b.thru = 1; // Hold the Line: your side shoots over the sandbags
  b.hit = b.pierce || b.bounce || b.wb ? new Set() : null; b.age = 0; (b.real === false ? S.cos : S.pb).push(b); }
// other players' shots: just for show, no damage
function updateCosmetic(dt) {
  const out = [];
  for (const b of S.cos) {
    b.age += dt; b.life -= dt;
    if (b.kind === 'flame') { b.vx *= 1 - dt * 2.2; b.vy *= 1 - dt * 2.2; b.r += dt * 18; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    let dead = b.life <= 0 || (!b.thru && solidAt(S.rm, b.x, b.y));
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
    if (b.home) homeBullet(b, dt);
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
          if (b.owner && b.owner.hbAlly && e.hp <= 0 && !e._hbk) { e._hbk = 1; b.owner.kills = (b.owner.kills | 0) + 1; }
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
function armorOf(e) { const t = e.t; if (t === 'truck' || t === 'panzer' || t === 'acar' || t === 'htrack' || t === 'kubel' || t === 'tankette') return 'armor'; if (t === 'flak' || t === 'arty' || t === 'nebel') return 'fort'; if (t === 'drone' || t === 'gunship') return 'air'; if (t === 'turret') return 'fort'; if (t === 'dozer' || t === 'walker') return 'heavy'; if (t === 'general' || t === 'fuhrer') return e.st >= 5 ? 'inf' : 'heavy'; return 'inf'; }
function hitEnemy(e, d, src) {
  const dt0 = dmgType(src), ac = armorOf(e), raw = d;
  if (dt0 === 'boom') e.boomT = S.time;
  d *= DMG_VS[dt0][ac] * bossArmor(e) * Math.pow(.85, ebN('vests'));
  if (S.me && S.me.cls === 'engineer' && (ac === 'armor' || ac === 'fort') && !(src && src.pet)) d *= 1.25;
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
  if (mine && S.me && S.me.cls === 'cook' && !S.me.dn) S.me.hp = Math.min(S.me.mhp, S.me.hp + 2);
  if (mine) { ascRoll(e); up35Kill(e); }
  if (mine) { streakKill(); maybeDrop(e.x, e.y); creditKill(e); if (S.me) S.me.momN = (S.me.momN || 0) + 1; statKill(e); if (S.sst) S.sst.k++; if (S.rst) S.rst.k++; if (S.me && !S.me.dn && wpOf(S.me).melee) { S.me.hp = Math.min(S.me.mhp, S.me.hp + S.me.mhp * (.012 + .012 * (S.me.up.vamp || 0))); } }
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
  // Build 35: never pop in inside cover; move the spot to the nearest open ground
  if (!EN[type].fly && S.rm && S.rm.obs) { const hit = (px, py) => S.rm.obs.some(o => { const cx = clamp(px, o.x, o.x + o.w), cy = clamp(py, o.y, o.y + o.h); return (px - cx) ** 2 + (py - cy) ** 2 < (EN[type].r * .7) ** 2; });
    if (hit(x, y)) { let done = false; for (let rr = 12; rr <= 132 && !done; rr += 12) for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, nx = clamp(x + Math.cos(a) * rr, WALL + 16, W - WALL - 16), ny = clamp(y + Math.sin(a) * rr, DOOR_Y + 16, H - WALL - 16); if (!hit(nx, ny)) { x = nx; y = ny; done = true; break; } } } }
  const d = EN[type], mk = d.boss ? (type === 'general' || type === 'fuhrer' ? .95 + S.run.chap * .025 : .92 + stg() * .035) + (S.run.chap - 1) * .04 : 1;
  const e = { shp: type === 'shield' ? 45 * hpScale() : 0, id: S.nextId++, t: type, x, y, r: d.r, hp: d.hp * hpScale() * mk, mhp: d.hp * hpScale() * mk, cd: rnd(.8, 2), ang: Math.PI / 2, st: 0, stT: 0, spawnT: now ? 0 : .8, flash: 0, slowT: 0, burnT: 0, mk, ph: 0, phT: 0 };
  if (type === 'gunship') { e.orbit = 0; }
  if (type === 'general') e.veh = CHAPS[S.run.chap - 1].veh;
  // some foot soldiers try to come at you from the side
  if (type === 'grunt' || type === 'rusher' || type === 'shield' || type === 'pyro' || type === 'sapper') e.fl = R() < .45 ? (R() < .5 ? -1 : 1) : 0;
  // elites: bigger, tougher, quicker to fire, worth 3x coins and XP
  if (!d.boss && type !== 'turret' && type !== 'drone' && (S.run.chap >= 2 || (S.run.hold && holdWave() >= 6)) && R() < (S.run.hold ? Math.max(S.run.chap >= 2 ? .06 : 0, Math.min(.4, .012 * Math.max(0, holdWave() - 4))) + (S.run.vet ? .03 : 0) : (S.run.vet ? .09 : .06)) * (1 + 2 * ebN('elite'))) { e.elite = 1; e.hp *= 2.2; e.mhp *= 2.2; e.shp *= 1.6; e.r = Math.round(e.r * 1.15); if (!now) sfx('elite'); }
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
// on a massive field, bosses fight inside a normal-size box around the middle
function bossBox() { return window.ARENA && window.ARENA.big ? { cx: CXA, top: Math.round(H / 2 - 350), w: 420, h: 700 } : { cx: CXA, top: 0, w: W, h: H }; }
function planRoom() {
  const g = gRoom(), n = S.run.n || 1;
  S.spawnQ = []; S.wave2 = null;
  S.flowAll = bfs(S.rm, [navCell(SPAWN.x, SPAWN.y)]);
  if (survOn()) return; // war battles: survTick keeps them coming
  if (S.rm.boss) {
    const t = bossFor(S.run.chap, S.run.stage || 1, S.run.short);
    { const bb = bossBox(); S.spawnQ.push({ t: 1.2, type: t, x: bb.cx, y: bb.top + 160 + (bb.h - 620) * .3 }); }
    const adds = Math.min(4, Math.floor((S.run.chap - 1) / 2) + (n > 1 ? 1 : 0) + (t === 'general' || t === 'fuhrer' ? 1 : 0));
    for (let i = 0; i < adds; i++) { const s = S.run.hold ? ringSpot(CXA, hbCY()) : freeSpot(80, H * .42, [SPAWN]); S.spawnQ.push({ t: 2, type: S.run.chap > 3 && i % 2 ? 'gunner' : 'grunt', x: s.x, y: s.y }); }
    return;
  }
  if (S.pr) { prisonPlan(n); return; }
  if (S.run.hold) { holdPlan(n); return; }
  if (S.drv) { drvPlan(n); return; }
  if (S.rm.house) { housePlan(n); return; }
  if (S.esc) { escPlan(n); return; }
  if (sabRound()) sabPlan(n);
  if (S.cap) invPlan();
  // more enemies as you go: the room number inside the chapter matters most
  // rounds are short: a few enemies early in a stage, more toward its boss
  let budget = 1.35 * (2.5 + S.run.room * .6 + stg() * .35 + (S.run.chap - 1) * 1.2) * (1 + .5 * (n - 1)) * vetK('budget') * (vehRound() ? 1.6 : 1) * (1 + .25 * ebN('swarm'));
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1 + Math.floor(S.run.room / 3));
  const pool = ['grunt', 'rusher', 'mule', 'cav', 'nadier', 'bayo', 'raider', 'drone', 'gunner', 'mortar', 'turret', 'heavy', 'officer', 'shield', 'sniper', 'pyro', 'medicE', 'sapper', 'rkt', 'moto', 'smgE', 'dogh', 'engr', 'acar', 'flak', 'htrack', 'mtn', 'radio', 'ghost', 'kubel', 'nebel', 'tankette'].filter(t => EN[t].from <= lvl);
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
  if (S.ebWait) return; // Build 32: waiting on the enemy buff pick
  for (const q of S.spawnQ) q.t -= dt;
  const ready = S.spawnQ.filter(q => q.t <= 0);
  if (ready.length) { S.spawnQ = S.spawnQ.filter(q => q.t > 0); ready.forEach(q => { const e = spawnEnemy(q.type, q.x, q.y); if (!e) return; if (q.hold) e.hold = q.hold; if (q.guard) e.guard = q.guard; if (q.drop) e.spawnT = 1.4; if (q.nofl) e.fl = 0; if (q.mk) { e.hp *= q.mk; e.mhp *= q.mk; } if (q.elite && !e.elite) { e.elite = 1; e.hp *= 2.2; e.mhp *= 2.2; e.r = Math.round(e.r * 1.15); } }); }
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
  const jail = S.pr && !S.pr.done;
  for (const p of playersAlive()) { if (jail && prOut(p)) continue; const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
  if (S.run && S.run.hold) for (const p of holdTargets()) { const d = dist2(p.x, p.y, e.x, e.y) * 1.15; if (d < bd) { bd = d; best = p; } }
  return best || { x: SPAWN.x, y: SPAWN.y };
}
// enemies that back away stay out of the corners
const roomy = e => e.x > WALL + 50 && e.x < W - WALL - 50 && e.y > DOOR_Y + 50 && e.y < H - WALL - 50;
function updateEnemies(dt) {
  const ds = dmgScale(), ebSpd = 1 + .15 * ebN('fast') + .2 * ebN('fury'), ebHeal = ebN('heal'), ebTrig = 1 + .2 * ebN('trig');
  S.fightT = (S.fightT || 0) + dt;
  // after a while the last few stop hanging back and come to you, so a room never stalls
  const late = S.fightT > 35 && !S.wave2 && !S.spawnQ.length && S.en.filter(e => !EN[e.t].boss).length <= 3;
  for (const e of S.en) {
    e.flash = Math.max(0, e.flash - dt);
    if (e.spawnT > 0) { e.spawnT = Math.max(0, e.spawnT - dt); continue; }
    if (e.burnT > 0) { e.burnT -= dt; e.hp -= (e.burnDps || 4) * dt; if (e.hp <= 0 && !e.dead) killEnemy(e, false); }
    const slow = (e.slowT > 0 ? .55 : 1) * ebSpd; e.slowT = Math.max(0, e.slowT - dt);
    if (ebHeal && e.hp < e.mhp && !EN[e.t].boss) e.hp = Math.min(e.mhp, e.hp + e.mhp * .02 * ebHeal * dt);
    const d = EN[e.t], p = nearestPlayer(e), toP = Math.atan2(p.y - e.y, p.x - e.x), dp = Math.sqrt(dist2(p.x, p.y, e.x, e.y));
    const sight = los(S.rm, e.x, e.y, p.x, p.y);
    if (e.guard && S.pr && !S.pr.done && prisonGuard(e, d, dt)) continue;
    // dug-in defenders on the invasion field wait until you come close or shoot them
    if (e.hold) { if (e.hold === 9 ? ((sight && dp < 235) || e.hp < e.mhp || S.fightT > 80) : (dp < 260 || e.hp < e.mhp || (S.cap && S.cap.i >= e.hold - 1 && dp < 420))) e.hold = 0; else { if (sight && dp < 420) e.ang = toP; continue; } }
    // Build 29: in Hold the Line nobody parks out at the edge; every foot soldier walks in to about 200 from you before using their own moves
    if (S.run && S.run.hold && !d.boss && !d.fly && d.spd > 0 && e.t !== 'mule' && !e.st) { if (e.dug) { e.dug = 0; e.hid = 0; } if (dp > 200) { e.ang = steer(e, p.x, p.y, Math.max(d.spd, 42) * slow, dt); e.cd -= dt; continue; } }
    e.cd -= dt * slow * ebTrig * (e.elite ? 1.35 : 1); e.stT -= dt;
    // a straggler wedged behind cover hops over it and comes straight at you
    if (e.pathT > 0 && !(e.ghostT > 0)) { e.pathT -= dt; e.ang = steer(e, p.x, p.y, Math.max(d.spd, 40) * slow, dt); e.cd -= dt; continue; }
    if (e.ghostT > 0) { e.ghostT -= dt; e.x += Math.cos(toP) * Math.max(d.spd, 45) * dt; e.y += Math.sin(toP) * Math.max(d.spd, 45) * dt; }
    if (d.boss) bossStages(e, p, toP, dt);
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
      case 'dozer': bossDozer(e, p, toP, dt, slow); bossSig(e, p, toP, dt); bossSigTick(e, dt); break;
      case 'truck': case 'panzer': case 'medicE': case 'sapper': case 'rkt': case 'moto': case 'smgE': case 'dogh': case 'engr': case 'para': case 'acar': case 'flak': case 'htrack': invEnemy(e, p, toP, dp, dt, slow); break;
      case 'mtn': case 'radio': case 'ghost': case 'kubel': case 'nebel': case 'tankette': case 'mule': case 'cav': case 'nadier': case 'bayo': case 'raider': newEnemyAI(e, p, toP, dp, dt, slow); break;
      case 'arty': artyAI(e, p, toP, dp, dt); break;
      case 'walker': bossWalker(e, p, toP, dt, slow); bossSig(e, p, toP, dt); bossSigTick(e, dt); break;
      case 'gunship': bossGunship(e, p, toP, dt, slow); bossSig(e, p, toP, dt); bossSigTick(e, dt); break;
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
    if (EN[e.t].boss || EN[e.t].fly || e.t === 'turret' || !(EN[e.t].spd > 0) || e.hold) continue;
    // Build 35: a stuck soldier first walks around the cover; only one still stuck after that hops over it
    if (e.mvT == null || Math.hypot(e.x - e.mvX, e.y - e.mvY) > 10) { e.mvX = e.x; e.mvY = e.y; e.mvT = S.fightT; e.stuckN = 0; }
    else if (S.fightT - e.mvT > 6) { if (!e.stuckN) { e.stuckN = 1; e.pathT = 3; } else { e.stuckN = 0; e.ghostT = 1.4; } e.mvT = S.fightT; }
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
  const bb = bossBox(), tx = bb.cx + Math.sin(S.time * .5) * (bb.w / 2 - 70), ty = bb.top + 150 + (bb.h - 620) * .3 + Math.sin(S.time * .31) * 40;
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
  const bb = bossBox(), tx = bb.cx + Math.cos(e.orbit) * (bb.w / 2 - 95), ty = bb.top + bb.h * .4 + Math.sin(e.orbit) * bb.h * .2;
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
    const bb = bossBox(), tx = bb.cx + Math.sin(S.time * .45) * (bb.w / 2 - 80), ty = bb.top + 160 + (bb.h - 620) * .3 + Math.sin(S.time * .3) * 40;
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
// ===== drawing =====
const cv = document.getElementById('cv'), cx = cv.getContext('2d');
const V = { dpr: 1, cw: 0, ch: 0, s: 1, ox: 0, oy: 0, bg: null, bgKey: '' };
function resize() {
  V.dpr = Math.min(2, window.devicePixelRatio || 1);
  V.cw = cv.clientWidth; V.ch = cv.clientHeight;
  cv.width = Math.round(V.cw * V.dpr); cv.height = Math.round(V.ch * V.dpr);
  const top = 58 + safeTop(), bot = 8 + safeBot();
  V.s = Math.min(V.cw / W, (V.ch - top - bot) / H);
  V.ox = (V.cw - W * V.s) / 2; V.oy = top + Math.max(0, (V.ch - top - bot - H * V.s) / 2);
  V.bgKey = '';
}
function safeTop() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0; }
function safeBot() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0; }
const OUT = '#1b1f14';

function chapPal() { return CHAPS[(S.run ? S.run.chap : 1) - 1]; }
function buildBg() {
  const key = S.rm.seed + ':' + S.rm.g + ':' + V.s + ':' + V.dpr;
  if (V.bgKey === key) return; V.bgKey = key;
  const c = V.bg || (V.bg = document.createElement('canvas'));
  c.width = Math.ceil(W * V.s * V.dpr); c.height = Math.ceil(H * V.s * V.dpr);
  const g = c.getContext('2d'), P = chapPal(), r = rng(S.rm.seed + S.rm.g * 13);
  g.setTransform(V.s * V.dpr, 0, 0, V.s * V.dpr, 0, 0);
  g.fillStyle = P.g1; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { g.fillStyle = r() < .5 ? P.g2 : P.g3; g.beginPath(); g.ellipse(r() * W, r() * H, 6 + r() * 26, 4 + r() * 14, r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = r() < .5 ? P.g3 : '#ffffff22'; g.fillRect(r() * W, r() * H, 2, 2); }
  if (P.kind === 'field') for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H; g.strokeStyle = '#3f5a26'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 12, y - 6 - r() * 6); g.stroke(); } }
  if (P.kind === 'snow') for (let i = 0; i < 18; i++) { g.strokeStyle = '#b9c7d2'; g.lineWidth = 1.5; g.beginPath(); const x = r() * W, y = r() * H; g.moveTo(x, y); g.lineTo(x + 20 + r() * 20, y + (r() - .5) * 10); g.stroke(); }
  // tyre tracks
  g.strokeStyle = '#00000014'; g.lineWidth = 5;
  for (let i = 0; i < 2; i++) { const x = 40 + r() * 280; g.beginPath(); g.moveTo(x, H); g.bezierCurveTo(x + 60, 400, x - 60, 250, x + (r() - .5) * 100, 0); g.stroke(); g.beginPath(); g.moveTo(x + 14, H); g.bezierCurveTo(x + 74, 400, x - 46, 250, x + 14 + (r() - .5) * 100, 0); g.stroke(); }
  // water first so cover sits on top
  for (const o of S.rm.obs) if (o.k === 3) drawWater(g, o, P);
  for (const o of S.rm.obs) if (o.k !== 3) { g.fillStyle = '#0003'; g.fillRect(o.x + 4, o.y + 6, o.w, o.h); }
  for (const o of S.rm.obs) if (o.k === 1) drawCover(g, o, P, r); else if (o.k === 2) drawCrate(g, o, P);
  // perimeter walls
  g.fillStyle = P.wall; g.fillRect(0, 0, WALL, H); g.fillRect(W - WALL, 0, WALL, H); g.fillRect(0, H - WALL, W, WALL);
  g.fillRect(0, 0, DOOR_X0, DOOR_Y); g.fillRect(DOOR_X1, 0, W - DOOR_X1, DOOR_Y);
  g.fillStyle = P.wall2;
  for (let y = 0; y < H; y += 20) { g.fillRect(0, y, WALL, 2); g.fillRect(W - WALL, y, WALL, 2); }
  for (let x = 0; x < W; x += 24) { g.fillRect(x, H - WALL, 2, WALL); if (x < DOOR_X0 || x > DOOR_X1) g.fillRect(x, 0, 2, DOOR_Y); }
  g.fillStyle = '#0000002a'; g.fillRect(WALL, DOOR_Y, W - WALL * 2, 6);
}
// smooth painted ground: soft patches and small details, no tiles
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function paintGround(g, rm, chap) {
  const P = CHAPS[chap - 1], r = rng(rm.seed + rm.g * 13), kind = P.kind;
  g.fillStyle = P.t2; g.fillRect(0, 0, W, H);
  const blot = (x, y, rad, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, hexA(col, a)); gr.addColorStop(1, hexA(col, 0)); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  for (let i = 0; i < 26; i++) blot(r() * W, r() * H, 60 + r() * 110, P.t1, .7);
  for (let i = 0; i < 22; i++) blot(r() * W, r() * H, 40 + r() * 90, P.grout, .32);
  for (let i = 0; i < 14; i++) blot(r() * W, r() * H, 20 + r() * 40, P.g3, .22);
  for (let i = 0; i < 700; i++) { g.fillStyle = r() < .5 ? hexA(P.grout, .35) : 'rgba(255,255,255,.18)'; const s = 1 + r() * 1.6; g.beginPath(); g.arc(r() * W, r() * H, s, 0, TAU); g.fill(); }
  g.lineCap = 'round';
  if (kind === 'beach') for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, L = 20 + r() * 40; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y - 4, x + L, y); g.stroke(); }
  if (kind === 'field' || kind === 'river') for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H; g.strokeStyle = r() < .5 ? hexA(P.grout, .55) : 'rgba(255,255,255,.25)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 4, y - 4 - r() * 4); g.stroke(); if (r() < .06) { g.fillStyle = r() < .5 ? '#fff6a8' : '#ffffff'; g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); } }
  if (kind === 'snow') for (let i = 0; i < 18; i++) blot(r() * W, r() * H, 30 + r() * 50, '#9fc0dc', .25);
  if (kind === 'town' || kind === 'city' || kind === 'bunker') for (let i = 0; i < 60; i++) { g.fillStyle = hexA(P.grout, .5); g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 3, 1.5 + r() * 2, r() * 3, 0, TAU); g.fill(); }
  // breakout run: a dirt road up the middle with wheel ruts
  if (rm.drive) {
    g.fillStyle = hexA(P.grout, .5); g.fillRect(CXA - 78, 0, 156, H);
    blot(CXA, H * .5, 90, P.grout, .2);
    g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 7;
    for (const o of [-26, 26]) { g.beginPath(); g.moveTo(CXA + o, H); for (let y = H; y > 0; y -= 80) g.lineTo(CXA + o + Math.sin(y * .01) * 6, y); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(CXA + s * 78, 0); g.lineTo(CXA + s * 78, H); g.stroke(); }
  }
  // soft tyre tracks
  g.strokeStyle = 'rgba(0,0,0,.06)'; g.lineWidth = 6;
  for (let i = 0; i < 2; i++) { const x = W * .1 + r() * W * .8, dx = (r() - .5) * 100; for (const o of [0, 15]) { g.beginPath(); g.moveTo(x + o, H); g.bezierCurveTo(x + 60 + o, H * .65, x - 60 + o, H * .4, x + o + dx, 0); g.stroke(); } }
  // soft shade around cover
  for (const o of rm.obs) blot(o.x + o.w / 2, o.y + o.h / 2 + 3, o.w * .95, '#000000', o.k === 3 ? .12 : .16);
  blot(CXA, 30, 70, '#000000', .06);
}
function drawWater(g, o, P) {
  g.fillStyle = P.water; g.fillRect(o.x, o.y, o.w, o.h);
  g.fillStyle = '#ffffff22'; g.fillRect(o.x + 6, o.y + 8, 12, 2); g.fillRect(o.x + 14, o.y + 19, 9, 2);
  g.strokeStyle = '#00000040'; g.lineWidth = 2; g.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
}
function drawCover(g, o, P, r) {
  // sandbag / log / ice block look per chapter
  const ch = S.run.chap;
  if (ch === 2) { g.fillStyle = P.cover; g.fillRect(o.x + 1, o.y + 3, o.w - 2, o.h - 6); g.fillStyle = P.cover2; for (let i = 0; i < 3; i++) g.fillRect(o.x + 1, o.y + 7 + i * 8, o.w - 2, 2); g.strokeStyle = OUT; g.lineWidth = 2; g.strokeRect(o.x + 1, o.y + 3, o.w - 2, o.h - 6); return; }
  if (ch === 3) { g.fillStyle = P.cover; g.fillRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2); g.fillStyle = '#ffffff70'; g.fillRect(o.x + 3, o.y + 3, o.w - 8, 5); g.strokeStyle = '#3d4d5a'; g.lineWidth = 2; g.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2); return; }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 2; i++) {
    const bx = o.x + 1 + i * 14 + (row % 2) * 4 - 2, by = o.y + 2 + row * 9;
    g.fillStyle = row % 2 ? P.cover : '#c3aa6f'; g.strokeStyle = OUT; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(clamp(bx, o.x, o.x + o.w - 15), by, 15, 9, 4); g.fill(); g.stroke();
  }
  void r;
}
function drawCrate(g, o, P) {
  g.fillStyle = P.crate; g.fillRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4);
  g.strokeStyle = '#00000055'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(o.x + 4, o.y + 4); g.lineTo(o.x + o.w - 4, o.y + o.h - 4); g.moveTo(o.x + o.w - 4, o.y + 4); g.lineTo(o.x + 4, o.y + o.h - 4); g.stroke();
  g.strokeStyle = OUT; g.lineWidth = 2; g.strokeRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4);
  g.fillStyle = '#ffffff22'; g.fillRect(o.x + 4, o.y + 4, o.w - 8, 3);
}

// ---------- soldiers ----------
function drawSoldier(g, x, y, ang, cls, o) {
  o = o || {};
  const c = CLASSES[cls];
  g.save(); g.translate(x, y);
  if (o.down) { g.fillStyle = '#0004'; g.beginPath(); g.ellipse(0, 4, 13, 7, 0, 0, TAU); g.fill(); g.fillStyle = c.dk; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, 4); g.moveTo(4, -4); g.lineTo(-4, 4); g.stroke(); g.restore(); return; }
  g.fillStyle = '#0000003a'; g.beginPath(); g.ellipse(2, 6, 14, 9, 0, 0, TAU); g.fill();
  if (o.flash) g.globalAlpha = .45;
  g.rotate(ang);
  const bob = Math.sin(o.walk || 0) * 1.6;
  // feet
  g.fillStyle = '#2a2a22'; g.beginPath(); g.ellipse(-2 + bob, -7, 4, 3, 0, 0, TAU); g.ellipse(-2 - bob, 7, 4, 3, 0, 0, TAU); g.fill();
  // backpack / tank
  if (cls === 'flame') { g.fillStyle = '#e0a12a'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(-17, -8, 8, 7, 3); g.roundRect(-17, 1, 8, 7, 3); g.fill(); g.stroke(); }
  else if (cls === 'rocket') { g.fillStyle = '#6b6f4a'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(-18, -5, 9, 10, 3); g.fill(); g.stroke(); g.fillStyle = '#d64a2a'; g.beginPath(); g.arc(-18, 0, 3, 0, TAU); g.fill(); }
  else { g.fillStyle = c.dk; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(-16, -6, 7, 12, 3); g.fill(); g.stroke(); }
  // gun
  const gun = { rifle: [6, 22, 4], breach: [6, 20, 6], rocket: [2, 26, 8], flame: [6, 20, 6], sniper: [6, 30, 3], medic: [6, 17, 4], ranger: [6, 14, 3], handler: [6, 20, 4], guard: [6, 18, 7] }[cls] || [6, 20, 4];
  g.fillStyle = '#2b2d2a'; g.strokeStyle = OUT; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(gun[0], -gun[2] / 2 + 3, gun[1] - gun[0], gun[2], 2); g.fill(); g.stroke();
  if (cls === 'rocket') { g.fillStyle = '#5f6b3a'; g.beginPath(); g.roundRect(-4, -1, 30, 8, 3); g.fill(); g.stroke(); }
  if (cls === 'flame') { g.fillStyle = '#ff9a2a'; g.beginPath(); g.arc(20, 3, 2.5, 0, TAU); g.fill(); }
  // body + arms
  g.fillStyle = c.col; g.strokeStyle = OUT; g.lineWidth = 2.2;
  g.beginPath(); g.ellipse(0, 0, 10, 12, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.arc(8, 6, 3.5, 0, TAU); g.fill(); g.stroke();
  // helmet
  g.fillStyle = cls === 'medic' ? '#f4f2ea' : c.dk; g.beginPath(); g.arc(1, 0, 7.5, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(-1, -2.5, 3.5, 0, TAU); g.fill();
  if (cls === 'medic') { g.save(); g.translate(1, 0); g.rotate(-ang); g.fillStyle = '#d33'; g.fillRect(-1.5, -4.5, 3, 9); g.fillRect(-4.5, -1.5, 9, 3); g.restore(); }
  if (cls === 'sniper') { g.strokeStyle = '#9fb3c7'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-5, -5); g.lineTo(6, 5); g.stroke(); }
  g.restore();
  if (o.ring) { g.strokeStyle = o.ring; g.lineWidth = 2; g.globalAlpha = .9; g.beginPath(); g.ellipse(x, y + 6, 15, 9, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  if (o.name) { g.font = '700 11px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(o.name, x, y - 20); g.fillStyle = '#fff'; g.fillText(o.name, x, y - 20); }
}

// ---------- enemies ----------
function drawEnemy(g, e) {
  const t = ({ nadier: 'mortar', bayo: 'grunt', mule: 'medicE', cav: 'mtn', raider: 'smgE' })[e.t] || (e.t === 'officer' ? 'grunt' : e.t === 'fuhrer' ? (e.st >= 5 ? 'heavy' : 'walker') : e.t), fl = e.flash > 0, sh = e.spawnT > 0;
  if (sh) { // spawn marker
    const k = 1 - e.spawnT / .8; g.strokeStyle = '#ff3b2f'; g.lineWidth = 3; g.globalAlpha = .5 + .5 * Math.sin(S.time * 20);
    g.beginPath(); g.moveTo(e.x - 8, e.y - 8); g.lineTo(e.x + 8, e.y + 8); g.moveTo(e.x + 8, e.y - 8); g.lineTo(e.x - 8, e.y + 8); g.stroke();
    g.beginPath(); g.arc(e.x, e.y, e.r * (1.6 - k * .6), 0, TAU); g.stroke(); g.globalAlpha = 1; return;
  }
  const d = EN[t];
  if (!d.fly) { g.fillStyle = '#0000003a'; g.beginPath(); g.ellipse(e.x + 2, e.y + e.r * .5, e.r * 1.15, e.r * .7, 0, 0, TAU); g.fill(); }
  else { g.fillStyle = '#00000026'; g.beginPath(); g.ellipse(e.x + 6, e.y + e.r + 10, e.r, e.r * .5, 0, 0, TAU); g.fill(); }
  g.save(); g.translate(e.x, e.y);
  const metal = fl ? '#ffffff' : '#70757c', dark = fl ? '#ffffff' : '#3e4247', red = '#ff3b2f';
  g.strokeStyle = OUT; g.lineWidth = 2;
  if (t === 'grunt') {
    g.rotate(e.ang);
    g.fillStyle = dark; g.fillRect(4, 2, 12, 4); g.strokeRect(4, 2, 12, 4);
    g.fillStyle = metal; g.beginPath(); g.roundRect(-10, -10, 20, 20, 6); g.fill(); g.stroke();
    g.fillStyle = red; g.fillRect(3, -6, 4, 12);
    g.fillStyle = '#ffffff30'; g.fillRect(-7, -7, 8, 3);
  } else if (t === 'rusher') {
    g.rotate(e.ang);
    if (e.st === 1) g.translate(Math.sin(S.time * 60) * 1.5, 0);
    g.fillStyle = fl ? '#fff' : '#8a2b24'; g.beginPath(); g.moveTo(13, 0); g.lineTo(-9, -10); g.lineTo(-5, 0); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = e.st === 1 ? '#fff36b' : red; g.beginPath(); g.arc(3, 0, 3, 0, TAU); g.fill();
  } else if (t === 'drone') {
    const sp = S.time * 40;
    g.fillStyle = dark; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); g.stroke(); }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.fillStyle = '#ffffff40'; g.beginPath(); g.ellipse(Math.cos(a) * 9, Math.sin(a) * 9, 5, 1.5, sp + i, 0, TAU); g.fill(); }
    g.fillStyle = metal; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = red; g.beginPath(); g.arc(0, 0, 2.5, 0, TAU); g.fill();
  } else if (t === 'gunner') {
    g.rotate(e.ang);
    g.fillStyle = dark; g.fillRect(6, -8, 12, 4); g.fillRect(6, 4, 12, 4); g.strokeRect(6, -8, 12, 4); g.strokeRect(6, 4, 12, 4);
    g.fillStyle = fl ? '#fff' : '#7b6a3a'; g.beginPath(); g.roundRect(-12, -11, 22, 22, 5); g.fill(); g.stroke();
    g.fillStyle = red; g.fillRect(4, -3, 5, 6);
  } else if (t === 'mortar') {
    g.fillStyle = dark; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); g.lineWidth = 3; g.stroke(); }
    g.lineWidth = 2; g.fillStyle = metal; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(0, 0, 5.5 + (e.st === 1 ? 1.5 : 0), 0, TAU); g.fill();
    g.fillStyle = red; g.beginPath(); g.arc(7, -6, 2, 0, TAU); g.fill();
  } else if (t === 'turret') {
    g.fillStyle = dark; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill(); g.stroke();
    g.rotate(e.ang);
    g.fillStyle = metal; for (let i = 0; i < (gRoomSafe() > 10 ? 4 : 2); i++) { g.save(); g.rotate(i * TAU / (gRoomSafe() > 10 ? 4 : 2)); g.fillRect(6, -2.5, 12, 5); g.strokeRect(6, -2.5, 12, 5); g.restore(); }
    g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = red; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill();
  } else if (t === 'heavy') {
    g.rotate(e.ang);
    g.fillStyle = dark; g.beginPath(); g.roundRect(-6, -19, 14, 8, 3); g.roundRect(-6, 11, 14, 8, 3); g.fill(); g.stroke();
    g.fillStyle = fl ? '#fff' : '#555b44'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); } g.closePath(); g.fill(); g.stroke();
    g.fillStyle = red; g.fillRect(6, -5, 4, 10);
  } else if (t === 'dozer') {
    g.rotate(e.ang);
    if (e.st === 1) g.translate(Math.sin(S.time * 50) * 2, 0);
    g.fillStyle = '#2a2b26'; g.beginPath(); g.roundRect(-30, -30, 56, 13, 4); g.roundRect(-30, 17, 56, 13, 4); g.fill(); g.stroke();
    g.fillStyle = '#ffffff22'; for (let i = 0; i < 7; i++) { const tx = -28 + ((i * 8 + S.time * (e.st === 2 ? 120 : 30)) % 54); g.fillRect(tx, -29, 3, 11); g.fillRect(tx, 18, 3, 11); }
    g.fillStyle = fl ? '#fff' : '#c79b2a'; g.beginPath(); g.roundRect(-26, -19, 48, 38, 6); g.fill(); g.stroke();
    g.fillStyle = fl ? '#fff' : '#8f8f8f'; g.beginPath(); g.moveTo(26, -30); g.lineTo(36, -26); g.lineTo(36, 26); g.lineTo(26, 30); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3e4247'; g.beginPath(); g.arc(-4, 0, 12, 0, TAU); g.fill(); g.stroke(); g.fillRect(4, -3, 18, 6); g.strokeRect(4, -3, 18, 6);
    g.fillStyle = red; g.beginPath(); g.arc(-4, 0, 4, 0, TAU); g.fill();
    g.fillStyle = '#1b1f14'; for (let i = 0; i < 4; i++) g.fillRect(-22 + i * 10, -17, 5, 3);
  } else if (t === 'walker') {
    const st = Math.sin(S.time * 6);
    g.fillStyle = '#2f3236'; g.beginPath(); g.roundRect(-24 + st * 4, -30, 14, 18, 4); g.roundRect(-24 - st * 4, 12, 14, 18, 4); g.fill(); g.stroke();
    g.rotate(e.ang);
    g.fillStyle = metal; g.beginPath(); g.roundRect(-2, -30, 30, 12, 4); g.roundRect(-2, 18, 30, 12, 4); g.fill(); g.stroke();
    g.fillStyle = '#222'; for (let i = 0; i < 3; i++) { g.fillRect(26, -28 + i * 3.5, 9, 2); g.fillRect(26, 20 + i * 3.5, 9, 2); }
    g.fillStyle = fl ? '#fff' : '#6b2f2a'; g.beginPath(); g.roundRect(-20, -20, 40, 40, 10); g.fill(); g.stroke();
    g.fillStyle = '#2a2b2e'; g.beginPath(); g.roundRect(-8, -12, 22, 24, 6); g.fill(); g.stroke();
    g.fillStyle = red; g.fillRect(8, -8, 4, 16);
  } else if (t === 'gunship') {
    g.rotate(e.ang);
    g.fillStyle = fl ? '#fff' : '#4d5a3c'; g.beginPath(); g.moveTo(-50, -3); g.lineTo(-14, -6); g.lineTo(-14, 6); g.lineTo(-50, 3); g.closePath(); g.fill(); g.stroke();
    g.fillRect(-56, -10, 8, 20); g.strokeRect(-56, -10, 8, 20);
    g.beginPath(); g.ellipse(2, 0, 26, 15, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#9fd0e6'; g.beginPath(); g.ellipse(17, 0, 8, 9, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = dark; g.fillRect(-4, -22, 14, 6); g.fillRect(-4, 16, 14, 6); g.strokeRect(-4, -22, 14, 6); g.strokeRect(-4, 16, 14, 6);
    g.fillStyle = red; g.beginPath(); g.arc(-8, 0, 3, 0, TAU); g.fill();
    g.rotate(S.time * 25); g.fillStyle = '#00000055'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillRect(0, -3, 44, 6); }
    g.fillStyle = '#222'; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill();
  }
  g.restore();
  if ((e.burnT > 0 || e.burnVis > 0) && R() < .5) S.fx.push({ k: 'fl', x: e.x + rnd(-e.r, e.r) * .6, y: e.y + rnd(-e.r, e.r) * .6, vx: 0, vy: -30, t: 0, T: .3 });
  if (e.slowT > 0 || (S.slows[e.id] > S.time)) { g.strokeStyle = '#8fe0ff'; g.lineWidth = 2; g.beginPath(); g.arc(e.x, e.y, e.r + 3, 0, TAU); g.stroke(); }
  // charge telegraph
  if (t === 'dozer' && e.st === 1) { g.strokeStyle = '#ff3b2f88'; g.lineWidth = 26; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.ang) * 340, e.y + Math.sin(e.ang) * 340); g.stroke(); }
  if (t === 'rusher' && e.st === 1) { g.strokeStyle = '#ff3b2f66'; g.lineWidth = 8; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.ang) * 130, e.y + Math.sin(e.ang) * 130); g.stroke(); }
  if (!d.boss && e.hp < e.mhp) { const w = e.r * 2; g.fillStyle = '#000a'; g.fillRect(e.x - w / 2, e.y - e.r - 7, w, 4); g.fillStyle = '#ff5544'; g.fillRect(e.x - w / 2, e.y - e.r - 7, w * clamp(e.hp / e.mhp, 0, 1), 4); }
}
function drawTank(g, x, y, hull, tur, tread, name, left) {
  g.fillStyle = '#0000003a'; g.beginPath(); g.ellipse(x + 3, y + 8, 24, 16, 0, 0, TAU); g.fill();
  g.save(); g.translate(x, y); g.rotate(hull);
  g.fillStyle = '#2a2b26'; g.strokeStyle = OUT; g.lineWidth = 2;
  g.beginPath(); g.roundRect(-20, -18, 40, 9, 3); g.roundRect(-20, 9, 40, 9, 3); g.fill(); g.stroke();
  g.fillStyle = '#ffffff26'; for (let i = 0; i < 6; i++) { const tx = -19 + ((i * 7 + tread) % 38); g.fillRect(tx, -17, 2, 7); g.fillRect(tx, 10, 2, 7); }
  g.fillStyle = '#6b7d3a'; g.beginPath(); g.roundRect(-17, -11, 34, 22, 4); g.fill(); g.stroke();
  g.restore();
  g.save(); g.translate(x, y); g.rotate(tur);
  g.fillStyle = '#4d5c27'; g.strokeStyle = OUT; g.lineWidth = 2;
  g.fillRect(6, -3, 22, 6); g.strokeRect(6, -3, 22, 6);
  g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ffd65a'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; g.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); g.lineTo(Math.cos(a + .63) * 2.2, Math.sin(a + .63) * 2.2); } g.fill();
  g.restore();
  if (left != null) { g.fillStyle = '#000a'; g.fillRect(x - 18, y - 30, 36, 5); g.fillStyle = '#ffd65a'; g.fillRect(x - 18, y - 30, 36 * clamp(left / 10, 0, 1), 5); }
  if (name) { g.font = '700 11px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(name, x, y - 26); g.fillStyle = '#fff'; g.fillText(name, x, y - 26); }
}
function drawDrop(g, d) {
  const b = Math.sin(S.time * 5) * 2, fade = d.t > 9 ? (Math.sin(S.time * 20) > 0 ? 1 : .3) : 1;
  g.globalAlpha = fade; g.fillStyle = '#0003'; g.beginPath(); g.ellipse(d.x, d.y + 8, 10, 4, 0, 0, TAU); g.fill();
  g.fillStyle = '#6b7d3a'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(d.x - 9, d.y - 9 + b, 18, 16, 3); g.fill(); g.stroke();
  g.fillStyle = '#ffd65a'; g.font = '700 10px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('TANK', d.x, d.y + 3 + b); g.globalAlpha = 1;
}
function gRoomSafe() { return S.run ? gRoom() : 1; }

function drawPB(g, b) {
  if (b.kind === 'flame') { const k = b.age / (b.age + b.life); g.fillStyle = k < .3 ? '#fff3a0' : k < .6 ? '#ffa12a' : '#e2462a'; g.globalAlpha = 1 - k * .8; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); g.globalAlpha = 1; return; }
  const a = Math.atan2(b.vy, b.vx);
  g.save(); g.translate(b.x, b.y); g.rotate(a);
  if (b.kind === 'rocket') { g.fillStyle = '#4f5a33'; g.fillRect(-7, -3, 12, 6); g.fillStyle = '#d64a2a'; g.beginPath(); g.moveTo(5, -3); g.lineTo(10, 0); g.lineTo(5, 3); g.fill(); g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(-8, 0, 2.5 + R() * 1.5, 0, TAU); g.fill(); }
  else if (b.kind === 'snipe') { g.fillStyle = '#fffbe0'; g.fillRect(-14, -1.5, 18, 3); }
  else if (b.kind === 'pel') { g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fill(); }
  else { g.fillStyle = b.real === false ? '#fff6c8bb' : '#fff6c8'; g.fillRect(-6, -1.6, 9, 3.2); }
  g.restore();
}
function drawEB(g, b) {
  const k = EB_KIND[b.k];
  if (b.k === 2) { const a = Math.atan2(b.vy, b.vx); g.save(); g.translate(b.x, b.y); g.rotate(a); g.fillStyle = '#ddd'; g.fillRect(-7, -2.5, 11, 5); g.fillStyle = '#ff4d3a'; g.beginPath(); g.moveTo(4, -2.5); g.lineTo(8, 0); g.lineTo(4, 2.5); g.fill(); g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(-8, 0, 2.5, 0, TAU); g.fill(); g.restore(); return; }
  g.fillStyle = k.c; g.beginPath(); g.arc(b.x, b.y, k.r + 1.5, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, k.r * .5, 0, TAU); g.fill();
}
function drawFx(g, f) {
  const k = f.t / f.T;
  if (f.k === 'sp') { g.fillStyle = f.c; g.globalAlpha = 1 - k; g.fillRect(f.x - 1.5, f.y - 1.5, 3, 3); }
  else if (f.k === 'scrap') { g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.globalAlpha = 1 - k * k; g.fillStyle = f.c; g.fillRect(-3, -2, 6, 4); g.restore(); }
  else if (f.k === 'boom') { g.globalAlpha = 1 - k; g.fillStyle = k < .3 ? '#fff6c0' : '#ff8a2a'; g.beginPath(); g.arc(f.x, f.y, f.r * (.4 + k * .8), 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(f.x, f.y, f.r * (.6 + k), 0, TAU); g.stroke(); }
  else if (f.k === 'smoke') { g.globalAlpha = (1 - k) * .45; g.fillStyle = '#555'; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + k), 0, TAU); g.fill(); }
  else if (f.k === 'ring') { g.globalAlpha = 1 - k; g.strokeStyle = f.c; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + k), 0, TAU); g.stroke(); }
  else if (f.k === 'muz') { g.save(); g.translate(f.x, f.y); g.rotate(f.a); g.fillStyle = f.cls === 'flame' ? '#ffb02a' : '#fff1a0'; g.beginPath(); g.moveTo(0, -4); g.lineTo(f.cls === 'breach' || f.cls === 'rocket' ? 12 : 8, 0); g.lineTo(0, 4); g.fill(); g.restore(); }
  else if (f.k === 'fl') { g.globalAlpha = 1 - k; g.fillStyle = k < .5 ? '#ffb02a' : '#e2462a'; g.beginPath(); g.arc(f.x, f.y, 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
}
function drawExtras(g, p) {
  if (p.dn) return;
  const u = p.up || {};
  if (u.spinr) { const n = u.spinr * 2; for (let i = 0; i < n; i++) { const a = -p.orbA * .8 + i * TAU / n; g.fillStyle = '#c9ccd1'; g.beginPath(); g.arc(p.x + Math.cos(a) * 72, p.y + Math.sin(a) * 72, 7, 0, TAU); g.fill(); } }
  if (u.orb) { const n = u.orb * 2; for (let i = 0; i < n; i++) { const a = p.orbA + i * TAU / n, x = p.x + Math.cos(a) * 44, y = p.y + Math.sin(a) * 44; g.save(); g.translate(x, y); g.rotate(S.time * 14); g.fillStyle = '#c9ccd1'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 4; k++) { const aa = k * Math.PI / 2; g.lineTo(Math.cos(aa) * 8, Math.sin(aa) * 8); g.lineTo(Math.cos(aa + .78) * 3, Math.sin(aa + .78) * 3); } g.closePath(); g.fill(); g.stroke(); g.restore(); } }
  if (u.drone) for (let i = 0; i < u.drone; i++) { const d = dronePos(p, i); g.fillStyle = '#0003'; g.beginPath(); g.ellipse(d.x + 4, d.y + 16, 6, 3, 0, 0, TAU); g.fill(); g.fillStyle = '#7fb0d6'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.arc(d.x, d.y, 5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffffff60'; g.beginPath(); g.ellipse(d.x, d.y, 10, 2, S.time * 30, 0, TAU); g.fill(); }
  if (u.shield && p.shieldCd <= 0) { g.strokeStyle = '#7fd4ffaa'; g.fillStyle = '#7fd4ff22'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 17, 0, TAU); g.fill(); g.stroke(); }
}

const use3D = () => window.R3D && window.R3D.ok && !window.R3D.lost && !S.no3d;
function render() {
  const g = cx;
  g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  if (use3D()) {
    g.clearRect(0, 0, V.cw, V.ch);
    try {
      if (S.scr === 'game' && S.rm) { V.sab = safeBot(); window.R3D.frame(S, V, CHAPS, EN); overlay3D(g); }
      else if (S.scr === 'menu') window.R3D.menu(V);
    } catch (e) { console.error(e); S.no3d = true; }
    return;
  }
  const P = chapPal();
  g.fillStyle = S.rm ? P.wall2 : '#151a10'; g.fillRect(0, 0, V.cw, V.ch);
  if (S.scr !== 'game' || !S.rm) { renderMenuScene(g); return; }
  buildBg();
  const shx = S.shake ? rnd(-S.shake, S.shake) * .5 : 0, shy = S.shake ? rnd(-S.shake, S.shake) * .5 : 0;
  g.drawImage(V.bg, Math.round((V.ox + shx) * V.dpr) / V.dpr, Math.round((V.oy + shy) * V.dpr) / V.dpr, W * V.s, H * V.s);
  g.setTransform(V.dpr * V.s, 0, 0, V.dpr * V.s, (V.ox + shx) * V.dpr, (V.oy + shy) * V.dpr);
  // door
  if (S.doorOpen) { g.fillStyle = '#0d1009'; g.fillRect(DOOR_X0, 0, DOOR_X1 - DOOR_X0, DOOR_Y); const a = .5 + .5 * Math.sin(S.time * 5); g.fillStyle = `rgba(255,214,90,${.25 + a * .35})`; g.beginPath(); g.moveTo(180, 8); g.lineTo(194, 26); g.lineTo(166, 26); g.fill(); g.fillRect(172, 26, 16, 10); }
  else { g.fillStyle = '#3b3f35'; g.fillRect(DOOR_X0, 0, DOOR_X1 - DOOR_X0, DOOR_Y); g.strokeStyle = '#ffcf3a'; g.lineWidth = 5; for (let x = DOOR_X0 - 10; x < DOOR_X1; x += 16) { g.beginPath(); g.moveTo(Math.max(DOOR_X0, x), 30 - Math.max(0, DOOR_X0 - x)); g.lineTo(Math.min(DOOR_X1, x + 14), 16 + Math.max(0, x + 14 - DOOR_X1)); g.stroke(); } g.fillStyle = '#2a2d26'; g.fillRect(DOOR_X0, 36, DOOR_X1 - DOOR_X0, 8); }
  drawPrison(g); holdDraw2D(g); pboxDraw2D(g);
  // hazards
  for (const h of S.hz) {
    const k = clamp((S.time - h.t0) / (h.land - h.t0), 0, 1);
    g.fillStyle = 'rgba(255,60,40,.18)'; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.fill();
    g.strokeStyle = '#ff3b2f'; g.lineWidth = 2; g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,60,40,.35)'; g.beginPath(); g.arc(h.x, h.y, h.r * k, 0, TAU); g.fill();
    const sx = lerp(h.sx, h.x, k), sy = lerp(h.sy, h.y, k) - Math.sin(k * Math.PI) * 90;
    g.fillStyle = '#2b2d2a'; g.beginPath(); g.arc(sx, sy, 4, 0, TAU); g.fill();
  }
  for (const gr of S.gren) { const k = gr.t / gr.T, x = lerp(gr.x0, gr.x1, k), y = lerp(gr.y0, gr.y1, k) - Math.sin(k * Math.PI) * 50; g.fillStyle = '#0003'; g.beginPath(); g.arc(lerp(gr.x0, gr.x1, k), lerp(gr.y0, gr.y1, k), 4, 0, TAU); g.fill(); g.fillStyle = '#4e5a2e'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.fill(); g.stroke(); }
  const fliers = [];
  for (const e of S.en) { if (EN[e.t].fly && !e.spawnT) fliers.push(e); else drawEnemy(g, e); }
  // other players
  for (const d of S.drops || []) drawDrop(g, d);
  for (const m of S.mates.values()) if (m.inGame && m.x != null) { if (m.tankT && !m.dn) drawTank(g, m.x, m.y, m.aim, m.aim, m.walk * 6, m.name); else { drawSoldier(g, m.x, m.y, m.aim, m.cls, { down: m.dn, name: m.name, walk: m.walk, ring: '#9fd0ff' }); drawExtras(g, m); } }
  const me = S.me;
  if (me && me.tankT > 0 && !me.dn) drawTank(g, me.x, me.y, me.hull == null ? me.aim : me.hull, me.aim, me.tread || 0, null, me.tankT);
  else if (me) { drawExtras(g, me); drawSoldier(g, me.x, me.y, me.aim, me.cls, { down: me.dn, walk: me.walk, flash: me.iframe > 0 && Math.sin(S.time * 40) > 0, ring: S.net ? '#ffd65a' : null }); }
  for (const c of S.coins || []) { g.fillStyle = '#ffcc33'; g.strokeStyle = '#a87a10'; g.lineWidth = 1.5; g.beginPath(); g.arc(c.x, c.y, 4, 0, TAU); g.fill(); g.stroke(); }
  for (const b of S.pb) drawPB(g, b);
  for (const b of S.cos) drawPB(g, b);
  for (const e of fliers) drawEnemy(g, e);
  for (const b of S.eb) drawEB(g, b);
  for (const f of S.fx) drawFx(g, f);
  g.textAlign = 'center';
  for (const n of S.nums) { g.font = `700 ${n.big ? 17 : 13}px "Barlow Condensed",sans-serif`; g.globalAlpha = 1 - n.t / .8; g.lineWidth = 3; g.strokeStyle = '#000b'; g.strokeText(n.s, n.x, n.y); g.fillStyle = n.c; g.fillText(n.s, n.x, n.y); }
  g.globalAlpha = 1;
  // joystick
  g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  if (IN.active) {
    g.fillStyle = '#ffffff1c'; g.strokeStyle = '#ffffff55'; g.lineWidth = 2;
    g.beginPath(); g.arc(IN.ox, IN.oy, 52, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#ffffff70'; g.beginPath(); g.arc(IN.ox + IN.jx * 52, IN.oy + IN.jy * 52, 24, 0, TAU); g.fill();
  } else if (S.phase === 'fight' && S.run && S.run.room === 1 && S.run.chap && S.time < 6 && !S.net) {
    g.fillStyle = '#ffffffcc'; g.font = '700 18px "Barlow Condensed",sans-serif'; g.textAlign = 'center';
    g.fillText(hintText(), V.cw / 2, V.ch - 40 - safeBot());
  }
  if (S.fade > 0) { g.fillStyle = `rgba(10,12,8,${S.fade})`; g.fillRect(0, 0, V.cw, V.ch); }
}

// labels, numbers and the joystick drawn over the 3D view
function overlay3D(g) {
  const T = (x, y, h) => window.R3D.toScreen(x, y, h, V);
  if (S.rm && S.rm.house) drawDark(g, T);
  holdOverlay(g, T);
  // the supply truck's health, and charges being planted on the big guns
  if (S.esc && !S.esc.dead) { const E = S.esc, [sx, sy] = T(E.x, E.y, 4.6), w = 64, k = clamp(E.hp / E.mhp, 0, 1); g.fillStyle = '#000b'; g.fillRect(sx - w / 2 - 2, sy - 2, w + 4, 10); g.fillStyle = k > .35 ? '#6fc8ff' : '#ff5a3a'; g.fillRect(sx - w / 2, sy, w * k, 6); g.font = '800 12px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000c'; const lb = E.done ? 'Delivered' : E.mv ? 'Supply truck' : 'Truck stopped: clear the road'; g.strokeText(lb, sx, sy - 5); g.fillStyle = '#fff'; g.fillText(lb, sx, sy - 5); }
  for (const e of S.en) if (e.t === 'arty' && !e.spawnT && (e.chg > 0 || e.bombT > 0)) { const [sx, sy] = T(e.x, e.y, 3), k = e.bombT > 0 ? 1 : e.chg / 2.2; g.lineWidth = 5; g.strokeStyle = '#000a'; g.beginPath(); g.arc(sx, sy, 20, 0, TAU); g.stroke(); g.strokeStyle = e.bombT > 0 ? '#ff5a3a' : '#ffd65a'; g.beginPath(); g.arc(sx, sy, 20, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke(); }
  for (const e of S.en) {
    if (e.spawnT > 0 || EN[e.t].boss || !(e.hp < e.mhp)) continue;
    if (S.rm && S.rm.house && !litE(e)) continue;
    const h = EN[e.t].fly ? 4.6 : e.t === 'heavy' ? 4.6 : 3.8, [sx, sy] = T(e.x, e.y, h), w = 34;
    g.fillStyle = '#000a'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 6); g.fillStyle = '#ff5544'; g.fillRect(sx - w / 2, sy, w * clamp(e.hp / e.mhp, 0, 1), 4);
  }
  g.textAlign = 'center';
  for (const m of S.mates.values()) if (m.inGame && m.x != null) { const [bx, by] = T(m.x, m.y, 5.4); if (!m.dn) { g.fillStyle = '#000b'; g.fillRect(bx - 22, by, 44, 7); g.fillStyle = m.vp != null ? '#ffb02a' : '#5bdc3a'; g.fillRect(bx - 21, by + 1, 42 * (m.vp != null ? m.vp / 100 : clamp(m.hp / (m.mhp || 1), 0, 1)), 5); } const [sx, sy] = T(m.x, m.y, 6.6); g.font = '700 13px "Barlow Condensed",sans-serif'; g.lineWidth = 3; g.strokeStyle = '#000a'; g.strokeText(m.name, sx, sy); g.fillStyle = m.dn ? '#ff8a7a' : '#fff'; g.fillText(m.dn ? m.name + ' (down)' : m.name, sx, sy); }
  if (S.cap && !S.cap.done && S.cap.pts && S.phase === 'fight') { // arrow to the point you need to take when it's off screen
    const [cx, cy] = T(S.cap.x, S.cap.y, 0), top = (V.oy || 60) + 70, bot = V.ch - 40;
    if (cy < top || cy > bot) { const ax = clamp(cx, 40, V.cw - 40), ay = cy < top ? top : bot, up = cy < top; g.save(); g.translate(ax, ay); g.fillStyle = '#ffd65a'; g.strokeStyle = '#000b'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, up ? -14 : 14); g.lineTo(-12, up ? 6 : -6); g.lineTo(12, up ? 6 : -6); g.closePath(); g.stroke(); g.fill(); g.font = '800 13px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; const t = 'Point ' + (S.cap.i + 1); g.strokeText(t, 0, up ? 22 : -14); g.fillStyle = '#fff'; g.fillText(t, 0, up ? 22 : -14); g.restore(); }
  }
  const me = S.me;
  // health bar over your own head, like the genre
  if (me && !me.dn && !(me.tankT > 0)) { const [sx, sy] = T(me.x, me.y, 6.4), w = 52, k = clamp(me.hp / me.mhp, 0, 1); g.fillStyle = '#000b'; g.beginPath(); g.roundRect(sx - w / 2 - 2, sy - 2, w + 4, 11, 4); g.fill(); g.fillStyle = k > .35 ? '#5bdc3a' : '#ff5a3a'; g.beginPath(); g.roundRect(sx - w / 2, sy, w * k, 7, 3); g.fill(); g.font = '800 13px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(Math.ceil(me.hp), sx, sy - 4); g.fillStyle = '#fff'; g.fillText(Math.ceil(me.hp), sx, sy - 4); }
  if (me && me.tankT > 0 && !me.dn) { // vehicle health over the jeep or tank (orange), plus a time bar for a timed tank call-in
    const [sx, sy] = T(me.x, me.y, 5.2), w = 60, k = me.vmhp ? clamp(me.vhp / me.vmhp, 0, 1) : 1;
    g.fillStyle = '#000b'; g.beginPath(); g.roundRect(sx - w / 2 - 2, sy - 2, w + 4, 11, 4); g.fill(); g.fillStyle = k > .35 ? '#ffb02a' : '#ff5a3a'; g.beginPath(); g.roundRect(sx - w / 2, sy, w * k, 7, 3); g.fill();
    g.font = '800 13px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000c'; const lbl = (me.veh === 'jeep' ? 'Jeep ' : me.veh === 'run' ? 'Truck ' : 'Tank ') + Math.ceil(me.vhp || 0); g.strokeText(lbl, sx, sy - 4); g.fillStyle = '#fff'; g.fillText(lbl, sx, sy - 4);
    if (me.tankT < 100) { g.fillStyle = '#000a'; g.fillRect(sx - w / 2, sy + 10, w, 4); g.fillStyle = '#ffe9a0'; g.fillRect(sx - w / 2, sy + 10, w * clamp(me.tankT / 10, 0, 1), 4); } }
  else if (me && S.net && !me.dn) { const [sx, sy] = T(me.x, me.y, 6.6); g.fillStyle = '#ffd65a'; g.beginPath(); g.moveTo(sx - 6, sy - 6); g.lineTo(sx + 6, sy - 6); g.lineTo(sx, sy + 2); g.fill(); }
  for (const n of S.nums) {
    const [sx, sy] = T(n.x, n.y + 14, 3.6 + n.t * 2.4), k = n.t / .8, sc = n.t < .1 ? 1.4 - n.t * 4 : 1;
    g.font = `800 ${Math.round((n.big ? 24 : 17) * sc)}px "Barlow Condensed",sans-serif`;
    g.globalAlpha = 1 - k * k; g.lineWidth = 4; g.strokeStyle = '#000c'; g.strokeText(n.s, sx, sy); g.fillStyle = n.c; g.fillText(n.s, sx, sy);
  }
  g.globalAlpha = 1;
  if (IN.active) {
    g.fillStyle = '#ffffff1c'; g.strokeStyle = '#ffffff66'; g.lineWidth = 2;
    g.beginPath(); g.arc(IN.ox, IN.oy, 52, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#ffffff80'; g.beginPath(); g.arc(IN.ox + IN.jx * 52, IN.oy + IN.jy * 52, 24, 0, TAU); g.fill();
  } else if (S.phase === 'fight' && S.run && S.run.room === 1 && S.time < 6 && !S.net) {
    g.font = '700 18px "Barlow Condensed",sans-serif'; g.lineWidth = 4; g.strokeStyle = '#000a';
    g.strokeText(hintText(), V.cw / 2, V.ch - 30 - safeBot()); g.fillStyle = '#fff'; g.fillText(hintText(), V.cw / 2, V.ch - 30 - safeBot());
  }
  if (S.fade > 0) { g.fillStyle = `rgba(10,12,8,${S.fade})`; g.fillRect(0, 0, V.cw, V.ch); }
}
// menu backdrop: the squad lined up behind sandbags
const MENU = { t: 0 };
function renderMenuScene(g) {
  MENU.t += 1 / 60;
  const w = V.cw, h = V.ch, P = CHAPS[0];
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#f2b45a'); grd.addColorStop(.42, '#e08a3c'); grd.addColorStop(.43, P.g1); grd.addColorStop(1, '#a88a55');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c56f30'; g.beginPath(); g.moveTo(0, h * .43); for (let x = 0; x <= w; x += 30) g.lineTo(x, h * .43 - 18 - Math.sin(x * .02) * 14 - Math.sin(x * .05) * 6); g.lineTo(w, h * .43); g.fill();
  g.fillStyle = '#ffe2a0'; g.beginPath(); g.arc(w * .75, h * .2, Math.min(w, h) * .09, 0, TAU); g.fill();
  const s = Math.min(w / 330, h / 640) * 1.15;
  g.save(); g.translate(w / 2, h * .53); g.scale(s, s);
  const ids = CLS_IDS;
  ids.forEach((c, i) => { const x = (i - 2.5) * 46, y = (i % 2) * 22 - 6; drawSoldier(g, x, y, -Math.PI / 2 + Math.sin(MENU.t * 1.5 + i) * .25, c, { walk: 0 }); });
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#b59c62' : '#c3aa6f'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.roundRect(-150 + i * 33, 40, 32, 13, 6); g.fill(); g.stroke(); }
  // a few robots in the distance
  for (let i = 0; i < 4; i++) { const e = { t: i % 2 ? 'grunt' : 'drone', x: -120 + i * 80 + Math.sin(MENU.t + i) * 8, y: -120 - (i % 2) * 18, r: 10, ang: Math.PI / 2, flash: 0, spawnT: 0, hp: 1, mhp: 1, st: 0 }; drawEnemy(g, e); }
  g.restore();
}

// small portrait used on class cards and upgrade cards
function portrait(canvas, cls, wp) {
  const d = Math.min(2, window.devicePixelRatio || 1), sz = canvas.clientWidth || 80;
  canvas.width = sz * d; canvas.height = sz * d;
  const g = canvas.getContext('2d');
  const url = use3D() && window.R3D.portrait(cls, window.myLook ? window.myLook() : 0, wp || (typeof myWeapon === 'function' ? myWeapon() : null), window.myGear ? window.myGear() : 0);
  if (url) { const im = new Image(); im.onload = () => { g.clearRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#00000030'; g.beginPath(); g.arc(canvas.width / 2, canvas.height / 2, canvas.width * .46, 0, TAU); g.fill(); g.drawImage(im, 0, 0, canvas.width, canvas.height); }; im.src = url; return; }
  g.setTransform(d * sz / 48, 0, 0, d * sz / 48, 0, 0);
  g.fillStyle = '#00000030'; g.beginPath(); g.arc(24, 24, 22, 0, TAU); g.fill();
  drawSoldier(g, 22, 26, -Math.PI / 4, cls, {});
}
function hintText() { const w = S.me && WEAPONS[S.me.wp]; return w && w.melee ? 'Drag to move. Run into enemies to slash them.' : w && w.lob ? 'Drag to move. Stand still to throw grenades.' : 'Drag anywhere to move. Stand still to shoot.'; }
function upIcon(canvas, id) {
  id = ({ spinr: 'orb', brawl: 'blade', quake: 'shockw', vamp: 'leech', bulwark: 'riot', reachx: 'cleave', dbl: 'speed', rush: 'quick', slide: 'lunge', kami: 'launcher', martyr: 'boom', chaos: 'bounce', bigone: 'air', giantx: 'hp', warp: 'freeze', shrapv: 'orb', cqb: 'rate', medb: 'heal', mgb: 'buddy', para2: 'buddy', swarm: 'cluster', medevac: 'medkit', shock2: 'shockw' })[id] || id;
  const d = Math.min(2, window.devicePixelRatio || 1); canvas.width = 56 * d; canvas.height = 56 * d;
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const col = { front: '#e0b23a', diag: '#e0b23a', side: '#e0b23a', rear: '#e0b23a', dmg: '#e2463a', rate: '#ff8a2a', crit: '#ffd84a', pierce: '#b0b6bf', bounce: '#7fd4ff', boom: '#ff6a2a', fire: '#ff4d2a', freeze: '#8fe0ff', hp: '#6fdc4e', heal: '#6fdc4e', leech: '#e04a6a', speed: '#9fe36a', dodge: '#c3a6ff', drone: '#7fb0d6', orb: '#c9ccd1', shield: '#7fd4ff', frag: '#8fa04a', sniper: '#9fb3c7', launcher: '#ff7a3a', dual: '#e0b23a', plate: '#b0b6bf', tank: '#9bb34a', vet: '#e2463a', cash: '#ffcc33', blade: '#dfe4e8', cleave: '#dfe4e8', lunge: '#dfe4e8', fury: '#e2463a', buck: '#e0b23a', pointb: '#ff8a2a', napalm: '#ff6a2a', longshot: '#9fb3c7', scope: '#9fd8ff', cluster: '#ff7a3a', mortar: '#8fa04a', demo: '#c4402a', dog: '#d9a54e', buddy: '#8fae55', air: '#9fb3c7', digin: '#a88a5a', thorns: '#b0b6bf', riot: '#b0b6bf', whirl: '#ffd65a', dragon: '#ffd65a', deadeye: '#ffd65a', carpet: '#ffd65a', pack: '#ffd65a', fortress: '#ffd65a', inferno: '#ffd65a', storm: '#ffd65a', regen: '#6fdc4e', exec: '#e2463a', giant: '#ff8a2a', quick: '#ffd84a', second: '#ff7a8a', reflex: '#9fe3ff', stun: '#c8a8ff', momentum: '#ff8a2a', medkit: '#e2463a', motor: '#9ab04a', berserk: '#ff5a3a', mark: '#ffb02a', wallb: '#ffe08a', ricpel: '#ffb45a', thru: '#9fd8ff', chain: '#ff8a4a', parry: '#9fe3ff' }[id] || '#e0b23a';
  g.fillStyle = '#00000050'; g.beginPath(); g.roundRect(2, 2, 52, 52, 12); g.fill();
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  const arrow = (a, l) => { g.save(); g.translate(28, 28); g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.moveTo(l / 2 - 7, -6); g.lineTo(l / 2, 0); g.lineTo(l / 2 - 7, 6); g.stroke(); g.restore(); };
  switch (id) {
    case 'blade': case 'cleave': g.save(); g.translate(28, 28); g.rotate(-.8); g.fillRect(-18, -3, 12, 6); g.beginPath(); g.moveTo(-6, -4); g.lineTo(18, -2); g.lineTo(20, 0); g.lineTo(-6, 4); g.fill(); g.restore(); if (id === 'cleave') { g.lineWidth = 3; g.beginPath(); g.arc(28, 28, 20, -2.6, -.5); g.stroke(); } break;
    case 'lunge': arrow(0, 40); g.beginPath(); g.moveTo(40, 20); g.lineTo(50, 28); g.lineTo(40, 36); g.fill(); break;
    case 'fury': g.beginPath(); g.moveTo(30, 6); g.lineTo(18, 30); g.lineTo(28, 30); g.lineTo(24, 50); g.lineTo(40, 22); g.lineTo(30, 22); g.closePath(); g.fill(); break;
    case 'buck': for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(28 + Math.cos(i) * (i ? 12 : 0), 28 + Math.sin(i) * (i ? 12 : 0), 4, 0, TAU); g.fill(); } break;
    case 'pointb': g.beginPath(); g.arc(28, 28, 8, 0, TAU); g.fill(); g.beginPath(); g.arc(28, 28, 18, 0, TAU); g.stroke(); break;
    case 'napalm': g.beginPath(); g.moveTo(28, 8); g.quadraticCurveTo(44, 26, 38, 40); g.quadraticCurveTo(28, 52, 18, 40); g.quadraticCurveTo(12, 26, 28, 8); g.fill(); g.beginPath(); g.arc(12, 40, 5, 0, TAU); g.arc(44, 42, 5, 0, TAU); g.fill(); break;
    case 'longshot': arrow(0, 44); g.beginPath(); g.arc(46, 28, 5, 0, TAU); g.stroke(); break;
    case 'scope': g.beginPath(); g.arc(28, 28, 16, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(28, 14); g.lineTo(28, 42); g.moveTo(14, 28); g.lineTo(42, 28); g.stroke(); break;
    case 'cluster': for (const [x, y, r] of [[28, 24, 10], [14, 40, 6], [28, 44, 6], [42, 40, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } break;
    case 'mortar': g.save(); g.translate(28, 32); g.rotate(-.7); g.fillRect(-4, -18, 8, 26); g.restore(); g.fillRect(14, 42, 28, 5); g.beginPath(); g.arc(40, 12, 5, 0, TAU); g.fill(); break;
    case 'demo': g.fillRect(12, 18, 32, 26); g.fillStyle = '#ffd65a'; g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.fillText('TNT', 28, 35); break;
    case 'dog': g.beginPath(); g.ellipse(28, 34, 15, 9, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(42, 22, 8, 0, TAU); g.fill(); g.beginPath(); g.moveTo(44, 14); g.lineTo(48, 6); g.lineTo(50, 16); g.fill(); g.fillRect(16, 38, 4, 10); g.fillRect(34, 38, 4, 10); break;
    case 'buddy': g.beginPath(); g.arc(28, 18, 8, 0, TAU); g.fill(); g.beginPath(); g.arc(28, 14, 11, Math.PI, 0); g.fill(); g.beginPath(); g.roundRect(17, 28, 22, 20, 6); g.fill(); break;
    case 'air': g.beginPath(); g.moveTo(8, 18); g.lineTo(48, 18); g.lineTo(44, 24); g.lineTo(12, 24); g.closePath(); g.fill(); g.fillRect(24, 10, 8, 22); for (const x of [16, 28, 40]) { g.beginPath(); g.ellipse(x, 40, 3, 5, 0, 0, TAU); g.fill(); } break;
    case 'digin': g.beginPath(); g.ellipse(28, 40, 20, 8, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(28, 28, 8, 0, TAU); g.fill(); break;
    case 'thorns': g.lineWidth = 3; g.beginPath(); g.moveTo(6, 28); g.lineTo(50, 28); g.stroke(); for (let i = 0; i < 4; i++) { const x = 12 + i * 11; g.beginPath(); g.moveTo(x - 4, 22); g.lineTo(x + 4, 34); g.moveTo(x + 4, 22); g.lineTo(x - 4, 34); g.stroke(); } break;
    case 'riot': g.beginPath(); g.roundRect(16, 8, 24, 40, 6); g.fill(); g.fillStyle = '#9fd8ff'; g.fillRect(21, 14, 14, 8); break;
    case 'whirl': case 'dragon': case 'deadeye': case 'carpet': case 'pack': case 'fortress': case 'inferno': case 'storm': case 'jugg': case 'gunsl': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 21; g.lineTo(28 + Math.cos(a) * r, 28 + Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = '#3a2a08'; g.font = '700 12px sans-serif'; g.textAlign = 'center'; g.fillText('2x', 28, 33); break;
    case 'vet': for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(16, 22 + i * 9); g.lineTo(28, 14 + i * 9); g.lineTo(40, 22 + i * 9); g.stroke(); } break;
    case 'cash': g.beginPath(); g.arc(28, 28, 13, 0, TAU); g.fill(); g.fillStyle = '#a87a10'; g.font = '700 18px sans-serif'; g.textAlign = 'center'; g.fillText('¢', 28, 34); break;
    case 'front': g.save(); g.translate(0, -6); arrow(-Math.PI / 2, 30); g.restore(); g.save(); g.translate(-8, 4); arrow(-Math.PI / 2, 24); g.restore(); g.save(); g.translate(8, 4); arrow(-Math.PI / 2, 24); g.restore(); break;
    case 'diag': arrow(-Math.PI / 2, 30); arrow(-Math.PI / 2 - .7, 28); arrow(-Math.PI / 2 + .7, 28); break;
    case 'side': arrow(0, 36); arrow(Math.PI, 36); break;
    case 'rear': arrow(-Math.PI / 2, 30); arrow(Math.PI / 2, 30); break;
    case 'dmg': g.beginPath(); g.moveTo(28, 10); g.lineTo(36, 30); g.lineTo(28, 46); g.lineTo(20, 30); g.closePath(); g.fill(); break;
    case 'rate': for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(14 + i * 9, 18); g.lineTo(22 + i * 9, 28); g.lineTo(14 + i * 9, 38); g.stroke(); } break;
    case 'crit': g.beginPath(); g.arc(28, 28, 14, 0, TAU); g.stroke(); g.beginPath(); g.arc(28, 28, 4, 0, TAU); g.fill(); g.beginPath(); g.moveTo(28, 6); g.lineTo(28, 16); g.moveTo(28, 40); g.lineTo(28, 50); g.moveTo(6, 28); g.lineTo(16, 28); g.moveTo(40, 28); g.lineTo(50, 28); g.stroke(); break;
    case 'pierce': arrow(0, 40); g.lineWidth = 3; g.strokeStyle = '#ffffff60'; g.beginPath(); g.moveTo(22, 14); g.lineTo(22, 42); g.moveTo(32, 14); g.lineTo(32, 42); g.stroke(); break;
    case 'bounce': g.beginPath(); g.moveTo(10, 40); g.lineTo(24, 16); g.lineTo(34, 38); g.lineTo(46, 14); g.stroke(); break;
    case 'boom': case 'frag': g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * TAU / 16, r = i % 2 ? 9 : 20; g.lineTo(28 + Math.cos(a) * r, 28 + Math.sin(a) * r); } g.closePath(); g.fill(); if (id === 'frag') { g.fillStyle = '#4e5a2e'; g.beginPath(); g.arc(28, 28, 8, 0, TAU); g.fill(); } break;
    case 'fire': g.beginPath(); g.moveTo(28, 8); g.quadraticCurveTo(44, 26, 38, 40); g.quadraticCurveTo(28, 52, 18, 40); g.quadraticCurveTo(12, 26, 28, 8); g.fill(); g.fillStyle = '#ffe38a'; g.beginPath(); g.arc(28, 38, 6, 0, TAU); g.fill(); break;
    case 'freeze': for (let i = 0; i < 3; i++) { g.save(); g.translate(28, 28); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 18); g.moveTo(-5, -13); g.lineTo(0, -8); g.lineTo(5, -13); g.moveTo(-5, 13); g.lineTo(0, 8); g.lineTo(5, 13); g.stroke(); g.restore(); } break;
    case 'hp': g.beginPath(); g.moveTo(28, 10); g.lineTo(44, 16); g.lineTo(42, 34); g.lineTo(28, 46); g.lineTo(14, 34); g.lineTo(12, 16); g.closePath(); g.fill(); break;
    case 'heal': g.fillRect(23, 12, 10, 32); g.fillRect(12, 23, 32, 10); break;
    case 'leech': g.beginPath(); g.moveTo(28, 44); g.bezierCurveTo(4, 28, 14, 8, 28, 20); g.bezierCurveTo(42, 8, 52, 28, 28, 44); g.fill(); break;
    case 'speed': for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(10, 18 + i * 10); g.lineTo(26 + i * 4, 18 + i * 10); g.stroke(); } g.beginPath(); g.moveTo(34, 16); g.lineTo(46, 28); g.lineTo(34, 40); g.stroke(); break;
    case 'dodge': g.beginPath(); g.arc(28, 28, 15, -1, 3.6); g.stroke(); g.beginPath(); g.moveTo(39, 12); g.lineTo(46, 22); g.lineTo(35, 24); g.fill(); break;
    case 'drone': g.beginPath(); g.arc(28, 30, 8, 0, TAU); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(10, 18); g.lineTo(22, 18); g.moveTo(34, 18); g.lineTo(46, 18); g.moveTo(16, 18); g.lineTo(22, 26); g.moveTo(40, 18); g.lineTo(34, 26); g.stroke(); break;
    case 'orb': g.beginPath(); g.arc(28, 28, 16, 0, TAU); g.lineWidth = 2; g.stroke(); for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(28 + Math.cos(i * Math.PI) * 16, 28 + Math.sin(i * Math.PI) * 16, 6, 0, TAU); g.fill(); } break;
    case 'dual': g.fillRect(12, 16, 26, 7); g.fillRect(12, 33, 26, 7); g.fillRect(12, 16, 7, 14); g.fillRect(12, 33, 7, 14); g.fillStyle = '#fff6c8'; g.fillRect(42, 18, 6, 3); g.fillRect(42, 35, 6, 3); break;
    case 'sniper': g.lineWidth = 3; g.beginPath(); g.moveTo(8, 36); g.lineTo(48, 20); g.stroke(); g.beginPath(); g.arc(24, 24, 6, 0, TAU); g.stroke(); g.fillRect(8, 34, 10, 8); break;
    case 'launcher': g.save(); g.translate(28, 28); g.rotate(-.6); g.fillRect(-16, -5, 26, 10); g.beginPath(); g.moveTo(10, -6); g.lineTo(20, 0); g.lineTo(10, 6); g.fill(); g.fillStyle = '#ffd65a'; g.beginPath(); g.arc(-19, 0, 4, 0, TAU); g.fill(); g.restore(); break;
    case 'plate': g.beginPath(); g.roundRect(14, 12, 28, 32, 6); g.fill(); g.fillStyle = '#00000040'; g.fillRect(20, 20, 16, 4); g.fillRect(20, 30, 16, 4); break;
    case 'tank': g.fillRect(10, 30, 36, 12); g.fillRect(16, 22, 22, 10); g.fillRect(34, 25, 16, 4); g.fillStyle = '#2a2b26'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(14 + i * 7, 42, 3, 0, TAU); g.fill(); } break;
    case 'wallb': case 'ricpel': g.fillRect(44, 8, 6, 40); g.beginPath(); g.moveTo(8, 40); g.lineTo(42, 22); g.lineTo(12, 10); g.stroke(); if (id === 'ricpel') for (const [x, y] of [[10, 44], [16, 38], [8, 34]]) { g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); } break;
    case 'thru': g.globalAlpha = .45; g.fillRect(22, 12, 12, 32); g.globalAlpha = 1; arrow(0, 44); break;
    case 'chain': for (const [x, y, r] of [[18, 34, 9], [34, 24, 11], [40, 42, 7]]) { g.beginPath(); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, rr = i % 2 ? r * .5 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); } break;
    case 'parry': g.beginPath(); g.arc(28, 30, 18, -2.6, -.5); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(10, 46); g.lineTo(46, 10); g.stroke(); g.beginPath(); g.arc(40, 34, 4, 0, TAU); g.fill(); break;
    case 'regen': g.beginPath(); g.roundRect(18, 14, 20, 32, 7); g.fill(); g.fillRect(23, 8, 10, 8); g.fillStyle = '#ffffff80'; g.fillRect(25, 24, 6, 14); g.fillRect(21, 28, 14, 6); break;
    case 'exec': g.beginPath(); g.arc(28, 28, 15, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(28, 28); g.arc(28, 28, 15, -Math.PI / 2, -Math.PI / 2 + TAU * .3); g.closePath(); g.fill(); break;
    case 'giant': g.fillRect(8, 30, 40, 12); g.fillRect(16, 22, 24, 10); arrow(-Math.PI / 2 - .5, 22); break;
    case 'quick': g.beginPath(); g.moveTo(30, 6); g.lineTo(16, 30); g.lineTo(28, 30); g.lineTo(22, 50); g.lineTo(42, 22); g.lineTo(30, 22); g.closePath(); g.fill(); break;
    case 'second': g.beginPath(); g.moveTo(28, 44); g.bezierCurveTo(4, 28, 14, 8, 28, 20); g.bezierCurveTo(42, 8, 52, 28, 28, 44); g.stroke(); g.fillRect(25, 18, 6, 16); g.fillRect(20, 23, 16, 6); break;
    case 'reflex': for (let i = 0; i < 3; i++) { g.globalAlpha = .35 + i * .3; g.beginPath(); g.arc(16 + i * 10, 28, 8, 0, TAU); g.fill(); } g.globalAlpha = 1; break;
    case 'stun': for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; g.beginPath(); g.arc(28 + Math.cos(a) * 14, 28 + Math.sin(a) * 14, 4, 0, TAU); g.fill(); } g.beginPath(); g.arc(28, 28, 6, 0, TAU); g.stroke(); break;
    case 'momentum': for (let i = 0; i < 4; i++) g.fillRect(10 + i * 10, 42 - i * 9, 7, 6 + i * 9); break;
    case 'medkit': g.beginPath(); g.roundRect(10, 16, 36, 28, 6); g.fill(); g.fillStyle = '#fff'; g.fillRect(25, 21, 6, 18); g.fillRect(19, 27, 18, 6); break;
    case 'motor': g.fillRect(8, 26, 40, 12); g.fillRect(18, 18, 18, 9); g.fillStyle = '#2a2b26'; g.beginPath(); g.arc(17, 40, 6, 0, TAU); g.arc(39, 40, 6, 0, TAU); g.fill(); break;
    case 'berserk': g.beginPath(); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, r = i % 2 ? 10 : 20; g.lineTo(28 + Math.cos(a) * r, 28 + Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = '#5a0e0e'; g.beginPath(); g.arc(28, 28, 6, 0, TAU); g.fill(); break;
    case 'rungun': g.strokeStyle = g.fillStyle = '#ffb347'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(8, 18 + i * 10); g.lineTo(20 + i * 3, 18 + i * 10); g.stroke(); } g.fillRect(24, 24, 18, 8); g.fillRect(24, 24, 6, 14); for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(46 + i * 0, 16 + i * 0, 3, 2, 0, 0, TAU); g.fill(); } g.beginPath(); g.ellipse(48, 27, 4, 2, 0, 0, TAU); g.fill(); break;
    case 'belt': g.fillStyle = '#d9a23a'; g.save(); g.translate(28, 28); g.rotate(-.5); for (let i = -2; i <= 2; i++) { g.fillStyle = '#d9a23a'; g.beginPath(); g.roundRect(i * 9 - 3, -12, 6, 16, 3); g.fill(); g.fillStyle = '#8a6420'; g.fillRect(i * 9 - 3, 4, 6, 6); } g.fillStyle = '#5c5a50'; g.fillRect(-24, 8, 48, 4); g.restore(); break;
    case 'homing': g.strokeStyle = g.fillStyle = '#7fd4ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(8, 44); g.quadraticCurveTo(10, 12, 38, 16); g.stroke(); g.beginPath(); g.moveTo(44, 16); g.lineTo(34, 10); g.lineTo(36, 22); g.closePath(); g.fill(); g.beginPath(); g.arc(42, 40, 8, 0, TAU); g.stroke(); g.beginPath(); g.arc(42, 40, 3, 0, TAU); g.fill(); break;
    case 'bigshot': g.fillStyle = '#c9a24a'; g.beginPath(); g.roundRect(18, 12, 20, 32, 9); g.fill(); g.fillStyle = '#8a6420'; g.fillRect(18, 36, 20, 8); g.fillStyle = '#c9a24a'; g.beginPath(); g.roundRect(42, 26, 7, 14, 3); g.fill(); break;
    case 'lucky': g.fillStyle = '#4ec25a'; for (const [x, y] of [[22, 20], [34, 20], [22, 32], [34, 32]]) { g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); } g.strokeStyle = '#4ec25a'; g.lineWidth = 3; g.beginPath(); g.moveTo(28, 30); g.quadraticCurveTo(30, 42, 38, 48); g.stroke(); break;
    case 'glass': g.strokeStyle = '#bfe8ff'; g.fillStyle = '#bfe8ff40'; g.lineWidth = 3; g.beginPath(); g.moveTo(28, 8); g.lineTo(46, 28); g.lineTo(28, 48); g.lineTo(10, 28); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(28, 28); g.lineTo(20, 18); g.moveTo(28, 28); g.lineTo(38, 24); g.moveTo(28, 28); g.lineTo(26, 40); g.moveTo(28, 28); g.lineTo(18, 32); g.stroke(); break;
    case 'shockw': g.strokeStyle = g.fillStyle = '#8fd0ff'; g.beginPath(); g.arc(28, 28, 6, 0, TAU); g.fill(); g.lineWidth = 3; g.beginPath(); g.arc(28, 28, 13, 0, TAU); g.stroke(); g.lineWidth = 2; g.globalAlpha = .6; g.beginPath(); g.arc(28, 28, 20, 0, TAU); g.stroke(); g.globalAlpha = 1; break;
    case 'rest': g.fillStyle = '#e8e0cc'; g.beginPath(); g.roundRect(14, 24, 22, 22, 4); g.fill(); g.strokeStyle = '#e8e0cc'; g.lineWidth = 3; g.beginPath(); g.arc(38, 34, 6, -1.4, 1.4); g.stroke(); g.fillStyle = '#6a4a2a'; g.fillRect(17, 27, 16, 4); g.strokeStyle = '#ffffff90'; g.lineWidth = 2; for (const x of [20, 28]) { g.beginPath(); g.moveTo(x, 20); g.quadraticCurveTo(x - 4, 15, x, 10); g.stroke(); } break;
    case 'coinmag': g.fillStyle = '#b08850'; g.beginPath(); g.moveTo(20, 18); g.quadraticCurveTo(8, 34, 14, 46); g.lineTo(42, 46); g.quadraticCurveTo(48, 34, 36, 18); g.closePath(); g.fill(); g.fillStyle = '#7a5a30'; g.fillRect(20, 14, 16, 5); g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(28, 34, 7, 0, TAU); g.fill(); g.fillStyle = '#a87a10'; g.font = '700 10px sans-serif'; g.textAlign = 'center'; g.fillText('¢', 28, 38); break;
    case 'fieldpro': g.strokeStyle = g.fillStyle = '#ffd84a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9; g.lineTo(28 + Math.cos(a) * r, 16 + Math.sin(a) * r); } g.closePath(); g.fill(); g.lineWidth = 4; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(14, 36 + i * 9); g.lineTo(28, 28 + i * 9); g.lineTo(42, 36 + i * 9); g.stroke(); } break;
    case 'mark': g.beginPath(); g.arc(28, 28, 15, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(28, 8); g.lineTo(28, 48); g.moveTo(8, 28); g.lineTo(48, 28); g.stroke(); break;
    case 'shield': g.globalAlpha = .35; g.beginPath(); g.arc(28, 28, 18, 0, TAU); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(28, 28, 18, 0, TAU); g.stroke(); break;
  }
}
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
const EXTRA = { ranger: [1, 3], cook: [1, 4], scout: [1, 5], handler: [1, 7], lucky: [1, 9], grandpa: [2, 1], mg: [2, 3], guard: [2, 5], bugler: [2, 7], radioman: [3, 1], engineer: [3, 3], para: [3, 6] };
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
  const p = prog(), beat = Math.min(NGEN, p.unl - 1); $('#best').textContent = (beat > 0 ? beat + ' of ' + NGEN + ' commanders beaten · ' : '') + 'Rank ' + META.lv + ' · ' + META.coins.toLocaleString() + ' coins' + ((META.at | 0) > 0 ? ' · ' + META.at + ' ascendancy token' + (META.at > 1 ? 's' : '') : '') + (META.pts ? ' · ' + META.pts + ' skill point' + (META.pts > 1 ? 's' : '') + ' to spend' : '');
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
  go('classes');
  renderClsGrid();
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
// soldier types grouped into tabs so the page stays tidy
const CLS_TABS = ['All', 'Assault', 'Support', 'Specialist', 'Silly'];
function renderClsGrid() {
  UI.clsTab = UI.clsTab || 'All'; if (UI.viewLock) { UI.viewLock = null; showClsInfo(); }
  $('#ctabs').innerHTML = CLS_TABS.map(t => `<button class="${t === UI.clsTab ? 'sel' : ''}" data-t="${t}">${t}</button>`).join('');
  document.querySelectorAll('#ctabs button').forEach(b => b.onclick = () => { UI.clsTab = b.dataset.t; renderClsGrid(); });
  const list = ALL_CLS.filter(id => UI.clsTab === 'All' || (CLASSES[id].role || 'Assault') === UI.clsTab);
  $('#cgrid').innerHTML = list.map(id => `<button class="cc${id === UI.cls ? ' sel' : ''}${isUnlocked(id) ? '' : ' lock'}" data-c="${id}"><canvas></canvas><b${CLASSES[id].name.length > 12 ? ' style="font-size:11px"' : ''}>${CLASSES[id].name}</b>${isUnlocked(id) ? '' : '<span class="lk">🔒</span>'}</button>`).join('');
  document.querySelectorAll('#cgrid .cc').forEach(b => { portrait(b.querySelector('canvas'), b.dataset.c, CLASSES[b.dataset.c].sig); b.onclick = () => { if (!isUnlocked(b.dataset.c)) { const v = UI.viewLock === b.dataset.c ? null : b.dataset.c; UI.viewLock = v; document.querySelectorAll('#cgrid .cc').forEach(x => x.classList.toggle('view', x.dataset.c === v)); showClsInfo(v); sfx('pick'); return; } UI.viewLock = null; document.querySelectorAll('#cgrid .cc').forEach(x => x.classList.remove('view')); UI.cls = b.dataset.c; store.set('fr_cls', UI.cls); document.querySelectorAll('#cgrid .cc').forEach(x => x.classList.toggle('sel', x === b)); showClsInfo(); sfx('pick'); }; });
}
function showClsInfo(lockedId) {
  const id = lockedId || UI.cls, c = CLASSES[id], lab = ['Health', 'Power', 'Range', 'Speed'];
  const lockLine = lockedId ? `<p class="lockl">🔒 Locked. Beat the boss at the end of ${lockWhere(id)} to unlock. Tap ${CLASSES[UI.cls].name} or another soldier you have to go back.</p>` : '';
  $('#cinfo').innerHTML = `<canvas id="cheroCv"></canvas><div><h3>${c.name}</h3><span class="role">${c.role || 'Assault'}</span><p class="perk">${c.perk}</p><p class="desc">${c.desc}</p></div><div class="stats4">` + c.st.map((v, i) => `<div class="stat"><span>${lab[i]}</span><i><u style="width:${v * 20}%"></u></i></div>`).join('') + `</div><p class="gun">Gun: ${WEAPONS[myWeapon()].name} · change it in the Armory</p>` + lockLine;
  portrait($('#cheroCv'), id);
  $('#cinfo').insertAdjacentHTML('beforeend', ascHtml(id)); ascBind(id);
  $('#bDeploy').disabled = !!lockedId;
  // Build 28: a locked soldier's details stay up until you tap another soldier (they used to snap back after 2.6 seconds)
}
$('#bDeploy').onclick = () => {
  audioOn();
  if (UI.clsMode === 'hold') { store.set('fr_holdChap', UI.chap); startRun({ cls: UI.cls, chap: UI.chap, stage: 1, seed: (Math.random() * 1e9) | 0, hold: true, vet: UI.opt.vet }); return; }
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
  S.run = { war: o.war || null, warDef: !!o.warDef, hold: !!o.hold, short: !!o.short, vet: !!o.vet, rr: 1, bn: 1, ban: [], cls: o.cls, chap: o.chap, stage: o.stage || 1, room: 0, seed: o.seed, kills: 0, t0: Date.now(), revived: false, n: o.n || 1, dmgS: 1, coins: 0, xp: 0, loot: 0, got: { coins: 0, xp: 0, ups: 0, items: [] } };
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
  if (!o.save && !o.ck && !o.war) ascStartUps(S.me);
  go('game'); resize();
  if (S.net === 'guest') return; // guests wait for the host's first snapshot
  advanceRoom(true);
  if (!o.save) {
    const tok = !o.ck && !o.hold && META.tok > 0 ? (META.tok--, saveMeta(), 1) : 0;
    const extra = tok + (o.ck ? 0 : o.war ? (S.net ? 1 + Math.min(2, Math.floor(o.chap / 3)) : 3) : Math.min(3, o.chap - 1) + ((metaStats().startPick | 0)) + (o.cls === 'para' ? 1 : 0));
    if (extra > 0) S.pk += extra;
    if (tok) setTimeout(() => toast('Upgrade token used: +1 starting upgrade', 2), 400);
    showBrief(() => { if (extra > 0) { setPhase('pick'); toast('Pick ' + extra + ' starting upgrade' + (extra > 1 ? 's' : ''), 2); } });
  }
}
// mission briefing at the start of each chapter
function showBrief(then) {
  const c = CHAPS[S.run.chap - 1], st = S.run.stage || 1;
  if (S.run.hold) {
    if (S.net) { banner('Hold the Line' + (S.run.vet ? ' · Veteran' : ''), 'Hold the hill with your squad. Spend war points between waves. A boss every 10th wave.'); then && then(); return; }
    S.paused = true; S.fade = .3;
    openOv(`<p class="muted" style="margin:0">${c.name}${S.run.vet ? ' · Veteran' : ''}</p><h2 style="font-size:34px;color:var(--khaki)">Hold the Line</h2><p style="font-size:17px">The enemy keeps coming. Hold the hill with your squad. They fight beside you, and they can fall. Between waves, spend war points to train them, upgrade your gun and build defenses. Every wave is bigger, with a boss every 10th wave. How long can you hold?</p>${holdBoardHtml()}<div class="row"><button class="main" id="bBrief">Start</button><button class="ghost" id="bHoldCh">Change soldier or place</button></div>`);
    $('#bBrief').onclick = () => { closeOv(); S.paused = false; sfx('door'); then && then(); };
    $('#bHoldCh').onclick = () => { closeOv(); S.paused = false; S.run = null; UI.clsMode = 'hold'; UI.chap = clamp(store.get('fr_holdChap') || 1, 1, NCHAP); openClasses(); };
    if (S.bot) setTimeout(() => { const b = $('#bBrief'); if (b) b.click(); }, 120);
    return;
  }
  const head = (S.run.war ? (S.run.warDef ? 'Defend ' : 'Attack on ') + warSec(S.run.war).n + ' · ' : '') + (c.final ? 'Final assault' : 'Mission ' + S.run.chap + ' of ' + NGEN) + (S.run.vet ? ' · Veteran' : ''), ns = stagesOf(S.run.chap, S.run.short);
  if (S.net) { banner(`${head}: ${c.gen}`, c.note); then && then(); return; }
  S.paused = true; S.fade = .3;
  const plan = S.run.war ? 'A survival battle. You get 3 deployments: fight until you go down, then you\'re sent back in. Every kill comes off their army' + (S.sv && S.sv.target ? ' of ' + S.sv.target.toLocaleString() : '') + '. Upgrades are few: a supply drop comes now and then as your kills pile up.' : c.final ? 'One last stage of 10 rounds, with Hitler at the end.' : `${ns} stages of 10 rounds. A boss waits at the end of every stage, and ${c.gen.split(' ').pop()} at the end of Stage ${ns}.`;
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
  if (S.rm.boss) { const bt = S.spawnQ[0].type; if (!bossIntro()) toast((bt === 'general' || bt === 'fuhrer' ? CHAPS[S.run.chap - 1].gen : EN[bt].name) + '!', 2); sfx('bosshorn'); }
  else if (newStage) { toast('Stage ' + S.run.chap + '-' + S.run.stage + '. Checkpoint saved', 1.8); sfx('stageclr'); }
  else if (!newChap) toast('Round ' + S.run.chap + '-' + S.run.stage + '-' + S.run.room, 1.1);
  // a checkpoint at the start of every stage, and the stage's earnings go in the bank
  if (newStage) { msBump('stage', 1); if (S.run.vet) msBump('vstage', 1); if (S.net) msBump('sqstage', 1); }
  if (S.run.hold) { if (S.run.room === 1 && newStage) bankStage(); S.run.rr = S.run.room === 1 ? 1 : S.run.rr; if (S.run.room === 1) S.run.bn = 1; return; }
  if (S.run.room === 1 && S.net && !S.run.hold) UI.netCk = { chap: S.run.chap, stage: S.run.stage, seed: S.run.seed, picks: S.me.picks.slice() };
  if (S.run.room === 1) { if (newStage) bankStage(); if (!S.net) ckSet(S.run.chap, { stage: S.run.stage, cls: S.run.cls, picks: S.me.picks.slice(), seed: S.run.seed }, S.run); S.run.revived = false; S.run.rr = 1; S.run.bn = 1; }
  if (!S.net) store.set('fr_save', { war: S.run.war, warDef: S.run.warDef, short: S.run.short, vet: S.run.vet, v: 3, cls: S.run.cls, chap: S.run.chap, stage: S.run.stage, room: S.run.room, seed: S.run.seed, picks: S.me.picks, hp: S.me.hp, kills: S.run.kills, revived: S.run.revived, coins: S.run.coins, xp: S.run.xp, loot: S.run.loot });
  const p = prog(), g = gRoom(); if (g > p.best) { p.best = g; store.set('fr_prog', p); }
}
// both host and guests run this when a new room starts
function enterRoom() {
  setArena((window.ARENA && window.ARENA.n) || 1); modeArena();
  S.rm = genRoom(S.run.seed + (S.run.stage || 1) * 7919, S.run.chap, S.run.room);
  if (S.run.hold) { holdInit(); S.rm = genHoldCamp(S.run.chap); S.rm.boss = S.run.room === 10; S.rm.room = S.run.room; S.hbReady = false; S.hbGo = false; if (UI.ov && document.querySelector('#hbGo')) closeOv(); }
  invSetup(); modeSetup();
  if (S.run.room === 1 || !S.sst) S.sst = { k: 0, tk: 0, dd: 0, rv: 0 };
  if (S.net && !S.run.hold) store.set('fr_sqsave', { t: Date.now(), cls: S.run.cls, chap: S.run.chap, stage: S.run.stage || 1, room: S.run.room, seed: S.run.seed, short: S.run.short, vet: S.run.vet, picks: S.me.picks.slice(), hp: S.me.hp, kills: S.run.kills, coins: S.run.coins || 0, xp: S.run.xp || 0, loot: 0 });
  S.en = []; S.eb = []; S.pb = []; S.hz = []; S.gren = []; S.cos = []; S.tally = {}; S.burns = {}; S.slows = {};
  S.doorOpen = false; V.bgKey = ''; S.fade = 1;
  const me = S.me, seat = S.seat || 0;
  me.x = SPAWN.x + [0, -34, 34, -68][seat] * (W > 360 ? 1.4 : 1); me.y = SPAWN.y - (seat === 3 ? 0 : 0); me.aim = -Math.PI / 2; me.iframe = 1; me.furyN = 0; me.momN = 0; me.secUsed = 0; me.martyrUsed = 0; if (me.up.medkit && !me.dn) me.hp = Math.min(me.mhp, me.hp + me.mhp * .1 * me.up.medkit); me.dashT = 0; me.lungeCd = 1.5; me.thornHit = {}; for (const q of me.pets || []) { q.x = me.x + rnd(-20, 20); q.y = me.y + 18; }
  me.tankT = me.up.tank ? 10 + (metaStats().tank || 0) : 0; me.veh = me.tankT > 0 ? 'tank' : null; if (me.tankT > 0) me.vhp = me.vmhp = Math.round(vehHp() * .55); S.drops = [];
  startVehicle(me); S.rvT = {};
  if (me.dn) { me.dn = false; me.hp = Math.round(me.mhp * (.3 + (metaStats().revHp || 0))); toast('Back in the fight', 1.2); }
  driveStart(me);
  me.prOut = false; me.prFail = false; me.prLit = 0; if (S.pr) { me.tankT = 0; me.veh = null; me.ride = false; }
  S.botPath = bfs(S.rm, [navCell(CXA, 30)]);
}
function setPhase(ph) {
  const old = S.phase; if (old === ph) return;
  S.phase = ph; S.phaseStart = S.time;
  if (ph === 'over') for (const e of S.en) if (e.br) brainEnd(e, false);
  onPhase(old, ph);
}
function onPhase(old, ph) {
  if (ph === 'fight' && old !== 'fight') perfStart();
  if (old === 'fight' && (ph === 'pick' || ph === 'door')) perfEnd();
  if (old === 'fight' && (ph === 'pick' || ph === 'door') && S.rm && S.rm.boss) pboxDrop();
  if (ph === 'over' || ph === 'win') S.pbox = null;
  if (ph === 'pick') {
    if (old === 'fight' && S.rm && S.rm.boss) unlockFromBoss(S.run.chap, effStage());
    if (old === 'fight') { statAdd('rounds'); if (S.rm && S.rm.house) statAdd('houses'); if (S.cap && S.cap.done) statAdd('invasions'); if (S.esc && S.esc.done && !S.esc.dead) statAdd('convoys'); if (sabRound()) statAdd('sabotages'); if (vehRound()) statAdd('vehicles'); saveMeta(); }
    if (old === 'fight') { toast(S.rm && S.rm.boss ? 'Stage ' + S.run.chap + '-' + (S.run.stage || 1) + ' clear!' : 'Round clear!', 1.4); if (S.me && !S.me.dn) S.me.hp = Math.min(S.me.mhp, S.me.hp + S.me.mhp * (.1 + (metaStats().clearHeal || 0))); S.eb = []; S.hz = []; }
    if (old === 'fight' && S.pr && prisonRound()) prisonReward();
    if (old === 'fight' && S.rm && S.rm.boss && !S.run.hold) { showMvp(); return; }
    setTimeout(maybePick, old === 'fight' ? 650 : 50);
  }
  if (ph === 'door') { S.doorOpen = true; sfx('door'); if (S.run && S.run.hold) holdWaveDone(); else if (old === 'pick') toast('Gate open. Move up!', 1.3); }
  if (ph === 'fight') S.doorOpen = false;
  if (ph === 'over' || ph === 'win') { sfx(ph === 'win' ? 'win' : 'lose'); setTimeout(() => showEnd(ph === 'win'), ph === 'win' ? 1800 : 900); }
}
// authority (solo or host) logic each frame
function authorityStep(dt) {
  holdTick(dt);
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
    if (S.run.hold) { if (holdPrepDone()) { closeOv(); advanceRoom(); } return; }
    const inDoor = playersAlive().some(p => p.y < 26 && p.x > DOOR_X0 && p.x < DOOR_X1);
    if (inDoor) advanceRoom();
  }
  if (S.phase === 'fight' || S.phase === 'door' || S.phase === 'pick') {
    const all = [S.me, ...[...S.mates.values()].filter(m => m.inGame)];
    if (all.length && all.every(p => p.dn) && !survLivesLeft()) setPhase('over');
  }
}
function maybePick() {
  if (S.phase !== 'pick' || !S.me || S.myPk >= S.pk || UI.ov) return;
  const opts = offerPicks(S.me), owed = S.pk - S.myPk;
  openOv(`<h2>Pick an upgrade</h2><p class="muted">${owed > 1 ? owed + ' picks left' : 'Your choice stays for the whole run.'}</p><div class="picks">${opts.map(id => { const n = S.me.up[id] || 0; return `<button class="pk" data-up="${id}"><canvas></canvas><span><b>${UP[id].n}${n ? ` <em>level ${n + 1}</em>` : ''}</b><small>${UP[id].tag && UP[id].tag !== 'gun' ? `<span style="color:${STY_C[UP[id].tag]};font-weight:700">${STY_N[UP[id].tag]} · </span>` : ''}${UP[id].d}</small></span></button>`; }).join('')}</div>${S.run && S.run.rr > 0 ? '<button class="ghost" id="bReroll" style="margin-top:10px">Reroll these picks (1 free per stage)</button>' : ''}${S.run && S.run.bn > 0 ? '<button class="ghost" id="bBanish" style="margin-top:8px">Banish one of these (1 per stage)</button>' : ''}`);
  UI.banOn = false; const bb = $('#bBanish'); if (bb) bb.onclick = () => { UI.banOn = !UI.banOn; bb.textContent = UI.banOn ? 'Tap the upgrade to banish (tap here to cancel)' : 'Banish one of these (1 per stage)'; document.querySelector('.picks').classList.toggle('ban', UI.banOn); };
  const rb = $('#bReroll'); if (rb) rb.onclick = () => { S.run.rr--; closeOv(); sfx('reroll'); setTimeout(maybePick, 60); };
  document.querySelectorAll('.pk').forEach(b => { upIcon(b.querySelector('canvas'), b.dataset.up); b.onclick = () => { if (UI.banOn) { UI.banOn = false; S.run.bn--; S.run.ban.push(b.dataset.up); toast(UP[b.dataset.up].n + ' won\u2019t show up again this run', 1.8); closeOv(); sfx('reroll'); setTimeout(maybePick, 60); return; } closeOv(); applyPick(S.me, b.dataset.up); S.myPk++; netPub(true); if (S.myPk < S.pk) setTimeout(maybePick, 120); else if (S.net && S.phase === 'pick') toast('Waiting for your squad…', 2); }; });
  if (S.bot) setTimeout(() => { const b = document.querySelector('.pk'); if (b) b.click(); }, 150);
}
function onMeDown() {
  statAdd('downs');
  if (survOn()) { if ((S.me.svLives | 0) > 0) toast('You\'re down. Sending you back in…', 2); else if (!S.net) setPhase('over'); else toast('You\'re out of deployments. Your squad fights on.', 2.6); return; }
  if (!S.net) {
    if (!S.run.revived) {
      S.paused = true;
      openOv(`<h2>You're down</h2><p class="muted">You can get back up once per ${S.run.hold ? 'game in Hold the Line' : 'stage'}.</p><div class="row"><button class="main" id="bRev">Get back up</button><button class="ghost" id="bGive">End the run</button></div>`);
      $('#bRev').onclick = () => { closeOv(); S.paused = false; if (!S.run || !S.me) return; S.run.revived = true; const p = S.me; p.dn = false; p.hp = Math.round(p.mhp * .5); p.iframe = 2.5; S.eb = S.eb.filter(b => dist2(b.x, b.y, p.x, p.y) > 140 * 140); ring(p.x, p.y, '#6fdc4e', 30); };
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
  const misPk = win && !r.war && !r.hold ? missionPacks(r) : 0;
  const wS = r.war ? warSec(r.war) : null;
  const title = wS ? r.warTitle || (win ? (r.warDef ? wS.n + ' held!' : wS.n + ' is free!') : (r.warDef ? wS.n + ' has fallen' : 'The attack on ' + wS.n + ' failed')) : r.hold ? 'You held the line for ' + held + ' wave' + (held === 1 ? '' : 's') : win ? (c.final ? 'Victory in Europe!' : c.gen + ' is beaten!') : 'Mission failed';
  const next = CHAPS[r.chap];
  const line = r.hold ? 'Your best squads are on the board below.' : win ? (c.final ? 'Hitler is beaten and the war in Europe is over. Great work, soldier.' : 'Mission ' + r.chap + ' is done. ' + (next.final ? 'All ten commanders are beaten. The final assault on Hitler is open.' : 'Level ' + (r.chap + 1) + ' is open: ' + next.gen + '.')) : 'You made it to round ' + r.chap + '-' + r.stage + '-' + r.room + '. You keep everything you picked up' + (S.net ? '.' : ', and you can retry from the start of Stage ' + r.chap + '-' + r.stage + '.');
  const line2 = r.war ? esc(r.warMsg || (S.net === 'guest' ? 'Your squad leader\'s war map is updated.' : '')) + (r.warPacks ? `</p><p class="pkearn">+${r.warPacks} supply pack${r.warPacks > 1 ? 's' : ''}! <button id="bPacks" class="pkbtn">Open</button>` : '') : null;
  const nextB = r.war ? '<button class="main" id="bWarBack">Back to the war map</button>' : win && !c.final && !S.net ? '<button class="main" id="bNext">Next level</button>' : '';
  const retry = !win && !S.net && !r.hold && !r.war ? `<button class="main" id="bRetry">Continue from stage ${r.chap}-${r.stage}</button>` : '';
  const sqCont = !win && S.net === 'host' && !r.hold && !r.war ? `<button class="main" id="bSqCont">Continue squad from stage ${r.chap}-${r.stage}</button>` : !win && S.net === 'guest' && !r.hold && !r.war ? `<p class="muted" style="font-size:15px">Your host can continue the squad from stage ${r.chap}-${r.stage}.</p>` : '';
  openOv(`<h2>${title}</h2><p class="muted">${line2 != null ? line2 : line}</p>
    ${r.war ? survEndHtml() : ''}${r.hold ? holdSquadEndHtml() : ''}<div class="loot"><span>🪙 +${got.coins} coins</span><span>⭐ +${got.xp} XP</span>${got.ups ? `<span>Rank up! Now rank ${META.lv}</span>` : ''}</div>
    ${misPk ? `<p class="pkearn">+${misPk} supply pack${misPk > 1 ? 's' : ''} for beating the whole mission${misPk > 1 ? ' (first win today pays double)' : ''}! <button id="bPacks" class="pkbtn">Open</button></p>` : ''}${got.items.length ? `<p style="margin-top:10px">Loot:</p><p>${got.items.map(itemLine).join('<br>')}</p>` : ''}${r.hold ? holdBoardHtml(holdBoard().findIndex(x => x.w === held)) : ''}
    <p class="muted" style="font-size:16px">${r.kills} enemies down · ${S.me.picks.length} upgrades · ${mins} min</p>${r.hold ? '' : recapHtml()}
    ${sqCont}<div class="row">${S.net ? '<button class="' + (sqCont.startsWith('<button') ? '' : 'main') + '" id="bSquad">Back to the squad</button>' : nextB + retry + `<button class="${nextB || retry ? '' : 'main'}" id="bAgain">${win ? 'Play again' : 'Pick another soldier'}</button>`}${got.items.length || got.ups ? '<button id="bGear">' + (got.ups ? 'Spend skill points' : 'Open the Armory') + '</button>' : ''}<button class="ghost" id="bMenu">Main menu</button></div>`);
  const a = $('#bAgain'); if (a) a.onclick = () => { UI.clsMode = r.hold ? 'hold' : 'solo'; UI.chap = r.chap; openClasses(); };
  const wb = $('#bWarBack'); if (wb) wb.onclick = () => openWar();
  const bpk = $('#bPacks'); if (bpk) bpk.onclick = () => openPacks(() => { const e = document.querySelector('.pkearn'); if (e) e.textContent = 'Packs opened. Check your Armory and Customize.'; });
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
  openOv(`<h2>${S.net ? 'Menu' : 'Paused'}</h2>${S.net ? '<p class="muted">The squad keeps playing while this is open.</p>' : ''}${ebLine()}${perfLine()}<div class="row"><button class="main" id="bRes">Resume</button><button id="bPUps">Your upgrades</button><button id="bPStats">Stats</button><button id="bMute">${S.muted ? 'Sound on' : 'Sound off'}</button><button class="ghost" id="bQuit">${S.net ? 'Leave the squad' : 'Quit to menu'}</button></div>${S.net ? '' : '<p class="muted" style="font-size:15px">Your run is saved from the start of this room.</p>'}`);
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
  $('#roomL').textContent = survHud() || ((S.run.vet ? 'V ' : '') + (S.run.hold ? 'Wave ' + (((S.run.stage || 1) - 1) * 10 + S.run.room) : S.run.chap + '-' + (S.run.stage || 1) + '-' + S.run.room) + (S.rm && S.rm.boss ? ' Boss' : ''));
  $('#hpBar').classList.toggle('veh', !!(p.tankT > 0 && p.veh));
  if (p.tankT > 0 && p.veh) { $('#hpU').style.width = clamp(p.vhp / p.vmhp * 100, 0, 100) + '%'; $('#hpT').textContent = (p.veh === 'tank' ? 'Tank ' : p.veh === 'run' ? 'Truck ' : 'Jeep ') + Math.ceil(p.vhp) + ' · You ' + Math.ceil(p.hp); }
  if (!(S.hudPT > 0)) { S.hudPT = .25; hudPlace(); } else S.hudPT -= 1 / 60;
  const ur = ultReady(), ub = $('#ultB'); ub.classList.toggle('on', ur); document.body.classList.toggle('ultOn', ur); if (ur && ub.dataset.u !== window.myUlt()) { ub.dataset.u = window.myUlt(); ub.textContent = ultName(ub.dataset.u) + '!'; } $('#ultU').style.width = (p.ult || 0) + '%'; $('#ultM').classList.toggle('full', (p.ult || 0) >= 100);
  if (S.rvNear) { const t = S.rvT[S.rvNear.peer] || 0; $('#rvL').textContent = 'Reviving ' + S.rvNear.name + '… ' + Math.round(t / 2.2 * 100) + '%'; $('#rvL').classList.add('on'); } else $('#rvL').classList.remove('on');
  $('#coinL').textContent = '🪙 ' + (S.run.coins || 0);
  const boss = S.en.find(e => EN[e.t].boss && !e.spawnT);
  $('#bossBar').classList.toggle('on', !!boss);
  const C = S.cap; $('#capB').classList.toggle('on', !!C && S.phase === 'fight'); if (C) { $('#capU').style.width = Math.round(C.p * 100) + '%'; { const pre = C.pts ? 'Point ' + (C.i + 1) + ' of ' + C.pts.length + ' · ' : ''; $('#capT').textContent = C.done ? 'HQ taken!' : pre + (C.bossUp ? 'Destroy the ' + EN[invBossType()].name + ' to take the HQ' : C.contested ? 'Clear them out of the ring!' : C.p > 0 ? 'Capturing ' + Math.floor(C.p * 100) + '%' : 'Get to the ring to capture it'); } $('#capB').classList.toggle('hot', C.contested); }
  if (boss) { $('#bossN').textContent = (boss.t === 'general' ? CHAPS[S.run.chap - 1].gen : bossTitle(boss.t, boss)) + (boss.bph > 1 ? ' · Phase ' + Math.min(3, boss.bph === 4 ? 3 : boss.bph) : boss.fxSt > 1 ? ' · Phase ' + boss.fxSt : ''); $('#bossU').style.width = clamp(boss.hp / boss.mhp * 100, 0, 100) + '%'; }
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
  if (l > R0) { dx = dx / l * R0; dy = dy / l * R0; } // Build 27: the stick's base stays where you first pressed
  IN.jx = dx / R0; IN.jy = dy / R0;
});
const endPtr = e => { if (e.pointerId !== IN.id) return; IN.id = null; IN.active = false; IN.jx = IN.jy = 0; };
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
window.addEventListener('keydown', e => { IN.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true; if (e.key === 'Escape' && S.scr === 'game') $('#pauseB').click(); });
window.addEventListener('keyup', e => { IN.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
window.addEventListener('blur', () => { IN.keys = {}; IN.id = null; IN.active = false; IN.jx = IN.jy = 0; });
window.addEventListener('resize', () => { readSafe(); resize(); });
document.addEventListener('gesturestart', e => e.preventDefault());

// Build 30: keep the ultimate button, its meter and the capture bar just under the top bar, whatever the phone's notch
function hudPlace() {
  const hr = document.querySelector('#hud .hrow'); if (!hr || !hr.offsetHeight) return;
  const y = Math.round(hr.getBoundingClientRect().bottom), um = $('#ultM'), ub = $('#ultB'), cb = $('#capB'), bb = $('#bossBar');
  um.style.top = (y + 6) + 'px';
  let b = y + 20; if (bb && bb.offsetHeight) b = Math.max(b, Math.round(bb.getBoundingClientRect().bottom) + 8);
  ub.style.top = b + 'px';
  cb.style.top = (document.body.classList.contains('ultOn') ? b + (ub.offsetHeight || 44) + 8 : Math.max(y + 22, bb && bb.offsetHeight ? b : 0)) + 'px';
}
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
  if (S.pr && !S.pr.done) return prisonBot(p);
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
// ===== online squads (2 to 4 phones) over the page's room presence =====
// The host phone runs the enemies. Every phone runs its own soldier, reports where it is,
// and reports the damage it dealt; the host applies that damage and sends back the enemies.
const PH = ['fight', 'pick', 'door', 'over', 'win'];
const NET = { ns: null, nsP: null, nr: null, code: null, role: null, name: '', cls: 'rifle', myPeer: null, sq: [], firstSeen: {}, run: null, lastRun: null, pres: new Map(), snaps: [], gone: new Set(), sendT: 0, hostLeftAt: 0, lobbyKey: '', state: 'idle', findT: 0 };
const LAT = .06;
const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14);
function roomNS() { if (!NET.nsP) NET.nsP = (async () => { try { return window.claude && window.claude.use ? await window.claude.use('room') : null; } catch (e) { return null; } })(); return NET.nsP; }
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
  if (!await netJoin()) { NET.state = 'idle'; onMsg(window.claude && window.claude._gh ? 'Couldn\'t open squad play. Check your connection and try again.' : 'Couldn\'t open squad play. Check your connection and try again.'); return; }
  onMsg(''); showLobby();
};
$('#onJoin').onclick = async () => {
  const code = String($('#onCode').value || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) { onMsg('The squad code is 4 letters.'); return; }
  NET.name = myName() || 'Player'; NET.cls = UI.cls; NET.role = 'guest'; NET.code = code; NET.state = 'find'; NET.run = null;
  onMsg('Looking for squad ' + code + '…');
  if (!await netJoin()) { NET.state = 'idle'; onMsg(window.claude && window.claude._gh ? 'Couldn\'t open squad play. Check your connection and try again.' : 'Couldn\'t open squad play. Check your connection and try again.'); return; }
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
  return [r1(p.x), r1(p.y), r1(p.aim * 100), Math.ceil(p.hp), p.mhp, (p.dn ? 1 : 0) | (p.tankT > 0 ? 4 : 0) | (u.shield && p.shieldCd <= 0 ? 8 : 0) | (p.tankT > 0 && p.veh === 'jeep' ? 16 : 0) | (p.tankT > 0 && p.veh === 'run' ? 32 : 0) | (p.ride ? 64 : 0) | (p.prEsc ? 128 : 0) | (p.prOut ? 256 : 0), p.shots % 1000, (u.front || 0) + (u.diag || 0) * 4 + (u.side || 0) * 16 + (u.rear || 0) * 32 + (u.sniper ? 64 : 0) + (u.launcher ? 128 : 0) + (u.dual ? 256 : 0) + (u.giantx ? 512 : 0), u.orb || 0, u.drone || 0, (p.pets || []).slice(0, 6).map(q => [Math.max(0, PET_T.indexOf(q.t)), r1(q.x), r1(q.y), r1(q.a * 100), q.st | 0, q.mv | 0, (q.shots || 0) % 1000]), Math.floor(p.ult || 0), window.myLook ? window.myLook() : 0, p === S.me && window.myGear ? window.myGear() : 0, p.tankT > 0 && p.vmhp ? Math.round(clamp(p.vhp / p.vmhp, 0, 1) * 100) : -1, p.upc | 0, p === S.me && S.sst ? [S.sst.k, Math.round(S.sst.tk), Math.round(S.sst.dd), S.sst.rv, (S.rst || {}).k | 0, Math.round((S.rst || {}).tk || 0), Math.round((S.rst || {}).dd || 0), (S.rst || {}).rv | 0] : 0, window.myCust ? window.myCust(p.cls) : 0];
}
function netPres() {
  const base = { fr: 2, code: NET.code, role: NET.role, name: NET.name, cls: NET.cls, wp: myWeapon() };
  if (S.me && S.scr === 'game' && survOn()) base.svl = S.me.svLives | 0;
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
      for (const e of S.en) en.push(e.id, TYPES.indexOf(e.t), r1(e.x), r1(e.y), Math.ceil(e.hp), r1(e.mhp), (e.st | 0) * 1000 + ((r1(e.ang * 57.3) % 360) + 360) % 360, (e.spawnT > 0 ? 1 : 0) | (e.burnT > 0 ? 2 : 0) | (e.slowT > 0 ? 4 : 0) | (e.t === 'shield' && e.shp <= 0 ? 8 : 0) | (e.elite ? 16 : 0) | (e.hid ? 32 : 0));
      base.en = en;
      base.hz = S.hz.flatMap(h => [h.id, r1(h.x), r1(h.y), h.r, r1((h.land - S.time) * 1000), r1(h.sx), r1(h.sy)]);
      let eb = S.eb.slice(-80);
      const pack = l => l.flatMap(b => [b.id, r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), b.k]);
      base.eb = pack(eb);
      { const hb = holdPres(); if (hb) base.hb = hb; }
      if (S.run && S.run.ebs && S.run.ebs.length) base.xb = S.run.ebs;
      if (S.ebWait) base.xw = 1;
      if (S.sv && survOn()) base.sv = [S.run.kills | 0, S.sv.target | 0];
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
    if (S.run.hold) { if (S.hbReq && S.hbReq.length) base.hq = S.hbReq; if (S.hbReady && S.phase === 'door') base.hr = 1; }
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
  m.buf.push({ t: S.time, x, y, aim }); if (m.buf.length > 6) m.buf.shift();
  m.rx = x; m.ry = y;
  if (m.x == null) { m.x = x; m.y = y; }
  m.hp = num(a[3]); m.mhp = Math.max(1, num(a[4])); m.dn = !!(a[5] & 1); m.tankT = a[5] & 4 ? 1 : 0; m.shieldCd = a[5] & 8 ? 0 : 1;
  const pat = num(a[7]); m.up = { front: pat & 3, diag: (pat >> 2) & 3, side: (pat >> 4) & 1, rear: (pat >> 5) & 1, sniper: (pat >> 6) & 1, launcher: (pat >> 7) & 1, dual: (pat >> 8) & 1, giantx: (pat >> 9) & 1, orb: clamp(num(a[8]), 0, 2), drone: clamp(num(a[9]), 0, 2), shield: a[5] & 8 ? 1 : 0 };
  if (m.shots != null && num(a[6]) !== m.shots && !m.dn && !m.tankT) fireVolley({ x: m.rx, y: m.ry, cls: m.cls, up: m.up, wp: m.wp, ride: !!(a[5] & 64) }, aim, false);
  m.shots = num(a[6]);
  m.gear = clamp(num(a[13]) | 0, 0, 2047); m.ult = clamp(num(a[11]), 0, 100); m.look = clamp(num(a[12]) | 0, 0, 11); m.veh = a[5] & 32 ? 'run' : a[5] & 16 ? 'jeep' : m.tankT ? 'tank' : null; m.ride = !!(a[5] & 64); m.prEsc = !!(a[5] & 128); m.prOut = !!(a[5] & 256); m.vp = m.tankT && num(a[14]) >= 0 ? clamp(num(a[14]), 0, 100) : null; m.upc = clamp(num(a[15]) | 0, 0, 16777215); m.cust = clamp(num(a[17]) | 0, 0, 65535); if (Array.isArray(a[16])) m.sst = { k: Math.max(0, num(a[16][0])), tk: Math.max(0, num(a[16][1])), dd: Math.max(0, num(a[16][2])), rv: Math.max(0, num(a[16][3])) }; if (Array.isArray(a[16]) && a[16].length >= 8) m.rst = { k: Math.max(0, num(a[16][4])), tk: Math.max(0, num(a[16][5])), dd: Math.max(0, num(a[16][6])), rv: Math.max(0, num(a[16][7])) };
  reviveRead(pr, m);
  // squadmates' dogs: keep each one and glide it toward where its owner says it is, so it doesn't jump between updates
  const pt = Array.isArray(a[10]) ? a[10].slice(0, 6).filter(Array.isArray).map(q => ({ t: PET_T[q[0] | 0] || 'dog', x: clamp(num(q[1]), 0, W), y: clamp(num(q[2]), -40, H), a: num(q[3]) / 100, st: num(q[4]) & 1, mv: num(q[5]) & 1, shots: num(q[6]) })) : [];
  const old = m.pets || []; m.pets = pt.map((q, i) => { const o = old[i] && old[i].t === q.t ? old[i] : { x: q.x, y: q.y, a: q.a }; o.t = q.t; o.tx = q.x; o.ty = q.y; o.ta = q.a; o.st = q.st; o.mv = q.mv; o.shots = q.shots; return o; });
  if (CLASSES[pr.cls]) m.cls = pr.cls;
  if (WEAPONS[pr.wp]) m.wp = pr.wp;
  m.name = cleanName(pr.name) || m.name;
  if (typeof pr.pk === 'number') m.pk = pr.pk;
  if (typeof pr.svl === 'number') m.svl = pr.svl;
  return m;
}
function hostReadGuest(peer, pr) {
  const m = readMate(peer, pr, false);
  if (!m.inGame) return;
  if (pr.ur && pr.ur !== m.urSeen) { m.urSeen = pr.ur; if (ultReady()) barrage(pr.ut); }
  holdReadGuest(m, pr);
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
  if (pr.hb) holdReadHost(pr.hb);
  if (pr.xb) ebRead(pr.xb);
  if (pr.xw && S.run && S.lastXw !== areaLvl()) { S.lastXw = areaLvl(); toast('Your squad leader is picking a buff for the enemy', 2.2); }
  if (Array.isArray(pr.sv)) { S.svK = pr.sv[0] | 0; S.svT = pr.sv[1] | 0; }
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
    NET.snaps.push({ t: S.time, list }); if (NET.snaps.length > 6) NET.snaps.shift();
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
  const rt = S.time - netDelay(sn);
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
    e.spawnT = s.f & 1 ? .4 : 0; e.burnT = s.f & 2 ? .1 : 0; e.slowT = s.f & 4 ? .1 : 0; if (e.t === 'shield') e.shp = s.f & 8 ? 0 : 1; e.elite = s.f & 16 ? 1 : 0; e.hid = s.f & 32 ? 1 : 0;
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
    const bf = m.buf, rt = S.time - netDelay(bf);
    let a = bf[0], b = bf[bf.length - 1];
    for (let i = 0; i < bf.length - 1; i++) if (bf[i].t <= rt && bf[i + 1].t >= rt) { a = bf[i]; b = bf[i + 1]; break; }
    const k = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
    const nx = lerp(a.x, b.x, k), ny = lerp(a.y, b.y, k);
    if (m.x != null && Math.hypot(nx - m.x, ny - m.y) > .5) m.walk += dt * 10;
    m.x = nx; m.y = ny; m.aim = a.aim + angDiff(a.aim, b.aim) * k; m.orbA += dt * 3.4;
    const sm = 1 - Math.exp(-dt * 9);
    for (const q of m.pets || []) { if (q.tx == null) continue; const d = Math.hypot(q.tx - q.x, q.ty - q.y); if (d > 140) { q.x = q.tx; q.y = q.ty; } else { q.x += (q.tx - q.x) * sm; q.y += (q.ty - q.y) * sm; } q.a += angDiff(q.a, q.ta) * Math.min(1, dt * 12); if (d > 3) q.mv = 1; }
  }
}
// how far behind to draw other phones' things: a little more than the gap between their updates
function netDelay(bf) { if (!bf || bf.length < 2) return .1; const iv = (bf[bf.length - 1].t - bf[0].t) / (bf.length - 1); return clamp(iv * 1.6, .1, .45); }

// handle for automated tests
window.CLASSES = CLASSES; window.CHAPS = CHAPS; window.WEAPONS = WEAPONS; window.paintGround = paintGround; window.dronePos = dronePos;
// re-draw soldier cards once the 3D view is ready
window.addEventListener('r3d-ready', () => { if (S.scr === 'classes') openClasses(); });
window.__FR = { S, NET, UI, startRun, advanceRoom, UP, setPhase, applyPick, simStep, offerPicks, genRoom, EN, CHAPS, WEAPONS, CLASSES, freshMeta, get W() { return W; }, get H() { return H; }, get META() { return META; }, set META(v) { META = v; metaCache = null; }, metaChanged, bankRun, rollItem };
// ===== Build 11: revive, squad ultimate, vehicle rounds, base camp, missions, uniforms, Hold the Line =====

// ---------- vehicle rounds: round 5 of every stage you ride a jeep (odd stages) or a Sherman (even stages) ----------
const vehRound = () => S.run && !S.run.hold && S.run.room === specRoom('veh') && !(S.rm && S.rm.boss) ? ((S.run.stage || 1) % 2 ? 'jeep' : 'tank') : null;
function vehHp() { const c = META.camp || {}; return Math.round((260 + (S.run.chap - 1) * 90) * (1 + .1 * (c.motor || 0)) * (S.run.vet ? 1.1 : 1) * (1 + (metaStats().veh || 0)) * (1 + .4 * ((S.me && S.me.up.motor) || 0)) * (S.me && S.me.cls === 'engineer' ? 1.5 : 1)); }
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
function ultAdd(n) { const p = S.me; if (!p || p.dn) return; const was = p.ult || 0; p.ult = Math.min(100, was + n * (1 + (metaStats().ult || 0)) * (p.cls === 'radioman' ? 1.25 : 1)); if (was < 100 && p.ult >= 100) toast(S.net ? 'Your ultimate meter is full' : ultName(window.myUlt()) + ' ready!', 1.4); }
function ultReady() {
  if (typeof prisonOn === 'function' && prisonOn()) return false;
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
  { id: 'w_combo', n: 'Unlock 3 upgrade combos', k: 'combo', g: 3 },
  { id: 'w_mwin', n: 'Beat 2 whole missions', k: 'mwin', g: 2 },
  { id: 'w_esc', n: 'Break out of the prison yard 2 times', k: 'esc', g: 2 },
  { id: 'w_boss', n: 'Beat 8 bosses', k: 'boss', g: 8 },
  { id: 'w_sq', n: 'Clear 10 stages with a squad', k: 'sqstage', g: 10 }
];
const MS_WEEK_N = 3;
const MS_DAY_PAY = 150, MS_WEEK_PAY = 1000;
function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function weekKey() { const d = new Date(); const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return 'w' + dayKey(m); }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function pickN(list, n, seed) { const a = list.slice(); let h = seed; const out = []; while (out.length < n && a.length) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; out.push(a.splice(h % a.length, 1)[0].id); } return out; }
function msState() {
  const ms = META.ms || (META.ms = {});
  const dk = dayKey(), wk = weekKey();
  if (ms.d !== dk) { ms.d = dk; ms.dl = pickN(MS_DAY, 3, hashStr(dk)); ms.dp = {}; ms.dd = {}; }
  if (ms.w !== wk) { ms.w = wk; ms.wl = pickN(MS_WEEK, MS_WEEK_N, hashStr(wk)); ms.wp = {}; ms.wd = {}; ms.wb = 0; }
  if (ms.wl.length < MS_WEEK_N) { const more = pickN(MS_WEEK.filter(m => !ms.wl.includes(m.id)), MS_WEEK_N - ms.wl.length, hashStr(wk + 'x')); ms.wl = ms.wl.concat(more); }
  return ms;
}
const MS_ALL = Object.fromEntries(MS_DAY.concat(MS_WEEK).map(m => [m.id, m]));
function msBump(k, n) {
  if (S.harness) return;
  const ms = msState(); let changed = false;
  for (const [list, prog, done, pay] of [[ms.dl, ms.dp, ms.dd, MS_DAY_PAY], [ms.wl, ms.wp, ms.wd, MS_WEEK_PAY]]) for (const id of list) {
    const m = MS_ALL[id]; if (m.k !== k || done[id]) continue;
    prog[id] = k === 'holdbest' ? Math.max(prog[id] || 0, n) : (prog[id] || 0) + n; changed = true;
    if (prog[id] >= m.g) { done[id] = 1; META.coins += pay; if (pay === MS_WEEK_PAY) { rollItem(Math.max(1, (S.run && S.run.chap) || 1), 2); pkGive(1); } toast((pay === MS_WEEK_PAY ? 'Weekly challenge done: ' + m.n + ' · +' + pay + ' coins and a supply pack' : 'Mission done: ' + m.n + ' · +' + pay + ' coins'), 2.6);
      if (pay === MS_WEEK_PAY && !ms.wb && ms.wl.every(x => ms.wd[x])) { ms.wb = 1; pkGive(2); setTimeout(() => toast('All weekly challenges done · 2 bonus supply packs!', 2.6), 2700); } sfx('combo'); if (k !== 'coin') msBump('coin', pay); }
  }
  if (changed) { metaCache = null; msSaveT = 1; }
}
let msSaveT = 0;
function msTick(dt) { if (msSaveT > 0) { msSaveT -= dt; if (msSaveT <= 0) saveMeta(); } }
function openMissions() {
  const ms = msState(); saveMeta();
  const row = (id, prog, done, pay) => { const m = MS_ALL[id], v = Math.min(m.g, prog[id] || 0); return `<div class="msn${done[id] ? ' done' : ''}"><b>${m.n}</b><div class="xpbar"><u style="width:${v / m.g * 100}%"></u><span>${done[id] ? 'Done' : v.toLocaleString() + ' / ' + m.g.toLocaleString()}</span></div><small>${done[id] ? 'Paid' : '+' + pay.toLocaleString() + ' coins' + (pay === MS_WEEK_PAY ? ', a Rare item and a supply pack' : '')}</small></div>`; };
  openOv(`<h2>Missions</h2><p class="muted" style="margin:0 0 6px">Daily missions change at midnight. Weekly challenges reset Monday at midnight and each one pays a supply pack. Finish all three for 2 bonus packs.</p>${pkCount() ? `<button class="pkbtn" id="msPk" style="width:100%;margin:4px 0 6px">Open supply packs · ${pkCount()}</button>` : ''}<p style="margin:8px 0 4px;text-align:left"><b>Today</b></p>${ms.dl.map(id => row(id, ms.dp, ms.dd, MS_DAY_PAY)).join('')}<p style="margin:12px 0 4px;text-align:left"><b>Weekly challenges</b>${ms.wb ? ' · bonus paid' : ''}</p>${ms.wl.map(id => row(id, ms.wp, ms.wd, MS_WEEK_PAY)).join('')}<div class="row"><button class="main" id="msOk">Back</button></div>`);
  $('#msOk').onclick = () => { closeOv(); refreshMenu(); };
  const mp = $('#msPk'); if (mp) mp.onclick = () => openPacks(() => openMissions());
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
  return `<table class="board"><tr><th>#</th><th>Squad</th><th>Waves</th><th>Place</th></tr>${b.map((r, i) => `<tr class="${hi === i ? 'hi' : ''}"><td>${i + 1}</td><td>${esc(r.n)}</td><td><b>${r.w}</b>${r.v ? ' V' : ''}</td><td>${esc(CHAPS[r.l - 1] ? CHAPS[r.l - 1].name : '')}</td></tr>`).join('')}</table>`;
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
// Build 26: Hold the Line starts straight away with your soldier and your last place; the briefing can change either
$('#bHold').onclick = () => { audioOn(); UI.clsMode = 'hold'; const ch = clamp(store.get('fr_holdChap') || 1, 1, NCHAP); startRun({ cls: UI.cls, chap: ch, stage: 1, seed: (Math.random() * 1e9) | 0, hold: true, vet: !!(UI.opt && UI.opt.vet) }); };
$('#bCamp').onclick = () => { audioOn(); openCamp(); };
$('#bMis').onclick = () => { audioOn(); openMissions(); };
$('#bLock').onclick = () => { audioOn(); openLocker(); };
$('#ultB').onclick = () => ultPress();
$('#ultB').addEventListener('pointerdown', e => e.stopPropagation());
$('#arUlt').onclick = () => openUltPick();
// ===== Build 14: invasion rounds. Round 7 of every stage is a big scrolling battlefield, three times
// as tall as a normal round, with almost no cover. Take three points in a row from the bottom up:
// each one is guarded, troops pour in from every side while you hold it, trucks drop off squads,
// tanks roll in, and an enemy boss guards the headquarters at the top. =====
const INV_K = 3, INV_PTS = [.8, .5, .17];
const invRound = () => !!(S.run && !S.run.hold && S.run.room === specRoom('inv') && !(S.rm && S.rm.boss));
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
  const rm = { seed, chap, room: S.run ? S.run.room : 7, g: (chap - 1) * 10 + (S.run ? S.run.room : 7), boss: false, obs, cells, inv: true, beach, pts, tall: 1 };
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
  S.cap = { pts: P, i: 0, x: P[0].x, y: P[0].y, r: 52, p: 0, need: 11, done: false, contested: false, bossUp: false };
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
const invFoot = lvl => ['grunt', 'grunt', 'rusher', 'nadier', 'bayo', 'gunner', 'shield', 'pyro', 'officer', 'sapper', 'rkt', 'medicE', 'moto', 'storm', 'smg', 'engr', 'smoke', 'mtn', 'radio'].filter(t => EN[t] && EN[t].from <= lvl + 3);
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
    if (pi === 2) S.spawnQ.push({ t: .6, type: invBossType(), x: pt.x, y: pt.y - 60, hold: 3, mk: .36 });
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
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1), cap = 7 + 3 * (I.n - 1) + Math.min(2, Math.floor(S.run.chap / 4));
  const foot = invFoot(lvl);
  // infantry from every side
  I.infT -= dt;
  if (I.infT <= 0 && S.en.length < cap) {
    I.infT = rnd(6, 8) * (C.bossUp ? 1.6 : 1) / (1 + .25 * (I.n - 1)) / (S.run.vet ? 1.15 : 1);
    const side = [-1, 1, 0][Math.floor(R() * 3)], k = 2 + (R() < .35 + S.run.chap * .02 + (I.n - 1) * .3 ? 1 : 0);
    for (let i = 0; i < k; i++) { const s = invEdgeSpot(side); if (s) S.spawnQ.push({ t: .1 + i * .35, type: foot[Math.floor(R() * foot.length)], x: s.x, y: s.y }); }
  }
  // troop trucks drive in from the sides and drop off a squad
  I.truckT -= dt;
  if (I.truckT <= 0 && S.en.length < cap - 1 && I.trucks < 1 + C.i + Math.min(2, Math.floor(S.run.chap / 4)) + (I.n > 1 ? 1 : 0)) {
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
  const me = S.me; if (me && !me.dn) me.hp = Math.min(me.mhp, me.hp + me.mhp * .3);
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
  if (S.paraDone || S.pr || !S.run || S.run.hold || S.rm.boss || S.rm.inv || S.rm.house || S.phase !== 'fight' || (S.fightT || 0) < 7) return;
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
// ===== Build 14: more kinds of rounds. Every stage now mixes them up:
// round 3 clears a dark house room by room, round 4 is a sabotage raid (odd stages) or a supply
// convoy escort (even stages), round 5 rides a vehicle, round 7 is the invasion, round 10 the boss.
// Short cutscenes with a quick-time tap pop up now and then. =====
// Build 26: special rounds land on a random round of each stage (never round 1, never the boss), once each
const SPEC_CACHE = {};
function specRoom(kind) {
  if (!S.run) return -1;
  const st = S.run.stage || 1, key = S.run.seed + ':' + S.run.chap + ':' + st;
  let sch = SPEC_CACHE[key];
  if (!sch) {
    const r = rng((S.run.seed | 0) * 31 + S.run.chap * 977 + st * 7919 + 13), slots = [2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const kinds = ['house', 'mission', 'veh', 'inv', 'drive']; if (st === 3 && !S.run.war && !CHAPS[S.run.chap - 1].final) kinds.push('prison');
    sch = {}; kinds.forEach((k, i) => sch[k] = slots[i]); SPEC_CACHE[key] = sch;
  }
  return sch[kind] == null ? -1 : sch[kind];
}
const houseRound = () => !!(S.run && !S.run.hold && S.run.room === specRoom('house'));
const sabRound = () => !!(S.run && !S.run.hold && S.run.room === specRoom('mission') && (S.run.stage || 1) % 2 === 1);
const escRound = () => !!(S.run && !S.run.hold && S.run.room === specRoom('mission') && (S.run.stage || 1) % 2 === 0);
const ESC_K = 2;
function modeArena() { if (invRound()) setArenaTall(INV_K); else if (escRound()) setArenaTall(ESC_K); else if (driveRound()) setArenaTall(DRV_K); else if (prisonRound()) prisonArena(); else if (S.run && S.run.hold) holdArena(); else if (survOn()) setArenaBig(1400, 2000); }

// ---------- house clearing: dark rooms off a long hallway, enemies waiting inside ----------
function genHouseRoom(seed, chap) {
  // Build 37: every house is laid out differently. The hallway can sit left or right of center, each side has its own
  // number of rooms at uneven sizes, a wide side can be split into back rooms, and the furniture moves around.
  for (let attempt = 0; attempt < 24; attempt++) {
    const r = rng(seed * 13 + chap * 211 + attempt * 97 + 3), ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const mid = Math.round((GCOLS - 1) / 2), last = GROWS - 1, cells = Array.from({ length: GROWS }, () => Array(GCOLS).fill(0));
    const maxShift = Math.max(0, Math.floor((GCOLS - 13) / 2) + 1), shift = ri(-maxShift, maxShift);
    const wl = mid - 2 + shift, wr = mid + 2 + shift, top = ri(2, 3), bot = last - 3;
    const zones = [];
    const furnish = (c0, c1, r0, r1) => { const n = ri(1, 3); for (let k = 0; k < n; k++) { const fc = ri(c0, c1), fr = ri(r0, r1); if (fc > c0 && fc < c1 && fr > r0 && fr <= r1 && cells[fr][fc] === 0) cells[fr][fc] = r() < .7 ? 2 : 1; } };
    for (const side of [-1, 1]) {
      const wc = side < 0 ? wl : wr, c0 = side < 0 ? 0 : wr + 1, c1 = side < 0 ? wl - 1 : GCOLS - 1, width = c1 - c0 + 1;
      if (width < 2) continue;
      for (let rw = top; rw <= bot; rw++) cells[rw][wc] = 5;
      const span = bot - top + 1, nR = Math.max(2, Math.min(ri(2, 4) + (GROWS > 22 ? 1 : 0), Math.floor(span / 3)));
      // uneven room heights, at least 3 rows each
      const cuts = [top]; let left = span;
      for (let i = 0; i < nR - 1; i++) { const remain = nR - i, h = Math.max(3, Math.min(left - 3 * (remain - 1), ri(3, Math.ceil(left / remain) + 2))); cuts.push(cuts[cuts.length - 1] + h); left -= h; }
      cuts.push(bot + 1);
      const split = width >= 5 && r() < .4, sc = side < 0 ? c0 + Math.floor(width / 2) - 1 : c0 + Math.ceil(width / 2);
      for (let i = 0; i < nR; i++) {
        const r0 = cuts[i], r1 = cuts[i + 1] - 1;
        if (i > 0) { for (let c = c0; c <= c1; c++) cells[r0][c] = 5; if (r() < .45) cells[r0][ri(c0, c1)] = 0; }
        const y0 = r0 + (i > 0 ? 1 : 0);
        // a doorway from the hallway into this room
        const dr = Math.min(r1, y0 + Math.floor(r() * Math.max(1, r1 - y0 + 1)));
        cells[dr][wc] = 0; if (dr + 1 <= r1 && r() < .6) cells[dr + 1][wc] = 0;
        if (split && r1 - y0 >= 1) {
          // a back room behind this one, through its own doorway
          for (let rw = y0; rw <= r1; rw++) cells[rw][sc] = 5;
          cells[ri(y0, r1)][sc] = 0;
          const near0 = side < 0 ? sc + 1 : c0, near1 = side < 0 ? c1 : sc - 1, far0 = side < 0 ? c0 : sc + 1, far1 = side < 0 ? sc - 1 : c1;
          furnish(near0, near1, y0, r1); furnish(far0, far1, y0, r1);
          zones.push({ x0: GX0 + near0 * GC, x1: GX0 + (near1 + 1) * GC, y0: GY0 + y0 * GC, y1: GY0 + (r1 + 1) * GC });
          zones.push({ x0: GX0 + far0 * GC, x1: GX0 + (far1 + 1) * GC, y0: GY0 + y0 * GC, y1: GY0 + (r1 + 1) * GC });
        } else {
          furnish(c0, c1, y0, r1);
          zones.push({ x0: GX0 + c0 * GC, x1: GX0 + (c1 + 1) * GC, y0: GY0 + y0 * GC, y1: GY0 + (r1 + 1) * GC });
        }
      }
    }
    // sometimes something left in the hallway to work around
    if (r() < .5) { const hr = ri(top + 4, bot - 2), hc = ri(wl + 1, wr - 1); if (cells[hr][hc] === 0 && hc !== wl + 2) cells[hr][hc] = 2; }
    // the far end of the hallway is a room of its own
    zones.push({ x0: GX0 + (wl + 1) * GC, x1: GX0 + wr * GC, y0: GY0 + top * GC, y1: GY0 + (top + 4) * GC });
    const obs = [];
    for (let rw = 0; rw < GROWS; rw++) for (let c = 0; c < GCOLS; c++) if (cells[rw][c]) obs.push({ x: GX0 + c * GC, y: GY0 + rw * GC, w: GC, h: GC, k: cells[rw][c] });
    const rm = { seed, chap, room: S.run ? S.run.room : 3, g: (chap - 1) * 10 + (S.run ? S.run.room : 3), boss: false, obs, cells, house: true, zones };
    buildNav(rm);
    const dist = bfs(rm, [navCell(SPAWN.x, SPAWN.y)]);
    let ok = dist[navCell(CXA, 48)] < 1e9 && Math.abs(CXA - (GX0 + (wl + 2.5) * GC)) < GC * 4;
    for (const z of zones) if (dist[navCell((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2)] >= 1e9 && !rm.block[navCell((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2)]) ok = false;
    if (ok) return rm;
  }
  return genRoom(seed, chap, 3);
}
function housePlan(n) {
  const lvl = Math.min(22, (S.run.chap - 1) * 6 + Math.floor(stg()) + 1 + 1);
  const pool = ['grunt', 'grunt', 'rusher', 'raider', 'bayo', 'gunner', 'shield', 'sniper', 'pyro', 'officer', 'medicE', 'sapper', 'smgE', 'smgE', 'dogh', 'heavy'].filter(t => EN[t].from <= lvl + 2);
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
  escSetup(); driveSetup(); prisonSetup(); survSetup(); ebMaybe();
}
function modeTick(dt) { ebTick(); sabTick(); escTick(dt); drvTick(dt); prisonTick(dt); survTick(dt); }
const modeBlocksClear = () => !!S.ebWait || !!(S.esc && !S.esc.done) || drvBlocks() || prisonBlocks() || survOn();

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
  S.run.xp = (S.run.xp || 0) + (boss ? 30 : (2 + (EN[e.t].cost || 1)) * (e.elite ? 3 : 1)) * (S.me && S.me.up.fieldpro ? 1 + .25 * S.me.up.fieldpro : 1) * ebPay();
  if (e.t === 'mule' && S.me && !S.me.dn) { S.me.hp = Math.min(S.me.mhp, S.me.hp + S.me.mhp * .15); addNum(e.x, e.y - 20, 'Supplies!', '#ffd65a', true); }
  const n = e.t === 'mule' ? 14 : boss ? 14 : ((EN[e.t].cost || 1) + (R() < .5 ? 1 : 0)) * (e.elite ? 3 : 1);
  const v = Math.max(1, Math.round((boss ? 3 : 1) * (1 + (S.run.chap - 1) * .25) * (1 + (m.coin || 0)) * (S.me && S.me.cls === 'lucky' ? 1.5 : 1) * (S.me && S.me.up.coinmag ? 1 + .4 * S.me.up.coinmag : 1) * ebPay() * (S.me ? 1 + (ascSum(S.me.cls).coin || 0) : 1)));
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
  return `<button class="it r${it.r}${AR.sel === it.u ? ' sel' : ''}" data-u="${it.u}" style="--rc:${c}"><i class="ic" data-t="${it.t}"></i><span class="lv">Lv ${it.lv}</span>${eqSlot ? '' : `<b>${g.n}</b>`}${it.lk ? '<em class="lkb">🔒</em>' : ''}${up ? '<em class="upa" title="Can upgrade">▲</em>' : !eqSlot && it.nw ? '<em class="nw">New</em>' : !eqSlot && betterThanWorn(it) ? '<em class="bt">▲</em>' : ''}</button>`;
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
  const eqU = new Set(Object.values(META.eq)), same = META.inv.filter(i => i.t === it.t && i.r === it.r && i.u !== it.u && !i.lk && !eqU.has(i.u)); // Build 30: locked and worn gear is never used up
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
    ${on || it.lk || META.inv.length <= 1 ? '' : `<button class="ghost" id="aSell">Sell <span>🪙 ${sellVal(it)}</span></button>`}
    <button class="ghost lkt" id="aLk">${it.lk ? '🔓 Unlock' : '🔒 Lock'}</button></div>
    ${it.lk ? '<p class="muted lkn">Locked: it can\'t be sold or used up in a merge. It can still be the one that levels up.</p>' : ''}`;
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
  q('#aLk').onclick = () => { if (it.lk) delete it.lk; else it.lk = 1; metaChanged(); sfx('tick'); drawArmory(); };
  if (q('#aSell')) q('#aSell').onclick = () => { if (it.lk) return; META.coins += sellVal(it); META.inv = META.inv.filter(i => i !== it); AR.sel = null; metaChanged(); sfx('coin'); drawArmory(); };
}
// Build 30: Auto merge. Merges every set of 3 matching items, over and over, up the rarities.
// Locked and worn gear is never used up; if one of the 3 is worn or locked, that one is the one that levels up.
function autoMergePlan() {
  const eqU = new Set(Object.values(META.eq)), inv = META.inv.map(i => ({ ...i })), steps = [];
  for (let guard = 0; guard < 500; guard++) {
    let did = false;
    const groups = {}; for (const i of inv) if (i.r < 4 && GEAR[i.t]) (groups[i.t + ':' + i.r] = groups[i.t + ':' + i.r] || []).push(i);
    for (const k in groups) {
      const g = groups[k]; const food = g.filter(i => !i.lk && !eqU.has(i.u)).sort((a, b) => a.lv - b.lv);
      const keep = g.filter(i => i.lk || eqU.has(i.u)).sort((a, b) => (eqU.has(b.u) - eqU.has(a.u)) || b.lv - a.lv);
      let tgt, eat;
      if (keep.length && food.length >= 2) { tgt = keep[0]; eat = food.slice(0, 2); }
      else if (food.length >= 3) { const f = food.slice(0, 3).sort((a, b) => b.lv - a.lv); tgt = f[0]; eat = f.slice(1); }
      else continue;
      for (const e of eat) inv.splice(inv.indexOf(e), 1);
      tgt.r++; tgt.lv = Math.max(tgt.lv, ...eat.map(e => e.lv)); steps.push({ t: tgt.t, r: tgt.r }); did = true; break;
    }
    if (!did) break;
  }
  return { inv, steps };
}
function autoMerge() {
  const b = $('#arAuto'), pl = autoMergePlan();
  if (!pl.steps.length) { toast('Nothing to merge. You need 3 of the same item and rarity.', 2.2); return; }
  if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = `Merge ${pl.steps.length} set${pl.steps.length > 1 ? 's' : ''}? Tap again`; clearTimeout(b._t); b._t = setTimeout(() => { delete b.dataset.arm; b.textContent = '⚡ Auto merge'; }, 3500); return; }
  delete b.dataset.arm; clearTimeout(b._t); b.textContent = '⚡ Auto merge';
  const live = new Map(META.inv.map(i => [i.u, i])); const keepU = new Set(pl.inv.map(i => i.u));
  for (const i of pl.inv) { const o = live.get(i.u); if (o) { o.r = i.r; o.lv = i.lv; } }
  META.inv = META.inv.filter(i => keepU.has(i.u)); for (const k in META.eq) if (!keepU.has(META.eq[k])) delete META.eq[k];
  metaChanged(); sfx('door');
  const top = pl.steps.reduce((a, s) => s.r > a.r ? s : a, pl.steps[0]);
  toast(`Merged ${pl.steps.length} set${pl.steps.length > 1 ? 's' : ''}. Best: ${RAR[top.r].n} ${GEAR[top.t].n}`, 2.6); AR.sel = null; drawArmory();
}
$('#arAuto').onclick = () => { audioOn(); autoMerge(); };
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
// ===== Build 13.2: the owner's "reset everyone's progress" button. The owner writes a reset time
// to shared storage that only the owner can change; every phone compares it with the last reset it
// applied and, if it's newer, wipes its own rank, coins, gear, skills, missions and saved runs. =====
const ADMIN = { db: null, user: null, epoch: 0, owner: false, pending: false };
const RESET_KEYS = ['fr_meta', 'fr_prog', 'fr_save', 'fr_ck', 'fr_hold', 'fr_sqsave'];
function resetSeen() { return +(store.get('fr_rs') || 0); }
function applyResetIfNeeded() {
  if (!ADMIN.epoch || ADMIN.epoch <= resetSeen()) return;
  // a brand-new player has nothing to wipe: just remember this reset
  if (!store.get('fr_meta') && !store.get('fr_prog')) { store.set('fr_rs', ADMIN.epoch); return; }
  if (S.scr === 'game' && S.run) { ADMIN.pending = true; return; } // finish the fight first; wipe on the way back to the menu
  META = freshMeta(); metaCache = null;
  for (const k of RESET_KEYS) store.del(k);
  saveMeta(); store.set('fr_rs', ADMIN.epoch);
  toast('Progress was reset by the game owner', 2.4);
  try { go('menu'); } catch (e) { }
  setTimeout(() => { try { location.reload(); } catch (e) { } }, 600);
}
async function adminInit() {
  try {
    const cl = window.claude; if (!cl || !cl.use) return;
    const [db, user] = await Promise.all([cl.use('db'), cl.use('user')]);
    ADMIN.db = db; ADMIN.user = user;
    if (user) { try { ADMIN.owner = !!(await user.isOwner()); } catch (e) { ADMIN.owner = false; } }
    const btn = $('#bReset'); if (btn) btn.style.display = ADMIN.owner && db ? '' : 'none';
    if (!db) return;
    db.doc('admin/reset').onSnapshot(snap => {
      if (!snap || !snap.exists) return;
      const d = snap.data() || {}, ep = +d.epoch || 0;
      if (ep > ADMIN.epoch) { ADMIN.epoch = ep; applyResetIfNeeded(); }
    }, () => { });
  } catch (e) { }
}
function openResetAll() {
  if (!ADMIN.owner || !ADMIN.db) return;
  openOv(`<h2>Reset everyone's progress?</h2>
    <p class="muted" style="text-align:left">This wipes rank, coins, gear, skills, missions and saved runs for every player, you included. Each phone resets the next time it opens the game, or when it's back on the menu. It can't be undone.</p>
    <p style="text-align:left;margin:10px 0 6px">Type <b>RESET</b> to confirm:</p>
    <input id="rsIn" autocomplete="off" autocapitalize="characters" style="width:100%;font-size:20px;padding:10px;border-radius:10px;border:2px solid #0006;background:#0003;color:#fff">
    <div class="two" style="margin-top:12px"><button id="rsNo">Cancel</button><button id="rsGo" class="danger" disabled>Reset everyone</button></div>`);
  const inp = $('#rsIn'), go = $('#rsGo');
  inp.oninput = () => { go.disabled = inp.value.trim().toUpperCase() !== 'RESET'; };
  $('#rsNo').onclick = () => closeOv();
  go.onclick = async () => {
    if (inp.value.trim().toUpperCase() !== 'RESET') return;
    go.disabled = true; go.textContent = 'Resetting…';
    try { await ADMIN.db.doc('admin/reset').set({ epoch: Date.now() }); closeOv(); toast('Reset sent. Everyone starts over', 2.4); }
    catch (e) { go.disabled = false; go.textContent = 'Reset everyone'; toast('The reset did not go through. Try again', 2.4); }
  };
}
(function () {
  const b = $('#bReset'); if (b) b.onclick = openResetAll;
  setTimeout(adminInit, 300);
  // pick up a reset that came in during a run once you're back on the menu
  setInterval(() => { if (ADMIN.pending && S.scr !== 'game') { ADMIN.pending = false; applyResetIfNeeded(); } }, 1500);
})();
// ===== Build 14.1: lifetime stat tracker, kept with your profile (so the owner's reset clears it too) =====
function ST() { if (!META.stats || typeof META.stats !== 'object') META.stats = { by: {}, cls: {}, wp: {} }; const s = META.stats; s.by = s.by || {}; s.cls = s.cls || {}; s.wp = s.wp || {}; return s; }
function statAdd(k, n) { if (S.harness) return; const s = ST(); s[k] = (s[k] || 0) + (n == null ? 1 : n); }
function statKill(e) { if (S.harness || !e) return; const s = ST(); s.kills = (s.kills || 0) + 1; s.by[e.t] = (s.by[e.t] || 0) + 1; if (EN[e.t] && EN[e.t].boss) s.bosses = (s.bosses || 0) + 1; if (e.elite) s.elites = (s.elites || 0) + 1; }
function statRunEnd(win) {
  if (S.harness || !S.run) return; const s = ST(), r = S.run;
  if (r.hold) { s.holds = (s.holds || 0) + 1; s.bestHold = Math.max(s.bestHold || 0, Math.max(0, holdWaves())); }
  else { s.missions = (s.missions || 0) + 1; if (win) s.wins = (s.wins || 0) + 1; if (win && r.vet) s.vetWins = (s.vetWins || 0) + 1; if (S.net) s.squad = (s.squad || 0) + 1; }
  s.cls[r.cls] = (s.cls[r.cls] || 0) + 1; const w = myWeapon(); s.wp[w] = (s.wp[w] || 0) + 1;
  s.mins = (s.mins || 0) + Math.max(1, Math.round((Date.now() - r.t0) / 60000));
  if (!r.hold) s.furthest = Math.max(s.furthest || 0, (r.chap - 1) * 10 + (r.stage || 1));
  if (S.me) s.picks = (s.picks || 0) + S.me.picks.length;
  saveMeta();
}
const fmtN = n => { n = Math.round(n || 0); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : n.toLocaleString(); };
function openStats(inGame) {
  const s = ST(), m = s.missions || 0, w = s.wins || 0, R = S.rst || {}, live = inGame && S.run && S.scr === 'game';
  const top = (o, k) => { const e = Object.entries(o).sort((a, b) => b[1] - a[1])[0]; return e ? k(e[0]) + ' · ' + e[1] : 'None yet'; };
  const favCls = top(s.cls, id => (CLASSES[id] || {}).name || id), favWp = top(s.wp, id => (WEAPONS[id] || {}).name || id);
  const fur = s.furthest ? 'Mission ' + Math.min(NCHAP, Math.ceil(s.furthest / 10)) + ', stage ' + (((s.furthest - 1) % 10) + 1) : 'None yet';
  const cell = (n, l) => `<div class="stc"><b>${esc(String(n))}</b><span>${esc(l)}</span></div>`;
  const kills = Object.entries(s.by).sort((a, b) => b[1] - a[1]).slice(0, 8);
  openOv(`<h2>${live ? 'Stats' : 'Your stats'}</h2>
    ${live ? `<h3>This run · ${S.run.hold ? 'Hold the Line' : 'Mission ' + S.run.chap + ', stage ' + (S.run.stage || 1) + ', round ' + S.run.room}</h3><div class="stgrid">${cell(fmtN(R.k), 'Enemies down')}${cell(fmtN(R.dd), 'Damage dealt')}${cell(fmtN(R.tk), 'Damage taken')}${cell(S.me ? S.me.picks.length : 0, 'Upgrades')}</div><h3>All time</h3>` : ''}
    <div class="stgrid">${cell(fmtN(w) + ' / ' + fmtN(m), 'Missions won')}${cell(m ? Math.round(w / m * 100) + '%' : '—', 'Win rate')}${cell(fmtN(s.kills), 'Enemies down')}${cell(fmtN(s.bosses), 'Bosses beaten')}
    ${cell(fmtN(s.dmg), 'Damage dealt')}${cell(fmtN(s.taken), 'Damage taken')}${cell(fmtN(s.rounds), 'Rounds cleared')}${cell(fmtN(s.downs), 'Times down')}</div>
    <h3>Missions</h3><div class="stgrid">${cell(fmtN(s.invasions), 'Invasions won')}${cell(fmtN(s.points), 'Points captured')}${cell(fmtN(s.houses), 'Houses cleared')}${cell(fmtN(s.sabotages), 'Gun raids')}
    ${cell(fmtN(s.convoys), 'Convoys delivered')}${cell(fmtN(s.vehicles), 'Vehicle rounds')}${cell(fmtN(s.revives), 'Squad revives')}${cell(fmtN(s.mvps), 'Stage MVPs')}</div>
    <h3>Records</h3><p class="stl"><b>Furthest:</b> ${esc(fur)}<br><b>Veteran wins:</b> ${fmtN(s.vetWins)}<br><b>Best Hold the Line:</b> ${fmtN(s.bestHold)} waves<br><b>Squad missions:</b> ${fmtN(s.squad)}<br><b>Elites down:</b> ${fmtN(s.elites)}<br><b>Best kill streak:</b> ${fmtN(s.bestStreak)}<br><b>Commanders' tactics:</b> ${(() => { const B = META.brain; return B && B.n ? 'they have studied ' + B.n + ' of your fights' : 'they have not seen you fight yet'; })()}<br><b>Coins earned:</b> ${fmtN(s.coins)}<br><b>Time in the field:</b> ${fmtN(s.mins)} min</p>
    <h3>Favorites</h3><p class="stl"><b>Soldier:</b> ${esc(favCls)}<br><b>Gun:</b> ${esc(favWp)}</p>
    <h3>Most enemies down</h3><p class="stl">${kills.length ? kills.map(([t, n]) => esc((EN[t] || {}).name || t) + ' · ' + fmtN(n)).join('<br>') : 'None yet'}</p>
    <div class="row"><button class="main" id="stClose">Close</button></div>`);
  $('#stClose').onclick = () => { closeOv(); if (live && S.scr === 'game') $('#pauseB').click(); };
}
(function () { const b = $('#bStats'); if (b) b.onclick = () => { audioOn(); openStats(); }; })();

// ---------- mission recap on the end screen: your run, and in a squad everyone's, with the mission MVP ----------
function recapHtml() {
  const me = { name: (NET && NET.name) || 'You', me: true, s: S.rst || { k: 0, tk: 0, dd: 0, rv: 0 } }, list = [me];
  for (const m of S.mates.values()) if (m.inGame) list.push({ name: m.name || 'Player', s: m.rst || m.sst || { k: 0, tk: 0, dd: 0, rv: 0 } });
  const solo = list.length === 1, score = p => p.s.k * 10 + p.s.dd / 40 - p.s.tk / 15 + p.s.rv * 45, mvp = list.reduce((a, b) => score(b) > score(a) ? b : a);
  const nm = p => solo ? 'You' : esc(p.name) + (p.me ? ' (you)' : '');
  return `<h3>Mission recap</h3>${solo ? '' : `<div class="mvp" style="margin:4px auto 8px"><span>MISSION MVP</span><b>${nm(mvp)}</b></div>`}
    <table class="sttab"><tr><th></th><th>Kills</th><th>Dealt</th><th>Taken</th>${solo ? '' : '<th>Revives</th>'}</tr>${list.map(p => `<tr${p === mvp && !solo ? ' class="top"' : ''}><td>${nm(p)}</td><td>${fmtN(p.s.k)}</td><td>${fmtN(p.s.dd)}</td><td>${fmtN(p.s.tk)}</td>${solo ? '' : `<td>${fmtN(p.s.rv)}</td>`}</tr>`).join('')}</table>`;
}
// ---------- stage MVP: after every stage boss, the squad's awards for that stage ----------
function showMvp() {
  setTimeout(() => {
    if (S.phase !== 'pick' || UI.ov) { setTimeout(maybePick, 60); return; }
    const me = S.me, list = [{ name: (NET && NET.name) || myName() || 'You', me: true, s: S.sst || { k: 0, tk: 0, dd: 0, rv: 0 } }];
    for (const m of S.mates.values()) if (m.inGame) list.push({ name: m.name || 'Player', s: m.sst || { k: 0, tk: 0, dd: 0, rv: 0 } });
    const best = (f, lo) => list.reduce((a, b) => (lo ? f(b) < f(a) : f(b) > f(a)) ? b : a);
    const score = p => p.s.k * 10 + p.s.dd / 40 - p.s.tk / 15 + p.s.rv * 45;
    const mvp = best(score), solo = list.length === 1;
    if (mvp.me) statAdd('mvps');
    const aw = [['Most kills', best(p => p.s.k), p => fmtN(p.s.k) + ' kills'], ['Least damage taken', best(p => p.s.tk, true), p => fmtN(p.s.tk) + ' taken'], ['Most damage', best(p => p.s.dd), p => fmtN(p.s.dd) + ' dealt']];
    if (list.some(p => p.s.rv > 0)) aw.push(['Most revives', best(p => p.s.rv), p => fmtN(p.s.rv) + ' revives']);
    const nm = p => esc(p.name) + (p.me && !solo ? ' (you)' : '');
    openOv(`<h2>Stage ${S.run.chap}-${S.run.stage || 1} clear!</h2>
      <div class="mvp"><span>MVP</span><b>${solo ? 'You' : nm(mvp)}</b></div>
      ${solo ? '' : `<div class="awards">${aw.map(([t, p, v]) => `<div><span>${t}</span><b>${nm(p)}</b><em>${v(p)}</em></div>`).join('')}</div>`}
      <table class="sttab"><tr><th></th><th>Kills</th><th>Dealt</th><th>Taken</th>${list.length > 1 ? '<th>Revives</th>' : ''}</tr>${list.map(p => `<tr${p === mvp ? ' class="top"' : ''}><td>${solo ? 'You' : nm(p)}</td><td>${fmtN(p.s.k)}</td><td>${fmtN(p.s.dd)}</td><td>${fmtN(p.s.tk)}</td>${list.length > 1 ? `<td>${fmtN(p.s.rv)}</td>` : ''}</tr>`).join('')}</table>
      <div class="row"><button class="main" id="mvpGo">Continue</button></div>`);
    sfx('stageclr');
    let left = 8; const go = () => { clearTimeout(UI.mvpT); if (!$('#mvpGo')) return; closeOv(); setTimeout(maybePick, 60); };
    const tick = () => { const b = $('#mvpGo'); if (!b) return; if (--left <= 0) return go(); b.textContent = 'Continue (' + left + ')'; UI.mvpT = setTimeout(tick, 1000); };
    $('#mvpGo').onclick = go; UI.mvpT = setTimeout(tick, 1000);
    if (S.bot) setTimeout(go, 200);
  }, 700);
}

// ---------- the upgrades you've picked this run ----------
function openRunUps() {
  const p = S.me; if (!p) return;
  const cnt = {}; for (const id of p.picks) cnt[id] = (cnt[id] || 0) + 1;
  const ids = Object.keys(cnt);
  openOv(`<h2>Your upgrades</h2><p class="muted">${p.picks.length} pick${p.picks.length === 1 ? '' : 's'} this run</p>
    <div class="picks runups">${ids.length ? ids.map(id => { const u = UP[id] || { n: id, d: '' }; return `<div class="pk"><canvas data-up="${id}"></canvas><div><b>${esc(u.n)}${cnt[id] > 1 ? ' ×' + cnt[id] : ''}</b><span>${u.tag && STY_N[u.tag] ? `<em style="color:${STY_C[u.tag] || '#fff'}">${STY_N[u.tag]}</em> · ` : ''}${esc(u.d)}</span></div></div>`; }).join('') : '<p class="muted">No upgrades yet. You pick one every 3 rounds and after each stage boss.</p>'}</div>
    <div class="row"><button class="main" id="ruClose">Back</button></div>`);
  document.querySelectorAll('.runups canvas').forEach(c => upIcon(c, c.dataset.up));
  $('#ruClose').onclick = () => { closeOv(); if (S.scr === 'game') $('#pauseB').click(); };
}
// ===== Build 16: Breakout run. Round 8 of every stage one squadmate drives an open truck up a long road =====
// The others ride in the back and shoot. Solo (or a squad of two) gets an extra machine gunner in the bed.
const DRV_K = 3;
const driveRound = () => !!(S.run && !S.run.hold && S.run.room === specRoom('drive'));
const DRV_SEATS = [[-6, -3], [6, -14], [0, -24]];   // [sideways, forward] in pixels, truck facing forward
// who drives: Build 35 picks one squadmate at random each breakout run (the same pick on every phone), skipping anyone who left
function drvOrder() { if (!S.net) return [null]; const r = NET.run || {}; return [S.net === 'host' ? NET.myPeer : r.host, ...(r.seats || []).filter(Boolean)]; }
function drvHere(pid) { if (!S.net) return true; if (pid === NET.myPeer) return true; const m = S.mates.get(pid); return !!(m && m.inGame); }
function drvPeer() { const o = drvOrder(), k = Math.floor(rng((S.run.seed | 0) * 13 + (S.run.stage || 1) * 7919 + S.run.chap * 31 + 5)() * o.length); for (let i = 0; i < o.length; i++) { const pid = o[(k + i) % o.length]; if (pid !== undefined && drvHere(pid)) return pid; } return S.net ? NET.myPeer : null; }
const iDrive = () => !S.net || drvPeer() === NET.myPeer;
// riders in seat order: everyone here but the driver
function drvRiders() { if (!S.net) return []; const d = drvPeer(); return drvOrder().filter(pid => pid !== undefined && pid !== d && drvHere(pid)); }
// the truck as this phone sees it: my own if I drive, otherwise the driver's position
function drvTruck() {
  const D = S.drv; if (!D) return null;
  if (iDrive()) { const p = S.me; return p && p.veh === 'run' ? { x: p.x, y: p.y, h: p.hull, mv: p.moving, vp: p.vmhp ? p.vhp / p.vmhp : 1 } : null; }
  const m = S.mates.get(drvPeer()); if (!(m && m.inGame && m.veh === 'run' && m.x != null)) return null;
  // Build 36: a squadmate's smoothed position lags a moment behind, so right after the round starts it still shows where they stood
  // at the last gate. Don't trust it until the truck shows up at the start of the road (or a few seconds have passed).
  if (!D.tok) { if (m.y < H * .55 && S.time - (D.t0 || 0) < 3) return null; D.tok = true; }
  return { x: m.x, y: m.y, h: m.aim, mv: true, vp: m.vp != null ? m.vp / 100 : 1 };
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
  S.drv = { mhp, mines, done: false, wreck: false, seen: false, park: null, t0: S.time, tok: false, npcCd: 0, npcA: -Math.PI / 2, npcShots: 0 };
  setTimeout(() => toast(iDrive() ? 'Breakout run! You drive' : 'Breakout run! Stick aims, FIRE shoots', 2.8), 60);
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
  } else if (D.seen && D.last && D.last.y <= DOOR_Y + 220 && !D.park) D.park = { x: D.last.x, y: D.last.y, h: D.last.h };
}
// the host: keep the ambush coming and decide when the run is over
function drvTick(dt) {
  const D = S.drv; if (!D || D.done || D.wreck) return;
  const T = drvTruck();
  if (!T) {
    if (D.park || (D.seen && D.last && D.last.y <= DOOR_Y + 220)) { drvDone(); return; } // Build 35: a squadmate driver who parked counts even if the last update came a little early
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
    if (lvl >= 4 && R() < .35) S.spawnQ.push({ t: .6, type: lvl >= 11 && R() < .3 ? 'kubel' : lvl >= 9 && R() < .4 ? 'acar' : 'moto', x: CXA + rnd(-60, 60), y: clamp(T.y + rnd(260, 360), DOOR_Y + 60, H - 40) });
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

// ---------- Build 35: riders man a machine gun mounted on the truck ----------
// it fires with every upgrade you've picked up; aim with the stick, hold the Fire button on the right
const DRV_LMG = { name: 'Truck machine gun', model: 'bar', dmg: 10, rate: 8, bs: 520, life: 1.3, spread: .04 };
IN.fire = false;
function rideGun(p, dt, st) {
  let want = null;
  if (S.bot) { const t = S.phase === 'fight' ? nearestEnemy(p.x, p.y, 640, true) : null; if (t) want = Math.atan2(t.y - p.y, t.x - p.x); }
  else { const v = inputVec(); if (v.m > .2) want = Math.atan2(v.y, v.x); }
  if (want != null) p.aim += angDiff(p.aim, want) * Math.min(1, dt * 16);
  const fire = S.phase === 'fight' && (S.bot ? want != null && Math.abs(angDiff(p.aim, want)) < .3 : IN.fire || IN.keys[' ']);
  if (fire && p.fireCd <= 0) { fireVolley(p, p.aim, true); p.shots++; p.fireCd = Math.max(p.fireCd + 1 / st.rate, -.05); }
}
(function rideFireBtn() {
  const b = document.createElement('button'); b.id = 'fireB'; b.textContent = 'FIRE'; document.body.appendChild(b);
  const on = e => { e.preventDefault(); e.stopPropagation(); IN.fire = true; b.classList.add('dn'); try { b.setPointerCapture(e.pointerId); } catch (_) { } };
  const off = e => { IN.fire = false; b.classList.remove('dn'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
  setInterval(() => { const show = S.scr === 'game' && S.me && S.me.ride && !S.me.dn && S.phase === 'fight'; b.classList.toggle('on', !!show); document.body.classList.toggle('rideOn', !!show); if (!show && IN.fire) off(); }, 150);
})();
// ===== Build 16: Friends. Everyone with the game open shows up here; add friends, see what they're doing,
// invite them to your squad or join theirs. Invites ride on presence, so every viewer can send them. =====
const GAME_URL = '';
const FR = { ns: null, uid: null, peers: [], inv: new Map(), seen: new Set(), pend: null, lastPub: '', on: false };
const frList = () => { const l = store.get('fr_friends'); return Array.isArray(l) ? l.filter(f => f && typeof f.id === 'string').slice(0, 60) : []; };
const frSave = l => store.set('fr_friends', l.slice(0, 60));
const frIsFriend = id => frList().some(f => f.id === id);
const frName = () => cleanName(store.get('fr_name') || (function () { try { return localStorage.getItem('fr_name'); } catch (e) { return ''; } })()) || 'Player';
async function frInit() {
  const ns = await roomNS(); if (!ns || typeof ns.presence !== 'function' || typeof ns.onPeers !== 'function') return;
  FR.ns = ns;
  if (typeof ns.friendCode === 'function') { FR.gh = true; FR.code = ns.friendCode(); FR.uid = 'g' + FR.code; }
  try { const u = window.claude && window.claude.use ? await window.claude.use('user') : null; if (u && typeof u.id === 'function') FR.uid = String(await u.id() || '') || null; } catch (e) { }
  if (!FR.uid) { FR.uid = store.get('fr_pid'); if (!FR.uid) { FR.uid = 'l' + Math.random().toString(36).slice(2, 12); store.set('fr_pid', FR.uid); } }
  FR.on = true; frWatch();
  ns.onPeers(ch => { FR.peers = (ch.peers || []).filter(p => !p.sameTab && p.presence && p.presence.fr === 3); frChanged(); }, () => { });
  frPub(true);
  setInterval(() => frPub(false), 1500);
  $('#bFriends').style.display = '';
}
function frState() {
  const inGame = S.scr === 'game' && S.run;
  if (inGame) return S.net ? 'sq' : 'solo';
  if (NET.nr && NET.state !== 'idle' && NET.state !== 'find') return NET.role === 'host' ? 'host' : 'lob';
  return 'menu';
}
function frPres() {
  const st = frState(), now = Date.now();
  for (const [id, t] of FR.inv) if (now - t > 180000 || st !== 'host') FR.inv.delete(id);
  return { fr: 3, uid: FR.uid, n: frName(), cls: UI.cls, lv: META.lv || 1, st, code: st === 'host' || st === 'lob' || st === 'sq' ? NET.code : '', open: st === 'host' ? Math.max(0, 3 - NET.sq.length) : 0, mis: S.run && st !== 'menu' ? [S.run.chap, S.run.stage || 1] : 0, inv: [...FR.inv.keys()].slice(0, 6) };
}
function frPub(force) {
  if (!FR.ns) return;
  const p = frPres(), k = JSON.stringify(p);
  if (!force && k === FR.lastPub) return;
  FR.lastPub = k;
  try { FR.ns.presence(p).catch(() => { }); } catch (e) { }
}
// one entry per player (a player can have the game open twice)
function frPeople() {
  const by = new Map();
  for (const p of FR.peers) {
    const pr = p.presence, id = String(pr.uid || p.by || p.peer).slice(0, 80);
    if (id === FR.uid) continue;
    const e = { id, peer: p.peer, n: cleanName(pr.n) || 'Player', cls: CLASSES[pr.cls] ? pr.cls : 'rifle', lv: clamp(+pr.lv | 0, 1, 999), st: ['menu', 'host', 'lob', 'sq', 'solo'].includes(pr.st) ? pr.st : 'menu', code: String(pr.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), open: clamp(+pr.open | 0, 0, 3), mis: Array.isArray(pr.mis) ? [clamp(+pr.mis[0] | 0, 1, 11), clamp(+pr.mis[1] | 0, 1, 10)] : null, inv: Array.isArray(pr.inv) ? pr.inv.map(String) : [] };
    const old = by.get(id); if (!old || e.st !== 'menu') by.set(id, e);
  }
  return [...by.values()];
}
function frStatus(e) {
  if (e.st === 'host') return e.open ? 'Squad lobby, ' + e.open + ' open seat' + (e.open === 1 ? '' : 's') : 'Squad lobby, full';
  if (e.st === 'lob') return 'In a squad lobby';
  if (e.st === 'sq') return 'On a squad mission' + (e.mis ? ' · ' + e.mis[0] + '-' + e.mis[1] : '');
  if (e.st === 'solo') return 'Playing solo' + (e.mis ? ' · ' + e.mis[0] + '-' + e.mis[1] : '');
  return 'In the menu';
}
function frChanged() {
  const ppl = frPeople(), fl = frList();
  // keep friends' names fresh
  let ch = false; for (const f of fl) { const e = ppl.find(x => x.id === f.id); if (e) { if (f.n !== e.n) { f.n = e.n; ch = true; } f.t = Date.now(); } }
  if (ch) frSave(fl);
  const on = ppl.filter(e => fl.some(f => f.id === e.id)).length;
  const b = $('#frBadge'); if (b) b.textContent = ppl.length ? (on ? on + ' friend' + (on === 1 ? '' : 's') + ' on' : ppl.length + ' on now') : '';
  frCheckInvites(ppl);
  if (S.scr === 'friends') frRender();
}
function frCheckInvites(ppl) {
  for (const e of ppl) {
    if (!e.inv.includes(FR.uid) || e.st !== 'host' || !e.code) continue;
    const key = e.id + ':' + e.code; if (FR.seen.has(key)) continue;
    if (NET.code === e.code && NET.nr) { FR.seen.add(key); continue; }
    if (S.scr === 'game' || UI.ov) { if (!FR.pend || FR.pend.key !== key) { FR.pend = { key, e }; toast(e.n + ' invited you to their squad. You can join after this', 2.4); } continue; }
    FR.seen.add(key); FR.pend = null; frShowInvite(e);
    return;
  }
}
function frShowInvite(e) {
  openOv(`<h2>Squad invite</h2><p class="muted"><b id="fiN"></b> invited you to their squad.</p><div class="row"><button class="main" id="fiGo">Join squad</button><button class="ghost" id="fiNo">Not now</button></div>`);
  $('#fiN').textContent = e.n;
  $('#fiNo').onclick = () => closeOv();
  $('#fiGo').onclick = () => { closeOv(); frJoin(e); };
}
// back on the menu: show an invite that came in during a mission
function frMenuTick() { if (FR.pend && S.scr !== 'game' && !UI.ov) { const p = FR.pend; FR.pend = null; FR.seen.add(p.key); const e = frPeople().find(x => x.id === p.e.id && x.st === 'host'); if (e) frShowInvite(e); } }
function frJoin(e) {
  if (NET.nr && NET.code === e.code) { go('online'); showLobby(); return; }
  if (NET.nr) { netLeave(); }
  go('online'); $('#onStart').style.display = ''; $('#onWait').style.display = 'none';
  $('#onName').value = frName(); $('#onCode').value = e.code; $('#onJoin').click();
}
async function frInvite(e) {
  if (!(NET.nr && NET.role === 'host' && NET.state !== 'idle')) {
    if (NET.nr) netLeave();
    $('#onName').value = frName();
    await $('#onCreate').onclick();
    if (!(NET.nr && NET.role === 'host')) { toast('Couldn\'t open a squad. Try again', 1.8); return; }
  }
  FR.inv.set(e.id, Date.now()); frPub(true);
  toast('Invite sent to ' + e.n + '. Your squad code is ' + NET.code, 2.2);
  frRender();
}
// Home Screen version: link up with the friends on your list (Build 34)
function frWatch() { if (FR.ns && typeof FR.ns.watch === 'function') FR.ns.watch(frList().map(f => f.id).filter(id => /^g[A-Z2-9]{6}$/.test(id)).map(id => id.slice(1))); }
function frAddCode() {
  const v = String($('#frCodeIn').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z2-9]{6}$/.test(v)) { toast('A friend code is 6 letters and numbers', 1.8); return; }
  if (v === FR.code) { toast('That\u2019s your own code', 1.6); return; }
  const l = frList(); if (!l.some(f => f.id === 'g' + v)) { l.unshift({ id: 'g' + v, n: 'Friend ' + v, t: 0 }); frSave(l); }
  $('#frCodeIn').value = ''; frWatch(); toast('Friend added. They show up here when they have the game open', 2.2); frRender();
}
async function frShareCode() {
  const txt = 'Add me in Fireteam Rush: my friend code is ' + FR.code + '. ' + location.origin + location.pathname;
  try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(FR.code); toast('Friend code copied', 1.6); } catch (e) { toast('Your friend code is ' + FR.code, 2.4); }
}
function frAdd(e) { const l = frList(); if (!l.some(f => f.id === e.id)) { l.unshift({ id: e.id, n: e.n, t: Date.now() }); frSave(l); toast(e.n + ' added to your friends', 1.4); } frWatch(); frChanged(); frRender(); }
function frRemove(id) { frSave(frList().filter(f => f.id !== id)); frWatch(); frRender(); frChanged(); }
const frAgo = t => { const m = Math.round((Date.now() - (t || 0)) / 60000); return !t ? 'Not seen yet' : m < 2 ? 'Seen just now' : m < 60 ? 'Seen ' + m + ' min ago' : m < 1440 ? 'Seen ' + Math.round(m / 60) + ' h ago' : 'Seen ' + Math.round(m / 1440) + ' d ago'; };
function frRow(e, friend, online) {
  const d = document.createElement('div'); d.className = 'frrow' + (online ? '' : ' off');
  const dot = document.createElement('i'); dot.className = 'frdot' + (online ? (e.st === 'menu' || e.st === 'host' || e.st === 'lob' ? ' on' : ' busy') : ''); d.appendChild(dot);
  const tx = document.createElement('div'); tx.className = 'frtx';
  const b = document.createElement('b'); b.textContent = e.n; tx.appendChild(b);
  const s = document.createElement('small'); s.textContent = online ? (CLASSES[e.cls] ? CLASSES[e.cls].name : '') + ' · Lv ' + e.lv + ' · ' + frStatus(e) : frAgo(e.t); tx.appendChild(s);
  d.appendChild(tx);
  const bt = (lab, cls, fn) => { const x = document.createElement('button'); x.textContent = lab; if (cls) x.className = cls; x.onclick = fn; d.appendChild(x); };
  if (online) {
    const mine = NET.nr && NET.code && e.code === NET.code;
    if (mine) { const t = document.createElement('span'); t.className = 'frtag'; t.textContent = 'In your squad'; d.appendChild(t); }
    else if (e.st === 'host' && e.open && e.code) bt('Join', 'main', () => frJoin(e));
    else if (FR.inv.has(e.id)) { const t = document.createElement('span'); t.className = 'frtag'; t.textContent = 'Invited'; d.appendChild(t); }
    else bt('Invite', '', () => frInvite(e));
    if (!friend) bt('Add', 'ghost', () => frAdd(e));
  } else bt('Remove', 'ghost', () => frRemove(e.id));
  return d;
}
function frRender() {
  const ppl = frPeople(), fl = frList();
  const ol = $('#frOn'), fe = $('#frList'); if (!ol || !fe) return;
  ol.textContent = ''; fe.textContent = '';
  const fOn = ppl.filter(e => fl.some(f => f.id === e.id)), others = ppl.filter(e => !fl.some(f => f.id === e.id));
  for (const e of fOn) fe.appendChild(frRow(e, true, true));
  for (const f of fl) if (!ppl.some(e => e.id === f.id)) fe.appendChild(frRow({ id: f.id, n: cleanName(f.n) || 'Player', t: f.t }, true, false));
  if (!fl.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = FR.gh ? 'No friends yet. Add a friend\u2019s code below, or send them yours.' : 'No friends yet. Tap Add next to someone who\'s on now.'; fe.appendChild(p); }
  for (const e of others) ol.appendChild(frRow(e, false, true));
  if (!others.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = FR.gh ? 'Players who added your code show up here when they\u2019re on.' : FR.on ? 'Nobody else has the game open right now.' : 'Nobody else has the game open right now.'; ol.appendChild(p); }
  $('#frMe').textContent = frName() + ' · ' + (NET.nr && NET.code && NET.state !== 'idle' ? 'Squad ' + NET.code : 'Not in a squad');
  const g = $('#frGh'); if (g) { g.style.display = FR.gh ? '' : 'none'; if (FR.gh) $('#frCode').textContent = FR.code; }
  const nt = $('#frNote'); if (nt && FR.gh) nt.textContent = 'Friends see your name and what you\u2019re doing while you both have the game open.';
}
function openFriends() { audioOn(); go('friends'); frRender(); }
// a text to send a friend outside the game
async function frShareInvite() {
  const gh = window.claude && window.claude._gh, txt = window.Capacitor ? 'Join my Fireteam Rush squad! Open the game, tap Play with friends and enter code ' + NET.code + '.' : gh ? 'Join my Fireteam Rush squad (code ' + NET.code + '): ' + location.origin + location.pathname + '?sq=' + NET.code : 'Join my Fireteam Rush squad! Open the game, tap Play with friends and enter code ' + NET.code + '. ' + GAME_URL;
  try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(txt); toast('Invite copied. Paste it in a text to your friend', 2.2); return; } catch (e) { }
  openOv(`<h2>Send this to a friend</h2><textarea id="frTxt" class="tin" rows="4" style="width:100%;font-size:16px" readonly></textarea><div class="row"><button class="main" id="frOk">Done</button></div>`);
  $('#frTxt').value = txt; $('#frTxt').select(); $('#frOk').onclick = () => closeOv();
}
$('#bFriends').onclick = () => openFriends();
$('#frBack').onclick = () => { if (NET.nr && NET.state !== 'idle' && NET.state !== 'find') { go('online'); showLobby(); netPub(true); } else go('menu'); };
$('#onInvF').onclick = () => openFriends();
$('#onShare').onclick = () => frShareInvite();
$('#frAddB').onclick = () => frAddCode();
$('#frCodeIn').onkeydown = e => { if (e.key === 'Enter') frAddCode(); };
$('#frCodeB').onclick = () => frShareCode();
setInterval(frMenuTick, 1000);
if (!window.FR_NO_LOBBY) frInit();
// ===== Build 17: customize each soldier type: skin, face, hair, a helmet decal and a scarf.
// A few pieces unlock as your rank goes up. Squadmates see your choices. =====
const CUST = {
  skin: [['#ffd2a6', 'Light'], ['#f1c08e', 'Fair'], ['#d9a06e', 'Tan'], ['#a8754a', 'Brown'], ['#6e4a30', 'Dark']],
  face: [[null, 'Clean shaven'], ['mustache', 'Mustache'], ['beard', 'Beard'], ['stubble', 'Stubble'], ['glasses', 'Glasses'], ['paint', 'Face paint', 6], ['scar', 'Scar', 12]],
  hair: [['#4a2e1e', 'Brown'], ['#1a1714', 'Black'], ['#a8542a', 'Red'], ['#d8b060', 'Blond']],
  decal: [[null, 'None'], ['card', 'Ace card'], ['stripe', 'White stripe'], ['heart', 'Heart', 4], ['clover', 'Clover', 8], ['star', 'Star', 16], ['net', 'Netting', 20]],
  scarf: [[null, 'Class color'], ['#c83a2a', 'Red'], ['#f2f0e6', 'White'], ['#3d6bd6', 'Blue'], ['#e8c040', 'Gold', 10], ['#1a1a1a', 'Black', 14], ['none', 'No scarf']]
};
const CUST_BITS = [['skin', 0, 7], ['face', 3, 7], ['hair', 6, 3], ['decal', 8, 7], ['scarf', 11, 7], ['pdec', 14, 15]];
CUST.pdec = [[null, 'None']].concat(PK_DECALS_CUST());
function PK_DECALS_CUST() { return [['bolt', 'Lightning bolt'], ['flame', 'Flame'], ['paw', 'Paw print'], ['dice', 'Lucky dice'], ['anchor', 'Anchor'], ['crown', 'Crown'], ['moon', 'Crescent moon'], ['diamond', 'Diamond']]; }
function custIdx(n) { const o = {}; for (const [k, sh, m] of CUST_BITS) o[k] = Math.min(CUST[k].length - 1, (n >> sh) & m); return o; }
function custCode(o) { let n = 0; for (const [k, sh] of CUST_BITS) n |= (o[k] | 0) << sh; return n; }
window.custDecode = n => { const o = custIdx(n | 0), r = {}; for (const k in o) r[k] = CUST[k][o[k]][0]; if (r.pdec) r.decal = r.pdec; delete r.pdec; return r; };
const custOpen = (k, i) => k === 'pdec' ? (i === 0 || (META.pdec || []).includes(CUST.pdec[i][0])) : !CUST[k][i][2] || (META.lv || 1) >= CUST[k][i][2];
window.myCust = cls => { const n = ((META.cust || {})[cls || UI.cls]) | 0, o = custIdx(n); for (const k in o) if (!custOpen(k, o[k])) o[k] = 0; return custCode(o); };
const CUST_ROWS = [['skin', 'Skin'], ['face', 'Face'], ['hair', 'Hair'], ['decal', 'Helmet decal'], ['pdec', 'Pack decal'], ['scarf', 'Scarf']];
function openCust(cls) {
  cls = cls || UI.cls; META.cust = META.cust || {};
  const cur = custIdx(window.myCust(cls)), code = custCode(cur);
  const prev = window.R3D && window.R3D.portrait && use3D() ? window.R3D.portrait(cls, window.myLook ? window.myLook() : 0, myWeapon(), window.myGear ? window.myGear() : 0, 0, code) : null;
  openOv(`<h2>Customize your ${esc(CLASSES[cls].name)}</h2>
    <div class="custHero">${prev ? `<img src="${prev}" alt="">` : ''}</div>
    ${CUST_ROWS.map(([k, lab]) => `<div class="custRow"><div class="muted">${lab}</div><div class="cchips">${CUST[k].map((o, i) => { const open = custOpen(k, i), sw = k === 'skin' || k === 'hair' || (k === 'scarf' && o[0] && o[0][0] === '#') ? `<i style="background:${o[0]}"></i>` : ''; return `<button class="cuc${i === cur[k] ? ' sel' : ''}" data-k="${k}" data-i="${i}" ${open ? '' : 'disabled'}>${sw}${o[1]}${open ? '' : k === 'pdec' ? ' · from packs' : ' · Lv ' + o[2]}</button>`; }).join('')}</div></div>`).join('')}
    <p class="muted" style="font-size:14px">Each soldier type keeps its own look. Your squad sees it too.</p>
    <div class="row"><button class="ghost" id="cuRand">Surprise me</button><button class="main" id="cuOk">Done</button></div>`);
  const set = o => { META.cust[cls] = custCode(o); saveMeta(); openCust(cls); };
  document.querySelectorAll('.cuc').forEach(b => b.onclick = () => { const o = custIdx(window.myCust(cls)); o[b.dataset.k] = +b.dataset.i; sfx('pick'); set(o); });
  $('#cuRand').onclick = () => { const o = {}; for (const [k] of CUST_ROWS) { const ok = CUST[k].map((_, i) => i).filter(i => custOpen(k, i)); o[k] = ok[Math.floor(Math.random() * ok.length)]; } set(o); };
  $('#cuOk').onclick = () => { closeOv(); refreshMenu(); };
}
// ===== Build 17: commanders that learn. Every general (and Hitler at the end) studies how you fight:
// how far you stand, how often you stop to shoot, which way you circle. Each fight they get sharper:
// leading their shots, dodging your bullets, ducking behind cover, punishing you for standing still.
// The final fight is meant to feel close to playing another person. =====
function brainMem() { const B = META.brain || (META.brain = {}); B.n = B.n | 0; B.met = B.met || {}; if (!(B.dist > 0)) B.dist = 170; if (!(B.still >= 0)) B.still = .5; B.cw = +B.cw || 0; return B; }
function brainSkill(type) {
  const B = brainMem(), chap = S.run.chap, met = B.met[chap] | 0;
  let s = .12 + (chap - 1) * .065 + met * .1 + Math.min(.2, B.n * .02);
  if (type === 'fuhrer') s = .9 + Math.min(.1, B.n * .01);
  if (S.run.vet) s += .08;
  return clamp(s, 0, 1);
}
function brainStart(e) {
  if (e.t !== 'general' && e.t !== 'fuhrer') return;
  const M = brainMem(), s = brainSkill(e.t);
  e.br = { s, pvx: 0, pvy: 0, lx: null, ly: null, stillT: 0, dash: null, dodgeT: 0, cover: null, coverCd: 4, side: 1, sideT: 1, hpWin: [], want: M.dist > 210 ? 120 : M.dist < 120 ? 235 : 170, cw: M.cw, nadeCd: 3, obs: { t: 0, dist: 0, still: 0, cw: 0 }, told: false };
  e.hp *= 1 + .3 * s; e.mhp *= 1 + .3 * s;
}
// watch the player: speed, stillness, range and which way they circle
function brainObserve(e, p, dt) {
  const B = e.br;
  if (B.lx != null && dt > 0) { const vx = (p.x - B.lx) / dt, vy = (p.y - B.ly) / dt; if (Math.hypot(vx, vy) < 400) { B.pvx += (vx - B.pvx) * Math.min(1, dt * 6); B.pvy += (vy - B.pvy) * Math.min(1, dt * 6); } }
  B.lx = p.x; B.ly = p.y;
  const sp = Math.hypot(B.pvx, B.pvy); B.stillT = sp < 14 ? B.stillT + dt : 0;
  const O = B.obs; O.t += dt; O.dist += Math.hypot(p.x - e.x, p.y - e.y) * dt; O.still += (sp < 14 ? 1 : 0) * dt;
  const cr = ((p.x - e.x) * B.pvy - (p.y - e.y) * B.pvx); O.cw += Math.sign(cr) * Math.min(1, sp / 80) * dt;
  // it adapts during the fight too: the better it is, the faster it catches on
  if (O.t > 4) { const d = O.dist / O.t; B.want += ((d > 210 ? 115 : d < 120 ? 240 : 170) - B.want) * Math.min(1, dt * B.s * .4); B.cw += (O.cw / O.t - B.cw) * Math.min(1, dt * B.s * .3); }
}
function brainEnd(e, beaten) {
  const B = e.br; if (!B || B.done) return; B.done = true;
  const M = brainMem(), O = B.obs;
  M.n++; M.met[S.run.chap] = (M.met[S.run.chap] | 0) + 1;
  if (O.t > 5) { M.dist = M.dist * .6 + (O.dist / O.t) * .4; M.still = M.still * .6 + (O.still / O.t) * .4; M.cw = M.cw * .6 + clamp(O.cw / O.t, -1, 1) * .4; }
  saveMeta();
}
const brainTactics = s => s >= .9 ? 'He fights like a real soldier now' : s >= .7 ? 'He dodges, uses cover and leads his shots' : s >= .5 ? 'He leads his shots and dodges' : s >= .3 ? 'He has learned to lead his shots' : 'He is still learning your moves';
// the commander on foot
function brainFoot(e, p, toP, dt, slow, dp, helper) {
  const B = e.br, s = B.s;
  brainObserve(e, p, dt);
  e.phT += dt;
  if (!B.told) { B.told = true; const g = e.t === 'fuhrer' ? 'Hitler' : (CHAPS[S.run.chap - 1].gen || 'The general').split(' ').pop(); toast(g + ' studied your moves. ' + brainTactics(s), 2.6); }
  // aim where you will be, not where you are
  const leadA = spd => { const t = Math.min(1.1, dp / spd) * s; let a = Math.atan2(p.y + B.pvy * t - e.y, p.x + B.pvx * t - e.x); if (Math.hypot(B.pvx, B.pvy) < 14) a += B.cw * .12 * s; return a; };
  const sight = los(S.rm, e.x, e.y, p.x, p.y);
  // track recent damage: a beaten-up commander ducks into cover
  B.hpWin.push([S.time, e.hp]); while (B.hpWin.length && S.time - B.hpWin[0][0] > 3) B.hpWin.shift();
  const lost = B.hpWin.length ? (B.hpWin[0][1] - e.hp) / e.mhp : 0;
  B.coverCd -= dt; B.dodgeT -= dt; B.nadeCd -= dt;
  // sidestep incoming bullets
  if (!B.dash && B.dodgeT <= 0) for (const b of S.pb) {
    const dx = e.x - b.x, dy = e.y - b.y, d2 = dx * dx + dy * dy; if (d2 > 110 * 110 || b.vx * dx + b.vy * dy <= 0) continue;
    const sp = Math.hypot(b.vx, b.vy) || 1, cross = (b.vx * dy - b.vy * dx) / sp;
    if (Math.abs(cross) < e.r + 12) { if (R() < .15 + .65 * s) { const sg = Math.sign(cross) || (R() < .5 ? -1 : 1); B.dash = { x: -b.vy / sp * sg, y: b.vx / sp * sg, t: .2 + .08 * s }; } B.dodgeT = 1.2 - .75 * s; break; }
  }
  if (!B.cover && s > .3 && B.coverCd <= 0 && lost > .1 && R() < s) {
    let best = null, bd = 1e9;
    for (const o of S.rm.obs) { if (o.k === 3) continue; const cx = o.x + o.w / 2, cy = o.y + o.h / 2, d = dist2(cx, cy, e.x, e.y); if (d > 230 * 230) continue; const ax = cx - p.x, ay = cy - p.y, al = Math.hypot(ax, ay) || 1, tx = cx + ax / al * (Math.max(o.w, o.h) / 2 + e.r + 8), ty = cy + ay / al * (Math.max(o.w, o.h) / 2 + e.r + 8); if (solidAt(S.rm, tx, ty)) continue; if (d < bd) { bd = d; best = { x: tx, y: ty, t: 1.6 + s }; } }
    if (best) { B.cover = best; B.coverCd = 7 - 3 * s; }
  }
  // move
  let mx = 0, my = 0, spd = 95 + 50 * s;
  if (B.dash) { mx = B.dash.x; my = B.dash.y; spd *= 2.5; B.dash.t -= dt; if (B.dash.t <= 0) B.dash = null; }
  else if (B.cover) { mx = B.cover.x - e.x; my = B.cover.y - e.y; spd *= 1.25; B.cover.t -= dt; if (B.cover.t <= 0 || (Math.hypot(mx, my) < 8 && !sight && B.cover.t < 1)) B.cover = null; else if (Math.hypot(mx, my) < 6) { mx = 0; my = 0; } }
  else {
    B.sideT -= dt; if (B.sideT <= 0) { B.side = R() < .5 + .2 * Math.sign(B.cw) * -B.side ? -B.side : B.side; B.sideT = rnd(.7, 2.2) * (1.4 - .7 * s); }
    mx = Math.cos(toP + B.side * Math.PI / 2) * .9; my = Math.sin(toP + B.side * Math.PI / 2) * .9;
    if (dp > B.want + 40) { mx += Math.cos(toP) * 1.1; my += Math.sin(toP) * 1.1; } else if (dp < B.want - 40) { mx -= Math.cos(toP); my -= Math.sin(toP); }
    if (!sight) { mx += Math.cos(toP) * .8; my += Math.sin(toP) * .8; }
  }
  const l = Math.hypot(mx, my); if (l > .01) { e.x += mx / l * spd * slow * dt; e.y += my / l * spd * slow * dt; }
  e.ang = toP;
  // grenades flush you out from behind cover
  if (!sight && B.nadeCd <= 0) { B.nadeCd = 3.2 - 1.4 * s; lobShell(e.x, e.y, p.x + B.pvx * .6 * s, p.y + B.pvy * .6 * s, 34, 1); }
  // punish standing still: a tight aimed burst
  if (sight && B.stillT > .35 - .2 * s && e.cd <= 0 && R() < .5 + .5 * s) { e.cd = .55 - .2 * s; const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -1; i <= 1; i++) shootEB(e.x, e.y, a + i * .07, 200 + 40 * s, 0); sfx('eshot'); return; }
  if (e.ph === 0) { if (e.cd <= 0 && sight) { e.cd = .5 - .15 * s; const a = leadA(190); for (let i = -1; i <= 1; i++) shootEB(e.x, e.y, a + i * (.16 - .06 * s), 190 + 30 * s, 0); sfx('eshot'); } if (e.phT > 3) { e.ph = 1; e.phT = 0; e.cd = .3; } }
  else if (e.ph === 1) { if (e.cd <= 0) { e.cd = .65 - .15 * s; const off = e.phT + toP; const n = 14 + Math.round(4 * s); for (let i = 0; i < n; i++) shootEB(e.x, e.y, off + i * TAU / n, 120 + 20 * s, 0); if (s > .5) shootEB(e.x, e.y, leadA(230), 230, 0); } if (e.phT > 2.4) { e.ph = 2; e.phT = 0; e.cd = .2; } }
  else { if (e.cd <= 0) { e.cd = 9; sfx(helper === 'rusher' ? 'bark' : 'whistle'); if (S.en.filter(x => x.t === helper).length < 3 + Math.round(2 * s)) for (let i = 0; i < 2; i++) { const sp = freeSpot(70, H * .5, playersAlive(), false); S.spawnQ.push({ t: .3, type: helper, x: sp.x, y: sp.y }); } } if (e.phT > 1) { e.ph = 0; e.phT = 0; e.cd = .3; } }
}
// ===== Build 17: the war map. The enemy holds most of Europe; you push them back one area at a time.
// Between your fights the enemy pushes back too: it picks a weak spot on the front and attacks it.
// Defend in time or fortify, or the area falls. Kept on this phone. =====
const WAR_SEC = [
  ['omaha', 'Omaha Beach', .08, .56, 1, 1], ['utah', 'Utah Beach', .1, .38, 1, 2], ['cherb', 'Cherbourg', .06, .2, 1, 3], ['caren', 'Carentan', .2, .44, 1, 5],
  ['stlo', 'Saint-Lô', .2, .66, 2, 2], ['fal', 'Falaise', .32, .56, 2, 5], ['paris', 'Paris', .37, .78, 3, 3], ['reims', 'Reims', .46, .62, 3, 5],
  ['bast', 'Bastogne', .52, .42, 4, 3], ['vith', 'St. Vith', .58, .25, 4, 5], ['rema', 'Remagen', .63, .55, 5, 3], ['colo', 'Cologne', .69, .36, 5, 5],
  ['frank', 'Frankfurt Airfield', .72, .7, 6, 5], ['nurn', 'Nuremberg', .82, .84, 7, 5], ['seel', 'Seelow Heights', .79, .48, 8, 5], ['hamb', 'Hamburg Harbor', .8, .14, 10, 5],
  ['berl', 'Berlin Streets', .9, .3, 9, 5], ['bunk', 'The Bunker', .93, .62, 11, 1]
].map(([id, n, x, y, ch, st]) => ({ id, n, x, y, ch, st, key: st === 5 || ch === 11 }));
const WAR_EDGES = [['utah', 'omaha'], ['utah', 'cherb'], ['utah', 'caren'], ['omaha', 'caren'], ['omaha', 'stlo'], ['caren', 'stlo'], ['cherb', 'caren'], ['stlo', 'fal'], ['caren', 'fal'], ['fal', 'paris'], ['fal', 'reims'], ['paris', 'reims'], ['reims', 'bast'], ['bast', 'vith'], ['bast', 'rema'], ['vith', 'colo'], ['rema', 'colo'], ['rema', 'frank'], ['colo', 'hamb'], ['colo', 'seel'], ['frank', 'nurn'], ['frank', 'seel'], ['nurn', 'seel'], ['hamb', 'seel'], ['seel', 'berl'], ['hamb', 'berl'], ['berl', 'bunk'], ['seel', 'bunk']];
const WAR_ADJ = {}; for (const s of WAR_SEC) WAR_ADJ[s.id] = []; for (const [a, b] of WAR_EDGES) { WAR_ADJ[a].push(b); WAR_ADJ[b].push(a); }
const warSec = id => WAR_SEC.find(s => s.id === id);
const WAR_ATT_H = 8;          // hours you have to answer an enemy attack
const WAR_TURN_H = 4;
// Build 24: every enemy area has an army. Deeper into Germany, more troops; a general's area much more.
const warArmyFor = (s, round) => Math.round((600 + s.ch * 300 + (s.key ? 900 : 0)) * (1 + .25 * ((round | 0) - 1)) / 50) * 50;
const warK = n => (n = Math.max(0, n | 0)) >= 1000 ? (n / 1000).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);
function warArmyFix(w) { w.arm = w.arm || {}; for (const s of WAR_SEC) if (w.own[s.id] === 'e' && !(w.arm[s.id] > 0)) w.arm[s.id] = Math.round(warArmyFor(s, w.round) * (.7 + .15 * (w.str[s.id] | 0)) / 50) * 50; }         // the enemy moves about every few hours, and after each of your battles
function warNew(round) {
  const W8 = { v: 1, round: round || 1, own: {}, str: {}, fort: {}, att: null, last: Date.now(), sup: Date.now(), log: [], won: false };
  for (const s of WAR_SEC) { W8.own[s.id] = s.id === 'omaha' || s.id === 'utah' ? 'a' : 'e'; W8.str[s.id] = Math.min(3, 1 + (s.key ? 1 : 0) + (W8.round > 1 ? 1 : 0)); W8.fort[s.id] = 0; }
  warArmyFix(W8);
  return W8;
}
function warGet() { let w = store.get('fr_war'); if (!w || w.v !== 1 || !w.own) { w = warNew(1); store.set('fr_war', w); } if (!w.arm) { warArmyFix(w); store.set('fr_war', w); } return w; }
const warSave = w => store.set('fr_war', w);
const warLog = (w, s) => { w.log.unshift({ t: Date.now(), s }); w.log = w.log.slice(0, 6); };
const warFront = (w, id) => WAR_ADJ[id].some(n => w.own[n] !== w.own[id]);
const warPct = w => Math.round(WAR_SEC.filter(s => w.own[s.id] === 'e').length / WAR_SEC.length * 100);
// the enemy's turn: a deadline that ran out costs you the area; then it picks the weakest spot on the front
function warEnemyTurn(w, why) {
  const now = Date.now(), msgs = [];
  if (w.att && now > w.att.until) {
    const s = warSec(w.att.id);
    if (w.own[s.id] === 'a') {
      if ((w.fort[s.id] | 0) > 0) { w.fort[s.id]--; msgs.push('Your defenses held ' + s.n + ', but they took damage'); warLog(w, 'Held ' + s.n + ' (defenses damaged)'); }
      else { w.own[s.id] = 'e'; w.str[s.id] = 2; w.arm[s.id] = Math.max(200, Math.round((w.att.force || warArmyFor(s, w.round) * .5) / 50) * 50); msgs.push('The enemy retook ' + s.n); warLog(w, 'Lost ' + s.n); }
    }
    w.att = null;
  }
  if (!w.att && !w.won) {
    const cand = WAR_SEC.filter(s => w.own[s.id] === 'a' && warFront(w, s.id) && s.id !== 'omaha');
    if (cand.length) {
      // smart pick: many enemy neighbours, weak defenses, recently taken, and the important places first
      const score = s => WAR_ADJ[s.id].filter(n => w.own[n] === 'e').length * 1.6 + (s.key ? 1.2 : 0) - (w.fort[s.id] | 0) * 1.5 + ((w.taken || {})[s.id] && now - w.taken[s.id] < 864e5 ? 1 : 0) + Math.random() * 1.4;
      const tgt = cand.sort((a, b) => score(b) - score(a))[0];
      if (Math.random() < (why === 'battle' ? .55 : .8)) { const nb = WAR_ADJ[tgt.id].filter(n => w.own[n] === 'e').map(n => w.arm[n] | 0), force = Math.max(400, Math.round(.35 * Math.max(...nb, 1000) / 50) * 50); w.att = { id: tgt.id, until: now + WAR_ATT_H * 36e5, force, f0: force }; msgs.push('Enemy counterattack on ' + tgt.n + '! Defend it within ' + WAR_ATT_H + ' hours'); warLog(w, 'Counterattack on ' + tgt.n); }
    }
    // and it digs in somewhere on its own front
    const ef = WAR_SEC.filter(s => w.own[s.id] === 'e' && warFront(w, s.id) && (w.str[s.id] | 0) < 3 && s.id !== w.lastFought);
    if (ef.length && Math.random() < .5) { const s = ef[Math.floor(Math.random() * ef.length)]; w.str[s.id]++; w.arm[s.id] = Math.min(Math.round(warArmyFor(s, w.round) * 1.4), Math.round((w.arm[s.id] | 0) * 1.06 / 50) * 50); }
  }
  w.last = now;
  return msgs;
}
// time passes while you're away: supplies from your ground, and the enemy keeps moving
function warCatchUp(w) {
  const now = Date.now(), msgs = [];
  const turns = Math.min(2, Math.floor((now - (w.last || now)) / (WAR_TURN_H * 36e5)));
  for (let i = 0; i < turns; i++) msgs.push(...warEnemyTurn(w));
  if (w.att && now > w.att.until) msgs.push(...warEnemyTurn(w));
  const hrs = Math.min(12, (now - (w.sup || now)) / 36e5);
  if (hrs >= 1) { const rate = WAR_SEC.filter(s => w.own[s.id] === 'a').reduce((a, s) => a + (s.key ? 5 : 2), 0), c = Math.floor(rate * hrs); if (c > 0) { META.coins += c; saveMeta(); msgs.push('Supplies from your ground: 🪙 ' + c); } w.sup = now; }
  return msgs;
}
const WAR = { sel: null, raf: 0 };
function openWar() {
  audioOn();
  const w = warGet(), msgs = warCatchUp(w); warSave(w);
  go('war'); $('#toast').classList.remove('on'); WAR.sel = WAR.sel || (w.att ? w.att.id : null);
  warRender();
  if (msgs.length) toast(msgs.join('. '), 3);
  cancelAnimationFrame(WAR.raf); const loop = () => { if (S.scr !== 'war') return; warDraw(); WAR.raf = requestAnimationFrame(loop); }; loop();
}
function warCanAttack(w, s) { return w.own[s.id] === 'e' && WAR_ADJ[s.id].some(n => w.own[n] === 'a'); }
function warRender() {
  const w = warGet(), p = warPct(w);
  $('#warPct').textContent = (warSquad() ? 'With your squad · ' : '') + (w.won ? 'Europe is free!' : 'The enemy holds ' + p + '% of the map');
  $('#warBar').style.width = (100 - p) + '%'; $('#warNew').style.display = w.won ? '' : 'none';
  const s = WAR.sel ? warSec(WAR.sel) : null, box = $('#warInfo');
  if (!s) { box.innerHTML = `<p class="muted">Tap an area on the map. Gray is enemy ground; you can attack the areas next to yours. Each enemy area has an army. You get 3 deployments per battle, and every kill comes off their army until it's wiped out.</p>${w.log.length ? '<p class="muted" style="font-size:14px">' + w.log.slice(0, 3).map(l => esc(l.s)).join('<br>') + '</p>' : ''}`; return; }
  const own = w.own[s.id], att = w.att && w.att.id === s.id, hrs = att ? Math.max(0, (w.att.until - Date.now()) / 36e5) : 0, f = w.fort[s.id] | 0, str = w.str[s.id] | 0;
  const gen = s.key ? (CHAPS[s.ch - 1].final ? 'Hitler himself' : CHAPS[s.ch - 1].gen) : null;
  let html = `<h3 style="margin:0 0 4px">${esc(s.n)}</h3><p class="muted" style="margin:0 0 8px">${own === 'a' ? 'Yours' + (f ? ' · Defenses ' + f + '/3' : '') : 'Enemy held · Army ' + (w.arm[s.id] | 0).toLocaleString()}${gen ? ' · ' + esc(gen) : ''} · Mission ${s.ch}</p>`;
  if (att) html += `<p style="color:#ff8a6a;margin:0 0 8px">Under attack by ${(w.att.force | 0).toLocaleString()} troops. Kill them all within ${(() => { const m = Math.ceil(hrs * 60), h = Math.floor(m / 60); return (h ? h + ' h ' : '') + (m % 60) + ' min'; })()} or it falls${f ? ' (your defenses take the hit first)' : ''}.</p>` + warGoBtns(w, s, 'Defend');
  else if (own === 'e' && warCanAttack(w, s)) html += `<p class="muted" style="margin:0 0 6px">${warK(w.arm[s.id])} troops hold it.</p>` + warGoBtns(w, s, 'Attack');
  else if (own === 'e') html += `<p class="muted">Take an area next to it first.</p>`;
  if (own === 'a' && f < 3) { const cost = 150 * (f + 1); html += `<button id="warFort" style="width:100%;margin-top:8px" ${META.coins >= cost ? '' : 'disabled'}>Fortify · 🪙 ${cost}</button>`; }
  box.innerHTML = (pkCount() ? `<button id="warPk" class="pkbtn">Open supply packs · ${pkCount()}</button>` : '') + html + survRecLine();
  const go2s = def => { const sd = warSec(WAR.sel); cancelAnimationFrame(WAR.raf); startRun({ cls: UI.cls, chap: sd.ch, stage: 1, seed: (Math.random() * 1e9) | 0, short: true, vet: false, war: sd.id, warDef: def }); };
  const go2 = def => { const sd = warSec(WAR.sel); cancelAnimationFrame(WAR.raf); if (warSquad()) { UI.retLobby = false; netHostStart({ chap: sd.ch, stage: 1, seed: (Math.random() * 1e9) | 0, vet: false, war: sd.id, warDef: def }); return; } startRun({ cls: UI.cls, chap: sd.ch, stage: 1, seed: (Math.random() * 1e9) | 0, short: true, vet: false, war: sd.id, warDef: def }); };
  const isDef = !!att;
  const a = $('#warGo'); if (a) a.onclick = () => { const w2 = warGet(); w2.tries = w2.tries || {}; w2.tries[s.id] = (w2.tries[s.id] | 0) + 1; if (!w2.triesT) w2.triesT = Date.now(); warSave(w2); UI.retLobby = false; go2s(isDef); };
  const q = $('#warSq'); if (q) q.onclick = () => { if (warSquad()) go2(isDef); else { cancelAnimationFrame(WAR.raf); UI.retLobby = true; $('#bOnline').click(); toast('Start or join a squad, then the squad leader taps War map in the lobby', 3.2); } };
  const pkb = $('#warPk'); if (pkb) pkb.onclick = () => openPacks(() => warRender());
  const fo = $('#warFort'); if (fo) fo.onclick = () => { const w2 = warGet(), c = 150 * ((w2.fort[s.id] | 0) + 1); if (META.coins < c) return; META.coins -= c; saveMeta(); w2.fort[s.id] = (w2.fort[s.id] | 0) + 1; warSave(w2); sfx('pick'); toast(s.n + ' fortified', 1.4); warRender(); };
}
// Build 26: fight it alone (one life, three tries until the enemy moves) or with your squad (three lives each)
function warGoBtns(w, s, verb) {
  if (w.triesT && Date.now() - w.triesT > WAR_TURN_H * 36e5) { w.tries = {}; w.triesT = 0; warSave(w); }
  const used = ((w.tries || {})[s.id]) | 0, left = Math.max(0, 3 - used), next = Math.max(0, (w.triesT || Date.now()) + WAR_TURN_H * 36e5 - Date.now()), hrs = Math.max(1, Math.ceil(next / 36e5));
  const solo = left > 0 ? `<button class="main" id="warGo" style="width:100%">${verb} solo · ${left} ${left === 1 ? 'try' : 'tries'} left</button>` : `<button class="main" disabled style="width:100%">No solo tries left · back in about ${hrs} h</button>`;
  return solo + `<button id="warSq" style="width:100%;margin-top:8px">${warSquad() ? verb + ' with your squad' : 'Play it as a squad'}</button><p class="muted" style="font-size:13px;margin:6px 0 0">Solo: one life, 3 upgrades of your choice to start. Squad: three lives each.</p>`;
}
// called when a war battle ends. Build 24: every kill comes off their army
function warBattleEnd(win) {
  const r = S.run; if (!r || !r.war || r.warDone) return null; r.warDone = true;
  const k = S.net === 'guest' ? Math.max(S.svK | 0, r.kills | 0) : r.kills | 0;
  r.warPacks = warPacksFor(r, win); if (r.warPacks) pkGive(r.warPacks);
  if (S.net === 'guest') { r.warTitle = win ? null : 'Your squad took out ' + k.toLocaleString() + ' troops'; r.warMsg = 'Your squad leader\'s war map is updated.'; return null; }
  const w = warGet(), s = warSec(r.war); let msg = '';
  if (r.warDef) {
    const left = w.att && w.att.id === s.id ? Math.max(0, (w.att.force | 0) - k) : 0;
    if (win || left <= 0) { if (w.att && w.att.id === s.id) w.att = null; w.fort[s.id] = Math.min(3, (w.fort[s.id] | 0) + 1); msg = 'You took out ' + k.toLocaleString() + ' attackers and broke their attack. ' + s.n + ' is dug in deeper.'; warLog(w, 'Held ' + s.n); r.warTitle = s.n + ' held!'; }
    else { w.att.force = left; msg = 'You took out ' + k.toLocaleString() + '. Their attack force still has ' + left.toLocaleString() + ' troops. Go back in before the deadline, or the area falls.'; warLog(w, k + ' attackers down at ' + s.n); r.warTitle = k.toLocaleString() + ' attackers down'; }
  } else {
    const left = Math.max(0, (w.arm[s.id] | 0) - k);
    if (win || left <= 0) {
      w.own[s.id] = 'a'; w.fort[s.id] = 0; w.arm[s.id] = 0; w.taken = w.taken || {}; w.taken[s.id] = Date.now(); msg = 'Their army is wiped out. ' + s.n + ' is free.'; warLog(w, 'Took ' + s.n); r.warTitle = s.n + ' is free!';
      if (s.id === 'bunk') { w.won = true; w.att = null; msg = 'The Bunker has fallen. Europe is free!'; }
    } else { w.arm[s.id] = left; msg = 'You took out ' + k.toLocaleString() + ' troops. ' + left.toLocaleString() + ' are still holding ' + s.n + '.'; warLog(w, k + ' troops down at ' + s.n); r.warTitle = k.toLocaleString() + ' troops down'; }
  }
  w.lastFought = s.id;
  const m2 = w.won ? [] : warEnemyTurn(w, 'battle');
  if (m2.length) msg += ' ' + m2.join('. ') + '.';
  warSave(w); r.warMsg = msg; return msg;
}
// draw the map
function warDraw() {
  const cv = $('#warCv'); if (!cv) return;
  const w = warGet(), dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
  if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = performance.now() / 1000, P = s => [16 + s.x * (cw - 32), 16 + s.y * (ch - 32)];
  // land and sea
  const bg = g.createLinearGradient(0, 0, cw, ch); bg.addColorStop(0, '#c9b98a'); bg.addColorStop(1, '#a89868'); g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
  g.fillStyle = '#4f7fa0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(cw * .05, 0); g.bezierCurveTo(cw * .02, ch * .3, cw * .13, ch * .32, cw * .03, ch * .5); g.bezierCurveTo(cw * .0, ch * .6, cw * .04, ch * .8, 0, ch); g.closePath(); g.fill();
  g.fillStyle = '#4f7fa0'; g.beginPath(); g.moveTo(cw * .55, 0); g.bezierCurveTo(cw * .7, ch * .06, cw * .78, 0, cw, ch * .04); g.lineTo(cw, 0); g.closePath(); g.fill();
  // enemy shade around enemy ground
  for (const s of WAR_SEC) { const [x, y] = P(s), rg = g.createRadialGradient(x, y, 4, x, y, 70); rg.addColorStop(0, w.own[s.id] === 'e' ? 'rgba(60,60,60,.32)' : 'rgba(60,120,220,.3)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - 70, y - 70, 140, 140); }
  // roads between areas
  g.lineCap = 'round';
  for (const [a, b] of WAR_EDGES) { const A = P(warSec(a)), B = P(warSec(b)), fr = w.own[a] !== w.own[b]; g.strokeStyle = fr ? 'rgba(255,140,60,.9)' : 'rgba(70,55,35,.5)'; g.lineWidth = fr ? 3 : 2; g.setLineDash(fr ? [6, 5] : []); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }
  g.setLineDash([]);
  g.textAlign = 'center'; g.font = '700 12px "Barlow Condensed",sans-serif';
  for (const s of WAR_SEC) {
    const [x, y] = P(s), mine = w.own[s.id] === 'a', r = s.key ? 15 : 11, atk = w.att && w.att.id === s.id, can = warCanAttack(w, s);
    if (atk) { g.strokeStyle = 'rgba(255,70,50,' + (.5 + .5 * Math.sin(t * 6)) + ')'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r + 7 + Math.sin(t * 6) * 2, 0, TAU); g.stroke(); }
    if (can) { g.strokeStyle = 'rgba(255,177,43,' + (.55 + .35 * Math.sin(t * 3)) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 5, 0, TAU); g.stroke(); }
    g.fillStyle = mine ? '#3d7bd6' : '#6e746c'; g.strokeStyle = '#1a1a1a'; g.lineWidth = 2;
    g.beginPath(); if (s.key) { g.rect(x - r, y - r, r * 2, r * 2); } else g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
    if (mine) { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .28 : r * .62; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); const f = w.fort[s.id] | 0; for (let i = 0; i < f; i++) { g.fillStyle = '#ffd65a'; g.fillRect(x - 9 + i * 7, y + r + 3, 5, 5); } }
    else { g.font = '800 10px "Barlow Condensed",sans-serif'; g.fillStyle = '#fff'; g.fillText(warK(w.arm[s.id]), x, y + 3.5); g.font = '700 12px "Barlow Condensed",sans-serif'; }
    if (WAR.sel === s.id) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r + 11, 0, TAU); g.stroke(); }
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,248,230,.85)'; g.strokeText(s.n, x, y - r - 6); g.fillStyle = '#2a2418'; g.fillText(s.n, x, y - r - 6);
  }
}
$('#warCv').addEventListener('click', ev => {
  const cv = $('#warCv'), rc = cv.getBoundingClientRect(), mx = ev.clientX - rc.left, my = ev.clientY - rc.top;
  let best = null, bd = 34 * 34; for (const s of WAR_SEC) { const x = 16 + s.x * (rc.width - 32), y = 16 + s.y * (rc.height - 32), d = (x - mx) ** 2 + (y - my) ** 2; if (d < bd) { bd = d; best = s; } }
  WAR.sel = best ? best.id : null; if (best) sfx('pick'); warRender();
});
$('#bWar').onclick = () => openWar();
// a squad leader can fight the war with the squad
const warSquad = () => !!(NET.nr && NET.role === 'host' && NET.state === 'lobby' && S.scr !== 'game');
$('#onWar').onclick = () => { UI.retLobby = true; openWar(); };
setInterval(() => { const b = $('#onWar'); if (b) b.style.display = NET.role === 'host' ? '' : 'none'; }, 700);
$('#warNew').onclick = () => { const w = warGet(); if (!w.won) return; warSave(warNew((w.round | 0) + 1)); WAR.sel = null; warRender(); toast('A new war begins. The enemy is stronger this time', 2); };
// ===== Build 18: kill streaks, squad quick chat, and a daily supply drop =====
// --- kill streaks: quick kills in a row earn a callout and a few coins
const STREAKS = [[3, 'Triple kill!', 2], [5, 'Rampage!', 4], [8, 'Unstoppable!', 6], [12, 'One-man army!', 10], [20, 'Legend!', 15]];
function streakKill() {
  const p = S.me; if (!p || p.dn || !S.run) return;
  const K = S.ks || (S.ks = { n: 0, t: -9 });
  K.n = S.time - K.t < 2.4 ? K.n + 1 : 1; K.t = S.time;
  const hit = STREAKS.find(s => s[0] === K.n);
  if (hit) { addNum(p.x, p.y - 34, hit[1], '#ffd65a', true); sfx('pick'); S.run.coins = (S.run.coins || 0) + hit[2]; statAdd('streaks'); if (!S.harness) { const st = ST(); if (K.n > (st.bestStreak | 0)) st.bestStreak = K.n; } }
}
// --- quick chat in a squad: four short calls, shown over your soldier and as a note to the squad
const QC = ['Help!', 'On me!', 'Nice!', 'Go go go!'];
S.qcSend = null;
function qcSay(k) { if (!S.net || !S.me) return; S.qcSend = { k, id: (Date.now() % 1e9) + Math.floor(Math.random() * 999), t: S.time }; addNum(S.me.x, S.me.y - 36, QC[k], '#ffffff', true); $('#qcRow').classList.remove('on'); sfx('pick'); }
function qcRead(m, pr) {
  const q = pr && Array.isArray(pr.qc) ? pr.qc : null; if (!q) return;
  const id = +q[0] | 0, k = +q[1] | 0; if (!QC[k] || m.qcId === id) return;
  m.qcId = id;
  if (m.x != null) addNum(m.x, m.y - 36, QC[k], '#ffffff', true);
  toast(m.name + ': ' + QC[k], 1.6); sfx('pick');
}
$('#qcB').onclick = e => { e.stopPropagation(); $('#qcRow').classList.toggle('on'); };
document.querySelectorAll('#qcRow button').forEach(b => b.onclick = e => { e.stopPropagation(); qcSay(+b.dataset.k); });
setInterval(() => { const on = !!(S.net && S.scr === 'game'); $('#qcB').style.display = on ? '' : 'none'; if (!on) $('#qcRow').classList.remove('on'); }, 500);
// --- daily supply drop: come back each day for a few coins; a 7-day streak pays the most
const DAILY = [40, 60, 80, 100, 120, 150, 250];
function dailyCheck() {
  const today = new Date().toDateString(), D = store.get('fr_daily') || {};
  if (D.last === today) return;
  const yest = new Date(Date.now() - 864e5).toDateString(), day = D.last === yest ? Math.min(7, (D.day | 0) + 1) : 1, c = DAILY[day - 1];
  store.set('fr_daily', { last: today, day });
  META.coins += c; saveMeta();
  setTimeout(() => { if (S.scr !== 'menu' || UI.ov) { toast('Daily supply drop: 🪙 ' + c, 2); return; } openOv(`<h2>Daily supply drop</h2><p class="muted">Day ${day} of 7. Come back tomorrow for more; day 7 pays the most.</p><div class="dailyRow">${DAILY.map((v, i) => `<span class="${i < day ? 'got' : ''}${i === day - 1 ? ' now' : ''}"><b>Day ${i + 1}</b>🪙 ${v}</span>`).join('')}</div><div class="row"><button class="main" id="dlOk">Collect 🪙 ${c}</button></div>`); $('#dlOk').onclick = () => { closeOv(); refreshMenu(); sfx('pick'); }; }, 900);
}
setTimeout(dailyCheck, 1200);
// ===== Build 19: six more enemy types =====
// Mountain trooper: quick, circles you and fires short bursts
// Radio operator: hangs back and calls artillery onto where you stand; take him out first
// Hidden sniper: camouflaged; you can't target him from far away until he fires, then he moves
// Kubelwagen: a light car that makes fast passes with a machine gun
// Rocket launcher: a stationary six-tube launcher that rains rockets around you
// Light tank: small and quick, rams and fires its cannon
function newEnemyAI(e, p, toP, dp, dt, slow) {
  const d = EN[e.t], sight = los(S.rm, e.x, e.y, p.x, p.y);
  switch (e.t) {
    case 'mtn': {
      e.side = e.side || (R() < .5 ? -1 : 1); e.swT = (e.swT || rnd(2, 4)) - dt; if (e.swT <= 0) { e.side = -e.side; e.swT = rnd(2, 4); }
      if (!sight || dp > 260) e.ang = steer(e, p.x, p.y, d.spd * slow, dt);
      else { const a = toP + e.side * 1.25; e.ang = steer(e, p.x - Math.cos(a) * 150, p.y - Math.sin(a) * 150, d.spd * slow, dt); }
      if (e.cd <= 0 && sight && dp < 330) { e.cd = rnd(1.4, 1.9); for (let i = 0; i < 2; i++) shootEB(e.x, e.y, toP + rnd(-.05, .05) + i * .03, 175 + i * 15, 0); sfx('eshot'); }
      e.ang = sight ? toP : e.ang; return true;
    }
    case 'radio': {
      if (dp < 220 && roomy(e)) { e.x -= Math.cos(toP) * d.spd * slow * dt; e.y -= Math.sin(toP) * d.spd * slow * dt; }
      else if (dp > 380 || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
      e.ang = toP;
      e.phT = (e.phT || 0) + dt;
      if (e.st === 1) { if (e.stT <= 0) { e.st = 0; for (let i = 0; i < 3; i++) lobShell(e.x, e.y, p.x + rnd(-40, 40), p.y + rnd(-40, 40), 40, 1.4 + i * .25); sfx('whistle'); } }
      else if (e.phT > 5 && dp < 560) { e.phT = 0; e.st = 1; e.stT = .9; }
      if (e.cd <= 0 && sight && dp < 250) { e.cd = rnd(1.8, 2.4); shootEB(e.x, e.y, toP, 160, 0); sfx('eshot'); }
      return true;
    }
    case 'ghost': {
      e.hid = !(e.shotT > 0); e.shotT = Math.max(0, (e.shotT || 0) - dt);
      if (e.st === 1) { if (e.stT > .3) e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 6); if (e.stT <= 0) { e.st = 2; e.stT = 1.2; e.cd = rnd(3.4, 4.2); e.shotT = 1.6; shootEB(e.x + Math.cos(e.ang) * 14, e.y + Math.sin(e.ang) * 14, e.ang, 600, 3); sfx('esnipe'); const a = toP + Math.PI + rnd(-1, 1); e.mvX = clamp(e.x + Math.cos(a) * 120, WALL + 30, W - WALL - 30); e.mvY = clamp(e.y + Math.sin(a) * 120, DOOR_Y + 30, H - WALL - 30); } return true; }
      if (e.st === 2) { steer(e, e.mvX, e.mvY, d.spd * 1.6 * slow, dt); if (e.stT <= 0 || Math.hypot(e.x - e.mvX, e.y - e.mvY) < 10) e.st = 0; return true; }
      if (dp > 520 || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
      e.ang = toP;
      if (e.cd <= 0 && sight && dp < 560) { e.st = 1; e.stT = 1.25; }
      return true;
    }
    case 'kubel': {
      // drive past you, rake you with the gun, swing round and come again
      if (!e.pass || e.passT <= 0 || Math.hypot(e.x - e.pass.x, e.y - e.pass.y) < 30) { const s = R() < .5 ? -1 : 1, a = toP + s * .5; e.pass = { x: clamp(p.x + Math.cos(a) * 200, WALL + 30, W - WALL - 30), y: clamp(p.y + Math.sin(a) * 200, DOOR_Y + 30, H - WALL - 30) }; e.passT = 3.5; }
      e.passT -= dt; e.ang = steer(e, e.pass.x, e.pass.y, d.spd * slow, dt);
      if (e.cd <= 0 && sight && dp < 300) { e.cd = .16; e.burst = (e.burst | 0) + 1; shootEB(e.x, e.y, toP + rnd(-.12, .12), 190, 0); sfx('emg'); if (e.burst >= 6) { e.burst = 0; e.cd = 1.6; } }
      return true;
    }
    case 'nebel': {
      e.ang = toP;
      if (e.st === 1) { if (e.stT <= 0) { e.st = 0; e.cd = rnd(6, 7.5); for (let i = 0; i < 6; i++) lobShell(e.x, e.y, p.x + rnd(-90, 90), p.y + rnd(-90, 90), 32, 1.2 + i * .18); sfx('boom'); S.shake = Math.max(S.shake, 3); } return true; }
      if (e.cd <= 0 && dp < 620) { e.st = 1; e.stT = 1; }
      return true;
    }
    case 'tankette': {
      if (e.st === 2) { e.x += Math.cos(e.ang) * 150 * slow * dt; e.y += Math.sin(e.ang) * 150 * slow * dt; if (e.stT <= 0) { e.st = 0; e.cd = 1.4; } return true; }
      if (dp > 170 || !sight) e.ang = steer(e, p.x, p.y, d.spd * slow, dt); else e.ang = toP;
      if (e.cd <= 0 && sight) { if (dp < 150 && R() < .5) { e.st = 2; e.stT = .7; e.ang = toP; sfx('engine'); } else { e.cd = rnd(2.6, 3.2); shootEB(e.x + Math.cos(toP) * 22, e.y + Math.sin(toP) * 22, toP, 210, 5); sfx('boom'); } }
      return true;
    }
  }
  return enemyAI26(e, p, toP, dp, dt, slow);
}
// a hidden sniper can't be picked out from far away until he gives himself away
const enemyHidden = (e, x, y) => e.hid && dist2(e.x, e.y, x, y) > 190 * 190;
// ===== Build 20: nine more soldiers (four of them silly) and twelve more upgrades =====
// class and upgrade effects layered on top of the base stats
function pstExtra(p, s) {
  const c = p.cls, u = p.up || {};
  if (c === 'scout') { s.spd *= 1.2; s.dodge = Math.min(.7, s.dodge + .15); }
  if (c === 'mg') { s.rate *= 1.25; s.spd *= .9; }
  if (c === 'para') s.spd *= 1.1;
  if (c === 'grandpa') { s.spd *= .85; s.critD += .5; s.dodge = Math.min(.7, s.dodge + .15); }
  if (c === 'lucky') { s.dodge = Math.min(.7, s.dodge + .2); s.crit += .05; }
  if (c === 'bugler') s.dmg *= 1.1;
  // a bugler close by lifts everyone's spirits
  if (p === S.me) for (const m of S.mates.values()) if (m.inGame && !m.dn && m.cls === 'bugler' && m.x != null && dist2(m.x, m.y, p.x, p.y) < 130 * 130) { s.dmg *= 1.15; break; }
  if (u.lucky) { s.crit += .06 * u.lucky; s.critD += .4 * u.lucky; }
  if (u.glass) s.dmg *= 1.3;
  if (u.bigshot) s.dmg *= 1.1;
  if (u.jugg && p.hp > p.mhp * .5) s.armor = Math.min(.75, s.armor + .3);
  return s;
}
// things that tick every frame for the new soldiers and upgrades
function extraTick(p, dt, st) {
  if (S.phase !== 'fight' || p.dn) return;
  // radio operator: an artillery strike on the nearest enemy every 14 seconds
  if (p.cls === 'radioman') { p.radT = (p.radT == null ? 6 : p.radT) - dt; if (p.radT <= 0) { const e = nearestEnemy(p.x, p.y, 420, false); if (e) { p.radT = 18; for (let i = 0; i < 3; i++) S.gren.push({ x0: p.x, y0: p.y, x1: e.x + rnd(-40, 40), y1: e.y + rnd(-40, 40), t: 0, T: .9 + i * .2, real: true, dmg: 32 * st.dmg, mine: true }); sfx('whistle'); addNum(p.x, p.y - 30, 'Fire mission!', '#ffd65a', true); } } }
  // shock grenade: a stunning blast around you
  if (p.up.shockw) { p.shkT = (p.shkT == null ? 2 : p.shkT) - dt; if (p.shkT <= 0) { const near = S.en.filter(e => !e.spawnT && !e.dead && dist2(e.x, e.y, p.x, p.y) < 95 * 95); if (near.length) { p.shkT = 6 - 1.5 * (p.up.shockw - 1); for (const e of near) { hitEnemy(e, 8 * st.dmg, { x: p.x, y: p.y }); addSlow(e); } ring(p.x, p.y, '#9fe3ff', 95); sfx('boom'); } } }
  // rest: patch up while you stand still
  if (p.up.rest && !p.moving && p.hp < p.mhp) { p.restT = (p.restT || 0) + dt; if (p.restT > 1) p.hp = Math.min(p.mhp, p.hp + 3 * p.up.rest * dt); } else p.restT = 0;
}
// guided rounds bend toward the closest enemy
function homeBullet(b, dt) {
  const e = nearestEnemy(b.x, b.y, 150, false); if (!e) return;
  const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx), ta = Math.atan2(e.y - b.y, e.x - b.x), na = a + clamp(angDiff(a, ta), -dt * 4, dt * 4);
  b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
}
// ===== Build 21: backup code. Copies this phone's progress into a code you can paste on another phone
// or into the other version of the game (claude.ai link or GitHub). =====
const BK_SKIP = { fr_pid: 1, fr_rs: 1, fr_peerhost: 1 };
function bkKeys() { const out = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('fr_') && !BK_SKIP[k]) out[k] = localStorage.getItem(k); } } catch (e) { } return out; }
const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function bkMake() {
  const raw = new TextEncoder().encode(JSON.stringify({ v: 1, d: bkKeys() }));
  if (typeof CompressionStream === 'function') {
    try { const gz = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); return 'FR2:' + b64e(gz); } catch (e) { }
  }
  return 'FR1:' + b64e(raw);
}
async function bkRead(code) {
  code = String(code || '').replace(/\s+/g, '');
  let bytes;
  if (code.startsWith('FR2:')) { if (typeof DecompressionStream !== 'function') throw new Error('old'); bytes = new Uint8Array(await new Response(new Blob([b64d(code.slice(4))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  else if (code.startsWith('FR1:')) bytes = b64d(code.slice(4));
  else throw new Error('bad');
  const o = JSON.parse(new TextDecoder().decode(bytes));
  if (!o || o.v !== 1 || !o.d || typeof o.d !== 'object') throw new Error('bad');
  const d = {}; for (const k in o.d) if (/^fr_[a-z0-9_]{1,20}$/.test(k) && !BK_SKIP[k] && typeof o.d[k] === 'string' && o.d[k].length < 400000) d[k] = o.d[k];
  if (!d.fr_meta && !d.fr_prog) throw new Error('empty');
  return d;
}
async function openBackup() {
  audioOn();
  openOv(`<h2>Backup code</h2><p class="muted">Copy this code to move your progress to another phone or to the other version of the game. Your progress stays here too.</p>
<textarea id="bkOut" spellcheck="false" autocapitalize="off" autocorrect="off" style="width:100%;height:84px;font-size:16px;border-radius:10px;padding:8px;background:#0006;color:#fff;border:1px solid #fff3">Making your code…</textarea>
<div class="two" style="margin-top:8px"><button class="main" id="bkCopy">Copy my code</button><button id="bkShare">Share code</button></div>
<p class="muted" style="margin-top:16px">Restore from a code. This replaces the progress on this phone.</p>
<textarea id="bkIn" placeholder="Paste a backup code here" style="width:100%;height:70px;font-size:16px;border-radius:10px;padding:8px;background:#0006;color:#fff;border:1px solid #fff3"></textarea>
<button id="bkGo" style="width:100%;margin-top:8px">Restore</button>
<p class="muted" id="bkMsg" style="min-height:20px"></p>
<button class="ghost" id="bkClose" style="width:100%">Close</button>`);
  const code = await bkMake(); const out = $('#bkOut'); if (out) out.value = code;
  // iPhone and the claude.ai page can block the clipboard, so try the old copy command first (it must run right in the tap),
  // then the clipboard, then leave the whole code selected so a long press can copy it.
  const selAll = () => { out.value = code; out.focus(); out.setSelectionRange(0, code.length); out.select(); };
  $('#bkCopy').onclick = () => {
    selAll(); let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (ok) { toast('Backup code copied', 1.8); return; }
    try { navigator.clipboard.writeText(code).then(() => toast('Backup code copied', 1.8), () => { selAll(); toast('The code is selected. Press and hold it, then tap Copy', 3.5); }); }
    catch (e) { selAll(); toast('The code is selected. Press and hold it, then tap Copy', 3.5); }
  };
  $('#bkShare').onclick = () => {
    if (navigator.share) navigator.share({ text: code }).catch(e => { if (!e || e.name !== 'AbortError') { selAll(); toast('Sharing is blocked here. Press and hold the code, then tap Copy', 3.5); } });
    else { selAll(); toast('Sharing is blocked here. Press and hold the code, then tap Copy', 3.5); }
  };
  out.onfocus = () => setTimeout(() => out.setSelectionRange(0, code.length), 0);
  out.oninput = () => { out.value = code; };
  $('#bkClose').onclick = () => closeOv();
  let armed = null;
  $('#bkGo').onclick = async () => {
    const msg = $('#bkMsg');
    let d; try { d = await bkRead($('#bkIn').value); } catch (e) { msg.textContent = e && e.message === 'old' ? 'This phone can\u2019t open that code. Update iOS and try again.' : 'That code doesn\u2019t look right. Copy the whole code and try again.'; armed = null; return; }
    const lv = (() => { try { return JSON.parse(d.fr_meta || '{}').lv || 1; } catch (e) { return 1; } })();
    if (armed !== $('#bkIn').value) { armed = $('#bkIn').value; msg.textContent = 'That code has a level ' + lv + ' soldier. Tap Restore again to replace this phone\u2019s progress.'; $('#bkGo').textContent = 'Tap again to restore'; return; }
    try { for (const k of Object.keys(bkKeys())) localStorage.removeItem(k); for (const k in d) localStorage.setItem(k, d[k]); } catch (e) { msg.textContent = 'Couldn\u2019t save on this phone.'; return; }
    msg.textContent = 'Restored. Reloading…'; setTimeout(() => { try { location.reload(); } catch (e) { } }, 500);
  };
}
(function () { const b = $('#bBackup'); if (b) b.onclick = () => openBackup(); })();
// ===== Build 21: GitHub version tweaks. Only acts when the page runs off claude.ai with the PeerJS room. =====
const IS_GH = !!(window.claude && window.claude._gh);
if (IS_GH) {
  const f = $('#onInvF'); if (f) f.style.display = 'none';
  const r = $('#bReset'); if (r) r.remove();
  // a squad invite link opens straight into that squad
  try {
    const q = new URLSearchParams(location.search).get('sq');
    const code = String(q || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length === 4) {
      history.replaceState(null, '', location.pathname);
      setTimeout(() => { $('#bOnline').click(); $('#onCode').value = code; if (cleanName($('#onName').value)) $('#onJoin').click(); else onMsg('Type your name, then tap Join.'); }, 400);
    }
  } catch (e) { }
}
// ===== Prison break (Build 31 rework). A bonus round in stage 3 of every mission (not the final bunker).
// No weapons. A wide prison yard full of cover and guards on patrol. Guards look where they walk:
// step into a guard's view cone (or right next to one) and he raises the alarm, guards nearby join in,
// and they chase you down and shoot. One hit or one bite and you're caught, and you sit out at the gate.
// Reach the gate at the top to escape. If anyone in the squad escapes, everyone gets a bonus upgrade.
// If everyone is caught, the game just goes on to the next round. =====
const PR_K = 2, PR_TIME = 120;
const prisonRound = () => !!(S.run && !S.run.hold && !S.run.war && S.run.room === specRoom('prison') && (S.run.stage || 1) === 3 && !CHAPS[S.run.chap - 1].final);
const prisonOn = () => !!(S.pr && !S.pr.done && S.phase === 'fight');
function prisonArena() { setArenaBig(600, 1500); SPAWN.y = H - 60; }
function prisonSetup() {
  S.pr = null; if (!prisonRound()) return;
  const rm = S.rm, r = rng(rm.seed * 7 + 9091);
  rm.prison = 1; rm.obs = [];
  // cover: rows of crates, sheds and short walls with gaps between them, so there is always a way through
  for (let y = H - 190; y > DOOR_Y + 150; y -= 120) {
    let x = WALL + 30 + r() * 50;
    while (x < W - WALL - 80) {
      const big = r() < .3, w = big ? 70 + Math.round(r() * 40) : 26 + Math.round(r() * 26), h = big ? 30 + Math.round(r() * 30) : 24 + Math.round(r() * 16);
      if (x + w > W - WALL - 30) break;
      if (Math.abs(x + w / 2 - CXA) > 30 || r() < .5) rm.obs.push({ x: Math.round(x), y: Math.round(y + (r() - .5) * 40), w, h, k: big ? 1 : 2 });
      x += w + 70 + r() * 90;
    }
  }
  buildNav(rm);
  S.pr = { done: false, t: 0, warned: 0 };
  setTimeout(() => banner('Prison break! Bonus round', 'No weapons. Guards are hunting you. Stay out of their sight and get to the gate. One hit and you\u2019re caught'), 60);
}
const prT = () => (S.pr ? S.pr.t : 0);
// host: put the guards out. More guards in later missions and with a bigger squad
function prisonPlan(n) {
  const chap = S.run.chap, r = rng(S.rm.seed * 13 + 77), cnt = Math.min(20, 7 + Math.round(chap * 1.2) + (n - 1) * 3);
  const pool = ['grunt', 'grunt', 'grunt', 'smgE', 'smgE', 'rusher'].concat(chap >= 3 ? ['officer'] : []).concat(chap >= 2 ? ['dogh'] : []);
  for (let i = 0; i < cnt; i++) {
    let x = 0, y = 0;
    for (let k = 0; k < 30; k++) { x = WALL + 40 + r() * (W - 2 * WALL - 80); y = DOOR_Y + 120 + r() * (H - DOOR_Y - 420); if (!S.rm.obs.some(o => x > o.x - 16 && x < o.x + o.w + 16 && y > o.y - 16 && y < o.y + o.h + 16)) break; }
    S.spawnQ.push({ t: .2 + i * .05, type: pool[Math.floor(r() * pool.length)], x, y, guard: 1 });
  }
  // two sentries by the gate, turning slowly
  for (const s of [-1, 1]) S.spawnQ.push({ t: .3, type: 'grunt', x: CXA + s * 70, y: DOOR_Y + 70, guard: 2 });
}
const prOut = p => p === S.me ? !!p.prOut : !!p.prOut || (p.y != null && p.y < DOOR_Y + 95);
const prTargets = () => playersAlive().filter(p => !prOut(p));
const prSees = (e, p, R, half) => { const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy); if (d > R) return false; if (d > 52 && Math.abs(angDiff(e.ang, Math.atan2(dy, dx))) > half) return false; return los(S.rm, e.x, e.y, p.x, p.y); };
const prRange = () => 160 + (S.run.chap - 1) * 4;
// guard brain: patrol until someone is seen, then the normal enemy brain takes over (chase and shoot).
// Returns true when it handled this enemy for the frame.
function prisonGuard(e, d, dt) {
  if (!e.guard) return false;
  const T = prTargets();
  if (e.alert) {
    if (!T.length) { e.alert = 0; e.sus = 0; e.wp = null; return true; }
    const seen = T.some(p => los(S.rm, e.x, e.y, p.x, p.y) && dist2(p.x, p.y, e.x, e.y) < 420 * 420);
    e.lost = seen ? 0 : (e.lost || 0) + dt;
    if (e.lost > 6) { e.alert = 0; e.sus = 0; e.wp = { x: e.x, y: e.y }; e.lost = 0; return true; }
    return false;
  }
  // look around
  let spot = null;
  for (const p of T) if (prSees(e, p, prRange(), .62)) { spot = p; break; }
  e.sus = spot ? (e.sus || 0) + dt : Math.max(0, (e.sus || 0) - dt * .5);
  if (spot) e.ang += angDiff(e.ang, Math.atan2(spot.y - e.y, spot.x - e.x)) * Math.min(1, dt * 4);
  if (spot && e.sus > .55) { prAlarm(e); return false; }
  if (spot) return true; // stops and stares for a moment first
  if (e.guard === 2) { e.ang = Math.PI / 2 + Math.sin(S.time * .7 + e.id) * 1.1; return true; }
  // walk the beat
  if (!e.wp || dist2(e.x, e.y, e.wp.x, e.wp.y) < 18 * 18 || (e.wpT = (e.wpT || 0) + dt) > 7) {
    e.wpT = 0; e.wp = null;
    for (let k = 0; k < 12; k++) {
      const a = R() * TAU, L = 60 + R() * 160, x = clamp(e.x + Math.cos(a) * L, WALL + 30, W - WALL - 30), y = clamp(e.y + Math.sin(a) * L, DOOR_Y + 110, H - 160);
      if (los(S.rm, e.x, e.y, x, y)) { e.wp = { x, y }; break; }
    }
    if (!e.wp) e.wp = { x: e.x, y: e.y };
  }
  const a = Math.atan2(e.wp.y - e.y, e.wp.x - e.x), v = d.spd * .55;
  e.ang += angDiff(e.ang, a) * Math.min(1, dt * 5);
  e.x += Math.cos(e.ang) * v * dt; e.y += Math.sin(e.ang) * v * dt; collideCircle(S.rm, e, d.r, false, false);
  return true;
}
function prAlarm(e) {
  if (!e.alert) { e.alert = 1; e.lost = 0; e.cd = Math.max(e.cd, .5); addNum(e.x, e.y - 26, '!', '#ff5a3a'); sfx('bark'); }
  for (const o of S.en) if (o.guard && !o.alert && dist2(o.x, o.y, e.x, e.y) < 200 * 200) { o.alert = 1; o.lost = 0; o.cd = Math.max(o.cd, .9); }
  if (S.time > (S.pr.warned || 0)) { S.pr.warned = S.time + 4; toast('Spotted! Run for the gate', 1.4); }
}
// my soldier during the break: move only. Called from updateMe in place of all shooting.
function prisonMe(p, dt) {
  const P = S.pr; if (!P) return;
  P.t += dt;
  p.dashT = 0; p.fireCd = Math.max(p.fireCd, .2);
  if (p.prOut) { p.x = clamp(p.x, WALL + 20, W - WALL - 20); p.y = Math.min(p.y, DOOR_Y + 85); return; }
  if (p.y < DOOR_Y + 85) { p.prOut = true; p.prEsc = true; if (p === S.me) msBump('esc', 1); sfx('stageclr'); toast(S.net ? 'You\u2019re out! Your whole squad gets a bonus' : 'You escaped!', 2); return; }
  const left = PR_TIME - P.t;
  if (left < 30 && !P.w30) { P.w30 = 1; toast('30 seconds until lockdown', 1.6); }
  if (left <= 0) { toast('Lockdown!', 1.2); prisonCaught(p); }
}
function prisonCaught(p) {
  if (p.prOut) return;
  p.prFail = true; p.prOut = true; p.prEsc = false;
  S.shake = 8; sfx('hurt'); burst(p.x, p.y, '#ffe9a8', 14);
  toast(S.net ? 'Caught! If anyone in your squad gets out, you still get the bonus' : 'Caught! No bonus this time', 2.2);
  statAdd('caught', 1);
  // caught soldiers are marched to the gate to wait, so the squad can see they're done
  p.x = CXA + rnd(-50, 50); p.y = DOOR_Y + 70; p.aim = -Math.PI / 2;
}
// every phone: the round ends when everyone is through the gate or caught
function prisonTick(dt) {
  const P = S.pr; if (!P || P.done) return;
  if (S.harness && P.t > PR_TIME + 5 && S.me && !S.me.prOut) prisonCaught(S.me);
  const me = S.me; let allOut = !me || me.dn || me.prOut;
  for (const m of S.mates.values()) if (m.inGame && !m.dn && m.x != null && m.y > DOOR_Y + 95) allOut = false;
  if (!allOut) return;
  P.done = true;
  P.win = prTeamWon();
  toast(P.win ? (S.net ? 'Someone got out! Bonus upgrade for the whole squad' : 'You escaped!') : 'Everyone was caught. On to the next round', 2.2);
  // the guards go back inside so the round can end
  if (S.net !== 'guest') { for (const e of S.en) if (e.guard) burst(e.x, e.y, '#c9c1a8', 6); S.en = S.en.filter(e => !e.guard); S.spawnQ = []; }
}
function prTeamWon() {
  if (S.me && S.me.prEsc) return true;
  for (const m of S.mates.values()) if (m.inGame && m.prEsc) return true;
  return false;
}
const prisonBlocks = () => !!(S.pr && !S.pr.done);
// the bonus: one free upgrade for everyone in the squad if anybody escaped
function prisonReward() {
  const p = S.me; if (!p || !S.pr) return;
  const win = S.pr.done ? S.pr.win : prTeamWon();
  p.prOut = false; p.prFail = false; p.prEsc = false; p.prCaught = 0;
  if (!win) return;
  let id = null; try { const o = offerPicks(p); id = o && o[0]; } catch (e) { id = null; }
  if (!id) return;
  applyPick(p, id);
  setTimeout(() => { banner('Escape bonus', (UP[id] ? UP[id].n : 'New upgrade') + ' is yours'); }, 300);
}
// test bots: pick the step that gets closest to the gate without walking into a guard's view; wait behind cover otherwise
function prisonBot(p) {
  const P = S.pr; if (!P || p.prOut) return { x: (CXA - p.x) * .01, y: -1 };
  const R0 = prRange() + 45, spd = Math.max(60, pst(p).spd), hot = S.en.some(e => e.alert && dist2(e.x, e.y, p.x, p.y) < 300 * 300);
  const danger = (x, y) => { let k = 0; for (const e of S.en) { if (!e.guard || e.spawnT) continue; const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy); if (d < 75) k += 3; else if (d < R0 && Math.abs(angDiff(e.ang, Math.atan2(dy, dx))) < .85 && los(S.rm, e.x, e.y, x, y)) k += e.alert ? 1 : 2; } return k; };
  let best = { x: 0, y: 0 }, bs = -1e9;
  for (let k = 0; k <= 16; k++) {
    const a = k === 16 ? 0 : k / 16 * TAU, m = k === 16 ? 0 : 1, x = p.x + Math.cos(a) * spd * .6 * m, y = p.y + Math.sin(a) * spd * .6 * m;
    if (x < WALL + 16 || x > W - WALL - 16 || y > H - 20 || S.rm.obs.some(o => x > o.x - 12 && x < o.x + o.w + 12 && y > o.y - 12 && y < o.y + o.h + 12)) continue;
    const sc = -(y - DOOR_Y) * (hot ? 1.6 : 1) - Math.abs(x - CXA) * .15 - danger(x, y) * (hot ? 60 : 400);
    if (sc > bs) { bs = sc; best = { x: Math.cos(a) * m, y: Math.sin(a) * m }; }
  }
  return best;
}
// 2D view (phones without 3D): the guards' view cones
function drawPrison(g) {
  const P = S.pr; if (!P || P.done) return;
  const R0 = prRange();
  for (const e of S.en) {
    if (!e.guard && !S.net) continue;
    g.fillStyle = e.alert ? 'rgba(255,70,50,.22)' : (e.sus > 0 ? 'rgba(255,170,60,.26)' : 'rgba(255,240,170,.18)');
    g.beginPath(); g.moveTo(e.x, e.y); g.arc(e.x, e.y, e.alert ? 60 : R0, e.ang - .62, e.ang + .62); g.closePath(); g.fill();
  }
}
// ===== Build 22: every stage boss is one of a kind. Each mission's 4 stage bosses get their own name,
// their own paint and two signature attacks on top of their vehicle's usual ones. No two bosses share
// the same pair, so all 40 stage bosses play differently. The generals already learn and Hitler is Hitler. =====
// names by vehicle, handed out in mission order so each one is used once
const BOSS_NAMES = {
  dozer: ['Iron Boar', 'Beach Breaker', 'Rubble King', 'Steeple Hammer', 'Snow Bear', 'Bridge Burner', 'Mill Grinder', 'Cobble Crusher', 'Steel Ogre', 'Rail Splitter', 'Granite Fist', 'Avenue Brute', 'Dock Kraken', 'Harbor Hammer', 'Gravel Gut', 'Old Rumble'],
  walker: ['Hedge Cutter', 'Old Thunder', 'Mudlark', 'Brick Biter', 'Frostbite', 'White Widow', 'River Serpent', 'Iron Ferryman', 'Church Bell', 'Smokestack', 'Tunnel Rat', 'The Iron Choir', 'Depth Charge', 'Rust Bucket', 'Ditch Digger', 'Lead Wagon'],
  gunship: ['The Tide Crusher', 'The Orchard Wolf', 'The Night Bell', 'The Black Pine', 'The Gray Heron', 'Hangar Hound', 'Sky Anvil', 'Propeller Pete', 'The Red Kite', 'The Lantern', 'The Last Gate', 'The Black Anchor', 'Storm Crow', 'Night Owl', 'Thunderbird', 'Iron Gull']
};
const BOSS_NAME_AT = (() => { const n = { dozer: 0, walker: 0, gunship: 0 }, out = {}; for (let c = 1; c <= 10; c++) for (let st = 1; st <= 4; st++) { const t = STAGE_BOSSES[(c + st) % 3]; out[c + ':' + st] = BOSS_NAMES[t][n[t]++ % BOSS_NAMES[t].length]; } return out; })();
const BOSS_MOVES = {
  nova: 'Shell ring', mines: 'Shell rain', volley: 'Rapid fire', reinforce: 'Reinforcements', flame: 'Flame spray',
  cross: 'Cross barrage', armor: 'Armor up', smoke: 'Smoke and vanish', rage: 'Rage when hurt', wall: 'Bullet wall'
};
const BM_KEYS = Object.keys(BOSS_MOVES);
// all 45 pairs of the 10 moves, shuffled once so neighbors differ
const BOSS_PAIRS = (() => { const out = []; for (let i = 0; i < BM_KEYS.length; i++) for (let j = i + 1; j < BM_KEYS.length; j++) out.push([BM_KEYS[i], BM_KEYS[j]]); const r = rng(4242); for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; } return out; })();
const isStageBossT = t => t === 'dozer' || t === 'walker' || t === 'gunship';
function bossProfile(chap, stage) {
  if (chap < 1 || chap > 10 || stage < 1 || stage > 4) return null;
  const idx = (chap - 1) * 4 + (stage - 1), pair = BOSS_PAIRS[idx % BOSS_PAIRS.length];
  const hue = (idx * 137.508) % 360;
  return { idx, name: BOSS_NAME_AT[chap + ':' + stage], moves: pair, tint: 'hsl(' + hue.toFixed(0) + ',45%,42%)' };
}
// the profile for a boss on the field right now (every phone works it out the same way)
function bossOf(e) {
  if (!e || !isStageBossT(e.t) || !S.run || S.run.hold || !S.rm || !S.rm.boss || S.cap) return null;
  if ((S.run.stage || 1) >= stagesOf(S.run.chap, S.run.short)) return null;
  return bossProfile(S.run.chap, S.run.stage || 1);
}
function bossTitle(t, e) {
  const P = e ? bossOf(e) : (isStageBossT(t) && S.run && S.rm && S.rm.boss && !S.cap && (S.run.stage || 1) < stagesOf(S.run.chap, S.run.short) ? bossProfile(S.run.chap, S.run.stage || 1) : null);
  return P ? P.name : EN[t] ? EN[t].name : t;
}
function bossIntro() {
  const P = S.rm && S.rm.boss && S.spawnQ[0] && isStageBossT(S.spawnQ[0].type) && !S.cap && (S.run.stage || 1) < stagesOf(S.run.chap, S.run.short) ? bossProfile(S.run.chap, S.run.stage || 1) : null;
  if (!P) return false;
  banner(P.name, EN[S.spawnQ[0].type].name + ' · ' + P.moves.map(m => BOSS_MOVES[m]).join(' · '));
  return true;
}
// the host: signature attacks, one every few seconds, alternating between the boss's two
function bossSig(e, p, toP, dt) {
  const P = bossOf(e); if (!P || e.spawnT > 0) return;
  if (P.moves.includes('rage') && e.hp < e.mhp * .5 && !e.raged) { e.raged = 1; e.mk = Math.max(e.mk || 1, 1.35); e.elite = 1; addNum(e.x, e.y - 40, 'RAGE', '#ff5a3a', true); S.shake = Math.max(S.shake, 6); }
  e.sgT = (e.sgT == null ? 3.5 : e.sgT) - dt * (e.raged ? 1.35 : 1);
  if (e.sgQ) { e.sgQT -= dt; if (e.sgQT <= 0) { const q = e.sgQ.shift(); if (q) { q(); e.sgQT = e.sgQd || .12; } if (!e.sgQ.length) e.sgQ = null; } }
  if (e.sgT > 0) return;
  const act = P.moves.filter(m => m !== 'rage'); if (!act.length) return;
  const m = act[(e.sgN = (e.sgN || 0) + 1) % act.length];
  e.sgT = 5.2 + (e.mhp > 3000 ? 0 : .6);
  const pl = playersAlive(); if (!pl.length) return;
  const tgt = pl[Math.floor(R() * pl.length)];
  if (m === 'nova') { e.sgQ = [0, 1].map(k => () => { for (let i = 0; i < 24; i++) shootEB(e.x, e.y, i * TAU / 24 + k * .13, 120, 1); }); e.sgQT = 0; e.sgQd = .35; }
  else if (m === 'mines') { for (let i = 0; i < 6; i++) lobShell(e.x, e.y, tgt.x + rnd(-110, 110), tgt.y + rnd(-110, 110), 34, 1.1 + i * .12); }
  else if (m === 'volley') { e.sgQ = Array.from({ length: 6 }, () => () => { const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); shootEB(e.x, e.y, a + rnd(-.06, .06), 300, 2); }); e.sgQT = 0; e.sgQd = .12; }
  else if (m === 'reinforce') { if (S.en.length < 9) for (let i = 0; i < 3; i++) { const a = i * TAU / 3, x = clamp(e.x + Math.cos(a) * 60, WALL + 20, W - WALL - 20), y = clamp(e.y + Math.sin(a) * 60, DOOR_Y + 30, H - 60); const g = spawnEnemy(S.run.chap > 4 && i === 0 ? 'smgE' : 'grunt', x, y, true); g.hp = g.mhp = Math.round(g.mhp * .8); } toast(P.name + ' called for help!', 1.4); }
  else if (m === 'flame') { e.sgQ = [0, 1, 2].map(() => () => { const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); for (let i = 0; i < 9; i++) shootEB(e.x, e.y, a - .5 + i * .125, 150, 0); }); e.sgQT = 0; e.sgQd = .3; }
  else if (m === 'cross') { for (let i = -2; i <= 2; i++) { lobShell(e.x, e.y, tgt.x + i * 46, tgt.y, 30, 1.2 + Math.abs(i) * .1); if (i) lobShell(e.x, e.y, tgt.x, tgt.y + i * 46, 30, 1.2 + Math.abs(i) * .1); } }
  else if (m === 'armor') { e.armT = S.time + 3.2; addNum(e.x, e.y - 40, 'ARMOR UP', '#cfd6dc', true); sfx('clank'); }
  else if (m === 'smoke') { for (let i = 0; i < 10; i++) burst(e.x + rnd(-40, 40), e.y + rnd(-40, 40), '#9a9a9a', 3); e.hid = 1; e.hidT = S.time + 2.4; const nx = e.x < CXA ? CXA + rnd(60, W / 2 - 80) : CXA - rnd(60, W / 2 - 80); e.x = clamp(nx, WALL + 40, W - WALL - 40); }
  else if (m === 'wall') { const a = Math.atan2(tgt.y - e.y, tgt.x - e.x), gap = Math.floor(R() * 14) + 3; for (let i = 0; i < 20; i++) if (i !== gap && i !== gap + 1) shootEB(e.x, e.y, a - 1.2 + i * .126, 125, 0); }
}
// called every frame for each boss on the host, after its own attacks
function bossSigTick(e, dt) { if (e.hidT && S.time > e.hidT) { e.hid = 0; e.hidT = 0; } }
const bossArmor = e => (e.armT && S.time < e.armT ? .25 : 1);
// ===== Build 23: Hold the Line is a full war. One hilltop camp that never changes, an AI squad that
// fights beside you, takes hits and can die, endless waves that grow, and a war chest between waves to
// train your squad, upgrade your own gun and build defenses. The squad leader's phone runs the squad and
// the defenses and sends them to everyone; each phone spends its own war points. =====
// Build 26: every squadmate has a name and a nickname, the same on every phone in the squad
const HB_FIRST = ['Danny', 'Eddie', 'Walt', 'Frankie', 'Joe', 'Mickey', 'Hank', 'Leo', 'Ray', 'Sammy', 'Gus', 'Teddy', 'Lou', 'Charlie', 'Jimmy', 'Bill', 'Stan', 'Ernie', 'Al', 'Vic', 'Mo', 'Benny', 'Russ', 'Pete', 'Earl'];
const HB_NICK = ['Lucky', 'Tex', 'Brooklyn', 'Whistler', 'Moose', 'Sparky', 'Preacher', 'Slim', 'Tiny', 'Hollywood', 'Kid', 'Bookie', 'Cookie', 'Shorty', 'Ace', 'Red', 'Boots', 'Chips', 'Mule', 'Professor'];
const HB_LAST = ['Reyes', 'Kowalski', 'Brooks', 'Haney', 'Dukes', 'Novak', 'Miller', 'Ortiz', 'Sullivan', 'Moretti', 'Jensen', 'Carter', 'Delgado', 'Walsh', 'Bianchi', 'Okafor', 'Nakamura', 'Pruitt', 'Lindqvist', 'Hollis', 'Dawson', 'Ramirez', 'Kaminski', 'Whitaker'];
const HB_ROLE = { rifle: 'Rifleman', mg: 'Machine gunner', scout: 'Scout', medic: 'Medic' };
function hbName(id, cls) {
  const s = Math.abs((S.run && S.run.seed) | 0);
  const rank = ['Pvt.', 'Pvt.', 'PFC', 'Cpl.', 'Sgt.'][(id * 3 + s) % 5], first = HB_FIRST[(id * 11 + s) % HB_FIRST.length], last = HB_LAST[(id * 7 + (s >> 3)) % HB_LAST.length];
  const nick = cls === 'medic' ? 'Doc' : HB_NICK[(id * 3 + (s >> 5)) % HB_NICK.length];
  return { full: `${rank} ${first} "${nick}" ${last}`, tag: nick, last };
}
const HB_NAMES = HB_FIRST; // kept for older code
const HB_DEF_T = ['mg', 'wall', 'wire', 'mine', 'mortar'];
const holdOn = () => !!(S.run && S.run.hold);
const holdWave = () => S.run ? ((S.run.stage || 1) - 1) * 10 + S.run.room : 0;
// Build 25: the camp sits in the middle of a field that fits on the screen, and the enemy comes from
// every edge, close in. It starts with nothing but a flag: every bit of cover is something you buy.
const hbCY = () => Math.round(H / 2);
function holdArena() { setArenaBig(1200, 1600); SPAWN.y = hbCY() + 30; }
const hbRing = () => ({ rx: Math.min(W / 2 - 70, 140), ry: Math.min(H / 2 - 210, 130) });
// fixed spots, worked out from the arena so every phone agrees
function hbSpots() {
  const cy = hbCY(), { rx, ry } = hbRing(), out = (dx, dy, m) => ({ x: clamp(CXA + dx, WALL + m, W - WALL - m), y: clamp(cy + dy, DOOR_Y + m, H - WALL - m) });
  const ang = (n, off) => Array.from({ length: n }, (_, i) => off + i * TAU / n);
  return {
    post: ang(6, -Math.PI / 2).map(a => out(Math.cos(a) * 50, Math.sin(a) * 50, 20)).concat(ang(10, -Math.PI / 2 + .3).map(a => out(Math.cos(a) * 88, Math.sin(a) * 80, 20))),
    mg: ang(4, -Math.PI / 4).map(a => out(Math.cos(a) * rx * .7, Math.sin(a) * ry * .7, 30)),
    wall: ang(8, -Math.PI / 2).map(a => { const o = out(Math.cos(a) * rx, Math.sin(a) * ry, 30); o.v = Math.abs(Math.cos(a)) > .75; return o; }),
    wire: [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => { const v = dx !== 0, o = out(dx * (rx + 45), dy * (ry + 60), 26); o.w = v ? 26 : 120; o.h = v ? 100 : 26; return o; }),
    mine: ang(10, -Math.PI / 2 + .3).map(a => out(Math.cos(a) * (rx + 40), Math.sin(a) * (ry + 80), 20)),
    mortar: [[-38, 22], [38, 22]].map(([dx, dy]) => out(dx, dy, 30))
  };
}
// the camp: just the flag. Walls you buy are the only cover.
function genHoldCamp(chap) {
  const rm = { seed: 777, chap, room: 1, g: 9999, boss: false, obs: [], cells: [], hold: 1, ver: 0, flag: { x: CXA, y: hbCY() } };
  hbWallsInto(rm);
  buildNav(rm);
  return rm;
}
function hbWallsInto(rm) {
  rm.obs = rm.obs.filter(o => !o.hbw);
  const sp = hbSpots();
  for (const d of S.defs || []) if (d.t === 'wall' && sp.wall[d.slot]) { const s = sp.wall[d.slot]; rm.obs.push(s.v ? { x: Math.round(s.x - 12), y: Math.round(s.y - 30), w: 24, h: 60, k: 1, hbw: 1 } : { x: Math.round(s.x - 30), y: Math.round(s.y - 12), w: 60, h: 24, k: 1, hbw: 1 }); }
}
function hbRebuildWalls() { if (!S.rm || !S.rm.hold) return; hbWallsInto(S.rm); buildNav(S.rm); S.rm.ver = (S.rm.ver || 0) + 1; S.flowAll = bfs(S.rm, [navCell(SPAWN.x, SPAWN.y)]); S.botPath = bfs(S.rm, [navCell(CXA, 30)]); }
// a fresh war: three riflemen, no defenses, an empty war chest
function holdInit() {
  if (!holdOn() || S.hbRun === S.run) return;
  S.hbRun = S.run; S.hbNextId = 0; S.hbFallen = []; S.defs = []; S.hbUp = {}; S.hbFx = []; S.hbFxId = 0; S.hbFxSeen = 0; S.hbBang = []; S.hbArtyN = null; S.hbPts = 40; S.hbLv = 0; S.hbReq = []; S.hbSeq = 0; S.hbDefV = 0;
  S.allies = []; S.hbOwn = {};
  const seats = [hbSeat(), ...[...S.mates.values()].map(m => m.seat | 0)].filter((v, i, a) => a.indexOf(v) === i);
  for (const st of seats) for (let i = 0; i < (seats.length > 1 ? 2 : 3); i++) hbRecruit(true, st);
}
function hbRecruit(free, own = hbSeat()) {
  const sp = hbSpots(), used = new Set(S.allies.filter(a => !a.dead).map(a => a.slot));
  const dead = S.allies.find(a => a.dead && (a.own | 0) === own); let slot = -1;
  for (let i = 0; i < sp.post.length; i++) if (!used.has(i)) { slot = i; break; }
  if (slot < 0) return false;
  const lv = hbO(own, 'lv'), mhp = Math.round((120 + 14 * (S.run.chap - 1)) * (1 + .25 * lv)), p = sp.post[slot];
  S.hbNextId = Math.max(S.hbNextId | 0, ...S.allies.map(x => x.id + 1));
  const a = { id: S.hbNextId++, own, slot, kills: 0, hbAlly: 1, x: p.x, y: p.y, hp: mhp, mhp, cd: R() * .5, aim: -Math.PI / 2, dead: false, shots: 0, moving: false, cls: ['rifle', 'mg', 'rifle', 'scout', 'rifle', 'medic'][slot % 6] };
  const nm = hbName(a.id, a.cls); a.name = nm.full; a.tag = nm.tag; a.w0 = holdWave();
  if (dead) { (S.hbFallen = S.hbFallen || []).push({ name: dead.name, w: dead.fellW || holdWave(), k: dead.kills | 0 }); }
  if (dead) S.allies[S.allies.indexOf(dead)] = a; else S.allies.push(a);
  if (!free) toast(a.name + (own === hbSeat() ? ' joins your squad' : ' joins a squadmate\u2019s squad'), 1.8);
  return true;
}
// enemies go after squadmates and defenses too
function holdTargets() {
  const out = [];
  if (!holdOn()) return out;
  for (const a of S.allies || []) if (!a.dead) out.push(a);
  for (const d of S.defs || []) if (d.t === 'mg' && d.hp > 0) out.push(d);
  return out;
}
const hbAllyDmg = own => (8.5 + 1.5 * (S.run.chap - 1)) * (1 + .25 * hbO(own, 'lv')) * (1 + .03 * holdWave());
// the host: the squad, the MG nests, wire and mines, every frame of a wave
function holdTick(dt) {
  if (!holdOn() || !S.allies) return;
  const fight = S.phase === 'fight', sp = hbSpots();
  const cy = hbCY(), { rx, ry } = hbRing(), live = S.allies.filter(a => !a.dead);
  for (const a of S.allies) {
    if (a.dead) continue;
    const post = sp.post[a.slot] || { x: a.x, y: a.y };
    const tgt = fight ? nearestEnemy(a.x, a.y, 360, true) || nearestEnemy(a.x, a.y, 520, false) : null;
    // Build 24: the squad moves. They shift to the side of the camp under attack, spread out, strafe
    // while they shoot, back off from anyone too close, and the medic runs to whoever is hurt.
    a.mvT = (a.mvT || 0) - dt;
    if (a.mvT <= 0 || a.gx == null) {
      a.mvT = (a.cls === 'mg' ? 4 : a.cls === 'scout' ? 1.8 : 2.6) + R() * 1.5;
      let gx = post.x + rnd(-30, 30), gy = post.y + rnd(-30, 30);
      if (fight && tgt) {
        const th = Math.atan2(tgt.y - cy, tgt.x - CXA), reach = a.cls === 'scout' ? .8 : a.cls === 'mg' ? .6 : .74, spread = ((live.indexOf(a) + .5) - live.length / 2) * .32 + rnd(-.15, .15), k = th + spread;
        gx = CXA + Math.cos(k) * rx * reach; gy = cy + Math.sin(k) * ry * reach;
      }
      if (a.cls === 'medic') { const hurt = live.filter(b => b !== a && b.hp < b.mhp * .7).sort((p, q) => p.hp / p.mhp - q.hp / q.mhp)[0]; if (hurt) { gx = hurt.x + rnd(-25, 25); gy = hurt.y + rnd(-25, 25); a.mvT = 1.2; } }
      a.gx = clamp(gx, CXA - rx * .8, CXA + rx * .8); a.gy = clamp(gy, cy - ry * .8, cy + ry * .8);
    }
    let gx = a.gx, gy = a.gy;
    if (tgt) {
      const dd = dist2(tgt.x, tgt.y, a.x, a.y), side = Math.atan2(tgt.y - a.y, tgt.x - a.x) + Math.PI / 2, sw = Math.sin(S.time * 1.7 + a.id * 2.1) * 22;
      gx += Math.cos(side) * sw; gy += Math.sin(side) * sw;
      if (dd < 80 * 80) { const k = Math.atan2(a.y - tgt.y, a.x - tgt.x); gx = a.x + Math.cos(k) * 50; gy = a.y + Math.sin(k) * 50; }
    }
    const dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy);
    a.moving = d > 6; if (a.moving) { const s = Math.min(d, (a.cls === 'scout' ? 110 : 92) * dt); a.x += dx / d * s; a.y += dy / d * s; collideCircle(S.rm, a, 10, false, false); }
    if (tgt) {
      const ta = Math.atan2(tgt.y - a.y, tgt.x - a.x); a.aim += angDiff(a.aim, ta) * Math.min(1, dt * 10);
      a.cd -= dt;
      if (a.cd <= 0 && Math.abs(angDiff(a.aim, ta)) < .3 && dist2(tgt.x, tgt.y, a.x, a.y) < (380 * (1 + .15 * hbO(a.own, 'aim'))) ** 2) {
        a.cd = (a.cls === 'mg' ? .22 : .5) / (1 + .1 * hbO(a.own, 'lv')); a.shots++;
        const sa = a.aim + rnd(-.06, .06);
        addPB({ x: a.x + Math.cos(sa) * 12, y: a.y + Math.sin(sa) * 12, vx: Math.cos(sa) * 480, vy: Math.sin(sa) * 480, life: .8, dmg: hbAllyDmg(a.own) * (a.cls === 'mg' ? .55 : 1) * (1 + .15 * hbO(a.own, 'aim')), r: 3, kind: 'smg', pierce: 0, bounce: 0, real: true, owner: a, thru: 1 });
      }
    } else a.aim += angDiff(a.aim, Math.atan2(a.y - cy, a.x - CXA)) * Math.min(1, dt * 2);
    if (a.cls === 'medic' && fight) for (const b of S.allies) if (!b.dead && b !== a && dist2(a.x, a.y, b.x, b.y) < 120 * 120) b.hp = Math.min(b.mhp, b.hp + 2.5 * (1 + hbO(a.own, 'med')) * dt);
    if (fight && hbO(a.own, 'med')) a.hp = Math.min(a.mhp, a.hp + a.mhp * .006 * hbO(a.own, 'med') * dt);
    // grenades: every few seconds, at whoever is close
    if (fight && hbO(a.own, 'nade') && tgt) { a.nT = (a.nT == null ? 2 + R() * 4 : a.nT) - dt; if (a.nT <= 0 && dist2(tgt.x, tgt.y, a.x, a.y) < 260 * 260) { a.nT = 10 / hbO(a.own, 'nade') + R() * 3; hbBang(tgt.x + rnd(-10, 10), tgt.y + rnd(-10, 10), .8, 55, 30 * (1 + .08 * holdWave()) * (1 + .2 * hbO(a.own, 'lv'))); } }
  }
  for (const d of S.defs) {
    if (d.t === 'mg' && d.hp > 0) {
      const s = sp.mg[d.slot]; if (!s) continue; d.x = s.x; d.y = s.y;
      const tgt = fight ? nearestEnemy(d.x, d.y, 380, true) : null;
      if (tgt) {
        const ta = Math.atan2(tgt.y - d.y, tgt.x - d.x); d.aim = (d.aim == null ? -Math.PI / 2 : d.aim) + angDiff(d.aim == null ? -Math.PI / 2 : d.aim, ta) * Math.min(1, dt * 8);
        d.cd = (d.cd || 0) - dt;
        if (d.cd <= 0) { d.cd = .15; d.shots = (d.shots || 0) + 1; const sa = d.aim + rnd(-.08, .08); addPB({ x: d.x + Math.cos(sa) * 18, y: d.y + Math.sin(sa) * 18, vx: Math.cos(sa) * 520, vy: Math.sin(sa) * 520, life: .8, dmg: hbAllyDmg() * .5 * (1 + .3 * hbU('nest')), r: 3, kind: 'smg', pierce: 0, bounce: 0, real: true, owner: d, thru: 1 }); }
      }
    }
  }
  if (!fight) return;
  // mortar pits shell the biggest group; a bought barrage opens the wave
  for (const d of S.defs) if (d.t === 'mortar') {
    d.cd = (d.cd == null ? 2 : d.cd) - dt; if (d.cd > 0) continue; d.cd = 4.5;
    let best = null, bn = 0; const cy0 = hbCY();
    for (const e of S.en) { if (e.spawnT || dist2(e.x, e.y, CXA, cy0) < 80 * 80) continue; let n = 0; for (const f of S.en) if (dist2(e.x, e.y, f.x, f.y) < 70 * 70) n++; if (n > bn) { bn = n; best = e; } }
    if (best) { d.shots = (d.shots || 0) + 1; hbBang(best.x, best.y, 1.1, 70, 40 * (1 + .08 * holdWave())); }
  }
  if (hbU('arty') && S.fightT > 1.5) {
    if (S.hbArtyN == null) { S.hbArtyN = 12; S.hbArtyT = 0; toast('Artillery incoming!', 1.4); }
    S.hbArtyT -= dt;
    if (S.hbArtyT <= 0) { S.hbArtyT = .9; const ok = S.en.filter(e => !e.spawnT && dist2(e.x, e.y, CXA, hbCY()) > 110 * 110), e = ok[Math.floor(R() * ok.length)]; if (e) hbBang(e.x + rnd(-20, 20), e.y + rnd(-20, 20), 1, 80, 70 * (1 + .08 * holdWave())); if (--S.hbArtyN <= 0) { S.hbUp.arty = 0; S.hbArtyN = null; } }
  }
  for (const b of S.hbBang || []) { b.t -= dt; if (b.t > 0) continue; b.done = true; boom(b.x, b.y, b.r); S.shake = Math.max(S.shake, 4); sfx('boom'); for (const e of S.en.slice()) if (!e.spawnT && dist2(e.x, e.y, b.x, b.y) < (b.r + e.r) ** 2) hitEnemy(e, b.dmg, { x: b.x, y: b.y }); S.hbFx = (S.hbFx || []).concat([{ id: ++S.hbFxId, x: Math.round(b.x), y: Math.round(b.y), r: b.r, t: S.time }]).filter(f => S.time - f.t < 1.2).slice(-8); }
  S.hbBang = (S.hbBang || []).filter(b => !b.done);
  // wire slows and cuts whoever walks through it; mines go off under the first enemy to step on them
  for (const d of S.defs) {
    if (d.t === 'wire') { const s = sp.wire[d.slot]; if (!s) continue; for (const e of S.en) if (!e.spawnT && !EN[e.t].fly && Math.abs(e.x - s.x) < s.w / 2 + e.r && Math.abs(e.y - s.y) < s.h / 2 + e.r) { e.slowT = Math.max(e.slowT || 0, .35); e.wireT = (e.wireT || 0) + dt; if (e.wireT > .5) { e.wireT = 0; hitEnemy(e, 6 * (1 + .1 * holdWave()), { x: s.x, y: s.y }); } } }
    else if (d.t === 'mine' && d.hp > 0) { const s = sp.mine[d.slot]; if (!s) continue; const e = S.en.find(e => !e.spawnT && !EN[e.t].fly && dist2(e.x, e.y, s.x, s.y) < (e.r + 14) ** 2); if (e) { d.hp = 0; boom(s.x, s.y, 70); S.shake = Math.max(S.shake, 6); sfx('boom'); for (const x of S.en.slice()) if (!x.spawnT && dist2(x.x, x.y, s.x, s.y) < 75 * 75) hitEnemy(x, 55 * (1 + .08 * holdWave()), { x: s.x, y: s.y }); } }
  }
  if (S.defs.some(d => d.t === 'mine' && d.hp <= 0)) { S.defs = S.defs.filter(d => !(d.t === 'mine' && d.hp <= 0)); S.hbDefV++; }
  // incoming fire and enemies in close hurt squadmates and nests
  const ds = S.run.dmgS || 1;
  for (const t of holdTargets()) {
    const r = t.t === 'mg' ? 18 : 10, hp0 = t.hp;
    for (const b of S.eb) if (!b.gone && dist2(b.x, b.y, t.x, t.y) < (r + (EB_KIND[b.k] ? EB_KIND[b.k].r : 4)) ** 2) { b.gone = true; t.hp -= (EB_KIND[b.k] ? EB_KIND[b.k].dmg : 10) * ds * .7; spark(b.x, b.y, '#ffb12b'); }
    for (const e of S.en) if (!e.spawnT && !EN[e.t].fly && dist2(e.x, e.y, t.x, t.y) < (e.r + r + 4) ** 2) t.hp -= EN[e.t].touch * ds * dt * .9;
    for (const h of S.hz) if (!h.hbDone && S.time >= h.land && dist2(h.x, h.y, t.x, t.y) < (h.r + r) ** 2) t.hp -= 30 * ds;
    if (t.t !== 'mg' && hbO(t.own, 'arm') && t.hp < hp0) t.hp = hp0 - (hp0 - t.hp) * (1 - .12 * hbO(t.own, 'arm'));
    if (t.hp <= 0) {
      t.hp = 0; burst(t.x, t.y, '#888', 18);
      if (t.t === 'mg') { boom(t.x, t.y, 40); toast('An MG nest was knocked out', 1.6); S.defs = S.defs.filter(d => d !== t); S.hbDefV++; }
      else { t.dead = true; t.fellW = holdWave(); toast(t.name + ' is down!', 2); sfx('hurt'); }
    }
  }
  for (const h of S.hz) if (S.time >= h.land) h.hbDone = true;
}
function hbBang(x, y, t, r, dmg) { (S.hbBang = S.hbBang || []).push({ x, y, t, r, dmg }); }
// ---------- the war chest between waves ----------
// Build 25: many more upgrades, in three tabs. lv/mx show how far each one goes.
const hbU = k => (S.hbUp || {})[k] | 0;
// Build 36: in a squad, each player owns their own soldiers and squad upgrades; defenses stay shared
const hbSeat = () => S.seat | 0;
const hbO = (own, k) => ((S.hbOwn || {})[own | 0] || {})[k] | 0;
const hbMy = k => hbO(hbSeat(), k);
const hbCap = () => { const n = (S.run && S.run.n) || 1; return n <= 1 ? 6 : n === 2 ? 5 : 4; };
const hbMe = k => S.me[k] | 0;
const hbLive = (own = hbSeat()) => (S.allies || []).filter(a => !a.dead && (a.own | 0) === own).length;
const HB_SHOP = [
  { id: 'recruit', sec: 'Squad', n: 'Recruit', d: 'Add a soldier to your squad, or replace one of yours who fell.', c: () => 45 + 10 * hbLive(), team: 1, lv: () => hbLive(), mx: 6, ok: () => hbLive() < hbCap() },
  { id: 'train', sec: 'Squad', n: 'Train', d: '+25% health and damage for your soldiers, faster fire.', c: () => 70 + 45 * hbMy('lv'), team: 1, lv: () => hbMy('lv'), mx: 8, ok: () => hbMy('lv') < 8 },
  { id: 'medkit', sec: 'Squad', n: 'Patch up', d: 'Your soldiers and the nests back to full health.', c: () => 25, team: 1, ok: () => (S.allies || []).some(a => !a.dead && (a.own | 0) === hbSeat() && a.hp < a.mhp) || (S.defs || []).some(d => d.t === 'mg' && d.hp < d.mhp) },
  { id: 'sqArm', sec: 'Squad', n: 'Helmets & vests', d: 'Your soldiers take 12% less damage.', c: () => 55 + 35 * hbMy('arm'), team: 1, lv: () => hbMy('arm'), mx: 4, ok: () => hbMy('arm') < 4 },
  { id: 'sqNade', sec: 'Squad', n: 'Grenades', d: 'Your soldiers throw grenades at the enemy.', c: () => 60 + 45 * hbMy('nade'), team: 1, lv: () => hbMy('nade'), mx: 3, ok: () => hbMy('nade') < 3 },
  { id: 'sqMed', sec: 'Squad', n: 'Field medics', d: 'Your soldiers heal during the fight.', c: () => 50 + 35 * hbMy('med'), team: 1, lv: () => hbMy('med'), mx: 3, ok: () => hbMy('med') < 3 },
  { id: 'sqAim', sec: 'Squad', n: 'Marksmen', d: 'Your soldiers shoot farther and hits 15% harder.', c: () => 50 + 35 * hbMy('aim'), team: 1, lv: () => hbMy('aim'), mx: 4, ok: () => hbMy('aim') < 4 },
  { id: 'gdmg', sec: 'Your gun', n: 'Heavier rounds', d: 'Your gun hits 15% harder.', c: () => 40 + 30 * hbMe('hbDmg'), lv: () => hbMe('hbDmg'), mx: 10, ok: () => hbMe('hbDmg') < 10 },
  { id: 'grate', sec: 'Your gun', n: 'Faster trigger', d: 'Your gun fires 10% faster.', c: () => 40 + 30 * hbMe('hbRate'), lv: () => hbMe('hbRate'), mx: 10, ok: () => hbMe('hbRate') < 10 },
  { id: 'gcrit', sec: 'Your gun', n: 'Steady aim', d: '+8% chance of a critical hit.', c: () => 35 + 25 * hbMe('hbCrit'), lv: () => hbMe('hbCrit'), mx: 5, ok: () => hbMe('hbCrit') < 5 },
  { id: 'gpierce', sec: 'Your gun', n: 'Armor piercing', d: 'Shots go through one more enemy.', c: () => 70 + 60 * hbMe('hbPierce'), lv: () => hbMe('hbPierce'), mx: 2, ok: () => hbMe('hbPierce') < 2 },
  { id: 'grange', sec: 'Your gun', n: 'Long barrel', d: 'Your shots fly 20% farther.', c: () => 30 + 20 * hbMe('hbRange'), lv: () => hbMe('hbRange'), mx: 3, ok: () => hbMe('hbRange') < 3 },
  { id: 'ghp', sec: 'Your gun', n: 'Flak vest', d: '+25 max health, and patched up.', c: () => 35 + 20 * hbMe('hbHp'), lv: () => hbMe('hbHp'), mx: 10, ok: () => hbMe('hbHp') < 10 },
  { id: 'gregen', sec: 'Your gun', n: 'Bandages', d: 'You heal slowly while you fight.', c: () => 40 + 30 * hbMe('hbRegen'), lv: () => hbMe('hbRegen'), mx: 3, ok: () => hbMe('hbRegen') < 3 },
  { id: 'gspd', sec: 'Your gun', n: 'Light pack', d: 'You move 8% faster.', c: () => 30 + 20 * hbMe('hbSpd'), lv: () => hbMe('hbSpd'), mx: 3, ok: () => hbMe('hbSpd') < 3 },
  { id: 'wall', sec: 'Defenses', n: 'Sandbag wall', d: 'Cover around the flag. Stops bullets.', c: () => 35, team: 1, lv: () => hbDefN('wall'), mx: 8, ok: () => hbFree('wall') >= 0 },
  { id: 'mg', sec: 'Defenses', n: 'MG nest', d: 'A machine gun that fires on its own.', c: () => 90, team: 1, lv: () => hbDefN('mg'), mx: 4, ok: () => hbFree('mg') >= 0 },
  { id: 'nestUp', sec: 'Defenses', n: 'Better nests', d: 'Nests hit 30% harder and are tougher.', c: () => 60 + 40 * hbU('nest'), team: 1, lv: () => hbU('nest'), mx: 4, ok: () => hbU('nest') < 4 },
  { id: 'mortar', sec: 'Defenses', n: 'Mortar pit', d: 'Shells the biggest group of enemies.', c: () => 110, team: 1, lv: () => hbDefN('mortar'), mx: 2, ok: () => hbFree('mortar') >= 0 },
  { id: 'wire', sec: 'Defenses', n: 'Barbed wire', d: 'Slows and cuts anyone who crosses it.', c: () => 45, team: 1, lv: () => hbDefN('wire'), mx: 4, ok: () => hbFree('wire') >= 0 },
  { id: 'mine', sec: 'Defenses', n: 'Mines', d: 'Two mines in the field. Each blows once.', c: () => 40, team: 1, ok: () => hbFree('mine') >= 0 },
  { id: 'arty', sec: 'Defenses', n: 'Artillery', d: 'A barrage hits the start of the next wave.', c: () => 80, team: 1, ok: () => !hbU('arty') }
];
const hbDefN = t => (S.defs || []).filter(d => d.t === t).length;
function hbFree(t) { const sp = hbSpots()[t], used = new Set((S.defs || []).filter(d => d.t === t).map(d => d.slot)); for (let i = 0; i < sp.length; i++) if (!used.has(i)) return i; return -1; }
// buying: the squad leader (or a solo player) applies team buys right away; a squadmate's team buy is sent to the leader
function hbBuy(id) {
  const it = HB_SHOP.find(x => x.id === id); if (!it || !it.ok()) return false;
  const cost = it.c(); if ((S.hbPts || 0) < cost) { toast('Not enough war points', 1.2); return false; }
  S.hbPts -= cost; sfx('pick');
  if (it.team && S.net === 'guest') { S.hbSeq = (S.hbSeq || 0) + 1; S.hbReq = [...(S.hbReq || []), [S.hbSeq, id]].slice(-6); toast('Sent to your squad leader', 1.2); netPub(true); return true; }
  hbApply(id, S.me);
  return true;
}
const HB_TEAM_UP = { nestUp: 'nest', arty: 'arty' }, HB_OWN_UP = { sqArm: 'arm', sqNade: 'nade', sqMed: 'med', sqAim: 'aim' };
function hbApply(id, own = hbSeat()) {
  const p = S.me; own = own | 0; const O = (S.hbOwn = S.hbOwn || {})[own] || (S.hbOwn[own] = {});
  if (id === 'recruit') hbRecruit(false, own);
  else if (id === 'train') { O.lv = (O.lv | 0) + 1; S.hbLv = Math.max(S.hbLv || 0, O.lv); for (const a of S.allies) if (!a.dead && (a.own | 0) === own) { const k = a.hp / a.mhp; a.mhp = Math.round((120 + 14 * (S.run.chap - 1)) * (1 + .25 * O.lv)); a.hp = Math.round(a.mhp * Math.max(k, .5)); } if (own === hbSeat()) toast('Squad trained: level ' + O.lv, 1.4); }
  else if (id === 'medkit') { for (const a of S.allies) if (!a.dead && (a.own | 0) === own) a.hp = a.mhp; for (const d of S.defs) if (d.t === 'mg') d.hp = d.mhp; if (own === hbSeat()) toast('Squad patched up', 1.2); }
  else if (id === 'gdmg') { p.hbDmg = (p.hbDmg || 0) + 1; }
  else if (id === 'grate') { p.hbRate = (p.hbRate || 0) + 1; }
  else if (id === 'ghp') { p.hbHp = (p.hbHp || 0) + 1; p.mhp += 25; p.hp = p.mhp; }
  else if (id === 'gcrit') p.hbCrit = (p.hbCrit || 0) + 1;
  else if (id === 'gpierce') p.hbPierce = (p.hbPierce || 0) + 1;
  else if (id === 'grange') p.hbRange = (p.hbRange || 0) + 1;
  else if (id === 'gregen') p.hbRegen = (p.hbRegen || 0) + 1;
  else if (id === 'gspd') p.hbSpd = (p.hbSpd || 0) + 1;
  else if (HB_OWN_UP[id]) { O[HB_OWN_UP[id]] = (O[HB_OWN_UP[id]] | 0) + 1; if (own === hbSeat()) toast('Squad upgraded', 1.2); }
  else if (HB_TEAM_UP[id]) { const k = HB_TEAM_UP[id]; S.hbUp = S.hbUp || {}; S.hbUp[k] = (S.hbUp[k] | 0) + 1; if (k === 'nest') for (const d of S.defs) if (d.t === 'mg') { const f = d.hp / d.mhp; d.mhp = Math.round(260 * (1 + .1 * holdWave()) * (1 + .25 * hbU('nest'))); d.hp = Math.round(d.mhp * f); } toast(k === 'arty' ? 'Artillery will open the next wave' : 'Squad upgraded', 1.4); }
  else if (id === 'mine') { for (let k = 0; k < 2; k++) { const s = hbFree('mine'); if (s >= 0) S.defs.push({ t: 'mine', slot: s, hp: 1, mhp: 1 }); } S.hbDefV++; }
  else if (HB_DEF_T.includes(id)) {
    const s = hbFree(id); if (s < 0) return;
    const mhp = id === 'mg' ? Math.round(260 * (1 + .1 * holdWave()) * (1 + .25 * hbU('nest'))) : 1;
    S.defs.push({ t: id, slot: s, hp: mhp, mhp, aim: -Math.PI / 2 }); S.hbDefV++;
    if (id === 'wall') hbRebuildWalls();
  }
}
// your own gun upgrades from the war chest
function holdPst(p, st) {
  if (!holdOn() || !p || p !== S.me) return st;
  if (p.hbDmg) st.dmg *= 1 + .15 * p.hbDmg;
  if (p.hbRate) st.rate *= 1 + .1 * p.hbRate;
  if (p.hbCrit) st.crit += .08 * p.hbCrit;
  if (p.hbPierce) st.pierce += p.hbPierce;
  if (p.hbRange) st.range *= 1 + .2 * p.hbRange;
  if (p.hbRegen) st.regen += 1.5 * p.hbRegen;
  if (p.hbSpd) st.spd *= 1 + .08 * p.hbSpd;
  return st;
}
// a wave is cleared: war points for everyone, then the war chest opens
function holdWaveDone() {
  const w = holdWave(), add = 45 + 10 * w + (S.rm && S.rm.boss ? 80 : 0);
  S.hbPts = (S.hbPts || 0) + add;
  S.hbReady = false; S.hbGo = false; S.hbPrepT0 = S.time;
  // fallen soldiers stay down until you recruit a replacement
  setTimeout(() => holdShop(), 500);
  toast('Wave ' + w + ' held! +' + add + ' war points', 2);
}
const HB_PREP = 30;
// the squad by name: who's still standing, and who fell holding the line
function hbRosterHtml() {
  const mine = a => (a.own | 0) === hbSeat(), al = (S.allies || []).filter(a => !a.dead && mine(a)), down = (S.allies || []).filter(a => a.dead && mine(a)), fallen = (S.hbFallen || []).concat(down.map(a => ({ name: a.name, w: a.fellW || holdWave(), k: a.kills | 0 })));
  const row = a => `<div class="hbm"><b>${esc(a.name)}</b><span>${HB_ROLE[a.cls] || 'Rifleman'} · ${a.kills | 0} kills</span><i style="width:${Math.round(clamp(a.hp / a.mhp, 0, 1) * 100)}%"></i></div>`;
  return `<div class="hbro">${al.map(row).join('') || '<p class="muted" style="margin:4px 0">No one left standing. Recruit some soldiers.</p>'}${fallen.length ? `<p class="hbfl">Fallen: ${fallen.slice(-6).map(f => esc(f.name.split(' ').pop()) + ' (wave ' + f.w + ')').join(', ')}</p>` : ''}</div>`;
}
function holdSquadEndHtml() {
  if (!S.allies) return '';
  const al = S.allies.filter(a => !a.dead).sort((p, q) => (q.kills | 0) - (p.kills | 0)), fallen = (S.hbFallen || []).concat(S.allies.filter(a => a.dead).map(a => ({ name: a.name, w: a.fellW || holdWave(), k: a.kills | 0 })));
  const top = S.allies.concat([]).sort((p, q) => (q.kills | 0) - (p.kills | 0))[0];
  return `<div class="svbox">${top && top.kills ? `<p class="svh">Top squadmate: ${esc(top.name)}, ${top.kills} kills</p>` : ''}${al.length ? `<p class="svh">Still standing: ${al.map(a => esc(a.name.split(' ').pop())).join(', ')}</p>` : ''}${fallen.length ? `<p class="svh">Fallen: ${fallen.map(f => esc(f.name.split(' ').pop()) + ' (wave ' + f.w + ')').join(', ')}</p>` : ''}</div>`;
}
function holdShop() {
  if (!holdOn() || S.phase !== 'door' || UI.ov) return;
  const alive = hbLive(), fallen = (S.allies || []).filter(a => a.dead && (a.own | 0) === hbSeat()).length;
  const lead = S.net !== 'guest', tabs = ['Squad', 'Your gun', 'Defenses'], tab = tabs.includes(UI.hbTab) ? UI.hbTab : 'Squad';
  const tile = it => {
    const c = it.c(), ok = it.ok(), can = ok && (S.hbPts || 0) >= c, lv = it.lv ? it.lv() : 0;
    const pips = it.mx ? (it.mx <= 6 ? '●'.repeat(Math.min(lv, it.mx)) + '○'.repeat(Math.max(0, it.mx - lv)) : lv + '/' + it.mx) : '';
    return `<button class="hbi${can ? '' : ' off'}" data-hb="${it.id}"><b>${it.n}</b><small>${it.d}</small><span class="hbf"><i>${pips}</i><em>${ok ? c : it.mx ? 'Max' : 'Full'}</em></span></button>`;
  };
  openOv(`<div class="hbhead"><h2>War chest</h2><p class="muted">Wave ${holdWave()} held${S.net ? ` · next wave in <span id="hbT">${HB_PREP}</span>s` : ''}</p></div>
<div class="hbtop"><span>Points <b id="hbP">${S.hbPts || 0}</b></span><span>${S.net ? 'Your squad' : 'Squad'} ${alive}/${hbCap()}${fallen ? ` · ${fallen} down` : ''}</span></div>
<div class="hbtabs">${tabs.map(t => `<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${t === 'Your gun' ? 'You' : t}</button>`).join('')}</div>
${tab === 'Squad' ? hbRosterHtml() : ''}<div class="hbg">${HB_SHOP.filter(i => i.sec === tab).map(tile).join('')}</div>
${S.net && tab !== 'Your gun' ? `<p class="muted" style="font-size:13px;margin:6px 0 0">${tab === 'Squad' ? 'Soldiers and squad upgrades are yours alone.' : 'Defenses are shared with the whole squad.'}</p>` : ''}
<button class="main" id="hbGo" style="width:100%;margin-top:10px">${lead ? 'Start wave ' + (holdWave() + 1) : 'Ready'}</button>`);
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { UI.hbTab = b.dataset.tab; sfx('pick'); closeOv(); holdShop(); });
  document.querySelectorAll('[data-hb]').forEach(b => b.onclick = () => { if (hbBuy(b.dataset.hb)) { closeOv(); holdShop(); } });
  $('#hbGo').onclick = () => { closeOv(); if (lead) S.hbGo = true; else { S.hbReady = true; netPub(true); toast('Ready. Waiting on your squad leader', 1.6); } };
}
// the squad leader decides when the next wave comes: when they tap start, when everyone is ready, or after a short wait
function holdPrepDone() {
  if (S.bot) { hbBotShop(); return true; }
  if (S.hbGo) return true;
  if (!S.net) return false;
  const t = S.time - (S.hbPrepT0 || S.time);
  if (t > HB_PREP) return true;
  return false;
}
function hbBotShop() { for (let k = 0; k < 6; k++) { const ok = HB_SHOP.filter(i => i.ok() && i.c() <= (S.hbPts || 0)); if (!ok.length) break; hbBuy(ok[Math.floor(R() * ok.length)].id); } closeOv(); }
// waves: the enemy comes over the top of the hill and around the sides, more of them every wave
// a spot on the edge of the field: top, bottom, and down both sides above and below the camp
function hbEdge() { return ringSpot(CXA, hbCY()); }
function holdPlan(n) {
  const w = holdWave(), lvl = Math.min(22, 2 + Math.floor(w * .9) + (S.run.chap - 1));
  const pool = ['grunt', 'grunt', 'grunt', 'rusher', 'cav', 'nadier', 'bayo', 'raider', 'gunner', 'smgE', 'officer', 'sniper', 'mortar', 'shield', 'pyro', 'heavy', 'medicE', 'sapper', 'rkt', 'dogh', 'mtn', 'radio'].filter(t => EN[t] && (EN[t].from || 0) <= lvl + 2);
  const count = Math.round((5 + w * 1.4 + w * w * .02) * (1 + .5 * (n - 1)) * vetK('budget')); // Build 36: more each wave, and faster the longer you hold
  for (let i = 0; i < count; i++) {
    const { x, y } = hbEdge();
    S.spawnQ.push({ t: .8 + i * Math.max(.45, 1.6 - w * .03) + rnd(0, .4), type: pool[Math.floor(R() * pool.length)], x, y });
  }
  // armor joins in from wave 5
  const nv = w >= 5 ? Math.floor((w - 1) / 5) : 0;
  for (let i = 0; i < Math.min(8, nv); i++) S.spawnQ.push({ t: 4 + i * 6, type: ['acar', 'htrack', 'panzer', 'tankette'].filter(t => EN[t])[Math.min(3, Math.floor(w / 12))] || 'acar', ...ringSpot(CXA, hbCY(), 1.2) });
}
// ---------- network: the leader sends the squad and defenses; squadmates send their team buys ----------
function holdPres() {
  if (!holdOn() || !S.allies) return null;
  const a = [], d = [];
  for (const x of S.allies) a.push(x.id, Math.round(x.x), Math.round(x.y), x.dead ? -1 : Math.round(100 * x.hp / x.mhp), ((Math.round(x.aim * 57.3) % 360) + 360) % 360, x.shots % 1000, ['rifle', 'mg', 'scout', 'medic'].indexOf(x.cls), x.moving ? 1 : 0, x.kills | 0, x.own | 0);
  for (const x of S.defs) d.push(HB_DEF_T.indexOf(x.t), x.slot, x.t === 'mg' ? Math.round(100 * x.hp / x.mhp) : x.hp > 0 ? 100 : 0, ((Math.round((x.aim || 0) * 57.3) % 360) + 360) % 360, (x.shots || 0) % 1000);
  const u = S.hbUp || {}, f = (S.hbFx || []).filter(x => S.time - x.t < 1).flatMap(x => [x.id, x.x, x.y, x.r]);
  const o = []; for (const k in (S.hbOwn || {})) { const O = S.hbOwn[k]; o.push(k | 0, O.lv | 0, O.arm | 0, O.nade | 0, O.med | 0, O.aim | 0); }
  return { a, d, o, l: S.hbLv || 0, u: [u.arm | 0, u.nade | 0, u.med | 0, u.aim | 0, u.nest | 0, u.arty | 0], f };
}
function holdReadHost(hb) {
  if (!holdOn() || !hb || typeof hb !== 'object') return;
  const sp = hbSpots();
  if (Array.isArray(hb.a)) {
    const old = new Map((S.allies || []).map(x => [x.id, x])), list = [];
    for (let i = 0; i + 9 < hb.a.length + 0; i += 10) {
      const id = hb.a[i] | 0, o = old.get(id) || { id, shots: 0 };
      o.tx = +hb.a[i + 1] || 0; o.ty = +hb.a[i + 2] || 0; if (o.x == null) { o.x = o.tx; o.y = o.ty; }
      o.dead = hb.a[i + 3] < 0; o.mhp = 100; o.hp = o.dead ? 0 : clamp(+hb.a[i + 3] || 0, 0, 100); o.aim = (+hb.a[i + 4] || 0) / 57.3;
      const sh = hb.a[i + 5] | 0; if (o.shots != null && sh !== o.shots % 1000 && !o.dead) hbGhostShot(o); o.shots = sh;
      o.cls = ['rifle', 'mg', 'scout', 'medic'][hb.a[i + 6]] || 'rifle'; o.moving = !!hb.a[i + 7]; o.kills = hb.a[i + 8] | 0; o.own = hb.a[i + 9] | 0;
      if (!o.name) { const nm = hbName(id, o.cls); o.name = nm.full; o.tag = nm.tag; }
      if (o.dead && !o.wasDead) toast(o.name + ' is down!', 2); o.wasDead = o.dead;
      list.push(o);
    }
    S.allies = list;
  }
  if (Array.isArray(hb.d)) {
    const list = [], old = new Map((S.defs || []).map(x => [x.t + x.slot, x]));
    for (let i = 0; i + 4 < hb.d.length + 0; i += 5) {
      const t = HB_DEF_T[hb.d[i]]; if (!t) continue;
      const slot = hb.d[i + 1] | 0, o = old.get(t + slot) || { t, slot, shots: 0 };
      o.hp = clamp(+hb.d[i + 2] || 0, 0, 100); o.mhp = 100; o.aim = (+hb.d[i + 3] || 0) / 57.3;
      const s = sp[t] && sp[t][slot]; if (s) { o.x = s.x; o.y = s.y; }
      const sh = hb.d[i + 4] | 0; if (t === 'mg' && o.shots != null && sh !== o.shots % 1000) hbGhostShot(o); o.shots = sh;
      list.push(o);
    }
    const wallsBefore = (S.defs || []).filter(x => x.t === 'wall').map(x => x.slot).sort().join(','), wallsNow = list.filter(x => x.t === 'wall').map(x => x.slot).sort().join(',');
    S.defs = list;
    if (wallsBefore !== wallsNow) hbRebuildWalls();
  }
  S.hbLv = hb.l | 0;
  if (Array.isArray(hb.o)) { S.hbOwn = {}; for (let i = 0; i + 5 < hb.o.length; i += 6) S.hbOwn[hb.o[i] | 0] = { lv: hb.o[i + 1] | 0, arm: hb.o[i + 2] | 0, nade: hb.o[i + 3] | 0, med: hb.o[i + 4] | 0, aim: hb.o[i + 5] | 0 }; }
  if (Array.isArray(hb.u)) { const k = ['arm', 'nade', 'med', 'aim', 'nest', 'arty']; S.hbUp = {}; k.forEach((n, i) => S.hbUp[n] = hb.u[i] | 0); }
  if (Array.isArray(hb.f)) for (let i = 0; i + 3 < hb.f.length; i += 4) { const id = hb.f[i] | 0; if (id > (S.hbFxSeen || 0)) { S.hbFxSeen = id; boom(+hb.f[i + 1] || 0, +hb.f[i + 2] || 0, +hb.f[i + 3] || 50); sfx('boom'); } }
}
// a squadmate's phone shows the squad's shots, for looks only
function hbGhostShot(o) { const t = nearestEnemy(o.x, o.y, 380, false); if (!t) return; const a = Math.atan2(t.y - o.y, t.x - o.x); addPB({ x: o.x, y: o.y, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, life: .7, dmg: 0, r: 3, kind: 'smg', pierce: 0, bounce: 0, real: false, thru: 1 }); }
// smooth the squad on squadmates' phones
function holdLocal(dt) {
  if (!holdOn()) return;
  const el = document.getElementById('hbT'); if (el && S.hbPrepT0 != null) el.textContent = Math.max(0, Math.ceil(HB_PREP - (S.time - S.hbPrepT0)));
  if (S.net !== 'guest' || !S.allies) return;
  for (const a of S.allies) if (a.tx != null) { a.x += (a.tx - a.x) * Math.min(1, dt * 8); a.y += (a.ty - a.y) * Math.min(1, dt * 8); }
}
function holdReadGuest(m, pr) {
  if (!holdOn()) return;
  m.hbReady = !!pr.hr;
  if (Array.isArray(pr.hq)) for (const q of pr.hq.slice(-6)) { if (!Array.isArray(q)) continue; const seq = q[0] | 0, id = String(q[1] || ''); if (seq > (m.hqSeen || 0)) { m.hqSeen = seq; const it = HB_SHOP.find(x => x.id === id); if (it && it.team) { hbApply(id, m.seat | 0); toast((m.name || 'Your squadmate') + ' bought ' + it.n.toLowerCase(), 1.6); } } }
}
// health bars over the squad and the nests
function holdOverlay(g, T) {
  if (!holdOn() || !S.allies) return;
  g.textAlign = 'center'; g.font = '700 11px "Barlow Condensed",sans-serif';
  for (const a of S.allies) {
    if (a.dead) continue;
    const [sx, sy] = T(a.x, a.y, 5), w = 30, k = clamp(a.hp / a.mhp, 0, 1);
    g.fillStyle = '#000a'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 6); g.fillStyle = k > .35 ? '#7fd4ff' : '#ff5a3a'; g.fillRect(sx - w / 2, sy, w * k, 4);
    if (a.tag) { g.lineWidth = 3; g.strokeStyle = '#000b'; g.strokeText(a.tag, sx, sy - 4); g.fillStyle = (a.own | 0) === hbSeat() ? '#e8f6ff' : '#9fb0bf'; g.fillText(a.tag, sx, sy - 4); }
  }
  for (const d of S.defs || []) if (d.t === 'mg' && d.x != null) { const [sx, sy] = T(d.x, d.y, 3.4), w = 34, k = clamp(d.hp / d.mhp, 0, 1); g.fillStyle = '#000a'; g.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 6); g.fillStyle = '#ffd36b'; g.fillRect(sx - w / 2, sy, w * k, 4); }
}
// 2D view (phones without 3D)
function holdDraw2D(g) {
  if (!holdOn() || !S.allies) return;
  const sp = hbSpots();
  for (const d of S.defs || []) {
    if (d.t === 'wire') { const s = sp.wire[d.slot]; if (!s) continue; g.strokeStyle = '#6b6b6b'; g.lineWidth = 2; if (s.h > s.w) { g.strokeRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h); continue; } for (let x = s.x - s.w / 2; x < s.x + s.w / 2; x += 10) { g.beginPath(); g.moveTo(x, s.y - s.h / 2); g.lineTo(x + 10, s.y + s.h / 2); g.moveTo(x + 10, s.y - s.h / 2); g.lineTo(x, s.y + s.h / 2); g.stroke(); } }
    else if (d.t === 'mine' && d.hp > 0) { const s = sp.mine[d.slot]; if (!s) continue; g.fillStyle = '#3d3d36'; g.beginPath(); g.arc(s.x, s.y, 7, 0, TAU); g.fill(); }
    else if (d.t === 'mg') { const s = sp.mg[d.slot]; if (!s) continue; g.fillStyle = '#b39a62'; g.beginPath(); g.arc(s.x, s.y, 16, 0, TAU); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 4; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x + Math.cos(d.aim || 0) * 22, s.y + Math.sin(d.aim || 0) * 22); g.stroke(); }
    else if (d.t === 'mortar') { const s = sp.mortar[d.slot]; if (!s) continue; g.fillStyle = '#8f7b45'; g.beginPath(); g.arc(s.x, s.y, 13, 0, TAU); g.fill(); g.fillStyle = '#333'; g.beginPath(); g.arc(s.x, s.y, 5, 0, TAU); g.fill(); }
  }
  if (S.rm && S.rm.flag) { const f = S.rm.flag; g.strokeStyle = '#ddd'; g.lineWidth = 3; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x, f.y - 40); g.stroke(); g.fillStyle = '#5f6e36'; g.fillRect(f.x, f.y - 40, 24, 15); g.fillStyle = '#fff'; g.beginPath(); g.arc(f.x + 12, f.y - 32.5, 3.5, 0, TAU); g.fill(); }
  for (const a of S.allies) { if (a.dead) continue; drawSoldier(g, a.x, a.y, a.aim, a.cls, {}); }
}
// ===== Build 24: war map battles are survival fights. Every enemy area has an army. You get 3 deployments:
// fight until you go down, get sent back in, and every kill comes off their army. Wipe the army out and the
// area is yours. Upgrades are few: a supply drop now and then as the kills pile up. =====
const survOn = () => !!(S.run && S.run.war);
const SURV_LIVES_SQ = 3;
const survLives = () => (S.net ? SURV_LIVES_SQ : 1); // Build 26: solo is one life per attempt, three attempts per area
const SURV_UPS = [40, 120, 250, 450, 700, 1000, 1400];
function survSetup() {
  if (!survOn()) { S.sv = null; return; }
  if (S.sv && S.sv.run === S.run) return;
  let target = 0;
  if (S.net !== 'guest') { const w = warGet(), s = warSec(S.run.war); target = S.run.warDef ? (w.att && w.att.id === s.id ? w.att.force | 0 : 0) : (w.arm || {})[s.id] | 0; if (!target) target = warArmyFor(s, w.round); }
  S.sv = { run: S.run, t: 0, spT: 1.2, target, k: 0 };
  if (S.rm && S.rm.obs) { S.rm.obs = S.rm.obs.filter(o => Math.hypot(o.x + o.w / 2 - SPAWN.x, o.y + o.h / 2 - SPAWN.y) > 110); buildNav(S.rm); S.rm.ver = (S.rm.ver || 0) + 1; S.flowAll = bfs(S.rm, [navCell(SPAWN.x, SPAWN.y)]); } // a clear patch to start in
  S.run.dmgS = (S.run.dmgS || 1) * .8; // a horde fight: lots of them, each one hits a little softer
  S.me.svLives = survLives() - 1; S.me.svUps = 0; S.me.svDnT = 0; S.me.svK0 = (S.rst || {}).k | 0; S.me.svT0 = S.time; S.me.svWasDn = false; S.svLog = [];
}
// Build 25: on a massive field the enemy shows up all around you, just past the edge of the screen
function ringSpot(cx, cy, far) {
  const k = far || 1;
  for (let i = 0; i < 14; i++) {
    const a = R() * TAU, d = k * (1 + R() * .25), x = clamp(cx + Math.cos(a) * 330 * d, WALL + 22, W - WALL - 22), y = clamp(cy + Math.sin(a) * 450 * d, DOOR_Y + 12, H - WALL - 24);
    if (S.rm && S.rm.block && S.rm.block[navCell(x, y)]) continue;
    if (playersAlive().some(p => dist2(p.x, p.y, x, y) < 260 * 260)) continue;
    return { x, y };
  }
  return { x: clamp(cx, WALL + 22, W - WALL - 22), y: DOOR_Y + 20 };
}
const survKills = () => (S.net === 'guest' ? (S.svK | 0) : (S.run.kills | 0));
// the host: keep them coming, harder the longer the fight goes
function survTick(dt) {
  const V = S.sv; if (!V || !survOn() || S.phase !== 'fight') return;
  V.t += dt;
  if (V.target && S.run.kills >= V.target) { V.won = true; warBattleEnd(true); setPhase('win'); return; }
  const n = S.run.n || 1, t = V.t;
  const cap = Math.min(40, 7 + 3 * (n - 1) + Math.floor(t / 10));
  V.spT -= dt;
  if (V.spT > 0 || S.en.length + S.spawnQ.length >= cap) return;
  V.spT = Math.max(.18, 1.1 - t * .005) / (1 + .35 * (n - 1));
  const lvl = Math.min(22, S.run.chap + Math.floor(t / 25));
  const pool = ['grunt', 'grunt', 'grunt', 'rusher', 'mule', 'cav', 'nadier', 'bayo', 'raider', 'gunner', 'smgE', 'officer', 'sniper', 'mortar', 'shield', 'pyro', 'heavy', 'medicE', 'sapper', 'rkt', 'dogh', 'mtn', 'radio', 'ghost'].filter(x => EN[x] && (EN[x].from || 0) <= lvl + 2);
  const k = 1 + (R() < Math.min(.6, t / 200) ? 1 : 0) + (R() < Math.min(.4, t / 400) ? 1 : 0), pl = playersAlive();
  for (let i = 0; i < k; i++) {
    const who = pl.length ? pl[Math.floor(R() * pl.length)] : SPAWN, { x, y } = ringSpot(who.x, who.y);
    S.spawnQ.push({ t: .1 + i * .25, type: pool[Math.floor(R() * pool.length)], x, y, mk: .55 * (1 + t / 160) });
  }
  if (t > 60 && R() < .04) { const who = pl.length ? pl[0] : SPAWN, sp = ringSpot(who.x, who.y, 1.2); S.spawnQ.push({ t: .5, type: lvl >= 12 ? (R() < .5 ? 'panzer' : 'htrack') : 'acar', x: sp.x, y: sp.y }); }
}
// every phone: supply drops as the squad's kills pile up, and getting sent back in after going down
function survLocal(dt) {
  const V = S.sv, p = S.me; if (!V || !survOn() || !p) return;
  const k = survKills();
  while ((p.svUps | 0) < SURV_UPS.length && k >= SURV_UPS[p.svUps | 0]) {
    p.svUps = (p.svUps | 0) + 1;
    let id = null; try { const o = offerPicks(p); id = o && o[0]; } catch (e) { id = null; }
    if (id) { applyPick(p, id); banner('Supply drop', (UP[id] ? UP[id].n : 'An upgrade') + ' for ' + k + ' kills'); }
  }
  if (p.dn && !p.svWasDn) survLogLife();
  p.svWasDn = !!p.dn;
  if (p.dn && (p.svLives | 0) > 0 && S.phase === 'fight') {
    p.svDnT = (p.svDnT || 0) + dt;
    if (p.svDnT > 2.5) {
      p.svDnT = 0; p.svLives--; p.dn = false; p.svWasDn = false; p.hp = p.mhp; p.iframe = 3.5; p.svK0 = (S.rst || {}).k | 0; p.svT0 = S.time;
      // come back in wherever it's quietest
      let best = null, bd = -1;
      for (const c of Array.from({ length: 10 }, () => ({ x: rnd(WALL + 60, W - WALL - 60), y: rnd(DOOR_Y + 80, H - 80) }))) { if (S.rm.block && S.rm.block[navCell(c.x, c.y)]) continue; let m = 1e12; for (const e of S.en) m = Math.min(m, dist2(e.x, e.y, c.x, c.y)); if (m > bd) { bd = m; best = c; } }
      best = best || SPAWN; p.x = best.x + rnd(-12, 12); p.y = best.y; p.aim = -Math.PI / 2;
      S.eb = S.eb.filter(b => dist2(b.x, b.y, p.x, p.y) > 200 * 200);
      toast('Deployment ' + (survLives() - p.svLives) + ' of ' + survLives() + '. Back in!', 1.8); sfx('door');
    }
  }
}
// does anyone still have a deployment left? Then the battle isn't over.
function survLivesLeft() {
  if (!survOn()) return false;
  if (S.me && (S.me.svLives | 0) > 0) return true;
  for (const m of S.mates.values()) if (m.inGame && !m.leftAt && (m.svl | 0) > 0) return true;
  return false;
}
function survHud() {
  if (!survOn() || !S.sv) return null;
  const k = survKills(), tg = S.net === 'guest' ? (S.svT | 0) : S.sv.target, left = Math.max(0, tg - k), lv = S.me ? (S.me.svLives | 0) + (S.me.dn ? 0 : 1) : 0;
  return k + ' kills · ' + left.toLocaleString() + ' left · ' + '♥'.repeat(Math.max(0, lv));
}

// ---------- high scores: kills in one life, longest life, kills in one battle ----------
function survLogLife() {
  const p = S.me; if (!p || !S.svLog || p.svT0 == null) return;
  S.svLog.push({ k: Math.max(0, ((S.rst || {}).k | 0) - (p.svK0 | 0)), t: Math.max(0, S.time - p.svT0) });
  p.svT0 = null;
}
const survFmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
// on the end screen: this battle's lives, and any records broken (kept on this phone)
function survEndHtml() {
  if (!survOn() || !S.svLog) return '';
  if (S.me && S.me.svT0 != null) survLogLife();
  const L = S.svLog, mine = L.reduce((a, l) => a + l.k, 0), bl = L.reduce((a, l) => Math.max(a, l.k), 0), lt = L.reduce((a, l) => Math.max(a, l.t), 0);
  const rec = store.get('fr_svrec') || { life: 0, long: 0, battle: 0 }, nw = [];
  if (bl > (rec.life | 0)) { rec.life = bl; nw.push('life'); }
  if (lt > (rec.long || 0)) { rec.long = Math.round(lt); nw.push('long'); }
  if (mine > (rec.battle | 0)) { rec.battle = mine; nw.push('battle'); }
  if (!S.svRecSaved) { store.set('fr_svrec', rec); S.svRecSaved = S.run; }
  const row = (n, v, best, key) => `<div class="svr"><span>${n}</span><b>${v}</b><small class="${nw.includes(key) ? 'nr' : ''}">${nw.includes(key) ? 'New record!' : 'Best ' + best}</small></div>`;
  return `<div class="svbox"><p class="svh">Your lives: ${L.map(l => l.k).join(' · ')} kills</p>${row('Kills in one life', bl, rec.life, 'life')}${row('Longest life', survFmt(lt), survFmt(rec.long || 0), 'long')}${row('Your kills this battle', mine, rec.battle, 'battle')}</div>`;
}
function survRecLine() { const r = store.get('fr_svrec'); return r && r.life ? `<p class="muted" style="font-size:14px;margin:6px 0 0">Your records: ${r.life} kills in one life · ${r.battle} in one battle · longest life ${survFmt(r.long || 0)}</p>` : ''; }
// ===== Build 26: five more enemy types, all in from the first missions =====
// Supply runner: runs from you with a crate; catch him for a pile of coins and a patch-up
// Bicycle scout: fast, sweeps past you and takes a shot on each pass
// Grenade thrower: hangs back and lobs grenades where you stand; keep moving
// Bayonet charger: drops low, then charges in a straight line; step aside
// Trench raider: dug in and hard to spot until you get close, then rushes you with a club
function enemyAI26(e, p, toP, dp, dt, slow) {
  const d = EN[e.t], sight = los(S.rm, e.x, e.y, p.x, p.y);
  switch (e.t) {
    case 'mule': {
      if (S.en.length <= 3) { e.ang = toP; return true; } // cornered: gives up
      if (dp < 330) { const a = toP + Math.PI + Math.sin(S.time * 1.3 + e.id) * .6; e.ang = steer(e, e.x + Math.cos(a) * 80, e.y + Math.sin(a) * 80, d.spd * slow, dt); }
      else e.ang += Math.sin(S.time + e.id) * dt;
      if (!roomy(e)) e.ang = steer(e, CXA, H / 2, d.spd * slow, dt);
      return true;
    }
    case 'cav': {
      if (!e.pass || e.passT <= 0 || Math.hypot(e.x - e.pass.x, e.y - e.pass.y) < 24) { const s = R() < .5 ? -1 : 1, a = toP + s * .7; e.pass = { x: clamp(p.x + Math.cos(a) * 170, WALL + 30, W - WALL - 30), y: clamp(p.y + Math.sin(a) * 170, DOOR_Y + 30, H - WALL - 30) }; e.passT = 3; e.shot = 0; }
      e.passT -= dt; e.ang = steer(e, e.pass.x, e.pass.y, d.spd * slow, dt);
      if (!e.shot && e.cd <= 0 && sight && dp < 220) { e.shot = 1; e.cd = 1.4; shootEB(e.x, e.y, toP + rnd(-.06, .06), 200, 0); sfx('eshot'); }
      return true;
    }
    case 'nadier': {
      if (dp < 170 && roomy(e)) { e.x -= Math.cos(toP) * d.spd * slow * dt; e.y -= Math.sin(toP) * d.spd * slow * dt; }
      else if (dp > 260 || !sight) steer(e, p.x, p.y, d.spd * slow, dt);
      e.ang = toP;
      if (e.st === 1) { if (e.stT <= 0) { e.st = 0; e.cd = rnd(3, 3.8); lobShell(e.x, e.y, p.x + rnd(-14, 14), p.y + rnd(-14, 14), 38, 1.05); sfx('w_nades'); } }
      else if (e.cd <= 0 && dp < 300) { e.st = 1; e.stT = .5; }
      return true;
    }
    case 'bayo': {
      if (e.st === 2) { e.x += Math.cos(e.ang) * 270 * slow * dt; e.y += Math.sin(e.ang) * 270 * slow * dt; collideCircle(S.rm, e, d.r, false, false); if (e.stT <= 0) { e.st = 0; e.cd = rnd(2.6, 3.2); } return true; }
      if (e.st === 1) { e.ang += angDiff(e.ang, toP) * Math.min(1, dt * 8); if (e.stT <= 0) { e.st = 2; e.stT = .55; sfx('bark'); } return true; }
      e.ang = steer(e, p.x, p.y, d.spd * slow, dt);
      if (e.cd <= 0 && sight && dp < 190) { e.st = 1; e.stT = .6; e.ang = toP; }
      return true;
    }
    case 'raider': {
      if (e.dug == null) e.dug = 1;
      if (e.dug) { e.hid = 1; e.ang = toP; if (dp < 170 || e.hp < e.mhp) { e.dug = 0; e.hid = 0; e.st = 1; e.stT = .35; sfx('bark'); } return true; }
      if (e.st === 1) { if (e.stT <= 0) e.st = 0; return true; }
      e.ang = steer(e, p.x, p.y, d.spd * 1.25 * slow, dt);
      return true;
    }
  }
  return false;
}
// ===== Build 26: supply packs. War map battles earn packs; swipe across the dotted line to rip one open.
// Three cards pop out: coins, an Armory item, a special helmet decal or an upgrade token
// (one extra starting upgrade on your next mission). Packs are earned in the game only. =====
const PK_DECALS = [['bolt', 'Lightning bolt'], ['flame', 'Flame'], ['paw', 'Paw print'], ['dice', 'Lucky dice'], ['anchor', 'Anchor'], ['crown', 'Crown'], ['moon', 'Crescent moon'], ['diamond', 'Diamond']];
const pkCount = () => (META.packs | 0);
function pkGive(n) { META.packs = (META.packs | 0) + n; saveMeta(); }
// what's inside: three cards, rolled when you rip it
function pkRoll() {
  const ch = clamp((store.get('fr_prog') || {}).unl || 1, 1, NCHAP), out = [];
  for (let i = 0; i < 3; i++) {
    const x = Math.random(), owned = META.pdec || [], free = PK_DECALS.filter(d => !owned.includes(d[0]));
    if (x < .14 && free.length) { const d = free[Math.floor(Math.random() * free.length)]; META.pdec = owned.concat([d[0]]); out.push({ k: 'decal', n: d[1], s: 'Helmet decal', c: '#c58aff' }); }
    else if (x < .42) { const it = rollItem(ch, Math.random() < .3 ? 1 : 0); out.push({ k: 'gear', n: RAR[it.r].n + ' ' + GEAR[it.t].n, s: 'In your Armory', c: RAR[it.r].c }); }
    else if (x < .58) { META.tok = (META.tok | 0) + 1; out.push({ k: 'tok', n: 'Upgrade token', s: '+1 starting upgrade next mission', c: '#7fd4ff' }); }
    else { const c = Math.round((60 + 25 * ch) * (.7 + Math.random() * .9) / 5) * 5; META.coins += c; out.push({ k: 'coins', n: c + ' coins', s: 'Added to your coins', c: '#ffd65a' }); }
  }
  saveMeta(); return out;
}
// its own layer, so whatever screen is underneath stays as it was
function pkShow(html) { pkHide(); const d = document.createElement('div'); d.id = 'pkOv'; d.innerHTML = `<div class="pkbox">${html}</div>`; document.body.appendChild(d); }
function pkHide() { const d = document.getElementById('pkOv'); if (d) d.remove(); }
// the pack: tear along the dotted line
function openPacks(after) {
  if (!pkCount()) { after && after(); return; }
  pkShow(`<h2>Supply pack</h2><p class="muted" style="margin:2px 0 10px">${pkCount()} to open · swipe across the dotted line</p>
<div class="pack" id="pkPack"><div class="pktop" id="pkTop"><span class="pkline"></span><span class="pkhint">✂ swipe ➜</span></div><div class="pkbody"><div class="pkstar">★</div><b>FIRETEAM RUSH</b><small>SUPPLY PACK</small></div><div class="pkcards" id="pkCards"></div></div>
<div class="row" id="pkRow" style="visibility:hidden"><button class="main" id="pkNext">${pkCount() > 1 ? 'Next pack' : 'Collect'}</button></div>`);
  const top = $('#pkTop'), pack = $('#pkPack'); let x0 = null, done = false;
  const rip = () => {
    if (done) return; done = true; META.packs = Math.max(0, pkCount() - 1); const cards = pkRoll(); sfx('shbreak');
    pack.classList.add('ripped'); const hp = document.querySelector('#pkOv .muted'); if (hp) hp.textContent = pkCount() ? pkCount() + ' more to open' : 'Last one!';
    $('#pkCards').innerHTML = cards.map((c, i) => `<div class="pcard" style="--d:${.25 + i * .22}s;border-color:${c.c}"><i style="background:${c.c}">${c.k === 'coins' ? '🪙' : c.k === 'gear' ? '⚙' : c.k === 'tok' ? '⬆' : '✦'}</i><b>${esc(c.n)}</b><small>${esc(c.s)}</small></div>`).join('');
    setTimeout(() => { sfx('combo'); const r = $('#pkRow'); if (r) r.style.visibility = 'visible'; }, 900);
  };
  const pos = ev => (ev.touches ? ev.touches[0].clientX : ev.clientX);
  top.addEventListener('pointerdown', ev => { x0 = pos(ev); top.setPointerCapture && top.setPointerCapture(ev.pointerId); });
  top.addEventListener('pointermove', ev => { if (x0 == null || done) return; const dx = pos(ev) - x0, w = top.clientWidth; top.style.setProperty('--cut', clamp(dx / w, 0, 1)); if (Math.abs(dx) > w * .55) rip(); });
  top.addEventListener('pointerup', () => { if (!done) { x0 = null; top.style.setProperty('--cut', 0); } });
  $('#pkNext').onclick = () => { pkHide(); if (pkCount()) openPacks(after); else { if (typeof refreshMenu === 'function') refreshMenu(); after && after(); } };
  if (S.bot) setTimeout(() => { rip(); setTimeout(() => { const b = $('#pkNext'); if (b) b.click(); }, 50); }, 50);
}
// how many packs a war battle earns
function warPacksFor(r, win) {
  const k = S.net === 'guest' ? ((S.rst || {}).k | 0) : (S.net ? ((S.rst || {}).k | 0) : (r.kills | 0));
  return (k >= 60 ? 1 : 0) + (k >= 250 ? 1 : 0) + (win ? 1 : 0);
}
// ===== Build 26: beat a boss and it drops a power-up box. Step on it for a pick of three upgrades.
// While it's on the field, an arrow in the corner points the way. Each phone gets its own box. =====
function pboxTrack() { if (!S.en) return; for (const e of S.en) if (EN[e.t] && EN[e.t].boss && !e.dead) S.bossLast = { x: e.x, y: e.y }; }
function pboxDrop() {
  const b = S.bossLast; if (!b || !S.me) return;
  S.pbox = { x: clamp(b.x, WALL + 30, W - WALL - 30), y: clamp(b.y, DOOR_Y + 40, H - WALL - 40), t: 0 }; S.bossLast = null;
  setTimeout(() => toast('The boss dropped a power-up box! Follow the arrow', 2.4), 700);
}
function pboxLocal(dt) {
  pboxTrack();
  const el = document.getElementById('pbArr'), B = S.pbox, p = S.me;
  if (!B || !p || S.scr !== 'game') { if (el) el.style.display = 'none'; return; }
  B.t += dt;
  if (el) { el.style.display = ''; const a = Math.atan2(B.y - p.y, B.x - p.x); el.querySelector('i').style.transform = `rotate(${a}rad)`; el.querySelector('small').textContent = Math.round(Math.hypot(B.x - p.x, B.y - p.y) / 10) + ' m'; }
  if (!p.dn && S.phase !== 'pick' && dist2(p.x, p.y, B.x, B.y) < 30 * 30 && !UI.ov) { S.pbox = null; pboxOpen(); }
}
function pboxOpen() {
  const p = S.me; let opts = []; try { opts = offerPicks(p); } catch (e) { opts = []; }
  if (!opts.length) return;
  if (!S.net) S.paused = true; sfx('combo'); ring(p.x, p.y, '#ffd65a', 40);
  openOv(`<h2>Power-up box</h2><p class="muted">Take one. It's yours for the whole run.</p><div class="picks">${opts.map(id => { const n = p.up[id] || 0; return `<button class="pk" data-up="${id}"><canvas></canvas><span><b>${UP[id].n}${n ? ` <em>level ${n + 1}</em>` : ''}</b><small>${UP[id].d}</small></span></button>`; }).join('')}</div>`);
  document.querySelectorAll('.pk').forEach(b => { upIcon(b.querySelector('canvas'), b.dataset.up); b.onclick = () => { closeOv(); S.paused = false; applyPick(p, b.dataset.up); toast(UP[b.dataset.up].n + '!', 1.4); }; });
  if (S.bot) setTimeout(() => { const b = document.querySelector('.pk'); if (b) b.click(); }, 60);
}
function pboxDraw2D(g) { const B = S.pbox; if (!B) return; const k = 1 + Math.sin(S.time * 5) * .08; g.save(); g.translate(B.x, B.y); g.scale(k, k); g.fillStyle = '#8a6a3a'; g.fillRect(-12, -12, 24, 24); g.fillStyle = '#ffd65a'; g.fillRect(-12, -3, 24, 6); g.fillRect(-3, -12, 6, 24); g.restore(); }
// ===== Build 32 =====
// 1. Ascendancy tokens: a rare drop (0.5% of your kills). Spend them on 3 ascendancy tiers per soldier
//    (1 token plus 50, 100 or 200 coins, Build 33). Each tier is a strong bonus of its own for that soldier: stats plus upgrades you start every run with.
// 2. Area level: every room (or Hold the Line wave) is one area level. Enemy health goes up 1% per level.
// 3. Every 5 area levels you pick 1 of 3 buffs for the enemy. Harder buffs pay more coins and XP for the rest of the run.
// 4. Once a zone is cleared you walk 3 times faster to the exit.
const ASC_COST = [500, 1500, 4000], ASC_TOK = [1, 3, 5], ASC_DROP = .005; // Build 35: ascending is harder (was 1 token + 50/100/200 coins)
// per soldier: [name, what it does, stat bonus, starting upgrades]
// stats: dmg rate crit critD melee spd dodge armor regen boom pet boss hp pierce (fractions; regen is health per second)
const ASC = {
  rifle: [['Marksman\u2019s eye', '+15% crit chance. Start with Steady aim', { crit: .15 }, ['crit']], ['Volley fire', '+20% fire rate. Start with Extra barrel', { rate: .2 }, ['front']], ['Hero of the line', '+25% damage, +30% crit damage. Start with Deadeye', { dmg: .25, critD: .3 }, ['deadeye']]],
  breach: [['Shock trooper', '+20% health. Start with Buckshot', { hp: .2 }, ['buck']], ['Door kicker', '+12% armor. Start with Point blank', { armor: .12 }, ['pointb']], ['Unstoppable', '+30% damage, heal 2 a second. Start with Juggernaut', { dmg: .3, regen: 2 }, ['jugg']]],
  rocket: [['Bigger payload', 'Explosions hit 25% harder. Start with HE rounds', { boom: .25 }, ['boom']], ['Cluster munitions', '+15% fire rate. Start with Cluster bombs', { rate: .15 }, ['cluster']], ['Shock and awe', 'Explosions hit 40% harder. Start with Carpet bombing and Chain reaction', { boom: .4 }, ['carpet', 'chain']]],
  flame: [['Hotter mix', '+25% damage. Start with Incendiary', { dmg: .25 }, ['fire']], ['Fire wall', '+20% health. Start with Napalm', { hp: .2 }, ['napalm']], ['Inferno', '+20% fire rate, +20% health. Start with Inferno', { rate: .2, hp: .2 }, ['inferno']]],
  sniper: [['Deep breath', '+40% crit damage. Start with Scope', { critD: .4 }, ['scope']], ['Overpenetration', 'Shots go through 1 more enemy. Start with AP rounds', { pierce: 1 }, ['pierce']], ['One shot', '+35% damage, +15% crit chance. Start with Deadeye', { dmg: .35, crit: .15 }, ['deadeye']]],
  medic: [['Field surgeon', 'Heal 1.5 health a second. Start with Canteen', { regen: 1.5 }, ['regen']], ['Combat medic', '+20% health. Start with Medkit', { hp: .2 }, ['medkit']], ['Angel of the front', '+20% damage, heal 2 a second. Start with Second wind', { dmg: .2, regen: 2 }, ['second']]],
  ranger: [['Sharpened', '+20% melee damage. Start with Whetstone', { melee: .2 }, ['blade']], ['Shadow', '+15% dodge, +10% speed. Start with Cleave', { dodge: .15, spd: .1 }, ['cleave']], ['Commando', '+35% melee damage. Start with Whirlwind and Bloodthirst', { melee: .35 }, ['whirl', 'vamp']]],
  handler: [['Good boy', 'Your dog hits 30% harder. Start with an extra K9', { pet: .3 }, ['dog']], ['Pack leader', 'Your dogs hit 20% harder. Start with Wolf pack', { pet: .2 }, ['pack']], ['Alpha', 'Dogs hit 50% harder, +20% damage. Start with a Squadmate', { pet: .5, dmg: .2 }, ['buddy']]],
  guard: [['Shield wall', '+10% armor. Start with Barbed wire', { armor: .1 }, ['thorns']], ['Fortified', '+30% health. Start with Fortress', { hp: .3 }, ['fortress']], ['Bastion', '+12% armor, heal 2 a second, +25% damage. Start with Dig in', { armor: .12, regen: 2, dmg: .25 }, ['digin']]],
  scout: [['Light feet', '+15% speed. Start with Combat roll', { spd: .15 }, ['dodge']], ['Run and gun', '+15% fire rate. Start with Run and gun', { rate: .15 }, ['rungun']], ['Ghost', '+15% dodge, +25% damage. Start with Momentum', { dodge: .15, dmg: .25 }, ['momentum']]],
  mg: [['Ammo belt', '+10% fire rate. Start with Ammo belt', { rate: .1 }, ['belt']], ['Suppressive fire', '+15% damage. Start with Lead storm', { dmg: .15 }, ['storm']], ['Bullet hose', '+25% fire rate, +20% damage, no slowdown. Start with Extra barrel', { rate: .25, dmg: .2, spd: .11 }, ['front']]],
  radioman: [['Fire mission', 'Explosions hit 15% harder. Start with a Mortar team', { boom: .15 }, ['mortar']], ['Air support', '+15% damage. Start with Air strike', { dmg: .15 }, ['air']], ['Danger close', 'Explosions hit 30% harder, +15% damage. Start with Carpet bombing', { boom: .3, dmg: .15 }, ['carpet']]],
  engineer: [['Sapper', '+30% damage to bosses. Start with Demolitions', { boss: .3 }, ['demo']], ['Motor pool', '+20% health. Start with Motor pool', { hp: .2 }, ['motor']], ['Tank buster', '+50% damage to bosses, +20% damage. Start with a Tank call-in', { boss: .5, dmg: .2 }, ['tank']]],
  para: [['Quick drop', '+10% speed. Start with 1 extra random upgrade', { spd: .1 }, ['*']], ['Behind the lines', '+20% damage. Start with Field promotion', { dmg: .2 }, ['fieldpro']], ['Airborne', '+15% fire rate. Start with 2 extra random upgrades', { rate: .15 }, ['*', '*']]],
  cook: [['Seconds', '+20% health. Start with Canteen', { hp: .2 }, ['regen']], ['Heavy pan', '+25% melee damage. Start with Brawler', { melee: .25 }, ['brawl']], ['Mess hall hero', '+40% health, heal 2 a second. Start with Ground slam', { hp: .4, regen: 2 }, ['quake']]],
  bugler: [['Rally call', '+10% damage. Start with Battle fury', { dmg: .1 }, ['fury']], ['Reveille', '+15% fire rate, +10% speed', { rate: .15, spd: .1 }, []], ['Charge!', '+25% damage. Start with Veteran and Momentum', { dmg: .25 }, ['vet', 'momentum']]],
  grandpa: [['Old reliable', '+40% crit damage. Start with Long shot', { critD: .4 }, ['longshot']], ['Seen it all', '+15% dodge. Start with Reflexes', { dodge: .15 }, ['reflex']], ['Last war hero', '+30% damage, +15% crit chance. Start with Giant slayer', { dmg: .3, crit: .15 }, ['giant']]],
  lucky: [['Four-leaf clover', '+10% crit chance. Start with Lucky charm', { crit: .1 }, ['lucky']], ['Jackpot', '+30% coins. Start with Loot bag', { coin: .3 }, ['coinmag']], ['Born lucky', '+15% dodge, +25% damage. Start with Lucky charm', { dodge: .15, dmg: .25 }, ['lucky']]]
};
const ascTier = cls => clamp((META.asc && META.asc[cls]) | 0, 0, 3);
const ascTok = () => META.at | 0;
function ascSum(cls) { const s = {}; const n = ascTier(cls); for (let i = 0; i < n; i++) { const T = (ASC[cls] || [])[i]; if (T) for (const k in T[2]) s[k] = (s[k] || 0) + T[2][k]; } return s; }
// my soldier's stats with ascendancy, the faster walk after a clear
function ascPst(p, s) {
  if (p === S.me && S.run && !(S.run.war && survOn())) {
    const a = ascSum(p.cls);
    if (a.dmg) s.dmg *= 1 + a.dmg; if (a.rate) s.rate *= 1 + a.rate; if (a.crit) s.crit += a.crit; if (a.critD) s.critD += a.critD;
    if (a.melee) s.melee *= 1 + a.melee; if (a.spd) s.spd *= 1 + a.spd; if (a.dodge) s.dodge = Math.min(.7, (s.dodge || 0) + a.dodge);
    if (a.armor) s.armor = Math.min(.6, s.armor + a.armor); if (a.regen) s.regen += a.regen; if (a.boom) s.boom *= 1 + a.boom;
    if (a.pet) s.pet *= 1 + a.pet; if (a.boss) s.bossDmg *= 1 + a.boss; if (a.pierce) s.pierce += a.pierce;
  }
  if (S.phase === 'door' && S.run && !S.run.hold && !survOn() && !(p.tankT > 0)) s.spd *= 3;
  return s;
}
const ascHpK = cls => 1 + (ascSum(cls).hp || 0);
// a fresh run: the starting upgrades from each tier
function ascStartUps(p) {
  const n = ascTier(p.cls); let got = 0;
  for (let i = 0; i < n; i++) for (const id of ((ASC[p.cls] || [])[i] || [])[3] || []) {
    let u = id;
    if (u === '*') { try { const o = offerPicks(p); u = o && o[0]; } catch (e) { u = null; } }
    if (u && UP[u]) { applyPick(p, u, true); got++; }
  }
  if (got) setTimeout(() => toast('Ascendancy: ' + got + ' starting upgrade' + (got > 1 ? 's' : ''), 1.8), 900);
}
// the drop: 0.5% of the enemies you take down
function ascRoll(e) {
  if (!S.run || Math.random() >= ASC_DROP) return;
  META.at = ascTok() + 1; saveMeta(); S.run.atGot = (S.run.atGot | 0) + 1;
  addNum(e.x, e.y - 30, 'Ascendancy token!', '#c79bff', true); sfx('stageclr'); toast('Ascendancy token! You have ' + META.at, 2);
}
function ascHtml(id) {
  const L = ASC[id]; if (!L) return '';
  const n = ascTier(id), next = n < 3 ? ASC_COST[n] : 0, can = n < 3 && ascTok() >= ASC_TOK[n] && (META.coins | 0) >= next && isUnlocked(id);
  return `<div class="ascB"><div class="ascH"><b>Ascendancy</b><span>💠 ${ascTok()} · 🪙 ${(META.coins | 0).toLocaleString()}</span></div>` +
    L.map((T, i) => `<div class="ascT${i < n ? ' on' : ''}"><i>${i < n ? '✓' : 'Tier ' + (i + 1)}</i><div><b>${T[0]}</b><small>${T[1]}</small></div><em>${i < n ? 'Active' : '💠 ' + ASC_TOK[i] + ' + 🪙 ' + ASC_COST[i].toLocaleString()}</em></div>`).join('') +
    (n < 3 ? `<button id="bAsc" ${can ? '' : 'disabled'}>Ascend to tier ${n + 1} · 💠 ${ASC_TOK[n]} + 🪙 ${next.toLocaleString()}</button><p class="muted ascN">Tokens drop from 1 in 200 enemies you take down.</p>` : '<p class="muted ascN">Fully ascended.</p>') + '</div>';
}
function ascBind(id) {
  const b = document.getElementById('bAsc'); if (!b) return;
  b.onclick = () => {
    const n = ascTier(id), c = ASC_COST[n]; if (n >= 3 || ascTok() < ASC_TOK[n] || (META.coins | 0) < c || !isUnlocked(id)) return;
    META.at = ascTok() - ASC_TOK[n]; META.coins -= c; META.asc = META.asc || {}; META.asc[id] = n + 1; saveMeta(); sfx('stageclr');
    toast(CLASSES[id].name + ' ascended: ' + ASC[id][n][0] + '!', 2.4); showClsInfo();
  };
}

// ----- area level and enemy buffs -----
const areaLvl = () => !S.run ? 1 : S.run.hold ? holdWave() : ((S.run.stage || 1) - 1) * 10 + (S.run.room || 1);
const areaHpK = () => (!S.run || survOn()) ? 1 : 1 + .01 * Math.max(0, areaLvl() - 1);
// tier 1 pays +10% coins and XP for the rest of the run, tier 2 +20%, tier 3 +35%
const EBUFF = {
  tough: { n: 'Thick skin', d: 'Enemies have 20% more health', t: 1 },
  fast: { n: 'Forced march', d: 'Enemies move 15% faster', t: 1 },
  trig: { n: 'Itchy trigger', d: 'Enemies shoot 20% more often', t: 1 },
  mean: { n: 'Sharpshooters', d: 'Enemies hit 25% harder', t: 2 },
  swarm: { n: 'Reinforcements', d: '25% more enemies in every room', t: 2 },
  heal: { n: 'Field medics', d: 'Enemies heal 2% of their health a second', t: 2 },
  vests: { n: 'Flak vests', d: 'Enemies take 15% less damage', t: 3 },
  elite: { n: 'Veterans', d: 'Three times as many elite enemies', t: 3 },
  fury: { n: 'Blood frenzy', d: 'Enemies move 20% faster and hit 20% harder', t: 3 }
};
const EB_PAY = [0, .1, .2, .35];
const ebN = k => (S.run && S.run.ebs ? S.run.ebs.filter(x => x === k).length : 0);
const ebPay = () => 1 + (S.run && S.run.ebs ? S.run.ebs.reduce((a, k) => a + (EBUFF[k] ? EB_PAY[EBUFF[k].t] : 0), 0) : 0);
// called at the start of every room on the host (or solo)
function ebMaybe() {
  S.ebWait = false; if (!S.run || S.run.war || survOn() || S.net === 'guest') return;
  const L = areaLvl(); S.run.ebAt = S.run.ebAt || {};
  if (L % 5 || S.run.ebAt[L]) return;
  S.run.ebAt[L] = 1; S.ebWait = true; S.ebT = S.time;
  const pick = t => { const ks = Object.keys(EBUFF).filter(k => EBUFF[k].t === t); return ks[Math.floor(Math.random() * ks.length)]; };
  S.ebOpts = [pick(1), pick(2), pick(3)];
}
function ebShow() {
  if (!S.ebWait || !S.ebOpts) return;
  openOv(`<h2>Level ${areaLvl()}: buff the enemy</h2><p class="muted" style="margin:0 0 10px">Pick one. It lasts the whole run. Harder picks pay more coins and XP${S.net ? ' for the whole squad' : ''}.</p>` +
    S.ebOpts.map(k => { const B = EBUFF[k]; return `<button class="ebO t${B.t}" data-k="${k}"><b>${B.n}</b><small>${B.d}</small><em>${'💀'.repeat(B.t)} +${Math.round(EB_PAY[B.t] * 100)}% coins and XP</em></button>`; }).join(''));
  document.querySelectorAll('.ebO').forEach(b => b.onclick = () => ebPick(b.dataset.k));
}
function ebPick(k) {
  if (!S.ebWait || !EBUFF[k]) return;
  S.run.ebs = (S.run.ebs || []).concat(k); S.ebWait = false; S.ebOpts = null; closeOv(); sfx('door');
  toast(EBUFF[k].n + '! Rewards now +' + Math.round((ebPay() - 1) * 100) + '%', 2.2);
}
// the host waits up to 25 seconds, then picks the middle one
function ebTick() {
  if (S.ebWait && S.ebOpts && (S.harness || S.bot)) { ebPick(S.ebOpts[Math.floor(Math.random() * 3)]); return; }
  if (S.ebWait && S.net === 'host' && S.time - (S.ebT || 0) > 25 && S.ebOpts) ebPick(S.ebOpts[1]);
  if (S.ebWait && !UI.ov && S.ebOpts && S.phase === 'fight') ebShow();
}
// guests: read the host's list so rewards and the HUD match
function ebRead(x) {
  if (!S.run || !Array.isArray(x)) return;
  const list = x.filter(k => EBUFF[k]); const old = (S.run.ebs || []).length;
  S.run.ebs = list; if (list.length > old) toast('Enemy buff: ' + EBUFF[list[list.length - 1]].n, 2);
}
// pause menu: where you are and what the enemy has picked up (Build 34)
function ebLine() {
  if (!S.run || (S.run.war && survOn())) return '';
  const L = S.run.ebs || [], nxt = 5 - (areaLvl() % 5 || 5) + (areaLvl() % 5 ? 0 : 5);
  return `<p class="muted" style="margin:0 0 8px;font-size:15px">Area level ${areaLvl()} \u00b7 enemy health +${Math.round((areaHpK() - 1) * 100)}%` +
    (L.length ? `<br>Enemy buffs: ${L.map(k => EBUFF[k] ? EBUFF[k].n : k).join(', ')} \u00b7 rewards +${Math.round((ebPay() - 1) * 100)}%` : '') +
    (S.run.war ? '' : `<br>Next enemy buff pick in ${nxt} level${nxt === 1 ? '' : 's'}`) + '</p>';
}
// ===== Build 35: more upgrades. Speed, kamikaze, wild ones, close range and allies =====
UPS.splice(UPS.findIndex(u => u.id === 'whirl'), 0,
  // speed
  { id: 'dbl', n: 'Double time', d: '+20% move speed, +8% dodge while moving', max: 2, tag: 'gen' },
  { id: 'rush', n: 'Adrenaline rush', d: 'Every kill gives you +25% speed for 2 seconds', max: 2, tag: 'gen' },
  { id: 'slide', n: 'Slide tackle', d: 'Running into enemies hits them hard and knocks them back', max: 2, tag: 'close' },
  // kamikaze
  { id: 'kami', n: 'Kamikaze drone', d: 'Every 5 seconds a drone dives at an enemy and blows up', max: 2, tag: 'boom' },
  { id: 'martyr', n: 'Go out swinging', d: 'Drop under 25% health and you set off a huge blast around you, once a round', max: 1, tag: 'boom' },
  // wild
  { id: 'chaos', n: 'Mad science', d: '30% of your shots burn, freeze, explode or ricochet at random', max: 2, tag: 'gun', only: 'gun' },
  { id: 'bigone', n: 'The big one', d: 'Every 30 kills, a massive blast hits every enemy close by', max: 1, tag: 'boom' },
  { id: 'giantx', n: 'Super soldier', d: 'You grow bigger: +50% max health, +15% damage, a little slower', max: 1, tag: 'tank' },
  { id: 'warp', n: 'Time warp', d: 'Every 20 seconds all enemies slow down for 3 seconds', max: 2, tag: 'sup' },
  // close range
  { id: 'shrapv', n: 'Shrapnel vest', d: 'When you get hit, shrapnel bursts out all around you', max: 2, tag: 'close' },
  { id: 'cqb', n: 'Close quarters', d: '+30% fire rate while an enemy is close', max: 2, tag: 'close' },
  // allies
  { id: 'medb', n: 'Field medic', d: 'A medic follows you and heals you 2 health a second', max: 1, tag: 'sup' },
  { id: 'mgb', n: 'MG team', d: 'A machine gunner follows you and sprays enemies', max: 1, tag: 'sup' },
  { id: 'para2', n: 'Paratroopers', d: 'Every 25 seconds, 2 paratroopers drop in and fight for 12 seconds', max: 2, tag: 'sup' },
  // combos
  { id: 'swarm', n: 'Drone swarm', d: 'Kamikaze drones launch 3 at a time', max: 1, tag: 'combo', req: { kami: 2, martyr: 1 } },
  { id: 'medevac', n: 'Medevac', d: 'Your medic heals you 5 health a second', max: 1, tag: 'combo', req: { medb: 1, buddy: 1 } },
  { id: 'shock2', n: 'Shock troops', d: 'Slide tackles hit twice as hard and stun', max: 1, tag: 'combo', req: { rush: 2, slide: 1 } }
);
for (const u of UPS) UP[u.id] = u;
UP.buddy.max = 2; UP.buddy.d = 'A GI follows you and shoots. Take it twice for 2';
// a type code for each kind of helper, so squadmates see the right one
const PET_T = ['dog', 'gi', 'medb', 'mgb', 'para'];
// stat changes from the new upgrades (runs after the others)
function up35Pst(p, s) {
  const u = p.up || {};
  if (u.dbl) { s.spd *= 1 + .2 * u.dbl; if (p.moving) s.dodge = Math.min(.7, (s.dodge || 0) + .08 * u.dbl); }
  if (u.rush && (p.rushT || 0) > S.time) s.spd *= 1 + .25 * u.rush;
  if (u.giantx) { s.dmg *= 1.15; s.spd *= .92; }
  if (u.cqb && S.phase === 'fight' && nearestEnemy(p.x, p.y, 130, false)) s.rate *= 1 + .3 * u.cqb;
  return s;
}
function up35Pick(p, id) {
  if (id === 'giantx') { p.mhp = Math.round(p.mhp * 1.5); p.hp = Math.round(p.hp * 1.5); p.r = 13; }
}
// my kills
function up35Kill(e) {
  const p = S.me; if (!p || p.dn) return; const u = p.up;
  if (u.rush) p.rushT = S.time + 2;
  if (u.bigone) {
    p.nukeN = (p.nukeN | 0) + 1;
    if (p.nukeN >= 30) {
      p.nukeN = 0; const st = pst(p);
      S.shake = 14; boom(p.x, p.y, 200); sfx('boom'); addNum(p.x, p.y - 34, 'THE BIG ONE!', '#ffb12b', true);
      for (const o of S.en.slice()) if (!o.spawnT && !o.dead && dist2(o.x, o.y, p.x, p.y) < 520 * 520) hitEnemy(o, 60 * st.dmg * (EN[o.t].boss ? .5 : 1), { x: p.x, y: p.y, splash: 1 });
    }
  }
}
// I got hit (after the damage)
function up35Hurt(p) {
  const u = p.up, st = pst(p);
  if (u.shrapv && S.time > (p.shrapT || 0)) {
    p.shrapT = S.time + .6;
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; addPB({ x: p.x, y: p.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: .45, dmg: 9 * u.shrapv * st.dmg, r: 3, kind: 'pel', pierce: 1, bounce: 0, real: true, owner: p }); }
    burst(p.x, p.y, '#c9ccd1', 10);
  }
  if (u.martyr && !p.dn && p.hp > 0 && p.hp < p.mhp * .25 && !p.martyrUsed) {
    p.martyrUsed = 1; p.iframe = 1.2;
    explode({ splash: 120, sdmg: 70 * st.dmg * st.boom, real: true }, p.x, p.y, false, true);
    addNum(p.x, p.y - 30, 'Go out swinging!', '#ff8a2a', true);
  }
}
// every frame of a fight, on my phone
function up35Tick(p, dt, st) {
  const u = p.up; if (S.phase !== 'fight' || p.dn) return;
  if (u.kami) {
    p.kamiCd = (p.kamiCd == null ? 2 : p.kamiCd) - dt;
    if (p.kamiCd <= 0) {
      const e = nearestEnemy(p.x, p.y, 520, false);
      if (e) {
        p.kamiCd = u.kami > 1 ? 4 : 5;
        const n = u.swarm ? 3 : 1;
        for (let i = 0; i < n; i++) { const a = Math.atan2(e.y - p.y, e.x - p.x) + (i - (n - 1) / 2) * .5; addPB({ x: p.x, y: p.y - 10, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 3, dmg: 18 * st.dmg, r: 6, kind: 'rocket', pierce: 0, bounce: 0, splash: 64, sdmg: 42 * st.dmg * st.boom, home: 1, real: true, owner: p, kami: 1 }); }
        sfx('w_bazooka');
      } else p.kamiCd = .5;
    }
  }
  if (u.warp) {
    p.warpCd = (p.warpCd == null ? 6 : p.warpCd) - dt;
    if (p.warpCd <= 0) {
      p.warpCd = u.warp > 1 ? 15 : 20;
      for (const e of S.en) { if (EN[e.t].boss) continue; if (S.net === 'guest') S.slows[e.id] = S.time + 3; else e.slowT = 3; }
      ring(p.x, p.y, '#8fe0ff', 60); addNum(p.x, p.y - 30, 'Time warp!', '#8fe0ff', true); sfx('shield');
    }
  }
  if (u.slide && p.moving) {
    const k = u.shock2 ? 2 : 1;
    for (const e of S.en) if (!e.spawnT && !e.dead && dist2(p.x, p.y, e.x, e.y) < (p.r + e.r + 6) ** 2 && S.time > (p.orbHit[e.id] || 0)) {
      p.orbHit[e.id] = S.time + .45;
      hitEnemy(e, 14 * u.slide * k * st.dmg * st.melee, { x: p.x, y: p.y, crit: st.crit, critD: st.critD });
      if (!EN[e.t].boss && S.net !== 'guest') { const a = Math.atan2(e.y - p.y, e.x - p.x); e.x += Math.cos(a) * 26; e.y += Math.sin(a) * 26; }
      if (u.shock2) addSlow(e);
      spark(e.x, e.y, '#ffe08a');
    }
  }
  if (u.para2) {
    p.paraCd = (p.paraCd == null ? 4 : p.paraCd) - dt;
    if (p.paraCd <= 0) {
      p.paraCd = 25;
      for (let i = 0; i < u.para2 * 2 && p.pets.length < 9; i++) p.pets.push({ t: 'para', x: p.x + rnd(-60, 60), y: p.y + rnd(-60, 20), a: -Math.PI / 2, cd: .6, st: 0, mv: 0, ttl: 12 });
      toast('Paratroopers incoming!', 1.2);
    }
  }
  if (p.pets.some(q => q.ttl != null)) { for (const q of p.pets) if (q.ttl != null) q.ttl -= dt; p.pets = p.pets.filter(q => q.ttl == null || q.ttl > 0); }
}
// helpers that follow you: what each one wants this frame
function up35Want(p, want) {
  if ((p.up.buddy || 0) > 1) want.push('gi');
  if (p.up.medb) want.push('medb');
  if (p.up.mgb) want.push('mgb');
}

// ---------- Build 35: supply packs for a whole mission win (first win of the day pays double) ----------
function missionPacks(r) {
  if (S.harness) return 0;
  const dk = dayKey(); let n = 1;
  if (META.fwd !== dk) { META.fwd = dk; n = 2; }
  pkGive(n); msBump('mwin', 1); return n;
}

// ---------- Build 36: never get stuck after a round. If the upgrade pick got lost behind another screen
// (the boss's power-up box, the MVP screen), bring it back; and never stay frozen with nothing on screen. ----------
let pickWatchT = 0, pauseWatchT = 0;
setInterval(() => {
  if (S.scr !== 'game' || !S.me || S.harness) { pickWatchT = pauseWatchT = 0; return; }
  if (S.phase === 'pick' && S.myPk < S.pk && !UI.ov) { if (++pickWatchT >= 4) { pickWatchT = 0; maybePick(); } } else pickWatchT = 0;
  if (S.paused && !S.net && !UI.ov && !(typeof Q !== 'undefined' && Q.on)) { if (++pauseWatchT >= 3) { pauseWatchT = 0; S.paused = false; S.qtePause = false; } } else pauseWatchT = 0;
}, 300);
// ===== Build 36: your profile. A name your squad and friends see, a title, a soldier for your picture,
// a short motto, and your career at a glance. Saved with the rest of your progress and in the backup code. =====
const PROF_RANKS = [[1, 'Private'], [3, 'Private First Class'], [6, 'Corporal'], [10, 'Sergeant'], [15, 'Staff Sergeant'], [20, 'Lieutenant'], [30, 'Captain'], [40, 'Major'], [55, 'Colonel'], [75, 'General']];
const profRank = lv => { let t = PROF_RANKS[0][1]; for (const [l, n] of PROF_RANKS) if ((lv | 0) >= l) t = n; return t; };
function profTitles() {
  const s = ST(), p = prog(), out = PROF_RANKS.filter(([l]) => (META.lv | 0) >= l).map(([, n]) => n);
  const add = (ok, n) => { if (ok) out.push(n); };
  add((p.unl | 0) > 3, 'Commander Hunter'); add((p.unl | 0) > 10, 'Victor in Europe'); add((s.bestHold | 0) >= 25, 'Iron Wall');
  add((s.bestStreak | 0) >= 40, 'One-Man Army'); add((s.revives | 0) >= 25, 'Angel of the Line'); add((s.mvps | 0) >= 10, 'Squad MVP');
  add((s.bosses | 0) >= 50, 'Boss Breaker'); add((s.invasions | 0) >= 10, 'Beach Stormer'); add((s.convoys | 0) >= 10, 'Convoy King');
  add(Object.values(META.asc || {}).some(v => v >= 3), 'Ascended');
  return out;
}
function profGet() { const P = META.prof || (META.prof = {}); return P; }
function profName() { return frName(); }
function profTitle() { const P = profGet(), all = profTitles(); return P.title && all.includes(P.title) ? P.title : profRank(META.lv); }
function profSetName(n) {
  n = cleanName(n); if (!n) return false;
  try { localStorage.setItem('fr_name', n); } catch (e) { }
  const inp = $('#onName'); if (inp) inp.value = n;
  profGet().name = n; saveMeta(); return true;
}
function openProfile() {
  const P = profGet(), s = ST(), m = s.missions | 0, w = s.wins | 0, cls = CLASSES[P.av] && isUnlocked(P.av) ? P.av : 'rifle';
  const pic = window.R3D && window.R3D.portrait && use3D() ? window.R3D.portrait(cls, window.myLook ? window.myLook() : 0, null, window.myGear ? window.myGear() : 0) : null;
  const top = o => { const e = Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0]; return e ? e[0] : null; };
  const fc = top(s.cls), fw = top(s.wp), ascN = Object.values(META.asc || {}).reduce((a, b) => a + (b | 0), 0);
  const cell = (n, l) => `<div class="stc"><b>${esc(String(n))}</b><span>${esc(l)}</span></div>`;
  openOv(`<h2>Your profile</h2>
    <div class="prof"><div class="profPic">${pic ? `<img src="${pic}" alt="">` : `<b>${esc((profName()[0] || '?').toUpperCase())}</b>`}</div>
      <div class="profId"><b id="pfNm">${esc(profName())}</b><span class="profT">${esc(profTitle())}</span><small>Rank ${META.lv | 0}${P.motto ? ' · “' + esc(P.motto) + '”' : ''}</small></div></div>
    <label class="pfl">Name your squad and friends see</label><div class="pfrow"><input id="pfName" class="tin" maxlength="16" value="${esc(profName() === 'Player' ? '' : profName())}" placeholder="Your name"><button id="pfSave">Save</button></div>
    <label class="pfl">Motto</label><input id="pfMotto" class="tin" maxlength="40" value="${esc(P.motto || '')}" placeholder="A few words, like Nobody left behind">
    <label class="pfl">Title</label><select id="pfTitle">${profTitles().map(t => `<option${t === profTitle() ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <label class="pfl">Picture</label><select id="pfAv">${Object.keys(CLASSES).filter(id => isUnlocked(id)).map(id => `<option value="${id}"${id === cls ? ' selected' : ''}>${esc(CLASSES[id].name)}</option>`).join('')}</select>
    <h3>Career</h3><div class="stgrid">${cell(fmtN(w) + ' / ' + fmtN(m), 'Missions won')}${cell(m ? Math.round(w / m * 100) + '%' : '—', 'Win rate')}${cell(fmtN(s.kills), 'Enemies down')}${cell(fmtN(s.bosses), 'Bosses beaten')}
    ${cell(fmtN(s.bestHold), 'Best Hold the Line')}${cell(fmtN(s.bestStreak), 'Best kill streak')}${cell(fmtN(s.mvps), 'Stage MVPs')}${cell(fmtN(s.revives), 'Squad revives')}</div>
    <p class="stl"><b>Favorite soldier:</b> ${esc(fc ? (CLASSES[fc] || {}).name || fc : 'None yet')}<br><b>Favorite gun:</b> ${esc(fw ? (WEAPONS[fw] || {}).name || fw : 'None yet')}<br><b>Ascendancy tiers:</b> ${ascN}<br><b>Commanders beaten:</b> ${Math.max(0, (prog().unl | 0) - 1)} of ${NCHAP - 1}</p>
    <div class="row"><button id="pfAll">All stats</button><button class="main" id="pfClose">Done</button></div>`);
  const save = () => { const ok = profSetName($('#pfName').value); P.motto = String($('#pfMotto').value || '').replace(/[<>]/g, '').slice(0, 40).trim(); P.title = $('#pfTitle').value; P.av = $('#pfAv').value; saveMeta(); return ok; };
  $('#pfSave').onclick = () => { if (save()) { toast('Saved', 1.2); openProfile(); } else toast('Type a name first', 1.4); };
  $('#pfTitle').onchange = $('#pfAv').onchange = () => { save(); openProfile(); };
  $('#pfMotto').onchange = () => save();
  $('#pfAll').onclick = () => { save(); closeOv(); openStats(); };
  $('#pfClose').onclick = () => { save(); closeOv(); refreshMenu(); };
}
(function () { const b = $('#bStats'); if (b) { b.textContent = 'Profile'; b.onclick = () => { audioOn(); openProfile(); }; } })();
// a name saved in an older backup comes back too
(function () { try { const P = META.prof; if (P && P.name && !localStorage.getItem('fr_name')) profSetName(P.name); } catch (e) { } })();
// ===== Build 37: field bonuses you earn by how you play each round, and bosses with stages =====

// ---------- field bonuses ----------
// Each one can be earned once per round and stops at its cap, so they reward playing well without snowballing.
const PERF = {
  spd: { n: 'Untouched', d: 'No damage taken', per: .05, max: .25, fmt: v => '+' + Math.round(v * 100) + '% speed' },
  rate: { n: 'Quick clear', d: 'Round cleared fast', per: .04, max: .2, fmt: v => '+' + Math.round(v * 100) + '% fire rate' },
  dmg: { n: 'Rampage', d: '12 or more kills in a round', per: .04, max: .2, fmt: v => '+' + Math.round(v * 100) + '% damage' },
  hp: { n: 'Clutch', d: 'Finished a round under 25% health', per: .08, max: .4, fmt: v => '+' + Math.round(v * 100) + '% max health' },
  crit: { n: 'Boss slayer', d: 'Beat a boss without going down', per: .03, max: .15, fmt: v => '+' + Math.round(v * 100) + '% crit chance' }
};
const perfOf = p => p.perf || (p.perf = {});
function perfPst(p, s) {
  const f = p.perf; if (!f) return s;
  if (f.spd) s.spd *= 1 + f.spd; if (f.rate) s.rate *= 1 + f.rate; if (f.dmg) s.dmg *= 1 + f.dmg; if (f.crit) s.crit += f.crit;
  return s;
}
let perfR = null;
function perfStart() { const me = S.me; if (!me || !S.run) return; perfR = { tk: S.sst ? S.sst.tk : 0, k: S.sst ? S.sst.k : 0, t0: S.time, down: false, boss: !!(S.rm && S.rm.boss), spec: !!(S.rm && (S.rm.house || S.rm.inv || S.rm.drive)) || !!S.pr || !!S.esc }; }
function perfEnd() {
  const me = S.me, R0 = perfR; perfR = null; if (!me || !R0 || !S.run || S.run.war || survOn()) return;
  if (me.dn) return;
  const f = perfOf(me), got = [];
  const give = k => { const P = PERF[k], v = f[k] || 0; if (v >= P.max - 1e-6) return; f[k] = Math.min(P.max, v + P.per); got.push(k); };
  const took = (S.sst ? S.sst.tk : 0) - R0.tk, kills = (S.sst ? S.sst.k : 0) - R0.k, secs = S.time - R0.t0;
  // Build 38: only a real round counts. The starting picks used to end a zero-second "round" and hand out
  // Untouched and Quick clear before the first shot, and the first two rounds are too easy to earn anything in.
  if (secs < 5 || (S.run.room | 0) < 3) return;
  if (took <= 0 && kills >= 3) give('spd');
  if (!R0.spec && !R0.boss && !S.run.hold && secs < 22 + 3 * ((S.run.n || 1) - 1)) give('rate');
  if (kills >= 12) give('dmg');
  if (me.hp < me.mhp * .25) { const before = f.hp || 0; give('hp'); if ((f.hp || 0) > before) { const add = Math.round(me.mhp * PERF.hp.per / (1 + before)); me.mhp += add; me.hp = Math.min(me.mhp, me.hp + add + me.mhp * .15); } }
  if (R0.boss && !R0.down) give('crit');
  if (got.length) { toast(got.map(k => PERF[k].n + ': ' + PERF[k].fmt(PERF[k].per)).join(' · '), 2.6); sfx('combo'); statAdd('fieldBonus', got.length); }
}
function perfDowned() { if (perfR) perfR.down = true; }
// the pause menu lists what you've earned this run
function perfLine() {
  const f = S.me && S.me.perf; if (!f) return '';
  const ks = Object.keys(PERF).filter(k => f[k] > 0); if (!ks.length) return '';
  return `<p class="muted" style="font-size:15px;margin:4px 0 8px"><b>Field bonuses:</b> ${ks.map(k => PERF[k].fmt(f[k]) + (f[k] >= PERF[k].max - 1e-6 ? ' (max)' : '')).join(' · ')}</p>`;
}

// ---------- bosses with stages ----------
// Every boss now has three stages. At two thirds and one third of its health it shakes the ground, armors up for a
// moment, gets faster and meaner, and starts using area attacks you have to read and dodge (red circles show where).
const BOSS_PH = { dozer: ['quake', 'carpet', 'trap'], walker: ['spiral', 'flak', 'quake'], gunship: ['carpet', 'trap', 'flak'], general: ['quake', 'spiral', 'carpet'], fuhrer: ['spiral', 'quake', 'trap', 'carpet'] };
const BOSS_PH_N = { quake: 'Ground quake', carpet: 'Carpet bombing', spiral: 'Bullet storm', flak: 'Flak bursts', trap: 'Shell trap' };
function bossStages(e, p, toP, dt) {
  const d = EN[e.t]; if (!d || !d.boss || e.spawnT > 0 || e.dead || !(dt > 0)) return;
  const own = e.t === 'general' || e.t === 'fuhrer'; // commanders keep their own phases; they just get the area attacks in them
  if (!e.bst) { e.bst = 1; if (!own) { e.mhp = Math.round(e.mhp * 1.15); e.hp = Math.round(e.hp * 1.15); } e.bpT = 3; }
  const f = e.hp / e.mhp, want = own ? Math.min(3, e.bph || 1) : f < .34 ? 3 : f < .67 ? 2 : 1;
  if (want > e.bst && own) { e.bst = want; e.bpT = 2.5; }
  else if (want > e.bst) {
    e.bst = want; e.armT = S.time + 1.4; e.mk = (e.mk || 1) * 1.1; e.bpT = 1.8; e.bpN = 0;
    // the stage change itself: a shock ring that rolls out from the boss
    for (const [rr, n, dl] of [[70, 10, .55], [130, 16, .8]]) for (let i = 0; i < n; i++) { const a = i * TAU / n + rr; lobShell(e.x, e.y, e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr, 28, dl); }
    S.shake = Math.max(S.shake, 9); sfx('bosshorn');
  }
  if (e.spT > 0) { e.spT -= dt; e.spC = (e.spC || 0) - dt; if (e.spC <= 0) { e.spC = .07; e.spA = (e.spA || 0) + .33; for (const k of [0, Math.PI]) shootEB(e.x, e.y, e.spA + k, 150, 1); } }
  if (e.bst < 2) return;
  e.bpT -= dt; if (e.bpT > 0) return;
  const list = BOSS_PH[e.t] || BOSS_PH.dozer, m = e.bst === 2 ? list[0] : list[(e.bpN = (e.bpN || 0) + 1) % list.length];
  e.bpT = (e.bst === 3 ? 4.4 : 6) * (own ? 1.3 : 1);
  const pl = playersAlive(); if (!pl.length) return;
  const tgt = pl[Math.floor(R() * pl.length)];
  if (m === 'quake') { for (const [rr, n, dl] of [[75, 10, .9], [150, 16, 1.25], [225, 22, 1.6]]) for (let i = 0; i < n; i++) { const a = i * TAU / n + rr * .01; lobShell(e.x, e.y, e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr, 30, dl); } }
  else if (m === 'carpet') { const a = Math.atan2(tgt.y - e.y, tgt.x - e.x), side = a + Math.PI / 2; for (let i = 1; i <= 9; i++) for (const s2 of [-1, 1]) lobShell(e.x, e.y, e.x + Math.cos(a) * i * 48 + Math.cos(side) * s2 * 30, e.y + Math.sin(a) * i * 48 + Math.sin(side) * s2 * 30, 30, .8 + i * .12); }
  else if (m === 'spiral') { e.spT = 2.8; e.spC = 0; }
  else if (m === 'flak') { for (const q of pl) for (let i = 0; i < 4; i++) lobShell(e.x, e.y, q.x + rnd(-60, 60), q.y + rnd(-60, 60), 26, 1 + i * .15); }
  else if (m === 'trap') { const cx = tgt.x, cy = tgt.y; for (let i = 0; i < 10; i++) { const a = i * TAU / 10; lobShell(e.x, e.y, cx + Math.cos(a) * 95, cy + Math.sin(a) * 95, 30, 1.1); } lobShell(e.x, e.y, cx, cy, 40, 1.9); }
  if (S.net === 'host' || !S.net) S.bossFx = { m, t: S.time, id: e.id };
}
// every phone: say when a boss changes stage (works from its health, so squadmates see it too)
function bossPhaseFx() {
  if (!S.en || S.scr !== 'game') return;
  for (const e of S.en) {
    const d = EN[e.t]; if (!d || !d.boss || e.dead || e.spawnT > 0 || !e.mhp || e.t === 'general' || e.t === 'fuhrer') continue;
    const f = e.hp / e.mhp, st = f < .34 ? 3 : f < .67 ? 2 : 1;
    if ((e.fxSt || 1) < st) { e.fxSt = st; const list = BOSS_PH[e.t] || BOSS_PH.dozer; banner((typeof bossTitle === 'function' ? bossTitle(e.t, e) : d.name) + ' · phase ' + st, st === 2 ? 'New attack: ' + BOSS_PH_N[list[0]] : 'All out: ' + list.map(k => BOSS_PH_N[k]).join(' · ')); S.shake = Math.max(S.shake, 6); }
  }
}
setInterval(bossPhaseFx, 200);
