import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { art } from '../scene/art';
import { patchMaterial } from '../scene/light';
import { boxUV, mat, type Surface } from '../scene/materials';

type Col = string | THREE.Material;

// ---------------------------------------------------------------- smooth noise for creases and folds
function hash(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const p = (k: number) => l(l(hash(xi, yi, zi + k), hash(xi + 1, yi, zi + k), u), l(hash(xi, yi + 1, zi + k), hash(xi + 1, yi + 1, zi + k), u), v);
  return l(p(0), p(1), w) * 2 - 1;
}
const crease = (x: number, y: number, z: number) => 1 - Math.abs(noise(x, y, z)); // ridged: sharp folds, soft valleys

// ---------------------------------------------------------------- geometry
/** An upholstered block: rounded, filled out in the middle of each face, with soft wrinkles. */
export function plushGeo(w: number, h: number, d: number, o: { r?: number; puff?: number; wrinkle?: number; seed?: number; seg?: number } = {}) {
  const r = Math.min(o.r ?? 0.05, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002);
  // An even grid over the whole block (so there's cloth to wrinkle everywhere), then rounded corners.
  const step = 0.42 / (o.seg ?? 9), cells = (x: number) => Math.min(34, Math.max(6, Math.round(x / step)));
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d, cells(w), Math.max(6, Math.round(h / 0.022)), cells(d));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  {
    const q = g.getAttribute('position'), v = new THREE.Vector3(), c = new THREE.Vector3(), H = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    for (let i = 0; i < q.count; i++) {
      v.fromBufferAttribute(q, i);
      c.copy(v).clamp(H.clone().negate(), H);
      v.sub(c);
      if (v.lengthSq() > 0) v.normalize().multiplyScalar(r);
      v.add(c);
      q.setXYZ(i, v.x, v.y, v.z);
    }
  }
  const p = g.getAttribute('position');
  const puff = o.puff ?? 0.02, wr = o.wrinkle ?? 0.004, s = o.seed ?? 1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = (2 * x) / w, v = (2 * y) / h, t = (2 * z) / d;
    const a = Math.max(0, 1 - u * u), b = Math.max(0, 1 - v * v), c = Math.max(0, 1 - t * t);
    const n = (crease(x * 9 + s * 7, y * 9, z * 9) - 0.72) * wr * 2.2 + noise(x * 26 + s, y * 26, z * 26) * wr * 0.35;
    const k = (e: number) => Math.sign(e) * Math.abs(e) ** 5;
    p.setXYZ(i, x + k(u) * (puff * b * c + n), y + k(v) * (puff * a * c + n * 1.4), z + k(t) * (puff * a * b + n));
  }
  g.computeVertexNormals();
  return boxUV(g);
}
/** A scatter cushion or pillow: thin pinched corners, fat middle, creases running in from the seams. */
export function pillowGeo(w: number, h: number, t: number, seed = 1, sag = 0) {
  const N = Math.max(8, Math.min(26, Math.round(Math.max(w, h) / 0.018)));
  const pos: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) {
    const off = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
      const e = (1 - Math.abs(u) ** 2.2) * (1 - Math.abs(v) ** 2.2);
      const pinch = 1 - 0.11 * (u * u * (1 - v * v)); // sides pull in between the corners
      const pinchV = 1 - 0.11 * (v * v * (1 - u * u));
      const fold = (crease(u * 1.9 + seed * 3.1, v * 1.9, seed) - 0.7) * 0.42 * Math.min(1, (1 - e) * 1.5 + 0.3);
      const z = side * (t / 2) * Math.max(0, e) ** 0.74 * (1 + fold * (e > 0.001 ? 1 : 0));
      const round = 1 - 0.09 * (u * v) ** 6;
      pos.push((u * w * pinchV * round) / 2, (v * h * pinch * round) / 2 - sag * (1 - u * u) * Math.max(0, v), z);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = off + j * (N + 1) + i, b = a + 1, c = a + N + 1, e = c + 1;
      if (side > 0) idx.push(a, b, e, a, e, c); else idx.push(a, e, b, a, c, e);
    }
  }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g = mergeVertices(g, 1e-5);
  g.computeVertexNormals();
  return boxUV(g);
}
/** Cloth laid over a flat top (a bed) and hanging down the sides in folds. Origin at the centre of the top. */
export function drapeGeo(topW: number, topD: number, hang: { l: number; r: number; front: number; back: number }, o: { seed?: number; puff?: number; rumple?: number; folds?: number } = {}) {
  const NX = 84, NZ = 92, s = o.seed ?? 1;
  const L = hang.l + topW + hang.r, D = hang.back + topD + hang.front;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const R = 0.05; // how softly it turns over the edge
  const over = (e: number) => { // e metres past the edge → [out, down]
    if (e <= 0) return [0, 0];
    const arc = (Math.PI / 2) * R;
    if (e < arc) { const a = e / R; return [Math.sin(a) * R, (1 - Math.cos(a)) * R]; }
    return [R, R + (e - arc)];
  };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const a = (i / NX) * L - hang.l - topW / 2, b = (j / NZ) * D - hang.back - topD / 2;
    const ex = Math.abs(a) - topW / 2, ez = b > 0 ? b - topD / 2 : -b - topD / 2;
    const [ox, dx] = over(ex), [oz, dz] = over(ez);
    const down = Math.max(dx, dz) + Math.min(dx, dz) * 0.12;
    let x = Math.sign(a) * (Math.min(Math.abs(a), topW / 2) + ox), z = Math.sign(b) * (Math.min(Math.abs(b), topD / 2) + oz);
    const inTop = Math.max(0, Math.min(1, -Math.max(ex, ez) / 0.25));
    const f = o.folds ?? 0.028;
    // folds deepen as the cloth hangs
    const g1 = Math.min(1, down / 0.22);
    const wave = (t: number) => Math.sin(t * 15 + noise(t * 2.1 + s, s, 0) * 3.2) * 0.6 + noise(t * 9 + s * 3, 0, 1) * 0.7;
    if (dx > 0) x += Math.sign(a) * (wave(b) * f * g1 + 0.018 * g1);
    if (dz > 0) z += Math.sign(b) * (wave(a + 5) * f * g1 + 0.018 * g1);
    const r = o.rumple ?? 0.016;
    const y = -down + (o.puff ?? 0.035) * inTop * (2 - inTop) + r * ((crease(a * 2.6 + s, b * 2.0, s) - 0.72) * 2 + (crease(a * 6 - b * 3 + s, b * 5, s + 9) - 0.75) * 0.9) * (0.35 + 0.65 * inTop);
    pos.push(x, y, z);
    uv.push(a, b);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
    idx.push(a, d, b, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Eyelet curtain: deep even pleats at the pole that loosen and wander towards the floor. */
export function curtainGeo(w: number, h: number, pleats: number, depth: number, seed = 1) {
  const NX = pleats * 14, NY = 34, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const u = i / NX, v = j / NY; // v 0 = top
    // no two folds are the same width, and they wander as they fall
    const warp = u + (noise(u * pleats * 0.8 + seed * 5, 0.5, seed) * 0.42 + noise(u * 3 + seed, v * 1.6, seed) * 0.5 * v) / pleats;
    const ph = warp * pleats * Math.PI * 2, amp = depth * (0.78 + 0.5 * noise(u * pleats * 0.7 + seed, v * 0.9, 2) + 0.12 * v);
    const hem = Math.max(0, v - 0.955) / 0.045;
    const x = (u - 0.5) * w * (1 - 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.1)) + 0.05 * v) + Math.cos(ph) * (w / pleats) * 0.1 + noise(u * 5, v * 3, seed) * 0.014 * v;
    pos.push(x, -v * h + hem * hem * 0.012 * (1 + noise(u * 9, 1, seed)), Math.sin(ph) * amp + noise(u * 7, v * 5, seed + 3) * 0.006 + hem * 0.03 * noise(u * 6 + 2, 3, seed));
    uv.push(u * w * 2.1, -v * h);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, c = a + NX + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A moulding: a profile [out, up] run along a length (local x, centred). */
export function mouldGeo(profile: [number, number][], len: number) {
  const s = new THREE.Shape(profile.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  g.rotateY(-Math.PI / 2); // profile 'out' → +z, length → x
  return g;
}
export const curve = (pts: number[][], closed = false) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number]))), closed, 'catmullrom', 0.35);

/** Helper that adds primitives to a group. Positions are the centre of the shape; y is the bottom.
 *  Colours given as strings use the builder's surface (wood, velvet...). */
export class Builder {
  private n = 0;
  constructor(public g: THREE.Group, public surface: Surface = 'plain') {}
  m(color: Col) { return typeof color === 'string' ? mat(color, { kind: this.surface }) : color; }
  add<T extends THREE.Mesh>(m: T) {
    m.castShadow = m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  /** Any geometry, sitting with its origin at x, y, z. */
  geo(g: THREE.BufferGeometry, color: Col, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(g, this.m(color));
    m.position.set(x, y, z);
    return this.add(m);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, r?: number) {
    w = Math.max(w, 0.001); h = Math.max(h, 0.001); d = Math.max(d, 0.001);
    const small = Math.min(w, h, d);
    const rad = Math.min(r ?? 0.004, small * 0.3);
    const geo = small > 0.008 && Math.max(w, h, d) < 6 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d);
    // Wood grain runs along the longest side; each piece starts at a different place in the board.
    const off = ((this.n++ * 0.377) % 1) * 3;
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position'), nr = g.getAttribute('normal'), uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i));
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      let a: number, b: number, la: number, lb: number;
      if (ax >= ay && ax >= az) [a, b, la, lb] = [Z, Y, d, h]; else if (ay >= az) [a, b, la, lb] = [X, Z, w, d]; else [a, b, la, lb] = [X, Y, w, h];
      if (lb > la) [a, b] = [b, a];
      uv[i * 2] = a + off; uv[i * 2 + 1] = b + off * 1.31;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return this.geo(g, color, x, y + h / 2, z);
  }
  /** Upholstery, mattresses, moulded plastic: softly rounded. */
  soft(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, r = 0.05) {
    w = Math.max(w, 0.01); h = Math.max(h, 0.01); d = Math.max(d, 0.01);
    const g = new RoundedBoxGeometry(w, h, d, 4, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
    return this.geo(boxUV(g), color, x, y + h / 2, z);
  }
  plush(x: number, y: number, z: number, w: number, h: number, d: number, color: Col, o: Parameters<typeof plushGeo>[3] = {}) {
    return this.geo(plushGeo(w, h, d, { seed: ++this.n, ...o }), color, x, y + h / 2, z);
  }
  cyl(x: number, y: number, z: number, rTop: number, rBot: number, h: number, color: Col, seg = 28) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    const uv = g.getAttribute('uv'), k = Math.PI * 2 * Math.max(rTop, rBot);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * h, uv.getX(i) * k);
    return this.geo(g, color, x, y + h / 2, z);
  }
  /** A cylinder between two points: legs, rails, rods. */
  rod(a: number[], b: number[], r: number, color: Col, r2 = r, seg = 10) {
    const A = new THREE.Vector3(...(a as [number, number, number])), B = new THREE.Vector3(...(b as [number, number, number]));
    const len = A.distanceTo(B);
    const m = this.cyl(0, 0, 0, r2, r, len, color, seg);
    m.position.copy(A).lerp(B, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return m;
  }
  /** A bent rod or tube through points. */
  tube(pts: number[][], r: number, color: Col, seg = 24, closed = false, sides = 8) {
    return this.geo(new THREE.TubeGeometry(curve(pts, closed), seg, r, sides, closed), color);
  }
  /** Turned shapes: [radius, height] pairs from bottom to top. */
  lathe(x: number, y: number, z: number, prof: number[][], color: Col, seg = 32) {
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    return this.geo(boxUV(g), color, x, y, z);
  }
  sphere(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Col) {
    const m = this.geo(new THREE.SphereGeometry(1, Math.max(rx, ry, rz) < 0.012 ? 8 : Math.max(rx, ry, rz) < 0.04 ? 14 : 20, Math.max(rx, ry, rz) < 0.012 ? 6 : Math.max(rx, ry, rz) < 0.04 ? 10 : 14), color, x, y + ry, z);
    m.scale.set(rx, ry, rz);
    return m;
  }
  pillow(x: number, y: number, z: number, w: number, h: number, t: number, color: Col, rot: [number, number, number] = [0, 0, 0], sag = 0) {
    const m = this.geo(pillowGeo(w, h, t, ++this.n, sag), color, x, y + h / 2, z);
    m.rotation.set(...rot);
    return m;
  }
  /** A flat picture. */
  image(x: number, y: number, z: number, w: number, h: number, url: string, rough = 0.5) {
    const g = new THREE.PlaneGeometry(w, h);
    const m = this.geo(g, picture(url, rough), x, y + h / 2, z);
    m.castShadow = false;
    return m;
  }
  legs(w: number, d: number, h: number, t: number, color: Col, inset = 0.03) {
    const x = w / 2 - t / 2 - inset, z = d / 2 - t / 2 - inset;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(sx * x, 0, sz * z, t, h, t, color);
  }
  /** A builder for a part with its own position and turn. */
  sub(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, surface = this.surface) {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.set(rx, ry, rz);
    this.g.add(s);
    return new Builder(s, surface);
  }
}

const pics = new Map<string, THREE.MeshStandardMaterial>();
/** One of our own pictures (public/own, only in the private copy of the app), with a drawn stand-in if it isn't there. */
function picture(url: string, rough: number) {
  let m = pics.get(url);
  if (m) return m;
  const mm = (m = new THREE.MeshStandardMaterial({ roughness: rough, map: art(url) }));
  m.userData.albedo = new THREE.Color('#888888');
  patchMaterial(m);
  pics.set(url, m);
  new THREE.TextureLoader().load(`./own/${url}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mm.map = t; mm.needsUpdate = true; }, undefined, () => {});
  return m;
}
