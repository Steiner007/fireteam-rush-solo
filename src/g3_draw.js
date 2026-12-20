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
  const t = e.t === 'officer' ? 'grunt' : e.t === 'fuhrer' ? (e.st >= 5 ? 'heavy' : 'walker') : e.t, fl = e.flash > 0, sh = e.spawnT > 0;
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
  if (u.orb) { const n = u.orb * 2; for (let i = 0; i < n; i++) { const a = p.orbA + i * TAU / n, x = p.x + Math.cos(a) * 44, y = p.y + Math.sin(a) * 44; g.save(); g.translate(x, y); g.rotate(S.time * 14); g.fillStyle = '#c9ccd1'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 4; k++) { const aa = k * Math.PI / 2; g.lineTo(Math.cos(aa) * 8, Math.sin(aa) * 8); g.lineTo(Math.cos(aa + .78) * 3, Math.sin(aa + .78) * 3); } g.closePath(); g.fill(); g.stroke(); g.restore(); } }
  if (u.drone) for (let i = 0; i < u.drone; i++) { const d = dronePos(p, i); g.fillStyle = '#0003'; g.beginPath(); g.ellipse(d.x + 4, d.y + 16, 6, 3, 0, 0, TAU); g.fill(); g.fillStyle = '#7fb0d6'; g.strokeStyle = OUT; g.lineWidth = 1.5; g.beginPath(); g.arc(d.x, d.y, 5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffffff60'; g.beginPath(); g.ellipse(d.x, d.y, 10, 2, S.time * 30, 0, TAU); g.fill(); }
  if (u.shield && p.shieldCd <= 0) { g.strokeStyle = '#7fd4ffaa'; g.fillStyle = '#7fd4ff22'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 17, 0, TAU); g.fill(); g.stroke(); }
}

const use3D = () => window.R3D && window.R3D.ok && !S.no3d;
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
function portrait(canvas, cls) {
  const d = Math.min(2, window.devicePixelRatio || 1), sz = canvas.clientWidth || 80;
  canvas.width = sz * d; canvas.height = sz * d;
  const g = canvas.getContext('2d');
  const url = use3D() && window.R3D.portrait(cls, window.myLook ? window.myLook() : 0, typeof myWeapon === 'function' ? myWeapon() : null, window.myGear ? window.myGear() : 0);
  if (url) { const im = new Image(); im.onload = () => { g.clearRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#00000030'; g.beginPath(); g.arc(canvas.width / 2, canvas.height / 2, canvas.width * .46, 0, TAU); g.fill(); g.drawImage(im, 0, 0, canvas.width, canvas.height); }; im.src = url; return; }
  g.setTransform(d * sz / 48, 0, 0, d * sz / 48, 0, 0);
  g.fillStyle = '#00000030'; g.beginPath(); g.arc(24, 24, 22, 0, TAU); g.fill();
  drawSoldier(g, 22, 26, -Math.PI / 4, cls, {});
}
function hintText() { const w = S.me && WEAPONS[S.me.wp]; return w && w.melee ? 'Drag to move. Run into enemies to slash them.' : w && w.lob ? 'Drag to move. Stand still to throw grenades.' : 'Drag anywhere to move. Stand still to shoot.'; }
function upIcon(canvas, id) {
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
    case 'whirl': case 'dragon': case 'deadeye': case 'carpet': case 'pack': case 'fortress': case 'inferno': case 'storm': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 21; g.lineTo(28 + Math.cos(a) * r, 28 + Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = '#3a2a08'; g.font = '700 12px sans-serif'; g.textAlign = 'center'; g.fillText('2x', 28, 33); break;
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
    case 'mark': g.beginPath(); g.arc(28, 28, 15, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(28, 8); g.lineTo(28, 48); g.moveTo(8, 28); g.lineTo(48, 28); g.stroke(); break;
    case 'shield': g.globalAlpha = .35; g.beginPath(); g.arc(28, 28, 18, 0, TAU); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(28, 28, 18, 0, TAU); g.stroke(); break;
  }
}
