import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from '../scene/textures';

// Simple, recognisable furniture built from boxes and cylinders, so every
// piece can be resized to the exact measurements of what you own or want.

export type Category = 'Living' | 'Dining' | 'Bedroom' | 'Kitchen' | 'Bathroom' | 'Office' | 'Garden' | 'Other';

/** What a surface is made of; decides texture, sheen and shininess. */
export type Surface =
  | 'plain' | 'wood' | 'velvet' | 'fabric' | 'paint' | 'gloss' | 'metal' | 'plastic' | 'ceramic' | 'leather'
  | 'lvt' | 'carpet' | 'brick' | 'roof' | 'plaster' | 'tiles' | 'quartz' | 'grass' | 'gravel' | 'paving' | 'bark' | 'tarmac' | 'fence' | 'stripes';

export const SURFACE_LABELS: [Surface, string][] = [
  ['wood', 'Wood'], ['velvet', 'Velvet'], ['fabric', 'Fabric'], ['stripes', 'Striped fabric'], ['leather', 'Leather'], ['paint', 'Painted'],
  ['gloss', 'Gloss'], ['metal', 'Metal'], ['plastic', 'Plastic'], ['ceramic', 'Ceramic'], ['plain', 'Matt'],
];

export interface CatalogueEntry {
  key: string;
  label: string;
  cat: Category;
  w: number;
  d: number;
  h: number;
  elev?: number;
  color: string;
  surface?: Surface;
  build: (g: Builder, w: number, d: number, h: number, c: string) => void;
}

const TEXTURED: Partial<Record<Surface, () => T.SurfaceTex>> = {
  wood: T.woodGrain, velvet: T.weave, fabric: T.weave, lvt: T.lvt, carpet: T.carpet, brick: T.brick, roof: T.roofTiles,
  tiles: T.ceramicTiles, quartz: T.quartz, grass: T.grass, gravel: T.gravel, paving: T.paving,
  bark: T.bark, tarmac: T.tarmac, fence: T.fenceBoards, stripes: T.stripes,
};
// Textures that carry their own colour (the material colour only tints them slightly).
const SELF_COLOURED = new Set<Surface>(['lvt', 'carpet', 'brick', 'roof', 'grass', 'gravel', 'paving', 'bark', 'tarmac', 'fence']);

const mats = new Map<string, THREE.Material>();
export function mat(color: string, opts: { opacity?: number; rough?: number; metal?: number; kind?: Surface } = {}): THREE.Material {
  const kind = opts.kind ?? 'plain';
  const key = `${color}|${opts.opacity ?? 1}|${opts.rough ?? ''}|${opts.metal ?? ''}|${kind}`;
  let m = mats.get(key);
  if (m) return m;
  const opacity = opts.opacity ?? 1;
  const base: THREE.MeshStandardMaterialParameters = {
    color,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  };
  const rough: Partial<Record<Surface, number>> = {
    wood: 0.62, velvet: 0.92, fabric: 0.95, stripes: 0.95, paint: 0.6, gloss: 0.22, metal: 0.35, plastic: 0.38, ceramic: 0.1, leather: 0.48,
    lvt: 0.5, carpet: 1, brick: 0.92, roof: 0.75, plaster: 0.92, tiles: 0.18, quartz: 0.3, grass: 1, gravel: 0.95, paving: 0.9, bark: 1, tarmac: 0.95, fence: 0.9,
  };
  base.roughness = opts.rough ?? rough[kind] ?? 0.85;
  base.metalness = opts.metal ?? (kind === 'metal' ? 0.75 : 0);
  const tex = TEXTURED[kind]?.();
  if (tex) {
    base.map = tex.map;
    if (tex.bump) {
      base.bumpMap = tex.bump;
      base.bumpScale = tex.bumpScale ?? 1;
    }
    if (SELF_COLOURED.has(kind)) base.color = new THREE.Color('#ffffff').lerp(new THREE.Color(color), 0.12);
  }
  if (kind === 'velvet') {
    m = new THREE.MeshPhysicalMaterial({
      ...base,
      sheen: 1,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.22),
    });
  } else {
    m = new THREE.MeshStandardMaterial(base);
  }
  mats.set(key, m);
  return m;
}

export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  if (f < 0) c.multiplyScalar(1 + f);
  else c.lerp(new THREE.Color('#ffffff'), f);
  return '#' + c.getHexString();
}

/** Helper that adds primitives to a group. Positions are the centre of the shape; y is the bottom.
 *  Colours given as strings use the builder's surface (wood, velvet...). */
export class Builder {
  constructor(public g: THREE.Group, public surface: Surface = 'plain') {}
  m(color: string | THREE.Material) {
    return typeof color === 'string' ? mat(color, { kind: this.surface }) : color;
  }
  private add<T extends THREE.Mesh>(m: T) {
    m.castShadow = true;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string | THREE.Material) {
    w = Math.max(w, 0.005); h = Math.max(h, 0.005); d = Math.max(d, 0.005);
    // Nothing real has razor edges: anything bigger than a slat gets a small eased edge,
    // which catches the light the way a real cabinet, worktop or frame does.
    const small = Math.min(w, h, d);
    const r = Math.min(0.008, small * 0.22);
    const geo = small > 0.014 && Math.max(w, h, d) < 6 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    T.scaleBoxUV(geo, w, h, d);
    const m = new THREE.Mesh(geo, this.m(color));
    m.position.set(x, y + h / 2, z);
    return this.add(m);
  }
  /** A box with softly rounded edges, for cushions, mattresses and upholstery. */
  soft(x: number, y: number, z: number, w: number, h: number, d: number, color: string | THREE.Material, r = 0.05) {
    w = Math.max(w, 0.01); h = Math.max(h, 0.01); d = Math.max(d, 0.01);
    const rad = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(0.001, rad)), this.m(color));
    m.position.set(x, y + h / 2, z);
    return this.add(m);
  }
  cyl(x: number, y: number, z: number, rTop: number, rBot: number, h: number, color: string | THREE.Material, seg = 24) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), this.m(color));
    m.position.set(x, y + h / 2, z);
    return this.add(m);
  }
  sphere(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string | THREE.Material) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.m(color));
    m.scale.set(rx, ry, rz);
    m.position.set(x, y + ry, z);
    return this.add(m);
  }
  legs(w: number, d: number, h: number, t: number, color: string | THREE.Material, inset = 0.03) {
    const x = w / 2 - t / 2 - inset;
    const z = d / 2 - t / 2 - inset;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(sx * x, 0, sz * z, t, h, t, color);
  }
}

/** A picture frame with a mount and printed artwork. */
function framed(g: Builder, x: number, y: number, w: number, h: number, d: number, c: string, artKind: string, frameKind: Surface = 'paint', mount = 0.05) {
  g.box(x, y, 0, w, h, d, mat(c, { kind: frameKind, rough: 0.4 }));
  g.box(x, y + 0.025, d / 2, w - 0.05, h - 0.05, 0.004, '#f5f4f0');
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.02, w - 0.05 - mount * 2), Math.max(0.02, h - 0.05 - mount * 2)), new THREE.MeshStandardMaterial({ map: T.art(artKind), roughness: 0.6 }));
  pic.position.set(x, y + h / 2, d / 2 + 0.004);
  g.g.add(pic);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), mat('#ffffff', { opacity: 0.08, rough: 0.02 }));
  glass.position.set(x, y + h / 2, d / 2 + 0.006);
  g.g.add(glass);
}

const GLASS = () => mat('#cfe6ee', { opacity: 0.22, rough: 0.04 });
const DARK = '#2b2b2b';
const WHITE = '#f4f4f2';
const STEEL = '#b9bec3';
const WOOD = '#9a7350';
const LEAF = '#4f8a3c';

function sofa(g: Builder, w: number, d: number, h: number, c: string) {
  // A deep lounge sofa: low turned legs, rolled arms, plump loose cushions.
  const arm = Math.min(0.22, w * 0.12);
  const seatH = Math.min(0.46, h * 0.55);
  const base = 0.09;
  const dark = shade(c, -0.1);
  const legM = mat('#2a2018', { kind: 'wood' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.09), 0, sz * (d / 2 - 0.09), 0.024, 0.016, base + 0.01, legM, 12);
  g.soft(0, base, 0.01, w - 0.02, seatH - base - 0.15, d - 0.02, dark, 0.06); // base
  g.soft(0, base, -d / 2 + 0.12, w - 0.04, h - base - 0.06, 0.24, dark, 0.1); // inner back
  for (const sx of [-1, 1]) {
    const ax = sx * (w / 2 - arm / 2);
    const armTop = seatH + 0.1;
    g.soft(ax, base, 0.01, arm, armTop - base - arm * 0.35, d - 0.02, dark, 0.07);
    // the roll along the top of the arm, flaring slightly outwards
    const roll = g.cyl(ax + sx * 0.012, 0, 0.01, arm * 0.56, arm * 0.56, d - 0.04, dark, 24);
    roll.rotation.x = Math.PI / 2;
    roll.position.set(ax + sx * 0.012, armTop - arm * 0.3, 0.02);
    for (const sz of [-1, 1]) {
      const cap = g.sphere(ax + sx * 0.012, armTop - arm * 0.3 - arm * 0.56, sz * ((d - 0.04) / 2) + 0.02, arm * 0.56, arm * 0.56, 0.05, dark);
      cap.position.y = armTop - arm * 0.3;
    }
  }
  const n = w > 1.7 ? 3 : w > 1.1 ? 2 : 1;
  const cw = (w - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + arm + cw * (i + 0.5);
    g.soft(x, seatH - 0.16, 0.05, cw - 0.01, 0.2, d - 0.27, c, 0.09); // plump seat cushion
    const back = g.soft(x, seatH - 0.04, -d / 2 + 0.25, cw - 0.015, Math.max(0.25, h - seatH + 0.12), 0.24, c, 0.11);
    back.rotation.x = -0.2;
  }
  // scatter cushions in cream, oatmeal and a pattern
  if (w > 1.4) {
    const cols = ['#e9e2d3', '#d8cdb8', '#f1ede4'];
    const spots = [-w / 2 + arm + 0.2, 0.05, w / 2 - arm - 0.25];
    for (let i = 0; i < 3; i++) {
      const cu = g.soft(spots[i], seatH + 0.03, -d / 2 + 0.36, 0.42, 0.42, 0.13, mat(cols[i], { kind: 'fabric' }), 0.06);
      cu.rotation.set(-0.35, (i - 1) * 0.25, (i - 1) * 0.12);
    }
  }
}

function table(g: Builder, w: number, d: number, h: number, c: string) {
  g.box(0, h - 0.035, 0, w, 0.035, d, c);
  g.legs(w, d, h - 0.035, 0.05, shade(c, -0.25));
}

function chair(g: Builder, w: number, d: number, h: number, c: string) {
  const seat = Math.min(0.46, h * 0.5);
  g.box(0, seat - 0.04, 0, w, 0.04, d, c);
  g.legs(w, d, seat - 0.04, 0.035, shade(c, -0.3), 0.01);
  g.box(0, seat, -d / 2 + 0.02, w, h - seat, 0.04, shade(c, -0.1));
}

function bed(g: Builder, w: number, d: number, h: number, c: string) {
  const frameH = 0.32;
  const linen = mat('#f7f2e9', { kind: 'fabric' });
  g.soft(0, 0.04, 0.02, w, frameH - 0.04, d - 0.04, c, 0.03); // upholstered base
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.08), 0.05, 0.04, 0.05, '#2a2a2a');
  g.soft(0, frameH, 0.04, w - 0.05, 0.22, d - 0.1, linen, 0.06); // mattress
  g.soft(0, 0, -d / 2 + 0.05, w + 0.04, Math.max(h, frameH + 0.45), 0.1, shade(c, -0.05), 0.05); // headboard
  const pillows = w > 1.2 ? 2 : 1;
  const pw = (w - 0.2) / pillows - 0.05;
  for (let i = 0; i < pillows; i++) {
    const x = -w / 2 + 0.1 + pw / 2 + i * (pw + 0.05) + 0.025;
    const p = g.soft(x, frameH + 0.21, -d / 2 + 0.32, pw, 0.14, 0.42, linen, 0.06);
    p.rotation.x = -0.25;
  }
  g.soft(0, frameH + 0.2, 0.22, w + 0.02, 0.07, d * 0.62, linen, 0.03); // duvet
}

function cabinet(g: Builder, w: number, d: number, h: number, c: string, doors = 2, handle = STEEL) {
  g.box(0, 0, 0, w, h, d, c);
  for (let i = 1; i < doors; i++) g.box(-w / 2 + (w / doors) * i, 0.05, d / 2, 0.008, h - 0.1, 0.006, shade(c, -0.35));
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + (w / doors) * (i + 0.5) + (i % 2 ? -1 : 1) * (w / doors) * 0.35;
    g.box(x, h * 0.5, d / 2 + 0.01, 0.015, Math.min(0.25, h * 0.3), 0.02, handle);
  }
}

function drawers(g: Builder, w: number, d: number, h: number, c: string) {
  const plinth = Math.min(0.06, h * 0.08);
  g.box(0, plinth, -0.01, w, h - plinth, d - 0.02, c); // carcass
  g.box(0, 0, -0.02, w - 0.06, plinth, d - 0.08, shade(c, -0.35));
  g.box(0, h - 0.025, 0.005, w + 0.02, 0.025, d + 0.01, shade(c, 0.05)); // top
  const n = Math.max(2, Math.round((h - plinth) / 0.22));
  const fh = (h - plinth - 0.03) / n;
  for (let i = 0; i < n; i++) {
    const y = plinth + 0.005 + i * fh;
    g.box(0, y, d / 2 - 0.005, w - 0.03, fh - 0.012, 0.02, shade(c, i % 2 ? -0.04 : 0.02));
    g.box(0, y + fh - 0.05, d / 2 + 0.006, Math.min(0.16, w * 0.3), 0.022, 0.004, '#1b1612'); // finger-pull slot
  }
}

/** Rustic bedside: a drawer under the top and an open shelf below. */
function bedsideTable(g: Builder, w: number, d: number, h: number, c: string) {
  const leg = 0.04;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - leg / 2), 0, sz * (d / 2 - leg / 2), leg, h - 0.03, leg, shade(c, -0.08));
  g.box(0, h - 0.03, 0, w + 0.02, 0.03, d + 0.02, c); // top
  g.box(0, h - 0.19, 0, w - 0.02, 0.16, d - 0.02, shade(c, -0.05)); // drawer box
  g.box(0, h - 0.18, d / 2 - 0.004, w - 0.06, 0.14, 0.012, shade(c, 0.06)); // drawer front
  g.sphere(0, h - 0.12, d / 2 + 0.012, 0.014, 0.014, 0.012, '#2a2a2a');
  g.box(0, 0.08, 0, w - 0.02, 0.025, d - 0.02, c); // lower shelf
}

function shelves(g: Builder, w: number, d: number, h: number, c: string) {
  const t = 0.025;
  g.box(-w / 2 + t / 2, 0, 0, t, h, d, c);
  g.box(w / 2 - t / 2, 0, 0, t, h, d, c);
  g.box(0, 0, -d / 2 + 0.005, w, h, 0.01, shade(c, -0.15));
  const n = Math.max(2, Math.round(h / 0.38));
  for (let i = 0; i <= n; i++) g.box(0, Math.min(h - t, (h / n) * i), 0, w - 2 * t, t, d, c);
  const books = ['#7a3b3b', '#2f4f6f', '#c9a227', '#3f6b4f', '#6d4c7d'];
  for (let i = 0; i < n; i++) {
    let x = -w / 2 + t + 0.02;
    let k = i;
    while (x < w / 2 - t - 0.12) {
      const bw = 0.03 + ((k * 7) % 4) * 0.01;
      g.box(x + bw / 2, (h / n) * i + t, 0.02, bw, (h / n) * 0.7, d * 0.75, books[k % books.length]);
      x += bw + 0.004;
      k++;
    }
  }
}

function kitchenBase(g: Builder, w: number, d: number, h: number, c: string) {
  g.box(0, 0, 0, w - 0.02, 0.1, d - 0.08, DARK); // plinth
  cabinet(new Builder(subGroup(g, 0, 0.1, -0.02), g.surface), w - 0.01, d - 0.05, h - 0.14, c, Math.max(1, Math.round(w / 0.5)), '#1f1f1f');
  g.box(0, h - 0.04, 0, w, 0.04, d, mat('#e4e2dd', { kind: 'quartz' })); // worktop
}

function subGroup(g: Builder, x: number, y: number, z: number) {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  g.g.add(s);
  return s;
}

function tree(g: Builder, w: number, d: number, h: number, c: string) {
  const trunkH = h * 0.4;
  g.cyl(0, 0, 0, Math.max(0.05, w * 0.05), Math.max(0.07, w * 0.07), trunkH + h * 0.1, '#6b4a2f', 10);
  g.sphere(0, trunkH, 0, w / 2, (h - trunkH) / 2, d / 2, c);
  g.sphere(w * 0.15, trunkH + (h - trunkH) * 0.35, -d * 0.1, w * 0.32, (h - trunkH) * 0.3, d * 0.32, shade(c, 0.12));
}

export const catalogue: CatalogueEntry[] = [
  // ---------- Living ----------
  { key: 'sofa3', label: '3-seat sofa', cat: 'Living', w: 2.1, d: 0.92, h: 0.85, color: '#6c7a89', surface: 'velvet', build: sofa },
  { key: 'sofa2', label: '2-seat sofa', cat: 'Living', w: 1.6, d: 0.9, h: 0.85, color: '#6c7a89', surface: 'velvet', build: sofa },
  { key: 'corner', label: 'Corner sofa', cat: 'Living', w: 2.5, d: 1.7, h: 0.85, color: '#8a8f94', surface: 'velvet', build: (g, w, d, h, c) => {
      sofa(new Builder(subGroup(g, 0, 0, -d / 2 + 0.46), g.surface), w, 0.92, h, c);
      const s = subGroup(g, w / 2 - 0.46, 0, 0.46);
      s.rotation.y = Math.PI / 2;
      sofa(new Builder(s, g.surface), d - 0.92, 0.92, h, c);
    } },
  { key: 'armchair', label: 'Armchair', cat: 'Living', w: 0.85, d: 0.85, h: 0.9, color: '#a0785a', surface: 'velvet', build: sofa },
  { key: 'footstool', label: 'Footstool', cat: 'Living', w: 0.7, d: 0.5, h: 0.42, color: '#a0785a', surface: 'velvet', build: (g, w, d, h, c) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07), 0.02, 0.016, 0.08, mat('#2a2018', { kind: 'wood' }), 10);
      g.soft(0, 0.08, 0, w, h - 0.12, d, shade(c, -0.08), 0.06);
      g.soft(0, h - 0.17, 0, w - 0.01, 0.17, d - 0.01, c, 0.09);
    } },
  { key: 'coffee', label: 'Coffee table', cat: 'Living', w: 1.1, d: 0.6, h: 0.42, color: '#8b6a4b', surface: 'wood', build: table },
  { key: 'side', label: 'Side table', cat: 'Living', w: 0.45, d: 0.45, h: 0.55, color: '#8b6a4b', surface: 'wood', build: table },
  { key: 'tvunit', label: 'TV unit', cat: 'Living', w: 1.6, d: 0.42, h: 0.5, color: '#3d3d3d', surface: 'wood', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, 3) },
  { key: 'tv', label: 'TV (55")', cat: 'Living', w: 1.23, d: 0.25, h: 0.78, elev: 0.5, color: '#151515', surface: 'plastic', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w * 0.35, 0.02, d, c);
      g.box(0, 0.02, 0, 0.05, 0.06, 0.04, c);
      g.box(0, 0.06, 0, w, h - 0.06, 0.04, c);
      g.box(0, 0.08, 0.021, w - 0.03, h - 0.1, 0.002, '#22303a');
    } },
  { key: 'rug', label: 'Rug', cat: 'Living', w: 2.0, d: 1.4, h: 0.015, color: '#b9a48a', surface: 'fabric', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
      g.box(0, 0.001, 0, w - 0.16, h, d - 0.16, shade(c, -0.12)).castShadow = false;
    } },
  { key: 'floorlamp', label: 'Floor lamp', cat: 'Living', w: 0.4, d: 0.4, h: 1.6, color: '#efe6d2', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.4, w * 0.45, 0.03, DARK);
      g.cyl(0, 0.03, 0, 0.012, 0.012, h - 0.3, DARK, 8);
      g.cyl(0, h - 0.3, 0, w * 0.35, w / 2, 0.3, mat(c, { opacity: 0.9 }));
    } },
  { key: 'bookcase', label: 'Bookcase', cat: 'Living', w: 0.8, d: 0.3, h: 1.8, color: '#c8b08e', surface: 'wood', build: shelves },
  { key: 'sideboard', label: 'Sideboard', cat: 'Living', w: 1.5, d: 0.45, h: 0.8, color: '#8b6a4b', surface: 'wood', build: (g, w, d, h, c) => {
      g.legs(w, d, 0.12, 0.04, shade(c, -0.3));
      cabinet(new Builder(subGroup(g, 0, 0.12, 0), g.surface), w, d, h - 0.12, c, 3);
    } },
  { key: 'plant', label: 'House plant', cat: 'Living', w: 0.45, d: 0.45, h: 1.1, color: LEAF, build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.32, w * 0.25, h * 0.28, '#d9d2c5');
      g.sphere(0, h * 0.25, 0, w / 2, (h * 0.75) / 2, d / 2, c);
    } },
  { key: 'gallery', label: 'Picture frames (set of 6)', cat: 'Living', w: 1.05, d: 0.03, h: 0.8, elev: 1.25, color: '#1c1c1c', build: (g, w, d, h, c) => {
      const cols = 3, rows = 2, gap = 0.06;
      const fw = (w - gap * (cols - 1)) / cols, fh = (h - gap) / rows;
      const arts = ['bwcity', 'bwsea', 'bwbridge', 'bwland', 'bwportrait', 'bwcity2'];
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const x = -w / 2 + fw / 2 + k * (fw + gap);
        const hh = fh * (k === 1 ? 1 : 0.86);
        const y = r * (fh + gap) + (fh - hh) / 2;
        framed(g, x, y, fw, hh, d, c, arts[(r * cols + k) % arts.length]);
      }
    } },
  { key: 'picture', label: 'Framed picture', cat: 'Living', w: 0.6, d: 0.03, h: 0.8, elev: 1.3, color: '#151515', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'bwland') },
  { key: 'print_sea', label: 'Print: black and white sea', cat: 'Living', w: 0.45, d: 0.03, h: 0.55, elev: 1.4, color: '#151515', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'bwsea') },
  { key: 'print_people', label: 'Print: figures', cat: 'Living', w: 0.3, d: 0.025, h: 0.38, elev: 1.2, color: '#151515', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'bwpeople') },
  { key: 'print_disco', label: 'Print: Kitchen Disco', cat: 'Kitchen', w: 0.42, d: 0.025, h: 0.55, elev: 1.15, color: '#c9a961', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'disco', 'metal') },
  { key: 'print_redhair', label: 'Print: red-haired woman', cat: 'Bedroom', w: 0.5, d: 0.025, h: 0.7, elev: 0.55, color: '#a8d8c4', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'redhair') },
  { key: 'print_shirt', label: 'Framed signed shirt', cat: 'Living', w: 0.65, d: 0.05, h: 0.85, elev: 1.3, color: '#121212', build: (g, w, d, h, c) => framed(g, 0, 0, w, h, d, c, 'shirt', 'paint', 0.02) },
  { key: 'tablelamp', label: 'Table lamp', cat: 'Living', w: 0.28, d: 0.28, h: 0.45, elev: 0.55, color: '#efe6d2', build: (g, w, d, h, c) => {
      g.sphere(0, 0, 0, w * 0.32, h * 0.25, d * 0.32, mat('#d8d4cc', { kind: 'ceramic' }));
      g.cyl(0, h * 0.45, 0, 0.008, 0.008, h * 0.15, '#999999', 8);
      const shadeM = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, emissive: new THREE.Color('#ffe2b0'), emissiveIntensity: 0.35, side: THREE.DoubleSide });
      g.cyl(0, h * 0.58, 0, w * 0.38, w / 2, h * 0.42, shadeM, 24);
    } },
  { key: 'tripodlamp', label: 'Tripod floor lamp', cat: 'Living', w: 0.5, d: 0.5, h: 1.55, color: '#efe6d2', build: (g, w, d, h, c) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = g.box(Math.cos(a) * w * 0.22, 0, Math.sin(a) * d * 0.22, 0.022, h * 0.82, 0.022, mat('#1a1a1a', { kind: 'metal' }));
        leg.rotation.z = Math.cos(a) * 0.22;
        leg.rotation.x = -Math.sin(a) * 0.22;
      }
      const shadeM = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, emissive: new THREE.Color('#ffe2b0'), emissiveIntensity: 0.35, side: THREE.DoubleSide });
      g.cyl(0, h * 0.78, 0, w * 0.36, w * 0.42, h * 0.22, shadeM, 28);
    } },
  { key: 'trolley', label: 'Drinks trolley', cat: 'Dining', w: 0.45, d: 0.35, h: 0.8, color: '#1e1e1e', surface: 'metal', build: (g, w, d, h, c) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.015), 0.05, sz * (d / 2 - 0.015), 0.018, h - 0.05, 0.018, c);
      for (const y of [0.12, 0.45, h - 0.03]) g.box(0, y, 0, w, 0.02, d, mat('#3a2a20', { kind: 'wood' }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.025, 0.025, 0.05, '#111111', 12);
      const glassCols = ['#3b6b44', '#9a5a1e', '#e8eef0', '#5a2a2a', '#c8a050', '#e8eef0'];
      const prof = (r: number, hh: number) => [new THREE.Vector2(0, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, hh * 0.62), new THREE.Vector2(r * 0.45, hh * 0.78), new THREE.Vector2(r * 0.28, hh * 0.82), new THREE.Vector2(r * 0.28, hh), new THREE.Vector2(0, hh)];
      const shelfY = [h - 0.01, 0.47, 0.14];
      let k = 0;
      for (const y of shelfY) for (let i = 0; i < 4; i++, k++) {
        const r = 0.03 + (k % 3) * 0.006, hh = 0.22 + (k % 4) * 0.04;
        const bt = new THREE.Mesh(new THREE.LatheGeometry(prof(r, hh), 18), mat(glassCols[k % glassCols.length], { kind: 'gloss', opacity: 0.8, rough: 0.08 }));
        bt.position.set(-w / 2 + 0.065 + i * ((w - 0.13) / 3), y + 0.01, ((i + k) % 2 ? 0.06 : -0.05));
        bt.castShadow = true;
        g.g.add(bt);
        if (k % 2 === 0) g.box(bt.position.x, y + 0.01 + hh * 0.3, bt.position.z + r * 0.9, r * 1.3, hh * 0.22, 0.003, k % 4 ? '#efe7d4' : '#1d1d1d');
      }
    } },
  { key: 'recordplayer', label: 'Record player', cat: 'Living', w: 0.42, d: 0.35, h: 0.12, elev: 0.6, color: '#b08a5e', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h * 0.7, d, c);
      g.cyl(-w * 0.08, h * 0.7, 0, d * 0.4, d * 0.4, 0.012, mat('#f2f2ee', { kind: 'plastic' }), 40);
      g.box(w * 0.35, h * 0.7, -d * 0.2, 0.015, 0.02, d * 0.45, '#cfcfcf');
      g.box(0, h * 0.7, 0, w, 0.004, d, mat('#ffffff', { opacity: 0.18, rough: 0.05 }));
    } },
  { key: 'curtains', label: 'Curtains (open)', cat: 'Living', w: 2.6, d: 0.12, h: 2.3, color: '#d8c9ae', surface: 'fabric', build: (g, w, d, h, c) => {
      const rod = g.cyl(0, h + 0.02, 0, 0.014, 0.014, w + 0.2, mat('#1c1c1c', { kind: 'metal' }), 10);
      rod.rotation.z = Math.PI / 2;
      rod.position.y = h + 0.04;
      for (const sx of [-1, 1]) g.sphere(sx * (w / 2 + 0.11), h + 0.02, 0, 0.025, 0.025, 0.025, mat('#1c1c1c', { kind: 'metal' }));
      const panelW = Math.min(0.55, w * 0.22);
      for (const sx of [-1, 1]) {
        const geo = new THREE.PlaneGeometry(panelW, h - 0.02, 28, 6);
        const pos = geo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          pos.setZ(i, Math.sin((x / panelW) * Math.PI * 9) * 0.035);
        }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat(c, { kind: 'fabric' }));
        (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
        m.position.set(sx * (w / 2 - panelW / 2), (h - 0.02) / 2, 0);
        m.castShadow = m.receiveShadow = true;
        g.g.add(m);
      }
    } },
  { key: 'romanblind', label: 'Roman blind (raised)', cat: 'Bedroom', w: 1.2, d: 0.05, h: 0.4, elev: 1.72, color: '#e6dccb', surface: 'stripes', build: (g, w, d, h, c) => {
      const folds = 4;
      for (let i = 0; i < folds; i++) {
        const fh = h / folds;
        g.soft(0, i * fh, d / 2 - 0.02 - (i % 2) * 0.012, w, fh + 0.01, 0.04 + (i % 2) * 0.015, c, 0.018);
      }
    } },
  { key: 'pendant', label: 'Pendant light', cat: 'Living', w: 0.2, d: 0.2, h: 0.6, elev: 1.8, color: '#f6f3ec', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.02, 0, 0.05, 0.05, 0.02, mat('#f4f4f2', { kind: 'paint' }), 20);
      g.cyl(0, 0.28, 0, 0.003, 0.003, h - 0.3, '#eeeeee', 6);
      const shadeM = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, emissive: new THREE.Color('#ffe9c4'), emissiveIntensity: 0.55, side: THREE.DoubleSide });
      g.cyl(0, 0, 0, w / 2, w / 2, 0.28, shadeM, 28).castShadow = false;
    } },
  { key: 'lsofa', label: 'L-shaped sofa', cat: 'Living', w: 2.0, d: 1.7, h: 0.85, color: '#56703a', surface: 'velvet', build: (g, w, d, h, c) => {
      // main run along the back (local -z), the L returns forward at the right-hand end (local +x)
      const main = subGroup(g, 0, 0, -d / 2 + 0.475);
      sofa(new Builder(main, g.surface), w, 0.95, h, c);
      const ret = subGroup(g, w / 2 - 0.475, 0, 0.475);
      ret.rotation.y = -Math.PI / 2;
      const rb = new Builder(ret, g.surface);
      const len = d - 0.95;
      rb.soft(0, 0.09, 0, len, 0.22, 0.93, shade(c, -0.1), 0.06);
      rb.soft(0, 0.3, 0.02, len - 0.02, 0.2, 0.89, c, 0.09);
    } },
  { key: 'console', label: 'Console table', cat: 'Living', w: 1.0, d: 0.25, h: 0.72, color: '#3b2a20', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, h - 0.03, 0, w, 0.03, d, c);
      g.legs(w, d, h - 0.03, 0.025, mat('#1a1a1a', { kind: 'metal' }), 0.01);
      g.box(0, 0.15, 0, w - 0.04, 0.015, d - 0.04, c);
    } },
  { key: 'records', label: 'Record storage', cat: 'Living', w: 0.35, d: 0.38, h: 0.6, color: '#3a2c22', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, 0.02, d, c); g.box(0, h - 0.02, 0, w, 0.02, d, c);
      g.box(-w / 2 + 0.01, 0, 0, 0.02, h, d, c); g.box(w / 2 - 0.01, 0, 0, 0.02, h, d, c);
      g.box(0, h / 2 - 0.01, 0, w, 0.02, d, c);
      const sleeves = ['#1a1a1a', '#c94f3a', '#e9e2d0', '#335b8a', '#d9a33c', '#2d2d2d', '#7a3d6b', '#f1f1f1'];
      for (const yb of [0.02, h / 2 + 0.01]) for (let i = 0; i < 16; i++) g.box(-w / 2 + 0.035 + i * ((w - 0.06) / 16), yb, 0, 0.012, h / 2 - 0.05, d - 0.06, sleeves[(i * 3 + (yb > 0.1 ? 1 : 0)) % sleeves.length]);
    } },
  { key: 'raisedbed125', label: 'Raised bed 125 × 125 cm', cat: 'Garden', w: 1.25, d: 1.25, h: 0.4, color: '#8f6b4a', surface: 'wood', build: (g, w, d, h, c) => {
      const t = 0.045;
      for (let k = 0; k < 2; k++) {
        const y = k * (h / 2);
        g.box(0, y, -d / 2 + t / 2, w, h / 2 - 0.004, t, c); g.box(0, y, d / 2 - t / 2, w, h / 2 - 0.004, t, c);
        g.box(-w / 2 + t / 2, y, 0, t, h / 2 - 0.004, d - 2 * t, c); g.box(w / 2 - t / 2, y, 0, t, h / 2 - 0.004, d - 2 * t, c);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.07, h + 0.02, 0.07, shade(c, -0.15));
      g.box(0, h - 0.06, 0, w - 2 * t, 0.05, d - 2 * t, mat('#3d2b1e', { kind: 'bark' }));
    } },
  { key: 'wheeliebin', label: 'Wheelie bin', cat: 'Garden', w: 0.58, d: 0.74, h: 1.07, color: '#2a2d2f', surface: 'plastic', build: (g, w, d, h, c) => {
      const body = g.box(0, 0.05, 0, w * 0.92, h - 0.12, d * 0.9, c);
      body.scale.x = 1;
      g.box(0, h - 0.07, -0.02, w, 0.05, d, shade(c, -0.1));
      for (const sx of [-1, 1]) { const wh = g.cyl(sx * (w / 2 - 0.05), 0, -d / 2 + 0.1, 0.1, 0.1, 0.05, '#111111', 16); wh.rotation.z = Math.PI / 2; wh.position.y = 0.1; }
      g.box(0, h - 0.18, -d / 2 - 0.02, w * 0.7, 0.04, 0.05, shade(c, -0.15));
    } },
  { key: 'airfryer', label: 'Air fryer', cat: 'Kitchen', w: 0.3, d: 0.35, h: 0.33, elev: 0.91, color: '#1d1d1d', surface: 'plastic', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d, c, 0.05);
      g.box(0, h * 0.25, d / 2, w * 0.7, h * 0.4, 0.02, shade(c, 0.1));
      g.box(0, h * 0.75, d / 2 - 0.02, w * 0.5, 0.05, 0.03, '#333333');
    } },
  { key: 'juicer', label: 'Juicer', cat: 'Kitchen', w: 0.2, d: 0.22, h: 0.42, elev: 0.91, color: '#b8202a', surface: 'plastic', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h * 0.4, d, '#222222', 0.03);
      g.cyl(0, h * 0.4, 0, w * 0.38, w * 0.42, h * 0.45, mat('#dddddd', { opacity: 0.5, rough: 0.1 }), 20);
      g.cyl(0, h * 0.85, 0, w * 0.2, w * 0.3, h * 0.15, c, 16);
    } },
  { key: 'breadbin', label: 'Bread bin', cat: 'Kitchen', w: 0.42, d: 0.26, h: 0.22, elev: 0.91, color: '#a37b52', surface: 'wood', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d, c, 0.04);
      g.box(0, h * 0.55, d / 2, 0.08, 0.02, 0.02, '#1c1c1c');
    } },
  { key: 'spicerack', label: 'Spice rack (counter)', cat: 'Kitchen', w: 0.35, d: 0.15, h: 0.24, elev: 0.91, color: '#b88a5e', surface: 'wood', build: (g, w, d, h, c) => {
      const jar = mat('#e9eef0', { opacity: 0.7, rough: 0.1 });
      const tops = ['#1b1b1b', '#7a3b2a', '#c79a2b', '#3b5d3a'];
      for (let r = 0; r < 3; r++) {
        g.box(0, r * 0.07, -d / 2 + 0.03 + r * 0.04, w, 0.015, 0.05, c);
        for (let i = 0; i < 6; i++) {
          g.cyl(-w / 2 + 0.03 + i * (w - 0.06) / 5, r * 0.07 + 0.015, -d / 2 + 0.03 + r * 0.04, 0.018, 0.018, 0.07, jar, 10);
          g.cyl(-w / 2 + 0.03 + i * (w - 0.06) / 5, r * 0.07 + 0.085, -d / 2 + 0.03 + r * 0.04, 0.019, 0.019, 0.015, tops[(i + r) % 4], 10);
        }
      }
      g.box(-w / 2, 0, 0, 0.012, h, d, c); g.box(w / 2, 0, 0, 0.012, h, d, c);
    } },
  { key: 'wallspice', label: 'Spice racks (on fridge side)', cat: 'Kitchen', w: 0.3, d: 0.1, h: 0.9, elev: 1.0, color: '#151515', surface: 'metal', build: (g, w, d, h, c) => {
      const bottleCols = ['#9b2a1e', '#c7a03a', '#2f4a2e', '#e6dfd0', '#5a2d1d', '#d35a2a'];
      for (let r = 0; r < 4; r++) {
        const y = r * (h / 4);
        g.box(0, y, 0, w, 0.01, d, c);
        g.box(0, y + 0.06, d / 2 - 0.005, w, 0.008, 0.008, c);
        for (let i = 0; i < 4; i++) g.cyl(-w / 2 + 0.04 + i * (w - 0.08) / 3, y + 0.01, 0, 0.022, 0.022, 0.12 + (i % 2) * 0.04, mat(bottleCols[(r * 4 + i) % bottleCols.length], { kind: 'gloss' }), 10);
      }
    } },
  { key: 'waterjug', label: 'Water filter jug', cat: 'Kitchen', w: 0.12, d: 0.26, h: 0.27, elev: 0.91, color: '#dfeef5', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d * 0.8, mat(c, { opacity: 0.45, rough: 0.05 }), 0.03);
      g.box(0, h * 0.25, -d * 0.4, w * 0.8, h * 0.6, 0.03, mat('#ffffff', { kind: 'plastic' }));
      g.box(0, h - 0.02, 0, w + 0.01, 0.03, d * 0.82, mat('#ffffff', { kind: 'plastic' }));
    } },
  { key: 'saltpepper', label: 'Salt and pepper mills', cat: 'Kitchen', w: 0.14, d: 0.07, h: 0.2, elev: 0.91, color: '#c4c8cc', surface: 'metal', build: (g, w, d, h, c) => {
      for (const sx of [-1, 1]) { g.cyl(sx * w / 4, 0, 0, 0.026, 0.03, h * 0.85, c, 16); g.sphere(sx * w / 4, h * 0.82, 0, 0.026, 0.02, 0.026, '#2a2a2a'); }
    } },
  { key: 'kettle', label: 'Kettle', cat: 'Kitchen', w: 0.22, d: 0.16, h: 0.26, elev: 0.91, color: '#f3f1ec', surface: 'gloss', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.1, 0.11, 0.015, '#222222', 20);
      g.cyl(0, 0.015, 0, 0.075, 0.085, h * 0.8, c, 24);
      const handle = g.box(-0.085, h * 0.25, 0, 0.025, h * 0.55, 0.03, '#2a2a2a');
      void handle;
      g.box(0.09, h * 0.55, 0, 0.05, 0.03, 0.025, c);
    } },
  { key: 'toaster', label: 'Toaster', cat: 'Kitchen', w: 0.3, d: 0.18, h: 0.2, elev: 0.91, color: '#bfc3c7', surface: 'metal', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d, c, 0.035);
      for (const sx of [-1, 1]) g.box(sx * w * 0.17, h - 0.004, 0, w * 0.28, 0.006, 0.03, '#111111');
      g.box(w / 2, h * 0.6, 0, 0.02, 0.03, 0.03, '#1a1a1a');
    } },
  { key: 'knifeblock', label: 'Knife block', cat: 'Kitchen', w: 0.12, d: 0.18, h: 0.3, elev: 0.91, color: '#1b1b1b', surface: 'plastic', build: (g, w, d, h, c) => {
      const blk = g.box(0, 0, 0, w, h * 0.75, d, c);
      blk.rotation.x = -0.25;
      for (let i = 0; i < 4; i++) g.box(-w / 3 + i * (w / 4.5), h * 0.7, -0.04 + i * 0.01, 0.02, 0.1, 0.02, '#2b2b2b');
    } },
  { key: 'flowers', label: 'Flowers in a vase', cat: 'Living', w: 0.25, d: 0.25, h: 0.45, elev: 0.91, color: '#d63f78', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.05, 0.045, 0.18, mat('#dfeef2', { opacity: 0.55, rough: 0.05 }), 16);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.3, r = 0.03 + (i % 3) * 0.03;
        g.box(Math.cos(a) * r * 0.5, 0.15, Math.sin(a) * r * 0.5, 0.006, h * 0.55, 0.006, '#3f6b33');
        g.sphere(Math.cos(a) * r, h * 0.62 + (i % 4) * 0.03, Math.sin(a) * r, 0.04, 0.035, 0.04, mat(i % 3 ? c : '#f2f0ea', { kind: 'fabric' }));
      }
    } },
  { key: 'rollholder', label: 'Toilet roll holder', cat: 'Bathroom', w: 0.16, d: 0.16, h: 0.62, color: '#d8dbde', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, 0.015, c, 20);
      g.cyl(0, 0, 0, 0.008, 0.008, h, c, 8);
      for (let i = 0; i < 3; i++) g.cyl(0, 0.03 + i * 0.12, 0, 0.055, 0.055, 0.11, mat('#fbfbf8', { kind: 'fabric' }), 18);
    } },
  { key: 'pedalbin', label: 'Pedal bin', cat: 'Bathroom', w: 0.24, d: 0.24, h: 0.32, color: '#e9e9e7', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, h - 0.02, c, 20);
      g.cyl(0, h - 0.02, 0, w / 2 + 0.005, w / 2 + 0.005, 0.02, shade(c, -0.1), 20);
    } },
  { key: 'tumbledryer', label: 'Tumble dryer', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.85, color: '#f2f2f2', surface: 'gloss', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d, c, 0.015);
      const door = g.cyl(0, 0, d / 2, w * 0.3, w * 0.3, 0.03, mat('#cfd6da', { opacity: 0.85, rough: 0.2 }));
      door.rotation.x = Math.PI / 2; door.position.y = h * 0.45;
      g.box(0, h - 0.12, d / 2, w - 0.06, 0.08, 0.01, '#dcdcdc');
    } },
  { key: 'shelving', label: 'Metal shelving', cat: 'Other', w: 0.6, d: 0.35, h: 1.6, color: '#1c1c1c', surface: 'metal', build: (g, w, d, h, c) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.01), 0, sz * (d / 2 - 0.01), 0.02, h, 0.02, c);
      const stuff = ['#d94c3a', '#3a7ad9', '#f2f2ee', '#e6c84f', '#5aa05a', '#8a6a4a'];
      for (let i = 0; i < 5; i++) {
        const y = 0.05 + i * (h - 0.1) / 4;
        g.box(0, y, 0, w, 0.015, d, c);
        if (i < 4) for (let k = 0; k < 3; k++) g.box(-w / 3 + k * w / 3, y + 0.015, 0, 0.15, 0.12 + (k % 2) * 0.08, d * 0.7, stuff[(i * 3 + k) % stuff.length]);
      }
    } },
  { key: 'vacuum', label: 'Stick vacuum', cat: 'Other', w: 0.25, d: 0.22, h: 1.15, color: '#7b2fa0', surface: 'plastic', build: (g, w, d, h, c) => {
      g.box(0, 0, 0.02, w, 0.06, 0.12, '#222222');
      const pole = g.cyl(0, 0.06, 0, 0.015, 0.015, h * 0.7, '#9aa0a6', 10);
      pole.rotation.x = -0.12;
      g.cyl(0, h * 0.72, -0.06, 0.06, 0.06, 0.24, c, 16);
    } },
  { key: 'basket', label: 'Laundry basket', cat: 'Bedroom', w: 0.42, d: 0.3, h: 0.62, color: '#e6ded0', surface: 'fabric', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h - 0.03, d, c, 0.04);
      g.soft(0, h - 0.04, 0, w + 0.01, 0.04, d + 0.01, shade(c, -0.06), 0.02);
      for (const sx of [-1, 1]) g.box(sx * (w / 2), h * 0.75, 0, 0.012, 0.03, 0.1, shade(c, -0.3));
    } },
  { key: 'books', label: 'Pile of books', cat: 'Bedroom', w: 0.3, d: 0.22, h: 0.34, color: '#7a3b3b', build: (g, w, d, h, c) => {
      const cols = [c, '#2f4f6f', '#e2d6c0', '#3f6b4f', '#c9a227', '#6d4c7d', '#f1ede4'];
      let y = 0;
      for (let i = 0; y < h - 0.02; i++) { const t = 0.025 + (i % 3) * 0.012; const b = g.box((i % 2 ? 0.01 : -0.01), y, 0, w - (i % 4) * 0.03, t, d - (i % 3) * 0.02, cols[i % cols.length]); b.rotation.y = ((i * 37) % 9 - 4) * 0.03; y += t; }
    } },
  { key: 'coatrack', label: 'Coat hooks with coats', cat: 'Other', w: 0.8, d: 0.2, h: 0.95, elev: 1.0, color: '#2a2a2a', build: (g, w, d, h, c) => {
      g.box(0, h - 0.08, -d / 2 + 0.01, w, 0.08, 0.02, mat(c, { kind: 'wood' }));
      const coatCols = ['#1f2a36', '#6b5a48', '#2b2b2b', '#8a2f3a'];
      for (let i = 0; i < 4; i++) {
        const x = -w / 2 + 0.1 + i * (w - 0.2) / 3;
        g.box(x, h - 0.08, -d / 2 + 0.05, 0.015, 0.015, 0.06, '#c9ccce');
        g.soft(x, 0.05 + (i % 2) * 0.08, -d / 2 + 0.1, 0.32, h - 0.2 - (i % 2) * 0.08, 0.14, mat(coatCols[i], { kind: 'fabric' }), 0.05);
      }
    } },
  { key: 'mirror', label: 'Mirror', cat: 'Bathroom', w: 0.4, d: 0.02, h: 0.55, elev: 1.25, color: '#f2f2f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { kind: 'paint' }));
      g.box(0, 0.02, d / 2, w - 0.04, h - 0.04, 0.004, mat('#d9e4e8', { rough: 0.02, metal: 0.95 }));
    } },
  { key: 'radiator', label: 'Radiator', cat: 'Living', w: 1.0, d: 0.1, h: 0.6, elev: 0.15, color: WHITE, surface: 'paint', build: (g, w, d, h, c) => {
      for (let x = -w / 2 + 0.03; x < w / 2; x += 0.06) g.box(x, 0, 0, 0.045, h, d, c);
    } },

  // ---------- Dining ----------
  { key: 'dining', label: 'Dining table', cat: 'Dining', w: 1.6, d: 0.9, h: 0.75, color: '#a8825c', surface: 'wood', build: table },
  { key: 'roundtable', label: 'Round table', cat: 'Dining', w: 1.1, d: 1.1, h: 0.75, color: '#a8825c', surface: 'wood', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.03, 0, w / 2, w / 2, 0.03, c, 48).scale.z = d / w;
      if (w < 0.7) {
        // side table: slim black metal legs, splayed, with a ring
        const metal = mat('#1a1a1a', { kind: 'metal', rough: 0.45 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const lg = g.cyl(Math.cos(a) * w * 0.3, 0, Math.sin(a) * w * 0.3, 0.008, 0.008, h - 0.03, metal, 8);
          lg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.27, 0.006, 6, 32), metal);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = h * 0.3;
        g.g.add(ring);
      } else {
        g.cyl(0, 0.03, 0, 0.05, 0.05, h - 0.065, shade(c, -0.25), 12);
        g.cyl(0, 0, 0, w * 0.25, w * 0.25, 0.03, shade(c, -0.25), 24);
      }
    } },
  { key: 'chair', label: 'Dining chair', cat: 'Dining', w: 0.45, d: 0.5, h: 0.9, color: '#6f5440', surface: 'wood', build: chair },
  { key: 'stool', label: 'Bar stool', cat: 'Dining', w: 0.4, d: 0.4, h: 0.75, color: '#3d3d3d', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.05, 0, w / 2, w / 2, 0.05, c);
      g.cyl(0, 0, 0, 0.02, 0.02, h - 0.05, STEEL, 8);
      g.cyl(0, 0, 0, w * 0.4, w * 0.4, 0.02, STEEL);
    } },

  // ---------- Bedroom ----------
  { key: 'stripebed', label: 'Striped upholstered bed', cat: 'Bedroom', w: 1.4, d: 2.05, h: 1.15, color: '#a3a98d', surface: 'stripes', build: (g, w, d, h, c) => {
      const frameH = 0.32;
      const linen = mat('#f7f2e9', { kind: 'fabric' });
      g.soft(0, 0.05, 0.02, w, frameH - 0.05, d - 0.04, c, 0.03);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.09), 0.025, 0.02, 0.05, mat('#3a2c22', { kind: 'wood' }), 10);
      g.soft(0, frameH, 0.04, w - 0.05, 0.22, d - 0.1, linen, 0.06);
      // curved, piped headboard
      const hb = new THREE.Shape();
      const hw = w / 2 + 0.03, hh = Math.max(h, 0.9);
      hb.moveTo(-hw, 0); hb.lineTo(-hw, hh - 0.18);
      hb.bezierCurveTo(-hw, hh - 0.02, -hw * 0.55, hh - 0.08, 0, hh);
      hb.bezierCurveTo(hw * 0.55, hh - 0.08, hw, hh - 0.02, hw, hh - 0.18);
      hb.lineTo(hw, 0); hb.lineTo(-hw, 0);
      const hg = new THREE.ExtrudeGeometry(hb, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 16 });
      const head = new THREE.Mesh(hg, g.m(c));
      head.position.set(0, 0, -d / 2);
      head.castShadow = head.receiveShadow = true;
      g.g.add(head);
      const pillows = w > 1.2 ? 2 : 1;
      const pw = (w - 0.2) / pillows - 0.05;
      for (let i = 0; i < pillows; i++) {
        const x = -w / 2 + 0.1 + pw / 2 + i * (pw + 0.05) + 0.025;
        const p = g.soft(x, frameH + 0.21, -d / 2 + 0.34, pw, 0.15, 0.42, linen, 0.07);
        p.rotation.x = -0.3;
        const p2 = g.soft(x, frameH + 0.26, -d / 2 + 0.5, pw * 0.92, 0.12, 0.36, mat('#e6dfd0', { kind: 'fabric' }), 0.06);
        p2.rotation.x = -0.2;
      }
      g.soft(0, frameH + 0.2, 0.24, w + 0.03, 0.08, d * 0.62, linen, 0.035);
      g.soft(0, frameH + 0.27, 0.62, w + 0.05, 0.03, 0.45, mat('#e9e3d8', { kind: 'fabric' }), 0.012);
    } },
  { key: 'double', label: 'Double bed', cat: 'Bedroom', w: 1.4, d: 2.0, h: 1.0, color: '#9c8a7a', surface: 'fabric', build: bed },
  { key: 'king', label: 'King bed', cat: 'Bedroom', w: 1.6, d: 2.1, h: 1.1, color: '#9c8a7a', surface: 'fabric', build: bed },
  { key: 'single', label: 'Single bed', cat: 'Bedroom', w: 0.95, d: 2.0, h: 0.9, color: '#9c8a7a', surface: 'fabric', build: bed },
  { key: 'cot', label: 'Cot', cat: 'Bedroom', w: 0.7, d: 1.3, h: 0.95, color: WHITE, surface: 'fabric', build: (g, w, d, h, c) => {
      g.box(0, 0.3, 0, w - 0.04, 0.1, d - 0.04, '#ffffff');
      for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, mat(c, { opacity: 0.85 }));
      for (const sz of [-1, 1]) g.box(0, 0, sz * (d / 2 - 0.02), w, h, 0.04, c);
    } },
  { key: 'wardrobe', label: 'Wardrobe', cat: 'Bedroom', w: 1.0, d: 0.6, h: 2.0, color: '#e8e2d8', surface: 'paint', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, Math.max(2, Math.round(w / 0.5))) },
  { key: 'mirrorwardrobe', label: 'Wardrobe with mirror', cat: 'Bedroom', w: 1.2, d: 0.55, h: 1.9, color: '#f1efea', surface: 'paint', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h, c, 3);
      g.box(0, 0.25, d / 2 + 0.004, w / 3 - 0.08, h - 0.5, 0.006, mat('#d5e3e8', { rough: 0.03, metal: 0.9 }));
      g.box(0, h - 0.06, 0, w + 0.03, 0.06, d + 0.03, c);
    } },
  { key: 'drawers', label: 'Chest of drawers', cat: 'Bedroom', w: 0.8, d: 0.45, h: 0.9, color: '#e8e2d8', surface: 'wood', build: drawers },
  { key: 'bedside', label: 'Bedside table', cat: 'Bedroom', w: 0.45, d: 0.4, h: 0.55, color: '#a07a50', surface: 'wood', build: bedsideTable },
  { key: 'dressing', label: 'Dressing table', cat: 'Bedroom', w: 1.0, d: 0.45, h: 0.76, color: '#e8e2d8', surface: 'wood', build: (g, w, d, h, c) => {
      table(g, w, d, h, c);
      g.box(0, h, -d / 2 + 0.03, w * 0.6, 0.7, 0.03, mat('#cfe6ee', { rough: 0.05, metal: 0.6 }));
    } },

  // ---------- Kitchen ----------
  { key: 'base', label: 'Base unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: kitchenBase },
  { key: 'wallunit', label: 'Wall unit', cat: 'Kitchen', w: 0.6, d: 0.32, h: 0.72, elev: 1.45, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, Math.max(1, Math.round(w / 0.5)), '#1f1f1f') },
  { key: 'tall', label: 'Tall unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 2.17, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h * 0.62, c, 1, '#1f1f1f');
      cabinet(new Builder(subGroup(g, 0, h * 0.62 + 0.01, 0), g.surface), w, d, h * 0.38 - 0.01, c, 1, '#1f1f1f');
    } },
  { key: 'splashback', label: 'Splashback', cat: 'Kitchen', w: 0.6, d: 0.01, h: 0.55, color: '#c7cbce', surface: 'metal', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { rough: 0.35, metal: 0.15 }));
    } },
  { key: 'sink', label: 'Sink unit', cat: 'Kitchen', w: 1.0, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => {
      kitchenBase(g, w, d, h, c);
      g.box(-w * 0.15, h - 0.035, 0.02, w * 0.45, 0.04, d * 0.6, mat(STEEL, { rough: 0.3, metal: 0.7 }));
      g.cyl(-w * 0.15, h, -d / 2 + 0.08, 0.015, 0.015, 0.3, mat(STEEL, { rough: 0.3, metal: 0.7 }), 8);
    } },
  { key: 'hob', label: 'Oven & hob', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => {
      kitchenBase(g, w, d, h, c);
      g.box(0, 0.2, d / 2 - 0.02, w - 0.06, 0.5, 0.03, DARK);
      g.box(0, h, 0, w - 0.06, 0.006, d - 0.1, '#111111');
    } },
  { key: 'fridge', label: 'Fridge freezer', cat: 'Kitchen', w: 0.6, d: 0.65, h: 1.8, color: '#e9ecee', surface: 'gloss', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.4 }));
      g.box(0, h * 0.62, d / 2, w, 0.008, 0.006, '#9aa0a6');
      g.box(w / 2 - 0.06, h * 0.68, d / 2 + 0.015, 0.02, 0.3, 0.03, STEEL);
      g.box(w / 2 - 0.06, h * 0.35, d / 2 + 0.015, 0.02, 0.3, 0.03, STEEL);
    } },
  { key: 'washer', label: 'Washing machine', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.85, color: '#f2f2f2', surface: 'gloss', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.4 }));
      const door = g.cyl(0, h * 0.25, d / 2, w * 0.3, w * 0.3, 0.03, mat('#9fb3bf', { rough: 0.2, opacity: 0.8 }));
      door.rotation.x = Math.PI / 2;
      door.position.y = h * 0.42;
    } },
  { key: 'drawerunit', label: 'Drawer unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => {
      g.box(0, 0, -0.02, w - 0.02, 0.1, d - 0.08, '#1d1d1d');
      const body = h - 0.14;
      const rows = [0.3, 0.3, 0.4];
      let y = 0.1;
      for (const r of rows) {
        const fh = body * r - 0.004;
        g.box(0, y, d / 2 - 0.035, w - 0.006, fh, 0.02, c);
        g.box(0, y + fh * 0.75, d / 2 - 0.015, Math.min(0.32, w * 0.6), 0.016, 0.02, '#1f1f1f');
        y += body * r;
      }
      g.box(0, 0.1, -0.03, w - 0.02, body, d - 0.08, c);
      g.box(0, h - 0.04, 0, w, 0.04, d, mat('#e4e2dd', { kind: 'quartz' }));
    } },
  { key: 'hood', label: 'Cooker hood', cat: 'Kitchen', w: 0.6, d: 0.33, h: 0.3, elev: 1.87, color: '#dfe3e6', surface: 'paint', build: (g, w, d, h, c) => {
      g.box(0, 0.04, 0, w, h - 0.04, d, c);
      g.box(0, 0, 0.02, w - 0.04, 0.04, d - 0.04, mat('#9a9ea2', { kind: 'metal' }));
      g.box(0, h * 0.45, d / 2 + 0.006, w * 0.55, 0.016, 0.02, '#1f1f1f');
    } },
  { key: 'panrail', label: 'Hanging pan rack', cat: 'Kitchen', w: 0.6, d: 0.1, h: 0.9, elev: 1.5, color: '#1b1b1b', surface: 'metal', build: (g, w, d, h, c) => {
      // Hangs from the ceiling: the top of the item is the ceiling plate.
      const barY = Math.max(0.3, h - 0.5);
      for (const sx of [-1, 1]) {
        g.cyl(sx * (w / 2 - 0.03), barY, 0, 0.006, 0.006, h - barY, c, 8);
        g.cyl(sx * (w / 2 - 0.03), h - 0.006, 0, 0.035, 0.035, 0.012, c, 16);
      }
      const bar = g.cyl(0, barY, 0, 0.012, 0.012, w, c, 10);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, barY, 0);
      const pan = mat('#2c3b33', { kind: 'metal', rough: 0.5 });
      const steel = mat('#b9bec2', { kind: 'metal', rough: 0.3 });
      for (let i = 0; i < 3; i++) {
        const x = -w / 2 + 0.12 + i * (w - 0.24) / 2;
        const r = 0.11 - i * 0.012;
        g.box(x, barY - 0.08, 0, 0.012, 0.08, 0.012, steel);
        g.box(x, barY - 0.22, 0, 0.025, 0.14, 0.012, c);
        const p = g.cyl(x, 0, 0, r, r - 0.01, 0.05, i === 1 ? steel : pan, 24);
        p.rotation.x = Math.PI / 2;
        p.position.y = barY - 0.24 - r;
      }
    } },
  { key: 'venetian', label: 'Venetian blind', cat: 'Kitchen', w: 1.0, d: 0.05, h: 0.55, elev: 1.55, color: '#f4f2ee', surface: 'paint', build: (g, w, d, h, c) => {
      g.box(0, h - 0.04, 0, w, 0.04, 0.05, c);
      for (let y = 0.02; y < h - 0.05; y += 0.03) {
        const sl = g.box(0, y, 0, w - 0.02, 0.004, 0.05, c);
        sl.rotation.x = 0.35;
      }
      for (const sx of [-0.3, 0.3]) g.box(sx * w, 0, 0.026, 0.012, h, 0.002, '#555555');
    } },
  { key: 'island', label: 'Kitchen island', cat: 'Kitchen', w: 1.6, d: 0.9, h: 0.91, color: '#4c5a67', surface: 'paint', build: kitchenBase },
  { key: 'bin', label: 'Kitchen bin', cat: 'Kitchen', w: 0.35, d: 0.3, h: 0.7, color: STEEL, surface: 'metal', build: (g, w, d, h, c) => g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.3, metal: 0.6 })) },

  // ---------- Bathroom ----------
  { key: 'toilet', label: 'Toilet', cat: 'Bathroom', w: 0.38, d: 0.68, h: 0.8, color: '#ffffff', surface: 'ceramic', build: (g, w, d, h, c) => {
      // close-coupled WC: rounded cistern, flush button, tapered pan, seat and lid
      g.soft(0, 0.4, -d / 2 + 0.1, w, h - 0.4, 0.18, c, 0.035);
      g.cyl(0, h, -d / 2 + 0.1, 0.022, 0.022, 0.006, mat('#d8dbde', { kind: 'metal', rough: 0.2 }), 16);
      const prof = [[0.0, 0], [0.12, 0], [0.14, 0.12], [0.17, 0.3], [0.19, 0.38], [0.18, 0.4], [0.0, 0.4]].map(([r, y]) => new THREE.Vector2(r, y));
      const pan = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), g.m(c));
      pan.scale.set(w / 0.38, 1, 1.45);
      pan.position.set(0, 0, 0.06);
      pan.castShadow = pan.receiveShadow = true;
      g.g.add(pan);
      const seat = g.cyl(0, 0.4, 0.06, 0.185, 0.185, 0.035, mat('#f7f7f7', { kind: 'plastic', rough: 0.25 }), 32);
      seat.scale.set(w / 0.38, 1, 1.42);
    } },
  { key: 'basin', label: 'Basin', cat: 'Bathroom', w: 0.55, d: 0.45, h: 0.85, color: '#ffffff', surface: 'ceramic', build: (g, w, d, h, c) => {
      g.soft(0, 0, -d * 0.2, 0.18, h - 0.14, 0.18, c, 0.06); // pedestal
      g.soft(0, h - 0.15, 0, w, 0.15, d, c, 0.03);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#eef0f1', { kind: 'ceramic' }));
      bowl.scale.set(w * 0.36, 0.11, d * 0.34);
      bowl.position.set(0, h + 0.002, 0.03);
      (bowl.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
      g.g.add(bowl);
      const chrome = mat('#dfe2e4', { kind: 'metal', rough: 0.15 });
      g.cyl(0, h, -d / 2 + 0.07, 0.016, 0.02, 0.14, chrome, 16);
      const spout = g.cyl(0, h + 0.12, -d / 2 + 0.11, 0.011, 0.011, 0.09, chrome, 12);
      spout.rotation.x = Math.PI / 2;
      spout.position.set(0, h + 0.13, -d / 2 + 0.12);
    } },
  { key: 'vanity', label: 'Vanity unit', cat: 'Bathroom', w: 0.6, d: 0.45, h: 0.85, color: '#7d8b8e', surface: 'paint', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h - 0.12, c, 2);
      g.box(0, h - 0.12, 0, w, 0.12, d, '#ffffff');
    } },
  { key: 'bath', label: 'Bath', cat: 'Bathroom', w: 1.7, d: 0.7, h: 0.55, color: '#ffffff', surface: 'ceramic', build: (g, w, d, h, c) => {
      // Bath panel and rim, with a smooth rounded tub inside
      g.box(0, 0, 0, w, h - 0.04, d, c);
      const rimS = new THREE.Shape();
      rimS.moveTo(-w / 2, -d / 2); rimS.lineTo(w / 2, -d / 2); rimS.lineTo(w / 2, d / 2); rimS.lineTo(-w / 2, d / 2); rimS.lineTo(-w / 2, -d / 2);
      const iw = w / 2 - 0.07, id = d / 2 - 0.07, rr = 0.16;
      const hole = new THREE.Path();
      hole.moveTo(-iw + rr, -id); hole.lineTo(iw - rr, -id); hole.quadraticCurveTo(iw, -id, iw, -id + rr); hole.lineTo(iw, id - rr);
      hole.quadraticCurveTo(iw, id, iw - rr, id); hole.lineTo(-iw + rr, id); hole.quadraticCurveTo(-iw, id, -iw, id - rr); hole.lineTo(-iw, -id + rr); hole.quadraticCurveTo(-iw, -id, -iw + rr, -id);
      rimS.holes.push(hole);
      const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(rimS, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 10 }), g.m(c));
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = h - 0.04;
      rim.castShadow = rim.receiveShadow = true;
      g.g.add(rim);
      const tubM = mat('#f6f7f7', { kind: 'ceramic', rough: 0.12 });
      const tubH = h - 0.1;
      const tub = new THREE.Mesh(new RoundedBoxGeometry(w - 0.15, tubH, d - 0.15, 4, 0.14), tubM.clone());
      (tub.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
      tub.position.y = h - 0.03 - tubH / 2;
      tub.receiveShadow = true;
      g.g.add(tub);
      const chrome = mat('#dfe2e4', { kind: 'metal', rough: 0.15 });
      g.cyl(-w / 2 + 0.14, 0.12, 0, 0.022, 0.022, 0.004, chrome, 16); // plug
    } },
  { key: 'shower', label: 'Shower', cat: 'Bathroom', w: 0.9, d: 0.9, h: 2.0, color: '#ffffff', surface: 'ceramic', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, 0.05, d, c);
      g.box(0, 0.05, d / 2 - 0.005, w, h - 0.05, 0.01, GLASS());
      g.box(w / 2 - 0.005, 0.05, 0, 0.01, h - 0.05, d, GLASS());
      g.cyl(-w / 2 + 0.15, h - 0.25, -d / 2 + 0.15, 0.1, 0.1, 0.02, STEEL);
    } },
  { key: 'cloakbasin', label: 'Cloakroom basin', cat: 'Bathroom', w: 0.4, d: 0.25, h: 0.85, color: '#ffffff', surface: 'ceramic', build: (g, w, d, h, c) => {
      // Small rectangular wall-hung basin with a tall splashback and a chrome towel bar underneath
      const chrome = mat('#dfe2e4', { kind: 'metal', rough: 0.15 });
      g.soft(0, h - 0.12, 0.01, w, 0.12, d - 0.02, c, 0.015);
      g.box(0, h - 0.005, 0.03, w - 0.08, 0.008, d - 0.1, mat('#e9ecee', { kind: 'ceramic' }));
      g.box(0, h, -d / 2 + 0.01, w + 0.04, 0.3, 0.012, c); // splashback
      g.cyl(w * 0.18, h, -d / 2 + 0.07, 0.014, 0.018, 0.12, chrome, 14);
      const sp = g.cyl(w * 0.18, h + 0.1, -d / 2 + 0.11, 0.01, 0.01, 0.08, chrome, 10);
      sp.rotation.x = Math.PI / 2; sp.position.set(w * 0.18, h + 0.11, -d / 2 + 0.11);
      for (const sx of [-1, 1]) g.cyl(sx * (w / 2 - 0.03), h - 0.3, -d / 2 + 0.03, 0.008, 0.008, 0.18, chrome, 8);
      const bar = g.cyl(0, h - 0.3, d / 2 - 0.02, 0.009, 0.009, w - 0.04, chrome, 8);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, h - 0.3, -d / 2 + 0.03);
      g.cyl(-w * 0.15, h, -d / 2 + 0.05, 0.022, 0.022, 0.13, mat('#a5713c', { kind: 'gloss', opacity: 0.9 }), 12);
    } },
  { key: 'niche', label: 'Recessed shelf', cat: 'Bathroom', w: 1.0, d: 0.1, h: 0.32, elev: 1.15, color: '#f6f6f4', surface: 'tiles', build: (g, w, d, h, c) => {
      // A tiled recess in the wall: shadowed back, white sill, a few toiletries
      g.box(0, 0, -d / 2 + 0.01, w, h, 0.01, mat('#d9dbda', { rough: 0.4 }));
      g.box(0, 0, 0, w, 0.02, d, mat(c, { rough: 0.25 }));
      g.box(0, h - 0.015, 0, w, 0.015, d, mat(c, { rough: 0.25 }));
      for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.006), 0, 0, 0.012, h, d, mat(c, { rough: 0.25 }));
      const cols = ['#f2f2f2', '#2f7fc1', '#e05c8a', '#7a9e3b', '#f4c542', '#ffffff', '#b04040'];
      for (let i = 0; i < 7; i++) {
        const x = -w / 2 + 0.08 + i * ((w - 0.16) / 6);
        if (Math.abs(x) < 0.12) continue;
        g.cyl(x, 0.02, 0, 0.02 + (i % 3) * 0.006, 0.02 + (i % 3) * 0.006, 0.1 + (i % 4) * 0.035, mat(cols[i], { kind: 'gloss' }), 12);
      }
      g.box(0, 0.02, -0.01, 0.24, 0.26, 0.012, mat('#f4f4f2', { kind: 'paint' })); // little mirror leaning in the recess
      g.box(0, 0.04, -0.002, 0.2, 0.22, 0.004, mat('#d9e4e8', { rough: 0.02, metal: 0.95 }));
    } },
  { key: 'wallshelf', label: 'Wall shelf', cat: 'Other', w: 0.45, d: 0.15, h: 0.04, elev: 1.6, color: '#8a6440', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c);
      for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.05), -0.08, -d / 2 + 0.01, 0.02, 0.08, 0.02, '#1b1b1b');
    } },
  { key: 'yogarack', label: 'Yoga mat wall rack', cat: 'Other', w: 0.35, d: 0.18, h: 0.8, elev: 1.0, color: '#1b1b1b', surface: 'metal', build: (g, w, d, h, c) => {
      const mats = ['#c9879a', '#b7768a', '#d79aac'];
      for (let i = 0; i < 3; i++) {
        const y = h - 0.12 - i * 0.26;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, w, 24, 1, true), g.m(c));
        (ring.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
        ring.rotation.z = Math.PI / 2;
        ring.position.set(0, y, 0);
        ring.castShadow = true;
        g.g.add(ring);
        g.box(0, y - 0.09, -d / 2 + 0.01, 0.04, 0.09, 0.02, c);
        const roll = g.cyl(0, y, 0, 0.06, 0.06, w + 0.2, mats[i], 20);
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0.05, y, 0);
      }
    } },
  { key: 'stepstool', label: 'Toilet step stool', cat: 'Bathroom', w: 0.4, d: 0.2, h: 0.18, color: '#f2f2f0', surface: 'plastic', build: (g, w, d, h, c) => {
      g.soft(0, 0, 0, w, h, d, c, 0.03);
    } },
  { key: 'photoframe', label: 'Photo frame', cat: 'Other', w: 0.2, d: 0.06, h: 0.16, elev: 1.0, color: '#c8a87a', surface: 'wood', build: (g, w, d, h, c) => {
      const f = g.box(0, 0, 0, w, h, 0.02, c);
      f.rotation.x = -0.15;
      const p = g.box(0, 0.02, 0.008, w - 0.04, h - 0.04, 0.004, mat('#8aa0b8', { kind: 'gloss' }));
      p.rotation.x = -0.15;
    } },
  { key: 'bathscreen', label: 'Shower screen', cat: 'Bathroom', w: 0.8, d: 0.02, h: 1.4, elev: 0.55, color: '#bfe3f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { opacity: 0.3, rough: 0.05 }));
      g.box(0, h - 0.02, 0, w, 0.02, 0.02, STEEL);
    } },
  { key: 'tiles', label: 'Wall tiles', cat: 'Bathroom', w: 1.7, d: 0.01, h: 2.0, color: '#f4f4f2', surface: 'tiles', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { rough: 0.3 }));
      for (let y = 0.3; y < h; y += 0.3) g.box(0, y, 0.003, w, 0.004, Math.max(d, 0.01), '#dcdcd8');
    } },
  { key: 'towelrail', label: 'Towel radiator', cat: 'Bathroom', w: 0.5, d: 0.08, h: 1.0, elev: 0.2, color: '#c8ccd0', surface: 'metal', build: (g, w, d, h, c) => {
      if (new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l > 0.9) g.surface = 'paint'; // white radiators are painted, not chrome
      for (const sx of [-1, 1]) g.cyl(sx * (w / 2 - 0.015), 0, 0, 0.016, 0.016, h, c, 14);
      for (let y = 0.05; y < h - 0.02; y += 0.07) {
        const bar = g.cyl(0, y, 0, 0.011, 0.011, w - 0.03, c, 10);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, y, 0);
      }
      for (const sx of [-1, 1]) g.cyl(sx * (w / 2 - 0.015), h * 0.75, -0.04, 0.012, 0.012, 0.05, c, 8).rotation.x = Math.PI / 2;
    } },

  // ---------- Office ----------
  { key: 'desk', label: 'Desk', cat: 'Office', w: 1.2, d: 0.6, h: 0.74, color: '#d6c3a5', surface: 'paint', build: table },
  { key: 'officechair', label: 'Office chair', cat: 'Office', w: 0.6, d: 0.6, h: 1.1, color: '#2f3640', surface: 'plastic', build: (g, w, d, h, c) => {
      // Ergonomic mesh chair: five-star base on castors, gas lift, padded seat, mesh back, headrest and arms
      const chrome = mat('#c9ccce', { kind: 'metal', rough: 0.25 });
      const black = mat('#1c1d20', { kind: 'plastic', rough: 0.5 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const arm = g.box(Math.cos(a) * w * 0.22, 0.07, Math.sin(a) * w * 0.22, w * 0.44, 0.03, 0.045, chrome);
        arm.rotation.y = -a;
        g.sphere(Math.cos(a) * w * 0.43, 0, Math.sin(a) * w * 0.43, 0.03, 0.03, 0.03, black).position.y = 0.03;
      }
      g.cyl(0, 0.08, 0, 0.022, 0.03, 0.34, '#2a2a2a', 12);
      g.soft(0, 0.43, 0.02, w * 0.82, 0.08, d * 0.78, c, 0.035);
      const back = new THREE.Group();
      back.position.set(0, 0.52, -d * 0.36);
      back.rotation.x = 0.12;
      g.g.add(back);
      const bb = new Builder(back, 'plastic');
      const bh = h - 0.62;
      bb.box(0, 0, 0, w * 0.74, 0.035, 0.035, black);
      bb.box(0, bh - 0.03, 0, w * 0.7, 0.035, 0.035, black);
      for (const sx of [-1, 1]) bb.box(sx * w * 0.355, 0, 0, 0.035, bh, 0.035, black);
      bb.box(0, 0.02, 0, w * 0.68, bh - 0.05, 0.008, mat('#2a2c30', { opacity: 0.82, rough: 0.7 }));
      bb.soft(0, bh * 0.18, 0.03, w * 0.5, 0.13, 0.06, black, 0.025); // lumbar pad
      bb.soft(0, bh + 0.04, -0.01, w * 0.42, 0.15, 0.05, black, 0.02); // headrest
      bb.box(0, bh - 0.02, -0.02, 0.025, 0.08, 0.02, black);
      for (const sx of [-1, 1]) {
        g.box(sx * w * 0.42, 0.45, -0.02, 0.03, 0.2, 0.04, black);
        g.soft(sx * w * 0.42, 0.65, 0.0, 0.07, 0.03, d * 0.4, black, 0.012);
      }
    } },
  { key: 'monitor', label: 'Monitor', cat: 'Office', w: 0.62, d: 0.2, h: 0.5, elev: 0.74, color: '#151515', surface: 'plastic', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w * 0.35, 0.015, d * 0.9, c);
      g.box(0, 0.015, -0.03, 0.04, 0.16, 0.025, c);
      g.box(0, 0.12, -0.005, w, h - 0.12, 0.025, c);
      g.box(0, 0.135, 0.009, w - 0.02, h - 0.15, 0.002, mat('#0c0f14', { kind: 'gloss', rough: 0.08 }));
    } },
  { key: 'kneelchair', label: 'Kneeling chair', cat: 'Office', w: 0.5, d: 0.75, h: 0.55, color: '#d9c9b0', surface: 'wood', build: (g, w, d, h, c) => {
      const wood = '#c8a27a';
      for (const sx of [-1, 1]) {
        const r = g.box(sx * (w / 2 - 0.03), 0, 0, 0.04, 0.04, d, wood);
        r.position.y = 0.06;
        g.box(sx * (w / 2 - 0.03), 0, -d * 0.1, 0.04, h * 0.8, 0.05, wood);
      }
      const seat = g.box(0, 0, -d * 0.12, w, 0.08, 0.36, c);
      seat.position.y = h - 0.04;
      seat.rotation.x = -0.25;
      const knee = g.box(0, 0, d * 0.28, w, 0.07, 0.24, c);
      knee.position.y = h * 0.55;
      knee.rotation.x = 0.35;
    } },
  { key: 'filing', label: 'Filing cabinet', cat: 'Office', w: 0.47, d: 0.6, h: 0.72, color: '#8a9399', surface: 'metal', build: drawers },

  // ---------- Garden ----------
  { key: 'shed', label: 'Shed', cat: 'Garden', w: 2.4, d: 1.8, h: 2.2, color: '#7b5a3c', surface: 'wood', build: (g, w, d, h, c) => {
      const wallH = h * 0.78;
      g.box(0, 0, 0, w, wallH, d, c);
      g.box(-w * 0.2, 0, d / 2 + 0.005, 0.8, Math.min(1.8, wallH - 0.05), 0.02, shade(c, -0.2));
      g.box(w * 0.25, wallH * 0.45, d / 2 + 0.005, 0.6, 0.45, 0.02, GLASS());
      const rise = h - wallH;
      const half = d / 2 + 0.1;
      const len = Math.hypot(half, rise);
      const ang = Math.atan2(rise, half);
      for (const s of [-1, 1]) {
        const r = g.box(0, 0, 0, w + 0.2, 0.04, len, '#5f6763');
        r.position.set(0, wallH + rise / 2, (s * half) / 2);
        r.rotation.x = s * ang;
      }
      const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat(c));
        (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
        m.rotation.y = Math.PI / 2;
        m.position.set((s * w) / 2, wallH, 0);
        g.g.add(m);
      }
    } },
  { key: 'greenhouse', label: 'Greenhouse', cat: 'Garden', w: 1.9, d: 2.5, h: 2.1, color: '#a9b4b8', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h * 0.75, d, mat('#d6eef5', { opacity: 0.3, rough: 0.05 }));
      g.box(0, 0, 0, w, 0.15, d, c);
      g.box(0, h * 0.75, 0, w * 0.6, h * 0.25, d, mat('#d6eef5', { opacity: 0.3, rough: 0.05 }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box((sx * w) / 2, 0, (sz * d) / 2, 0.04, h * 0.75, 0.04, c);
    } },
  { key: 'gardentable', label: 'Garden table', cat: 'Garden', w: 1.2, d: 1.2, h: 0.72, color: '#6d6d6d', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.03, 0, w / 2, w / 2, 0.03, c, 32).scale.z = d / w;
      g.legs(w * 0.7, d * 0.7, h - 0.03, 0.03, shade(c, -0.3));
    } },
  { key: 'gardenchair', label: 'Garden chair', cat: 'Garden', w: 0.6, d: 0.6, h: 0.85, color: '#6d6d6d', surface: 'metal', build: chair },
  { key: 'bench', label: 'Garden bench', cat: 'Garden', w: 1.5, d: 0.6, h: 0.85, color: WOOD, surface: 'wood', build: chair },
  { key: 'lounger', label: 'Sun lounger', cat: 'Garden', w: 0.7, d: 1.95, h: 0.8, color: '#e7e2d6', surface: 'fabric', build: (g, w, d, h, c) => {
      g.legs(w, d, 0.3, 0.04, DARK);
      g.box(0, 0.3, 0.25, w, 0.06, d - 0.5, c);
      const back = g.box(0, 0, 0, w, 0.06, 0.65, c);
      back.position.set(0, 0.55, -d / 2 + 0.33);
      back.rotation.x = 0.9;
    } },
  { key: 'parasol', label: 'Parasol', cat: 'Garden', w: 2.7, d: 2.7, h: 2.4, color: '#e8dcc0', surface: 'fabric', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.25, 0.25, 0.05, DARK);
      g.cyl(0, 0, 0, 0.02, 0.02, h, '#cccccc', 8);
      const top = g.cyl(0, h - 0.5, 0, 0.05, w / 2, 0.45, mat(c), 8);
      top.scale.z = d / w;
      (top.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    } },
  { key: 'bbq', label: 'BBQ', cat: 'Garden', w: 1.2, d: 0.6, h: 1.15, color: '#262626', surface: 'metal', build: (g, w, d, h, c) => {
      g.legs(w * 0.6, d, 0.75, 0.04, DARK);
      g.box(0, 0.75, 0, w * 0.6, 0.25, d, c);
      g.box(0, 0.88, 0, w * 0.6, 0.27, d, c);
      g.box(-w * 0.4, 0.75, 0, w * 0.2, 0.04, d, '#555555');
      g.box(w * 0.4, 0.75, 0, w * 0.2, 0.04, d, '#555555');
    } },
  { key: 'raisedbed', label: 'Raised bed', cat: 'Garden', w: 2.0, d: 1.0, h: 0.4, color: WOOD, surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c);
      g.box(0, h - 0.04, 0, w - 0.08, 0.045, d - 0.08, '#4a3626');
      for (let i = 0; i < Math.floor(w / 0.35); i++) g.sphere(-w / 2 + 0.2 + i * 0.35, h, (i % 2 ? 0.15 : -0.15) * d, 0.13, 0.12, 0.13, LEAF);
    } },
  { key: 'planter', label: 'Planter', cat: 'Garden', w: 0.5, d: 0.5, h: 0.9, color: '#8c8c88', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h * 0.5, d, c);
      g.sphere(0, h * 0.45, 0, w * 0.45, h * 0.27, d * 0.45, LEAF);
    } },
  { key: 'tree', label: 'Tree', cat: 'Garden', w: 2.5, d: 2.5, h: 4.5, color: '#4e7f38', build: tree },
  { key: 'shrub', label: 'Shrub', cat: 'Garden', w: 1.0, d: 1.0, h: 1.0, color: '#4f8a3c', build: (g, w, d, h, c) => g.sphere(0, 0, 0, w / 2, h / 2, d / 2, c) },
  { key: 'hedge', label: 'Hedge', cat: 'Garden', w: 3.0, d: 0.6, h: 1.5, color: '#3f6f31', build: (g, w, d, h, c) => g.box(0, 0, 0, w, h, d, c) },
  { key: 'flowerbed', label: 'Flower bed', cat: 'Garden', w: 3.0, d: 0.8, h: 0.35, color: '#5b3f2a', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, 0.03, d, c).castShadow = false;
      const cols = ['#d96c8a', '#e6c84f', '#8f6bd1', '#ffffff', '#e5763e'];
      for (let i = 0; i < Math.floor(w / 0.3); i++) {
        g.sphere(-w / 2 + 0.15 + i * 0.3, 0.03, ((i * 37) % 5 - 2) * d * 0.08, 0.14, h / 2, 0.14, i % 2 ? LEAF : cols[i % cols.length]);
      }
    } },
  { key: 'decking', label: 'Decking', cat: 'Garden', w: 3.0, d: 3.0, h: 0.15, color: '#a07a52', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h - 0.03, d, shade(c, -0.3)).castShadow = false;
      for (let x = -w / 2 + 0.07; x < w / 2; x += 0.145) g.box(x, h - 0.03, 0, 0.135, 0.03, d, c).castShadow = false;
    } },
  { key: 'paving', label: 'Paving area', cat: 'Garden', w: 3.0, d: 2.0, h: 0.04, color: '#c4bcac', surface: 'paving', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'gravel', label: 'Gravel area', cat: 'Garden', w: 2.0, d: 2.0, h: 0.03, color: '#bfb5a2', surface: 'gravel', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'lawnpatch', label: 'Lawn / turf', cat: 'Garden', w: 3.0, d: 3.0, h: 0.03, color: '#6aa155', surface: 'grass', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'sleeper', label: 'Railway sleeper', cat: 'Garden', w: 1.2, d: 0.25, h: 0.12, color: '#4b3d31', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.95 })).castShadow = false;
      g.box(-w * 0.2, h, 0, w * 0.3, 0.003, 0.01, shade(c, -0.35)).castShadow = false;
    } },
  { key: 'firepit', label: 'Fire pit bowl', cat: 'Garden', w: 0.8, d: 0.8, h: 0.5, color: '#3d2e26', surface: 'metal', build: (g, w, d, h, c) => {
      const legH = h * 0.4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = g.box(Math.cos(a) * w * 0.3, 0, Math.sin(a) * d * 0.3, 0.025, legH + 0.05, 0.025, '#1c1c1c');
        leg.rotation.z = Math.cos(a) * 0.25;
        leg.rotation.x = -Math.sin(a) * 0.25;
      }
      g.cyl(0, legH, 0, w * 0.36, w * 0.36, 0.02, '#1c1c1c', 32);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(c, { rough: 0.7, metal: 0.4 }));
      (bowl.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      bowl.scale.set(w / 2, h - legH, d / 2);
      bowl.position.y = h;
      bowl.castShadow = true;
      g.g.add(bowl);
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16), mat('#1c1c1c'));
        ring.position.set(sx * (w / 2 + 0.03), h - 0.06, 0);
        ring.rotation.y = Math.PI / 2;
        g.g.add(ring);
      }
    } },
  { key: 'fence', label: 'Fence panel', cat: 'Garden', w: 1.83, d: 0.1, h: 1.8, color: '#7a5a3a', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, 0.03, c);
      g.box(-w / 2, 0, 0, 0.1, h + 0.05, 0.1, shade(c, -0.2));
      g.box(w / 2, 0, 0, 0.1, h + 0.05, 0.1, shade(c, -0.2));
    } },
  { key: 'pergola', label: 'Pergola', cat: 'Garden', w: 3.0, d: 3.0, h: 2.4, color: '#8d6b48', surface: 'wood', build: (g, w, d, h, c) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.12, h, 0.12, c);
      for (const sz of [-1, 1]) g.box(0, h - 0.15, sz * (d / 2 - 0.06), w + 0.3, 0.15, 0.06, c);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.4) g.box(x, h, 0, 0.05, 0.12, d + 0.3, c);
    } },
  { key: 'trampoline', label: 'Trampoline', cat: 'Garden', w: 3.05, d: 3.05, h: 2.5, color: '#1f2d3d', build: (g, w, d, h, c) => {
      g.cyl(0, 0.8, 0, w / 2, w / 2, 0.05, '#2b6cb0', 36);
      g.cyl(0, 0.82, 0, w / 2 - 0.15, w / 2 - 0.15, 0.04, c, 36);
      g.cyl(0, 0.85, 0, w / 2, w / 2, h - 0.85, mat('#111111', { opacity: 0.15 }), 36);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.box((Math.cos(a) * w) / 2, 0, (Math.sin(a) * d) / 2, 0.04, h, 0.04, '#666666');
      }
    } },
  { key: 'hottub', label: 'Hot tub', cat: 'Garden', w: 2.0, d: 2.0, h: 0.9, color: '#4a3b30', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c);
      g.box(0, h - 0.06, 0, w - 0.2, 0.065, d - 0.2, '#5fb0c9');
    } },
  { key: 'washingline', label: 'Rotary washing line', cat: 'Garden', w: 2.6, d: 2.6, h: 1.9, color: '#cfd4d8', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.02, 0.02, h, c, 8);
      for (let i = 0; i < 4; i++) {
        const arm = g.box(0, 0, 0, w, 0.02, 0.02, c);
        arm.position.y = h - 0.05;
        arm.rotation.y = (i * Math.PI) / 4;
      }
    } },
  { key: 'playhouse', label: 'Playhouse', cat: 'Garden', w: 1.5, d: 1.2, h: 1.6, color: '#d4b483', surface: 'wood', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h * 0.7, d, c);
      g.box(0, 0, d / 2 + 0.005, 0.5, 0.9, 0.02, '#a05a4a');
      const roof = g.box(0, 0, 0, w + 0.2, 0.05, d + 0.2, '#a05a4a');
      roof.position.y = h * 0.85;
    } },

  // ---------- Other ----------
  { key: 'box', label: 'Box (any size)', cat: 'Other', w: 1.0, d: 0.5, h: 1.0, color: '#b0a89c', build: (g, w, d, h, c) => g.box(0, 0, 0, w, h, d, c) },
  { key: 'cylinder', label: 'Round object', cat: 'Other', w: 0.6, d: 0.6, h: 0.8, color: '#b0a89c', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, h, c, 32).scale.z = d / w;
    } },
  { key: 'person', label: 'Person (for scale)', cat: 'Other', w: 0.5, d: 0.3, h: 1.75, color: '#3a6ea5', build: (g, w, d, h, c) => {
      const s = h / 1.75;
      g.box(-0.1 * s, 0, 0, 0.14 * s, 0.85 * s, 0.16 * s, '#2d3748');
      g.box(0.1 * s, 0, 0, 0.14 * s, 0.85 * s, 0.16 * s, '#2d3748');
      g.box(0, 0.85 * s, 0, 0.44 * s, 0.6 * s, 0.24 * s, c);
      g.sphere(0, 1.47 * s, 0, 0.11 * s, 0.14 * s, 0.12 * s, '#d9b08c');
    } },
  { key: 'xmastree', label: 'Christmas tree', cat: 'Other', w: 1.0, d: 1.0, h: 1.9, color: '#2a4a2c', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.17, w * 0.2, 0.2, mat('#2d3b2e', { kind: 'plastic' }));
      g.cyl(0, 0.15, 0, 0.03, 0.04, h * 0.9, mat('#4a3628', { kind: 'wood' }), 8);
      const tiers = 9;
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers;
        const y = 0.3 + t * (h - 0.45);
        const r = (w / 2) * (1 - t * 0.92);
        const cone = g.cyl(0, y, 0, 0.01, r, (h - 0.3) * 0.2, mat(shade(c, (i % 3) * 0.04 - 0.04), { kind: 'fabric' }), 9);
        cone.rotation.y = i * 0.7;
        cone.scale.z = d / w;
      }
      // fairy lights
      const bulb = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 2 });
      for (let i = 0; i < 46; i++) {
        const t = (i * 0.618) % 1;
        const y = 0.35 + t * (h - 0.55);
        const r = (w / 2) * (1 - (y - 0.3) / (h - 0.45) * 0.92) * 0.85;
        const a = i * 2.4;
        g.sphere(Math.cos(a) * r, y, Math.sin(a) * r * (d / w), 0.012, 0.012, 0.012, bulb).castShadow = false;
      }
      g.cyl(0, h - 0.08, 0, 0.0, 0.05, 0.1, mat('#c9a227', { kind: 'metal' }), 5);
    } },
  { key: 'pet', label: 'Dog bed', cat: 'Other', w: 0.8, d: 0.6, h: 0.2, color: '#8c6d5a', surface: 'fabric', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, h, c, 24).scale.z = d / w;
      g.cyl(0, 0.02, 0, w / 2 - 0.08, w / 2 - 0.08, h - 0.04, shade(c, 0.3), 24).scale.z = d / w;
    } },
];

export const byKey = new Map(catalogue.map((c) => [c.key, c]));
export const categories: Category[] = ['Living', 'Dining', 'Bedroom', 'Kitchen', 'Bathroom', 'Office', 'Garden', 'Other'];

/** Build the mesh group for an item; origin at the centre of its footprint on the floor.
 *  With useDefaults, any size or colour left as 0 / '' comes from the catalogue. */
export function buildItemGroup(type: string, w: number, d: number, h: number, color: string, useDefaults = false, surface?: string): THREE.Group {
  const g = new THREE.Group();
  const entry = byKey.get(type) ?? byKey.get('box')!;
  if (useDefaults) {
    w ||= entry.w;
    d ||= entry.d;
    h ||= entry.h;
    color ||= entry.color;
  }
  const chosen = SURFACE_LABELS.find(([k]) => k === surface)?.[0];
  const kind: Surface = chosen ?? entry.surface ?? 'plain';
  entry.build(new Builder(g, kind), w, d, h, color);
  g.userData.elev = entry.elev ?? 0;
  return g;
}
