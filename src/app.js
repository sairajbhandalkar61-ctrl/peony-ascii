import {
  WIDTH,
  HEIGHT,
  CHAR_SIZE,
  LINE_HEIGHT,
  CELL_SAMPLES,
  HUD_SIZE,
  HUD_MARGIN,
  HUD_COLOR,
  PALETTES,
  DEFAULT_PARAMS,
  EDGE_CHARS,
  SMOKE_M,
  STEM_M,
  PETAL_M,
  THREAD_M,
  MATERIAL_NAMES,
  FLOWERS,
  FRAME_WIDTH,
  CAMERA_CENTER,
  VIEW_WIDTH,
  TAU,
} from './config.js';

import {
  renderScene,
  computeBloom,
  computeAsciiGrid,
  compositeAsciiPixels,
  compositeShadedPixels,
} from './engine.js';

import { Peony3D } from './peony3d.js';

const FONT_STACK = '"JetBrains Mono", "Consolas", "Courier New", "DejaVu Sans Mono", Menlo, monospace';
const CELL_W = 4; // Matches bold 7px Consolas/JetBrains Mono advance at 1080px width (cols = 270)
const CELL_H = Math.max(1, Math.round(Math.round(CHAR_SIZE) * LINE_HEIGHT)); // 6px (rows = 320)
const COLS = Math.floor(WIDTH / CELL_W);
const ROWS = Math.floor(HEIGHT / CELL_H);
const GRID_W = COLS * CELL_W;
const GRID_H = ROWS * CELL_H;

const state = {
  params: structuredClone(DEFAULT_PARAMS),
  mode: '3d', // '3d' | 'ascii' | 'split' | 'shaded'
  splitPos: 0.5,
  loupe: false,
  motion: true,
  fill: false,
  zoom: 1,
  panX: 0,
  panY: 0,
  atlasKey: '',
  atlasInfo: null,
  grid: null,
  sparkles: [],
  paletteId: DEFAULT_PARAMS.palette,
  rendering: false,
  posterInitialized: false,
  posterDirty: false,
  requestId: 0,
};

// Offscreen compositing canvases for zero-lag split view and PNG export
const asciiCanvas = document.createElement('canvas');
asciiCanvas.width = WIDTH;
asciiCanvas.height = HEIGHT;
const asciiCtx = asciiCanvas.getContext('2d');

const shadedCanvas = document.createElement('canvas');
shadedCanvas.width = WIDTH;
shadedCanvas.height = HEIGHT;
const shadedCtx = shadedCanvas.getContext('2d');

// DOM references
const appEl = document.getElementById('app');
const stageEl = document.getElementById('stage');
const peony3dWrapEl = document.getElementById('peony3d-wrap');
const peony3dCanvas = document.getElementById('peony3d-canvas');
const canvasWrapEl = document.getElementById('canvas-wrap');
const artCanvas = document.getElementById('art-canvas');
const artCtx = artCanvas.getContext('2d');
const motionCanvas = document.getElementById('motion-canvas');
const motionCtx = motionCanvas.getContext('2d');

const splitDividerEl = document.getElementById('split-divider');
const loadingOverlayEl = document.getElementById('loading-overlay');
const loadingStageEl = document.getElementById('loading-stage');
const loadingFillEl = document.getElementById('loading-fill');

const loupeEl = document.getElementById('loupe');
const loupeCanvas = document.getElementById('loupe-canvas');
const loupeCtx = loupeCanvas.getContext('2d');
const loupeMetaEl = document.getElementById('loupe-meta');

const renderMetaEl = document.getElementById('render-meta');
const hintTextEl = document.getElementById('hint-text');
const motionBarEl = document.getElementById('motion-bar');
const btn3dRotate = document.getElementById('btn-3d-rotate');
const btn3dBloom = document.getElementById('btn-3d-bloom');
const label3dBloom = document.getElementById('label-3d-bloom');
const btn3dColor = document.getElementById('btn-3d-color');
const label3dColor = document.getElementById('label-3d-color');
const ctrl3dSpeed = document.getElementById('ctrl-3d-speed');
const out3dSpeed = document.getElementById('out-3d-speed');

const panelEl = document.getElementById('panel');
const btnControls = document.getElementById('btn-controls');
const btnPanelClose = document.getElementById('btn-panel-close');
const btnLoupe = document.getElementById('btn-loupe');
const btnMotion = document.getElementById('btn-motion');
const btnFit = document.getElementById('btn-fit');
const btnExport = document.getElementById('btn-export');
const btnZoomReset = document.getElementById('btn-zoom-reset');
const paletteGridEl = document.getElementById('palette-grid');

const controls = {
  bloom: document.getElementById('ctrl-bloom'),
  glow: document.getElementById('ctrl-glow'),
  brightness: document.getElementById('ctrl-brightness'),
  sharpness: document.getElementById('ctrl-sharpness'),
  cellFill: document.getElementById('ctrl-cellfill'),
  edges: document.getElementById('ctrl-edges'),
  hud: document.getElementById('ctrl-hud'),
  wordPetal: document.getElementById('word-petal'),
  wordThread: document.getElementById('word-thread'),
  wordStem: document.getElementById('word-stem'),
  wordSmoke: document.getElementById('word-smoke'),
  username: document.getElementById('ctrl-username'),
  silk: document.getElementById('ctrl-silk'),
  seed: document.getElementById('ctrl-seed'),
  seedRand: document.getElementById('btn-seed-rand'),
  rerender: document.getElementById('btn-rerender'),
  reset: document.getElementById('btn-reset'),
};

const outputs = {
  bloom: document.getElementById('out-bloom'),
  glow: document.getElementById('out-glow'),
  brightness: document.getElementById('out-brightness'),
  sharpness: document.getElementById('out-sharpness'),
  cellFill: document.getElementById('out-cellfill'),
  silk: document.getElementById('out-silk'),
};

// Instantiate real-time 3D ASCII Peony renderer
const peony3d = new Peony3D(peony3dCanvas, {
  paletteId: state.params.palette,
  fontStack: FONT_STACK,
  onStateChange: sync3dBar,
});

function sync3dBar() {
  btn3dRotate.classList.toggle('is-active', peony3d.autoRotate);
  btn3dRotate.setAttribute('aria-pressed', String(peony3d.autoRotate));

  const isOpen = peony3d.bloomTarget > 0.5;
  btn3dBloom.classList.toggle('is-active', isOpen);
  btn3dBloom.setAttribute('aria-pressed', String(isOpen));
  label3dBloom.textContent = isOpen ? 'Close' : 'Bloom';

  btn3dColor.classList.toggle('is-active', peony3d.colorMode);
  btn3dColor.setAttribute('aria-pressed', String(peony3d.colorMode));
  label3dColor.textContent = peony3d.colorMode ? 'Color' : 'Mono';
}

function updateMetaAndHints() {
  if (state.mode === '3d') {
    renderMetaEl.textContent = `Live 3D ASCII · ${peony3d.cols}×${peony3d.rows}`;
    hintTextEl.innerHTML =
      'Move to tilt · Click for ripple · <kbd>B</kbd> bloom · <kbd>M</kbd> mono · <kbd>A</kbd> rotate';
  } else {
    renderMetaEl.textContent = `${WIDTH} × ${HEIGHT} · seed ${state.params.seed}`;
    hintTextEl.innerHTML =
      'Scroll zoom · Drag pan · <kbd>L</kbd> loupe · <kbd>S</kbd> split · <kbd>C</kbd> tune';
  }
}

// Build crisp monospace glyph atlas + normalized 3x5 edge-matching shape vectors (poster modes).
function buildAtlas(words) {
  const allText = ' ' + Object.values(words).join('') + EDGE_CHARS;
  const uniqueChars = Array.from(new Set(allText)).sort();
  const key = uniqueChars.join('');
  if (state.atlasInfo && state.atlasKey === key) return state.atlasInfo;

  const glyphSize = Math.max(5, Math.round(CHAR_SIZE));
  const c = document.createElement('canvas');
  c.width = CELL_W;
  c.height = CELL_H;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const [sw, sh] = CELL_SAMPLES;
  const hiScale = 4;
  const hc = document.createElement('canvas');
  hc.width = sw * hiScale;
  hc.height = sh * hiScale;
  const hctx = hc.getContext('2d', { willReadFrequently: true });

  const atlas = new Uint8Array(uniqueChars.length * CELL_W * CELL_H);
  const blockSize = sw * sh;
  const rawShapes = new Float32Array(uniqueChars.length * blockSize);

  const fontDef = `700 ${glyphSize}px ${FONT_STACK}`;
  const hiFontDef = `700 ${Math.round(sh * hiScale * 0.92)}px ${FONT_STACK}`;

  for (let i = 0; i < uniqueChars.length; i++) {
    const ch = uniqueChars[i];
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CELL_W, CELL_H);
    ctx.fillStyle = '#fff';
    ctx.font = fontDef;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, CELL_W / 2, CELL_H / 2 + 0.35);

    const img = ctx.getImageData(0, 0, CELL_W, CELL_H).data;
    const base = i * CELL_W * CELL_H;
    for (let p = 0; p < CELL_W * CELL_H; p++) {
      atlas[base + p] = img[p * 4];
    }

    hctx.fillStyle = '#000';
    hctx.fillRect(0, 0, hc.width, hc.height);
    hctx.fillStyle = '#fff';
    hctx.font = hiFontDef;
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.fillText(ch, hc.width / 2, hc.height / 2 + 0.5);

    const hImg = hctx.getImageData(0, 0, hc.width, hc.height).data;
    const sBase = i * blockSize;
    for (let by = 0; by < sh; by++) {
      for (let bx = 0; bx < sw; bx++) {
        let sum = 0;
        for (let dy = 0; dy < hiScale; dy++) {
          for (let dx = 0; dx < hiScale; dx++) {
            const px = bx * hiScale + dx;
            const py = by * hiScale + dy;
            sum += hImg[(py * hc.width + px) * 4] / 255;
          }
        }
        rawShapes[sBase + by * sw + bx] = sum / (hiScale * hiScale);
      }
    }
  }

  const edgeUnique = Array.from(new Set(EDGE_CHARS));
  const edgeCodes = new Int16Array(edgeUnique.length);
  const edgeShapes = new Float32Array(edgeUnique.length * blockSize);

  for (let e = 0; e < edgeUnique.length; e++) {
    const code = uniqueChars.indexOf(edgeUnique[e]);
    edgeCodes[e] = code;
    const srcBase = code * blockSize;
    const dstBase = e * blockSize;
    let mean = 0;
    for (let p = 0; p < blockSize; p++) mean += rawShapes[srcBase + p];
    mean /= blockSize;
    let normSq = 0;
    for (let p = 0; p < blockSize; p++) {
      const v = rawShapes[srcBase + p] - mean;
      edgeShapes[dstBase + p] = v;
      normSq += v * v;
    }
    const invNorm = 1 / Math.max(Math.sqrt(normSq), 1e-6);
    for (let p = 0; p < blockSize; p++) edgeShapes[dstBase + p] *= invNorm;
  }

  const info = {
    chars: uniqueChars,
    blankIdx: uniqueChars.indexOf(' '),
    cellW: CELL_W,
    cellH: CELL_H,
    atlas,
    edgeCodes,
    edgeShapes,
  };
  state.atlasInfo = info;
  state.atlasKey = key;
  return info;
}

// Worker setup with graceful main-thread fallback
let worker = null;
let mainSceneCache = null;
let mainSceneKey = '';
let mainGlowCache = null;
let mainGlowKey = '';

try {
  worker = new Worker('./src/worker.js', { type: 'module' });
  worker.onmessage = (event) => {
    const msg = event.data;
    if (msg.id !== state.requestId) return;
    if (msg.type === 'progress') {
      setLoading(true, msg.stage, msg.pct);
    } else if (msg.type === 'done') {
      applyRenderResult(msg);
    } else if (msg.type === 'error') {
      console.error('Worker render failed:', msg.message);
      setLoading(true, 'render error: ' + msg.message, 0);
    }
  };
  worker.onerror = (err) => {
    console.warn('Worker unavailable, falling back to main thread.', err);
    worker = null;
    if (state.rendering) runMainThreadRender(state.requestId);
  };
} catch (err) {
  worker = null;
}

function setLoading(visible, stage, pct) {
  if (!visible) {
    loadingOverlayEl.classList.add('is-hidden');
    return;
  }
  loadingOverlayEl.classList.remove('is-hidden');
  if (stage) loadingStageEl.textContent = stage;
  if (typeof pct === 'number') {
    loadingFillEl.style.width = `${Math.max(4, Math.min(100, Math.round(pct * 100)))}%`;
  }
}

function requestRender(showOverlay = false) {
  if (state.mode === '3d') {
    state.posterDirty = true;
    return;
  }
  state.posterInitialized = true;
  state.posterDirty = false;
  const id = ++state.requestId;
  state.rendering = true;
  if (showOverlay || !state.grid) {
    setLoading(true, 'preparing peony atelier…', 0.05);
  }
  const atlasInfo = buildAtlas(state.params.words);
  const payload = {
    cols: COLS,
    rows: ROWS,
    gridW: GRID_W,
    gridH: GRID_H,
    targetW: WIDTH,
    targetH: HEIGHT,
    params: structuredClone(state.params),
    atlasInfo,
  };

  updateMetaAndHints();

  if (worker) {
    worker.postMessage({ id, type: 'render', payload });
  } else {
    setTimeout(() => runMainThreadRender(id, payload), 16);
  }
}

function runMainThreadRender(id, payload) {
  if (id !== state.requestId) return;
  try {
    const atlasInfo = payload ? payload.atlasInfo : buildAtlas(state.params.words);
    const params = payload ? payload.params : state.params;
    const sceneKey = `${COLS}x${ROWS}|${params.seed}|${params.silk}|${params.palette}`;
    if (!mainSceneCache || mainSceneKey !== sceneKey) {
      mainSceneCache = renderScene({
        cols: COLS,
        rows: ROWS,
        gridW: GRID_W,
        gridH: GRID_H,
        seed: params.seed,
        silkAmount: params.silk,
        paletteId: params.palette,
        onProgress: (stage, pct) => setLoading(true, stage, pct),
      });
      mainSceneKey = sceneKey;
      mainGlowCache = null;
      mainGlowKey = '';
    }
    const glowKey = `${sceneKey}|${params.bloom.toFixed(4)}`;
    if (!mainGlowCache || mainGlowKey !== glowKey) {
      mainGlowCache = computeBloom(mainSceneCache, params.bloom, WIDTH);
      mainGlowKey = glowKey;
    }
    const grid = computeAsciiGrid(mainSceneCache, mainGlowCache, params, atlasInfo);
    const asciiPixels = compositeAsciiPixels(mainSceneCache, mainGlowCache, grid, atlasInfo, WIDTH, HEIGHT);
    const shadedPixels = compositeShadedPixels(mainSceneCache, mainGlowCache, params.brightness, WIDTH, HEIGHT);
    applyRenderResult({
      asciiPixels,
      shadedPixels,
      grid: { cols: COLS, rows: ROWS, ...grid },
      sparkles: mainSceneCache.sparkles,
      paletteId: mainSceneCache.paletteId,
    });
  } catch (err) {
    console.error(err);
    setLoading(true, 'render error: ' + (err.message || err), 0);
  }
}

function applyRenderResult(res) {
  state.rendering = false;
  state.grid = res.grid;
  state.sparkles = res.sparkles || [];
  state.paletteId = res.paletteId || state.params.palette;

  const asciiImg = new ImageData(res.asciiPixels, WIDTH, HEIGHT);
  asciiCtx.putImageData(asciiImg, 0, 0);

  const shadedImg = new ImageData(res.shadedPixels, WIDTH, HEIGHT);
  shadedCtx.putImageData(shadedImg, 0, 0);

  compositeDisplayCanvas(artCtx);
  setLoading(false);

  if (state.loupe && lastPointer.inside && state.mode !== '3d') {
    updateLoupe(lastPointer.clientX, lastPointer.clientY);
  }
}

function drawHud(ctx) {
  if (!state.params.showHud || !state.grid) return;
  const pal = PALETTES[state.paletteId] || PALETTES.peony;
  const fontSize = Math.round(HUD_SIZE);
  const lineH = Math.round(fontSize * 1.18 * 1.25);
  const margin = Math.round(HUD_MARGIN);

  const bloomPct = Math.round(state.params.bloom * 100);
  const glowPct = Math.round(state.params.glow * 100);
  const lettersStr = state.grid.activeLetters.toLocaleString('en-US');

  const lines = [
    [state.params.username || 'diamondart.dev', `rgb(${HUD_COLOR[0]}, ${HUD_COLOR[1]}, ${HUD_COLOR[2]})`],
    [`bloom ${bloomPct}%   glow ${glowPct}%`, `rgb(${pal.hudDim[0]}, ${pal.hudDim[1]}, ${pal.hudDim[2]})`],
    [`letters ${lettersStr}`, `rgb(${pal.hudDim[0]}, ${pal.hudDim[1]}, ${pal.hudDim[2]})`],
  ];

  ctx.save();
  ctx.font = `400 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;
  const top = HEIGHT - margin - lineH * lines.length;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i][1];
    ctx.fillText(lines[i][0], margin, top + i * lineH);
  }
  ctx.restore();
}

function compositeDisplayCanvas(ctx) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (state.mode === 'ascii') {
    ctx.drawImage(asciiCanvas, 0, 0);
  } else if (state.mode === 'shaded') {
    ctx.drawImage(shadedCanvas, 0, 0);
  } else if (state.mode === 'split') {
    const splitX = Math.round(WIDTH * state.splitPos);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, HEIGHT);
    ctx.clip();
    ctx.drawImage(shadedCanvas, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, WIDTH - splitX, HEIGHT);
    ctx.clip();
    ctx.drawImage(asciiCanvas, 0, 0);
    ctx.restore();
  }

  drawHud(ctx);
}

// Ambient 60fps living shimmer overlay (poster modes)
const motes = Array.from({ length: 28 }, (_, i) => ({
  x: ((i * 37.3) % 100) / 100,
  y: ((i * 61.7) % 100) / 100,
  speed: 0.008 + (i % 5) * 0.003,
  drift: 0.015 + (i % 4) * 0.006,
  phase: i * 1.37,
  radius: 1.4 + (i % 3) * 0.85,
}));

const flowerAuraCenters = FLOWERS.map(([pos, size, , , shift]) => {
  const k = WIDTH / (FRAME_WIDTH * VIEW_WIDTH);
  return {
    x: (pos[0] + shift[0] - CAMERA_CENTER[0]) * k + WIDTH / 2,
    y: (pos[1] + shift[1] - CAMERA_CENTER[1]) * k + HEIGHT / 2,
    r: size * k * 1.35,
  };
});

const animStart = performance.now();
function renderMotionFrame(now) {
  motionCtx.clearRect(0, 0, WIDTH, HEIGHT);
  if (state.mode !== '3d' && state.motion && state.grid) {
    const t = (now - animStart) * 0.001;
    const pal = PALETTES[state.paletteId] || PALETTES.peony;
    const [pr, pg, pb] = pal.sparkleColor;
    const [br, bg, bb] = pal.rimColor;

    for (let i = 0; i < flowerAuraCenters.length; i++) {
      const f = flowerAuraCenters[i];
      const pulse = 0.035 + 0.025 * Math.sin(t * 0.72 + i * 2.1);
      const grad = motionCtx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      grad.addColorStop(0, `rgba(${br}, ${bg}, ${bb}, ${pulse.toFixed(4)})`);
      grad.addColorStop(0.55, `rgba(${pal.petalPink[0]}, ${pal.petalPink[1]}, ${pal.petalPink[2]}, ${(pulse * 0.45).toFixed(4)})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      motionCtx.fillStyle = grad;
      motionCtx.beginPath();
      motionCtx.arc(f.x, f.y, f.r, 0, TAU);
      motionCtx.fill();
    }

    for (let i = 0; i < state.sparkles.length; i++) {
      const sp = state.sparkles[i];
      const wave = 0.5 + 0.5 * Math.cos(TAU * (sp.phase + t * (0.14 + (i % 5) * 0.025)));
      const tw = Math.pow(wave, 7) * 0.65;
      if (tw < 0.03) continue;
      const x = sp.nx * WIDTH;
      const y = sp.ny * HEIGHT;
      const arm = sp.size * (0.55 + 0.65 * tw) * 1.65;

      motionCtx.save();
      motionCtx.translate(x, y);
      motionCtx.globalAlpha = tw;

      const gradH = motionCtx.createLinearGradient(-arm, 0, arm, 0);
      gradH.addColorStop(0, `rgba(${pr},${pg},${pb},0)`);
      gradH.addColorStop(0.5, `rgba(${pr},${pg},${pb},0.9)`);
      gradH.addColorStop(1, `rgba(${pr},${pg},${pb},0)`);
      motionCtx.fillStyle = gradH;
      motionCtx.fillRect(-arm, -1.2, arm * 2, 2.4);

      const gradV = motionCtx.createLinearGradient(0, -arm, 0, arm);
      gradV.addColorStop(0, `rgba(${pr},${pg},${pb},0)`);
      gradV.addColorStop(0.5, `rgba(${pr},${pg},${pb},0.9)`);
      gradV.addColorStop(1, `rgba(${pr},${pg},${pb},0)`);
      motionCtx.fillStyle = gradV;
      motionCtx.fillRect(-1.2, -arm, 2.4, arm * 2);

      const core = motionCtx.createRadialGradient(0, 0, 0, 0, 0, arm * 0.28);
      core.addColorStop(0, `rgba(${pr},${pg},${pb},0.9)`);
      core.addColorStop(1, `rgba(${pr},${pg},${pb},0)`);
      motionCtx.fillStyle = core;
      motionCtx.beginPath();
      motionCtx.arc(0, 0, arm * 0.28, 0, TAU);
      motionCtx.fill();
      motionCtx.restore();
    }

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const y = (((m.y - t * m.speed) % 1) + 1) % 1;
      const x = m.x + Math.sin(t * 0.45 + m.phase) * m.drift;
      const env = Math.sin(Math.PI * y);
      const a = env * (0.14 + 0.12 * Math.sin(t * 1.4 + m.phase));
      if (a < 0.02) continue;
      motionCtx.fillStyle = `rgba(${br}, ${bg}, ${bb}, ${a.toFixed(3)})`;
      motionCtx.beginPath();
      motionCtx.arc(x * WIDTH, y * HEIGHT, m.radius, 0, TAU);
      motionCtx.fill();
    }
  }
  requestAnimationFrame(renderMotionFrame);
}

// Crisp high-DPI typography Loupe magnifier (poster modes)
function updateLoupe(clientX, clientY) {
  if (state.mode === '3d' || !state.loupe || !state.grid || !state.atlasInfo) {
    loupeEl.hidden = true;
    return;
  }
  const rect = artCanvas.getBoundingClientRect();
  if (
    clientX < rect.left || clientX > rect.right ||
    clientY < rect.top || clientY > rect.bottom
  ) {
    loupeEl.hidden = true;
    return;
  }
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  const centerCol = Math.floor(nx * COLS);
  const centerRow = Math.floor(ny * ROWS);

  const lw = 248;
  const lh = 278;
  let lx = clientX;
  let ly = clientY - 148;
  if (ly - lh / 2 < 12) ly = clientY + 168;
  lx = Math.max(lw / 2 + 12, Math.min(window.innerWidth - lw / 2 - 12, lx));
  ly = Math.max(lh / 2 + 12, Math.min(window.innerHeight - lh / 2 - 12, ly));
  loupeEl.style.left = `${lx}px`;
  loupeEl.style.top = `${ly}px`;
  loupeEl.hidden = false;

  const { cols, rows, charGrid, cellKind, isEdge, frontRGB, backRGB } = state.grid;
  const { chars } = state.atlasInfo;
  const size = loupeCanvas.width;
  const spanCols = 13;
  const spanRows = 9;
  const drawCellW = size / spanCols;
  const drawCellH = size / spanRows;

  loupeCtx.fillStyle = '#050305';
  loupeCtx.fillRect(0, 0, size, size);
  loupeCtx.font = `700 ${Math.round(drawCellH * 0.88)}px ${FONT_STACK}`;
  loupeCtx.textAlign = 'center';
  loupeCtx.textBaseline = 'middle';

  const startCol = centerCol - Math.floor(spanCols / 2);
  const startRow = centerRow - Math.floor(spanRows / 2);

  for (let dr = 0; dr < spanRows; dr++) {
    const r = startRow + dr;
    if (r < 0 || r >= rows) continue;
    for (let dc = 0; dc < spanCols; dc++) {
      const c = startCol + dc;
      if (c < 0 || c >= cols) continue;
      const ci = r * cols + c;
      const idx = ci * 3;
      const br = Math.min(255, Math.round(backRGB[idx] * 255));
      const bg = Math.min(255, Math.round(backRGB[idx + 1] * 255));
      const bb = Math.min(255, Math.round(backRGB[idx + 2] * 255));
      const fr = Math.min(255, Math.round(frontRGB[idx] * 255));
      const fg = Math.min(255, Math.round(frontRGB[idx + 1] * 255));
      const fb = Math.min(255, Math.round(frontRGB[idx + 2] * 255));

      const x = dc * drawCellW;
      const y = dr * drawCellH;
      loupeCtx.fillStyle = `rgb(${br},${bg},${bb})`;
      loupeCtx.fillRect(x, y, drawCellW + 0.5, drawCellH + 0.5);

      const ch = chars[charGrid[ci]] || ' ';
      if (ch !== ' ') {
        loupeCtx.fillStyle = `rgb(${fr},${fg},${fb})`;
        loupeCtx.fillText(ch, x + drawCellW / 2, y + drawCellH / 2 + 1);
      }
    }
  }

  const cx = Math.floor(spanCols / 2) * drawCellW;
  const cy = Math.floor(spanRows / 2) * drawCellH;
  loupeCtx.strokeStyle = 'rgba(255, 212, 226, 0.78)';
  loupeCtx.lineWidth = 1.5;
  loupeCtx.strokeRect(cx + 0.5, cy + 0.5, drawCellW - 1, drawCellH - 1);

  if (centerCol >= 0 && centerCol < cols && centerRow >= 0 && centerRow < rows) {
    const ci = centerRow * cols + centerCol;
    const mat = MATERIAL_NAMES[cellKind[ci]] || 'mist';
    const ch = chars[charGrid[ci]] || ' ';
    const tag = isEdge[ci] ? `${mat} · edge` : mat;
    loupeMetaEl.textContent = `${tag} · '${ch}' · ${centerCol},${centerRow}`;
  }
}

// Transform helpers (pan & zoom in poster modes)
function applyTransform() {
  canvasWrapEl.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  if (state.mode !== '3d' && (Math.abs(state.zoom - 1) > 0.01 || Math.abs(state.panX) > 2 || Math.abs(state.panY) > 2)) {
    btnZoomReset.hidden = false;
    btnZoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
  } else {
    btnZoomReset.hidden = true;
  }
}

function resetView() {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  applyTransform();
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === mode);
  });

  const is3d = mode === '3d';
  appEl.classList.toggle('is-3d', is3d);
  peony3dWrapEl.hidden = !is3d;
  canvasWrapEl.hidden = is3d;
  motionBarEl.hidden = !is3d;
  splitDividerEl.hidden = mode !== 'split';

  if (is3d) {
    loupeEl.hidden = true;
    btnZoomReset.hidden = true;
    peony3d.resize();
    peony3d.start();
    updateMetaAndHints();
    return;
  }

  peony3d.stop();
  applyTransform();
  if (mode === 'split') {
    splitDividerEl.style.left = `${state.splitPos * 100}%`;
  }
  if (!state.posterInitialized || state.posterDirty) {
    requestRender(true);
  } else {
    compositeDisplayCanvas(artCtx);
  }
  updateMetaAndHints();
}

function setLoupe(enabled) {
  state.loupe = enabled;
  btnLoupe.classList.toggle('is-active', enabled);
  btnLoupe.setAttribute('aria-pressed', String(enabled));
  stageEl.classList.toggle('is-loupe', enabled);
  if (!enabled) loupeEl.hidden = true;
  else if (lastPointer.inside && state.mode !== '3d') updateLoupe(lastPointer.clientX, lastPointer.clientY);
}

function setMotion(enabled) {
  state.motion = enabled;
  btnMotion.classList.toggle('is-active', enabled);
  btnMotion.setAttribute('aria-pressed', String(enabled));
}

function setFill(enabled) {
  state.fill = enabled;
  appEl.classList.toggle('is-fill', enabled);
  btnFit.classList.toggle('is-active', enabled);
  btnFit.setAttribute('aria-pressed', String(enabled));
  resetView();
}

function setPanelOpen(open) {
  panelEl.hidden = !open;
  btnControls.classList.toggle('is-active', open);
  btnControls.setAttribute('aria-expanded', String(open));
}

function exportPng() {
  if (state.mode === '3d') {
    peony3dCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `peony-3d-ascii-${state.params.palette}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
    return;
  }

  const exp = document.createElement('canvas');
  exp.width = WIDTH;
  exp.height = HEIGHT;
  const ectx = exp.getContext('2d');
  compositeDisplayCanvas(ectx);
  exp.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `peony-ascii-seed-${state.params.seed}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

// Palette selector UI (shared live across 3D mode and poster modes!)
function buildPaletteButtons() {
  paletteGridEl.innerHTML = '';
  for (const pal of Object.values(PALETTES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-btn' + (pal.id === state.params.palette ? ' is-active' : '');
    btn.dataset.palette = pal.id;
    const sw = document.createElement('span');
    sw.className = 'palette-swatch';
    sw.style.background = pal.swatch;
    const label = document.createElement('span');
    label.textContent = pal.name;
    btn.append(sw, label);
    btn.addEventListener('click', () => {
      state.params.palette = pal.id;
      peony3d.setPalette(pal.id);
      paletteGridEl.querySelectorAll('.palette-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.palette === pal.id);
      });
      if (state.mode !== '3d') {
        requestRender(true);
      } else {
        state.posterDirty = true;
      }
    });
    paletteGridEl.appendChild(btn);
  }
}

function syncControlsFromParams() {
  const p = state.params;
  controls.bloom.value = Math.round(p.bloom * 100);
  outputs.bloom.textContent = `${Math.round(p.bloom * 100)}%`;
  controls.glow.value = Math.round(p.glow * 100);
  outputs.glow.textContent = `${Math.round(p.glow * 100)}%`;
  controls.brightness.value = p.brightness.toFixed(2);
  outputs.brightness.textContent = p.brightness.toFixed(2);
  controls.sharpness.value = p.sharpness.toFixed(2);
  outputs.sharpness.textContent = p.sharpness.toFixed(2);
  controls.cellFill.value = p.cellFill.toFixed(2);
  outputs.cellFill.textContent = p.cellFill.toFixed(2);
  controls.edges.checked = p.useEdges;
  controls.hud.checked = p.showHud;
  controls.wordPetal.value = p.words[PETAL_M];
  controls.wordThread.value = p.words[THREAD_M];
  controls.wordStem.value = p.words[STEM_M];
  controls.wordSmoke.value = p.words[SMOKE_M];
  controls.username.value = p.username;
  controls.silk.value = p.silk.toFixed(1);
  outputs.silk.textContent = p.silk.toFixed(1);
  controls.seed.value = p.seed;
  paletteGridEl.querySelectorAll('.palette-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.palette === p.palette);
  });
}

let renderDebounce = null;
function scheduleRender(delay = 70, showOverlay = false) {
  clearTimeout(renderDebounce);
  renderDebounce = setTimeout(() => requestRender(showOverlay), delay);
}

// Wire mode & dock controls
document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});
btnLoupe.addEventListener('click', () => setLoupe(!state.loupe));
btnMotion.addEventListener('click', () => setMotion(!state.motion));
btnFit.addEventListener('click', () => setFill(!state.fill));
btnExport.addEventListener('click', exportPng);
btnControls.addEventListener('click', () => setPanelOpen(panelEl.hidden));
btnPanelClose.addEventListener('click', () => setPanelOpen(false));
btnZoomReset.addEventListener('click', resetView);

// Wire 3D floating motion control bar
btn3dRotate.addEventListener('click', () => peony3d.setAutoRotate(!peony3d.autoRotate));
btn3dBloom.addEventListener('click', () => peony3d.toggleBloom());
btn3dColor.addEventListener('click', () => peony3d.setColorMode(!peony3d.colorMode));
ctrl3dSpeed.addEventListener('input', () => {
  const v = Number(ctrl3dSpeed.value);
  peony3d.setSpeed(v);
  out3dSpeed.textContent = `${v.toFixed(1)}×`;
});

// Wire poster controls
controls.bloom.addEventListener('input', () => {
  const v = Number(controls.bloom.value) / 100;
  state.params.bloom = v;
  outputs.bloom.textContent = `${controls.bloom.value}%`;
  scheduleRender(70);
});
controls.glow.addEventListener('input', () => {
  const v = Number(controls.glow.value) / 100;
  state.params.glow = v;
  outputs.glow.textContent = `${controls.glow.value}%`;
  scheduleRender(60);
});
controls.brightness.addEventListener('input', () => {
  const v = Number(controls.brightness.value);
  state.params.brightness = v;
  outputs.brightness.textContent = v.toFixed(2);
  scheduleRender(60);
});
controls.sharpness.addEventListener('input', () => {
  const v = Number(controls.sharpness.value);
  state.params.sharpness = v;
  outputs.sharpness.textContent = v.toFixed(2);
  scheduleRender(60);
});
controls.cellFill.addEventListener('input', () => {
  const v = Number(controls.cellFill.value);
  state.params.cellFill = v;
  outputs.cellFill.textContent = v.toFixed(2);
  scheduleRender(60);
});
controls.edges.addEventListener('change', () => {
  state.params.useEdges = controls.edges.checked;
  requestRender(false);
});
controls.hud.addEventListener('change', () => {
  state.params.showHud = controls.hud.checked;
  if (state.mode !== '3d') compositeDisplayCanvas(artCtx);
});

const bindWordInput = (el, materialId) => {
  el.addEventListener('input', () => {
    state.params.words[materialId] = el.value.length > 0 ? el.value : ' ';
    scheduleRender(120);
  });
};
bindWordInput(controls.wordPetal, PETAL_M);
bindWordInput(controls.wordThread, THREAD_M);
bindWordInput(controls.wordStem, STEM_M);
bindWordInput(controls.wordSmoke, SMOKE_M);

controls.username.addEventListener('input', () => {
  state.params.username = controls.username.value;
  if (state.mode !== '3d') compositeDisplayCanvas(artCtx);
});

controls.silk.addEventListener('input', () => {
  const v = Number(controls.silk.value);
  state.params.silk = v;
  outputs.silk.textContent = v.toFixed(1);
});

controls.seedRand.addEventListener('click', () => {
  const next = Math.floor(Math.random() * 99999);
  controls.seed.value = next;
  state.params.seed = next;
  requestRender(true);
});

controls.rerender.addEventListener('click', () => {
  state.params.seed = Math.max(0, Math.round(Number(controls.seed.value) || 0));
  state.params.silk = Number(controls.silk.value);
  requestRender(true);
});

controls.reset.addEventListener('click', () => {
  state.params = structuredClone(DEFAULT_PARAMS);
  peony3d.setPalette(DEFAULT_PARAMS.palette);
  peony3d.setAutoRotate(true);
  peony3d.setColorMode(true);
  peony3d.setSpeed(1.0);
  ctrl3dSpeed.value = '1.0';
  out3dSpeed.textContent = '1.0×';
  peony3d.bloom = 0.0;
  peony3d.setBloomTarget(1.0);
  syncControlsFromParams();
  resetView();
  if (state.mode !== '3d') requestRender(true);
  else state.posterDirty = true;
});

// Pointer interactions (3D parallax + click ripple OR poster pan/zoom/split/loupe)
const lastPointer = { clientX: 0, clientY: 0, inside: false };
let draggingStage = false;
let draggingSplit = false;
let dragStartX = 0;
let dragStartY = 0;
let panStartX = 0;
let panStartY = 0;

splitDividerEl.addEventListener('pointerdown', (e) => {
  draggingSplit = true;
  splitDividerEl.setPointerCapture(e.pointerId);
  e.stopPropagation();
});
splitDividerEl.addEventListener('pointermove', (e) => {
  if (!draggingSplit) return;
  const rect = artCanvas.getBoundingClientRect();
  state.splitPos = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
  splitDividerEl.style.left = `${state.splitPos * 100}%`;
  splitDividerEl.setAttribute('aria-valuenow', String(Math.round(state.splitPos * 100)));
  compositeDisplayCanvas(artCtx);
});
splitDividerEl.addEventListener('pointerup', () => {
  draggingSplit = false;
});
splitDividerEl.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const delta = e.key === 'ArrowLeft' ? -0.04 : 0.04;
    state.splitPos = Math.max(0.02, Math.min(0.98, state.splitPos + delta));
    splitDividerEl.style.left = `${state.splitPos * 100}%`;
    splitDividerEl.setAttribute('aria-valuenow', String(Math.round(state.splitPos * 100)));
    compositeDisplayCanvas(artCtx);
    e.preventDefault();
  }
});

stageEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || draggingSplit) return;
  if (state.mode === '3d') {
    const rect = stageEl.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    peony3d.triggerPulse(nx, ny);
    return;
  }
  draggingStage = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  panStartX = state.panX;
  panStartY = state.panY;
  stageEl.classList.add('is-dragging');
  stageEl.setPointerCapture(e.pointerId);
});

stageEl.addEventListener('pointermove', (e) => {
  lastPointer.clientX = e.clientX;
  lastPointer.clientY = e.clientY;
  lastPointer.inside = true;

  if (state.mode === '3d') {
    const rect = stageEl.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    peony3d.setPointerParallax(nx, ny);
    return;
  }

  if (draggingStage) {
    state.panX = panStartX + (e.clientX - dragStartX);
    state.panY = panStartY + (e.clientY - dragStartY);
    applyTransform();
  }
  if (state.loupe && !draggingStage) {
    updateLoupe(e.clientX, e.clientY);
  } else if (draggingStage) {
    loupeEl.hidden = true;
  }
});

stageEl.addEventListener('pointerup', () => {
  draggingStage = false;
  stageEl.classList.remove('is-dragging');
});

stageEl.addEventListener('pointerleave', () => {
  lastPointer.inside = false;
  loupeEl.hidden = true;
  if (state.mode === '3d') peony3d.clearParallax();
});

stageEl.addEventListener('dblclick', () => {
  if (state.mode === '3d') return;
  if (state.zoom !== 1 || state.panX !== 0 || state.panY !== 0) {
    resetView();
  } else {
    state.zoom = 2.4;
    applyTransform();
  }
});

stageEl.addEventListener('wheel', (e) => {
  if (state.mode === '3d') return;
  e.preventDefault();
  const rect = stageEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const oldZoom = state.zoom;
  const factor = Math.exp(-e.deltaY * 0.0014);
  const newZoom = Math.max(0.7, Math.min(6.0, oldZoom * factor));
  const ratio = newZoom / oldZoom;
  state.panX = (state.panX - (e.clientX - cx)) * ratio + (e.clientX - cx);
  state.panY = (state.panY - (e.clientY - cy)) * ratio + (e.clientY - cy);
  state.zoom = newZoom;
  applyTransform();
  if (state.loupe) updateLoupe(e.clientX, e.clientY);
}, { passive: false });

window.addEventListener('resize', () => {
  if (state.mode === '3d') {
    peony3d.resize();
    updateMetaAndHints();
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key === '1') setMode('3d');
  else if (e.key === '2') setMode('ascii');
  else if (e.key === '3') setMode('split');
  else if (e.key === '4') setMode('shaded');
  else if (e.key === 'a' || e.key === 'A') {
    if (state.mode === '3d') peony3d.setAutoRotate(!peony3d.autoRotate);
  } else if (e.key === 'b' || e.key === 'B') {
    if (state.mode === '3d') peony3d.toggleBloom();
  } else if (e.key === 'm' || e.key === 'M') {
    if (state.mode === '3d') peony3d.setColorMode(!peony3d.colorMode);
  } else if (e.key === 'l' || e.key === 'L') {
    if (state.mode !== '3d') setLoupe(!state.loupe);
  } else if (e.key === 's' || e.key === 'S') {
    setMode(state.mode === 'split' ? 'ascii' : 'split');
  } else if (e.key === 'c' || e.key === 'C') {
    setPanelOpen(panelEl.hidden);
  } else if (e.key === 'f' || e.key === 'F') {
    if (state.mode !== '3d') setFill(!state.fill);
  } else if (e.key === 'e' || e.key === 'E') {
    exportPng();
  } else if (e.key === 'r' || e.key === 'R') {
    if (state.mode === '3d') peony3d.triggerPulse(0, 0);
    else resetView();
  } else if (e.key === ' ') {
    e.preventDefault();
    if (state.mode === '3d') peony3d.setAutoRotate(!peony3d.autoRotate);
    else setMotion(!state.motion);
  } else if (e.key === 'Escape') {
    if (!panelEl.hidden) setPanelOpen(false);
    else if (state.loupe) setLoupe(false);
  }
});

// Boot instantly into real-time 3D ASCII blooming animation!
async function init() {
  buildPaletteButtons();
  syncControlsFromParams();
  sync3dBar();

  // Start 3D right away with fallback font, then refresh crisp metrics if JetBrains Mono loads
  setMode('3d');
  requestAnimationFrame(renderMotionFrame);

  if (document.fonts && document.fonts.ready) {
    Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 900)),
    ]).then(() => {
      if (state.mode === '3d') {
        peony3d.resize();
        updateMetaAndHints();
      }
    });
  }
}

init();
