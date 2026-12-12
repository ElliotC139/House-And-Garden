import * as THREE from 'three';
import type { Viewer } from './viewer';

const EYE = 1.6;
const SPEED = 1.5; // m/s
const RADIUS = 0.25;

/**
 * First-person, Street View style: drag to look around, tap the floor to
 * glide there, WASD / arrow keys or the on-screen joystick to walk.
 */
export class Walker {
  pos = new THREE.Vector3();
  yaw = 0;
  pitch = -0.05;
  keys = new Set<string>();
  joy = { x: 0, y: 0 };
  looking = false;
  private placed = false;
  private look: { x: number; y: number; id: number } | null = null;
  private glide: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number } | null = null;
  private push = 0;
  private ray = new THREE.Raycaster();
  private moved = true;

  constructor(private v: Viewer) {
    addEventListener('keydown', (e) => {
      if (v.mode !== 'walk' || isTyping(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  enter() {
    if (!this.placed) {
      const [x, z, yaw] = this.v.def.start;
      this.place(x, z, yaw);
      this.placed = true;
    }
    this.apply();
  }

  place(x: number, z: number, yawDeg: number, level = 0) {
    this.pos.set(x, this.v.house.groundY(x, z, level), z);
    this.yaw = THREE.MathUtils.degToRad(yawDeg);
    this.pitch = -0.05;
    this.glide = null;
    this.settle(1);
    this.apply();
  }

  forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  get upstairs() {
    return this.pos.y > this.v.def.levels[1].y - 0.6;
  }

  /** Jump between the bottom and top of the stairs. */
  toggleFloor() {
    const s = this.v.def.stairs[0];
    if (!s) return;
    const run = (s.risers - 1) * s.going;
    if (this.upstairs) this.place(s.x + s.w + 0.45, s.z0 + 0.35, 0);
    else this.place(s.x + s.w / 2 + 0.2, s.z0 + s.dir * (run + 0.45), s.dir > 0 ? 180 : 0, s.fromLevel + 1);
    this.moved = true;
  }

  nudge(m: number) {
    this.push += m;
  }

  pointerDown(e: PointerEvent) {
    this.look = { x: e.clientX, y: e.clientY, id: e.pointerId };
    this.glide = null;
  }
  pointerMove(e: PointerEvent) {
    if (!this.look || this.look.id !== e.pointerId) return;
    const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
    if (!this.looking && Math.hypot(dx, dy) < 4) return;
    this.looking = true;
    this.look.x = e.clientX;
    this.look.y = e.clientY;
    const k = (this.v.walkCam.fov / 70) * (e.pointerType === 'mouse' ? 0.004 : 0.006);
    // Drag the view like Street View: the scene follows your finger.
    this.yaw += dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -1.35, 1.35);
    this.moved = true;
  }
  pointerUp(e: PointerEvent) {
    if (this.look?.id === e.pointerId) this.look = null;
    this.looking = false;
  }

  glideTo(p: THREE.Vector3) {
    const to = new THREE.Vector3(p.x, p.y, p.z);
    // Stop short of anything in the way.
    const dir = new THREE.Vector3(to.x - this.pos.x, 0, to.z - this.pos.z);
    const dist = dir.length();
    if (dist < 0.05) return;
    dir.normalize();
    const block = this.blocked(dir, dist + RADIUS);
    let d = dist;
    if (block !== null) d = Math.max(0, block - RADIUS - 0.05);
    to.set(this.pos.x + dir.x * d, to.y, this.pos.z + dir.z * d);
    this.glide = { from: this.pos.clone(), to, t: 0, dur: THREE.MathUtils.clamp(d / 2.5, 0.25, 1.6) };
  }

  /** Advance one frame; returns true if the camera moved. */
  update(dt: number): boolean {
    let moved = this.moved;
    this.moved = false;
    if (this.glide) {
      const g = this.glide;
      g.t = Math.min(1, g.t + dt / g.dur);
      const e = g.t < 0.5 ? 2 * g.t * g.t : 1 - (-2 * g.t + 2) ** 2 / 2;
      this.pos.x = g.from.x + (g.to.x - g.from.x) * e;
      this.pos.z = g.from.z + (g.to.z - g.from.z) * e;
      this.settle(dt);
      if (g.t >= 1) this.glide = null;
      moved = true;
    } else {
      const k = this.keys;
      let fwd = this.joy.y + this.push;
      let side = this.joy.x;
      let turn = 0;
      if (k.has('w') || k.has('arrowup')) fwd += 1;
      if (k.has('s') || k.has('arrowdown')) fwd -= 1;
      if (k.has('a')) side -= 1;
      if (k.has('d')) side += 1;
      if (k.has('arrowleft') || k.has('q')) turn += 1;
      if (k.has('arrowright') || k.has('e')) turn -= 1;
      this.push = 0;
      if (turn) {
        this.yaw += turn * dt * 1.8;
        moved = true;
      }
      if (fwd || side) {
        const speed = SPEED * (k.has('shift') ? 2 : 1);
        const f = this.forward();
        const r = new THREE.Vector3(-f.z, 0, f.x);
        const step = f.multiplyScalar(fwd).add(r.multiplyScalar(side));
        const len = Math.min(1, step.length());
        step.normalize().multiplyScalar(len * speed * Math.max(dt, 1 / 60) * (Math.abs(fwd) > 1 ? Math.abs(fwd) : 1));
        this.tryMove(step);
        moved = true;
      }
      if (this.settle(dt)) moved = true;
    }
    if (moved) this.apply();
    return moved;
  }

  private tryMove(step: THREE.Vector3) {
    const len = step.length();
    if (len === 0) return;
    const dir = step.clone().normalize();
    if (this.blocked(dir, len + RADIUS) === null) {
      this.pos.add(step);
      return;
    }
    // Slide along walls.
    for (const axis of [new THREE.Vector3(step.x, 0, 0), new THREE.Vector3(0, 0, step.z)]) {
      const l = axis.length();
      if (l < 1e-4) continue;
      if (this.blocked(axis.clone().normalize(), l + RADIUS) === null) {
        this.pos.add(axis);
        return;
      }
    }
  }

  /** Distance to the nearest obstacle along dir at knee height, or null. */
  private blocked(dir: THREE.Vector3, far: number): number | null {
    const obstacles = [...this.v.house.obstacles, ...this.v.itemObstacles];
    for (const hgt of [0.5, 1.2]) {
      this.ray.set(new THREE.Vector3(this.pos.x, this.pos.y + hgt, this.pos.z), dir);
      this.ray.far = far;
      const h = this.ray.intersectObjects(obstacles, false).find((x) => this.v.shown(x.object));
      if (h) return h.distance;
    }
    return null;
  }

  /** Follow the floor (and stairs) under your feet. */
  private settle(dt: number): boolean {
    this.ray.set(new THREE.Vector3(this.pos.x, this.pos.y + 0.45, this.pos.z), new THREE.Vector3(0, -1, 0));
    this.ray.far = 6;
    const h = this.ray.intersectObjects(this.v.house.walkables, false).find((x) => this.v.shown(x.object));
    if (!h) return false;
    const dy = h.point.y - this.pos.y;
    if (Math.abs(dy) < 0.002) return false;
    this.pos.y += dy * Math.min(1, dt * 14);
    return true;
  }

  private apply() {
    const cam = this.v.walkCam;
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch, this.yaw, 0);
    cam.position.set(this.pos.x, this.pos.y + EYE, this.pos.z);
    this.v.dirty = true;
  }
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
