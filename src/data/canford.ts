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
 * The house is 3.98 m wide and 7.85 m deep inside: the living room's longer side runs front to back.
 * That is confirmed by the brickwork in our photo of the front (4.34 m between the downpipes), by the
 * hall and stairs measured from the video, and by the published floor area.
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

const W = 3.98; // internal width
const D = 7.85; // internal depth: kitchen 3.02 + wall 0.1 + living room 4.73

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
// Up from the hall: three winders turning toward the back, a straight run along the party wall,
// then three winders turning onto the landing. Thirteen risers.
const SX = 3.1; // inner edge of the flight
const SW = W - SX; // flight width
const Z_BOT = 1.52; // front of the bottom winders (behind the WC)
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
  ...winders([SX, Z_RUN], [SX, Z_BOT], [W, Z_BOT], [W, Z_RUN]),
  ...Array.from({ length: STEPS }, (_, i): Pt[] => {
    const z0 = Z_RUN + i * GOING;
    return [[SX, z0], [W, z0], [W, z0 + GOING], [SX, z0 + GOING]];
  }),
  ...winders([SX, Z_TOP], [W, Z_TOP], [W, Z_TOP + SW], [SX, Z_TOP + SW]),
];
const Z_STAIR_END = Z_TOP + SW; // 4.78
const CUP_END = 4.73; // back wall of the under-stairs cupboard
const CUP = 3.07; // its long wall, with the door
const B2 = 2.68; // back wall of bedroom 2
const B1 = 4.83; // front wall of bedroom 1 (the bathroom sits between)

const WCB = 1.47; // back wall of the cloakroom
const UPC = 3.27; // wall of the cupboard in bedroom 2
const ENS = 3.13; // wall between bedroom 1 and the en suite
const WC = 3.03; // hall wall of the cloakroom
const BATH = 2.05; // landing wall of the bathroom
const LIFT = 0.2; // how far the ceiling over the bottom of the stairs is raised into the cupboard above

// ---------- built-in fittings ----------
const UNIT = '#f1f1ef';
const SHADE = '#efe6d6';
const sw = (level: number, x: number, z: number, rot: number, elev = 1.15): Fitting => ({ type: 'socket', name: 'Light switch', level, x, z, rot, w: 0.086, elev });
const sk = (level: number, x: number, z: number, rot: number, elev = 0.4): Fitting => ({ type: 'socket', name: 'Socket', level, x, z, rot, elev });
const fittings: Fitting[] = [
  // Kitchen, white units with black bow handles. Sink under the front window. Along the party wall from the
  // front: dishwasher, oven and hob, then a single cupboard into the corner. Along the hall wall: drawers, fridge freezer.
  { type: 'base', name: 'Corner unit', level: 0, x: 0.3, z: 0.3, w: 0.6, d: 0.6, color: UNIT },
  { type: 'sink', name: 'Sink', level: 0, x: 1.1, z: 0.3, w: 1.0, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 1.725, z: 0.3, w: 0.25, d: 0.6, color: UNIT },
  { type: 'dishwasher', name: 'Integrated dishwasher', level: 0, x: 0.3, z: 0.9, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'hob', name: 'Oven and hob', level: 0, x: 0.3, z: 1.5, rot: 270, w: 0.6, d: 0.6, color: UNIT },
  { type: 'base', name: 'Base unit', level: 0, x: 0.3, z: 2.11, rot: 270, w: 0.62, d: 0.6, color: UNIT },
  { type: 'base', name: 'Corner unit', level: 0, x: 0.3, z: 2.72, rot: 180, w: 0.6, d: 0.6, color: UNIT },
  { type: 'drawerunit', name: 'Drawers', level: 0, x: 0.925, z: 2.72, rot: 180, w: 0.65, d: 0.6, color: UNIT },
  { type: 'tall', name: 'Fridge freezer', level: 0, x: 1.55, z: 2.72, rot: 180, w: 0.6, d: 0.6, h: 2.17, color: UNIT },
  { type: 'wallunit', name: 'Boiler cupboard', level: 0, x: 0.2, z: 0.36, rot: 270, w: 0.6, d: 0.4, h: 0.92, elev: 1.42, color: UNIT },
  { type: 'wallunit', name: 'Wall unit', level: 0, x: 0.165, z: 0.93, rot: 270, w: 0.54, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'hood', name: 'Extractor', level: 0, x: 0.165, z: 1.5, rot: 270, w: 0.6, d: 0.33, h: 0.5, elev: 1.67, color: UNIT },
  { type: 'wallunit', name: 'Wall units', level: 0, x: 0.165, z: 2.3, rot: 270, w: 1.0, d: 0.33, h: 0.72, elev: 1.45, color: UNIT },
  { type: 'splashback', name: 'Splashback', level: 0, x: 0.005, z: 1.5, rot: 270, w: 0.6, d: 0.008, h: 0.76, elev: 0.91, color: '#c7cbce' },
  // the upstand carried round the corners the units don't cover
  { type: 'upstand', level: 0, x: 0.009, z: 0.3, rot: 270, w: 0.6, d: 0.018, h: 0.09, elev: 0.91 },
  { type: 'upstand', level: 0, x: 0.009, z: 2.62, rot: 270, w: 0.4, d: 0.018, h: 0.09, elev: 0.91 },
  { type: 'upstand', level: 0, x: 0.174, z: 2.811, rot: 180, w: 0.348, d: 0.018, h: 0.09, elev: 0.91 },
  { type: 'upstand', level: 0, x: 0.339, z: 2.91, rot: 270, w: 0.2, d: 0.018, h: 0.09, elev: 0.91 },
  { type: 'upstand', level: 0, x: 1.841, z: 0.3, rot: 90, w: 0.6, d: 0.018, h: 0.09, elev: 0.91 },
  { type: 'panrail', name: 'Hanging pan rack', level: 0, x: 0.86, z: 2.72, rot: 180, w: 0.62, d: 0.1, h: 0.9, elev: 1.5, color: '#1b1b1b' },
  { type: 'venetian', name: 'Venetian blind', level: 0, x: 1.105, z: -0.03, w: 0.8, d: 0.05, h: 1.0, elev: 1.08, color: '#f4f2ee' },
  // Downstairs WC: toilet under the window, little basin in the corner opposite, panel radiator beside it with the towel shelf over
  { type: 'toilet', level: 0, x: 3.55, z: 0.34, color: '#ffffff' },
  { type: 'cloakbasin', name: 'Cloakroom basin', level: 0, x: 3.76, z: WCB - 0.2, rot: 180, w: 0.42, d: 0.3, color: '#ffffff' },
  { type: 'radiator', level: 0, x: 3.31, z: WCB - 0.1, rot: 180, w: 0.38, h: 0.5, d: 0.08, elev: 0.2, color: '#f4f4f2' },
  { type: 'wallshelf', name: 'Towel shelf', level: 0, x: 3.31, z: WCB - 0.12, rot: 180, w: 0.3, d: 0.13, h: 0.025, elev: 1.42, color: '#5a3d2a' },
  // Bathroom: from the door, the bath runs along the left with a folding screen at the far end; half-pedestal
  // basin and WC side by side under a tiled ledge on the far wall; tall chrome radiator on the right.
  { type: 'bath', level: 1, x: 0.86, z: B1 - 0.4, w: 1.7, d: 0.7, color: '#ffffff', rot: 180 },
  { type: 'bathscreen', name: 'Shower screen', level: 1, x: 0.44, z: B1 - 0.73, w: 0.82, d: 0.02, h: 1.45, elev: 0.555, color: '#bfe3f2' },
  { type: 'showerset', name: 'Shower', level: 1, x: 0.012, z: B1 - 0.4, rot: 270, w: 0.3, d: 0.02, h: 0.95, elev: 1.0 },
  { type: 'ledge', name: 'Tiled ledge', level: 1, x: 0.07, z: (B2 + 0.05 + B1 - 0.75) / 2, rot: 270, w: B1 - B2 - 0.8, d: 0.14, h: 2.4 },
  { type: 'basin', level: 1, x: 0.35, z: B2 + 1.06, rot: 270, w: 0.56, d: 0.44, color: '#ffffff' },
  { type: 'toilet', level: 1, x: 0.47, z: B2 + 0.45, rot: 270, w: 0.36, d: 0.64, color: '#ffffff' },
  { type: 'towelrail', level: 1, x: 1.17, z: B2 + 0.13, w: 0.5, h: 1.25, elev: 0.35, d: 0.08, color: '#c8ccd0' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: BATH / 2 - 0.025, z: B1 - 0.054, rot: 180, w: BATH - 0.05, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: 0.004, z: B1 - 0.4, rot: 270, w: 0.7, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: BATH / 2 - 0.025, z: B2 + 0.054, w: BATH - 0.05, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'ceilinglight', level: 1, x: 1.05, z: 3.6, w: 0.32 },
  // En suite: long and narrow beside the stairs. Small shower at the front end, towel rail and basin opposite the door, WC at the back.
  { type: 'shower', level: 1, x: 3.58, z: B1 + 0.44, w: 0.78, d: 0.76, h: 2.0, color: '#ffffff' },
  { type: 'towelrail', level: 1, x: W - 0.07, z: 6.02, rot: 90, w: 0.5, h: 1.1, elev: 0.35, d: 0.08, color: '#c8ccd0' },
  { type: 'handbasin', name: 'Basin', level: 1, x: W - 0.2, z: 6.62, rot: 90, w: 0.46, d: 0.38, color: '#ffffff' },
  { type: 'toilet', level: 1, x: 3.56, z: D - 0.34, rot: 180, w: 0.36, d: 0.66, color: '#ffffff' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: W - 0.004, z: (B1 + 0.05 + D) / 2, rot: 90, w: D - B1 - 0.05, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: (ENS + 0.05 + W) / 2, z: D - 0.004, rot: 180, w: W - ENS - 0.05, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'tiles', name: 'Wall tiles', level: 1, x: (ENS + 0.05 + W) / 2, z: B1 + 0.054, w: W - ENS - 0.05, d: 0.008, h: 2.4, color: '#f4f4f2' },
  { type: 'ceilinglight', level: 1, x: 3.56, z: 6.4, w: 0.3 },
  // Radiators
  { type: 'radiator', level: 0, x: W - 0.05, z: 6.35, rot: 90, w: 1.1, h: 0.45, d: 0.09, elev: 0.55, color: '#f4f4f2' },
  { type: 'radiator', level: 0, x: 2.0, z: 2.5, rot: 270, w: 0.7, h: 0.6, d: 0.09, elev: 0.16, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.55, z: D - 0.05, rot: 180, w: 0.62, h: 0.45, d: 0.09, elev: 0.2, color: '#f4f4f2' },
  { type: 'radiator', level: 1, x: 1.8, z: 0.05, w: 0.5, h: 0.6, d: 0.09, elev: 0.16, color: '#f4f4f2' },
  // Curtains and blinds
  { type: 'curtains', name: 'Curtains', level: 0, x: 2.15, z: D - 0.12, rot: 180, w: 2.6, d: 0.14, h: 2.28, color: '#b0a18c' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 1.7, z: D + 0.05, rot: 180, w: 1.34, d: 0.05, h: 0.36, elev: 1.74, color: '#ded5c4' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 1.0, z: -0.05, w: 0.76, d: 0.05, h: 0.62, elev: 1.48, color: '#ded5c4' },
  { type: 'romanblind', name: 'Roman blind', level: 1, x: 2.6, z: -0.05, w: 0.76, d: 0.05, h: 0.72, elev: 1.38, color: '#ded5c4' },
  // Ceiling lights: tall linen drums in the main rooms
  { type: 'pendant', level: 0, x: 1.98, z: 6.35, w: 0.2, color: SHADE },
  { type: 'pendant', level: 0, x: 1.6, z: 4.3, w: 0.2, color: SHADE },
  { type: 'pendant', level: 0, x: 2.46, z: 1.2, w: 0.2, color: SHADE },
  { type: 'pendant', level: 0, x: 1.0, z: 1.35, w: 0.2, color: SHADE },
  { type: 'pendant', level: 0, x: 3.53, z: 0.78, w: 0.18, h: 0.45, elev: 1.95, color: SHADE },
  { type: 'pendant', level: 1, x: 1.54, z: 6.36, w: 0.2, color: SHADE },
  { type: 'pendant', level: 1, x: 1.65, z: 1.4, w: 0.2, color: SHADE },
  { type: 'pendant', level: 1, x: 2.58, z: 3.55, w: 0.2, color: SHADE },
  { type: 'smokealarm', level: 0, x: 1.98, z: 5.3 },
  { type: 'smokealarm', level: 0, x: 1.5, z: 1.9 },
  { type: 'smokealarm', level: 1, x: 2.58, z: 3.0 },
  // Sockets and switches
  sk(0, 0.005, 4.3, 270), sk(0, W - 0.005, 7.35, 90), sk(0, 0.005, 2.05, 270, 1.12), sk(0, 0.005, 1.0, 270, 1.12), sw(0, 2.02, 3.125, 0), sk(0, 1.6, 3.125, 0), sw(0, 2.974, 1.16, 90), sw(0, 1.956, 2.1, 270, 1.15),
  { type: 'thermostat', name: 'Heating control', level: 0, x: 1.98, z: 3.125, elev: 1.5 },
  sk(1, 0.005, 5.2, 270), sk(1, 0.005, 7.4, 270), sw(1, 2.15, B1 + 0.056, 0), sk(1, ENS - 0.056, 6.66, 90), sw(1, ENS - 0.056, 5.64, 90), sw(1, 2.18, B2 - 0.056, 180), sk(1, 0.005, 1.3, 270), sw(1, BATH + 0.056, 3.66, 270), sk(1, BATH + 0.056, 4.3, 270),
];

// Bannisters: white spindles and handrail. ya / yb are the heights of the stair nosing (or floor) at each end.
const RISE = L1 / 13;
const noseAt = (z: number) => 4 * RISE + ((z - Z_RUN) / GOING) * RISE; // along the straight run
const balustrades: Balustrade[] = [
  // up the open side of the flight, seen from the hall
  { level: 0, a: [SX, Z_RUN], b: [SX, 3.07], ya: noseAt(Z_RUN), yb: noseAt(3.07), newelA: true },
  // round the stair well on the landing
  { level: 1, a: [SX - 0.03, B2 + 0.1], b: [SX - 0.03, Z_TOP], ya: 0, yb: 0, newelA: true, newelB: true },
];

const NW = W + 2 * T_EXT + 0.02; // width of the houses either side
const PX = W + 0.15; // our boundary on the left; on the right it's at -0.15
const G0 = D + T_EXT; // back face of the house, where the garden starts
const GEND = G0 + 10.6; // back fence
const AX = PX + NW + 0.15; // the alley beside next door's house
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
        { kind: 'window', from: 0.7, to: 1.51, sill: 1.06, head: 2.1 }, // kitchen
        { kind: 'frontdoor', from: 1.955, to: 2.93, head: 2.1 },
        { kind: 'window', from: 3.38, to: 3.9, sill: 1.2, head: 2.1 }, // WC
      ],
      [
        { kind: 'window', from: 1.05, to: 1.42, sill: 0.02, head: 2.1, transom: 1.05 }, // side panel
        { kind: 'french', from: 1.42, to: 2.88, head: 2.1 },
        { kind: 'window', from: 2.88, to: 3.25, sill: 0.02, head: 2.1, transom: 1.05 }, // side panel
      ],
    ),
    // Kitchen opens off the hall (no door), opposite the WC door
    { level: 0, a: [1.9, 0], b: [1.9, 3.07], t: T_INT, openings: [{ kind: 'opening', from: 0.65, to: 1.98, head: 2.4 }] },
    // WC: opens out into the hall, hinged at the front-door end; the shoe rack hangs on its inside face
    { level: 0, a: [WC, 0], b: [WC, WCB], t: T_INT, openings: [{ kind: 'door', from: 0.3, to: 0.98, head: 2.0, into: [2.4, 0.7], decor: 'shoes' }] },
    { level: 0, a: [WC, WCB], b: [W, WCB], t: T_INT },
    // Hall / living room
    { level: 0, a: [0, 3.07], b: [SX, 3.07], t: T_INT, openings: [{ kind: 'door', from: 2.19, to: 2.95, head: 2.0, into: [2.5, 4.0], hinge: 'to' }] },
    // Under-stairs cupboard, opening into the living room (door on its long side, beside the hall door)
    { level: 0, a: [CUP, 3.07], b: [CUP, CUP_END], t: T_INT, openings: [{ kind: 'door', from: 3.86, to: 4.56, head: 2.0, into: [2.2, 4.2], hinge: 'to', decor: 'bag', cupboard: true }] },
    { level: 0, a: [CUP, CUP_END], b: [W, CUP_END], t: T_INT },

    // ---------- First floor ----------
    ...shell(
      1,
      [
        { kind: 'window', from: 0.6, to: 1.4, sill: 0.9, head: 2.1 }, // bedroom 2, by the bookshelf
        { kind: 'window', from: 2.2, to: 3.0, sill: 0.9, head: 2.1 }, // bedroom 2, over the desk
      ],
      [{ kind: 'window', from: 1.0, to: 2.4, sill: 0.9, head: 2.1 }], // bedroom 1
    ),
    // Bedroom 2: door at the front end of the landing; the recess over the WC, and the cupboard over the stairs
    { level: 1, a: [0, B2], b: [SX, B2], t: T_INT, openings: [{ kind: 'door', from: 2.3, to: 3.0, head: 2.0, into: [2.0, 2.0], hinge: 'to' }] },
    { level: 1, a: [UPC, WCB], b: [UPC, B2], t: T_INT, openings: [{ kind: 'door', from: 1.85, to: 2.55, head: 2.0, into: [2.6, 1.9], hinge: 'to', cupboard: true }] },
    { level: 1, a: [UPC, WCB], b: [W, WCB], t: T_INT },
    // hangs over the stair well: the football shirt is on this wall, facing you at the top of the stairs
    { level: 1, a: [SX, B2], b: [W, B2], t: T_INT, base: LIFT },
    // Bathroom off the landing (no window)
    { level: 1, a: [BATH, B2], b: [BATH, B1], t: T_INT, openings: [{ kind: 'door', from: 2.84, to: 3.54, head: 2.0, into: [1.5, 3.3], decor: 'towels' }] },
    // Bedroom 1: door in its front wall, at the back end of the landing (straight across from bedroom 2)
    { level: 1, a: [0, B1], b: [W, B1], t: T_INT, openings: [{ kind: 'door', from: 2.32, to: 3.0, head: 2.0, into: [2.0, 6.0], hinge: 'to', decor: 'coats' }] },
    // En suite: long and narrow beside the top of the stairs, door opening out into bedroom 1
    { level: 1, a: [ENS, B1], b: [ENS, D], t: T_INT, openings: [{ kind: 'door', from: 5.76, to: 6.44, head: 2.0, into: [2.2, 6.0], hinge: 'to', decor: 'robes' }] },
  ],
  rooms: [
    { name: 'Kitchen', level: 0, rects: [[0, 0, 1.85, 3.02]], finish: 'lvt', dims: '3.02 × 1.85 m' },
    { name: 'Hall', level: 0, rects: [[1.95, 0, 1.03, 3.02], [2.98, WCB + 0.05, SX - 2.98, 3.02 - WCB - 0.05]], finish: 'lvt', dims: '' },
    { name: 'WC', level: 0, rects: [[WC + 0.05, 0, W - WC - 0.05, WCB - 0.05]], finish: 'lvt' },
    { name: 'Living / dining', level: 0, rects: [[0, 3.12, CUP - 0.05, 4.73], [CUP - 0.05, CUP_END + 0.05, W - CUP + 0.05, D - CUP_END - 0.05]], finish: 'lvt', dims: '4.73 × 3.98 m' },
    { name: 'Cupboard', level: 0, rects: [[CUP + 0.05, 3.12, W - CUP - 0.05, CUP_END - 3.17]], finish: 'lvt' },

    { name: 'Bedroom 2', level: 1, rects: [[0, 0, UPC - 0.05, B2 - 0.05], [UPC - 0.05, 0, W - UPC + 0.05, WCB - 0.05]], finish: 'carpet', dims: '3.22 × 2.63 m' },
    { name: 'Cupboard', level: 1, rects: [[UPC + 0.05, WCB + 0.05, W - UPC - 0.05, B2 - WCB - 0.1]], finish: 'none' },
    { name: 'Bathroom', level: 1, rects: [[0, B2 + 0.05, BATH - 0.05, B1 - B2 - 0.1]], finish: 'lvt', dims: '2.00 × 2.05 m', turn: true },
    { name: 'Landing', level: 1, rects: [[BATH + 0.05, B2 + 0.05, SX - BATH - 0.05, B1 - B2 - 0.1]], finish: 'carpet', dims: '' },
    { name: 'Bedroom 1', level: 1, rects: [[0, B1 + 0.05, ENS - 0.05, D - B1 - 0.05]], finish: 'carpet', dims: '3.08 × 2.97 m' },
    { name: 'En suite', level: 1, rects: [[ENS + 0.05, B1 + 0.05, W - ENS - 0.05, D - B1 - 0.05]], finish: 'lvt' },
  ],
  stairs: [{ fromLevel: 0, treads, solidBeforeZ: 3.07 }],
  holes: [{ level: 1, rect: [SX, B2 - 0.05, SW, Z_STAIR_END - B2 + 0.05] }, { level: 1, rect: [UPC + 0.05, Z_BOT, W - UPC - 0.05, B2 - 0.05 - Z_BOT] }],
  balustrades,
  blocks: [
    // pipe boxing in the corner by the French doors, carrying on up through the en suite
    { level: 0, rect: [W - 0.16, D - 0.26, 0.16, 0.26], y0: 0, y1: 2.4 },
    { level: 1, rect: [W - 0.16, D - 0.26, 0.16, 0.26], y0: 0, y1: 2.4, tiled: true },
    { level: 0, rect: [0, 2.82, 0.33, 0.2], y0: 0.91, y1: 2.4 }, // pier between the wall units and the back wall
    // the cupboard over the stairs has its floor raised about knee height to clear your head on the way up
    { level: 1, rect: [UPC + 0.05, Z_BOT, W - UPC - 0.05, B2 - 0.05 - Z_BOT], y0: LIFT, y1: 0.45, top: 'carpet' },
    // boxed-in end of the bath
    { level: 1, rect: [1.715, B1 - 0.755, BATH - 0.05 - 1.715, 0.705], y0: 0, y1: 0.555, tiled: true },
  ],
  soffits: [{ level: 0, x: [CUP, W], line: [[3.12, 1.0], [3.86, 1.5], [4.56, 1.8], [CUP_END - 0.05, 1.83]] }],
  stairSpots: { bottom: [2.5, 1.95, -90], top: [2.6, 4.35, 25] },
  roof: { pitchDeg: 35, overhang: 0.3, outer: [-T_EXT, -T_EXT, W + 2 * T_EXT, D + 2 * T_EXT], plateY: PLATE, ridge: 'x' },
  finishes: {
    brick: '#b5553c',
    roof: '#45484d',
    windowOut: '#2e3236',
    windowIn: '#f6f6f4',
    frontDoor: '#141517',
    internalDoor: '#f7f7f5',
    walls: '#f1efec',
    ceiling: '#f4f2ed',
    floors: { lvt: '#7b6450', carpet: '#c9bca8', tile: '#e8e6e2', wood: '#9a7a58', vinyl: '#cfc6b8', none: '#dddddd' },
  },
  fittings,
  canopy: { x0: 1.14, x1: 3.84, depth: 0.7, y: 2.4 },
  neighbours: [
    [-T_EXT - NW + 0.02, -T_EXT, NW, D + 2 * T_EXT],
    [W + T_EXT - 0.02, -T_EXT, NW, D + 2 * T_EXT],
  ],
  backdrop: [
    // over the back fence: the garage gable and the flats either side of it
    { rect: [0.6, GEND + 2.6, 6.6, 6.5], eaves: 2.5, rise: 2.9, ridge: 'z', rows: [], cols: 0, faces: -1, roof: '#3b3f45' },
    { rect: [-11.5, GEND + 11, 12, 9], eaves: 7.6, rise: 3.6, ridge: 'x', rows: [1.0, 3.7, 6.3], cols: 5, faces: -1, roof: '#5b6066' },
    { rect: [6.2, GEND + 12.5, 13, 9], eaves: 7.6, rise: 3.4, ridge: 'x', rows: [1.0, 3.7, 6.3], cols: 5, faces: -1, roof: '#7a5145' },
    // across the road
    { rect: [-9.5, -27, 7.6, 8.5], eaves: 5.1, rise: 3.0, ridge: 'x', rows: [1.0, 3.6], cols: 3, faces: 1, roof: '#4a4e55' },
    { rect: [0.2, -27.6, 6.6, 8.5], eaves: 5.1, rise: 3.2, ridge: 'z', rows: [1.0, 3.6], cols: 2, faces: 1, roof: '#4a4e55' },
    { rect: [9.2, -27, 9.2, 8.5], eaves: 5.1, rise: 3.0, ridge: 'x', rows: [1.0, 3.6], cols: 4, faces: 1, roof: '#6f4b41' },
  ],
  ground: [
    { name: 'Road', kind: 'road', rect: [-14, -11, 34, 6.7] },
    { name: 'Pavement', kind: 'pavement', rect: [-14, -4.3, 34, 2.0] },
    { name: 'Kerb edging', kind: 'kerb', rect: [-14, -2.36, 34, 0.08] },
    { name: 'Front path', kind: 'path', rect: [1.95, -2.3, 0.98, 2.0] },
    { name: 'Front bed', kind: 'bark', rect: [-0.15, -2.3, 2.1, 2.0] },
    { name: 'Front bed', kind: 'bark', rect: [2.93, -2.3, PX - 2.93, 2.0] },
    { name: 'Next door front', kind: 'bark', rect: [-0.15 - NW, -2.3, NW, 2.0] },
    { name: 'Next door front', kind: 'bark', rect: [PX, -2.3, NW, 2.0] },
    // Rear garden as the builder left it: an L of slabs (a row along the back of the house and a
    // path up the left-hand fence), a gravel strip by the fence, and lawn
    { name: 'Slabs by the house', kind: 'patio', rect: [-0.15, G0, PX + 0.15, 0.62] },
    { name: 'Garden path', kind: 'path', rect: [PX - 0.78, G0 + 0.62, 0.63, GEND - G0 - 0.62] },
    { name: 'Gravel strip', kind: 'gravel', rect: [PX - 0.15, G0 + 0.62, 0.15, GEND - G0 - 0.62] },
    { name: 'Lawn', kind: 'lawn', rect: [-0.15, G0 + 0.62, PX - 0.63, GEND - G0 - 0.62] },
    { name: 'Next door garden', kind: 'lawn', rect: [-0.15 - NW, G0, NW, GEND - G0] },
    // Next door on the left is an end terrace with a shorter garden: an alley runs from our back gate,
    // across the back of their garden and down the side of their house to the street.
    { name: 'Next door garden', kind: 'lawn', rect: [PX, G0, NW + 0.15, ALLEY - G0] },
    { name: 'Alley', kind: 'path', rect: [PX, ALLEY, AX + 0.94 - PX, GEND - ALLEY] },
    { name: 'Alley', kind: 'path', rect: [AX, -2.3, 0.94, GEND + 2.3] },
  ],
  fences: [
    { a: [-0.15, GEND], b: [AX + 0.94, GEND], h: 1.8, kind: 'closeboard' },
    { a: [-0.15, G0], b: [-0.15, GEND], h: 1.8, kind: 'closeboard' },
    { a: [PX, G0], b: [PX, ALLEY], h: 1.8, kind: 'closeboard', rails: 1 },
    { a: [PX, ALLEY], b: [PX, GEND], h: 1.8, kind: 'gate' },
    { a: [PX, ALLEY], b: [AX, ALLEY], h: 1.8, kind: 'closeboard' },
    { a: [AX, D + T_EXT], b: [AX, ALLEY], h: 1.8, kind: 'closeboard' },
    { a: [AX + 0.94, -0.3], b: [AX + 0.94, GEND], h: 1.8, kind: 'closeboard' },
  ],
  start: [2.44, -3.3, 180],
};
