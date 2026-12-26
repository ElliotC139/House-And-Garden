import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** One true mirror, moved to whichever looking-glass is in front of you. The others keep their polished-metal stand-in. */
export class LookingGlass {
  private pane: Reflector;
  private spots: THREE.Object3D[] = [];
  private skip = 0;
  constructor(scene: THREE.Scene, private small: boolean) {
    this.pane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: small ? 384 : 1024, textureHeight: small ? 768 : 1536, clipBias: 0.002, multisample: small ? 0 : 4, color: 0x7c7f7e });
    this.pane.visible = false;
    this.pane.raycast = () => {};
    // On a phone the reflection is refreshed every other frame.
    const draw = this.pane.onBeforeRender;
    this.pane.onBeforeRender = (...a) => { if (this.small && this.skip++ % 2) return; draw.apply(this.pane, a); };
    scene.add(this.pane);
  }
  /** Looks up every mirror again after something was added, moved or hidden. */
  find(...roots: THREE.Object3D[]) {
    this.spots = [];
    for (const r of roots) r.traverse((o) => { if (o.userData.mirror) this.spots.push(o); });
  }
  hide() { this.pane.visible = false; }
  /** Picks the mirror to draw for a viewer at eye, looking along dir. */
  place(eye: THREE.Vector3, dir: THREE.Vector3) {
    let best: THREE.Object3D | null = null, near = 5;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3(), v = new THREE.Vector3();
    for (const s of this.spots) {
      let shown = true;
      for (let o: THREE.Object3D | null = s; o; o = o.parent) if (!o.visible) shown = false;
      if (!shown) continue;
      s.getWorldPosition(p); s.getWorldQuaternion(q); n.set(0, 0, 1).applyQuaternion(q); v.copy(eye).sub(p);
      const d = v.length();
      if (Math.abs(v.y) > 1.8 || v.dot(n) < 0.03 || -v.dot(dir) < d * 0.1 || d > near) continue;
      near = d; best = s;
    }
    this.pane.visible = !!best;
    if (!best) return;
    best.getWorldPosition(this.pane.position); best.getWorldQuaternion(this.pane.quaternion);
    this.pane.scale.set(best.userData.mirror[0], best.userData.mirror[1], 1);
    this.pane.updateMatrixWorld();
  }
}
