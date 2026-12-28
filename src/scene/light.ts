import * as THREE from 'three';

// Baked light. tools/bake.c traces daylight (sun and sky through the real windows) and the evening
// lamps around the house, and stores the result as a 3D grid of light: how much arrives at each
// point and from which way. Every material then looks its light up from that grid, so walls fall
// off softly from the windows, corners go dark and furniture is lit by the room it stands in,
// wherever it is moved to.

export interface LightGrid { a: THREE.Data3DTexture; b: THREE.Data3DTexture; dim: [number, number, number]; data: Float32Array; /** The same without the light straight from the ceiling lamps. */ bounced?: LightGrid }
/** How many lamps can be lit for real at once. */
export const LAMPS = 7;
export const GRID_MIN = new THREE.Vector3(-0.3, -0.1, -0.3);
export const GRID_STEP = 0.125;

const ROOMS = 16;
const blank = (n: number) => { const t = new THREE.Data3DTexture(new Uint8Array(4 * n), 1, 1, 1); t.needsUpdate = true; return t; };
const U = {
  giA: { value: blank(1) as THREE.Data3DTexture },
  giB: { value: blank(1) as THREE.Data3DTexture },
  giSize: { value: new THREE.Vector3(1, 1, 1) },
  giOn: { value: 0 },
  /** x: gain, y: curve. By day the curve lifts the dim corners the way an eye adapts to them. */
  giGain: { value: new THREE.Vector2(1, 1) },
  /** Brightness where the current reflection picture was taken. */
  giRef: { value: 1 },
  /** Brightness of reflections on things outdoors (while indoors, the reflections come from an indoor picture). */
  giOut: { value: 1 },
  /** For each live lamp: the part of the house it reaches (x0, z0, x1, z1) and (y0, y1, 1 for a drum shade). */
  giLampA: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  giLampB: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  /** Every room's floor rectangle (x0, z0, x1, z1), ground floor first; giUp is where the first floor's start. */
  giRooms: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4()) },
  giStorey: { value: new THREE.Vector4(0, 2.4, 2.65, 5.05) },
  giUp: { value: 0 },
  /** For each live lamp: one bit per room rectangle its light can get into. */
  giLampR: { value: new Int32Array(LAMPS).fill(-1) },
  giLo: { value: new THREE.Vector3(-0.2, -0.05, -0.285) },
  giHi: { value: new THREE.Vector3(4.18, 5.12, 8.135) },
};
export const light = U;

THREE.ShaderChunk.lights_physical_pars_fragment = /* glsl */ `
uniform highp sampler3D giA; uniform mediump sampler3D giB; uniform vec3 giSize, giLo, giHi; uniform float giOn, giOut, giRef; uniform vec4 giRooms[${ROOMS}]; uniform vec4 giStorey; uniform int giUp; uniform vec2 giGain;
const vec3 GI_MIN = vec3(${GRID_MIN.toArray().map((v) => v.toFixed(3)).join(',')});
bool giInside(vec3 p) { return giOn > .5 && all(greaterThan(p, giLo)) && all(lessThan(p, giHi)); }
/** Which room this piece of surface belongs to, or -1 (a doorway, the stair well, outside). */
int giRoom = -1;
void giFindRoom(vec3 q) {
  bool up = q.y > giStorey.z - .05;
  int from = up ? giUp : 0, to = up ? ${ROOMS} : giUp;
  for (int i = from; i < to; i ++) {
    vec4 r = giRooms[i];
    if (q.x > r.x - .012 && q.z > r.y - .012 && q.x < r.z + .012 && q.z < r.w + .012) { giRoom = i; return; }
  }
}
/** Light arriving at p on a surface facing n; amb gets the average from all round. */
vec3 giLight(vec3 p, vec3 n, out vec3 amb) {
  // Keep the sample inside its own room: in a corner, the grid would otherwise blend in the light next door.
  if (giRoom >= 0) {
    vec4 r = giRooms[giRoom]; bool up = giRoom >= giUp;
    p.xz = clamp(p.xz, r.xy + .1, max(r.zw - .1, r.xy + .1));
    p.y = clamp(p.y, (up ? giStorey.z : giStorey.x) + .08, (up ? giStorey.w : giStorey.y) - .1);
  }
  vec3 uv = ((p - GI_MIN) / ${GRID_STEP.toFixed(3)} + .5) / giSize;
  amb = texture(giA, uv).rgb;
  float l = max(dot(amb, vec3(.2126,.7152,.0722)), 1e-4);
  amb = mix(vec3(l), amb, .62) * giGain.x * pow(l, giGain.y - 1.); // an eye mostly discounts the tint of bounced light
  vec3 d = texture(giB, uv).xyz * 4. - 2.;
  float c = dot(d, n);
  #ifdef DOUBLE_SIDED
    c = mix(c, abs(c), .75); // thin things (blinds, curtains, leaves) glow with the light behind them
  #endif
  float k = 1. + c;
  return amb * max(k, .12);
}
#if NUM_POINT_LIGHTS > 0
uniform vec4 giLampA[NUM_POINT_LIGHTS]; uniform vec4 giLampB[NUM_POINT_LIGHTS]; uniform int giLampR[NUM_POINT_LIGHTS];
/** Shapes a live lamp: nothing outside the rooms it reaches; a drum shade throws bright cones up and down. */
void giLamp(vec4 a, vec4 b, vec3 p, inout IncidentLight l) {
  l.visible = l.visible && p.x > a.x && p.z > a.y && p.x < a.z && p.z < a.w && p.y > b.x && p.y < b.y;
  if (!l.visible) { l.color = vec3(0.); return; }
  float up = abs((vec4(l.direction, 0.) * viewMatrix).y);
  if (b.z > .5) l.color *= .5 + 1.15 * smoothstep(.62, .92, up);
}
#endif
` + THREE.ShaderChunk.lights_physical_pars_fragment;

// Tone curve like a phone camera's: open shadows, true mid-tones, highlights that roll off softly and lose
// a little colour, as they do on film.
export const TONE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = max(color * toneMappingExposure, vec3(0.));
  float l = max(dot(color, vec3(.2126, .7152, .0722)), 1e-5), w = 5.;
  float m = l * (1. + l / (w * w)) / (1. + l);
  vec3 each = color * (1. + color / (w * w)) / (1. + color);
  vec3 c = mix(color * (m / l), each, .5);
  c = mix(c, smoothstep(vec3(-.02), vec3(.98), c), .55); // a touch of contrast
  return clamp(c, 0., 1.);
}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', TONE);
{
  const C = THREE.ShaderChunk, from = C.lights_fragment_begin, info = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
  const k = from.indexOf(info), re = 'RE_Direct( directLight', j = from.indexOf(re, k);
  C.lights_fragment_begin = 'vec3 giWp = ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz + cameraPosition;\nif ( giOn > .5 ) giFindRoom( giWp + inverseTransformDirection( nonPerturbedNormal, viewMatrix ) * .05 );\n' + from.slice(0, k) + info + '\nif ( giLampB[ i ].z > .5 && distance( pointLight.position, geometryPosition ) < .19 ) directLight.visible = false; // not its own shade\nif ( giRoom >= 0 && ( ( giLampR[ i ] >> giRoom ) & 1 ) == 0 ) directLight.visible = false; // no way in from there\ngiLamp( giLampA[ i ], giLampB[ i ], giWp, directLight );\n' + from.slice(k + info.length, j) + 'if ( directLight.visible ) ' + from.slice(j);
  // Lamp shadows that are crisp where things touch and soften with distance, as from a real lampshade.
  // (shadowRadius carries the size of the lamp in metres.)
  const sp = C.shadowmap_pars_fragment, a = sp.indexOf('float getPointShadow('), b = sp.lastIndexOf('#endif');
  if (a > 0) C.shadowmap_pars_fragment = `#ifndef GI_FIND\n#define GI_FIND 8\n#define GI_TAPS 16\n#endif\n` + sp.slice(0, a) + /* glsl */ `
  float giNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
  float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
    vec3 L = shadowCoord.xyz; float dist = length(L);
    if (dist > shadowCameraFar || dist < shadowCameraNear) return 1.;
    vec2 tx = vec2(1.) / (shadowMapSize * vec2(4., 2.));
    vec3 d = L / dist, u = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), w = cross(d, u);
    float range = shadowCameraFar - shadowCameraNear;
    // The surface itself is a plane through here: each sample is compared with where its own ray meets that
    // plane, so a wall seen at a slant doesn't cast a shadow on itself.
    vec3 g = cross(dFdx(L), dFdy(L)); float gl = length(g); g = gl > 1e-12 ? g / gl : d; float face = dot(L, g);
    float phi = giNoise() * 6.2831853, sum = 0., n = 0.;
    // Allow for the shadow map's own coarseness, which matters most where light skims a surface.
    float c = max(abs(face) / dist, .02), slack = (.006 + min(.075, 2.6 / shadowMapSize.x * dist * sqrt(max(0., 1. - c * c)) / c)) / range;
    float R = min(shadowRadius * 1.1, .14);
    #define GI_AT(o) (abs(dot(o, g)) > 1e-4 ? clamp(face / dot(o, g), dist * .55, dist * 1.8) : dist)
    for (int i = 0; i < GI_FIND; i ++) {
      float r = R * sqrt((float(i) + .5) / float(GI_FIND)), a = float(i) * 2.3999632 + phi;
      vec3 o = normalize(d + (u * cos(a) + w * sin(a)) * r);
      float z = unpackRGBAToDepth(texture2D(shadowMap, cubeToUV(o, tx.y)));
      if (z < (GI_AT(o) - shadowCameraNear) / range - slack) { sum += z; n += 1.; }
    }
    if (n < .5) return 1.;
    float zb = sum / n * range + shadowCameraNear;
    float pen = clamp(shadowRadius * (dist - zb) / (zb * dist), 1.2 / shadowMapSize.x, .14), lit = 0.;
    for (int i = 0; i < GI_TAPS; i ++) {
      float r = pen * sqrt((float(i) + .5) / float(GI_TAPS)), a = float(i) * 2.3999632 + phi;
      vec3 o = normalize(d + (u * cos(a) + w * sin(a)) * r);
      lit += texture2DCompare(shadowMap, cubeToUV(o, tx.y), (GI_AT(o) - shadowCameraNear) / range - slack);
    }
    return mix(1., lit / float(GI_TAPS), shadowIntensity);
  }
` + sp.slice(b);
}
/** Fewer samples on phones. Call before anything is drawn. */
export function shadowSamples(phone: boolean) {
  THREE.ShaderChunk.shadowmap_pars_fragment = `#define GI_FIND ${phone ? 5 : 8}\n#define GI_TAPS ${phone ? 8 : 16}\n` + THREE.ShaderChunk.shadowmap_pars_fragment;
}

THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps + /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
{
  vec3 giP = ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz + cameraPosition;
  vec3 giG = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
  if ( giInside( giP + giG * .06 ) ) {
    vec3 giN = inverseTransformDirection( normal, viewMatrix );
    vec3 amb; vec3 e = giLight( giP + giG * .11, giN, amb );
    irradiance = e;
    iblIrradiance = vec3( 0. );
    #if defined( RE_IndirectSpecular )
      // Reflections can't be brighter than the light in this part of the room.
      float occ = clamp(dot(amb, vec3(.2126,.7152,.0722)) / giRef, .3, 1.6);
      radiance *= occ;
    #endif
  } else {
    iblIrradiance *= giOut;
    #if defined( RE_IndirectSpecular )
      radiance *= giOut;
    #endif
  }
}
#endif
`;

/** Tells the shaders where the rooms are. */
export function setRooms(rooms: { level: number; rects: [number, number, number, number][] }[], storey: [number, number, number, number]) {
  const of = (lv: number) => rooms.filter((r) => r.level === lv).flatMap((r) => r.rects);
  const lower = of(0), all = [...lower, ...of(1)].slice(0, ROOMS);
  U.giUp.value = lower.length;
  U.giStorey.value.set(...storey);
  U.giRooms.value.forEach((v, i) => { const r = all[i]; if (r) v.set(r[0], r[1], r[0] + r[2], r[1] + r[3]); else v.set(1e3, 1e3, 1e3, 1e3); });
}

/** Gives a material access to the light grid. */
export function patchMaterial(m: THREE.Material) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); };
  m.customProgramCacheKey = () => 'lit';
}

/** Reads a baked grid: header (3 × uint16 size), then RGB9E5-like float RGB and a direction per point. */
export async function loadGrid(url: string): Promise<LightGrid> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`light ${r.status}`);
  let buf = await r.arrayBuffer();
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dim = [...new Uint16Array(buf, 0, 3)] as [number, number, number];
  const n = dim[0] * dim[1] * dim[2], two = new Uint16Array(buf, 0, 4)[3];
  const tex = (d: Uint16Array<ArrayBuffer> | Uint8Array<ArrayBuffer>, type: THREE.TextureDataType) => {
    const t = new THREE.Data3DTexture(d, ...dim);
    t.format = THREE.RGBAFormat; t.type = type;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  const read = (at: number): LightGrid => {
    const half = new Uint16Array(buf.slice(at, at + n * 6)), dir = new Uint8Array(buf, at + n * 6, n * 3);
    const A = new Uint16Array(n * 4), B = new Uint8Array(n * 4), data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { A[i * 4 + k] = half[i * 3 + k]; B[i * 4 + k] = dir[i * 3 + k]; data[i * 3 + k] = THREE.DataUtils.fromHalfFloat(half[i * 3 + k]); }
      A[i * 4 + 3] = 0x3c00; B[i * 4 + 3] = 255;
    }
    return { a: tex(A, THREE.HalfFloatType), b: tex(B, THREE.UnsignedByteType), dim, data };
  };
  const g = read(8);
  if (two) g.bounced = read(8 + n * 9);
  return g;
}
let current: LightGrid | null = null, shown: LightGrid | null = null;
/** @param live the ceiling lamps are being drawn as real lights, so the grid only adds the bounced light */
export function useGrid(g: LightGrid | null, live = false) {
  current = g;
  U.giOn.value = g ? 1 : 0;
  if (!g) return;
  if (live && g.bounced) g = g.bounced;
  shown = g;
  U.giA.value = g.a; U.giB.value = g.b;
  U.giSize.value.set(...g.dim);
}
/** Average brightness at a point, for the camera's exposure. Null outside the house. */
export function brightnessAt(p: THREE.Vector3, bounced = false): number | null {
  if (!current) return null;
  const { giLo: { value: lo }, giHi: { value: hi } } = U;
  if (p.x < lo.x || p.y < lo.y || p.z < lo.z || p.x > hi.x || p.y > hi.y || p.z > hi.z) return null;
  const [nx, ny, nz] = current.dim;
  const q = (v: number, m: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - m) / GRID_STEP)));
  const i = (q(p.z, GRID_MIN.z, nz) * ny + q(p.y, GRID_MIN.y, ny)) * nx + q(p.x, GRID_MIN.x, nx);
  const d = (bounced && shown ? shown : current).data;
  return (0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2]) ** U.giGain.value.y * U.giGain.value.x;
}
