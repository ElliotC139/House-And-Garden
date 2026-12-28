import * as THREE from 'three';
import { boxUV, drawn, drumMat, glassMat, glowMat, mat, shade, shadeMat } from '../scene/materials';
import { Builder, curtainGeo, drapeGeo, noise } from './builder';
import { bookPile, dressing, linen, shoeShelves, toiletries, tree, vegetables } from './detail';

// The pieces in our house, modelled from the walk-through video and photos. Each one is built to the
// size it's given, so it can still be resized in the app. Front faces local +z, backs sit at -z.

type Build = (g: Builder, w: number, d: number, h: number, c: string) => void;
const black = () => mat('#17181a', { kind: 'metal', rough: 0.5, metal: 0.3 });
const chrome = () => mat('#d5d8da', { kind: 'chrome' });
const brushed = () => mat('#b9bcbe', { kind: 'chrome', rough: 0.34 });
const white = () => mat('#f3f2ee', { kind: 'paint' });
const porcelain = () => mat('#f7f7f5', { kind: 'ceramic' });
const plastic = (c: string, rough = 0.4) => mat(c, { kind: 'plastic', rough });
const cloth = (c: string) => mat(c, { kind: 'fabric' });
const V2 = (a: number, b: number) => new THREE.Vector2(a, b);

function extrude(pts: number[][], depth: number, bevel = 0.004, seg = 14) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => V2(a, b))), { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: seg });
  g.translate(0, 0, bevel);
  return boxUV(g);
}
function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// ---------------------------------------------------------------- seating
function sofaBody(g: Builder, w: number, d: number, h: number, c: string, chaise = 0) {
  const arm = Math.min(0.2, w * 0.11), seatTop = Math.min(0.47, h * 0.56), foot = 0.13;
  const oak = mat('#b98f62', { kind: 'wood' });
  for (const sx of [-1, 1]) for (const z of [-d / 2 + 0.08, d / 2 - 0.1]) g.rod([sx * (w / 2 - 0.1), foot + 0.02, z], [sx * (w / 2 - 0.075), 0, z + Math.sign(z) * 0.02], 0.021, oak, 0.013);
  g.plush(0, foot, 0, w - 0.05, seatTop - foot - 0.14, d - 0.06, c, { r: 0.045, puff: 0.004, wrinkle: 0.002 });
  // back frame, raked and rounded along the top
  const back = g.plush(0, foot + 0.05, -d / 2 + 0.12, w - 0.1, h - foot - 0.12, 0.2, c, { r: 0.09, puff: 0.012, wrinkle: 0.003 });
  back.rotation.x = -0.09;
  // scroll arms: a slim side with a soft roll turning outwards
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - arm / 2);
    const prof: number[][] = []; const top = seatTop + 0.17, r = arm * 0.62;
    const N = 16;
    prof.push([-arm * 0.36, 0]);
    prof.push([-arm * 0.36, top - r * 1.4 - foot]);
    for (let i = 0; i <= N; i++) { const a = Math.PI * 1.02 - (i / N) * Math.PI * 1.36; prof.push([arm * 0.16 + Math.cos(a) * r, top - r - foot + Math.sin(a) * r]); }
    prof.push([arm * 0.4, top - r * 2.0 - foot]); prof.push([arm * 0.38, 0]);
    const geo = extrude(prof, d - 0.05, 0.02, 10);
    const m = g.geo(geo, c, x, foot, -(d - 0.05) / 2 + 0.01);
    if (sx < 0) { m.scale.x = -1; }
  }
  const n = w > 1.7 ? 3 : w > 1.1 ? 2 : 1, inner = w - arm * 2 + 0.03, cw = inner / n;
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + cw * (i + 0.5), long = chaise && i === n - 1;
    const sd = d - 0.3 + (long ? chaise : 0);
    g.plush(x, seatTop - 0.17, -d / 2 + 0.27 + sd / 2, cw - 0.008, 0.19, sd, c, { r: 0.045, puff: 0.014, wrinkle: 0.0065, seg: 14 });
    const b = g.plush(x, seatTop - 0.02, -d / 2 + 0.29, cw - 0.01, h - seatTop + 0.045, 0.19, c, { r: 0.06, puff: 0.017, wrinkle: 0.008, seg: 14 });
    b.rotation.x = -0.2;
  }
  if (chaise) {
    const cx = inner / 2 - cw / 2;
    g.plush(cx, foot, d / 2 + chaise / 2 - 0.05, cw - 0.03, seatTop - foot - 0.14, chaise + 0.06, c, { r: 0.045, puff: 0.004, wrinkle: 0.002 });
    for (const sx of [-1, 1]) g.rod([cx + sx * (cw / 2 - 0.1), foot + 0.02, d / 2 + chaise - 0.12], [cx + sx * (cw / 2 - 0.08), 0, d / 2 + chaise - 0.1], 0.021, oak, 0.013);
  }
  return { arm, seatTop, inner, cw };
}
export const sofa: Build = (g, w, d, h, c) => {
  const s = sofaBody(g, w, d, h, c);
  if (w > 1.4) {
    g.pillow(-w / 2 + s.arm + 0.23, s.seatTop + 0.02, -d / 2 + 0.46, 0.44, 0.44, 0.17, cloth('#d9c6ab'), [-0.42, 0.35, 0.1]);
    g.pillow(w / 2 - s.arm - 0.24, s.seatTop + 0.02, -d / 2 + 0.46, 0.44, 0.44, 0.17, cloth('#e2d5bf'), [-0.42, -0.3, -0.08]);
  }
};
/** Our green velvet sofa: three seats, scroll arms, the seat at the French-door end running out as a chaise. */
export const lsofa: Build = (g, w, d, h, c) => {
  const body = Math.min(0.98, d * 0.6);
  const b = g.sub(0, 0, -d / 2 + body / 2);
  const s = sofaBody(b, w, body, h, c, d - body);
  const teal = mat('#12424a', { kind: 'velvet' }), y = s.seatTop + 0.02, z = -body / 2;
  // the cushions that live on it: teal velvet at the back, linen ones with a fringe, and the embroidered tree
  b.pillow(w / 2 - 0.4, y + 0.02, z + 0.4, 0.48, 0.46, 0.2, teal, [-0.3, -0.12, 0.12]);
  b.pillow(w / 2 - 0.62, y, z + 0.6, 0.46, 0.44, 0.21, cloth('#dcc9ae'), [-0.5, -0.2, -0.12]);
  b.pillow(0.1, y + 0.01, z + 0.42, 0.45, 0.43, 0.19, teal, [-0.34, 0.1, -0.06]);
  b.pillow(-0.24, y, z + 0.52, 0.5, 0.42, 0.2, cloth('#d6c2a5'), [-0.52, 0.16, 0.06]);
  b.pillow(-w / 2 + s.arm + 0.23, y, z + 0.5, 0.42, 0.42, 0.17, cloth('#cbbd9c'), [-0.5, 0.42, 0.1]);
  // a dark sherpa throw over the end of the chaise
  const t = b.geo(drapeGeo(s.cw * 0.96, 0.5, { l: 0.1, r: 0.12, front: 0.2, back: 0 }, { seed: 4, folds: 0.02, rumple: 0.018, puff: 0.03 }), mat('#1d3030', { kind: 'terry' }), s.inner / 2 - s.cw / 2, s.seatTop + 0.07, body / 2 + (d - body) - 0.215);
  t.rotation.y = 0.05;
};
export const footstool: Build = (g, w, d, h, c) => {
  const oak = mat('#c9ab85', { kind: 'wood' }), leg = 0.095;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.rod([sx * (w / 2 - 0.1), leg + 0.01, sz * (d / 2 - 0.1)], [sx * (w / 2 - 0.085), 0, sz * (d / 2 - 0.085)], 0.019, oak, 0.011);
  // one upholstered block, dished a little where feet go, with a piped edge round the top
  const b = g.plush(0, leg, 0, w, h - leg, d, c, { r: 0.04, puff: 0.012, wrinkle: 0.004, seg: 16 }), p = b.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.05) { const u = (p.getX(i) / w) * 2, v = (p.getZ(i) / d) * 2, k = Math.max(0, 1 - u ** 4) * Math.max(0, 1 - v ** 4); p.setY(i, p.getY(i) - 0.016 * k + noise(u * 2.2, v * 2.2, 3) * 0.006 * k); }
  b.geometry.computeVertexNormals();
  const pts: number[][] = [], rx = w / 2 - 0.006, rz = d / 2 - 0.006, r = 0.045; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 4; k++) { const a = (a0 + k / 4) * Math.PI / 2; pts.push([sx * (rx - r) + Math.cos(a) * r, h - 0.03, sz * (rz - r) + Math.sin(a) * r]); }
  g.tube(pts, 0.0055, c, 120, true, 7);
};
/** Dark green tub dining chair on thin splayed black legs. */
export const chair: Build = (g, w, d, h, c) => {
  const seat = h * 0.55, col = black();
  for (const sx of [-1, 1]) { g.rod([sx * w * 0.3, seat - 0.04, d * 0.2], [sx * w * 0.44, 0, d * 0.4], 0.013, col, 0.008); g.rod([sx * w * 0.3, seat - 0.04, -d * 0.2], [sx * w * 0.42, 0, -d * 0.46], 0.013, col, 0.008); }
  g.rod([-w * 0.3, seat - 0.045, 0], [w * 0.3, seat - 0.045, 0], 0.01, col);
  g.plush(0, seat - 0.05, d * 0.03, w * 0.92, 0.085, d * 0.84, c, { r: 0.04, puff: 0.02, wrinkle: 0.003 });
  // one curved shell wrapping round from the arms, with three stitched channels
  const NU = 40, NV = 16, pos: number[] = [], idx: number[] = [];
  for (const side of [0, 1]) for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const u = (i / NU) * 2 - 1, v = j / NV, a = u * 1.28;
    const top = h - 0.02 - (h - seat - 0.02) * Math.min(1, (Math.max(0, Math.abs(u) - 0.3) / 0.7) ** 2 * 0.95);
    const y = seat - 0.02 + (Math.max(seat + 0.02, top) - seat + 0.02) * v;
    const lean = (y - seat) * 0.26, puffK = side ? 0.012 * (0.4 + Math.abs(Math.cos(u * Math.PI * 1.5))) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) : -0.004;
    const R = 0.02 * Math.sin(Math.PI * Math.min(1, Math.max(0, v))) ** 0.5 + puffK;
    const rx = w * 0.5 - (side ? 0.02 + R : 0), rz = d * 0.46 - (side ? 0.02 + R : 0);
    pos.push(Math.sin(a) * rx, y, d * 0.05 - Math.cos(a) * (rz + lean));
  }
  const S = NU + 1, T = S * (NV + 1);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * S + i, b = a + 1, e = a + S, f = e + 1; idx.push(a, f, b, a, e, f); idx.push(T + a, T + b, T + f, T + a, T + f, T + e); }
  for (let i = 0; i < NU; i++) { const a = NV * S + i; idx.push(a, T + a + 1, a + 1, a, T + a, T + a + 1); }
  for (let j = 0; j < NV; j++) for (const i of [0, NU]) { const a = j * S + i, e = a + S; if (i) idx.push(a, e, T + e, a, T + e, T + a); else idx.push(a, T + e, e, a, T + a, T + e); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  g.geo(boxUV(geo), mat(c, { kind: 'velvet', double: true }));
};
/** Curved ash rocking kneeling chair with oatmeal pads. */
export const kneelchair: Build = (g, w, d, h, c) => {
  const ash = mat('#cda676', { kind: 'wood' }), pad = cloth(c);
  for (const sx of [-1, 1]) {
    const x = sx * w * 0.36;
    g.tube([[x, h * 0.92, -d * 0.34], [x, h * 0.55, -d * 0.12], [x, 0.09, d * 0.16], [x, 0.03, d * 0.02], [x, 0.03, -d * 0.24], [x, 0.12, -d * 0.52]], 0.017, ash, 40, false, 8);
    g.tube([[x, 0.05, d * 0.1], [x, 0.035, d * 0.3], [x, 0.1, d * 0.47], [x, h * 0.42, d * 0.36]], 0.016, ash, 24);
  }
  for (const [y, z] of [[0.045, -d * 0.24], [0.06, d * 0.36], [h * 0.8, -d * 0.27]]) g.rod([-w * 0.36, y, z], [w * 0.36, y, z], 0.013, ash);
  g.plush(0, h - 0.07, -d * 0.24, w * 0.98, 0.075, d * 0.36, pad, { r: 0.035, puff: 0.014, wrinkle: 0.002 }).rotation.x = 0.26;
  for (const sx of [-1, 1]) g.plush(sx * w * 0.24, h * 0.44, d * 0.26, w * 0.38, 0.07, d * 0.34, pad, { r: 0.033, puff: 0.012, wrinkle: 0.002 }).rotation.x = -0.28;
};
export const officechair: Build = (g, w, d, h) => {
  const bk = plastic('#1b1c1f', 0.5), mesh = mat('#1b1c20', { kind: 'fabric', rough: 0.85, double: true }), al = brushed();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.cos(a), z = Math.sin(a);
    g.rod([x * 0.03, 0.105, z * 0.03], [x * w * 0.46, 0.075, z * w * 0.46], 0.021, al, 0.013);
    const wh = g.cyl(x * w * 0.46, 0, z * w * 0.46, 0.028, 0.028, 0.04, bk, 16); wh.rotation.set(0, -a, Math.PI / 2); wh.position.y = 0.028;
  }
  g.cyl(0, 0.09, 0, 0.024, 0.03, 0.2, bk, 18); g.cyl(0, 0.27, 0, 0.014, 0.014, 0.14, al, 14); g.box(0, 0.39, 0, 0.2, 0.045, 0.24, bk, 0.01);
  g.plush(0, 0.43, 0.03, w * 0.82, 0.075, d * 0.8, cloth('#1d1e21'), { r: 0.035, puff: 0.012 });
  const b = g.sub(0, 0.55, -d * 0.36, 0, -0.1), bh = h - 0.76, bw = w * 0.36;
  const loop = [[-bw * 0.72, 0, 0.03], [-bw, bh * 0.45, 0.02], [-bw * 0.94, bh * 0.95, -0.02], [0, bh, -0.04], [bw * 0.94, bh * 0.95, -0.02], [bw, bh * 0.45, 0.02], [bw * 0.72, 0, 0.03], [0, -0.02, 0.05]];
  b.tube(loop, 0.014, bk, 60, true);
  const N = 14, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1, v = j / N, ww = bw * (0.74 + 0.24 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2)); pos.push(u * ww, v * bh, 0.035 - 0.07 * v - 0.055 * (1 - u * u) + 0.03 * Math.exp(-(((v - 0.25) / 0.2) ** 2))); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); b.geo(boxUV(geo), mesh);
  b.tube([[0, -0.1, -0.05], [0, bh * 0.4, -0.09], [0, bh + 0.05, -0.08], [0, bh + 0.14, -0.04]], 0.017, bk, 24);
  b.rod([-bw * 0.9, bh * 0.75, -0.02], [0, bh * 0.4, -0.085], 0.012, bk); b.rod([bw * 0.9, bh * 0.75, -0.02], [0, bh * 0.4, -0.085], 0.012, bk);
  b.plush(0, bh + 0.07, -0.02, w * 0.46, 0.14, 0.05, cloth('#1d1e21'), { r: 0.024, puff: 0.01 }).rotation.x = -0.15;
  for (const sx of [-1, 1]) { g.tube([[sx * w * 0.3, 0.41, 0], [sx * w * 0.46, 0.44, -0.01], [sx * w * 0.47, 0.62, -0.02]], 0.017, bk, 16); g.soft(sx * w * 0.47, 0.62, 0.02, 0.085, 0.032, d * 0.42, bk, 0.015); }
};

// ---------------------------------------------------------------- tables and storage
export const table: Build = (g, w, d, h, c) => {
  g.box(0, h - 0.03, 0, w, 0.03, d, c);
  for (const [x, z] of [[0, d / 2 - 0.06], [0, -d / 2 + 0.06]]) g.box(x, h - 0.09, z, w - 0.14, 0.06, 0.02, shade(c, -0.12));
  g.legs(w, d, h - 0.03, 0.045, shade(c, -0.12), 0.02);
};
/** Thick rustic top on wide black plank legs. */
export const dining: Build = (g, w, d, h, c) => {
  const wood = mat(c, { kind: 'rustic' }), n = 5, t = 0.055;
  for (let i = 0; i < n; i++) g.box(0, h - t, -d / 2 + (d / n) * (i + 0.5), w, t, d / n - 0.0015, wood, 0.005);
  const leg = mat('#1a1918', { kind: 'paint', rough: 0.55 });
  for (const sx of [-1, 1]) { g.box(sx * (w / 2 - 0.17), 0, 0, 0.07, h - t, d * 0.62, leg, 0.004); g.box(sx * (w / 2 - 0.17), 0, 0, 0.11, 0.03, d * 0.78, leg, 0.004); }
  g.box(0, h * 0.3, 0, w - 0.36, 0.09, 0.05, leg, 0.004);
};
/** Round oak top on a drum of slim black wires. */
export const roundtable: Build = (g, w, d, h, c) => {
  void d; const r = w / 2, bk = black(), t = g.lathe(0, h - 0.022, 0, [[0, 0], [r - 0.004, 0], [r, 0.004], [r, 0.018], [r - 0.004, 0.022], [0, 0.022]], mat(c, { kind: 'wood' }), 64); void t;
  // black wire legs zig-zagging between a ring under the top and a smaller one on the floor
  const n = 9, R1 = r * 0.82, R0 = r * 0.66; for (const [y, rr] of [[h - 0.028, R1], [0.005, R0]]) { const ring = g.geo(new THREE.TorusGeometry(rr, 0.0042, 8, 56), bk, 0, y, 0); ring.rotation.x = Math.PI / 2; }
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = a + 3.1416 / n; for (const s of [a, a + 6.283 / n]) g.rod([Math.cos(b) * R0, 0.005, Math.sin(b) * R0], [Math.cos(s) * R1, h - 0.028, Math.sin(s) * R1], 0.0034, bk); }
};
/** The small dark corner table by the French doors: wood top, metal frame, two fabric drawers. */
export const side: Build = (g, w, d, h, c) => {
  g.box(0, h - 0.028, 0, w, 0.028, d, mat(c, { kind: 'rustic' }));
  const m = black(), x = w / 2 - 0.012, z = d / 2 - 0.012;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * x, 0, sz * z, 0.022, h - 0.028, 0.022, m, 0.002);
  for (const y of [0.09]) g.box(0, y, 0, w - 0.03, 0.014, d - 0.03, mat(c, { kind: 'rustic' }));
  for (const y of [0.13, 0.13 + (h - 0.19) / 2]) { g.box(0, y, 0, w - 0.05, (h - 0.2) / 2 - 0.012, d - 0.03, cloth('#33353a'), 0.006); g.box(0, y + (h - 0.2) / 2 - 0.05, d / 2 - 0.01, 0.09, 0.014, 0.012, mat('#6e4a2e', { kind: 'leather' })); }
};
export const consoleTable: Build = (g, w, d, h, c) => {
  g.box(0, h - 0.03, 0, w, 0.03, d, mat(c, { kind: 'rustic' }));
  const m = black();
  for (const sx of [-1, 1]) { for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.015), 0.022, h - 0.03, 0.022, m, 0.002); g.box(sx * (w / 2 - 0.02), 0.1, 0, 0.018, 0.018, d - 0.05, m, 0.002); }
  g.box(0, 0.1, 0, w - 0.05, 0.016, 0.016, m, 0.002);
  // books and a charger, as in the video
  g.box(-w * 0.32, h, 0, 0.12, 0.025, 0.17, plastic('#2b3540')); g.box(-w * 0.32, h + 0.025, 0, 0.11, 0.02, 0.16, plastic('#8d3b34'));
};
/** Black metal media unit with perforated doors and a dark stained top. */
export const tvunit: Build = (g, w, d, h, c) => {
  const m = mat('#1d1d1f', { kind: 'metal', rough: 0.55, metal: 0.35 }), dark = mat('#0c0c0d', { rough: 0.9 }), top = mat(c, { kind: 'rustic' });
  g.box(0, h - 0.03, 0, w, 0.03, d, top, 0.003);
  const leg = 0.1, bh = h - 0.03 - leg;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), 0.03, h - 0.03, 0.03, m, 0.002);
  g.box(0, leg, 0, w - 0.02, 0.02, d - 0.02, m); g.box(0, leg, -d / 2 + 0.012, w - 0.04, bh, 0.01, m);
  for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.012), leg, 0, 0.012, bh, d - 0.04, m);
  g.box(0, leg, 0, 0.014, bh, d - 0.03, m); g.box(0, leg + bh * 0.5, 0, w - 0.05, 0.012, d - 0.06, m);
  g.box(0, leg + 0.02, -0.02, w - 0.06, bh - 0.04, d - 0.1, dark);
  // framed mesh doors
  const n = 2, dw = (w - 0.06) / n, tex = perforated();
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.03 + dw * (i + 0.5), z = d / 2 - 0.006;
    for (const s of [-1, 1]) { g.box(x + s * (dw / 2 - 0.018), leg + 0.012, z, 0.03, bh - 0.02, 0.014, m, 0.002); g.box(x, s < 0 ? leg + 0.012 : leg + bh - 0.04, z, dw - 0.03, 0.03, 0.014, m, 0.002); }
    const p = new THREE.PlaneGeometry(dw - 0.05, bh - 0.06), uv = p.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (dw - 0.05), uv.getY(k) * (bh - 0.06));
    g.geo(p, tex, x, leg + bh / 2, z).castShadow = false;
    g.cyl(x + (i ? -1 : 1) * (dw / 2 - 0.05), leg + bh * 0.52, z + 0.012, 0.009, 0.009, 0.02, brushed(), 14).rotation.x = Math.PI / 2;
  }
};
let perf: THREE.MeshStandardMaterial | null = null;
function perforated() {
  if (perf) return perf;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#000';
  for (const [a, b] of [[16, 16], [48, 48]]) { x.beginPath(); x.arc(a, b, 12.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(55, 55); t.anisotropy = 8;
  perf = mat('#232325', { kind: 'metal', rough: 0.56, metal: 0.35 }).clone(); perf.alphaMap = t; perf.transparent = true;
  perf.onBeforeCompile = mat('#232325').onBeforeCompile; perf.customProgramCacheKey = () => 'lit';
  return perf;
}
export const tv: Build = (g, w, d, h) => {
  const b = plastic('#0f1012', 0.35);
  g.box(0, 0, 0, w * 0.42, 0.012, d, b, 0.005); g.box(0, 0.01, -0.02, 0.09, 0.07, 0.03, b);
  g.box(0, 0.055, -0.012, w, h - 0.055, 0.022, b, 0.006); g.box(0, 0.2, -0.035, w * 0.6, h * 0.45, 0.035, b, 0.014);
  g.box(0, 0.075, 0.0005, w - 0.018, h - 0.088, 0.003, mat('#07080b', { kind: 'gloss', rough: 0.07 }), 0.001);
  g.sphere(w * 0.42, 0.061, 0.001, 0.002, 0.002, 0.002, glowMat('#ff4030', 2));
};
export const recordplayer: Build = (g, w, d, h, c) => {
  g.box(0, 0.015, 0, w, h * 0.5, d, mat(c, { kind: 'wood' }), 0.006);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.018, 0.02, 0.016, plastic('#1b1b1b'), 16);
  const y = 0.015 + h * 0.5, R = d * 0.42;
  g.cyl(-w * 0.1, y, 0, R, R, 0.014, brushed(), 56); g.cyl(-w * 0.1, y + 0.014, 0, R * 0.98, R * 0.98, 0.003, plastic('#efece4', 0.25), 56);
  g.cyl(-w * 0.1, y + 0.017, 0, R * 0.33, R * 0.33, 0.0008, cloth('#c9bfa6'), 36); g.cyl(-w * 0.1, y + 0.014, 0, 0.003, 0.003, 0.014, chrome(), 8);
  g.cyl(w * 0.38, y, -d * 0.3, 0.022, 0.024, 0.035, brushed(), 20);
  g.tube([[w * 0.38, y + 0.04, -d * 0.3], [w * 0.37, y + 0.035, 0], [w * 0.3, y + 0.03, d * 0.22], [w * 0.2, y + 0.025, d * 0.26]], 0.0045, chrome(), 24);
  g.box(w * 0.19, y + 0.012, d * 0.265, 0.018, 0.014, 0.03, plastic('#1a1a1a')); for (const z of [0.3, 0.4]) g.cyl(w * 0.4, y, d * z, 0.011, 0.012, 0.014, plastic('#141414'), 18);
  const lid = mat('#e9f0f2', { opacity: 0.12, rough: 0.03 }), L = g.sub(0, y + 0.004, -d / 2 + 0.005, 0, -1.15);
  L.box(0, 0, d / 2, w - 0.01, 0.003, d - 0.01, lid); L.box(0, -0.05, d - 0.007, w - 0.01, 0.05, 0.003, lid); for (const s of [-1, 1]) L.box(s * (w / 2 - 0.006), -0.05, d / 2, 0.003, 0.05, d - 0.01, lid);
};
export const records: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'wood' });
  for (const y of [0, h / 2 - 0.009, h - 0.018]) g.box(0, y, 0, w, 0.018, d, m); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.009), 0, 0, 0.018, h, d, m); g.box(0, 0, -d / 2 + 0.004, w, h, 0.008, m);
  const cols = ['#1b1b1d', '#b8442f', '#e6dfcd', '#2f567f', '#c99434', '#30302e', '#6d3a5f', '#efeeea', '#3d6b57', '#d9825a', '#20334a', '#c7c2b4'];
  for (let r = 0; r < 2; r++) { let x = -w / 2 + 0.024, i = r * 5; while (x < w / 2 - 0.03) { const t = 0.0035 + ((i * 7) % 3) * 0.0012; const b = g.box(x, r * (h / 2) + 0.012, 0.01, t, Math.min(0.31, h / 2 - 0.035), d - 0.05, cloth(cols[(i * 5) % cols.length]), 0.0008); b.rotation.z = -0.02; x += t + 0.0012; i++; } }
};
/** White sit-stand desk with a riser shelf, laptop and mat. */
export const desk: Build = (g, w, d, h, c) => {
  const wh = mat(c, { kind: 'paint', rough: 0.4 }), fr = mat('#ececea', { kind: 'metal', rough: 0.4, metal: 0.1 });
  g.geo(extrudeFlat(w, d, 0.05, 0.026), wh, 0, h - 0.026, 0);
  for (const sx of [-1, 1]) { const x = sx * (w / 2 - 0.2); g.box(x, 0, 0, 0.075, 0.035, d - 0.06, fr, 0.008); g.box(x, 0.03, 0, 0.08, h * 0.52, 0.055, fr, 0.004); g.box(x, h * 0.45, 0, 0.068, h * 0.5, 0.043, fr, 0.004); g.box(x, h - 0.055, 0, 0.05, 0.03, d - 0.12, fr, 0.003); }
  g.box(0, h - 0.07, 0, w - 0.44, 0.04, 0.05, fr, 0.003); g.box(w / 2 - 0.16, h - 0.045, d / 2 - 0.05, 0.12, 0.02, 0.04, plastic('#1b1c1e'));
  g.box(0, h, 0.13, w * 0.58, 0.003, d * 0.42, mat('#cdb58f', { kind: 'leather' }), 0.001);
  // riser
  g.box(0, h + 0.085, -d / 2 + 0.14, w * 0.82, 0.016, 0.2, wh); for (const x of [-0.4, 0, 0.4]) g.box(x * w, h, -d / 2 + 0.14, 0.016, 0.085, 0.19, wh);
  laptop(g.sub(0, h + 0.101, -d / 2 + 0.15), '#a9acb0'); keyboard(g.sub(-0.13, h + 0.003, 0.12)); g.soft(0.2, h + 0.003, 0.14, 0.17, 0.02, 0.15, plastic('#1c1d20'), 0.008);
  // notebooks and a mug
  ['#c86f5a', '#e2b04a', '#4f8f9f'].forEach((k, i) => g.box(-w * 0.4, h + i * 0.012, d * 0.18, 0.15, 0.011, 0.21, cloth(k), 0.001).rotation.y = i * 0.06);
  g.lathe(-w * 0.33, h + 0.101, -d / 2 + 0.14, [[0.03, 0], [0.036, 0.004], [0.037, 0.08], [0.034, 0.08], [0.033, 0.01], [0, 0.008]], plastic('#3b8bb0', 0.25));
};
function extrudeFlat(w: number, d: number, r: number, t: number) {
  const g = new THREE.ExtrudeGeometry(roundRect(w, d, r), { depth: t - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelOffset: -0.002, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.002, 0); return boxUV(g);
}
function laptop(g: Builder, c: string) {
  const m = mat(c, { kind: 'metal', rough: 0.35, metal: 0.6 });
  g.box(0, 0, 0.02, 0.32, 0.012, 0.22, m, 0.004); g.box(0, 0.0122, -0.012, 0.27, 0.0008, 0.1, plastic('#17181a'));
  const s = g.sub(0, 0.012, -0.09, 0, -0.28); s.box(0, 0, 0, 0.32, 0.21, 0.006, m, 0.003); s.box(0, 0.008, 0.0035, 0.305, 0.193, 0.001, mat('#090a0c', { kind: 'gloss', rough: 0.1 }));
}
function keyboard(g: Builder, w = 0.3) {
  const b = plastic('#1a1b1d', 0.55); g.box(0, 0, 0, w, 0.014, 0.12, b, 0.004);
  const k = plastic('#26282b', 0.5); for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) g.box(-w / 2 + 0.018 + i * ((w - 0.036) / 13), 0.013, -0.045 + r * 0.0225, (w - 0.036) / 13 - 0.003, 0.005, 0.018, k, 0.001);
}
/** White top on black trapezium legs, set up the way the study is. */
export const vdesk: Build = (g, w, d, h) => {
  const bk = black();
  g.geo(extrudeFlat(w, d, 0.03, 0.028), mat('#eef0ef', { kind: 'paint', rough: 0.3 }), 0, h - 0.028, 0);
  for (const sx of [-1, 1]) { const x = sx * (w / 2 - 0.13), y = h - 0.03; g.box(x, y - 0.03, 0, 0.055, 0.03, d - 0.08, bk, 0.003); g.box(x, 0, 0, 0.055, 0.03, d * 0.42, bk, 0.003);
    for (const sz of [-1, 1]) { const a = new THREE.Vector3(x, y - 0.015, sz * (d / 2 - 0.06)), b = new THREE.Vector3(x, 0.015, sz * d * 0.19), m = g.box(0, 0, 0, 0.055, a.distanceTo(b) + 0.02, 0.03, bk, 0.003); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); } }
  g.box(0, h - 0.06, -d / 2 + 0.1, w - 0.3, 0.03, 0.03, bk);
  g.box(0, h, 0.1, w * 0.62, 0.003, d * 0.5, mat('#7c7f84', { kind: 'leather' }), 0.001);
  g.box(0.02, h, -0.05, 0.27, 0.09, 0.02, bk); laptop(g.sub(0.02, h + 0.09, -0.04), '#4a4c50'); keyboard(g.sub(0.03, h + 0.003, 0.2), 0.42); g.soft(0.33, h + 0.003, 0.2, 0.06, 0.03, 0.1, plastic('#151618'), 0.013);
  g.box(0.52, h, 0.14, 0.17, 0.012, 0.23, cloth('#f2efe8')).rotation.y = -0.25;
};
export const monitor: Build = (g, w, d, h) => {
  const b = plastic('#131416', 0.42);
  g.cyl(0, 0, 0, d * 0.46, d * 0.48, 0.012, b, 40).scale.x = 1.15; if (h > w * 1.4) { const sh = h - 0.08; g.rod([0, 0.01, -0.02], [0, h * 0.55, -0.045], 0.016, b); g.box(0, 0.07, 0, w, sh, 0.018, b, 0.005); g.box(0, h * 0.4, -0.02, w * 0.6, h * 0.3, 0.03, b, 0.012); g.box(0, 0.076, 0.0095, w - 0.012, sh - 0.012, 0.002, mat('#07080a', { kind: 'gloss', rough: 0.16 })); return; }
  g.rod([0, 0.01, -0.02], [0, h - w * 0.3, -0.045], 0.016, b);
  g.box(0, h - w * 0.58, 0, w, w * 0.58, 0.018, b, 0.005); g.box(0, h - w * 0.42, -0.02, w * 0.5, w * 0.28, 0.03, b, 0.012);
  g.box(0, h - w * 0.58 + 0.014, 0.0095, w - 0.012, w * 0.58 - 0.021, 0.002, mat('#07080a', { kind: 'gloss', rough: 0.16 }));
};
export const drawers: Build = (g, w, d, h, c) => {
  // Reclaimed-wood chest: chevron fronts, black cut-out pulls, rounded frame
  const frame = mat(shade(c, -0.12), { kind: 'rustic' }), n = h > 0.95 ? 5 : Math.max(2, Math.round(h / 0.25)), leg = 0.07;
  g.box(0, h - 0.035, 0, w, 0.035, d, frame, 0.012); for (const s of [-1, 1]) { g.box(s * (w / 2 - 0.016), leg, 0, 0.032, h - 0.035 - leg, d - 0.01, frame, 0.008); for (const z of [-1, 1]) g.box(s * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.045, leg + 0.01, 0.045, mat('#1c1a18', { kind: 'paint' })); }
  g.box(0, leg, 0, w - 0.05, 0.02, d - 0.02, frame); g.box(0, leg, -0.02, w - 0.06, h - leg - 0.04, d - 0.06, mat('#2a1d14'));
  const iw = w - 0.07, H = h - leg - 0.06, sizes = n === 5 ? [0.27, 0.23, 0.19, 0.16, 0.15] : Array(n).fill(1 / n); let y = h - 0.04;
  for (let i = 0; i < n; i++) { const fh = H * sizes[i]; y -= fh; chevron(g, 0, y + 0.004, d / 2 - 0.014, iw, fh - 0.008, c, i); pull(g, 0, y + fh - 0.034, d / 2 - 0.002, Math.min(0.13, iw * 0.28)); }
};
/** Boards laid in a zigzag, cut to a rectangle. */
function chevron(g: Builder, x: number, y: number, z: number, w: number, h: number, c: string, seed: number) {
  const tones = [shade(c, 0.02), c, shade(c, -0.07), shade(c, 0.045), shade(c, -0.03)], bw = 0.085;
  g.box(x, y, z - 0.006, w, h, 0.012, mat(shade(c, -0.3), { kind: 'rustic' }));
  let k = seed * 3;
  for (const s of [-1, 1]) for (let t = -h - w / 2; t < w; t += bw, k++) {
    // a 45° band clipped to its half of the drawer front
    let poly: number[][] = [[0, t], [w / 2, t + w / 2], [w / 2, t + w / 2 + bw * 0.985], [0, t + bw * 0.985]];
    for (const [side, lim] of [[1, 0], [-1, h]] as const) { const out: number[][] = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], ia = (a[1] - lim) * side >= 0, ib = (b[1] - lim) * side >= 0; if (ia) out.push(a); if (ia !== ib) { const q = (lim - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * q, lim]); } } poly = out; if (!poly.length) break; }
    if (poly.length < 3) continue;
    const sh = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([a, b]) => V2(a * s, b)))), p = sh.getAttribute('position'), uv = sh.getAttribute('uv');
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) * s, b = p.getY(i); uv.setXY(i, (a + b) * 0.707 + k * 0.37, (b - a) * 0.707 + k * 0.21); }
    const nr = sh.getAttribute('normal'); for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 0, 1);
    g.geo(sh, mat(tones[(k * 7 + (s > 0 ? 2 : 0)) % 5], { kind: 'rustic' }), x, y, z + 0.0006);
  }
}
function pull(g: Builder, x: number, y: number, z: number, w: number) {
  const s = roundRect(w, 0.026, 0.0125); const m = g.geo(new THREE.ShapeGeometry(s, 8), mat('#0f0d0c', { rough: 0.9 }), x, y + 0.012, z - 0.0105); m.castShadow = false;
}
export const bedside: Build = (g, w, d, h, c) => {
  const f = mat(shade(c, -0.08), { kind: 'rustic' }), fr = mat(c, { kind: 'rustic' }), leg = 0.1;
  g.box(0, h - 0.028, 0, w, 0.028, d, f, 0.008); for (const s of [-1, 1]) { g.box(s * (w / 2 - 0.012), leg, 0, 0.024, h - leg - 0.028, d - 0.008, f, 0.006); for (const z of [-1, 1]) g.rod([s * (w / 2 - 0.05), leg, z * (d / 2 - 0.05)], [s * (w / 2 - 0.035), 0, z * (d / 2 - 0.035)], 0.014, black(), 0.009); }
  g.box(0, leg, 0, w - 0.03, 0.02, d - 0.01, f); g.box(0, leg, -0.01, w - 0.04, h - leg - 0.03, d - 0.04, mat('#2a1d14'));
  const fh = (h - leg - 0.055) / 2; for (let i = 0; i < 2; i++) { const y = leg + 0.022 + i * (fh + 0.004); g.box(0, y, d / 2 - 0.014, w - 0.055, fh, 0.018, fr, 0.003); pull(g, 0, y + fh - 0.036, d / 2 + 0.0056, 0.1); }
};
/** Three-door white wardrobe, mirror in the middle, dark bow handles. */
export const mirrorwardrobe: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'paint' }), n = 3, dw = (w - 0.06) / n;
  g.box(0, 0.06, -0.01, w - 0.03, h - 0.12, d - 0.03, m); g.box(0, h - 0.06, 0, w + 0.03, 0.02, d + 0.02, m, 0.004); g.box(0, h - 0.045, 0.004, w + 0.05, 0.045, d + 0.035, m, 0.008); g.box(0, 0, -0.01, w - 0.02, 0.07, d - 0.03, m);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.03 + dw * (i + 0.5), y = 0.08, H = h - 0.15, z = d / 2 - 0.016, s = 0.075;
    if (i === 1) { for (const e of [-1, 1]) g.box(x + e * (dw / 2 - 0.02), y, z, 0.034, H, 0.02, m, 0.002); for (const yy of [y, y + H - 0.04]) g.box(x, yy, z, dw - 0.03, 0.04, 0.02, m, 0.002); mirrorPane(g, x, y + 0.035, z + 0.004, dw - 0.07, H - 0.07); }
    else { g.box(x, y, z - 0.006, dw - 0.004, H, 0.012, m); for (const e of [-1, 1]) g.box(x + e * (dw / 2 - s / 2 - 0.002), y, z + 0.003, s, H, 0.016, m, 0.002); for (const yy of [y, y + H * 0.42, y + H - s]) g.box(x, yy, z + 0.003, dw - s * 2, s, 0.016, m, 0.002); }
    const hx = x + (i === 0 ? 1 : i === 1 ? 1 : -1) * (dw / 2 - 0.03); bow(g, [hx, y + H * 0.4, z + 0.012], 0.11, true, '#2b2724', 0.005);
  }
};
export function mirrorPane(g: Builder, x: number, y: number, z: number, w: number, h: number) {
  const m = g.box(x, y, z, w, h, 0.004, mat('#f2f5f5', { rough: 0.02, metal: 1 })); const o = new THREE.Object3D(); o.position.set(x, y + h / 2, z + 0.0032); o.userData.mirror = [w, h]; g.g.add(o); return m;
}
/** Arched "bow" cabinet handle. */
export function bow(g: Builder, at: number[], len: number, vertical: boolean, c = '#1a1a1b', r = 0.007) {
  const [x, y, z] = at, m = mat(c, { kind: 'metal', rough: 0.45, metal: 0.4 }), k = len / 2;
  const pt = (t: number, o: number) => (vertical ? [x, y + t * k, z + o] : [x + t * k, y, z + o]);
  g.tube([pt(-1, 0), pt(-0.93, 0.016), pt(-0.5, 0.027), pt(0, 0.031), pt(0.5, 0.027), pt(0.93, 0.016), pt(1, 0)], r, m, 26, false, 8);
}
const BOOKS = ['#d9cebe', '#ece5d9', '#2b2825', '#e3d8c4', '#8c3a35', '#c9b9a4', '#1f2227', '#d9a9a0', '#efe9df', '#4b5a66', '#cdbfa9', '#e6dccb', '#6d7a5c', '#d8cdbb'];
/** Tall black ladder-style metal shelf packed with paperbacks. */
export const bookcase: Build = (g, w, d, h, c) => {
  const dark = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3, m = dark ? black() : mat(c, { kind: 'wood' }), n = Math.max(3, Math.round(h / 0.36));
  if (dark) for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.011), 0, sz * (d / 2 - 0.011), 0.022, h, 0.022, m, 0.002);
  else { for (const s of [-1, 1]) g.box(s * (w / 2 - 0.01), 0, 0, 0.02, h, d, m); g.box(0, 0, -d / 2 + 0.004, w, h, 0.008, m); }
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const y = Math.min(h - 0.02, 0.06 + ((h - 0.08) / n) * i); g.box(0, y, 0, w - 0.02, 0.018, d - 0.02, m, 0.002);
    if (dark && i) for (const s of [-1, 1]) g.box(s * (w / 2 - 0.011), y + 0.06, 0, 0.008, 0.008, d - 0.03, m, 0.001);
    if (i === n) break;
    const room = (h - 0.08) / n - 0.05; let x = -w / 2 + 0.04;
    if (i % 3 === 1) { for (const sx of [-0.24, 0.24]) { let yy = y + 0.018; while (yy < y + room) { const t = 0.016 + noise(k * 3.1, i, 2) * 0.007 + 0.006; g.box(sx * w, yy, 0.02, 0.185, t, 0.125, cloth(BOOKS[(k * 5) % 14]), 0.0015).rotation.y = noise(k, 1, 1) * 0.12; yy += t; k++; } } }
    else while (x < w / 2 - 0.045) { const t = 0.017 + (noise(k * 2.7, i, 5) + 1) * 0.009, bh = Math.min(room, 0.18 + noise(k * 1.3, 3, i) * 0.035); const b = g.box(x + t / 2, y + 0.018, 0.02 + noise(k, 9, 9) * 0.012, t - 0.0008, bh, 0.13, cloth(BOOKS[(k * 5 + i) % 14]), 0.0015); if (k % 9 === 8) b.rotation.z = -0.12; x += t + (k % 9 === 8 ? 0.02 : 0); k++; }
  }
};
export const books: Build = (g, w, d, h) => bookPile(g, w, d, h);
/** Wicker laundry basket, piled with washing left out. */
export const basket: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'wicker' }), r = 1;
  const b = g.lathe(0, 0, 0, [[0, 0], [r * 0.4, 0], [r * 0.43, 0.01], [r * 0.47, h * 0.4], [r * 0.5, h - 0.02], [r * 0.505, h], [r * 0.47, h], [r * 0.45, h - 0.04], [r * 0.4, 0.03], [0, 0.03]], m, 48);
  b.scale.set(w, 1, d);
  const rim = g.geo(new THREE.TorusGeometry(0.49, 0.022, 10, 56), m, 0, h, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(w, d, 0.6);
  for (const s of [-1, 1]) g.tube([[s * w * 0.49, h - 0.02, -0.06], [s * w * 0.55, h + 0.05, 0], [s * w * 0.49, h - 0.02, 0.06]], 0.009, m, 16);
};
export const shelving: Build = (g, w, d, h) => shoeShelves(g, w, d, h);
/** Two-tier black bar trolley, glasses below and bottles on top. */
export const trolley: Build = (g, w, d, h, c) => {
  const m = black(), top = h - 0.09, mir = mat('#2a2c2e', { kind: 'gloss', rough: 0.1 }); void c;
  for (const sx of [-1, 1]) { g.tube([[sx * (w / 2 - 0.01), 0.06, -d / 2 + 0.015], [sx * (w / 2 - 0.01), h * 0.5, -d / 2 + 0.015], [sx * (w / 2 - 0.01), h - 0.01, -d / 2 + 0.03], [sx * (w / 2 - 0.01), h - 0.01, d / 2 - 0.03], [sx * (w / 2 - 0.01), h * 0.5, d / 2 - 0.015], [sx * (w / 2 - 0.01), 0.06, d / 2 - 0.015]], 0.009, m, 48); for (const sz of [-1, 1]) { const k = g.cyl(sx * (w / 2 - 0.01), 0, sz * (d / 2 - 0.02), 0.03, 0.03, 0.022, plastic('#151515'), 22); k.rotation.z = Math.PI / 2; k.position.y = 0.03; } }
  for (const y of [0.14, top - 0.3, top]) { g.box(0, y, 0, w - 0.03, 0.01, d - 0.03, mir); for (const s of [-1, 1]) { g.rod([-w / 2 + 0.01, y + 0.055, s * (d / 2 - 0.016)], [w / 2 - 0.01, y + 0.055, s * (d / 2 - 0.016)], 0.005, m); g.rod([-w / 2 + 0.01, y + 0.005, s * (d / 2 - 0.016)], [w / 2 - 0.01, y + 0.005, s * (d / 2 - 0.016)], 0.005, m); } }
  const B: [string, number, string, string][] = [['#7a3b12', 0.036, '#e8dcc0', '#c9a24a'], ['#1c5a34', 0.034, '#f0efe6', '#d8d8d4'], ['#c98a35', 0.038, '#1c1c1c', '#a8322a'], ['#d9e4e4', 0.035, '#2e6da0', '#c8ccd0'], ['#33511d', 0.032, '#efe6cf', '#7d1f22'], ['#5e1d14', 0.036, '#f2ede0', '#1c1c1c'], ['#e4ebea', 0.033, '#f5f5f0', '#3a7a4a'], ['#a86418', 0.034, '#21364a', '#c9a24a'], ['#20222a', 0.036, '#c9a24a', '#c9a24a']];
  B.forEach(([col, r, lab, cap], i) => bottle(g, -w / 2 + 0.065 + (i % 5) * ((w - 0.13) / 4), top + 0.01, -d * 0.24 + Math.floor(i / 5) * d * 0.4 + (i % 2) * 0.02, r, 0.23 + noise(i, 4, 4) * 0.05, col, lab, cap));
  const gl = mat('#e8f0f0', { opacity: 0.22, rough: 0.02 });
  for (let i = 0; i < 6; i++) g.lathe(-w / 2 + 0.08 + (i % 3) * ((w - 0.16) / 2), top - 0.29, i < 3 ? -d * 0.2 : d * 0.2, i % 2 ? [[0.03, 0], [0.034, 0.09], [0.032, 0.09], [0.028, 0.006], [0, 0.006]] : [[0.032, 0], [0.032, 0.003], [0.004, 0.006], [0.004, 0.08], [0.03, 0.105], [0.038, 0.14], [0.031, 0.18], [0.03, 0.18], [0.036, 0.14], [0, 0.09]], gl, 24);
  for (let i = 0; i < 4; i++) bottle(g, -w / 2 + 0.08 + i * ((w - 0.16) / 3), 0.15, i % 2 ? 0.05 : -0.05, 0.037, 0.29, '#182a16', '#efe8d6', i % 2 ? '#6d1b22' : '#1b1b1b');
};
function bottle(g: Builder, x: number, y: number, z: number, r: number, h: number, c: string, label: string, cap: string) {
  g.lathe(x, y, z, [[0, 0], [r * 0.92, 0], [r, 0.006], [r, h * 0.56], [r * 0.9, h * 0.63], [r * 0.42, h * 0.74], [r * 0.36, h * 0.78], [r * 0.36, h * 0.93]], mat(c, { opacity: 0.86, rough: 0.05 }), 24);
  g.cyl(x, y + h * 0.9, z, r * 0.42, r * 0.42, h * 0.1, plastic(cap, 0.35), 18);
  g.cyl(x, y + h * 0.16, z, r * 1.012, r * 1.012, h * 0.28, mat(label, { kind: 'fabric', rough: 0.7 }), 24);
}
/** Coat hooks loaded with coats, over the hall radiator. */
export const coatrack: Build = (g, w, d, h) => {
  g.box(0, h - 0.06, -d / 2 + 0.01, w, 0.055, 0.018, mat('#6b4a30', { kind: 'wood' }));
  const n = 4; for (let i = 0; i < n; i++) { const x = -w / 2 + w / n * (i + 0.5); g.tube([[x, h - 0.03, -d / 2 + 0.02], [x, h - 0.045, -d / 2 + 0.06], [x, h - 0.01, -d / 2 + 0.08]], 0.006, black(), 12); }
  const C: [number, string, 'fabric' | 'terry', number][] = [[-0.36, '#1a2230', 'fabric', 0.96], [-0.12, '#17181b', 'fabric', 1], [0.13, '#8c7a58', 'fabric', 0.86], [0.36, '#cbb692', 'terry', 1]];
  C.forEach(([x, c, k, l], i) => coat(g, x * w, h - 0.03, -d / 2 + 0.07 + (i % 2) * 0.03, 0.2, (h - 0.06) * l, mat(c, { kind: k }), i));
};
/** A garment hanging from a hook: gathered at the neck, folds opening towards the hem, sleeves at the sides. */
export function coat(g: Builder, x: number, y: number, z: number, half: number, len: number, m: THREE.Material, seed: number) {
  const NA = 44, NY = 22, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const v = j / NY, a = (i / NA) * Math.PI * 2, open = 0.3 + 0.7 * Math.min(1, v * 8) ** 0.55;
    const f = 1 + (Math.sin(a * 5 + seed * 2 + noise(a, v * 2, seed) * 2) * 0.12 + noise(a * 2.2 + seed, v * 3, seed) * 0.16) * Math.min(1, v * 2.4);
    pos.push(Math.cos(a) * half * open * f * (1 + v * 0.12), -v * len - (Math.abs(Math.cos(a)) ** 2) * 0.05 * (1 - v), Math.max(-0.045, Math.sin(a) * half * 0.42 * open * f));
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, c = a + NA + 1; idx.push(a, c + 1, c, a, a + 1, c + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const dm = m.clone() as THREE.MeshStandardMaterial; dm.side = THREE.DoubleSide; dm.onBeforeCompile = m.onBeforeCompile; dm.customProgramCacheKey = m.customProgramCacheKey;
  g.geo(boxUV(geo), dm, x, y, z);
  for (const s of [-1, 1]) g.geo(boxUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * half * 0.55, -0.1, 0.02), new THREE.Vector3(s * half * 0.95, -len * 0.3, 0.035), new THREE.Vector3(s * half * 1.0, -len * 0.62, 0.05)]), 18, half * 0.27, 10)), m, x, y, z);
}

// ---------------------------------------------------------------- lamps
export const tablelamp: Build = (g, w, d, h, c) => {
  g.lathe(0, 0, 0, [[0, 0], [w * 0.24, 0], [w * 0.27, 0.01], [w * 0.27, h * 0.36], [w * 0.22, h * 0.42], [0.01, h * 0.44], [0.008, h * 0.6]], mat('#16171a', { kind: 'ceramic', rough: 0.35 }));
  g.lathe(0, h * 0.5, 0, [[w * 0.42, 0], [w * 0.36, h * 0.5]], shadeMat(c), 40).castShadow = false; void d;
  lampAt(g, h * 0.72, 0.22);
};
export const cornerlamp: Build = (g, w, d, h, c) => {
  g.lathe(0, 0, 0, [[0, 0], [w * 0.26, 0], [w * 0.26, 0.012], [0.02, 0.02], [0.007, 0.03], [0.007, h * 0.62]], brushed());
  g.lathe(0, h * 0.5, 0, [[w * 0.5, 0], [w * 0.36, h * 0.5]], shadeMat(c), 40).castShadow = false; void d; lampAt(g, h * 0.7, 0.9);
};
export const tripodlamp: Build = (g, w, d, h, c) => {
  const m = black(), y = h * 0.8;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; g.rod([Math.cos(a) * 0.025, y, Math.sin(a) * 0.025], [Math.cos(a) * w * 0.44, 0, Math.sin(a) * d * 0.44], 0.0095, m, 0.013); }
  g.cyl(0, y - 0.02, 0, 0.035, 0.035, 0.03, m); g.cyl(0, y, 0, 0.008, 0.008, 0.08, m, 10);
  g.lathe(0, h - 0.29, 0, [[w * 0.4, 0], [w * 0.32, 0.29]], shadeMat(c), 48).castShadow = false; lampAt(g, h - 0.14, 1.5);
};
/** Marks where a lamp's bulb is; the viewer lights the room from here in the evening. */
function lampAt(g: Builder, y: number, power: number) { const o = new THREE.Object3D(); o.position.y = y; o.userData.lamp = power; g.g.add(o); }
/** Tall linen drum on a white cord and ceiling rose. */
export const pendant: Build = (g, w, d, h, c) => {
  const wp = plastic('#f2f1ed', 0.5); void d;
  g.lathe(0, h - 0.045, 0, [[0.012, 0], [0.045, 0.012], [0.05, 0.03], [0.05, 0.045]], wp); g.cyl(0, 0.3, 0, 0.0035, 0.0035, h - 0.33, wp, 8); g.cyl(0, 0.22, 0, 0.018, 0.018, 0.09, wp, 16);
  for (const inner of [false, true]) g.geo(new THREE.CylinderGeometry(w / 2 - (inner ? 0.0015 : 0), w / 2 - (inner ? 0.0015 : 0), 0.3, 48, 1, true), drumMat(c, inner), 0, 0.15, 0).castShadow = false;
  for (const y of [0, 0.3]) { const t = g.geo(new THREE.TorusGeometry(w / 2, 0.0016, 6, 48), wp, 0, y, 0); t.rotation.x = Math.PI / 2; }
  g.sphere(0, 0.12, 0, 0.03, 0.045, 0.03, glowMat('#ffd9a0', 6)).castShadow = false;
};
export const ceilinglight: Build = (g, w) => { g.lathe(0, 0, 0, [[0, 0], [w * 0.36, 0.012], [w * 0.49, 0.045], [w * 0.5, 0.07], [w * 0.46, 0.08]], glowMat('#fff1dc', 3.2), 48); };
export const smokealarm: Build = (g, w, d, h) => { void d; g.lathe(0, 0, 0, [[0, 0], [w * 0.3, 0.002], [w * 0.36, h * 0.35], [w * 0.5, h * 0.55], [w * 0.5, h]], plastic('#f1f0ec', 0.5), 40); g.sphere(w * 0.2, -0.002, 0, 0.0025, 0.0025, 0.0025, glowMat('#4dff6a', 2)); };
export const socket: Build = (g, w, d, h) => { void d; const m = plastic('#f4f3ef', 0.35); g.box(0, 0, 0.004, w, h, 0.009, m, 0.003); if (w > 0.1) { for (const s of [-1, 1]) { g.box(s * w * 0.42, h * 0.62, 0.009, 0.012, 0.018, 0.004, m); for (const [a, b] of [[0, 0.52], [-0.011, 0.3], [0.011, 0.3]]) g.box(s * w * 0.21 + a, h * b, 0.0088, a ? 0.006 : 0.004, a ? 0.004 : 0.009, 0.0006, mat('#1a1a1a')); } } else g.box(0, h * 0.36, 0.0095, 0.018, h * 0.28, 0.005, m, 0.002); };

// ---------------------------------------------------------------- pictures
function framedPic(g: Builder, x: number, y: number, w: number, h: number, c: string, url: string, fw = 0.02, fd = 0.022, kind: 'paint' | 'metal' = 'paint') {
  const m = mat(c, { kind, rough: 0.35 });
  for (const s of [-1, 1]) { g.box(x + s * (w / 2 - fw / 2), y, 0, fw, h, fd, m, 0.0025); g.box(x, s < 0 ? y : y + h - fw, 0, w - fw * 2, fw, fd, m, 0.0025); }
  g.image(x, y + fw, fd * 0.1, w - fw * 2, h - fw * 2, url, 0.55);
  const gl = g.geo(new THREE.PlaneGeometry(w - fw * 2, h - fw * 2), mat('#ffffff', { opacity: 0.06, rough: 0.04 }), x, y + h / 2, fd * 0.2); gl.castShadow = false;
}
/** The six black-and-white photos over the sofa, in their real arrangement. */
export const gallery: Build = (g, w, d, h, c) => {
  void d; const X = w / 1.24, Y = h / 0.86, P: [string, number, number, number, number][] = [['g1', -0.415, 0.33, 0.41, 0.53], ['g4', -0.415, 0, 0.41, 0.29], ['g2', 0.0, 0.54, 0.35, 0.28], ['g5', 0.0, 0.02, 0.35, 0.48], ['g3', 0.385, 0.33, 0.33, 0.49], ['g6', 0.385, 0.03, 0.33, 0.26]];
  for (const [u, x, y, pw, ph] of P) framedPic(g, x * X, y * Y, pw * X, ph * Y, c, u, 0.017);
};
const print = (url: string, fw = 0.02, kind: 'paint' | 'metal' = 'paint'): Build => (g, w, d, h, c) => framedPic(g, 0, 0, w, h, c, url, fw, Math.max(0.015, d), kind);
export const print_sea = print('hall', 0.028), print_people = print('figures', 0.018), print_disco = print('disco', 0.014, 'metal'), print_redhair = print('redhair', 0.03), print_shirt = print('shirt', 0.045), picture = print('g3');
export const photoframe: Build = (g, w, d, h, c) => { const s = g.sub(0, 0, 0, 0, -0.18); void d; framedPic(s, 0, 0, w, h, c, 'photo', 0.022, 0.012); };

// ---------------------------------------------------------------- windows and floors
export const curtains: Build = (g, w, d, h, c) => {
  const bk = black(), y = h - 0.03, r = 0.014; g.rod([-w / 2 - 0.06, y, 0], [w / 2 + 0.06, y, 0], r, bk, r, 16);
  for (const s of [-1, 1]) { g.cyl(s * (w / 2 + 0.08), y - 0.022, 0, 0.022, 0.022, 0.044, bk, 20).rotation.z = Math.PI / 2; g.rod([s * w * 0.46, y, 0], [s * w * 0.46, y, -d / 2 - 0.03], 0.008, bk); }
  g.rod([0, y, 0], [0, y, -d / 2 - 0.03], 0.008, bk);
  const pw = Math.min(0.85, w * 0.3), m = mat(c, { kind: 'fabric', double: true });
  for (const s of [-1, 1]) { const x = s * (w / 2 - pw / 2 - 0.03); g.geo(curtainGeo(pw, h + 0.015, 5, Math.min(0.068, d * 0.5), s + 3), m, x, h + 0.005, 0); for (let i = 0; i < 10; i++) { const t = g.geo(new THREE.TorusGeometry(0.021, 0.004, 8, 20), bk, x - pw / 2 + (pw / 10) * (i + 0.5), y, 0); t.rotation.y = Math.PI / 2 + (i % 2 ? 0.5 : -0.5); } }
};
/** Roman blind, half lowered: a flat drop with soft folds stacked at the bottom. */
export const romanblind: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'stripes', double: true }), folds = 3, stack = Math.min(0.13, h * 0.35), N = 60, prof: number[][] = [[0.012, h]];
  for (let i = 0; i <= 10; i++) prof.push([0.012 + Math.sin(i * 0.9) * 0.0015, h - (h - stack) * (i / 10)]);
  for (let f = 0; f < folds; f++) for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI; prof.push([0.014 + Math.sin(a) * (0.02 + f * 0.006), stack - (stack / folds) * (f + (1 - Math.cos(a)) / 2)]); }
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let L = 0; prof.forEach(([z, y], j) => { if (j) L += Math.hypot(z - prof[j - 1][0], y - prof[j - 1][1]); for (let i = 0; i <= N; i++) { const u = i / N - 0.5; pos.push(u * w, y - Math.sin((u + 0.5) * Math.PI) * 0.006 * (j / prof.length), z - d / 2 + 0.01 + noise(u * 6, y * 5, 1) * 0.002); uv.push(u * w, -L); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(geo, m);
  g.box(0, h - 0.03, -d / 2 + 0.012, w, 0.03, 0.02, m);
};
/** White wooden slats with wide charcoal tapes. */
export const venetian: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'paint' }), tape = cloth('#3c3d40'); g.box(0, h - 0.065, 0.012, w + 0.01, 0.065, d + 0.02, m, 0.006);
  const n = Math.floor((h - 0.09) / 0.042); for (let i = 0; i < n; i++) g.box(0, 0.02 + i * 0.042, 0, w - 0.02, 0.003, 0.049, m, 0.001).rotation.x = 0.62; g.box(0, 0, 0, w - 0.02, 0.018, 0.05, m);
  for (const x of w > 0.7 ? [-0.36, 0, 0.36] : [-0.3, 0.3]) for (const z of [-1, 1]) g.box(x * w, 0.01, z * 0.021, 0.034, h - 0.07, 0.0015, tape);
  g.rod([w * 0.44, h * 0.35, 0.035], [w * 0.44, h - 0.06, 0.035], 0.0018, m); g.cyl(w * 0.44, h * 0.32, 0.035, 0.006, 0.009, 0.035, m, 12);
};
export const rug: Build = (g, w, d, h, c) => {
  const geo = new THREE.BoxGeometry(w, h, d, Math.ceil(w * 14), 1, Math.ceil(d * 14)), p = geo.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + noise(p.getX(i) * 4, 0, p.getZ(i) * 4) * 0.002); geo.computeVertexNormals();
  g.geo(boxUV(geo), g.surface === 'fabric' && w * d > 0.6 ? mat(c, { kind: 'jute' }) : c, 0, h / 2, 0).castShadow = false;
};
/** Coir mat with a blue-grey border and the dogs. */
export const doormat: Build = (g, w, d, h, c) => {
  g.box(0, 0, 0, w, h * 0.8, d, mat('#454f68', { kind: 'terry' })); g.box(0, 0.002, 0, w - 0.045, h, d - 0.045, mat(c, { kind: 'terry' }));
  const k = mat('#17130f', { kind: 'terry' }); for (const s of [-1, 1]) { const b = g.sub(s * w * 0.18, h + 0.0025, 0, 0);b.g.scale.setScalar(1.45); const f = (x: number, z: number, a: number, e: number, r = 0) => { const m = b.geo(new THREE.CircleGeometry(1, 20), k, x, 0, z); m.rotation.set(-Math.PI / 2, 0, r); m.scale.set(a, e, 1); m.castShadow = false; }; f(0, 0.02, 0.028, 0.07); f(s * 0.012, -0.075, 0.03, 0.024, 0.4); f(-s * 0.02, 0.1, 0.012, 0.045, 0.3); f(s * 0.026, 0.1, 0.012, 0.045, -0.25); f(-s * 0.035, 0.0, 0.035, 0.008, 0.7); }
};
export const greymat: Build = (g, w, d, h, c) => { g.box(0, 0, 0, w, h, d, mat(c, { kind: 'terry' })).castShadow = false; };

// ---------------------------------------------------------------- beds
function bedding(g: Builder, w: number, d: number, top: number, sage: boolean) {
  const linen = mat('#f4f1ea', { kind: 'bedlinen' }), n = w > 1.2 ? 2 : 1, pw = (w - 0.12) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.06 + pw * (i + 0.5);
    if (sage) g.pillow(x, top + 0.02, -d / 2 + 0.24, pw - 0.02, 0.46, 0.2, mat('#8a9078', { kind: 'bedlinen' }), [-0.72, 0.03, 0.02 * (i ? -1 : 1)]);
    g.pillow(x, top + (sage ? 0.03 : 0), -d / 2 + (sage ? 0.4 : 0.28), pw - 0.03, 0.46, 0.19, linen, [sage ? -0.86 : -1.2, -0.04, 0.03 * (i ? 1 : -1)]);
    if (sage) g.pillow(x * 0.86, top + 0.02, -d / 2 + 0.58, 0.44, 0.34, 0.14, mat('#e9dfcb', { kind: 'stripes' }), [-0.78, 0.12 * (i ? -1 : 1), 0.05]);
  }
  const len = d - 0.62;
  g.geo(drapeGeo(w + 0.02, len, { l: 0.27, r: 0.27, front: 0.24, back: 0 }, { seed: 2, folds: 0.022, puff: 0.065, rumple: 0.034 }), mat('#f3f0e9', { kind: 'bedlinen', double: true }), 0, top + 0.05, d / 2 - len / 2 + 0.01);
  // turned-back top edge
  const roll = g.plush(0, top + 0.02, -d / 2 + 0.66, w + 0.03, 0.1, 0.24, linen, { r: 0.045, puff: 0.012, wrinkle: 0.012, seg: 14 }); roll.rotation.x = 0.04;
}
export const stripebed: Build = (g, w, d, h, c) => {
  const t = mat(c, { kind: 'ticking' }), base = 0.36; for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.1), 0.025, 0.02, 0.05, mat('#22190f', { kind: 'wood' }), 14);
  const side = (x: number, z: number, W: number, D: number) => { const m = g.soft(x, 0.05, z, W, base - 0.05, D, t, 0.02); const p = m.geometry.getAttribute('position'), uv = m.geometry.getAttribute('uv'), nr = m.geometry.getAttribute('normal'); for (let i = 0; i < p.count; i++) if (Math.abs(nr.getY(i)) > 0.7) uv.setXY(i, W > D ? p.getX(i) : p.getZ(i), 0); };
  side(0, d / 2 - 0.03, w + 0.06, 0.06); side(-w / 2, 0.03, 0.06, d - 0.08); side(w / 2, 0.03, 0.06, d - 0.08); g.box(0, 0.08, 0.02, w - 0.04, base - 0.1, d - 0.1, cloth('#6c6a60'));
  g.plush(0, base - 0.02, 0.03, w - 0.05, 0.22, d - 0.1, mat('#f2efe8', { kind: 'fabric' }), { r: 0.05, puff: 0.006 });
  // camel-back headboard
  const hw = w / 2 + 0.04, s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(-hw, h - 0.2); s.bezierCurveTo(-hw, h - 0.13, -hw + 0.05, h - 0.115, -hw + 0.12, h - 0.11); s.bezierCurveTo(-hw * 0.55, h - 0.1, -hw * 0.5, h, 0, h); s.bezierCurveTo(hw * 0.5, h, hw * 0.55, h - 0.1, hw - 0.12, h - 0.11); s.bezierCurveTo(hw - 0.05, h - 0.115, hw, h - 0.13, hw, h - 0.2); s.lineTo(hw, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelOffset: -0.022, bevelSegments: 5, curveSegments: 20 }); const p = geo.getAttribute('position'), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getY(i) + p.getZ(i); } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.geo(geo, t, 0, 0, -d / 2 - 0.02);
  bedding(g, w, d, base + 0.19, true);
};
/** Black metal bed with a two-plank wooden headboard. With "wood" it's the spare bed: a bare white mattress. */
export const bed: Build = (g, w, d, h, c) => {
  const wood = mat(c, { kind: g.surface === 'wood' ? 'rustic' : g.surface }), m = black(), base = 0.33;
  for (const sx of [-1, 1]) { g.box(sx * (w / 2 - 0.02), 0, -d / 2 + 0.03, 0.04, h - 0.06, 0.04, m); g.box(sx * (w / 2 - 0.02), 0, d / 2 - 0.03, 0.04, base + 0.05, 0.04, m); g.box(sx * (w / 2 - 0.015), base - 0.06, 0, 0.03, 0.06, d - 0.05, m); g.box(sx * w * 0.2, 0, 0, 0.03, base - 0.04, 0.03, m); }
  g.box(0, base - 0.06, d / 2 - 0.03, w, 0.06, 0.03, m); for (let i = 0; i < 9; i++) g.box(0, base - 0.015, -d / 2 + 0.12 + i * ((d - 0.24) / 8), w - 0.05, 0.015, 0.05, m);
  for (let i = 0; i < 2; i++) { const b = g.box(0, h - 0.2 * (i + 1) - i * 0.012, -d / 2 + 0.05, w + 0.02, 0.2, 0.03, wood, 0.01); b.rotation.x = -0.04; }
  g.plush(0, base, 0.03, w - 0.03, 0.24, d - 0.1, mat('#f1efea', { kind: 'fabric' }), { r: 0.055, puff: 0.012, wrinkle: 0.0035, seg: 14 });
  for (const y of [0.05, 0.19]) g.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(roundRect(w - 0.012, d - 0.085, 0.06).getPoints(10).map((q) => new THREE.Vector3(q.x, 0, q.y)), true), 90, 0.005, 6, true), cloth('#dedbd3'), 0, base + y, 0.03);
  const p = mat('#f6f4ee', { kind: 'fabric' }); for (const s of w > 1.2 ? [-1, 1] : [0]) g.pillow(s * w * 0.25, base + 0.1, -d / 2 + 0.36, Math.min(0.68, w * 0.48), 0.45, 0.17, p, [-1.3, 0, s * 0.04]);
  if (g.surface !== 'wood' && g.surface !== 'rustic') bedding(g, w, d, base + 0.22, false);
};

// ---------------------------------------------------------------- kitchen
const worktop = () => mat('#d9cfc3', { kind: 'quartz' });
const PLINTH = 0.13, TOP = 0.038;
function carcass(g: Builder, w: number, d: number, h: number, c: string, up = true) {
  g.box(0, 0, -0.03, w, PLINTH, d - 0.1, mat('#eceae6', { kind: 'paint' })); g.box(0, PLINTH, -0.02, w - 0.002, h - PLINTH - TOP, d - 0.05, mat(c, { kind: 'paint' })); g.box(0, h - TOP, 0, w, TOP, d, worktop(), 0.003);
  if (up) g.box(0, h, -d / 2 + 0.009, w, 0.09, 0.018, worktop(), 0.002);
}
const front = (g: Builder, x: number, y: number, z: number, w: number, h: number, c: string) => g.box(x, y, z, w - 0.004, h - 0.004, 0.019, mat(c, { kind: 'paint', rough: 0.35 }), 0.0025);
export const base: Build = (g, w, d, h, c) => {
  carcass(g, w, d, h, c); const n = w > 0.65 ? 2 : 1, dw = w / n, H = h - PLINTH - TOP - 0.004;
  for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); front(g, x, PLINTH + 0.002, d / 2 - 0.036, dw, H, c); if (w > 0.28) bow(g, [x + (i ? -1 : 1) * (dw / 2 - 0.045), h - TOP - 0.13, d / 2 - 0.028], 0.16, true); }
};
export const drawerunit: Build = (g, w, d, h, c) => { carcass(g, w, d, h, c); const H = h - PLINTH - TOP, s = [0.4, 0.4, 0.2]; let y = PLINTH; for (const k of s) { front(g, 0, y + 0.002, d / 2 - 0.036, w, H * k, c); bow(g, [0, y + H * k - 0.045, d / 2 - 0.028], 0.16, false); y += H * k; } };
export const dishwasher: Build = (g, w, d, h, c) => { carcass(g, w, d, h, c); front(g, 0, PLINTH + 0.002, d / 2 - 0.036, w, h - PLINTH - TOP - 0.004, c); bow(g, [0, h - TOP - 0.05, d / 2 - 0.028], 0.16, false); };
export const hob: Build = (g, w, d, h, c) => {
  carcass(g, w, d, h, c, false); const st = brushed(), gl = mat('#08090b', { kind: 'gloss', rough: 0.06 }), z = d / 2 - 0.034;
  g.box(0, h, 0.045, w - 0.02, 0.006, d - 0.15, gl, 0.002); for (const [x, zz, r] of [[-0.14, -0.06, 0.075], [0.14, -0.06, 0.095], [-0.14, 0.15, 0.095], [0.14, 0.15, 0.075]]) { const t = g.geo(new THREE.RingGeometry(r - 0.0012, r, 48), mat('#4a4c50'), x, h + 0.0064, zz); t.rotation.x = -Math.PI / 2; t.castShadow = false; }
  const y0 = PLINTH + 0.075, H = h - TOP - y0 - 0.004; front(g, 0, PLINTH + 0.002, z, w, 0.07, c); g.box(0, y0, z, w - 0.008, H, 0.022, st, 0.002); g.box(0, y0 + 0.012, z + 0.009, w - 0.05, H - 0.115, 0.008, gl, 0.002);
  g.rod([-w * 0.38, y0 + H - 0.125, z + 0.045], [w * 0.38, y0 + H - 0.125, z + 0.045], 0.008, st); for (const s of [-1, 1]) { g.rod([s * w * 0.34, y0 + H - 0.125, z + 0.01], [s * w * 0.34, y0 + H - 0.125, z + 0.045], 0.007, st); const k = g.cyl(s * w * 0.34, 0, 0, 0.017, 0.019, 0.022, st, 24); k.rotation.x = Math.PI / 2; k.position.set(s * w * 0.32, y0 + H - 0.05, z + 0.02); }
  g.box(0, y0 + H - 0.068, z + 0.0112, 0.11, 0.034, 0.002, gl); g.box(0, y0 + H - 0.058, z + 0.0124, 0.045, 0.013, 0.0006, glowMat('#9fd8ff', 1.4));
  // tea towel over the rail
  const tw = curtainGeo(0.2, 0.36, 3, 0.007, 5); g.geo(tw, mat('#e4d5cc', { kind: 'fabric', double: true }), 0.1, y0 + H - 0.115, z + 0.058);
};
export const hood: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'paint' }); g.box(0, 0.03, -0.01, w - 0.002, h - 0.03, d - 0.02, m); front(g, 0, 0.032, d / 2 - 0.01, w, h - 0.034, c); bow(g, [0, 0.085, d / 2], 0.16, false); g.box(0, 0, 0, w - 0.01, 0.03, d - 0.005, brushed(), 0.002); for (const s of [-1, 1]) g.cyl(s * w * 0.28, -0.001, d * 0.22, 0.028, 0.028, 0.002, glowMat('#ffdcae', 4), 24); };
export const wallunit: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'paint' }), n = w > 0.65 ? 2 : 1, dw = w / n; g.box(0, 0, -0.01, w - 0.002, h, d - 0.02, m); for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); front(g, x, 0.001, d / 2 - 0.01, dw, h, c); bow(g, [x + (n === 1 ? -1 : i ? 1 : -1) * (dw / 2 - 0.05), 0.15, d / 2], 0.16, true); } };
export const tall: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'paint' }), y = 0.72; g.box(0, 0, -0.03, w, PLINTH, d - 0.1, m); g.box(0, PLINTH, -0.01, w - 0.002, h - PLINTH, d - 0.03, m); front(g, 0, PLINTH + 0.002, d / 2 - 0.014, w, y - PLINTH, c); front(g, 0, y, d / 2 - 0.014, w, h - y, c); bow(g, [w / 2 - 0.045, y + 0.12, d / 2 - 0.005], 0.16, true); bow(g, [w / 2 - 0.045, y - 0.12, d / 2 - 0.005], 0.16, true); };
/** Crackle-glazed 75 × 150 mm wall tiles in brick bond, cut to the size of the panel. Courses start at the bottom edge. */
export const crackletiles: Build = (g, w, d, h) => {
  const t = Math.max(0.0105, Math.min(d, 0.02)), geo = new THREE.BoxGeometry(w, h, t), p = geo.getAttribute('position'), n = geo.getAttribute('normal'), uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + w / 2 + (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : 0), Math.abs(n.getY(i)) > 0.5 ? 0.04 + p.getZ(i) : p.getY(i) + h / 2);
  g.geo(geo, mat('#1c4a37', { kind: 'crackle' }), 0, h / 2, -d / 2 + t / 2);
};
export const upstand: Build = (g, w, d, h) => { g.box(0, 0, 0, w, h, d, worktop(), 0.002); };
export const splashback: Build = (g, w, d, h) => {
  // brushed stainless: long horizontal scratches with a few brighter bands
  const m = drawn('brushedsteel', 512, 512, (c, W, H) => {
    c.fillStyle = '#d6d6d4'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { const k = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, q = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1; c.fillStyle = q > 0.5 ? `rgba(255,255,255,${0.02 + k * 0.035})` : `rgba(30,28,26,${0.012 + k * 0.022})`; c.fillRect(k * W - 120, q * 997 % H, 160 + k * 300, 1); }
  }, { rough: 0.3 });
  m.metalness = 0.72; const t = Math.max(0.004, d), geo = new THREE.BoxGeometry(w, h, t), p = geo.getAttribute('position'), uv = geo.getAttribute('uv'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.7 + 0.5, p.getY(i) / 0.8 + 0.5); g.geo(geo, m, 0, h / 2, 0);
};
/** One chunky wood wall shelf on slim black brackets. */
export const woodshelf: Build = (g, w, d, h, c) => {
  const b = g.box(0, 0, 0, w, h, d, mat(c, { kind: 'wood', rough: 0.5 }), 0.003), p = b.geometry.getAttribute('position'), uv = b.geometry.getAttribute('uv'), n = b.geometry.getAttribute('normal'), bk = black();
  for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i) + 0.4, p.getX(i));
  const k = w > 1.2 ? 3 : 2;
  for (let i = 0; i < k; i++) { const x = (w - 0.2) * (i / (k - 1) - 0.5); g.box(x, -0.09, -d / 2 + 0.004, 0.022, 0.09, 0.006, bk, 0.001); g.box(x, -0.006, -d / 2 + d * 0.38, 0.022, 0.006, d * 0.76, bk, 0.001); }
};
/** A framed poster waiting for its picture: black frame, white mount, plain paper. */
export const blankposter: Build = (g, w, d, h, c) => {
  const f = 0.018, m = mat(c, { rough: 0.45 });
  for (const s of [-1, 1]) { g.box(s * (w / 2 - f / 2), 0, 0, f, h, d, m, 0.002); g.box(0, s > 0 ? h - f : 0, 0, w - 2 * f, f, d, m, 0.002); }
  g.box(0, f, -d * 0.2, w - 2 * f, h - 2 * f, d * 0.3, mat('#f3f1ec', { rough: 0.9 }));
  const paper = drawn('blankposter', 512, 716, (x, W, H) => { x.fillStyle = '#d9d5cb'; x.fillRect(0, 0, W, H); x.fillStyle = '#a39d90'; x.font = '500 30px sans-serif'; x.textAlign = 'center'; x.fillText('your poster', W / 2, H / 2); }, { rough: 0.9 });
  const pl = new THREE.PlaneGeometry(w - 0.14, h - 0.14); g.geo(pl, paper, 0, h / 2, -d * 0.05 + 0.001);
};
/** Two chunky dark wood shelves turning the corner: one leg along the left wall of the item's right-hand side, one along its back. */
export const lshelves: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'wood', rough: 0.5 }), t = 0.032, dep = 0.17, bk = black();
  const board = (x: number, y: number, z: number, W: number, D: number, along: 'x' | 'z') => { const b = g.box(x, y, z, W, t, D, m, 0.003), p = b.geometry.getAttribute('position'), uv = b.geometry.getAttribute('uv'), n = b.geometry.getAttribute('normal'); for (let i = 0; i < p.count; i++) { const l = along === 'x' ? p.getX(i) : p.getZ(i), o = along === 'x' ? p.getZ(i) : p.getX(i); uv.setXY(i, (Math.abs(n.getY(i)) > 0.5 ? o : p.getY(i)) + y * 3.7, l + y * 1.3); } };
  for (const y of [0, h - t]) {
    board(w / 2 - dep / 2, y, 0, dep, d, 'z');
    board(-dep / 2, y, -d / 2 + dep / 2, w - dep, dep, 'x');
    // slim black brackets underneath
    for (const z of [-d / 2 + dep + 0.06, d / 2 - 0.07]) { g.box(w / 2 - 0.004, y - 0.09, z, 0.006, 0.09, 0.022, bk, 0.001); g.box(w / 2 - 0.065, y - 0.006, z, 0.13, 0.006, 0.022, bk, 0.001); }
    if (w - dep > 0.09) { const x = -w / 2 + 0.04; g.box(x, y - 0.09, -d / 2 + 0.004, 0.022, 0.09, 0.006, bk, 0.001); g.box(x, y - 0.006, -d / 2 + 0.065, 0.022, 0.006, 0.13, bk, 0.001); }
  }
};
/** Sink run: stainless bowl set into the worktop, drainer grooves and a tall chrome mixer. */
export const sink: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'paint' }), st = mat('#a9adaf', { kind: 'chrome', rough: 0.28 }), bw = 0.42, bd = 0.36, bx = -w * 0.14, bz = 0.03, wt = worktop();
  g.box(0, 0, -0.03, w, PLINTH, d - 0.1, m); g.box(0, PLINTH, -0.02, w - 0.002, h - PLINTH - 0.24, d - 0.05, m);
  const s = new THREE.Shape([V2(-w / 2, -d / 2), V2(w / 2, -d / 2), V2(w / 2, d / 2), V2(-w / 2, d / 2)]), hole = roundRect(bw, bd, 0.06).getPoints(8).map((q) => V2(q.x + bx, q.y - bz)); s.holes.push(new THREE.Path(hole));
  const top = new THREE.ExtrudeGeometry(s, { depth: TOP, bevelEnabled: false, curveSegments: 8 }); top.rotateX(-Math.PI / 2); g.geo(boxUV(top), wt, 0, h - TOP, 0); g.box(0, h, -d / 2 + 0.009, w, 0.09, 0.018, wt, 0.002);
  const bowl = g.soft(bx, h - 0.2, bz, bw + 0.012, 0.2 - 0.004, bd + 0.012, mat('#a9adaf', { kind: 'chrome', rough: 0.3 }).clone(), 0.055); const bm = bowl.material as THREE.MeshStandardMaterial; bm.side = THREE.BackSide; bm.onBeforeCompile = st.onBeforeCompile; bm.customProgramCacheKey = st.customProgramCacheKey; bowl.castShadow = false;
  g.cyl(bx, h - 0.197, bz, 0.035, 0.035, 0.003, st, 28); const rim = g.geo(new THREE.ExtrudeGeometry((() => { const q = roundRect(bw + 0.03, bd + 0.03, 0.07); q.holes.push(roundRect(bw, bd, 0.06) as unknown as THREE.Path); return q; })(), { depth: 0.002, bevelEnabled: false }), st, bx, h, bz); rim.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 6; i++) g.box(bx + bw / 2 + 0.12 + i * 0.035, h - 0.0005, bz, 0.006, 0.0014, bd - 0.05, mat('#b9b0a4', { kind: 'quartz' }));
  const n = 2, dw = w / n, H = h - PLINTH - TOP - 0.004; for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); front(g, x, PLINTH + 0.002, d / 2 - 0.036, dw, H, c); bow(g, [x + (i ? -1 : 1) * (dw / 2 - 0.045), h - TOP - 0.13, d / 2 - 0.028], 0.16, true); }
  const ch = chrome(), tz = -d / 2 + 0.085; g.cyl(bx, h, tz, 0.024, 0.026, 0.05, ch); g.tube([[bx, h + 0.04, tz], [bx, h + 0.2, tz], [bx, h + 0.3, tz + 0.05], [bx, h + 0.29, tz + 0.14], [bx, h + 0.21, tz + 0.165]], 0.011, ch, 40, false, 12); for (const q of [-1, 1]) { g.rod([bx, h + 0.055, tz], [bx + q * 0.055, h + 0.06, tz], 0.012, ch); g.rod([bx + q * 0.055, h + 0.06, tz], [bx + q * 0.075, h + 0.1, tz + 0.012], 0.005, ch); }
  g.lathe(bx + 0.13, h, tz + 0.01, [[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.11], [0.02, 0.13], [0.009, 0.135], [0.009, 0.16]], mat('#5a2f12', { opacity: 0.9, rough: 0.12 })); g.tube([[bx + 0.13, h + 0.16, tz + 0.01], [bx + 0.13, h + 0.175, tz + 0.02], [bx + 0.13, h + 0.17, tz + 0.05]], 0.005, black(), 10);
};
/** Black pipe rail bolted to the ceiling, S-hooks and green pans. */
/** Black iron pipe on two ceiling flanges, S-hooks bunched at one end, three speckled green pans hanging side-on. */
export const panrail: Build = (g, w, d, h) => {
  void d; const m = mat('#141415', { kind: 'metal', rough: 0.55, metal: 0.35 }), y = h - 0.095, R = 0.0165;
  g.rod([-w / 2 + 0.03, y, 0], [w / 2 - 0.03, y, 0], R, m, R, 20);
  for (const s of [-1, 1]) {
    g.tube([[s * (w / 2 - 0.05), y, 0], [s * (w / 2 - 0.012), y + 0.004, 0], [s * w / 2, y + 0.026, 0], [s * w / 2, h - 0.004, 0]], 0.0205, m, 20, false, 16);
    g.cyl(s * (w / 2 - 0.052), 0, 0, 0.0215, 0.0215, 0.012, m, 20).position.y = y;
    const f = g.lathe(s * w / 2, h - 0.026, 0, [[0.0205, 0], [0.024, 0.014], [0.05, 0.019], [0.052, 0.021], [0.052, 0.026], [0, 0.026]], m, 36); void f;
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; g.cyl(s * w / 2 + Math.cos(a) * 0.037, h - 0.0105, Math.sin(a) * 0.037, 0.0042, 0.0042, 0.003, mat('#3a3a3c', { kind: 'chrome', rough: 0.35 }), 10); }
  }
  // S-hooks: over the pipe, down, and round the other way
  const hook = (x: number, turn: number) => { const s = g.sub(x, y, 0, turn); s.tube([[0, -0.012, -0.021], [0, 0.012, -0.0185], [0, 0.0215, 0], [0, 0.013, 0.0185], [0, -0.012, 0.02], [0, -0.045, 0.006], [0, -0.068, -0.012], [0, -0.09, -0.012], [0, -0.104, 0.004], [0, -0.097, 0.021], [0, -0.08, 0.026]], 0.003, m, 44, false, 8); };
  ([[-0.36, 0.25], [-0.29, -0.3], [-0.19, 0.2], [-0.11, -0.25], [0.2, 0.15], [0.37, -0.15]] as const).forEach(([x, t]) => hook(x * w, t));
  const speck = (k: string, base: string) => drawn('pan' + k, 256, 256, (c, W, H) => { c.fillStyle = base; c.fillRect(0, 0, W, H); for (let i = 0; i < 420; i++) { const a = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(i * 78.233) * 24634.6345) % 1; c.fillStyle = `rgba(205,218,206,${0.12 + a * b * 0.5})`; const r = 0.5 + ((a * 7) % 1) * 1.1; c.beginPath(); c.arc(a * W, b * H, r, 0, 7); c.fill(); } }, { rough: 0.42 });
  const out = speck('out', '#3d4f47'), inn = speck('in', '#2f3b37'), grip = plastic('#161717', 0.5);
  ([[-0.19, 0.088, 0.078, -1.0], [0.2, 0.1, 0.09, -1.02], [0.37, 0.118, 0.052, -1.12]] as const).forEach(([X, r, dp, turn]) => {
    const s = g.sub(X * w, y - 0.102, 0.004, turn), cy = -0.178 - r;
    // the grip: a loop at the hook, a gentle bend, then the bracket on the pan's rim
    s.geo(new THREE.TorusGeometry(0.009, 0.0032, 8, 18), grip, 0, -0.004, 0).rotation.y = Math.PI / 2;
    s.tube([[0, -0.012, 0], [0, -0.06, 0.006], [0, -0.115, 0.004], [0, -0.158, -0.01], [0, -0.182, -0.016]], 0.0098, grip, 30, false, 12);
    // pan body, opening along +z, slightly flared, with a rolled rim
    const side = (pts: number[][], mt: THREE.Material) => { const p = s.lathe(0, 0, 0, pts, mt, 48); p.rotation.set(Math.PI / 2, 0, 0); p.position.set(0, cy, -dp / 2 - 0.012); };
    side([[0, 0], [r * 0.78, 0], [r * 0.88, 0.008], [r * 0.955, 0.03], [r, dp - 0.004], [r + 0.0025, dp], [r - 0.0015, dp + 0.002]], out);
    side([[r - 0.0015, dp + 0.002], [r - 0.005, dp - 0.004], [r * 0.925, 0.032], [r * 0.84, 0.012], [r * 0.74, 0.006], [0, 0.006]], inn);
  });
};
export const kettle: Build = (g, w, d, h, c) => {
  void d; const m = mat(c, { kind: 'gloss', rough: 0.28 }), r = w * 0.36; g.cyl(0, 0, 0, r * 1.05, r * 1.1, 0.018, plastic('#ecebe7')); g.lathe(0, 0.018, 0, [[0, 0], [r, 0], [r, 0.02], [r * 0.86, h * 0.78], [r * 0.8, h * 0.86], [r * 0.3, h * 0.9], [0, h * 0.9]], m, 40); g.sphere(0, h * 0.9, 0, 0.018, 0.012, 0.018, m);
  g.tube([[-r * 0.8, h * 0.82, 0], [-r * 1.5, h * 0.8, 0], [-r * 1.62, h * 0.5, 0], [-r * 1.3, h * 0.2, 0], [-r * 0.95, h * 0.16, 0]], 0.0115, m, 30); g.tube([[r * 0.75, h * 0.72, 0], [r * 1.05, h * 0.8, 0], [r * 1.2, h * 0.84, 0]], 0.014, m, 10);
};
export const toaster: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'chrome', rough: 0.25 }), b = plastic('#1a1b1c'); g.soft(0, 0.012, 0, w - 0.03, h - 0.012, d, m, 0.03); for (const s of [-1, 1]) { g.soft(s * (w / 2 - 0.02), 0.008, 0, 0.03, h - 0.012, d + 0.004, b, 0.013); g.box(0, h - 0.0015, s * d * 0.17, w * 0.72, 0.003, 0.026, mat('#0a0a0a'), 0.001); } g.box(w / 2, h * 0.62, 0, 0.022, 0.016, 0.032, b); };
export const airfryer: Build = (g, w, d, h, c) => { const m = plastic(c, 0.35); g.plush(0, 0, 0, w, h, d, m, { r: 0.075, puff: 0.012, wrinkle: 0 }); g.soft(0, h * 0.1, d / 2 - 0.012, w * 0.74, h * 0.5, 0.03, plastic('#121314', 0.2), 0.012); g.tube([[0, h * 0.42, d / 2 + 0.01], [0, h * 0.41, d / 2 + 0.06], [0, h * 0.24, d / 2 + 0.065]], 0.012, m, 14); g.soft(0, h * 0.94, 0.02, w * 0.4, 0.03, d * 0.34, plastic('#c9ccce', 0.3), 0.01); g.box(0, h * 0.95 + 0.021, 0.02, w * 0.28, 0.003, d * 0.2, mat('#0b0c0e', { kind: 'gloss' })); };
export const juicer: Build = (g, w, d, h, c) => { const b = plastic('#1b1c1d', 0.35); g.soft(0, 0, -d * 0.05, w * 0.72, h * 0.42, d * 0.8, b, 0.035); g.cyl(0, h * 0.4, 0, w * 0.24, w * 0.27, h * 0.28, mat('#2b2d2e', { opacity: 0.85, rough: 0.1 })); g.cyl(0, h * 0.67, 0, w * 0.12, w * 0.2, h * 0.25, b); g.lathe(0, h * 0.92, 0, [[w * 0.12, 0], [w * 0.22, 0.02], [w * 0.22, 0.035], [w * 0.05, 0.036]], b); g.rod([0, h * 0.45, d * 0.1], [0, h * 0.44, d * 0.4], 0.016, plastic(c)); g.lathe(w * 0.42, 0, d * 0.25, [[0, 0], [0.036, 0], [0.04, 0.13], [0.037, 0.13], [0.033, 0.005], [0, 0.004]], mat('#cfd3d3', { opacity: 0.35, rough: 0.05 })); };
/** Black ribbed bread drum. */
export const breadbin: Build = (g, w, d, h, c) => { const p: number[][] = [[0, 0], [1, 0]]; const n = 9; for (let i = 0; i < n; i++) p.push([1, (h * (i + 0.15)) / n], [0.965, (h * (i + 0.5)) / n], [1, (h * (i + 0.85)) / n]); p.push([1, h], [0.93, h + 0.006], [0, h + 0.006]); const m = g.lathe(0, 0, 0, p, plastic(c, 0.42), 48); m.scale.set(w / 2, 1, d / 2); g.sphere(0, h + 0.004, 0, 0.014, 0.012, 0.014, plastic(c)); };
export const spicerack: Build = (g, w, d, h) => {
  const m = black(), wood = mat('#b98a5b', { kind: 'wood' }), cap = ['#1c1c1c', '#1c1c1c', '#c5a33c', '#1c1c1c', '#8c2f22']; for (const s of [-1, 1]) { g.box(s * w / 2, 0, 0, 0.006, h, 0.006, m); g.tube([[s * w / 2, 0, -d / 2], [s * w / 2, h, -d / 2], [s * w / 2, h, -d * 0.1], [s * w / 2, h * 0.5, d * 0.35], [s * w / 2, 0, d / 2]], 0.0035, m, 20); }
  for (let r = 0; r < 3; r++) { const y = (r * h) / 3.1, z = d * 0.3 - r * d * 0.28; g.box(0, y, z, w, 0.004, 0.055, m); g.box(0, y + 0.012, z + 0.03, w, 0.024, 0.007, wood); for (let i = 0; i < 7; i++) { const x = -w / 2 + 0.028 + (i * (w - 0.056)) / 6; g.cyl(x, y + 0.004, z, 0.019, 0.019, 0.062, mat(['#8a4a1f', '#b98b2c', '#5b6a2e', '#a23a22', '#d9cdb0', '#3f2a1c', '#c97b2a'][(i * 3 + r) % 7], { opacity: 0.93, rough: 0.12 }), 16); g.cyl(x, y + 0.066, z, 0.0195, 0.0195, 0.014, plastic(cap[(i + r) % 5]), 16); } }
};
export const wallspice: Build = (g, w, d, h) => {
  const m = black(), n = 4; for (let r = 0; r < n; r++) { const y = (r * h) / n; for (const yy of [0.006, 0.05]) { g.tube([[-w / 2, y + yy, -d / 2], [-w / 2, y + yy, d / 2], [w / 2, y + yy, d / 2], [w / 2, y + yy, -d / 2]], 0.003, m, 30); } for (let i = 0; i <= 8; i++) { const x = -w / 2 + (i * w) / 8; g.rod([x, y + 0.006, d / 2], [x, y + 0.05, d / 2], 0.002, m, 0.002, 6); g.rod([x, y + 0.006, -d / 2], [x, y + 0.006, d / 2], 0.002, m, 0.002, 6); }
    const I = [['#1d7f86', '#1a1a1a'], ['#a3201c', '#a3201c'], ['#2b1710', '#1c1c1c'], ['#d98a2b', '#f1e6cf'], ['#d8c3a4', '#c98d2c']]; for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.045 + (i * (w - 0.09)) / 3, [a, b] = I[(i + r * 2) % 5]; if (r === 1) { g.cyl(x, y + 0.01, 0, 0.034, 0.034, 0.075, mat('#cfa97d', { opacity: 0.95, rough: 0.15 }), 20); g.cyl(x, y + 0.085, 0, 0.034, 0.034, 0.012, brushed(), 20); } else bottle(g, x, y + 0.01, 0, 0.026, 0.15 + noise(i, r, 1) * 0.03, a, '#efe8da', b); } }
};
export const waterjug: Build = (g, w, d, h, c) => { const m = mat(c, { opacity: 0.32, rough: 0.04 }), l = plastic('#eef0f0', 0.3); g.plush(0, 0, 0.01, w, h - 0.03, d * 0.72, m, { r: 0.05, puff: 0.006, wrinkle: 0 }); g.soft(0, h - 0.045, 0.01, w + 0.004, 0.03, d * 0.76, l, 0.014); g.soft(0, h * 0.38, 0.02, w * 0.6, h * 0.45, d * 0.36, mat('#dfe6e8', { opacity: 0.55, rough: 0.2 }), 0.03); g.tube([[0, h - 0.04, -d * 0.34], [0, h - 0.05, -d * 0.5], [0, h * 0.4, -d * 0.5], [0, h * 0.26, -d * 0.35]], 0.011, l, 24); };
export const saltpepper: Build = (g, w, d, h) => { void d; const m = brushed(); for (const s of [-1, 1]) g.lathe(s * w * 0.27, 0, 0, [[0, 0], [0.026, 0], [0.026, h * 0.62], [0.024, h * 0.63], [0.024, h * 0.65], [0.026, h * 0.66], [0.026, h * 0.94], [0.018, h], [0, h]], m, 28); };
export const knifeblock: Build = (g, w, d, h, c) => { const s = g.sub(0, 0, 0.01, 0, -0.16); s.box(0, 0.006, 0, w, h * 0.66, d * 0.6, plastic(c, 0.3), 0.01); for (let i = 0; i < 6; i++) { const k = s.box(-w * 0.3 + (i % 3) * w * 0.3, h * 0.6, (i < 3 ? -1 : 1) * d * 0.14, 0.02, 0.1 + (i % 2) * 0.02, 0.014, plastic('#111213', 0.35), 0.005); k.rotation.x = 0.03; } };
/** Pink and red carnations in a glass jar. */
export const flowers: Build = (g, w, d, h, c) => {
  const gl = mat('#dfeceb', { opacity: 0.22, rough: 0.02 }), st = mat('#4f7a3a', { kind: 'plastic', rough: 0.6 }), H = h * 0.42, dried = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).s < 0.45; void d;
  if (dried) g.box(0, 0, 0, w * 0.36, H, w * 0.36, mat('#7d6d57', { opacity: 0.85, rough: 0.1 })); else g.lathe(0, 0, 0, [[0, 0], [w * 0.18, 0], [w * 0.21, 0.02], [w * 0.2, H * 0.8], [w * 0.15, H * 0.9], [w * 0.17, H]], gl, 32);
  for (let i = 0; i < 17; i++) { const a = i * 2.4, r = w * (0.1 + 0.42 * Math.sqrt(i / 17)), y = h * (0.98 - 0.3 * (i / 17)) + noise(i, 1, 1) * 0.02, x = Math.cos(a) * r, z = Math.sin(a) * r; g.tube([[x * 0.1, 0.02, z * 0.1], [x * 0.35, H, z * 0.35], [x * 0.95, y - 0.02, z * 0.95]], 0.0019, st, 10, false, 5);
    const cc = dried ? ['#6d3029', '#c9a27a', '#8a4a36', '#d9c3a0'][i % 4] : i % 4 === 0 ? '#f0a3a8' : i % 5 === 0 ? '#e65f86' : c; bloom(g, x, y, z, (dried ? 0.042 : 0.027) + noise(i, 7, 1) * 0.006, mat(cc, { kind: 'fabric', double: true }), i); if (i % 2) for (const q of [0, 1]) leaf(g, x * (0.5 + q * 0.2), H + (y - H) * (0.3 + q * 0.3), z * (0.5 + q * 0.2), a + q * 2, 0.05, 0.007, '#5a8444'); }
};
function bloom(g: Builder, x: number, y: number, z: number, r: number, m: THREE.Material, seed: number) {
  const geo = new THREE.SphereGeometry(r, 18, 12), p = geo.getAttribute('position'); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), e = p.getY(i) / r, k = 1 + 0.24 * Math.sin(a * 9 + seed + e * 14) * (0.4 + e * 0.5) + noise(a * 3, e * 4, seed) * 0.18; p.setXYZ(i, p.getX(i) * k, p.getY(i) * (e > 0 ? 0.75 : 1) * (1 + 0.12 * Math.sin(a * 7 + e * 9)), p.getZ(i) * k); } geo.computeVertexNormals(); g.geo(geo, m, x, y, z);
}
function leaf(g: Builder, x: number, y: number, z: number, a: number, l: number, w: number, c: string, droop = 0.4) {
  const N = 6, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= N; i++) { const t = i / N, ww = w * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8, yy = t * l * 0.35 - t * t * l * droop; for (const s of [-1, 0, 1]) pos.push(t * l, yy + Math.abs(s) * ww * 0.25, s * ww); } for (let i = 0; i < N; i++) for (const k of [0, 1]) { const q = i * 3 + k; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const m = g.geo(boxUV(geo), mat(c, { kind: 'plastic', rough: 0.5, double: true }), x, y, z); m.rotation.y = -a; return m;
}
/** Trailing pothos in a terracotta-pink pot with white flecks. */
export const pothos: Build = (g, w, d, h, c) => {
  void d; const r = w * 0.3, ph = h * 0.42; g.lathe(0, 0, 0, [[0, 0], [r * 1.05, 0], [r * 1.1, 0.012], [r * 0.85, 0.013]], porcelain()); g.lathe(0, 0.012, 0, [[0, 0], [r * 0.78, 0], [r, ph], [r * 0.92, ph], [r * 0.86, ph * 0.86], [0, ph * 0.86]], mat(c, { rough: 0.7 }), 36);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + k * 0.2, y = ph * (0.2 + k * 0.2), rr = r * (0.78 + 0.22 * (y / ph)) + 0.0008; const m = g.box(Math.cos(a) * rr, y + 0.012, Math.sin(a) * rr, 0.0015, ph * 0.13, 0.004, mat('#f0dfd2')); m.rotation.y = -a; }
  for (let v = 0; v < 3; v++) { const a = [2.5, 0.9, 4.4][v], len = [0.34, 0.12, 0.05][v], pts = [[0, ph, 0], [Math.cos(a) * r * 0.9, ph + 0.1 + (v % 2) * 0.08, Math.sin(a) * r * 0.9], [Math.cos(a) * r * 1.7, ph + 0.02, Math.sin(a) * r * 1.7], [Math.cos(a) * r * 2.1, ph - len, Math.sin(a) * r * 2.0]]; g.tube(pts, 0.0022, mat('#5f8a45', { kind: 'plastic' }), 24, false, 5); const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number])))); for (let i = 3; i < 9; i += v ? 2 : 1) { const p = cv.getPoint(i / 9); leaf(g, p.x, p.y, p.z, a + (i % 2 ? 1 : -1) * 0.9, 0.08, 0.029, i % 3 ? '#4c7a3e' : '#7c9c55', 0.8); } }
};
/** Tall slim white pedal bin beside the fridge. */
export const bin: Build = (g, w, d, h, c) => { const m = plastic(c, 0.38), body = new THREE.ExtrudeGeometry(roundRect(w, d, Math.min(w, d) * 0.42), { depth: 1, bevelEnabled: false, curveSegments: 18 }); body.rotateX(-Math.PI / 2); const b = g.geo(boxUV(body), m, 0, 0.012, 0); b.scale.y = h - 0.07; for (let i = 0; i < 2; i++) { const l = g.geo(body.clone(), m, 0, h - 0.058 + i * 0.02, 0); l.scale.set(1.012 - i * 0.02, 0.022, 1.012 - i * 0.02); } g.soft(0, 0.004, d / 2 + 0.018, w * 0.34, 0.012, 0.05, brushed(), 0.005); };
export const pedalbin: Build = (g, w, d, h, c) => (h > 0.5 ? bin(g, w, d, h, c) : (g.soft(0, 0, 0, w, h - 0.03, d, plastic(c, 0.4), 0.02), g.soft(0, h - 0.035, 0, w + 0.004, 0.035, d + 0.004, plastic(shade(c, 0.2), 0.35), 0.014), g.box(0, 0.004, d / 2 + 0.01, w * 0.4, 0.008, 0.03, brushed())));
export const tumbledryer: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'gloss', rough: 0.3 }); g.box(0, 0, 0, w, h, d, m, 0.012); g.box(0, h - 0.13, d / 2, w - 0.02, 0.11, 0.008, plastic('#f0f0ee')); const z = d / 2; const r1 = g.geo(new THREE.TorusGeometry(w * 0.3, 0.022, 14, 56), brushed(), 0, h * 0.44, z + 0.006); void r1; const gl = g.sphere(0, 0, 0, w * 0.27, w * 0.27, 0.05, mat('#1e2326', { kind: 'gloss', rough: 0.08 })); gl.position.set(0, h * 0.44, z); const k = g.cyl(0, 0, 0, 0.03, 0.032, 0.03, brushed()); k.rotation.x = Math.PI / 2; k.position.set(0, h - 0.075, z + 0.015); };
/** Blue-topped cylinder vacuum on its hose. */
export const vacuum: Build = (g, w, d, h) => { const b = plastic('#1b1c1e'), t = plastic('#7fb2bd'); g.cyl(0, 0.05, 0, w * 0.5, w * 0.5, 0.2, t); g.sphere(0, 0.2, 0, w * 0.5, 0.075, w * 0.5, b); for (const s of [-1, 1]) { const k = g.cyl(s * w * 0.42, 0, -d * 0.2, 0.05, 0.05, 0.03, b); k.rotation.z = Math.PI / 2; k.position.y = 0.05; } g.rod([w * 0.35, 0.03, d * 0.5], [w * 0.1, h * 0.82, d * 0.3], 0.015, chrome()); g.tube([[0, 0.24, 0.05], [w * 0.1, h * 0.55, -d * 0.2], [w * 0.1, h * 0.98, 0], [w * 0.1, h * 0.82, d * 0.3]], 0.018, b, 40); g.box(w * 0.38, 0, d * 0.6, 0.26, 0.03, 0.08, b); };

// ---------------------------------------------------------------- bathroom
/** Close-coupled WC with the squared-off seat from the video. */
export const toilet: Build = (g, w, d, h, c) => {
  void c; const p = porcelain(), H = 0.4, bz = -d / 2, sw = w, sd = d - 0.2;
  // pan: a D-shaped plan swept from foot to rim
  const plan = (k: number, z0: number, dd: number) => { const o: number[][] = []; for (let i = 0; i <= 28; i++) { const a = -Math.PI / 2 + (i / 28) * Math.PI, e = 4.4; const cs = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / e), sn = Math.abs(Math.cos(a)) ** (2 / e); o.push([cs * (sw / 2) * k, z0 + sn * dd]); } return o; };
  const L: [number, number, number, number][] = [[0, 0.6, 0.02, 0.36], [0.03, 0.58, 0.02, 0.355], [0.18, 0.62, 0.02, 0.38], [0.3, 0.84, 0.0, sd * 0.95], [0.37, 0.95, 0, sd * 0.99], [H, 0.96, 0, sd]], pos: number[] = [], idx: number[] = []; const N = 29 + 1;
  for (const [y, k, z, dd] of L) { const q = plan(k, bz + 0.17 + z, dd); q.push(q[0]); for (const [x, zz] of q) pos.push(x, y, zz); } for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + N; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), p);
  const lid = (k: number, y: number, t: number) => { const s = new THREE.Shape(plan(k, 0, sd * k).map(([x, z]) => V2(x, -z))); const e = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 4 }); e.rotateX(-Math.PI / 2); return g.geo(boxUV(e), plastic('#f8f8f6', 0.18), 0, y, bz + 0.19); }; lid(0.96, H + 0.004, 0.004); lid(0.98, H + 0.026, 0.006);
  g.soft(0, H - 0.03, bz + 0.1, sw * 0.98, h - H - 0.01, 0.17, p, 0.03); g.soft(0, h - 0.045, bz + 0.1, sw * 1.03, 0.04, 0.185, p, 0.015); g.cyl(0, h - 0.006, bz + 0.1, 0.022, 0.022, 0.006, chrome()); g.box(0, 0.05, bz + 0.12, sw * 0.4, H - 0.08, 0.2, p, 0.02);
};
function basinTop(g: Builder, w: number, d: number, y: number, square: boolean) {
  const p = porcelain(), N = 40, M = 10, pos: number[] = [], idx: number[] = [], e = square ? 9 : 3.4; const sq = (a: number, k: number) => [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / k), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / k)];
  // outer skin → rim → bowl
  const rings: [number, number, number, number][] = [[0.55, 0.5, -0.15, -0.05], [0.86, 0.86, -0.11, -0.01], [0.97, 0.97, -0.05, 0], [1, 1, -0.008, 0], [0.985, 0.985, 0, 0], [square ? 0.84 : 0.82, square ? 0.68 : 0.7, 0, 0.05], [square ? 0.8 : 0.78, square ? 0.64 : 0.64, -0.012, 0.05], [0.68, 0.55, -0.075, 0.05], [0.4, 0.32, -0.1, 0.045], [0.08, 0.08, -0.105, 0.04], [0, 0, -0.105, 0.04]]; void M;
  rings.forEach(([kx, kz, yy, oz]) => { for (let i = 0; i <= N; i++) { const [cx, cz] = sq((i / N) * Math.PI * 2, e); pos.push(cx * (w / 2) * kx, y + yy, cz * (d / 2) * kz + oz * d * 0.9); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), p); g.cyl(0, y - 0.105, 0.04 * d, 0.02, 0.02, 0.004, chrome());
}
function mixer(g: Builder, y: number, z: number, x = 0) { const c = chrome(); g.cyl(x, y, z, 0.02, 0.023, 0.075, c); g.soft(x, y + 0.045, z + 0.05, 0.028, 0.02, 0.11, c, 0.008); const l = g.soft(x, y + 0.082, z + 0.022, 0.026, 0.01, 0.075, c, 0.004); l.rotation.x = -0.22; }
/** Wall-hung basin on a half pedestal. */
export const basin: Build = (g, w, d, h) => {
  basinTop(g, w, d, h, false); mixer(g, h, -d / 2 + 0.05); const p = porcelain(), s = g.lathe(0, h - 0.42, 0, [[0, 0], [0.05, 0.004], [0.075, 0.05], [0.09, 0.2], [0.11, 0.32]], p, 28); s.position.z = -d / 2 + 0.09; g.box(0, h - 0.3, -d / 2 + 0.04, 0.16, 0.24, 0.08, p, 0.02);
  g.lathe(-w * 0.36, h, -d / 2 + 0.06, [[0, 0], [0.024, 0], [0.026, 0.01], [0.026, 0.09], [0.012, 0.105], [0.008, 0.13]], mat('#6b3413', { opacity: 0.9, rough: 0.12 }));
};
/** Wall-hung basin with nothing underneath but its trap (the en suite). */
export const handbasin: Build = (g, w, d, h) => { basinTop(g, w, d, h, false); mixer(g, h, -d / 2 + 0.05); g.lathe(-w * 0.3, h, -d / 2 + 0.07, [[0, 0], [0.03, 0], [0.032, 0.012], [0.032, 0.1], [0.013, 0.118], [0.009, 0.15]], mat('#5e2d10', { opacity: 0.93, rough: 0.12 })); g.box(-w * 0.3, h + 0.148, -d / 2 + 0.085, 0.014, 0.012, 0.045, black()); g.tube([[0, h - 0.1, 0.01], [0, h - 0.2, 0.01], [0, h - 0.22, -0.03], [0, h - 0.22, -d / 2]], 0.017, plastic('#f0efec'), 20); };
export const thermostat: Build = (g, w, d, h) => { const m = plastic('#f3f2ee', 0.4); g.box(0, 0, d / 2, w, h, d, m, 0.004); g.box(-w * 0.2, h * 0.2, d + 0.001, w * 0.42, h * 0.62, 0.001, mat('#1d2326', { rough: 0.2 })); };
/** Little rectangular cloakroom basin tucked into the corner, tiled upstands behind and to one side. */
export const cloakbasin: Build = (g, w, d, h) => { basinTop(g, w, d, h, true); mixer(g, h, -d / 2 + 0.045, 0.05); const t = mat('#f4f3f0', { kind: 'gloss' }); g.box(0, h, -d / 2 + 0.005, w + 0.02, 0.24, 0.012, t, 0.002); g.box(-w / 2 - 0.004, h, 0, 0.01, 0.24, d, t); for (const [x, c] of [[-0.13, '#e8e6df'], [-0.06, '#cdd3d1']] as const) { g.lathe(x, h, -d / 2 + 0.045, [[0, 0], [0.024, 0], [0.024, 0.075], [0.012, 0.095], [0.008, 0.12]], mat(c, { opacity: 0.85, rough: 0.15 })); g.box(x, h + 0.115, -d / 2 + 0.055, 0.012, 0.01, 0.035, plastic('#222')); } g.tube([[0, h - 0.1, 0.01], [0, h - 0.2, 0.01], [0, h - 0.22, -0.03], [0, h - 0.22, -d / 2]], 0.017, plastic('#f0efec'), 20); };
/** Acrylic bath: flat rim, deep sloped tub, plain panel. */
export const bath: Build = (g, w, d, h) => {
  const p = mat('#f6f6f4', { kind: 'ceramic', rough: 0.12 }), N = 56, pos: number[] = [], idx: number[] = []; g.box(0, 0, d / 2 - 0.02, w, h - 0.04, 0.018, white(), 0.003); g.box(0, 0, d / 2 - 0.045, w - 0.02, 0.07, 0.02, white());
  const sq = (a: number, k: number) => [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / k), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / k)];
  const R: [number, number, number, number, number][] = [[1, 1, h - 0.045, 40, 0], [1, 1, h - 0.006, 40, 0], [0.995, 0.99, h, 40, 0], [1 - 0.14 / w, 1 - 0.13 / d, h, 6, 0], [1 - 0.165 / w, 1 - 0.155 / d, h - 0.015, 5.5, 0], [0.84, 0.74, h * 0.5, 5, 0.01], [0.78, 0.66, h * 0.26, 4.5, 0.012], [0.68, 0.54, h * 0.2, 4, 0.012], [0, 0, h * 0.19, 4, 0.012]];
  R.forEach(([kx, kz, y, e, o]) => { for (let i = 0; i <= N; i++) { const [a, b] = sq((i / N) * Math.PI * 2, e); pos.push(a * (w / 2) * kx + o * w, y, b * (d / 2) * kz); } }); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), p); g.cyl(-w * 0.3, h * 0.2, 0, 0.022, 0.022, 0.003, chrome());
  const c = chrome(); g.cyl(-w / 2 + 0.05, h, 0, 0.02, 0.022, 0.06, c); g.tube([[-w / 2 + 0.05, h + 0.05, 0], [-w / 2 + 0.09, h + 0.075, 0], [-w / 2 + 0.17, h + 0.05, 0]], 0.014, c, 16); g.geo(drapeGeo(0.42, 0.02, { l: 0, r: 0, front: 0.2, back: 0.16 }, { seed: 6, folds: 0.004, puff: 0, rumple: 0.004 }), mat('#efece6', { kind: 'terry', double: true }), w * 0.12, h + 0.006, d / 2 - 0.03);
};
function riser(g: Builder, x: number, y: number, z: number, H: number) { const c = chrome(); g.rod([x, y, z + 0.05], [x, y + H, z + 0.05], 0.009, c); for (const q of [0, H]) g.rod([x, y + q, z], [x, y + q, z + 0.05], 0.011, c); g.rod([x - 0.13, y - 0.06, z + 0.045], [x + 0.13, y - 0.06, z + 0.045], 0.021, c); for (const s of [-1, 1]) g.cyl(0, 0, 0, 0.024, 0.024, 0.035, c).position.set(x + s * 0.145, y - 0.06, z + 0.045); g.rod([x, y + H * 0.86, z + 0.06], [x, y + H * 0.95, z + 0.19], 0.013, c); const hd = g.cyl(0, 0, 0, 0.05, 0.045, 0.018, c); hd.position.set(x, y + H * 0.945, z + 0.205); hd.rotation.x = 0.6; g.tube([[x + 0.02, y - 0.08, z + 0.05], [x + 0.09, y - 0.32, z + 0.06], [x + 0.13, y - 0.1, z + 0.07], [x + 0.05, y + H * 0.5, z + 0.085], [x, y + H * 0.86, z + 0.07]], 0.0065, brushed(), 50); }
export const bathscreen: Build = (g, w, d, h) => { void d; const gl = glassPane(), c = chrome(); g.box(-w * 0.17, 0, 0, w * 0.66, h, 0.006, gl, 0.001); g.box(w * 0.33, 0, 0.02, w * 0.33, h, 0.006, gl, 0.001).rotation.y = -0.12; for (const x of [-w / 2, w * 0.165]) g.box(x, 0, 0, 0.018, h, 0.022, c); };
const glassPane = () => mat('#dcebea', { opacity: 0.13, rough: 0.02 });
export const showerset: Build = (g, w, d, h) => { void w; riser(g, 0, 0.06, -d / 2, h - 0.06); };
/** Shower enclosure with a sliding door, low tray, riser rail and shelf. */
export const shower: Build = (g, w, d, h) => {
  const gl = glassPane(), c = chrome(); g.soft(0, 0, 0, w, 0.09, d, porcelain(), 0.02); g.cyl(0, 0.089, 0, 0.045, 0.045, 0.003, c); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.015), 0.09, d / 2 - 0.02, 0.028, h - 0.09, 0.035, c, 0.003); for (const y of [0.09, h - 0.045]) g.box(0, y, d / 2 - 0.02, w, 0.045, 0.04, y > 1 ? white() : c, 0.003);
  g.box(-w * 0.22, 0.13, d / 2 - 0.028, w * 0.5, h - 0.18, 0.006, gl, 0.001); g.box(w * 0.22, 0.13, d / 2 - 0.012, w * 0.5, h - 0.18, 0.006, gl, 0.001); g.box(-0.01, 0.13, d / 2 - 0.012, 0.02, h - 0.18, 0.016, c); g.rod([0.04, h * 0.45, d / 2 + 0.02], [0.04, h * 0.6, d / 2 + 0.02], 0.008, c);
  const r = g.sub(w / 2, 0, 0.02, -Math.PI / 2); riser(r, 0, 1.12, 0, 0.72); g.box(-0.05, 1.1, -d / 2 + 0.05, 0.3, 0.02, 0.1, white()); ['#2f6d4f', '#1b1d22', '#d8d8d4', '#7a3b8c', '#1f4f86'].forEach((k, i) => g.soft(-0.16 + i * 0.055, 1.12, -d / 2 + 0.05, 0.042, 0.13 + (i % 3) * 0.025, 0.045, plastic(k, 0.25), 0.014));
};
/** The tiled ledge over the basin and WC: boxed-in cistern wall, piers either side, mirror and toiletries on top. */
export const ledge: Build = (g, w, d, h) => {
  const t = mat('#f3f2ee', { kind: 'tiles' }), y = 1.17; g.box(0, 0, 0, w, y - 0.012, d, t, 0.001); g.box(0, y - 0.012, 0.004, w, 0.012, d + 0.008, t, 0.003); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.05), y, 0, 0.1, h - y, d, t, 0.001);
  const z = 0.01, m = g.sub(-0.02, y, z - 0.02, 0, -0.1); for (const s of [-1, 1]) { m.box(s * 0.14, 0, 0, 0.025, 0.4, 0.016, white()); m.box(0, s < 0 ? 0 : 0.375, 0, 0.3, 0.025, 0.016, white()); } mirrorPane(m, 0, 0.02, 0.001, 0.26, 0.36);
  toiletries(g, w, y, z);
};
export const towelrail: Build = (g, w, d, h, c) => {
  void c; const m = chrome(); for (const s of [-1, 1]) { g.cyl(s * (w / 2 - 0.013), 0, 0, 0.0155, 0.0155, h, m, 18); for (const y of [0.12, h - 0.12]) g.rod([s * (w / 2 - 0.013), y, 0], [s * (w / 2 - 0.013), y, -d / 2 - 0.03], 0.009, m); g.cyl(s * (w / 2 - 0.013), -0.05, 0, 0.017, 0.017, 0.05, m); }
  const gaps = [0.36, 0.68]; for (let y = 0.03; y < h - 0.02; y += 0.038) { if (gaps.some((k) => Math.abs(y / h - k) < 0.045)) continue; g.rod([-w / 2 + 0.013, y, 0.006], [w / 2 - 0.013, y, 0.006], 0.0095, m, 0.0095, 12); }
  g.geo(drapeGeo(w * 0.72, 0.025, { l: 0, r: 0, front: h * 0.5, back: h * 0.36 }, { seed: 8, folds: 0.009, puff: 0, rumple: 0.006 }), mat('#e9e6df', { kind: 'terry', double: true }), -w * 0.05, h - 0.0, 0.01);
};
/** White panel radiator: pressed columns, top grille, side trim and a valve at each end. */
export const radiator: Build = (g, w, d, h, c) => {
  const m = mat(c, { kind: 'paint', rough: 0.35 }), pitch = 0.0333, n = Math.max(3, Math.round((w - 0.02) / pitch)), N = n * 10, pos: number[] = [], idx: number[] = [], z = d / 2 - 0.006, prof = [[0, 0], [0.022, 0], [0.035, 1], [h - 0.055, 1], [h - 0.042, 0], [h - 0.02, 0]];
  prof.forEach(([y, k]) => { for (let i = 0; i <= N; i++) { const t = ((i / N) * n) % 1, r = t < 0.12 || t > 0.88 ? 0 : t < 0.3 ? (t - 0.12) / 0.18 : t > 0.7 ? (0.88 - t) / 0.18 : 1; pos.push(-w / 2 + (i / N) * w, y, z - 0.009 + r * 0.009 * k); } }); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), m); g.box(0, 0.01, -d / 2 + 0.018, w, h - 0.04, 0.012, m); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.002), 0, 0.004, 0.004, h, d - 0.02, m, 0.001);
  g.box(0, h - 0.03, 0.004, w - 0.01, 0.004, d - 0.03, mat('#3b3b3b')); for (const zz of [z - 0.008, -d / 2 + 0.02]) g.box(0, h - 0.022, zz, w, 0.022, 0.006, m, 0.001); for (let x = -w / 2 + 0.014; x < w / 2; x += 0.022) g.box(x, h - 0.012, 0.004, 0.0045, 0.008, d - 0.034, m, 0.001);
  for (const s of [-1, 1]) { const x = s * (w / 2 + 0.035); g.rod([s * w / 2, 0.035, 0], [x, 0.035, 0], 0.009, chrome()); g.rod([x, -0.15, 0], [x, 0.03, 0], 0.0075, plastic('#efeeea')); g.cyl(x, 0.025, 0, 0.012, 0.012, 0.03, chrome()); g.cyl(x, 0.05, 0, 0.017, 0.02, s > 0 ? 0.06 : 0.03, plastic('#f3f2ee'), 22); }
};
export const rollholder: Build = (g, w, d, h) => { void d; const m = brushed(), pr = mat('#f8f7f3', { kind: 'terry' }), roll = (y: number) => g.lathe(0, y, 0, [[0.021, 0], [0.052, 0], [0.054, 0.004], [0.054, 0.096], [0.052, 0.1], [0.021, 0.1], [0.021, 0]], pr, 32); g.lathe(0, 0, 0, [[0, 0], [w / 2, 0], [w / 2, 0.008], [0.01, 0.014]], m); g.cyl(0, 0.01, 0, 0.007, 0.007, h - 0.02, m, 12); for (let i = 0; i < 3; i++) roll(0.02 + i * 0.102); g.tube([[0, h - 0.02, 0], [0, h, 0.02], [0, h - 0.01, 0.05], [0.09, h - 0.01, 0.05]], 0.006, m, 20); const r = g.lathe(0, 0, 0, [[0.021, 0], [0.052, 0], [0.052, 0.1], [0.021, 0.1]], pr, 32); r.rotation.z = Math.PI / 2; r.position.set(0.1, h - 0.02, 0.05); };
export const stepstool: Build = (g, w, d, h, c) => { const m = plastic(c, 0.4); g.geo(extrude([[-w / 2, 0], [-w * 0.32, 0], [-w * 0.24, h * 0.7], [w * 0.24, h * 0.7], [w * 0.32, 0], [w / 2, 0], [w * 0.44, h], [-w * 0.44, h]], d, 0.012), m, 0, 0, -d / 2); };
export const wallshelf: Build = (g, w, d, h, c) => { g.box(0, 0, 0, w, Math.max(0.02, h), d, mat(c, { kind: 'rustic' })); for (const s of [-1, 1]) g.tube([[s * w * 0.36, -0.1, -d / 2], [s * w * 0.36, -0.1, -d * 0.1], [s * w * 0.36, -0.002, d * 0.32]], 0.006, black(), 12); g.rod([-w * 0.36, -0.1, -d * 0.1], [w * 0.36, -0.1, -d * 0.1], 0.006, black()); g.geo(drapeGeo(w * 0.6, 0.012, { l: 0, r: 0, front: 0.52, back: 0.4 }, { seed: 3, folds: 0.012, puff: 0, rumple: 0.006 }), mat('#c48c82', { kind: 'terry', double: true }), 0, -0.09, -d * 0.1); };
/** Rolled yoga mats on black wall pegs. */
export const yogarack: Build = (g, w, d, h) => { const L = Math.max(w, 0.6), m = black(); ([['#8d5a66', 0.066], ['#c9a9a8', 0.052], ['#a26a78', 0.05]] as const).forEach(([c, r], i) => { const y = h - 0.13 - i * 0.25, z = -d / 2 + 0.03 + r; for (const s of [-1, 1]) { g.box(s * L * 0.24, y - r - 0.012, -d / 2 + 0.004, 0.02, r * 2, 0.008, m); g.box(s * L * 0.24, y - r - 0.012, z - 0.01, 0.018, 0.008, r * 2 + 0.03, m); g.box(s * L * 0.24, y - r - 0.012, z + r + 0.006, 0.018, r * 1.1, 0.008, m); } const p: THREE.Vector2[] = []; for (let k = 0; k <= 90; k++) { const a = (k / 90) * Math.PI * 9, q = 0.012 + (r - 0.012) * (k / 90); p.push(V2(Math.cos(a) * q, Math.sin(a) * q)); } for (let k = 90; k >= 0; k--) { const a = (k / 90) * Math.PI * 9, q = 0.012 + (r - 0.012) * (k / 90) - 0.0045; p.push(V2(Math.cos(a) * q, Math.sin(a) * q)); } const e = new THREE.ExtrudeGeometry(new THREE.Shape(p), { depth: L, bevelEnabled: false }); e.translate(0, 0, -L / 2); e.rotateY(Math.PI / 2); g.geo(boxUV(e), mat(c, { rough: 0.8 }), 0, y, z); const core = g.cyl(0, 0, 0, r * 0.97, r * 0.97, L - 0.004, mat(c, { rough: 0.8 }), 30); core.rotation.z = Math.PI / 2; core.position.set(0, y, z); }); };

// ---------------------------------------------------------------- Christmas
/** A Nordmann fir: tiered branches of real needles, warm fairy lights, burgundy bows. */
export const xmastree: Build = (g, w, d, h) => tree(g, w, d, h);
export const dressingset: Build = (g, w, d) => dressing(g, w, d, (b, x, y, z, r) => { const m = b.geo(new THREE.CircleGeometry(r, 48), mat('#dfe5e6', { rough: 0.22, metal: 0.55 }), x, y, z); m.scale.y = 1.3; });
export const linencupboard: Build = (g, w, d, h) => linen(g, w, d, h);
export const ironingboard: Build = (g, w, d, h) => { const b = g.sub(0, 0, 0, 0, -0.1), s = new THREE.Shape(); s.moveTo(-w / 2, 0.02); s.lineTo(-w / 2, h * 0.62); s.bezierCurveTo(-w / 2, h * 0.85, -w * 0.12, h, 0, h); s.bezierCurveTo(w * 0.12, h, w / 2, h * 0.85, w / 2, h * 0.62); s.lineTo(w / 2, 0.02); b.geo(boxUV(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3 })), cloth('#5b7389'), 0, 0, d / 2 - 0.05); for (const q of [-1, 1]) b.rod([q * w * 0.3, 0, d / 2 - 0.08], [-q * w * 0.25, h * 0.8, d / 2 - 0.075], 0.011, plastic('#e6e6e2')); };

// ---------------------------------------------------------------- garden
export const shed: Build = (g, w, d, h) => {
  // rot 270 puts the long clad side towards the house
  const clad = mat('#7b4538', { kind: 'shed' }), felt = mat('#7d958c', { rough: 0.95 }), trim = mat('#c8c3b4', { kind: 'rustic' }), H = h - 0.2, wall = (W: number, x: number, z: number, ry: number, flip = 1) => { const p = new THREE.PlaneGeometry(W, H); const uv = p.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W * flip, uv.getY(i) * 1.75); const m = g.geo(p, clad, x, H / 2 + 0.03, z); m.rotation.y = ry; };
  g.box(0, 0.03, 0, w - 0.01, H - 0.01, d - 0.01, mat('#5a2f26')); wall(d, w / 2, 0, Math.PI / 2); wall(d, -w / 2, 0, -Math.PI / 2, -1); wall(w, 0, d / 2, 0, -1); wall(w, 0, -d / 2, Math.PI, -1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * w / 2, 0.03, sz * d / 2, 0.04, H, 0.04, mat('#6b3a30', { kind: 'rustic' }));
  const rise = 0.2, a = Math.atan2(rise, w / 2), L = Math.hypot(w / 2 + 0.07, rise); for (const s of [-1, 1]) { const r = g.box(s * (w / 4 + 0.03), H + rise / 2 + 0.005, 0, L, 0.02, d + 0.14, felt); r.rotation.z = -s * a; for (const z of [-1, 1]) { const b = g.box(s * (w / 4 + 0.03), H + rise / 2 - 0.05, z * (d / 2 + 0.07), L, 0.075, 0.018, trim); b.rotation.z = -s * a; } } g.box(0, 0, 0, w - 0.05, 0.05, d - 0.05, mat('#4a3a2e'));
};
export const sleeper: Build = (g, w, d, h) => { const m = g.box(0, 0, 0, w, h, d, mat('#4b3d31', { kind: 'sleeper' }), 0.012); const uv = m.geometry.getAttribute('uv'), p = m.geometry.getAttribute('position'), n = m.geometry.getAttribute('normal'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + w / 2, Math.abs(n.getY(i)) > 0.5 ? (p.getZ(i) / d + 0.5) * 0.275 : p.getY(i) + 0.1); };
/** Riveted Indian fire bowl on its scrolled iron stand, with ring handles. */
export const firepit: Build = (g, w, d, h) => {
  void d; const m = mat('#3a302b', { kind: 'metal', rough: 0.62, metal: 0.55 }), dk = mat('#1f1e1f', { kind: 'metal', rough: 0.6, metal: 0.4 }), R = w / 2, y0 = h * 0.42, H = h - y0;
  g.lathe(0, y0, 0, [[0, 0], [R * 0.35, 0.012], [R * 0.7, H * 0.32], [R * 0.92, H * 0.72], [R, H], [R * 0.985, H], [R * 0.9, H * 0.72], [R * 0.68, H * 0.34], [R * 0.34, 0.022], [0, 0.012]], m, 64); g.lathe(0, y0, 0, [[R * 0.965, H * 0.8], [R * 1.006, H * 0.99], [R * 1.012, H * 1.004]], dk, 64); g.lathe(0, y0, 0, [[R * 0.55, H * 0.19], [R * 0.66, H * 0.3]], dk, 64);
  for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283; g.sphere(Math.cos(a) * R * 0.99, y0 + H * 0.88, Math.sin(a) * R * 0.99, 0.006, 0.006, 0.006, dk); if (i % 6 === 0) for (let k = 0; k < 5; k++) { const t = 0.3 + k * 0.12, r = R * (0.62 + k * 0.075); g.sphere(Math.cos(a) * r, y0 + H * t, Math.sin(a) * r, 0.0055, 0.0055, 0.0055, dk); } }
  for (const s of [-1, 1]) { g.tube([[s * R * 0.98, h - 0.02, -0.03], [s * (R + 0.03), h, 0], [s * R * 0.98, h - 0.02, 0.03]], 0.007, dk, 14); const t = g.geo(new THREE.TorusGeometry(0.05, 0.007, 10, 32), dk, s * (R + 0.022), h - 0.055, 0); t.rotation.y = 0.2; }
  const ring = g.geo(new THREE.TorusGeometry(R * 0.66, 0.009, 10, 60), dk, 0, y0 + H * 0.27, 0); ring.rotation.x = Math.PI / 2; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78, c = Math.cos(a), s = Math.sin(a), r = (k: number, y: number) => [c * R * k, y, s * R * k]; g.tube([r(0.66, y0 + H * 0.27), r(0.52, y0 * 0.62), r(0.5, 0.05), r(0.55, 0.012), r(0.63, 0.02), r(0.64, 0.055), r(0.59, 0.06)], 0.0095, dk, 36); }
};
export const raisedbed: Build = (g, w, d, h) => {
  const t = 0.045, n = Math.max(2, Math.round(h / 0.17)), W = mat('#8d6a47', { kind: 'rustic' }), bh = h / n; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { g.box(0, k * bh, s * (d / 2 - t / 2), w, bh - 0.004, t, W); g.box(s * (w / 2 - t / 2), k * bh, 0, t, bh - 0.004, d - 2 * t, W); } for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - t - 0.03), 0, sz * (d / 2 - t - 0.03), 0.06, h + 0.015, 0.06, W);
  const soil = new THREE.PlaneGeometry(w - 2 * t, d - 2 * t, 26, 20); soil.rotateX(-Math.PI / 2); const p = soil.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, noise(p.getX(i) * 7, 0, p.getZ(i) * 7) * 0.018 + 0.02); soil.computeVertexNormals(); g.geo(boxUV(soil), mat('#3a2a1e', { kind: 'bark' }), 0, h - 0.06, 0);
  vegetables(g, w - 2 * t, d - 2 * t, h - 0.055);
};
export const bench: Build = (g, w, d, h, c) => { const m = mat(c, { kind: 'rustic' }), s = 0.43; for (const x of [-1, 1]) { g.box(x * (w / 2 - 0.04), 0, d / 2 - 0.05, 0.06, 0.62, 0.06, m); const b = g.box(x * (w / 2 - 0.04), 0, -d / 2 + 0.07, 0.06, h, 0.05, m); b.rotation.x = -0.09; g.box(x * (w / 2 - 0.04), 0.6, 0, 0.075, 0.03, d - 0.02, m); g.box(x * (w / 2 - 0.04), s - 0.08, 0, 0.04, 0.07, d - 0.12, m); } for (let i = 0; i < 6; i++) g.box(0, s, -d / 2 + 0.12 + i * ((d - 0.16) / 6), w - 0.03, 0.022, (d - 0.16) / 6 - 0.012, m); const n = Math.round(w / 0.1); for (let i = 0; i < n; i++) g.box(-w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1), s + 0.06, -d / 2 + 0.035, 0.045, h - s - 0.12, 0.018, m).rotation.x = -0.09; for (const y of [s + 0.03, h - 0.08]) g.box(0, y, -d / 2 + (y > 0.6 ? 0.02 : 0.055), w - 0.08, 0.07, 0.035, m); g.box(0, s - 0.08, d / 2 - 0.05, w - 0.1, 0.07, 0.03, m); };
export const wheeliebin: Build = (g, w, d, h, c) => { const m = plastic(c, 0.55), t = (k: number) => 0.8 + 0.2 * k, pos: number[] = [], idx: number[] = []; const ring = roundRect(1, 1, 0.09).getPoints(5); for (const y of [0.07, 0.5, h - 0.11]) { const k = t(y / h); for (const q of ring) pos.push(q.x * w * k * 0.92, y, q.y * d * k * 0.86 - 0.02); } const N = ring.length; for (let j = 0; j < 2; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + N; idx.push(a, b, a + 1, a + 1, b, b + 1); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.geo(boxUV(geo), m); g.box(0, 0.07, -0.02, w * 0.72, 0.01, d * 0.66, m); g.soft(0, h - 0.13, -0.02, w * 0.96, 0.05, d * 0.9, m, 0.015); g.plush(0, h - 0.09, 0.0, w * 0.95, 0.085, d * 0.94, plastic(shade(c, 0.04), 0.5), { r: 0.035, puff: 0.012, wrinkle: 0 }); g.rod([-w * 0.36, h - 0.09, -d / 2 - 0.02], [w * 0.36, h - 0.09, -d / 2 - 0.02], 0.014, m); for (const s of [-1, 1]) { g.rod([s * w * 0.33, h - 0.12, -d / 2 + 0.06], [s * w * 0.33, h - 0.09, -d / 2 - 0.02], 0.014, m); const k = g.cyl(0, 0, 0, 0.1, 0.1, 0.045, plastic('#141414', 0.7), 30); k.rotation.z = Math.PI / 2; k.position.set(s * w * 0.4, 0.1, -d / 2 + 0.12); } };
