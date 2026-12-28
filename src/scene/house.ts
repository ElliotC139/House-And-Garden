import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Backdrop, Fence, Finishes, GroundKind, HouseDef, Opening, Pt, Rect, Wall } from '../types';
import { Builder, curtainGeo, mouldGeo } from '../data/builder';
import { robe, shoeRack, tote } from '../data/detail';
import { buildItemGroup } from '../data/catalogue';
import { coat } from '../data/models';
import { boxUV, glassMat, glowMat, mat, worldUV, type Surface } from './materials';
import { mergeMeshes } from './merge';

export interface HouseScene {
  root: THREE.Group;
  levels: THREE.Group[]; // one per storey: walls, floors, stairs
  roof: THREE.Group; // roof and top ceiling
  garden: THREE.Group; // garden as built: surfaces and fences
  fittings: THREE.Group; // kitchen, bathroom suites: one child per storey
  neighbours: THREE.Group;
  labels: { level: number; obj: CSS2DObject }[];
  walkables: THREE.Object3D[];
  obstacles: THREE.Object3D[];
  groundY: (x: number, z: number, level: number) => number;
  bounds: THREE.Box3; // whole plot
  houseBounds: THREE.Box3;
  doors: Door[];
  /** Ceiling lamps, for baking the evening light. */
  lamps: { x: number; y: number; z: number; kind: 'pendant' | 'flush' }[];
}

/** A door leaf that swings between closed (in the wall) and open (90°). */
export interface Door {
  leaf: THREE.Group;
  closedRot: number;
  openRot: number;
  closedPos: THREE.Vector3;
  openPos: THREE.Vector3;
  centre: THREE.Vector3; // middle of the doorway, at floor level
  t: number; // 0 closed … 1 open
  /** Length of the leaf, and the way it points from its hinge (along local z). */
  len: number;
  dir: number;
  cupboard: boolean;
}

/** Things kept only for tapping, walking on and bumping into sit on this layer; what you see is merged for speed. */
export const LOGIC = 3;

const GROUND: Record<GroundKind, { color: string; top: number; surface: Surface }> = {
  lawn: { color: '#6fa257', top: -0.1, surface: 'grass' },
  patio: { color: '#d3cdc2', top: -0.04, surface: 'paving' },
  path: { color: '#d0cbc0', top: -0.05, surface: 'paving' },
  drive: { color: '#5d5f62', top: -0.07, surface: 'tarmac' },
  bed: { color: '#5b4330', top: -0.12, surface: 'bark' },
  bark: { color: '#4a3527', top: -0.1, surface: 'bark' },
  gravel: { color: '#a98d68', top: -0.06, surface: 'gravel' },
  deck: { color: '#a07a52', top: 0.0, surface: 'rustic' },
  pavement: { color: '#55585c', top: -0.14, surface: 'tarmac' },
  kerb: { color: '#a5a39e', top: -0.06, surface: 'plain' },
  road: { color: '#45484c', top: -0.24, surface: 'tarmac' },
  verge: { color: '#7fa465', top: -0.11, surface: 'grass' },
};

function shadowed<T extends THREE.Mesh>(m: T, cast = true): T {
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
function boxAt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material: THREE.Material | THREE.Material[]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  worldUV(m);
  return shadowed(m);
}
const SKIRT: [number, number][] = [[0, 0], [0.015, 0], [0.015, 0.078], [0.013, 0.086], [0.0075, 0.094], [0.006, 0.1], [0, 0.1]];
const TRIM: [number, number][] = [[0, 0], [0.019, 0], [0.02, 0.012], [0.016, 0.022], [0.017, 0.05], [0.011, 0.064], [0, 0.066]];

export function buildHouse(def: HouseDef): HouseScene {
  const doors: Door[] = [];
  const F = def.finishes;
  const root = new THREE.Group();
  const levels = def.levels.map(() => new THREE.Group());
  const roof = new THREE.Group(), garden = new THREE.Group(), fittings = new THREE.Group(), neighbours = new THREE.Group();
  const labels: HouseScene['labels'] = [];
  const walkables: THREE.Object3D[] = [], obstacles: THREE.Object3D[] = [];
  const lamps: HouseScene['lamps'] = [];
  levels.forEach((g) => root.add(g));
  root.add(roof, garden, fittings, neighbours);

  const [fx, fz, fw, fd] = def.footprint;
  const centre = new THREE.Vector2(fx + fw / 2, fz + fd / 2);
  const outer = def.roof.outer;

  // ---------- walls ----------
  const innerM = mat(F.walls, { kind: 'plaster' });
  const ceilM = mat(F.ceiling, { kind: 'plaster' });
  const brickM = mat(F.brick, { kind: 'brick' });
  const cutM = mat('#3b3b3b');
  const trimM = mat('#f4f2ed', { kind: 'paint' });
  for (const w of def.walls) {
    const lv = def.levels[w.level], g = levels[w.level], h = w.h ?? (w.external ? lv.storey : lv.storey - 0.03);
    const [ax, az] = w.a, [bx, bz] = w.b;
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, ang = Math.atan2(dz, dx);
    // which local face (+z or -z) points outside
    const nx = -Math.sin(ang), nz = Math.cos(ang);
    const plusOut = nx * ((ax + bx) / 2 - centre.x) + nz * ((az + bz) / 2 - centre.y) > 0;
    const along = Math.abs(dx) > Math.abs(dz) ? 'x' : 'z';
    const start = along === 'x' ? Math.min(ax, bx) : Math.min(az, bz);
    const ext = w.external ? w.t / 2 : 0;
    const openings = [...(w.openings ?? [])].sort((p, q) => p.from - q.from);

    // The wall is one solid piece with its doorways and windows cut out of it, so no joints can show.
    const base = w.base ?? 0, S0 = -ext, S1 = len + ext, cuts: { s0: number; s1: number; sill: number; head: number }[] = [];
    const skirting = (s0: number, s1: number) => {
      if (s1 - s0 < 0.005 || base > 0) return;
      const sm = (s0 + s1) / 2;
      // Moulded skirting along the bottom of the wall, on every room side.
      for (const side of [-1, 1]) {
        if (w.external && (side > 0) === plusOut) continue;
        const sk = new THREE.Mesh(boxUV(mouldGeo(SKIRT, s1 - s0)), trimM);
        const o = side * (w.t / 2);
        sk.position.set(ax + dx * sm + nx * o, lv.y, az + dz * sm + nz * o);
        sk.rotation.y = -ang + (side > 0 ? 0 : Math.PI);
        g.add(shadowed(sk));
      }
    };
    const flip = along === 'x' ? ax > bx : az > bz;
    const toS = (v: number) => (flip ? (along === 'x' ? ax : az) - v : v - start);
    let cursor = -ext;
    for (const o of openings) {
      const s0 = Math.min(toS(o.from), toS(o.to)), s1 = Math.max(toS(o.from), toS(o.to));
      const sill = o.sill ?? 0, head = Math.min(o.head ?? 2.1, h);
      skirting(cursor, s0);
      if (sill > 0.2) skirting(s0, s1);
      cuts.push({ s0, s1, sill, head });
      addOpening(g, o, s0, s1, sill, head, w, lv.y, ax, az, dx, dz, ang, plusOut, F, doors);
      cursor = s1;
    }
    skirting(cursor, S1);
    const outline: THREE.Vector2[] = [new THREE.Vector2(S0, base)], sh = new THREE.Shape();
    for (const c of cuts) {
      if (c.sill > 0.03) sh.holes.push(new THREE.Path([[c.s0, c.sill], [c.s0, c.head], [c.s1, c.head], [c.s1, c.sill]].map(([a, b]) => new THREE.Vector2(a, b))));
      else outline.push(...[[c.s0, base], [c.s0, c.head], [c.s1, c.head], [c.s1, base]].map(([a, b]) => new THREE.Vector2(a, b)));
    }
    outline.push(new THREE.Vector2(S1, base), new THREE.Vector2(S1, h), new THREE.Vector2(S0, h));
    sh.setFromPoints(outline);
    const m = new THREE.Mesh(wallGeo(sh, w.t, (n, x, y2) => (y2 > h - 0.001 && n.y > 0.5 ? 2 : w.external && ((plusOut ? n.z : -n.z) > 0.5 || (Math.abs(n.x) > 0.5 && (x < S0 + 0.001 || x > S1 - 0.001))) ? 1 : 0)), [innerM, brickM, cutM]);
    m.position.set(ax, lv.y, az);
    m.rotation.y = -ang;
    shadowed(m);
    worldUV(m);
    m.userData.wall = true;
    g.add(m);
    obstacles.push(m);
  }

  // ---------- boxing, piers and raised floors ----------
  for (const b of def.blocks) {
    const y = def.levels[b.level].y, [x, z, w, d] = b.rect;
    const side = b.tiled ? mat('#f3f2ee', { kind: 'tiles' }) : innerM;
    const m = boxAt(x, y + b.y0, z, x + w, y + b.y1, z + d, [side, side, b.top ? mat(F.floors[b.top], { kind: 'carpet' }) : side, ceilM, side, side]);
    levels[b.level].add(m);
    obstacles.push(m);
  }

  // ---------- floors and room labels ----------
  for (const r of def.rooms) {
    const lv = def.levels[r.level];
    if (r.finish !== 'none') for (const [x, z, w, d] of r.rects) {
      const kind: Surface = r.finish === 'carpet' ? 'carpet' : r.finish === 'lvt' || r.finish === 'wood' ? 'lvt' : r.finish === 'tile' ? 'tiles' : 'plain';
      const m = boxAt(x, lv.y - 0.02, z, x + w, lv.y, z + d, mat(F.floors[r.finish] ?? '#dddddd', { kind }));
      m.castShadow = false;
      if (r.turn) { const uv = m.geometry.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); }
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
    const dims = w < 1.3 || d < 1.3 ? '' : (r.dims ?? `${w.toFixed(2)} × ${d.toFixed(2)} m`);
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
  {
    // Ground-floor slab: also walkable, so door thresholds between rooms have a floor.
    const c = mat('#9b9690');
    const slab = boxAt(outer[0], -0.25, outer[1], outer[0] + outer[2], -0.005, outer[1] + outer[3], [c, c, mat(F.floors.lvt, { kind: 'lvt' }), c, c, c]);
    slab.userData.walkable = true;
    levels[0].add(slab);
    walkables.push(slab);
  }

  // ---------- upper floor slabs, with the stair well cut out ----------
  const slabFaces = [innerM, innerM, mat(F.floors.carpet, { kind: 'carpet' }), ceilM, innerM, innerM];
  for (let li = 1; li < def.levels.length; li++) {
    const lv = def.levels[li];
    for (const [x0, z0, x1, z1] of subtractRects([fx, fz, fx + fw, fz + fd], def.holes.filter((h) => h.level === li).map((h) => h.rect))) {
      const m = boxAt(x0 - 0.002, lv.y - 0.25, z0 - 0.002, x1 + 0.002, lv.y - 0.005, z1 + 0.002, slabFaces);
      m.userData.ceiling = true;
      // Walkable too: it fills the gaps under doorways, so you can't drop through upstairs.
      m.userData.walkable = true;
      walkables.push(m);
      levels[li].add(m);
    }
  }

  // ---------- stairs: carpeted treads with rounded nosings, white strings up the walls ----------
  const carpet = mat(F.floors.carpet, { kind: 'carpet' });
  for (const s of def.stairs) {
    const y0 = def.levels[s.fromLevel].y, y1 = def.levels[s.fromLevel + 1].y, g = levels[s.fromLevel];
    const rise = (y1 - y0) / (s.treads.length + 1);
    const xs = s.treads.flat().map((p) => p[0]), zs = s.treads.flat().map((p) => p[1]);
    const W = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
    s.treads.forEach((poly, i) => {
      const top = y0 + (i + 1) * rise;
      const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const solid = s.solidBeforeZ !== undefined && cz < s.solidBeforeZ;
      // Over the under-stairs cupboard the stair is boxed in down to the cupboard ceiling.
      const bottom = solid ? y0 : Math.max(y0, Math.min(top - 0.22, y0 + 1.86));
      const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      const nose = 0.02;
      const geo = new THREE.ExtrudeGeometry(shape, { depth: top - bottom - nose, bevelEnabled: true, bevelThickness: nose, bevelSize: 0.018, bevelOffset: 0, bevelSegments: 4 });
      geo.translate(0, 0, 0);
      const m = shadowed(new THREE.Mesh(geo, solid ? carpet : [carpet, carpet]));
      m.rotation.x = -Math.PI / 2;
      m.position.y = bottom;
      worldUV(m);
      m.userData.walkable = true;
      m.userData.stairs = true;
      g.add(m);
      walkables.push(m);
      // strings
      const edges: [Pt, Pt][] = [];
      const wall = (p: Pt, q: Pt) => (p[0] === W && q[0] === W) || (p[1] === Z0 && q[1] === Z0 && i > 0) || (p[1] === Z1 && q[1] === Z1);
      poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length]; if (wall(p, q)) edges.push([p, q]); });
      // order along the way up: in from the hall, along the party wall, out to the landing
      const way = ([x, z]: Pt) => (z === Z0 ? x : z === Z1 && x < W ? 100 + (W - x) : 50 + z);
      for (const e of edges) if (way(e[0]) > way(e[1])) e.reverse();
      edges.sort((a, b) => way(a[0]) - way(b[0]));
      const total = edges.reduce((a, [p, q]) => a + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
      let run = 0;
      for (const [p, q] of edges) {
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const ha = top + (run / total) * rise + 0.13, hb = top + ((run += L) / total) * rise + 0.13, lo = top - rise;
        const sh = new THREE.Shape([new THREE.Vector2(0, lo), new THREE.Vector2(L, lo), new THREE.Vector2(L, hb), new THREE.Vector2(0, ha)]);
        const b = shadowed(new THREE.Mesh(boxUV(new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: false })), trimM));
        b.position.set(p[0], 0, p[1]);
        b.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
        const inX = p[0] === W && q[0] === W ? -0.016 : 0;
        b.position.x += inX;
        if (p[1] === Z0 && q[1] === Z0) b.position.z = Z0;
        if (p[1] === Z1 && q[1] === Z1) b.position.z = Z1;
        g.add(b);
      }
    });
  }

  // The open side of the flight, seen from the hall, is panelled in white.
  for (const b of def.balustrades) if (b.level === 0) {
    const [x, za] = b.a, zb = b.b[1], sh = new THREE.Shape([[za, 0], [zb, 0], [zb, b.yb + 0.1], [za, b.ya + 0.02]].map(([z, y]) => new THREE.Vector2(z, y)));
    const m = shadowed(new THREE.Mesh(boxUV(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false })), trimM));
    m.rotation.y = -Math.PI / 2; m.position.set(x - 0.02, 0, 0); levels[0].add(m);
  }

  // ---------- under the stairs: a smooth plastered slope over the cupboard ----------
  for (const s of def.soffits ?? []) {
    const y0 = def.levels[s.level].y, pos: number[] = [], P = s.line, T = 0.012;
    const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    for (let i = 0; i < P.length - 1; i++) {
      const [za, ya] = P[i], [zb, yb] = P[i + 1], q = (x: number, z: number, y: number) => [x, y0 + y, z];
      quad(q(s.x[0], za, ya), q(s.x[0], zb, yb), q(s.x[1], zb, yb), q(s.x[1], za, ya));
      quad(q(s.x[0], za, ya + T), q(s.x[1], za, ya + T), q(s.x[1], zb, yb + T), q(s.x[0], zb, yb + T));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    levels[s.level].add(shadowed(new THREE.Mesh(boxUV(g), innerM)));
    // the plastered side of the stair, just behind the head of the cupboard door
    const top = def.levels[s.level].storey - 0.25, side = new THREE.Shape([...P.map(([z, y]) => new THREE.Vector2(z, y)), new THREE.Vector2(P.at(-1)![0], top), new THREE.Vector2(P[0][0], top)]);
    const pm = shadowed(new THREE.Mesh(boxUV(new THREE.ExtrudeGeometry(side, { depth: 0.02, bevelEnabled: false })), innerM));
    pm.rotation.y = -Math.PI / 2; pm.position.set(s.x[0] + 0.015, y0, 0); levels[s.level].add(pm);
  }

  // ---------- bannisters ----------
  {
    const railH = 0.9, paint = mat('#f6f4ef', { kind: 'paint', rough: 0.32 });
    for (const b of def.balustrades) {
      const y = def.levels[b.level].y, B = new Builder(levels[b.level], 'paint');
      const [ax, az] = b.a, [bx, bz] = b.b, len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(len / 0.115));
      const A = new THREE.Vector3(ax, y + b.ya, az), E = new THREE.Vector3(bx, y + b.yb, bz);
      const rail = (off: number, prof: [number, number][]) => {
        // stop inside the newel post, so the sloping end can't poke out of the far side
        const slope = Math.abs(E.y - A.y) > 0.01, S = slope ? A.clone().lerp(E, 0.05 / A.distanceTo(E)) : A, m = shadowed(new THREE.Mesh(boxUV(mouldGeo(prof, S.distanceTo(E))), paint));
        m.position.copy(S).lerp(E, 0.5); m.position.y += off;
        m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), E.clone().sub(A).normalize());
        levels[b.level].add(m);
        return m;
      };
      obstacles.push(rail(railH, [[-0.03, 0], [-0.034, 0.016], [-0.03, 0.036], [-0.016, 0.048], [0, 0.051], [0.016, 0.048], [0.03, 0.036], [0.034, 0.016], [0.03, 0]]));
      if (b.ya === b.yb) rail(0, [[-0.032, 0], [-0.032, 0.028], [-0.026, 0.034], [0.026, 0.034], [0.032, 0.028], [0.032, 0]]);
      else rail(0.02, [[-0.022, 0], [-0.022, 0.06], [0.022, 0.06], [0.022, 0]]);
      for (let i = 1; i < n; i++) {
        const t = i / n, yy = y + b.ya + (b.yb - b.ya) * t;
        obstacles.push(B.box(ax + (bx - ax) * t, yy + 0.02, az + (bz - az) * t, 0.032, railH - 0.015, 0.032, paint, 0.003));
      }
      // newel posts with a cap
      for (const [use, x, z, yy] of [[b.newelA, ax, az, b.ya], [b.newelB, bx, bz, b.yb]] as const) {
        if (!use) continue;
        const foot = b.level === 0 ? 0 : yy, top = yy + railH + 0.14;
        obstacles.push(B.box(x, y + foot, z, 0.09, top - foot, 0.09, paint, 0.005));
        B.box(x, y + top, z, 0.116, 0.016, 0.116, paint, 0.005); B.box(x, y + top + 0.016, z, 0.1, 0.018, 0.1, paint, 0.007);
      }
    }
  }

  // ---------- roof ----------
  addRoof(roof, outer, def.roof.pitchDeg, def.roof.overhang, def.roof.plateY, mat(F.roof, { kind: 'roof' }), brickM);
  {
    const top = def.levels[def.levels.length - 1];
    const ceil = boxAt(fx, top.y + top.ceiling, fz, fx + fw, top.y + top.ceiling + 0.1, fz + fd, ceilM);
    ceil.userData.ceiling = true;
    roof.add(ceil);
  }

  // ---------- the front: canopy, meter box, vents, wall light; black pipes and gutters ----------
  const graph = mat(F.windowOut, { kind: 'plastic', rough: 0.45 }), blk = mat('#121314', { kind: 'plastic', rough: 0.3 });
  const zf = outer[1], B0 = new Builder(levels[0], 'plastic');
  if (def.canopy) {
    const c = def.canopy, w = c.x1 - c.x0, cx = (c.x0 + c.x1) / 2, r = (y: number, k: number, d: number) => [[-w / 2 * k, 0], [w / 2 * k, 0], [w / 2 * k, d], [-w / 2 * k, d]].map(([x, z]) => [cx + x, c.y + y, zf - z]);
    // shallow tray with a cornice, its underside drawn in towards the door
    const rings = [r(0, 0.66, c.depth * 0.35), r(0.2, 0.93, c.depth * 0.9), r(0.22, 0.95, c.depth * 0.95), r(0.3, 0.96, c.depth * 0.96), r(0.33, 1, c.depth), r(0.38, 1, c.depth), r(0.42, 0.97, c.depth * 0.95)];
    const pos: number[] = []; const quad = (a: number[], b: number[], d: number[], e: number[]) => pos.push(...a, ...d, ...b, ...b, ...d, ...e);
    for (let j = 0; j < rings.length - 1; j++) for (let i = 1; i < 4; i++) quad(rings[j][i], rings[j][(i + 1) % 4], rings[j + 1][i], rings[j + 1][(i + 1) % 4]);
    quad(rings[0][3], rings[0][2], rings[0][0], rings[0][1]); const t = rings.at(-1)!; quad(t[0], t[1], t[3], t[2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    levels[0].add(shadowed(new THREE.Mesh(boxUV(g), mat(F.windowOut, { kind: 'paint', rough: 0.4, double: true }))));
  }
  B0.box(3.68, 0.42, zf - 0.07, 0.5, 0.72, 0.14, mat('#e9e9e4', { kind: 'plastic' }), 0.01); B0.box(3.68, 0.435, zf - 0.143, 0.46, 0.68, 0.008, mat('#efefea', { kind: 'plastic' })); B0.rod([3.72, -0.1, zf - 0.05], [3.72, 0.42, zf - 0.05], 0.03, mat('#e4e4df', { kind: 'plastic' }));
  B0.box(0.4, -0.1, zf - 0.13, 0.5, 0.46, 0.26, mat('#5b3426', { kind: 'plastic' }), 0.05); B0.box(1.72, -0.1, zf - 0.03, 0.075, 0.52, 0.05, mat('#a9adb0', { kind: 'plastic' }), 0.008); { const v = new THREE.Shape(); v.moveTo(-0.1, 0); v.lineTo(0.1, 0); v.lineTo(0.1, 0.12); v.absarc(0, 0.12, 0.1, 0, Math.PI, false); v.lineTo(-0.1, 0); const vm = shadowed(new THREE.Mesh(boxUV(new THREE.ExtrudeGeometry(v, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 })), mat('#5b2f26', { kind: 'plastic' }))); vm.position.set(1.5, 0.18, zf - 0.034); levels[0].add(vm); } B0.cyl(1.72, 1.6, zf - 0.05, 0.032, 0.032, 0.19, mat('#c9cccd', { kind: 'chrome', rough: 0.25 }));
  for (const [x, y] of [[0.9, 2.3], [0.24, 1.98]]) { const v = B0.cyl(0, 0, 0, 0.065, 0.065, 0.05, blk); v.rotation.x = Math.PI / 2; v.position.set(x, y, zf - 0.02); }
  B0.box(2.44, -0.07, zf - 0.03, 1.04, 0.05, 0.2, mat('#7c8588', { kind: 'metal' }));
  for (const x of [outer[0] + 0.12, outer[0] + outer[2] - 0.12]) for (const z of [outer[1] - 0.055, outer[1] + outer[3] + 0.055]) {
    const RB = new Builder(roof, 'plastic'); // shown with the roof, so they don't stick up out of a cut-away floor
    RB.rod([x, -0.1, z], [x, def.roof.plateY - 0.1, z], 0.034, blk, 0.034, 16);
    for (const y of [0.4, 2.3, 4.2]) RB.box(x, y, z, 0.1, 0.035, 0.08, blk);
  }
  for (const [z, s] of [[outer[1], -1], [outer[1] + outer[3], 1]]) { const RB = new Builder(roof, 'plastic'); RB.rod([outer[0] - 0.1, def.roof.plateY - 0.02, z + s * 0.28], [outer[0] + outer[2] + 0.1, def.roof.plateY - 0.02, z + s * 0.28], 0.055, blk, 0.055, 16); RB.box(outer[0] + outer[2] / 2, def.roof.plateY - 0.1, z + s * 0.12, outer[2] + 0.2, 0.18, 0.24, graph); }

  // ---------- fixtures and fittings ----------
  // blinds, curtains and shades let light through, so they're kept apart for the light baker
  const sheer = def.levels.map((_, i) => { const g = new THREE.Group(); g.userData.fittingLevel = i; fittings.add(g); return g; });
  // the steel behind the hob, on its own so that tiles can take its place
  const steel = def.levels.map((_, i) => { const g = new THREE.Group(); g.userData.fittingLevel = i; g.userData.steel = true; fittings.add(g); return g; });
  const shining = def.levels.map((_, i) => { const g = new THREE.Group(); g.userData.fittingLevel = i; fittings.add(g); return g; });
  const fit = def.levels.map((_, i) => { const g = new THREE.Group(); g.userData.fittingLevel = i; fittings.add(g); return g; });
  for (const f of def.fittings) {
    const g = f.type === 'tiles' ? tiled(f.w ?? 1, f.h ?? 2.4, f.d ?? 0.008) : buildItemGroup(f.type, f.w ?? 0, f.d ?? 0, f.h ?? 0, f.color ?? '', true);
    const y = def.levels[f.level].y + (f.elev ?? g.userData.elev ?? 0);
    g.position.set(f.x, y, f.z);
    g.rotation.y = THREE.MathUtils.degToRad(-(f.rot ?? 0));
    if (f.type === 'pendant') lamps.push({ x: f.x, y: y + 0.13, z: f.z, kind: 'pendant' });
    if (f.type === 'ceilinglight') lamps.push({ x: f.x, y: y - 0.02, z: f.z, kind: 'flush' });
    if (f.type === 'tiles') g.updateMatrixWorld(true), g.traverse((o) => (o as THREE.Mesh).isMesh && worldUV(o as THREE.Mesh));
    (['pendant', 'ceilinglight'].includes(f.type) ? shining : f.type === 'splashback' ? steel : ['curtains', 'romanblind', 'venetian'].includes(f.type) ? sheer : fit)[f.level].add(g);
    // a plain box to bump into
    const tall = f.elev ?? g.userData.elev ?? 0;
    if (tall < 1.2 && !['tiles', 'socket', 'splashback', 'curtains', 'romanblind', 'venetian'].includes(f.type)) {
      const b = new THREE.Box3();
      g.children.forEach((c) => (c as THREE.Mesh).isMesh && b.union((c as THREE.Mesh).geometry.boundingBox ?? ((c as THREE.Mesh).geometry.computeBoundingBox(), (c as THREE.Mesh).geometry.boundingBox!)));
      if (b.isEmpty() || b.max.y - b.min.y < 0.25) continue;
      const p = proxy(b);
      p.position.applyMatrix4(g.matrixWorld.compose(g.position, g.quaternion, g.scale));
      p.quaternion.copy(g.quaternion);
      p.userData.fittingLevel = f.level;
      fit[f.level].add(p);
      obstacles.push(p);
    }
  }

  // ---------- next-door houses and the view beyond ----------
  for (const [x, z, w, d] of def.neighbours) {
    const n = boxAt(x, -0.1, z, x + w, def.roof.plateY, z + d, brickM);
    neighbours.add(n);
    obstacles.push(n);
    addRoof(neighbours, [x, z, w, d], def.roof.pitchDeg, def.roof.overhang, def.roof.plateY, mat(F.roof, { kind: 'roof' }), brickM, false);
    for (const [zz, s] of [[z, -1], [z + d, 1]] as const) {
      for (const [y0, y1, a, b] of [[1.06, 2.1, 0.16, 0.34], [1.2, 2.1, 0.78, 0.88], [3.55, 4.75, 0.14, 0.32], [3.55, 4.75, 0.6, 0.78]]) farWindow(neighbours, x + w * (a + b) / 2, y0, zz, w * (b - a), y1 - y0, s);
      const dr = new Builder(neighbours, 'paint'); dr.box(x + w * 0.56, 0, zz + s * 0.02, 0.95, 2.1, 0.06, graph); dr.box(x + w * 0.56, 0.03, zz + s * 0.045, 0.82, 2.0, 0.04, mat(s < 0 ? F.frontDoor : '#e9e9e6', { kind: 'rustic', rough: 0.35 })); dr.box(x + w * 0.56 + 0.2, 0.3, zz + s * 0.066, 0.13, 1.5, 0.01, mat('#d9c39a', { rough: 0.3 }));
    }
  }
  for (const b of def.backdrop) addBackdrop(neighbours, b, brickM);
  for (const [x, z] of [[-7, -12.5], [9.5, -12.2], [-9, outer[1] + outer[3] + 17], [7.4, outer[1] + outer[3] + 21], [-2.5, outer[1] + outer[3] + 24]]) {
    const L = new Builder(neighbours, 'metal'), post = mat('#55595c', { kind: 'metal' });
    L.rod([x, -0.2, z], [x, 5.4, z], 0.06, post, 0.04); L.box(x, 5.38, z + (z < 0 ? 0.3 : -0.3), 0.16, 0.07, 0.6, post); L.box(x, 5.365, z + (z < 0 ? 0.35 : -0.35), 0.13, 0.02, 0.36, glowMat('#ffe2b8', 14)).castShadow = false;
  }

  // ---------- garden ----------
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), mat('#7d9468', { kind: 'grass' }));
  grass.position.y = -0.26;
  worldUV(grass);
  grass.receiveShadow = true;
  grass.userData.walkable = true;
  root.add(grass);
  walkables.push(grass);
  for (const a of def.ground) {
    const [x, z, w, d] = a.rect, k = GROUND[a.kind];
    const m = boxAt(x, k.top - 0.06, z, x + w, k.top, z + d, mat(k.color, { kind: k.surface }));
    if (k.surface === 'paving') { // slabs start at the edge of the path, not at the middle of the world
      const uv = m.geometry.getAttribute('uv'), p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + w / 2, p.getZ(i) + d / 2 + p.getY(i));
    }
    m.castShadow = false;
    m.userData.walkable = true;
    m.userData.area = a.name;
    (a.name.startsWith('Next door') || a.kind === 'road' || a.kind === 'pavement' || a.kind === 'kerb' ? root : garden).add(m);
    walkables.push(m);
  }
  for (const f of def.fences) garden.add(buildFence(f, obstacles));

  // ---------- merge what you see; keep the separate parts for walking and tapping ----------
  const moving = new Set<THREE.Object3D>();
  doors.forEach((d) => d.leaf.traverse((o) => moving.add(o)));
  for (const d of doors) {
    const m = mergeMeshes(d.leaf);
    // merge in the leaf's own space
    d.leaf.clear();
    d.leaf.add(...m);
  }
  const logic = new Set([...walkables, ...obstacles]);
  for (const g of [...levels, roof, garden, neighbours, ...fit, ...steel, ...sheer, ...shining]) {
    const merged = mergeMeshes(g, (m) => moving.has(m) || !!m.userData.proxy || isIn(m, doors));
    const drop: THREE.Object3D[] = [];
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || isIn(m, doors)) return;
      if (logic.has(m)) m.layers.set(LOGIC); else drop.push(m);
    });
    drop.forEach((o) => { o.removeFromParent(); (o as THREE.Mesh).geometry.dispose(); });
    for (const m of merged) { m.raycast = () => {}; m.userData.merged = true; m.userData.sheer = sheer.includes(g) || shining.includes(g); if (shining.includes(g)) m.castShadow = false; g.add(m); }
  }

  const groundY = (x: number, z: number, level: number) => {
    if (level > 0) return def.levels[Math.min(level, def.levels.length - 1)].y;
    if (x >= outer[0] && x <= outer[0] + outer[2] && z >= outer[1] && z <= outer[1] + outer[3]) return def.levels[0].y;
    let best = -0.2, found = false;
    for (const a of def.ground) {
      const [ax, az, aw, ad] = a.rect;
      if (x < ax || x > ax + aw || z < az || z > az + ad) continue;
      const t = GROUND[a.kind].top;
      if (!found || t > best) best = t;
      found = true;
    }
    return best;
  };
  const bounds = new THREE.Box3();
  for (const a of def.ground) {
    if (a.kind === 'road' || a.kind === 'pavement' || a.kind === 'kerb' || a.name.startsWith('Next door')) continue;
    bounds.expandByPoint(new THREE.Vector3(a.rect[0], 0, a.rect[1]));
    bounds.expandByPoint(new THREE.Vector3(a.rect[0] + a.rect[2], 0, a.rect[1] + a.rect[3]));
  }
  const houseBounds = new THREE.Box3(new THREE.Vector3(outer[0], 0, outer[1]), new THREE.Vector3(outer[0] + outer[2], def.roof.plateY, outer[1] + outer[3]));
  bounds.union(houseBounds);
  return { root, levels, roof, garden, fittings, neighbours, labels, walkables, obstacles, groundY, bounds, houseBounds, doors, lamps };
}
/** Extrudes a wall outline to its thickness and sorts the faces by which finish they get. */
function wallGeo(shape: THREE.Shape, t: number, pick: (n: THREE.Vector3, x: number, y: number) => number) {
  const e = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), src = e.index ? e.toNonIndexed() : e;
  src.translate(0, 0, -t / 2);
  const p = src.getAttribute('position'), nr = src.getAttribute('normal'), n = new THREE.Vector3(), bins: number[][] = [[], [], []];
  for (let i = 0; i < p.count; i += 3) bins[pick(n.fromBufferAttribute(nr, i), (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3)].push(i);
  const g = new THREE.BufferGeometry(), P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3);
  let k = 0;
  bins.forEach((b, mi) => {
    g.addGroup(k, b.length * 3, mi);
    for (const i of b) for (let q = 0; q < 3; q++, k++) { P.set([p.getX(i + q), p.getY(i + q), p.getZ(i + q)], k * 3); N.set([nr.getX(i + q), nr.getY(i + q), nr.getZ(i + q)], k * 3); }
  });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
}
const isIn = (o: THREE.Object3D, doors: Door[]) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (doors.some((d) => d.leaf === p)) return true; return false; };

const proxyM = new THREE.MeshBasicMaterial({ visible: true });
/** An invisible box standing in for a detailed object when walking into things. */
export function proxy(b: THREE.Box3): THREE.Mesh {
  const s = b.getSize(new THREE.Vector3()), m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z), proxyM);
  b.getCenter(m.position);
  m.layers.set(LOGIC);
  m.userData.proxy = true;
  return m;
}
function tiled(w: number, h: number, d: number) {
  const g = new THREE.Group(), m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#f3f2ee', { kind: 'tiles' })), false);
  m.position.y = h / 2;
  g.add(m);
  return g;
}

/** A pitched roof with its ridge along x, gable ends filled with brick. */
function addRoof(group: THREE.Group, outerRect: Rect, pitchDeg: number, ov: number, plate: number, roofM: THREE.Material, brickM: THREE.Material, gableOverhang = true) {
  const [ox, oz, ow, od] = outerRect;
  const pitch = THREE.MathUtils.degToRad(pitchDeg), half = od / 2 + ov, rise = (od / 2) * Math.tan(pitch), slope = half / Math.cos(pitch), width = ow + (gableOverhang ? 2 * ov * 0.7 : 0);
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(width, 0.14, slope), p = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i) * -side);
    const m = shadowed(new THREE.Mesh(g, roofM));
    m.rotation.x = side * pitch;
    m.position.set(ox + ow / 2, plate + rise - (half * Math.tan(pitch)) / 2 + 0.1, oz + od / 2 + (side * half) / 2);
    group.add(m);
  }
  const ridge = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, width, 14), mat('#3c3f45', { rough: 0.7 })));
  ridge.rotation.z = Math.PI / 2; ridge.position.set(ox + ow / 2, plate + rise + 0.13, oz + od / 2); group.add(ridge);
  const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(od, 0), new THREE.Vector2(od / 2, rise)]);
  for (const x of [ox + 0.3, ox + ow]) {
    const m = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }), brickM));
    m.rotation.y = -Math.PI / 2;
    m.position.set(x, plate, oz);
    worldUV(m);
    group.add(m);
  }
}
/** A two-pane window on a building in the distance. */
function farWindow(g: THREE.Group, x: number, y: number, z: number, w: number, h: number, s: number) {
  const lit = Math.abs(Math.sin(x * 12.7 + y * 5.1 + z)) > 0.62; // someone's in
  const b = new Builder(g, 'plastic'), f = mat('#2b2f34', { kind: 'plastic' });
  b.box(x, y, z + s * 0.005, w, h, 0.05, f); for (const k of w > 0.7 ? [-1, 1] : [0]) { const pw = k ? w / 2 - 0.09 : w - 0.12; b.box(x + (k * w) / 4, y + 0.06, z + s * 0.026, pw, h - 0.12, 0.02, lit ? glowMat(['#ffd9a3', '#ffe6c2', '#ffc98a'][Math.floor(Math.abs(x * 3)) % 3], 0.75) : mat('#8d9aa3', { rough: 0.08, metal: 0.2 })); b.box(x + (k * w) / 4 - pw * 0.28, y + 0.06, z + s * 0.0275, pw * 0.4, h - 0.12, 0.02, mat('#c9cfd0', { rough: 0.3 })); }
  b.box(x, y - 0.05, z + s * 0.04, w + 0.1, 0.05, 0.1, f);
}
function addBackdrop(g: THREE.Group, b: Backdrop, brickM: THREE.Material) {
  const [x, z, w, d] = b.rect, m = boxAt(x, -0.3, z, x + w, b.eaves, z + d, brickM);
  g.add(m);
  const span = b.ridge === 'x' ? d : w, run = b.ridge === 'x' ? w : d, a = Math.atan2(b.rise, span / 2), L = Math.hypot(b.rise, span / 2) + 0.4;
  const R = new THREE.Group(); R.position.set(x + w / 2, b.eaves, z + d / 2); if (b.ridge === 'x') R.rotation.y = Math.PI / 2; g.add(R);
  const slate = mat(b.roof, { kind: 'roof' }), trim = mat('#2b2f34', { kind: 'paint' });
  for (const s of [-1, 1]) {
    const geo = new THREE.BoxGeometry(L, 0.14, run + 0.5), p = geo.getAttribute('position'), uv = geo.getAttribute('uv'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i), p.getX(i) * -s);
    const r = shadowed(new THREE.Mesh(geo, slate)); r.rotation.z = -s * a; r.position.set(s * (span / 4 + 0.13), b.rise / 2 - 0.02, 0); R.add(r);
    for (const e of [-1, 1]) { const t = shadowed(new THREE.Mesh(boxUV(new THREE.BoxGeometry(L + 0.05, 0.28, 0.05)), trim)); t.rotation.z = -s * a; t.position.set(s * (span / 4 + 0.13), b.rise / 2 - 0.12, e * (run / 2 + 0.26)); R.add(t); }
  }
  const tri = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, b.rise)]), tm = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: run, bevelEnabled: false }), brickM)); tm.position.z = -run / 2; R.add(tm); worldUV(tm);
  const zz = b.faces > 0 ? z + d : z;
  for (const y of b.rows) for (let i = 0; i < b.cols; i++) farWindow(g, x + (w / b.cols) * (i + 0.5), y, zz, 1.05, 1.15, b.faces);
  if (b.rows.length > 2) for (let i = 0; i <= b.cols; i += 2) new Builder(g, 'plastic').rod([x + (w / b.cols) * i + 0.2, -0.3, zz + b.faces * 0.06], [x + (w / b.cols) * i + 0.2, b.eaves, zz + b.faces * 0.06], 0.04, mat('#17181a', { kind: 'plastic' }));
}

function addOpening(
  g: THREE.Group, o: Opening, s0: number, s1: number, sill: number, head: number, w: Wall,
  y: number, ax: number, az: number, dx: number, dz: number, ang: number, plusOut: boolean, F: Finishes, doors: Door[],
) {
  const at = (s: number, yy: number, off: number) => new THREE.Vector3(ax + dx * s - Math.sin(ang) * off, y + yy, az + dz * s + Math.cos(ang) * off);
  const width = s1 - s0, mid = (s0 + s1) / 2, out = plusOut ? 1 : -1;
  // A builder in the plane of the wall: x along it, z out of its +normal side.
  const frame = new THREE.Group(); frame.position.copy(at(mid, 0, 0)); frame.rotation.y = -ang; g.add(frame);
  const B = new Builder(frame, 'plastic');
  const outM = mat(F.windowOut, { kind: 'plastic', rough: 0.45 }), inM = mat(F.windowIn, { kind: 'plastic', rough: 0.3 });
  const chrome = mat('#d2d5d7', { kind: 'chrome' });
  /** A uPVC member: anthracite outside, white inside, sitting towards the outside of the wall. */
  const zc = out * 0.075;
  const upvc = (x: number, yy: number, ww: number, hh: number, deep = 0.035) => { B.box(x, yy, zc + out * 0.018, ww, hh, deep, outM, 0.004); B.box(x, yy, zc - out * 0.018, ww, hh, deep, inM, 0.006); };
  const pane = (x: number, yy: number, ww: number, hh: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.012), glassMat()); m.position.set(x, yy + hh / 2, zc); m.renderOrder = 2; frame.add(m); };
  /** Frame round a rectangle. */
  const ringF = (x0: number, x1: number, y0: number, y1: number, t: number, deep?: number) => { upvc((x0 + x1) / 2, y0, x1 - x0, t, deep); upvc((x0 + x1) / 2, y1 - t, x1 - x0, t, deep); upvc(x0 + t / 2, y0 + t, t, y1 - y0 - t * 2, deep); upvc(x1 - t / 2, y0 + t, t, y1 - y0 - t * 2, deep); };

  if (o.kind === 'window') {
    const W = width / 2;
    ringF(-W, W, sill, head, 0.05);
    const cols = width > 0.75 && sill > 0.3 ? 2 : 1, cw = (width - 0.1) / cols;
    if (cols === 2) upvc(0, sill + 0.05, 0.05, head - sill - 0.1);
    for (let i = 0; i < cols; i++) {
      const x0 = -W + 0.05 + i * cw + (i ? 0.012 : 0), x1 = -W + 0.05 + (i + 1) * cw - (i < cols - 1 ? 0.012 : 0);
      if (o.transom) { upvc(0, o.transom, width - 0.1, 0.055); pane((x0 + x1) / 2, sill + 0.05, x1 - x0, o.transom - sill - 0.05); ringF(x0, x1, o.transom + 0.055, head - 0.05, 0.045, 0.042); pane((x0 + x1) / 2, o.transom + 0.08, x1 - x0 - 0.05, head - o.transom - 0.17); }
      else { ringF(x0, x1, sill + 0.05, head - 0.05, 0.045, 0.042); pane((x0 + x1) / 2, sill + 0.08, x1 - x0 - 0.06, head - sill - 0.16); }
      const hx = cols === 2 ? (i ? x0 + 0.024 : x1 - 0.024) : x1 - 0.024, hy = (o.transom ? (o.transom + head) / 2 : (sill + head) / 2) - 0.04;
      B.box(hx, hy, zc - out * 0.045, 0.018, 0.075, 0.012, chrome); B.box(hx, hy - 0.075, zc - out * 0.06, 0.014, 0.1, 0.012, chrome, 0.005);
    }
    if (sill > 0.3) {
      B.box(0, sill - 0.022, -out * (w.t / 2 - 0.075) , width + 0.09, 0.022, 0.21, mat('#f6f4ef', { kind: 'paint' }), 0.009); // window board
      B.box(0, sill - 0.035, out * (w.t / 2 + 0.012), width + 0.08, 0.035, 0.12, outM, 0.004); // outside cill
      const lint = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.215, 0.012), mat(F.brick, { kind: 'brick' })); lint.position.set(0, head + 0.108, out * (w.t / 2 + 0.003)); const uv = lint.geometry.getAttribute('uv'), p = lint.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getY(i) + 0.112, p.getX(i)); frame.add(shadowed(lint)); // soldier course
    }
    return;
  }
  if (o.kind === 'opening') return;

  const leaves = o.kind === 'french' ? 2 : 1;
  const inset = o.kind === 'door' ? 0.0 : 0.045, lw = (width - inset * 2) / leaves;
  if (w.external) { ringF(-width / 2, width / 2, 0.005, head, 0.045); B.box(0, 0.0, -out * 0.03, width, 0.02, w.t - 0.02, mat('#6f3a2e', { kind: 'rustic' }), 0.003); }
  for (let i = 0; i < leaves; i++) {
    const flipHinge = leaves === 1 && o.hinge === 'to';
    const first = (i === 0) !== flipHinge;
    const hinge = first ? s0 + inset : s1 - inset, sign = first ? 1 : -1;
    let side = o.kind === 'french' ? out : -out;
    if (o.into) { const m = at(mid, 0, 0); side = -Math.sin(ang) * (o.into[0] - m.x) + Math.cos(ang) * (o.into[1] - m.z) > 0 ? 1 : -1; }
    // The leaf is built along local z from its hinge; x is its thickness.
    const leaf = new THREE.Group(), L = lw - 0.006, H = head - 0.012 - inset;
    const P = new Builder(leaf, 'paint');
    const closedRot = Math.atan2(dx, dz);
    // which way local +x points when shut: towards the room it opens into?
    let roomX = Math.cos(closedRot) * (-Math.sin(ang) * side) - Math.sin(closedRot) * (Math.cos(ang) * side) > 0 ? 1 : -1;
    const Z = (t: number) => sign * t;
    const hz = Z(L - 0.055);
    const lever = (x: number, m: THREE.Material = chrome) => { const s = Math.sign(x); const r = P.cyl(0, 0, 0, 0.025, 0.026, 0.009, m, 28); r.rotation.z = Math.PI / 2; r.position.set(x + s * 0.004, 1.0, hz); P.tube([[x + s * 0.006, 1.0, hz], [x + s * 0.042, 1.0, hz], [x + s * 0.05, 1.0, hz - sign * 0.02], [x + s * 0.047, 0.997, hz - sign * 0.07], [x + s * 0.043, 1.006, hz - sign * 0.115]], 0.0078, m, 26, false, 10); };
    if (o.kind === 'door') {
      const c = mat(F.internalDoor, { kind: 'paint', rough: 0.36 }), st = 0.1, rb = 0.19, rt = 0.105, n = 5, pw = (L - st * 2) / n;
      P.box(0, rb, Z(L / 2), 0.02, H - rb - rt, L - st * 2 + 0.01, c);
      for (let k = 0; k < n; k++) P.box(0, rb, Z(st + pw * (k + 0.5)), 0.031, H - rb - rt, pw - 0.005, c, 0.004); // boarded middle, V-grooves between
      for (const z of [st / 2, L - st / 2]) P.box(0, 0.006, Z(z), 0.04, H, st, c, 0.004);
      P.box(0, 0.006, Z(L / 2), 0.04, rb, L - st * 2 + 0.004, c, 0.004); P.box(0, H - rt, Z(L / 2), 0.04, rt + 0.006, L - st * 2 + 0.004, c, 0.004);
      lever(0.02); lever(-0.02);
      for (const yy of [0.22, H / 2, H - 0.25]) P.cyl(0.02 * roomX, yy, Z(-0.001), 0.006, 0.006, 0.09, chrome, 10);
    } else if (o.kind === 'french') {
      const t = 0.075, m2 = (yy: number, hh: number, z: number, d: number) => { const ox = -roomX; void ox; P.box(roomX * 0.016, yy, Z(z), 0.034, hh, d, outM, 0.004); P.box(-roomX * 0.016, yy, Z(z), 0.034, hh, d, inM, 0.006); };
      m2(0.02, H - 0.02, t / 2, t); m2(0.02, H - 0.02, L - t / 2, t); m2(0.02, 0.1, L / 2, L - t * 2); m2(H - t, t, L / 2, L - t * 2);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.012, H - t - 0.12, L - t * 2), glassMat()); gl.position.set(0, 0.12 + (H - t - 0.12) / 2, Z(L / 2)); gl.renderOrder = 2; leaf.add(gl);
      for (const s of [-1, 1]) { P.box(s * 0.037, 0.93, hz + sign * 0.02, 0.008, 0.22, 0.03, chrome); P.tube([[s * 0.038, 1.06, hz + sign * 0.02], [s * 0.075, 1.06, hz + sign * 0.02], [s * 0.08, 1.06, hz], [s * 0.076, 1.058, hz - sign * 0.1]], 0.0085, chrome, 22); }
    } else {
      // Black woodgrain composite outside, white inside, with a tall obscure-glass strip by the handle
      const blackM = mat(F.frontDoor, { kind: 'rustic', rough: 0.3 }), whiteM = mat('#f1f0ec', { kind: 'paint', rough: 0.35 }), gz = L * 0.735, gw = 0.13, g0 = 0.2, g1 = H - 0.17;
      const slab = (x: number, m: THREE.Material) => { P.box(x, 0.01, Z((gz - gw / 2) / 2), 0.022, H - 0.01, gz - gw / 2, m, 0.002); P.box(x, 0.01, Z((gz + gw / 2 + L) / 2), 0.022, H - 0.01, L - gz - gw / 2, m, 0.002); P.box(x, 0.01, Z(gz), 0.022, g0 - 0.01, gw, m, 0.002); P.box(x, g1, Z(gz), 0.022, H - g1, gw, m, 0.002); for (const q of [-1, 1]) P.box(x + Math.sign(x) * 0.012, g0 - 0.02, Z(gz + q * (gw / 2 + 0.012)), 0.012, g1 - g0 + 0.04, 0.026, m, 0.004); for (const yy of [g0 - 0.026, g1]) P.box(x + Math.sign(x) * 0.012, yy, Z(gz), 0.012, 0.026, gw + 0.05, m, 0.004); };
      slab(roomX * 0.0115, whiteM); slab(-roomX * 0.0115, blackM);
      P.box(0, g0, Z(gz), 0.014, g1 - g0, gw, mat('#5d6666', { rough: 0.22, opacity: 0.55 }));
      for (const s of [-1, 1]) { P.box(s * 0.026, 0.92, hz + sign * 0.012, 0.008, 0.24, 0.032, chrome); P.tube([[s * 0.03, 1.05, hz + sign * 0.012], [s * 0.07, 1.05, hz + sign * 0.012], [s * 0.074, 1.05, hz - sign * 0.09]], 0.009, chrome, 20); P.box(s * 0.026, 0.72, Z(L * 0.33), 0.012, 0.07, 0.29, s === roomX ? whiteM : chrome, 0.004); }
    }
    const openPos = at(hinge + sign * 0.02, 0, side * (w.t / 2)), closedPos = at(hinge + sign * 0.002, 0, w.external ? zc : side * (w.t / 2 - 0.022));
    const openRot = sign * side > 0 ? -ang : Math.PI - ang;
    // Things hung on the room side of the door
    if (o.decor) {
      // Coats hang on the side the door opens towards; everything else is on the other face.
      if (o.decor !== 'coats') roomX = -roomX as 1 | -1;
      const x = roomX * 0.02;
      const hung = (z: number) => { const h = new THREE.Group(); h.position.set(x, 0, Z(L * z)); h.rotation.y = roomX * Math.PI / 2; leaf.add(h); return new Builder(h, 'fabric'); };
      if (o.decor === 'shoes') shoeRack(hung(0.5), L - 0.12, H);
      else if (o.decor === 'towels') {
        for (const [z, y, tw, c] of [[0.36, 0.62, 0.4, '#efeeea'], [0.62, 0.8, 0.3, '#e6e4de']] as const) {
          const h = new THREE.Group(); h.position.set(x + roomX * 0.012, y, Z(L * z)); h.rotation.y = roomX * Math.PI / 2; leaf.add(h);
          P.box(x + roomX * 0.008, 1.72, Z(L * z), 0.016, 0.05, 0.025, chrome, 0.004);
          const m = new THREE.Mesh(curtainGeo(tw, 1.76 - y, 4, 0.045, z * 9), mat(c, { kind: 'terry', double: true })); m.position.set(0, 1.76 - y, 0.03); h.add(shadowed(m));
        }
      }
      else if (o.decor === 'bag') {
        tote(hung(0.45));
      } else {
        P.box(x + roomX * 0.004, 1.78, Z(L * 0.5), 0.008, 0.035, L * 0.62, chrome);
        if (o.decor === 'robes') { robe(hung(0.36), '#eae6df', 1.28, 2); robe(hung(0.66), '#535a6c', 1.2, 7); }
        else { robe(hung(0.4), '#191a1d', 1.05, 5, true); robe(hung(0.68), '#7f92b2', 0.85, 9, true); }
      }
    }
    // A door with things hung on it can't swing flat to the wall.
    let swung = openRot;
    if (o.decor === 'coats') { let diff = openRot - closedRot; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); swung = closedRot + diff * 0.8; }
    leaf.position.copy(openPos);
    leaf.rotation.y = swung;
    g.add(leaf);
    doors.push({ leaf, closedRot, openRot: swung, closedPos, openPos, centre: at(mid, 0, 0), t: o.cupboard ? 0 : 1, len: L, dir: sign, cupboard: !!o.cupboard });
    if (o.cupboard) { leaf.position.copy(closedPos); leaf.rotation.y = closedRot; }
  }
  // Linings and moulded architraves round internal doors.
  if (!w.external) {
    const T = mat('#f4f2ed', { kind: 'paint' });
    for (const s of [-1, 1]) { B.box(s * (width / 2 + 0.002), 0, 0, 0.012, head, w.t + 0.004, T, 0.001); }
    B.box(0, head - 0.004, 0, width, 0.012, w.t + 0.004, T, 0.001);
    for (const side of [-1, 1]) {
      const z = side * (w.t / 2);
      const run = (len: number) => { const m = new THREE.Mesh(boxUV(mouldGeo(TRIM, len)), T); shadowed(m); return m; };
      for (const s of [-1, 1]) { const m = run(head + 0.07); m.rotation.set(0, side > 0 ? 0 : Math.PI, 0); const h = new THREE.Group(); h.add(m); m.rotation.z = (s * side > 0 ? -1 : 1) * Math.PI / 2; m.rotation.y = 0; h.rotation.y = side > 0 ? 0 : Math.PI; h.position.set(s * (width / 2 + 0.005), (head + 0.07) / 2, z); frame.add(h); }
      const t = run(width + 0.142); t.position.set(0, head + 0.004, z); t.rotation.y = side > 0 ? 0 : Math.PI; frame.add(t);
    }
  }
}
function buildFence(f: Fence, obstacles: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group(), len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), ang = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]);
  g.position.set(f.a[0], -0.1, f.a[1]);
  g.rotation.y = -ang;
  const board = mat('#b88a5a', { kind: 'fence' }), H = f.h - 0.16, conc = mat('#a9a59c', { rough: 0.92, kind: 'plaster' }), wood = mat('#a77b4d', { kind: 'rustic' }), geo = new THREE.BoxGeometry(len, H, 0.028), p = geo.getAttribute('position'), uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + len / 2, ((p.getY(i) + H / 2) / H) * 1.65);
  const panel = shadowed(new THREE.Mesh(geo, board));
  panel.position.set(len / 2, 0.16 + H / 2, 0);
  g.add(panel);
  obstacles.push(panel);
  const B = new Builder(g, 'rustic');
  B.box(len / 2, 0.16 + H, 0, len, 0.03, 0.06, wood);
  if (f.kind === 'gate') { for (const s of [-1, 1]) for (const yy of [0.4, H]) B.box(len / 2, yy, s * 0.03, len, 0.09, 0.03, wood); B.box(len - 0.1, 1.0, 0.05, 0.05, 0.05, 0.05, mat('#1a1a1a', { kind: 'metal' })); return g; }
  B.box(len / 2, 0, 0, len, 0.16, 0.05, f.rails ? conc : wood);
  const n = Math.max(1, Math.round(len / 1.83)), s = f.rails ?? 0;
  for (let i = 0; i <= n; i++) B.box((len / n) * i, 0, s * 0.03, 0.1, f.h + 0.06, 0.1, conc, 0.012);
  if (s) for (const yy of [0.42, 1.02, 1.6]) B.box(len / 2, yy, s * 0.032, len, 0.07, 0.036, wood, 0.006);
  return g;
}

/** Split an axis-aligned rect [x0,z0,x1,z1] into pieces that avoid the holes. */
function subtractRects(r: [number, number, number, number], holes: Rect[]): [number, number, number, number][] {
  let pieces: [number, number, number, number][] = [r];
  for (const [hx, hz, hw, hd] of holes) {
    const hx1 = hx + hw, hz1 = hz + hd;
    const next: typeof pieces = [];
    for (const [x0, z0, x1, z1] of pieces) {
      if (hx >= x1 || hx1 <= x0 || hz >= z1 || hz1 <= z0) { next.push([x0, z0, x1, z1]); continue; }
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
