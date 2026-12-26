import * as THREE from 'three';
import { boxUV, drawn, glowMat, mat } from '../scene/materials';
import { Builder, noise } from './builder';

// Pieces that need more than boxes and cloth: the Christmas tree, trainers, the tote on the cupboard
// door, and the small things that live on shelves.

type V3 = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const plastic = (c: string, rough = 0.4) => mat(c, { kind: 'plastic', rough });
const rnd = (seed: number) => { let s = (seed * 9301 + 49297) % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

// ---------------------------------------------------------------- Christmas tree
/** A few fir twigs drawn needle by needle, used on small curved cards. */
const needles = () => drawn('needles', 512, 512, (g, W, H) => {
  const r = rnd(7);
  for (let row = 0; row < 4; row++) {
    const y0 = (row + 0.5) * (H / 4), len = W - 22;
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 210; i++) {
      const u = i / 210, x = 4 + u * len, side = i % 2 ? 1 : -1, reach = 46 * Math.min(1, (1 - u) * 5 + 0.35) * (0.78 + 0.28 * r()) * (layer === 2 ? 0.6 : 1);
      const lean = 0.5 + 0.35 * r() + u * 0.35, k = 0.55 + layer * 0.24 + r() * 0.2 + u * 0.12;
      g.strokeStyle = `rgb(${46 * k + 8},${72 * k + 10},${42 * k + 8})`;
      g.lineWidth = 2.6 - layer * 0.3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + reach * lean * 0.35, y0 + side * reach * 0.62, x + reach * lean, y0 + side * reach * 0.95); g.stroke();
    }
    g.strokeStyle = '#5a4a34'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, y0); g.lineTo(len, y0); g.stroke();
  }
}, { cut: 0.4, rough: 0.62 });

export function tree(g: Builder, w: number, d: number, h: number) {
  const R = w / 2, r = rnd(23), bark = mat('#54402f', { kind: 'rustic' }), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const squash = d / w, tips: V3[] = [], perch: V3[] = [];
  const up = v3(0, 1, 0), S = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
  /** One card of needles from a to b, folded a little along the stem so it has depth from every side. */
  const card = (a: V3, b: V3, wide: number) => {
    const t = Q.copy(b).sub(a).normalize(); S.copy(t).cross(up).normalize(); N.copy(S).cross(t).normalize();
    const row = Math.floor(r() * 4) / 4, roll = (r() - 0.5) * 0.9, ca = Math.cos(roll), sa = Math.sin(roll);
    const sx = S.x * ca + N.x * sa, sy = S.y * ca + N.y * sa, sz = S.z * ca + N.z * sa, dip = wide * 0.22;
    for (const s of [-1, 1]) {
      const o = pos.length / 3;
      for (const [p, u] of [[a, 0], [b, 1]] as const) for (const e of [0, 1]) {
        const x = p.x + sx * wide * e * s, y = p.y + sy * wide * e * s - dip * e, z = p.z + sz * wide * e * s;
        pos.push(x, y, z); uv.push(u, row + 0.125 + 0.125 * e * s);
        // lit like a soft mass, not like a flat card
        nor.push(x * 0.9 + N.x * 0.25, 0.62 + (y / h) * 0.25, z * 0.9 + N.z * 0.25);
      }
      idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
  };
  const spray = (p: V3, dir: V3, len: number, depth: number) => {
    const n = Math.max(1, Math.round(len / 0.13)), at = p.clone(), t = dir.clone().normalize(), step = len / n;
    for (let i = 0; i < n; i++) {
      const next = at.clone().addScaledVector(t, step * 1.12);
      card(at, next, 0.036 * (depth ? 1.05 : 0.95));
      if (depth > 0) for (const s of i || depth > 1 ? [-1, 1] : [1]) {
        const k = (i + 0.35 + 0.25 * r()) / n, rest = (len * (1 - k) * 0.62 + 0.05) * (0.85 + 0.3 * r());
        const side = t.clone().cross(up).normalize().multiplyScalar(s), a = 0.82 + 0.2 * r();
        const out = t.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).add(v3(0, -0.05 + 0.1 * r(), 0));
        spray(at.clone().addScaledVector(t, step * 0.35), out, rest, depth - 1);
      }
      at.addScaledVector(t, step);
      t.y += 0.045; t.normalize(); // the growing ends turn up to the light
      if (r() < 0.3) perch.push(at.clone().add(v3(0, 0.012, 0)));
    }
    if (depth >= 1) tips.push(at.clone());
  };
  g.lathe(0, 0, 0, [[0, 0], [0.19, 0], [0.18, 0.05], [0.07, 0.14], [0.045, 0.15]], plastic('#1c241f', 0.5));
  g.rod([0, 0.06, 0], [0, h - 0.02, 0], 0.03, bark, 0.005, 10);
  const whorls = 8;
  for (let k = 0; k < whorls; k++) {
    const t = k / (whorls - 1), y = 0.27 + (h - 0.86) * t ** 0.94, len = R * (0.98 * (1 - t) ** 0.8 + 0.2), n = Math.round(7 - t * 2.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + k * 0.83 + (r() - 0.5) * 0.35, rise = -0.1 + t * 0.62 + (r() - 0.5) * 0.12, l = len * (0.76 + 0.36 * r());
      const dir = v3(Math.cos(a), rise, Math.sin(a) * squash), base = v3(Math.cos(a) * 0.02, y + (r() - 0.5) * 0.05, Math.sin(a) * 0.02);
      g.rod([base.x, base.y, base.z], base.clone().addScaledVector(dir.clone().normalize(), l * 0.72).add(v3(0, 0.02, 0)).toArray(), 0.0075 * (1 - t * 0.5), bark, 0.002, 5);
      spray(base.clone().addScaledVector(dir.clone().normalize(), l * 0.12), dir, l * 0.9, t > 0.85 ? 1 : 2);
    }
    // short shoots between the whorls fill the middle
    if (k < whorls - 1) for (let i = 0; i < 3; i++) { const a = i * 2.09 + k * 1.7 + r(); spray(v3(Math.cos(a) * 0.02, y + ((h - 0.86) / whorls) * (0.4 + 0.3 * r()), Math.sin(a) * 0.02), v3(Math.cos(a), 0.25 + 0.3 * t, Math.sin(a) * squash), len * 0.42, 1); }
  }
  spray(v3(0, h - 0.6, 0), v3(0.02, 1, 0.01), 0.2, 1);
  const geoDone = () => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.normalizeNormals(); g.geo(geo, needles()); };
  // a dark heart, so you can't see straight through the middle
  for (let k = 0; k < 90; k++) { const t = r(), y = 0.24 + t * (h - 1.05), rr = R * 0.42 * (1 - t) ** 0.9 * r(), a = r() * 6.283; const p = v3(Math.cos(a) * rr, y, Math.sin(a) * rr * squash); card(p, p.clone().add(v3(Math.cos(a) * 0.17, 0.02 + 0.08 * r(), Math.sin(a) * 0.17)), 0.055); }
  geoDone();
  // warm fairy lights resting in the branches, thickest lower down
  const lit = glowMat('#fff1dc', 9), wire = plastic('#1f3324'), used = perch.filter((p) => p.y < h * 0.7 && r() < 0.62 - (p.y / h) * 0.4).slice(0, 210);
  for (const p of used) g.geo(new THREE.SphereGeometry(0.0046, 6, 4), lit, p.x, p.y, p.z).castShadow = false;
  used.sort((a, b) => Math.floor(a.y / 0.16) - Math.floor(b.y / 0.16) || Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  g.tube(used.filter((_, i) => i % 2 === 0).map((p) => [p.x * 0.97, p.y - 0.006, p.z * 0.97]), 0.0011, wire, 380, false, 3).castShadow = false;
  // burgundy velvet bows, wooden and glass decorations
  const red = mat('#5e1020', { kind: 'velvet' }), gold = mat('#a5895a', { kind: 'chrome', rough: 0.3 }), wood = mat('#b8946a', { kind: 'wood' }), glass = mat('#6d1a26', { kind: 'gloss', rough: 0.12 });
  const far = tips.filter((p) => Math.hypot(p.x, p.z) > R * 0.35 * (1.1 - p.y / h));
  far.filter((_, i) => i % Math.max(1, Math.floor(far.length / 34)) === 0).forEach((p, i) => {
    const s = g.sub(p.x * 0.96, p.y - 0.012, p.z * 0.96, i * 1.3);
    if (i % 4 === 0) { for (const k of [-1, 1]) { s.pillow(k * 0.036, -0.022, 0, 0.066, 0.05, 0.024, red, [0, 0, k * 0.24]); s.box(k * 0.016, -0.125, 0, 0.018, 0.115, 0.002, red).rotation.z = k * 0.13; } s.sphere(0, -0.01, 0.006, 0.012, 0.012, 0.012, red); }
    else if (i % 4 === 1) { s.sphere(0, -0.062, 0, 0.024, 0.024, 0.024, gold); s.rod([0, -0.016, 0], [0, 0, 0], 0.0009, gold); }
    else if (i % 4 === 2) { s.sphere(0, -0.066, 0, 0.026, 0.026, 0.026, glass); s.cyl(0, -0.017, 0, 0.006, 0.006, 0.008, gold, 10); }
    else { const st = new THREE.Shape(); for (let q = 0; q < 10; q++) { const a = (q / 10) * 6.283 + 0.314, rr = q % 2 ? 0.014 : 0.032; st[q ? 'lineTo' : 'moveTo'](Math.sin(a) * rr, Math.cos(a) * rr); } s.geo(boxUV(new THREE.ExtrudeGeometry(st, { depth: 0.004, bevelEnabled: false })), wood, 0, -0.045, 0); s.rod([0, -0.016, 0], [0, 0, 0], 0.0009, red); }
  });
  g.lathe(0, h - 0.09, 0, [[0, 0], [0.027, 0], [0.02, 0.045], [0.007, 0.06]], mat('#efe9de', { kind: 'fabric' })); g.sphere(0, h - 0.035, 0, 0.014, 0.014, 0.014, plastic('#1b1b1d'));
}

// ---------------------------------------------------------------- trainers
const OUT: [number, number][] = [[0, -0.142], [0.026, -0.134], [0.035, -0.104], [0.031, -0.04], [0.038, 0.03], [0.047, 0.072], [0.041, 0.112], [0.018, 0.139], [-0.012, 0.138], [-0.034, 0.112], [-0.041, 0.066], [-0.033, -0.01], [-0.032, -0.1], [-0.024, -0.133]];
const soleMap = (rubber: string, foam: string, kind: number) => drawn(`sole${rubber}${foam}${kind}`, 160, 480, (g, W, H) => {
  g.fillStyle = foam; g.fillRect(0, 0, W, H);
  const r = rnd(kind + 3);
  g.fillStyle = rubber;
  g.fillRect(0, 0, W, H);
  if (kind === 0) { // running shoe: worn rubber pods with a groove of pale foam winding between them
    g.strokeStyle = foam; g.lineWidth = 9; g.beginPath(); for (let y = -4; y < H + 8; y += 6) { const x = W * (0.5 + 0.13 * Math.sin(y / 58 + kind)); g[y < 0 ? 'moveTo' : 'lineTo'](x, y); } g.stroke();
    g.lineWidth = 3.2; g.globalAlpha = 0.55; for (let y = 14; y < H; y += 34) { g.beginPath(); g.moveTo(0, y + 8); g.quadraticCurveTo(W * 0.3, y - 8, W * 0.5, y + 6); g.quadraticCurveTo(W * 0.72, y + 20, W, y + 2); g.stroke(); } g.globalAlpha = 1;
    for (let y = 6; y < H; y += 11) for (let x = 4; x < W; x += 13) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.06})`; g.fillRect(x, y, 8, 6); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + 6, 8, 2); }
  } else { // trail shoe: rows of chevron lugs
    g.fillStyle = foam; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(W * 0.52, H * 0.6, W * 0.1, H * 0.1, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    for (let y = -10; y < H; y += 24) for (let x = -6; x < W; x += 34) { g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.06})`; g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x + 15, y); g.lineTo(x + 30, y + 14); g.lineTo(x + 30, y + 21); g.lineTo(x + 15, y + 8); g.lineTo(x, y + 21); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 23); g.lineTo(x + 15, y + 10); g.lineTo(x + 30, y + 23); g.stroke(); }
  }
  g.fillStyle = 'rgba(80,70,55,.16)'; for (let i = 0; i < 500; i++) g.fillRect(r() * W, r() * H, 2 + r() * 5, 1 + r() * 2); // use
}, { rough: 0.82 });
/** One shoe hanging toe-up with its sole towards +z. */
function trainer(g: Builder, k: number, foot: 1 | -1) {
  const [rubber, foam, upper, kind] = ([['#1a1b1d', '#d9cfbd', '#1d1e21', 0], ['#17181a', '#ecebe6', '#232427', 1], ['#3b3f45', '#e4dfd4', '#6d7078', 0], ['#5b4331', '#cdb691', '#8b7357', 1], ['#1c1d20', '#c9c4b8', '#2b3140', 0], ['#b8ab95', '#eee9de', '#d9d0bf', 1]] as [string, string, string, number][])[k % 6];
  const cv = new THREE.CatmullRomCurve3(OUT.map(([x, y]) => v3(x * foot, y, 0)), true, 'catmullrom', 0.5), P = cv.getPoints(44).slice(0, 44);
  const shape = new THREE.Shape(P.map((p) => new THREE.Vector2(p.x, p.y))), face = new THREE.ShapeGeometry(shape), fp = face.getAttribute('position'), fu = face.getAttribute('uv');
  for (let i = 0; i < fp.count; i++) { fu.setXY(i, fp.getX(i) / 0.098 + 0.5, fp.getY(i) / 0.29 + 0.5); const y = fp.getY(i); fp.setZ(i, -((Math.max(0, (y - 0.075) / 0.065) ** 2) * 0.014)); }
  face.computeVertexNormals(); g.geo(face, soleMap(rubber, foam, kind), 0, 0, 0.0205);
  // foam midsole and upper, lofted from the same outline
  const loft = (rings: [number, number, number][], m: THREE.Material, close: boolean) => {
    const pos: number[] = [], idx: number[] = [], n = P.length;
    for (const [kx, ky, z] of rings) for (const p of P) { const toe = Math.max(0, (p.y - 0.075) / 0.065) ** 2 * 0.014, low = z < 0 ? 1 - 0.52 * THREE.MathUtils.smoothstep(p.y, -0.05, 0.13) : 1; pos.push(p.x * kx, p.y * ky, z * low - toe); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
    if (close) { const c = pos.length / 3; pos.push(0, -0.05, rings.at(-1)![2] * 0.9); for (let i = 0; i < n; i++) idx.push((rings.length - 1) * n + i, c, (rings.length - 1) * n + ((i + 1) % n)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(foot > 0 ? pos : pos, 3)); geo.setIndex(foot > 0 ? idx.slice() : idx.slice().reverse()); geo.computeVertexNormals(); g.geo(boxUV(geo), m);
  };
  loft([[1, 1, 0.0204], [1.035, 1.02, 0.012], [1.045, 1.025, -0.004], [1, 1, -0.012]], mat(foam, { rough: 0.8 }), false);
  loft([[0.97, 0.985, -0.008], [1.0, 0.99, -0.028], [0.93, 0.96, -0.056], [0.74, 0.9, -0.082], [0.56, 0.82, -0.098]], mat(upper, { kind: 'fabric' }), true);
}
/** White wire shoe rack over the back of the cloakroom door. Local +z is out from the door, x across it. */
export function shoeRack(g: Builder, W: number, H: number) {
  const wire = mat('#efeeea', { kind: 'metal', rough: 0.32, metal: 0.05 });
  for (const s of [-1, 1]) { g.tube([[s * W * 0.5, 0.2, 0.012], [s * W * 0.5, H * 0.5, 0.012], [s * W * 0.5, H - 0.14, 0.012], [s * W * 0.44, H - 0.09, 0.012]], 0.0042, wire, 24, false, 8); g.box(s * W * 0.3, H - 0.004, -0.02, 0.028, 0.004, 0.056, wire, 0.001); g.box(s * W * 0.3, H - 0.17, 0.006, 0.028, 0.17, 0.003, wire, 0.001); }
  const rows = 6; let n = 0;
  for (let r = 0; r < rows; r++) {
    const y = 0.24 + r * ((H - 0.62) / (rows - 1));
    g.rod([-W / 2, y, 0.012], [W / 2, y, 0.012], 0.0032, wire); g.rod([-W / 2, y + 0.05, 0.012], [W / 2, y + 0.05, 0.012], 0.0026, wire);
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * (W / 3), full = ![2, 7, 11, 13].includes(n), k = [0, 1, 4, 3, 2, 1, 0, 5, 4, 1, 3, 0, 2, 0, 5, 1, 0, 4][n++];
      for (const q of [-1, 1] as const) {
        const x = cx + q * 0.047;
        g.tube([[x - 0.026, y, 0.014], [x - 0.024, y + 0.045, 0.06], [x - 0.02, y + 0.15, 0.088], [x, y + 0.178, 0.092], [x + 0.02, y + 0.15, 0.088], [x + 0.024, y + 0.045, 0.06], [x + 0.026, y, 0.014]], 0.0022, wire, 26, false, 5);
        if (!full) continue;
        const j = noise(n * 3.1, q, 5), s = g.sub(x + j * 0.006, y + 0.115 + noise(n, q * 2, 1) * 0.02, 0.112 + j * 0.008, 0, -0.3 - 0.12 * noise(q, n, 3));
        s.g.rotation.z = q * 0.05 + j * 0.24; s.g.scale.setScalar([1, 0.94, 1.02, 0.9][k % 4]);
        trainer(s, k, q);
      }
    }
  }
}

// ---------------------------------------------------------------- things on hooks
/** The canvas tote behind the cupboard door: gathered at the hook, sagging into a wide bottom. */
export function tote(g: Builder) {
  const cloth = drawn('tote', 512, 420, (c, W, H) => {
    c.fillStyle = '#5e6d5e'; c.fillRect(0, 0, W, H); const r = rnd(4);
    for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.045)'; c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 5); }
    c.fillStyle = '#c9463f'; c.textAlign = 'center'; c.font = '700 74px Rockwell, "Roboto Slab", Georgia, serif';
    c.fillText('LOVE', W / 2, H * 0.5); c.fillText('SUPREME', W / 2, H * 0.68);
  }, { rough: 0.95, double: true });
  const NX = 26, NY = 18, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const s of [1, -1]) { const o = pos.length / 3; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const u = (i / NX) * 2 - 1, v = j / NY, half = 0.075 + 0.2 * Math.min(1, v * 1.5) ** 0.85, belly = Math.sin(Math.min(1, v * 1.02) * Math.PI * 0.92) * (1 - u * u) ** 0.6;
    pos.push(u * half + 0.012 * noise(u * 2, v * 3, 4), -v * 0.4 - (1 - Math.abs(u) ** 2) * 0.035 * v + (1 - v) * Math.abs(u) * 0.03, 0.05 + s * (0.004 + 0.05 * belly) + 0.012 * noise(u * 4 + s, v * 1.4, 8) * (1.2 - v)); uv.push((u + 1) / 2, 1 - v);
  } for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = o + j * (NX + 1) + i, b = a + NX + 1; if (s > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(geo, cloth, 0, 1.34, 0);
  const strap = mat('#5a6759', { kind: 'fabric' });
  for (const s of [-1, 1]) g.tube([[s * 0.055, 1.33, 0.05], [s * 0.035, 1.5, 0.042], [0, 1.655, 0.034], [-s * 0.004, 1.648, 0.03]], 0.009, strap, 16, false, 6).scale.z = 0.8;
  g.sphere(0, 1.63, 0.026, 0.017, 0.017, 0.014, mat('#eceae4', { kind: 'gloss' })); g.cyl(0, 1.6, 0.008, 0.008, 0.008, 0.02, mat('#d5d8da', { kind: 'chrome' }));
}

// ---------------------------------------------------------------- shelf things
/** What stands on the chest of drawers: a round mirror, two jewellery boxes and a tray of scent. */
export function dressing(g: Builder, w: number, d: number, mirror: (g: Builder, x: number, y: number, z: number, r: number) => void) {
  const oak = mat('#c9a77b', { kind: 'wood' }), brass = mat('#c8a867', { kind: 'chrome', rough: 0.3 });
  const m = g.sub(-w * 0.3, 0, -d * 0.18, 0.45, -0.16);
  const ring = m.geo(new THREE.TorusGeometry(0.105, 0.008, 12, 60), oak, 0, 0.17, 0); ring.scale.y = 1.3; mirror(m, 0, 0.17, 0.002, 0.1);
  for (const s of [-1, 1]) m.rod([s * 0.07, 0.06, 0], [s * 0.09, 0, 0.05], 0.0025, brass);
  g.box(w * 0.02, 0, -d * 0.26, 0.2, 0.12, 0.14, mat('#6b4648', { kind: 'leather' }), 0.006); g.box(w * 0.02, 0.084, -d * 0.26 + 0.0705, 0.2, 0.002, 0.001, mat('#3c2526')); g.box(w * 0.02, 0.074, -d * 0.26 + 0.072, 0.018, 0.02, 0.004, brass);
  g.box(-w * 0.24, 0, d * 0.22, 0.17, 0.05, 0.12, mat('#a98457', { kind: 'wood' }), 0.004); g.box(w * 0.34, 0, d * 0.24, 0.12, 0.065, 0.13, mat('#6f4630', { kind: 'wood' }), 0.005);
  const tx = w * 0.06, tz = d * 0.2, gl = mat('#dfe9ea', { opacity: 0.28, rough: 0.05 });
  g.box(tx, 0, tz, 0.2, 0.004, 0.13, mat('#cfd8d8', { kind: 'gloss' })); for (const s of [-1, 1]) { g.box(tx + s * 0.1, 0, tz, 0.003, 0.028, 0.13, gl); g.box(tx, 0, tz + s * 0.065, 0.2, 0.028, 0.003, gl); g.rod([tx - 0.1, 0.029, tz + s * 0.065], [tx + 0.1, 0.029, tz + s * 0.065], 0.0018, brass); }
  const K: [number, number, number, number, string, string][] = [[-0.07, -0.03, 0.028, 0.075, '#e6d3a4', '#c8a867'], [-0.02, -0.035, 0.024, 0.1, '#efe4d6', '#efeeea'], [0.035, -0.03, 0.03, 0.06, '#d9b0a4', '#1c1c1e'], [0.075, -0.02, 0.02, 0.09, '#cfdadd', '#c8a867'], [-0.05, 0.03, 0.02, 0.05, '#c8876b', '#efeeea'], [0.01, 0.03, 0.026, 0.045, '#e8dfc0', '#c8a867'], [0.06, 0.03, 0.016, 0.07, '#b9c7a6', '#1c1c1e']];
  for (const [x, z, s, H, c, cap] of K) { g.box(tx + x, 0.005, tz + z, s, H, s * 0.8, mat(c, { opacity: 0.72, rough: 0.06 }), 0.004); g.cyl(tx + x, 0.005 + H, tz + z, s * 0.28, s * 0.28, 0.022, plastic(cap, 0.25), 14); }
}
/** Two timber shelves of folded linen, a tower of clear drawers and boxes: the cupboard in bedroom 2. */
export function linen(g: Builder, w: number, d: number, h: number) {
  const pine = mat('#b58f66', { kind: 'wood' }), T = ['#efece4', '#e3ddd1', '#d8d3ca', '#cfd3d6', '#f3f1ec', '#c9bfae'];
  for (const y of [0.86, 1.2]) { g.box(0, y, -d * 0.12, w, 0.02, d * 0.72, pine, 0.002); }
  let n = 0; for (const y of [0.88, 1.22]) for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.15 + i * ((w - 0.3) / 3), k = 2 + ((i + Math.round(y * 3)) % 3); for (let j = 0; j < k; j++) { const p = g.plush(x + noise(n, 1, 2) * 0.012, y + j * 0.062, -d * 0.12, 0.24, 0.064, 0.3, mat(T[(n * 5 + j) % 6], { kind: n % 2 ? 'terry' : 'fabric' }), { r: 0.026, puff: 0.004, wrinkle: 0.004 }); p.rotation.y = noise(n, j, 1) * 0.1; n++; } }
  // drawer tower
  const x0 = -w * 0.08, white = plastic('#eceae5', 0.45), clear = mat('#dfe5e6', { opacity: 0.55, rough: 0.25 }), H = 0.72;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(x0 + sx * 0.16, 0, -d * 0.2 + sz * 0.15, 0.022, H, 0.022, white, 0.004);
  for (let i = 0; i < 4; i++) { const y = 0.02 + i * 0.175; g.box(x0, y, -d * 0.2, 0.33, 0.014, 0.32, white); g.box(x0, y + 0.02, -d * 0.2 + 0.152, 0.29, 0.135, 0.006, clear); g.soft(x0, y + 0.02, -d * 0.2, 0.26, 0.1, 0.26, mat(['#b8453c', '#7c8fa0', '#d9c9a8', '#4c5a4a'][i], { kind: 'fabric' }), 0.03); }
  g.box(x0, H, -d * 0.2, 0.35, 0.014, 0.33, white); g.soft(x0, H + 0.014, -d * 0.2, 0.26, 0.1, 0.22, mat('#d2522c', { kind: 'fabric' }), 0.04);
  // spare duvet in its bag, folding step, bottles
  g.plush(w * 0.26, 0, d * 0.12, 0.36, 0.2, 0.36, mat('#ece8e0', { kind: 'fabric' }), { r: 0.07, puff: 0.02, wrinkle: 0.012 });
  const st = g.sub(w * 0.44, 0, -d * 0.02, 0, 0); st.g.rotation.z = -0.09; st.box(0, 0, 0, 0.03, 0.46, 0.3, plastic('#6fb3b8', 0.45), 0.01);
  for (let i = 0; i < 6; i++) { const c = ['#2f6b8f', '#e8e6df', '#1d1e20', '#b23a36', '#e8e6df', '#3f7a52'][i]; g.cyl(-w * 0.42 + (i % 3) * 0.075, 0, -d * 0.3 + Math.floor(i / 3) * 0.085, 0.028, 0.03, 0.2 + (i % 3) * 0.03, plastic(c, 0.35), 16); }
  void h;
}

/** Black plastic shelves with the things from the video: shoes in pairs, shoe boxes, loo rolls. */
export function shoeShelves(g: Builder, w: number, d: number, h: number) {
  const m = plastic('#1a1b1c', 0.55), n = 5, r = rnd(12); let q = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.022), 0, sz * (d / 2 - 0.022), 0.017, 0.017, h, m, 14);
  for (let i = 0; i < n; i++) {
    const y = 0.05 + i * ((h - 0.09) / (n - 1)), top = y + 0.03;
    g.box(0, y, 0, w, 0.03, d, m, 0.006); for (let k = 0; k < 6; k++) g.box(0, y + 0.0302, -d / 2 + (d / 6) * (k + 0.5), w - 0.05, 0.0006, 0.012, plastic('#0d0d0e'));
    let x = -w / 2 + 0.07;
    while (x < w / 2 - 0.09) {
      const kind = [0, 0, 1, 0, 2, 0, 1, 3][q++ % 8];
      if (kind === 0) { for (const f of [-1, 1] as const) { const s = g.sub(x + 0.05 + f * 0.047, top + 0.021, 0.0 + (r() - 0.5) * 0.02, 0, 0); s.g.rotation.set(Math.PI / 2, 0, (r() - 0.5) * 0.1); s.g.scale.setScalar(0.9 + r() * 0.1); trainer(s, q + i, f); } x += 0.215; }
      else if (kind === 1) { const c = ['#3a3c40', '#a9794c', '#d9d5cb', '#6d2f2a'][(q + i) % 4], H = Math.min(0.11, (h / n) * 0.5); for (let k = 0; k < 2; k++) { g.box(x + 0.09, top + k * (H + 0.002), 0, 0.185, H - 0.03, d * 0.86, mat(c, { rough: 0.85 }), 0.002); g.box(x + 0.09, top + k * (H + 0.002) + H - 0.032, 0, 0.192, 0.03, d * 0.88, mat(['#efece4', c][k], { rough: 0.8 }), 0.002); } x += 0.21; }
      else if (kind === 2) { for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) { const c = g.lathe(x + 0.055, top + j * 0.1, -0.05 + k * 0.115, [[0.021, 0], [0.053, 0], [0.055, 0.004], [0.055, 0.094], [0.053, 0.098], [0.021, 0.098], [0.021, 0]], mat('#f2f0eb', { kind: 'fabric' }), 28); void c; } x += 0.125; }
      else { g.plush(x + 0.08, top, 0, 0.17, 0.13, d * 0.7, mat(['#7a2f35', '#31485a', '#4b5a45'][i % 3], { kind: 'fabric' }), { r: 0.045, puff: 0.015, wrinkle: 0.012 }); x += 0.19; }
    }
  }
}

// ---------------------------------------------------------------- vegetables
const foliage = () => drawn('leaves', 512, 512, (g, W, H) => {
  const r = rnd(31), Q = W / 2;
  const cell = (cx: number, cy: number, f: () => void) => { g.save(); g.translate(cx * Q, cy * Q); g.beginPath(); g.rect(0, 0, Q, Q); g.clip(); f(); g.restore(); };
  const tone = (a: number, b: number, c: number) => { const k = 0.72 + r() * 0.5; return `rgb(${a * k},${b * k},${c * k})`; };
  // a ruffled lettuce leaf
  cell(0, 0, () => { g.fillStyle = tone(104, 142, 62); g.beginPath(); g.moveTo(Q * 0.5, Q); for (let i = 0; i <= 60; i++) { const a = -Math.PI * 1.32 + (i / 60) * Math.PI * 1.64, w = Q * (0.43 + 0.035 * Math.sin(i * 2.1) + 0.02 * r()); g.lineTo(Q * 0.5 + Math.cos(a + 0.5 - 0.02) * w * 0.9, Q * 0.46 + Math.sin(a + 0.5) * w); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(225,235,190,.7)'; g.lineWidth = 6; g.beginPath(); g.moveTo(Q * 0.5, Q); g.lineTo(Q * 0.5, Q * 0.16); g.stroke(); g.lineWidth = 2; g.strokeStyle = 'rgba(215,230,175,.5)'; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(Q * 0.5, Q * (0.92 - i * 0.085)); g.quadraticCurveTo(Q * (0.5 + s * 0.2), Q * (0.82 - i * 0.085), Q * (0.5 + s * 0.38), Q * (0.66 - i * 0.07)); g.stroke(); } });
  // a feathery carrot top
  cell(1, 0, () => { for (let k = 0; k < 5; k++) { const lean = (k - 2) * 0.14; g.strokeStyle = tone(86, 128, 60); for (let i = 0; i < 46; i++) { const t = i / 46, x = Q * (0.5 + lean * t * t * 1.5), y = Q * (1 - t * 0.92), L = Q * 0.13 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.06)) + 4; for (const s of [-1, 1]) { g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * L, y - L * 0.7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(x + s * L * 0.5, y - L * 0.35); g.lineTo(x + s * L * 0.65, y - L * 1.0); g.stroke(); } } } });
  // a sprig of herbs
  cell(0, 1, () => { g.strokeStyle = '#5b6f3c'; g.lineWidth = 5; g.beginPath(); g.moveTo(Q * 0.5, Q); g.quadraticCurveTo(Q * 0.54, Q * 0.5, Q * 0.5, Q * 0.08); g.stroke(); for (let i = 0; i < 34; i++) { const t = i / 34, s = i % 2 ? 1 : -1, x = Q * (0.51 + s * 0.02), y = Q * (0.96 - t * 0.88), L = Q * (0.24 - t * 0.13); g.save(); g.translate(x, y); g.rotate(s * (0.95 - t * 0.5)); g.fillStyle = tone(82, 122, 62); g.beginPath(); g.ellipse(0, -L * 0.55, L * 0.27, L * 0.56, 0, 0, 7); g.fill(); g.restore(); } });
  // chard: glossy leaf on a red stem
  cell(1, 1, () => { g.fillStyle = tone(66, 104, 52); g.beginPath(); g.ellipse(Q * 0.5, Q * 0.38, Q * 0.27, Q * 0.35, 0, 0, 7); g.fill(); g.strokeStyle = '#a2384a'; g.lineWidth = 12; g.beginPath(); g.moveTo(Q * 0.5, Q); g.lineTo(Q * 0.5, Q * 0.3); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(170,80,92,.75)'; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(Q * 0.5, Q * (0.66 - i * 0.08)); g.lineTo(Q * (0.5 + s * 0.2), Q * (0.54 - i * 0.075)); g.stroke(); } });
}, { cut: 0.45, rough: 0.6 });
/** Rows of salad, carrots, herbs and chard on top of a raised bed. */
export function vegetables(g: Builder, w: number, d: number, y: number) {
  const r = rnd(9), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const card = (x: number, z: number, turn: number, lean: number, W: number, H: number, k: number, y0 = y) => {
    const o = pos.length / 3, ca = Math.cos(turn), sa = Math.sin(turn), N = 3, u0 = (k % 2) * 0.5, v0 = k < 2 ? 0.5 : 0;
    for (let j = 0; j <= N; j++) { const t = j / N, out = Math.sin(lean * t) * H * t, up = Math.cos(lean * t * 0.9) * H * t; for (const s of [-1, 1]) { pos.push(x + ca * out - sa * s * W * 0.5, y0 + up, z + sa * out + ca * s * W * 0.5); nor.push(ca * 0.35, 0.9, sa * 0.35); uv.push(u0 + 0.25 + s * 0.245, v0 + 0.005 + t * 0.49); } }
    for (let j = 0; j < N; j++) { const a = o + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  };
  const long = w >= d, L = long ? w : d, S = long ? d : w, rows = Math.max(2, Math.round(S / 0.27));
  for (let q = 0; q < rows; q++) {
    const kind = [0, 1, 3, 2][q % 4], gap = [0.24, 0.085, 0.26, 0.16][[0, 1, 2, 3].indexOf(kind)] ?? 0.2, n = Math.floor((L - 0.16) / gap);
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + 0.12 + (i + 0.5) * ((L - 0.24) / n) + (r() - 0.5) * 0.06, b = -S / 2 + (q + 0.5) * (S / rows) + (r() - 0.5) * 0.06, x = long ? a : b, z = long ? b : a, big = 0.62 + r() * 0.6, t0 = r() * 6; if (r() < 0.07) continue;
      if (kind === 0) for (let l = 0; l < 13; l++) card(x, z, t0 + l * 2.4, 0.02 + (l / 13) * 1.25 + r() * 0.15, 0.13 * big, 0.16 * big, 0);
      else if (kind === 1) for (let l = 0; l < 3; l++) card(x, z, t0 + l * 2.1, 0.25 + r() * 0.3, 0.12 * big, 0.2 * big, 1);
      else if (kind === 2) for (let l = 0; l < 7; l++) card(x + (r() - 0.5) * 0.05, z + (r() - 0.5) * 0.05, t0 + l * 2.4, 0.3 + r() * 0.5, 0.1 * big, 0.17 * big, 2);
      else for (let l = 0; l < 7; l++) card(x, z, t0 + l * 2.4, 0.2 + r() * 0.6, 0.13 * big, 0.27 * big, 3);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.normalizeNormals(); g.geo(geo, foliage());
}

// ---------------------------------------------------------------- cloth on hooks
/** A dressing gown (or, light = true, a coat) hanging by its collar: thick, folded, sleeves down the sides. */
export function robe(g: Builder, color: string, len: number, seed: number, light = false) {
  const m = mat(color, { kind: light ? 'fabric' : 'terry', double: true }), NA = 72, NY = 34, pos: number[] = [], idx: number[] = [], y0 = 1.76, W = light ? 0.17 : 0.2, D = light ? 0.075 : 0.105;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const v = j / NY, a = (i / NA) * Math.PI * 2, sh = Math.min(1, v / 0.13), wide = 0.16 + 0.84 * Math.sin((sh * Math.PI) / 2) ** 0.8, flare = 1 + 0.16 * v;
    const fold = Math.min(1, v * 3) * (0.17 * Math.sin(a * 6 + seed * 1.7 + 1.6 * noise(a * 1.3, v * 1.5, seed)) + 0.12 * noise(a * 3.2 + seed, v * 2.2, seed + 4));
    const belt = light ? 0 : Math.exp(-(((v - 0.42) / 0.05) ** 2)) * 0.13;
    const x = Math.cos(a) * W * wide * flare * (1 + fold * 0.55 - belt), z = Math.sin(a) * D * (0.5 + 0.5 * wide) * (1 + fold * 1.5 - belt * 1.4) * (1 + 0.15 * v);
    pos.push(x, y0 - v * len - 0.02 * noise(a * 2, 1, seed) * v, 0.02 + D * 0.72 + Math.max(-D * 0.72, z));
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, c = a + NA + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), m);
  // sleeves: soft tapering tubes with a turned cuff
  for (const s of [-1, 1]) {
    const L = len * (light ? 0.62 : 0.56), c = new THREE.CatmullRomCurve3([v3(s * W * 0.5, y0 - 0.06, 0.07), v3(s * W * 0.98, y0 - 0.17, 0.085), v3(s * W * 1.12, y0 - L * 0.6, 0.105), v3(s * W * 1.06, y0 - L, 0.12)]);
    const t = new THREE.TubeGeometry(c, 30, light ? 0.044 : 0.058, 16), p = t.getAttribute('position'), q = v3(0, 0, 0);
    for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 17) / 30, o = c.getPointAt(k); q.fromBufferAttribute(p, i).sub(o).multiplyScalar(0.86 + 0.3 * k + 0.16 * noise(k * 7, (i % 17) * 0.5, seed + s) + (!light && k > 0.84 ? 0.22 : 0)); p.setXYZ(i, o.x + q.x, o.y + q.y, o.z + q.z); }
    t.computeVertexNormals(); g.geo(boxUV(t), m);
  }
  if (!light) { // shawl collar and a loose belt
    for (const s of [-1, 1]) g.tube([[s * 0.03, y0 - 0.005, 0.07], [s * 0.075, y0 - 0.1, 0.165], [s * 0.05, y0 - 0.28, 0.2], [s * 0.012, y0 - len * 0.42, 0.185]], 0.026, m, 26, false, 10);
    for (const s of [-1, 1]) g.tube([[s * 0.01, y0 - len * 0.42, 0.195], [s * 0.035, y0 - len * 0.5, 0.215], [s * 0.028, y0 - len * 0.68, 0.21]], 0.011, m, 14, false, 7);
  }
  g.tube([[0, y0 - 0.01, 0.05], [0, y0 + 0.03, 0.03], [0, y0 + 0.02, 0.012]], 0.005, mat('#d5d8da', { kind: 'chrome' }), 10);
}

// ---------------------------------------------------------------- books and bottles
const SPINES = ['#d9cebe', '#ece5d9', '#26231f', '#e3d8c4', '#c9b9a4', '#1f2227', '#d9a9a0', '#efe9df', '#cdbfa9', '#2c2a28', '#7d2f33', '#e6dccb', '#4f8a86', '#d8cdbb', '#3a3f4a', '#efe6d6'];
/** One book lying flat: boards, rounded spine and a block of pages set in from the edge. */
function flatBook(g: Builder, x: number, y: number, z: number, L: number, D: number, t: number, c: string, turn: number) {
  const b = g.sub(x, y, z, turn), m = mat(c, { rough: 0.62 });
  b.box(0, 0, 0, L, 0.0022, D, m); b.box(0, t - 0.0022, 0, L, 0.0022, D, m); b.box(0, 0, D / 2 - 0.0015, L, t, 0.003, m, 0.001);
  b.box(0, 0.0022, -0.002, L - 0.007, t - 0.0044, D - 0.007, mat('#e4dac5', { kind: 'fabric' }));
  b.box(L * 0.05, t * 0.3, D / 2 + 0.0002, L * 0.5, t * 0.36, 0.0006, mat(c === '#26231f' || c === '#1f2227' ? '#d9cebe' : '#3a3632', { rough: 0.7 }));
}
/** The reading pile that has crept along the bedroom wall. */
export function bookPile(g: Builder, w: number, d: number, h: number) {
  const r = rnd(77), cols = Math.max(1, Math.round(w / 0.24)); let k = 0;
  for (let c = 0; c < cols; c++) {
    let y = 0; const x = -w / 2 + (w / cols) * (c + 0.5), top = h * [1, 0.66, 0.34][c % 3];
    while (y < top) { const t = 0.013 + r() * 0.021; flatBook(g, x + (r() - 0.5) * 0.025, y, (r() - 0.5) * 0.022, 0.185 + r() * 0.05, Math.min(d * 0.95, 0.115 + r() * 0.04), t, SPINES[Math.floor(r() * SPINES.length)], (r() - 0.5) * 0.26); y += t; k++; }
  }
}
/** Pumps, tubes, jars and brushes along the bathroom ledge, either side of the mirror. */
export function toiletries(g: Builder, w: number, y: number, z: number) {
  const r = rnd(55), body = ['#efeeea', '#e6e3dc', '#1c1d1f', '#d8dedd', '#f3f1ec', '#caa79c', '#e9e6df', '#22262a', '#a9c2bd'];
  g.box(-w * 0.31, y, z, 0.24, 0.055, 0.085, plastic('#9aa3a6'), 0.006);
  const put = (x: number, zz: number, base: number) => {
    const c = body[Math.floor(r() * body.length)], m = plastic(c, 0.28), cap = plastic(['#1b1b1d', '#efeeea', '#c4c7c9'][Math.floor(r() * 3)], 0.3), k = Math.floor(r() * 5), s = 0.013 + r() * 0.007, H = 0.07 + r() * 0.07;
    if (k === 0) { g.lathe(x, base, zz, [[0, 0], [s, 0], [s * 1.05, 0.006], [s * 1.05, H * 0.75], [s * 0.45, H * 0.86], [s * 0.4, H * 0.92]], m, 22); g.cyl(x, base + H * 0.9, zz, s * 0.5, s * 0.55, 0.012, cap, 14); g.rod([x, base + H, zz], [x, base + H + 0.016, zz], 0.0022, cap); g.box(x, base + H + 0.015, zz + 0.008, 0.007, 0.005, 0.026, cap, 0.002); }
    else if (k === 1) { const t = g.lathe(x, base, zz, [[0, 0], [s * 0.85, 0], [s * 0.85, 0.018], [s * 0.95, 0.02], [s * 1.1, H * 0.6], [s * 1.25, H]], m, 22); t.scale.z = 0.62; g.cyl(x, base, zz, s * 0.88, s * 0.88, 0.02, cap, 18); }
    else if (k === 2) { g.cyl(x, base, zz, s * 1.5, s * 1.5, 0.03, m, 26); g.cyl(x, base + 0.03, zz, s * 1.55, s * 1.55, 0.014, cap, 26); }
    else if (k === 3) { g.cyl(x, base, zz, s, s, H * 1.05, m, 22); g.sphere(x, base + H * 1.05 - s * 0.35, zz, s, s * 0.35, s, m); g.cyl(x, base + H * 1.05, zz, s * 0.62, s * 0.66, 0.03, cap, 18); }
    else { g.cyl(x, base, zz, s * 0.95, s * 0.95, H * 0.6, m, 20); for (let q = 0; q < 3; q++) g.rod([x + (r() - 0.5) * 0.012, base + 0.01, zz], [x + (r() - 0.5) * 0.045, base + H * 1.15 + r() * 0.03, zz + (r() - 0.5) * 0.03], 0.0028, plastic(['#1b1b1d', '#efeeea', '#7fa5a0'][q], 0.3)); }
    if (k !== 2 && k !== 4) g.box(x, base + H * 0.22, zz + s * (k === 1 ? 0.66 : 1.03), s * 1.1, H * 0.3, 0.0008, mat(c === '#1c1d1f' || c === '#22262a' ? '#d9d6cf' : '#6d7274', { rough: 0.6 }));
  };
  for (let i = 0; i < 6; i++) put(-w * 0.31 - 0.095 + i * 0.038, z + (i % 2 ? 0.02 : -0.018), y + 0.012);
  for (let i = 0; i < 7; i++) put(w * 0.2 + i * 0.034, z + (i % 2 ? 0.028 : -0.01) + (r() - 0.5) * 0.01, y);
}
