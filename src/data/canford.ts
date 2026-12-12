import type { Fitting, HouseDef, Pt, Wall } from '../types';

/*
 * Our Taylor Wimpey "Canford": a two-bedroom mid-terrace, about 676 sq ft (62.8 m²).
 *
 * Room sizes from the published Canford plans:
 *   Kitchen              3.02 × 1.85 m (9'11" × 6'1")
 *   Living / dining      4.73 × 3.98 m (15'6" × 13'1") max
 *   Bedroom 1            3.08 × 2.97 m (10'1" × 9'9")
 *   Bedroom 2            3.30 × 2.63 m (10'10" × 8'8")
 *
 * The layout comes from our walk-through video and photos of the front and
 * garden. Everything is in metres, measured from the inside face of the
 * front wall (z = 0) and from the inside face of the wall on your RIGHT as
 * you stand in the street looking at the front door (x = 0). x grows toward
 * your left; z grows toward the back garden.
 *
 *  Ground floor (looking from the street):
 *    right: kitchen at the front, opening off the hall
 *    middle: hall from the front door straight back to the living room door
 *    left: WC in the front corner, then the stairs (winders at the bottom and top),
 *          with the under-stairs cupboard opening into the living room
 *    back: living / dining room across the full width, French doors with side panels
 *  First floor:
 *    front: bedroom 2 (study), with a cupboard over the bottom of the stairs
 *    middle: bathroom (no window) off the landing, which runs beside the stair well
 *    back: bedroom 1 with an en suite shower room in the corner
 */

const T_EXT = 0.3; // external / party wall
const T_INT = 0.1; // internal stud wall

const W = 4.73; // internal width
const D = 7.1; // internal depth

const L1 = 2.65; // first floor finish
const PLATE = 5.15; // top of walls, where the roof starts

function shell(level: number, front: Wall['openings'], rear: Wall['openings']): Wall[] {
  const e = T_EXT / 2;
  const h = level === 0 ? L1 : PLATE - L1;
  return [
    { level, a: [-e, -e], b: [W + e, -e], t: T_EXT, h, external: true, openings: front },
    { level, a: [-e, D + e], b: [W + e, D + e], t: T_EXT, h, external: true, openings: rear },
    { level, a: [-e, -e], b: [-e, D + e], t: T_EXT, h, external: true },
    { level, a: [W + e, -e], b: [W + e, D + e], t: T_EXT, h, external: true },
  ];
}

// ---------- stairs ----------
// Up from the hall: one bullnose step, three winders turning toward the back,
// a straight run along the party wall, then three winders turning onto the landing.
const SX = 3.83; // inner edge of the flight
const SW = W - SX; // flight width
const Z_BOT = 1.4; // front of the bottom winders (behind the WC)
const Z_RUN = Z_BOT + SW; // start of the straight run
const GOING = 0.25;
const STEPS = 6;
const Z_TOP = Z_RUN + STEPS * GOING; // start of the top winders

function winders(p: Pt, a: Pt, corner: Pt, b: Pt): Pt[][] {
  // Split the square between edge p–a and edge p–b into three treads fanning from p.
  const lerp = (u: Pt, v: Pt, t: number): Pt => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
  const m1 = lerp(a, corner, 0.58);
  const m2 = lerp(corner, b, 0.42);
  return [
    [p, a, m1],
    [p, m1, corner, m2],
    [p, m2, b],
  ];
}

const treads: Pt[][] = [
  [[3.45, Z_BOT], [SX, Z_BOT], [SX, Z_RUN], [3.45, Z_RUN]],
  ...winders([SX, Z_RUN], [SX, Z_BOT], [W, Z_BOT], [W, Z_RUN]),
  ...Array.from({ length: STEPS }, (_, i): Pt[] => {
    const z0 = Z_RUN + i * GOING;
    return [[SX, z0], [W, z0], [W, z0 + GOING], [SX, z0 + GOING]];
  }),
  ...winders([SX, Z_TOP], [W, Z_TOP], [W, Z_TOP + SW], [SX, Z_TOP + SW]),
];
const Z_STAIR_END = Z_TOP + SW; // 4.7
const CUP_END = 4.4; // back wall of the under-stairs cupboard

// ---------- built-in fittings ----------
const UNIT = '#f1f1ef';
const fittings: Fitting[] = [
  // Kitchen: L-shaped, white units with black bar handles. Run along the right-hand wall, sink under the front window.
  { type: 'base', name: 'Corner unit', level: 0, x: 0.3, z: 0.3, w: 0.6, d: 0.6, color: UNIT },
  { type: 'sink', name: 'Sink', level: 0, x: 1.1, z: 0.3, w: 1.0, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 1.73, z: 0.3, w: 0.25, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base units', level: 0, x: 0.3, z: 0.9, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'hob', name: 'Oven and hob', level: 0, x: 0.3, z: 1.5, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'base', name: 'Drawers', level: 0, x: 0.3, z: 2.11, rot: 270, w: 0.62, d: 0.6, color: UNIT },
  { type: 'tall', name: 'Fridge freezer housing', level: 0, x: 0.3, z: 2.72, rot: 270, w: 0.6, d: 0.6, h: 2.17, color: UNIT },
  { type: 'wallunit', name: 'Wall units', level: 0, x: 0.165, z: 1.51, rot: 270, w: 1.82, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'splashback', name: 'Splashback', level: 0, x: 0.01, z: 1.5, rot: 270, w: 0.6, d: 0.01, h: 0.55, elev: 0.91, color: '#c7cbce' },
  // Downstairs WC
  { type: 'toilet', level: 0, x: 4.2, z: 0.34, color: '#ffffff' },
  { type: 'basin', name: 'Cloakroom basin', level: 0, x: 4.57, z: 1.0, rot: 90, w: 0.45, d: 0.3, color: '#ffffff' },
  // Bathroom: bath with shower screen along the bedroom wall, basin and WC opposite
  { type: 'bath', level: 1, x: 0.85, z: 3.58, w: 1.7, d: 0.7, color: '#ffffff' },
  { type: 'bathscreen', name: 'Shower screen', level: 1, x: 1.45, z: 3.24, w: 0.8, d: 0.02, h: 1.4, elev: 0.55, color: '#bfe3f2' },
  { type: 'toilet', level: 1, x: 0.34, z: 3.0, rot: 270, color: '#ffffff' },
  { type: 'basin', level: 1, x: 1.25, z: 2.95, color: '#ffffff' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 0.85, z: 3.92, w: 1.7, d: 0.01, h: 2.0, elev: 0.55, color: '#f4f4f2' },
  // Radiators
  { type: 'radiator', level: 0, x: 4.67, z: 5.83, rot: 90, w: 1.2, h: 0.6, elev: 0.5, color: '#f4f4f2' },
  { type: 'radiator', level: 0, x: 2.0, z: 2.25, rot: 270, w: 0.6, h: 0.6, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.55, z: 7.04, rot: 180, w: 1.0, h: 0.6, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.5, z: 0.06, w: 1.0, h: 0.6, color: '#f4f4f2' },
  { type: 'towelrail', level: 1, x: 3.25, z: 6.2, rot: 90, color: '#c8ccd0' },
  // En suite shower room
  { type: 'shower', level: 1, x: 4.33, z: 6.7, rot: 180, w: 0.8, d: 0.8, color: '#ffffff' },
  { type: 'toilet', level: 1, x: 4.39, z: 5.85, rot: 90, color: '#ffffff' },
  { type: 'basin', level: 1, x: 4.5, z: 5.15, rot: 90, color: '#ffffff' },
];

export const canford: HouseDef = {
  name: 'The Canford',
  summary: 'Taylor Wimpey 2-bedroom mid-terrace, about 676 sq ft',
  levels: [
    { name: 'Ground floor', y: 0, storey: L1, ceiling: 2.4 },
    { name: 'First floor', y: L1, storey: PLATE - L1, ceiling: 2.4 },
  ],
  footprint: [0, 0, W, D],
  walls: [
    // ---------- Ground floor ----------
    ...shell(
      0,
      [
        { kind: 'window', from: 0.55, to: 1.6, sill: 1.0, head: 2.1 }, // kitchen
        { kind: 'frontdoor', from: 2.4, to: 3.35, head: 2.1 },
        { kind: 'window', from: 3.95, to: 4.45, sill: 1.2, head: 2.1 }, // WC
      ],
      [
        { kind: 'window', from: 1.2, to: 1.62, sill: 0.02, head: 2.1 }, // side panel
        { kind: 'french', from: 1.62, to: 3.08, head: 2.1 },
        { kind: 'window', from: 3.08, to: 3.5, sill: 0.02, head: 2.1 }, // side panel
      ],
    ),
    // Kitchen opens off the hall (no door)
    { level: 0, a: [1.9, 0], b: [1.9, 3.07], t: T_INT, openings: [{ kind: 'opening', from: 0.45, to: 1.3, head: 2.05 }] },
    // WC
    { level: 0, a: [3.6, 0], b: [3.6, 1.35], t: T_INT, openings: [{ kind: 'door', from: 0.42, to: 1.12, head: 2.0, into: [4.2, 0.7] }] },
    { level: 0, a: [3.6, 1.35], b: [W, 1.35], t: T_INT },
    // Hall / living room
    { level: 0, a: [0, 3.07], b: [SX, 3.07], t: T_INT, openings: [{ kind: 'door', from: 2.45, to: 3.23, head: 2.0, into: [2.8, 4.0] }] },
    // Under-stairs cupboard, opening into the living room
    // (its door is on the long side facing into the room, beside the hall door)
    { level: 0, a: [3.2, 3.07], b: [3.2, CUP_END], t: T_INT, openings: [{ kind: 'door', from: 3.3, to: 4.0, head: 1.95, into: [3.9, 3.9] }] },
    { level: 0, a: [3.2, CUP_END], b: [SX, CUP_END], t: T_INT },
    // under the top winders the cupboard wall stops at the underside of the stairs
    { level: 0, a: [SX, CUP_END], b: [W, CUP_END], t: T_INT, h: 1.86 },

    // ---------- First floor ----------
    ...shell(
      1,
      [{ kind: 'window', from: 0.9, to: 2.1, sill: 0.9, head: 2.1 }], // bedroom 2
      [{ kind: 'window', from: 0.85, to: 2.25, sill: 0.9, head: 2.1 }], // bedroom 1
    ),
    // Bedroom 2, and its cupboard over the bottom of the stairs
    { level: 1, a: [0, 2.68], b: [3.35, 2.68], t: T_INT, openings: [{ kind: 'door', from: 2.58, to: 3.28, head: 2.0, into: [3.0, 2.0] }] },
    { level: 1, a: [3.35, 0], b: [3.35, 2.68], t: T_INT, openings: [{ kind: 'door', from: 0.35, to: 1.2, head: 2.0, into: [4.0, 0.8] }] },
    { level: 1, a: [3.35, 1.55], b: [W, 1.55], t: T_INT },
    // Balustrade around the stair well
    { level: 1, a: [3.8, 1.6], b: [3.8, Z_TOP], t: 0.05, h: 0.95, low: true },
    // Bathroom off the landing
    { level: 1, a: [2.5, 2.68], b: [2.5, 3.98], t: T_INT, openings: [{ kind: 'door', from: 3.05, to: 3.8, head: 2.0, into: [1.5, 3.3] }] },
    { level: 1, a: [0, 3.98], b: [3.13, 3.98], t: T_INT },
    // Bedroom 1: door from the top of the stairs, door through to the en suite
    {
      level: 1,
      a: [3.13, 3.98],
      b: [3.13, D],
      t: T_INT,
      openings: [
        { kind: 'door', from: 4.0, to: 4.7, head: 2.0, into: [2.0, 4.6] },
        { kind: 'door', from: 4.98, to: 5.66, head: 2.0, into: [4.0, 5.3] },
      ],
    },
    { level: 1, a: [3.13, Z_STAIR_END + 0.05], b: [W, Z_STAIR_END + 0.05], t: T_INT },
  ],
  rooms: [
    { name: 'Kitchen', level: 0, rects: [[0, 0, 1.85, 3.02]], finish: 'lvt', dims: '3.02 × 1.85 m' },
    { name: 'Hall', level: 0, rects: [[1.95, 0, 1.6, 3.02], [3.55, 1.4, 0.28, 1.62]], finish: 'lvt', dims: '' },
    { name: 'WC', level: 0, rects: [[3.65, 0, 1.08, 1.3]], finish: 'lvt' },
    { name: 'Living / dining', level: 0, rects: [[0, 3.12, 3.15, 3.98], [3.15, CUP_END + 0.05, 1.58, D - CUP_END - 0.05]], finish: 'lvt', dims: '4.73 × 3.98 m' },
    { name: 'Cupboard', level: 0, rects: [[3.25, 3.12, 1.48, CUP_END - 3.17]], finish: 'lvt' },

    { name: 'Bedroom 2', level: 1, rects: [[0, 0, 3.3, 2.63]], finish: 'carpet', dims: '3.30 × 2.63 m' },
    { name: 'Cupboard', level: 1, rects: [[3.4, 0, 1.33, 1.5]], finish: 'carpet' },
    { name: 'Bathroom', level: 1, rects: [[0, 2.73, 2.45, 1.2]], finish: 'lvt' },
    { name: 'Landing', level: 1, rects: [[2.55, 2.73, 1.23, 1.2], [3.4, 1.6, 0.38, 1.13], [3.18, 3.93, 0.65, 0.77]], finish: 'carpet', dims: '' },
    { name: 'Bedroom 1', level: 1, rects: [[0, 4.03, 3.08, 3.07]], finish: 'carpet', dims: '3.08 × 2.97 m' },
    { name: 'En suite', level: 1, rects: [[3.18, Z_STAIR_END + 0.1, 1.55, D - Z_STAIR_END - 0.1]], finish: 'lvt' },
  ],
  stairs: [{ fromLevel: 0, treads, solidBeforeZ: 3.07 }],
  holes: [{ level: 1, rect: [SX, 1.6, SW, Z_STAIR_END - 1.6] }],
  stairSpots: { bottom: [2.9, 1.9, -90], top: [3.5, 4.3, 90] },
  roof: { pitchDeg: 35, overhang: 0.3, outer: [-T_EXT, -T_EXT, W + 2 * T_EXT, D + 2 * T_EXT], plateY: PLATE, ridge: 'x' },
  finishes: {
    brick: '#c4623f',
    roof: '#45484d',
    windowOut: '#2e3236',
    windowIn: '#f6f6f4',
    frontDoor: '#17191b',
    internalDoor: '#f7f7f5',
    walls: '#f3f2ef',
    ceiling: '#fafaf8',
    floors: { lvt: '#7b6450', carpet: '#c9bca8', tile: '#e8e6e2', wood: '#9a7a58', vinyl: '#cfc6b8', none: '#dddddd' },
  },
  fittings,
  canopy: { x0: 1.6, x1: 4.6, depth: 0.65, y: 2.45 },
  neighbours: [
    [-5.63, -T_EXT, 5.33, D + 2 * T_EXT],
    [W + T_EXT, -T_EXT, 5.33, D + 2 * T_EXT],
  ],
  ground: [
    { name: 'Road', kind: 'road', rect: [-14, -11, 34, 6.7] },
    { name: 'Pavement', kind: 'pavement', rect: [-14, -4.3, 34, 2.0] },
    { name: 'Kerb edging', kind: 'kerb', rect: [-14, -2.36, 34, 0.08] },
    { name: 'Front path', kind: 'path', rect: [2.28, -2.3, 1.2, 2.0] },
    { name: 'Front bed', kind: 'bark', rect: [-0.15, -2.3, 2.43, 2.0] },
    { name: 'Front bed', kind: 'bark', rect: [3.48, -2.3, 1.4, 2.0] },
    { name: 'Next door front', kind: 'bark', rect: [-5.48, -2.3, 5.33, 2.0] },
    { name: 'Next door front', kind: 'bark', rect: [4.88, -2.3, 5.33, 2.0] },
    // Rear garden as the builder left it: patio, a slab path down the left-hand fence, lawn
    { name: 'Patio', kind: 'patio', rect: [-0.15, 7.4, 5.03, 2.7] },
    { name: 'Garden path', kind: 'path', rect: [4.1, 10.1, 0.63, 7.9] },
    { name: 'Gravel strip', kind: 'gravel', rect: [4.73, 10.1, 0.15, 7.9] },
    { name: 'Lawn', kind: 'lawn', rect: [-0.15, 10.1, 4.25, 7.9] },
    { name: 'Next door garden', kind: 'lawn', rect: [-5.48, 7.4, 5.33, 10.6] },
    { name: 'Next door garden', kind: 'lawn', rect: [4.88, 7.4, 5.33, 10.6] },
  ],
  fences: [
    { a: [-0.15, 18.0], b: [4.88, 18.0], h: 1.8, kind: 'closeboard' },
    { a: [-0.15, 7.4], b: [-0.15, 18.0], h: 1.8, kind: 'closeboard' },
    { a: [4.88, 7.4], b: [4.88, 18.0], h: 1.8, kind: 'closeboard' },
  ],
  start: [2.88, -3.3, 180],
};
