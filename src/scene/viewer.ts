import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { HouseDef, Item, ViewMode } from '../types';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { N8AOPass } from 'n8ao';
import { buildHouse, LOGIC, proxy, type HouseScene } from './house';
import { configureTextures, onTextureReady, setEveningMaterials } from './materials';
import { brightnessAt, light, loadGrid, useGrid, type LightGrid } from './light';
import { DAY, EVE, makeSky } from './sky';
import { buildItemGroup } from '../data/catalogue';


/** Rooms by day are far dimmer than the garden; like a photographer, open up for the interior. */
const DAY_FILL = 2.3;

/** high: full shading and sharp shadows; balanced: half-resolution shading (phones); fast: no extra shading. */
export type Quality = 'high' | 'balanced' | 'fast';
import type { Store } from '../store';
import { Walker } from './walker';
import { formatLen } from '../units';

export type Floor = 0 | 1 | 'all';

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly labels: CSS2DRenderer;
  readonly scene = new THREE.Scene();
  readonly persp: THREE.PerspectiveCamera;
  readonly walkCam: THREE.PerspectiveCamera;
  readonly ortho: THREE.OrthographicCamera;
  readonly orbit: OrbitControls;
  readonly plan: OrbitControls;
  readonly house: HouseScene;
  readonly walker: Walker;
  readonly itemsRoot = new THREE.Group();
  readonly itemGroups = new Map<string, THREE.Group>();
  itemObstacles: THREE.Object3D[] = [];

  mode: ViewMode = 'plan';
  floor: Floor = 0;
  selected: string | null = null;
  measuring = false;
  dirty = true;

  onSelect: (id: string | null) => void = () => {};
  onMeasure: (text: string) => void = () => {};
  onWalkMove: () => void = () => {};

  private sun: THREE.DirectionalLight;
  private composer: EffectComposer;
  private ao: InstanceType<typeof N8AOPass>;
  private quality: Quality = 'high';
  private skyMesh = makeSky();
  private hemi = new THREE.HemisphereLight();
  /** Lamps on furniture light the room for real in the evening; the few nearest you are lit, with shadows. */
  private pool: THREE.PointLight[] = [];
  private grids: { day?: LightGrid; eve?: LightGrid } = {};
  private envIn: THREE.Texture | null = null;
  private envOut!: { day: THREE.Texture; eve: THREE.Texture };
  private exposure = 1;
  evening = false;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private grid: THREE.GridHelper;
  private selBox = new THREE.Box3();
  private selHelper: THREE.Box3Helper;
  private selLabel: CSS2DObject;
  private ray = new THREE.Raycaster();
  private pointers = new Map<number, { x: number; y: number }>();
  private down: { x: number; y: number; t: number; id: number } | null = null;
  private drag: { id: string; plane: THREE.Plane; off: THREE.Vector3; moved: boolean; item: Item } | null = null;
  private mPts: THREE.Vector3[] = [];
  private mGroup = new THREE.Group();
  private hoverRing: THREE.Mesh;
  private last = performance.now();

  constructor(private el: HTMLElement, readonly def: HouseDef, private store: Store) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Nothing in the house moves except doors, so shadows are only redrawn when something changes.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    // Filmic tone mapping, like a camera: rich contrast, bright skies roll off softly.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.append(this.renderer.domElement);
    this.renderer.domElement.className = 'gl';
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    el.append(this.labels.domElement);
    configureTextures(this.renderer, mobile);
    onTextureReady(() => (this.dirty = true));
    this.ray.layers.enableAll();

    this.persp = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
    this.walkCam = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);

    // Outdoors: sun, sky and ground light. Indoors the baked light grid takes over (see light.ts).
    this.skyMesh.scale.setScalar(300);
    this.scene.add(this.skyMesh, this.hemi);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const outside = (e: boolean) => {
      const sc = new THREE.Scene(), k = makeSky(), g = e ? EVE : DAY;
      k.set(e); k.scale.setScalar(50);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: g.ground.clone().multiplyScalar(2) }));
      ground.position.y = -3;
      // rows of brick houses round the horizon
      const band = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 11, 40, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.14, 0.1).multiplyScalar(e ? 0.05 : 1), side: THREE.BackSide }));
      band.position.y = 1;
      sc.add(k, ground, band);
      return pmrem.fromScene(sc, 0).texture;
    };
    this.envOut = { day: outside(false), eve: outside(true) };
    this.scene.environment = this.envOut.day;
    // Indoors, chrome, glazed china and varnish mirror a photographed living room (Poly Haven, CC0).
    new EXRLoader().load('./tex/apartment.exr', (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      this.envIn = pmrem.fromEquirectangular(t).texture;
      t.dispose();
      this.updateEnvironment();
    }, undefined, () => {});

    this.sun = new THREE.DirectionalLight('#ffffff', 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
    const sc = this.sun.shadow.camera;
    sc.left = -12; sc.right = 13; sc.top = 14; sc.bottom = -12; sc.near = 1; sc.far = 70;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight('#ffd3a1', 0, 7, 2);
      l.castShadow = true;
      l.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
      l.shadow.camera.near = 0.06;
      l.shadow.bias = -0.002; l.shadow.normalBias = 0.02; l.shadow.radius = 5;
      l.visible = false;
      this.pool.push(l);
      this.scene.add(l);
    }

    this.house = buildHouse(def);
    this.scene.add(this.house.root, this.itemsRoot, this.mGroup);
    const c = this.house.bounds.getCenter(new THREE.Vector3());
    this.sun.target.position.set(c.x, 0, c.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(DAY.dir, 32);

    // Post-processing: ambient occlusion (soft contact shadows in corners and under
    // furniture), anti-aliasing, then tone mapping.
    this.composer = new EffectComposer(this.renderer);
    this.ao = new N8AOPass(this.scene, this.persp, 512, 512);
    (this.ao as unknown as { beautyRenderTarget: THREE.WebGLRenderTarget }).beautyRenderTarget.samples = 4;
    this.ao.configuration.aoRadius = 0.6;
    this.ao.configuration.distanceFalloff = 0.6;
    this.ao.configuration.intensity = 3.5;
    this.ao.configuration.gammaCorrection = false;
    this.ao.setQualityMode('Medium');
    this.composer.addPass(this.ao);
    // A soft glow around bright windows, lamps and sunlit surfaces.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.16, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Colour grade: a touch more contrast and saturation, warm highlights, cool shadows, gentle vignette.
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, contrast: { value: 1.03 }, saturation: { value: 1.06 }, vignette: { value: 0.22 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float contrast, saturation, vignette; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 col = c.rgb;
          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(l), col, saturation);
          col = (col - 0.5) * contrast + 0.5;
          vec2 d = vUv - 0.5;
          col *= 1.0 - vignette * dot(d, d) * 1.5;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
        }`,
    });
    this.composer.addPass(this.grade);
    this.composer.addPass(new SMAAPass(512, 512));
    this.setQuality(mobile ? 'balanced' : 'high');

    this.grid = new THREE.GridHelper(60, 60, '#7d8b86', '#7d8b86');
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.18;
    this.grid.position.set(Math.round(c.x), 0.012, Math.round(c.z));
    this.scene.add(this.grid);

    this.selHelper = new THREE.Box3Helper(this.selBox, new THREE.Color('#ff7a1a'));
    const hm = this.selHelper.material as THREE.LineBasicMaterial;
    hm.depthTest = false;
    hm.transparent = true;
    this.selHelper.renderOrder = 999;
    this.selHelper.visible = false;
    this.scene.add(this.selHelper);
    const sl = document.createElement('div');
    sl.className = 'sel-label';
    this.selLabel = new CSS2DObject(sl);
    this.selLabel.visible = false;
    this.scene.add(this.selLabel);

    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.3, 40),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.renderOrder = 998;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    // Our pointer handlers go first so they can switch the camera controls off while dragging an item.
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => this.pointerDown(e));
    dom.addEventListener('pointermove', (e) => this.pointerMove(e));
    dom.addEventListener('pointerup', (e) => this.pointerUp(e));
    dom.addEventListener('pointercancel', (e) => this.pointerUp(e, true));
    dom.addEventListener('pointerleave', () => {
      this.hoverRing.visible = false;
      this.dirty = true;
    });
    dom.addEventListener('wheel', (e) => {
      if (this.mode === 'walk') {
        e.preventDefault();
        this.walker.nudge(-Math.sign(e.deltaY) * 0.5);
      }
    }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    this.orbit = new OrbitControls(this.persp, dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.12;
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.03;
    this.orbit.minDistance = 1.5;
    this.orbit.maxDistance = 90;
    this.orbit.addEventListener('change', () => (this.dirty = true));

    this.plan = new OrbitControls(this.ortho, dom);
    this.plan.enableRotate = false;
    this.plan.minPolarAngle = this.plan.maxPolarAngle = 0;
    this.plan.minAzimuthAngle = this.plan.maxAzimuthAngle = Math.PI;
    this.plan.screenSpacePanning = true;
    this.plan.zoomToCursor = true;
    this.plan.minZoom = 0.3;
    this.plan.maxZoom = 12;
    this.plan.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.plan.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.plan.enableDamping = true;
    this.plan.dampingFactor = 0.2;
    this.plan.addEventListener('change', () => (this.dirty = true));

    this.walker = new Walker(this);

    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.fit();
    this.applyVisibility();
    requestAnimationFrame((t) => this.loop(t));
    document.addEventListener('visibilitychange', () => (this.last = performance.now()));
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.ao.configuration.halfRes = q !== 'high';
    this.ao.configuration.intensity = q === 'high' ? 2.6 : 2.1;
    this.ao.configuration.aoRadius = 0.6;
    this.ao.setQualityMode('Medium');
    this.ao.configuration.denoiseRadius = q === 'high' ? 12 : 8;
    const size = q === 'high' ? 4096 : q === 'balanced' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  // ---------- view state ----------
  setMode(m: ViewMode) {
    this.mode = m;
    this.orbit.enabled = m === 'orbit';
    this.plan.enabled = m === 'plan';
    this.hoverRing.visible = false;
    if (m === 'walk') this.walker.enter();
    this.updateLight();
    this.applyVisibility();
    this.fit(true);
    this.dirty = true;
  }

  /** Day or evening: which light is on, what the lamps, windows and sky do. */
  setEvening(on: boolean) {
    this.evening = on;
    setEveningMaterials(on);
    this.updateLight();
    if (on && !this.grids.eve) this.loadLight('eve');
  }
  async loadLight(k: 'day' | 'eve') {
    try {
      this.grids[k] = await loadGrid(`./light/${k}.bin`);
    } catch { return; }
    this.updateLight();
  }
  private updateLight() {
    const plan = this.mode === 'plan', eve = this.evening && !plan, S = eve ? EVE : DAY;
    this.scene.background = plan ? new THREE.Color('#e4e6e1') : null;
    this.skyMesh.visible = !plan;
    this.skyMesh.set(eve);
    this.scene.fog = plan ? null : new THREE.Fog(S.horizon.clone().multiplyScalar(0.8), 45, 300);
    this.sun.color.copy(S.sun);
    this.sun.intensity = eve ? 0 : plan ? 0.35 : 1;
    this.sun.visible = !eve;
    this.sun.castShadow = !plan;
    this.hemi.color.copy(S.horizon).lerp(S.top, 0.3);
    this.hemi.groundColor.copy(S.ground);
    this.hemi.intensity = eve ? 6 : 1.7;
    light.giGain.value.set(eve ? 1 : DAY_FILL, eve ? 1 : 0.68);
    this.forgetViews();
    if (eve ? this.grids.eve : this.grids.day) useGrid((eve ? this.grids.eve : this.grids.day)!);
    this.placeLamps(true);
    this.updateEnvironment();
    this.renderer.shadowMap.needsUpdate = true;
    this.exposure = 0;
    this.dirty = true;
  }
  private inside = false;
  private updateEnvironment() {
    const eve = this.evening && this.mode !== 'plan';
    this.inside = this.mode === 'plan' || (this.mode === 'walk' && brightnessAt(this.walkCam.position) !== null);
    const room = this.mode === 'walk' && this.inside ? this.roomAt(this.walkCam.position) : null;
    const own = room ? this.reflections(room) : null;
    const e = own?.tex ?? (this.inside && this.envIn ? this.envIn : eve ? this.envOut.eve : this.envOut.day);
    light.giRef.value = own ? own.level : this.inside ? 3.1 : eve ? 2 : 0.6;
    if (this.scene.environment !== e) { this.scene.environment = e; this.dirty = true; }
    this.scene.environmentIntensity = 1;
    light.giOut.value = this.inside && this.envIn ? (eve ? 0.015 : 0.7) : 1;
  }
  private roomAt(p: THREE.Vector3) {
    const lv = p.y > this.def.levels[1].y ? 1 : 0;
    return this.def.rooms.find((r) => r.level === lv && r.rects.some(([x, z, w, d]) => p.x >= x - 0.1 && p.x <= x + w + 0.1 && p.z >= z - 0.1 && p.z <= z + d + 0.1)) ?? null;
  }
  /** What mirrors, chrome and glass see: a picture taken all round from the middle of the room you're in. */
  private views = new Map<string, { tex: THREE.Texture; rt: THREE.WebGLRenderTarget; level: number }>();
  private taking = false;
  private reflections(room: HouseDef['rooms'][number]) {
    const key = `${room.name}${room.level}${this.evening ? 'e' : 'd'}`, hit = this.views.get(key);
    if (hit) return hit;
    if (this.taking || !(this.evening ? this.grids.eve : this.grids.day)) return null;
    this.taking = true;
    const [x, z, w, d] = room.rects[0], y = this.def.levels[room.level].y + 1.45, at = new THREE.Vector3(x + w / 2, y, z + d / 2);
    if (at.distanceTo(this.walkCam.position) > 2.2) at.lerp(this.walkCam.position, 0.4);
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.12, 120, rt);
    cam.position.copy(at);
    const hide = [this.selHelper, this.hoverRing, this.grid], was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    if (this.envIn) this.scene.environment = this.envIn;
    light.giRef.value = 3.1;
    cam.update(this.renderer, this.scene);
    hide.forEach((o, i) => (o.visible = was[i]));
    const pm = new THREE.PMREMGenerator(this.renderer), out = pm.fromCubemap(rt.texture);
    pm.dispose(); rt.dispose();
    const v = { tex: out.texture, rt: out, level: Math.max(0.05, brightnessAt(at) ?? 1) };
    this.views.set(key, v);
    this.taking = false;
    return v;
  }
  private forgetViews() { for (const v of this.views.values()) v.rt.dispose(); this.views.clear(); }
  /** Puts the pool of real lights in the furniture lamps closest to the viewer. */
  private lampKey = '';
  private placeLamps(force = false) {
    if (!this.evening || this.mode === 'plan') { for (const l of this.pool) l.visible = false; this.lampKey = ''; return; }
    const eye = this.mode === 'walk' ? this.walkCam.position : this.orbit.target, all: { p: THREE.Vector3; w: number; d: number }[] = [];
    for (const g of this.itemGroups.values()) if (g.visible) g.traverse((o) => { if (o.userData.lamp) { const p = o.getWorldPosition(new THREE.Vector3()); all.push({ p, w: o.userData.lamp, d: p.distanceTo(eye) + Math.abs(p.y - eye.y) * 3 }); } });
    all.sort((a, b) => a.d - b.d);
    const use = all.slice(0, this.pool.length), key = use.map((l) => l.p.toArray().map((v) => v.toFixed(2))).sort().join();
    if (key === this.lampKey && !force) return;
    this.lampKey = key;
    this.pool.forEach((l, i) => { const u = use[i]; l.visible = true; l.intensity = u ? u.w * 1.5 : 0; if (u) l.position.copy(u.p); });
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }
  /** Like an eye or a camera, the picture brightens indoors and settles outside. */
  private expose(dt: number): boolean {
    const eve = this.evening && this.mode !== 'plan';
    let want: number;
    if (this.mode === 'walk') {
      const f = this.walker.forward(), p = this.walkCam.position, b0 = brightnessAt(p), b1 = brightnessAt(p.clone().addScaledVector(f, 1.1));
      if (b0 === null) want = eve ? 3 : 0.62;
      else { const b = b0 * 0.45 + (b1 ?? b0) * 0.55; want = eve ? THREE.MathUtils.clamp(1.15 / (b + 0.18), 0.75, 3.2) : THREE.MathUtils.clamp(1.9 / (b + 0.2), 0.95, 3.8); }
    } else want = this.mode === 'plan' ? 2.3 : this.floor === 'all' ? (eve ? 1.6 : 0.62) : eve ? 1.25 : 1.15;
    if (!this.exposure) this.exposure = want;
    const e = this.exposure + (want - this.exposure) * Math.min(1, dt * 2.2);
    const moved = Math.abs(want - e) > 0.004;
    this.exposure = moved ? e : want;
    this.renderer.toneMappingExposure = this.exposure;
    return moved;
  }
  /** Everything built in, as coloured triangles, for tools/bake.c. */
  bakeScene(evening: boolean): Float32Array {
    const S = evening ? EVE : DAY, tri: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), H = this.house;
    H.root.updateMatrixWorld(true);
    H.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.proxy) return;
      if (H.doors.some((d) => { for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p === d.leaf) return !/front/.test(d.leaf.name) && d.centre.z > 0.01 && d.centre.z < 7.39; return false; })) return; // inner doors stand open
      const logicOnly = m.layers.mask === 1 << LOGIC;
      if (logicOnly) return;
      const mt = m.material as THREE.MeshStandardMaterial;
      if (mt.transparent || mt.userData.glass || m.userData.sheer) return;
      c.copy(mt.userData.albedo instanceof THREE.Color ? mt.userData.albedo : mt.color); // (a cloned material's userData loses its class)
      const g = m.geometry, p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count;
      const shadeCloth = mt.side === THREE.DoubleSide && mt.emissive.r > 0.5;
      if (shadeCloth || mt.userData.glow) return;
      const big = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox!);
      void big;
      for (let i = 0; i < n; i += 3) {
        const q: number[] = [];
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); q.push(v.x, v.y, v.z); }
        tri.push(...q, Math.min(0.92, c.r), Math.min(0.92, c.g), Math.min(0.92, c.b), 0, 0, 0);
      }
    });
    // rooms without a window have their light on in the day too
    const lamps = evening ? H.lamps : H.lamps.filter((l) => l.kind === 'flush' || (l.y > 2.7 && l.x > 2.9 && l.x < 3.3)), out = new Float32Array(17 + tri.length + lamps.length * 7), I = new Int32Array(out.buffer);
    I[0] = tri.length / 15; I[1] = lamps.length;
    out.set([...S.dir.toArray(), S.sun.r, S.sun.g, S.sun.b, ...S.top.toArray(), ...S.horizon.toArray(), ...S.ground.toArray()], 2);
    out.set(tri, 17);
    lamps.forEach((l, i) => out.set([l.x, l.y, l.z, ...(l.kind === 'pendant' ? [1.36, 1.06, 0.74] : [1.42, 1.4, 1.34]).map((v) => v * (evening ? 1 : 0.16)), l.kind === 'pendant' ? 0 : 1], 17 + tri.length + i * 7));
    return out;
  }

  setFloor(f: Floor) {
    this.floor = f;
    this.applyVisibility();
    if (this.mode === 'orbit') {
      const y = f === 1 ? this.def.levels[1].y : 0;
      this.orbit.target.y = y + 0.5;
    }
    this.dirty = true;
  }

  get camera(): THREE.Camera {
    return this.mode === 'plan' ? this.ortho : this.mode === 'walk' ? this.walkCam : this.persp;
  }

  showsUpper() {
    return this.mode === 'walk' || this.floor !== 0;
  }

  applyVisibility() {
    const s = this.store;
    const upper = this.showsUpper();
    this.house.levels[1].visible = upper;
    const roofOn = !s.isHidden('roof') && (this.mode === 'walk' || (this.mode === 'orbit' && this.floor === 'all'));
    this.house.roof.visible = roofOn;
    this.house.garden.visible = !s.isHidden('garden');
    // Next door only makes sense when you see the whole house; it would hide a cut-away floor.
    this.house.neighbours.visible = !s.isHidden('neighbours') && (this.mode === 'walk' || (this.mode === 'orbit' && this.floor === 'all'));
    this.house.fittings.visible = !s.isHidden('fittings');
    for (const f of this.house.fittings.children) f.visible = f.userData.fittingLevel === 0 || upper;
    const labelLevel = this.mode === 'walk' ? -1 : this.floor === 'all' ? (roofOn ? -1 : 1) : this.floor;
    for (const l of this.house.labels) l.obj.visible = !s.isHidden('labels') && l.level === labelLevel;
    this.grid.visible = this.mode === 'plan' && !s.isHidden('grid');
    this.grid.position.y = (this.floor === 1 ? this.def.levels[1].y : 0) + 0.012;
    for (const [id, g] of this.itemGroups) {
      const it = s.items.get(id);
      g.visible = !!it && !s.isHidden(it.layer) && (it.level === 0 || upper);
      // Indoors you can't see the furniture on the other floor, except up or down the stair well.
      if (g.visible && it && this.mode === 'walk' && this.zone !== 'both' && it.level !== this.zone && !/^print/.test(it.type)) g.visible = false;
    }
    if (this.mode === 'walk') for (const f of this.house.fittings.children) if (this.zone === 0 && f.userData.fittingLevel === 1) f.visible = false;
    this.updateSelection();
    this.placeLamps(true);
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  /** Which floor's contents can be seen from where you stand when walking. */
  private zone: 0 | 1 | 'both' = 'both';
  private updateZone() {
    const p = this.walkCam.position, up = this.def.levels[1].y, foot = p.y - 1.6, inside = brightnessAt(p) !== null;
    const z = !inside || (foot > 0.25 && foot < up - 0.1) ? 'both' : foot >= up - 0.1 ? 1 : 0;
    if (z !== this.zone) { this.zone = z; this.applyVisibility(); }
  }

  // ---------- items ----------
  syncItems(ids?: string[]) {
    const s = this.store;
    const todo = ids ?? [...new Set([...this.itemGroups.keys(), ...s.items.keys()])];
    for (const id of todo) {
      const old = this.itemGroups.get(id);
      if (old) {
        this.itemsRoot.remove(old);
        old.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.itemGroups.delete(id);
      }
      const it = s.items.get(id);
      if (!it) continue;
      const g = buildItemGroup(it.type, it.w, it.d, it.h, it.color, false, it.finish);
      g.position.set(it.x, this.house.groundY(it.x, it.z, it.level) + it.elev, it.z);
      g.rotation.y = THREE.MathUtils.degToRad(-it.rot);
      g.userData.itemId = id;
      g.traverse((o) => (o.userData.itemId = id));
      this.itemsRoot.add(g);
      this.itemGroups.set(id, g);
    }
    if (this.selected && !s.items.has(this.selected)) this.select(null);
    // Walking bumps into a plain box round each piece, not into every cushion.
    this.forgetViews();
    this.itemObstacles = [];
    for (const [id, g] of this.itemGroups) {
      const it = s.items.get(id)!;
      if (it.h <= 0.3 || it.elev >= 1) continue;
      const m = proxy(new THREE.Box3(new THREE.Vector3(-it.w / 2, 0, -it.d / 2), new THREE.Vector3(it.w / 2, it.h, it.d / 2)));
      m.userData.itemId = id;
      m.applyMatrix4(new THREE.Matrix4().compose(g.position, g.quaternion, g.scale));
      m.updateMatrixWorld(true);
      this.itemObstacles.push(m);
    }
    this.applyVisibility();
  }

  select(id: string | null) {
    this.selected = id;
    this.updateSelection();
    this.onSelect(id);
    this.dirty = true;
  }

  updateSelection() {
    const g = this.selected ? this.itemGroups.get(this.selected) : undefined;
    const it = this.selected ? this.store.items.get(this.selected) : undefined;
    if (!g || !it || !g.visible) {
      this.selHelper.visible = false;
      this.selLabel.visible = false;
      return;
    }
    this.selBox.setFromObject(g);
    this.selHelper.visible = true;
    const u = this.store.prefs.units;
    this.selLabel.element.textContent = `${formatLen(it.w, u)} × ${formatLen(it.d, u)}`;
    this.selLabel.position.set((this.selBox.min.x + this.selBox.max.x) / 2, this.selBox.max.y + 0.05, (this.selBox.min.z + this.selBox.max.z) / 2);
    this.selLabel.visible = this.mode !== 'walk';
  }

  /** A good spot for a new item: the middle of what you're looking at. */
  dropPoint(level: number): { x: number; z: number } {
    if (this.mode === 'walk') {
      const f = this.walker.forward();
      return { x: this.walker.pos.x + f.x * 1.5, z: this.walker.pos.z + f.z * 1.5 };
    }
    const ctl = this.mode === 'plan' ? this.plan : this.orbit;
    const y = level === 1 ? this.def.levels[1].y : 0;
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const p = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p)) return { x: p.x, z: p.z };
    return { x: ctl.target.x, z: ctl.target.z };
  }

  // ---------- camera framing ----------
  fit(keepIfSet = false) {
    const b = this.house.bounds;
    const c = b.getCenter(new THREE.Vector3());
    if (this.mode === 'plan') {
      if (keepIfSet && this.placed.plan) return;
      this.plan.target.set(c.x, 0, c.z);
      this.ortho.position.set(c.x, 80, c.z - 0.001);
      const size = b.getSize(new THREE.Vector3());
      const aspect = this.aspect();
      this.ortho.zoom = Math.min((this.viewH * aspect) / (size.x + 2), this.viewH / (size.z + 2));
      this.ortho.updateProjectionMatrix();
      this.plan.update();
      this.placed.plan = true;
    } else if (this.mode === 'orbit') {
      if (keepIfSet && this.placed.orbit) return;
      const h = this.house.houseBounds.getCenter(new THREE.Vector3());
      this.orbit.target.set(h.x, 1.2, h.z + 2);
      this.persp.position.set(h.x + 14, 13, h.z - 12);
      this.orbit.update();
      this.placed.orbit = true;
    } else {
      // walk: nothing to fit
    }
    this.dirty = true;
  }

  private viewH = 30;
  private placed = { plan: false, orbit: false };
  private aspect() {
    const r = this.el.getBoundingClientRect();
    return Math.max(0.1, r.width / Math.max(1, r.height));
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
    this.persp.aspect = w / h;
    this.persp.fov = w < h ? 60 : 45;
    this.persp.updateProjectionMatrix();
    this.walkCam.aspect = w / h;
    this.walkCam.fov = w < h ? 80 : 70;
    this.walkCam.updateProjectionMatrix();
    const a = w / h;
    this.ortho.left = (-this.viewH * a) / 2;
    this.ortho.right = (this.viewH * a) / 2;
    this.ortho.top = this.viewH / 2;
    this.ortho.bottom = -this.viewH / 2;
    this.ortho.updateProjectionMatrix();
    this.dirty = true;
  }

  // ---------- picking ----------
  ndc(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  shown(o: THREE.Object3D) {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  /** First visible thing under the pointer, ignoring helpers. */
  hit(e: { clientX: number; clientY: number }, targets: THREE.Object3D[]) {
    this.ray.setFromCamera(this.ndc(e), this.camera);
    const hits = this.ray.intersectObjects(targets, true);
    return hits.find((h) => this.shown(h.object) && (h.object as THREE.Mesh).isMesh && !(h.object as THREE.Mesh).userData.helper);
  }

  pickItem(e: { clientX: number; clientY: number }): string | null {
    const targets = [this.itemsRoot, ...this.house.levels, this.house.roof, this.house.garden, this.house.fittings];
    const h = this.hit(e, targets);
    // Ceilings and roofs shouldn't hide furniture in the plan and 3D views.
    if (h && h.object.userData.itemId) return h.object.userData.itemId;
    if (this.mode !== 'walk') {
      const h2 = this.hit(e, [this.itemsRoot]);
      if (h2 && (!h || h.object.userData.ceiling || this.mode === 'plan')) return h2.object.userData.itemId ?? null;
    }
    return null;
  }

  // ---------- pointer handling ----------
  private pointerDown(e: PointerEvent) {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size > 1) {
      this.cancelDrag();
      this.down = null;
      if (this.mode === 'walk') this.walker.pointerUp(e);
      return;
    }
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    if (this.mode === 'walk') {
      this.walker.pointerDown(e);
      return;
    }
    if (this.measuring || !this.store.canEdit || e.button !== 0) return;
    const id = this.pickItem(e);
    if (!id) return;
    const touch = e.pointerType !== 'mouse';
    if (touch && id !== this.selected) return; // on touch, tap to select first, then drag
    const it = this.store.items.get(id);
    if (!it) return;
    if (id !== this.selected) this.select(id);
    const y = this.house.groundY(it.x, it.z, it.level);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    this.ray.setFromCamera(this.ndc(e), this.camera);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(plane, p)) return;
    this.drag = { id, plane, off: new THREE.Vector3(it.x - p.x, 0, it.z - p.z), moved: false, item: { ...it } };
    this.orbit.enabled = this.plan.enabled = false;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }

  private pointerMove(e: PointerEvent) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.drag) {
      this.ray.setFromCamera(this.ndc(e), this.camera);
      const p = new THREE.Vector3();
      if (!this.ray.ray.intersectPlane(this.drag.plane, p)) return;
      const snap = (v: number) => Math.round(v / 0.05) * 0.05;
      const it = this.store.items.get(this.drag.id);
      if (!it) return;
      const nx = snap(p.x + this.drag.off.x), nz = snap(p.z + this.drag.off.z);
      if (nx !== it.x || nz !== it.z) {
        this.drag.moved = true;
        this.store.previewItem({ ...it, x: nx, z: nz });
      }
      return;
    }
    if (this.mode === 'walk') {
      this.walker.pointerMove(e);
      if (e.pointerType === 'mouse' && !this.walker.looking) this.updateHover(e);
    }
  }

  private pointerUp(e: PointerEvent, cancelled = false) {
    this.pointers.delete(e.pointerId);
    if (this.drag) {
      const d = this.drag;
      this.drag = null;
      this.orbit.enabled = this.mode === 'orbit';
      this.plan.enabled = this.mode === 'plan';
      const it = this.store.items.get(d.id);
      if (d.moved && it) {
        // Put the original back for undo, then commit the move.
        this.store.previewItem(d.item);
        this.store.putItem(it);
      }
      if (d.moved) {
        this.down = null;
        return;
      }
    }
    if (this.mode === 'walk') this.walker.pointerUp(e);
    const dn = this.down;
    this.down = null;
    if (cancelled || !dn || dn.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - dn.x, e.clientY - dn.y);
    if (moved > 8 || performance.now() - dn.t > 600) return;
    this.tap(e);
  }

  private cancelDrag() {
    if (!this.drag) return;
    this.store.previewItem(this.drag.item);
    this.drag = null;
    this.orbit.enabled = this.mode === 'orbit';
    this.plan.enabled = this.mode === 'plan';
  }

  private tap(e: PointerEvent) {
    if (this.measuring) {
      const h = this.hit(e, [this.house.root, this.itemsRoot]);
      if (h) this.addMeasurePoint(h.point);
      return;
    }
    if (this.mode === 'walk') {
      const h = this.hit(e, [this.house.root, this.itemsRoot]);
      if (!h) return;
      if (h.object.userData.itemId) {
        this.select(h.object.userData.itemId);
        return;
      }
      if (h.object.userData.walkable && h.face && h.face.normal.y > 0.5) this.walker.glideTo(h.point);
      else if (h.object.userData.walkable) this.walker.glideTo(h.point);
      return;
    }
    this.select(this.pickItem(e));
  }

  private updateHover(e: PointerEvent) {
    const h = this.hit(e, [this.house.root, this.itemsRoot]);
    const ok = !!h && !!h.object.userData.walkable && !h.object.userData.itemId;
    this.hoverRing.visible = ok;
    if (ok && h) this.hoverRing.position.set(h.point.x, h.point.y + 0.02, h.point.z);
    this.dirty = true;
  }

  // ---------- measuring ----------
  setMeasuring(on: boolean) {
    this.measuring = on;
    this.mPts = [];
    this.mGroup.clear();
    this.onMeasure(on ? 'Tap two points to measure between them' : '');
    this.dirty = true;
  }

  private addMeasurePoint(p: THREE.Vector3) {
    if (this.mPts.length >= 2) {
      this.mPts = [];
      this.mGroup.clear();
    }
    this.mPts.push(p.clone());
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10), new THREE.MeshBasicMaterial({ color: '#ff3d71', depthTest: false }));
    dot.position.copy(p);
    dot.renderOrder = 1000;
    dot.userData.helper = true;
    this.mGroup.add(dot);
    if (this.mPts.length === 2) {
      const [a, b] = this.mPts;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: '#ff3d71', depthTest: false }));
      line.renderOrder = 1000;
      this.mGroup.add(line);
      const dist = a.distanceTo(b);
      const flat = Math.hypot(a.x - b.x, a.z - b.z);
      const u = this.store.prefs.units;
      const el = document.createElement('div');
      el.className = 'measure-label';
      el.textContent = formatLen(dist, u);
      const lab = new CSS2DObject(el);
      lab.position.copy(a).lerp(b, 0.5);
      this.mGroup.add(lab);
      const extra = Math.abs(dist - flat) > 0.05 ? ` (${formatLen(flat, u)} across, ${formatLen(Math.abs(a.y - b.y), u)} up)` : '';
      this.onMeasure(`${formatLen(dist, u)}${extra}. Tap again to start a new measurement.`);
    } else {
      this.onMeasure('Now tap the second point');
    }
    this.dirty = true;
  }

  /** Doors stand open in the plan and 3D views; when walking they open as you reach them and close behind you. */
  private animateDoors(dt: number): boolean {
    let moving = false;
    const p = this.walker.pos;
    for (const d of this.house.doors) {
      let target = 1;
      if (this.mode === 'walk') {
        const dy = Math.abs(d.centre.y - p.y);
        const dist = Math.hypot(d.centre.x - p.x, d.centre.z - p.z);
        target = dy < 1.2 && dist < 1.4 ? 1 : 0;
      }
      if (d.t === target) continue;
      d.t = target > d.t ? Math.min(target, d.t + dt * 2.2) : Math.max(target, d.t - dt * 1.6);
      const e = d.t * d.t * (3 - 2 * d.t);
      let diff = d.openRot - d.closedRot;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      d.leaf.rotation.y = d.closedRot + diff * e;
      d.leaf.position.lerpVectors(d.closedPos, d.openPos, e);
      moving = true;
    }
    return moving;
  }

  // ---------- frame loop ----------
  private loop(t: number) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    let need = this.dirty;
    if (this.mode === 'walk') {
      if (this.walker.update(dt)) {
        need = true;
        this.onWalkMove();
      }
    } else if (this.mode === 'orbit') need = this.orbit.update() || need;
    else need = this.plan.update() || need;
    if (this.animateDoors(dt)) { need = true; this.renderer.shadowMap.needsUpdate = true; }
    if (this.mode === 'walk' && need) { this.updateZone(); this.placeLamps(); this.updateEnvironment(); }
    if (this.expose(dt)) need = true;
    if (!need) return;
    this.dirty = false;
    if (this.selected) this.updateSelection();
    if (this.quality !== 'fast') {
      this.ao.camera = this.camera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.labels.render(this.scene, this.camera);
  }
}
