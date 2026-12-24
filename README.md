# Peony — ASCII Silk

Interactive web artwork featuring both a **real-time 60 FPS 3D motion-animated ASCII peony** and a **high-resolution (`1080×1920`) procedural typographic peony poster**. Zero build step, zero npm dependencies — deploys directly on GitHub Pages.

## Live Demo
https://sairajbhandalkar61-ctrl.github.io/peony-ascii/

## Features
### Real-Time 3D ASCII Peony (`3D` mode — default)
- **Procedural 3D botany (`src/peony3d.js`)** — 56 curved petals arranged along a Fibonacci/phyllotaxis golden-angle spiral (`137.5°`), dense ruffled inner center with 34 golden stamen filaments, 5 calyx sepals, curved S-bend stem, 3 arching keeled leaves, and orbiting pollen motes.
- **Organic blooming cycle & idle loop** — staggered unfurling from outer guard petals into the heart on load, followed by gentle 3D rotation, wind sway, and spiraling breathing petal motion.
- **Zero-dependency Z-buffered 3D-to-ASCII renderer** — converts smooth vertex-interpolated normals, Fresnel rim light, base-to-tip ambient occlusion, and depth cueing into `" .:-=+*#%@"` at 60 FPS with soft crimson/rose-to-blush gradients and muted sage green foliage.
- **Interactive motion** — smooth mouse/touch parallax tilt, click/tap breeze ripple + sparkle burst, and a minimal floating control bar (**Rotate**, **Bloom/Close**, **Color/Mono**, **Speed**).

### High-Resolution Typographic Poster (`ASCII` / `Split` / `Shaded` modes)
- **Faithful procedural engine (`src/engine.js`)** — layered 3D peony petals with multi-radius fold AO, silk warp, explicit + curled threads, stems/leaves/risers, domain-warped fBM mist, sparkles, multi-scale bloom, and 3×5 edge-matched ASCII typography inside a Web Worker (`src/worker.js`).
- **Interactive inspection** — draggable `Shaded` vs `ASCII` split divider, high-DPI Typography Loupe (`L`), Atelier Controls (`C`), 4 palettes (`Peony Rose`, `Moon Orchid`, `Velvet Noir`, `Ivory Silk`), custom material words, and PNG export (`E`).

## Local Development
```bash
npm start
# or
python -m http.server 8765
```
Open `http://localhost:8765`.
