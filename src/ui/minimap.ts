import type { HouseDef, Rect, Wall } from '../types';
import type { Viewer } from '../scene/viewer';
import type { Store } from '../store';

/**
 * A small floor plan for the walk view: shows the floor you're on, where you
 * are and which way you're looking. Tap it to jump to that spot.
 * Drawn like the main plan: the street at the bottom.
 */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private view = { x0: 0, z1: 0, s: 1, ox: 0, oy: 0, garden: false, level: 0 };

  constructor(private canvas: HTMLCanvasElement, private v: Viewer, private def: HouseDef, private store: Store, private onPlace: () => void) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('click', (e) => this.tap(e));
  }

  /** Where the walker is, in words. */
  where(): string {
    const p = this.v.walker.pos;
    const level = this.v.walker.upstairs ? 1 : 0;
    const room = this.def.rooms.find((r) => r.level === level && r.rects.some(([x, z, w, d]) => p.x >= x && p.x <= x + w && p.z >= z && p.z <= z + d));
    if (room) return `${room.name} · ${this.def.levels[level].name}`;
    const stairs = p.y > 0.15 && p.y < this.def.levels[1].y - 0.15 && this.inHouse(p.x, p.z);
    if (stairs) return 'On the stairs';
    if (p.z > this.def.footprint[1] + this.def.footprint[3]) return 'Back garden';
    if (p.z < -2.3) return 'Pavement';
    if (p.z < 0) return 'Front garden';
    return this.def.levels[level].name;
  }

  private inHouse(x: number, z: number) {
    const [ox, oz, ow, od] = this.def.roof.outer;
    return x >= ox && x <= ox + ow && z >= oz && z <= oz + od;
  }

  draw() {
    const c = this.canvas;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth, ch = c.clientHeight;
    if (!cw || !ch) return;
    if (c.width !== Math.round(cw * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const g = this.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);

    const p = this.v.walker.pos;
    const level = this.v.walker.upstairs ? 1 : 0;
    const garden = !this.inHouse(p.x, p.z);
    const [ox, oz, ow, od] = this.def.roof.outer;
    const b = garden ? { x0: ox, x1: ox + ow, z0: -2.6, z1: 18.2 } : { x0: ox, x1: ox + ow, z0: oz, z1: oz + od };
    const pad = 6;
    const s = Math.min((cw - pad * 2) / (b.x1 - b.x0), (ch - pad * 2) / (b.z1 - b.z0));
    const offx = (cw - (b.x1 - b.x0) * s) / 2;
    const offy = (ch - (b.z1 - b.z0) * s) / 2;
    this.view = { x0: b.x1, z1: b.z1, s, ox: offx, oy: offy, garden, level };
    // Street at the bottom; x mirrored so it matches the plan view.
    const X = (x: number) => offx + (b.x1 - x) * s;
    const Y = (z: number) => offy + (b.z1 - z) * s;
    const rect = ([x, z, w, d]: Rect, fill: string) => {
      g.fillStyle = fill;
      g.fillRect(X(x + w), Y(z + d), w * s, d * s);
    };

    if (garden) {
      for (const a of this.def.ground) {
        if (a.name.startsWith('Next door') || a.kind === 'road') continue;
        rect(a.rect, a.kind === 'lawn' ? '#7bab62' : a.kind === 'bark' ? '#5a4232' : a.kind === 'pavement' ? '#6b6e72' : '#d6d0c4');
      }
      // Items on the ground (shingle, sleepers, shed...)
      this.drawItems(X, Y, s, 0, true);
      rect(this.def.roof.outer, '#8d8780');
      g.strokeStyle = '#8a6a45';
      g.lineWidth = 2;
      for (const f of this.def.fences) {
        g.beginPath();
        g.moveTo(X(f.a[0]), Y(f.a[1]));
        g.lineTo(X(f.b[0]), Y(f.b[1]));
        g.stroke();
      }
    } else {
      rect(this.def.roof.outer, '#3d3d3d');
      for (const r of this.def.rooms.filter((r) => r.level === level)) {
        for (const rr of r.rects) rect(rr, r.finish === 'carpet' ? '#e6dccd' : '#c9ab8c');
      }
      for (const st of this.def.stairs) {
        g.fillStyle = '#d9cbb6';
        g.strokeStyle = '#8f8576';
        g.lineWidth = 0.6;
        for (const poly of st.treads) {
          g.beginPath();
          poly.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
          g.closePath();
          g.fill();
          g.stroke();
        }
      }
      this.drawItems(X, Y, s, level, false);
      for (const w of this.def.walls.filter((w) => w.level === level)) this.drawWall(w, X, Y, s);
    }

    // You are here, and which way you're looking
    const f = this.v.walker.forward();
    const px = X(p.x), py = Y(p.z);
    const ang = Math.atan2(-f.z, -f.x); // screen angle (x and z are both flipped on screen)
    const r = Math.max(22, s * 2.2);
    const grad = g.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, 'rgba(255,122,26,0.55)');
    grad.addColorStop(1, 'rgba(255,122,26,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(px, py);
    g.arc(px, py, r, ang - 0.6, ang + 0.6);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff7a1a';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(px, py, 5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  private drawItems(X: (x: number) => number, Y: (z: number) => number, s: number, level: number, groundOnly: boolean) {
    const g = this.ctx;
    for (const it of this.store.items.values()) {
      if (it.level !== level || this.store.isHidden(it.layer)) continue;
      const inside = this.inHouse(it.x, it.z);
      if (groundOnly && inside) continue;
      g.save();
      g.translate(X(it.x), Y(it.z));
      g.rotate((it.rot * Math.PI) / 180);
      g.fillStyle = it.type === 'gravel' ? it.color : it.color + 'cc';
      g.fillRect((-it.w / 2) * s, (-it.d / 2) * s, it.w * s, it.d * s);
      g.restore();
    }
  }

  private drawWall(w: Wall, X: (x: number) => number, Y: (z: number) => number, s: number) {
    const g = this.ctx;
    const alongX = Math.abs(w.b[0] - w.a[0]) > Math.abs(w.b[1] - w.a[1]);
    const lo = alongX ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
    const hi = alongX ? Math.max(w.a[0], w.b[0]) : Math.max(w.a[1], w.b[1]);
    const fixed = alongX ? w.a[1] : w.a[0];
    const gaps = (w.openings ?? []).filter((o) => o.kind !== 'window').map((o) => [Math.min(o.from, o.to), Math.max(o.from, o.to)]).sort((a, b) => a[0] - b[0]);
    const ext = w.external ? w.t / 2 : 0;
    const segs: [number, number][] = [];
    let cur = lo - ext;
    for (const [a, b] of gaps) {
      segs.push([cur, a]);
      cur = b;
    }
    segs.push([cur, hi + ext]);
    g.strokeStyle = w.low ? '#9a948c' : '#2b2b2b';
    g.lineWidth = Math.max(1.2, w.t * s * (w.low ? 0.6 : 1));
    g.lineCap = 'butt';
    for (const [a, b] of segs) {
      if (b - a < 0.01) continue;
      g.beginPath();
      if (alongX) {
        g.moveTo(X(a), Y(fixed));
        g.lineTo(X(b), Y(fixed));
      } else {
        g.moveTo(X(fixed), Y(a));
        g.lineTo(X(fixed), Y(b));
      }
      g.stroke();
    }
    // windows as thin light lines
    g.strokeStyle = '#9fd0e6';
    g.lineWidth = 2;
    for (const o of (w.openings ?? []).filter((o) => o.kind === 'window')) {
      g.beginPath();
      if (alongX) {
        g.moveTo(X(o.from), Y(fixed));
        g.lineTo(X(o.to), Y(fixed));
      } else {
        g.moveTo(X(fixed), Y(o.from));
        g.lineTo(X(fixed), Y(o.to));
      }
      g.stroke();
    }
  }

  private tap(e: MouseEvent) {
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const v = this.view;
    const x = v.x0 - (sx - v.ox) / v.s;
    const z = v.z1 - (sy - v.oy) / v.s;
    const level = v.garden ? 0 : v.level;
    const ok = v.garden
      ? this.def.ground.some((a) => !a.name.startsWith('Next door') && a.kind !== 'road' && x >= a.rect[0] && x <= a.rect[0] + a.rect[2] && z >= a.rect[1] && z <= a.rect[1] + a.rect[3])
      : this.def.rooms.some((rm) => rm.level === level && rm.rects.some(([rx, rz, rw, rd]) => x >= rx && x <= rx + rw && z >= rz && z <= rz + rd));
    if (!ok) return;
    const yawDeg = (this.v.walker.yaw * 180) / Math.PI;
    this.v.walker.place(x, z, yawDeg, level);
    this.onPlace();
  }
}
