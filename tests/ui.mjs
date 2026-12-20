import { launch, phone } from './lib.mjs';
const W = +(process.env.W || 390), H = +(process.env.H || 844), TAG = process.env.TAG || 'p';
const b = await launch(); const pg = await phone(b, 'http://localhost:8088/', W, H);
const shot = async n => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: `/home/user/t/shots/${TAG}-${n}.png` }); };
const click = async sel => { const ok = await pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); if (!ok) console.log('MISSING', sel); await new Promise(r => setTimeout(r, 400)); return ok; };
const back = async () => { await pg.evaluate(() => { const b = [...document.querySelectorAll('.scr.on .iconbtn')][0]; if (b) b.click(); }); await new Promise(r => setTimeout(r, 300)); };
await shot('00-first');
// collect the daily drop if shown
await pg.evaluate(() => { const b = [...document.querySelectorAll('#ovBox button')].find(x => /Collect/.test(x.textContent)); if (b) b.click(); });
await shot('01-menu');
for (const [id, n] of [['#bArmory', 'armory'], ['#bSkills', 'skills'], ['#bStats', 'stats'], ['#bCamp', 'camp'], ['#bMis', 'missions'], ['#bLock', 'locker'], ['#bWar', 'war'], ['#bHold', 'hold']]) {
  await click(id); await shot('10-' + n);
  await pg.evaluate(() => { const o = document.querySelector('#ov.on'); if (o) { const c = [...o.querySelectorAll('button')].find(x => /Close|Back|Done|OK/i.test(x.textContent)); if (c) c.click(); } });
  await back();
}
// armory: open first item sheet
await click('#bArmory'); await pg.evaluate(() => { const c = document.querySelector('#arInv > *'); if (c) c.click(); }); await shot('11-armory-sheet');
await pg.evaluate(() => { const s = document.querySelector('#arSheet'); if (s) s.click(); }); await back();
// play: pick soldier + deploy, then play a little by bot, then pause
await click('#bSolo'); await shot('20-classes');
await click('#bDeploy'); await new Promise(r => setTimeout(r, 800)); await shot('21-brief');
await pg.evaluate(() => { const b = document.querySelector('#bBrief'); if (b) b.click(); window.__FR.S.bot = true; });
await new Promise(r => setTimeout(r, 1200));
await pg.evaluate(() => { const b = document.querySelector('.pk'); if (b) b.click(); });
await new Promise(r => setTimeout(r, 6000)); await shot('22-fight');
await new Promise(r => setTimeout(r, 6000)); await shot('23-fight2');
const st = await pg.evaluate(() => { const S = window.__FR.S; return { room: S.run.room, stage: S.run.stage, ph: S.phase }; });
console.log('state', JSON.stringify(st));
await click('#pauseB'); await shot('24-pause');
// "crash": reload the page mid-run, the menu should offer Continue
await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 2500));
const cont = await pg.evaluate(() => { const b = document.querySelector('#bCont'); return b && b.style.display !== 'none' ? b.textContent : null; });
console.log('continue button:', cont); await shot('30-after-reload');
await click('#bCont'); await new Promise(r => setTimeout(r, 1500));
const st2 = await pg.evaluate(() => { const S = window.__FR.S; return S.run ? { room: S.run.room, stage: S.run.stage, ph: S.phase, picks: S.me.picks.length } : null; });
console.log('resumed', JSON.stringify(st2)); await shot('31-resumed');
// offline: service worker should now control the page; go offline and reload
const ctl = await pg.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
console.log('sw controls page:', ctl);
await pg.setOfflineMode(true);
await pg.reload({ waitUntil: 'load' }).catch(e => console.log('offline reload err', e.message));
await new Promise(r => setTimeout(r, 2500));
console.log('offline ok:', await pg.evaluate(() => !!window.__FR && !!window.R3D && document.fonts.check("20px 'Saira Stencil One'")));
await shot('40-offline');
console.log('ERRS', JSON.stringify(pg.errs.filter(e => !/REQFAIL/.test(e) || !st2)));
await b.close();
