import * as THREE from 'three';

// Simple, recognisable furniture built from boxes and cylinders, so every
// piece can be resized to the exact measurements of what you own or want.

export type Category = 'Living' | 'Dining' | 'Bedroom' | 'Kitchen' | 'Bathroom' | 'Office' | 'Garden' | 'Other';

export interface CatalogueEntry {
  key: string;
  label: string;
  cat: Category;
  w: number;
  d: number;
  h: number;
  elev?: number;
  color: string;
  build: (g: Builder, w: number, d: number, h: number, c: string) => void;
}

const mats = new Map<string, THREE.Material>();
export function mat(color: string, opts: { opacity?: number; rough?: number; metal?: number } = {}): THREE.Material {
  const key = `${color}|${opts.opacity ?? 1}|${opts.rough ?? 0.85}|${opts.metal ?? 0}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.85,
      metalness: opts.metal ?? 0,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
      depthWrite: (opts.opacity ?? 1) >= 1,
    });
    mats.set(key, m);
  }
  return m;
}

export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  if (f < 0) c.multiplyScalar(1 + f);
  else c.lerp(new THREE.Color('#ffffff'), f);
  return '#' + c.getHexString();
}

/** Helper that adds primitives to a group. Positions are the centre of the shape; y is the bottom. */
export class Builder {
  constructor(public g: THREE.Group) {}
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string | THREE.Material) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.005), Math.max(h, 0.005), Math.max(d, 0.005)), typeof color === 'string' ? mat(color) : color);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  cyl(x: number, y: number, z: number, rTop: number, rBot: number, h: number, color: string | THREE.Material, seg = 24) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), typeof color === 'string' ? mat(color) : color);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  sphere(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string | THREE.Material) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), typeof color === 'string' ? mat(color) : color);
    m.scale.set(rx, ry, rz);
    m.position.set(x, y + ry, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  legs(w: number, d: number, h: number, t: number, color: string, inset = 0.03) {
    const x = w / 2 - t / 2 - inset;
    const z = d / 2 - t / 2 - inset;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(sx * x, 0, sz * z, t, h, t, color);
  }
}

const GLASS = () => mat('#bfe3f2', { opacity: 0.35, rough: 0.1 });
const DARK = '#2b2b2b';
const WHITE = '#f4f4f2';
const STEEL = '#b9bec3';
const WOOD = '#9a7350';
const LEAF = '#4f8a3c';

function sofa(g: Builder, w: number, d: number, h: number, c: string) {
  const arm = Math.min(0.22, w * 0.12);
  const seatH = Math.min(0.45, h * 0.55);
  g.box(0, 0, 0, w, 0.12, d, shade(c, -0.35)); // plinth
  g.box(0, 0.12, 0.05, w - 2 * arm, seatH - 0.12, d - 0.2, c); // seat
  g.box(0, 0.12, -d / 2 + 0.1, w, h - 0.12, 0.2, shade(c, -0.08)); // back
  g.box(-w / 2 + arm / 2, 0.12, 0, arm, Math.min(h, seatH + 0.2) - 0.12, d, shade(c, -0.12));
  g.box(w / 2 - arm / 2, 0.12, 0, arm, Math.min(h, seatH + 0.2) - 0.12, d, shade(c, -0.12));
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
  const frameH = 0.3;
  g.box(0, 0, 0.02, w, frameH, d - 0.04, c);
  g.box(0, frameH, 0.04, w - 0.06, 0.22, d - 0.12, WHITE); // mattress
  g.box(0, 0, -d / 2 + 0.04, w, Math.max(h, frameH + 0.4), 0.08, shade(c, -0.15)); // headboard
  const pillows = w > 1.2 ? 2 : 1;
  const pw = (w - 0.2) / pillows - 0.05;
  for (let i = 0; i < pillows; i++) {
    const x = -w / 2 + 0.1 + pw / 2 + i * (pw + 0.05) + 0.025;
    g.box(x, frameH + 0.22, -d / 2 + 0.3, pw, 0.12, 0.38, '#ffffff');
  }
  g.box(0, frameH + 0.22, 0.25, w - 0.04, 0.05, d * 0.55, shade(c, 0.45)); // duvet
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
  g.box(0, 0, 0, w, h, d, c);
  const n = Math.max(2, Math.round(h / 0.22));
  for (let i = 1; i < n; i++) g.box(0, (h / n) * i, d / 2, w - 0.04, 0.008, 0.006, shade(c, -0.35));
  for (let i = 0; i < n; i++) g.box(0, (h / n) * (i + 0.5), d / 2 + 0.01, Math.min(0.2, w * 0.3), 0.015, 0.02, STEEL);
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
  cabinet(new Builder(subGroup(g, 0, 0.1, -0.02)), w - 0.01, d - 0.05, h - 0.14, c, Math.max(1, Math.round(w / 0.5)), '#1f1f1f');
  g.box(0, h - 0.04, 0, w, 0.04, d, '#e4e2dd'); // worktop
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
  { key: 'sofa3', label: '3-seat sofa', cat: 'Living', w: 2.1, d: 0.92, h: 0.85, color: '#6c7a89', build: sofa },
  { key: 'sofa2', label: '2-seat sofa', cat: 'Living', w: 1.6, d: 0.9, h: 0.85, color: '#6c7a89', build: sofa },
  { key: 'corner', label: 'Corner sofa', cat: 'Living', w: 2.5, d: 1.7, h: 0.85, color: '#8a8f94', build: (g, w, d, h, c) => {
      sofa(new Builder(subGroup(g, 0, 0, -d / 2 + 0.46)), w, 0.92, h, c);
      const s = subGroup(g, w / 2 - 0.46, 0, 0.46);
      s.rotation.y = Math.PI / 2;
      sofa(new Builder(s), d - 0.92, 0.92, h, c);
    } },
  { key: 'armchair', label: 'Armchair', cat: 'Living', w: 0.85, d: 0.85, h: 0.9, color: '#a0785a', build: sofa },
  { key: 'footstool', label: 'Footstool', cat: 'Living', w: 0.7, d: 0.5, h: 0.42, color: '#a0785a', build: (g, w, d, h, c) => g.box(0, 0, 0, w, h, d, c) },
  { key: 'coffee', label: 'Coffee table', cat: 'Living', w: 1.1, d: 0.6, h: 0.42, color: '#8b6a4b', build: table },
  { key: 'side', label: 'Side table', cat: 'Living', w: 0.45, d: 0.45, h: 0.55, color: '#8b6a4b', build: table },
  { key: 'tvunit', label: 'TV unit', cat: 'Living', w: 1.6, d: 0.42, h: 0.5, color: '#3d3d3d', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, 3) },
  { key: 'tv', label: 'TV (55")', cat: 'Living', w: 1.23, d: 0.25, h: 0.78, elev: 0.5, color: '#151515', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w * 0.35, 0.02, d, c);
      g.box(0, 0.02, 0, 0.05, 0.06, 0.04, c);
      g.box(0, 0.06, 0, w, h - 0.06, 0.04, c);
      g.box(0, 0.08, 0.021, w - 0.03, h - 0.1, 0.002, '#22303a');
    } },
  { key: 'rug', label: 'Rug', cat: 'Living', w: 2.0, d: 1.4, h: 0.015, color: '#b9a48a', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
      g.box(0, 0.001, 0, w - 0.16, h, d - 0.16, shade(c, -0.12)).castShadow = false;
    } },
  { key: 'floorlamp', label: 'Floor lamp', cat: 'Living', w: 0.4, d: 0.4, h: 1.6, color: '#efe6d2', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.4, w * 0.45, 0.03, DARK);
      g.cyl(0, 0.03, 0, 0.012, 0.012, h - 0.3, DARK, 8);
      g.cyl(0, h - 0.3, 0, w * 0.35, w / 2, 0.3, mat(c, { opacity: 0.9 }));
    } },
  { key: 'bookcase', label: 'Bookcase', cat: 'Living', w: 0.8, d: 0.3, h: 1.8, color: '#c8b08e', build: shelves },
  { key: 'sideboard', label: 'Sideboard', cat: 'Living', w: 1.5, d: 0.45, h: 0.8, color: '#8b6a4b', build: (g, w, d, h, c) => {
      g.legs(w, d, 0.12, 0.04, shade(c, -0.3));
      cabinet(new Builder(subGroup(g, 0, 0.12, 0)), w, d, h - 0.12, c, 3);
    } },
  { key: 'plant', label: 'House plant', cat: 'Living', w: 0.45, d: 0.45, h: 1.1, color: LEAF, build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.32, w * 0.25, h * 0.28, '#d9d2c5');
      g.sphere(0, h * 0.25, 0, w / 2, (h * 0.75) / 2, d / 2, c);
    } },
  { key: 'radiator', label: 'Radiator', cat: 'Living', w: 1.0, d: 0.1, h: 0.6, elev: 0.15, color: WHITE, build: (g, w, d, h, c) => {
      for (let x = -w / 2 + 0.03; x < w / 2; x += 0.06) g.box(x, 0, 0, 0.045, h, d, c);
    } },

  // ---------- Dining ----------
  { key: 'dining', label: 'Dining table', cat: 'Dining', w: 1.6, d: 0.9, h: 0.75, color: '#a8825c', build: table },
  { key: 'roundtable', label: 'Round table', cat: 'Dining', w: 1.1, d: 1.1, h: 0.75, color: '#a8825c', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.035, 0, w / 2, w / 2, 0.035, c, 40).scale.z = d / w;
      g.cyl(0, 0.03, 0, 0.05, 0.05, h - 0.065, shade(c, -0.25), 12);
      g.cyl(0, 0, 0, w * 0.25, w * 0.25, 0.03, shade(c, -0.25), 24);
    } },
  { key: 'chair', label: 'Dining chair', cat: 'Dining', w: 0.45, d: 0.5, h: 0.9, color: '#6f5440', build: chair },
  { key: 'stool', label: 'Bar stool', cat: 'Dining', w: 0.4, d: 0.4, h: 0.75, color: '#3d3d3d', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.05, 0, w / 2, w / 2, 0.05, c);
      g.cyl(0, 0, 0, 0.02, 0.02, h - 0.05, STEEL, 8);
      g.cyl(0, 0, 0, w * 0.4, w * 0.4, 0.02, STEEL);
    } },

  // ---------- Bedroom ----------
  { key: 'double', label: 'Double bed', cat: 'Bedroom', w: 1.4, d: 2.0, h: 1.0, color: '#9c8a7a', build: bed },
  { key: 'king', label: 'King bed', cat: 'Bedroom', w: 1.6, d: 2.1, h: 1.1, color: '#9c8a7a', build: bed },
  { key: 'single', label: 'Single bed', cat: 'Bedroom', w: 0.95, d: 2.0, h: 0.9, color: '#9c8a7a', build: bed },
  { key: 'cot', label: 'Cot', cat: 'Bedroom', w: 0.7, d: 1.3, h: 0.95, color: WHITE, build: (g, w, d, h, c) => {
      g.box(0, 0.3, 0, w - 0.04, 0.1, d - 0.04, '#ffffff');
      for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, mat(c, { opacity: 0.85 }));
      for (const sz of [-1, 1]) g.box(0, 0, sz * (d / 2 - 0.02), w, h, 0.04, c);
    } },
  { key: 'wardrobe', label: 'Wardrobe', cat: 'Bedroom', w: 1.0, d: 0.6, h: 2.0, color: '#e8e2d8', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, Math.max(2, Math.round(w / 0.5))) },
  { key: 'drawers', label: 'Chest of drawers', cat: 'Bedroom', w: 0.8, d: 0.45, h: 0.9, color: '#e8e2d8', build: drawers },
  { key: 'bedside', label: 'Bedside table', cat: 'Bedroom', w: 0.45, d: 0.4, h: 0.55, color: '#e8e2d8', build: drawers },
  { key: 'dressing', label: 'Dressing table', cat: 'Bedroom', w: 1.0, d: 0.45, h: 0.76, color: '#e8e2d8', build: (g, w, d, h, c) => {
      table(g, w, d, h, c);
      g.box(0, h, -d / 2 + 0.03, w * 0.6, 0.7, 0.03, mat('#cfe6ee', { rough: 0.05, metal: 0.6 }));
    } },

  // ---------- Kitchen ----------
  { key: 'base', label: 'Base unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', build: kitchenBase },
  { key: 'wallunit', label: 'Wall unit', cat: 'Kitchen', w: 0.6, d: 0.32, h: 0.72, elev: 1.45, color: '#dfe3e6', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, Math.max(1, Math.round(w / 0.5)), '#1f1f1f') },
  { key: 'tall', label: 'Tall unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 2.17, color: '#dfe3e6', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h * 0.62, c, 1, '#1f1f1f');
      cabinet(new Builder(subGroup(g, 0, h * 0.62 + 0.01, 0)), w, d, h * 0.38 - 0.01, c, 1, '#1f1f1f');
    } },
  { key: 'splashback', label: 'Splashback', cat: 'Kitchen', w: 0.6, d: 0.01, h: 0.55, color: '#c7cbce', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { rough: 0.35, metal: 0.15 }));
    } },
  { key: 'sink', label: 'Sink unit', cat: 'Kitchen', w: 1.0, d: 0.6, h: 0.91, color: '#dfe3e6', build: (g, w, d, h, c) => {
      kitchenBase(g, w, d, h, c);
      g.box(-w * 0.15, h - 0.035, 0.02, w * 0.45, 0.04, d * 0.6, mat(STEEL, { rough: 0.3, metal: 0.7 }));
      g.cyl(-w * 0.15, h, -d / 2 + 0.08, 0.015, 0.015, 0.3, mat(STEEL, { rough: 0.3, metal: 0.7 }), 8);
    } },
  { key: 'hob', label: 'Oven & hob', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', build: (g, w, d, h, c) => {
      kitchenBase(g, w, d, h, c);
      g.box(0, 0.2, d / 2 - 0.02, w - 0.06, 0.5, 0.03, DARK);
      g.box(0, h, 0, w - 0.06, 0.006, d - 0.1, '#111111');
    } },
  { key: 'fridge', label: 'Fridge freezer', cat: 'Kitchen', w: 0.6, d: 0.65, h: 1.8, color: '#e9ecee', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.4 }));
      g.box(0, h * 0.62, d / 2, w, 0.008, 0.006, '#9aa0a6');
      g.box(w / 2 - 0.06, h * 0.68, d / 2 + 0.015, 0.02, 0.3, 0.03, STEEL);
      g.box(w / 2 - 0.06, h * 0.35, d / 2 + 0.015, 0.02, 0.3, 0.03, STEEL);
    } },
  { key: 'washer', label: 'Washing machine', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.85, color: '#f2f2f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.4 }));
      const door = g.cyl(0, h * 0.25, d / 2, w * 0.3, w * 0.3, 0.03, mat('#9fb3bf', { rough: 0.2, opacity: 0.8 }));
      door.rotation.x = Math.PI / 2;
      door.position.y = h * 0.42;
    } },
  { key: 'island', label: 'Kitchen island', cat: 'Kitchen', w: 1.6, d: 0.9, h: 0.91, color: '#4c5a67', build: kitchenBase },
  { key: 'bin', label: 'Kitchen bin', cat: 'Kitchen', w: 0.35, d: 0.3, h: 0.7, color: STEEL, build: (g, w, d, h, c) => g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.3, metal: 0.6 })) },

  // ---------- Bathroom ----------
  { key: 'toilet', label: 'Toilet', cat: 'Bathroom', w: 0.38, d: 0.68, h: 0.8, color: '#ffffff', build: (g, w, d, h, c) => {
      g.box(0, 0, -d / 2 + 0.09, w, h, 0.18, c);
      const bowl = g.cyl(0, 0, 0.08, w / 2, w * 0.38, 0.4, c);
      bowl.scale.z = 1.35;
      g.box(0, 0.4, 0.06, w * 0.95, 0.03, d - 0.22, '#f4f4f4');
    } },
  { key: 'basin', label: 'Basin', cat: 'Bathroom', w: 0.55, d: 0.45, h: 0.85, color: '#ffffff', build: (g, w, d, h, c) => {
      g.cyl(0, 0, -d * 0.15, 0.09, 0.11, h - 0.15, c, 16);
      g.box(0, h - 0.15, 0, w, 0.15, d, c);
      g.cyl(0, h - 0.005, -d / 2 + 0.06, 0.012, 0.012, 0.15, mat(STEEL, { rough: 0.3, metal: 0.7 }), 8);
    } },
  { key: 'vanity', label: 'Vanity unit', cat: 'Bathroom', w: 0.6, d: 0.45, h: 0.85, color: '#7d8b8e', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h - 0.12, c, 2);
      g.box(0, h - 0.12, 0, w, 0.12, d, '#ffffff');
    } },
  { key: 'bath', label: 'Bath', cat: 'Bathroom', w: 1.7, d: 0.7, h: 0.55, color: '#ffffff', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c);
      g.box(0, h - 0.002, 0, w - 0.12, 0.004, d - 0.12, '#dfe8ec');
    } },
  { key: 'shower', label: 'Shower', cat: 'Bathroom', w: 0.9, d: 0.9, h: 2.0, color: '#ffffff', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, 0.05, d, c);
      g.box(0, 0.05, d / 2 - 0.005, w, h - 0.05, 0.01, GLASS());
      g.box(w / 2 - 0.005, 0.05, 0, 0.01, h - 0.05, d, GLASS());
      g.cyl(-w / 2 + 0.15, h - 0.25, -d / 2 + 0.15, 0.1, 0.1, 0.02, STEEL);
    } },
  { key: 'bathscreen', label: 'Shower screen', cat: 'Bathroom', w: 0.8, d: 0.02, h: 1.4, elev: 0.55, color: '#bfe3f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { opacity: 0.3, rough: 0.05 }));
      g.box(0, h - 0.02, 0, w, 0.02, 0.02, STEEL);
    } },
  { key: 'tiles', label: 'Wall tiles', cat: 'Bathroom', w: 1.7, d: 0.01, h: 2.0, color: '#f4f4f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { rough: 0.3 }));
      for (let y = 0.3; y < h; y += 0.3) g.box(0, y, 0.003, w, 0.004, Math.max(d, 0.01), '#dcdcd8');
    } },
  { key: 'towelrail', label: 'Towel radiator', cat: 'Bathroom', w: 0.5, d: 0.08, h: 1.0, elev: 0.2, color: '#c8ccd0', build: (g, w, d, h, c) => {
      g.box(-w / 2 + 0.015, 0, 0, 0.03, h, 0.03, c);
      g.box(w / 2 - 0.015, 0, 0, 0.03, h, 0.03, c);
      for (let y = 0.05; y < h; y += 0.08) g.box(0, y, 0, w, 0.02, 0.02, c);
    } },

  // ---------- Office ----------
  { key: 'desk', label: 'Desk', cat: 'Office', w: 1.2, d: 0.6, h: 0.74, color: '#d6c3a5', build: table },
  { key: 'officechair', label: 'Office chair', cat: 'Office', w: 0.6, d: 0.6, h: 1.1, color: '#2f3640', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, 0.05, DARK, 5);
      g.cyl(0, 0.05, 0, 0.03, 0.03, 0.4, STEEL, 8);
      g.box(0, 0.45, 0, w * 0.85, 0.08, d * 0.8, c);
      g.box(0, 0.55, -d * 0.38, w * 0.8, h - 0.55, 0.06, c);
    } },
  { key: 'monitor', label: 'Monitor', cat: 'Office', w: 0.62, d: 0.2, h: 0.5, elev: 0.74, color: '#151515', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w * 0.35, 0.02, d, c);
      g.box(0, 0.02, 0, 0.04, 0.12, 0.03, c);
      g.box(0, 0.12, 0, w, h - 0.12, 0.03, c);
    } },
  { key: 'kneelchair', label: 'Kneeling chair', cat: 'Office', w: 0.5, d: 0.75, h: 0.55, color: '#d9c9b0', build: (g, w, d, h, c) => {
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
  { key: 'filing', label: 'Filing cabinet', cat: 'Office', w: 0.47, d: 0.6, h: 0.72, color: '#8a9399', build: drawers },

  // ---------- Garden ----------
  { key: 'shed', label: 'Shed', cat: 'Garden', w: 2.4, d: 1.8, h: 2.2, color: '#7b5a3c', build: (g, w, d, h, c) => {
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
  { key: 'gardentable', label: 'Garden table', cat: 'Garden', w: 1.2, d: 1.2, h: 0.72, color: '#6d6d6d', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.03, 0, w / 2, w / 2, 0.03, c, 32).scale.z = d / w;
      g.legs(w * 0.7, d * 0.7, h - 0.03, 0.03, shade(c, -0.3));
    } },
  { key: 'gardenchair', label: 'Garden chair', cat: 'Garden', w: 0.6, d: 0.6, h: 0.85, color: '#6d6d6d', build: chair },
  { key: 'bench', label: 'Garden bench', cat: 'Garden', w: 1.5, d: 0.6, h: 0.85, color: WOOD, build: chair },
  { key: 'lounger', label: 'Sun lounger', cat: 'Garden', w: 0.7, d: 1.95, h: 0.8, color: '#e7e2d6', build: (g, w, d, h, c) => {
      g.legs(w, d, 0.3, 0.04, DARK);
      g.box(0, 0.3, 0.25, w, 0.06, d - 0.5, c);
      const back = g.box(0, 0, 0, w, 0.06, 0.65, c);
      back.position.set(0, 0.55, -d / 2 + 0.33);
      back.rotation.x = 0.9;
    } },
  { key: 'parasol', label: 'Parasol', cat: 'Garden', w: 2.7, d: 2.7, h: 2.4, color: '#e8dcc0', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.25, 0.25, 0.05, DARK);
      g.cyl(0, 0, 0, 0.02, 0.02, h, '#cccccc', 8);
      const top = g.cyl(0, h - 0.5, 0, 0.05, w / 2, 0.45, mat(c), 8);
      top.scale.z = d / w;
      (top.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    } },
  { key: 'bbq', label: 'BBQ', cat: 'Garden', w: 1.2, d: 0.6, h: 1.15, color: '#262626', build: (g, w, d, h, c) => {
      g.legs(w * 0.6, d, 0.75, 0.04, DARK);
      g.box(0, 0.75, 0, w * 0.6, 0.25, d, c);
      g.box(0, 0.88, 0, w * 0.6, 0.27, d, c);
      g.box(-w * 0.4, 0.75, 0, w * 0.2, 0.04, d, '#555555');
      g.box(w * 0.4, 0.75, 0, w * 0.2, 0.04, d, '#555555');
    } },
  { key: 'raisedbed', label: 'Raised bed', cat: 'Garden', w: 2.0, d: 1.0, h: 0.4, color: WOOD, build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c);
      g.box(0, h - 0.04, 0, w - 0.08, 0.045, d - 0.08, '#4a3626');
      for (let i = 0; i < Math.floor(w / 0.35); i++) g.sphere(-w / 2 + 0.2 + i * 0.35, h, (i % 2 ? 0.15 : -0.15) * d, 0.13, 0.12, 0.13, LEAF);
    } },
  { key: 'planter', label: 'Planter', cat: 'Garden', w: 0.5, d: 0.5, h: 0.9, color: '#8c8c88', build: (g, w, d, h, c) => {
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
  { key: 'decking', label: 'Decking', cat: 'Garden', w: 3.0, d: 3.0, h: 0.15, color: '#a07a52', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h - 0.03, d, shade(c, -0.3)).castShadow = false;
      for (let x = -w / 2 + 0.07; x < w / 2; x += 0.145) g.box(x, h - 0.03, 0, 0.135, 0.03, d, c).castShadow = false;
    } },
  { key: 'paving', label: 'Paving area', cat: 'Garden', w: 3.0, d: 2.0, h: 0.04, color: '#c4bcac', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'gravel', label: 'Gravel area', cat: 'Garden', w: 2.0, d: 2.0, h: 0.03, color: '#bfb5a2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'lawnpatch', label: 'Lawn / turf', cat: 'Garden', w: 3.0, d: 3.0, h: 0.03, color: '#6aa155', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, c).castShadow = false;
    } },
  { key: 'sleeper', label: 'Railway sleeper', cat: 'Garden', w: 1.2, d: 0.25, h: 0.12, color: '#4b3d31', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { rough: 0.95 })).castShadow = false;
      g.box(-w * 0.2, h, 0, w * 0.3, 0.003, 0.01, shade(c, -0.35)).castShadow = false;
    } },
  { key: 'firepit', label: 'Fire pit bowl', cat: 'Garden', w: 0.8, d: 0.8, h: 0.5, color: '#3d2e26', build: (g, w, d, h, c) => {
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
  { key: 'fence', label: 'Fence panel', cat: 'Garden', w: 1.83, d: 0.1, h: 1.8, color: '#7a5a3a', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, 0.03, c);
      g.box(-w / 2, 0, 0, 0.1, h + 0.05, 0.1, shade(c, -0.2));
      g.box(w / 2, 0, 0, 0.1, h + 0.05, 0.1, shade(c, -0.2));
    } },
  { key: 'pergola', label: 'Pergola', cat: 'Garden', w: 3.0, d: 3.0, h: 2.4, color: '#8d6b48', build: (g, w, d, h, c) => {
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
  { key: 'washingline', label: 'Rotary washing line', cat: 'Garden', w: 2.6, d: 2.6, h: 1.9, color: '#cfd4d8', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, 0.02, 0.02, h, c, 8);
      for (let i = 0; i < 4; i++) {
        const arm = g.box(0, 0, 0, w, 0.02, 0.02, c);
        arm.position.y = h - 0.05;
        arm.rotation.y = (i * Math.PI) / 4;
      }
    } },
  { key: 'playhouse', label: 'Playhouse', cat: 'Garden', w: 1.5, d: 1.2, h: 1.6, color: '#d4b483', build: (g, w, d, h, c) => {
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
  { key: 'xmastree', label: 'Christmas tree', cat: 'Other', w: 1.0, d: 1.0, h: 1.9, color: '#2f5a34', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.18, w * 0.22, 0.22, '#2d4a2f');
      for (let i = 0; i < 4; i++) {
        const y = 0.22 + i * (h - 0.22) * 0.22;
        const r = (w / 2) * (1 - i * 0.22);
        g.cyl(0, y, 0, 0.02, r, (h - 0.22) * 0.4, shade(c, i * 0.05), 14).scale.z = d / w;
      }
      g.cyl(0, h - 0.06, 0, 0.0, 0.05, 0.08, '#c9a227', 5);
    } },
  { key: 'pet', label: 'Dog bed', cat: 'Other', w: 0.8, d: 0.6, h: 0.2, color: '#8c6d5a', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, h, c, 24).scale.z = d / w;
      g.cyl(0, 0.02, 0, w / 2 - 0.08, w / 2 - 0.08, h - 0.04, shade(c, 0.3), 24).scale.z = d / w;
    } },
];

export const byKey = new Map(catalogue.map((c) => [c.key, c]));
export const categories: Category[] = ['Living', 'Dining', 'Bedroom', 'Kitchen', 'Bathroom', 'Office', 'Garden', 'Other'];

/** Build the mesh group for an item; origin at the centre of its footprint on the floor.
 *  With useDefaults, any size or colour left as 0 / '' comes from the catalogue. */
export function buildItemGroup(type: string, w: number, d: number, h: number, color: string, useDefaults = false): THREE.Group {
  const g = new THREE.Group();
  const entry = byKey.get(type) ?? byKey.get('box')!;
  if (useDefaults) {
    w ||= entry.w;
    d ||= entry.d;
    h ||= entry.h;
    color ||= entry.color;
  }
  entry.build(new Builder(g), w, d, h, color);
  g.userData.elev = entry.elev ?? 0;
  return g;
}
