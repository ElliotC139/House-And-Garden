import * as THREE from 'three';

/** A quiet drawn stand-in for a framed print, used until (or unless) the real picture loads. */
const cache = new Map<string, THREE.Texture>();
export function art(kind: string): THREE.Texture {
  let t = cache.get(kind);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 160;
  const g = c.getContext('2d')!;
  let s = [...kind].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const warm = !/^(g\d|hall|figures)$/.test(kind);
  g.fillStyle = '#f1efe9'; g.fillRect(0, 0, 128, 160);
  const grd = g.createLinearGradient(0, 18, 0, 142);
  grd.addColorStop(0, warm ? '#9fb9c9' : '#c9c9c9'); grd.addColorStop(1, warm ? '#c98f74' : '#4a4a4a');
  g.fillStyle = grd; g.fillRect(16, 18, 96, 124);
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(20,20,20,${0.12 + r() * 0.2})`; g.beginPath(); g.moveTo(16, 142); for (let x = 16; x <= 112; x += 8) g.lineTo(x, 70 + i * 14 + r() * 14); g.lineTo(112, 142); g.fill(); }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(kind, t);
  return t;
}
