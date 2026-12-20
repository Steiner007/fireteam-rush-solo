'use strict';
// ===== Fireteam Rush: data, helpers, room generation =====
const BUILD = 'Version 1.0 · single player';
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
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } if (window.__frMirror) window.__frMirror(k, JSON.stringify(v)); },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } if (window.__frMirror) window.__frMirror(k, null); }
};

// soldiers (American GIs). Each has a perk; the gun comes from the weapon slot.
const CLASSES = {
  rifle: { name: 'Rifleman', perk: '+10% crit chance', hp: 100, spd: 96, col: '#7d8f48', dk: '#4c5a2a', acc: '#5fae3c', sig: 'garand', desc: 'Steady all-rounder. Good at everything.', st: [3, 3, 3, 3] },
  breach: { name: 'Breacher', perk: '+35% health, shots knock enemies back', hp: 135, spd: 90, col: '#8a8a4e', dk: '#555a2e', acc: '#e2a85e', sig: 'trench', desc: 'The toughest soldier. Loves close range.', st: [5, 2, 4, 2] },
  rocket: { name: 'Rocketeer', perk: 'Explosions are 30% bigger and stronger', hp: 105, spd: 86, col: '#7a8846', dk: '#4a5528', acc: '#f07a32', sig: 'bazooka', desc: 'Blows up whole groups at once.', st: [3, 4, 3, 1] },
  flame: { name: 'Torch', perk: 'Burns last longer and hurt 50% more', hp: 120, spd: 92, col: '#80864a', dk: '#4e5329', acc: '#e8453a', sig: 'flamer', desc: 'Sets everything near him on fire.', st: [4, 2, 4, 3] },
  sniper: { name: 'Marksman', perk: '+30% crit damage, shots pierce 1 more enemy', hp: 85, spd: 96, col: '#6f8148', dk: '#425226', acc: '#4f86c4', sig: 'springfield', desc: 'Huge hits from far away.', st: [2, 5, 2, 3] },
  medic: { name: 'Medic', perk: 'Heals you steadily in every fight', hp: 100, spd: 102, col: '#7f8f4c', dk: '#4c5a2a', acc: '#f4f4f0', sig: 'thompson', desc: 'Keeps the whole squad standing.', st: [3, 3, 2, 4], heal: 1.5, aura: 3 },
  ranger: { name: 'Ranger', perk: 'Melee hits heal 1 health, +8% speed', hp: 110, spd: 104, col: '#6e7f45', dk: '#434f26', acc: '#2f2f2f', sig: 'knife', desc: 'Gets in close and cuts through.', st: [3, 4, 1, 5], sty: 'melee' },
  handler: { name: 'Dog Handler', perk: 'Brings a K9 partner, pets hit 10% harder', hp: 100, spd: 98, col: '#7c8a4a', dk: '#4a5528', acc: '#3d7bd6', sig: 'carbine', desc: 'Lets his dog do the dirty work.', st: [3, 3, 3, 3], sty: 'sup' },
  guard: { name: 'Guardian', perk: '20% less damage, blocks more standing still', hp: 140, spd: 86, col: '#77804a', dk: '#4a5029', acc: '#9aa3ab', sig: 'shovel', desc: 'A walking wall for the squad.', st: [5, 2, 1, 2], sty: 'tank' }
};
// WWII weapons for the weapon slot (firing profiles)
const WEAPONS = {
  garand: { name: 'M1 Garand', model: 'rifle', dmg: 12, rate: 3.2, bs: 430, life: 1.4 },
  carbine: { name: 'M1 Carbine', model: 'carbine', dmg: 8.5, rate: 4.6, bs: 450, life: 1.2, spdB: .06 },
  thompson: { name: 'Thompson', model: 'smg', dmg: 6, rate: 7, bs: 420, life: 1, spread: .1 },
  bar: { name: 'BAR', model: 'bar', dmg: 9.5, rate: 5, bs: 460, life: 1.4 },
  trench: { name: 'Trench Shotgun', model: 'shotgun', dmg: 7.8, rate: 1.35, bs: 400, life: .42, pel: 5, spread: .55, kb: 110 },
  bazooka: { name: 'Bazooka', model: 'bazooka', dmg: 26, rate: .85, bs: 270, life: 2.4, splash: 46, sdmg: 20 },
  flamer: { name: 'M2 Flamethrower', model: 'flamer', dmg: 3.6, rate: 11, bs: 260, life: .46, burn: 5 },
  springfield: { name: 'Springfield', model: 'sniper', dmg: 40, rate: .8, bs: 900, life: 1.1, pierce: 2 },
  knife: { name: 'Trench Knife', model: 'knife', dmg: 19, rate: 3.0, bs: 420, life: .16, melee: 1, arc: 5, spread: 1.6, spdB: .05 },
  shovel: { name: 'Entrenching Shovel', model: 'shovel', dmg: 25, rate: 1.35, bs: 400, life: .18, melee: 1, arc: 7, spread: 2.2, kb: 150 },
  nades: { name: 'Grenade Bag', model: 'nade', dmg: 0, rate: .95, bs: 0, life: 0, lob: 1, splash: 50, sdmg: 27 }
};
// what each gun is best at; upgrades for that style show up more often
const STY = { garand: 'long', carbine: 'long', bar: 'long', springfield: 'long', thompson: 'close', trench: 'close', flamer: 'close', bazooka: 'boom', knife: 'melee', shovel: 'melee', nades: 'boom' };
const STY_C = { combo: '#ffd65a',  melee: '#ff9a8a', close: '#ffb45a', long: '#9fd8ff', boom: '#ff8a4a', sup: '#9fe36a', tank: '#c9ccd1' };
const STY_N = { combo: 'Combo',  melee: 'Melee', close: 'Close range', long: 'Long range', boom: 'Explosives', sup: 'Support', tank: 'Tank', gun: 'Gun' };
const WP_IDS = Object.keys(WEAPONS);
const CLS_IDS = Object.keys(CLASSES);

const UPS = [
  { id: 'front', n: 'Extra barrel', d: '+1 shot forward', max: 3, tag: 'gun' },
  { id: 'diag', n: 'Diagonal fire', d: '+2 shots at an angle', max: 2, tag: 'gun' },
  { id: 'side', n: 'Flank fire', d: 'Also shoots left and right', max: 1, tag: 'gun' },
  { id: 'rear', n: 'Rear guard', d: 'Also shoots behind you', max: 1, tag: 'gun' },
  { id: 'dmg', n: 'Hollow points', d: '+15% damage', max: 5 },
  { id: 'rate', n: 'Hair trigger', d: '+13% fire rate', max: 5 },
  { id: 'crit', n: 'Steady aim', d: '+12% chance of double damage', max: 3 },
  { id: 'pierce', n: 'AP rounds', d: 'Shots go through 1 more enemy', max: 2, tag: 'long' },
  { id: 'bounce', n: 'Ricochet', d: 'Shots bounce to a nearby enemy', max: 2, tag: 'gun' },
  { id: 'boom', n: 'HE rounds', d: 'Shots explode on hit', max: 1, tag: 'boom' },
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
  { id: 'dual', n: 'Double guns', d: 'Every burst fires twice', max: 1, tag: 'gun' },
  { id: 'plate', n: 'Plate armor', d: 'Take 15% less damage', max: 2, tag: 'tank' },
  { id: 'tank', n: 'Tank call-in', d: 'Drive a tank for the first 10 seconds of every room', max: 1, tag: 'sup' },
  { id: 'blade', n: 'Whetstone', d: 'Melee hits 30% harder and reach further', max: 3, tag: 'melee' },
  { id: 'cleave', n: 'Cleave', d: 'Melee swings cover a wider arc', max: 2, tag: 'melee' },
  { id: 'lunge', n: 'Bayonet charge', d: 'Every few seconds you dash into a close enemy', max: 2, tag: 'melee' },
  { id: 'fury', n: 'Battle fury', d: 'Melee kills make you swing faster this room', max: 2, tag: 'melee' },
  { id: 'buck', n: 'Buckshot', d: 'Shotguns fire 2 more pellets, flamers 1 more stream', max: 2, tag: 'close' },
  { id: 'pointb', n: 'Point blank', d: '+40% damage to enemies close to you', max: 2, tag: 'close' },
  { id: 'napalm', n: 'Napalm', d: 'Burning enemies spread fire when they die', max: 1, tag: 'close' },
  { id: 'longshot', n: 'Long shot', d: 'Up to +30% damage on far targets', max: 2, tag: 'long' },
  { id: 'scope', n: 'Scope', d: '+30% range and +8% crit chance', max: 2, tag: 'long' },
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
  // combos: show up once both parts are maxed, and always get offered first
  { id: 'whirl', n: 'Whirlwind', d: 'Every swing hits all around you, twice as many slashes', max: 1, tag: 'combo', req: { fury: 2, cleave: 2 } },
  { id: 'dragon', n: "Dragon's breath", d: 'Pellets set enemies on fire, burning enemies take 50% more', max: 1, tag: 'combo', req: { buck: 2, napalm: 1 } },
  { id: 'deadeye', n: 'Deadeye', d: 'Every 4th shot is a sure crit that goes through everyone', max: 1, tag: 'combo', req: { scope: 2, longshot: 2 } },
  { id: 'carpet', n: 'Carpet bombing', d: 'The mortar team fires 3 shells at once', max: 1, tag: 'combo', req: { mortar: 2, cluster: 1 } },
  { id: 'pack', n: 'Wolf pack', d: '2 more dogs, and all your pets hit 50% harder', max: 1, tag: 'combo', req: { dog: 2, buddy: 1 } },
  { id: 'fortress', n: 'Fortress', d: 'Standing still you take 60% less damage and the riot shield blocks twice as much', max: 1, tag: 'combo', req: { digin: 1, riot: 1 } },
  { id: 'inferno', n: 'Inferno', d: 'Every explosion sets enemies on fire', max: 1, tag: 'combo', req: { fire: 1, boom: 1 } },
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
  arty: { hp: 260, r: 20, spd: 0, cost: 0, from: 99, touch: 10, name: 'Artillery gun' }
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
