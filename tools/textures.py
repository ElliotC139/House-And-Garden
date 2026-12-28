"""Builds the material library in public/tex.
usage: textures.py <dir with Poly Haven CC0 maps as name.{c,n,orm}.png> <dir with our own photos: p4.jpg p5.jpg>"""
import sys, numpy as np, cv2, os
from scipy.ndimage import gaussian_filter as gf, map_coordinates
from concurrent.futures import ProcessPoolExecutor
PH, OWN = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'tex')
def save(n, a, q=86):
    a = np.clip(a, 0, 255).astype(np.uint8)
    cv2.imwrite(f'{OUT}/{n}.webp', a[..., ::-1] if a.ndim == 3 else a, [cv2.IMWRITE_WEBP_QUALITY, q])
def load(p): return cv2.imread(p)[..., ::-1].astype(np.float32)
def noise(n, sx, sy, r):  # tileable gaussian noise, unit std
    a = gf(r.standard_normal((n, n)).astype(np.float32), (sy, sx), mode='wrap'); return a / a.std()
def fbm(n, s, r, o=4):
    a = sum(noise(n, max(s / 2**i, .4), max(s / 2**i, .4), r) * .55**i for i in range(o)); return a / a.std()
def normal(h, k):  # height in px units -> normal map (OpenGL, y up)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
    l = np.sqrt(dx * dx + dy * dy + 1); return np.stack([-dx / l, dy / l, 1 / l], -1) * 127.5 + 127.5
def norm1(c, keep=1.0, mean=200, chroma=.6):  # neutral version that takes any tint
    m = c.reshape(-1, 3).mean(0); v = c / m; g = v.mean(-1, keepdims=True); v = g + (v - g) * chroma
    return (1 + (v - 1) * keep) * mean

def lvt():
    r = np.random.default_rng(3); N = 2048; M = 2.4; px = N / M  # 2.4 m square, grain along v
    src = load(f'{PH}/floor.oak.c.png'); sg = (src / src.reshape(-1, 3).mean(0)).mean(-1); src2 = load(f'{PH}/wall.walnut.c.png').transpose(1, 0, 2); s2 = (src2 / src2.reshape(-1, 3).mean(0)).mean(-1)
    out = np.zeros((N, N, 3), np.float32); H = np.zeros((N, N), np.float32); R = np.zeros((N, N), np.float32)
    cols = 13; w = N / cols; tones = np.array([[131, 114, 95], [125, 108, 90], [138, 121, 101], [121, 105, 88], [134, 116, 95], [128, 111, 93]], np.float32)
    long = noise(N, .8, 60, r); knots = []
    for c in range(cols):
        x0, x1 = int(c * w), int((c + 1) * w); off = int(r.integers(N)) ; L = N // 2
        for k in range(2):
            y0 = off + k * L; W = x1 - x0; t = tones[r.integers(len(tones))] * (.93 + r.random() * .14)
            u0, v0 = r.random(2) * 512
            yy, xx = np.mgrid[0:L, 0:W].astype(np.float32)
            warp = gf(r.standard_normal((L, W)).astype(np.float32), (90, 30)); warp *= 10 / (np.abs(warp).max() + 1e-6)
            a = map_coordinates(sg, [(v0 + xx * .42 + warp) % 512, (u0 + yy * .3) % 512], order=1, mode='wrap')
            b = map_coordinates(s2, [(v0 + xx * 1.1 + warp * 2) % 512, (u0 + yy * .35) % 512], order=1, mode='wrap')
            fine = gf(r.standard_normal((L, W)).astype(np.float32), (26, .55)); fine /= fine.std()
            pores = (gf(r.standard_normal((L, W)).astype(np.float32), (9, .5)) ); pores = np.clip(pores / pores.std() - 1.5, 0, 3)
            smudge = gf(r.standard_normal((L, W)).astype(np.float32), (95, 9)); smudge /= smudge.std(); cloud = gf(r.standard_normal((L, W)).astype(np.float32), (60, 34)); cloud /= cloud.std()
            g = 1 + (a - 1) * .5 + (b - 1) * .42 + fine * .024 - pores * .028 - np.clip(smudge - .7, 0, 2) * .075 + cloud * .03
            for _ in range(int(r.random() < .3) + int(r.random() < .1)):  # knots with dark halo
                cy, cx = r.integers(80, L - 80), r.integers(int(W * .2), int(W * .8)); s = 3 + r.random() ** 2 * 13
                d = ((yy - cy) / (s * 2.8)) ** 2 + ((xx - cx) / s) ** 2
                d = d * (1 + warp * .05); g *= 1 - .3 * np.exp(-d * 1.2) - .06 * np.exp(-d * .1) * (1 + np.sin(np.sqrt(np.maximum(d, 0)) * 7 + warp))
            cc = t * g[..., None]; cc = cc + (cc.mean(-1, keepdims=True) - cc) * .12
            edge = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, L - 1 - yy)); bev = np.clip(edge / 2.2, 0, 1)
            cc *= (.74 + .26 * bev)[..., None]
            ys = (np.arange(L) + y0) % N; out[ys, x0:x1] = cc; H[ys, x0:x1] = bev * 1.3 + fine * .18 - pores * .3 + (a - 1) * 1.5
            R[ys, x0:x1] = 1 + (g - 1) * -.25
    save('lvt', out); save('lvt_n', normal(H, .8))

def carpet():
    r = np.random.default_rng(5); N = 1024
    h = noise(N, 1.3, 1.3, r) + .8 * noise(N, 2.6, 2.6, r) + .5 * noise(N, .7, .7, r); m = fbm(N, 60, r, 3)
    base = np.array([188, 178, 164], np.float32); g = 1 + h * .024 + m * .014
    fl = np.clip(noise(N, 1, 1, r) - 1.8, 0, 2) * .04
    save('carpet', base * (g - fl)[..., None]); save('carpet_n', normal(h, 1.1))

def worktop():
    r = np.random.default_rng(15); N = 1024; f = noise(N, 1.1, 1.1, r); c = noise(N, 2.4, 2.4, r); k = np.clip(noise(N, 1.5, 1.5, r) - 1.9, 0, 1.5); q = np.clip(noise(N, 1.8, 1.8, r) - 2.0, 0, 1.5)
    save('worktop', np.array([228, 222, 213]) * (1 + f * .014 + c * .012 + fbm(N, 70, r, 3) * .008 - k * .06 + q * .04)[..., None], 90)

def brick():
    r = np.random.default_rng(8); N = 2048; M = 1.8; px = N / M  # 8 bricks x 24 courses
    ph = load(f'{OWN}/p5.jpg'); s = ph.shape[1] / 1125; smp = ph[int(150 * s):int(330 * s), int(10 * s):int(380 * s)].reshape(-1, 3)
    red = smp[(smp[:, 0] - smp[:, 1]) > 55]; mort = smp[((smp[:, 0] - smp[:, 1]) < 34) & (smp.mean(1) > 115)]
    mc = (np.median(mort, 0) if len(mort) > 50 else np.array([168, 140, 112.])) * .6 + np.array([190, 172, 150.]) * .4
    out = np.zeros((N, N, 3), np.float32); g1 = noise(N, 1.2, 1.2, r); out[:] = mc * (1 + g1 * .07)[..., None]; H = -4 + g1 * .5
    fold = noise(N, 26, 3.2, r); grit = noise(N, 1, 1, r); blot = fbm(N, 22, r, 3)
    bw, bh, j = .225 * px, .075 * px, .0095 * px
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); wob = noise(N, 7, 7, r) * 1.0
    for c in range(24):
        for b in range(8):
            x0 = b * bw + (bw / 2 if c % 2 else 0); y0 = c * bh
            col = np.median(red[r.integers(0, len(red), 40)], 0) * (.9 + r.random() * .16)
            if r.random() < .035: col = col * [.86, .83, .86]
            ys = np.arange(int(y0) - 2, int(y0 + bh) + 2) % N; xs = np.arange(int(x0) - 2, int(x0 + bw) + 2) % N
            lx = (np.arange(len(xs)) - 2 + int(x0) - x0)[None]; ly = (np.arange(len(ys)) - 2 + int(y0) - y0)[:, None]
            ix = np.ix_(ys, xs); d = np.minimum(np.minimum(lx - j / 2, bw - j / 2 - lx), np.minimum(ly - j / 2, bh - j / 2 - ly)) + wob[ix]
            a = np.clip(d / 1.6 + .5, 0, 1)
            sh = 1 + fold[ix] * .016 + grit[ix] * .05 + blot[ix] * .045; crease = np.clip(-fold[ix] - 1.2, 0, 2); sh -= crease * .04
            out[ix] = out[ix] * (1 - a[..., None]) + col * sh[..., None] * a[..., None]
            H[ix] = H[ix] * (1 - a) + (np.clip(d, 0, 6) * .45 + fold[ix] * .8 + grit[ix] * .35 - crease * 1.0) * a
    g = out.mean(-1, keepdims=True); out = (g + (out - g) * .74) * np.array([1.0, 1.02, 1.02]); save('brick', out, 82); save('brick_n', normal(H, .55), 80)

def quilt(src, N, B, O, r, tries=260):
    """Tileable texture by image quilting (min-cut seams), wrapped on both axes."""
    h, w = src.shape[:2]; step = B - O; n = N // step; N = n * step
    out = np.zeros((N, N, 3), np.float32); done = np.zeros((N, N), bool)
    def cut(e):  # vertical min-cost path
        c = e.copy()
        for i in range(1, len(c)):
            p = np.pad(c[i - 1], 1, constant_values=1e9); c[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        path = [int(c[-1].argmin())]
        for i in range(len(c) - 2, -1, -1):
            j = path[-1]; lo = max(0, j - 1); path.append(lo + int(c[i, lo:j + 2].argmin()))
        return path[::-1]
    for i in range(n):
        for k in range(n):
            ys, xs = np.arange(i * step, i * step + B) % N, np.arange(k * step, k * step + B) % N; ix = np.ix_(ys, xs)
            old, m = out[ix], done[ix]; best = None
            for _ in range(tries if m.any() else 1):
                y, x = r.integers(0, h - B), r.integers(0, w - B); p = src[y:y + B, x:x + B]
                e = (((p[::3, ::3] - old[::3, ::3]) ** 2).sum(-1) * m[::3, ::3]).sum()
                if best is None or e < best[0]: best = (e, p)
            p = best[1]; e = ((p - old) ** 2).sum(-1); mask = np.ones((B, B), np.float32)
            if m[B // 2, :O].all():
                for y, c in enumerate(cut(e[:, :O])): mask[y, :c] = 0
            if m[:O, B // 2].all():
                for x, c in enumerate(cut(e[:O].T)): mask[:c, x] = 0
            if m[B // 2, -O:].all():
                for y, c in enumerate(cut(e[:, -O:])): mask[y, B - O + c:] = 0
            if m[-O:, B // 2].all():
                for x, c in enumerate(cut(e[-O:].T)): mask[B - O + c:, x] = 0
            mask = np.where(m, gf(mask, .8), 1)[..., None]
            out[ix] = old * (1 - mask) + p * mask; done[ix] = True
    return out

def gravel():
    r = np.random.default_rng(2); p = load(f'{OWN}/p4.jpg'); s = p.shape[1] / 1125
    q = np.float32([[0, 1215], [1125, 1215], [1125, 1500], [0, 1500]]) * s
    W, HH = 1500, 520; d = np.float32([[W * .1, 0], [W * .9, 0], [W, HH], [0, HH]])
    H = cv2.getPerspectiveTransform(q, d); im = cv2.warpPerspective(p, H, (W, HH), flags=cv2.INTER_CUBIC)[:, int(W * .14):int(W * .86)]
    im = cv2.resize(im, None, fx=.95, fy=.95, interpolation=cv2.INTER_AREA)
    t = quilt(im, 1024, 176, 56, r, 900); t = cv2.resize(t, (1024, 1024))
    lo = gf(t.mean(-1), 40, mode='wrap'); t *= (lo.mean() / lo)[..., None]
    l = t.mean(-1); t = l[..., None] + (t - l[..., None]) * .86; save('gravel', t * 1.0, 84); save('gravel_n', normal(gf(l, 1.6, mode='wrap') / 22 + gf(l, 4, mode='wrap') / 16, 1.0), 80)

def hsafe(a, m):  # make tileable in x by cross-fading m px
    w = a.shape[1] - m; t = np.linspace(0, 1, m)[None, :, None]; b = a[:, :w].copy(); b[:, :m] = a[:, :m] * t + a[:, w:] * (1 - t); return b
def fence():
    p = load(f'{OWN}/p5.jpg'); s = p.shape[1] / 1125; a = p[int(383 * s):int(652 * s), int(24 * s):int(362 * s)]
    a = cv2.resize(a, (1160, 1024), interpolation=cv2.INTER_LANCZOS4); a += (a - gf(a, (2.5, 2.5, 0))) * .7
    a = cv2.resize(hsafe(a, 60), (1024, 1024)); g = a.mean(-1); lo = gf(g, 140); a *= (lo.mean() / lo)[..., None] ** .7
    r = np.random.default_rng(1); a *= (1 + noise(1024, .7, 14, r) * .035)[..., None]
    save('fence', a, 84); save('fence_n', normal(gf(g, 1.4) / 14, 1))
def shed():
    p = load(f'{OWN}/p5.jpg'); s = p.shape[1] / 1125; a = p[int(432 * s):int(752 * s), int(511 * s):int(886 * s)]
    a = cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_LANCZOS4); a += (a - gf(a, (2.5, 2.5, 0))) * .5
    save('shed', a, 84); save('shed_n', normal(gf(a.mean(-1), 1.4) / 12, 1))
def sleeper():
    p = load(f'{OWN}/p5.jpg'); s = p.shape[1] / 1125
    q = np.float32([[392, 1212], [682, 1210], [686, 1254], [382, 1256]]) * s; d = np.float32([[0, 0], [1024, 0], [1024, 256], [0, 256]])
    a = cv2.warpPerspective(p, cv2.getPerspectiveTransform(q, d), (1024, 256), flags=cv2.INTER_CUBIC); a += (a - gf(a, (2, 2, 0))) * .6
    save('sleeper', a); save('sleeper_n', normal(gf(a.mean(-1), 1.2) / 10, 1))
def slabs():
    r = np.random.default_rng(12); N = 1024; out = np.zeros((N, N, 3), np.float32); H = np.zeros((N, N), np.float32)
    f = fbm(N, 50, r, 5); g = noise(N, .9, .9, r); st = fbm(N, 14, r, 3); base = np.array([210, 200, 180], np.float32); w = N // 2
    pits = np.clip(noise(N, 1.6, 1.6, r) - 2.3, 0, 2)
    for i in range(2):
        for j in range(2):
            ix = np.ix_(range(i * w, i * w + w), range(j * w, j * w + w)); yy, xx = np.mgrid[0:w, 0:w]
            e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, w - 1 - yy)); a = np.clip((e - 3) / 3, 0, 1)
            t = base * (.95 + r.random() * .1) * (1 + f[ix] * .04 + g[ix] * .028 + np.minimum(st[ix], 0) * .035 - pits[ix] * .18)[..., None]
            out[ix] = t * a[..., None] + np.array([112, 103, 90]) * (1 + g[ix] * .1)[..., None] * (1 - a[..., None]); H[ix] = a * 3 + g[ix] * .22 + st[ix] * .25 - pits[ix]
    save('slabs', out); save('slabs_n', normal(H, .8))
def tiles():
    r = np.random.default_rng(6); N = 1024; yy, xx = np.mgrid[0:N, 0:N]; h, w = N // 4, N // 2  # 0.6 x 0.3 m tiles over 1.2 m
    ex = np.minimum(xx % w, w - 1 - xx % w); ey = np.minimum(yy % h, h - 1 - yy % h); e = np.minimum(ex, ey); a = np.clip((e - .8) / 1.4, 0, 1)
    wav = fbm(N, 40, r, 2); c = np.array([242, 242, 240]) * a[..., None] + np.array([221, 220, 216]) * (1 - a[..., None])
    save('tiles', c, 92); save('tiles_n', normal(a * 1.6 + wav * .55, 1), 92)
def crumple():
    r = np.random.default_rng(41); N = 1024; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); H = np.zeros((N, N), np.float32)
    for s, k in ((44, 1.0), (24, .7), (13, .42)):  # washed cotton: fine creases, mostly running down the bed
        wx, wy = noise(N, s, s * 2.4, r) * s * .55, noise(N, s * 2, s * 2, r) * s * .5
        n = map_coordinates(noise(N, s * .42, s * 2.6, r), [(yy + wy) % N, (xx + wx) % N], order=1, mode='wrap'); m = np.clip(noise(N, 90, 90, r) * .5 + .6, 0, 1.2)
        H += k * s * .2 * m * (np.exp(-np.abs(n) * 2.4) + .5 * n)
    save('crumple_n', normal(gf(H, 1.4, mode='wrap') + noise(N, .9, .9, r) * .12, .62), 88)
def crackle():
    # hand-glazed 150 x 75 mm wall tiles, brick bond, 3 mm joints: 8 tiles x 8 courses
    from scipy.spatial import cKDTree
    r = np.random.default_rng(77); W, H = 2048, 1024; px = W / 1.224; tw, th, j = .153 * px, H / 8, .003 * px
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); n = lambda s: (lambda a: a / a.std())(gf(r.standard_normal((H, W)).astype(np.float32), s, mode='wrap'))
    wob, cloud, fine = n(9), n(34), n(1.0)
    # the crackle: fine cracks round little plates of glaze, 4 to 9 mm across
    P = r.random((21000, 2)) * [W, H]; P = P[r.random(len(P)) < .5 + .35 * (n(60)[P[:, 1].astype(int), P[:, 0].astype(int)] > 0)]
    drop = {b for a, b in cKDTree(P).query_pairs(7)}; P = P[[i for i in range(len(P)) if i not in drop]]
    Q = np.concatenate([P + [a * W, b * H] for a in (-1, 0, 1) for b in (-1, 0, 1)]); Q = Q[(Q[:, 0] > -60) & (Q[:, 0] < W + 60) & (Q[:, 1] > -60) & (Q[:, 1] < H + 60)]
    d, _ = cKDTree(Q).query(np.stack([(xx + wob * 1.4).ravel(), (yy + cloud * 1.4).ravel()], -1), k=2, workers=4)
    crack = np.clip(1.25 - (d[:, 1] - d[:, 0]).reshape(H, W), 0, 1) * np.clip(.55 + .4 * n(26), .1, 1)
    out = np.zeros((H, W, 3), np.float32); out[:] = np.array([186, 181, 170]) * (1 + fine * .035)[..., None]; h = fine * .12
    for c in range(8):
        for t in range(8):
            x0 = t * tw + (tw / 2 if c % 2 else 0); y0 = c * th; xs = np.arange(int(x0), int(x0 + tw) + 1) % W; ys = np.arange(int(y0), int(y0 + th)); ix = np.ix_(ys, xs)
            lx = (np.arange(len(xs)) + int(x0) - x0)[None]; ly = (np.arange(len(ys)) + int(y0) - y0)[:, None]
            e = np.minimum(np.minimum(lx, tw - lx), np.minimum(ly, th - ly)) - j / 2 + wob[ix] * .55; a = np.clip(e / 1.3 + .5, 0, 1)
            thin = np.exp(-np.clip(e, 0, None) / 4.5)  # glaze runs thin, and paler, over the arris; pools just inside it
            pool = np.exp(-((e - 17) / 10) ** 2); tone = 1 + r.normal(0, .1); hue = r.normal(0, 1, 3) * [.03, .02, .035]
            g = np.array([25, 71, 53]) * tone * (1 + hue)
            col = g * (1 + cloud[ix] * .085 + wob[ix] * .03 - pool * .14)[..., None] + np.array([44, 52, 44]) * thin[..., None]
            col = col * (1 - crack[ix] * .42)[..., None] + np.array([10, 20, 15]) * crack[ix][..., None] * .4
            out[ix] = out[ix] * (1 - a[..., None]) + col * a[..., None]
            tilt = (lx / tw - .5) * r.normal(0, 1.2) + (ly / th - .5) * r.normal(0, .9)
            h[ix] = h[ix] * (1 - a) + (3.2 * (1 - np.exp(-np.clip(e, 0, None) / 6)) + 1.6 + wob[ix] * .16 + cloud[ix] * .75 + tilt - crack[ix] * .16) * a
    save('crackle', out, 90); save('crackle_n', normal(h, .85), 90)
def plaster():
    r = np.random.default_rng(9); h = noise(1024, 3, 3, r) + .6 * noise(1024, 1.4, 1.4, r) + .8 * fbm(1024, 30, r, 2); save('plaster_n', normal(h, .1), 92)
def generic():
    a = load(f'{PH}/wall.oak.c.png').transpose(1, 0, 2); r = np.random.default_rng(4)
    a = cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_CUBIC); a = norm1(a, 1.5); f = noise(1024, 26, .8, r); a *= (1 + f * .03)[..., None]
    save('wood', a); save('wood_n', normal(gf(a.mean(-1), .8, mode='wrap') / 16 + f * .2, .8))
    a = cv2.resize(load(f'{PH}/floor.oak.c.png'), (1024, 1024), interpolation=cv2.INTER_CUBIC); g = norm1(a, 1.55); f = noise(1024, 30, .8, r); g *= (1 + f * .04)[..., None]
    save('rustic', g); save('rustic_n', normal(gf(g.mean(-1), 1, mode='wrap') / 13 + f * .25, .8))
    for n, k, q in (('linen', .75, 1), ('velvet', .45, 1), ('leather', 1.2, 1)):
        c = cv2.resize(load(f'{PH}/fabric.{n}.c.png'), (512, 512)); save(n, norm1(c, k, chroma=0)); cv2.imwrite(f'{OUT}/{n}_n.webp', cv2.resize(cv2.imread(f'{PH}/fabric.{n}.n.png'), (512, 512)), [cv2.IMWRITE_WEBP_QUALITY, 88])
    r = np.random.default_rng(7); N = 512; h = noise(N, 3.2, 3.2, r) + .7 * noise(N, 1.5, 1.5, r); save('terry', 200 * (1 + h * .022)[..., None].repeat(3, -1)); save('terry_n', normal(h, 1.3))
    # jute: chunky woven rows
    yy, xx = np.mgrid[0:N, 0:N]; row = 16; k = yy // row; ph = (xx + (k % 2) * 12 + noise(N, 5, 2, r) * 2) / 24 * 2 * np.pi
    h = np.sin((yy % row) / row * np.pi) * 3 + np.cos(ph) * 1.6 + noise(N, 2.5, .7, r) * .7
    slub = np.clip(noise(N, 26, 1.4, r) - 1.1, 0, 2); c = np.array([150, 127, 108]) * (1 + h * .035 + noise(N, 60, 4, r) * .05 - slub * .11)[..., None]; save('jute', c); save('jute_n', normal(h, .8))
    # wicker weave
    a = np.sin(xx / 32 * np.pi) * np.where((yy // 21) % 2, 1, -1); h = a * 3 + np.sin((yy % 21) / 21 * np.pi) * 4 + noise(N, 8, .8, r) * .5
    save('wicker', np.array([200, 200, 200]) * np.clip(1 + h * .105 + noise(N, 30, 2, r) * .06, .3, 1.35)[..., None]); save('wicker_n', normal(h, .6))
def ground():
    r = np.random.default_rng(21); N = 1024
    f = fbm(N, 30, r, 5); out = np.array([70, 52, 40]) * (1 + f * .14)[..., None]; H = f * 2; out = out.astype(np.float32); H = H.astype(np.float32)
    for i in range(5200):  # bark chips
        x, y = r.integers(0, N, 2); L, w = 8 + r.random() * 22, 3 + r.random() * 6; c = np.array([98, 70, 52]) * (.55 + r.random() * .9)
        b = cv2.boxPoints(((float(x), float(y)), (L, w), float(r.random() * 180))).astype(np.int32); z = float(r.random() * 5 + 3)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if abs(x + ox - N / 2) < N / 2 + 30 and abs(y + oy - N / 2) < N / 2 + 30: cv2.fillConvexPoly(out, b + [ox, oy], c.tolist()); cv2.fillConvexPoly(H, b + [ox, oy], z)
    out *= (1 + noise(N, 1.2, 1.2, r) * .07)[..., None]; save('bark', out, 82); save('bark_n', normal(gf(H, .8, mode='wrap'), .5), 80)
    a = np.zeros((N, N, 3), np.float32); a[:] = [58, 74, 32]; H = np.zeros((N, N), np.float32)
    for i in range(42000):
        x, y = r.integers(0, N, 2); L = 12 + r.random() * 20; an = r.normal(0, .9) - np.pi / 2; t = i / 42000
        c = np.array([84 + r.random() * 50, 112 + r.random() * 42, 44 + r.random() * 24]) * (.45 + .6 * t); e = (int(x + np.cos(an) * L), int(y + np.sin(an) * L))
        cv2.line(a, (int(x), int(y)), e, c.tolist(), 1 + int(r.random() * 2), cv2.LINE_AA); cv2.line(H, (int(x), int(y)), e, t * 5, 2)
    m = 48; 
    for ax in (0, 1):
        a = np.moveaxis(a, ax, 0); t = np.linspace(0, 1, m)[:, None, None]; a[:m] = a[:m] * t + a[-m:][::-1] * 0 + np.roll(a, m, 0)[:m] * (1 - t); a = np.moveaxis(a, 0, ax)
    save('grass', a, 80); save('grass_n', normal(gf(H, .8), .5), 78)
    g = noise(N, 1.6, 1.6, r) + .5 * noise(N, 3.5, 3.5, r); save('tarmac', np.array([92, 92, 94]) * (1 + g * .13 + fbm(N, 80, r, 2) * .05)[..., None]); save('tarmac_n', normal(g, .7))
def roof():
    r = np.random.default_rng(31); N = 1024; out = np.zeros((N, N, 3), np.float32); H = np.zeros((N, N), np.float32); rows, cols = 8, 6; h, w = N // rows, N / cols; g = noise(N, 1.2, 1.2, r); f = noise(N, 3, 40, r)
    yy = np.arange(h)
    for i in range(rows):
        for j in range(cols):
            x0 = int(j * w + (w / 2 if i % 2 else 0)); xs = np.arange(x0, x0 + int(w) + 1) % N; ix = np.ix_(range(i * h, i * h + h), xs); e = np.minimum(np.arange(len(xs)), len(xs) - 1 - np.arange(len(xs)))[None]
            a = np.clip(e / 2.5, 0, 1) * np.clip(yy[::-1] / 4, 0, 1)[:, None]; c = np.array([79, 80, 83]) * (.86 + r.random() * .28)
            out[ix] = c * (1 + g[ix] * .06 + f[ix] * .05)[..., None] * (.35 + .65 * a)[..., None]; H[ix] = (yy / h * 5)[:, None] * a + g[ix] * .2
    save('slate', out); save('slate_n', normal(H, .8))
if __name__ == '__main__':
    jobs = [lvt, worktop, crumple, crackle, brick, carpet, gravel, fence, shed, sleeper, slabs, tiles, plaster, generic, ground, roof]; only = sys.argv[3:]
    with ProcessPoolExecutor(4) as ex:
        for f, j in [(j.__name__, ex.submit(j)) for j in jobs if not only or j.__name__ in only]: j.result(); print(f)
