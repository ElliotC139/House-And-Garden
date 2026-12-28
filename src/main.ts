import './style.css';
import { canford } from './data/canford';
import { byKey, catalogue, categories, SURFACE_LABELS, type Category } from './data/catalogue';
import { LocalBackend, SharedBackend, Store, newId } from './store';
import { Viewer, type Floor } from './scene/viewer';
import type { Item, Layer, ViewMode } from './types';
import { feetInches, formatLen } from './units';
import { Minimap } from './ui/minimap';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...document.querySelectorAll(sel)] as T[];

const def = canford;
const store = new Store();
const viewer = new Viewer($('#stage'), def, store);

$('#house-name').textContent = def.name;
document.title = `${def.name}: house and garden`;
$('#about').textContent =
  `${def.summary}. Walls, doors, windows, stairs and the garden are the base layers and stay the same; everything you add sits on your own layers. ` +
  'Room sizes come from the published Canford plans; the layout, finishes and garden come from your video and photos. Positions are estimates to within about 10 cm. Light is calculated from the real windows and lamps. Scanned wood, fabric and room reflections are from Poly Haven (CC0); the brick, fence, gravel, shed and sleepers are your own.';

// ---------------------------------------------------------------- toast & hint
let toastTimer = 0;
function toast(msg: string) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
}
function hint(msg: string) {
  $('#hint').textContent = msg;
}

// ---------------------------------------------------------------- views
const VIEW_HASH: Record<ViewMode, string> = { plan: 'plan', orbit: '3d', walk: 'walk' };
function setView(m: ViewMode, fromHash = false) {
  for (const b of $$('#views button')) b.setAttribute('aria-pressed', String(b.dataset.view === m));
  viewer.setMode(m);
  $('#floors').hidden = m === 'walk';
  ($('#floors [data-floor="all"]') as HTMLElement).hidden = m === 'plan';
  if (m === 'plan' && viewer.floor === 'all') setFloor(1);
  $('#time').hidden = m === 'plan';
  $('#walkui').hidden = m !== 'walk';
  $('#mapbox').hidden = m !== 'walk';
  $('#stage').classList.toggle('walking', m === 'walk');
  if (m === 'walk') requestAnimationFrame(updateMap);
  $('#btn-fit').hidden = m === 'walk';
  if (viewer.measuring) toggleMeasure(false);
  hint(m === 'walk' ? (matchMedia('(pointer: coarse)').matches ? 'Drag to look around. Tap the floor to walk there.' : 'Drag to look around. Click the floor to go there, or use W A S D.') : '');
  if (m === 'walk') setTimeout(() => !viewer.measuring && hint(''), 5000);
  updateStairs();
  if (!fromHash) history.replaceState(null, '', '#' + VIEW_HASH[m]);
}
function setFloor(f: Floor) {
  for (const b of $$('#floors button')) b.setAttribute('aria-pressed', String(b.dataset.floor === String(f)));
  viewer.setFloor(f);
}
function fromHash() {
  const h = location.hash.slice(1);
  const m = (Object.keys(VIEW_HASH) as ViewMode[]).find((k) => VIEW_HASH[k] === h);
  if (m && m !== viewer.mode) setView(m, true);
}
for (const b of $$('#views button')) b.addEventListener('click', () => setView(b.dataset.view as ViewMode));
for (const b of $$('#floors button')) b.addEventListener('click', () => setFloor(b.dataset.floor === 'all' ? 'all' : (Number(b.dataset.floor) as 0 | 1)));
addEventListener('hashchange', fromHash);

// ---------------------------------------------------------------- tools
$('#btn-fit').addEventListener('click', () => viewer.fit());
function toggleMeasure(on = !viewer.measuring) {
  viewer.setMeasuring(on);
  $('#btn-measure').setAttribute('aria-pressed', String(on));
}
$('#btn-measure').addEventListener('click', () => toggleMeasure());
viewer.onMeasure = (t) => hint(t);
$('#btn-undo').addEventListener('click', () => doUndo());
function doUndo() {
  if (store.undo()) toast('Undone');
}
function updateUndo() {
  ($('#btn-undo') as HTMLButtonElement).disabled = !store.canUndo || !store.canEdit;
}

// ---------------------------------------------------------------- walk controls
function updateStairs() {
  $('#btn-stairs').textContent = viewer.walker.upstairs ? 'Go downstairs' : 'Go upstairs';
}
$('#btn-stairs').addEventListener('click', () => {
  viewer.walker.toggleFloor();
  updateStairs();
});
let lastUp = false;
const minimap = new Minimap($<HTMLCanvasElement>('#minimap'), viewer, def, store, () => updateMap());
let mapQueued = false;
function updateMap() {
  if (viewer.mode !== 'walk' || mapQueued) return;
  mapQueued = true;
  requestAnimationFrame(() => {
    mapQueued = false;
    $('#where').textContent = minimap.where();
    minimap.draw();
    updateStairs();
  });
}
viewer.onWalkMove = () => {
  const up = viewer.walker.upstairs;
  if (up !== lastUp) {
    lastUp = up;
    updateStairs();
  }
  updateMap();
};
{
  const joy = $('#joy'), knob = $('#knob');
  let id: number | null = null;
  const set = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    viewer.walker.joy.x = Math.abs(dx) < 0.15 ? 0 : dx;
    viewer.walker.joy.y = Math.abs(dy) < 0.15 ? 0 : -dy;
  };
  joy.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    joy.setPointerCapture(id);
    set(e);
  });
  joy.addEventListener('pointermove', (e) => e.pointerId === id && set(e));
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    knob.style.transform = '';
    viewer.walker.joy.x = viewer.walker.joy.y = 0;
  };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
}

// ---------------------------------------------------------------- panel tabs
const panel = $('#panel');
const narrow = matchMedia('(max-width: 899px)');
function showTab(name: string, open = true) {
  for (const b of $$('#tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const p of $$('.pane')) p.hidden = p.dataset.pane !== name;
  panel.dataset.open = String(open);
  requestAnimationFrame(() => viewer.resize());
}
for (const b of $$('#tabs button')) {
  b.addEventListener('click', () => {
    const already = b.getAttribute('aria-selected') === 'true' && panel.dataset.open === 'true';
    showTab(b.dataset.tab!, narrow.matches ? !already : true);
  });
}
narrow.addEventListener('change', () => showTab($('#tabs [aria-selected="true"]').dataset.tab!, !narrow.matches ? true : false));
showTab('layers', !narrow.matches);

// ---------------------------------------------------------------- layers pane
const BASE: { id: string; name: string; note: string }[] = [
  { id: 'roof', name: 'Roof and ceilings', note: 'In the 3D whole-house and walk views' },
  { id: 'fittings', name: 'Kitchen and bathrooms', note: 'Fitted units, sinks, WCs, bath, shower' },
  { id: 'garden', name: 'Garden as built', note: 'Patio, lawn, paths and fences the builder left' },
  { id: 'neighbours', name: 'Next-door houses', note: 'In the 3D whole-house and walk views' },
  { id: 'labels', name: 'Room names and sizes', note: '' },
  { id: 'grid', name: '1 m grid', note: 'Plan view' },
];
const ICON_EDIT = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
const ICON_BIN = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';

function renderBase() {
  const ul = $('#base-layers');
  ul.innerHTML =
    `<li><input type="checkbox" checked disabled aria-label="House shell"><span class="name">House shell<small>Walls, floors, doors, windows, stairs</small></span></li>` +
    BASE.map((b) => `<li><input type="checkbox" data-base="${b.id}" id="base-${b.id}"><label class="name" for="base-${b.id}">${b.name}${b.note ? `<small>${b.note}</small>` : ''}</label></li>`).join('');
  for (const cb of $$<HTMLInputElement>('[data-base]')) {
    cb.checked = !store.isHidden(cb.dataset.base!);
    cb.addEventListener('change', () => store.setHidden(cb.dataset.base!, !cb.checked));
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function renderLayers() {
  const ul = $('#user-layers');
  const layers = store.sortedLayers();
  const active = store.activeLayer()?.id;
  const counts = new Map<string, number>();
  for (const i of store.items.values()) counts.set(i.layer, (counts.get(i.layer) ?? 0) + 1);
  if (!layers.length) {
    ul.innerHTML = `<li class="empty-row"><span class="name"><small>${store.ready ? 'No layers yet. Add one below, or just add an item and a “What we have” layer is made for you.' : 'Loading…'}</small></span></li>`;
  } else {
    ul.innerHTML = layers
      .map((l) => {
        const n = counts.get(l.id) ?? 0;
        return `<li data-id="${esc(l.id)}" class="${l.id === active ? 'active' : ''}">
          <input type="${l.swap ? 'radio' : 'checkbox'}" ${l.swap ? `name="swap-${esc(l.swap)}"` : ''} data-vis aria-label="Show ${esc(l.name)}" ${store.isHidden(l.id) ? '' : 'checked'}>
          <span class="name"><span data-label>${esc(l.name)}</span><small><span class="tag ${l.kind}">${l.kind === 'idea' ? 'Idea' : 'We have'}</span> ${n} item${n === 1 ? '' : 's'}${l.id === active ? ' · adding here' : ''}</small></span>
          ${l.id === active ? '' : '<button class="link" data-active>Add here</button>'}
          <button class="icon" data-rename aria-label="Rename ${esc(l.name)}">${ICON_EDIT}</button>
          <button class="icon" data-del aria-label="Delete ${esc(l.name)}">${ICON_BIN}</button>
        </li>`;
      })
      .join('');
  }
  // Layer choices in the item form
  const sel = $<HTMLSelectElement>('#f-layer');
  sel.innerHTML = layers.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('');
  fillForm();
}

$('#user-layers').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const li = t.closest('li[data-id]') as HTMLElement | null;
  if (!li) return;
  const id = li.dataset.id!;
  const layer = store.layers.get(id);
  if (!layer) return;
  if (t.closest('[data-active]')) {
    store.prefs.active = id;
    store.savePrefs();
    renderLayers();
  } else if (t.closest('[data-rename]')) {
    const span = li.querySelector('[data-label]') as HTMLElement;
    const input = document.createElement('input');
    input.value = layer.name;
    input.maxLength = 80;
    span.replaceWith(input);
    input.focus();
    input.select();
    const done = (save: boolean) => {
      const v = input.value.trim();
      if (save && v && v !== layer.name) store.putLayer({ ...layer, name: v });
      else renderLayers();
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') done(true);
      if (ev.key === 'Escape') done(false);
    });
    input.addEventListener('blur', () => done(true), { once: true });
  } else if (t.closest('[data-del]')) {
    const btn = t.closest('[data-del]') as HTMLElement;
    if (!btn.classList.contains('armed')) {
      btn.classList.add('armed');
      const n = [...store.items.values()].filter((i) => i.layer === id).length;
      toast(n ? `Tap delete again to remove “${layer.name}” and its ${n} item${n === 1 ? '' : 's'}` : `Tap delete again to remove “${layer.name}”`);
      setTimeout(() => btn.classList.remove('armed'), 3000);
      return;
    }
    store.deleteLayer(id);
    toast(`Deleted “${layer.name}”. Undo brings it back.`);
  }
});
$('#user-layers').addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  const li = t.closest('li[data-id]') as HTMLElement | null;
  if (li && t.matches('[data-vis]')) store.setHidden(li.dataset.id!, !t.checked);
});
$('#add-existing').addEventListener('click', () => newLayer('existing'));
$('#add-idea').addEventListener('click', () => newLayer('idea'));
function newLayer(kind: Layer['kind']) {
  if (!store.canEdit) return toast(store.ready ? "You can't edit this design." : 'Still loading your design…');
  const n = [...store.layers.values()].filter((l) => l.kind === kind).length;
  const name = kind === 'idea' ? `Idea ${n + 1}` : n ? `What we have ${n + 1}` : 'What we have';
  store.addLayer(name, kind);
  toast(`Made “${name}”. New items will go on it.`);
}

// ---------------------------------------------------------------- add pane
let cat: Category | 'All' = 'All';
function renderCatalogue() {
  $('#cat-chips').innerHTML = (['All', ...categories] as const).map((c) => `<button data-cat="${c}" aria-pressed="${c === cat}">${c}</button>`).join('');
  const q = $<HTMLInputElement>('#cat-search').value.trim().toLowerCase();
  const u = store.prefs.units;
  const list = catalogue.filter((c) => (cat === 'All' || c.cat === cat) && (!q || c.label.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q)));
  $('#cat-grid').innerHTML = list.length
    ? list.map((c) => `<button data-key="${c.key}"><b><i style="background:${c.color}"></i>${esc(c.label)}</b><span>${formatLen(c.w, u)} × ${formatLen(c.d, u)}</span></button>`).join('')
    : '<p class="empty">Nothing matches. Try “Box (any size)” in Other and set your own measurements.</p>';
}
$('#cat-chips').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-cat]') as HTMLElement | null;
  if (!b) return;
  cat = b.dataset.cat as Category | 'All';
  renderCatalogue();
});
$('#cat-search').addEventListener('input', renderCatalogue);
$('#cat-grid').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-key]') as HTMLElement | null;
  if (b) addItem(b.dataset.key!);
});

function addItem(type: string) {
  if (!store.canEdit) return toast(store.ready ? "You can't edit this design." : 'Still loading your design…');
  const entry = byKey.get(type);
  if (!entry) return;
  let layer = store.activeLayer();
  if (!layer) layer = store.addLayer('What we have', 'existing');
  if (!layer) return;
  if (store.isHidden(layer.id)) store.setHidden(layer.id, false);
  const level = entry.cat === 'Garden' ? 0 : viewer.mode === 'walk' ? (viewer.walker.upstairs ? 1 : 0) : viewer.floor === 0 ? 0 : 1;
  const p = placeFor(entry.cat === 'Garden', level, viewer.dropPoint(level));
  const item: Item = {
    id: newId('i'),
    type,
    name: entry.label,
    layer: layer.id,
    level,
    x: Math.round(p.x * 20) / 20,
    z: Math.round(p.z * 20) / 20,
    rot: 0,
    w: entry.w,
    d: entry.d,
    h: entry.h,
    elev: entry.elev ?? 0,
    color: entry.color,
    notes: '',
  };
  store.putItem(item);
  viewer.select(item.id);
  toast(`Added ${entry.label} to “${layer.name}”. Drag it into place.`);
  if (narrow.matches) showTab('item', false);
}

/** Keep garden things in the garden and furniture indoors, and don't stack new items on top of each other. */
function placeFor(outdoor: boolean, level: number, p: { x: number; z: number }) {
  const [ox, oz, ow, od] = def.roof.outer;
  const inHouse = (x: number, z: number) => x >= ox && x <= ox + ow && z >= oz && z <= oz + od;
  let { x, z } = p;
  if (outdoor) {
    const inGarden = def.ground.some((a) => a.kind !== 'road' && a.kind !== 'pavement' && x >= a.rect[0] && x <= a.rect[0] + a.rect[2] && z >= a.rect[1] && z <= a.rect[1] + a.rect[3]);
    if (inHouse(x, z) || !inGarden) {
      const lawn = def.ground.filter((a) => a.kind === 'lawn').sort((a, b) => b.rect[1] - a.rect[1])[0];
      if (lawn) [x, z] = [lawn.rect[0] + lawn.rect[2] / 2, lawn.rect[1] + lawn.rect[3] / 2];
    }
  } else {
    const rooms = def.rooms.filter((r) => r.level === level).flatMap((r) => r.rects);
    const inside = rooms.some(([rx, rz, rw, rd]) => x >= rx && x <= rx + rw && z >= rz && z <= rz + rd);
    if (!inside && rooms.length) {
      const best = rooms.reduce((a, b) => (b[2] * b[3] > a[2] * a[3] ? b : a));
      const near = rooms.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      const pick = inHouse(x, z) ? near : best;
      [x, z] = [pick[0] + pick[2] / 2, pick[1] + pick[3] / 2];
    }
    function dist(r: number[]) {
      return Math.hypot(r[0] + r[2] / 2 - x, r[1] + r[3] / 2 - z);
    }
  }
  for (let n = 0; n < 8; n++) {
    const clash = [...store.items.values()].some((i) => i.level === level && Math.hypot(i.x - x, i.z - z) < 0.35);
    if (!clash) break;
    x += 0.4;
    z += n % 2 ? 0.4 : 0;
  }
  return { x, z };
}

// ---------------------------------------------------------------- item pane
const form = $<HTMLFormElement>('#item-form');
const f = {
  name: $<HTMLInputElement>('#f-name'),
  layer: $<HTMLSelectElement>('#f-layer'),
  level: $<HTMLSelectElement>('#f-level'),
  w: $<HTMLInputElement>('#f-w'),
  d: $<HTMLInputElement>('#f-d'),
  h: $<HTMLInputElement>('#f-h'),
  elev: $<HTMLInputElement>('#f-elev'),
  color: $<HTMLInputElement>('#f-color'),
  notes: $<HTMLTextAreaElement>('#f-notes'),
  finish: $<HTMLSelectElement>('#f-finish'),
};
const cm = (m: number) => String(Math.round(m * 1000) / 10);

function selectedItem(): Item | undefined {
  return viewer.selected ? store.items.get(viewer.selected) : undefined;
}

// The floating toolbar for whatever is selected: turn it, edit it, delete it.
function updateItembar() {
  const it = selectedItem();
  const bar = $('#itembar');
  bar.hidden = !it || !store.canEdit;
  if (it) $('#itembar-name').textContent = it.name;
}
$('#itembar-edit').addEventListener('click', () => showTab('item', true));
$('#itembar-done').addEventListener('click', () => viewer.select(null));
$('#itembar-del').addEventListener('click', () => {
  const b = $('#itembar-del');
  if (!b.classList.contains('armed')) {
    b.classList.add('armed');
    b.textContent = 'Sure?';
    setTimeout(() => {
      b.classList.remove('armed');
      b.textContent = 'Delete';
    }, 3000);
    return;
  }
  b.classList.remove('armed');
  b.textContent = 'Delete';
  deleteSelected();
});

function fillForm() {
  updateItembar();
  const it = selectedItem();
  $('#item-empty').hidden = !!it;
  form.hidden = !it;
  $('#tab-item').textContent = it ? 'Selected' : 'Selected';
  if (!it) return;
  const focused = document.activeElement;
  const set = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, v: string) => {
    if (el !== focused) el.value = v;
  };
  set(f.name, it.name);
  set(f.layer, it.layer);
  set(f.level, String(it.level));
  set(f.w, cm(it.w));
  set(f.d, cm(it.d));
  set(f.h, cm(it.h));
  set(f.elev, cm(it.elev));
  set(f.color, it.color);
  set(f.notes, it.notes ?? '');
  const def0 = byKey.get(it.type)?.surface ?? 'plain';
  const label0 = SURFACE_LABELS.find(([k]) => k === def0)?.[1];
  if (document.activeElement !== f.finish) f.finish.innerHTML = `<option value="">${label0 ? `Usual (${label0.toLowerCase()})` : 'Usual'}</option>` + SURFACE_LABELS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  if (document.activeElement !== f.finish) f.finish.value = it.finish ?? '';
  $('#f-size-alt').textContent = `${feetInches(it.w)} wide × ${feetInches(it.d)} deep × ${feetInches(it.h)} high`;
  for (const el of [...Object.values(f), ...$$('#item-form button')]) (el as HTMLInputElement).disabled = !store.canEdit;
}

function commit(patch: Partial<Item>) {
  const it = selectedItem();
  if (!it) return;
  store.putItem({ ...it, ...patch });
}
const num = (el: HTMLInputElement, min: number) => {
  const v = parseFloat(el.value);
  return Number.isFinite(v) ? Math.max(min, v / 100) : null;
};
f.name.addEventListener('change', () => commit({ name: f.name.value.trim() || selectedItem()?.name }));
f.layer.addEventListener('change', () => commit({ layer: f.layer.value }));
f.level.addEventListener('change', () => commit({ level: Number(f.level.value) }));
for (const k of ['w', 'd', 'h'] as const) {
  f[k].addEventListener('change', () => {
    const v = num(f[k], 0.01);
    if (v !== null) commit({ [k]: v });
  });
}
f.elev.addEventListener('change', () => {
  const v = num(f.elev, -5);
  if (v !== null) commit({ elev: v });
});
f.color.addEventListener('input', () => {
  const it = selectedItem();
  if (it) store.previewItem({ ...it, color: f.color.value });
});
f.color.addEventListener('change', () => {
  const it = selectedItem();
  if (!it) return;
  const before = viewer.selected ? { ...it } : null;
  if (before) commit({ color: f.color.value });
});
f.notes.addEventListener('change', () => commit({ notes: f.notes.value }));
f.finish.addEventListener('change', () => commit({ finish: f.finish.value }));
form.addEventListener('submit', (e) => e.preventDefault());
for (const b of $$('[data-rot]')) b.addEventListener('click', () => rotate(Number(b.dataset.rot)));
function rotate(by: number) {
  const it = selectedItem();
  if (it) commit({ rot: (((it.rot + by) % 360) + 360) % 360 });
}
$('#f-dup').addEventListener('click', () => {
  const it = selectedItem();
  if (!it || !store.canEdit) return;
  const copy = { ...it, id: newId('i'), x: it.x + 0.3, z: it.z + 0.3 };
  store.putItem(copy);
  viewer.select(copy.id);
  toast('Duplicated');
});
$('#f-del').addEventListener('click', () => {
  const b = $('#f-del');
  if (!b.classList.contains('armed')) {
    b.classList.add('armed');
    b.textContent = 'Tap again to delete';
    setTimeout(() => {
      b.classList.remove('armed');
      b.textContent = 'Delete';
    }, 3000);
    return;
  }
  b.classList.remove('armed');
  b.textContent = 'Delete';
  deleteSelected();
});
function deleteSelected() {
  const it = selectedItem();
  if (!it) return;
  store.deleteItem(it.id);
  toast(`Deleted ${it.name}. Undo brings it back.`);
}

viewer.onSelect = (id) => {
  fillForm();
  if (id && !narrow.matches) showTab('item');
  if (id && narrow.matches && panel.dataset.open === 'true') showTab('item');
};

// ---------------------------------------------------------------- day and evening
function setTime(evening: boolean) {
  for (const b of $$('#time button')) b.setAttribute('aria-pressed', String((b.dataset.time === 'evening') === evening));
  viewer.setEvening(evening);
}
for (const b of $$('#time button')) b.addEventListener('click', () => {
  store.prefs.evening = b.dataset.time === 'evening';
  store.savePrefs();
  setTime(store.prefs.evening);
});
viewer.loadLight('day').then(() => setTime(!!store.prefs.evening));

// ---------------------------------------------------------------- picture quality
function renderQuality() {
  const q = store.prefs.quality ?? (matchMedia('(pointer: coarse)').matches ? 'balanced' : 'high');
  for (const b of $$('#quality button')) b.setAttribute('aria-pressed', String(b.dataset.q === q));
  viewer.setQuality(q);
}
for (const b of $$('#quality button')) {
  b.addEventListener('click', () => {
    store.prefs.quality = b.dataset.q as 'high' | 'balanced' | 'fast';
    store.savePrefs();
    renderQuality();
  });
}
renderQuality();

// ---------------------------------------------------------------- more pane
function renderUnits() {
  for (const b of $$('#units button')) b.setAttribute('aria-pressed', String(b.dataset.units === store.prefs.units));
}
for (const b of $$('#units button')) {
  b.addEventListener('click', () => {
    store.prefs.units = b.dataset.units === 'imperial' ? 'imperial' : 'metric';
    store.savePrefs();
  });
}
$('#copy-json').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(store.exportJSON());
    toast('Design copied. Paste it wherever you like to keep it.');
  } catch {
    $('#import-box').hidden = false;
    const ta = $<HTMLTextAreaElement>('#import-text');
    ta.value = store.exportJSON();
    ta.select();
    toast("Couldn't copy automatically. The text is selected below.");
  }
});
$('#show-import').addEventListener('click', () => ($('#import-box').hidden = !$('#import-box').hidden));
$('#do-import').addEventListener('click', () => {
  const ta = $<HTMLTextAreaElement>('#import-text');
  toast(store.importJSON(ta.value));
});

// ---------------------------------------------------------------- keyboard
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    doUndo();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && viewer.selected && store.canEdit) {
    e.preventDefault();
    deleteSelected();
  } else if (e.key.toLowerCase() === 'r' && viewer.selected && viewer.mode !== 'walk') {
    rotate(e.shiftKey ? -90 : 90);
  } else if (e.key === 'Escape') {
    if (viewer.measuring) toggleMeasure(false);
    else viewer.select(null);
  }
});

// ---------------------------------------------------------------- store → UI
store.on((c) => {
  if (c.kind === 'items') {
    viewer.syncItems(c.ids);
    renderLayerCounts();
    updateMap();
    fillForm();
  } else if (c.kind === 'layers') {
    renderLayers();
    viewer.applyVisibility();
    updateMap();
  } else if (c.kind === 'prefs') {
    renderBase();
    renderLayers();
    renderUnits();
    renderCatalogue();
    viewer.applyVisibility();
  } else if (c.kind === 'status') {
    $('#status').textContent = store.status;
    renderLayers();
    fillForm();
  }
  updateUndo();
});
let countsQueued = false;
function renderLayerCounts() {
  if (countsQueued) return;
  countsQueued = true;
  requestAnimationFrame(() => {
    countsQueued = false;
    // Avoid re-rendering while someone is renaming a layer.
    if (!$('#user-layers input:not([data-vis])')) renderLayers();
  });
}

renderBase();
renderLayers();
renderUnits();
renderCatalogue();
fillForm();
setFloor(0);
setView('plan', true);
fromHash();

// ---------------------------------------------------------------- storage
async function connect() {
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
    if (c && typeof c.use === 'function') {
      try {
        const db = await c.use('db');
        if (db) {
          store.attach(new SharedBackend(db as ConstructorParameters<typeof SharedBackend>[0]));
          return;
        }
      } catch {
        /* fall back */
      }
      break;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  store.attach(new LocalBackend());
}
void connect();

// Handy for debugging from the browser console.
(window as unknown as { hg: unknown }).hg = { viewer, store };
