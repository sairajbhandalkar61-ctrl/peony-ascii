import { PALETTES, TAU } from './config.js';

const RAMP = ' .:-=+*#%@';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // 137.508 deg phyllotaxis spiral

const MAT_PETAL = 0;
const MAT_CORE = 1;
const MAT_STEM = 2;
const MAT_LEAF = 3;
const MAT_SEPAL = 4;
const MAT_SPARK = 5;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(lo, hi, x) {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function easeOutBackSoft(t, overshoot = 0.05) {
  const x = clamp(t, 0, 1) - 1;
  const c1 = overshoot * 5.0;
  return 1 + (c1 + 1) * x * x * x + c1 * x * x;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function norm3(x, y, z) {
  const len = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / len, y / len, z / len];
}

function mixRGB(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function cubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  const w0 = u2 * u;
  const w1 = 3 * u2 * t;
  const w2 = 3 * u * t2;
  const w3 = t2 * t;
  return [
    w0 * p0[0] + w1 * p1[0] + w2 * p2[0] + w3 * p3[0],
    w0 * p0[1] + w1 * p1[1] + w2 * p2[1] + w3 * p3[1],
    w0 * p0[2] + w1 * p1[2] + w2 * p2[2] + w3 * p3[2],
  ];
}

// Soft botanical peony palette (deep crimson/rose core -> blush pink tips, muted sage green stem/leaves)
function getThemeColors(paletteId) {
  const p = PALETTES[paletteId] || PALETTES.peony;
  if (p.id === 'peony') {
    return {
      coreDeep: [92, 10, 42],
      coreMid: [194, 38, 92],
      petalMid: [248, 112, 158],
      petalTip: [255, 224, 236],
      warmCore: [255, 192, 128],
      rimTint: [255, 240, 246],
      stemDark: [44, 68, 52],
      stemLight: [132, 170, 134],
      leafDark: [36, 58, 46],
      leafLight: [128, 172, 132],
      bloomRGB: [250, 108, 150],
      sparkRGB: [255, 242, 248],
    };
  }
  return {
    coreDeep: p.petalShade,
    coreMid: p.petalDeep,
    petalMid: p.petalPink,
    petalTip: p.petalPale,
    warmCore: p.coreColor,
    rimTint: p.rimColor,
    stemDark: p.stemDark,
    stemLight: p.stemPale,
    leafDark: p.leafDark,
    leafLight: p.leafPale,
    bloomRGB: p.petalPink,
    sparkRGB: p.sparkleColor,
  };
}

export class Peony3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.paletteId = options.paletteId || 'peony';
    this.colors = getThemeColors(this.paletteId);
    this.fontStack =
      options.fontStack ||
      '"JetBrains Mono", "Consolas", "Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';

    // Interactive settings
    this.autoRotate = true;
    this.colorMode = true;
    this.speed = 1.0;
    this.bloomTarget = 1.0;
    this.bloom = 0.0; // Unfurls smoothly from tight bud on load

    // Motion & camera state
    this.time = 0;
    this.rotY = -0.28;
    this.targetTiltX = 0;
    this.targetTiltY = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.lastFrame = 0;
    this.running = false;
    this.rafId = 0;

    // Click/tap breeze ripples & pollen burst sparkles
    this.ripples = [];
    this.bursts = [];
    this.onStateChange = options.onStateChange || null;

    // Grid metrics (updated on resize)
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.cols = 0;
    this.rows = 0;
    this.cellW = 10;
    this.cellH = 14;
    this.fontSize = 12;

    // Reusable cell buffers
    this.zBuf = new Float32Array(0);
    this.lumBuf = new Float32Array(0);
    this.rBuf = new Uint8Array(0);
    this.gBuf = new Uint8Array(0);
    this.bBuf = new Uint8Array(0);
    this.matBuf = new Uint8Array(0);
    this.charOverride = new Int16Array(0);

    // Pre-allocated color string buckets (quantized RGB avoids thousands of fillStyle allocations per frame)
    this._colorCache = new Map();

    // Build procedural botanical geometry
    this._initGeometry();

    // Studio 3-point lighting favoring crisp petal-edge separation
    this.keyLight = norm3(-0.48, 0.72, 0.56);
    this.fillLight = norm3(0.68, -0.14, 0.42);
    this.backLight = norm3(0.15, 0.52, -0.84);

    // Vertex scratch buffers (max 6x5 = 30 verts)
    this._tmpVx = new Float32Array(36);
    this._tmpVy = new Float32Array(36);
    this._tmpVz = new Float32Array(36);
    this._tmpNx = new Float32Array(36);
    this._tmpNy = new Float32Array(36);
    this._tmpNz = new Float32Array(36);
    this._tmpSx = new Float32Array(36);
    this._tmpSy = new Float32Array(36);
    this._tmpDepth = new Float32Array(36);
    this._tmpS = new Float32Array(36);
    this._tmpV = new Float32Array(36);

    // Gentle natural stem-head angle; elevated camera pitch guarantees the spiral heart shines at ALL 360 deg
    this._headTiltCos = Math.cos(0.10);
    this._headTiltSin = Math.sin(0.10);
    this._headOriginY = 0.48;

    this.resize();
  }

  _initGeometry() {
    const rng = seeded(230519);

    // 1. 42 sculpted Fibonacci/phyllotaxis spiral petals (rich layered cup — distinct silhouettes in ASCII!)
    const count = 42;
    this.petals = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1); // 0 = innermost core, 1 = outer guard petals
      const isCore = i < 12;
      const azimuth = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.06;
      const baseR = 0.04 + 0.19 * Math.pow(t, 0.9);
      const baseY = 0.10 - 0.16 * t * t;
      const length = isCore
        ? 0.34 + 0.38 * (i / 11) + rng() * 0.05
        : 0.68 + 0.68 * Math.pow((t - 0.25) / 0.75, 0.8) + (rng() - 0.5) * 0.06;
      const maxWidth = isCore
        ? 0.18 + 0.15 * (i / 11)
        : 0.34 + 0.32 * Math.pow(t, 0.78);

      const closedAngle = 0.24 + 0.22 * Math.pow(t, 0.82); // Slight belly bulge before curving inward
      const openAngle = isCore
        ? 0.34 + 0.26 * (i / 11) + (rng() - 0.5) * 0.08
        : 0.58 + 0.64 * Math.pow((t - 0.22) / 0.78, 0.86) + (rng() - 0.5) * 0.08;

      const curlClosed = -0.44 - 0.16 * (1 - t); // Negative curl hugs petals INWARD into a tight teardrop bud
      const curlOpen = isCore ? -0.36 + 0.18 * (i / 11) : lerp(-0.14, 0.28, Math.pow(t, 1.3)); // Core cups in, outer guard petals softly reflex outward!

      this.petals.push({
        t,
        isCore,
        azimuth,
        baseR,
        baseY,
        length,
        maxWidth,
        closedAngle,
        openAngle,
        curlClosed,
        curlOpen,
        cup: isCore ? 0.30 : lerp(0.26, 0.18, t),
        ruffleAmp: (isCore ? 0.085 : lerp(0.075, 0.10, t)) * (0.85 + rng() * 0.35),
        ruffleFreq: isCore ? 6.2 : 4.2 + rng() * 2.2,
        phase: rng() * TAU,
        yawJitter: (rng() - 0.5) * 0.14,
        delay: (1 - t) * 0.42, // Outer guard petals peel open first, cascading into the heart
        rows: isCore ? 4 : 5,
        cols: isCore ? 4 : 5,
      });
    }

    // 2. Dense glowing golden-rose stamen filaments in the center heart
    this.stamens = [];
    for (let i = 0; i < 36; i++) {
      const f = i / 36;
      const ang = i * GOLDEN_ANGLE + rng() * 0.18;
      const r = 0.02 + 0.15 * Math.sqrt(f);
      const h = 0.22 + rng() * 0.20;
      const lean = 0.16 + 0.42 * f;
      this.stamens.push({ ang, r, h, lean, phase: rng() * TAU });
    }

    // 3. Five sage-green calyx sepals cradling the underside of the flower head
    this.sepals = [];
    for (let i = 0; i < 5; i++) {
      this.sepals.push({
        azimuth: (i / 5) * TAU + 0.3,
        length: 0.56 + (i % 2) * 0.08,
        maxWidth: 0.15,
        closedAngle: 0.65,
        openAngle: 1.72,
        phase: i * 1.2,
      });
    }

    // 4. Graceful curved S-bend stem rising from bottom anchor up to the tilted receptacle
    this.stemCurve = [
      [0.08, -1.78, -0.05],
      [-0.22, -1.04, 0.12],
      [0.14, -0.26, -0.10],
      [0.0, 0.50, -0.02],
    ];

    // 5. Three slender, arching, keeled botanical leaves flaring gracefully off the stem
    this.leaves = [
      { s: 0.36, azimuth: 2.75, pitch: 1.24, length: 1.28, width: 0.22, droop: 0.62, phase: 0.4 },
      { s: 0.52, azimuth: -0.35, pitch: 1.18, length: 1.16, width: 0.21, droop: 0.56, phase: 1.8 },
      { s: 0.20, azimuth: -2.25, pitch: 1.28, length: 0.96, width: 0.18, droop: 0.48, phase: 3.1 },
    ];

    // 6. Subtle orbiting ambient pollen/dust motes
    this.motes = [];
    for (let i = 0; i < 28; i++) {
      this.motes.push({
        angle: rng() * TAU,
        radius: 1.1 + rng() * 1.3,
        y: -1.35 + rng() * 2.85,
        speed: (0.06 + rng() * 0.10) * (rng() < 0.5 ? 1 : -1),
        bobSpeed: 0.4 + rng() * 0.6,
        phase: rng() * TAU,
        char: rng() < 0.3 ? '+' : rng() < 0.62 ? '·' : '.',
      });
    }
  }

  setPalette(paletteId) {
    this.paletteId = paletteId;
    this.colors = getThemeColors(paletteId);
    if (!this.running) this.render();
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
    if (this.onStateChange) this.onStateChange();
  }

  setColorMode(enabled) {
    this.colorMode = Boolean(enabled);
    if (this.onStateChange) this.onStateChange();
  }

  setSpeed(value) {
    this.speed = clamp(Number(value) || 1.0, 0.1, 3.0);
  }

  toggleBloom() {
    this.bloomTarget = this.bloomTarget > 0.5 ? 0.0 : 1.0;
    if (this.onStateChange) this.onStateChange();
    return this.bloomTarget;
  }

  setBloomTarget(target) {
    this.bloomTarget = clamp(target, 0, 1);
    if (this.onStateChange) this.onStateChange();
  }

  setPointerParallax(nx, ny) {
    this.targetTiltY = clamp(nx, -1, 1) * 0.48;
    this.targetTiltX = clamp(ny, -1, 1) * 0.30;
  }

  clearParallax() {
    this.targetTiltX = 0;
    this.targetTiltY = 0;
  }

  triggerPulse(nx = 0, ny = 0) {
    this.ripples.push({
      age: 0,
      strength: 1.0,
      dirX: clamp(nx, -1, 1),
      dirY: clamp(ny, -1, 1),
    });
    if (this.ripples.length > 5) this.ripples.shift();

    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * TAU + (Math.random() - 0.5) * 0.35;
      const spd = 0.72 + Math.random() * 0.88;
      this.bursts.push({
        x: (Math.random() - 0.5) * 0.24,
        y: 0.62 + Math.random() * 0.20,
        z: 0.12 + (Math.random() - 0.5) * 0.24,
        vx: Math.cos(ang) * spd,
        vy: 0.40 + Math.random() * 0.72,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 1.15 + Math.random() * 0.65,
        char: Math.random() < 0.45 ? '*' : Math.random() < 0.78 ? '+' : '·',
      });
    }
    if (this.bursts.length > 64) this.bursts.splice(0, this.bursts.length - 64);
  }

  resize() {
    const rect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };
    const cssW = Math.max(200, Math.floor(rect.width));
    const cssH = Math.max(200, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.floor(cssW * dpr);
    this.canvas.height = Math.floor(cssH * dpr);

    // Iconic, legible, razor-crisp ASCII grid tuned for rock-solid 60 FPS across desktop & mobile
    const minDim = Math.min(cssW, cssH);
    const targetFont = minDim < 500 ? 9.5 : minDim < 820 ? 12.2 : 14.0;
    const estCellW = targetFont * 0.63;
    const estCellH = targetFont * 1.00;

    this.cols = Math.min(132, Math.max(46, Math.floor(cssW / estCellW)));
    this.rows = Math.min(64, Math.max(42, Math.floor(cssH / estCellH)));
    this.cellW = cssW / this.cols;
    this.cellH = cssH / this.rows;
    this.fontSize = Math.min(this.cellH * 1.04, this.cellW * 1.65);

    const total = this.cols * this.rows;
    if (this.zBuf.length !== total) {
      this.zBuf = new Float32Array(total);
      this.lumBuf = new Float32Array(total);
      this.rBuf = new Uint8Array(total);
      this.gBuf = new Uint8Array(total);
      this.bBuf = new Uint8Array(total);
      this.matBuf = new Uint8Array(total);
      this.charOverride = new Int16Array(total);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.render(); // Render first frame synchronously so initial bud appears immediately
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) * 0.001));
      this.lastFrame = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  update(dt) {
    const sDt = dt * this.speed;
    this.time += sDt;

    // Smooth organic blooming cycle (~3.4s full unfurl, ~2.4s gentle close)
    if (Math.abs(this.bloom - this.bloomTarget) > 0.0005) {
      const rate = this.bloomTarget > this.bloom ? 0.30 : 0.44;
      const step = rate * sDt;
      if (this.bloom < this.bloomTarget) {
        this.bloom = Math.min(this.bloomTarget, this.bloom + step);
      } else {
        this.bloom = Math.max(this.bloomTarget, this.bloom - step);
      }
    }

    if (this.autoRotate) {
      this.rotY += 0.30 * sDt;
    }

    const damp = 1 - Math.exp(-dt * 5.2);
    this.tiltX += (this.targetTiltX - this.tiltX) * damp;
    this.tiltY += (this.targetTiltY - this.tiltY) * damp;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += sDt;
      if (this.ripples[i].age > 2.4) this.ripples.splice(i, 1);
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += sDt;
      b.x += b.vx * sDt;
      b.y += b.vy * sDt;
      b.z += b.vz * sDt;
      b.vx *= Math.exp(-sDt * 1.4);
      b.vz *= Math.exp(-sDt * 1.4);
      b.vy -= 0.42 * sDt;
      if (b.age >= b.life) this.bursts.splice(i, 1);
    }
  }

  _setupTransform() {
    const t = this.time;
    this._swayZ = 0.042 * Math.sin(t * 0.82) + 0.014 * Math.sin(t * 1.67 + 0.7);
    this._swayX = 0.024 * Math.sin(t * 0.58 + 1.2);

    const yaw = this.rotY + this.tiltY;
    // Elevated 3/4 view (~36 deg) showcases the swirled peony spiral core from every rotation angle + curved stem/leaves
    const pitch = 0.62 + this.tiltX;
    this._cy = Math.cos(yaw);
    this._sy = Math.sin(yaw);
    this._cp = Math.cos(pitch);
    this._sp = Math.sin(pitch);

    this._camZ = 6.9;
    const aspect = this.width / this.height;
    // Generous pure-black gallery margins around petals, stem, and floating control bar
    const fitUnit = aspect < 0.78 ? Math.min(this.width * 0.275, this.height * 0.19) : Math.min(this.height * 0.225, this.width * 0.175);
    this._scaleX = fitUnit / this.cellW;
    this._scaleY = fitUnit / this.cellH;
    this._centerX = this.cols * 0.5;
    this._centerY = this.rows * 0.455;
    this._pivotY = -0.14;
    this._modelPivotY = -1.78;
  }

  // Tilt flower head geometry slightly forward toward viewer before global stem sway/rotate
  _tiltHeadPoint(x, y, z) {
    const cy = this._headTiltCos;
    const sy = this._headTiltSin;
    const wy = y * cy - z * sy;
    const wz = y * sy + z * cy;
    return [x, this._headOriginY + wy, wz];
  }

  _applyWind(x, y, z) {
    const h = clamp((y - this._modelPivotY) / 2.6, 0, 1.2);
    const bend = h * h;
    let rippleX = 0;
    let rippleZ = 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      const env = Math.sin(Math.min(1, rp.age / 1.1) * Math.PI) * Math.exp(-rp.age * 1.15);
      rippleX += rp.dirX * 0.14 * env * bend;
      rippleZ += rp.dirY * 0.10 * env * bend;
    }
    return [
      x + Math.sin(this._swayZ) * bend * 2.0 + rippleX,
      y - (1 - Math.cos(this._swayZ)) * bend * 0.5,
      z + Math.sin(this._swayX) * bend * 1.6 + rippleZ,
    ];
  }

  _project(x, y, z) {
    const wy = y - this._pivotY;
    const x1 = x * this._cy + z * this._sy;
    const z1 = -x * this._sy + z * this._cy;
    const y2 = wy * this._cp - z1 * this._sp;
    const z2 = wy * this._sp + z1 * this._cp;
    const depth = this._camZ - z2;
    const inv = 1 / Math.max(0.9, depth);
    return [
      this._centerX + x1 * inv * this._camZ * this._scaleX,
      this._centerY - y2 * inv * this._camZ * this._scaleY,
      z2,
      depth,
    ];
  }

  _rotNormal(nx, ny, nz) {
    const x1 = nx * this._cy + nz * this._sy;
    const z1 = -nx * this._sy + nz * this._cy;
    return [x1, ny * this._cp - z1 * this._sp, ny * this._sp + z1 * this._cp];
  }

  _computeCellShade(nx, ny, nz, depth, s, v, tPetal, mat) {
    let frontFace = 1;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      frontFace = 0;
    }
    const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;

    const kl = this.keyLight;
    const fl = this.fillLight;
    const bl = this.backLight;
    const diffKey = Math.max(0, nx * kl[0] + ny * kl[1] + nz * kl[2]);
    const diffFill = Math.max(0, nx * fl[0] + ny * fl[1] + nz * fl[2]);
    const backGlow = Math.max(0, nx * bl[0] + ny * bl[1] + nz * bl[2]);
    const rim = Math.pow(clamp(1 - nz, 0, 1), 2.0);
    const depthCue = clamp(1.18 - (depth - 5.2) * 0.14, 0.50, 1.08);
    const c = this.colors;

    if (mat === MAT_PETAL || mat === MAT_CORE) {
      // Strong valley-to-rim contrast so EVERY individual petal reads unmistakably in ASCII!
      const baseAO = 0.22 + 0.78 * smoothstep(0.06, 0.72, s);
      const layerAO = 0.56 + 0.44 * smoothstep(0.0, 0.82, tPetal);
      const edgeLip = smoothstep(0.80, 1.0, s);
      const sideEdge = smoothstep(0.68, 1.0, Math.abs(v));
      const bloomAO = lerp(0.76, 1.0, this.bloom);
      const vein = Math.pow(Math.abs(Math.sin(Math.PI * (4.8 * v + 0.35 * Math.sin(2.5 * s) * v))), 8);

      let lum =
        (0.20 + 0.62 * diffKey + 0.24 * diffFill + 0.36 * rim + 0.16 * backGlow) *
        baseAO *
        (0.70 + 0.30 * layerAO) *
        bloomAO *
        depthCue;
      if (frontFace === 0) lum *= 0.84;
      lum += 0.08 * vein * smoothstep(0.15, 0.65, s);
      // Crisp luminous blush highlight along curled upper/side petal contours
      lum += 0.26 * edgeLip * (0.45 + 0.55 * Math.max(diffKey, rim));
      lum += 0.14 * sideEdge * smoothstep(0.25, 0.9, s) * rim;
      lum *= 0.88 + 0.12 * smoothstep(0.0, 0.22, s);
      if (mat === MAT_CORE) lum = lum * 0.98 + 0.20 * smoothstep(0.45, 1.0, s);
      lum = clamp(lum, 0.12, 1.0);

      if (!this.colorMode) {
        const g = Math.round(clamp(lum * 255 * 1.05, 32, 255));
        return [lum, g, g, g];
      }

      // Soft peony gradient: deep crimson/rose core -> lush rose -> blush pink tips
      let rgb = mixRGB(c.coreDeep, c.coreMid, smoothstep(0.0, 0.44, tPetal * 0.55 + s * 0.72));
      rgb = mixRGB(rgb, c.petalMid, smoothstep(0.20, 0.74, s) * (0.42 + 0.58 * tPetal));
      rgb = mixRGB(rgb, c.petalTip, smoothstep(0.54, 1.0, s) * (0.4 + 0.6 * Math.max(diffKey, rim, edgeLip)));
      const warmAmt = (1 - smoothstep(0.0, 0.42, tPetal)) * (0.30 + 0.55 * smoothstep(0.18, 1.0, s));
      rgb = mixRGB(rgb, c.warmCore, warmAmt * (mat === MAT_CORE ? 0.78 : 0.44));
      rgb = mixRGB(rgb, c.rimTint, (rim * 0.34 + edgeLip * 0.32) * smoothstep(0.2, 0.85, s));

      const gain = 0.50 + 0.76 * lum;
      return [
        lum,
        clamp(rgb[0] * gain, 0, 255) | 0,
        clamp(rgb[1] * gain, 0, 255) | 0,
        clamp(rgb[2] * gain, 0, 255) | 0,
      ];
    }

    if (mat === MAT_STEM) {
      let lum = (0.20 + 0.56 * diffKey + 0.22 * diffFill + 0.28 * rim) * depthCue;
      lum = clamp(lum, 0.12, 0.86);
      if (!this.colorMode) {
        const g = Math.round(clamp(lum * 224, 34, 228));
        return [lum, g, g, g];
      }
      const rgb = mixRGB(c.stemDark, c.stemLight, smoothstep(0.12, 0.86, diffKey + 0.55 * rim));
      const gain = 0.60 + 0.62 * lum;
      return [lum, clamp(rgb[0] * gain, 0, 255) | 0, clamp(rgb[1] * gain, 0, 255) | 0, clamp(rgb[2] * gain, 0, 255) | 0];
    }

    // MAT_LEAF / MAT_SEPAL — muted sage green with luminous midrib & crisp edge highlight
    const rib = Math.exp(-Math.pow(v / 0.16, 2));
    const leafEdge = smoothstep(0.75, 1.0, Math.abs(v));
    let lum = (0.14 + 0.54 * diffKey + 0.22 * diffFill + 0.28 * rim + 0.22 * rib + 0.12 * leafEdge) * depthCue;
    lum = clamp(lum, 0.10, 0.88);
    if (!this.colorMode) {
      const g = Math.round(clamp(lum * 226, 30, 232));
      return [lum, g, g, g];
    }
    const rgb = mixRGB(
      c.leafDark,
      c.leafLight,
      smoothstep(0.08, 0.86, 0.30 * s + 0.42 * diffKey + 0.46 * rib + 0.34 * rim),
    );
    const gain = 0.56 + 0.68 * lum;
    return [lum, clamp(rgb[0] * gain, 0, 255) | 0, clamp(rgb[1] * gain, 0, 255) | 0, clamp(rgb[2] * gain, 0, 255) | 0];
  }

  _rasterizeTri(i0, i1, i2, tPetal, mat) {
    const sx = this._tmpSx;
    const sy = this._tmpSy;
    const dp = this._tmpDepth;
    const nx = this._tmpNx;
    const ny = this._tmpNy;
    const nz = this._tmpNz;
    const sArr = this._tmpS;
    const vArr = this._tmpV;

    const x0 = sx[i0], y0 = sy[i0];
    const x1 = sx[i1], y1 = sy[i1];
    const x2 = sx[i2], y2 = sy[i2];

    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 1e-4) return;
    const invDenom = 1 / denom;

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(this.cols - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(this.rows - 1, Math.ceil(Math.max(y0, y1, y2)));
    if (minX > maxX || minY > maxY) return;

    const cols = this.cols;
    const zBuf = this.zBuf;

    for (let py = minY; py <= maxY; py++) {
      const cy = py + 0.5;
      const rowOff = py * cols;
      for (let px = minX; px <= maxX; px++) {
        const cx = px + 0.5;
        const w0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) * invDenom;
        const w1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) * invDenom;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;

        const z = w0 * dp[i0] + w1 * dp[i1] + w2 * dp[i2];
        const idx = rowOff + px;
        if (z >= zBuf[idx]) continue;
        zBuf[idx] = z;

        const inx = w0 * nx[i0] + w1 * nx[i1] + w2 * nx[i2];
        const iny = w0 * ny[i0] + w1 * ny[i1] + w2 * ny[i2];
        const inz = w0 * nz[i0] + w1 * nz[i1] + w2 * nz[i2];
        const is = w0 * sArr[i0] + w1 * sArr[i1] + w2 * sArr[i2];
        const iv = w0 * vArr[i0] + w1 * vArr[i1] + w2 * vArr[i2];

        const [lum, r, g, b] = this._computeCellShade(inx, iny, inz, z, is, iv, tPetal, mat);
        this.lumBuf[idx] = lum;
        this.rBuf[idx] = r;
        this.gBuf[idx] = g;
        this.bBuf[idx] = b;
        this.matBuf[idx] = mat;
        this.charOverride[idx] = -1;
      }
    }
  }

  _drawMesh(rows, cols, tPetal, mat) {
    const vx = this._tmpVx;
    const vy = this._tmpVy;
    const vz = this._tmpVz;
    const nx = this._tmpNx;
    const ny = this._tmpNy;
    const nz = this._tmpNz;

    for (let r = 0; r < rows; r++) {
      const rp = r > 0 ? r - 1 : 0;
      const rn = r < rows - 1 ? r + 1 : rows - 1;
      for (let c = 0; c < cols; c++) {
        const cp = c > 0 ? c - 1 : 0;
        const cn = c < cols - 1 ? c + 1 : cols - 1;
        const i = r * cols + c;
        const iRp = rp * cols + c;
        const iRn = rn * cols + c;
        const iCp = r * cols + cp;
        const iCn = r * cols + cn;

        const dux = vx[iRn] - vx[iRp];
        const duy = vy[iRn] - vy[iRp];
        const duz = vz[iRn] - vz[iRp];
        const dvx = vx[iCn] - vx[iCp];
        const dvy = vy[iCn] - vy[iCp];
        const dvz = vz[iCn] - vz[iCp];

        const nwx = duy * dvz - duz * dvy;
        const nwy = duz * dvx - dux * dvz;
        const nwz = dux * dvy - duy * dvx;
        const [rx, ry, rz] = this._rotNormal(nwx, nwy, nwz);
        nx[i] = rx;
        ny[i] = ry;
        nz[i] = rz;

        const [sx, sy, , depth] = this._project(vx[i], vy[i], vz[i]);
        this._tmpSx[i] = sx;
        this._tmpSy[i] = sy;
        this._tmpDepth[i] = depth;
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      const r0 = r * cols;
      const r1 = (r + 1) * cols;
      for (let c = 0; c < cols - 1; c++) {
        const a = r0 + c;
        const b = r0 + c + 1;
        const d = r1 + c;
        const e = r1 + c + 1;
        this._rasterizeTri(a, b, e, tPetal, mat);
        this._rasterizeTri(a, e, d, tPetal, mat);
      }
    }
  }

  _buildAndDrawPetal(p) {
    const rawLocal = clamp((this.bloom - p.delay) / Math.max(0.08, 1 - p.delay), 0, 1);
    const open = clamp(easeOutBackSoft(rawLocal, 0.05), 0, 1.06);

    const breath = 0.038 * Math.sin(this.time * 1.15 - p.azimuth * 0.6 + p.t * 2.1);

    let rippleOpen = 0;
    let rippleFlutter = 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      const wavePos = rp.age * 1.15;
      const dist = p.t - wavePos;
      const bell = Math.exp(-dist * dist * 16.0) * Math.exp(-rp.age * 0.9);
      rippleOpen += bell * 0.32 * rp.strength;
      rippleFlutter += bell * Math.sin(rp.age * 12.0 + p.azimuth) * 0.09 * rp.strength;
    }

    const baseAngle = lerp(p.closedAngle, p.openAngle, open) + breath * (0.4 + 0.6 * open) + rippleOpen;
    const curl = lerp(p.curlClosed, p.curlOpen, open);
    const cosA = Math.cos(p.azimuth + rippleFlutter);
    const sinA = Math.sin(p.azimuth + rippleFlutter);
    const cosY = Math.cos(p.yawJitter);
    const sinY = Math.sin(p.yawJitter);

    const rows = p.rows;
    const cols = p.cols;
    for (let r = 0; r < rows; r++) {
      const s = r / (rows - 1);
      const sil = Math.sin(Math.PI * Math.pow(s, 0.66));
      const baseTap = 0.22 + 0.78 * smoothstep(0.0, 0.34, s);
      const halfW = p.maxWidth * Math.pow(Math.max(0, sil), 0.72) * baseTap;

      const ang = baseAngle + curl * s * s - 0.14 * Math.sin(s * Math.PI);
      const radial = p.baseR + p.length * s * Math.sin(ang);
      const spineY = p.baseY + p.length * s * Math.cos(ang);
      const sinAng = Math.sin(ang);
      const cosAng = Math.cos(ang);
      const sRuf = s * s * Math.sqrt(s);

      for (let c = 0; c < cols; c++) {
        const v = -1 + (2 * c) / (cols - 1);
        const av = Math.abs(v);
        const notch = 1 - 0.10 * Math.exp(-v * v * 9.0) * s * s * s;
        const localR = radial * notch;
        const localY = spineY * (1 - 0.02 * (1 - notch));

        const ripple =
          Math.sin(p.ruffleFreq * v + p.phase + this.time * 0.6) +
          0.50 * Math.sin(p.ruffleFreq * 2.1 * v + p.phase * 1.6);
        const cupLift =
          p.cup * (1 - v * v) * halfW * 1.12 -
          p.ruffleAmp * ripple * sRuf * (0.3 + 0.7 * av) * (0.45 + 0.55 * open);

        const lx = localR + cupLift * cosAng;
        const ly = localY - cupLift * sinAng;
        const lz = halfW * v;

        const tx = lx * cosY - lz * sinY;
        const tz = lx * sinY + lz * cosY;

        const rx = tx * cosA - tz * sinA;
        const rz = tx * sinA + tz * cosA;

        // Tilt head toward viewer so the swirled crimson-rose-gold core shines unmistakably
        const [hx, hy, hz] = this._tiltHeadPoint(rx, ly, rz);
        const [wx, wy, wz] = this._applyWind(hx, hy, hz);
        const i = r * cols + c;
        this._tmpVx[i] = wx;
        this._tmpVy[i] = wy;
        this._tmpVz[i] = wz;
        this._tmpS[i] = s;
        this._tmpV[i] = v;
      }
    }

    this._drawMesh(rows, cols, p.t, p.isCore ? MAT_CORE : MAT_PETAL);
  }

  _buildAndDrawSepal(sp) {
    const rawLocal = clamp(this.bloom / 0.55, 0, 1);
    const open = easeOutCubic(rawLocal);
    const angle = lerp(sp.closedAngle, sp.openAngle, open) + 0.03 * Math.sin(this.time * 0.9 + sp.phase);
    const cosA = Math.cos(sp.azimuth);
    const sinA = Math.sin(sp.azimuth);
    const rows = 4;
    const cols = 3;

    for (let r = 0; r < rows; r++) {
      const s = r / (rows - 1);
      const halfW = sp.maxWidth * Math.sin(Math.PI * Math.pow(s, 0.58)) * (1 - 0.18 * s);
      const ang = angle + 0.24 * s * s;
      const rad = 0.20 + sp.length * s * Math.sin(ang);
      const ly = -0.05 + sp.length * s * Math.cos(ang);
      for (let c = 0; c < cols; c++) {
        const v = -1 + (2 * c) / (cols - 1);
        const lx = rad;
        const lz = halfW * v;
        const rx = lx * cosA - lz * sinA;
        const rz = lx * sinA + lz * cosA;
        const [hx, hy, hz] = this._tiltHeadPoint(rx, ly - 0.04 * (1 - v * v), rz);
        const [wx, wy, wz] = this._applyWind(hx, hy, hz);
        const i = r * cols + c;
        this._tmpVx[i] = wx;
        this._tmpVy[i] = wy;
        this._tmpVz[i] = wz;
        this._tmpS[i] = s;
        this._tmpV[i] = v;
      }
    }
    this._drawMesh(rows, cols, 0.8, MAT_SEPAL);
  }

  _buildAndDrawStem() {
    const [p0, p1, p2, p3] = this.stemCurve;
    const rings = 12;
    const segs = 6;
    const verts = [];
    for (let r = 0; r < rings; r++) {
      const s = r / (rings - 1);
      const pt = cubicBezier(p0, p1, p2, p3, s);
      const ptNext = cubicBezier(p0, p1, p2, p3, Math.min(1, s + 0.02));
      const [tx, ty, tz] = norm3(ptNext[0] - pt[0], ptNext[1] - pt[1], ptNext[2] - pt[2]);
      const up = Math.abs(tz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const ux = ty * up[2] - tz * up[1];
      const uy = tz * up[0] - tx * up[2];
      const uz = tx * up[1] - ty * up[0];
      const [bx, by, bz] = norm3(ux, uy, uz);
      const cx = ty * bz - tz * by;
      const cy = tz * bx - tx * bz;
      const cz = tx * by - ty * bx;
      const rad = lerp(0.068, 0.092, s * s);
      const ring = [];
      for (let c = 0; c < segs; c++) {
        const a = (c / segs) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        ring.push(
          this._applyWind(
            pt[0] + rad * (ca * bx + sa * cx),
            pt[1] + rad * (ca * by + sa * cy),
            pt[2] + rad * (ca * bz + sa * cz),
          ),
        );
      }
      verts.push(ring);
    }

    for (let r = 0; r < rings - 1; r++) {
      const s0 = r / (rings - 1);
      const s1 = (r + 1) / (rings - 1);
      const ptC = cubicBezier(p0, p1, p2, p3, s0);
      const ptCn = cubicBezier(p0, p1, p2, p3, s1);
      const cw0 = this._applyWind(ptC[0], ptC[1], ptC[2]);
      const cw1 = this._applyWind(ptCn[0], ptCn[1], ptCn[2]);
      for (let c = 0; c < segs; c++) {
        const cn = (c + 1) % segs;
        const pts = [verts[r][c], verts[r][cn], verts[r + 1][c], verts[r + 1][cn]];
        const ctrs = [cw0, cw0, cw1, cw1];
        const sVals = [s0, s0, s1, s1];
        const vVals = [c / segs, (c + 1) / segs, c / segs, (c + 1) / segs];
        for (let k = 0; k < 4; k++) {
          const pw = pts[k];
          const cw = ctrs[k];
          const [rnX, rnY, rnZ] = this._rotNormal(pw[0] - cw[0], pw[1] - cw[1], pw[2] - cw[2]);
          const [sx, sy, , depth] = this._project(pw[0], pw[1], pw[2]);
          this._tmpSx[k] = sx;
          this._tmpSy[k] = sy;
          this._tmpDepth[k] = depth;
          this._tmpNx[k] = rnX;
          this._tmpNy[k] = rnY;
          this._tmpNz[k] = rnZ;
          this._tmpS[k] = sVals[k];
          this._tmpV[k] = vVals[k];
        }
        this._rasterizeTri(0, 1, 3, 0.5, MAT_STEM);
        this._rasterizeTri(0, 3, 2, 0.5, MAT_STEM);
      }
    }
  }

  _buildAndDrawLeaf(lf) {
    const [p0, p1, p2, p3] = this.stemCurve;
    const anchor = cubicBezier(p0, p1, p2, p3, lf.s);
    const swayLeaf = 0.055 * Math.sin(this.time * 1.1 + lf.phase);
    const cosA = Math.cos(lf.azimuth + swayLeaf * 0.6);
    const sinA = Math.sin(lf.azimuth + swayLeaf * 0.6);

    const rows = 5;
    const cols = 5;
    for (let r = 0; r < rows; r++) {
      const s = r / (rows - 1);
      // Slender pointed peony leaf silhouette
      const sil = Math.sin(Math.PI * Math.pow(s, 0.65));
      const halfW = lf.width * Math.pow(Math.max(0, sil), 0.85) * (1 - 0.14 * s);
      const pitch = lf.pitch + lf.droop * s * s + swayLeaf;
      const dist = lf.length * s;
      const rad = dist * Math.sin(pitch);
      const ly = anchor[1] + dist * Math.cos(pitch);

      for (let c = 0; c < cols; c++) {
        const v = -1 + (2 * c) / (cols - 1);
        const keel = 0.065 * Math.abs(v) * halfW * 3.0;
        const lx = rad;
        const lz = halfW * v;
        const rx = anchor[0] + lx * cosA - lz * sinA;
        const rz = anchor[2] + lx * sinA + lz * cosA;
        const [wx, wy, wz] = this._applyWind(rx, ly + keel, rz);
        const i = r * cols + c;
        this._tmpVx[i] = wx;
        this._tmpVy[i] = wy;
        this._tmpVz[i] = wz;
        this._tmpS[i] = s;
        this._tmpV[i] = v;
      }
    }
    this._drawMesh(rows, cols, 0.6, MAT_LEAF);
  }

  _stampPoint(x, y, z, charCode, lum, rgb) {
    const [wx, wy, wz] = this._applyWind(x, y, z);
    const [sx, sy, , depth] = this._project(wx, wy, wz);
    const px = Math.floor(sx);
    const py = Math.floor(sy);
    if (px < 0 || px >= this.cols || py < 0 || py >= this.rows) return;
    const idx = py * this.cols + px;
    if (depth >= this.zBuf[idx]) return;
    this.zBuf[idx] = depth;
    this.lumBuf[idx] = lum;
    this.rBuf[idx] = rgb[0];
    this.gBuf[idx] = rgb[1];
    this.bBuf[idx] = rgb[2];
    this.matBuf[idx] = MAT_SPARK;
    this.charOverride[idx] = charCode;
  }

  _drawStamens() {
    const open = easeOutCubic(clamp((this.bloom - 0.30) / 0.70, 0, 1));
    if (open < 0.05) return;
    const c = this.colors;
    const tipCol = this.colorMode ? c.warmCore : [245, 240, 232];
    const codeStar = '*'.charCodeAt(0);
    const codePlus = '+'.charCodeAt(0);
    for (let i = 0; i < this.stamens.length; i++) {
      const st = this.stamens[i];
      const ang = st.ang;
      const lean = st.lean * (0.35 + 0.65 * open);
      const wiggle = 0.035 * Math.sin(this.time * 1.9 + st.phase);
      const lx = (st.r + st.h * Math.sin(lean) + wiggle) * Math.cos(ang);
      const ly = 0.14 + st.h * Math.cos(lean) * (0.55 + 0.45 * open);
      const lz = (st.r + st.h * Math.sin(lean) + wiggle) * Math.sin(ang);
      const [hx, hy, hz] = this._tiltHeadPoint(lx, ly, lz);
      const shimmer = 0.76 + 0.24 * Math.sin(this.time * 2.6 + st.phase);
      this._stampPoint(hx, hy, hz, shimmer > 0.86 ? codeStar : codePlus, 0.94 * shimmer, tipCol);
    }
  }

  _drawParticles() {
    const c = this.colors;
    const moteCol = this.colorMode ? c.rimTint : [215, 215, 220];
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const ang = m.angle + this.time * m.speed;
      const mx = Math.cos(ang) * m.radius;
      const mz = Math.sin(ang) * m.radius;
      const my = m.y + 0.16 * Math.sin(this.time * m.bobSpeed + m.phase);
      const alpha = 0.30 + 0.22 * Math.sin(this.time * 1.4 + m.phase);
      const [sx, sy, , depth] = this._project(mx, my, mz);
      const px = Math.floor(sx);
      const py = Math.floor(sy);
      if (px < 0 || px >= this.cols || py < 0 || py >= this.rows) continue;
      const idx = py * this.cols + px;
      if (depth >= this.zBuf[idx]) continue;
      this.zBuf[idx] = depth;
      this.lumBuf[idx] = alpha;
      this.rBuf[idx] = (moteCol[0] * (0.48 + 0.52 * alpha)) | 0;
      this.gBuf[idx] = (moteCol[1] * (0.48 + 0.52 * alpha)) | 0;
      this.bBuf[idx] = (moteCol[2] * (0.48 + 0.52 * alpha)) | 0;
      this.matBuf[idx] = MAT_SPARK;
      this.charOverride[idx] = m.char.charCodeAt(0);
    }

    const burstCol = this.colorMode ? c.sparkRGB : [255, 255, 255];
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      const fade = 1 - b.age / b.life;
      const lum = clamp(fade * 1.1, 0, 1);
      const [sx, sy, , depth] = this._project(b.x, b.y, b.z);
      const px = Math.floor(sx);
      const py = Math.floor(sy);
      if (px < 0 || px >= this.cols || py < 0 || py >= this.rows) continue;
      const idx = py * this.cols + px;
      if (depth >= this.zBuf[idx]) continue;
      this.zBuf[idx] = depth;
      this.lumBuf[idx] = lum;
      this.rBuf[idx] = (burstCol[0] * (0.48 + 0.52 * lum)) | 0;
      this.gBuf[idx] = (burstCol[1] * (0.48 + 0.52 * lum)) | 0;
      this.bBuf[idx] = (burstCol[2] * (0.48 + 0.52 * lum)) | 0;
      this.matBuf[idx] = MAT_SPARK;
      this.charOverride[idx] = b.char.charCodeAt(0);
    }
  }

  _quantizedFill(r, g, b) {
    // Quantize to 8-step RGB (~32 shades per channel) so fillStyle strings are cached & reused
    const qr = r & 0xf8;
    const qg = g & 0xf8;
    const qb = b & 0xf8;
    const key = (qr << 16) | (qg << 8) | qb;
    let css = this._colorCache.get(key);
    if (!css) {
      css = `rgb(${qr},${qg},${qb})`;
      this._colorCache.set(key, css);
    }
    return css;
  }

  render() {
    const { ctx, cols, rows, cellW, cellH, dpr } = this;
    const total = cols * rows;
    if (total === 0) return;

    this.zBuf.fill(Infinity);
    this.lumBuf.fill(0);
    this._setupTransform();

    this._buildAndDrawStem();
    for (let i = 0; i < this.leaves.length; i++) this._buildAndDrawLeaf(this.leaves[i]);
    for (let i = 0; i < this.sepals.length; i++) this._buildAndDrawSepal(this.sepals[i]);
    for (let i = 0; i < this.petals.length; i++) this._buildAndDrawPetal(this.petals[i]);
    this._drawStamens();
    this._drawParticles();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle soft atmospheric bloom halo centered behind the tilted peony bloom
    const [hx, hy] = this._project(0, this._headOriginY + 0.14, 0.18);
    const haloX = hx * cellW;
    const haloY = hy * cellH;
    const haloR = Math.min(this.width, this.height) * (0.30 + 0.08 * this.bloom);
    const [br, bg, bb] = this.colorMode ? this.colors.bloomRGB : [215, 215, 225];
    const pulse = 1 + 0.08 * Math.sin(this.time * 1.1);
    const halo = ctx.createRadialGradient(haloX, haloY, 0, haloX, haloY, haloR * pulse);
    halo.addColorStop(0, `rgba(${br}, ${bg}, ${bb}, ${(0.16 + 0.09 * this.bloom).toFixed(3)})`);
    halo.addColorStop(0.5, `rgba(${br}, ${bg}, ${bb}, ${(0.05 + 0.03 * this.bloom).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.font = `700 ${this.fontSize.toFixed(1)}px ${this.fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Bucket glyphs by quantized color string to minimize Canvas fillStyle state flushes (huge 60 FPS boost!)
    const rampMax = RAMP.length - 1;
    const zBuf = this.zBuf;
    const lumBuf = this.lumBuf;
    const rBuf = this.rBuf;
    const gBuf = this.gBuf;
    const bBuf = this.bBuf;
    const ov = this.charOverride;

    let lastStyle = '';
    for (let py = 0; py < rows; py++) {
      const y = (py + 0.5) * cellH;
      const rowOff = py * cols;
      for (let px = 0; px < cols; px++) {
        const idx = rowOff + px;
        if (!Number.isFinite(zBuf[idx])) continue;
        const ovCode = ov[idx];
        let ch;
        if (ovCode >= 0) {
          ch = String.fromCharCode(ovCode);
        } else {
          const ri = Math.min(rampMax, Math.max(0, Math.round(lumBuf[idx] * rampMax)));
          if (ri === 0) continue;
          ch = RAMP[ri];
        }
        const style = this._quantizedFill(rBuf[idx], gBuf[idx], bBuf[idx]);
        if (style !== lastStyle) {
          ctx.fillStyle = style;
          lastStyle = style;
        }
        ctx.fillText(ch, (px + 0.5) * cellW, y);
      }
    }
  }
}
