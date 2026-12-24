import {
  renderScene,
  computeBloom,
  computeAsciiGrid,
  compositeAsciiPixels,
  compositeShadedPixels,
} from './engine.js';

let cachedScene = null;
let cachedSceneKey = '';
let cachedGlow = null;
let cachedGlowKey = '';

self.onmessage = (event) => {
  const { id, type, payload } = event.data;
  try {
    if (type !== 'render') return;

    const {
      cols,
      rows,
      gridW,
      gridH,
      targetW,
      targetH,
      params,
      atlasInfo,
    } = payload;

    const sceneKey = `${cols}x${rows}|${params.seed}|${params.silk}|${params.palette}`;
    if (!cachedScene || cachedSceneKey !== sceneKey) {
      cachedScene = renderScene({
        cols,
        rows,
        gridW,
        gridH,
        seed: params.seed,
        silkAmount: params.silk,
        paletteId: params.palette,
        onProgress: (stage, pct) => {
          self.postMessage({ id, type: 'progress', stage, pct });
        },
      });
      cachedSceneKey = sceneKey;
      cachedGlow = null;
      cachedGlowKey = '';
    }

    const glowKey = `${sceneKey}|${params.bloom.toFixed(4)}`;
    if (!cachedGlow || cachedGlowKey !== glowKey) {
      self.postMessage({ id, type: 'progress', stage: 'illuminating bloom…', pct: 0.88 });
      cachedGlow = computeBloom(cachedScene, params.bloom, targetW);
      cachedGlowKey = glowKey;
    }

    self.postMessage({ id, type: 'progress', stage: 'typesetting ascii grid…', pct: 0.94 });
    const grid = computeAsciiGrid(cachedScene, cachedGlow, params, atlasInfo);
    const asciiPixels = compositeAsciiPixels(cachedScene, cachedGlow, grid, atlasInfo, targetW, targetH);
    const shadedPixels = compositeShadedPixels(cachedScene, cachedGlow, params.brightness, targetW, targetH);

    // Clone buffers before transfer so cachedScene/cachedGlow stay intact
    const gridPayload = {
      cols: cachedScene.cols,
      rows: cachedScene.rows,
      activeLetters: grid.activeLetters,
      charGrid: grid.charGrid,
      cellKind: grid.cellKind,
      isEdge: grid.isEdge,
      frontRGB: grid.frontRGB,
      backRGB: grid.backRGB,
    };

    self.postMessage(
      {
        id,
        type: 'done',
        asciiPixels,
        shadedPixels,
        grid: gridPayload,
        sparkles: cachedScene.sparkles,
        paletteId: cachedScene.paletteId,
      },
      [
        asciiPixels.buffer,
        shadedPixels.buffer,
        gridPayload.charGrid.buffer,
        gridPayload.cellKind.buffer,
        gridPayload.isEdge.buffer,
        gridPayload.frontRGB.buffer,
        gridPayload.backRGB.buffer,
      ],
    );
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      message: err && err.message ? err.message : String(err),
    });
  }
};
