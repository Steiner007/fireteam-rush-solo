// ===== Fireteam Rush 3D view (three.js). Gameplay stays in game.js; this only draws. =====
import * as THREE from './three.module.min.js';

const U = 0.1;                                  // 1 world pixel = 0.1 units
const AR = () => window.ARENA || { W: 360, H: 620 };
const wx = x => (x - AR().W / 2) * U, wz = y => (y - AR().H / 2) * U;
const TAU = Math.PI * 2;
const yawOf = a => Math.PI / 2 - a;             // 2D angle -> rotation.y for models facing +Z

// ---------- renderer ----------
const glc = document.createElement('canvas');
glc.id = 'gl';
glc.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
const app = document.getElementById('app');
app.insertBefore(glc, app.firstChild);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, alpha: false, powerPreference: 'high-performance' });
} catch (e) { renderer = null; }
const R3D = window.R3D = { ok: !!renderer };
if (!renderer) { glc.remove(); throw new Error('no webgl'); }
// Build 30: if the phone drops the 3D view (it can when memory runs low), draw the flat 2D view until 3D comes back instead of a blank white screen
glc.addEventListener('webglcontextlost', e => { e.preventDefault(); R3D.lost = true; R3D.lostN = (R3D.lostN || 0) + 1; }, false);
glc.addEventListener('webglcontextrestored', () => { R3D.lost = false; }, false);
R3D.keys = () => [...actors.keys()];
R3D.info = () => { const i = renderer.info; return { geo: i.memory.geometries, tex: i.memory.textures, prog: (i.programs || []).length, calls: i.render.calls, tris: i.render.triangles }; };
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
const hemi = new THREE.HemisphereLight(0xffffff, 0xb8a888, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6e8, 1.75);
sun.position.set(-14, 40, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -24; sun.shadow.camera.right = 24; sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(sun); scene.add(sun.target);
const rim = new THREE.DirectionalLight(0xbfe0ff, .7); rim.position.set(10, 12, -30); scene.add(rim);

// ---------- materials ----------
const matCache = new Map();
function M(color, o) {
  const key = color + JSON.stringify(o || {});
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: .72, metalness: .05 }, o || {}));
  matCache.set(key, m); return m;
}
const glow = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: op != null, opacity: op == null ? 1 : op, depthWrite: op == null, toneMapped: false });
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 16, 10), hemi: new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16), cone: new THREE.ConeGeometry(1, 1, 16), cap: new THREE.CapsuleGeometry(1, 1, 6, 12),
  rbox: roundedBox(1, 1, 1, .18), torus: new THREE.TorusGeometry(1, .25, 8, 20), disc: new THREE.CircleGeometry(1, 32), ring: new THREE.RingGeometry(.86, 1, 40), plane: new THREE.PlaneGeometry(1, 1)
};
G.cyl.rotateX(Math.PI / 2); // cylinders along +Z by default (barrels)
G.cone.rotateX(Math.PI / 2);
G.disc.rotateX(-Math.PI / 2); G.ring.rotateX(-Math.PI / 2); G.plane.rotateX(-Math.PI / 2);
function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    const c = new THREE.Vector3(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const n = v.clone().sub(c); if (n.lengthSq() > 0) n.normalize().multiplyScalar(r);
    p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z);
  }
  g.computeVertexNormals(); return g;
}
function mesh(geo, mat, sx, sy, sz, px, py, pz, parent, shadow) {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(px || 0, py || 0, pz || 0);
  m.castShadow = shadow !== false; m.receiveShadow = false;
  if (parent) parent.add(m); return m;
}
const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };

// soft round "contact shadow" under everyone
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
function blob(parent, r) { const m = new THREE.Mesh(G.plane, blobMat); m.scale.set(r * 2, 1, r * 2); m.position.y = .03; m.renderOrder = 1; parent.add(m); return m; }

// ---------- hit flash: every part has its own material copy so it can flash white ----------
function flashable(root) {
  const list = [];
  root.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) { o.material = o.material.clone(); o.userData.base = o.material.emissive.clone(); list.push(o.material); } });
  return list;
}
function setFlash(list, k, color) { for (const m of list) { m.emissive.setRGB(color[0] * k, color[1] * k, color[2] * k); } }

// =====================================================================
// PEOPLE: American GIs and cartoon German troops share one chibi rig.
// Arms reach to grip points on the gun every frame, so both hands stay on it.
// =====================================================================
const CLS = window.CLASSES;
const FROWN = new THREE.TorusGeometry(1, .3, 6, 12, Math.PI);
const ARM_L0 = 1.0;
const capArm = new THREE.CapsuleGeometry(.1, .8, 4, 8).translate(0, -.5, 0); // shoulder at y=0, hand end near y=-1
const DOWN = new THREE.Vector3(0, -1, 0), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
const RELOAD = { rifle: 8, carbine: 15, smg: 30, bar: 20, shotgun: 5, bazooka: 1, flamer: 40, sniper: 5, pistol: 8, mg: 60, stick: 1, kar: 5 };
function makeGun(model, parent, opt) {
  opt = opt || {};
  const dark = M(opt.metal || '#3a3f45', { roughness: .4, metalness: .35 }), wood = M(opt.wood || '#a8642e', { roughness: .5 }), olive = M('#6f8a3a', { roughness: .5 });
  const g = new THREE.Group(); parent.add(g);
  const pt = (x, y, z) => { const p = new THREE.Object3D(); p.position.set(x, y, z); g.add(p); return p; };
  let tip = 1, grip = [0, -.12, 0], fore = [0, -.08, .42], mag = [0, -.2, .12], fl = 0xfff0a0;
  if (model === 'rifle' || model === 'kar' || model === 'sniper' || model === 'carbine') {
    const L = model === 'carbine' ? .78 : 1;
    mesh(G.rbox, wood, .13, .2, .42, 0, -.06, -.22, g);                 // stock
    mesh(G.rbox, wood, .12, .13, .6 * L, 0, -.02, .25 * L, g);            // forend
    mesh(G.rbox, dark, .11, .12, .32, 0, .05, .02, g);                    // receiver
    mesh(G.cyl, dark, .035, .035, .5 * L, 0, .05, .7 * L, g);             // barrel
    if (model === 'kar') mesh(G.sph, dark, .05, .05, .05, .09, .08, -.02, g);
    if (model === 'sniper') { mesh(G.cyl, M('#1d2024', { metalness: .6, roughness: .3 }), .065, .065, .5, 0, .2, .08, g); mesh(G.cyl, M('#9fd8ff', { roughness: .1 }), .055, .055, .01, 0, .2, .34, g); }
    if (model === 'carbine') mesh(G.rbox, dark, .07, .16, .08, 0, -.14, .06, g);
    tip = .98 * L; fore = [0, -.07, .38 * L];
  } else if (model === 'smg') { // Thompson with drum
    mesh(G.rbox, wood, .12, .18, .3, 0, -.04, -.26, g);
    mesh(G.rbox, dark, .13, .14, .42, 0, .03, .08, g);
    const drum = mesh(new THREE.CylinderGeometry(1, 1, 1, 16), dark, .16, .07, .16, 0, -.15, .12, g); drum.rotation.z = Math.PI / 2;
    mesh(G.rbox, wood, .07, .16, .07, 0, -.12, .38, g);
    for (let i = 0; i < 4; i++) mesh(G.cyl, dark, .05, .05, .03, 0, .04, .34 + i * .05, g);
    mesh(G.cyl, dark, .03, .03, .3, 0, .04, .5, g);
    grip = [0, -.14, -.04]; fore = [0, -.2, .38]; mag = [0, -.2, .12]; tip = .68;
  } else if (model === 'bar') {
    mesh(G.rbox, wood, .13, .2, .4, 0, -.05, -.26, g); mesh(G.rbox, dark, .13, .15, .55, 0, .03, .15, g);
    mesh(G.rbox, dark, .08, .2, .14, 0, -.13, .12, g); mesh(G.cyl, dark, .045, .045, .55, 0, .05, .7, g);
    for (const s of [-1, 1]) { const l = mesh(G.box, dark, .025, .3, .025, s * .06, -.1, .85, g); l.rotation.z = s * .3; }
    fore = [0, -.06, .48]; tip = 1.0;
  } else if (model === 'shotgun') {
    mesh(G.rbox, wood, .13, .2, .4, 0, -.06, -.24, g); mesh(G.rbox, dark, .12, .14, .3, 0, .03, .07, g);
    mesh(G.cyl, dark, .05, .05, .7, 0, .06, .5, g); mesh(G.cyl, dark, .04, .04, .6, 0, -.04, .45, g);
    mesh(G.box, M('#2a2e32'), .12, .1, .45, 0, .1, .5, g);                // heat shield
    const pump = mesh(G.rbox, wood, .11, .11, .22, 0, -.04, .5, g); g.userData.pump = pump;
    fore = [0, -.1, .5]; tip = .9;
  } else if (model === 'bazooka') {
    mesh(G.cyl, olive, .12, .12, 1.55, 0, .12, .1, g);
    mesh(G.cyl, M('#4a5a2a'), .16, .16, .2, 0, .12, .86, g); mesh(G.cyl, dark, .15, .15, .12, 0, .12, -.66, g);
    mesh(G.rbox, wood, .07, .2, .08, 0, -.04, .05, g); mesh(G.rbox, wood, .07, .18, .08, 0, -.03, .38, g);
    mesh(G.box, dark, .02, .1, .02, .1, .26, .3, g);
    grip = [0, -.12, .05]; fore = [0, -.11, .38]; mag = [0, .12, -.75]; tip = .98; fl = 0xffa040;
  } else if (model === 'flamer') {
    mesh(G.cyl, dark, .05, .05, .8, 0, .04, .3, g); mesh(G.rbox, M('#3d4044'), .1, .2, .1, 0, -.06, 0, g);
    mesh(G.rbox, M('#3d4044'), .1, .18, .1, 0, -.04, .4, g); mesh(G.cyl, M('#e0a12a'), .07, .07, .08, 0, .04, .72, g);
    mesh(G.cyl, M('#2a2a2a'), .025, .025, .4, 0, -.15, -.1, g);
    grip = [0, -.14, 0]; fore = [0, -.12, .4]; tip = .8; fl = 0xff9a2a;
  } else if (model === 'mg') { // German machine gun: long perforated barrel jacket
    const gm = M('#2b2f33', { roughness: .45, metalness: .4 });
    mesh(G.rbox, gm, .12, .17, .4, 0, -.03, -.24, g); mesh(G.rbox, gm, .13, .15, .4, 0, .04, .1, g);
    mesh(G.cyl, gm, .06, .06, .6, 0, .05, .55, g); for (let i = 0; i < 4; i++) mesh(G.cyl, M('#15181a'), .065, .065, .03, 0, .05, .32 + i * .13, g);
    mesh(G.cyl, gm, .03, .03, .2, 0, .05, .92, g);
    const drum = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), gm, .1, .07, .1, .1, -.02, .1, g); drum.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { const l = mesh(G.box, gm, .025, .28, .025, s * .06, -.08, .75, g); l.rotation.z = s * .35; }
    fore = [0, .1, -.02]; grip = [0, -.12, -.06]; tip = 1.04;
  } else if (model === 'pistol') {
    mesh(G.rbox, dark, .07, .09, .24, 0, .04, .08, g); mesh(G.rbox, M('#4a3a2e'), .06, .16, .08, 0, -.07, -.01, g);
    grip = [0, -.08, 0]; fore = null; tip = .24;
  } else if (model === 'knife') { // trench knife: knuckle grip and a short blade
    mesh(G.rbox, M('#3b2a1a'), .07, .1, .2, 0, 0, 0, g); mesh(G.box, M('#9aa3ab', { metalness: .7, roughness: .3 }), .12, .12, .03, 0, 0, .11, g);
    mesh(G.box, M('#dfe4e8', { metalness: .8, roughness: .2 }), .03, .07, .42, 0, .01, .33, g);
    grip = [0, 0, -.02]; fore = null; tip = .5; fl = 0xffffff;
  } else if (model === 'shovel') { // folding entrenching tool
    mesh(G.cyl, wood, .045, .045, .8, 0, 0, .3, g);
    const sp = mesh(G.rbox, M('#5d6a3a', { metalness: .3 }), .26, .05, .32, 0, 0, .82, g); sp.rotation.x = .15;
    mesh(G.box, dark, .1, .1, .1, 0, 0, .7, g);
    grip = [0, 0, -.08]; fore = [0, 0, .3]; tip = 1; fl = 0xffffff;
  } else if (model === 'nade') { // pineapple grenade in hand
    mesh(G.sph, M('#4e5a2e', { roughness: .6 }), .13, .16, .13, 0, .02, .08, g); mesh(G.box, M('#9aa3ab', { metalness: .6 }), .04, .1, .04, 0, .18, .08, g);
    grip = [0, 0, -.02]; fore = null; tip = .2;
  } else if (model === 'stick') { // stick grenade
    mesh(G.cyl, M('#b08050'), .035, .035, .34, 0, 0, .1, g); mesh(new THREE.CylinderGeometry(1, 1, 1, 12), M('#556055', { metalness: .3 }), .08, .14, .08, 0, 0, .32, g).rotation.x = Math.PI / 2;
    grip = [0, 0, -.02]; fore = null; tip = .4;
  }
  const flash = new THREE.Mesh(G.sph, glow(fl, .95)); flash.scale.set(.16, .16, .34); flash.position.z = tip + .18; flash.visible = false; flash.castShadow = false; g.add(flash);
  // no real light here: adding or removing lights makes every shader rebuild, which caused stutters
  const light = { intensity: 0 };
  return { g, flash, light, tip, model, grip: pt(...grip), fore: fore ? pt(...fore) : null, mag: pt(...mag) };
}
// look: { uni, dk, acc, helm, face, gun, pack, boots, coat, belt, kind }
function makePerson(look) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const uni = M(look.uni, { roughness: .6 }), dk = M(look.dk, { roughness: .65 }), skin = M(look.skin || '#ffd2a6', { roughness: .6 }), boot = M(look.boots || '#3a3028', { roughness: .6 });
  blob(root, .95);
  const hips = pivot(body, 0, .5, 0);
  const legL = pivot(hips, -.2, 0, 0), legR = pivot(hips, .2, 0, 0);
  for (const L of [legL, legR]) { mesh(G.cap, dk, .14, .1, .14, 0, -.2, 0, L); mesh(G.sph, boot, .19, .14, .26, 0, -.38, .05, L); if (look.tallBoots) mesh(G.cyl, boot, .15, .15, look.jump ? .28 : .2, 0, look.jump ? -.22 : -.26, 0, L).rotation.x = Math.PI / 2; if (look.jump) for (const y of [-.3, -.22, -.14]) mesh(G.box, M('#d8c8a0'), .02, .015, .03, 0, y, .155, L, false); if (look.gaiters) mesh(G.cyl, M('#b8a878', { roughness: .9 }), .16, .16, .16, 0, -.27, 0, L).rotation.x = Math.PI / 2; }
  const torso = pivot(hips, 0, .05, 0);
  mesh(roundedBox(1, 1, 1, .4), uni, look.belly ? 1.0 : .78, look.belly ? .7 : .62, look.belly ? .8 : .58, 0, .3, look.belly ? .06 : 0, torso);
  if (look.coat) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.36, .46, .42, 16), uni); c.position.set(0, -.08, 0); c.castShadow = true; torso.add(c); }
  mesh(G.cap, M(look.belt || '#4a3a2a', { roughness: .7 }), .4, .03, .3, 0, .05, 0, torso).rotation.z = Math.PI / 2;
  if (look.vest) mesh(roundedBox(1, 1, 1, .3), dk, .56, .34, .12, 0, .32, .26, torso);
  if (look.pouches) for (const sx of [-1, 1]) mesh(G.rbox, M('#3a3530'), .14, .14, .08, sx * .18, .08, .3, torso);
  if (look.vest) { mesh(G.cap, M('#4f5a33', { roughness: .7 }), .12, .16, .12, -.32, -.02, -.18, torso); mesh(G.cyl, M('#2a2a26'), .07, .07, .03, -.32, .14, -.18, torso); mesh(G.rbox, M(look.dk), .14, .12, .08, .3, .0, -.16, torso); }
  if (look.plates) { const pm = M(look.plates === true ? '#5a6048' : look.plates, { roughness: .55, metalness: .15 }); mesh(roundedBox(1, 1, 1, .25), pm, .7, .44, .16, 0, .34, .27, torso); mesh(roundedBox(1, 1, 1, .25), pm, .66, .4, .14, 0, .34, -.26, torso); mesh(G.cyl, pm, .34, .34, .12, 0, .6, 0, torso).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) mesh(G.rbox, M('#2a2d26'), .06, .3, .04, sx * .22, .34, .36, torso, false); }
  if (look.pads) for (const sx of [-1, 1]) { const pd = mesh(G.sph, M(look.pads === true ? '#4a5038' : look.pads, { roughness: .6 }), .24, .14, .24, sx * .42, .62, 0, torso); pd.rotation.z = sx * -.35; }
  if (look.bandolier) { const b = pivot(torso, 0, .34, .31); b.rotation.z = -.75; mesh(G.box, M('#6b5a3a'), .09, .82, .04, 0, 0, 0, b); for (let i = -3; i <= 3; i++) mesh(G.box, M('#8a7a4a'), .11, .06, .06, 0, i * .1, .02, b, false); }
  if (look.ghillie) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, st = mesh(G.box, M(i % 2 ? '#4e6a2a' : '#6b7a3a', { roughness: 1 }), .06, .34, .03, Math.cos(a) * .38, .5, Math.sin(a) * .3, torso, false); st.rotation.z = Math.cos(a) * .3; st.rotation.x = Math.sin(a) * .3; }
  if (look.armband) { const ab = mesh(G.cyl, M(look.armband), .15, .15, .1, -.46, .44, .02, torso, false); ab.rotation.z = Math.PI / 2 - .3; if (look.armband === '#f4f4f0') { mesh(G.box, M('#e23b3b'), .02, .07, .03, -.54, .45, .02, torso, false); mesh(G.box, M('#e23b3b'), .02, .03, .07, -.54, .45, .02, torso, false); } }
  if (look.leash) { const lc = mesh(G.torus, M('#3d7bd6', { roughness: .6 }), .13, .13, .25, .32, .08, .2, torso, false); lc.rotation.y = 1.2; }
  if (look.sheath) { const sh = mesh(G.rbox, M('#3a2a1a'), .07, .3, .05, -.16, .42, .34, torso, false); sh.rotation.z = .35; }
  if (look.hipPack) { const hp = look.hipPack; mesh(G.rbox, M(hp === 'tnt' ? '#b8402a' : hp === 'medbag' ? '#e8e4d6' : '#4f5a33'), .2, .22, .16, .4, .02, -.08, torso); if (hp === 'medbag') mesh(G.box, M('#e23b3b'), .05, .1, .02, .51, .03, -.08, torso, false); }
  if (look.strap) { const s = mesh(G.box, M('#3a3028'), .08, .75, .04, 0, .32, .3, torso); s.rotation.z = .7; }
  if (look.apron) { mesh(G.box, M('#f4f4ee', { roughness: .9 }), .62, .7, .04, 0, .12, look.belly ? .45 : .31, torso); mesh(G.box, M('#f4f4ee'), .5, .03, .03, 0, .5, .3, torso, false); }
  if (look.radio) { mesh(roundedBox(1, 1, 1, .2), M('#4a5038'), .46, .5, .26, 0, .32, -.38, torso); const ant = mesh(G.cyl, M('#2a2a2a', { metalness: .4 }), .02, .02, 1.3, .14, 1.0, -.42, torso, false); ant.rotation.z = -.1; }
  if (look.bugle) { const bg = pivot(torso, .36, .05, .22); bg.rotation.z = .3; const brass = M('#d8b040', { metalness: .8, roughness: .25 }); mesh(G.cyl, brass, .04, .04, .5, 0, 0, 0, bg); mesh(G.cone, brass, .14, .14, .2, 0, -.32, 0, bg).rotation.x = Math.PI; }
  if (look.clover) for (const [x, y] of [[0, .05], [-.05, -.02], [.05, -.02]]) mesh(G.sph, M('#3fae4a'), .06, .06, .02, -.22 + x, .52 + y, .3, torso, false);
  // packs on the back
  const P = look.pack;
  if (P === 'flamer') for (const sx of [-1, 1]) mesh(G.cap, M('#ffb52a', { metalness: .2, roughness: .35 }), .14, .2, .14, sx * .15, .35, -.36, torso);
  else if (P === 'rockets') { mesh(roundedBox(1, 1, 1, .3), M('#6f8a3a'), .5, .5, .26, 0, .34, -.36, torso); for (const sx of [-1, 1]) mesh(G.cone, M('#ff5a3a'), .08, .08, .18, sx * .13, .72, -.36, torso).rotation.x = -Math.PI / 2; }
  else if (P === 'medic') { mesh(roundedBox(1, 1, 1, .3), M('#ffffff'), .5, .48, .26, 0, .32, -.36, torso); mesh(G.box, M('#e23b3b'), .08, .28, .02, 0, .34, -.5, torso); mesh(G.box, M('#e23b3b'), .28, .08, .02, 0, .34, -.5, torso); }
  else if (P === 'gi') { mesh(roundedBox(1, 1, 1, .3), dk, .5, .48, .26, 0, .32, -.36, torso); mesh(G.cyl, M('#5a4a30'), .1, .1, .5, 0, .62, -.36, torso).rotation.y = Math.PI / 2; }
  else if (P === 'german') { mesh(G.cap, M('#5a4a36', { roughness: .7 }), .11, .15, .11, .34, .0, -.02, torso); mesh(G.rbox, M('#4a4a46', { metalness: .3 }), .2, .14, .08, 0, .6, -.48, torso);
   mesh(G.rbox, M('#6a6050'), .24, .2, .1, -.28, .02, -.2, torso); mesh(G.cyl, M('#4a5040', { metalness: .3 }), .09, .09, .12, .3, .0, -.18, torso).rotation.x = Math.PI / 2; mesh(roundedBox(1, 1, 1, .3), M('#5a5448'), .42, .4, .2, 0, .36, -.36, torso); }
  else if (P === 'tnt') { for (let i = 0; i < 5; i++) mesh(G.cyl, M('#c8402a', { roughness: .6 }), .08, .08, .44, -.2 + i * .1, .36, -.36, torso); mesh(G.box, M('#3a3028'), .56, .06, .2, 0, .44, -.36, torso, false); mesh(G.box, M('#3a3028'), .56, .06, .2, 0, .24, -.36, torso, false); mesh(G.cyl, M('#2a2a2a'), .015, .015, .2, .1, .66, -.38, torso, false); }
  else if (P === 'ammo') { mesh(roundedBox(1, 1, 1, .3), M('#4a4f48'), .55, .52, .28, 0, .34, -.38, torso); }
  // big head
  const head = pivot(torso, 0, .95, .03);
  mesh(G.sph, skin, .46, .44, .44, 0, 0, 0, head);
  const H = look.helm, hc = look.helmCol || look.dk;
  if (H === 'm1' || H === 'medic' || H === 'para') {
    const hm = M(H === 'medic' ? '#f2f2ec' : hc, look.gold ? { metalness: .85, roughness: .25 } : { roughness: .45 });
    mesh(G.hemi, hm, .54, .44, .54, 0, .08, -.02, head);
    mesh(G.cyl, hm, .58, .58, .06, 0, .08, -.02, head).rotation.x = Math.PI / 2;
    if (H === 'medic') for (const [x, z, ry] of [[0, .4, 0], [0, -.44, Math.PI], [.42, 0, Math.PI / 2], [-.42, 0, -Math.PI / 2]]) { const c = pivot(head, x, .34, z); c.rotation.y = ry; c.rotation.x = -.55; mesh(G.box, M('#e23b3b'), .09, .24, .03, 0, 0, 0, c, false); mesh(G.box, M('#e23b3b'), .24, .09, .03, 0, 0, 0, c, false); }
    else mesh(G.torus, M('#2f3a22', { roughness: .8 }), .5, .5, .3, 0, .14, -.02, head).rotation.x = Math.PI / 2;
    if (look.band) mesh(G.torus, M(look.band, { metalness: .5, roughness: .3, emissive: new THREE.Color(look.band).multiplyScalar(.25) }), .55, .55, .1, 0, .12, -.02, head, false).rotation.x = Math.PI / 2;
    if (H === 'para') for (const sx of [-1, 1]) { const a = mesh(G.box, M('#3a3226'), .04, .36, .04, sx * .3, -.08, .14, head, false); a.rotation.z = sx * .45; mesh(G.sph, M('#3a3226'), .1, .06, .08, 0, -.3, .3, head, false); }
    for (const sx of [-1, 1]) { const st = mesh(G.box, M('#3a3226', { roughness: .8 }), .03, .3, .03, sx * .4, -.12, .06, head, false); st.rotation.z = sx * .25; }
  } else if (H === 'chef') { // tall white cook's hat
    const cm = M('#f6f6f2', { roughness: .9 });
    mesh(G.cyl, cm, .46, .46, .14, 0, .3, -.02, head); const top = mesh(G.sph, cm, .56, .5, .56, 0, .62, -.02, head); top.scale.set(.56, .44, .56);
  } else if (H === 'fieldcap') { // soft cotton field cap with a short bill
    const cm = M(hc, { roughness: .85 });
    mesh(G.hemi, cm, .5, .36, .5, 0, .16, -.02, head);
    const bill = mesh(G.cyl, cm, .26, .26, .04, 0, .2, .38, head); bill.rotation.x = Math.PI / 2 - .2; bill.scale.set(.3, .2, .04);
  } else if (H === 'watch') { // knit watch cap
    const km = M(hc, { roughness: .95 });
    mesh(G.hemi, km, .5, .5, .5, 0, .1, -.02, head);
    mesh(G.cyl, km, .53, .53, .14, 0, .12, -.02, head).rotation.x = Math.PI / 2;
  } else if (H === 'boonie') {
    mesh(G.hemi, M(hc), .5, .36, .5, 0, .1, -.02, head);
    mesh(G.cyl, M('#3d5a2a'), .7, .7, .04, 0, .1, -.02, head).rotation.x = Math.PI / 2;
  } else if (H === 'stahl') { // German helmet shape, plain, no markings
    const hm = M(hc, { roughness: .5, metalness: .15 });
    mesh(G.hemi, hm, .54, .5, .55, 0, .16, -.03, head);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(.55, .64, .2, 20, 1, true), hm); skirt.material.side = THREE.DoubleSide; skirt.position.set(0, .1, -.07); skirt.rotation.x = -.28; skirt.castShadow = true; head.add(skirt);
  } else if (H === 'cap' || H === 'leader') { // peaked cap, plain band
    const cm = M(hc, { roughness: .6 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.52, .42, .26, 20), cm); crown.position.set(0, .4, -.02); crown.rotation.x = -.12; crown.castShadow = true; head.add(crown);
    mesh(G.cyl, M('#2a2a28'), .44, .44, .1, 0, .3, -.01, head).rotation.x = Math.PI / 2;
    const visor = mesh(G.cyl, M('#151515', { roughness: .3 }), .3, .3, .03, 0, .27, .32, head); visor.rotation.x = Math.PI / 2 - .25; visor.scale.set(.32, .2, .03);
    if (H === 'leader') { mesh(G.sph, M('#1a1714'), .34, .16, .3, -.16, .18, .22, head, false).rotation.z = .5; }
  } else if (H === 'tanker') { // padded leather tanker helmet with goggles on the brow
    const lm = M(hc, { roughness: .8 });
    mesh(G.hemi, lm, .52, .48, .52, 0, .08, -.02, head);
    for (const rz of [-.5, 0, .5]) { const r = mesh(G.cap, lm, .07, .3, .07, Math.sin(rz) * .3, .42, -.02, head); r.rotation.x = Math.PI / 2; r.rotation.y = rz; }
    for (const sx of [-1, 1]) { mesh(G.sph, lm, .14, .2, .14, sx * .42, -.02, -.02, head); const g2 = mesh(G.cyl, M('#2a2a2a', { metalness: .3 }), .1, .1, .07, sx * .13, .36, .33, head, false); g2.rotation.x = .9; mesh(G.cyl, M('#8fd3ff', { roughness: .1 }), .08, .08, .02, sx * .13, .375, .36, head, false).rotation.x = .9; }
  } else if (H === 'aviator') { // leather flight cap with ear flaps
    const lm = M(hc, { roughness: .75 });
    mesh(G.hemi, lm, .52, .46, .52, 0, .08, -.02, head);
    for (const sx of [-1, 1]) { mesh(G.rbox, lm, .1, .34, .24, sx * .44, -.06, -.02, head); const g2 = mesh(G.cyl, M('#8a6a3a', { metalness: .5 }), .11, .11, .07, sx * .14, .34, .33, head, false); g2.rotation.x = .9; mesh(G.cyl, M('#ffd27a', { roughness: .1 }), .09, .09, .02, sx * .14, .355, .36, head, false).rotation.x = .9; }
  } else if (H === 'winter') { mesh(G.hemi, M('#e8ecef'), .55, .5, .56, 0, .07, -.02, head); }
  if (look.net) { const nm = M('#26301c', { roughness: 1, wireframe: true }); mesh(G.hemi, nm, .57, .48, .57, 0, .08, -.02, head, false); for (const [x, z] of [[.2, .3], [-.3, .1], [.1, -.35]]) mesh(G.box, M('#4e6a2a', { roughness: .9 }), .14, .05, .1, x, .38, z, head, false); }
  if (look.helmScale) { /* bigger helmet for the Guardian */ head.children.slice(1).forEach(m => { if (m.position.y > .05) m.scale.multiplyScalar(look.helmScale); }); }
  // face
  const angry = look.face === 'angry';
  for (const sx of [-1, 1]) {
    mesh(G.sph, M('#ffffff', { roughness: .3 }), .1, angry ? .08 : .12, .05, sx * .16, -.02, .39, head, false);
    mesh(G.sph, M('#20232a', { roughness: .2 }), .06, angry ? .06 : .08, .04, sx * .16, -.03, .43, head, false);
    mesh(G.sph, glow(0xffffff), .02, .02, .02, sx * .16 + .02, .01, .465, head, false);
    const br = mesh(G.box, M(H === 'leader' ? '#1a1714' : '#4a2e1e'), .15, .04, .03, sx * .16, angry ? .08 : .12, .41, head, false); br.rotation.z = angry ? sx * .5 : sx * -.15;
    if (!angry) mesh(G.sph, M('#ff9a8a', { roughness: .8 }), .07, .04, .02, sx * .27, -.14, .35, head, false);
  }
  if (angry) { const m = mesh(FROWN, M('#5a2a22'), .1, .08, .1, 0, -.24, .42, head, false); }
  else mesh(G.box, M('#8a3a2a'), .12, .03, .02, 0, -.19, .42, head, false);
  if (look.mustache) mesh(G.box, M(typeof look.mustache === 'string' ? look.mustache : '#151210'), look.mustache === true ? .1 : .2, .06, .05, 0, -.12, .43, head, false);
  const ring = new THREE.TorusGeometry(.085, .018, 6, 16);
  if (look.glasses) { for (const sx of [-1, 1]) mesh(ring, M('#1a1a1a', { metalness: .4 }), 1, 1, 1, sx * .16, -.03, .44, head, false); mesh(G.box, M('#1a1a1a'), .1, .015, .015, 0, -.01, .45, head, false); }
  if (look.monocle) mesh(ring, M('#d8c070', { metalness: .6, roughness: .3 }), 1.1, 1.1, 1.1, .16, -.03, .45, head, false);
  if (look.capGoggles) for (const sx of [-1, 1]) { const g2 = mesh(G.cyl, M('#2a2a2a', { metalness: .3 }), .1, .1, .07, sx * .13, .5, .3, head, false); g2.rotation.x = .5; mesh(G.cyl, M('#8fd3ff', { roughness: .1 }), .08, .08, .02, sx * .13, .51, .335, head, false).rotation.x = .5; }
  if (look.goggles) for (const sx of [-1, 1]) { const g2 = mesh(G.cyl, M('#2a2a2a', { metalness: .3, roughness: .3 }), .09, .09, .07, sx * .13, .36, .32, head, false); g2.rotation.x = .9; mesh(G.cyl, M(look.goggles, { roughness: .1 }), .07, .07, .02, sx * .13, .375, .355, head, false).rotation.x = .9; }
  if (look.paint) for (const sx of [-1, 1]) for (const dy of [-.1, -.04]) mesh(G.box, M('#2a3020', { roughness: 1 }), .14, .025, .02, sx * .2, dy, .4, head, false);
  if (look.mask) { mesh(G.cyl, M('#3a3c38', { roughness: .5 }), .16, .16, .16, 0, -.18, .42, head, false).rotation.x = Math.PI / 2; mesh(G.cyl, M('#6a6c60'), .1, .1, .08, .14, -.24, .44, head, false).rotation.z = Math.PI / 2; }
  if (look.scarf) mesh(G.torus, M(look.scarf), .3, .3, .4, 0, -.34, 0, head, false).rotation.x = Math.PI / 2;
  // your own touches: beard, stubble, a scar, a helmet decal
  const hairM = M(look.hair || '#4a2e1e', { roughness: .9 });
  if (look.beard) { mesh(G.sph, hairM, .28, .15, .15, 0, -.27, .32, head, false); for (const sx of [-1, 1]) mesh(G.sph, hairM, .08, .16, .1, sx * .3, -.14, .28, head, false); }
  if (look.stubble) mesh(G.sph, M(look.hair || '#4a2e1e', { roughness: 1, transparent: true, opacity: .35 }), .34, .18, .16, 0, -.22, .33, head, false);
  if (look.scar) { const sc = mesh(G.box, M('#c8706a', { roughness: .8 }), .03, .16, .02, .24, -.06, .39, head, false); sc.rotation.z = .4; }
  if (look.decal) {
    const dp = pivot(head, 0, .3, .43 * (look.helmScale || 1)); dp.rotation.x = -.55;
    const D = look.decal;
    if (D === 'card') { mesh(G.box, M('#f4f2ea'), .2, .26, .02, 0, 0, 0, dp, false); mesh(G.sph, M('#151515'), .07, .08, .02, 0, .01, .015, dp, false); }
    else if (D === 'stripe') mesh(G.box, M('#f4f2ea'), .07, .3, .02, 0, 0, 0, dp, false);
    else if (D === 'heart') for (const sx of [-1, 1]) { const h = mesh(G.box, M('#e23b3b'), .1, .15, .02, sx * .04, 0, 0, dp, false); h.rotation.z = sx * -.7; }
    else if (D === 'clover') for (const [x, y] of [[0, .06], [-.06, -.02], [.06, -.02]]) mesh(G.sph, M('#3fae4a'), .07, .07, .02, x, y, 0, dp, false);
    else if (D === 'bolt') { for (const [x, y, r] of [[.03, .07, .5], [-.03, -.05, .5]]) { const b = mesh(G.box, M('#ffd84a'), .06, .16, .02, x, y, 0, dp, false); b.rotation.z = r; } const c = mesh(G.box, M('#ffd84a'), .12, .04, .02, 0, .01, 0, dp, false); c.rotation.z = -.2; }
    else if (D === 'flame') { mesh(G.sph, M('#ff7a2a'), .08, .12, .02, 0, -.02, 0, dp, false); mesh(G.sph, M('#ffd84a'), .045, .07, .021, 0, -.04, 0, dp, false); const t = mesh(G.box, M('#ff7a2a'), .04, .1, .02, .02, .1, 0, dp, false); t.rotation.z = -.3; }
    else if (D === 'paw') { mesh(G.sph, M('#f4f2ea'), .07, .06, .02, 0, -.04, 0, dp, false); for (const [x, y] of [[-.07, .04], [-.025, .08], [.025, .08], [.07, .04]]) mesh(G.sph, M('#f4f2ea'), .028, .03, .02, x, y, 0, dp, false); }
    else if (D === 'dice') for (const [x, r] of [[-.06, .3], [.06, -.25]]) { const b = mesh(G.box, M('#f4f2ea'), .1, .1, .03, x, 0, 0, dp, false); b.rotation.z = r; mesh(G.sph, M('#151515'), .018, .018, .02, x, 0, .02, dp, false); }
    else if (D === 'anchor') { mesh(G.box, M('#f4f2ea'), .03, .2, .02, 0, 0, 0, dp, false); mesh(G.box, M('#f4f2ea'), .12, .03, .02, 0, .06, 0, dp, false); for (const sx of [-1, 1]) { const b = mesh(G.box, M('#f4f2ea'), .03, .08, .02, sx * .05, -.08, 0, dp, false); b.rotation.z = sx * .7; } }
    else if (D === 'crown') { mesh(G.box, M('#ffd84a', { metalness: .5, roughness: .3 }), .18, .06, .02, 0, -.04, 0, dp, false); for (const x of [-.07, 0, .07]) mesh(G.cone, M('#ffd84a', { metalness: .5, roughness: .3 }), .03, .03, .08, x, .03, 0, dp, false); }
    else if (D === 'moon') { mesh(G.sph, M('#f4f2ea'), .1, .1, .02, 0, 0, 0, dp, false); mesh(G.sph, M('#4f5a2e'), .085, .09, .021, .04, .02, .002, dp, false); }
    else if (D === 'diamond') { const b = mesh(G.box, M('#7fd4ff', { metalness: .3, roughness: .2 }), .12, .12, .02, 0, 0, 0, dp, false); b.rotation.z = Math.PI / 4; }
    else if (D === 'star') { for (let k = 0; k < 2; k++) { const b = mesh(G.box, M('#f4f2ea'), .2, .06, .02, 0, 0, 0, dp, false); b.rotation.z = k * 1.26; } const b2 = mesh(G.box, M('#f4f2ea'), .2, .06, .02, 0, 0, 0, dp, false); b2.rotation.z = -1.26; }
  }
  // arms: shoulder pivots, stretched to reach the hands
  const handM = look.gloves ? M(look.gloves) : skin;
  const armR = pivot(torso, .42, .52, .02), armL = pivot(torso, -.42, .52, .02);
  const armRm = mesh(capArm, uni, 1, 1, 1, 0, 0, 0, armR), armLm = mesh(capArm, uni, 1, 1, 1, 0, 0, 0, armL);
  const handR = mesh(G.sph, handM, .12, .12, .12, 0, 0, 0, torso), handL = mesh(G.sph, handM, .12, .12, .12, 0, 0, 0, torso);
  const shoulder = look.gun === 'bazooka';
  const gunMount = pivot(torso, shoulder ? .34 : .1, shoulder ? .62 : .32, shoulder ? .1 : .4);
  const gun = makeGun(look.gun, gunMount, look.gunOpt);
  if (look.gun === 'flamer') gun.g.scale.setScalar(1.05);
  const flash = flashable(root);
  // Build 26: cleaner, slightly more grown-up proportions: a smaller head and longer legs, still chunky and cartoony
  head.scale.multiplyScalar(.86); head.position.y -= .03;
  for (const L of [legL, legR]) L.scale.set(1.04, 1.2, 1.04);
  hips.position.y = .58;
  root.scale.setScalar(look.scale || 1.75);
  return { hipY: .58, root, body, hips, torso, head, legL, legR, armL, armR, armLm, armRm, handL, handR, gunMount, gun, flash, cls: look.gun, model: look.gun, mount0: gunMount.position.clone(), t: Math.random() * 10, run: 0, recoil: 0, reload: 0, hurt: 0, dead: 0, lastShots: null, lastHp: null, px: null, pz: null, speed: 0, shotsSinceReload: 0, hipY: .5, flashCol: look.flashCol || [1, .35, .3], kind: 'person' };
}
// American soldier: olive drab, M1 helmet, class accent on the scarf
// what each soldier type looks like before gear: its own uniform shade, hat and kit
const CLS_LOOK = {
  rifle: { hat: 'fieldcap', hatCol: '#6b7a44', bandolier: true },
  breach: { hat: 'm1', hatCol: '#4f5a3a', uni: '#6e7058', dk: '#46483a', plates: true, pads: true, goggles: '#8fd3ff', gloves: '#4a3a2e' },
  rocket: { hat: 'm1', hatCol: '#5f6e36', uni: '#8a8a56', dk: '#5a5a36', pads: '#5a6a3a' },
  flame: { hat: 'm1', hatCol: '#4a4a40', uni: '#6a5f4c', dk: '#463e30', mask: true, goggles: '#ffa02a', gloves: '#4a3a2e' },
  sniper: { hat: 'boonie', hatCol: '#4e6430', uni: '#5a6e3c', dk: '#38461f', ghillie: true },
  medic: { hat: 'medic', uni: '#8a9a5a', dk: '#56633a', armband: '#f4f4f0' },
  ranger: { hat: 'watch', hatCol: '#2e3226', uni: '#5a6640', dk: '#353d22', paint: true, sheath: true },
  handler: { hat: 'fieldcap', hatCol: '#8a7f58', uni: '#8a805a', dk: '#5a5238', armband: '#3d7bd6', leash: true },
  guard: { hat: 'm1', hatCol: '#4f5a2e', uni: '#666e48', dk: '#40462c', pads: true, helmScale: 1.14, strap: true },
  scout: { hat: 'watch', hatCol: '#5a6640', uni: '#7a8a50', dk: '#4a552e', goggles: '#c8d86a' },
  mg: { hat: 'm1', hatCol: '#56603a', uni: '#76804a', dk: '#4a5228', bandolier: true, pads: true, gloves: '#4a3a2e' },
  radioman: { hat: 'm1', hatCol: '#5f6e36', uni: '#7a8a4c', dk: '#4b5629', radio: true },
  engineer: { hat: 'm1', hatCol: '#5a6438', uni: '#7c8248', dk: '#4c5229', goggles: '#e8a040', gloves: '#5a4028', plates: '#6a6a48' },
  para: { hat: 'para', hatCol: '#4f5a2e', uni: '#8a8a5a', dk: '#5a5a38', strap: true },
  cook: { hat: 'chef', hatCol: '#f4f4f0', uni: '#8a8a64', dk: '#5a5a40', apron: true, belly: true },
  bugler: { hat: 'fieldcap', hatCol: '#8a7f58', uni: '#80884e', dk: '#50572d', bugle: true },
  grandpa: { hat: 'fieldcap', hatCol: '#6e7254', uni: '#7a7e5a', dk: '#4c4e38', mustache: '#d8d8d0', glasses: true, skin: '#f0c8a0' },
  lucky: { hat: 'boonie', hatCol: '#4e7030', uni: '#6f8a4a', dk: '#43562c', clover: true }
};
// gear the player has on, packed into one number so squadmates can see it too
const GEAR_VIS = { h: [null, 'm1helm', 'parahelm'], v: [null, 'jacket', 'flak', 'trenchcoat'], b: [null, 'jump', 'combat'], p: [null, 'ammo', 'tnt', 'medbag'] };
const RAR_BAND = [null, null, '#4fa8ff', '#c46bff', '#ffb12b'];
function gearDecode(n) { n = n | 0; return { helm: GEAR_VIS.h[n & 3], vest: GEAR_VIS.v[(n >> 2) & 3], boots: GEAR_VIS.b[(n >> 4) & 3], pack: GEAR_VIS.p[(n >> 6) & 3], hr: (n >> 8) & 7 }; }
R3D.gearDecode = gearDecode;
function makeSoldier(cls, wp, lk, gearN, cust) {
  const c = CLS[cls] || CLS.rifle, W = window.WEAPONS || {}, w = W[wp || c.sig] || W.garand;
  const model = w ? w.model : 'rifle', L = lk && window.LOOKS ? window.LOOKS[lk] : null, K = CLS_LOOK[cls] || CLS_LOOK.rifle, gr = gearDecode(gearN);
  // hat: the soldier type's own, swapped for a helmet when one is equipped
  let helm = K.hat, helmCol = K.hatCol || '#5f6e36';
  if (gr.helm) { helm = cls === 'medic' ? 'medic' : gr.helm === 'parahelm' ? 'para' : 'm1'; helmCol = gr.helm === 'parahelm' ? '#4f5a2e' : '#5f6e36'; }
  if (L) { if (L.style) helm = L.style; else if (helm !== 'medic') helmCol = L.helm; }
  const wpPack = model === 'flamer' ? 'flamer' : model === 'bazooka' ? 'rockets' : null;
  const itemPack = gr.pack === 'medbag' ? 'medic' : gr.pack;
  const look = {
    uni: L ? L.uni : K.uni || c.col, dk: L ? L.dk : K.dk || c.dk, helm, helmCol, net: (L && L.net) || gr.helm === 'parahelm', gold: L && L.gold, band: gr.helm ? RAR_BAND[gr.hr] : null,
    strap: K.strap, face: 'happy', gun: model, scarf: c.acc,
    pack: wpPack || itemPack || (cls === 'medic' ? 'medic' : 'gi'), hipPack: wpPack && gr.pack ? gr.pack : null,
    vest: gr.vest === 'jacket' || (!gr.vest && cls !== 'breach'), pouches: true,
    plates: K.plates || gr.vest === 'flak' ? (gr.vest === 'flak' ? '#55603a' : true) : false, coat: gr.vest === 'trenchcoat',
    pads: K.pads, bandolier: K.bandolier && !gr.vest, ghillie: K.ghillie, armband: K.armband, leash: K.leash, sheath: K.sheath, paint: K.paint, mask: K.mask && !(L && L.style),
    helmScale: K.helmScale, radio: K.radio, apron: K.apron, belly: K.belly, bugle: K.bugle, clover: K.clover, mustache: K.mustache, glasses: K.glasses, skin: K.skin,
    goggles: !L || !L.style ? K.goggles || null : null, gloves: K.gloves || null,
    boots: gr.boots === 'combat' ? '#2a2018' : gr.boots === 'jump' ? '#6b4426' : '#5a3a22', tallBoots: gr.boots === 'jump', jump: gr.boots === 'jump', gaiters: gr.boots === 'combat'
  };
  if (gr.vest === 'trenchcoat') look.uni = L ? L.uni : '#7a6a48';
  if (cust && window.custDecode) {
    const cu = window.custDecode(cust);
    look.skin = cu.skin; look.hair = cu.hair;
    if (cu.face === 'mustache') look.mustache = cu.hair; else if (cu.face === 'beard') look.beard = true; else if (cu.face === 'stubble') look.stubble = true; else if (cu.face === 'glasses') look.glasses = true; else if (cu.face === 'paint') look.paint = true; else if (cu.face === 'scar') look.scar = true;
    if (cu.decal === 'net') look.net = true; else if (cu.decal) look.decal = cu.decal;
    if (cu.scarf === 'none') look.scarf = null; else if (cu.scarf) look.scarf = cu.scarf;
  }
  const o = makePerson(look);
  if (model === 'knife' || model === 'shovel') { // Build 26: melee soldiers carry a riot shield on the off arm
    const sh = new THREE.Group(); sh.position.set(-.34, .34, .44); sh.rotation.y = .35; o.torso.add(sh);
    mesh(G.box, M('#5d6858', { roughness: .45, metalness: .35 }), .62, .9, .07, 0, 0, 0, sh);
    mesh(G.box, M('#8e9a86', { roughness: .4, metalness: .5 }), .66, .06, .08, 0, .42, 0, sh, false); mesh(G.box, M('#8e9a86', { roughness: .4, metalness: .5 }), .66, .06, .08, 0, -.42, 0, sh, false);
    mesh(G.box, M('#cfd6dc', { roughness: .2, metalness: .1 }), .34, .1, .08, 0, .24, 0, sh, false);
  }
  return o;
}
// jeep with a mounted machine gun
function makeJeep() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 1.9); root.scale.setScalar(1.15);
  const od = M('#5f6e36', { roughness: .55, metalness: .15 }), dark = M('#24261f', { roughness: .8 }), tire = M('#1e1e1c', { roughness: .9 });
  const hull = pivot(body, 0, 0, 0);
  mesh(G.rbox, od, 1.7, .5, 3.0, 0, .75, 0, hull);
  mesh(G.rbox, od, 1.5, .32, 1.0, 0, 1.08, 1.0, hull);
  mesh(G.box, dark, 1.0, .18, .04, 0, 1.02, 1.52, hull);
  for (const sx of [-1, 1]) mesh(G.sph, glow(0xfff2c0, .9), .1, .1, .05, sx * .5, 1.05, 1.53, hull, false);
  const ws = pivot(hull, 0, 1.25, .45); mesh(G.box, dark, 1.5, .06, .06, 0, .4, 0, ws); for (const sx of [-1, 1]) mesh(G.box, dark, .06, .46, .06, sx * .72, .2, 0, ws); mesh(G.box, M('#a8c8d8', { roughness: .1, transparent: true, opacity: .35 }), 1.38, .38, .02, 0, .2, 0, ws, false); ws.rotation.x = -.25;
  for (const sx of [-1, 1]) mesh(G.rbox, M('#4a3a28'), .5, .3, .5, sx * .4, 1.1, -.15, hull);
  mesh(G.cyl, M('#4f5a33'), .32, .32, .5, .55, 1.1, -1.35, hull).rotation.x = Math.PI / 2;
  mesh(G.rbox, M('#3d4428'), .5, .35, .3, -.55, 1.15, -1.4, hull);
  const star = mesh(G.cyl, glow(0xfff6e0, .9), .3, .3, .02, 0, 1.26, 1.05, hull, false); star.scale.set(.35, .02, .35);
  const wheels = [];
  for (const sx of [-1, 1]) for (const z of [-1.0, 1.05]) { const w2 = pivot(hull, sx * .88, .42, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), tire, .42, .3, .42, 0, 0, 0, w2); t.rotation.z = Math.PI / 2; mesh(G.box, M('#5a5a50'), .32, .08, .08, 0, 0, 0, w2, false); wheels.push(w2); }
  const tur = pivot(body, 0, 1.25, -.55);
  mesh(G.cyl, dark, .08, .08, .7, 0, .3, 0, tur).rotation.x = 0;
  const gunner = makePerson({ uni: '#6b7d3a', dk: '#3d4a22', helm: 'm1', helmCol: '#5f6e36', face: 'happy', gun: 'mg', vest: true, boots: '#5a3a22' });
  gunner.root.scale.setScalar(.95); gunner.root.position.set(0, -.25, -.55); tur.add(gunner.root); gunner.legL.visible = gunner.legR.visible = false;
  const barrel = pivot(tur, 0, .72, .2); mesh(G.rbox, dark, .2, .22, .5, 0, 0, .1, barrel); mesh(G.cyl, dark, .06, .06, 1.0, 0, .02, .7, barrel); mesh(G.box, M('#8a7a3a'), .12, .1, .14, .14, -.04, .1, barrel);
  return { root, body, hull, tur, barrel, wheels, gunner, t: 0, recoil: 0, lastShots: null, flash: flashable(root) };
}
function animJeep(o, st, dt) {
  o.t += dt;
  o.root.position.set(st.x, 0, st.z);
  o.hull.rotation.y = yawOf(st.hull); o.tur.rotation.y = yawOf(st.aim) - yawOf(st.hull) + o.hull.rotation.y;
  if (o.lastShots != null && st.shots !== o.lastShots) o.recoil = 1;
  o.lastShots = st.shots; o.recoil = Math.max(0, o.recoil - dt * 14);
  o.barrel.position.z = .2 - o.recoil * .12;
  for (const w of o.wheels) w.rotation.x = (st.tread || 0) * .08;
  o.body.position.y = st.moving ? Math.abs(Math.sin(o.t * 16)) * .07 : 0; o.body.rotation.z = st.moving ? Math.sin(o.t * 9) * .02 : 0;
  animSoldier(o.gunner, dt, { x: 0, z: 0, aim: -Math.PI / 2, moving: false, shots: st.shots, hp: 1, dn: false, iframe: 0 }); o.gunner.root.position.set(0, -.25, -.55); o.gunner.root.rotation.y = 0;
}
// German troops: plain field gray, no insignia of any kind
const GREY = '#7d8579', GREY_DK = '#4f5550';
function makeTrooper(t, kind) {
  const snow = kind === 'snow', uni = snow ? '#e6eaec' : GREY, dk = snow ? '#c4cacd' : GREY_DK, helmCol = snow ? '#e8ecef' : '#5c625a';
  const base = { uni, dk, helm: 'stahl', helmCol, face: 'angry', boots: '#1c1c1c', tallBoots: true, belt: '#222', pack: 'german', pouches: true, gunOpt: { wood: '#7a4a28' }, flashCol: [.55, .55, .55] };
  if (t === 'grunt') return makePerson(Object.assign(base, { gun: 'kar' }));
  // Build 26 enemies
  if (t === 'nadier') return makePerson(Object.assign(base, { gun: 'stick', helm: 'stahl', bandolier: true, scale: 1.75 }));
  if (t === 'bayo') { const o = makePerson(Object.assign(base, { gun: 'kar', scale: 1.8 })); mesh(G.cone, M('#d8dde0', { metalness: .7, roughness: .3 }), .05, .05, .42, 0, 0, 1.25, o.gunMount, false).rotation.x = Math.PI / 2; return o; }
  if (t === 'mule') { const o = makePerson(Object.assign(base, { gun: 'pistol', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#6a7066', pack: null, pouches: false, scale: 1.7 })); const cr = mesh(G.rbox, M('#8a6a3a', { roughness: .8 }), .7, .6, .5, 0, .42, -.5, o.torso); mesh(G.box, M('#5a4426'), .72, .06, .52, 0, .42, -.5, o.torso, false); return o; }
  if (t === 'raider') return makePerson(Object.assign(base, { gun: 'shovel', uni: snow ? '#d8dcde' : '#6a6656', dk: snow ? '#b8bcbe' : '#4a463a', helm: 'cap', helmCol: snow ? '#e8ecef' : '#4a463a', pack: null, scale: 1.75 }));
  if (t === 'cav') {
    const o = makePerson(Object.assign(base, { gun: 'kar', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#5c625a', pack: null, scale: 1.7 })), bk = new THREE.Group(); o.root.add(bk);
    const fr = M('#2e3230', { metalness: .5, roughness: .4 });
    for (const z of [-.62, .62]) { const w = mesh(G.torus, M('#1a1a1a', { roughness: .7 }), .34, .34, .5, 0, .34, z, bk); w.rotation.y = Math.PI / 2; }
    mesh(G.box, fr, .06, .06, 1.2, 0, .5, 0, bk); const fk = mesh(G.box, fr, .05, .5, .05, 0, .48, .55, bk); fk.rotation.x = -.3; mesh(G.box, fr, .5, .05, .05, 0, .74, .48, bk);
    return o;
  }
  if (t === 'medicE') return makePerson(Object.assign(base, { gun: 'pistol', pack: 'medic', armband: '#f4f4f0', helmCol: snow ? '#e8ecef' : '#7a8078' }));
  if (t === 'sapper') return makePerson(Object.assign(base, { gun: 'stick', pack: 'tnt', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#6a7066', scale: 1.7 }));
  if (t === 'rkt') return makePerson(Object.assign(base, { gun: 'bazooka', pack: 'rockets', gunOpt: { wood: '#5a5f58' }, scale: 1.8 }));
  if (t === 'shield') { const o = makePerson(Object.assign(base, { gun: 'pistol', scale: 1.9 })); const sh = new THREE.Group(); sh.position.set(-.12, .62, .42); sh.rotation.x = -.08; o.torso.add(sh); const steel = M('#8d949b', { metalness: .55, roughness: .4 }); mesh(roundedBox(1, 1, 1, .12), steel, .62, .92, .08, 0, 0, 0, sh); mesh(G.box, M('#2a2d30'), .3, .05, .09, 0, .28, 0, sh, false); mesh(G.box, M('#6f767c', { metalness: .5 }), .66, .06, .1, 0, -.42, 0, sh); o.parts = Object.assign(o.parts || {}, { sh }); return o; }
  if (t === 'sniper') return makePerson(Object.assign(base, { gun: 'sniper', helm: 'cap', helmCol: snow ? '#e8ecef' : '#5c625a', scale: 1.75 }));
  if (t === 'pyro') return makePerson(Object.assign(base, { gun: 'flamer', pack: 'flamer', goggles: '#2a2a2a', scale: 1.9 }));
  if (t === 'gunner') return makePerson(Object.assign(base, { gun: 'mg', scale: 1.85, pack: 'ammo' }));
  if (t === 'mortar') return makePerson(Object.assign(base, { gun: 'stick', scale: 1.8 }));
  if (t === 'heavy') return makePerson(Object.assign(base, { gun: 'mg', scale: 2.35, pack: 'ammo', strap: true, vest: true }));
  if (t === 'officer') return makePerson(Object.assign(base, { gun: 'pistol', helm: 'cap', helmCol: snow ? '#d8dde0' : '#6e756c', coat: true, pack: null, strap: true }));
  if (t === 'smgE') return makePerson(Object.assign(base, { gun: 'smg', pack: null, pouches: true, strap: true, scale: 1.75 }));
  if (t === 'para') return makePerson(Object.assign(base, { gun: 'smg', helm: 'parahelm', helmCol: snow ? '#e8ecef' : '#5a5f58', pack: 'german', strap: true, tallBoots: false, scale: 1.75 }));
  if (t === 'dogh') return makePerson(Object.assign(base, { gun: 'pistol', helm: 'cap', helmCol: snow ? '#d8dde0' : '#5c625a', coat: true, pack: null, scale: 1.75 }));
  if (t === 'mtn') return makePerson(Object.assign(base, { gun: 'kar', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#5a6058', pack: 'german', strap: true, tallBoots: false, gaiters: true, scale: 1.72 }));
  if (t === 'radio') { const o = makePerson(Object.assign(base, { gun: 'pistol', pack: 'ammo', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#5c625a', scale: 1.75 })); const ant = mesh(G.cyl, M('#2a2a2a', { metalness: .4 }), .025, .025, 1.6, .16, 1.15, -.4, o.torso, false); ant.rotation.z = -.12; mesh(G.sph, M('#d8402a'), .06, .06, .06, .26, 1.95, -.4, o.torso, false); return o; }
  if (t === 'ghost') return makePerson(Object.assign(base, { gun: 'sniper', uni: snow ? '#e6eaec' : '#5a6248', dk: snow ? '#c4cacd' : '#3a4030', helm: 'cap', helmCol: snow ? '#e8ecef' : '#4e5a38', ghillie: true, pack: null, scale: 1.72 }));
  if (t === 'engr') return makePerson(Object.assign(base, { gun: 'shovel', helm: 'fieldcap', helmCol: snow ? '#e8ecef' : '#6a7066', pack: 'tnt', vest: true, scale: 1.75 }));
  if (t === 'leader') return makePerson({ uni: '#7a7464', dk: '#4a463c', helm: 'leader', helmCol: '#6e6858', face: 'angry', mustache: true, boots: '#151515', tallBoots: true, belt: '#2a2420', coat: true, strap: true, gun: 'pistol', scale: 2.2, flashCol: [.55, .55, .55] });
}
function makeGeneral(gi, scale) {
  const L = ((window.CHAPS || [])[gi] || {}).look || {};
  const uni = L.uni || '#7d8579';
  return makePerson({ uni, dk: new THREE.Color(uni).multiplyScalar(.7).getStyle(), helm: 'cap', helmCol: L.cap || '#646b60', face: 'angry', mustache: L.mustache, glasses: L.glasses, monocle: L.monocle, capGoggles: L.goggles, belly: L.belly, boots: '#151515', tallBoots: true, belt: '#2a2420', coat: true, strap: true, gun: 'pistol', scale: scale || 2.15, flashCol: [.55, .55, .55] });
}
function addCommander(o, parent, gi, x, y, z, sc) {
  const c = makeGeneral(gi, sc); c.root.position.set(x, y, z); parent.add(c.root); c.legL.visible = c.legR.visible = false;
  o.parts.cmd = c; o.parts.cmdPos = new THREE.Vector3(x, y, z);
}
function solveArms(o, rl) {
  o.root.updateMatrixWorld(true);
  const g = o.gun;
  for (const side of [0, 1]) {
    const A = side ? o.armR : o.armL, Am = side ? o.armRm : o.armLm, Hd = side ? o.handR : o.handL;
    if (side) g.grip.getWorldPosition(vA);
    else if (o.offGun && o.offGun.grip) o.offGun.grip.getWorldPosition(vA);
    else if (g.fore) { g.fore.getWorldPosition(vA); if (rl > 0) { g.mag.getWorldPosition(vC); vA.lerp(vC, rl); } }
    else { vA.set(-.32, .12 + (o.wave || 0) * .5, .26 + (o.wave || 0) * .1); o.torso.localToWorld(vA); }
    o.torso.worldToLocal(vA);
    Hd.position.copy(vA);
    vB.copy(vA).sub(A.position); const L = Math.max(.05, vB.length()); vB.multiplyScalar(1 / L);
    A.quaternion.setFromUnitVectors(DOWN, vB);
    Am.scale.set(1, Math.max(.25, (L - .06) / ARM_L0), 1);
  }
}
function animSoldier(o, dt, st) {
  // st: {x,z,aim,moving,shots,hp,dn,iframe,pose}
  o.t += dt;
  if (o.px != null) { const d = Math.hypot(st.x - o.px, st.z - o.pz) / Math.max(dt, 1e-3); o.speed += (d - o.speed) * Math.min(1, dt * 12); }
  o.px = st.x; o.pz = st.z;
  const moving = st.moving != null ? st.moving : o.speed > .8;
  o.root.position.set(st.x, 0, st.z);
  o.root.rotation.y = yawOf(st.aim);
  if (o.lastShots != null && st.shots !== o.lastShots) { o.recoil = 1; const noGun = o.model === 'stick' || o.model === 'knife' || o.model === 'shovel' || o.model === 'nade'; o.gun.flash.visible = !noGun; o.flashT = .05; if (o.root.parent === scene && o.model !== 'flamer' && !noGun && o.model !== 'bazooka') ejectCasing(o); if (!noGun) o.shotsSinceReload++; if (o.shotsSinceReload >= (RELOAD[o.model] || 10)) { o.reload = 1; o.shotsSinceReload = 0; } }
  o.lastShots = st.shots;
  if (o.lastHp != null && st.hp < o.lastHp - .5) o.hurt = 1;
  o.lastHp = st.hp;
  o.flashT = (o.flashT || 0) - dt; if (o.flashT <= 0) o.gun.flash.visible = false;
  o.gun.light.intensity = o.gun.flash.visible ? 6 : 0;
  o.gun.flash.rotation.z = Math.random() * TAU;
  if (st.dn) { o.dead = Math.min(1, o.dead + dt * 2.6); } else o.dead = Math.max(0, o.dead - dt * 3);
  const dd = easeOut(o.dead);
  o.body.rotation.x = -dd * 1.45; o.body.position.y = dd * .25; o.body.position.z = -dd * .6;
  const runK = moving && !st.dn ? 1 : 0; o.run += (runK - o.run) * Math.min(1, dt * 10);
  o.phase = (o.phase || 0) + dt * (6 + o.speed * 1.2) * o.run;
  const sw = Math.sin(o.phase) * o.run;
  if (o.run > .5 && o.root.parent === scene) { o.dustT = (o.dustT || 0) - dt; if (o.dustT <= 0 && dusts.length < 180) { o.dustT = .13; dusts.push({ x: st.x + (Math.random() - .5) * .4, z: st.z + (Math.random() - .5) * .4, t: 0 }); } }
  const kneel = st.pose === 'kneel' ? 1 : 0; o.kn = (o.kn || 0) + (kneel - (o.kn || 0)) * Math.min(1, dt * 8);
  o.legL.rotation.x = sw * .8 - o.kn * 1.2; o.legR.rotation.x = -sw * .8 + o.kn * .3;
  o.hips.position.y = (o.hipY || .5) - o.kn * .16 + Math.abs(Math.cos(o.phase)) * .08 * o.run + Math.sin(o.t * 2.2) * .012 * (1 - o.run);
  o.torso.rotation.x = .12 * o.run - o.recoil * .1 - o.hurt * .35 + Math.sin(o.t * 2.2) * .015;
  o.torso.rotation.z = Math.sin(o.phase) * .06 * o.run + o.hurt * .1 * Math.sin(o.t * 40);
  o.head.rotation.y = Math.sin(o.t * .7) * .12 * (1 - o.run);
  o.recoil = Math.max(0, o.recoil - dt * (o.model === 'stick' || o.model === 'nade' ? 3 : o.model === 'knife' ? 6 : o.model === 'shovel' ? 4 : 9)); o.hurt = Math.max(0, o.hurt - dt * 4); o.reload = Math.max(0, o.reload - dt * (o.model === 'bazooka' ? 1.6 : 2.4));
  const rl = Math.sin(o.reload * Math.PI);
  // gun pose: level at the chest, kicks back on each shot, tips while reloading, raised to aim when told to
  const m0 = o.mount0, aimUp = st.pose === 'aim' ? 1 : 0; o.au = (o.au || 0) + (aimUp - (o.au || 0)) * Math.min(1, dt * 12);
  o.gunMount.position.set(m0.x - o.au * .04, m0.y + o.au * .14 + o.run * .04 * Math.sin(o.phase * 2), m0.z - o.recoil * .14 + o.au * .05);
  o.gunMount.rotation.set(-rl * .5 + o.run * .12 - o.recoil * .12, 0, rl * .35);
  if (o.model === 'stick' || o.model === 'nade') { const k = o.recoil; o.gunMount.position.y = m0.y + k * .7; o.gunMount.position.z = m0.z - k * .5; o.gunMount.rotation.x = -k * 2.2; }
  if (o.model === 'knife' || o.model === 'shovel') { const k = Math.sin(o.recoil * Math.PI); o.gunMount.rotation.y = (o.recoil > .5 ? 1 : -1) * k * 1.3; o.gunMount.position.z = m0.z + k * .18; o.gunMount.rotation.x -= k * .3; }
  if (o.model === 'pistol') o.wave = st.pose === 'wave' ? Math.abs(Math.sin(o.t * 8)) : 0;
  if (o.gun.g.userData.pump) o.gun.g.userData.pump.position.z = .5 - Math.sin(Math.min(1, o.recoil * 1.6) * Math.PI) * .12;
  solveArms(o, rl);
  const blink = st.iframe > 0 && !st.dn ? (Math.sin(o.t * 40) > 0 ? .25 : 0) : 0;
  setFlash(o.flash, Math.max(o.hurt * .9, blink), o.flashCol);
}
const easeOut = k => 1 - (1 - k) * (1 - k);

// =====================================================================
// ENEMIES: troops, dogs, planes, nests, and the bosses. No symbols anywhere.
// =====================================================================
function makeDog(friend) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, .9);
  const fur = M(friend ? '#d9a54e' : '#8a5a30', { roughness: .8 }), blk = M(friend ? '#a8742e' : '#2a2220', { roughness: .8 }), tan = M(friend ? '#f2d49a' : '#d8a868', { roughness: .8 });
  const core = pivot(body, 0, .62, 0);
  mesh(G.cap, fur, .26, .5, .26, 0, 0, 0, core).rotation.x = Math.PI / 2;
  mesh(G.cap, blk, .22, .34, .18, 0, .1, -.05, core).rotation.x = Math.PI / 2;
  mesh(G.sph, tan, .22, .22, .22, 0, -.05, .32, core);
  const head = pivot(core, 0, .22, .52);
  mesh(G.sph, fur, .26, .24, .26, 0, 0, 0, head);
  mesh(G.rbox, tan, .2, .14, .28, 0, -.06, .24, head);
  mesh(G.sph, blk, .06, .05, .05, 0, -.01, .39, head, false);
  const jaw = pivot(head, 0, -.12, .12); mesh(G.rbox, tan, .17, .06, .24, 0, 0, .1, jaw);
  mesh(G.box, M('#d24a3a'), .08, .02, .1, 0, .03, .14, jaw, false);
  for (const sx of [-1, 1]) {
    const ear = mesh(G.cone, blk, .09, .09, .22, sx * .14, .24, -.02, head); ear.rotation.x = -Math.PI / 2; ear.rotation.z = sx * -.2;
    mesh(G.sph, M('#ffffff'), .06, .05, .03, sx * .1, .06, .22, head, false); mesh(G.sph, M('#1a1a1a'), .035, .035, .02, sx * .1, .055, .245, head, false);
    mesh(G.box, blk, .09, .025, .02, sx * .1, .12, .23, head, false).rotation.z = sx * .5;
  }
  mesh(G.torus, M(friend ? '#3d7bd6' : '#6a3a22'), .2, .2, .3, 0, .12, .38, core, false).rotation.x = Math.PI / 2 - .5;
  const tail = pivot(core, 0, .1, -.48); mesh(G.cap, fur, .06, .22, .06, 0, .14, -.06, tail).rotation.x = -.7;
  const legs = [];
  for (const [x, z] of [[-.14, .3], [.14, .3], [-.14, -.3], [.14, -.3]]) { const l = pivot(core, x, -.12, z); mesh(G.cap, fur, .07, .22, .07, 0, -.22, 0, l); mesh(G.sph, tan, .08, .06, .1, 0, -.44, .03, l); legs.push(l); }
  root.scale.setScalar(1.6);
  const o = { root, body, kind: 'dog', parts: { core, head, jaw, tail, legs }, t: Math.random() * 10, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
function makePlane() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 1);
  const top = M('#69755f', { roughness: .5, metalness: .2 }), belly = M('#a9b8c2', { roughness: .5 }), dk = M('#2b2e2c');
  const core = pivot(body, 0, 2.6, 0);
  mesh(G.cap, top, .3, .9, .3, 0, 0, 0, core).rotation.x = Math.PI / 2;
  mesh(G.cyl, M('#e0b83a'), .3, .3, .16, 0, 0, .62, core);
  mesh(G.sph, M('#9fd8ef', { roughness: .1 }), .2, .17, .34, 0, .22, .05, core);
  for (const s of [-1, 1]) { const w = mesh(G.rbox, top, 1.2, .07, .44, s * .7, -.06, .05, core); w.rotation.z = s * -.12; mesh(G.cap, belly, .07, .08, .07, s * .45, -.32, .2, core); mesh(G.sph, dk, .07, .07, .07, s * .45, -.46, .2, core); }
  mesh(G.rbox, top, .8, .05, .22, 0, .02, -.72, core); mesh(G.rbox, top, .05, .36, .26, 0, .2, -.72, core);
  const prop = pivot(core, 0, 0, .74); for (let i = 0; i < 3; i++) { const b = mesh(G.box, dk, .07, .7, .02, 0, 0, 0, prop); b.rotation.z = i * TAU / 3; }
  root.scale.setScalar(1.5);
  const o = { root, body, kind: 'plane', parts: { core, prop }, t: Math.random() * 10, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
function makeNest(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 1.3);
  const bag = M(kind === 'snow' ? '#e2e6e8' : '#b39a62', { roughness: .95 });
  for (let i = 0; i < 9; i++) { const a = Math.PI * .75 + i * (Math.PI * 1.5) / 8; for (let row = 0; row < 2; row++) { const b = mesh(roundedBox(1, 1, 1, .3), bag, .55, .28, .34, Math.cos(a) * .82, .15 + row * .27, Math.sin(a) * .82, body); b.rotation.y = -a + Math.PI / 2 + row * .15; } }
  const head = pivot(body, 0, .2, 0);
  const tri = M('#2b2f33', { metalness: .4 }); for (let i = 0; i < 3; i++) { const l = mesh(G.box, tri, .04, .5, .04, Math.cos(i * 2.1) * .15, .2, Math.sin(i * 2.1) * .15, head); l.rotation.z = Math.cos(i * 2.1) * .4; l.rotation.x = Math.sin(i * 2.1) * -.4; }
  const gunner = makeTrooper('grunt', kind); gunner.root.scale.setScalar(.72); gunner.root.position.set(0, -.05, -.55); head.add(gunner.root);
  gunner.gun.g.visible = false;
  const gp = pivot(head, 0, .5, .1); const gun = makeGun('mg', gp);
  const o = { root, body, kind: 'nest', parts: { head, gp, gunner }, gun, t: Math.random() * 10, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  root.scale.setScalar(1.45);
  o.flash = flashable(root); return o;
}
function tracks(parent, dark, len, x, wheels, z0) {
  z0 = z0 || 0;
  const tr = []; mesh(G.rbox, dark, .8, .8, len, x, .42, z0, parent);
  for (let i = 0; i < wheels; i++) mesh(G.cyl, M('#3a3c38'), .3, .3, .82, x, .38, z0 - len / 2 + .5 + i * (len - 1) / (wheels - 1), parent).rotation.y = Math.PI / 2;
  for (let i = 0; i < Math.round(len / .6); i++) tr.push(mesh(G.box, M('#4a4c48'), .84, .08, .16, x, .84, z0 - len / 2 + i * .6, parent));
  return tr;
}
function makeHeavyTank() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 3.6);
  const paint = M('#b8a56a', { metalness: .2, roughness: .6 }), camo = M('#5f6d3a', { roughness: .7 }), dark = M('#2a2b26', { roughness: .8 });
  const hull = pivot(body, 0, 0, 0);
  const tread = tracks(hull, dark, 5.4, -1.9, 7).concat(tracks(hull, dark, 5.4, 1.9, 7));
  mesh(G.rbox, paint, 3.0, 1.1, 5.0, 0, 1.1, 0, hull);
  const glacis = mesh(G.rbox, paint, 2.9, .2, 1.3, 0, 1.25, 2.6, hull); glacis.rotation.x = .5;
  for (const s of [-1, 1]) mesh(G.box, paint, .14, .55, 5.0, s * 2.36, 1.0, 0, hull);
  for (let i = 0; i < 4; i++) mesh(G.box, camo, 3.06, .1, .35, 0, 1.66, -1.8 + i * 1.2, hull).rotation.y = .3;
  for (const s of [-1, 1]) mesh(G.cyl, dark, .12, .12, .5, s * .7, 1.3, -2.7, hull);
  const tur = pivot(body, 0, 1.75, -.3);
  mesh(G.rbox, paint, 2.2, .9, 2.4, 0, .45, 0, tur); mesh(G.box, camo, 2.26, .12, .4, 0, .7, -.3, tur);
  mesh(G.cyl, paint, .32, .32, .4, 0, .5, 1.25, tur);
  const barrel = pivot(tur, 0, .5, 1.2); mesh(G.cyl, paint, .14, .14, 3.2, 0, 0, 1.6, barrel); mesh(G.cyl, dark, .22, .22, .4, 0, 0, 3.2, barrel);
  mesh(G.cyl, paint, .35, .35, .3, -.5, 1.0, -.5, tur).rotation.x = Math.PI / 2;
  const o = { root, body, kind: 'tank', parts: { hull, tur, barrel, tread, treadLen: 5.4 }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  root.scale.setScalar(1.15); o.flash = flashable(root); return o;
}
// invasion vehicles: a smaller gray tank and a canvas-topped troop truck (plain, no markings)
function makePanzer() {
  const o = makeHeavyTank(); o.root.scale.setScalar(.82);
  o.root.traverse(m => { if (m.isMesh && m.material && m.material.color && m.material.color.getHexString() === 'b8a56a') m.material = M('#7d837a', { metalness: .2, roughness: .6 }); });
  return o;
}
function makeTruck() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2.6); root.scale.setScalar(1.1);
  const paint = M('#6f766c', { metalness: .15, roughness: .65 }), dark = M('#232421', { roughness: .85 }), canvas = M('#8a8668', { roughness: .95 });
  const hull = pivot(body, 0, 0, 0);
  mesh(G.rbox, dark, 1.8, .3, 5.2, 0, .75, -.2, hull);
  mesh(G.rbox, paint, 1.9, 1.1, 1.4, 0, 1.45, 1.75, hull);            // cab
  mesh(G.rbox, paint, 1.7, .7, 1.0, 0, 1.2, 2.75, hull);              // hood
  mesh(G.box, M('#9fd0ea', { roughness: .1 }), 1.6, .45, .05, 0, 1.75, 2.46, hull);
  mesh(G.rbox, paint, 2.0, .5, 3.2, 0, 1.15, -.9, hull);              // bed
  const top = mesh(G.cyl, canvas, 1.05, 1.05, 3.1, 0, 1.45, -.9, hull); top.rotation.x = Math.PI / 2; top.scale.set(1.05, .85, 3.1);
  for (const z of [-2.2, -.9, .4]) mesh(G.torus, dark, 1.05, 1.05, .25, 0, 1.45, z, hull, false).scale.set(1.08, .9, .6);
  const wheels = [];
  for (const sx of [-1, 1]) for (const z of [2.3, -.4, -1.8]) { const w = pivot(hull, sx * .98, .5, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M('#1e1e1c', { roughness: .9 }), .5, .32, .5, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  for (const sx of [-1, 1]) mesh(G.sph, glow(0xfff2c0, .8), .14, .14, .06, sx * .6, 1.2, 3.26, hull, false);
  const o = { root, body, kind: 'truck', parts: { hull, wheels }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
// breakout run truck: an open-bed olive truck with a white star; riders stand in the back
function makeRunTruck() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2.6); root.scale.setScalar(1.1);
  const paint = M('#5f6e36', { metalness: .15, roughness: .65 }), dark = M('#232421', { roughness: .85 }), wood = M('#7a5a36', { roughness: .9 });
  const hull = pivot(body, 0, 0, 0);
  mesh(G.rbox, dark, 1.8, .3, 5.2, 0, .75, -.2, hull);
  mesh(G.rbox, paint, 1.9, 1.1, 1.4, 0, 1.45, 1.75, hull);
  mesh(G.rbox, paint, 1.7, .7, 1.0, 0, 1.2, 2.75, hull);
  mesh(G.box, M('#9fd0ea', { roughness: .1 }), 1.6, .45, .05, 0, 1.75, 2.46, hull);
  mesh(G.rbox, paint, 2.0, .3, 3.2, 0, 1.05, -.9, hull);              // bed floor
  for (const sx of [-1, 1]) mesh(G.box, wood, .1, .45, 3.1, sx * .95, 1.4, -.9, hull);   // side rails
  mesh(G.box, wood, 1.9, .45, .1, 0, 1.4, -2.45, hull);
  const star = mesh(G.cyl, glow(0xfff6e0, .9), .5, .02, .5, 0, 1.57, 2.75, hull, false); star.scale.set(.42, .02, .42);
  const wheels = [];
  for (const sx of [-1, 1]) for (const z of [2.3, -.4, -1.8]) { const w = pivot(hull, sx * .98, .5, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M('#1e1e1c', { roughness: .9 }), .5, .32, .5, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  for (const sx of [-1, 1]) mesh(G.sph, glow(0xfff2c0, .8), .14, .14, .06, sx * .6, 1.2, 3.26, hull, false);
  // the spare machine gunner who rides along when the squad is short
  const tur = pivot(hull, 0, 1.2, -1.4);
  const gunner = makePerson({ uni: '#6b7d3a', dk: '#3d4a22', helm: 'm1', helmCol: '#5f6e36', face: 'happy', gun: 'mg', vest: true, boots: '#5a3a22' });
  gunner.root.scale.setScalar(.9); tur.add(gunner.root);
  return { root, body, hull, wheels, tur, gunner, t: 0, lastShots: null, flash: flashable(root) };
}
function animRun(o, st, dt) {
  o.t += dt;
  o.root.position.set(st.x, 0, st.z); o.root.rotation.y = yawOf(st.h);
  if (st.moving) for (const w of o.wheels) w.rotation.x -= dt * 6;
  o.body.position.y = st.moving ? Math.abs(Math.sin(o.t * 14)) * .05 : 0;
  o.tur.visible = !!st.npc;
  if (st.npc) {
    // npc seat follows the free seat in the bed
    const s = DRV_SEATS[Math.min(st.seat || 0, 2)]; o.tur.position.set(-s[0] * U / 1.1, 1.2, s[1] * U / 1.1);
    o.tur.rotation.y = yawOf(st.npcA) - yawOf(st.h);
    animSoldier(o.gunner, dt, { x: 0, z: 0, aim: Math.PI / 2, moving: false, shots: st.shots, hp: 1, dn: false, iframe: 0 }); o.gunner.root.position.set(0, 0, 0); o.gunner.root.rotation.y = 0;
  }
}
// artillery gun: two wheels, a gun shield and a long barrel
function makeArty() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2.2);
  const paint = M('#6c7268', { metalness: .3, roughness: .55 }), dark = M('#24261f', { roughness: .85 });
  const hull = pivot(body, 0, 0, 0), wheels = [];
  for (const sx of [-1, 1]) { const w = pivot(hull, sx * 1.05, .7, -.2); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 16), dark, .7, .22, .7, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  mesh(G.rbox, paint, 1.7, .9, .12, 0, 1.2, .35, hull);
  mesh(G.rbox, paint, 1.0, .5, 1.4, 0, .95, -.1, hull);
  const brl = mesh(G.cyl, paint, .16, .16, 3.6, 0, 1.15, 1.9, hull); brl.rotation.x = Math.PI / 2 - .12;
  mesh(G.cyl, dark, .22, .22, .4, 0, 1.38, 3.65, hull).rotation.x = Math.PI / 2 - .12;
  for (const sx of [-1, 1]) { const tr = mesh(G.box, paint, .12, .12, 2.4, sx * .45, .35, -1.6, hull); tr.rotation.y = sx * .25; }
  const o = { root, body, kind: 'truck', parts: { hull, wheels }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
// Kubelwagen: a small open gray car with a machine gunner standing in the back
function makeKubel(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2); root.scale.setScalar(1.15);
  const paint = M(kind === 'snow' ? '#d8dcd6' : '#7a7e72', { metalness: .2, roughness: .6 }), dark = M('#24261f', { roughness: .85 });
  const hull = pivot(body, 0, 0, 0), wheels = [];
  mesh(G.rbox, paint, 1.6, .55, 3.0, 0, .75, 0, hull); mesh(G.rbox, paint, 1.5, .3, .9, 0, 1.1, 1.0, hull);
  mesh(G.box, dark, 1.3, .32, .04, 0, 1.3, .5, hull);
  for (const sx of [-1, 1]) for (const z of [-1.0, 1.05]) { const w = pivot(hull, sx * .85, .42, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M('#1e1e1c', { roughness: .9 }), .42, .28, .42, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  const g = makeTrooper('gunner', kind); g.root.scale.setScalar(.95); g.root.position.set(0, .55, -.7); hull.add(g.root); g.legL.visible = g.legR.visible = false;
  const o = { root, body, kind: 'truck', parts: { hull, wheels }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
// six-tube rocket launcher on two wheels
function makeNebel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2);
  const paint = M('#6a7068', { metalness: .3, roughness: .55 }), dark = M('#24261f', { roughness: .85 });
  const hull = pivot(body, 0, 0, 0), wheels = [];
  for (const sx of [-1, 1]) { const w = pivot(hull, sx * .95, .6, 0); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 16), dark, .6, .2, .6, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  const rack = pivot(hull, 0, 1.2, .1); rack.rotation.x = -.45;
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const tb = mesh(G.cyl, paint, .17, .17, 1.8, Math.cos(a) * .3, Math.sin(a) * .3, 0, rack); tb.rotation.x = Math.PI / 2; mesh(G.cyl, dark, .12, .12, .05, Math.cos(a) * .3, Math.sin(a) * .3, .92, rack, false).rotation.x = Math.PI / 2; }
  for (const sx of [-1, 1]) { const tr = mesh(G.box, paint, .1, .1, 1.8, sx * .35, .3, -1.1, hull); tr.rotation.y = sx * .25; }
  const o = { root, body, kind: 'truck', parts: { hull, wheels }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
// armored car: four wheels, a sloped gray hull and a small machine-gun turret
function makeArmCar() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2.1); root.scale.setScalar(1.05);
  const paint = M('#6a706a', { metalness: .25, roughness: .55 }), dark = M('#24261f', { roughness: .85 });
  const hull = pivot(body, 0, 0, 0), wheels = [];
  mesh(G.rbox, paint, 1.9, .7, 3.4, 0, .95, 0, hull);
  const nose = mesh(G.rbox, paint, 1.7, .4, 1.1, 0, 1.1, 1.6, hull); nose.rotation.x = .35;
  mesh(G.rbox, paint, 1.6, .35, 2.0, 0, 1.45, -.3, hull);
  mesh(G.box, dark, 1.0, .1, .05, 0, 1.4, 1.2, hull);
  const tur = pivot(hull, 0, 1.75, -.4); mesh(G.cyl, paint, .62, .62, .42, 0, 0, 0, tur); mesh(G.cyl, dark, .07, .07, 1.1, 0, .05, .7, tur).rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) for (const z of [-1.2, 1.2]) { const w = pivot(hull, sx * 1.0, .45, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), dark, .45, .32, .45, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  const o = { root, body, kind: 'truck', parts: { hull, wheels, tur }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
// motorcycle and sidecar: a rider and a sidecar machine gunner
function makeMoto(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 1.6);
  const paint = M('#5e645c', { metalness: .3, roughness: .5 }), dark = M('#1e1e1c', { roughness: .85 });
  const hull = pivot(body, 0, 0, 0), wheels = [];
  for (const [x, z] of [[0, 1.1], [0, -1.0], [1.3, -.4]]) { const w = pivot(hull, x, .42, z); const t = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), dark, .42, .2, .42, 0, 0, 0, w); t.rotation.z = Math.PI / 2; wheels.push(w); }
  mesh(G.rbox, paint, .45, .5, 1.8, 0, .85, 0, hull); mesh(G.cyl, M('#9aa3ab', { metalness: .7, roughness: .3 }), .04, .04, .9, 0, 1.4, .9, hull).rotation.z = Math.PI / 2;
  mesh(G.cap, paint, .55, .4, 1.0, 1.3, .7, -.3, hull); mesh(G.rbox, paint, .1, .1, 1.2, .65, .5, -.4, hull);
  const rider = makeTrooper('grunt', kind); rider.root.scale.setScalar(1.25); rider.root.position.set(0, .35, -.2); hull.add(rider.root); rider.legL.rotation.x = rider.legR.rotation.x = -1.3;
  const gun = makeTrooper('gunner', kind); gun.root.scale.setScalar(1.15); gun.root.position.set(1.3, .1, -.3); hull.add(gun.root); gun.legL.visible = gun.legR.visible = false;
  const o = { root, body, kind: 'truck', parts: { hull, wheels }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  o.flash = flashable(root); return o;
}
function makeHalftrack() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 3.4);
  const paint = M('#7d837a', { metalness: .2, roughness: .6 }), dark = M('#2a2b26', { roughness: .8 }), tire = M('#222', { roughness: .9 });
  const hull = pivot(body, 0, 0, 0);
  const tread = tracks(hull, dark, 3.0, -1.4, 4, -1).concat(tracks(hull, dark, 3.0, 1.4, 4, -1));
  for (const s of [-1, 1]) { const w = mesh(G.cyl, tire, .45, .45, .35, s * 1.25, .45, 2.4, hull); w.rotation.y = Math.PI / 2; }
  mesh(G.rbox, paint, 2.3, .9, 1.5, 0, 1.0, 2.5, hull);             // engine hood
  mesh(G.rbox, paint, 2.8, 1.1, 4.2, 0, 1.15, -.4, hull);           // bed
  mesh(G.box, M('#9fd0ea', { roughness: .1 }), 2.0, .4, .06, 0, 1.9, 1.7, hull);
  const tur = pivot(body, 0, 1.8, -.8);
  mesh(G.cyl, dark, .9, .9, .3, 0, .1, 0, tur).rotation.x = Math.PI / 2;
  mesh(G.box, paint, 1.8, .9, .1, 0, .6, .7, tur);
  const guns = [];
  for (const [x, y] of [[-.35, .45], [.35, .45], [-.35, .85], [.35, .85]]) { const g = pivot(tur, x, y, .2); mesh(G.cyl, dark, .07, .07, 1.7, 0, 0, .9, g); mesh(G.cyl, dark, .1, .1, .2, 0, 0, 1.7, g); guns.push(g); }
  const o = { root, body, kind: 'tank', parts: { hull, tur, guns, tread, treadLen: 3.0, off: -1 }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  root.scale.setScalar(1.15); o.flash = flashable(root); return o;
}
function makeBomber() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 3.4);
  const top = M('#66705c', { roughness: .5, metalness: .2 }), belly = M('#a9b8c2', { roughness: .5 }), dk = M('#2b2e2c');
  const core = pivot(body, 0, 5, 0);
  mesh(G.cap, top, .75, 3.2, .75, 0, 0, 0, core).rotation.x = Math.PI / 2;
  mesh(G.sph, M('#9fd8ef', { roughness: .1, transparent: true, opacity: .85 }), .7, .65, .9, 0, .05, 2.2, core);
  mesh(G.rbox, top, 9, .18, 1.5, 0, 0, .4, core);
  const props = [];
  for (const s of [-1, 1]) { mesh(G.cap, belly, .35, .9, .35, s * 2.1, -.1, .9, core).rotation.x = Math.PI / 2; const p = pivot(core, s * 2.1, -.1, 1.75); for (let i = 0; i < 3; i++) { const b = mesh(G.box, dk, .12, 1.4, .04, 0, 0, 0, p); b.rotation.z = i * TAU / 3; } props.push(p); }
  mesh(G.rbox, top, 3.2, .12, .8, 0, .2, -2.6, core);
  for (const s of [-1, 1]) mesh(G.rbox, top, .1, .9, .7, s * 1.55, .55, -2.6, core);
  mesh(G.rbox, dk, .8, .1, 1.6, 0, -.72, .2, core);
  const o = { root, body, kind: 'plane', parts: { core, props, big: 1 }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  root.scale.setScalar(1.05); o.flash = flashable(root); return o;
}
// the final boss's walking machine, with the leader sitting up top in a glass dome
function makeMech() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 3.4);
  const plate = M('#5e6366', { metalness: .45, roughness: .4 }), dark = M('#2a2c2e', { metalness: .3, roughness: .5 });
  const hips = pivot(body, 0, 2.6, 0);
  const legL = pivot(hips, -1.2, 0, 0), legR = pivot(hips, 1.2, 0, 0);
  for (const L of [legL, legR]) { mesh(G.rbox, dark, .6, 1.6, .7, 0, -.8, 0, L); mesh(G.rbox, plate, 1.1, .35, 1.5, 0, -2.45, .2, L); const k = pivot(L, 0, -1.5, 0); mesh(G.rbox, plate, .5, 1.0, .55, 0, -.4, 0, k); }
  const torso = pivot(hips, 0, .2, 0);
  mesh(G.rbox, plate, 3.0, 1.6, 2.4, 0, .8, 0, torso);
  mesh(G.rbox, dark, 3.1, .3, 2.5, 0, .1, 0, torso);
  for (const sx of [-1, 1]) mesh(G.sph, M('#ff3b2f', { emissive: 0x661010 }), .18, .18, .1, sx * .8, .9, 1.22, torso, false);
  const pilot = makeTrooper('leader'); pilot.root.scale.setScalar(1.05); pilot.root.position.set(0, .9, -.1); torso.add(pilot.root); pilot.gun.g.visible = false; pilot.legL.visible = pilot.legR.visible = false;
  const dome = new THREE.Mesh(G.hemi, new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: .32, roughness: .05, depthWrite: false })); dome.scale.set(1.15, 1.3, 1.15); dome.position.set(0, 1.6, 0); torso.add(dome);
  const guns = [];
  for (let s = -1; s <= 1; s += 2) {
    const arm = pivot(torso, s * 1.85, 1.0, .2); mesh(G.rbox, plate, .8, .8, 1.2, 0, 0, 0, arm);
    const spin = pivot(arm, 0, 0, .9); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; mesh(G.cyl, dark, .09, .09, 1.6, Math.cos(a) * .25, Math.sin(a) * .25, .6, spin); }
    mesh(G.cyl, dark, .38, .38, .3, 0, 0, .2, spin); guns.push(spin);
  }
  const o = { root, body, kind: 'mech', parts: { hips, legL, legR, torso, guns, pilot }, t: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0 };
  root.scale.setScalar(1.15); o.flash = flashable(root); return o;
}
const HUMAN = { mule: 1, cav: 1, nadier: 1, bayo: 1, raider: 1, mtn: 1, radio: 1, ghost: 1, grunt: 1, gunner: 1, mortar: 1, heavy: 1, officer: 1, shield: 1, sniper: 1, pyro: 1, medicE: 1, sapper: 1, rkt: 1, smgE: 1, dogh: 1, engr: 1, para: 1 };
// enemy models are kept and reused, so a new wave doesn't have to build them from scratch
const enemyPool = new Map();
const poolKey = (t, kind, foot) => t + ':' + (HUMAN[t] || t === 'turret' || t === 'general' ? kind : '') + (foot ? 'f' : '');
function takeEnemy(t, kind, foot) {
  const k = poolKey(t, kind, foot), l = enemyPool.get(k);
  let o = l && l.pop();
  if (o) resetActor(o); else { o = makeEnemy(t, kind, foot); o.poolKey = k; }
  return o;
}
// one of a kind paint for a stage boss: blend its body colors toward the boss's own color
// (enemy materials are already this actor's own copies, so changing them touches nobody else)
const tintTmp = new THREE.Color();
function tintActor(o, tint) {
  const key = tint || '';
  if ((o.tintK || '') === key) return;
  o.tintK = key; if (tint) tintTmp.set(tint);
  o.root.traverse(m => {
    if (!m.isMesh || !m.material || !m.material.isMeshStandardMaterial || m.material.transparent) return;
    if (!m.userData.c0) m.userData.c0 = m.material.color.clone();
    m.material.color.copy(m.userData.c0); if (tint) m.material.color.lerp(tintTmp, .45);
  });
}
function giveBack(o) {
  scene.remove(o.root);
  if (!o.poolKey) return;
  let l = enemyPool.get(o.poolKey); if (!l) enemyPool.set(o.poolKey, l = []);
  if (l.length < 16) l.push(o);
}
function resetActor(o) {
  o.root.visible = true; o.root.position.set(0, 0, 0); o.root.rotation.set(0, 0, 0);
  o.body.rotation.set(0, 0, 0); o.body.position.set(0, 0, 0); o.body.scale.setScalar(1);
  Object.assign(o, { spOff: 0, dead: 0, recoil: 0, hurt: 0, px: null, pz: null, speed: 0, lastShots: null, lastHp: null, shotN: 0, reload: 0, kn: 0, au: 0, hy: null, vx: null, vz: null, dv: 0, _counted: false });
  setFlash(o.flash, 0, [1, 1, 1]);
  if (o.gun) { o.gun.flash.visible = false; o.gun.light.intensity = 0; }
}
// build the models a room will need while the screen is still dark
function prewarm(S, kind) {
  const need = {};
  const add = t => { need[t] = (need[t] || 0) + 1; };
  for (const q of S.spawnQ || []) add(q.type);
  for (const t of S.wave2 || []) add(t);
  for (const t in need) {
    if (!EN_T[t]) continue;
    const k = poolKey(t, kind, false); let l = enemyPool.get(k); if (!l) enemyPool.set(k, l = []);
    const want = Math.min(8, need[t]);
    for (let i = l.length + buildQ.filter(b => b.k === k).length; i < want; i++) buildQ.push({ t, kind, k });
  }
}
// at the start of each chapter, make one of every enemy and compile all the shaders while the briefing is up
const warmed = new Set();
function warmUp(kind) {
  const wk = kind + ':' + curGi; if (warmed.has(wk)) return; warmed.add(wk);
  const list = [];
  for (const t of Object.keys(EN_T)) {
    const k = poolKey(t, kind, false);
    if (warmed.has('t:' + k)) continue; warmed.add('t:' + k);
    const o = makeEnemy(t, kind, false); o.poolKey = k; list.push(o);
  }
  if (!warmed.has('t:fuhrer:f')) { warmed.add('t:fuhrer:f'); const o = makeEnemy('fuhrer', kind, true); o.poolKey = poolKey('fuhrer', kind, true); list.push(o); }
  const tk = makeTank(); list.push(tk);
  for (const foot of [false, true]) { const k = poolKey('general', 'g' + curGi, foot); if (!warmed.has('t:' + k)) { warmed.add('t:' + k); const o = makeEnemy('general', 'g' + curGi, foot); o.poolKey = k; list.push(o); } }
  for (const o of list) { scene.add(o.root); o.root.position.set(0, 0, 0); }
  try { renderer.compile(scene, camera); } catch (e) { }
  for (const o of list) { if (o.poolKey) giveBack(o); else scene.remove(o.root); }
}
// a few models are built each frame, so no single frame has to do it all
const buildQ = [];
function workQueue() {
  const t0 = performance.now();
  while (buildQ.length && performance.now() - t0 < 4) {
    const b = buildQ.shift(), o = makeEnemy(b.t, b.kind, false); o.poolKey = b.k;
    let l = enemyPool.get(b.k); if (!l) enemyPool.set(b.k, l = []); l.push(o);
  }
}
const EN_T = { mule: 1, cav: 1, nadier: 1, bayo: 1, raider: 1, medicE: 1, sapper: 1, rkt: 1, moto: 1, truck: 1, panzer: 1, grunt: 1, rusher: 1, drone: 1, gunner: 1, mortar: 1, turret: 1, heavy: 1, officer: 1, shield: 1, sniper: 1, pyro: 1, dozer: 1, walker: 1, gunship: 1, fuhrer: 1 };
let curGi = 0;
function makeEnemy(t, kind, foot) {
  let o;
  if (HUMAN[t]) o = makeTrooper(t, kind);
  else if (t === 'rusher') o = makeDog();
  else if (t === 'drone') o = makePlane();
  else if (t === 'turret') o = makeNest(kind);
  else if (t === 'dozer') o = makeHeavyTank();
  else if (t === 'panzer') o = makePanzer();
  else if (t === 'truck') o = makeTruck();
  else if (t === 'acar') o = makeArmCar();
  else if (t === 'arty') o = makeArty();
  else if (t === 'htrack') { o = makeHalftrack(); o.root.scale.multiplyScalar(.74); }
  else if (t === 'flak') { o = makeNest(kind); o.root.scale.multiplyScalar(1.25); }
  else if (t === 'moto') o = makeMoto(kind);
  else if (t === 'kubel') o = makeKubel(kind);
  else if (t === 'nebel') o = makeNebel();
  else if (t === 'tankette') { o = makePanzer(); o.root.scale.multiplyScalar(.7); }
  else if (t === 'walker') o = makeHalftrack();
  else if (t === 'gunship') o = makeBomber();
  else if (t === 'fuhrer') o = foot ? makeTrooper('leader') : makeMech();
  else if (t === 'general') {
    const gi = parseInt(String(kind).slice(1)) || 0, veh = ((window.CHAPS || [])[gi] || {}).veh;
    if (foot) o = makeGeneral(gi);
    else { o = veh === 'walker' ? makeHalftrack() : makeHeavyTank(); if (veh === 'walker') addCommander(o, o.parts.hull, gi, 0, 1.55, -1.6, .85); else addCommander(o, o.parts.tur, gi, -.5, .55, -.5, .8); o.flash = flashable(o.root); }
  }
  else o = makeTrooper('grunt', kind);
  o.type = t; o.shotN = 0; return o;
}
// alert marker over a soldier who is about to shoot
function animEnemy(o, e, dt, time) {
  const x = wx(e.x), z = wz(e.y);
  if (o.bs == null) o.bs = o.root.scale.x;
  if (o.kind === 'person' || o.kind === 'dog') o.root.scale.setScalar(o.bs * (e.elite ? 1.22 : 1));
  if (o.kind === 'person') {
    if (o.recoil > .9 && !o._counted) { o.shotN++; o._counted = true; } if (o.recoil < .5) o._counted = false;
    if (e.t === 'shield' && o.parts && o.parts.sh) o.parts.sh.visible = !(e.shp <= 0);
    const pose = ((e.t === 'grunt' || e.t === 'sniper' || e.t === 'pyro') && e.st === 1) ? 'aim' : (e.t === 'gunner' && e.st === 1) ? 'kneel' : (e.t === 'officer' && e.st === 1) || ((e.t === 'fuhrer' || e.t === 'general') && e.st === 5) ? 'wave' : null;
    o.root.visible = true;
    animSoldier(o, dt, { x, z, aim: e.ang || 0, moving: null, shots: o.shotN, hp: e.hp, dn: false, iframe: 0, pose });
    if ((e.t === 'fuhrer' || e.t === 'general') && e.st === 5) { const k = Math.max(0, (e._land = (e._land || 0) + dt)); o.root.position.y = Math.max(0, Math.sin(Math.min(1, k / .9) * Math.PI) * 4); }
  } else {
    o.t += dt;
    if (o.px != null) { const d = Math.hypot(x - o.px, z - o.pz) / Math.max(dt, 1e-3); o.speed += (d - o.speed) * Math.min(1, dt * 10); o.vx = x - o.px; o.vz = z - o.pz; }
    o.px = x; o.pz = z; o.root.position.set(x, 0, z);
    const P = o.parts, mv = Math.min(1, o.speed / 3), target = yawOf(e.ang || 0);
    const turn = (obj, to, k) => { let d = to - obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); obj.rotation.y += d * Math.min(1, dt * k); };
    o.recoil = Math.max(0, o.recoil - dt * 7);
    o.hurt = Math.max(o.hurt - dt * 6, e.flash > 0 ? 1 : 0);
    o.phase = (o.phase || 0) + dt * (5 + o.speed * 1.4);
    if (o.kind === 'dog') {
      turn(o.root, target, 12);
      const bark = e.st === 1, dash = e.st === 2, run = Math.max(mv, dash ? 1 : 0);
      P.legs.forEach((l, i) => l.rotation.x = Math.sin(o.phase * 1.6 + (i % 2 ? Math.PI : 0) + (i > 1 ? .8 : 0)) * .9 * run);
      P.core.position.y = .62 + Math.abs(Math.sin(o.phase * 1.6)) * .08 * run - (bark ? .08 : 0);
      P.core.rotation.x = bark ? -.25 : dash ? .12 : 0;
      P.jaw.rotation.x = bark ? Math.abs(Math.sin(o.t * 18)) * .6 : dash ? .4 : .05;
      P.head.rotation.x = bark ? -.3 : 0;
      P.tail.rotation.z = Math.sin(o.t * 14) * .6;
    } else if (o.kind === 'plane') {
      const big = P.big;
      turn(o.root, target, big ? 2.5 : 8);
      const dive = e.st === 2; o.dv = (o.dv || 0) + ((dive ? 1 : 0) - (o.dv || 0)) * Math.min(1, dt * 6);
      P.core.position.y = (big ? 5 : 2.6) + Math.sin(o.t * 2.4) * .2 - o.dv * 1.1;
      P.core.rotation.x = o.dv * .35; P.core.rotation.z = Math.sin(o.t * 1.3) * (big ? .1 : .25);
      if (P.prop) P.prop.rotation.z += dt * 40; if (P.props) P.props.forEach(p => p.rotation.z += dt * 36);
    } else if (o.kind === 'nest') {
      turn(P.head, target, 10);
      P.gp.position.z = .1 - o.recoil * .08; o.gun.flash.visible = o.recoil > .75; o.gun.light.intensity = o.gun.flash.visible ? 5 : 0;
    } else if (o.kind === 'tank') {
      if (o.speed > .3 && o.vx != null) { o.hy = Math.atan2(o.vx, o.vz); }
      if (o.hy != null) turn(P.hull, o.hy, 3);
      let d = target - P.tur.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); P.tur.rotation.y += d * Math.min(1, dt * 4);
      const tr = time * (e.st === 2 ? 8 : 1.5 + mv * 3), L = P.treadLen, n = P.tread.length / 2;
      P.tread.forEach((m, i) => m.position.z = (P.off || 0) - L / 2 + (((i % n) * (L / n) + tr) % L));
      if (P.barrel) P.barrel.position.z = 1.2 - o.recoil * .5;
      if (P.guns) P.guns.forEach((g, i) => { g.position.z = .2 - (o.recoil > .1 && (Math.floor(o.t * 30) + i) % 2 ? .25 : 0); g.rotation.x = -.35; });
      if (e.st === 1 && (e.t === 'dozer' || e.t === 'general')) o.root.position.x += Math.sin(o.t * 60) * .06;
      P.hull.rotation.x = e.st === 2 && (e.t === 'dozer' || e.t === 'general') ? -.05 : 0;
      if (P.cmd) { animSoldier(P.cmd, dt, { x: 0, z: 0, aim: Math.PI / 2, moving: false, shots: 0, hp: e.hp, dn: false, iframe: 0, pose: 'wave' }); P.cmd.root.position.copy(P.cmdPos); P.cmd.root.rotation.set(0, 0, 0); }
      o.body.position.y = mv > .1 ? Math.abs(Math.sin(o.t * 18)) * .03 : 0;
    } else if (o.kind === 'truck') {
      turn(o.root, target, 6);
      P.wheels.forEach(w => w.rotation.x += dt * o.speed * 2.2);
      o.body.position.y = o.speed > .3 ? Math.abs(Math.sin(o.t * 14)) * .05 : 0; o.body.rotation.x = e.st === 1 ? .04 : 0;
    } else if (o.kind === 'mech') {
      turn(o.root, target, 4);
      const st = Math.sin(o.t * 4); P.legL.rotation.x = st * .35; P.legR.rotation.x = -st * .35; P.hips.position.y = 2.6 + Math.abs(Math.cos(o.t * 4)) * .15;
      P.guns.forEach(g => g.rotation.z += dt * (o.recoil > .1 ? 30 : 4)); P.torso.rotation.x = -o.hurt * .1;
      animSoldier(P.pilot, dt, { x: 0, z: 0, aim: Math.PI / 2, moving: false, shots: 0, hp: e.hp, dn: false, iframe: 0, pose: 'wave' }); P.pilot.root.position.set(0, .9, -.1); P.pilot.root.rotation.y = 0;
    }
    setFlash(o.flash, o.hurt * .95, [1, 1, 1]);
  }
  // spawning: drop in from above (planes) or pop up out of a foxhole
  const sp = e.spawnT > 0 ? Math.min(1, e.spawnT / .8) : 0;
  if (e.t === 'para' && e.spawnT > 0) { o.body.position.y = e.spawnT * 9; o.spOff = o.body.position.y; o.body.scale.setScalar(1); return; }
  // move by the change in the foxhole offset only, so a body that skips the last spawn frames never stays sunk underground
  if (sp) { o.body.position.y = -sp * 2.2; o.spOff = o.body.position.y; } else if (o.spOff) { o.body.position.y -= o.spOff; o.spOff = 0; }
  if (sp) o.body.scale.setScalar(1 - sp * .5); else o.body.scale.setScalar(1);
}

// player tank
function makeTank() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); blob(root, 2.2); root.scale.setScalar(1.25);
  const green = M('#6b7d3a', { metalness: .25, roughness: .55 }), dark = M('#2a2b26', { roughness: .8 });
  const hull = pivot(body, 0, 0, 0);
  mesh(G.rbox, dark, .8, .8, 3.6, -1.3, .45, 0, hull); mesh(G.rbox, dark, .8, .8, 3.6, 1.3, .45, 0, hull);
  const tread = []; for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 6; i++) tread.push(mesh(G.box, M('#4a4c48'), .82, .1, .16, s * 1.3, .86, -1.7 + i * .6, hull));
  mesh(G.rbox, green, 2.2, .9, 3.4, 0, .85, 0, hull);
  const tur = pivot(body, 0, 1.45, -.1);
  mesh(G.sph, green, .95, .55, 1.05, 0, 0, 0, tur);
  const barrel = pivot(tur, 0, .1, .6); mesh(G.cyl, green, .16, .16, 1.9, 0, 0, .9, barrel); mesh(G.cyl, dark, .22, .22, .3, 0, 0, 1.8, barrel);
  const star = mesh(G.cyl, glow(0xffd65a), .3, .3, .02, 0, .56, 0, tur); star.rotation.x = 0; star.scale.set(.32, .32, .02); star.rotation.x = Math.PI / 2;
  const hatch = mesh(G.cyl, green, .3, .3, .1, -.3, .5, -.3, tur); hatch.rotation.x = Math.PI / 2;
  // detail: road wheels, hull MG, tools, spare track links, exhaust, a cupola .50 cal
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const w = mesh(new THREE.CylinderGeometry(1, 1, 1, 12), M('#3a3c38'), .26, .12, .26, sx * 1.72, .42, -1.3 + i * .65, hull, false); w.rotation.z = Math.PI / 2; }
  mesh(G.cyl, dark, .06, .06, .5, .55, 1.05, 1.75, hull).rotation.x = Math.PI / 2;
  mesh(G.rbox, dark, .3, .2, .18, .55, 1.05, 1.6, hull);
  for (const sx of [-1, 1]) { mesh(G.rbox, M('#5a4a30'), .1, .12, 1.3, sx * 1.12, 1.18, -.6, hull); mesh(G.cyl, M('#8a6a3a'), .05, .05, 1.1, sx * 1.12, 1.32, .5, hull).rotation.x = Math.PI / 2; }
  for (let i = 0; i < 4; i++) mesh(G.box, M('#4a4c48'), .4, .08, .18, -.55 + i * .37, 1.0, 1.72, hull, false).rotation.x = -.6;
  for (const sx of [-1, 1]) mesh(G.cyl, dark, .14, .14, .3, sx * .5, 1.05, -1.75, hull).rotation.x = Math.PI / 2;
  const cup = pivot(tur, .32, .55, -.2); mesh(G.cyl, green, .22, .22, .14, 0, 0, 0, cup).rotation.x = Math.PI / 2; mesh(G.cyl, dark, .04, .04, .7, 0, .18, .35, cup).rotation.x = Math.PI / 2; mesh(G.rbox, dark, .14, .16, .26, 0, .16, .05, cup);
  mesh(G.cap, M('#4f5a33', { roughness: .8 }), .22, .1, .3, -.6, .28, -.5, tur).rotation.z = Math.PI / 2;
  return { root, body, hull, tur, barrel, tread, t: 0, recoil: 0, lastShots: null, flash: flashable(root) };
}
function animTank(o, st, dt) {
  o.t += dt;
  o.root.position.set(st.x, 0, st.z);
  o.hull.rotation.y = yawOf(st.hull); o.tur.rotation.y = yawOf(st.aim);
  if (o.lastShots != null && st.shots !== o.lastShots) o.recoil = 1;
  o.lastShots = st.shots;
  o.recoil = Math.max(0, o.recoil - dt * 6);
  o.barrel.position.z = .6 - o.recoil * .45; o.body.rotation.x = -o.recoil * .04;
  o.tread.forEach((m, i) => m.position.z = -1.7 + (((i % 6) * .6 + (st.tread || 0) * .05) % 3.6));
  o.body.position.y = st.moving ? Math.abs(Math.sin(o.t * 20)) * .04 : 0;
}

// =====================================================================
// ROOM: ground, cover, walls, gate
// =====================================================================
let roomG = new THREE.Group(); scene.add(roomG);
let roomKey = '', gate = null, waterMats = [], groundMesh = null;
const groundCanvas = document.createElement('canvas');
const groundTex = new THREE.CanvasTexture(groundCanvas); groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 4;
// soft pillow-shaped sandbag
const BAG = (() => {
  const g = new THREE.SphereGeometry(1, 20, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const sx = Math.sign(x) * Math.pow(Math.abs(x), .55), sz = Math.sign(z) * Math.pow(Math.abs(z), .7);
    p.setXYZ(i, sx * .72, y * .27 * (1 - .3 * x * x), sz * .42);
  }
  g.computeVertexNormals(); return g;
})();
const BUSH = new THREE.IcosahedronGeometry(1, 3), SNOWCAP = new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), BARREL = new THREE.CylinderGeometry(.5, .5, 1.3, 18), RIMG = new THREE.TorusGeometry(.5, .05, 6, 20).rotateX(Math.PI / 2);
const BAGCOL = { beach: ['#cdb27a', '#bfa26a', '#d8c08a'], field: ['#b9a070', '#a89060', '#c4ab7a'], town: ['#bba77c', '#a89670', '#c7b48c'], snow: ['#d8cfb8', '#cbc2aa', '#e2dbc8'], river: ['#c2a874', '#b09866', '#cdb584'], city: ['#a8a088', '#9a927a', '#b4ac94'], bunker: ['#7d8270', '#6e7362', '#8a8f7c'] };
let roomGeos = [];
const keepGeo = new Set([BAG, BUSH, SNOWCAP, BARREL, RIMG]);
function disposeRoom() {
  for (const o of roomG.children) o.traverse(m => { if (m.isMesh && m.geometry && !keepGeo.has(m.geometry) && !Object.values(G).includes(m.geometry)) roomGeos.push(m.geometry); if (m.isMesh && m.material && m.material.userData && m.material.userData.room) m.material.dispose(); });
  for (const g of new Set(roomGeos)) g.dispose();
  roomGeos = [];
  while (roomG.children.length) roomG.remove(roomG.children[0]);
}
// light and sky for each place
const LOOK = {
  beach: { sky: '#bfe3f2', hemi: [0xffffff, 0xb8a888, 1.25], sun: [0xfff6e8, 1.75] },
  field: { sky: '#b9dcef', hemi: [0xffffff, 0x8aa070, 1.2], sun: [0xfff4dc, 1.75] },
  town: { sky: '#c9c2b6', hemi: [0xfff2e2, 0x9a8a78, 1.15], sun: [0xffe6c8, 1.6] },
  snow: { sky: '#dfeaf2', hemi: [0xeaf4ff, 0xb8c8d8, 1.3], sun: [0xf2f6ff, 1.55] },
  river: { sky: '#a9d2e6', hemi: [0xffffff, 0x90a080, 1.2], sun: [0xfff0d8, 1.7] },
  city: { sky: '#d9a878', hemi: [0xffe0c0, 0x8a6a58, 1.05], sun: [0xffbe7a, 1.75] },
  bunker: { sky: '#1a1b1e', hemi: [0xd8d0c8, 0x40383a, .8], sun: [0xffe2c0, 1.0] }
};
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const bunkerLights = [new THREE.PointLight(0xff3020, 0, 26, 1.6), new THREE.PointLight(0xff3020, 0, 26, 1.6)];
bunkerLights.forEach(l => scene.add(l));
// short flashes of light from explosions and from your own gun
const boomLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xff9a40, 0, 16, 1.8); scene.add(l); return l; }); let boomLi = 0;
const muzLight = new THREE.PointLight(0xffc870, 0, 9, 2); scene.add(muzLight);
// time of day moves through a mission: morning light early, a warm low sun by the last stage
let sunH = 40, sunX = -14;
function setLook(kind) {
  const L = LOOK[kind] || LOOK.beach, st = (typeof S !== 'undefined' && S.run && S.run.stage) || 1, dusk = kind === 'bunker' ? 0 : clamp01((st - 2.5) / 2.5), dawn = kind === 'bunker' ? 0 : st === 1 ? .5 : 0;
  hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2] * (1 - .16 * dusk);
  sun.color.setHex(L.sun[0]); sun.color.lerp(new THREE.Color(0xff9a50), .7 * dusk).lerp(new THREE.Color(0xffe0c0), .4 * dawn); sun.intensity = L.sun[1] * (1 + .12 * dusk);
  sunH = 40 - 16 * dusk - 8 * dawn; sunX = -14 - 12 * dusk + 10 * dawn;
  rim.color.setHex(0xbfe0ff).lerp(new THREE.Color(0xff8a60), .5 * dusk); rim.intensity = .7 + .4 * dusk;
  renderer.setClearColor(new THREE.Color(L.sky).lerp(new THREE.Color(0xe89a68), .5 * dusk));
  bunkerLights.forEach(l => l.intensity = kind === 'bunker' ? 3.2 : 0);
}
// rounded rectangle shape for ponds
function roundRect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2); s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
let lastKind = '';
function buildRoom(S, CH) {
  const rm = S.rm, P = CH[S.run.chap - 1], kind = P.kind || 'beach';
  const key = rm.seed + ':' + rm.g + ':' + S.run.chap + ':' + AR().W + 'x' + AR().H + ':' + (rm.ver || 0) + ':' + (rm.inv ? 'i' : rm.house ? 'h' : rm.hold ? 'd' : rm.drive ? 'r' : '');
  if (key === roomKey) return false; roomKey = key;
  disposeRoom();
  scorches.length = 0; casings.length = 0; dusts.length = 0;
  waterMats = [];
  setLook(kind);
  const AW = AR().W, AH = AR().H, hw = AW * U / 2, hh = AH * U / 2;
  // ground: smooth painted terrain (1 canvas pixel per game pixel keeps the upload small)
  if (groundCanvas.width !== AW || groundCanvas.height !== AH) { groundCanvas.width = AW; groundCanvas.height = AH; groundTex.dispose(); } // Build 36: a new size needs a fresh GPU texture, or the old one stays stretched over the map
  const g = groundCanvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
  window.paintGround(g, rm, S.run.chap);
  groundTex.needsUpdate = true;
  if (!groundMesh || groundMesh.userData.w !== AW || groundMesh.userData.h !== AH) {
    groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(AW * U, AH * U).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: groundTex, roughness: .95 }));
    groundMesh.receiveShadow = true; groundMesh.userData = { w: AW, h: AH };
    keepGeo.add(groundMesh.geometry);
  }
  roomG.add(groundMesh);
  const apron = new THREE.Mesh(G.plane, M(P.t2, { roughness: 1 })); apron.scale.set(220, 1, 220); apron.position.y = -.02; apron.receiveShadow = true; roomG.add(apron);
  const piles = [], barrels = [], wet = [], walls = [];
  for (const o of rm.obs) {
    const cx = wx(o.x + o.w / 2), cz = wz(o.y + o.h / 2);
    if (o.k === 5) { walls.push([cx, cz]); continue; }
    if (o.k === 4 && rm.drive) continue;
    if (o.k === 3) wet.push(o); else (o.k === 2 ? barrels : piles).push([cx, cz]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rnd3(rm.seed + 3), col = new THREE.Color(), e3 = new THREE.Euler();
  const inst = (geo, mat, n, fill, shadow) => {
    if (!n) return null; const im = new THREE.InstancedMesh(geo, mat, n); let i = 0;
    fill((x, y, z, sx, sy, sz, ry, c, rx, rz) => { if (i >= n) return; e3.set(rx || 0, ry || 0, rz || 0); q.setFromEuler(e3); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx || 1, sy || 1, sz || 1)); im.setMatrixAt(i, m4); if (c) im.setColorAt(i, col.set(c)); i++; });
    im.count = i; im.castShadow = shadow !== false; im.receiveShadow = true; roomG.add(im); return im;
  };
  const bc = BAGCOL[kind] || BAGCOL.beach, bag = () => bc[Math.floor(r() * 3)];
  // inside a house: a plank floor and plaster walls
  if (rm.house) {
    const fl = new THREE.Mesh(G.plane, M('#5a4430', { roughness: .9 })); fl.scale.set(AW * U, 1, AH * U); fl.position.y = .015; fl.receiveShadow = true; roomG.add(fl);
    for (let i = 0; i < 26; i++) { const ln = mesh(G.box, M('#3e2e20', { roughness: 1 }), AW * U, .01, .05, 0, .025, -AH * U / 2 + i * AH * U / 26, roomG, false); ln.receiveShadow = true; }
  }
  if (walls.length) {
    inst(G.box, M('#cfc4ae', { roughness: .85 }), walls.length, put => walls.forEach(([x, z]) => put(x, 1.35, z, 30 * U * 1.01, 2.7, 30 * U * 1.01)));
    inst(G.box, M('#6a5a48', { roughness: .8 }), walls.length, put => walls.forEach(([x, z]) => put(x, 2.75, z, 30 * U * 1.06, .14, 30 * U * 1.06)), false);
  }
  // cover: round sandbag piles (hedges in the farm fields)
  if (piles.length) {
    if (kind === 'field') {
      inst(BUSH, M('#ffffff', { roughness: .9 }), piles.length * 5, put => piles.forEach(([x, z]) => { for (let k = 0; k < 5; k++) { const a = k * 1.3 + r(), d = k ? .75 : 0, s = k ? .85 + r() * .2 : 1.2; put(x + Math.cos(a) * d, k ? .85 : 1.2, z + Math.sin(a) * d, s, s * .9, s, r() * 3, r() < .5 ? '#5a9a3a' : '#4c8a30'); } }));
    } else {
      inst(BAG, M('#ffffff', { roughness: .95 }), piles.length * 16, put => piles.forEach(([x, z]) => {
        for (let k = 0; k < 6; k++) put(x - .72 + (k % 2) * 1.44 + (r() - .5) * .06, .26, z - .96 + Math.floor(k / 2) * .96, 1, 1, 1, (r() - .5) * .12, bag());
        for (let k = 0; k < 6; k++) put(x - .96 + Math.floor(k / 2) * .96, .74, z - .72 + (k % 2) * 1.44 + (r() - .5) * .06, 1, 1, 1, Math.PI / 2 + (r() - .5) * .12, bag());
        for (let k = 0; k < 4; k++) put(x - .5 + (k % 2) * 1.0 + (r() - .5) * .08, 1.2, z - .5 + Math.floor(k / 2) * 1.0, .92, 1, .95, (r() - .5) * .3 + (k % 2 ? .1 : -.1), bag());
      }));
      if (kind === 'snow') inst(SNOWCAP, M('#ffffff', { roughness: .7 }), piles.length * 2, put => piles.forEach(([x, z]) => { put(x - .3, 1.3, z, 1.1, .32, .9); put(x + .5, 1.3, z + .3, .8, .26, .7); }));
    }
  }
  // barrel clusters where the crates used to be
  if (barrels.length) {
    const bcol = { snow: '#4a6b85', bunker: '#5a5f52', field: '#6a7a3a', river: '#6a7a3a' }[kind] || '#9a3e26';
    inst(BARREL, M('#ffffff', { roughness: .5, metalness: .3 }), barrels.length * 4, put => barrels.forEach(([x, z]) => { put(x - .55, .65, z - .45, 1, 1, 1, 0, bcol); put(x + .55, .65, z - .45, 1, 1, 1, 0, bcol); put(x, .65, z + .5, 1, 1, 1, 0, r() < .5 ? bcol : '#c2a24a'); put(x + .1, 1.55, z, 1, .9, 1, 0, '#c2a24a', Math.PI / 2, .3); }));
    inst(RIMG, M('#3a2a20', { roughness: .6 }), barrels.length * 6, put => barrels.forEach(([x, z]) => { for (const [bx, bz] of [[-.55, -.45], [.55, -.45], [0, .5]]) { put(x + bx, .3, z + bz, 1.06, 1, 1.06); put(x + bx, 1.0, z + bz, 1.06, 1, 1.06); } }), false);
  }
  // ponds: rounded water with a soft bank
  const seen = new Set();
  for (const o of wet) {
    const k0 = o.x + ',' + o.y; if (seen.has(k0)) continue;
    const grp = [o], st = [o]; seen.add(k0);
    while (st.length) { const c = st.pop(); for (const n of wet) { const kn = n.x + ',' + n.y; if (seen.has(kn)) continue; if (Math.abs(n.x - c.x) + Math.abs(n.y - c.y) <= c.w + .5) { seen.add(kn); grp.push(n); st.push(n); } } }
    const x0 = Math.min(...grp.map(c => c.x)), y0 = Math.min(...grp.map(c => c.y)), x1 = Math.max(...grp.map(c => c.x + c.w)), y1 = Math.max(...grp.map(c => c.y + c.h));
    const w = (x1 - x0) * U, h = (y1 - y0) * U, cx = wx((x0 + x1) / 2), cz = wz((y0 + y1) / 2);
    const bankG = new THREE.ShapeGeometry(roundRect(w + .7, h + .7, 1.3), 6).rotateX(-Math.PI / 2), wg = new THREE.ShapeGeometry(roundRect(w - .1, h - .1, 1.1), 6).rotateX(-Math.PI / 2);
    const bank = new THREE.Mesh(bankG, M(P.top, { roughness: 1 })); bank.position.set(cx, .025, cz); bank.receiveShadow = true; roomG.add(bank);
    const wm = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.water), roughness: .1, metalness: .05, emissive: new THREE.Color(P.water), emissiveIntensity: .25, transparent: true, opacity: .95 }); wm.userData.room = 1;
    waterMats.push(wm);
    const wmesh = new THREE.Mesh(wg, wm); wmesh.position.set(cx, .06, cz); wmesh.receiveShadow = true; roomG.add(wmesh);
  }
  capFlag = null; escObj = null; drvMineObjs = [];
  if (rm.drive) { // breakout run: steel tank traps on the road and mines half buried in it
    const steel = M('#4a4a44', { roughness: .5, metalness: .4 }), rr = rnd3(rm.seed + 9);
    for (const o of rm.obs.filter(o => o.k === 4)) { const g4 = new THREE.Group(); g4.position.set(wx(o.x + o.w / 2), 0, wz(o.y + o.h / 2)); g4.rotation.y = rr() * 3; for (let k = 0; k < 3; k++) { const b = mesh(G.box, steel, .24, 2.6, .24, 0, .95, 0, g4); b.rotation.set(k === 0 ? .8 : k === 1 ? -.8 : 0, 0, k === 2 ? .8 : 0); } roomG.add(g4); }
    const mm = M('#3c3f36', { roughness: .6, metalness: .3 }), pin = M('#b8a040', { metalness: .5, roughness: .4 });
    for (const m of (S.drv ? S.drv.mines : [])) { const g5 = new THREE.Group(); g5.position.set(wx(m.x), 0, wz(m.y)); mesh(G.cyl, mm, .55, .55, .16, 0, .06, 0, g5); mesh(G.cyl, pin, .12, .12, .14, 0, .17, 0, g5); roomG.add(g5); drvMineObjs.push(g5); }
  }
  if (S.esc) { // the US supply truck for a convoy round: olive drab with a white star
    escObj = makeTruck(); const ol = new THREE.Color('#6f766c');
    escObj.root.traverse(c => { if (c.isMesh && c.material && c.material.color && c.material.color.equals(ol)) { c.material = c.material.clone(); c.material.color.set('#5f6e36'); } });
    const star = mesh(G.cyl, glow(0xfff6e0, .9), .5, .02, .5, 0, 2.02, 1.75, escObj.parts.hull, false); star.scale.set(.5, .02, .5);
    roomG.add(escObj.root);
  }
  if (rm.inv) {
    // steel beach obstacles
    const hh4 = rm.obs.filter(o => o.k === 4), steel = M('#4a4a44', { roughness: .5, metalness: .4 });
    for (const o of hh4) { const g4 = new THREE.Group(); g4.position.set(wx(o.x + o.w / 2), 0, wz(o.y + o.h / 2)); g4.rotation.y = r() * 3; for (let k = 0; k < 3; k++) { const b = mesh(G.box, steel, .22, 2.4, .22, 0, .9, 0, g4); b.rotation.set(k === 0 ? .8 : k === 1 ? -.8 : 0, 0, k === 2 ? .8 : 0); } roomG.add(g4); }
    // landing craft in the surf
    if (rm.beach) for (const sx of [-1, 1]) {
      const lc = new THREE.Group(), gray = M('#6a7268', { roughness: .6, metalness: .2 });
      mesh(G.rbox, gray, 3.2, 1.2, 5.6, 0, .45, 0, lc); mesh(G.rbox, M('#3e4440'), 2.8, .2, 5.0, 0, .98, 0, lc, false);
      for (const ex of [-1.5, 1.5]) mesh(G.box, gray, .14, .9, 5.4, ex, 1.35, 0, lc);
      const ramp = mesh(G.box, gray, 3.0, .14, 2.0, 0, .35, 3.4, lc); ramp.rotation.x = .25;
      lc.position.set(sx * (hw - 3.6), 0, hh - 2.2); lc.rotation.y = sx * .15 + Math.PI; roomG.add(lc);
    }
    // the strong point's flag pole: the flag climbs as you capture it
    const flags = [];
    for (const pt of (rm.pts || [{ x: CXA_(), y: S.cap ? S.cap.y : 155 }])) {
      const fg = new THREE.Group(); fg.position.set(wx(pt.x), 0, wz(pt.y));
      mesh(G.cyl, M('#d8d8d0', { metalness: .5, roughness: .3 }), .09, .09, 6.2, 0, 3.1, 0, fg);
      mesh(G.sph, M('#d8b040', { metalness: .6, roughness: .3 }), .2, .2, .2, 0, 6.25, 0, fg);
      const flag = new THREE.Group(); fg.add(flag); mesh(G.box, M('#5f6e36', { roughness: .8 }), .04, 1.1, 1.7, 0, 0, .9, flag);
      mesh(G.cyl, M('#ffffff'), .28, .28, .02, .03, 0, .9, flag, false).rotation.z = Math.PI / 2;
      roomG.add(fg); flags.push(flag);
    }
    capFlag = { flag: flags[0], flags };
  }
  if (rm.hold && rm.flag) { // Hold the Line: the flag you're holding, and nothing else to start
    const fg = new THREE.Group(); fg.position.set(wx(rm.flag.x), 0, wz(rm.flag.y));
    mesh(G.cyl, M('#3a3a34', { roughness: .8 }), .7, .8, .3, 0, .15, 0, fg);
    mesh(G.cyl, M('#d8d8d0', { metalness: .5, roughness: .3 }), .09, .09, 6.2, 0, 3.1, 0, fg);
    mesh(G.sph, M('#d8b040', { metalness: .6, roughness: .3 }), .2, .2, .2, 0, 6.25, 0, fg);
    mesh(G.cyl, M('#d8b040', { roughness: .6 }), 1.5, 1.5, .03, 0, .02, 0, fg, false);
    const fl = new THREE.Group(); fl.position.y = 5.0; fg.add(fl); mesh(G.box, M('#6f8a3a', { roughness: .8 }), 2.2, 1.4, .06, 1.15, 0, 0, fl);
    mesh(G.cyl, M('#ffffff'), .38, .38, .03, 1.15, 0, .05, fl, false).rotation.x = Math.PI / 2;
    roomG.add(fg);
  }
  const sk = kind + ':' + AW + 'x' + AH;
  for (const k in staticCache) staticCache[k].group.visible = false;
  if (!staticCache[sk]) {
    const keep = roomG; roomG = new THREE.Group(); scene.add(roomG);
    buildWalls(S, P, hw, hh, kind);
    buildGate(hw, hh, kind);
    outside(S, P, hw, hh, rnd3(S.run.chap * 77 + 3), kind);
    staticCache[sk] = { group: roomG, gate };
    roomG = keep;
  }
  staticCache[sk].group.visible = true; gate = staticCache[sk].gate;
  scatterFloor(S, rm, hw, hh, kind);
  if (kind === 'bunker') { bunkerLights[0].position.set(-hw + 1.5, 3.5, -hh * .3); bunkerLights[1].position.set(hw - 1.5, 3.5, hh * .4); }
  return true;
}
const staticCache = {};
let capFlag = null, escObj = null, escDt = 0, escLast = 0, drvMineObjs = [];
const CXA_ = () => (window.__FR && window.__FR.W ? window.__FR.W / 2 : 180);
// gate posts and boom barrier
function buildGate(hw, hh, kind) {
  gate = new THREE.Group(); roomG.add(gate);
  const gz = -hh + 3.7;
  for (const s of [-1, 1]) { mesh(G.rbox, M('#4a4d44'), 1, 3.2, 1, s * 3.4, 1.6, gz, gate); mesh(G.cyl, M('#3a3d36'), .08, .08, 3.2, s * 4.4, 3.2, gz - .3, gate).rotation.x = -Math.PI / 2; mesh(G.sph, glow(kind === 'bunker' ? 0xff4030 : 0xfff1b0), .28, .2, .28, s * 4.4, 4.8, gz - .3, gate, false); mesh(G.hemi, M('#2b2e2c'), .38, .3, .38, s * 4.4, 4.85, gz - .3, gate); }
  const bar = pivot(gate, -3.0, 2.0, gz); gate.userData.bar = bar;
  for (let i = 0; i < 6; i++) mesh(G.box, M(i % 2 ? '#f2f2f2' : '#e33b2a'), 1.0, .3, .3, .5 + i * 1.0, 0, 0, bar);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(.9, 1.6, 4).rotateX(-Math.PI / 2), glow(0xffd65a, .85)); arrow.position.set(0, .5, -hh + 1.6); arrow.visible = false; gate.add(arrow); gate.userData.arrow = arrow;
}
// ---------- walls: rows of round sandbags (hedges on the farms, log fences in the snow, smooth concrete in the bunker) ----------
function buildWalls(S, P, hw, hh, kind) {
  const r = rnd3(S.rm.seed + 11), segs = [];
  const run = (x0, z0, x1, z1, step) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / step)); for (let i = 0; i < n; i++) { const t = (i + .5) / n; segs.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, len / n, x0 === x1]); } };
  const gz = -hh + 3.7, dx = 3.0, X = hw + .7, Z = hh + .7;
  const all = step => { segs.length = 0; run(-X, gz, -X, Z, step); run(X, gz, X, Z, step); run(-X, Z, X, Z, step); run(-X, gz, -dx - .5, gz, step); run(dx + .5, gz, X, gz, step); };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), e3 = new THREE.Euler();
  const place = (im, i, x, y, z, ry, sx, sy, sz, c) => { e3.set(0, ry, 0); q.setFromEuler(e3); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)); im.setMatrixAt(i, m4); if (c) im.setColorAt(i, col.set(c)); };
  if (kind === 'snow') { // log fence with snow on top
    all(1.6);
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.42, .48, 1, 12), M('#ffffff', { roughness: .9 }), segs.length * 4), tip = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 12, 8), M('#ffffff', { roughness: .8 }), segs.length * 4); let i = 0;
    for (const [x, z, L, vert] of segs) for (let k = 0; k < 4; k++) { const o = (k - 1.5) * L / 4, h = 2.4 + r() * .5, px = vert ? x : x + o, pz = vert ? z + o : z; place(im, i, px, h / 2, pz, 0, 1, h, 1, null); col.set(P.wall).offsetHSL(0, 0, (r() - .5) * .08); im.setColorAt(i, col); place(tip, i++, px, h, pz, 0, 1, .45, 1, null); }
    im.count = tip.count = i; im.castShadow = im.receiveShadow = tip.castShadow = true; roomG.add(im, tip); return;
  }
  if (kind === 'field') { // smooth hedgerow
    all(1.3);
    const leaf = new THREE.InstancedMesh(BUSH, M('#ffffff', { roughness: .9 }), segs.length * 2); let j = 0;
    for (const [x, z] of segs) for (let k = 0; k < 2; k++) { const s = 1.05 + r() * .25; place(leaf, j++, x + (r() - .5) * .5, .9 + k * .7, z + (r() - .5) * .5, r() * 3, s, s * .9, s, r() < .5 ? '#4f8a34' : '#447a2c'); }
    leaf.count = j; leaf.castShadow = leaf.receiveShadow = true; roomG.add(leaf); return;
  }
  if (kind === 'bunker') { // smooth concrete, one rounded slab per side
    const slab = (x0, z0, x1, z1) => { const w = Math.abs(x1 - x0) || 1.4, d = Math.abs(z1 - z0) || 1.4, geo = roundedBox(w, 3.2, d, .5); const m = new THREE.Mesh(geo, M(P.wall, { roughness: .8 })); m.position.set((x0 + x1) / 2, 1.6, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; roomG.add(m); };
    slab(-X, gz, -X, Z); slab(X, gz, X, Z); slab(-X, Z, X, Z); slab(-X, gz, -dx - .5, gz); slab(dx + .5, gz, X, gz);
    for (const s of [-1, 1]) { mesh(G.cyl, M('#6a6e72', { metalness: .5, roughness: .4 }), .18, .18, hh * 2, s * (hw + .1), 3.0, 0, roomG); for (let k = 0; k < 4; k++) { const z = -hh + 6 + k * (hh * 2 - 8) / 3; mesh(G.sph, glow(0xff3a2a), .22, .22, .22, s * (hw + .05), 2.6, z, roomG, false); mesh(G.hemi, M('#2b2e2c'), .3, .2, .3, s * (hw + .05), 2.75, z, roomG); } }
    return;
  }
  // everywhere else: three rows of round sandbags, staggered like a real wall
  all(1.3);
  const bc = BAGCOL[kind] || BAGCOL.beach;
  const bags = new THREE.InstancedMesh(BAG, M('#ffffff', { roughness: .95 }), segs.length * 6); let i = 0;
  for (const [x, z, L, vert] of segs) for (let row = 0; row < 3; row++) for (let side = 0; side < 2; side++) {
    if (row === 2 && side === 1) continue;
    const along = row % 2 ? L / 2 : 0, across = row === 2 ? 0 : (side - .5) * .8;
    const px = vert ? x + across : x + along, pz = vert ? z + along : z + across;
    place(bags, i++, px, .26 + row * .48, pz, (vert ? Math.PI / 2 : 0) + (r() - .5) * .14, L / 1.4, 1, 1, bc[Math.floor(r() * 3)]);
  }
  bags.count = i; bags.castShadow = bags.receiveShadow = true; roomG.add(bags);
  if (kind === 'beach' || kind === 'river') { // coiled wire along the top
    const wire = new THREE.InstancedMesh(new THREE.TorusGeometry(.32, .03, 5, 14), M('#5b5f63', { metalness: .7, roughness: .4 }), segs.length * 2); let k2 = 0;
    for (const [x, z, , vert] of segs) for (let k = 0; k < 2; k++) { const o = (k - .5) * .6; e3.set(0, vert ? 0 : Math.PI / 2, 0); q.setFromEuler(e3); m4.compose(new THREE.Vector3(vert ? x : x + o, 1.62, vert ? z + o : z), q, new THREE.Vector3(1, 1, 1)); wire.setMatrixAt(k2++, m4); }
    wire.count = k2; roomG.add(wire);
  }
}
// scenery outside the walls
function outside(S, P, hw, hh, r, kind) {
  const add = (geo, mat, x, y, z, sx, sy, sz, ry) => { const m = mesh(geo, mat, sx, sy, sz, x, y, z, roomG); if (ry) m.rotation.y = ry; return m; };
  const sideZ = () => -hh + 4 + r() * (hh * 2 - 6), side = i => (i % 2 ? 1 : -1);
  if (kind === 'beach') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3aa8d8, roughness: .2, emissive: 0x0a3a55, emissiveIntensity: .4 })); sea.position.set(0, .02, hh + 32); roomG.add(sea); waterMats.push(sea.material);
    for (let i = 0; i < 10; i++) { const x = side(i) * (hw + 3 + r() * 6), z = sideZ(); const hg = new THREE.Group(); hg.position.set(x, .8, z); hg.rotation.y = r() * 3; roomG.add(hg); for (let k = 0; k < 3; k++) { const b = mesh(G.box, M('#5a5c5a', { metalness: .4 }), .22, .22, 2.2, 0, 0, 0, hg); b.rotation.set(k === 0 ? .7 : 0, k === 1 ? .7 : 0, k === 2 ? .7 : 0); b.rotation[['x', 'y', 'z'][k]] += Math.PI / 4; } }
    const boat = new THREE.Group(); boat.position.set(-hw - 6, 0, hh + 6); boat.rotation.y = .3; roomG.add(boat);
    mesh(G.rbox, M('#6a7a5a'), 3.2, 1.4, 5.5, 0, .6, 0, boat); mesh(G.box, M('#5a6a4a'), 3.0, 1.8, .3, 0, 1.0, 2.8, boat);
  } else if (kind === 'field' || kind === 'river') {
    for (let i = 0; i < 16; i++) { const x = side(i) * (hw + 3 + r() * 7), z = sideZ(); mesh(G.cyl, M('#5a3a20'), .35, .35, 1.6, x, .8, z, roomG).rotation.x = Math.PI / 2; add(new THREE.IcosahedronGeometry(1, 1), M(i % 3 ? '#4f8a34' : '#6aa040', { roughness: .9, flatShading: true }), x, 2.4, z, 1.6 + r(), 1.4 + r() * .6, 1.6 + r()); }
    for (let i = 0; i < 4; i++) { const x = side(i) * (hw + 4 + r() * 3), z = sideZ(); const b = add(new THREE.CylinderGeometry(1, 1, 1, 16), M('#d8b860', { roughness: .95 }), x, .7, z, .8, 1.3, .8); b.rotation.z = Math.PI / 2; }
    if (kind === 'river') for (const s of [-1, 1]) { const wv = new THREE.Mesh(new THREE.PlaneGeometry(40, hh * 2 + 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(P.water), roughness: .15, emissive: new THREE.Color(P.water), emissiveIntensity: .25 })); wv.position.set(s * (hw + 26), .03, 0); roomG.add(wv); waterMats.push(wv.material); }
    if (kind === 'field') { const h = new THREE.Group(); h.position.set(hw + 9, 0, -hh * .3); roomG.add(h); mesh(G.rbox, M('#e8dcc4'), 5, 3.5, 6, 0, 1.75, 0, h); const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 4.4, 2.6, 4).rotateY(Math.PI / 4), M('#a8502e')); roof.scale.set(1, 1, 1.3); roof.position.y = 4.8; roof.castShadow = true; h.add(roof); }
  } else if (kind === 'snow') {
    for (let i = 0; i < 20; i++) { const x = side(i) * (hw + 3 + r() * 7), z = sideZ(); mesh(G.cyl, M('#5a3a20'), .3, .3, 1.2, x, .6, z, roomG).rotation.x = Math.PI / 2; for (let k = 0; k < 3; k++) { mesh(G.cone, M('#2f5a46'), 1.6 - k * .4, 1.6 - k * .4, 1.8, x, 1.6 + k * 1.1, z, roomG).rotation.x = -Math.PI / 2; mesh(G.cone, M('#ffffff'), 1.1 - k * .3, 1.1 - k * .3, .7, x, 2.1 + k * 1.1, z, roomG).rotation.x = -Math.PI / 2; } }
  } else if (kind === 'town' || kind === 'city') {
    for (let i = 0; i < (kind === 'city' ? 8 : 6); i++) {
      const s = side(i), x = s * (hw + 6 + r() * 3), z = -hh + 6 + Math.floor(i / 2) * (hh * 2 - 8) / 3, h = (kind === 'city' ? 6 : 3.5) + r() * 3;
      const hs = new THREE.Group(); hs.position.set(x, 0, z); roomG.add(hs);
      mesh(G.rbox, M(r() < .5 ? '#c8b8a0' : '#b88a6a', { roughness: .9 }), 6, h, 5, 0, h / 2, 0, hs);
      for (let k = 0; k < 6; k++) mesh(G.box, M('#2a2c30'), .1, .9, .7, -s * 3.02, 1.6 + Math.floor(k / 3) * 2.2, -1.6 + (k % 3) * 1.6, hs);
      if (kind === 'town' && r() < .6) for (let k = 0; k < 5; k++) mesh(G.box, M('#a87a5a'), .8, .4, .6, (r() - .5) * 5, h + .1, (r() - .5) * 4, hs).rotation.y = r() * 3;
    }
    for (let i = 0; i < 6; i++) { const x = side(i) * (hw + 2.5), z = sideZ(); add(new THREE.DodecahedronGeometry(.6, 0), M('#9a8a7a', { roughness: 1 }), x, .3, z, 1.2, .7, 1.2, r() * 3); }
    if (kind === 'city') for (let i = 0; i < 4; i++) { const x = side(i) * (hw + 3.2), z = sideZ(); mesh(G.cyl, M('#2a2c2e', { metalness: .5 }), .1, .1, 4, x, 2, z, roomG).rotation.x = Math.PI / 2; mesh(G.sph, glow(0xffe0a0), .3, .3, .3, x, 4.1, z, roomG, false); }
  } else if (kind === 'bunker') {
    for (let i = 0; i < 8; i++) { const x = side(i) * (hw + 2.5 + r() * 2), z = sideZ(); mesh(G.rbox, M('#6a5a40'), 1.6, 1.4, 1.6, x, .7, z, roomG).rotation.y = r() * 2; }
  }
  // the camp that is always there: barrels and a jeep
  const barrelM = M(kind === 'snow' ? '#4a6b85' : '#8a3a24', { roughness: .55, metalness: .3 });
  for (let i = 0; i < 4; i++) { const s = side(i), x = s * (hw + 2.2), z = -hh + 8 + r() * (hh * 2 - 12); for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(.5, .5, 1.3, 14), barrelM, x + (k % 2) * .9, .65, z + k * .7, 1, 1, 1); }
  if (kind !== 'bunker') {
    const j = new THREE.Group(); j.position.set(-hw - 5, 0, hh - 8); j.rotation.y = .4; roomG.add(j);
    const body = M(kind === 'snow' ? '#e2e6e9' : '#5d6b33', { roughness: .6 }), tire = M('#222', { roughness: .9 });
    mesh(G.rbox, body, 2.0, .7, 3.6, 0, .9, 0, j); mesh(G.rbox, body, 1.9, .5, 1.3, 0, 1.45, .9, j); mesh(G.box, M('#9fd0ea', { roughness: .1 }), 1.7, .5, .06, 0, 1.6, .35, j);
    mesh(G.cyl, M('#f2f2f2'), .35, .35, .02, 0, 1.26, 1.6, j);
    for (const [x, z] of [[-1, 1.2], [1, 1.2], [-1, -1.2], [1, -1.2]]) { const w = mesh(G.cyl, tire, .45, .45, .35, x, .45, z, j); w.rotation.y = Math.PI / 2; }
  }
}
// little things on the floor that don't block anything
function scatterFloor(S, rm, hw, hh, kind) {
  const r = rnd3(rm.seed + 5);
  const free = (x, z) => !rm.obs.some(o => { const ox = wx(o.x), oz = wz(o.y); return x > ox - .6 && x < ox + 3.6 && z > oz - .6 && z < oz + 3.6; });
  const rockC = { snow: '#b9c6d0', field: '#6d6a5a', town: '#9a8a7a', city: '#8a8680', bunker: '#55585c', river: '#7a7a6a' }[kind] || '#a58a5c';
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.2, 0), M(rockC, { roughness: .95 }), 60);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let n = 0;
  const many = kind === 'town' || kind === 'city' ? 40 : 18;
  for (let i = 0; i < 70 && n < many; i++) { const x = (r() - .5) * hw * 1.9, z = (r() - .5) * hh * 1.9; if (!free(x, z)) continue; q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)); const sc = .5 + r() * 1.1; m4.compose(new THREE.Vector3(x, .05, z), q, new THREE.Vector3(sc, sc * .6, sc)); rocks.setMatrixAt(n++, m4); }
  rocks.count = n; rocks.receiveShadow = true; roomG.add(rocks);
  if (kind === 'field' || kind === 'snow' || kind === 'river') {
    const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(.12, .6, 5), M(kind === 'snow' ? '#ffffff' : '#4f8a2a', { roughness: .9 }), 240); n = 0;
    for (let i = 0; i < 120; i++) { const x = (r() - .5) * hw * 1.9, z = (r() - .5) * hh * 1.9; if (!free(x, z)) continue; for (let k = 0; k < 3; k++) { q.setFromEuler(new THREE.Euler((r() - .5) * .6, 0, (r() - .5) * .6)); m4.compose(new THREE.Vector3(x + (r() - .5) * .3, .25, z + (r() - .5) * .3), q, new THREE.Vector3(1, kind === 'snow' ? .5 : 1 + r() * .6, 1)); if (n < 240) tuft.setMatrixAt(n++, m4); } }
    tuft.count = n; roomG.add(tuft);
  }
  if (false) { // (craters removed: they read as rings)
    const cr = new THREE.InstancedMesh(new THREE.TorusGeometry(1, .28, 6, 16).rotateX(Math.PI / 2), M(kind === 'beach' ? '#b89a62' : '#6a5a48', { roughness: 1 }), 6); n = 0;
    for (let i = 0; i < 12 && n < 3; i++) { const x = (r() - .5) * hw * 1.7, z = (r() - .5) * hh * 1.6; if (!free(x, z) || !free(x + 1, z + 1)) continue; m4.compose(new THREE.Vector3(x, .02, z), q.identity(), new THREE.Vector3(1, .35, 1)); cr.setMatrixAt(n++, m4); }
    cr.count = n; cr.receiveShadow = true; roomG.add(cr);
  }
  const brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(.04, .04, .16, 6), M('#d4a52a', { metalness: .8, roughness: .3 }), 80); n = 0;
  for (let i = 0; i < 20; i++) { const x = (r() - .5) * hw * 1.9, z = (r() - .5) * hh * 1.9; q.setFromEuler(new THREE.Euler(Math.PI / 2, r() * 3, 0)); m4.compose(new THREE.Vector3(x, .05, z), q, new THREE.Vector3(1, 1, 1)); brass.setMatrixAt(n++, m4); }
  brass.count = n; roomG.add(brass);
}
function rnd3(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// =====================================================================
// PROJECTILES AND EFFECTS (instanced, one draw call per kind)
// =====================================================================
function pool(geo, mat, max) { const im = new THREE.InstancedMesh(geo, mat, max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; scene.add(im); return im; }
const P_BUL = pool(new THREE.CapsuleGeometry(.07, .45, 3, 6).rotateX(Math.PI / 2), glow(0xfff2b0), 500);
const P_PEL = pool(new THREE.SphereGeometry(.12, 8, 6), glow(0xffe58a), 500);
const P_ROCK = pool(new THREE.CapsuleGeometry(.15, .55, 4, 8).rotateX(Math.PI / 2), M('#4f5a33', { emissive: 0x111100 }), 80);
const P_FLAME = pool(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7, depthWrite: false, toneMapped: false }), 600);
P_FLAME.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
const P_EB0 = pool(new THREE.SphereGeometry(.34, 12, 8), glow(0xffa42b), 400);
const P_EB1 = pool(new THREE.SphereGeometry(.5, 12, 8), glow(0xff4d3a), 200);
const P_EB2 = pool(new THREE.CapsuleGeometry(.14, .6, 4, 8).rotateX(Math.PI / 2), M('#e6e6e6', { emissive: 0x332211 }), 100);
const P_EBH = pool(new THREE.SphereGeometry(.62, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: .35, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 600);
const P_SPARK = pool(new THREE.BoxGeometry(.12, .12, .12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 500);
P_SPARK.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(500 * 3), 3);
const P_SCRAP = pool(new THREE.BoxGeometry(.28, .14, .2), M('#7d838b', { metalness: .5, roughness: .4 }), 400);
const P_BOOM = pool(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, toneMapped: false }), 80);
P_BOOM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
const P_SMOKE = pool(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8a8a8a, transparent: true, opacity: .35, depthWrite: false, roughness: 1 }), 300);
const P_GREN = pool(new THREE.SphereGeometry(.28, 10, 8), M('#4e5a2e'), 40);
const P_SHELL = pool(new THREE.SphereGeometry(.32, 10, 8), M('#2b2d2a', { metalness: .5 }), 60);
const P_SHOCK = pool(G.ring, glow(0xffd08a, .45), 30);
const P_HZ = pool(G.ring, glow(0xff3b2f, .9), 60), P_HZF = pool(G.disc, glow(0xff3b2f, .22), 60), P_HZK = pool(G.disc, glow(0xff3b2f, .3), 60);
const P_ORB = pool(new THREE.OctahedronGeometry(.45, 0), M('#d6d9de', { metalness: .7, roughness: .25 }), 40);
const P_ELITE = pool(G.ring, glow(0xffc23a, .95), 40);
const P_RV = pool(G.ring, glow(0x6fdc4e, .95), 12);
const P_CAP = pool(G.ring, glow(0xffffff, .9), 4), P_CAPF = pool(G.disc, glow(0xffffff, .22), 2);
const P_WX = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, depthWrite: false, toneMapped: false }), 220);
P_WX.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(220 * 3), 3);
const P_SLASH = pool(new THREE.BoxGeometry(.7, .08, .22), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, depthWrite: false, toneMapped: false }), 120);
const P_DRONE = pool(new THREE.SphereGeometry(.38, 12, 8), M('#7fb0d6', { metalness: .4, roughness: .3 }), 20);
const P_SHIELD = pool(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: .22, depthWrite: false, toneMapped: false }), 8);
const P_DROP = pool(roundedBox(1.1, .9, 1.1, .12), M('#6b7d3a', { emissive: 0x332200 }), 20);
const P_LANE = pool(G.plane, glow(0xff3b2f, .28), 20);
const P_MARK = pool(G.ring, glow(0xff3b2f, .8), 40);
const P_WIRE = pool(new THREE.BoxGeometry(.06, .5, 1.5), M('#5a5a55', { metalness: .5, roughness: .5 }), 120), P_MINE = pool(new THREE.CylinderGeometry(.55, .55, .16, 14), M('#3d3d36', { metalness: .4 }), 24);
const P_PRL = pool(G.plane, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .16, depthWrite: false }), 30), P_PRE = pool(G.plane, glow(0xff5a3a, .35), 60);
const P_CONE = pool(new THREE.CircleGeometry(1, 18, -.62, 1.24).rotateX(-Math.PI / 2), glow(0xffffff, .26), 60); P_CONE.setColorAt(0, new THREE.Color(1, 1, 1));
const P_SPOT = pool(G.disc, glow(0xfff0a8, .38), 24), P_SPOTR = pool(G.ring, glow(0xfff6c8, .7), 24), P_BEAM = pool(G.plane, glow(0xfff0a8, .26), 60);
const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), vv = new THREE.Vector3(), ss = new THREE.Vector3(), ee = new THREE.Euler(), cc = new THREE.Color();
function put(im, x, y, z, s, yaw, sx, sz, color, pitch) {
  if (im.count >= im.instanceMatrix.count) return;
  ee.set(pitch || 0, yaw || 0, 0, 'YXZ'); qq.setFromEuler(ee); vv.set(x, y, z); ss.set(sx != null ? sx : s, s, sz != null ? sz : s);
  mm.compose(vv, qq, ss); im.setMatrixAt(im.count, mm);
  if (color && im.instanceColor) { cc.set(color); im.setColorAt(im.count, cc); }
  im.count++;
}
const P_CASE = pool(new THREE.CylinderGeometry(.05, .05, .18, 6).rotateX(Math.PI / 2), M('#e0b43a', { metalness: .8, roughness: .3 }), 200);
const P_DUST = pool(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd8c49a, transparent: true, opacity: .4, depthWrite: false, roughness: 1 }), 200);
const P_SCORCH = pool(G.disc, new THREE.MeshBasicMaterial({ color: 0x1b1612, transparent: true, opacity: .38, depthWrite: false }), 60);
const P_MUZ = pool(new THREE.OctahedronGeometry(1, 0), glow(0xffe08a, .9), 60);
const P_COIN = pool(new THREE.CylinderGeometry(.32, .32, .08, 16).rotateX(Math.PI / 2), M('#ffcc33', { metalness: .7, roughness: .25, emissive: 0x332200 }), 130);
const P_ALERT = pool(new THREE.CapsuleGeometry(.12, .4, 3, 8), glow(0xff3b2f), 30), P_ALERTD = pool(new THREE.SphereGeometry(.14, 8, 6), glow(0xff3b2f), 30);
const ALL_POOLS = [P_CONE, P_WIRE, P_MINE, P_PRL, P_PRE, P_SPOT, P_SPOTR, P_BEAM, P_SHOCK, P_COIN, P_ALERT, P_ALERTD, P_CASE, P_DUST, P_SCORCH, P_MUZ, P_BUL, P_PEL, P_ROCK, P_FLAME, P_EB0, P_EB1, P_EB2, P_EBH, P_SPARK, P_SCRAP, P_BOOM, P_SMOKE, P_GREN, P_SHELL, P_HZ, P_HZF, P_HZK, P_ORB, P_ELITE, P_RV, P_CAP, P_CAPF, P_WX, P_SLASH, P_DRONE, P_SHIELD, P_DROP, P_LANE, P_MARK];

// guns you pick up during a run show on the soldier. The first extra gun goes in the free hand
// (double guns always do); any others ride on the back (sniper) or over the shoulder (launcher).
function extraGuns(o, u, wp) {
  const X = o.extra || (o.extra = {});
  const want = { sniper: !!u.sniper, launcher: !!u.launcher, dual: !!u.dual };
  if (!o.extraOrder) o.extraOrder = [];
  for (const k in want) { const i = o.extraOrder.indexOf(k); if (want[k] && i < 0) o.extraOrder.push(k); else if (!want[k] && i >= 0) o.extraOrder.splice(i, 1); }
  const handK = want.dual ? 'dual' : o.extraOrder[0] || null;
  for (const k in want) {
    if (want[k] && !X[k]) {
      const W = window.WEAPONS || {}, model = k === 'sniper' ? 'sniper' : k === 'launcher' ? 'bazooka' : ((W[wp] || {}).model || 'rifle');
      const holder = new THREE.Group(); o.torso.add(holder);
      const gun = makeGun(model, holder); gun.flash.visible = false; holder.userData.gun = gun;
      holder.traverse(c => { if (c.isMesh) c.castShadow = true; });
      X[k] = holder;
    }
    const h = X[k]; if (!h) continue;
    const mode = k === handK ? 'hand' : 'back';
    if (h.userData.mode !== mode) {
      h.userData.mode = mode;
      if (mode === 'hand') {
        if (k === 'launcher') { h.position.set(-.34, .66, -.04); h.rotation.set(-.08, 0, 0); h.scale.setScalar(.8); }
        else { h.position.set(-.46, .06, .34); h.rotation.set(0, .06, 0); h.scale.setScalar(k === 'sniper' ? .78 : .9); }
      } else if (k === 'sniper') { h.position.set(.05, .32, -.4); h.rotation.set(-1.15, 0, .75); h.scale.setScalar(.9); }
      else if (k === 'launcher') { h.position.set(.34, .66, -.12); h.rotation.set(-.12, 0, 0); h.scale.setScalar(.85); }
      else { h.position.set(-.46, .06, .34); h.rotation.set(0, .06, 0); h.scale.setScalar(.9); }
      h.userData.z0 = h.position.z;
    }
    h.visible = want[k] && !o.dead;
  }
  const H = handK && X[handK];
  o.offGun = H && H.visible ? H.userData.gun : null;
  if (H && H.userData.mode === 'hand') H.position.z = H.userData.z0 - o.recoil * .1;
}
// every upgrade you pick adds a little something to your soldier, by its kind:
// gun pouches, armor pads and plates, grenades, knives, binoculars, shell belts, a radio, sleeve stripes, gold stars
function upgradeLook(o, code) {
  if (o.upgCode === code || !o.torso) return; o.upgCode = code;
  for (const k of ['upgG', 'upgL', 'upgA', 'upgR']) if (o[k] && o[k].parent) o[k].parent.remove(o[k]);
  const g = new THREE.Group(), lg = new THREE.Group(); o.torso.add(g); (o.legR || o.torso).add(lg); o.upgG = g; o.upgL = lg;
  const n = i => (code >> (i * 2)) & 3, [gun, tank, boom, melee, long, close, sup, gen, combo] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(n);
  const pouch = M('#4a4436', { roughness: .8 }), pad = M('#4a5038', { roughness: .6 }), olive = M('#5f6e36', { roughness: .6 }), steel = M('#9aa3ab', { metalness: .7, roughness: .3 }), leather = M('#4a3220', { roughness: .8 }), brass = M('#d8b040', { metalness: .7, roughness: .3 });
  for (let i = 0; i < gun; i++) mesh(G.rbox, pouch, .13, .14, .09, [-.3, .3, -.06][i], .1, .3, g, false);
  if (tank >= 1) { const p1 = mesh(G.sph, pad, .25, .15, .25, -.44, .63, 0, g, false); p1.rotation.z = .35; }
  if (tank >= 2) { const p2 = mesh(G.sph, pad, .25, .15, .25, .44, .63, 0, g, false); p2.rotation.z = -.35; }
  if (tank >= 3) mesh(roundedBox(1, 1, 1, .25), pad, .6, .34, .08, 0, .36, .31, g, false);
  for (let i = 0; i < boom; i++) { const [x, y] = [[.22, .46], [.1, .34], [.26, .26]][i]; mesh(G.sph, olive, .1, .12, .1, x, y, .33, g, false); mesh(G.box, steel, .03, .06, .03, x + .04, y + .08, .33, g, false); }
  if (melee >= 1) { mesh(G.rbox, leather, .07, .26, .05, .12, -.14, .06, lg, false); mesh(G.box, steel, .03, .1, .02, .12, .03, .06, lg, false); }
  if (melee >= 2) { const kn = mesh(G.rbox, leather, .06, .24, .04, -.22, .44, .32, g, false); kn.rotation.z = -.5; }
  if (melee >= 3) { const hx = pivot(g, .2, .35, -.33); hx.rotation.z = .5; mesh(G.box, M('#7a5a36'), .05, .5, .05, 0, 0, 0, hx, false); mesh(G.box, steel, .16, .1, .03, .05, .23, 0, hx, false); }
  if (long >= 1) for (const sx of [-1, 1]) mesh(G.cyl, M('#2a2a26'), .06, .06, .14, sx * .06, .47, .34, g, false).rotation.x = Math.PI / 2;
  if (long >= 2) mesh(G.rbox, pouch, .2, .12, .1, .28, .02, .2, g, false);
  if (long >= 3) for (let i = 0; i < 6; i++) { const a = -1.2 + i * .48, st = mesh(G.box, M(i % 2 ? '#4e6a2a' : '#6b7a3a', { roughness: 1 }), .06, .3, .03, Math.cos(a) * .4, .62, Math.sin(a) * .2 - .05, g, false); st.rotation.z = Math.cos(a) * .4; }
  for (let i = 0; i < close; i++) { const b = pivot(g, 0, .34, .32 + i * .01); b.rotation.z = i === 1 ? .75 : -.75; mesh(G.box, M('#6b5a3a'), .08, .8, .03, 0, 0, 0, b, false); for (let k = -3; k <= 3; k++) mesh(G.box, M(i === 2 ? '#b04030' : '#c8a040'), .1, .05, .05, 0, k * .1, .02, b, false); if (i === 2) b.position.y = .12; }
  if (sup >= 1) { mesh(G.rbox, olive, .3, .34, .16, -.2, .35, -.36, g, false); mesh(G.cyl, M('#2a2a26'), .015, .015, .8, -.3, .9, -.38, g, false); }
  if (sup >= 2) mesh(G.rbox, M('#c84a2a'), .1, .18, .08, .4, .02, .1, g, false);
  if (sup >= 3) for (const sx of [-1, 1]) mesh(G.cyl, M('#8a8a80'), .06, .06, .18, .18 * sx, .3, -.42, g, false);
  for (let i = 0; i < gen; i++) { const c = pivot(g, -.47, .5 - i * .07, .02); c.rotation.y = Math.PI / 2; for (const sx of [-1, 1]) { const s = mesh(G.box, brass, .1, .025, .02, sx * .04, 0, 0, c, false); s.rotation.z = sx * .6; } }
  for (let i = 0; i < combo; i++) mesh(G.cyl, brass, .07, .07, .02, -.26 + i * .1, .5, .31, g, false).rotation.x = Math.PI / 2;
  // Build 27: every upgrade you take adds a colored band on the left arm (up to 6), and a glow ring builds under your feet
  const tot = (code >> 18) & 63; if (!tot) return;
  const TC = ['#d8b040', '#6f9a3e', '#e0642e', '#b8c2cc', '#4f86d8', '#d8452e', '#f2ead2', '#a08a5a', '#ffd84a'], pres = [];
  for (let i = 0; i < 9; i++) for (let k = 0; k < n(i); k++) pres.push(i);
  if (o.armL) { const ag = new THREE.Group(); o.armL.add(ag); o.upgA = ag;
    for (let i = 0; i < Math.min(6, tot); i++) { const c = TC[pres.length ? pres[i % pres.length] : 7]; const b = mesh(G.torus, M(c, { metalness: .4, roughness: .35, emissive: new THREE.Color(c).multiplyScalar(.3) }), .115, .115, .1, 0, -.1 - i * .085, 0, ag, false); b.rotation.x = Math.PI / 2; } }
  if (tot >= 4 && o.root) { const rg = new THREE.Group(); o.root.add(rg); o.upgR = rg; const lv = tot >= 14 ? 3 : tot >= 9 ? 2 : 1, col = lv === 3 ? '#ffd84a' : lv === 2 ? '#7fd4ff' : '#9fe07a';
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35 + lv * .12, depthWrite: false, side: THREE.DoubleSide });
    for (let k = 0; k < lv; k++) { const r = new THREE.Mesh(G.ring, mat); r.rotation.x = -Math.PI / 2; r.position.y = .04 + k * .01; r.scale.setScalar(.72 + k * .16); rg.add(r); } }
}
// weather for each place: snow, rain, blowing sand, drifting seeds, ash and embers, dust
const WX = { snow: { n: 170, c: '#ffffff', v: 2.2, drift: .9, s: .13, sy: 1 }, river: { n: 200, c: '#bcd6ef', v: 26, drift: 1.5, s: .9, sx: .035, sz: .035 }, beach: { n: 90, c: '#f2dcae', v: .5, drift: 3.5, s: .07, sy: 1 },
  field: { n: 60, c: '#fff8d8', v: .45, drift: 1.6, s: .09, sy: 1 }, town: { n: 90, c: '#ff8a3a', v: -1.3, drift: .9, s: .08, sy: 1, glow: 1 }, city: { n: 110, c: '#b9b2aa', v: 1.1, drift: 1.1, s: .1, sy: 1 }, bunker: { n: 70, c: '#d8c8a8', v: .7, drift: .4, s: .06, sy: 1 } };
let wxKind = null, wxP = [];
function weather(kind, dt) {
  const cfg = WX[kind]; if (!cfg || perf.level >= 2) return;
  const A = AR(), x0 = wx(0), x1 = wx(A.W), z0 = wz(0) - 4, z1 = wz(A.H);
  if (wxKind !== kind || wxP.length !== cfg.n) { wxKind = kind; wxP = []; for (let i = 0; i < cfg.n; i++) wxP.push({ x: x0 + Math.random() * (x1 - x0), y: Math.random() * 9, z: z0 + Math.random() * (z1 - z0), ph: Math.random() * 6.3 }); }
  const t = performance.now() / 1000;
  for (const q of wxP) {
    q.y -= cfg.v * dt; q.x += Math.sin(t * .7 + q.ph) * cfg.drift * dt * (kind === 'beach' ? 1 : .5) + (kind === 'beach' ? cfg.drift * dt * .6 : 0);
    if (q.y < 0) { q.y = 9; q.x = x0 + Math.random() * (x1 - x0); q.z = z0 + Math.random() * (z1 - z0); }
    if (q.y > 9) { q.y = 0; q.x = x0 + Math.random() * (x1 - x0); q.z = z0 + Math.random() * (z1 - z0); }
    if (q.x > x1) q.x = x0; if (q.x < x0) q.x = x1;
    const tw = cfg.glow ? (.6 + .4 * Math.sin(t * 8 + q.ph)) : 1;
    put(P_WX, q.x, q.y, q.z, cfg.s * tw, q.ph, cfg.sx != null ? cfg.sx : cfg.s * tw, cfg.sz != null ? cfg.sz : cfg.s * tw, cfg.c);
  }
}
// broken robot pieces flying apart when a robot dies
const wrecks = [], casings = [], dusts = [], scorches = [], muzzles = [], seenBoom = new WeakSet();
function ejectCasing(o) {
  if (o.cls === 'rocket' || o.cls === 'flame' || casings.length > 180) return;
  const a = o.root.rotation.y, rx = Math.cos(a), rz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
  const p = o.root.position;
  casings.push({ x: p.x + rx * .4 + fx * .5, y: 1.5, z: p.z + rz * .4 + fz * .5, vx: rx * (2 + Math.random() * 1.5) - fx, vy: 3 + Math.random() * 2, vz: rz * (2 + Math.random() * 1.5) - fz, r: Math.random() * 6, t: 0 });
}
function updateBits(dt) {
  for (let i = casings.length - 1; i >= 0; i--) { const c = casings[i]; c.t += dt; c.vy -= 20 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 14; if (c.y < .05) { c.y = .05; c.vy *= -.35; c.vx *= .5; c.vz *= .5; } if (c.t > 1.4) casings.splice(i, 1); }
  for (let i = dusts.length - 1; i >= 0; i--) { const d = dusts[i]; d.t += dt; if (d.t > .55) dusts.splice(i, 1); }
  for (let i = muzzles.length - 1; i >= 0; i--) { muzzles[i].t += dt; if (muzzles[i].t > .07) muzzles.splice(i, 1); }
}
function wreck(o) {
  const parts = [];
  o.root.updateMatrixWorld(true);
  o.root.traverse(m => { if (m.isMesh && m.material !== blobMat && m.geometry !== G.plane) parts.push(m); });
  const ox = o.root.position.x, oz = o.root.position.z, list = [];
  for (const m of parts.slice(0, 24)) {
    const wpos = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
    m.matrixWorld.decompose(wpos, wq, ws);
    const p = new THREE.Mesh(m.geometry, m.material); p.position.copy(wpos); p.quaternion.copy(wq); p.scale.copy(ws); p.castShadow = true;
    const a = Math.atan2(wpos.z - oz, wpos.x - ox) + (Math.random() - .5);
    p.userData.v = new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 5), 4 + Math.random() * 6, Math.sin(a) * (2 + Math.random() * 5));
    p.userData.w = new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
    scene.add(p); list.push(p);
  }
  scene.remove(o.root);
  for (const m of o.flash) m.emissive.setRGB(.6, .25, .05);
  wrecks.push({ list, t: 0, o });
}
const fallers = [];
function updateFallers(dt) {
  for (let i = fallers.length - 1; i >= 0; i--) {
    const f = fallers[i], o = f.o; f.t += dt;
    const k = Math.min(1, f.t / .35);
    o.body.rotation.x = -k * 1.5; o.body.position.y = k * .2;
    if (f.t > .55) o.root.position.y -= dt * 2.5;
    if (f.t === dt) setFlash(o.flash, .6, [1, 1, 1]); else setFlash(o.flash, 0, [1, 1, 1]);
    if (f.t > 1.0) { giveBack(o); fallers.splice(i, 1); }
  }
}
function updateWrecks(dt) {
  for (let i = wrecks.length - 1; i >= 0; i--) {
    const w = wrecks[i]; w.t += dt;
    for (const p of w.list) {
      const v = p.userData.v; v.y -= 22 * dt; p.position.addScaledVector(v, dt);
      if (p.position.y < .1) { p.position.y = .1; v.y *= -.3; v.x *= .6; v.z *= .6; }
      p.rotation.x += p.userData.w.x * dt; p.rotation.y += p.userData.w.y * dt;
      if (w.t > 1.1) p.scale.multiplyScalar(1 - dt * 6);
    }
    if (w.t > 1.5) { w.list.forEach(p => scene.remove(p)); wrecks.splice(i, 1); if (w.o) giveBack(w.o); }
  }
}

// =====================================================================
// CAMERA: angled top-down view that fits the whole room in the play area
// =====================================================================
// follow camera like the genre: the room's width fills the screen and the view scrolls with you
let VISW = 25; // how many units of floor fit across the screen
let camFit = { key: '', dist: 50, tilt: .98, lz: 0, lo: -20, hi: 20 };
const tmpV = new THREE.Vector3();
function placeCam(lookZ, lookX) { const c = camFit, x = lookX || 0; camera.position.set(x, Math.sin(c.tilt) * c.dist, lookZ + Math.cos(c.tilt) * c.dist); camera.lookAt(x, 0, lookZ); camera.updateMatrixWorld(); }
function screenY(x, y, z, V) { tmpV.set(x, y, z).project(camera); return (1 - tmpV.y) / 2 * V.ch; }
function screenX(x, y, z, V) { tmpV.set(x, y, z).project(camera); return (tmpV.x + 1) / 2 * V.cw; }
function fitCamera(V) {
  const key = V.cw + 'x' + V.ch + ':' + V.oy + ':' + AR().W + 'x' + AR().H + (AR().big ? 'b' : '');
  VISW = AR().big ? 27 : 25 * Math.sqrt(AR().W / 360); // a massive field keeps the normal zoom and scrolls both ways
  if (camFit.key === key) return; camFit.key = key;
  renderer.setSize(V.cw, V.ch, false);
  camera.aspect = V.cw / V.ch; camera.fov = 40; camera.updateProjectionMatrix();
  // distance: the arena's side walls just fit the screen width at the player's depth
  let lo = 10, hi = 200;
  for (let i = 0; i < 30; i++) { camFit.dist = (lo + hi) / 2; placeCam(0); const w = screenX(VISW / 2, 0, 6, V) - screenX(-VISW / 2, 0, 6, V); if (w > V.cw) lo = camFit.dist; else hi = camFit.dist; }
  // how far the view can scroll: keep the top wall below the HUD and the bottom wall at the screen bottom
  const top = V.oy - 4, bot = V.ch - (V.sab || 0);
  const span = AR().H * U / 2 + 40;
  let a = -span, b = span;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; placeCam(m); if (screenY(0, 2.4, -AR().H * U / 2 + 3, V) > top) a = m; else b = m; }
  camFit.lo = (a + b) / 2;
  a = -span; b = span;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; placeCam(m); if (screenY(0, 0, AR().H * U / 2 + 1.5, V) > bot) a = m; else b = m; }
  camFit.hi = (a + b) / 2;
  if (camFit.hi < camFit.lo) camFit.lo = camFit.hi = (camFit.lo + camFit.hi) / 2;
  camFit.xr = Math.max(0, AR().W * U / 2 + .9 - VISW / 2 - .5);
  camFit.snap = camFit.snapX = true;
}
const proj = new THREE.Vector3();
R3D.toScreen = (x, y, h, V) => { proj.set(wx(x), h || 0, wz(y)).project(camera); return [(proj.x + 1) / 2 * V.cw, (1 - proj.y) / 2 * V.ch]; };

// =====================================================================
// FRAME
// =====================================================================
const actors = new Map();   // key -> {o, kind, seen}
window.R3D_ACTORS = actors;
let lastT = performance.now(), lastEbId = 0;
function makeCrate() { // power-up box: a wooden crate with gold straps and a glowing star on top
  const root = new THREE.Group();
  mesh(G.rbox, M('#9a7444', { roughness: .8 }), 1.6, 1.6, 1.6, 0, .8, 0, root);
  for (const r of [0, Math.PI / 2]) { const b = mesh(G.box, M('#ffd65a', { metalness: .6, roughness: .3 }), 1.66, 1.66, .26, 0, .8, 0, root); b.rotation.y = r; }
  const st = mesh(G.sph, glow(0xfff0a0), .32, .32, .32, 0, 2.0, 0, root, false);
  return { root };
}
function getActor(key, make) { let a = actors.get(key); if (!a) { a = { o: make(), seen: 0 }; scene.add(a.o.root); actors.set(key, a); } return a; }
let frameNo = 0;
// drop to lighter settings if the phone can't keep up
const perf = { n: 0, acc: 0, level: 0 };
function adapt(ms) {
  if (ms > 200) return; perf.n++; perf.acc += ms;
  if (perf.n < 90) return;
  const avg = perf.acc / perf.n; perf.n = 0; perf.acc = 0;
  if (avg > 24 && perf.level < 2) {
    perf.level++;
    renderer.setPixelRatio(perf.level === 1 ? Math.min(1.5, window.devicePixelRatio || 1) : 1);
    if (perf.level === 2) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } renderer.shadowMap.type = THREE.PCFShadowMap; }
    camFit.key = '';
  }
}
R3D.frame = (S, V, CH, EN) => {
  frameNo++;
  const now = performance.now(), dt = Math.min(.05, (now - lastT) / 1000); adapt(now - lastT); lastT = now;
  fitCamera(V);
  const tb0 = performance.now();
  curGi = S.run.chap - 1;
  if (buildRoom(S, CH)) { warmUp((CH[S.run.chap - 1] || {}).kind); R3D.tBuild = performance.now() - tb0; prewarm(S, (CH[S.run.chap - 1] || {}).kind); camFit.snap = camFit.snapX = true; }
  workQueue();
  // camera shake
  const sh = S.shake || 0, me = S.me;
  const want = Math.max(camFit.lo, Math.min(camFit.hi, (me ? wz(me.y) : 20) - 4));
  camFit.lz = camFit.snap || S.fade > .8 ? want : camFit.lz + (want - camFit.lz) * Math.min(1, dt * 5); camFit.snap = false;
  const wantX = Math.max(-camFit.xr, Math.min(camFit.xr, me ? wx(me.x) * (AR().big ? 1 : .8) : 0));
  camFit.lx = camFit.snapX || S.fade > .8 ? wantX : (camFit.lx || 0) + (wantX - (camFit.lx || 0)) * Math.min(1, dt * 5); camFit.snapX = false;
  placeCam(camFit.lz, camFit.lx);
  if (sh) { camera.position.x += (Math.random() - .5) * sh * .05; camera.position.z += (Math.random() - .5) * sh * .05; }
  sun.position.set(camFit.lx + sunX, sunH, camFit.lz + 18); sun.target.position.set(camFit.lx, 0, camFit.lz); sun.target.updateMatrixWorld();
  // gate
  if (gate) { const bar = gate.userData.bar; bar.rotation.z += ((S.doorOpen ? 1.35 : 0) - bar.rotation.z) * Math.min(1, dt * 5); gate.userData.arrow.visible = S.doorOpen; gate.userData.arrow.position.y = .5 + Math.abs(Math.sin(S.time * 4)) * .5; }
  for (const m of waterMats) m.opacity = .86 + Math.sin(S.time * 2) * .05;
  // players
  const live = new Set();
  const players = [];
  if (S.me) players.push(['me', S.me, true]);
  for (const m of S.mates.values()) if (m.inGame && m.x != null) players.push(['m' + m.peer, m, false]);
  for (const [k, p, mine] of players) {
    const tank = p.tankT > 0 && !p.dn;
    if (tank && p.veh === 'run') {
      const a = getActor(k + ':run', makeRunTruck); live.add(k + ':run'); const D = S.drv || {};
      animRun(a.o, { x: wx(p.x), z: wz(p.y), h: mine ? p.hull : p.aim, moving: mine ? p.moving : true, npc: typeof drvNpc === 'function' && drvNpc(), npcA: D.npcA || -Math.PI / 2, shots: D.npcShots || 0, seat: typeof drvRiders === 'function' ? drvRiders().length : 0 }, dt);
    } else if (tank && p.veh === 'jeep') {
      const a = getActor(k + ':jeep', makeJeep); live.add(k + ':jeep');
      animJeep(a.o, { x: wx(p.x), z: wz(p.y), hull: p.hull != null ? p.hull : p.aim, aim: p.aim, shots: p.shots, moving: mine ? p.moving : true, tread: p.tread != null ? p.tread : p.walk * 6 }, dt);
    } else if (tank) {
      const a = getActor(k + ':tank', makeTank); live.add(k + ':tank');
      animTank(a.o, { x: wx(p.x), z: wz(p.y), hull: p.hull != null ? p.hull : p.aim, aim: p.aim, shots: p.shots, moving: p.moving, tread: p.tread != null ? p.tread : p.walk * 6 }, dt);
    } else {
      const lk = mine ? (window.myLook ? window.myLook() : 0) : (p.look | 0);
      const gk = mine ? (window.myGear ? window.myGear() : 0) : (p.gear | 0);
      const cu = mine ? (window.myCust ? window.myCust(p.cls) : 0) : (p.cust | 0);
      const wpv = p.ride ? 'bar' : p.wp, k2 = k + ':' + p.cls + ':' + (wpv || '') + ':' + lk + ':' + gk + ':' + cu, a = getActor(k2, () => makeSoldier(p.cls, wpv, lk, gk, cu)); live.add(k2);
      animSoldier(a.o, dt, { x: wx(p.x), z: wz(p.y), aim: p.aim, moving: mine ? p.moving : null, shots: p.shots, hp: p.hp, dn: p.dn, iframe: mine ? p.iframe : 0 });
      const jail = !!(S.pr && !S.pr.done && S.phase === 'fight');
      if (!jail) extraGuns(a.o, p.up || {}, p.wp); upgradeLook(a.o, p.upc | 0); if (a.o.baseS == null) a.o.baseS = a.o.root.scale.x; a.o.root.scale.setScalar(a.o.baseS * (p.up && p.up.giantx ? 1.3 : 1));
      if (a.o.gunMount) a.o.gunMount.visible = !jail; if (a.o.extra) for (const kx in a.o.extra) if (a.o.extra[kx] && a.o.extra[kx].visible != null && jail) a.o.extra[kx].visible = false;
      if (p.ride && S.drv) { // standing in the truck bed
        let px = p.x, py = p.y;
        if (!mine && typeof drvTruck === 'function') { const T = drvTruck(), i = drvRiders().indexOf(p.peer); if (T && i >= 0) { const sp = seatPos(T, i); px = sp.x; py = sp.y; } }
        a.o.root.position.set(wx(px), 1.45, wz(py));
      }
    }
  }
  // the truck parked at the gate after a breakout run
  if (S.drv && S.drv.park) { const pk = S.drv.park, a = getActor('park:run', makeRunTruck); live.add('park:run'); animRun(a.o, { x: wx(pk.x), z: wz(pk.y), h: pk.h, moving: false, npc: false }, dt); }
  if (drvMineObjs.length && S.drv) S.drv.mines.forEach((m, i) => { if (drvMineObjs[i]) drvMineObjs[i].visible = !m.gone; });
  // dogs and squadmates that fight beside a player
  for (const [k, p] of players) for (let i = 0; i < (p.pets || []).length; i++) {
    const q = p.pets[i], kk = k + ':pet' + i + q.t; live.add(kk);
    const a = getActor(kk, () => q.t === 'dog' ? makeDog(true) : q.t === 'medb' ? makeSoldier('medic', 'thompson') : q.t === 'mgb' ? makeSoldier('mg', 'bar') : q.t === 'para' ? makeSoldier('para', 'thompson') : makeSoldier('rifle', 'carbine'));
    if (q.t === 'dog') animEnemy(a.o, { x: q.x, y: q.y, ang: q.a, st: q.st === 1 ? 1 : 0, flash: 0, t: 'rusher', hp: 1 }, dt, S.time);
    else animSoldier(a.o, dt, { x: wx(q.x), z: wz(q.y), aim: q.a, moving: !!q.mv, shots: q.shots || 0, hp: 1, dn: false, iframe: 0 });
  }
  // enemies
  // recoil: a new enemy bullet near an enemy means it just fired
  for (const b of S.eb) if (b.id > lastEbId) {
    lastEbId = Math.max(lastEbId, b.id);
    let best = null, bd = 60 * 60; for (const e of S.en) { const d = (e.x - b.x0) ** 2 + (e.y - b.y0) ** 2; if (d < bd) { bd = d; best = e; } }
    if (best) best._recoil = 1;
  }
  const kind = (CH[S.run.chap - 1] || {}).kind;
  for (const e of S.en) {
    const foot = (e.t === 'fuhrer' || e.t === 'general') && e.st >= 5, k = 'e' + e.id + (foot ? 'f' : ''); live.add(k);
    const a = getActor(k, () => takeEnemy(e.t, e.t === 'general' ? 'g' + (S.run.chap - 1) : kind, foot));
    if (e._recoil) { a.o.recoil = 1; e._recoil = 0; if (!EN[e.t].fly && a.o.kind !== 'person') muzzles.push({ x: wx(e.x) + Math.cos(e.ang || 0) * e.r * U * 1.6, z: wz(e.y) + Math.sin(e.ang || 0) * e.r * U * 1.6, y: EN[e.t].boss ? 2.6 : 1.3, t: 0 }); }
    { const BP = typeof bossOf === 'function' ? bossOf(e) : null; tintActor(a.o, BP ? BP.tint : null); }
    animEnemy(a.o, e, dt, S.time);
    a.e = e;
  }
  updateWrecks(dt); updateFallers(dt);
  // instanced stuff
  for (const im of ALL_POOLS) im.count = 0;
  const bulletList = S.pb.concat(S.cos);
  for (const b of bulletList) {
    const yaw = yawOf(Math.atan2(b.vy, b.vx)), x = wx(b.x), z = wz(b.y);
    if (b.kind === 'flame') { const k = b.age / (b.age + b.life); put(P_FLAME, x, 1.3 + k * .5, z, b.r * U * 1.1, 0, null, null, k < .2 ? '#ffe680' : k < .55 ? '#ff9a2a' : '#d8401f'); }
    else if (b.kind === 'rocket') { put(P_ROCK, x, 1.2, z, 1, yaw); put(P_FLAME, x - b.vx / 280 * .5, 1.2, z - b.vy / 280 * .5, .22, 0, null, null, '#ffb02a'); }
    else if (b.kind === 'pel') put(P_PEL, x, 1.1, z, 1);
    else if (b.kind === 'slash') put(P_SLASH, x, 1.3, z, 1 + b.age * 6, yaw + Math.PI / 2);
    else put(P_BUL, x, 1.1, z, 1, yaw, b.kind === 'snipe' ? 1.4 : 1, b.kind === 'snipe' ? 2.2 : 1);
  }
  for (const b of S.eb) {
    const x = wx(b.x), z = wz(b.y);
    if (b.k === 4) { const k = Math.min(1, (S.time - (b.t0 || 0)) / .6); put(P_FLAME, x, 1.1 + k * .5, z, .35 + k * .5, 0, null, null, k < .3 ? '#ffd060' : '#ff6a2a'); }
    else if (b.k === 5) { const yw = yawOf(Math.atan2(b.vy, b.vx)); put(P_ROCK, x, 1.2, z, 1.1, yw); put(P_FLAME, x - b.vx / 175 * .5, 1.2, z - b.vy / 175 * .5, .26, 0, null, null, '#ff8a2a'); put(P_EBH, x, 1.2, z, .6); }
    else if (b.k === 3) { put(P_EB2, x, 1.2, z, 1.1, yawOf(Math.atan2(b.vy, b.vx))); put(P_EBH, x, 1.2, z, .4); }
    else if (b.k === 2) { put(P_EB2, x, 1.2, z, 1, yawOf(Math.atan2(b.vy, b.vx))); put(P_EBH, x, 1.2, z, .5); }
    else { put(b.k === 1 ? P_EB1 : P_EB0, x, 1.1, z, 1); put(P_EBH, x, 1.1, z, b.k === 1 ? 1.3 : 1); }
  }
  for (const g of S.gren) { const k = g.t / g.T; put(P_GREN, wx(g.x0 + (g.x1 - g.x0) * k), .3 + Math.sin(k * Math.PI) * 4, wz(g.y0 + (g.y1 - g.y0) * k), 1); }
  for (const h of S.hz) {
    const k = Math.max(0, Math.min(1, (S.time - h.t0) / (h.land - h.t0))), r = h.r * U;
    put(P_HZ, wx(h.x), .06, wz(h.y), r); put(P_HZF, wx(h.x), .05, wz(h.y), r); put(P_HZK, wx(h.x), .07, wz(h.y), r * k);
    put(P_SHELL, wx(h.sx + (h.x - h.sx) * k), 1 + Math.sin(k * Math.PI) * 9, wz(h.sy + (h.y - h.sy) * k), 1);
  }
  // Hold the Line: the squad, the MG nests, wire and mines
  if (S.run && S.run.hold && S.allies && typeof hbSpots === 'function') {
    const hk = (CH[S.run.chap - 1] || {}).kind, sp = hbSpots();
    for (const al of S.allies) {
      const k = 'hba' + al.id + ':' + al.cls; live.add(k);
      const a = getActor(k, () => makeSoldier(al.cls, al.cls === 'mg' ? 'bar' : al.cls === 'scout' ? 'carbine' : al.cls === 'medic' ? 'carbine' : 'garand'));
      animSoldier(a.o, dt, { x: wx(al.x), z: wz(al.y), aim: al.aim, moving: !!al.moving, shots: al.shots || 0, hp: al.dead ? 0 : al.hp, dn: !!al.dead, iframe: 0 });
    }
    for (const d of S.defs || []) {
      if (d.t === 'mg') { const s = sp.mg[d.slot]; if (!s) continue; const k = 'hbm' + d.slot; live.add(k); const a = getActor(k, () => makeNest(hk)); a.o.root.position.set(wx(s.x), 0, wz(s.y)); a.o.root.rotation.y = yawOf(d.aim == null ? -Math.PI / 2 : d.aim); }
      else if (d.t === 'wire') { const s = sp.wire[d.slot]; if (!s) continue; if (s.h > s.w) { for (let y = s.y - s.h / 2 + 6; y < s.y + s.h / 2; y += 12) { put(P_WIRE, wx(s.x), .35, wz(y), 1, Math.PI / 2 + .7); put(P_WIRE, wx(s.x), .35, wz(y), 1, Math.PI / 2 - .7); } } else for (let x = s.x - s.w / 2 + 6; x < s.x + s.w / 2; x += 12) { put(P_WIRE, wx(x), .35, wz(s.y), 1, .7); put(P_WIRE, wx(x), .35, wz(s.y), 1, -.7); } }
      else if (d.t === 'mine' && d.hp > 0) { const s = sp.mine[d.slot]; if (!s) continue; put(P_MINE, wx(s.x), .05, wz(s.y), 1); }
      else if (d.t === 'mortar') { const s = sp.mortar && sp.mortar[d.slot]; if (!s) continue; const k = 'hbo' + d.slot; live.add(k); const a = getActor(k, () => makeNest(hk)); a.o.root.position.set(wx(s.x), 0, wz(s.y)); a.o.root.rotation.y = yawOf(-Math.PI / 2); a.o.root.scale.setScalar(.8); }
    }
  }
  // the boss's power-up box
  if (S.pbox) { live.add('pbox'); const a = getActor('pbox', makeCrate); a.o.root.position.set(wx(S.pbox.x), .5 + Math.sin(S.time * 3) * .25, wz(S.pbox.y)); a.o.root.rotation.y = S.time * 1.4; }
  // prison break (Build 31): each guard's view cone on the ground, yellow on patrol, orange when he's noticed you, red on alarm
  if (S.pr && !S.pr.done && typeof prRange === 'function') {
    const R0 = prRange();
    for (const e of S.en) {
      if (e.spawnT || (!e.guard && S.net !== 'guest')) continue;
      const Rr = e.alert ? 70 : R0, col = e.alert ? '#ff4a3a' : e.sus > 0 ? '#ffaa3a' : '#fff0a8';
      put(P_CONE, wx(e.x), .05, wz(e.y), Rr * U, -e.ang, null, null, col);
    }
  }
  for (const c of S.coins || []) put(P_COIN, wx(c.x), .35 + (c.t < .45 ? Math.sin(c.t / .45 * Math.PI) * 1.2 : .1 * Math.sin(S.time * 6 + c.x)), wz(c.y), 1, S.time * 5 + c.x);
  for (const e of S.en) if (!e.spawnT && ((e.t === 'grunt' && e.st === 1) || (e.t === 'rusher' && e.st === 1) || (e.t === 'officer' && e.st === 1))) { const h = e.t === 'rusher' ? 2.4 : 4.6; put(P_ALERT, wx(e.x), h + .35, wz(e.y), 1); put(P_ALERTD, wx(e.x), h - .35, wz(e.y), 1); }
  for (const d of S.drops || []) put(P_DROP, wx(d.x), .6 + Math.sin(S.time * 5) * .15, wz(d.y), 1, S.time * 2);
  if (escObj && S.esc) { const E = S.esc, nowE = performance.now(); escDt = Math.min(.05, (nowE - (escLast || nowE)) / 1000); escLast = nowE; escObj.root.position.set(wx(E.x), 0, wz(E.y)); escObj.root.rotation.y = Math.PI; escObj.root.visible = !E.dead; if (E.mv) escObj.parts.wheels.forEach(w => w.rotation.x -= escDt * 6); escObj.body.position.y = E.mv ? Math.abs(Math.sin(nowE / 70)) * .04 : 0; }
  if (S.cap) { const C = S.cap, col = C.done ? '#6fdc4e' : C.contested ? '#ff7a3a' : C.p > 0 ? '#b8f07a' : '#ffffff'; put(P_CAP, wx(C.x), .09, wz(C.y), C.r * U, S.time * .3, null, null, col); put(P_CAP, wx(C.x), .1, wz(C.y), C.r * U * .97, -S.time * .3, null, null, col); put(P_CAPF, wx(C.x), .07, wz(C.y), C.r * U * Math.max(.04, C.p), 0, null, null, col); if (capFlag) { if (capFlag.flags) capFlag.flags.forEach((f, i) => { f.position.y = 1.0 + (C.done || i < (C.i || 0) ? 1 : i === (C.i || 0) ? C.p : 0) * 4.7; }); else capFlag.flag.position.y = 1.0 + C.p * 4.7; } }
  for (const [, p, mine] of players) if (p.dn && !mine && S.net) {
    const pr = Math.min(1, ((S.rvT || {})[p.peer] || 0) / 2.2);
    put(P_RV, wx(p.x), .08, wz(p.y), (1.6 + Math.sin(S.time * 5) * .12) * 1.4, S.time);
    if (pr > 0) put(P_RV, wx(p.x), .1, wz(p.y), .4 + pr * 1.8, -S.time * 3);
  }
  for (const [, p] of players) {
    if (p.dn || p.tankT > 0) continue;
    const u = p.up || {};
    if (u.orb) { const n = u.orb * 2; for (let i = 0; i < n; i++) { const a = p.orbA + i * TAU / n; put(P_ORB, wx(p.x + Math.cos(a) * 44), 1.0, wz(p.y + Math.sin(a) * 44), 1, S.time * 12); } }
    if (u.spinr) { const n = u.spinr * 2; for (let i = 0; i < n; i++) { const a = -p.orbA * .8 + i * TAU / n; put(P_ORB, wx(p.x + Math.cos(a) * 72), 1.0, wz(p.y + Math.sin(a) * 72), 1.4, -S.time * 12); } }
    if (u.drone) for (let i = 0; i < u.drone; i++) { const d = window.dronePos(p, i); put(P_DRONE, wx(d.x), 2.6 + Math.sin(S.time * 4 + i) * .2, wz(d.y + 22), 1); }
    if (u.shield && p.shieldCd <= 0) put(P_SHIELD, wx(p.x), 1.1, wz(p.y), 1);
  }
  for (const e of S.en) {
    if (e.spawnT > 0) { put(P_MARK, wx(e.x), .06, wz(e.y), e.r * U * (1.8 - (1 - e.spawnT / .8) * .7)); continue; }
    if (e.elite) put(P_ELITE, wx(e.x), .07, wz(e.y), e.r * U * (1.45 + Math.sin(S.time * 6) * .08), S.time * 2);
    if ((e.t === 'dozer' || (e.t === 'general' && e.veh !== 'walker')) && e.st === 1) { const a = e.ang, L = 34; put(P_LANE, wx(e.x + Math.cos(a) * L / 2 * 10), .05, wz(e.y + Math.sin(a) * L / 2 * 10), 1, yawOf(a), 5.2, L); }
    if (e.t === 'sniper' && e.st === 1) { const a = e.ang, L = 46; put(P_LANE, wx(e.x + Math.cos(a) * L / 2 * 10), .06, wz(e.y + Math.sin(a) * L / 2 * 10), 1, yawOf(a), .18, L); }
    if (e.t === 'rusher' && e.st === 1) { const a = e.ang, L = 13; put(P_LANE, wx(e.x + Math.cos(a) * L / 2 * 10), .05, wz(e.y + Math.sin(a) * L / 2 * 10), 1, yawOf(a), 1.2, L); }
    if (e.burnT > 0 || e.burnVis > 0) for (let i = 0; i < 2; i++) put(P_FLAME, wx(e.x) + (Math.random() - .5) * e.r * U, .6 + Math.random() * 1.2, wz(e.y) + (Math.random() - .5) * e.r * U, .25, 0, null, null, Math.random() < .5 ? '#ffb02a' : '#e2462a');
  }
  // effects from the game's 2D effect list
  for (const f of S.fx) {
    const k = f.t / f.T, x = wx(f.x), z = wz(f.y);
    if (f.k === 'sp') put(P_SPARK, x, .8 + (1 - k) * .6, z, 1 - k * .7, 0, null, null, f.c);
    else if (f.k === 'scrap') put(P_SCRAP, x, .2 + Math.sin(k * Math.PI) * 1.4, z, 1 - k * k * .5, f.rot);
    else if (f.k === 'boom') { const r = Math.min(3.2, f.r * U * .55) * (.35 + k * .75) * (k > .7 ? 1 - (k - .7) * 2.5 : 1); put(P_BOOM, x, .3 + r * .5, z, r, 0, null, null, k < .2 ? '#fff6c0' : k < .5 ? '#ffb43a' : '#d24a22'); }
    else if (f.k === 'smoke') put(P_SMOKE, x, .6 + k * 2.4, z, Math.min(1.4, f.r * U * .55) * (1 + k * .8) * (1 - k * .5));
    else if (f.k === 'ring') put(P_HZ, x, .1, z, f.r * U * (1 + k));
    else if (f.k === 'shock') put(P_SHOCK, x, .12, z, f.r * U * (.5 + k * 1.3));
    else if (f.k === 'fl') put(P_FLAME, x, 1 + k, z, .2, 0, null, null, '#ffb02a');
  }
  updateBits(dt);
  for (const c of casings) put(P_CASE, c.x, c.y, c.z, 1, c.r, null, null, null, c.r * .7);
  for (const d of dusts) { const k = d.t / .55; put(P_DUST, d.x, .15 + k * .4, d.z, .18 + k * .35); }
  for (const m of muzzles) put(P_MUZ, m.x, m.y, m.z, .35 + Math.random() * .2, Math.random() * 3);
  weather(kind, dt);
  for (const f of S.fx) if (f.k === 'boom' && !seenBoom.has(f) && perf.level < 2) { const l = boomLights[boomLi++ % boomLights.length]; l.position.set(wx(f.x), 2.2, wz(f.y)); l.userData.k = Math.min(1, f.r / 60); l.userData.t = 0; }
  for (const l of boomLights) { l.userData.t = (l.userData.t || 0) + dt; l.intensity = l.userData.k ? Math.max(0, 1 - l.userData.t / .4) * 9 * l.userData.k : 0; }
  if (S.me && muzLight) { const fired = S.me.shots !== muzLight.userData.s; muzLight.userData.s = S.me.shots; muzLight.userData.t = fired ? .06 : Math.max(0, (muzLight.userData.t || 0) - dt); const a = S.me.aim || 0; muzLight.position.set(wx(S.me.x) + Math.cos(a) * 1.6, 1.4, wz(S.me.y) + Math.sin(a) * 1.6); muzLight.intensity = muzLight.userData.t > 0 && perf.level < 2 ? 3.2 : 0; }
  for (const f of S.fx) if (f.k === 'boom' && !seenBoom.has(f)) { seenBoom.add(f); scorches.push({ x: wx(f.x), z: wz(f.y), r: Math.min(2.6, f.r * U * .4), a: Math.random() * 3 }); if (scorches.length > 50) scorches.shift(); }
  for (const sc of scorches) put(P_SCORCH, sc.x, .025, sc.z, sc.r, sc.a);
  for (const im of ALL_POOLS) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  P_BOOM.material.opacity = .78;
  const tr0 = performance.now();
  // Build 30: tidy up actors only after everything this frame has been placed. It used to run before the Hold the Line squad,
  // nests and the boss crate were placed, so those were rebuilt every frame until the phone ran out of graphics memory
  for (const [k, a] of actors) if (!live.has(k)) {
    if (k[0] === 'e' && a.e && !a.e.spawnT) { if (a.o.kind === 'person' || a.o.kind === 'dog') fallers.push({ o: a.o, t: 0 }); else wreck(a.o); }
    else if (k[0] === 'e') giveBack(a.o);
    else scene.remove(a.o.root);
    actors.delete(k);
  }
  renderer.render(scene, camera);
  R3D.tRender = performance.now() - tr0;
};
R3D.clear = () => { for (const [k, a] of actors) { if (k[0] === 'e') giveBack(a.o); else scene.remove(a.o.root); } actors.clear(); for (const f of fallers) giveBack(f.o); fallers.length = 0; for (const w of wrecks) w.list.forEach(p => scene.remove(p)); wrecks.length = 0; lastEbId = 0; };

// =====================================================================
// MENU SCENE and portraits
// =====================================================================
const menuScene = new THREE.Scene();
const menuCam = new THREE.PerspectiveCamera(32, 1, .5, 200);
let menuBuilt = null;
function buildMenu() {
  menuScene.add(new THREE.HemisphereLight(0xffe2b0, 0x6b4a2a, 1.4));
  const s2 = new THREE.DirectionalLight(0xfff0d0, 2.2); s2.position.set(-10, 14, 12); s2.castShadow = true; s2.shadow.mapSize.set(1024, 1024);
  Object.assign(s2.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); menuScene.add(s2);
  const sky = document.createElement('canvas'); sky.width = 8; sky.height = 256; const sg = sky.getContext('2d'); const gr = sg.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#f6b860'); gr.addColorStop(.55, '#e48a40'); gr.addColorStop(1, '#c86a34'); sg.fillStyle = gr; sg.fillRect(0, 0, 8, 256);
  const st = new THREE.CanvasTexture(sky); st.colorSpace = THREE.SRGBColorSpace; menuScene.background = st;
  menuScene.fog = new THREE.Fog(0xe48a40, 30, 70);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), M('#d9c18b', { roughness: 1 })); gnd.receiveShadow = true; menuScene.add(gnd);
  for (let i = 0; i < 9; i++) { const m = mesh(roundedBox(1.45, .5, .95, .22), M('#c8ad6e', { roughness: .9 }), 1, 1, 1, -6 + i * 1.5, .27, 4.2, menuScene); m.receiveShadow = true; const m2 = mesh(roundedBox(1.45, .5, .95, .22), M('#b89b5e', { roughness: .9 }), 1, 1, 1, -5.25 + i * 1.5, .74, 4.2, menuScene); m2.receiveShadow = true; }
  // two rows of the squad: five in front, four behind, and a K9 beside the handler
  const front = ['ranger', 'rifle', 'breach', 'medic', 'guard'], back = ['rocket', 'flame', 'sniper', 'handler'];
  const spots = front.map((c, i) => [c, -3.7 + i * 1.85, 1.3]).concat(back.map((c, i) => [c, -2.8 + i * 1.85, -.5]));
  const sol = spots.filter(s => window.CLASSES[s[0]]).map(([c, x, z]) => { const o = makeSoldier(c); o.root.scale.setScalar(1.1); o.root.position.set(x, 0, z); o.mx = x; o.mz = z; menuScene.add(o.root); return o; });
  const k9 = makeDog(true); k9.root.position.set(3.6, 0, -.2); k9.root.rotation.y = -.5; menuScene.add(k9.root);
  const bots = ['grunt', 'shield', 'sniper', 'pyro', 'rusher', 'officer', 'drone'].map((t, i) => { const o = makeEnemy(t, 'beach'); o.root.position.set(-10.5 + i * 3.5, 0, -17 - (i % 2) * 3); o.root.rotation.y = 0; menuScene.add(o.root); return o; });
  // a wrecked enemy tank and smoke on the skyline
  const wreck = makeHeavyTank(); wreck.root.position.set(9, 0, -16); wreck.root.rotation.y = -.8; wreck.root.scale.setScalar(.9); menuScene.add(wreck.root);
  for (let i = 0; i < 5; i++) { const sm = mesh(G.sph, new THREE.MeshStandardMaterial({ color: 0x5a4a40, transparent: true, opacity: .35, roughness: 1, depthWrite: false }), 1.2 + i * .5, 1.2 + i * .5, 1.2 + i * .5, 9 + i * .4, 1.5 + i * 1.6, -16 - i * .3, menuScene); sm.castShadow = false; }
  for (let i = 0; i < 8; i++) { const m = mesh(G.sph, M('#c07a40', { roughness: 1 }), 4 + Math.random() * 6, 1.5 + Math.random() * 2.5, 3, -30 + i * 9, 0, -30 - Math.random() * 8, menuScene); m.castShadow = false; }
  menuBuilt = { sol, bots, k9, t: 0 };
}
const CLS_IDS = () => Object.keys(window.CLASSES);
R3D.menu = (V) => {
  if (!menuBuilt) buildMenu();
  const dt = 1 / 60; menuBuilt.t += dt;
  renderer.setSize(V.cw, V.ch, false); camFit.key = '';
  menuCam.aspect = V.cw / V.ch; menuCam.fov = V.cw / V.ch < .7 ? 44 : 32; menuCam.updateProjectionMatrix();
  const d = V.cw / V.ch < .7 ? 21 : 17;
  menuCam.position.set(Math.sin(menuBuilt.t * .15) * 2, 5.5, d); menuCam.lookAt(0, .2, -2);
  menuBuilt.sol.forEach((o, i) => {
    const aim = Math.PI / 2 + Math.sin(menuBuilt.t * .8 + i) * .35;
    const shots = Math.floor((menuBuilt.t + i * .7) * (o.cls === 'flame' ? 6 : o.cls === 'rocket' ? .6 : 1.4)) % 2 && Math.sin(menuBuilt.t * .5 + i) > .3 ? Math.floor((menuBuilt.t + i) * 4) : (o.lastShots || 0);
    animSoldier(o, dt, { x: o.mx, z: o.mz, aim, moving: false, shots, hp: 100, dn: false, iframe: 0 });
  });
  const k = menuBuilt.k9; k.t += dt; k.parts.tail.rotation.z = Math.sin(k.t * 14) * .6; k.parts.jaw.rotation.x = .1 + Math.abs(Math.sin(k.t * 2)) * .25;
  menuBuilt.bots.forEach((o, i) => { animEnemy(o, { x: AR().W / 2 + (-10.5 + i * 3.5) * 10 + Math.sin(menuBuilt.t * .6 + i) * 8, y: AR().H / 2 + (-17 - (i % 2) * 3) * 10, ang: Math.PI / 2 + Math.sin(menuBuilt.t + i) * .4, flash: 0, spawnT: 0, st: 0 }, dt, menuBuilt.t); });
  renderer.render(menuScene, menuCam);
};
// still portraits for the soldier cards
let pRenderer = null;
const portraitCache = {};
R3D.portrait = (cls, lk, wp, gk, upc, cust) => {
  if (cust == null) cust = window.myCust ? window.myCust(cls) : 0;
  const pk = cls + ':' + (lk | 0) + ':' + (wp || '') + ':' + (gk | 0) + ':' + (upc | 0) + ':' + (cust | 0);
  if (portraitCache[pk]) return portraitCache[pk];
  try {
    if (!pRenderer) { pRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); pRenderer.setSize(200, 200, false); pRenderer.outputColorSpace = THREE.SRGBColorSpace; const pr = pRenderer; pr.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (pRenderer === pr) pRenderer = null; }, false); }
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x6b5a3a, 1.6)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(-3, 6, 5); sc.add(l);
    const o = makeSoldier(cls, wp || null, lk | 0, gk | 0, cust | 0); sc.add(o.root); if (upc) upgradeLook(o, upc);
    animSoldier(o, .016, { x: 0, z: 0, aim: Math.PI * .28, moving: false, shots: 0, hp: 1, dn: false, iframe: 0 });
    o.root.rotation.y = 1.05; o.root.scale.setScalar(1);
    const cam = new THREE.PerspectiveCamera(30, 1, .1, 50); cam.position.set(2.2, 3.4, 4.6); cam.lookAt(0, 1.15, 0);
    pRenderer.render(sc, cam);
    return (portraitCache[pk] = pRenderer.domElement.toDataURL('image/png'));
  } catch (e) { return null; }
};
// gun icons for the Armory, drawn from the same models the soldiers carry
const gunIconCache = {};
R3D.gunIcon = (model) => {
  if (gunIconCache[model]) return gunIconCache[model];
  try {
    if (!pRenderer) { pRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); pRenderer.setSize(200, 200, false); pRenderer.outputColorSpace = THREE.SRGBColorSpace; const pr = pRenderer; pr.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (pRenderer === pr) pRenderer = null; }, false); }
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a30, 1.8)); const l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(-2, 5, 4); sc.add(l);
    const hold = new THREE.Group(); sc.add(hold);
    const inner = new THREE.Group(); hold.add(inner); makeGun(model, inner, {});
    inner.traverse(m => { if (m.isMesh && m.material && m.material.transparent) m.visible = false; });
    inner.rotation.y = Math.PI / 2; hold.rotation.z = .55; hold.rotation.x = .25;
    hold.updateMatrixWorld(true);
    const box = new THREE.Box3(); inner.traverse(m => { if (m.isMesh && m.visible) box.expandByObject(m); });
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), s2 = Math.max(sz.x, sz.y) * .6;
    const cam = new THREE.OrthographicCamera(-s2, s2, s2, -s2, .1, 50); cam.position.set(c.x, c.y, c.z + 10); cam.lookAt(c);
    pRenderer.render(sc, cam);
    return (gunIconCache[model] = pRenderer.domElement.toDataURL('image/png'));
  } catch (e) { return null; }
};
// a portrait of the level's target for the title card
R3D.genPortrait = (gi) => {
  const key = 'gen' + gi; if (portraitCache[key]) return portraitCache[key];
  try {
    if (!pRenderer) { pRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); pRenderer.setSize(200, 200, false); pRenderer.outputColorSpace = THREE.SRGBColorSpace; const pr = pRenderer; pr.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (pRenderer === pr) pRenderer = null; }, false); }
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff0d8, 0x5a4a3a, 1.5)); const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(-3, 6, 5); sc.add(l);
    const final = (window.CHAPS[gi] || {}).final, o = final ? makeTrooper('leader') : makeGeneral(gi, 1.75); sc.add(o.root);
    animSoldier(o, .016, { x: 0, z: 0, aim: Math.PI * .5, moving: false, shots: 0, hp: 1, dn: false, iframe: 0, pose: 'wave' });
    o.root.rotation.y = .5; o.root.scale.setScalar(1.75);
    const cam = new THREE.PerspectiveCamera(26, 1, .1, 50); cam.position.set(1.6, 3.9, 6.2); cam.lookAt(0, 2.55, 0);
    pRenderer.render(sc, cam);
    return (portraitCache[key] = pRenderer.domElement.toDataURL('image/png'));
  } catch (e) { return null; }
};
R3D._dbg = { THREE, extraGuns, makeEnemy, makeSoldier, animEnemy, animSoldier, renderer: () => pRenderer, progs: () => renderer.info.programs.length };
window.R3D_INFO = () => JSON.stringify(renderer.info.render) + ' tris ' + renderer.info.render.triangles;
window.dispatchEvent(new Event('r3d-ready'));
