import * as THREE from 'three';

/** Sky colours shared by the backdrop, the outdoor light and the light baker. */
export const DAY = {
  sun: new THREE.Color(3.3, 2.95, 2.45),
  dir: new THREE.Vector3(-0.42, 0.56, 0.72).normalize(), // a mid-afternoon sun over the back garden
  top: new THREE.Color(0.26, 0.42, 0.72),
  horizon: new THREE.Color(1.0, 1.02, 1.04),
  ground: new THREE.Color(0.2, 0.175, 0.14),
};
export const EVE = {
  sun: new THREE.Color(0, 0, 0),
  dir: new THREE.Vector3(0.5, 0.6, -0.4).normalize(),
  top: new THREE.Color(0.006, 0.009, 0.02),
  horizon: new THREE.Color(0.035, 0.032, 0.042),
  ground: new THREE.Color(0.006, 0.006, 0.007),
};

/** A soft British sky: blue overhead, pale at the horizon, broken cloud lit from the sun's side. */
export function makeSky(): THREE.Mesh & { set(evening: boolean): void } {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: DAY.top.clone() }, hor: { value: DAY.horizon.clone() }, sun: { value: DAY.dir.clone() }, glow: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      uniform vec3 top, hor, sun; uniform float glow; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i=0;i<6;i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(hor, top, pow(y, .5));
        float s = max(dot(v, sun), 0.);
        if (v.y > .01) {
          vec2 p = v.xz / (v.y + .16) * 1.25;
          float k = fbm(p + 4.), k2 = fbm(p + 4. + sun.xz * .22);
          float cover = smoothstep(.44, .74, k) * smoothstep(.01, .16, v.y);
          vec3 lit = mix(vec3(.62,.67,.76), vec3(1.35,1.32,1.28), clamp((k - k2) * 3.5 + .62, 0., 1.));
          c = mix(c, mix(hor * 1.4, lit, glow), cover * .85);
        }
        c += glow * (vec3(1.,.9,.72) * pow(s, 8.) * .22 + vec3(1.,.95,.85) * pow(s, 900.) * 30.);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m) as unknown as THREE.Mesh & { set(e: boolean): void };
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.set = (e) => { const s = e ? EVE : DAY; m.uniforms.top.value.copy(s.top); m.uniforms.hor.value.copy(s.horizon); m.uniforms.sun.value.copy(s.dir); m.uniforms.glow.value = e ? 0 : 1; };
  return mesh;
}
