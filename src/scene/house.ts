import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Fence, Finishes, GroundKind, HouseDef, Opening, Rect, Wall } from '../types';
import { buildItemGroup, mat, type Surface } from '../data/catalogue';
import { worldUV } from './textures';

export interface HouseScene {
  root: THREE.Group;
  levels: THREE.Group[]; // one per storey: walls, floors, stairs
  roof: THREE.Group; // roof and top ceiling
  garden: THREE.Group; // garden as built: surfaces and fences
  fittings: THREE.Group; // kitchen, bathroom suites
  neighbours: THREE.Group;
  labels: { level: number; obj: CSS2DObject }[];
  walkables: THREE.Object3D[];
  obstacles: THREE.Object3D[];
  groundY: (x: number, z: number, level: number) => number;
  bounds: THREE.Box3; // whole plot
  houseBounds: THREE.Box3;
  doors: Door[];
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
}
let DOORS: Door[] = [];

const CUT = '#3b3b3b'; // tops of cut walls in plan and dollhouse views

const GROUND_SURFACE: Record<GroundKind, Surface> = {
  lawn: 'grass', verge: 'grass', patio: 'paving', path: 'paving', kerb: 'plain', drive: 'tarmac', road: 'tarmac', pavement: 'tarmac',
  bed: 'bark', bark: 'bark', gravel: 'gravel', deck: 'wood',
};

// Thin lines along every edge of walls, floors, stairs and fittings, so white
// walls, ceilings and doors read as separate surfaces when you walk round.
const EDGE = new THREE.LineBasicMaterial({ color: '#6f6a62', transparent: true, opacity: 0.55 });
export function addEdges(obj: THREE.Object3D, material: THREE.LineBasicMaterial = EDGE, threshold = 20) {
  const meshes: THREE.Mesh[] = [];
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !(o as THREE.Mesh).userData.noEdges) meshes.push(o as THREE.Mesh);
  });
  for (const m of meshes) {
    const mm = m.material as THREE.Material;
    if (!Array.isArray(m.material) && mm.transparent) continue; // skip glass
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, threshold), material);
    lines.raycast = () => {};
    lines.layers.set(1); // outlines only show in the plan view
    m.add(lines);
  }
}

const GROUND: Record<GroundKind, { color: string; top: number }> = {
  lawn: { color: '#6fa257', top: -0.1 },
  patio: { color: '#d3cdc2', top: -0.04 },
  path: { color: '#d0cbc0', top: -0.05 },
  drive: { color: '#5d5f62', top: -0.07 },
  bed: { color: '#5b4330', top: -0.12 },
  bark: { color: '#4a3527', top: -0.1 },
  gravel: { color: '#a98d68', top: -0.06 },
  deck: { color: '#a07a52', top: 0.0 },
  pavement: { color: '#55585c', top: -0.14 },
  kerb: { color: '#a5a39e', top: -0.06 },
  road: { color: '#45484c', top: -0.24 },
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
  DOORS = [];
  const F = def.finishes;
  const root = new THREE.Group();
  const levels = def.levels.map(() => new THREE.Group());
  const roof = new THREE.Group();
  const garden = new THREE.Group();
  const fittings = new THREE.Group();
  const neighbours = new THREE.Group();
  const labels: HouseScene['labels'] = [];
  const walkables: THREE.Object3D[] = [];
  const obstacles: THREE.Object3D[] = [];
  levels.forEach((g) => root.add(g));
  root.add(roof, garden, fittings, neighbours);

  const [fx, fz, fw, fd] = def.footprint;
  const centre = new THREE.Vector2(fx + fw / 2, fz + fd / 2);

  // ---------- walls ----------
  const innerM = mat(F.walls, { kind: 'plaster' });
  const brickM = mat(F.brick, { kind: 'brick' });
  const cutM = mat(CUT);
  const skirtM = mat('#f1efea', { kind: 'paint', rough: 0.45 });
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
    if (w.low) faces.fill(mat('#f6f5f2', { kind: 'paint', rough: 0.45 }));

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
      worldUV(m);
      m.userData.wall = true;
      addEdges(m);
      g.add(m);
      obstacles.push(m);
      // Skirting board along the bottom of the wall: a clear line where wall meets floor.
      if (y0 === 0 && !w.low && y1 > 0.2) {
        // External walls only get it on the inside face.
        const inward = w.external ? (plusOut ? -1 : 1) * (w.t / 2) : 0;
        const sk = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, 0.1, w.external ? 0.03 : w.t + 0.03), skirtM);
        sk.position.set(ax + dx * sm + nx * inward, lv.y + 0.05, az + dz * sm + nz * inward);
        sk.rotation.y = -ang;
        addEdges(sk);
        g.add(sk);
      }
    };
    const flip = along === 'x' ? ax > bx : az > bz;
    const toS = (v: number) => (flip ? (along === 'x' ? ax : az) - v : v - start);
    let cursor = -ext;
    for (const o of openings) {
      const s0 = Math.min(toS(o.from), toS(o.to));
      const s1 = Math.max(toS(o.from), toS(o.to));
      piece(cursor, s0, 0, h);
      const sill = o.sill ?? 0;
      const head = Math.min(o.head ?? 2.1, h);
      piece(s0, s1, 0, sill);
      piece(s0, s1, head, h);
      addOpening(g, o, s0, s1, sill, head, w, lv.y, ax, az, dx, dz, ang, plusOut, obstacles, F);
      cursor = s1;
    }
    piece(cursor, len + ext, 0, h);
  }

  // ---------- floors and room labels ----------
  for (const r of def.rooms) {
    const lv = def.levels[r.level];
    for (const [x, z, w, d] of r.rects) {
      const kind: Surface = r.finish === 'carpet' ? 'carpet' : r.finish === 'lvt' || r.finish === 'wood' ? 'lvt' : r.finish === 'tile' ? 'tiles' : 'plain';
      const m = boxAt(x, lv.y - 0.02, z, x + w, lv.y, z + d, mat(F.floors[r.finish] ?? '#dddddd', { kind }));
      m.castShadow = false;
      worldUV(m);
      m.userData.walkable = true;
      m.userData.room = r.name;
      addEdges(m);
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

  // Slab under the ground floor (shows as a plinth outside)
  const outer = def.roof.outer;
  {
    // Ground-floor slab: also walkable, so door thresholds between rooms have a floor.
    const slab = boxAt(outer[0], -0.25, outer[1], outer[0] + outer[2], -0.005, outer[1] + outer[3], [mat('#9b9690'), mat('#9b9690'), mat(F.floors.lvt ?? '#7b6450', { kind: 'lvt' }), mat('#9b9690'), mat('#9b9690'), mat('#9b9690')]);
    worldUV(slab);
    slab.userData.walkable = true;
    levels[0].add(slab);
    walkables.push(slab);
  }

  // ---------- upper floor slabs, with the stair well cut out ----------
  const ceilM = mat(F.ceiling, { kind: 'plaster' });
  const slabFaces = [cutM, cutM, mat(F.floors.carpet ?? '#c9bca8', { kind: 'carpet' }), ceilM, cutM, cutM];
  for (let li = 1; li < def.levels.length; li++) {
    const lv = def.levels[li];
    const holes = def.holes.filter((h) => h.level === li).map((h) => h.rect);
    for (const [x0, z0, x1, z1] of subtractRects([fx, fz, fx + fw, fz + fd], holes)) {
      const m = boxAt(x0, lv.y - 0.25, z0, x1, lv.y - 0.005, z1, slabFaces);
      m.userData.ceiling = true;
      // Walkable too: it fills the gaps under doorways, so you can't drop through upstairs.
      m.userData.walkable = true;
      walkables.push(m);
      worldUV(m);
      addEdges(m);
      levels[li].add(m);
    }
  }

  // ---------- stairs (carpeted treads; solid where they face the hall) ----------
  const carpet = mat(F.floors.carpet ?? '#c9bca8', { kind: 'carpet' });
  const carpetDark = mat(new THREE.Color(F.floors.carpet ?? '#c9bca8').multiplyScalar(0.94).getStyle(), { kind: 'carpet' });
  for (const s of def.stairs) {
    const y0 = def.levels[s.fromLevel].y;
    const y1 = def.levels[s.fromLevel + 1].y;
    const rise = (y1 - y0) / (s.treads.length + 1);
    s.treads.forEach((poly, i) => {
      const top = y0 + (i + 1) * rise;
      const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const solid = s.solidBeforeZ !== undefined && cz < s.solidBeforeZ;
      // Over the under-stairs cupboard the stair is boxed in down to the cupboard ceiling.
      const bottom = solid ? y0 : Math.max(y0, Math.min(top - 0.22, y0 + 1.86));
      const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
      const m = shadowed(new THREE.Mesh(geo, i % 2 ? carpet : carpetDark));
      m.rotation.x = -Math.PI / 2;
      m.position.y = bottom;
      m.userData.walkable = true;
      m.userData.stairs = true;
      addEdges(m, EDGE, 30);
      levels[s.fromLevel].add(m);
      walkables.push(m);
    });
  }

  // ---------- bannisters ----------
  {
    const paint = mat('#f7f6f2', { kind: 'paint', rough: 0.35 });
    const railH = 0.9;
    for (const b of def.balustrades) {
      const base = def.levels[b.level].y;
      const [ax, az] = b.a, [bx, bz] = b.b;
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / 0.12));
      const rail = new THREE.Vector3(bx - ax, b.yb - b.ya, bz - az);
      // handrail
      const hr = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, rail.length()), paint));
      hr.position.set((ax + bx) / 2, base + (b.ya + b.yb) / 2 + railH, (az + bz) / 2);
      hr.lookAt(new THREE.Vector3(bx, base + b.yb + railH, bz));
      levels[b.level].add(hr);
      obstacles.push(hr);
      // base rail on flat landings
      if (b.ya === b.yb) {
        const br = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, len), paint));
        br.position.set((ax + bx) / 2, base + b.ya + 0.025, (az + bz) / 2);
        br.lookAt(new THREE.Vector3(bx, base + b.ya + 0.025, bz));
        levels[b.level].add(br);
      }
      // spindles
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const y0 = b.ya + (b.yb - b.ya) * t;
        const sp = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.032, railH - 0.03, 0.032), paint));
        sp.position.set(ax + (bx - ax) * t, base + y0 + (railH - 0.03) / 2, az + (bz - az) * t);
        levels[b.level].add(sp);
        obstacles.push(sp);
      }
      // newel posts with a cap
      for (const [use, x, z, y] of [[b.newelA, ax, az, b.ya], [b.newelB, bx, bz, b.yb]] as const) {
        if (!use) continue;
        const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.09, railH + 0.15, 0.09), paint));
        post.position.set(x, base + y + (railH + 0.15) / 2 - (b.level === 0 ? y : 0), z);
        if (b.level === 0) {
          post.scale.y = (railH + 0.15 + y) / (railH + 0.15);
          post.position.y = base + (railH + 0.15 + y) / 2;
        }
        levels[b.level].add(post);
        obstacles.push(post);
        const cap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), paint));
        cap.position.set(x, base + y + railH + 0.17, z);
        levels[b.level].add(cap);
      }
    }
  }

  // ---------- roof ----------
  addRoof(roof, def.roof.outer, def.roof.pitchDeg, def.roof.overhang, def.roof.plateY, mat(F.roof, { kind: 'roof' }), brickM);
  {
    const top = def.levels[def.levels.length - 1];
    const ceil = boxAt(fx, top.y + top.ceiling, fz, fx + fw, top.y + top.ceiling + 0.1, fz + fd, [cutM, cutM, mat('#d8d4cc'), ceilM, cutM, cutM]);
    worldUV(ceil);
    ceil.userData.ceiling = true;
    addEdges(ceil);
    roof.add(ceil);
  }

  // ---------- front canopy and downpipes ----------
  if (def.canopy) {
    const c = def.canopy;
    const zf = outer[1];
    const m = boxAt(c.x0, c.y, zf - c.depth, c.x1, c.y + 0.22, zf, mat('#33383c', { rough: 0.6 }));
    levels[0].add(m);
  }
  for (const x of [outer[0] + 0.05, outer[0] + outer[2] - 0.05]) {
    for (const z of [outer[1] - 0.06, outer[1] + outer[3] + 0.06]) {
      const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, def.roof.plateY, 8), mat('#151515')));
      p.position.set(x, def.roof.plateY / 2, z);
      roof.add(p); // shown with the roof, so they don't stick up out of a cut-away floor
    }
  }

  // ---------- fixtures and fittings ----------
  for (const f of def.fittings) {
    const g = buildItemGroup(f.type, f.w ?? 0, f.d ?? 0, f.h ?? 0, f.color ?? '', true);
    g.updateMatrixWorld(true);
    g.position.set(f.x, def.levels[f.level].y + (f.elev ?? g.userData.elev ?? 0), f.z);
    g.rotation.y = THREE.MathUtils.degToRad(-(f.rot ?? 0));
    addEdges(g, EDGE, 30);
    g.userData.fittingLevel = f.level;
    g.traverse((o) => {
      o.userData.fittingLevel = f.level;
      if ((o as THREE.Mesh).isMesh) obstacles.push(o);
    });
    fittings.add(g);
  }

  // ---------- next-door houses ----------
  for (const [x, z, w, d] of def.neighbours) {
    const n = boxAt(x, -0.02, z, x + w, def.roof.plateY, z + d, [brickM, brickM, cutM, brickM, brickM, brickM]);
    worldUV(n);
    neighbours.add(n);
    obstacles.push(n);
    addRoof(neighbours, [x, z, w, d], def.roof.pitchDeg, def.roof.overhang, def.roof.plateY, mat(F.roof, { kind: 'roof' }), brickM, false);
    // Hint of their front and back windows
    for (const zz of [z - 0.01, z + d + 0.01]) {
      for (const [y0, y1] of [[1.0, 2.1], [3.55, 4.75]]) {
        const win = boxAt(x + w * 0.25, y0, zz - 0.012, x + w * 0.55, y1, zz + 0.012, mat(F.windowOut, { kind: 'plastic' }));
        neighbours.add(boxAt(x + w * 0.25 + 0.06, y0 + 0.06, zz - 0.02, x + w * 0.55 - 0.06, y1 - 0.06, zz + 0.02, mat('#3d4954', { rough: 0.05, metal: 0.4 })));
        neighbours.add(win);
      }
    }
  }

  // ---------- garden ----------
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mat('#7d9468', { kind: 'grass' }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.26;
  worldUV(grass);
  grass.receiveShadow = true;
  grass.userData.walkable = true;
  root.add(grass);
  walkables.push(grass);

  for (const a of def.ground) {
    const [x, z, w, d] = a.rect;
    const k = GROUND[a.kind];
    const m = boxAt(x, k.top - 0.06, z, x + w, k.top, z + d, mat(k.color, { kind: GROUND_SURFACE[a.kind] }));
    m.castShadow = false;
    worldUV(m);
    m.userData.walkable = true;
    m.userData.area = a.name;
    (a.name.startsWith('Next door') || a.kind === 'road' || a.kind === 'pavement' || a.kind === 'kerb' ? root : garden).add(m);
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
    if (a.kind === 'road' || a.kind === 'pavement' || a.kind === 'kerb' || a.name.startsWith('Next door')) continue;
    bounds.expandByPoint(new THREE.Vector3(a.rect[0], 0, a.rect[1]));
    bounds.expandByPoint(new THREE.Vector3(a.rect[0] + a.rect[2], 0, a.rect[1] + a.rect[3]));
  }
  const houseBounds = new THREE.Box3(new THREE.Vector3(outer[0], 0, outer[1]), new THREE.Vector3(outer[0] + outer[2], def.roof.plateY, outer[1] + outer[3]));
  bounds.union(houseBounds);

  return { root, levels, roof, garden, fittings, neighbours, labels, walkables, obstacles, groundY, bounds, houseBounds, doors: DOORS };
}

/** A pitched roof with its ridge along x, gable ends filled with brick. */
function addRoof(group: THREE.Group, outerRect: Rect, pitchDeg: number, ov: number, plate: number, roofM: THREE.Material, brickM: THREE.Material, gableOverhang = true) {
  const [ox, oz, ow, od] = outerRect;
  const pitch = THREE.MathUtils.degToRad(pitchDeg);
  const half = od / 2 + ov;
  const rise = (od / 2) * Math.tan(pitch);
  const slope = half / Math.cos(pitch);
  const width = ow + (gableOverhang ? 2 * ov * 0.7 : 0);
  for (const side of [-1, 1]) {
    const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, slope), roofM));
    m.rotation.x = side * pitch;
    m.position.set(ox + ow / 2, plate + rise - (half * Math.tan(pitch)) / 2 + 0.1, oz + od / 2 + (side * half) / 2);
    group.add(m);
    worldUV(m);
  }
  const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(od, 0), new THREE.Vector2(od / 2, rise)]);
  const tGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false });
  for (const x of [ox + 0.3, ox + ow]) {
    const m = shadowed(new THREE.Mesh(tGeo, [brickM, brickM]));
    m.rotation.y = -Math.PI / 2;
    m.position.set(x, plate, oz);
    group.add(m);
  }
}

function addOpening(
  g: THREE.Group, o: Opening, s0: number, s1: number, sill: number, head: number, w: Wall,
  y: number, ax: number, az: number, dx: number, dz: number, ang: number, plusOut: boolean, obstacles: THREE.Object3D[], F: Finishes,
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
  const out = plusOut ? 1 : -1;
  const glassM = mat('#d6e8ef', { opacity: 0.16, rough: 0.03 });
  const ft = 0.06;
  // External frames are anthracite outside and white inside; internal ones are white.
  const frames: [THREE.Material, number][] = w.external
    ? [[mat(F.windowOut, { kind: 'plastic' }), out * 0.025], [mat(F.windowIn, { kind: 'plastic' }), -out * 0.025]]
    : [[mat(F.windowIn, { kind: 'paint', rough: 0.4 }), 0]];
  const fd = w.external ? 0.05 : 0.08;

  if (o.kind === 'window') {
    const hgt = head - sill;
    add(new THREE.Mesh(new THREE.BoxGeometry(width, hgt, 0.02), glassM), (s0 + s1) / 2, sill + hgt / 2).castShadow = false;
    for (const [fm, off] of frames) {
      add(new THREE.Mesh(new THREE.BoxGeometry(width, ft, fd), fm), (s0 + s1) / 2, sill + ft / 2, off);
      add(new THREE.Mesh(new THREE.BoxGeometry(width, ft, fd), fm), (s0 + s1) / 2, head - ft / 2, off);
      add(new THREE.Mesh(new THREE.BoxGeometry(ft, hgt, fd), fm), s0 + ft / 2, sill + hgt / 2, off);
      add(new THREE.Mesh(new THREE.BoxGeometry(ft, hgt, fd), fm), s1 - ft / 2, sill + hgt / 2, off);
      if (width > 0.9) add(new THREE.Mesh(new THREE.BoxGeometry(ft * 0.8, hgt, fd), fm), (s0 + s1) / 2, sill + hgt / 2, off);
    }
    if (sill > 0.3) add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.03, w.t * 0.6), mat('#ffffff')), (s0 + s1) / 2, sill - 0.015, -out * w.t * 0.25);
    return;
  }
  if (o.kind === 'opening') return;

  // Doors are drawn open, swung 90° against the wall, so you can walk through.
  const leaves = o.kind === 'french' ? 2 : 1;
  const lw = width / leaves;
  for (let i = 0; i < leaves; i++) {
    const flipHinge = leaves === 1 && o.hinge === 'to';
    const hinge = (i === 0) !== flipHinge ? s0 : s1;
    const sign = (i === 0) !== flipHinge ? 1 : -1;
    let side = o.kind === 'french' ? out : -out;
    if (o.into) {
      const mid = at((s0 + s1) / 2, 0, 0);
      side = -Math.sin(ang) * (o.into[0] - mid.x) + Math.cos(ang) * (o.into[1] - mid.z) > 0 ? 1 : -1;
    }
    const colour = o.kind === 'frontdoor' ? F.frontDoor : o.kind === 'french' ? F.windowIn : F.internalDoor;
    const leaf = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.045, head - 0.01, lw - 0.02), mat(colour, { kind: o.kind === 'frontdoor' ? 'gloss' : 'paint', rough: 0.4 }));
    panel.position.set(0, (head - 0.01) / 2, (sign * (lw - 0.02)) / 2);
    shadowed(panel);
    if (o.kind !== 'french') {
      for (const side of [-1, 1]) {
        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.018), mat('#c9ccce', { kind: 'metal', rough: 0.25 }));
        lever.position.set(side * 0.045, 1.02, sign * (lw - 0.09));
        leaf.add(lever);
        const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 16), mat('#c9ccce', { kind: 'metal', rough: 0.25 }));
        rose.rotation.z = Math.PI / 2;
        rose.position.set(side * 0.027, 1.02, sign * (lw - 0.06));
        leaf.add(rose);
      }
    }
    addEdges(panel);
    leaf.add(panel);
    if (o.kind === 'french') {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.05, head - 0.25, lw - 0.16), glassM);
      gl.position.set(0, head / 2, (sign * (lw - 0.02)) / 2);
      leaf.add(gl);
      panel.scale.set(0.6, 1, 1);
    } else if (o.kind === 'frontdoor') {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.05, head * 0.62, 0.11), mat('#e9d9b8', { opacity: 0.85, rough: 0.2 }));
      gl.position.set(0, head * 0.5, sign * (lw - 0.02) * 0.25);
      leaf.add(gl);
    } else {
      // Cottage-style doors: vertical grooves
      for (let k = 1; k < 5; k++) {
        const groove = new THREE.Mesh(new THREE.BoxGeometry(0.05, head - 0.2, 0.006), mat('#e3e3df'));
        groove.position.set(0, head / 2, sign * (lw - 0.02) * (k / 5));
        leaf.add(groove);
      }
    }
    const openPos = at(hinge + sign * 0.03, 0, side * (w.t / 2));
    const openRot = sign * side > 0 ? -ang : Math.PI - ang;
    const closedRot = Math.atan2(dx, dz);
    const closedPos = at(hinge + sign * 0.03, 0, 0);
    // Things hung on the room side of the door (shoe rack, coat pegs)
    if (o.decor) {
      const n = new THREE.Vector2(-Math.sin(ang) * side, Math.cos(ang) * side);
      const sx = Math.cos(closedRot) * n.x - Math.sin(closedRot) * n.y > 0 ? 1 : -1;
      const zc = (sign * (lw - 0.02)) / 2;
      if (o.decor === 'shoes') {
        const wire = mat('#f2f2f2', { kind: 'metal', rough: 0.3 });
        const shoeCols = ['#2b2b2b', '#e8e2d8', '#3a3f46', '#b9a58a', '#1d1d1d', '#d9d4cc'];
        for (let r = 0; r < 6; r++) {
          const yy = 0.35 + r * 0.25;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, lw - 0.16), wire);
          bar.position.set(sx * 0.09, yy, zc);
          leaf.add(bar);
          for (let k = 0; k < 3; k++) {
            const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.09), mat(shoeCols[(r * 3 + k) % shoeCols.length], { kind: 'fabric' }));
            shoe.position.set(sx * 0.1, yy + 0.08, zc + (k - 1) * (lw - 0.25) / 3);
            shoe.rotation.x = 0.25;
            leaf.add(shoe);
          }
        }
      } else {
        const peg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), mat('#c9ccce', { kind: 'metal' }));
        peg.position.set(sx * 0.04, 1.75, zc);
        leaf.add(peg);
        const coatCols = ['#2f3a4a', '#9fb6cf', '#6b5a48'];
        for (let k = 0; k < 3; k++) {
          const len = 0.95 - k * 0.12;
          const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, len, 18, 1), mat(coatCols[k], { kind: 'fabric' }));
          coat.scale.set(0.45, 1, 1.25);
          coat.position.set(sx * (0.07 + k * 0.035), 1.72 - len / 2, zc + (k - 1) * 0.11);
          coat.rotation.z = sx * 0.04;
          shadowed(coat);
          leaf.add(coat);
          const hood = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), mat(coatCols[k], { kind: 'fabric' }));
          hood.scale.set(0.6, 0.7, 1.1);
          hood.position.set(sx * (0.07 + k * 0.035), 1.74, zc + (k - 1) * 0.11);
          leaf.add(hood);
        }
      }
    }
    // A door with coats or shoes hung on it can't swing flat to the wall.
    let swungRot = openRot;
    if (o.decor) {
      let diff = openRot - closedRot;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      swungRot = closedRot + diff * (o.decor === 'coats' ? 0.72 : 0.8);
    }
    leaf.position.copy(openPos);
    leaf.rotation.y = swungRot;
    g.add(leaf);
    DOORS.push({ leaf, closedRot, openRot: swungRot, closedPos, openPos, centre: at((s0 + s1) / 2, 0, 0), t: 1 });
  }
  for (const [fm, off] of frames) add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.05, w.external ? fd : w.t + 0.02), fm), (s0 + s1) / 2, head + 0.025, off);
  // Architraves: moulded trim round internal door openings, on both faces of the wall.
  if (!w.external) {
    const trimM = mat('#f7f6f2', { kind: 'paint', rough: 0.4 });
    for (const side of [-1, 1]) {
      const off = side * (w.t / 2 + 0.008);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.07, head + 0.07, 0.016), trimM), s0 - 0.035, (head + 0.07) / 2, off);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.07, head + 0.07, 0.016), trimM), s1 + 0.035, (head + 0.07) / 2, off);
      add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.07, 0.016), trimM), (s0 + s1) / 2, head + 0.035, off);
    }
  }

}

function buildFence(f: Fence, obstacles: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
  const ang = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]);
  g.position.set(f.a[0], -0.1, f.a[1]);
  g.rotation.y = -ang;
  const colour = f.kind === 'gate' ? '#9c7247' : f.kind === 'hedge' ? '#3f6f31' : '#b88a5a';
  const thick = f.kind === 'hedge' ? 0.6 : 0.04;
  const panel = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len, f.h - 0.15, thick), mat(colour, { kind: f.kind === 'hedge' ? 'plain' : 'fence' })));
  panel.position.set(len / 2, 0.15 + (f.h - 0.15) / 2, 0);
  g.add(panel);
  worldUV(panel);
  obstacles.push(panel);
  if (f.kind === 'closeboard' || f.kind === 'gate') {
    // concrete gravel boards and posts, like ours
    const board = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len, 0.15, 0.05), mat('#a7a39b', { kind: 'paving' })));
    board.position.set(len / 2, 0.075, 0);
    g.add(board);
    const n = Math.max(1, Math.round(len / 1.83));
    for (let i = 0; i <= n; i++) {
      const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.1, f.h + 0.05, 0.1), mat('#a7a39b')));
      post.position.set((len / n) * i, (f.h + 0.05) / 2, 0);
      g.add(post);
    }
    for (const yy of [0.35, f.h - 0.15]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.03), mat('#a77b4d', { kind: 'wood' }));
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
