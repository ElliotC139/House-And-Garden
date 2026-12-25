import * as THREE from 'three';

// Baked light. tools/bake.c traces daylight (sun and sky through the real windows) and the evening
// lamps around the house, and stores the result as a 3D grid of light: how much arrives at each
// point and from which way. Every material then looks its light up from that grid, so walls fall
// off softly from the windows, corners go dark and furniture is lit by the room it stands in,
// wherever it is moved to.

export interface LightGrid { a: THREE.Data3DTexture; b: THREE.Data3DTexture; dim: [number, number, number]; data: Float32Array }
export const GRID_MIN = new THREE.Vector3(-0.3, -0.1, -0.3);
export const GRID_STEP = 0.125;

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
  giLo: { value: new THREE.Vector3(-0.2, -0.05, -0.285) },
  giHi: { value: new THREE.Vector3(4.93, 5.12, 7.685) },
};
export const light = U;

THREE.ShaderChunk.lights_physical_pars_fragment = /* glsl */ `
uniform highp sampler3D giA; uniform mediump sampler3D giB; uniform vec3 giSize, giLo, giHi; uniform float giOn, giOut, giRef; uniform vec2 giGain;
const vec3 GI_MIN = vec3(${GRID_MIN.toArray().map((v) => v.toFixed(3)).join(',')});
bool giInside(vec3 p) { return giOn > .5 && all(greaterThan(p, giLo)) && all(lessThan(p, giHi)); }
/** Light arriving at p on a surface facing n; amb gets the average from all round. */
vec3 giLight(vec3 p, vec3 n, out vec3 amb) {
  vec3 uv = ((p - GI_MIN) / ${GRID_STEP.toFixed(3)} + .5) / giSize;
  amb = texture(giA, uv).rgb;
  float l = max(dot(amb, vec3(.2126,.7152,.0722)), 1e-4);
  amb *= giGain.x * pow(l, giGain.y - 1.);
  vec3 d = texture(giB, uv).xyz * 4. - 2.;
  float c = dot(d, n);
  #ifdef DOUBLE_SIDED
    c = mix(c, abs(c), .75); // thin things (blinds, curtains, leaves) glow with the light behind them
  #endif
  float k = 1. + c;
  return amb * max(k, .12);
}
` + THREE.ShaderChunk.lights_physical_pars_fragment;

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
      float occ = clamp(dot(amb, vec3(.2126,.7152,.0722)) / giRef, .12, 1.6);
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
  const n = dim[0] * dim[1] * dim[2];
  const half = new Uint16Array(buf, 8, n * 3);
  const dir = new Uint8Array(buf, 8 + n * 6, n * 3);
  const A = new Uint16Array(n * 4), B = new Uint8Array(n * 4), data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { A[i * 4 + k] = half[i * 3 + k]; B[i * 4 + k] = dir[i * 3 + k]; data[i * 3 + k] = THREE.DataUtils.fromHalfFloat(half[i * 3 + k]); }
    A[i * 4 + 3] = 0x3c00; B[i * 4 + 3] = 255;
  }
  const tex = (d: Uint16Array<ArrayBuffer> | Uint8Array<ArrayBuffer>, type: THREE.TextureDataType) => {
    const t = new THREE.Data3DTexture(d, ...dim);
    t.format = THREE.RGBAFormat; t.type = type;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  return { a: tex(A, THREE.HalfFloatType), b: tex(B, THREE.UnsignedByteType), dim, data };
}
let current: LightGrid | null = null;
export function useGrid(g: LightGrid | null) {
  current = g;
  U.giOn.value = g ? 1 : 0;
  if (!g) return;
  U.giA.value = g.a; U.giB.value = g.b;
  U.giSize.value.set(...g.dim);
}
/** Average brightness at a point, for the camera's exposure. Null outside the house. */
export function brightnessAt(p: THREE.Vector3): number | null {
  if (!current) return null;
  const { giLo: { value: lo }, giHi: { value: hi } } = U;
  if (p.x < lo.x || p.y < lo.y || p.z < lo.z || p.x > hi.x || p.y > hi.y || p.z > hi.z) return null;
  const [nx, ny, nz] = current.dim;
  const q = (v: number, m: number, n: number) => Math.min(n - 1, Math.max(0, Math.round((v - m) / GRID_STEP)));
  const i = (q(p.z, GRID_MIN.z, nz) * ny + q(p.y, GRID_MIN.y, ny)) * nx + q(p.x, GRID_MIN.x, nx);
  const d = current.data;
  return (0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2]) ** U.giGain.value.y * U.giGain.value.x;
}
