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
