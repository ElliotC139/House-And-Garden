import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { HouseDef, Item, ViewMode } from '../types';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { N8AOPass } from 'n8ao';
import { addEdges, buildHouse, type HouseScene } from './house';
import { configureTextures, skyTexture } from './textures';
import { buildItemGroup } from '../data/catalogue';

const ITEM_EDGE = new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28 });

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
  private sky: THREE.Texture;
  private sunDir = new THREE.Vector3();
  private skyMesh: Sky;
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
    // Filmic-but-faithful tone mapping keeps paint and fabric colours true.
    // Filmic tone mapping, like a game camera: rich contrast, bright skies roll off softly.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    el.append(this.renderer.domElement);
    this.renderer.domElement.className = 'gl';
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    el.append(this.labels.domElement);
    configureTextures(this.renderer, mobile);

    this.persp = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
    this.walkCam = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
    this.ortho.layers.enable(1); // outlines only in the plan view

    // Physically based sky (atmospheric scattering) for the background, and the same sky
    // blurred into an environment map for soft, believable daylight and reflections.
    const sunDir = new THREE.Vector3(-0.55, 0.5, 0.67).normalize();
    this.skyMesh = new Sky();
    this.skyMesh.scale.setScalar(350);
    const su = this.skyMesh.material.uniforms;
    su.turbidity.value = 3.2;
    su.rayleigh.value = 1.9;
    su.mieCoefficient.value = 0.004;
    su.mieDirectionalG.value = 0.82;
    su.sunPosition.value.copy(sunDir);
    this.scene.add(this.skyMesh);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = new Sky();
    envSky.scale.setScalar(100);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = su[k].value;
    envSky.material.uniforms.sunPosition.value.copy(sunDir);
    envScene.add(envSky);
    envScene.add(new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e8dccb' })).translateY(-1));
    // A warm, wall-coloured band round the horizon: chrome, ceramics and glass indoors pick up
    // room-like reflections instead of a blue sky in every direction.
    const band = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 34, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#d8d0c4', side: THREE.BackSide }));
    band.position.y = 15;
    envScene.add(band);
    // Reflections and soft fill come from a neutral room (white ceiling, warm walls) rather than open sky:
    // indoors, a white lid or a chrome tap should mirror a room, not a blue sky.
    const room = new RoomEnvironment();
    room.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m && m.color && !(m as unknown as { emissive?: unknown }).emissive) m.color.lerp(new THREE.Color('#e9dfd0'), 0.35); });
    envScene.position.set(0, 0, 0);
    this.scene.environment = pmrem.fromScene(room, 0.03).texture;
    this.scene.environmentIntensity = 0.38;
    pmrem.dispose();
    this.sky = skyTexture();

    // Late-afternoon sun from the garden side: warm light, long soft shadows,
    // sunlight pooling through the French doors.
    this.scene.add(new THREE.HemisphereLight('#f3eee6', '#e9dcc6', 0.85));
    const fill = new THREE.DirectionalLight('#f1ede6', 0.3);
    fill.position.set(8, 9, -10);
    this.scene.add(fill);
    this.sun = new THREE.DirectionalLight('#ffd7a3', 3.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
    const sc = this.sun.shadow.camera;
    sc.left = -15; sc.right = 15; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 80;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun, this.sun.target);
    this.sunDir = sunDir;

    this.house = buildHouse(def);
    this.scene.add(this.house.root, this.itemsRoot, this.mGroup);
    const c = this.house.bounds.getCenter(new THREE.Vector3());
    this.sun.target.position.set(c.x, 0, c.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 26);

    // Post-processing: ambient occlusion (soft contact shadows in corners and under
    // furniture), anti-aliasing, then tone mapping.
    this.composer = new EffectComposer(this.renderer);
    this.ao = new N8AOPass(this.scene, this.persp, 512, 512);
    this.ao.configuration.aoRadius = 0.9;
    this.ao.configuration.distanceFalloff = 0.6;
    this.ao.configuration.intensity = 3.5;
    this.ao.configuration.gammaCorrection = false;
    this.ao.setQualityMode('Medium');
    this.composer.addPass(this.ao);
    // A soft glow around bright windows, lamps and sunlit surfaces.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.28, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Colour grade: a touch more contrast and saturation, warm highlights, cool shadows, gentle vignette.
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, contrast: { value: 1.07 }, saturation: { value: 1.12 }, vignette: { value: 0.28 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float contrast, saturation, vignette; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 col = c.rgb;
          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(l), col, saturation);
          col = (col - 0.5) * contrast + 0.5;
          col += vec3(0.006, 0.002, -0.004) * (1.0 - l);        // neutral, slightly warm shadows
          col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.955), l);     // warm highlights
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
    this.bloom.strength = q === 'high' ? 0.28 : 0.2;
    this.ao.configuration.intensity = q === 'high' ? 3.5 : 2.4;
    this.ao.configuration.aoRadius = q === 'high' ? 0.9 : 0.7;
    this.ao.setQualityMode('Medium');
    this.ao.configuration.denoiseRadius = q === 'high' ? 12 : 8;
    const size = q === 'high' ? 4096 : q === 'balanced' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    this.dirty = true;
  }

  // ---------- view state ----------
  setMode(m: ViewMode) {
    this.mode = m;
    this.orbit.enabled = m === 'orbit';
    this.plan.enabled = m === 'plan';
    this.hoverRing.visible = false;
    if (m === 'walk') this.walker.enter();
    this.scene.background = m === 'plan' ? new THREE.Color('#e9ece7') : this.sky;
    this.skyMesh.visible = m !== 'plan';
    this.scene.fog = m === 'plan' ? null : new THREE.Fog('#cfdbe4', 70, 260);
    // Long sun shadows read as clutter on a floor plan.
    this.sun.castShadow = m !== 'plan';
    this.sun.intensity = m === 'plan' ? 2.0 : 3.6;
    this.applyVisibility();
    this.fit(true);
    this.dirty = true;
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
    }
    this.updateSelection();
    this.dirty = true;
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
      addEdges(g, ITEM_EDGE, 30);
      g.traverse((o) => (o.userData.itemId = id));
      this.itemsRoot.add(g);
      this.itemGroups.set(id, g);
    }
    if (this.selected && !s.items.has(this.selected)) this.select(null);
    this.itemObstacles = [];
    for (const [id, g] of this.itemGroups) {
      const it = s.items.get(id)!;
      if (it.h > 0.3 && it.elev < 1) g.traverse((o) => (o as THREE.Mesh).isMesh && this.itemObstacles.push(o));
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
    this.persp.fov = w < h ? 72 : 60;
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
    if (this.animateDoors(dt)) need = true;
    if (!need) return;
    this.dirty = false;
    if (this.selected) this.updateSelection();
    if (this.quality !== 'fast' && this.mode !== 'plan') {
      this.ao.camera = this.camera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.labels.render(this.scene, this.camera);
  }
}
