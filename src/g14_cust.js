// ===== Build 17: customize each soldier type: skin, face, hair, a helmet decal and a scarf.
// A few pieces unlock as your rank goes up. Squadmates see your choices. =====
const CUST = {
  skin: [['#ffd2a6', 'Light'], ['#f1c08e', 'Fair'], ['#d9a06e', 'Tan'], ['#a8754a', 'Brown'], ['#6e4a30', 'Dark']],
  face: [[null, 'Clean shaven'], ['mustache', 'Mustache'], ['beard', 'Beard'], ['stubble', 'Stubble'], ['glasses', 'Glasses'], ['paint', 'Face paint', 6], ['scar', 'Scar', 12]],
  hair: [['#4a2e1e', 'Brown'], ['#1a1714', 'Black'], ['#a8542a', 'Red'], ['#d8b060', 'Blond']],
  decal: [[null, 'None'], ['card', 'Ace card'], ['stripe', 'White stripe'], ['heart', 'Heart', 4], ['clover', 'Clover', 8], ['star', 'Star', 16], ['net', 'Netting', 20]],
  scarf: [[null, 'Class color'], ['#c83a2a', 'Red'], ['#f2f0e6', 'White'], ['#3d6bd6', 'Blue'], ['#e8c040', 'Gold', 10], ['#1a1a1a', 'Black', 14], ['none', 'No scarf']]
};
const CUST_BITS = [['skin', 0, 7], ['face', 3, 7], ['hair', 6, 3], ['decal', 8, 7], ['scarf', 11, 7]];
function custIdx(n) { const o = {}; for (const [k, sh, m] of CUST_BITS) o[k] = Math.min(CUST[k].length - 1, (n >> sh) & m); return o; }
function custCode(o) { let n = 0; for (const [k, sh] of CUST_BITS) n |= (o[k] | 0) << sh; return n; }
window.custDecode = n => { const o = custIdx(n | 0), r = {}; for (const k in o) r[k] = CUST[k][o[k]][0]; return r; };
const custOpen = (k, i) => !CUST[k][i][2] || (META.lv || 1) >= CUST[k][i][2];
window.myCust = cls => { const n = ((META.cust || {})[cls || UI.cls]) | 0, o = custIdx(n); for (const k in o) if (!custOpen(k, o[k])) o[k] = 0; return custCode(o); };
const CUST_ROWS = [['skin', 'Skin'], ['face', 'Face'], ['hair', 'Hair'], ['decal', 'Helmet decal'], ['scarf', 'Scarf']];
function openCust(cls) {
  cls = cls || UI.cls; META.cust = META.cust || {};
  const cur = custIdx(window.myCust(cls)), code = custCode(cur);
  const prev = window.R3D && window.R3D.portrait && use3D() ? window.R3D.portrait(cls, window.myLook ? window.myLook() : 0, myWeapon(), window.myGear ? window.myGear() : 0, 0, code) : null;
  openOv(`<h2>Customize your ${esc(CLASSES[cls].name)}</h2>
    <div class="custHero">${prev ? `<img src="${prev}" alt="">` : ''}</div>
    ${CUST_ROWS.map(([k, lab]) => `<div class="custRow"><div class="muted">${lab}</div><div class="cchips">${CUST[k].map((o, i) => { const open = custOpen(k, i), sw = k === 'skin' || k === 'hair' || (k === 'scarf' && o[0] && o[0][0] === '#') ? `<i style="background:${o[0]}"></i>` : ''; return `<button class="cc${i === cur[k] ? ' sel' : ''}" data-k="${k}" data-i="${i}" ${open ? '' : 'disabled'}>${sw}${o[1]}${open ? '' : ' · Lv ' + o[2]}</button>`; }).join('')}</div></div>`).join('')}
    <p class="muted" style="font-size:14px">Each soldier type keeps its own look. Your squad sees it too.</p>
    <div class="row"><button class="ghost" id="cuRand">Surprise me</button><button class="main" id="cuOk">Done</button></div>`);
  const set = o => { META.cust[cls] = custCode(o); saveMeta(); openCust(cls); };
  document.querySelectorAll('.cc').forEach(b => b.onclick = () => { const o = custIdx(window.myCust(cls)); o[b.dataset.k] = +b.dataset.i; sfx('pick'); set(o); });
  $('#cuRand').onclick = () => { const o = {}; for (const [k] of CUST_ROWS) { const ok = CUST[k].map((_, i) => i).filter(i => custOpen(k, i)); o[k] = ok[Math.floor(Math.random() * ok.length)]; } set(o); };
  $('#cuOk').onclick = () => { closeOv(); refreshMenu(); };
}
