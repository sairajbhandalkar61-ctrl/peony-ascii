# Peony — ASCII Silk

Interactive web port of a procedural 3D-shaded peony artwork woven from luminous typography, flowing silk threads, ribbed stems and leaves, domain-warped fBM mist, star sparkles, and multi-scale bloom.

## Features
- **Faithful procedural engine** (`src/engine.js`) — layered 3D peony petals with Z-buffer and multi-radius fold ambient occlusion, silk warp, explicit + curled silk threads, stems/leaves/risers, fBM mist veil, star sparkles, multi-scale bloom, and 3×5 edge-matched ASCII typography.
- **Off-thread rendering** (`src/worker.js`) — runs heavy scene generation in a Web Worker with cached scene/bloom stages and live progress reporting (with a main-thread fallback).
- **ASCII / Split / Shaded views** — drag the split divider to compare the underlying 3D shader against the typographic grid.
- **Typography Loupe (`L`)** — inspect individual characters, material layers (`petal`, `thread`, `stem`, `mist`, `sparkle`), and contour edge glyphs at high resolution.
- **Atelier Controls (`C`)** — live bloom, glow tint, brightness, sharpness, cell fill, edge glyphs, custom material words, 4 palettes (`Peony Rose`, `Moon Orchid`, `Velvet Noir`, `Ivory Silk`), silk warp, and seed.
- **Ambient Live Motion (`Space`)** — subtle twinkling star sparkles, breathing bloom aura, and drifting silk motes (pause for exact static frame).
- **PNG Export (`E`)** — download the full `1080×1920` artwork.

## Local Development
Pure ES modules, zero npm dependencies.

```bash
npm start
# or
python -m http.server 8765
```

Open `http://localhost:8765`.
