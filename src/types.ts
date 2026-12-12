// Shared data shapes. All distances are metres.
// Coordinates (right-handed): z runs front→back (street at negative z, rear
// garden at positive z). Standing in the street facing the house, x = 0 is
// the right-hand side wall and x grows toward your left. (From the back
// garden looking at the house, x grows to your right.)
// y is up. Ground floor finish is y = 0.

export type Rect = [x: number, z: number, w: number, d: number];

export type OpeningKind = 'door' | 'frontdoor' | 'french' | 'window' | 'opening';

export interface Opening {
  kind: OpeningKind;
  /** Start and end along the wall's main axis (x for an x-running wall, z for a z-running wall). */
  from: number;
  to: number;
  sill?: number; // height of bottom above the floor (0 for doors)
  head?: number; // height of top above the floor
}

export interface Wall {
  level: number;
  a: [number, number]; // [x, z] centreline start
  b: [number, number]; // [x, z] centreline end
  t: number; // thickness
  h?: number; // height (defaults to the level's storey height)
  external?: boolean;
  low?: boolean; // balustrade / half wall
  openings?: Opening[];
}

export type Finish = 'carpet' | 'wood' | 'tile' | 'vinyl' | 'none';

export interface Room {
  name: string;
  level: number;
  rects: Rect[];
  finish: Finish;
  /** Size text as printed on the plan, e.g. "3.02 × 1.85 m". Defaults to the first rect. */
  dims?: string;
}

export interface Stair {
  fromLevel: number;
  x: number; // left edge
  w: number; // width
  z0: number; // first riser
  going: number;
  risers: number;
  dir: 1 | -1; // +1 climbs toward +z
}

export interface Level {
  name: string;
  y: number; // floor finish height
  storey: number; // floor-to-floor height (wall height)
  ceiling: number; // floor-to-ceiling
}

export type GroundKind = 'lawn' | 'patio' | 'path' | 'drive' | 'bed' | 'gravel' | 'deck' | 'pavement' | 'road' | 'verge';

export interface GroundArea {
  name: string;
  kind: GroundKind;
  rect: Rect;
}

export interface Fence {
  a: [number, number];
  b: [number, number];
  h: number;
  kind: 'closeboard' | 'gate' | 'low' | 'hedge';
}

export interface HouseDef {
  name: string;
  summary: string;
  levels: Level[];
  /** Internal footprint used for slabs and ceilings. */
  footprint: Rect;
  walls: Wall[];
  rooms: Room[];
  stairs: Stair[];
  roof: { pitchDeg: number; overhang: number; outer: Rect; plateY: number; ridge: 'x' | 'z' };
  ground: GroundArea[];
  fences: Fence[];
  /** Where the walk view starts: [x, z, yawDeg] (yaw 180 = facing into the house). */
  start: [number, number, number];
}

/** A piece of furniture or garden feature the family has, or is considering. */
export interface Item {
  id: string;
  type: string; // catalogue key
  name: string;
  layer: string; // layer id
  level: number; // 0 ground / garden, 1 first floor
  x: number;
  z: number;
  rot: number; // degrees about the vertical axis
  w: number; // width (x before rotation)
  d: number; // depth
  h: number; // height
  elev: number; // height of its base above the floor
  color: string; // #rrggbb
  notes?: string;
  updated?: number;
}

export type LayerKind = 'existing' | 'idea';

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  order: number;
  created?: number;
}

export type ViewMode = 'plan' | 'orbit' | 'walk';
