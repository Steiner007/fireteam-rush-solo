// Bot runs of the single-player build. SCEN: JSON list of {chap, cls, wp, vet, hold, gear(0..10), seed}
import { launch, phone } from './lib.mjs';
const PAR = +(process.env.PAR || 6), MAXT = +(process.env.MAXT || 3600);
const scen = JSON.parse(process.env.SCEN || '[]');
const b = await launch();
const results = [];
async function one(pg, sc) {
  await pg.evaluate((sc) => {
    const F = window.__FR; const S = F.S;
    try { document.querySelectorAll('#ov').forEach(o => o.classList.remove('on')); } catch (e) { }
    const M = F.freshMeta(); const g = sc.gear | 0;
    M.lv = 1 + g * 3; M.coins = 0; M.seen = { b8: 1 }; M.pts3 = 1; M.ult = ['barrage', 'strafe', 'supply', 'rally'][g % 4];
    const r = Math.min(4, Math.floor(g / 3)), il = 1 + g * 2;
    const add = (t) => { const it = { u: M.nid++, t, r: g ? r : 0, lv: g ? il : 1 }; M.inv.push(it); return it.u; };
    M.inv = []; M.eq = { weapon: add(sc.wp || 'garand') };
    if (g) { M.eq.helmet = add('m1helm'); M.eq.vest = add(g % 2 ? 'flak' : 'jacket'); M.eq.boots = add('combat'); M.eq.pack = add('medbag'); M.eq.charm = add('star'); M.eq.charm2 = add('heart'); }
    M.sk = {}; let pts = g * 9; const order = ['fire', 'def', 'sq', 'fire', 'def'];
    for (let i = 0; i < 15 && pts > 0; i++) for (const br of ['fire', 'def']) { if (pts <= 0) break; const n = Math.min(3, pts); M.sk[br + i] = n; pts -= n; }
    M.camp = { arm: Math.floor(g / 1.5), med: Math.floor(g / 1.5), motor: Math.floor(g / 2) };
    F.META = M;
    S.bot = true; S.harness = true; S.paused = false;
    window.__res = null; window.__t0 = performance.now();
    const seed = sc.seed || ((Math.random() * 1e9) | 0);
    const save = sc.room ? { cls: sc.cls || 'rifle', chap: sc.chap, stage: sc.stage || 1, room: sc.room, seed, picks: sc.picks || [], hp: 9999, kills: 0, coins: 0, xp: 0, loot: 0 } : null;
    F.startRun({ cls: sc.cls || 'rifle', chap: sc.chap || 1, stage: sc.stage || 1, seed, short: true, vet: !!sc.vet, hold: !!sc.hold, save });
  }, sc);
  let last = null, sameN = 0, st = { t: 0 };
  for (let it = 0; it < 4000; it++) {
    st = await pg.evaluate((MAXT) => {
      const F = window.__FR, S = F.S;
      for (let i = 0; i < 1200 && S.scr === 'game'; i++) {
        if (!S.paused && S.run && S.rm) F.simStep(1 / 60);
        if (S.phase === 'over' || S.phase === 'win') break;
      }
      const end = document.querySelector('#bMenu');
      return { t: Math.round(S.time), ph: S.phase, st: S.run && S.run.stage, rm: S.run && S.run.room, hp: S.me && Math.round(S.me.hp), en: S.en.length, sq: S.spawnQ.length, paused: S.paused, ov: !!(window.UI_ov || document.querySelector('#ov.on')), end: !!end && S.phase !== 'fight', scr: S.scr, cap: S.cap ? S.cap.i + ':' + Math.round(S.cap.p * 100) + (S.cap.bossUp ? 'B' : '') : null, kill: S.me && S.me.lastHitBy || null };
    }, MAXT);
    if (st.end || st.ph === 'over' || st.ph === 'win') { await new Promise(r => setTimeout(r, 2100)); break; }
    if (st.t > MAXT) { st.timeout = true; break; }
    if (sc.stopRoom && (st.rm > sc.stopRoom || st.st > (sc.stage || 1))) { st.passed = true; break; }
    const key = st.st + '-' + st.rm + '-' + st.ph;
    if (key === last) sameN++; else { sameN = 0; last = key; }
    if (sameN > 200) { st.stuck = true; break; } // 200 * 20 s
    await new Promise(r => setTimeout(r, st.paused || st.ph === 'pick' ? 260 : 5));
  }
  const fin = await pg.evaluate(() => ({ endShown: !!document.querySelector('#bMenu'), title: (document.querySelector('#ovBox h2') || {}).textContent || '' }));
  return { ...sc, passed: !!st.passed, win: st.ph === 'win', stage: st.st, room: st.rm, t: st.t, stuck: !!st.stuck, timeout: !!st.timeout, ph: st.ph, endShown: fin.endShown, title: fin.title, en: st.en, sq: st.sq, cap: st.cap };
}
const queue = scen.slice();
async function worker() {
  let pg = await phone(b);
  while (queue.length) {
    const sc = queue.shift();
    let r; try { r = await one(pg, sc); } catch (e) { r = { ...sc, crash: String(e).slice(0, 200) }; }
    r.errs = pg.errs.splice(0);
    results.push(r);
    console.log(JSON.stringify(r));
    if (r.errs.length || r.crash) { try { await pg.close(); } catch (e) { } pg = await phone(b); }
  }
  await pg.close();
}
await Promise.all(Array.from({ length: PAR }, worker));
await b.close();
const n = results.length, w = results.filter(r => r.win).length;
console.log('SUMMARY', JSON.stringify({ n, wins: w, stuck: results.filter(r => r.stuck).length, timeout: results.filter(r => r.timeout).length, errs: results.filter(r => r.errs.length || r.crash).length }));
