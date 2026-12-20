import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
export async function launch() {
  return puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 0 });
}
export async function phone(b, url = 'http://localhost:8088/', w = 390, h = 844) {
  const pg = await b.newPage();
  await pg.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  pg.errs = [];
  pg.on('pageerror', e => pg.errs.push('PAGE ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  pg.on('console', m => { if (m.type() === 'error') pg.errs.push('CONSOLE ' + m.text()); });
  pg.on('requestfailed', r => pg.errs.push('REQFAIL ' + r.url()));
  await pg.goto(url, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 2000));
  return pg;
}
