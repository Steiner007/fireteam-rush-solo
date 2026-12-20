import { launch, phone } from './lib.mjs';
const b = await launch();
for (const [W, H, T] of [[375, 667, 'se'], [430, 932, 'max']]) {
  const pg = await phone(b, 'http://localhost:8088/', W, H);
  const shot = async n => { await new Promise(r => setTimeout(r, 400)); await pg.screenshot({ path: `/home/user/t/shots/${T}-${n}.png` }); };
  const ev = f => pg.evaluate(f);
  await ev(() => { const b = [...document.querySelectorAll('#ovBox button')].find(x => /Collect/.test(x.textContent)); if (b) b.click(); });
  await shot('menu');
  await ev(() => document.querySelector('#bSolo').click()); await shot('classes');
  await ev(() => document.querySelector('[data-go=menu]').click());
  await ev(() => document.querySelector('#bLock').click()); await new Promise(r => setTimeout(r, 300));
  await ev(() => { const b = [...document.querySelectorAll('#ovBox button')].find(x => /Customize/.test(x.textContent)); if (b) b.click(); }); await shot('cust');
  await ev(() => { const o = document.querySelector('#ov'); const c = [...o.querySelectorAll('button')].find(x => /Done|Close|Back/i.test(x.textContent)); if (c) c.click(); });
  await ev(() => { const o = document.querySelector('#ov'); const c = [...o.querySelectorAll('button')].find(x => /Done|Close|Back/i.test(x.textContent)); if (c) c.click(); });
  await ev(() => { document.querySelector('#bSkills').click(); }); await shot('skills');
  console.log(T, JSON.stringify(pg.errs));
  await pg.close();
}
await b.close();
