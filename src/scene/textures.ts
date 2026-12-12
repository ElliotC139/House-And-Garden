import * as THREE from 'three';

// Procedural surface textures, drawn once on canvases so the app needs no
// image files. Each texture covers a real-world tile size (metres) and is used
// with UVs measured in metres, so planks, bricks and pebbles come out to scale.

type Draw = (g: CanvasRenderingContext2D, s: number, rnd: () => number) => void;

export interface SurfaceTex {
  map: THREE.Texture;
  bump?: THREE.Texture;
  bumpScale?: number;
  tile: number; // metres covered by one repeat
}

const cache = new Map<string, SurfaceTex>();
let maxAniso = 4;
let small = false;

export function configureTextures(renderer: THREE.WebGLRenderer, lowMemory: boolean) {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  small = lowMemory;
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(size: number, draw: Draw, seed: number, color: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size, seeded(seed));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function make(key: string, tile: number, size: number, drawMap: Draw, drawBump?: Draw, bumpScale = 1): SurfaceTex {
  let t = cache.get(key);
  if (t) return t;
  const sz = small ? Math.max(256, size / 2) : size;
  const seed = [...key].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const map = canvasTex(sz, drawMap, seed, true);
  const bump = drawBump ? canvasTex(sz, drawBump, seed, false) : undefined;
  map.repeat.set(1 / tile, 1 / tile);
  bump?.repeat.set(1 / tile, 1 / tile);
  t = { map, bump, bumpScale, tile };
  if (key === 'lvt') {
    // Planks run front to back, like the real floor.
    for (const tx of [map, bump]) if (tx) tx.rotation = Math.PI / 2;
  }
  cache.set(key, t);
  return t;
}

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

function noise(g: CanvasRenderingContext2D, s: number, rnd: () => number, n: number, colours: string[], rMin: number, rMax: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colours[Math.floor(rnd() * colours.length)];
    const r = rMin + rnd() * (rMax - rMin);
    g.fillRect(rnd() * s, rnd() * s, r, r);
  }
}

// ---------------------------------------------------------------- surfaces

/** Wood-effect LVT planks, 1.2 m square tile, planks 0.2 m wide. */
export function lvt(): SurfaceTex {
  const planks = 6;
  const layout = (rnd: () => number) => Array.from({ length: planks }, () => ({ joint: 0.15 + rnd() * 0.7, tone: rnd() }));
  return make(
    'lvt', 1.2, 1024,
    (g, s, rnd) => {
      const rows = layout(rnd);
      const pw = s / planks;
      rows.forEach((r, i) => {
        for (const [a, b, k] of [[0, r.joint, 0], [r.joint, 1, 1]] as const) {
          const tone = (r.tone + k * 0.37) % 1;
          const l = 36 + tone * 6;
          g.fillStyle = hsl(28, 20 + tone * 6, l);
          g.fillRect(a * s, i * pw, (b - a) * s, pw);
          // grain
          for (let j = 0; j < 70; j++) {
            const y = i * pw + rnd() * pw;
            g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,26,16' : '160,130,100'},${0.05 + rnd() * 0.12})`;
            g.lineWidth = 0.6 + rnd() * 1.8;
            g.beginPath();
            g.moveTo(a * s, y);
            const segs = 8;
            for (let q = 1; q <= segs; q++) g.lineTo(a * s + ((b - a) * s * q) / segs, y + (rnd() - 0.5) * 3);
            g.stroke();
          }
          // a knot now and then
          if (rnd() < 0.35) {
            const kx = (a + (b - a) * rnd()) * s, ky = i * pw + pw * (0.3 + rnd() * 0.4);
            g.fillStyle = 'rgba(50,30,18,0.35)';
            g.beginPath();
            g.ellipse(kx, ky, 8 + rnd() * 10, 3 + rnd() * 3, 0, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = 'rgba(20,12,8,0.55)';
          g.fillRect(a * s, i * pw, 2, pw);
        }
        g.fillStyle = 'rgba(20,12,8,0.5)';
        g.fillRect(0, i * pw, s, 2);
      });
    },
    (g, s, rnd) => {
      const rows = layout(rnd);
      const pw = s / planks;
      g.fillStyle = '#808080';
      g.fillRect(0, 0, s, s);
      for (let j = 0; j < 3000; j++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`;
        g.fillRect(rnd() * s, rnd() * s, 20 + rnd() * 80, 1);
      }
      rows.forEach((r, i) => {
        g.fillStyle = '#303030';
        g.fillRect(0, i * pw, s, 3);
        g.fillRect(r.joint * s, i * pw, 3, pw);
      });
    },
    0.8,
  );
}

export function carpet(): SurfaceTex {
  return make(
    'carpet', 0.5, 512,
    (g, s, rnd) => {
      g.fillStyle = '#c4b7a3';
      g.fillRect(0, 0, s, s);
      noise(g, s, rnd, 60000, ['#d3c7b5', '#b6a993', '#cbbfad', '#a99c86', '#ddd2c2'], 1, 2.2);
    },
    (g, s, rnd) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, s, s);
      noise(g, s, rnd, 50000, ['#5a5a5a', '#a0a0a0', '#707070', '#909090'], 1, 2.5);
    },
    1,
  );
}

/** Orange-red facing brick in stretcher bond: 0.9 m tile = 4 bricks × 12 courses. */
export function brick(): SurfaceTex {
  const cols = 4, rows = 12;
  return make(
    'brick', 0.9, 1024,
    (g, s, rnd) => {
      g.fillStyle = '#cbbfae';
      g.fillRect(0, 0, s, s);
      const bw = s / cols, bh = s / rows, m = s * 0.011;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? bw / 2 : 0;
        for (let c = -1; c < cols; c++) {
          const x = c * bw + off;
          const t = rnd();
          const l = 42 + t * 12 + (rnd() < 0.1 ? -8 : 0);
          g.fillStyle = hsl(14 + rnd() * 6, 48 + rnd() * 14, l);
          g.fillRect(x + m / 2, r * bh + m / 2, bw - m, bh - m);
          // speckle and slight shading on each brick
          for (let k = 0; k < 160; k++) {
            g.fillStyle = `rgba(${rnd() < 0.5 ? '60,20,10' : '230,170,130'},${0.08 + rnd() * 0.12})`;
            g.fillRect(x + m / 2 + rnd() * (bw - m), r * bh + m / 2 + rnd() * (bh - m), 2, 2);
          }
          const grd = g.createLinearGradient(0, r * bh, 0, (r + 1) * bh);
          grd.addColorStop(0, 'rgba(255,255,255,0.05)');
          grd.addColorStop(1, 'rgba(0,0,0,0.08)');
          g.fillStyle = grd;
          g.fillRect(x + m / 2, r * bh + m / 2, bw - m, bh - m);
        }
      }
    },
    (g, s) => {
      g.fillStyle = '#202020';
      g.fillRect(0, 0, s, s);
      const bw = s / cols, bh = s / rows, m = s * 0.011;
      g.fillStyle = '#b0b0b0';
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? bw / 2 : 0;
        for (let c = -1; c < cols; c++) g.fillRect(c * bw + off + m / 2, r * bh + m / 2, bw - m, bh - m);
      }
    },
    2,
  );
}

export function roofTiles(): SurfaceTex {
  return make(
    'roof', 0.9, 512,
    (g, s, rnd) => {
      const rows = 4, cols = 3;
      const th = s / rows, tw = s / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          g.fillStyle = hsl(210, 4 + rnd() * 4, 26 + rnd() * 6);
          g.fillRect(c * tw, r * th, tw, th);
          noise(g, 0, rnd, 0, [], 0, 0);
        }
        const grd = g.createLinearGradient(0, r * th, 0, (r + 1) * th);
        grd.addColorStop(0, 'rgba(255,255,255,0.06)');
        grd.addColorStop(0.85, 'rgba(0,0,0,0.05)');
        grd.addColorStop(1, 'rgba(0,0,0,0.45)');
        g.fillStyle = grd;
        g.fillRect(0, r * th, s, th);
        for (let c = 0; c <= cols; c++) {
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.fillRect(c * tw + ((r % 2) * tw) / 2, r * th, 2, th);
        }
      }
      noise(g, s, rnd, 20000, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.08)'], 1, 2);
    },
    (g, s) => {
      const rows = 4;
      const th = s / rows;
      for (let r = 0; r < rows; r++) {
        const grd = g.createLinearGradient(0, r * th, 0, (r + 1) * th);
        grd.addColorStop(0, '#606060');
        grd.addColorStop(0.9, '#b0b0b0');
        grd.addColorStop(1, '#202020');
        g.fillStyle = grd;
        g.fillRect(0, r * th, s, th);
      }
    },
    2,
  );
}

export function grass(): SurfaceTex {
  return make(
    'grass', 1.5, 512,
    (g, s, rnd) => {
      g.fillStyle = '#5b7442';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 26000; i++) {
        g.strokeStyle = hsl(76 + rnd() * 22, 22 + rnd() * 16, 24 + rnd() * 20);
        g.lineWidth = 1;
        const x = rnd() * s, y = rnd() * s;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (rnd() - 0.5) * 4, y - 3 - rnd() * 6);
        g.stroke();
      }
    },
    (g, s, rnd) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, s, s);
      noise(g, s, rnd, 30000, ['#505050', '#b0b0b0'], 1, 3);
    },
    1,
  );
}

/** Pea shingle: warm brown, cream and grey pebbles. */
export function gravel(): SurfaceTex {
  const pebbles = (rnd: () => number, s: number) =>
    Array.from({ length: 2600 }, () => ({ x: rnd() * s, y: rnd() * s, r: 3 + rnd() * 6, a: rnd() * Math.PI, t: rnd() }));
  return make(
    'gravel', 0.8, 1024,
    (g, s, rnd) => {
      g.fillStyle = '#6e5a44';
      g.fillRect(0, 0, s, s);
      for (const p of pebbles(rnd, s)) {
        const c = p.t < 0.35 ? hsl(28, 45, 40 + p.t * 40) : p.t < 0.6 ? hsl(35, 30, 62 + p.t * 20) : p.t < 0.85 ? hsl(20, 35, 35 + p.t * 15) : hsl(30, 6, 55 + p.t * 20);
        g.fillStyle = 'rgba(30,20,12,0.6)';
        g.beginPath();
        g.ellipse(p.x + 1.5, p.y + 1.5, p.r, p.r * 0.75, p.a, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(p.x, p.y, p.r, p.r * 0.75, p.a, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.ellipse(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.35, p.r * 0.25, p.a, 0, Math.PI * 2);
        g.fill();
      }
    },
    (g, s, rnd) => {
      g.fillStyle = '#202020';
      g.fillRect(0, 0, s, s);
      for (const p of pebbles(rnd, s)) {
        const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grd.addColorStop(0, '#e0e0e0');
        grd.addColorStop(1, '#404040');
        g.fillStyle = grd;
        g.beginPath();
        g.ellipse(p.x, p.y, p.r, p.r * 0.75, p.a, 0, Math.PI * 2);
        g.fill();
      }
    },
    2.5,
  );
}

/** 600 mm concrete paving slabs. */
export function paving(): SurfaceTex {
  return make(
    'paving', 1.2, 512,
    (g, s, rnd) => {
      const n = 2, w = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = hsl(38, 10 + rnd() * 6, 76 + rnd() * 7);
        g.fillRect(i * w, j * w, w, w);
      }
      noise(g, s, rnd, 40000, ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.08)', 'rgba(80,70,60,0.08)'], 1, 2);
      g.fillStyle = 'rgba(60,55,50,0.45)';
      for (let i = 0; i <= n; i++) {
        g.fillRect(i * w - 1.5, 0, 3, s);
        g.fillRect(0, i * w - 1.5, s, 3);
      }
    },
    (g, s) => {
      g.fillStyle = '#909090';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#202020';
      for (let i = 0; i <= 2; i++) {
        g.fillRect((i * s) / 2 - 2, 0, 4, s);
        g.fillRect(0, (i * s) / 2 - 2, s, 4);
      }
    },
    1.5,
  );
}

export function bark(): SurfaceTex {
  return make('bark', 0.8, 512, (g, s, rnd) => {
    g.fillStyle = '#3b2a1f';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 3500; i++) {
      g.save();
      g.translate(rnd() * s, rnd() * s);
      g.rotate(rnd() * Math.PI);
      g.fillStyle = hsl(22 + rnd() * 10, 30 + rnd() * 20, 14 + rnd() * 18);
      g.fillRect(-6, -2, 6 + rnd() * 10, 2 + rnd() * 4);
      g.restore();
    }
  }, (g, s, rnd) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 8000, ['#404040', '#c0c0c0'], 2, 6);
  }, 2);
}

export function tarmac(): SurfaceTex {
  return make('tarmac', 1.5, 512, (g, s, rnd) => {
    g.fillStyle = '#4a4c4f';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 50000, ['#3a3c3f', '#5a5c60', '#6b6d70', '#323336'], 1, 2.5);
  }, (g, s, rnd) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 40000, ['#404040', '#c0c0c0'], 1, 2);
  }, 1);
}

/** Close-board fence: vertical feather-edge boards, new pine. */
export function fenceBoards(): SurfaceTex {
  return make('fence', 1.0, 512, (g, s, rnd) => {
    const n = 10, w = s / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = hsl(30, 45 + rnd() * 10, 46 + rnd() * 10);
      g.fillRect(i * w, 0, w, s);
      for (let j = 0; j < 30; j++) {
        g.strokeStyle = `rgba(90,55,25,${0.08 + rnd() * 0.15})`;
        g.lineWidth = 1 + rnd();
        const x = i * w + rnd() * w;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + (rnd() - 0.5) * 6, s);
        g.stroke();
      }
      const grd = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0.25)');
      grd.addColorStop(0.15, 'rgba(0,0,0,0)');
      grd.addColorStop(1, 'rgba(255,255,255,0.06)');
      g.fillStyle = grd;
      g.fillRect(i * w, 0, w, s);
    }
  }, (g, s) => {
    const n = 10, w = s / n;
    for (let i = 0; i < n; i++) {
      const grd = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      grd.addColorStop(0, '#303030');
      grd.addColorStop(1, '#c0c0c0');
      g.fillStyle = grd;
      g.fillRect(i * w, 0, w, s);
    }
  }, 2);
}

/** Pale wood grain to be tinted by a material colour. */
export function woodGrain(): SurfaceTex {
  return make('grain', 1.0, 512, (g, s, rnd) => {
    g.fillStyle = '#e9e2d8';
    g.fillRect(0, 0, s, s);
    for (let j = 0; j < 260; j++) {
      const y = rnd() * s;
      g.strokeStyle = `rgba(${rnd() < 0.6 ? '90,60,35' : '255,245,230'},${0.06 + rnd() * 0.16})`;
      g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let q = 1; q <= 12; q++) g.lineTo((s * q) / 12, y + Math.sin(q * 0.8 + j) * 2 + (rnd() - 0.5) * 2);
      g.stroke();
    }
  }, (g, s, rnd) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    for (let j = 0; j < 200; j++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.12)`;
      g.fillRect(0, rnd() * s, s, 1 + rnd() * 2);
    }
  }, 0.6);
}

/** Fine woven fabric, near white, to be tinted. */
export function weave(): SurfaceTex {
  return make('weave', 0.12, 256, (g, s, rnd) => {
    g.fillStyle = '#ecebe8';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = 'rgba(0,0,0,0.05)';
      g.fillRect(i, 0, 2, s);
      g.fillRect(0, i + 2, s, 1);
    }
    noise(g, s, rnd, 5000, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.1)'], 1, 2);
  }, (g, s) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = '#a0a0a0';
      g.fillRect(i, 0, 2, s);
      g.fillStyle = '#606060';
      g.fillRect(0, i + 2, s, 1);
    }
  }, 0.5);
}

/** Very subtle painted plaster, for walls and ceilings. */
export function plaster(): SurfaceTex {
  return make('plaster', 2.0, 512, (g, s, rnd) => {
    g.fillStyle = '#f4f3f0';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 30000, ['rgba(0,0,0,0.018)', 'rgba(255,255,255,0.03)'], 2, 5);
  }, (g, s, rnd) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 20000, ['#787878', '#888888'], 2, 6);
  }, 0.15);
}

/** White ceramic wall tiles, 300 × 600, light grout. */
export function ceramicTiles(): SurfaceTex {
  return make('tiles', 1.2, 512, (g, s, rnd) => {
    const cols = 2, rows = 4;
    const w = s / cols, h = s / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g.fillStyle = hsl(40, 8, 94 + rnd() * 3);
      g.fillRect(c * w, r * h, w, h);
    }
    g.fillStyle = '#cfcbc4';
    for (let c = 0; c <= cols; c++) g.fillRect(c * w - 1.5, 0, 3, s);
    for (let r = 0; r <= rows; r++) g.fillRect(0, r * h - 1.5, s, 3);
  }, (g, s) => {
    g.fillStyle = '#a0a0a0';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#303030';
    for (let c = 0; c <= 2; c++) g.fillRect((c * s) / 2 - 2, 0, 4, s);
    for (let r = 0; r <= 4; r++) g.fillRect(0, (r * s) / 4 - 2, s, 4);
  }, 1);
}

/** Light quartz-effect worktop. */
export function quartz(): SurfaceTex {
  return make('quartz', 0.6, 512, (g, s, rnd) => {
    g.fillStyle = '#e7e5e1';
    g.fillRect(0, 0, s, s);
    noise(g, s, rnd, 9000, ['#d2cfca', '#f4f3f1', '#bfbbb5', '#c9c6c0'], 1, 3);
  });
}

/** Ticking stripe upholstery, near white with darker stripes, to be tinted. */
export function stripes(): SurfaceTex {
  return make('stripes', 0.12, 256, (g, s, rnd) => {
    g.fillStyle = '#f1efe8';
    g.fillRect(0, 0, s, s);
    const n = 6, w = s / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = 'rgba(40,45,30,0.5)';
      g.fillRect(i * w + w * 0.15, 0, w * 0.32, s);
    }
    noise(g, s, rnd, 4000, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.08)'], 1, 2);
  }, (g, s) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 3) {
      g.fillStyle = '#909090';
      g.fillRect(0, i, s, 1);
    }
  }, 0.4);
}

// ---------------------------------------------------------------- UV helpers

/** Give a box geometry UVs in metres, from its size. */
export function scaleBoxUV(geo: THREE.BufferGeometry, w: number, h: number, d: number) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv || uv.count !== 24) return;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
    }
  }
  uv.needsUpdate = true;
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix3();
/** UVs from world position (box projection), so patterns line up across separate pieces. */
export function worldUV(mesh: THREE.Mesh) {
  mesh.updateWorldMatrix(true, false);
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!nor) return;
  _m.getNormalMatrix(mesh.matrixWorld);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    _n.fromBufferAttribute(nor, i).applyMatrix3(_m).normalize();
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    let u: number, v: number;
    if (ay >= ax && ay >= az) [u, v] = [_v.x, _v.z];
    else if (ax >= az) [u, v] = [_v.z * Math.sign(_n.x || 1), _v.y];
    else [u, v] = [-_v.x * Math.sign(_n.z || 1), _v.y];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** A soft sky for the background: deep blue overhead to a pale hazy horizon. */
export function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#6f9fd0');
  grd.addColorStop(0.45, '#a9c8e4');
  grd.addColorStop(0.62, '#dfe8ee');
  grd.addColorStop(1, '#e6ebe8');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
