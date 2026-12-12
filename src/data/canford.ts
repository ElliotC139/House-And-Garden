import type { HouseDef, Wall } from '../types';

/*
 * Taylor Wimpey "The Canford": two-bedroom home, about 676 sq ft (62.8 m²).
 *
 * Room sizes come from published Canford brochure plans:
 *   Kitchen              3.02 × 1.85 m (9'11" × 6'1")
 *   Living / dining      4.73 × 3.98 m (15'6" × 13'1") max
 *   Bedroom 1            3.08 × 2.97 m (10'1" × 9'9")
 *   Bedroom 2            3.30 × 2.63 m (10'10" × 8'8")
 *
 * The arrangement (where the stairs, WC, bathroom and doors sit, which side
 * the kitchen is on, the plot and garden sizes) is a best guess at the
 * typical layout. Correct it here from your own plans and photos: every
 * number below is in metres, measured from the inside face of the front
 * wall (z = 0) and from the inside face of the side wall that is on your
 * RIGHT as you stand in the street looking at the front door (x = 0).
 * x grows toward your left; z grows toward the back garden.
 */

const T_EXT = 0.3; // external cavity wall
const T_INT = 0.1; // internal stud wall

const W = 4.73; // internal width
const D = 7.1; // internal depth

const L0 = 0; // ground floor finish
const L1 = 2.65; // first floor finish
const PLATE = 5.15; // top of external walls

// External walls for a storey, on the wall centreline.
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

export const canford: HouseDef = {
  name: 'The Canford',
  summary: 'Taylor Wimpey 2-bedroom home, about 676 sq ft',
  levels: [
    { name: 'Ground floor', y: L0, storey: L1 - L0, ceiling: 2.4 },
    { name: 'First floor', y: L1, storey: PLATE - L1, ceiling: 2.4 },
  ],
  footprint: [0, 0, W, D],
  walls: [
    // ---------- Ground floor ----------
    ...shell(
      0,
      [
        { kind: 'frontdoor', from: 0.95, to: 1.85, head: 2.1 },
        { kind: 'window', from: 2.15, to: 2.6, sill: 1.4, head: 2.1 }, // WC
        { kind: 'window', from: 3.2, to: 4.4, sill: 1.0, head: 2.1 }, // kitchen
      ],
      [
        { kind: 'french', from: 0.6, to: 2.2, head: 2.1 },
        { kind: 'window', from: 2.9, to: 4.3, sill: 0.9, head: 2.1 },
      ],
    ),
    // WC side and back walls
    { level: 0, a: [1.88, 0], b: [1.88, 1.5], t: T_INT, openings: [{ kind: 'door', from: 0.6, to: 1.35, head: 2.0 }] },
    { level: 0, a: [1.88, 1.5], b: [2.83, 1.5], t: T_INT },
    // Hall / kitchen partition
    { level: 0, a: [2.83, 0], b: [2.83, 3.07], t: T_INT },
    // Hall / living room and kitchen / living room
    {
      level: 0,
      a: [0, 3.07],
      b: [W, 3.07],
      t: T_INT,
      openings: [
        { kind: 'door', from: 1.95, to: 2.73, head: 2.0 },
        { kind: 'opening', from: 3.05, to: 4.55, head: 2.1 },
      ],
    },

    // ---------- First floor ----------
    ...shell(
      1,
      [{ kind: 'window', from: 2.4, to: 3.9, sill: 0.9, head: 2.1 }], // bedroom 2
      [
        { kind: 'window', from: 0.45, to: 1.1, sill: 1.3, head: 2.1 }, // bathroom
        { kind: 'window', from: 2.5, to: 4.0, sill: 0.9, head: 2.1 }, // bedroom 1
      ],
    ),
    // Balustrade beside the stair well
    { level: 1, a: [0.92, 0], b: [0.92, 2.94], t: 0.05, h: 0.95, low: true },
    // Bedroom 2 side and back walls
    { level: 1, a: [1.38, 0], b: [1.38, 2.68], t: T_INT },
    { level: 1, a: [1.38, 2.68], b: [W, 2.68], t: T_INT, openings: [{ kind: 'door', from: 1.55, to: 2.33, head: 2.0 }] },
    // Store cupboard
    { level: 1, a: [2.65, 2.68], b: [2.65, 4.08], t: T_INT, openings: [{ kind: 'door', from: 3.05, to: 3.75, head: 2.0 }] },
    // Landing / rear rooms
    {
      level: 1,
      a: [0, 4.08],
      b: [W, 4.08],
      t: T_INT,
      openings: [
        { kind: 'door', from: 0.4, to: 1.12, head: 2.0 },
        { kind: 'door', from: 1.75, to: 2.53, head: 2.0 },
      ],
    },
    // Bathroom / bedroom 1
    { level: 1, a: [1.6, 4.08], b: [1.6, D], t: T_INT },
  ],
  rooms: [
    { name: 'Kitchen', level: 0, rects: [[2.88, 0, 1.85, 3.02]], finish: 'tile', dims: '3.02 × 1.85 m' },
    { name: 'WC', level: 0, rects: [[1.93, 0, 0.85, 1.45]], finish: 'tile' },
    { name: 'Hall', level: 0, rects: [[0, 0, 1.83, 3.02], [1.83, 1.55, 0.95, 1.47]], finish: 'vinyl', dims: '' },
    { name: 'Living / dining', level: 0, rects: [[0, 3.12, W, 3.98]], finish: 'wood', dims: '4.73 × 3.98 m' },

    { name: 'Bedroom 1', level: 1, rects: [[1.65, 4.13, 3.08, 2.97]], finish: 'carpet', dims: '3.08 × 2.97 m' },
    { name: 'Bedroom 2', level: 1, rects: [[1.43, 0, 3.3, 2.63]], finish: 'carpet', dims: '3.30 × 2.63 m' },
    { name: 'Bathroom', level: 1, rects: [[0, 4.13, 1.55, 2.97]], finish: 'tile' },
    { name: 'Landing', level: 1, rects: [[0, 2.94, 2.6, 1.09], [0.94, 0, 0.39, 2.94], [1.33, 2.73, 1.27, 0.21]], finish: 'carpet', dims: '' },
    { name: 'Store', level: 1, rects: [[2.7, 2.73, 2.03, 1.3]], finish: 'carpet' },
  ],
  stairs: [{ fromLevel: 0, x: 0, w: 0.9, z0: 0.25, going: 0.22, risers: 13, dir: 1 }],
  roof: { pitchDeg: 35, overhang: 0.3, outer: [-T_EXT, -T_EXT, W + 2 * T_EXT, D + 2 * T_EXT], plateY: PLATE, ridge: 'x' },
  ground: [
    { name: 'Road', kind: 'road', rect: [-12, -15, 30, 6.5] },
    { name: 'Pavement', kind: 'pavement', rect: [-12, -8.5, 30, 2] },
    { name: 'Driveway', kind: 'drive', rect: [2.1, -6.5, 2.93, 6.2] },
    { name: 'Front path', kind: 'path', rect: [0.85, -6.5, 1.1, 6.2] },
    { name: 'Front lawn', kind: 'lawn', rect: [-1.3, -6.5, 2.15, 6.2] },
    { name: 'Front strip', kind: 'bed', rect: [1.95, -6.5, 0.15, 6.2] },
    { name: 'Side path', kind: 'path', rect: [-1.3, -0.3, 1.0, 7.7] },
    { name: 'Patio', kind: 'patio', rect: [-1.3, 7.4, 6.33, 3.0] },
    { name: 'Rear lawn', kind: 'lawn', rect: [-1.3, 10.4, 6.33, 8.0] },
  ],
  fences: [
    { a: [-1.3, 18.4], b: [5.03, 18.4], h: 1.8, kind: 'closeboard' },
    { a: [-1.3, 1.0], b: [-1.3, 18.4], h: 1.8, kind: 'closeboard' },
    { a: [5.03, 7.4], b: [5.03, 18.4], h: 1.8, kind: 'closeboard' },
    { a: [-1.3, 1.0], b: [-0.3, 1.0], h: 1.8, kind: 'gate' },
  ],
  start: [1.4, -5.8, 180],
};
