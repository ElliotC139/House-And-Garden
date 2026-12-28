import * as THREE from 'three';
import * as M from './models';
import { Builder } from './builder';
import { mat, shade, type Surface } from '../scene/materials';
import { mergeMeshes } from '../scene/merge';

// The furniture catalogue. Pieces from our own house are modelled in models.ts; the rest are
// simple, recognisable shapes. Everything can be resized to exact measurements.

export type Category = 'Living' | 'Dining' | 'Bedroom' | 'Kitchen' | 'Bathroom' | 'Office' | 'Garden' | 'Other';

export const SURFACE_LABELS: [Surface, string][] = [
  ['wood', 'Wood'], ['rustic', 'Rustic wood'], ['velvet', 'Velvet'], ['fabric', 'Fabric'], ['terry', 'Fluffy fabric'], ['stripes', 'Pinstripe fabric'], ['ticking', 'Ticking stripe'], ['leather', 'Leather'], ['wicker', 'Wicker'], ['paint', 'Painted'],
  ['gloss', 'Gloss'], ['metal', 'Metal'], ['chrome', 'Chrome'], ['plastic', 'Plastic'], ['ceramic', 'Ceramic'], ['plain', 'Matt'],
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

const DARK = '#2b2b2b';
const WHITE = '#f4f4f2';
const STEEL = '#b9bec3';
const WOOD = '#9a7350';
const LEAF = '#4f8a3c';





function cabinet(g: Builder, w: number, d: number, h: number, c: string, doors = 2, handle = STEEL) {
  g.box(0, 0, 0, w, h, d, c);
  for (let i = 1; i < doors; i++) g.box(-w / 2 + (w / doors) * i, 0.05, d / 2, 0.008, h - 0.1, 0.006, shade(c, -0.35));
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + (w / doors) * (i + 0.5) + (i % 2 ? -1 : 1) * (w / doors) * 0.35;
    g.box(x, h * 0.5, d / 2 + 0.01, 0.015, Math.min(0.25, h * 0.3), 0.02, handle);
  }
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
  { key: 'sofa3', label: '3-seat sofa', cat: 'Living', w: 2.1, d: 0.92, h: 0.85, color: '#6c7a89', surface: 'velvet', build: M.sofa },
  { key: 'sofa2', label: '2-seat sofa', cat: 'Living', w: 1.6, d: 0.9, h: 0.85, color: '#6c7a89', surface: 'velvet', build: M.sofa },
  { key: 'corner', label: 'Corner sofa', cat: 'Living', w: 2.5, d: 1.7, h: 0.85, color: '#8a8f94', surface: 'velvet', build: (g, w, d, h, c) => {
      M.sofa(new Builder(subGroup(g, 0, 0, -d / 2 + 0.46), g.surface), w, 0.92, h, c);
      const s = subGroup(g, w / 2 - 0.46, 0, 0.46);
      s.rotation.y = Math.PI / 2;
      M.sofa(new Builder(s, g.surface), d - 0.92, 0.92, h, c);
    } },
  { key: 'armchair', label: 'Armchair', cat: 'Living', w: 0.85, d: 0.85, h: 0.9, color: '#a0785a', surface: 'velvet', build: M.sofa },
  { key: 'footstool', label: 'Footstool', cat: 'Living', w: 0.7, d: 0.5, h: 0.42, color: '#a0785a', surface: 'velvet', build: M.footstool },
  { key: 'coffee', label: 'Coffee table', cat: 'Living', w: 1.1, d: 0.6, h: 0.42, color: '#8b6a4b', surface: 'wood', build: M.table },
  { key: 'side', label: 'Side table', cat: 'Living', w: 0.45, d: 0.45, h: 0.55, color: '#8b6a4b', surface: 'wood', build: M.side },
  { key: 'tvunit', label: 'TV unit', cat: 'Living', w: 1.6, d: 0.42, h: 0.5, color: '#3d3d3d', surface: 'wood', build: M.tvunit },
  { key: 'tv', label: 'TV (55")', cat: 'Living', w: 1.23, d: 0.25, h: 0.78, elev: 0.5, color: '#151515', surface: 'plastic', build: M.tv },
  { key: 'rug', label: 'Rug', cat: 'Living', w: 2.0, d: 1.4, h: 0.015, color: '#b9a48a', surface: 'fabric', build: M.rug },
  { key: 'floorlamp', label: 'Floor lamp', cat: 'Living', w: 0.4, d: 0.4, h: 1.6, color: '#efe6d2', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.4, w * 0.45, 0.03, DARK);
      g.cyl(0, 0.03, 0, 0.012, 0.012, h - 0.3, DARK, 8);
      g.cyl(0, h - 0.3, 0, w * 0.35, w / 2, 0.3, mat(c, { opacity: 0.9 }));
    } },
  { key: 'bookcase', label: 'Bookcase', cat: 'Living', w: 0.8, d: 0.3, h: 1.8, color: '#c8b08e', surface: 'wood', build: M.bookcase },
  { key: 'sideboard', label: 'Sideboard', cat: 'Living', w: 1.5, d: 0.45, h: 0.8, color: '#8b6a4b', surface: 'wood', build: (g, w, d, h, c) => {
      g.legs(w, d, 0.12, 0.04, shade(c, -0.3));
      cabinet(new Builder(subGroup(g, 0, 0.12, 0), g.surface), w, d, h - 0.12, c, 3);
    } },
  { key: 'plant', label: 'House plant', cat: 'Living', w: 0.45, d: 0.45, h: 1.1, color: LEAF, build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w * 0.32, w * 0.25, h * 0.28, '#d9d2c5');
      g.sphere(0, h * 0.25, 0, w / 2, (h * 0.75) / 2, d / 2, c);
    } },
  { key: 'gallery', label: 'Picture frames (set of 6)', cat: 'Living', w: 1.05, d: 0.03, h: 0.8, elev: 1.25, color: '#1c1c1c', build: M.gallery },
  { key: 'picture', label: 'Framed picture', cat: 'Living', w: 0.6, d: 0.03, h: 0.8, elev: 1.3, color: '#151515', build: M.picture },
  { key: 'print_sea', label: 'Print: black and white sea', cat: 'Living', w: 0.45, d: 0.03, h: 0.55, elev: 1.4, color: '#151515', build: M.print_sea },
  { key: 'print_people', label: 'Print: figures', cat: 'Living', w: 0.3, d: 0.025, h: 0.38, elev: 1.2, color: '#151515', build: M.print_people },
  { key: 'print_disco', label: 'Print: Kitchen Disco', cat: 'Kitchen', w: 0.42, d: 0.025, h: 0.55, elev: 1.15, color: '#c9a961', build: M.print_disco },
  { key: 'print_redhair', label: 'Print: red-haired woman', cat: 'Bedroom', w: 0.5, d: 0.025, h: 0.7, elev: 0.55, color: '#a8d8c4', build: M.print_redhair },
  { key: 'print_shirt', label: 'Framed signed shirt', cat: 'Living', w: 0.65, d: 0.05, h: 0.85, elev: 1.3, color: '#121212', build: M.print_shirt },
  { key: 'tablelamp', label: 'Table lamp', cat: 'Living', w: 0.28, d: 0.28, h: 0.45, elev: 0.55, color: '#efe6d2', build: M.tablelamp },
  { key: 'tripodlamp', label: 'Tripod floor lamp', cat: 'Living', w: 0.5, d: 0.5, h: 1.55, color: '#efe6d2', build: M.tripodlamp },
  { key: 'trolley', label: 'Drinks trolley', cat: 'Dining', w: 0.45, d: 0.35, h: 0.8, color: '#1e1e1e', surface: 'metal', build: M.trolley },
  { key: 'recordplayer', label: 'Record player', cat: 'Living', w: 0.42, d: 0.35, h: 0.12, elev: 0.6, color: '#b08a5e', surface: 'wood', build: M.recordplayer },
  { key: 'curtains', label: 'Curtains (open)', cat: 'Living', w: 2.6, d: 0.12, h: 2.3, color: '#d8c9ae', surface: 'fabric', build: M.curtains },
  { key: 'romanblind', label: 'Roman blind (raised)', cat: 'Bedroom', w: 1.2, d: 0.05, h: 0.4, elev: 1.72, color: '#e6dccb', surface: 'stripes', build: M.romanblind },
  { key: 'pendant', label: 'Pendant light', cat: 'Living', w: 0.2, d: 0.2, h: 0.6, elev: 1.8, color: '#f6f3ec', build: M.pendant },
  { key: 'lsofa', label: 'L-shaped sofa', cat: 'Living', w: 2.0, d: 1.7, h: 0.85, color: '#56703a', surface: 'velvet', build: M.lsofa },
  { key: 'console', label: 'Console table', cat: 'Living', w: 1.0, d: 0.25, h: 0.72, color: '#3b2a20', surface: 'wood', build: M.consoleTable },
  { key: 'records', label: 'Record storage', cat: 'Living', w: 0.35, d: 0.38, h: 0.6, color: '#3a2c22', surface: 'wood', build: M.records },
  { key: 'raisedbed125', label: 'Raised bed 125 × 125 cm', cat: 'Garden', w: 1.25, d: 1.25, h: 0.4, color: '#8f6b4a', surface: 'wood', build: M.raisedbed },
  { key: 'wheeliebin', label: 'Wheelie bin', cat: 'Garden', w: 0.58, d: 0.74, h: 1.07, color: '#2a2d2f', surface: 'plastic', build: M.wheeliebin },
  { key: 'airfryer', label: 'Air fryer', cat: 'Kitchen', w: 0.3, d: 0.35, h: 0.33, elev: 0.91, color: '#1d1d1d', surface: 'plastic', build: M.airfryer },
  { key: 'juicer', label: 'Juicer', cat: 'Kitchen', w: 0.2, d: 0.22, h: 0.42, elev: 0.91, color: '#b8202a', surface: 'plastic', build: M.juicer },
  { key: 'breadbin', label: 'Bread bin', cat: 'Kitchen', w: 0.42, d: 0.26, h: 0.22, elev: 0.91, color: '#a37b52', surface: 'wood', build: M.breadbin },
  { key: 'spicerack', label: 'Spice rack (counter)', cat: 'Kitchen', w: 0.35, d: 0.15, h: 0.24, elev: 0.91, color: '#b88a5e', surface: 'wood', build: M.spicerack },
  { key: 'wallspice', label: 'Spice racks (on fridge side)', cat: 'Kitchen', w: 0.3, d: 0.1, h: 0.9, elev: 1.0, color: '#151515', surface: 'metal', build: M.wallspice },
  { key: 'waterjug', label: 'Water filter jug', cat: 'Kitchen', w: 0.12, d: 0.26, h: 0.27, elev: 0.91, color: '#dfeef5', build: M.waterjug },
  { key: 'saltpepper', label: 'Salt and pepper mills', cat: 'Kitchen', w: 0.14, d: 0.07, h: 0.2, elev: 0.91, color: '#c4c8cc', surface: 'metal', build: M.saltpepper },
  { key: 'kettle', label: 'Kettle', cat: 'Kitchen', w: 0.22, d: 0.16, h: 0.26, elev: 0.91, color: '#f3f1ec', surface: 'gloss', build: M.kettle },
  { key: 'toaster', label: 'Toaster', cat: 'Kitchen', w: 0.3, d: 0.18, h: 0.2, elev: 0.91, color: '#bfc3c7', surface: 'metal', build: M.toaster },
  { key: 'knifeblock', label: 'Knife block', cat: 'Kitchen', w: 0.12, d: 0.18, h: 0.3, elev: 0.91, color: '#1b1b1b', surface: 'plastic', build: M.knifeblock },
  { key: 'flowers', label: 'Flowers in a vase', cat: 'Living', w: 0.25, d: 0.25, h: 0.45, elev: 0.91, color: '#d63f78', build: M.flowers },
  { key: 'rollholder', label: 'Toilet roll holder', cat: 'Bathroom', w: 0.16, d: 0.16, h: 0.62, color: '#d8dbde', surface: 'metal', build: M.rollholder },
  { key: 'pedalbin', label: 'Pedal bin', cat: 'Bathroom', w: 0.24, d: 0.24, h: 0.32, color: '#e9e9e7', surface: 'metal', build: M.pedalbin },
  { key: 'tumbledryer', label: 'Tumble dryer', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.85, color: '#f2f2f2', surface: 'gloss', build: M.tumbledryer },
  { key: 'shelving', label: 'Metal shelving', cat: 'Other', w: 0.6, d: 0.35, h: 1.6, color: '#1c1c1c', surface: 'metal', build: M.shelving },
  { key: 'vacuum', label: 'Stick vacuum', cat: 'Other', w: 0.25, d: 0.22, h: 1.15, color: '#7b2fa0', surface: 'plastic', build: M.vacuum },
  { key: 'basket', label: 'Laundry basket', cat: 'Bedroom', w: 0.42, d: 0.3, h: 0.62, color: '#e6ded0', surface: 'fabric', build: M.basket },
  { key: 'books', label: 'Pile of books', cat: 'Bedroom', w: 0.3, d: 0.22, h: 0.34, color: '#7a3b3b', build: M.books },
  { key: 'coatrack', label: 'Coat hooks with coats', cat: 'Other', w: 0.8, d: 0.2, h: 0.95, elev: 1.0, color: '#2a2a2a', build: M.coatrack },
  { key: 'mirror', label: 'Mirror', cat: 'Bathroom', w: 0.4, d: 0.02, h: 0.55, elev: 1.25, color: '#f2f2f2', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, d, mat(c, { kind: 'paint' }));
      g.box(0, 0.02, d / 2, w - 0.04, h - 0.04, 0.004, mat('#d9e4e8', { rough: 0.02, metal: 0.95 }));
    } },
  { key: 'radiator', label: 'Radiator', cat: 'Living', w: 1.0, d: 0.1, h: 0.6, elev: 0.15, color: WHITE, surface: 'paint', build: M.radiator },
  // ---------- Dining ----------
  { key: 'dining', label: 'Dining table', cat: 'Dining', w: 1.6, d: 0.9, h: 0.75, color: '#a8825c', surface: 'wood', build: M.dining },
  { key: 'roundtable', label: 'Round table', cat: 'Dining', w: 1.1, d: 1.1, h: 0.75, color: '#a8825c', surface: 'wood', build: M.roundtable },
  { key: 'chair', label: 'Dining chair', cat: 'Dining', w: 0.47, d: 0.55, h: 0.85, color: '#3f4a34', surface: 'velvet', build: M.chair },
  { key: 'stool', label: 'Bar stool', cat: 'Dining', w: 0.4, d: 0.4, h: 0.75, color: '#3d3d3d', surface: 'metal', build: (g, w, d, h, c) => {
      g.cyl(0, h - 0.05, 0, w / 2, w / 2, 0.05, c);
      g.cyl(0, 0, 0, 0.02, 0.02, h - 0.05, STEEL, 8);
      g.cyl(0, 0, 0, w * 0.4, w * 0.4, 0.02, STEEL);
    } },

  // ---------- Bedroom ----------
  { key: 'stripebed', label: 'Striped upholstered bed', cat: 'Bedroom', w: 1.4, d: 2.05, h: 1.15, color: '#a3a98d', surface: 'stripes', build: M.stripebed },
  { key: 'double', label: 'Double bed', cat: 'Bedroom', w: 1.4, d: 2.0, h: 1.0, color: '#9c8a7a', surface: 'fabric', build: M.bed },
  { key: 'king', label: 'King bed', cat: 'Bedroom', w: 1.6, d: 2.1, h: 1.1, color: '#9c8a7a', surface: 'fabric', build: M.bed },
  { key: 'single', label: 'Single bed', cat: 'Bedroom', w: 0.95, d: 2.0, h: 0.9, color: '#9c8a7a', surface: 'fabric', build: M.bed },
  { key: 'cot', label: 'Cot', cat: 'Bedroom', w: 0.7, d: 1.3, h: 0.95, color: WHITE, surface: 'fabric', build: (g, w, d, h, c) => {
      g.box(0, 0.3, 0, w - 0.04, 0.1, d - 0.04, '#ffffff');
      for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, mat(c, { opacity: 0.85 }));
      for (const sz of [-1, 1]) g.box(0, 0, sz * (d / 2 - 0.02), w, h, 0.04, c);
    } },
  { key: 'wardrobe', label: 'Wardrobe', cat: 'Bedroom', w: 1.0, d: 0.6, h: 2.0, color: '#e8e2d8', surface: 'paint', build: (g, w, d, h, c) => cabinet(g, w, d, h, c, Math.max(2, Math.round(w / 0.5))) },
  { key: 'mirrorwardrobe', label: 'Wardrobe with mirror', cat: 'Bedroom', w: 1.2, d: 0.55, h: 1.9, color: '#f1efea', surface: 'paint', build: M.mirrorwardrobe },
  { key: 'drawers', label: 'Chest of drawers', cat: 'Bedroom', w: 0.8, d: 0.45, h: 0.9, color: '#e8e2d8', surface: 'wood', build: M.drawers },
  { key: 'bedside', label: 'Bedside table', cat: 'Bedroom', w: 0.45, d: 0.4, h: 0.55, color: '#a07a50', surface: 'wood', build: M.bedside },
  { key: 'dressing', label: 'Dressing table', cat: 'Bedroom', w: 1.0, d: 0.45, h: 0.76, color: '#e8e2d8', surface: 'wood', build: (g, w, d, h, c) => {
      M.table(g, w, d, h, c);
      g.box(0, h, -d / 2 + 0.03, w * 0.6, 0.7, 0.03, mat('#cfe6ee', { rough: 0.05, metal: 0.6 }));
    } },

  // ---------- Kitchen ----------
  { key: 'base', label: 'Base unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: M.base },
  { key: 'wallunit', label: 'Wall unit', cat: 'Kitchen', w: 0.6, d: 0.32, h: 0.72, elev: 1.45, color: '#dfe3e6', surface: 'paint', build: M.wallunit },
  { key: 'tall', label: 'Tall unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 2.17, color: '#dfe3e6', surface: 'paint', build: M.tall },
  { key: 'splashback', label: 'Splashback', cat: 'Kitchen', w: 0.6, d: 0.01, h: 0.55, color: '#c7cbce', surface: 'metal', build: M.splashback },
  { key: 'sink', label: 'Sink unit', cat: 'Kitchen', w: 1.0, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: M.sink },
  { key: 'hob', label: 'Oven & hob', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: M.hob },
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
  { key: 'drawerunit', label: 'Drawer unit', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#dfe3e6', surface: 'paint', build: M.drawerunit },
  { key: 'hood', label: 'Cooker hood', cat: 'Kitchen', w: 0.6, d: 0.33, h: 0.3, elev: 1.87, color: '#dfe3e6', surface: 'paint', build: M.hood },
  { key: 'panrail', label: 'Hanging pan rack', cat: 'Kitchen', w: 0.6, d: 0.1, h: 0.9, elev: 1.5, color: '#1b1b1b', surface: 'metal', build: M.panrail },
  { key: 'venetian', label: 'Venetian blind', cat: 'Kitchen', w: 1.0, d: 0.05, h: 0.55, elev: 1.55, color: '#f4f2ee', surface: 'paint', build: M.venetian },
  { key: 'island', label: 'Kitchen island', cat: 'Kitchen', w: 1.6, d: 0.9, h: 0.91, color: '#4c5a67', surface: 'paint', build: M.base },
  { key: 'bin', label: 'Kitchen bin', cat: 'Kitchen', w: 0.35, d: 0.3, h: 0.7, color: STEEL, surface: 'metal', build: M.bin },
  // ---------- Bathroom ----------
  { key: 'toilet', label: 'Toilet', cat: 'Bathroom', w: 0.38, d: 0.68, h: 0.8, color: '#ffffff', surface: 'ceramic', build: M.toilet },
  { key: 'basin', label: 'Basin', cat: 'Bathroom', w: 0.55, d: 0.45, h: 0.85, color: '#ffffff', surface: 'ceramic', build: M.basin },
  { key: 'vanity', label: 'Vanity unit', cat: 'Bathroom', w: 0.6, d: 0.45, h: 0.85, color: '#7d8b8e', surface: 'paint', build: (g, w, d, h, c) => {
      cabinet(g, w, d, h - 0.12, c, 2);
      g.box(0, h - 0.12, 0, w, 0.12, d, '#ffffff');
    } },
  { key: 'bath', label: 'Bath', cat: 'Bathroom', w: 1.7, d: 0.7, h: 0.55, color: '#ffffff', surface: 'ceramic', build: M.bath },
  { key: 'shower', label: 'Shower', cat: 'Bathroom', w: 0.9, d: 0.9, h: 2.0, color: '#ffffff', surface: 'ceramic', build: M.shower },
  { key: 'cloakbasin', label: 'Cloakroom basin', cat: 'Bathroom', w: 0.4, d: 0.25, h: 0.85, color: '#ffffff', surface: 'ceramic', build: M.cloakbasin },
  { key: 'wallshelf', label: 'Wall shelf', cat: 'Other', w: 0.45, d: 0.15, h: 0.04, elev: 1.6, color: '#8a6440', surface: 'wood', build: M.wallshelf },
  { key: 'yogarack', label: 'Yoga mat wall rack', cat: 'Other', w: 0.35, d: 0.18, h: 0.8, elev: 1.0, color: '#1b1b1b', surface: 'metal', build: M.yogarack },
  { key: 'stepstool', label: 'Toilet step stool', cat: 'Bathroom', w: 0.4, d: 0.2, h: 0.18, color: '#f2f2f0', surface: 'plastic', build: M.stepstool },
  { key: 'photoframe', label: 'Photo frame', cat: 'Other', w: 0.2, d: 0.06, h: 0.16, elev: 1.0, color: '#c8a87a', surface: 'wood', build: M.photoframe },
  { key: 'bathscreen', label: 'Shower screen', cat: 'Bathroom', w: 0.8, d: 0.02, h: 1.4, elev: 0.55, color: '#bfe3f2', build: M.bathscreen },
  { key: 'tiles', label: 'Wall tiles', cat: 'Bathroom', w: 1.7, d: 0.01, h: 2.0, color: '#f4f4f2', surface: 'tiles', build: (g, w, d, h, c) => {
      g.box(0, 0, 0, w, h, Math.max(d, 0.01), mat(c, { rough: 0.3 }));
      for (let y = 0.3; y < h; y += 0.3) g.box(0, y, 0.003, w, 0.004, Math.max(d, 0.01), '#dcdcd8');
    } },
  { key: 'towelrail', label: 'Towel radiator', cat: 'Bathroom', w: 0.5, d: 0.08, h: 1.0, elev: 0.2, color: '#c8ccd0', surface: 'metal', build: M.towelrail },
  // ---------- Office ----------
  { key: 'desk', label: 'Desk', cat: 'Office', w: 1.2, d: 0.6, h: 0.74, color: '#d6c3a5', surface: 'paint', build: M.desk },
  { key: 'officechair', label: 'Office chair', cat: 'Office', w: 0.6, d: 0.6, h: 1.1, color: '#2f3640', surface: 'plastic', build: M.officechair },
  { key: 'monitor', label: 'Monitor', cat: 'Office', w: 0.62, d: 0.2, h: 0.5, elev: 0.74, color: '#151515', surface: 'plastic', build: M.monitor },
  { key: 'kneelchair', label: 'Kneeling chair', cat: 'Office', w: 0.5, d: 0.75, h: 0.55, color: '#d9c9b0', surface: 'wood', build: M.kneelchair },
  { key: 'filing', label: 'Filing cabinet', cat: 'Office', w: 0.47, d: 0.6, h: 0.72, color: '#8a9399', surface: 'metal', build: M.drawers },

  // ---------- Garden ----------
  { key: 'shed', label: 'Shed', cat: 'Garden', w: 2.4, d: 1.8, h: 2.2, color: '#7b5a3c', surface: 'wood', build: M.shed },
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
  { key: 'gardenchair', label: 'Garden chair', cat: 'Garden', w: 0.6, d: 0.6, h: 0.85, color: '#6d6d6d', surface: 'metal', build: M.bench },
  { key: 'bench', label: 'Garden bench', cat: 'Garden', w: 1.5, d: 0.6, h: 0.85, color: WOOD, surface: 'wood', build: M.bench },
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
  { key: 'raisedbed', label: 'Raised bed', cat: 'Garden', w: 2.0, d: 1.0, h: 0.4, color: WOOD, surface: 'wood', build: M.raisedbed },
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
  { key: 'sleeper', label: 'Railway sleeper', cat: 'Garden', w: 1.2, d: 0.25, h: 0.12, color: '#4b3d31', surface: 'wood', build: M.sleeper },
  { key: 'firepit', label: 'Fire pit bowl', cat: 'Garden', w: 0.8, d: 0.8, h: 0.5, color: '#3d2e26', surface: 'metal', build: M.firepit },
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
  { key: 'xmastree', label: 'Christmas tree', cat: 'Other', w: 1.0, d: 1.0, h: 1.9, color: '#2a4a2c', build: M.xmastree },
  { key: 'pet', label: 'Dog bed', cat: 'Other', w: 0.8, d: 0.6, h: 0.2, color: '#8c6d5a', surface: 'fabric', build: (g, w, d, h, c) => {
      g.cyl(0, 0, 0, w / 2, w / 2, h, c, 24).scale.z = d / w;
      g.cyl(0, 0.02, 0, w / 2 - 0.08, w / 2 - 0.08, h - 0.04, shade(c, 0.3), 24).scale.z = d / w;
    } },
  // ---------- Pieces from the house ----------
  { key: 'vdesk', label: 'Study desk (black trapezium legs)', cat: 'Office', w: 1.4, d: 0.7, h: 0.75, color: '#eef0ef', surface: 'paint', build: M.vdesk },
  { key: 'cornerlamp', label: 'Slim table lamp', cat: 'Living', w: 0.24, d: 0.24, h: 0.42, elev: 0.55, color: '#f1ece2', build: M.cornerlamp },
  { key: 'dishwasher', label: 'Integrated dishwasher', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.91, color: '#f1f1ef', surface: 'paint', build: M.dishwasher },
  { key: 'ledge', label: 'Tiled ledge with mirror', cat: 'Bathroom', w: 1.0, d: 0.14, h: 2.4, color: '#f3f2ee', surface: 'tiles', build: M.ledge },
  { key: 'showerset', label: 'Shower riser rail', cat: 'Bathroom', w: 0.3, d: 0.1, h: 0.95, elev: 1.0, color: '#d5d8da', surface: 'chrome', build: M.showerset },
  { key: 'doormat', label: 'Door mat', cat: 'Other', w: 0.75, d: 0.45, h: 0.015, color: '#9a6f45', surface: 'terry', build: M.doormat },
  { key: 'greymat', label: 'Dirt-trapper mat', cat: 'Other', w: 1.2, d: 0.7, h: 0.008, color: '#6b7078', surface: 'terry', build: M.greymat },
  { key: 'pothos', label: 'Trailing plant', cat: 'Living', w: 0.4, d: 0.4, h: 0.4, color: '#b4605c', build: M.pothos },
  { key: 'ceilinglight', label: 'Flush ceiling light', cat: 'Living', w: 0.3, d: 0.3, h: 0.08, elev: 2.32, color: '#ffffff', build: M.ceilinglight },
  { key: 'smokealarm', label: 'Smoke alarm', cat: 'Other', w: 0.12, d: 0.12, h: 0.045, elev: 2.355, color: '#ffffff', build: M.smokealarm },
  { key: 'dressingset', label: 'Mirror and scent tray', cat: 'Bedroom', w: 0.55, d: 0.4, h: 0.32, color: '#6b4648', build: M.dressingset },
  { key: 'linencupboard', label: 'Linen shelves', cat: 'Bedroom', w: 1.0, d: 0.6, h: 1.5, color: '#b58f66', build: M.linencupboard },
  { key: 'ironingboard', label: 'Ironing board', cat: 'Other', w: 0.34, d: 0.14, h: 1.35, color: '#5b7389', build: M.ironingboard },
  { key: 'crackletiles', label: 'Bottle green crackle tiles', cat: 'Kitchen', w: 1.0, d: 0.0105, h: 0.42, elev: 1.0, color: '#1c4a37', build: M.crackletiles },
  { key: 'upstand', label: 'Worktop upstand', cat: 'Kitchen', w: 1.0, d: 0.018, h: 0.09, elev: 0.91, color: '#e4ded5', build: M.upstand },
  { key: 'lshelves', label: 'L-shaped wall shelves (pair)', cat: 'Kitchen', w: 0.33, d: 0.6, h: 0.38, elev: 1.52, color: '#3a2417', surface: 'wood', build: M.lshelves },
  { key: 'woodshelf', label: 'Dark wood wall shelf', cat: 'Living', w: 0.8, d: 0.2, h: 0.032, elev: 1.5, color: '#3a2417', surface: 'wood', build: M.woodshelf },
  { key: 'blankposter', label: 'Framed poster (blank)', cat: 'Living', w: 0.5, d: 0.025, h: 0.7, elev: 1.38, color: '#151515', build: M.blankposter },
  { key: 'thermostat', label: 'Heating control', cat: 'Other', w: 0.17, d: 0.025, h: 0.095, elev: 1.5, color: '#ffffff', build: M.thermostat },
  { key: 'handbasin', label: 'Wall-hung basin', cat: 'Bathroom', w: 0.46, d: 0.38, h: 0.85, color: '#ffffff', surface: 'ceramic', build: M.handbasin },
  { key: 'socket', label: 'Socket or switch', cat: 'Other', w: 0.146, d: 0.01, h: 0.086, elev: 0.4, color: '#ffffff', build: M.socket },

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
  const raw = new THREE.Group();
  entry.build(new Builder(raw, kind), w, d, h, color);
  g.add(...mergeMeshes(raw));
  // lamps keep a marker for where the bulb is
  raw.traverse((o) => {
    if (!o.userData.lamp && !o.userData.mirror) return;
    const p = new THREE.Object3D();
    o.updateWorldMatrix(true, false);
    p.applyMatrix4(o.matrixWorld);
    Object.assign(p.userData, { lamp: o.userData.lamp, mirror: o.userData.mirror });
    g.add(p);
  });
  raw.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  g.userData.elev = entry.elev ?? 0;
  return g;
}
