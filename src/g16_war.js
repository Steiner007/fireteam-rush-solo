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
const WAR_TURN_H = 4;         // the enemy moves about every few hours, and after each of your battles
function warNew(round) {
  const W8 = { v: 1, round: round || 1, own: {}, str: {}, fort: {}, att: null, last: Date.now(), sup: Date.now(), log: [], won: false };
  for (const s of WAR_SEC) { W8.own[s.id] = s.id === 'omaha' || s.id === 'utah' ? 'a' : 'e'; W8.str[s.id] = Math.min(3, 1 + (s.key ? 1 : 0) + (W8.round > 1 ? 1 : 0)); W8.fort[s.id] = 0; }
  return W8;
}
function warGet() { let w = store.get('fr_war'); if (!w || w.v !== 1 || !w.own) { w = warNew(1); store.set('fr_war', w); } return w; }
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
      else { w.own[s.id] = 'e'; w.str[s.id] = 2; msgs.push('The enemy retook ' + s.n); warLog(w, 'Lost ' + s.n); }
    }
    w.att = null;
  }
  if (!w.att && !w.won) {
    const cand = WAR_SEC.filter(s => w.own[s.id] === 'a' && warFront(w, s.id) && s.id !== 'omaha');
    if (cand.length) {
      // smart pick: many enemy neighbours, weak defenses, recently taken, and the important places first
      const score = s => WAR_ADJ[s.id].filter(n => w.own[n] === 'e').length * 1.6 + (s.key ? 1.2 : 0) - (w.fort[s.id] | 0) * 1.5 + ((w.taken || {})[s.id] && now - w.taken[s.id] < 864e5 ? 1 : 0) + Math.random() * 1.4;
      const tgt = cand.sort((a, b) => score(b) - score(a))[0];
      if (Math.random() < (why === 'battle' ? .55 : .8)) { w.att = { id: tgt.id, until: now + WAR_ATT_H * 36e5 }; msgs.push('Enemy counterattack on ' + tgt.n + '! Defend it within ' + WAR_ATT_H + ' hours'); warLog(w, 'Counterattack on ' + tgt.n); }
    }
    // and it digs in somewhere on its own front
    const ef = WAR_SEC.filter(s => w.own[s.id] === 'e' && warFront(w, s.id) && (w.str[s.id] | 0) < 3);
    if (ef.length && Math.random() < .5) { const s = ef[Math.floor(Math.random() * ef.length)]; w.str[s.id]++; }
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
  if (!s) { box.innerHTML = `<p class="muted">Tap an area on the map. Gray is enemy ground; you can attack the areas next to yours. Areas with a general take a full fight against him.</p>${w.log.length ? '<p class="muted" style="font-size:14px">' + w.log.slice(0, 3).map(l => esc(l.s)).join('<br>') + '</p>' : ''}`; return; }
  const own = w.own[s.id], att = w.att && w.att.id === s.id, hrs = att ? Math.max(0, (w.att.until - Date.now()) / 36e5) : 0, f = w.fort[s.id] | 0, str = w.str[s.id] | 0;
  const gen = s.key ? (CHAPS[s.ch - 1].final ? 'Hitler himself' : CHAPS[s.ch - 1].gen) : null;
  let html = `<h3 style="margin:0 0 4px">${esc(s.n)}</h3><p class="muted" style="margin:0 0 8px">${own === 'a' ? 'Yours' + (f ? ' · Defenses ' + f + '/3' : '') : 'Enemy held · Strength ' + '●'.repeat(str) + '○'.repeat(3 - str)}${gen ? ' · ' + esc(gen) : ''} · Mission ${s.ch}, stage ${s.st}</p>`;
  if (att) html += `<p style="color:#ff8a6a;margin:0 0 8px">Under attack. Defend within ${(() => { const m = Math.ceil(hrs * 60), h = Math.floor(m / 60); return (h ? h + ' h ' : '') + (m % 60) + ' min'; })()} or it falls${f ? ' (your defenses take the hit first)' : ''}.</p><button class="main" id="warDef" style="width:100%">Defend ${esc(s.n)}</button>`;
  else if (own === 'e' && warCanAttack(w, s)) html += `<button class="main" id="warGo" style="width:100%">Attack ${esc(s.n)}</button>`;
  else if (own === 'e') html += `<p class="muted">Take an area next to it first.</p>`;
  if (own === 'a' && f < 3) { const cost = 150 * (f + 1); html += `<button id="warFort" style="width:100%;margin-top:8px" ${META.coins >= cost ? '' : 'disabled'}>Fortify · 🪙 ${cost}</button>`; }
  box.innerHTML = html;
  const go2 = def => { const sd = warSec(WAR.sel); cancelAnimationFrame(WAR.raf); if (warSquad()) { UI.retLobby = false; netHostStart({ chap: sd.ch, stage: sd.st, seed: (Math.random() * 1e9) | 0, vet: (warGet().str[sd.id] | 0) >= 3 && !def, war: sd.id, warDef: def }); return; } startRun({ cls: UI.cls, chap: sd.ch, stage: sd.st, seed: (Math.random() * 1e9) | 0, short: true, vet: (warGet().str[sd.id] | 0) >= 3 && !def, war: sd.id, warDef: def }); };
  const a = $('#warGo'); if (a) a.onclick = () => go2(false);
  const d = $('#warDef'); if (d) d.onclick = () => go2(true);
  const fo = $('#warFort'); if (fo) fo.onclick = () => { const w2 = warGet(), c = 150 * ((w2.fort[s.id] | 0) + 1); if (META.coins < c) return; META.coins -= c; saveMeta(); w2.fort[s.id] = (w2.fort[s.id] | 0) + 1; warSave(w2); sfx('pick'); toast(s.n + ' fortified', 1.4); warRender(); };
}
// called when a war battle ends
function warBattleEnd(win) {
  const r = S.run; if (!r || !r.war || r.warDone) return null; r.warDone = true;
  if (S.net === 'guest') { r.warMsg = win ? 'Your squad leader\'s war map is updated.' : ''; return null; }
  const w = warGet(), s = warSec(r.war); let msg = '';
  if (r.warDef) {
    if (win) { if (w.att && w.att.id === s.id) w.att = null; w.fort[s.id] = Math.min(3, (w.fort[s.id] | 0) + 1); msg = 'You held ' + s.n + ' and dug in deeper.'; warLog(w, 'Held ' + s.n); }
    else { w.own[s.id] = 'e'; w.str[s.id] = 2; if (w.att && w.att.id === s.id) w.att = null; msg = 'The enemy took ' + s.n + '.'; warLog(w, 'Lost ' + s.n); }
  } else if (win) {
    w.own[s.id] = 'a'; w.fort[s.id] = 0; w.taken = w.taken || {}; w.taken[s.id] = Date.now(); msg = s.n + ' is free.'; warLog(w, 'Took ' + s.n);
    if (s.id === 'bunk') { w.won = true; w.att = null; msg = 'The Bunker has fallen. Europe is free!'; }
  } else { w.str[s.id] = Math.min(3, (w.str[s.id] | 0) + 1); msg = 'The attack on ' + s.n + ' failed, and the enemy there is stronger now.'; warLog(w, 'Attack on ' + s.n + ' failed'); }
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
    else { const st = w.str[s.id] | 0; g.fillStyle = '#1e1e1e'; for (let i = 0; i < st; i++) { g.beginPath(); g.arc(x - (st - 1) * 4 + i * 8, y, 2.6, 0, TAU); g.fill(); } }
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
