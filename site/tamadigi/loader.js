// Boots the TamaDigi WebAssembly build.
//
// 1. Mounts IndexedDB at /data (save file + sprites live there).
// 2. On first launch, downloads the sprite packs from the upstream TamaDigi
//    repository (pinned commit) and unpacks them into /data/mons. DigiPhone
//    itself does not host or redistribute the sprites.
// 3. Starts the game, forwards touch, and saves when the page is hidden.
'use strict';

const UPSTREAM_SHA = '676aa0e0b52cfec6c93b385c9b9f08e7a8a1924d';
const PACKS = ['adventure', 'ver1', 'ver2', 'ver3', 'ver4', 'ver5'];
const PACK_URL = (name) =>
  `https://raw.githubusercontent.com/joop0810/TamaDigi/${UPSTREAM_SHA}/web/sprites-${name}.pak`;
const PANEL = 466;
const SAVE_EVERY_MS = 60 * 1000;
const RELOAD_AFTER_HIDDEN_MS = 60 * 1000;

const $ = (id) => document.getElementById(id);
const canvas = $('panel');
const ctx = canvas.getContext('2d');
const image = ctx.createImageData(PANEL, PANEL);

function setMsg(text, frac) {
  $('msg').textContent = text;
  if (frac !== undefined) $('bar').style.width = `${Math.round(frac * 100)}%`;
}
function fail(text) {
  setMsg(text);
  $('retry').hidden = false;
}
$('retry').onclick = () => location.reload();

function syncfs(M, populate) {
  return new Promise((resolve, reject) =>
    M.FS.syncfs(populate, (err) => (err ? reject(err) : resolve())));
}

// TPAK format, from upstream tools/unpack_bundle.py (little-endian):
//   "TPAK", u16 count, count x { u8 nameLen, name, u32 size }, then the data.
function unpackTpak(M, buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'TPAK') throw new Error('not a TPAK bundle');
  const count = dv.getUint16(4, true);
  let at = 6;
  const index = [];
  for (let i = 0; i < count; i++) {
    const len = u8[at++];
    const name = new TextDecoder().decode(u8.subarray(at, at + len));
    at += len;
    const size = dv.getUint32(at, true);
    at += 4;
    index.push([name, size]);
  }
  for (const [name, size] of index) {
    const base = name.replace(/^mons\//, '');
    if (!/^[A-Za-z0-9_.-]+$/.test(base) || base.startsWith('.')) throw new Error(`bad entry ${name}`);
    const data = u8.subarray(at, at + size);
    at += size;
    if (data.length !== size) throw new Error(`truncated at ${name}`);
    const path = `/data/mons/${base}`;
    // same rule as unpack_bundle.py: an identical-size file is already there
    try { if (M.FS.stat(path).size === size) continue; } catch (e) { /* missing */ }
    M.FS.writeFile(path, data);
  }
}

async function ensureSprites(M) {
  const marker = '/data/mons/.complete';
  try {
    if (new TextDecoder().decode(M.FS.readFile(marker)) === UPSTREAM_SHA) return;
  } catch (e) { /* first run */ }
  try { M.FS.mkdir('/data/mons'); } catch (e) { /* exists */ }
  for (let i = 0; i < PACKS.length; i++) {
    setMsg(`Descargando sprites (${i + 1}/${PACKS.length})…`, i / PACKS.length);
    const res = await fetch(PACK_URL(PACKS[i]));
    if (!res.ok) throw new Error(`HTTP ${res.status} en ${PACKS[i]}`);
    unpackTpak(M, await res.arrayBuffer());
  }
  M.FS.writeFile(marker, UPSTREAM_SHA);
  setMsg('Guardando sprites…', 1);
  await syncfs(M, false);
}

async function boot() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  setMsg('Iniciando…', 0);
  const M = await createTamaDigi({
    print: (t) => console.log(t),
    printErr: (t) => console.warn(t),
  });

  M.tdPresent = (ptr, size) => {
    image.data.set(M.HEAPU8.subarray(ptr, ptr + size * size * 4));
    ctx.putImageData(image, 0, 0);
  };
  M.tdRestart = () => { save(M).finally(() => location.reload()); };

  M.FS.mkdir('/data');
  M.FS.mount(M.IDBFS, {}, '/data');
  await syncfs(M, true);
  await ensureSprites(M);

  M._td_start();
  $('overlay').hidden = true;
  wireTouch(M);
  wirePad(M);
  wireLifecycle(M);
}

let saving = Promise.resolve();
function save(M) {
  saving = saving.then(async () => {
    M._td_save();
    await syncfs(M, false);
    $('status').textContent = 'guardado';
    setTimeout(() => { $('status').textContent = ''; }, 1500);
  }).catch((e) => console.warn('save failed', e));
  return saving;
}

function wireTouch(M) {
  let active = null;
  let downAt = 0;
  // The sketch polls touch once per loop(); a very quick tap (down and up in
  // the same frame) would never be seen, so hold the release for a moment.
  const MIN_PRESS_MS = 60;
  const toPanel = (ev) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.round(((ev.clientX - r.left) / r.width) * PANEL);
    const y = Math.round(((ev.clientY - r.top) / r.height) * PANEL);
    return [Math.max(0, Math.min(PANEL - 1, x)), Math.max(0, Math.min(PANEL - 1, y))];
  };
  canvas.addEventListener('pointerdown', (ev) => {
    if (active !== null) return;
    active = ev.pointerId;
    canvas.setPointerCapture(ev.pointerId);
    downAt = performance.now();
    M._td_touch(...toPanel(ev), 1);
    ev.preventDefault();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== active) return;
    M._td_touch(...toPanel(ev), 1);
    ev.preventDefault();
  });
  const up = (ev) => {
    if (ev.pointerId !== active) return;
    active = null;
    const [x, y] = toPanel(ev);
    const wait = MIN_PRESS_MS - (performance.now() - downAt);
    if (wait > 0) setTimeout(() => M._td_touch(x, y, 0), wait);
    else M._td_touch(x, y, 0);
    ev.preventDefault();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  // no long-press menu, double-tap zoom or scrolling on the panel
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
}

// The buttons under the panel replay a finger gesture. The sketch resolves a
// swipe on release when it moved more than 80 px along one axis (and under
// 70 px along the other) within 800 ms; it polls touch every 20 ms, so each
// step is held for a few polls.
const SWIPES = { left: [-160, 0], right: [160, 0], up: [0, -160], down: [0, 160] };
let gesturing = false;
function swipe(M, dir) {
  if (gesturing) return;
  gesturing = true;
  const [dx, dy] = SWIPES[dir];
  const x0 = PANEL / 2 - dx / 2, y0 = PANEL / 2 - dy / 2;
  const steps = [[x0, y0, 1], [x0 + dx / 2, y0 + dy / 2, 1], [x0 + dx, y0 + dy, 1], [x0 + dx, y0 + dy, 0]];
  steps.forEach(([x, y, down], i) => setTimeout(() => {
    M._td_touch(Math.round(x), Math.round(y), down);
    if (i === steps.length - 1) gesturing = false;
  }, i * 60));
}

function wirePad(M) {
  for (const b of document.querySelectorAll('#pad [data-swipe]')) {
    b.addEventListener('click', () => swipe(M, b.dataset.swipe));
  }
}

function wireLifecycle(M) {
  let hiddenAt = 0;
  setInterval(() => { if (!document.hidden) save(M); }, SAVE_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      save(M);
    } else if (hiddenAt && Date.now() - hiddenAt > RELOAD_AFTER_HIDDEN_MS) {
      // After a long pause, restart the way the board does after power-off:
      // setup() applies the elapsed real time through pet.syncClock().
      location.reload();
    }
  });
  window.addEventListener('pagehide', () => save(M));
}

boot().catch((e) => {
  console.error(e);
  fail(`No se pudo iniciar: ${e.message}`);
});
