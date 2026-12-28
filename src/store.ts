import type { Item, Layer, LayerKind } from './types';
import { byKey } from './data/catalogue';

// The design (layers and the items on them) lives in a backend:
//  - shared: the Claude artifact database, so the design follows you
//    between phone and desktop and anyone you share it with sees it;
//  - local: this browser's localStorage, when the shared store is unavailable.

export interface Backend {
  kind: 'shared' | 'local';
  start(on: { items(list: Item[]): void; layers(list: Layer[]): void; ready(): void; error(msg: string): void }): void;
  putItem(i: Item): Promise<void>;
  delItem(id: string): Promise<void>;
  putLayer(l: Layer): Promise<void>;
  delLayer(id: string): Promise<void>;
}

const LOCAL_KEY = 'hg.design.v1';
const PREFS_KEY = 'hg.prefs.v1';

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* storage unavailable */
  }
}

export class LocalBackend implements Backend {
  kind = 'local' as const;
  private items: Record<string, Item> = {};
  private layers: Record<string, Layer> = {};
  start(on: Parameters<Backend['start']>[0]) {
    try {
      const raw = JSON.parse(safeGet(LOCAL_KEY) ?? '{}');
      for (const i of Object.values(raw.items ?? {})) {
        const c = cleanItem(i);
        if (c) this.items[c.id] = c;
      }
      for (const l of Object.values(raw.layers ?? {})) {
        const c = cleanLayer(l);
        if (c) this.layers[c.id] = c;
      }
    } catch {
      /* ignore corrupt data */
    }
    on.layers(Object.values(this.layers));
    on.items(Object.values(this.items));
    on.ready();
  }
  private save() {
    safeSet(LOCAL_KEY, JSON.stringify({ items: this.items, layers: this.layers }));
  }
  async putItem(i: Item) {
    this.items[i.id] = i;
    this.save();
  }
  async delItem(id: string) {
    delete this.items[id];
    this.save();
  }
  async putLayer(l: Layer) {
    this.layers[l.id] = l;
    this.save();
  }
  async delLayer(id: string) {
    delete this.layers[id];
    this.save();
  }
}

interface DbLike {
  collection(path: string): {
    doc(id?: string): { set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
    onSnapshot(next: (s: { docs: { id: string; data(): Record<string, unknown> | undefined }[]; metadata: { fromCache: boolean } }) => void, err?: (e: { code: string; message: string }) => void): () => void;
  };
}

export class SharedBackend implements Backend {
  kind = 'shared' as const;
  private queue = new Map<string, () => Promise<void>>();
  private running = new Set<string>();
  private onError: (m: string) => void = () => {};
  constructor(private db: DbLike) {}
  start(on: Parameters<Backend['start']>[0]) {
    this.onError = on.error;
    let gotItems = false, gotLayers = false, signalled = false;
    const maybeReady = () => {
      if (gotItems && gotLayers && !signalled) {
        signalled = true;
        on.ready();
      }
    };
    const timer = setTimeout(() => {
      if (!signalled) on.error('Still waiting for your saved design. It may be out of date until it loads.');
    }, 10000);
    this.db.collection('layers').onSnapshot(
      (s) => {
        on.layers(s.docs.map((d) => cleanLayer({ ...d.data(), id: d.id })).filter((x): x is Layer => !!x));
        if (!s.metadata.fromCache) {
          gotLayers = true;
          maybeReady();
          if (gotItems) clearTimeout(timer);
        }
      },
      (e) => on.error(`Can't reach saved layers (${e.code}).`),
    );
    this.db.collection('items').onSnapshot(
      (s) => {
        on.items(s.docs.map((d) => cleanItem({ ...d.data(), id: d.id })).filter((x): x is Item => !!x));
        if (!s.metadata.fromCache) {
          gotItems = true;
          maybeReady();
          if (gotLayers) clearTimeout(timer);
        }
      },
      (e) => on.error(`Can't reach saved items (${e.code}).`),
    );
  }
  // One write at a time per document; later edits replace queued ones.
  private enqueue(key: string, fn: () => Promise<void>) {
    this.queue.set(key, fn);
    if (!this.running.has(key)) void this.drain(key);
    return Promise.resolve();
  }
  private async drain(key: string) {
    this.running.add(key);
    while (this.queue.has(key)) {
      const fn = this.queue.get(key)!;
      this.queue.delete(key);
      try {
        await fn();
      } catch (e) {
        const code = (e as { code?: string })?.code ?? 'error';
        if (code === 'unavailable') {
          await new Promise((r) => setTimeout(r, 800 + Math.random() * 800));
          try {
            await fn();
            continue;
          } catch {
            /* fall through */
          }
        }
        this.onError(
          code === 'invalid_argument'
            ? "You can view this design but not change it."
            : code === 'quota_exceeded'
              ? 'The design is full. Delete some items to add more.'
              : `Couldn't save a change (${code}).`,
        );
      }
    }
    this.running.delete(key);
  }
  putItem(i: Item) {
    return this.enqueue('i/' + i.id, () => this.db.collection('items').doc(i.id).set({ ...i }));
  }
  delItem(id: string) {
    return this.enqueue('i/' + id, () => this.db.collection('items').doc(id).delete());
  }
  putLayer(l: Layer) {
    return this.enqueue('l/' + l.id, () => this.db.collection('layers').doc(l.id).set({ ...l }));
  }
  delLayer(id: string) {
    return this.enqueue('l/' + id, () => this.db.collection('layers').doc(id).delete());
  }
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown, d: string, max = 200) => (typeof v === 'string' ? v.slice(0, max) : d);

export function cleanItem(raw: unknown): Item | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, '');
  if (!/^[A-Za-z0-9_\-.~:@+]{1,80}$/.test(id)) return null;
  const type = str(r.type, 'box', 40);
  const cat = byKey.get(type) ?? byKey.get('box')!;
  const color = str(r.color, cat.color, 7);
  return {
    id,
    type: byKey.has(type) ? type : 'box',
    name: str(r.name, cat.label, 80),
    layer: str(r.layer, '', 80),
    level: Math.max(0, Math.min(1, Math.round(num(r.level, 0)))),
    x: num(r.x, 0),
    z: num(r.z, 0),
    rot: num(r.rot, 0),
    w: Math.max(0.01, num(r.w, cat.w)),
    d: Math.max(0.01, num(r.d, cat.d)),
    h: Math.max(0.005, num(r.h, cat.h)),
    elev: num(r.elev, cat.elev ?? 0),
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : cat.color,
    finish: str(r.finish, '', 20),
    notes: str(r.notes, '', 2000),
    updated: num(r.updated, 0),
  };
}

export function cleanLayer(raw: unknown): Layer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, '');
  if (!/^[A-Za-z0-9_\-.~:@+]{1,80}$/.test(id)) return null;
  return {
    id,
    name: str(r.name, 'Layer', 80),
    kind: r.kind === 'idea' ? 'idea' : 'existing',
    order: num(r.order, 0),
    created: num(r.created, 0),
    ...(typeof r.swap === 'string' && /^[a-z0-9-]{1,40}$/.test(r.swap) ? { swap: r.swap } : {}),
  };
}

export function newId(prefix: string) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

type Change = { kind: 'items' | 'layers' | 'prefs' | 'status'; ids?: string[] };

interface Prefs {
  hidden: string[]; // hidden layer ids, plus 'roof' / 'garden' / 'labels'
  active: string; // layer new items go on
  units: 'metric' | 'imperial';
  quality?: 'high' | 'balanced' | 'fast';
  /** Show the house in the evening, lamps on. */
  evening?: boolean;
}

export class Store {
  items = new Map<string, Item>();
  layers = new Map<string, Layer>();
  backend: Backend | null = null;
  ready = false;
  readOnly = false;
  status = 'Loading your design…';
  prefs: Prefs = { hidden: [], active: '', units: 'metric' };
  private undoStack: { items: [string, Item | null][]; layers: [string, Layer | null][] }[] = [];
  private listeners = new Set<(c: Change) => void>();

  constructor() {
    try {
      const p = JSON.parse(safeGet(PREFS_KEY) ?? '{}');
      if (Array.isArray(p.hidden)) this.prefs.hidden = p.hidden.filter((x: unknown) => typeof x === 'string');
      if (typeof p.active === 'string') this.prefs.active = p.active;
      if (p.units === 'imperial') this.prefs.units = 'imperial';
      if (p.evening === true) this.prefs.evening = true;
      if (p.quality === 'high' || p.quality === 'balanced' || p.quality === 'fast') this.prefs.quality = p.quality;
    } catch {
      /* defaults */
    }
  }

  on(fn: (c: Change) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(c: Change) {
    if (c.kind === 'layers') this.settleSwaps();
    for (const fn of this.listeners) fn(c);
  }

  attach(b: Backend) {
    this.backend = b;
    b.start({
      items: (list) => {
        const next = new Map(list.map((i) => [i.id, i]));
        const changed: string[] = [];
        for (const [id, i] of next) if (JSON.stringify(this.items.get(id)) !== JSON.stringify(i)) changed.push(id);
        for (const id of this.items.keys()) if (!next.has(id)) changed.push(id);
        this.items = next;
        if (changed.length) this.emit({ kind: 'items', ids: changed });
      },
      layers: (list) => {
        this.layers = new Map(list.map((l) => [l.id, l]));
        this.emit({ kind: 'layers' });
      },
      ready: () => {
        this.ready = true;
        this.status = b.kind === 'shared' ? 'Saved to your account' : 'Saved in this browser only';
        this.emit({ kind: 'status' });
      },
      error: (m) => {
        if (m.startsWith('You can view')) this.readOnly = true;
        this.status = m;
        this.emit({ kind: 'status' });
      },
    });
  }

  get canEdit() {
    return this.ready && !this.readOnly;
  }

  savePrefs() {
    safeSet(PREFS_KEY, JSON.stringify(this.prefs));
    this.emit({ kind: 'prefs' });
  }
  isHidden(id: string) {
    return this.prefs.hidden.includes(id);
  }
  setHidden(id: string, hidden: boolean) {
    this.prefs.hidden = this.prefs.hidden.filter((x) => x !== id);
    if (hidden) this.prefs.hidden.push(id);
    // One of a set: showing this one puts the others away, and putting it away brings another back.
    const swap = this.layers.get(id)?.swap;
    if (swap) {
      const others = this.sortedLayers().filter((l) => l.swap === swap && l.id !== id).map((l) => l.id), show = hidden ? others.at(-1) : undefined;
      this.prefs.hidden = this.prefs.hidden.filter((x) => !others.includes(x)).concat(others.filter((x) => x !== show));
    }
    this.savePrefs();
  }
  /** Makes sure exactly one layer of each set shows; the newest version unless one has been picked. */
  private settleSwaps() {
    const sets = new Map<string, string[]>();
    for (const l of this.sortedLayers()) if (l.swap) sets.set(l.swap, [...(sets.get(l.swap) ?? []), l.id]);
    for (const ids of sets.values()) {
      const on = ids.filter((id) => !this.isHidden(id));
      if (on.length === 1) continue;
      const keep = (on.length ? on : ids).at(-1);
      this.prefs.hidden = this.prefs.hidden.filter((x) => !ids.includes(x)).concat(ids.filter((x) => x !== keep));
    }
  }

  sortedLayers() {
    return [...this.layers.values()].sort((a, b) => a.order - b.order || (a.created ?? 0) - (b.created ?? 0));
  }

  activeLayer(): Layer | undefined {
    return this.layers.get(this.prefs.active) ?? this.sortedLayers()[0];
  }

  // ---------- mutations (with undo) ----------
  private record(items: [string, Item | null][], layers: [string, Layer | null][] = []) {
    this.undoStack.push({ items, layers });
    if (this.undoStack.length > 50) this.undoStack.shift();
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }

  putItem(i: Item, undoable = true) {
    if (!this.canEdit) return;
    const before = this.items.get(i.id) ?? null;
    if (undoable) this.record([[i.id, before ? { ...before } : null]]);
    const next = { ...i, updated: Date.now() };
    this.items.set(i.id, next);
    this.emit({ kind: 'items', ids: [i.id] });
    void this.backend?.putItem(next);
  }
  /** Change an item on screen only (e.g. while dragging); commit with putItem. */
  previewItem(i: Item) {
    this.items.set(i.id, i);
    this.emit({ kind: 'items', ids: [i.id] });
  }
  deleteItem(id: string) {
    if (!this.canEdit) return;
    const before = this.items.get(id);
    if (!before) return;
    this.record([[id, { ...before }]]);
    this.items.delete(id);
    this.emit({ kind: 'items', ids: [id] });
    void this.backend?.delItem(id);
  }

  addLayer(name: string, kind: LayerKind): Layer | undefined {
    if (!this.canEdit) return;
    const l: Layer = { id: newId('l'), name, kind, order: this.layers.size, created: Date.now() };
    this.record([], [[l.id, null]]);
    this.layers.set(l.id, l);
    this.prefs.active = l.id;
    this.savePrefs();
    this.emit({ kind: 'layers' });
    void this.backend?.putLayer(l);
    return l;
  }
  putLayer(l: Layer) {
    if (!this.canEdit) return;
    const before = this.layers.get(l.id) ?? null;
    this.record([], [[l.id, before]]);
    this.layers.set(l.id, l);
    this.emit({ kind: 'layers' });
    void this.backend?.putLayer(l);
  }
  deleteLayer(id: string) {
    if (!this.canEdit) return;
    const l = this.layers.get(id);
    if (!l) return;
    const its = [...this.items.values()].filter((i) => i.layer === id);
    this.record(its.map((i) => [i.id, { ...i }]), [[id, l]]);
    for (const i of its) {
      this.items.delete(i.id);
      void this.backend?.delItem(i.id);
    }
    this.layers.delete(id);
    void this.backend?.delLayer(id);
    this.emit({ kind: 'layers' });
    this.emit({ kind: 'items', ids: its.map((i) => i.id) });
  }

  undo(): boolean {
    if (!this.canEdit) return false;
    const step = this.undoStack.pop();
    if (!step) return false;
    for (const [id, l] of step.layers) {
      if (l) {
        this.layers.set(id, l);
        void this.backend?.putLayer(l);
      } else {
        this.layers.delete(id);
        void this.backend?.delLayer(id);
      }
    }
    for (const [id, i] of step.items) {
      if (i) {
        this.items.set(id, i);
        void this.backend?.putItem(i);
      } else {
        this.items.delete(id);
        void this.backend?.delItem(id);
      }
    }
    this.emit({ kind: 'layers' });
    this.emit({ kind: 'items', ids: step.items.map(([id]) => id) });
    return true;
  }

  /** Everything as JSON, for backup or to send to Claude. */
  exportJSON() {
    return JSON.stringify({ format: 'house-and-garden/1', layers: this.sortedLayers(), items: [...this.items.values()] }, null, 1);
  }

  importJSON(text: string): string {
    if (!this.canEdit) return 'Not ready to edit yet.';
    let data: { layers?: unknown[]; items?: unknown[] };
    try {
      data = JSON.parse(text);
    } catch {
      return "That isn't valid design data.";
    }
    const layers = (data.layers ?? []).map(cleanLayer).filter((x): x is Layer => !!x);
    const items = (data.items ?? []).map(cleanItem).filter((x): x is Item => !!x);
    for (const l of layers) {
      this.layers.set(l.id, l);
      void this.backend?.putLayer(l);
    }
    for (const i of items) {
      this.items.set(i.id, i);
      void this.backend?.putItem(i);
    }
    this.emit({ kind: 'layers' });
    this.emit({ kind: 'items', ids: items.map((i) => i.id) });
    return `Imported ${layers.length} layers and ${items.length} items.`;
  }
}
