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
    ${cell(fmtN(s.convoys), 'Convoys delivered')}${cell(fmtN(s.vehicles), 'Vehicle rounds')}${cell(fmtN(s.mvps), 'Stage MVPs')}</div>
    <h3>Records</h3><p class="stl"><b>Furthest:</b> ${esc(fur)}<br><b>Veteran wins:</b> ${fmtN(s.vetWins)}<br><b>Best Hold the Line:</b> ${fmtN(s.bestHold)} waves<br><b>Elites down:</b> ${fmtN(s.elites)}<br><b>Best kill streak:</b> ${fmtN(s.bestStreak)}<br><b>Commanders' tactics:</b> ${(() => { const B = META.brain; return B && B.n ? 'they have studied ' + B.n + ' of your fights' : 'they have not seen you fight yet'; })()}<br><b>Coins earned:</b> ${fmtN(s.coins)}<br><b>Time in the field:</b> ${fmtN(s.mins)} min</p>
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
    if (S.phase !== 'pick') return;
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
