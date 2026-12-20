import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'fs';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 0 });
const OUT = '/home/user/frs/store/screenshots/'; fs.mkdirSync(OUT, { recursive: true });
const errs = [];
async function page() {
  const pg = await b.newPage();
  await pg.setViewport({ width: 440, height: 956, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8088/', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));
  // a mid-game profile: rank 18, good gear, skills learned
  await pg.evaluate(() => {
    const F = window.__FR, M = F.freshMeta(), g = 6;
    M.lv = 18; M.coins = 12450; M.seen = { b8: 1 }; M.pts3 = 1; M.pts = 2; M.xp = 600; M.ult = 'barrage';
    let u = 1; const it = (t, r, lv) => { const o = { u: u++, t, r, lv }; M.inv.push(o); return o.u; };
    M.inv = []; M.eq = { weapon: it('thompson', 3, 14), helmet: it('m1helm', 3, 12), vest: it('flak', 2, 11), boots: it('combat', 2, 10), pack: it('ammo', 3, 12), charm: it('star', 4, 9), charm2: it('rabbit', 2, 8) };
    for (const [t, r] of [['garand', 1], ['bar', 2], ['bazooka', 3], ['springfield', 2], ['knife', 0], ['trench', 1], ['parahelm', 2], ['jacket', 1], ['jump', 2], ['medbag', 1], ['lucky', 3], ['compass', 4]]) it(t, r, 3 + r * 2);
    M.nid = u;
    M.sk = {}; let pts = 54; for (let i = 0; i < 15 && pts > 0; i++) for (const br of ['fire', 'def', 'sq']) { if (pts <= 0) break; M.sk[br + i] = 3; pts -= 3; }
    M.camp = { arm: 4, med: 3, motor: 2 };
    F.META = M; F.metaChanged();
    localStorage.setItem('fr_prog', JSON.stringify({ unl: 4, best: 40 }));
    localStorage.setItem('fr_daily', JSON.stringify({ last: new Date().toDateString(), day: 1 }));
  });
  await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 2000));
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#ovBox button')].find(x => /Collect/.test(x.textContent)); if (b) b.click(); });
  return pg;
}
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
const wait = ms => new Promise(r => setTimeout(r, ms));
// 1 menu
let pg = await page(); if (!process.env.ONLYB) { await wait(800); await shot(pg, '01-menu');
// 2 armory
await pg.evaluate(() => document.querySelector('#bArmory').click()); await wait(1200); await shot(pg, '04-armory');
await pg.evaluate(() => document.querySelector('[data-go=menu]').click());
// 3 skills
await pg.evaluate(() => document.querySelector('#bSkills').click()); await wait(1200); await shot(pg, '05-skills');
await pg.evaluate(() => document.querySelector('[data-go=menu]').click());
// 4 war map
await pg.evaluate(() => document.querySelector('#bWar').click()); await wait(1200); await shot(pg, '06-war-map');
} else { await pg.evaluate(() => document.querySelector('#bArmory').click()); await wait(1200); await shot(pg, '04-armory'); }
await pg.close();
// battles: real-time with the bot driving
async function battle(name, o, waitFor) {
  const pg = await page();
  await pg.evaluate((o) => {
    const F = window.__FR, S = F.S; S.bot = true;
    const save = o.room ? { cls: o.cls, chap: o.chap, stage: o.stage, room: o.room, seed: o.seed, picks: o.picks, hp: 9999, kills: 0, coins: 0, xp: 0, loot: 0 } : null;
    F.startRun({ cls: o.cls, chap: o.chap, stage: o.stage, seed: o.seed, short: true, save });
  }, o);
  await wait(900); await pg.evaluate(() => { const b = document.querySelector('#bBrief'); if (b) b.click(); });
  if (o.brief) { await wait(200); }
  let best = 0;
  for (let i = 0; i < 60; i++) {
    await wait(1200);
    await pg.evaluate(() => { const b = document.querySelector('.pk'); if (b) b.click(); });
    const st = await pg.evaluate(() => { const S = window.__FR.S; return { en: S.en.filter(e => !e.spawnT).length, ph: S.phase, ov: !!document.querySelector('#ov.on'), boss: S.en.some(e => window.__FR.EN[e.t].boss), toast: !!document.querySelector('#toast.on') }; });
    if (st.ph === 'fight' && !st.ov && !st.toast && st.en >= waitFor && (!o.boss || st.boss)) { await wait(700); await shot(pg, name); best = 1; break; }
  }
  if (!best) { await shot(pg, name); console.log('fallback shot', name); }
  await pg.close();
}
await battle('02-battle', { cls: 'rifle', chap: 3, stage: 2, room: 2, seed: 4242, picks: ['dmg', 'rate', 'pierce'] }, 9);
await battle('03-boss', { cls: 'rocket', chap: 4, stage: 5, room: 10, seed: 777, picks: ['dmg', 'rate', 'hp', 'boom'] , boss: 1}, 1);
await battle('07-invasion', { cls: 'guard', chap: 1, stage: 1, room: 7, seed: 91, picks: ['dmg', 'hp'] }, 5);
console.log('errs', JSON.stringify(errs));
await b.close();
