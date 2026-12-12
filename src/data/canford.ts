import type { Balustrade, Fitting, HouseDef, Pt, Wall } from '../types';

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
const D = 7.4; // internal depth (a touch more than the brochure's 7.1, to fit the bathroom as filmed)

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
const B2 = 2.55; // back wall of bedroom 2
const B1 = 4.33; // front wall of bedroom 1 (the bathroom sits between)

// ---------- built-in fittings ----------
const UNIT = '#f1f1ef';
const fittings: Fitting[] = [
  // Kitchen: U-shaped, white units with black bar handles. Sink under the front window,
  // oven and hob on the far wall opposite the doorway, fridge freezer in the back corner by the hall wall.
  { type: 'base', name: 'Corner unit', level: 0, x: 0.3, z: 0.3, w: 0.6, d: 0.6, color: UNIT },
  { type: 'sink', name: 'Sink', level: 0, x: 1.1, z: 0.3, w: 1.0, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 1.725, z: 0.3, w: 0.25, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 0.3, z: 0.75, rot: 270, w: 0.3, d: 0.6, color: UNIT },
  { type: 'hob', name: 'Oven and hob', level: 0, x: 0.3, z: 1.2, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'drawerunit', name: 'Drawers', level: 0, x: 0.3, z: 1.8, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 0.3, z: 2.26, rot: 270, w: 0.32, d: 0.6, color: UNIT },
  { type: 'base', name: 'Corner unit', level: 0, x: 0.3, z: 2.72, rot: 180, w: 0.6, d: 0.6, color: UNIT },
  { type: 'drawerunit', name: 'Drawers', level: 0, x: 0.93, z: 2.72, rot: 180, w: 0.65, d: 0.6, color: UNIT },
  { type: 'tall', name: 'Fridge freezer', level: 0, x: 1.55, z: 2.72, rot: 180, w: 0.6, d: 0.6, h: 2.17, color: UNIT },
  { type: 'wallunit', name: 'Wall unit', level: 0, x: 0.165, z: 0.75, rot: 270, w: 0.3, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'hood', name: 'Extractor', level: 0, x: 0.165, z: 1.2, rot: 270, w: 0.6, d: 0.33, h: 0.3, elev: 1.87, color: UNIT },
  { type: 'wallunit', name: 'Wall units', level: 0, x: 0.165, z: 1.95, rot: 270, w: 0.9, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'wallunit', name: 'Wall unit', level: 0, x: 0.47, z: 2.86, rot: 180, w: 0.6, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'splashback', name: 'Splashback', level: 0, x: 0.01, z: 1.2, rot: 270, w: 0.6, d: 0.01, h: 0.55, elev: 0.91, color: '#c7cbce' },
  { type: 'panrail', name: 'Hanging pan rack', level: 0, x: 0.95, z: 2.82, rot: 180, w: 0.6, d: 0.1, h: 0.9, elev: 1.5, color: '#1b1b1b' },
  { type: 'venetian', name: 'Venetian blind', level: 0, x: 1.075, z: 0.04, w: 1.1, d: 0.05, h: 0.55, elev: 1.55, color: '#f4f2ee' },
  // Downstairs WC: toilet under the window, little basin opposite it, towel radiator on the party wall
  { type: 'toilet', level: 0, x: 4.3, z: 0.34, color: '#ffffff' },
  { type: 'cloakbasin', name: 'Cloakroom basin', level: 0, x: 4.47, z: 1.15, rot: 180, w: 0.4, d: 0.25, color: '#ffffff' },
  { type: 'towelrail', level: 0, x: 4.69, z: 0.78, rot: 90, w: 0.4, h: 0.8, color: '#f4f4f2' },
  { type: 'wallshelf', name: 'Shelf over the towel rail', level: 0, x: 4.65, z: 0.78, rot: 90, w: 0.42, d: 0.14, h: 0.03, elev: 1.3, color: '#8a6440' },
  // Bathroom: from the door, the bath runs along the left-hand wall with a shower screen at the far end;
  // basin (mirror and shelf niche above) and WC side by side on the far wall; towel radiator by the door.
  { type: 'bath', level: 1, x: 0.86, z: B1 - 0.4, w: 1.7, d: 0.7, color: '#ffffff' },
  { type: 'bathscreen', name: 'Shower screen', level: 1, x: 0.45, z: B1 - 0.76, w: 0.8, d: 0.02, h: 1.4, elev: 0.55, color: '#bfe3f2' },
  { type: 'basin', level: 1, x: 0.24, z: B2 + 0.88, rot: 270, w: 0.55, d: 0.44, color: '#ffffff' },
  { type: 'toilet', level: 1, x: 0.34, z: B2 + 0.31, rot: 270, color: '#ffffff' },
  { type: 'niche', name: 'Recessed shelf', level: 1, x: 0.05, z: B2 + 0.62, rot: 90, w: 1.0, d: 0.1, h: 0.32, elev: 1.15, color: '#f6f6f4' },
  { type: 'towelrail', level: 1, x: 1.55, z: B2 + 0.09, w: 0.5, h: 1.2, color: '#c8ccd0' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 0.86, z: B1 - 0.045, w: 1.7, d: 0.01, h: 1.85, elev: 0.55, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 0.01, z: (B1 + B2) / 2, rot: 90, w: B1 - B2 - 0.1, d: 0.01, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 1.225, z: B2 + 0.056, w: 2.43, d: 0.01, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 2.444, z: (3.48 + B1 - 0.05) / 2, rot: 270, w: B1 - 0.05 - 3.48, d: 0.01, h: 2.4, color: '#f4f4f2' },
  // En suite: long and narrow beside the stairs. Small shower at the front end, towel rail and basin opposite the door, WC at the back.
  { type: 'shower', level: 1, x: 4.35, z: 5.18, rot: 90, w: 0.76, d: 0.76, color: '#ffffff' },
  { type: 'towelrail', level: 1, x: 4.69, z: 5.95, rot: 90, color: '#c8ccd0' },
  { type: 'basin', level: 1, x: 4.5, z: 6.55, rot: 90, w: 0.5, d: 0.4, color: '#ffffff' },
  { type: 'toilet', level: 1, x: 3.65, z: D - 0.34, rot: 180, color: '#ffffff' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 4.725, z: (4.8 + D) / 2, rot: 270, w: D - 4.8, d: 0.01, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 3.93, z: D - 0.006, rot: 180, w: 1.56, d: 0.01, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 3.93, z: 4.806, w: 1.56, d: 0.01, h: 2.4, color: '#f4f4f2' },
  // The cupboard over the stairs: full-height door, its bottom half filled by the boxed-in stairs below
  { type: 'box', name: 'Stair bulkhead', level: 1, x: 4.09, z: 1.69, w: 1.28, d: 1.07, h: 0.9, color: '#f4f2ee' },
  // Radiators
  { type: 'radiator', level: 0, x: 4.67, z: 5.83, rot: 90, w: 1.2, h: 0.6, elev: 0.5, color: '#f4f4f2' },
  { type: 'radiator', level: 0, x: 1.99, z: 2.25, rot: 270, w: 0.6, h: 0.6, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.55, z: D - 0.06, rot: 180, w: 1.0, h: 0.6, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.6, z: B1 + 0.09, w: 0.6, h: 0.6, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.1, z: 0.06, w: 0.7, h: 0.6, color: '#f4f4f2' },
  // Curtains and blinds
  { type: 'curtains', name: 'Curtains', level: 0, x: 2.35, z: D - 0.08, rot: 180, w: 3.0, d: 0.12, h: 2.35, color: '#d8c9ae' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 1.55, z: D - 0.03, rot: 180, w: 1.4, d: 0.05, h: 0.4, elev: 1.72, color: '#e6dccb' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 1.1, z: 0.03, w: 0.9, d: 0.05, h: 0.4, elev: 1.72, color: '#e6dccb' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 2.6, z: 0.03, w: 0.9, d: 0.05, h: 0.4, elev: 1.72, color: '#e6dccb' },
  // Ceiling lights
  { type: 'pendant', level: 0, x: 2.35, z: 5.4, color: '#f6f3ec' },
  { type: 'pendant', level: 0, x: 2.75, z: 1.6, color: '#f6f3ec' },
  { type: 'pendant', level: 0, x: 0.95, z: 1.5, color: '#f6f3ec' },
  { type: 'pendant', level: 1, x: 1.55, z: 5.85, color: '#f6f3ec' },
  { type: 'pendant', level: 1, x: 1.65, z: 1.3, color: '#f6f3ec' },
  { type: 'pendant', level: 1, x: 3.1, z: 3.4, color: '#f6f3ec' },
  { type: 'pendant', level: 1, x: 1.2, z: 3.45, h: 0.25, elev: 2.15, color: '#f6f3ec' },
];

// Bannisters: white spindles and handrail. ya / yb are the heights of the stair nosing (or floor) at each end.
const RISE = L1 / 14;
const noseAt = (z: number) => 4 * RISE + ((z - Z_RUN) / GOING) * RISE; // along the straight run
const balustrades: Balustrade[] = [
  // up the open side of the flight, seen from the hall
  { level: 0, a: [SX, Z_RUN], b: [SX, 3.07], ya: noseAt(Z_RUN), yb: noseAt(3.07), newelA: true },
  // round the stair well on the landing
  { level: 1, a: [SX - 0.03, 2.3], b: [SX - 0.03, Z_TOP], ya: 0, yb: 0, newelA: true, newelB: true },
];

const G0 = D + T_EXT; // back face of the house, where the garden starts
const GEND = G0 + 10.6; // back fence
const ALLEY = GEND - 1.2; // next door's garden stops here; the alley runs behind it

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
    // Kitchen opens off the hall (no door), opposite the WC door
    { level: 0, a: [1.9, 0], b: [1.9, 3.07], t: T_INT, openings: [{ kind: 'opening', from: 0.65, to: 1.45, head: 2.05 }] },
    // WC: door hinged at the back so it opens against the side wall, clear of the toilet
    { level: 0, a: [3.6, 0], b: [3.6, 1.35], t: T_INT, openings: [{ kind: 'door', from: 0.48, to: 1.14, head: 2.0, into: [4.2, 0.7], hinge: 'to', decor: 'shoes' }] },
    { level: 0, a: [3.6, 1.35], b: [W, 1.35], t: T_INT },
    // Hall / living room
    { level: 0, a: [0, 3.07], b: [SX, 3.07], t: T_INT, openings: [{ kind: 'door', from: 2.45, to: 3.23, head: 2.0, into: [2.8, 4.0] }] },
    // Under-stairs cupboard, opening into the living room (door on its long side, beside the hall door)
    { level: 0, a: [3.2, 3.07], b: [3.2, CUP_END], t: T_INT, openings: [{ kind: 'door', from: 3.3, to: 4.0, head: 1.95, into: [3.9, 3.9] }] },
    { level: 0, a: [3.2, CUP_END], b: [SX, CUP_END], t: T_INT },
    // under the top winders the cupboard wall stops at the underside of the stairs
    { level: 0, a: [SX, CUP_END], b: [W, CUP_END], t: T_INT, h: 1.86 },

    // ---------- First floor ----------
    ...shell(
      1,
      [
        { kind: 'window', from: 0.65, to: 1.55, sill: 0.9, head: 2.1 }, // bedroom 2, by the bookshelf
        { kind: 'window', from: 2.15, to: 3.05, sill: 0.9, head: 2.1 }, // bedroom 2, over the desk
      ],
      [{ kind: 'window', from: 0.85, to: 2.25, sill: 0.9, head: 2.1 }], // bedroom 1
    ),
    // Bedroom 2: door at the front end of the landing; the recess over the WC, and the cupboard over the stairs
    { level: 1, a: [0, B2], b: [3.4, B2], t: T_INT, openings: [{ kind: 'door', from: 2.62, to: 3.32, head: 2.0, into: [2.0, 2.0] }] },
    { level: 1, a: [3.4, 1.1], b: [3.4, B2], t: T_INT, openings: [{ kind: 'door', from: 1.3, to: 2.0, head: 2.0, into: [4.0, 1.7] }] },
    { level: 1, a: [3.4, 1.1], b: [W, 1.1], t: T_INT },
    { level: 1, a: [3.4, 2.27], b: [W, 2.27], t: T_INT },
    // Bathroom off the landing (no window)
    { level: 1, a: [2.5, B2], b: [2.5, B1], t: T_INT, openings: [{ kind: 'door', from: 2.72, to: 3.44, head: 2.0, into: [1.5, 3.3] }] },
    // Bedroom 1: door in its front wall, at the back end of the landing (straight across from bedroom 2)
    { level: 1, a: [0, B1], b: [3.13, B1], t: T_INT, openings: [{ kind: 'door', from: 2.35, to: 3.05, head: 2.0, into: [2.0, 5.5], hinge: 'to', decor: 'coats' }] },
    // En suite: long and narrow beside the top of the stairs, door near bedroom 1's back corner
    { level: 1, a: [3.13, B1], b: [3.13, D], t: T_INT, openings: [{ kind: 'door', from: 5.6, to: 6.27, head: 2.0, into: [4.0, 6.0] }] },
    { level: 1, a: [3.13, Z_STAIR_END + 0.05], b: [W, Z_STAIR_END + 0.05], t: T_INT },
  ],
  rooms: [
    { name: 'Kitchen', level: 0, rects: [[0, 0, 1.85, 3.02]], finish: 'lvt', dims: '3.02 × 1.85 m' },
    { name: 'Hall', level: 0, rects: [[1.95, 0, 1.6, 3.02], [3.55, 1.4, 0.28, 1.62]], finish: 'lvt', dims: '' },
    { name: 'WC', level: 0, rects: [[3.65, 0, 1.08, 1.3]], finish: 'lvt' },
    { name: 'Living / dining', level: 0, rects: [[0, 3.12, 3.15, 3.98], [3.15, CUP_END + 0.05, 1.58, D - CUP_END - 0.05]], finish: 'lvt', dims: '4.73 × 4.28 m' },
    { name: 'Cupboard', level: 0, rects: [[3.25, 3.12, 1.48, CUP_END - 3.17]], finish: 'lvt' },

    { name: 'Bedroom 2', level: 1, rects: [[0, 0, 3.35, B2 - 0.05], [3.35, 0, 1.38, 1.05]], finish: 'carpet', dims: '3.30 × 2.50 m' },
    { name: 'Cupboard', level: 1, rects: [[3.45, 1.15, 1.28, 1.07]], finish: 'carpet' },
    { name: 'Bathroom', level: 1, rects: [[0, B2 + 0.05, 2.45, B1 - B2 - 0.1]], finish: 'lvt', dims: '2.45 × 1.68 m' },
    { name: 'Landing', level: 1, rects: [[2.55, B2 + 0.05, 1.25, B1 - B2 - 0.05], [3.45, 2.32, 0.35, 0.28], [3.18, B1, 0.65, Z_STAIR_END - B1]], finish: 'carpet', dims: '' },
    { name: 'Bedroom 1', level: 1, rects: [[0, B1 + 0.05, 3.08, D - B1 - 0.05]], finish: 'carpet', dims: '3.08 × 3.02 m' },
    { name: 'En suite', level: 1, rects: [[3.18, Z_STAIR_END + 0.1, 1.55, D - Z_STAIR_END - 0.1]], finish: 'lvt' },
  ],
  stairs: [{ fromLevel: 0, treads, solidBeforeZ: 3.07 }],
  holes: [{ level: 1, rect: [SX, 2.3, SW, Z_STAIR_END - 2.3] }],
  balustrades,
  stairSpots: { bottom: [2.9, 1.9, -90], top: [3.45, 4.35, 90] },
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
    // Rear garden as the builder left it: an L of slabs (a row along the back of the house and a
    // path up the left-hand fence), a gravel strip by the fence, and lawn
    { name: 'Slabs by the house', kind: 'patio', rect: [-0.15, G0, 5.03, 0.62] },
    { name: 'Garden path', kind: 'path', rect: [4.1, G0 + 0.62, 0.63, GEND - G0 - 0.62] },
    { name: 'Gravel strip', kind: 'gravel', rect: [4.73, G0 + 0.62, 0.15, GEND - G0 - 0.62] },
    { name: 'Lawn', kind: 'lawn', rect: [-0.15, G0 + 0.62, 4.25, GEND - G0 - 0.62] },
    { name: 'Next door garden', kind: 'lawn', rect: [-5.48, G0, 5.33, GEND - G0] },
    // Next door on the left is an end terrace with a shorter garden: an alley runs from our back gate,
    // across the back of their garden and down the side of their house to the street.
    { name: 'Next door garden', kind: 'lawn', rect: [4.88, G0, 5.33, ALLEY - G0] },
    { name: 'Alley', kind: 'path', rect: [4.88, ALLEY, 6.42, GEND - ALLEY] },
    { name: 'Alley', kind: 'path', rect: [10.36, -2.3, 0.94, GEND + 2.3] },
  ],
  fences: [
    { a: [-0.15, GEND], b: [11.3, GEND], h: 1.8, kind: 'closeboard' },
    { a: [-0.15, G0], b: [-0.15, GEND], h: 1.8, kind: 'closeboard' },
    { a: [4.88, G0], b: [4.88, ALLEY], h: 1.8, kind: 'closeboard' },
    { a: [4.88, ALLEY], b: [4.88, GEND], h: 1.8, kind: 'gate' },
    { a: [4.88, ALLEY], b: [10.36, ALLEY], h: 1.8, kind: 'closeboard' },
    { a: [10.36, D + T_EXT], b: [10.36, ALLEY], h: 1.8, kind: 'closeboard' },
    { a: [11.3, -0.3], b: [11.3, GEND], h: 1.8, kind: 'closeboard' },
  ],
  start: [2.88, -3.3, 180],
};
