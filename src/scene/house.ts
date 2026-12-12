import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Fence, GroundKind, HouseDef, Opening, Rect, Wall } from '../types';
import { mat } from '../data/catalogue';

export interface HouseScene {
  root: THREE.Group;
  levels: THREE.Group[]; // one per storey: walls, floors, stairs
  roof: THREE.Group; // roof and top ceiling
  garden: THREE.Group;
  labels: { level: number; obj: CSS2DObject }[];
  walkables: THREE.Object3D[];
  obstacles: THREE.Object3D[];
  groundY: (x: number, z: number, level: number) => number;
  bounds: THREE.Box3; // whole plot
  houseBounds: THREE.Box3;
}

const C = {
  inner: '#f2efe9',
  brick: '#b5714f',
  cut: '#3b3b3b',
  frame: '#f7f7f7',
  door: '#ffffff',
  front: '#2f3a44',
  roof: '#4b5057',
  slab: '#e9e6e0',
  fence: '#7a5a3a',
  gate: '#6a4b2e',
  hedge: '#3f6f31',
};

const FINISH: Record<string, string> = { carpet: '#c9bfb2', wood: '#b48a5f', tile: '#d9d6d0', vinyl: '#cfc6b8', none: '#dddddd' };

const GROUND: Record<GroundKind, { color: string; top: number }> = {
  lawn: { color: '#6fa257', top: -0.1 },
  patio: { color: '#cdc5b5', top: -0.04 },
  path: { color: '#bdb6a8', top: -0.05 },
  drive: { color: '#5d5f62', top: -0.07 },
  bed: { color: '#5b4330', top: -0.12 },
  gravel: { color: '#bfb5a2', top: -0.06 },
  deck: { color: '#a07a52', top: 0.0 },
  pavement: { color: '#a9a9a4', top: -0.09 },
  road: { color: '#45484c', top: -0.2 },
  verge: { color: '#7fa465', top: -0.11 },
};

function shadowed<T extends THREE.Mesh>(m: T, cast = true): T {
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

function boxAt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material: THREE.Material | THREE.Material[]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return shadowed(m);
}

export function buildHouse(def: HouseDef): HouseScene {
  const root = new THREE.Group();
  const levels = def.levels.map(() => new THREE.Group());
  const roof = new THREE.Group();
  const garden = new THREE.Group();
  const labels: HouseScene['labels'] = [];
  const walkables: THREE.Object3D[] = [];
  const obstacles: THREE.Object3D[] = [];
  levels.forEach((g) => root.add(g));
  root.add(roof, garden);

  const [fx, fz, fw, fd] = def.footprint;
  const centre = new THREE.Vector2(fx + fw / 2, fz + fd / 2);

  // ---------- walls ----------
  const innerM = mat(C.inner);
  const brickM = mat(C.brick);
  const cutM = mat(C.cut);
  for (const w of def.walls) {
    const lv = def.levels[w.level];
    const g = levels[w.level];
    const h = w.h ?? lv.storey;
    const ax = w.a[0], az = w.a[1], bx = w.b[0], bz = w.b[1];
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const ang = Math.atan2(dz, dx);
    // which local face (+z or -z) points outside
    const nx = -Math.sin(ang), nz = Math.cos(ang);
    const mx = (ax + bx) / 2 - centre.x, mz = (az + bz) / 2 - centre.y;
    const plusOut = nx * mx + nz * mz > 0;
    const faces = [innerM, innerM, cutM, innerM, innerM, innerM];
    if (w.external) faces[plusOut ? 4 : 5] = brickM;
    if (w.low) faces.fill(mat('#e4dfd6'));

    const along = Math.abs(dx) > Math.abs(dz) ? 'x' : 'z';
    const start = along === 'x' ? Math.min(ax, bx) : Math.min(az, bz);
    const ext = w.external ? w.t / 2 : 0;
    const openings = [...(w.openings ?? [])].sort((p, q) => p.from - q.from);

    const piece = (s0: number, s1: number, y0: number, y1: number) => {
      if (s1 - s0 < 0.005 || y1 - y0 < 0.005) return;
      // The end faces at the corners of the house show outside, so they're brick too.
      let f = faces;
      if (w.external && (s0 <= -ext + 1e-6 || s1 >= len + ext - 1e-6)) {
        f = [...faces];
        if (s1 >= len + ext - 1e-6) f[0] = brickM;
        if (s0 <= -ext + 1e-6) f[1] = brickM;
      }
      const m = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1 - y0, w.t), f);
      const sm = (s0 + s1) / 2;
      m.position.set(ax + dx * sm, lv.y + (y0 + y1) / 2, az + dz * sm);
      m.rotation.y = -ang;
      shadowed(m);
      m.userData.wall = true;
      g.add(m);
      obstacles.push(m);
    };
    // distances along the wall from a
    const flip = (along === 'x' ? ax > bx : az > bz);
    const toS = (v: number) => (flip ? (along === 'x' ? ax : az) - v : v - start);
    let cursor = -ext;
    const spans = openings.map((o) => {
      const s0 = Math.min(toS(o.from), toS(o.to));
      const s1 = Math.max(toS(o.from), toS(o.to));
      return { o, s0, s1 };
    });
    for (const { o, s0, s1 } of spans) {
      piece(cursor, s0, 0, h);
      const sill = o.sill ?? 0;
      const head = Math.min(o.head ?? 2.1, h);
      piece(s0, s1, 0, sill);
      piece(s0, s1, head, h);
      addOpening(g, o, s0, s1, sill, head, w, lv.y, ax, az, dx, dz, ang, plusOut, obstacles);
      cursor = s1;
    }
    piece(cursor, len + ext, 0, h);
  }

  // ---------- floors ----------
  for (const r of def.rooms) {
    const lv = def.levels[r.level];
    for (const [x, z, w, d] of r.rects) {
      const m = boxAt(x, lv.y - 0.02, z, x + w, lv.y, z + d, mat(FINISH[r.finish]));
      m.castShadow = false;
      m.userData.walkable = true;
      m.userData.room = r.name;
      levels[r.level].add(m);
      walkables.push(m);
    }
    const [x, z, w, d] = r.rects[0];
    const el = document.createElement('div');
    el.className = 'room-label';
    const n = document.createElement('b');
    n.textContent = r.name;
    el.append(n);
    // Small rooms just get their name, so labels don't collide.
    const dims = w < 1.3 || d < 1.3 ? '' : (r.dims ?? `${fmt(w)} × ${fmt(d)} m`);
    if (dims) {
      const s = document.createElement('span');
      s.textContent = dims;
      el.append(s);
    }
    const obj = new CSS2DObject(el);
    obj.position.set(x + w / 2, lv.y + 0.05, z + d / 2);
    levels[r.level].add(obj);
    labels.push({ level: r.level, obj });
  }

  // Slab under the ground floor (shows as a plinth outside)
  const outer = def.roof.outer;
  const base = boxAt(outer[0], -0.15, outer[1], outer[0] + outer[2], -0.02, outer[1] + outer[3], mat('#9b9690'));
  levels[0].add(base);

  // ---------- upper floor slabs (with holes for stairs) ----------
  for (let li = 1; li < def.levels.length; li++) {
    const lv = def.levels[li];
    const holes: Rect[] = def.stairs
      .filter((s) => s.fromLevel === li - 1)
      .map((s) => {
        const run = (s.risers - 1) * s.going;
        const z0 = s.dir > 0 ? s.z0 - 0.05 : s.z0 - run;
        return [s.x, z0, s.w, run + 0.1] as Rect;
      });
    for (const [x0, z0, x1, z1] of subtractRects([fx, fz, fx + fw, fz + fd], holes)) {
      const m = boxAt(x0, lv.y - 0.25, z0, x1, lv.y - 0.02, z1, [cutMat(), cutMat(), mat(C.slab), mat(C.inner), cutMat(), cutMat()]);
      m.userData.ceiling = true;
      levels[li].add(m);
    }
  }

  // ---------- stairs ----------
  for (const s of def.stairs) {
    const y0 = def.levels[s.fromLevel].y;
    const y1 = def.levels[s.fromLevel + 1].y;
    const rise = (y1 - y0) / s.risers;
    for (let i = 0; i < s.risers - 1; i++) {
      const za = s.z0 + s.dir * i * s.going;
      const zb = za + s.dir * s.going;
      const top = y0 + (i + 1) * rise;
      const m = boxAt(s.x, Math.max(y0, top - 0.25), Math.min(za, zb), s.x + s.w, top, Math.max(za, zb), mat(i % 2 ? '#c4b49c' : '#c9b9a1'));
      m.userData.walkable = true;
      m.userData.stairs = true;
      levels[s.fromLevel].add(m);
      walkables.push(m);
    }
    // stringer under the flight, so it reads as a solid stair from the side
    const run = (s.risers - 1) * s.going;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(run, y1 - y0 - rise);
    shape.lineTo(run, y1 - y0 - rise - 0.3);
    shape.lineTo(0.3, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: s.w, bevelEnabled: false });
    const st = shadowed(new THREE.Mesh(geo, mat('#ece8e1')));
    st.rotation.y = -Math.PI / 2;
    st.position.set(s.x + s.w, y0, s.z0);
    if (s.dir < 0) {
      st.rotation.y = Math.PI / 2;
      st.position.set(s.x, y0, s.z0);
    }
    levels[s.fromLevel].add(st);
  }

  // ---------- roof ----------
  {
    const [ox, oz, ow, od] = def.roof.outer;
    const ov = def.roof.overhang;
    const pitch = THREE.MathUtils.degToRad(def.roof.pitchDeg);
    const plate = def.roof.plateY;
    const half = od / 2 + ov;
    const rise = (od / 2) * Math.tan(pitch);
    const slope = half / Math.cos(pitch);
    const roofM = mat(C.roof);
    for (const side of [-1, 1]) {
      const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(ow + 2 * ov * 0.7, 0.14, slope), roofM));
      m.rotation.x = side * pitch;
      m.position.set(ox + ow / 2, plate + rise - (half * Math.tan(pitch)) / 2 + 0.1, oz + od / 2 + (side * half) / 2);
      roof.add(m);
    }
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(od, 0), new THREE.Vector2(od / 2, rise)]);
    const tGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false });
    for (const x of [ox + 0.3, ox + ow]) {
      const m = shadowed(new THREE.Mesh(tGeo, [brickM, brickM]));
      m.rotation.y = -Math.PI / 2;
      m.position.set(x, plate, oz);
      roof.add(m);
    }
    // top-floor ceiling
    const top = def.levels[def.levels.length - 1];
    const ceil = boxAt(fx, top.y + top.ceiling, fz, fx + fw, top.y + top.ceiling + 0.1, fz + fd, [cutMat(), cutMat(), mat('#d8d4cc'), mat(C.inner), cutMat(), cutMat()]);
    ceil.userData.ceiling = true;
    roof.add(ceil);
  }

  // ---------- garden ----------
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mat('#8aa877'));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.21;
  grass.receiveShadow = true;
  grass.userData.walkable = true;
  root.add(grass);
  walkables.push(grass);

  for (const a of def.ground) {
    const [x, z, w, d] = a.rect;
    const k = GROUND[a.kind];
    const m = boxAt(x, k.top - 0.06, z, x + w, k.top, z + d, mat(k.color));
    m.castShadow = false;
    m.userData.walkable = true;
    m.userData.area = a.name;
    garden.add(m);
    walkables.push(m);
  }
  for (const f of def.fences) garden.add(buildFence(f, obstacles));

  const groundY = (x: number, z: number, level: number) => {
    if (level > 0) return def.levels[Math.min(level, def.levels.length - 1)].y;
    if (x >= outer[0] && x <= outer[0] + outer[2] && z >= outer[1] && z <= outer[1] + outer[3]) return def.levels[0].y;
    let best = -0.2;
    let found = false;
    for (const a of def.ground) {
      const [ax, az, aw, ad] = a.rect;
      if (x >= ax && x <= ax + aw && z >= az && z <= az + ad) {
        const t = GROUND[a.kind].top;
        if (!found || t > best) best = t;
        found = true;
      }
    }
    return best;
  };

  const bounds = new THREE.Box3();
  for (const a of def.ground) {
    if (a.kind === 'road' || a.kind === 'pavement') continue;
    bounds.expandByPoint(new THREE.Vector3(a.rect[0], 0, a.rect[1]));
    bounds.expandByPoint(new THREE.Vector3(a.rect[0] + a.rect[2], 0, a.rect[1] + a.rect[3]));
  }
  const houseBounds = new THREE.Box3(new THREE.Vector3(outer[0], 0, outer[1]), new THREE.Vector3(outer[0] + outer[2], def.roof.plateY, outer[1] + outer[3]));
  bounds.union(houseBounds);

  return { root, levels, roof, garden, labels, walkables, obstacles, groundY, bounds, houseBounds };
}

let _cut: THREE.Material | null = null;
function cutMat() {
  return (_cut ??= mat(C.cut));
}

function fmt(n: number) {
  return n.toFixed(2);
}

function addOpening(
  g: THREE.Group, o: Opening, s0: number, s1: number, sill: number, head: number, w: Wall,
  y: number, ax: number, az: number, dx: number, dz: number, ang: number, plusOut: boolean, obstacles: THREE.Object3D[],
) {
  const at = (s: number, yy: number, off: number) => new THREE.Vector3(ax + dx * s - Math.sin(ang) * off, y + yy, az + dz * s + Math.cos(ang) * off);
  const width = s1 - s0;
  const add = (mesh: THREE.Mesh, s: number, yy: number, off = 0) => {
    mesh.position.copy(at(s, yy, off));
    mesh.rotation.y = -ang;
    shadowed(mesh);
    g.add(mesh);
    return mesh;
  };
  const frameM = mat(C.frame, { rough: 0.5 });
  const glassM = mat('#a8d0e0', { opacity: 0.28, rough: 0.05 });
  const ft = 0.06;
  const out = plusOut ? 1 : -1;

  if (o.kind === 'window') {
    const hgt = head - sill;
    add(new THREE.Mesh(new THREE.BoxGeometry(width, hgt, 0.02), glassM), (s0 + s1) / 2, sill + hgt / 2).castShadow = false;
    add(new THREE.Mesh(new THREE.BoxGeometry(width, ft, 0.08), frameM), (s0 + s1) / 2, sill + ft / 2);
    add(new THREE.Mesh(new THREE.BoxGeometry(width, ft, 0.08), frameM), (s0 + s1) / 2, head - ft / 2);
    add(new THREE.Mesh(new THREE.BoxGeometry(ft, hgt, 0.08), frameM), s0 + ft / 2, sill + hgt / 2);
    add(new THREE.Mesh(new THREE.BoxGeometry(ft, hgt, 0.08), frameM), s1 - ft / 2, sill + hgt / 2);
    if (width > 1) add(new THREE.Mesh(new THREE.BoxGeometry(ft * 0.8, hgt, 0.08), frameM), (s0 + s1) / 2, sill + hgt / 2);
    // sill board inside
    add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.03, w.t * 0.6), mat('#ffffff')), (s0 + s1) / 2, sill - 0.015, -out * w.t * 0.25);
    return;
  }
  if (o.kind === 'opening') return;

  // Doors are drawn open, swung 90° against the wall, so you can walk through.
  const leaves = o.kind === 'french' ? 2 : 1;
  const lw = width / leaves;
  for (let i = 0; i < leaves; i++) {
    const hinge = i === 0 ? s0 : s1;
    const sign = i === 0 ? 1 : -1;
    const side = o.kind === 'french' ? out : -out;
    const colour = o.kind === 'frontdoor' ? C.front : o.kind === 'french' ? C.frame : C.door;
    const leaf = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.045, head - 0.01, lw - 0.02), mat(colour, { rough: 0.6 }));
    panel.position.set(0, (head - 0.01) / 2, (sign * (lw - 0.02)) / 2);
    shadowed(panel);
    leaf.add(panel);
    if (o.kind === 'french') {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.05, head - 0.25, lw - 0.16), glassM);
      gl.position.set(0, head / 2, (sign * (lw - 0.02)) / 2);
      leaf.add(gl);
      panel.scale.set(0.6, 1, 1);
    }
    // Hinge on the wall face; the leaf sticks out along the wall normal (open at 90°).
    leaf.position.copy(at(hinge + sign * 0.03, 0, side * (w.t / 2)));
    leaf.rotation.y = sign * side > 0 ? -ang : Math.PI - ang;
    g.add(leaf);
    obstacles.push(panel);
  }
  // frame
  add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.05, w.t + 0.02), frameM), (s0 + s1) / 2, head + 0.025);
}

function buildFence(f: Fence, obstacles: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
  const ang = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]);
  g.position.set(f.a[0], -0.1, f.a[1]);
  g.rotation.y = -ang;
  const colour = f.kind === 'gate' ? C.gate : f.kind === 'hedge' ? C.hedge : C.fence;
  const thick = f.kind === 'hedge' ? 0.6 : 0.04;
  const panel = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len, f.h, thick), mat(colour)));
  panel.position.set(len / 2, f.h / 2, 0);
  g.add(panel);
  obstacles.push(panel);
  if (f.kind === 'closeboard' || f.kind === 'gate') {
    const n = Math.max(1, Math.round(len / 1.83));
    for (let i = 0; i <= n; i++) {
      const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.1, f.h + 0.05, 0.1), mat('#5e4630')));
      post.position.set((len / n) * i, (f.h + 0.05) / 2, 0);
      g.add(post);
    }
    for (const yy of [0.15, f.h - 0.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.03), mat('#6e5236'));
      rail.position.set(len / 2, yy, 0.035);
      g.add(rail);
    }
  }
  return g;
}

/** Split an axis-aligned rect [x0,z0,x1,z1] into pieces that avoid the holes. */
function subtractRects(r: [number, number, number, number], holes: Rect[]): [number, number, number, number][] {
  let pieces: [number, number, number, number][] = [r];
  for (const [hx, hz, hw, hd] of holes) {
    const hx1 = hx + hw, hz1 = hz + hd;
    const next: typeof pieces = [];
    for (const [x0, z0, x1, z1] of pieces) {
      if (hx >= x1 || hx1 <= x0 || hz >= z1 || hz1 <= z0) {
        next.push([x0, z0, x1, z1]);
        continue;
      }
      if (hz > z0) next.push([x0, z0, x1, hz]);
      if (hz1 < z1) next.push([x0, hz1, x1, z1]);
      const mz0 = Math.max(z0, hz), mz1 = Math.min(z1, hz1);
      if (hx > x0) next.push([x0, mz0, hx, mz1]);
      if (hx1 < x1) next.push([hx1, mz0, x1, mz1]);
    }
    pieces = next;
  }
  return pieces;
}
