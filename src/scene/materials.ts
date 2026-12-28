import * as THREE from 'three';
import { patchMaterial } from './light';

// The material library. Texture maps live in public/tex (see tools/textures.py): scanned wood and
// fabrics, plus brick, fence, shed, gravel and sleepers taken from our own photos. Every UV in the
// app is in metres, so planks, bricks and weave come out at their true size.

/** What a surface is made of; decides texture, sheen and shininess. */
export type Surface =
  | 'plain' | 'crackle' | 'bedlinen' | 'wood' | 'rustic' | 'velvet' | 'fabric' | 'terry' | 'paint' | 'gloss' | 'metal' | 'chrome' | 'plastic' | 'ceramic' | 'leather'
  | 'lvt' | 'carpet' | 'brick' | 'roof' | 'plaster' | 'tiles' | 'quartz' | 'grass' | 'gravel' | 'paving' | 'bark' | 'tarmac' | 'fence' | 'shed'
  | 'sleeper' | 'stripes' | 'ticking' | 'jute' | 'wicker';

interface Def {
  map?: string;
  normal?: string;
  tile?: [number, number]; // metres covered by one repeat
  bump?: number; // strength of the relief
  rough: number;
  metal?: number;
  /** Mean linear colour of a texture that brings its own colour; without it the texture is neutral and takes any tint. */
  own?: [number, number, number];
}

const NEUTRAL = 0.5776; // linear value of the neutral maps' mean grey
const DEFS: Record<Surface, Def> = {
  plain: { rough: 0.85 },
  wood: { map: 'wood', normal: 'wood_n', tile: [1, 1], bump: 0.5, rough: 0.55 },
  rustic: { map: 'rustic', normal: 'rustic_n', tile: [1.1, 1.1], bump: 0.7, rough: 0.6 },
  velvet: { map: 'velvet', normal: 'velvet_n', tile: [0.7, 0.7], bump: 0.35, rough: 0.78 },
  fabric: { map: 'linen', normal: 'linen_n', tile: [0.45, 0.45], bump: 0.6, rough: 0.92 },
  crackle: { map: 'crackle', normal: 'crackle_n', tile: [1.224, 0.624], bump: 0.8, rough: 0.045, own: [0.008, 0.045, 0.026] },
  bedlinen: { normal: 'crumple_n', tile: [1.15, 1.15], bump: 0.5, rough: 0.92 },
  terry: { map: 'terry', normal: 'terry_n', tile: [0.22, 0.22], bump: 0.5, rough: 1 },
  paint: { rough: 0.42 },
  gloss: { rough: 0.16 },
  metal: { rough: 0.42, metal: 0.55 },
  chrome: { rough: 0.12, metal: 1 },
  plastic: { rough: 0.36 },
  ceramic: { rough: 0.08 },
  leather: { map: 'leather', normal: 'leather_n', tile: [0.6, 0.6], bump: 0.8, rough: 0.45 },
  lvt: { map: 'lvt', normal: 'lvt_n', tile: [2.4, 2.4], bump: 0.4, rough: 0.36, own: [0.214, 0.158, 0.107] },
  carpet: { map: 'carpet', normal: 'carpet_n', tile: [0.8, 0.8], bump: 0.5, rough: 1, own: [0.49, 0.435, 0.365] },
  brick: { map: 'brick', normal: 'brick_n', tile: [1.8, 1.8], bump: 1, rough: 0.92, own: [0.4, 0.12, 0.08] },
  roof: { map: 'slate', normal: 'slate_n', tile: [1.8, 1.9], bump: 1, rough: 0.7, own: [0.07, 0.075, 0.09] },
  plaster: { normal: 'plaster_n', tile: [0.7, 0.7], bump: 0.35, rough: 0.88 },
  tiles: { map: 'tiles', normal: 'tiles_n', tile: [1.2, 1.2], bump: 0.35, rough: 0.09, own: [0.85, 0.84, 0.81] },
  quartz: { map: 'worktop', tile: [0.6, 0.6], rough: 0.3, own: [0.76, 0.72, 0.66] },
  grass: { map: 'grass', normal: 'grass_n', tile: [1.3, 1.3], bump: 0.8, rough: 1, own: [0.08, 0.13, 0.03] },
  gravel: { map: 'gravel', normal: 'gravel_n', tile: [0.62, 0.62], bump: 1, rough: 0.85, own: [0.29, 0.21, 0.13] },
  paving: { map: 'slabs', normal: 'slabs_n', tile: [1.26, 1.26], bump: 0.8, rough: 0.85, own: [0.58, 0.54, 0.45] },
  bark: { map: 'bark', normal: 'bark_n', tile: [1.2, 1.2], bump: 1, rough: 1, own: [0.07, 0.038, 0.022] },
  tarmac: { map: 'tarmac', normal: 'tarmac_n', tile: [1.6, 1.6], bump: 0.7, rough: 0.92, own: [0.1, 0.1, 0.105] },
  fence: { map: 'fence', normal: 'fence_n', tile: [1.83, 1.65], bump: 0.9, rough: 0.85, own: [0.28, 0.165, 0.075] },
  shed: { map: 'shed', normal: 'shed_n', tile: [1.85, 1.75], bump: 0.9, rough: 0.8, own: [0.2, 0.07, 0.05] },
  sleeper: { map: 'sleeper', normal: 'sleeper_n', tile: [1.1, 0.275], bump: 1, rough: 0.95, own: [0.13, 0.1, 0.075] },
  stripes: { rough: 0.92, tile: [0.18, 0.18], normal: 'linen_n', bump: 0.6 },
  ticking: { rough: 0.92, tile: [0.1, 0.1], normal: 'linen_n', bump: 0.6 },
  jute: { map: 'jute', normal: 'jute_n', tile: [0.24, 0.24], bump: 0.9, rough: 1, own: [0.29, 0.2, 0.14] },
  wicker: { map: 'wicker', normal: 'wicker_n', tile: [0.3, 0.3], bump: 2.2, rough: 0.85 },
};

let maxAniso = 8, limit = 4096;
/** Phones get smaller pictures, so the whole house fits in their graphics memory. */
export function configureTextures(renderer: THREE.WebGLRenderer, phone = false) {
  limit = phone ? 1024 : 4096;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}
let onReady = () => {};
/** Called whenever a texture finishes loading, so the picture can be redrawn. */
export function onTextureReady(f: () => void) { onReady = f; }

const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
export function texture(path: string, tile: [number, number] = [1, 1], color = true): THREE.Texture {
  const key = `${path}|${tile}|${color}`;
  let t = texCache.get(key);
  if (!t) {
    t = loader.load(path, (q) => {
      const im = q.image as HTMLImageElement, max = color ? limit : limit / 2, k = max / Math.max(im.width, im.height);
      if (k < 1) {
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
        q.image = c;
        q.needsUpdate = true;
      }
      onReady();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile[0], 1 / tile[1]);
    t.anisotropy = maxAniso;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return t;
}

/** Striped cloth: the blind and headboard fabrics from the video, drawn so any base colour works. */
function stripeTexture(kind: 'stripes' | 'ticking', color: string): THREE.Texture {
  const key = kind + color;
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d')!;
  const base = new THREE.Color(color);
  if (kind === 'stripes') { // cream with fine dark pinstripes (Roman blinds)
    g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, 256, 32);
    g.fillStyle = '#5b564c';
    for (const x of [30, 158]) g.fillRect(x, 0, 5, 32);
    g.fillStyle = 'rgba(120,112,98,.35)';
    for (const x of [22, 41, 150, 169]) g.fillRect(x, 0, 2, 32);
  } else { // even green and cream ticking (the bed)
    g.fillStyle = '#e4dfcf'; g.fillRect(0, 0, 256, 32);
    g.fillStyle = '#' + base.clone().multiplyScalar(0.62).getHexString();
    for (let i = 0; i < 5; i++) { g.fillRect(i * 51.2 + 6, 0, 25, 32); }
    g.fillStyle = 'rgba(80,86,66,.5)';
    for (let i = 0; i < 5; i++) g.fillRect(i * 51.2 + 40, 0, 3, 32);
  }
  t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  const tile = DEFS[kind].tile!;
  t.repeat.set(1 / tile[0], 1 / tile[1]);
  texCache.set(key, t);
  return t;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, opts: { opacity?: number; rough?: number; metal?: number; kind?: Surface; double?: boolean } = {}): THREE.MeshStandardMaterial {
  const kind = opts.kind ?? 'plain';
  const key = `${color}|${opts.opacity ?? 1}|${opts.rough ?? ''}|${opts.metal ?? ''}|${kind}|${opts.double ?? ''}`;
  let m = mats.get(key);
  if (m) return m;
  const def = DEFS[kind];
  const opacity = opts.opacity ?? 1;
  const p: THREE.MeshPhysicalMaterialParameters = {
    color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
    roughness: opts.rough ?? def.rough, metalness: opts.metal ?? def.metal ?? 0,
  };
  const c = new THREE.Color(color);
  const albedo = c.clone();
  if (def.own) {
    // The texture brings its own colour; the chosen colour only shifts it gently.
    albedo.setRGB(...def.own);
    c.setRGB(1, 1, 1);
  } else if (def.map) c.multiplyScalar(1 / NEUTRAL);
  if (kind === 'stripes' || kind === 'ticking') { p.map = stripeTexture(kind, color); c.set('#ffffff'); }
  p.color = c;
  const tile = def.tile ?? [1, 1];
  if (def.map) p.map = texture(`./tex/${def.map}.webp`, tile);
  if (def.normal) {
    p.normalMap = texture(`./tex/${def.normal}.webp`, kind === 'stripes' || kind === 'ticking' ? [0.45, 0.45] : tile, false);
    p.normalScale = new THREE.Vector2(def.bump ?? 1, def.bump ?? 1);
  }
  if (opts.double) p.side = THREE.DoubleSide;
  p.shadowSide = THREE.DoubleSide; // both faces of a wall stop light, so none creeps round its edge
  if (kind === 'velvet') {
    m = new THREE.MeshPhysicalMaterial({ ...p, sheen: 1, sheenRoughness: 0.38, sheenColor: albedo.clone().lerp(new THREE.Color(1, 1, 1).multiplyScalar((albedo.r + albedo.g + albedo.b) / 3), 0.35).multiplyScalar(0.75) });
  } else m = new THREE.MeshStandardMaterial(p);
  m.userData.albedo = albedo;
  patchMaterial(m);
  mats.set(key, m);
  return m;
}

/** A material with a picture drawn on a canvas: soles, printed cloth, fir twigs. */
export function drawn(key: string, W: number, H: number, paint: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { rough?: number; cut?: number; double?: boolean } = {}): THREE.MeshStandardMaterial {
  const hit = mats.get('drawn' + key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; paint(g, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.8, alphaTest: o.cut ?? 0, side: o.cut || o.double ? THREE.DoubleSide : THREE.FrontSide });
  m.userData.albedo = new THREE.Color(0.2, 0.2, 0.2);
  patchMaterial(m);
  mats.set('drawn' + key, m);
  return m;
}

/** A lit lampshade: glows warm in the evening, plain linen in the day. */
const shades: THREE.MeshStandardMaterial[] = [];
let evening = false;
export function shadeMat(color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: new THREE.Color('#ffd6a6'), side: THREE.DoubleSide, normalMap: texture('./tex/linen_n.webp', [0.45, 0.45], false) });
  m.userData.albedo = new THREE.Color(color);
  m.emissiveIntensity = evening ? SHADE_GLOW : 0;
  patchMaterial(m);
  shades.push(m);
  return m;
}
const SHADE_GLOW = 2.4;
const glasses: THREE.MeshStandardMaterial[] = [];
/** Window glass: clear by day; at night it turns dark and mirrors the room. */
export function glassMat(): THREE.MeshStandardMaterial {
  if (glasses[0]) return glasses[0];
  const m = new THREE.MeshStandardMaterial({ color: '#dfeaea', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
  m.userData.glass = true;
  patchMaterial(m);
  glasses.push(m);
  return m;
}
export function setEveningMaterials(on: boolean) {
  evening = on;
  for (const m of shades) m.emissiveIntensity = on ? SHADE_GLOW * (m.userData.drum ?? 0.7) : 0;
  for (const m of glasses) { m.color.set(on ? '#2c343c' : '#dfeaea'); m.metalness = on ? 0.45 : 0; m.opacity = on ? 0.72 : 0.1; }
  for (const m of glows) m.emissiveIntensity = (m.userData.glow as number) * (on ? 1 : 0.25);
}
/** The cloth of a drum shade: white-hot beside the bulb, cream at the rims. inner = seen from below, looking up inside. */
export function drumMat(color: string, inner: boolean): THREE.MeshStandardMaterial {
  const key = `drum${color}${inner}`, hit = mats.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!, f = g.createLinearGradient(0, 0, 0, 128);
  for (const [t, k] of inner ? [[0, '#9a7448'], [0.35, '#e2b886'], [0.62, '#ffe4bd'], [1, '#d2a570']] as const : [[0, '#a9814f'], [0.25, '#d9ad78'], [0.55, '#fff0d8'], [0.75, '#fff2de'], [1, '#e6bf8d']] as const) f.addColorStop(t, k);
  g.fillStyle = f; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 128; i += 2) { g.fillStyle = `rgba(120,80,40,${0.02 + ((i * 37) % 11) * 0.006})`; g.fillRect(0, i, 64, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: new THREE.Color(1, 0.93, 0.84), emissiveMap: t, side: inner ? THREE.BackSide : THREE.FrontSide });
  m.userData.albedo = new THREE.Color(color); m.userData.drum = inner ? 0.62 : 1.15;
  m.emissiveIntensity = evening ? m.userData.drum * SHADE_GLOW : 0;
  patchMaterial(m); shades.push(m); mats.set(key, m);
  return m;
}
const glows: THREE.MeshStandardMaterial[] = [];
/** Something that gives off light itself: fairy lights, a TV standby light, oven clock. */
export function glowMat(color: string, strength: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: new THREE.Color(color), emissiveIntensity: strength * (evening ? 1 : 0.25) });
  m.userData.glow = strength;
  patchMaterial(m);
  glows.push(m);
  return m;
}

export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  if (f < 0) c.multiplyScalar(1 + f);
  else c.lerp(new THREE.Color('#ffffff'), f);
  return '#' + c.getHexString();
}

// ---------------------------------------------------------------- UVs in metres
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix3();
function project(n: THREE.Vector3, v: THREE.Vector3): [number, number] {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return [v.x, v.z];
  if (ax >= az) return [v.z * Math.sign(n.x || 1), v.y];
  return [-v.x * Math.sign(n.z || 1), v.y];
}
/** UVs from position (box projection). With a matrix they come from the world position, so patterns line up across pieces. */
export function boxUV(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4, swap = false, off = 0) {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  if (!nor) return geo;
  if (matrix) _m.getNormalMatrix(matrix);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(nor, i);
    if (matrix) { _v.applyMatrix4(matrix); _n.applyMatrix3(_m); }
    const [a, b] = project(_n, _v);
    uv[i * 2] = (swap ? b : a) + off;
    uv[i * 2 + 1] = (swap ? a : b) + off * 1.7;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
export function worldUV(mesh: THREE.Mesh) {
  mesh.updateWorldMatrix(true, false);
  boxUV(mesh.geometry, mesh.matrixWorld);
}
