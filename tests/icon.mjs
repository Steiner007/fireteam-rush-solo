import { launch, phone } from './lib.mjs';
import fs from 'fs';
const b = await launch(); const pg = await phone(b);
const out = await pg.evaluate(async () => {
  const gk = 1 | 2 << 2 | 2 << 4 | 1 << 6 | 4 << 8;
  const art = R3D.iconArt('rifle', 'thompson', 1024, gk);
  const im = new Image(); im.src = art; await im.decode();
  const make = (S, pad) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const bg = g.createRadialGradient(S * .5, S * .42, S * .05, S * .5, S * .5, S * .75);
    bg.addColorStop(0, '#ffb347'); bg.addColorStop(.45, '#e0731c'); bg.addColorStop(1, '#3a2a12');
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    // sun rays
    g.save(); g.translate(S * .5, S * .44); g.globalAlpha = .16; g.fillStyle = '#fff1c2';
    for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(S, -S * .09); g.lineTo(S, S * .09); g.fill(); }
    g.restore();
    // ground
    g.fillStyle = '#3c4a1f'; g.beginPath(); g.ellipse(S * .5, S * 1.02, S * .8, S * .26, 0, 0, Math.PI * 2); g.fill();
    const k = 1 - pad * 2; g.drawImage(im, S * pad, S * (pad + .02), S * k, S * k);
    return c.toDataURL('image/png');
  };
  return { full: make(1024, -0.04), mask: make(1024, .08) };
});
const save = (name, url) => fs.writeFileSync(name, Buffer.from(url.split(',')[1], 'base64'));
save('/home/user/t/icon-1024.png', out.full); save('/home/user/t/icon-mask-1024.png', out.mask);
console.log(pg.errs.join('\n')); await b.close();
