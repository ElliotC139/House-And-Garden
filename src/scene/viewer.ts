import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { HouseDef, Item, ViewMode } from '../types';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { N8AOPass } from 'n8ao';
import { buildHouse, LOGIC, proxy, type Door, type HouseScene } from './house';
import { configureTextures, onTextureReady, setEveningMaterials } from './materials';
import { TONE, brightnessAt, LAMPS, light, loadGrid, setRooms, shadowSamples, useGrid, type LightGrid } from './light';
import { DAY, EVE, makeSky } from './sky';
import { buildItemGroup } from '../data/catalogue';


/** Rooms by day are far dimmer than the garden; like a photographer, open up for the interior. */
const DAY_FILL = 2.3;

/** high: full shading and sharp shadows; balanced: half-resolution shading (phones); fast: no extra shading. */
export type Quality = 'high' | 'balanced' | 'fast';
import type { Store } from '../store';
import { LookingGlass } from './mirror';
import { Walker } from './walker';
import { formatLen } from '../units';

/** Brightness and colour of the ceiling lights: warm white bulbs in linen shades, daylight-white bathroom fittings. */
const LAMP = { pendant: [1.62, 1.44, 1.27], flush: [1.5, 1.56, 1.6] } as const;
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
  /** In the evening the ceiling lights and furniture lamps nearest you are real lights with soft shadows. */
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
    this.renderer.toneMapping = THREE.CustomToneMapping; // see light.ts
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
    shadowSamples(mobile);
    for (let i = 0; i < LAMPS; i++) {
      const l = new THREE.PointLight('#ffffff', 0, 9, 2);
      l.castShadow = true;
      l.shadow.mapSize.setScalar(mobile ? 384 : 768);
      l.shadow.camera.near = 0.06; l.shadow.camera.far = 9;
      l.shadow.bias = -0.0022; l.shadow.normalBias = 0.012; l.shadow.radius = 0.1;
      l.shadow.autoUpdate = false;
      l.visible = false;
      this.pool.push(l);
      this.scene.add(l);
    }

    setRooms(def.rooms as Parameters<typeof setRooms>[0], [def.levels[0].y, def.levels[0].y + def.levels[0].ceiling, def.levels[1].y, def.levels[1].y + def.levels[1].ceiling]);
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
    // Colour grade: a touch more contrast and saturation, warm highlights, cool shadows, gentle vignette.
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, contrast: { value: 1.03 }, saturation: { value: 1.08 }, vignette: { value: 0.22 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float contrast, saturation, vignette, toneMappingExposure; varying vec2 vUv;
        ${TONE}
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 col = CustomToneMapping(c.rgb);
          col = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, col));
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
    this.glass = new LookingGlass(this.scene, mobile);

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
    this.ao.configuration.intensity = q === 'high' ? 2.2 : 1.8;
    this.ao.configuration.aoRadius = 0.34;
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
    this.wantEvening = on;
    // Wait for the evening's light to arrive, so no room is ever seen half lit.
    if (on && !this.grids.eve) { this.loadLight('eve').then(() => { if (this.wantEvening && !this.evening) this.switchLight(true); }); return; }
    this.switchLight(on);
  }
  private wantEvening = false;
  private switchLight(on: boolean) {
    this.evening = on;
    setEveningMaterials(on);
    this.updateLight();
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
    this.hemi.color.copy(S.horizon).lerp(S.top, eve ? 0.3 : 0.08);
    this.hemi.groundColor.copy(S.ground);
    this.hemi.intensity = eve ? 6 : 1.7;
    light.giGain.value.set(eve ? 1 : DAY_FILL, eve ? 1 : 0.68);
    this.forgetViews();
    if (eve ? this.grids.eve : this.grids.day) useGrid((eve ? this.grids.eve : this.grids.day)!, this.live);
    this.placeLamps(true);
    this.updateEnvironment();
    this.redrawShadows();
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
    this.glass.hide();
    const hide = [this.selHelper, this.hoverRing, this.grid], was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    if (this.envIn) this.scene.environment = this.envIn;
    light.giRef.value = 3.1;
    cam.update(this.renderer, this.scene);
    hide.forEach((o, i) => (o.visible = was[i]));
    const pm = new THREE.PMREMGenerator(this.renderer), out = pm.fromCubemap(rt.texture);
    pm.dispose(); rt.dispose();
    const v = { tex: out.texture, rt: out, level: Math.max(0.05, brightnessAt(at, true) ?? 1) };
    this.views.set(key, v);
    this.taking = false;
    return v;
  }
  private forgetViews() { for (const v of this.views.values()) v.rt.dispose(); this.views.clear(); }
  private lampKey = '';
  /** Are the lamps drawn as real lights? Only indoors: from outside or above, the baked light does the whole house. */
  private live = false;
  /** Everything that shines indoors: where it is, its colour, and the part of the house it can reach. */
  private lights() {
    const all: { p: THREE.Vector3; c: THREE.Color; size: number; drum: boolean; a: THREE.Vector4; b: THREE.Vector4; level: number }[] = [];
    const reach = (p: THREE.Vector3) => {
      const up = p.y > this.def.levels[1].y, y0 = up ? this.def.levels[1].y - 0.02 : -0.3, y1 = up ? 5.3 : this.def.levels[1].y - 0.02;
      return { a: new THREE.Vector4(-0.4, -0.4, this.def.footprint[2] + 0.4, this.def.footprint[3] + 0.4), b: new THREE.Vector4(y0, y1, 0, 0), level: up ? 1 : 0 };
    };
    for (const l of this.house.lamps) {
      const p = new THREE.Vector3(l.x, l.y, l.z), r = reach(p), pend = l.kind === 'pendant';
      r.b.z = pend ? 1 : 0;
      // light on the landing and in the hall carries up and down the stair well
      if (l.x > 2.2 && l.x < 2.9 && l.z < 4.5) { r.b.x = -0.3; r.b.y = 5.3; }
      all.push({ p, c: new THREE.Color(...LAMP[l.kind]), size: pend ? 0.055 : 0.12, drum: pend, ...r });
    }
    for (const g of this.itemGroups.values()) if (g.visible) g.traverse((o) => {
      if (!o.userData.lamp) return;
      const p = o.getWorldPosition(new THREE.Vector3()), k = o.userData.lamp;
      if (p.x < -0.2 || p.z < -0.2 || p.x > this.def.footprint[2] + 0.2 || p.z > this.def.footprint[3] + 0.2) return;
      all.push({ p, c: new THREE.Color(1.24, 1.04, 0.8).multiplyScalar(k), size: 0.05, drum: true, ...(() => { const r = reach(p); r.b.z = 1; return r; })() });
    });
    return all;
  }
  /** Puts the pool of real lights in the lamps closest to you. */
  private placeLamps(force = false) {
    const live = this.evening && this.mode === 'walk' && !!this.grids.eve?.bounced && brightnessAt(this.walkCam.position) !== null;
    if (live !== this.live) { this.live = live; force = true; if (this.evening && this.mode !== 'plan' && this.grids.eve) useGrid(this.grids.eve, live); }
    if (!this.evening || this.mode === 'plan') { for (const l of this.pool) l.visible = false; this.lampKey = ''; return; }
    const eye = this.walkCam.position, foot = eye.y - 1.6, L1 = this.def.levels[1].y;
    const onStairs = foot > 0.3 && foot < L1 - 0.15, lv = foot >= L1 - 0.15 ? 1 : 0;
    // From outside, only the lamps on the furniture need adding: the baked light has the ceiling lights in it.
    const all = this.lights().filter((l) => live || !this.house.lamps.some((h) => h.x === l.p.x && h.z === l.p.z && h.y === l.p.y)).map((l) => {
      let d = Math.hypot(l.p.x - eye.x, l.p.z - eye.z);
      if (live && l.level !== lv && !onStairs) d += l.b.x < 0 && l.b.y > 5 ? 2.5 : 20;
      return { ...l, d };
    }).sort((a, b) => a.d - b.d);
    const use = all.slice(0, this.pool.length), key = use.map((l) => l.p.toArray().map((v) => v.toFixed(2))).sort().join();
    if (key === this.lampKey && !force) return;
    this.lampKey = key;
    // A lamp that's staying on keeps its place, so its shadows needn't be redrawn.
    const free = new Set(this.pool.keys()), wait: typeof use = [];
    for (const u of use) { const i = [...free].find((k) => this.pool[k].intensity > 0 && this.pool[k].position.distanceTo(u.p) < 1e-4); if (i === undefined) wait.push(u); else { free.delete(i); if (force) this.pool[i].shadow.needsUpdate = true; } }
    for (const i of free) {
      const l = this.pool[i], u = wait.shift(), A = light.giLampA.value[i], B = light.giLampB.value[i];
      l.intensity = u ? 1 : 0;
      if (u) { l.position.copy(u.p); l.color.copy(u.c); l.shadow.radius = u.size; A.copy(u.a); B.copy(u.b); l.shadow.needsUpdate = true; }
      else { A.set(0, 0, 0, 0); B.set(0, 0, 0, 0); }
      light.giLampR.value[i] = u ? this.reaches(u.p, u.b.x < 0 && u.b.y > 5 ? -1 : u.level) : 0;
    }
    for (const l of this.pool) l.visible = true;
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }
  private reachable = new Map<string, number>();
  /** Which rooms light from p can get into, through the doorways: one bit per rectangle in giRooms. */
  private reaches(p: THREE.Vector3, level: number) {
    if (level < 0) return -1; // up and down the stairs
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${level}`, had = this.reachable.get(key);
    if (had !== undefined) return had;
    const walls = this.def.walls.filter((w) => w.level === level && !w.base), up = light.giUp.value;
    const blocked = (x: number, z: number) => walls.some((w) => {
      const along = Math.abs(w.a[1] - w.b[1]) < 1e-6; // runs in x
      const at = along ? w.a[1] : w.a[0], from = along ? p.z : p.x, to = along ? z : x;
      if ((from - at) * (to - at) >= 0) return false;
      const k = (at - from) / (to - from), hit = along ? p.x + (x - p.x) * k : p.z + (z - p.z) * k;
      const [lo, hi] = along ? [w.a[0], w.b[0]].sort((m, n) => m - n) : [w.a[1], w.b[1]].sort((m, n) => m - n);
      return hit > lo && hit < hi && !(w.openings ?? []).some((o) => hit > o.from - 0.06 && hit < o.to + 0.06);
    });
    let bits = 0;
    light.giRooms.value.forEach((r, i) => {
      if (r.x > 900 || (i >= up ? 1 : 0) !== level) return;
      for (let a = 0; a <= 16; a++) for (let b = 0; b <= 16; b++) if (!blocked(r.x + (r.z - r.x) * (0.01 + a * 0.06125), r.y + (r.w - r.y) * (0.01 + b * 0.06125))) { bits |= 1 << i; return; }
    });
    this.reachable.set(key, bits);
    return bits;
  }
  /** Something moved near p (or anywhere): redraw the shadows of the lamps that could see it. */
  private redrawShadows(p?: THREE.Vector3) {
    for (const l of this.pool) if (l.intensity && (!p || l.position.distanceTo(p) < 4)) l.shadow.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
  }
  /** Like an eye or a camera, the picture brightens indoors and settles outside. */
  private expose(dt: number): boolean {
    const eve = this.evening && this.mode !== 'plan';
    let want: number;
    if (this.mode === 'walk') {
      const f = this.walker.forward(), p = this.walkCam.position, b0 = brightnessAt(p), b1 = brightnessAt(p.clone().addScaledVector(f, 1.1));
      if (b0 === null) want = eve ? 5 : 1.05;
      else { const b = b0 * 0.45 + (b1 ?? b0) * 0.55; want = eve ? THREE.MathUtils.clamp(2.95 / (b + 0.3) ** 0.62, 2.0, 5) : THREE.MathUtils.clamp(3.0 / (b + 0.24), 1.5, 6); }
    } else want = this.mode === 'plan' ? 3.2 : this.floor === 'all' ? (eve ? 2.6 : 1.05) : eve ? 2.3 : 1.8;
    if (!this.exposure) this.exposure = want;
    const e = this.exposure + (want - this.exposure) * Math.min(1, dt * 2.2);
    const moved = Math.abs(want - e) > 0.004;
    this.exposure = moved ? e : want;
    this.renderer.toneMappingExposure = this.exposure;
    this.grade.uniforms.toneMappingExposure.value = this.exposure;
    return moved;
  }
  /** Everything built in, as coloured triangles, for tools/bake.c. */
  bakeScene(evening: boolean): Float32Array {
    const S = evening ? EVE : DAY, tri: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), H = this.house;
    H.root.updateMatrixWorld(true);
    H.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.proxy) return;
      if (H.doors.some((d) => { for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p === d.leaf) return !/front/.test(d.leaf.name) && d.centre.z > 0.01 && d.centre.z < this.def.footprint[3] - 0.01; return false; })) return; // inner doors stand open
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
    const lamps = evening ? H.lamps : H.lamps.filter((l) => l.kind === 'flush' || (l.y > 2.7 && l.x > 2.2 && l.x < 2.9)), out = new Float32Array(17 + tri.length + lamps.length * 7), I = new Int32Array(out.buffer);
    I[0] = tri.length / 15; I[1] = lamps.length;
    out.set([...S.dir.toArray(), S.sun.r, S.sun.g, S.sun.b, ...S.top.toArray(), ...S.horizon.toArray(), ...S.ground.toArray()], 2);
    out.set(tri, 17);
    lamps.forEach((l, i) => out.set([l.x, l.y, l.z, ...LAMP[l.kind].map((v) => v * (evening ? 1 : 0.16)), l.kind === 'pendant' ? 0 : 1], 17 + tri.length + i * 7));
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
    this.glass?.find(this.house.fittings, this.itemsRoot);
    this.redrawShadows();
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
      const k = it.type === 'xmastree' ? 0.27 : 0.5; // you can brush past the branches of a tree
      const m = proxy(new THREE.Box3(new THREE.Vector3(-it.w * k, 0, -it.d * k), new THREE.Vector3(it.w * k, it.h, it.d * k)));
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
  /** Where a door's leaf is when it's open by t: its two ends on plan. */
  private leafAt(d: Door, t: number): [number, number, number, number] {
    const e = t * t * (3 - 2 * t), dr = Math.atan2(Math.sin(d.openRot - d.closedRot), Math.cos(d.openRot - d.closedRot));
    const r = d.closedRot + dr * e, x = d.closedPos.x + (d.openPos.x - d.closedPos.x) * e, z = d.closedPos.z + (d.openPos.z - d.closedPos.z) * e;
    return [x, z, x + Math.sin(r) * d.len * d.dir, z + Math.cos(r) * d.len * d.dir];
  }
  /** Would two leaves touch, with one open by ta and the other by tb? */
  private leavesTouch(a: Door, ta: number, b: Door, tb: number) {
    if (Math.abs(a.centre.y - b.centre.y) > 1 || a.centre.distanceTo(b.centre) > 1.9) return false;
    const [ax, az, bx, bz] = this.leafAt(a, ta), [cx, cz, dx, dz] = this.leafAt(b, tb);
    const near = (px: number, pz: number, x0: number, z0: number, x1: number, z1: number) => { const vx = x1 - x0, vz = z1 - z0, k = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - x0 - vx * k, pz - z0 - vz * k); };
    const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
    if (side(ax, az, bx, bz, cx, cz) !== side(ax, az, bx, bz, dx, dz) && side(cx, cz, dx, dz, ax, az) !== side(cx, cz, dx, dz, bx, bz)) return true;
    return Math.min(near(ax, az, cx, cz, dx, dz), near(bx, bz, cx, cz, dx, dz), near(cx, cz, ax, az, bx, bz), near(dx, dz, ax, az, bx, bz)) < 0.05;
  }
  private glass!: LookingGlass;
  private swinging: THREE.Vector3[] = [];
  private tick = 0;
  private gaze = new THREE.Vector3();
  private small = matchMedia('(pointer: coarse)').matches;
  private doorClash = new Map<Door, Door[]>();
  /** Pairs of doors that can't both swing: one has to wait for the other, as in the real house. */
  private clashes(d: Door) {
    let c = this.doorClash.get(d);
    if (!c) {
      const S = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1];
      c = this.house.doors.filter((o) => o !== d && o.centre.distanceTo(d.centre) > 0.1 && S.some((t) => S.some((u) => (t > 0 || u > 0) && this.leavesTouch(d, t, o, u))));
      this.doorClash.set(d, c);
    }
    return c;
  }
  /** Is p in the quarter circle the leaf sweeps through? */
  private inSwing(d: Door, p: THREE.Vector3) {
    const [hx, hz, ax, az] = this.leafAt(d, 0), [ox, oz, bx, bz] = this.leafAt(d, 1), vx = p.x - hx, vz = p.z - hz, r = Math.hypot(vx, vz);
    if (r > d.len + 0.22) return false;
    const side = (ux: number, uz: number, wx: number, wz: number) => ux * wz - uz * wx, turn = Math.sign(side(ax - hx, az - hz, bx - ox, bz - oz));
    return side(ax - hx, az - hz, vx, vz) * turn > -0.1 * d.len && side(vx, vz, bx - ox, bz - oz) * turn > -0.1 * d.len;
  }
  /** A door swinging into you moves you back a little. */
  private stepBack(d: Door) {
    const p = this.walker.pos, [ax, az, bx, bz] = this.leafAt(d, d.t), vx = bx - ax, vz = bz - az, k = Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz)));
    let nx = p.x - ax - vx * k, nz = p.z - az - vz * k;
    const dist = Math.hypot(nx, nz), gap = 0.26 - dist;
    if (gap <= 0) return;
    // away from the leaf, in the direction it's moving
    const [, , cx, cz] = this.leafAt(d, Math.min(1, d.t + 0.05));
    const rx = p.x - ax, rz = p.z - az, rr = Math.hypot(rx, rz);
    if (rr > d.len * 0.55) { nx = rx; nz = rz; } // near the handle: back out of its reach
    else if (dist < 0.03 || (cx - bx) * nx + (cz - bz) * nz < 0) { nx = cx - bx; nz = cz - bz; }
    const l = Math.hypot(nx, nz); if (l < 1e-5) return;
    this.walker.shove((nx / l) * Math.min(gap, 0.13), (nz / l) * Math.min(gap, 0.13));
  }
  /** The door you're using swings open as you come to it and shuts behind you. */
  private animateDoors(dt: number): boolean {
    let moving = false;
    const p = this.walker.pos, doors = this.house.doors, want = new Map<Door, number>();
    if (this.mode === 'walk') {
      const fx = -Math.sin(this.walker.yaw), fz = -Math.cos(this.walker.yaw);
      const near = doors.map((d) => {
        const dx = d.centre.x - p.x, dz = d.centre.z - p.z, dist = Math.hypot(dx, dz), ahead = dist > 0.05 ? (dx * fx + dz * fz) / dist : 1;
        // A cupboard opens when you face it; other doors open as you get near, sooner if you're heading for them.
        // One that swings towards you starts sooner, so it's out of the way when you get there.
        const mx = (d.openPos.x - d.closedPos.x) || Math.sin(d.openRot) * d.dir, mz = (d.openPos.z - d.closedPos.z) || Math.cos(d.openRot) * d.dir, towards = mx * dx + mz * dz < 0;
        const reach = d.cupboard ? (ahead > 0.8 ? 1.9 : ahead > 0.4 || dist < 0.5 ? 1.2 : 0) : dist < 0.6 ? 9 : ahead > 0.3 ? (towards && ahead > 0.7 ? 2.1 : 1.6) : d.t > 0 ? 1.15 : 0.85;
        return { d, dist, on: Math.abs(d.centre.y - p.y) < 1.2 && dist < reach, score: dist - ahead * 0.7 - (dist < 0.45 ? 1 : 0) - (d.t > 0.5 ? 0.12 : 0) };
      }).filter((n) => n.on).sort((a, b) => a.score - b.score);
      // Never shut a door on someone standing in its way.
      for (const d of doors) if (d.t > 0.02 && Math.abs(d.centre.y - p.y) < 1.2 && this.inSwing(d, p)) want.set(d, 1);
      for (const n of near) if (!this.clashes(n.d).some((o) => want.get(o) === 1)) want.set(n.d, 1);
    } else for (const d of doors) want.set(d, d.cupboard ? 0 : 1);
    for (const d of doors) {
      const target = want.get(d) ?? 0;
      if (d.t === target) continue;
      const next = target > d.t ? Math.min(1, d.t + dt * 2.3) : Math.max(0, d.t - dt * 1.7);
      // Wait while another leaf is in the way.
      if (this.mode === 'walk' && target === 1 && this.clashes(d).some((o) => o.t > 0 && this.leavesTouch(d, next, o, o.t))) continue;
      d.t = next;
      if (this.mode === 'walk' && Math.abs(d.centre.y - p.y) < 1.2) this.stepBack(d);
      const e = d.t * d.t * (3 - 2 * d.t), diff = Math.atan2(Math.sin(d.openRot - d.closedRot), Math.cos(d.openRot - d.closedRot));
      d.leaf.rotation.y = d.closedRot + diff * e;
      d.leaf.position.lerpVectors(d.closedPos, d.openPos, e);
      moving = true;
      if (!this.swinging.includes(d.centre)) this.swinging.push(d.centre);
    }
    return moving;
  }

  private drew = false;
  private slow = 0;
  private frames = 0;
  /** Sharpness (pixels drawn per screen point) while things move, and the most this device has kept up with. */
  private moving = 0;
  private most = 2;
  private idle = 0;
  private run = 0;
  private settling = false;
  private sharpness(v: number) {
    if (Math.abs(this.renderer.getPixelRatio() - v) < 0.01) return;
    this.renderer.setPixelRatio(v);
    this.resize();
  }
  /** While things move, draw only as sharply as the device can keep up with; once they stop, draw one full-sharpness picture. */
  private pace(gap: number) {
    const full = Math.min(devicePixelRatio, 2), least = Math.min(full, 1);
    if (!this.moving) this.moving = this.renderer.getPixelRatio();
    if (!this.drew || this.settling) {
      this.frames = this.run = 0;
      if (this.settling) { this.settling = false; return; } // that was the full-sharpness one
      const before = this.idle; this.idle += gap;
      if (before <= 160 && this.idle > 160 && this.renderer.getPixelRatio() < full - 0.01) { this.settling = true; this.most = Math.min(full, this.most * 1.15); this.sharpness(full); }
      return;
    }
    this.idle = 0;
    // Moving again (one frame on its own, such as a tap, stays sharp).
    if (++this.run === 2) { this.sharpness(this.moving); return; }
    if (gap > 400 || document.hidden) { this.frames = 0; return; }
    this.slow = this.frames ? this.slow * 0.93 + gap * 0.07 : gap;
    if (++this.frames < 30) return;
    if (this.slow > 42 && this.moving > least) { this.most = this.moving * 0.95; this.moving = Math.max(least, this.moving * 0.85); }
    else if (this.slow < 22 && this.frames > 120 && this.moving * 1.12 < Math.min(full, this.most)) this.moving *= 1.12;
    else return;
    this.sharpness(this.moving);
    this.frames = 0;
  }

  // ---------- frame loop ----------
  private loop(t: number) {
    requestAnimationFrame((tt) => this.loop(tt));
    const gap = t - this.last, dt = Math.min(0.05, gap / 1000);
    this.pace(gap);
    this.last = t;
    let need = this.dirty;
    if (this.mode === 'walk') {
      if (this.walker.update(dt)) {
        need = true;
        this.onWalkMove();
      }
    } else if (this.mode === 'orbit') need = this.orbit.update() || need;
    else need = this.plan.update() || need;
    if (this.animateDoors(dt)) { need = true; if (this.tick++ % (this.small ? 3 : 2) === 0) for (const p of this.swinging) this.redrawShadows(p); }
    else if (this.swinging.length) { for (const p of this.swinging) this.redrawShadows(p); this.swinging.length = 0; need = true; }
    if (this.mode === 'walk' && need) { this.updateZone(); this.placeLamps(); this.updateEnvironment(); }
    if (this.expose(dt)) need = true;
    this.drew = need;
    if (!need) return;
    this.dirty = false;
    if (this.mode === 'walk') { this.walkCam.getWorldDirection(this.gaze); this.glass.place(this.walkCam.position, this.gaze); } else this.glass.hide();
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
