import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Bakes a tree of small meshes into one mesh per material, so a detailed room draws quickly on a phone. */
export function mergeMeshes(root: THREE.Object3D, keep?: (m: THREE.Mesh) => boolean): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const bins = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (keep && keep(m))) return;
    const mtx = inv.clone().multiply(m.matrixWorld), flip = mtx.determinant() < 0;
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const list = Array.isArray(m.material) ? m.geometry.groups.map((g) => ({ mat: (m.material as THREE.Material[])[g.materialIndex ?? 0], a: g.start, n: g.count })) : [{ mat: m.material, a: 0, n: src.getAttribute('position').count }];
    for (const { mat, a, n } of list) {
      if (!n) continue;
      const g = new THREE.BufferGeometry();
      for (const [k, sz] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
        const at = src.getAttribute(k), arr = new Float32Array(n * sz);
        if (at) for (let i = 0; i < n; i++) {
          const j = a + (flip ? i - (i % 3) + [0, 2, 1][i % 3] : i);
          arr[i * sz] = at.getX(j); arr[i * sz + 1] = at.getY(j); if (sz === 3) arr[i * sz + 2] = at.getZ(j);
        }
        g.setAttribute(k, new THREE.BufferAttribute(arr, sz));
      }
      g.applyMatrix4(mtx);
      const key = `${mat.uuid}|${m.castShadow}`;
      let b = bins.get(key);
      if (!b) bins.set(key, (b = { mat, cast: m.castShadow, geos: [] }));
      b.geos.push(g);
    }
  });
  return [...bins.values()].map((b) => {
    const g = mergeGeometries(b.geos)!;
    b.geos.forEach((q) => q.dispose());
    const m = new THREE.Mesh(g, b.mat);
    m.castShadow = b.cast; m.receiveShadow = true;
    return m;
  });
}
