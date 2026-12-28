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
  /** For doors: a point in the room the door swings into. */
  into?: [x: number, z: number];
  /** For doors: which end the hinges are at ('from' is the default). */
  hinge?: 'from' | 'to';
  /** Something hung on the room side of the door. */
  decor?: 'shoes' | 'coats' | 'robes' | 'bag' | 'towels';
  /** For doors: a cupboard door, shut unless you're at it. */
  cupboard?: boolean;
  /** Windows: height of a cross rail with a fixed pane below it. */
  transom?: number;
}

export interface Wall {
  level: number;
  a: [number, number]; // [x, z] centreline start
  b: [number, number]; // [x, z] centreline end
  t: number; // thickness
  h?: number; // height (defaults to the level's storey height)
  external?: boolean;
  /** Height the wall starts at, for walls hung over the stairs. */
  base?: number;
  openings?: Opening[];
}

export type Finish = 'carpet' | 'wood' | 'tile' | 'vinyl' | 'lvt' | 'none';

export interface Room {
  name: string;
  level: number;
  rects: Rect[];
  finish: Finish;
  /** Planks run side to side instead of front to back. */
  turn?: boolean;
  /** Size text as printed on the plan, e.g. "3.02 × 1.85 m". Defaults to the first rect. */
  dims?: string;
}

export type Pt = [x: number, z: number];

/** A flight of stairs as a list of treads, bottom first. Each tread is a polygon on plan. */
export interface Stair {
  fromLevel: number;
  treads: Pt[][];
  /** Treads in front of this z are solid down to the floor (the side of the flight seen from the hall). */
  solidBeforeZ?: number;
}

/** White spindle bannister along an edge; ya / yb are the floor or stair-nosing heights at each end. */
export interface Balustrade {
  level: number;
  a: Pt;
  b: Pt;
  ya: number;
  yb: number;
  newelA?: boolean;
  newelB?: boolean;
}

/** Something built in: kitchen units, bathroom suites, radiators. Uses catalogue shapes. */
export interface Fitting {
  type: string;
  name?: string;
  level: number;
  x: number;
  z: number;
  rot?: number;
  w?: number;
  d?: number;
  h?: number;
  elev?: number;
  color?: string;
}

export interface Level {
  name: string;
  y: number; // floor finish height
  storey: number; // floor-to-floor height (wall height)
  ceiling: number; // floor-to-ceiling
}

export type GroundKind = 'lawn' | 'patio' | 'path' | 'drive' | 'bed' | 'bark' | 'gravel' | 'deck' | 'pavement' | 'road' | 'verge' | 'kerb';

export interface GroundArea {
  name: string;
  kind: GroundKind;
  rect: Rect;
}

/** A plastered box: pipe boxing, piers, the raised floor over the stairs. */
export interface Block {
  level: number;
  rect: Rect;
  y0: number;
  y1: number;
  top?: Finish;
  tiled?: boolean;
}

export interface Fence {
  /** Which side shows the rails and posts (looking from a to b: 1 left, -1 right). */
  rails?: 1 | -1;
  a: [number, number];
  b: [number, number];
  h: number;
  kind: 'closeboard' | 'gate' | 'low' | 'hedge';
}

/** Colours of the finishes, taken from photos. */
export interface Finishes {
  brick: string;
  roof: string;
  windowOut: string; // outside face of window frames
  windowIn: string;
  frontDoor: string;
  internalDoor: string;
  walls: string;
  ceiling: string;
  floors: Record<string, string>; // by Room.finish
}

export interface Backdrop {
  rect: Rect;
  eaves: number;
  rise: number;
  ridge: 'x' | 'z';
  /** Window rows (sill heights) and how many across, on the side facing us. */
  rows: number[];
  cols: number;
  faces: 1 | -1; // which z side the windows are on
  roof: string;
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
  /** Holes in upper floors for the stairs. */
  holes: { level: number; rect: Rect }[];
  balustrades: Balustrade[];
  /** Smooth sloping ceilings under a stair: x from/to, and a line of [z, height] points. */
  soffits?: { level: number; x: [number, number]; line: [z: number, y: number][] }[];
  blocks: Block[];
  /** Where "Go upstairs / downstairs" puts you: [x, z, yawDeg]. */
  stairSpots: { bottom: [number, number, number]; top: [number, number, number] };
  roof: { pitchDeg: number; overhang: number; outer: Rect; plateY: number; ridge: 'x' | 'z' };
  finishes: Finishes;
  fittings: Fitting[];
  /** Front door canopy: from x0 to x1, sticking out depth, underside at height y. */
  canopy?: { x0: number; x1: number; depth: number; y: number };
  /** Houses either side (outer footprints), drawn as plain blocks. */
  neighbours: Rect[];
  /** Buildings further off, seen over the fence and across the road. */
  backdrop: Backdrop[];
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
  /** What it's made of (wood, velvet...); defaults to the catalogue's choice. */
  finish?: string;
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
  /** Layers with the same word here are versions of one another: exactly one of them shows at a time. */
  swap?: string;
}

export type ViewMode = 'plan' | 'orbit' | 'walk';
