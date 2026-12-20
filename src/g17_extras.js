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
