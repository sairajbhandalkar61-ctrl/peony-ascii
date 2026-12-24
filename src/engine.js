import {
  FLOWERS,
  FRAME_WIDTH,
  CAMERA_CENTER,
  VIEW_WIDTH,
  PETAL_LAYERS,
  PETAL_WIDTH,
  PETAL_RUFFLE,
  PETAL_CUP,
  PETAL_STRAY,
  PETAL_YAW,
  PETAL_NOTCH,
  FOLD_SHADOW,
  SUPERSAMPLE,
  PETAL_LIGHT,
  CORE_LIGHT,
  RIM_WIDTH,
  RIM_LIGHT,
  RIM_FLOW,
  RIM_ANGLE,
  VEIL_LINES,
  THREADS,
  CURLS,
  CURL_STRANDS,
  CURL_SPREAD,
  CURL_LIGHT,
  THREAD_LIGHT,
  THREAD_FLOW,
  THREAD_WAVES,
  THREAD_SWING,
  THREAD_SHIFT,
  THREAD_FAN,
  STEMS,
  STEM_WIDTH,
  STEM_LIGHT,
  LEAVES,
  LEAF_LIGHT,
  RISERS,
  RISER_WIDTH,
  RISER_LIGHT,
  SPARKLES,
  SPARKLE_LIGHT,
  SPARKLE_SIZE,
  SPARKLE_WIDTH,
  SMOKE_LIGHT,
  SMOKE_REACH,
  SMOKE_LINES,
  SMOKE_ANGLE,
  HALO_LIGHT,
  LIGHT_STEPS,
  PALETTES,
  CELL_SAMPLES,
  BLOOM_SCALE,
  BLOOM_RADII,
  BLOOM_GAINS,
  BLOOM_THRESHOLD,
  BLOOM_CEILING,
  EDGE_CONTRAST,
  EDGE_SHARE,
  EDGE_FILL,
  EDGE_LIGHT,
  DARKEST_LETTER,
  SMOKE_M,
  STEM_M,
  PETAL_M,
  THREAD_M,
  SPARK_M,
  LUMA,
  TAU,
} from './config.js';

// Fast deterministic PRNG (sfc32) seeded by tuple integers.
class RNG {
  constructor(...seeds) {
    let h1 = 0x9e3779b9 | 0;
    let h2 = 0x85ebca6b | 0;
    let h3 = 0xc2b2ae35 | 0;
    let h4 = 0x27d4eb2f | 0;
    for (let i = 0; i < seeds.length; i++) {
      const k = (seeds[i] | 0) + i * 0x9e3779b1;
      h1 = Math.imul(h1 ^ k, 0x85ebca6b);
      h2 = Math.imul(h2 ^ (k + 0x165667b1), 0xc2b2ae35);
      h3 = Math.imul(h3 ^ (k + 0x27d4eb2f), 0x27d4eb2f);
      h4 = Math.imul(h4 ^ (h1 + h2 + h3), 0x165667b1);
    }
    this.a = h1 >>> 0;
    this.b = h2 >>> 0;
    this.c = h3 >>> 0;
    this.d = h4 >>> 0;
    this._spare = null;
    for (let i = 0; i < 12; i++) this.random();
  }

  random() {
    this.a >>>= 0;
    this.b >>>= 0;
    this.c >>>= 0;
    this.d >>>= 0;
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }

  uniform(low, high) {
    return low + (high - low) * this.random();
  }

  normal() {
    if (this._spare !== null) {
      const v = this._spare;
      this._spare = null;
      return v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = this.random();
    while (v === 0) v = this.random();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    this._spare = mag * Math.sin(TAU * v);
    return mag * Math.cos(TAU * v);
  }

  integers(low, high) {
    return low + Math.floor(this.random() * (high - low));
  }

  choice(arr) {
    return arr[Math.floor(this.random() * arr.length)];
  }
}

function tone(c) {
  return [c[0] / 255, c[1] / 255, c[2] / 255];
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

function unit(v) {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function facing(tilt, spin) {
  const normal = unit([tilt[0], tilt[1], 1.0]);
  const side = unit(cross3([0, 1, 0], normal));
  const up = cross3(normal, side);
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  return [
    [c * side[0] + s * up[0], c * side[1] + s * up[1], c * side[2] + s * up[2]],
    [-s * side[0] + c * up[0], -s * side[1] + c * up[1], -s * side[2] + c * up[2]],
    normal,
  ];
}

function splineSample(points, t) {
  const n = points.length;
  const p = (idx) => {
    if (idx < 0) return [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]];
    if (idx >= n) return [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]];
    return points[idx];
  };
  const place = clamp(t, 0, 1) * (n - 1);
  const idx = Math.min(Math.floor(place), n - 2);
  const f = place - idx;
  const f2 = f * f;
  const f3 = f2 * f;
  const a = p(idx - 1);
  const b = p(idx);
  const c = p(idx + 1);
  const d = p(idx + 2);
  const x = 0.5 * (2 * b[0] + (c[0] - a[0]) * f + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * f2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * f3);
  const y = 0.5 * (2 * b[1] + (c[1] - a[1]) * f + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * f2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * f3);
  return [x, y];
}

function evenPath(points, step) {
  const fineCount = 600;
  const fx = new Float32Array(fineCount);
  const fy = new Float32Array(fineCount);
  const nx = new Float32Array(fineCount);
  const ny = new Float32Array(fineCount);
  for (let i = 0; i < fineCount; i++) {
    const pt = splineSample(points, i / (fineCount - 1));
    fx[i] = pt[0];
    fy[i] = pt[1];
  }
  for (let iter = 0; iter < 12; iter++) {
    nx[0] = fx[0];
    ny[0] = fy[0];
    nx[fineCount - 1] = fx[fineCount - 1];
    ny[fineCount - 1] = fy[fineCount - 1];
    for (let i = 1; i < fineCount - 1; i++) {
      nx[i] = 0.25 * fx[i - 1] + 0.5 * fx[i] + 0.25 * fx[i + 1];
      ny[i] = 0.25 * fy[i - 1] + 0.5 * fy[i] + 0.25 * fy[i + 1];
    }
    fx.set(nx);
    fy.set(ny);
  }
  const cumLen = new Float32Array(fineCount);
  for (let i = 1; i < fineCount; i++) {
    const dx = fx[i] - fx[i - 1];
    const dy = fy[i] - fy[i - 1];
    cumLen[i] = cumLen[i - 1] + Math.sqrt(dx * dx + dy * dy);
  }
  const totalLen = cumLen[fineCount - 1];
  const outCount = Math.max(8, Math.ceil(totalLen / step));
  const out = new Float32Array(outCount * 2);
  let j = 0;
  for (let i = 0; i < outCount; i++) {
    const target = (totalLen * i) / (outCount - 1);
    while (j < fineCount - 2 && cumLen[j + 1] < target) j++;
    const seg = cumLen[j + 1] - cumLen[j] || 1;
    const t = (target - cumLen[j]) / seg;
    out[i * 2] = fx[j] + (fx[j + 1] - fx[j]) * t;
    out[i * 2 + 1] = fy[j] + (fy[j + 1] - fy[j]) * t;
  }
  return out;
}

function pathNormals(path) {
  const n = path.length / 2;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let dx;
    let dy;
    if (i === 0) {
      dx = path[2] - path[0];
      dy = path[3] - path[1];
    } else if (i === n - 1) {
      dx = path[(n - 1) * 2] - path[(n - 2) * 2];
      dy = path[(n - 1) * 2 + 1] - path[(n - 2) * 2 + 1];
    } else {
      dx = 0.5 * (path[(i + 1) * 2] - path[(i - 1) * 2]);
      dy = 0.5 * (path[(i + 1) * 2 + 1] - path[(i - 1) * 2 + 1]);
    }
    const len = Math.max(Math.sqrt(dx * dx + dy * dy), 1e-6);
    out[i * 2] = -dy / len;
    out[i * 2 + 1] = dx / len;
  }
  return out;
}

// Separable box blur matching numpy zero-padded cumulative sum semantics.
// Operates on interleaved (h * w * channels) Float32Array in place via tmp buffer.
function boxBlurRows(src, dst, h, w, ch, radius) {
  const inv = 1 / (2 * radius + 1);
  const rowLen = w * ch;
  for (let r = 0; r < h; r++) {
    const base = r * rowLen;
    for (let c = 0; c < ch; c++) {
      let sum = 0;
      const maxInit = Math.min(w - 1, radius);
      for (let x = 0; x <= maxInit; x++) sum += src[base + x * ch + c];
      for (let x = 0; x < w; x++) {
        dst[base + x * ch + c] = sum * inv;
        const removeIdx = x - radius;
        const addIdx = x + radius + 1;
        if (removeIdx >= 0) sum -= src[base + removeIdx * ch + c];
        if (addIdx < w) sum += src[base + addIdx * ch + c];
      }
    }
  }
}

function boxBlurCols(src, dst, h, w, ch, radius) {
  const inv = 1 / (2 * radius + 1);
  const stride = w * ch;
  // Accumulate per row strip for cache locality
  const sum = new Float64Array(stride);
  for (let y = 0; y < h; y++) {
    if (y === 0) {
      sum.fill(0);
      const maxInit = Math.min(h - 1, radius);
      for (let k = 0; k <= maxInit; k++) {
        const kBase = k * stride;
        for (let i = 0; i < stride; i++) sum[i] += src[kBase + i];
      }
    } else {
      const remY = y - radius - 1;
      const addY = y + radius;
      if (remY >= 0) {
        const rBase = remY * stride;
        for (let i = 0; i < stride; i++) sum[i] -= src[rBase + i];
      }
      if (addY < h) {
        const aBase = addY * stride;
        for (let i = 0; i < stride; i++) sum[i] += src[aBase + i];
      }
    }
    const dBase = y * stride;
    for (let i = 0; i < stride; i++) dst[dBase + i] = sum[i] * inv;
  }
}

function softBlur(data, h, w, ch, radius, tmp) {
  const buf = tmp || new Float32Array(data.length);
  for (let pass = 0; pass < 3; pass++) {
    boxBlurCols(data, buf, h, w, ch, radius);
    boxBlurRows(buf, data, h, w, ch, radius);
  }
  return data;
}

function gatherBilinear(x, y, weight, width, height, out) {
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const px = x[i] - 0.5;
    const py = y[i] - 0.5;
    const col = Math.floor(px);
    const row = Math.floor(py);
    const fx = px - col;
    const fy = py - row;
    const w0 = weight[i];
    if (w0 === 0) continue;
    if (row >= 0 && row < height) {
      const rBase = row * width;
      if (col >= 0 && col < width) out[rBase + col] += w0 * (1 - fx) * (1 - fy);
      if (col + 1 >= 0 && col + 1 < width) out[rBase + col + 1] += w0 * fx * (1 - fy);
    }
    if (row + 1 >= 0 && row + 1 < height) {
      const rBase = (row + 1) * width;
      if (col >= 0 && col < width) out[rBase + col] += w0 * (1 - fx) * fy;
      if (col + 1 >= 0 && col + 1 < width) out[rBase + col + 1] += w0 * fx * fy;
    }
  }
}

function gatherRGB(x, y, colorRGB, width, height, outRGB) {
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const px = x[i] - 0.5;
    const py = y[i] - 0.5;
    const col = Math.floor(px);
    const row = Math.floor(py);
    const fx = px - col;
    const fy = py - row;
    const cr = colorRGB[i * 3];
    const cg = colorRGB[i * 3 + 1];
    const cb = colorRGB[i * 3 + 2];
    if (row >= 0 && row < height) {
      const rBase = row * width;
      if (col >= 0 && col < width) {
        const w = (1 - fx) * (1 - fy);
        const idx = (rBase + col) * 3;
        outRGB[idx] += cr * w;
        outRGB[idx + 1] += cg * w;
        outRGB[idx + 2] += cb * w;
      }
      if (col + 1 >= 0 && col + 1 < width) {
        const w = fx * (1 - fy);
        const idx = (rBase + col + 1) * 3;
        outRGB[idx] += cr * w;
        outRGB[idx + 1] += cg * w;
        outRGB[idx + 2] += cb * w;
      }
    }
    if (row + 1 >= 0 && row + 1 < height) {
      const rBase = (row + 1) * width;
      if (col >= 0 && col < width) {
        const w = (1 - fx) * fy;
        const idx = (rBase + col) * 3;
        outRGB[idx] += cr * w;
        outRGB[idx + 1] += cg * w;
        outRGB[idx + 2] += cb * w;
      }
      if (col + 1 >= 0 && col + 1 < width) {
        const w = fx * fy;
        const idx = (rBase + col + 1) * 3;
        outRGB[idx] += cr * w;
        outRGB[idx + 1] += cg * w;
        outRGB[idx + 2] += cb * w;
      }
    }
  }
}

function rampInterp(light, stops) {
  if (light <= LIGHT_STEPS[0]) return stops[0];
  const last = LIGHT_STEPS.length - 1;
  if (light >= LIGHT_STEPS[last]) return stops[last];
  for (let i = 0; i < last; i++) {
    if (light <= LIGHT_STEPS[i + 1]) {
      const t = (light - LIGHT_STEPS[i]) / (LIGHT_STEPS[i + 1] - LIGHT_STEPS[i]);
      return [
        stops[i][0] + (stops[i + 1][0] - stops[i][0]) * t,
        stops[i][1] + (stops[i + 1][1] - stops[i][1]) * t,
        stops[i][2] + (stops[i + 1][2] - stops[i][2]) * t,
      ];
    }
  }
  return stops[last];
}

function buildNoiseTable(seed) {
  const rng = new RNG(seed);
  const t = new Float32Array(64 * 64);
  for (let i = 0; i < t.length; i++) t[i] = rng.random();
  return t;
}

function valueNoiseScalar(x, y, table) {
  const col = Math.floor(x);
  const row = Math.floor(y);
  let fx = x - col;
  let fy = y - row;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const c0 = ((col % 64) + 64) % 64;
  const c1 = (c0 + 1) & 63;
  const r0 = (((row % 64) + 64) % 64) * 64;
  const r1 = ((row + 1) & 63) * 64;
  const a = table[r0 + c0] * (1 - fx) + table[r0 + c1] * fx;
  const b = table[r1 + c0] * (1 - fx) + table[r1 + c1] * fx;
  return a * (1 - fy) + b * fy;
}

function fbmScalar(x, y, octaves, tables) {
  let total = 0;
  let amp = 1;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    total += valueNoiseScalar(x * freq, y * freq, tables[i]) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return total / norm;
}

// Compute 3D peony flower sprite with exact layered petal geometry, lighting, rim lines & fold AO.
function buildFlower(number, k, seed, pal) {
  const [center, size, tilt, spin, shift, lean, swirl, glow] = FLOWERS[number];
  const detail = k;
  const reach = 1.42 * size;
  const side = Math.ceil(2 * reach * detail);
  const fine = side * SUPERSAMPLE;
  const scale = detail * SUPERSAMPLE;
  const fineCount = fine * fine;

  const image = new Float32Array(fineCount * 7);
  const height = new Float32Array(fineCount);
  height.fill(-Infinity);
  const lines = new Float32Array(side * side);

  const rng = new RNG(seed, 10, number);
  const matrix = facing(tilt, spin);
  const lightDir = unit([-0.45, -0.70, 0.42]);

  const pShade = tone(pal.petalShade);
  const pDeep = tone(pal.petalDeep);
  const pPink = tone(pal.petalPink);
  const pPale = tone(pal.petalPale);
  const pPeach = tone(pal.petalPeach);
  const pCream = tone(pal.petalCream);
  const cCore = tone(pal.coreColor);

  const m00 = matrix[0][0], m01 = matrix[0][1], m02 = matrix[0][2];
  const m10 = matrix[1][0], m11 = matrix[1][1], m12 = matrix[1][2];
  const m20 = matrix[2][0], m21 = matrix[2][1], m22 = matrix[2][2];

  const coreDenom = (0.34 * size) * (0.34 * size);
  const detailSq = detail * detail;
  const invRimW2 = 1 / (RIM_WIDTH * RIM_WIDTH);

  for (let level = 0; level < PETAL_LAYERS.length; level++) {
    const [layer, count, low, high] = PETAL_LAYERS[level];
    const warmBase = 1.15 - 1.5 * layer;
    const petalLenBase = 0.46 + 0.54 * layer;
    const yawFactor = PETAL_YAW * (1 - 0.6 * layer);
    const strayAngleScale = PETAL_STRAY[0] * (1.3 - 0.8 * layer);
    const halfWidthScale = PETAL_WIDTH * (1.15 - 0.15 * layer);
    const ruffleScale = PETAL_RUFFLE * (0.7 + 0.5 * layer);
    const cupScale = PETAL_CUP * (1.6 - layer);

    for (let petal = 0; petal < count; petal++) {
      const wave = [
        rng.uniform(0, TAU),
        rng.uniform(0, TAU),
        rng.uniform(0, TAU),
        rng.uniform(0, TAU),
        rng.uniform(0, TAU),
        rng.uniform(0, TAU),
      ];
      const chance = [rng.normal(), rng.normal(), rng.normal(), rng.normal()];

      const around = (TAU * (petal + 0.5 * (level % 2))) / count + 0.5 * level;
      const pSize = size * (1 + PETAL_STRAY[1] * clamp(chance[1], -1.4, 1.0));
      const a0 = low + PETAL_STRAY[2] * chance[2];
      const a1 = high + PETAL_STRAY[2] * chance[2];
      const length = pSize * petalLenBase;

      const rows = Math.max(24, Math.round(1.15 * length * scale));
      const cols = Math.max(24, Math.round(2.6 * PETAL_WIDTH * length * scale));
      const rc = rows * cols;

      const sArr = new Float32Array(rows);
      for (let r = 0; r < rows; r++) sArr[r] = r / (rows - 1);
      const vArr = new Float32Array(cols);
      const rippleArr = new Float32Array(cols);
      const absVArr = new Float32Array(cols);
      const edgeVArr = new Float32Array(cols);
      const gleamArr = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        const v = -1 + (2 * c) / (cols - 1);
        vArr[c] = v;
        absVArr[c] = Math.abs(v);
        edgeVArr[c] = Math.pow(absVArr[c], 2.4);
        rippleArr[c] =
          Math.sin(4.6 * v + wave[0]) +
          0.6 * Math.sin(10.5 * v + wave[1]) +
          0.35 * Math.sin(19 * v + wave[2]);
        const g1 = 0.5 + 0.5 * Math.sin(2.3 * v + wave[4]);
        const g2 = 0.55 + 0.45 * Math.sin(5.1 * v + wave[5]);
        gleamArr[c] = clamp(g1 * g1 * g2, 0, 1);
      }

      const px = new Float32Array(rc);
      const py = new Float32Array(rc);
      const pz = new Float32Array(rc);
      const borderArr = new Float32Array(rc);
      const halfArr = new Float32Array(rows);
      const coreArr = new Float32Array(rc);

      const stepBase = length / (rows - 1);
      const yawAngle = yawFactor * Math.sin(wave[5]);
      const cy = Math.cos(yawAngle);
      const sy = Math.sin(yawAngle);
      const turned = around + strayAngleScale * chance[0];
      const ct = Math.cos(turned);
      const st = Math.sin(turned);

      // Integrate petal spine per column
      const outAcc = new Float32Array(cols);
      const riseAcc = new Float32Array(cols);
      outAcc.fill(0.05 * pSize);

      for (let r = 0; r < rows; r++) {
        const s = sArr[r];
        const s3 = s * s * s;
        const s5 = s3 * s * s;
        const bend = ((a0 + (a1 - a0) * Math.pow(s, 1.3)) * Math.PI) / 180 + 0.10 * Math.sin(5 * s + wave[3]) * s;
        const sinB = Math.sin(bend);
        const cosB = Math.cos(bend);
        const tip = Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.60) / 0.40, 2)));
        const base = 0.22 + 0.78 * Math.pow(Math.sin((Math.PI / 2) * clamp(s / 0.60, 0, 1)), 1.1);
        const half = halfWidthScale * length * (s > 0.60 ? tip : base);
        halfArr[r] = half;
        const rBase = r * cols;
        const edgeS = 0.8 * s5;
        const lenRemain = (1 - s) * length;

        for (let c = 0; c < cols; c++) {
          const v = vArr[c];
          const rip = rippleArr[c];
          const step = stepBase * (1 + PETAL_NOTCH * rip * s3);
          const ox = outAcc[c] + sinB * step;
          const rz = riseAcc[c] + cosB * step;
          outAcc[c] = ox;
          riseAcc[c] = rz;

          const edge = Math.max(edgeVArr[c], edgeS);
          const lift =
            half * cupScale * v * v +
            pSize * ruffleScale * rip * edge * s +
            0.012 * pSize * Math.sin(7 * v + 3 * s + wave[4]) * s;

          const idx = rBase + c;
          px[idx] = ox - lift * cosB;
          py[idx] = half * v;
          pz[idx] = rz + lift * sinB;
          const bDist = (1 - absVArr[c]) * half;
          borderArr[idx] = bDist < lenRemain ? bDist : lenRemain;
        }
      }

      // Yaw about petal midpoint + rotate around flower center + record core falloff + project by facing matrix
      const middle = px[(rows >> 1) * cols + (cols >> 1)];
      for (let i = 0; i < rc; i++) {
        const dx = px[i] - middle;
        const dy = py[i];
        const yx = middle + cy * dx - sy * dy;
        const yy = sy * dx + cy * dy;
        const rx = ct * yx - st * yy;
        const ry = st * yx + ct * yy;
        const rz = pz[i];
        coreArr[i] = Math.exp(-(rx * rx + ry * ry) / coreDenom);
        px[i] = rx * m00 + ry * m10 + rz * m20;
        py[i] = rx * m01 + ry * m11 + rz * m21;
        pz[i] = rx * m02 + ry * m12 + rz * m22;
      }

      // Petal color constants
      const warm = clamp(warmBase + 0.25 * Math.sin(wave[1]), 0, 1);
      const bodyR = pPink[0] + (pPeach[0] - pPink[0]) * (0.75 * warm);
      const bodyG = pPink[1] + (pPeach[1] - pPink[1]) * (0.75 * warm);
      const bodyB = pPink[2] + (pPeach[2] - pPink[2]) * (0.75 * warm);
      const paleR = pPale[0] + (pCream[0] - pPale[0]) * warm;
      const paleG = pPale[1] + (pCream[1] - pPale[1]) * warm;
      const paleB = pPale[2] + (pCream[2] - pPale[2]) * warm;
      const mixDeepT = 0.35 + 0.65 * warm;
      const dBaseR = pDeep[0] + (bodyR - pDeep[0]) * mixDeepT;
      const dBaseG = pDeep[1] + (bodyG - pDeep[1]) * mixDeepT;
      const dBaseB = pDeep[2] + (bodyB - pDeep[2]) * mixDeepT;

      const lightJitter = 0.92 + 0.14 * chance[3];
      const invRowsScale = (length / rows) * (2 / cols) * detailSq;

      // Compute surface normals via central diffs (one-sided at borders) and splat directly to Z-buffer
      for (let r = 0; r < rows; r++) {
        const s = sArr[r];
        const rBase = r * cols;
        const rPrev = (r === 0 ? 0 : r - 1) * cols;
        const rNext = (r === rows - 1 ? rows - 1 : r + 1) * cols;
        const rScale = r === 0 || r === rows - 1 ? 1.0 : 0.5;
        const area = invRowsScale * halfArr[r];

        const lightS = 0.55 + 0.45 * smoothstep(0.0, 0.6, s);
        const colS = smoothstep(0.15, 0.75, s);
        const colPaleS = 0.75 * smoothstep(0.55, 1.0, s);
        const veinEnv = 0.22 * smoothstep(0.1, 0.5, s) * smoothstep(1.0, 0.8, s);
        const veinPhaseS = 0.6 * Math.sin(2.5 * s + wave[2]);
        const rimS = smoothstep(0.15, 0.45, s);
        const coreS = CORE_LIGHT * (0.4 + 0.6 * s);

        const baseColR = dBaseR + (bodyR - dBaseR) * colS;
        const baseColG = dBaseG + (bodyG - dBaseG) * colS;
        const baseColB = dBaseB + (bodyB - dBaseB) * colS;

        for (let c = 0; c < cols; c++) {
          const idx = rBase + c;
          const pxi = px[idx];
          const pyi = py[idx];
          const cxPos = ((pxi + reach) * scale) | 0;
          const cyPos = ((pyi + reach) * scale) | 0;
          if (pxi + reach < 0 || pyi + reach < 0 || cxPos >= fine || cyPos >= fine) continue;

          const b = borderArr[idx];
          const b2 = b * b * invRimW2;
          const rim = b2 < 14 ? Math.exp(-b2) * (0.22 + 1.05 * gleamArr[c]) * rimS : 0;
          if (rim !== 0) {
            lines[((cyPos >> 1) * side + (cxPos >> 1))] += rim * area;
          }

          const flat = cyPos * fine + cxPos;
          const z = pz[idx];
          if (z < height[flat]) continue;
          height[flat] = z;

          const cPrev = c === 0 ? 0 : c - 1;
          const cNext = c === cols - 1 ? cols - 1 : c + 1;
          const cScale = c === 0 || c === cols - 1 ? 1.0 : 0.5;

          const drx = (px[rNext + c] - px[rPrev + c]) * rScale;
          const dry = (py[rNext + c] - py[rPrev + c]) * rScale;
          const drz = (pz[rNext + c] - pz[rPrev + c]) * rScale;

          const dcx = (px[rBase + cNext] - px[rBase + cPrev]) * cScale;
          const dcy = (py[rBase + cNext] - py[rBase + cPrev]) * cScale;
          const dcz = (pz[rBase + cNext] - pz[rBase + cPrev]) * cScale;

          let nx = dry * dcz - drz * dcy;
          let ny = drz * dcx - drx * dcz;
          let nz = drx * dcy - dry * dcx;
          const nLen = Math.max(Math.sqrt(nx * nx + ny * ny + nz * nz), 1e-9);
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;
          if (nz < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }

          const dot = nx * lightDir[0] + ny * lightDir[1] + nz * lightDir[2];
          let light = clamp(0.50 + 0.62 * dot, 0, 1);
          light = light === 0 ? 0 : Math.pow(light, 1.2);
          light = clamp(light * lightJitter * lightS, 0, 1.15);

          const paleMix = colPaleS * smoothstep(0.35, 0.95, light);
          let cr = baseColR + (paleR - baseColR) * paleMix;
          let cg = baseColG + (paleG - baseColG) * paleMix;
          let cb = baseColB + (paleB - baseColB) * paleMix;

          const v = vArr[c];
          let vs = Math.abs(Math.sin(Math.PI * (5.5 * v + veinPhaseS * v)));
          vs *= vs;
          const vs4 = vs * vs;
          const vBoost = 1 + veinEnv * vs4 * vs4 * vs;
          cr *= vBoost;
          cg *= vBoost;
          cb *= vBoost;

          const shadeT = smoothstep(0.0, 0.85, light);
          const litGain = 0.42 + 0.78 * light;
          const coreAmt = coreS * coreArr[idx];

          const imgIdx = flat * 7;
          image[imgIdx] = PETAL_LIGHT * ((pShade[0] + (cr - pShade[0]) * shadeT) * litGain + coreAmt * cCore[0]);
          image[imgIdx + 1] = PETAL_LIGHT * ((pShade[1] + (cg - pShade[1]) * shadeT) * litGain + coreAmt * cCore[1]);
          image[imgIdx + 2] = PETAL_LIGHT * ((pShade[2] + (cb - pShade[2]) * shadeT) * litGain + coreAmt * cCore[2]);
          image[imgIdx + 3] = 1;
          image[imgIdx + 4] = rim;
          image[imgIdx + 5] = rim * Math.cos(wave[3] + 2.4 * v - RIM_ANGLE);
          image[imgIdx + 6] = Math.sqrt(pxi * pxi + pyi * pyi) / size;
        }
      }
    }
  }

  // _shade_folds: multi-radius height-difference ambient occlusion
  let minH = Infinity;
  let filledCount = 0;
  for (let i = 0; i < fineCount; i++) {
    const h = height[i];
    if (Number.isFinite(h)) {
      filledCount++;
      if (h < minH) minH = h;
    }
  }
  if (filledCount > 0) {
    const filledIdx = new Int32Array(filledCount);
    const tallArr = new Float32Array(filledCount);
    const depth = new Float32Array(fineCount * 2);
    const dark = new Float32Array(filledCount);
    let ptr = 0;
    for (let i = 0; i < fineCount; i++) {
      const h = height[i];
      if (Number.isFinite(h)) {
        const t = h - minH;
        filledIdx[ptr] = i;
        tallArr[ptr] = t;
        depth[i * 2] = t;
        depth[i * 2 + 1] = 1;
        ptr++;
      }
    }
    const aoScale = (scale * size) / 200;
    const work = new Float32Array(depth.length);
    const tmp = new Float32Array(depth.length);
    for (const [rad, aoReach, weight] of [[2.0, 9.0, 0.60], [7.0, 24.0, 0.70]]) {
      work.set(depth);
      softBlur(work, fine, fine, 2, Math.max(1, Math.round(rad * aoScale)), tmp);
      for (let i = 0; i < filledCount; i++) {
        const fi = filledIdx[i] * 2;
        const avgH = work[fi] / Math.max(work[fi + 1], 1e-3);
        dark[i] += weight * clamp((avgH - tallArr[i]) / aoReach, 0, 1);
      }
    }
    for (let i = 0; i < filledCount; i++) {
      const d = clamp(dark[i], 0, 1) * FOLD_SHADOW;
      const idx = filledIdx[i] * 7;
      image[idx] *= 1 - d * 0.78;
      image[idx + 1] *= 1 - d * 1.0;
      image[idx + 2] *= 1 - d * 0.86;
    }
  }

  // Downsample 2x2 supersampled buffer into 8-channel layers array
  const sideCount = side * side;
  const layers = new Float32Array(sideCount * 8);
  const near = new Uint8Array(sideCount);
  const solid = new Uint8Array(sideCount);

  for (let y = 0; y < side; y++) {
    const fy0 = y * 2;
    const fy1 = fy0 + 1;
    for (let x = 0; x < side; x++) {
      const fx0 = x * 2;
      const fx1 = fx0 + 1;
      const i0 = (fy0 * fine + fx0) * 7;
      const i1 = (fy0 * fine + fx1) * 7;
      const i2 = (fy1 * fine + fx0) * 7;
      const i3 = (fy1 * fine + fx1) * 7;
      const outIdx = y * side + x;
      const lIdx = outIdx * 8;
      for (let c = 0; c < 7; c++) {
        layers[lIdx + c] = 0.25 * (image[i0 + c] + image[i1 + c] + image[i2 + c] + image[i3 + c]);
      }
      layers[lIdx + 7] = lines[outIdx];
      if (layers[lIdx + 3] > 0) solid[outIdx] = 1;
    }
  }

  // Dilate mask backward (matching solid[step:])
  near.set(solid);
  for (const step of [1, side, side + 1]) {
    const limit = sideCount - step;
    for (let i = 0; i < limit; i++) {
      if (solid[i + step]) near[i] = 1;
    }
  }

  return { center, size, shift, lean, swirl, glow, reach, side, detail, layers, near };
}

function buildThreads(k, seed) {
  const rng = new RNG(seed, 2);
  const bundles = [];

  for (const [owner, points, count, spread, light, cool, front] of THREADS) {
    rng.random();
    bundles.push([owner, points, count, spread, light, cool, front]);
  }

  for (let owner = 0; owner < FLOWERS.length; owner++) {
    const [center, size] = FLOWERS[owner];
    for (let number = 0; number < CURLS; number++) {
      const angle = (TAU * (number + rng.uniform(0, 1))) / CURLS;
      const spin = rng.choice([-1, 1]);
      const rad = size * rng.uniform(0.62, 0.98);
      let px = center[0] + rad * Math.cos(angle);
      let py = center[1] + rad * 0.88 * Math.sin(angle);
      let heading = angle + spin * rng.uniform(0.5, 1.2);
      const bend = rng.uniform(1.2, 3.4);
      const pts = [[px, py]];
      const wave = rng.uniform(0, TAU);
      const length = size * rng.uniform(0.55, 1.25);
      for (let step = 0; step < 9; step++) {
        heading += spin * bend * (0.16 + 0.28 * Math.pow(step / 9, 2)) + 0.35 * Math.sin(0.9 * step + wave);
        px += (length / 9) * Math.cos(heading);
        py += (length / 9) * Math.sin(heading);
        pts.push([px, py]);
      }
      const spread = CURL_SPREAD * rng.uniform(0.6, 1.6);
      const light = CURL_LIGHT * rng.uniform(0.5, 1.2);
      const cool = rng.random() < 0.35 ? 1 : 0;
      const front = rng.random() < 0.6 ? 1 : 0;
      rng.random();
      bundles.push([owner, pts, CURL_STRANDS, spread, light, cool, front]);
    }
  }

  const buckets = {
    backPinkX: [], backPinkY: [], backPinkW: [],
    backCoolX: [], backCoolY: [], backCoolW: [],
    frontPinkX: [], frontPinkY: [], frontPinkW: [],
    frontCoolX: [], frontCoolY: [], frontCoolW: [],
  };

  for (const [owner, points, count, spread, light, cool, front] of bundles) {
    const path = evenPath(points, 0.75 / k);
    const side = pathNormals(path);
    const n = path.length / 2;
    const lean = rng.uniform(0, TAU);
    const twist = rng.uniform(0.5, 1.1);
    const wave = rng.random();
    const [center, , , , shift, fLean] = FLOWERS[owner];

    const key = front ? (cool ? 'frontCool' : 'frontPink') : (cool ? 'backCool' : 'backPink');
    const arrX = buckets[key + 'X'];
    const arrY = buckets[key + 'Y'];
    const arrW = buckets[key + 'W'];

    for (let number = 0; number < count; number++) {
      const spot = (2 * (number + rng.uniform(0.1, 0.9))) / count - 1;
      const strayFreq = rng.uniform(0.5, 1.2);
      const strayPhase = rng.uniform(0, TAU);
      const first = rng.uniform(-0.05, 0.16);
      const last = rng.uniform(0.72, 1.05);
      const bright = number % 5 === 0 ? 1.5 : rng.uniform(0.25, 0.85);
      rng.random();
      const offset = wave + 0.12 * spot;
      const baseStrength = THREAD_LIGHT * light * bright * 0.75;

      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const opened = (0.18 + 0.82 * smoothstep(0.05, 0.8, u)) * Math.cos(lean + Math.PI * twist * u + 0.5 * spot);
        const stray = 0.14 * Math.sin(TAU * strayFreq * u + strayPhase);
        const fade = smoothstep(first, first + 0.14, u) * smoothstep(last, last - 0.28, u);
        const swing = THREAD_SWING * (0.25 + 0.75 * u) * Math.sin(TAU * (THREAD_WAVES * u + offset + THREAD_SHIFT[0]));
        const flowBase = 0.5 + 0.5 * Math.cos(TAU * (1.2 * u + offset + THREAD_SHIFT[1]));
        const flow = flowBase * flowBase * flowBase;
        const strength = baseStrength * fade * (1 - 0.5 * THREAD_FLOW + 1.5 * THREAD_FLOW * flow);
        const lat = 0.5 * THREAD_FAN * spread * (spot * opened + stray) + swing;

        const rx = path[i * 2] + side[i * 2] * lat;
        const ry = path[i * 2 + 1] + side[i * 2 + 1] * lat;
        const dx = rx - center[0];
        const dy = ry - center[1];
        arrX.push(rx - fLean * dy + shift[0]);
        arrY.push(ry + fLean * dx + shift[1]);
        arrW.push(strength);
      }
    }
  }

  return {
    backPinkX: Float32Array.from(buckets.backPinkX),
    backPinkY: Float32Array.from(buckets.backPinkY),
    backPinkW: Float32Array.from(buckets.backPinkW),
    backCoolX: Float32Array.from(buckets.backCoolX),
    backCoolY: Float32Array.from(buckets.backCoolY),
    backCoolW: Float32Array.from(buckets.backCoolW),
    frontPinkX: Float32Array.from(buckets.frontPinkX),
    frontPinkY: Float32Array.from(buckets.frontPinkY),
    frontPinkW: Float32Array.from(buckets.frontPinkW),
    frontCoolX: Float32Array.from(buckets.frontCoolX),
    frontCoolY: Float32Array.from(buckets.frontCoolY),
    frontCoolW: Float32Array.from(buckets.frontCoolW),
  };
}

function buildGreenery(k, seed, pal) {
  const sDark = tone(pal.stemDark);
  const sPale = tone(pal.stemPale);
  const lDark = tone(pal.leafDark);
  const lPale = tone(pal.leafPale);

  const pxList = [];
  const pyList = [];
  const cList = [];
  const paths = STEMS.map((pts) => evenPath(pts, 0.75 / k));

  const sway = (x, y, owner) => {
    const shift = FLOWERS[owner][4];
    const t = clamp((1300 - y) / 600, 0, 1);
    const t2 = t * t;
    return [x + shift[0] * t2, y + shift[1] * t2];
  };

  for (let owner = 0; owner < paths.length; owner++) {
    const path = paths[owner];
    const nrm = pathNormals(path);
    const rows = path.length / 2;
    const cols = Math.max(4, Math.round((STEM_WIDTH * k) / 0.6));
    const area = (0.75 * STEM_WIDTH * k) / cols;

    for (let i = 0; i < rows; i++) {
      const bx = path[i * 2];
      const by = path[i * 2 + 1];
      const nx = nrm[i * 2];
      const ny = nrm[i * 2 + 1];
      for (let j = 0; j < cols; j++) {
        const v = -1 + (2 * j) / (cols - 1);
        const off = 0.5 * STEM_WIDTH * v;
        const [sx, sy] = sway(bx + nx * off, by + ny * off, owner);
        const lit = Math.exp(-Math.pow((v + 0.45) / 0.35, 2)) + 0.5 * Math.exp(-Math.pow((v - 0.9) / 0.15, 2));
        const g = STEM_LIGHT * area;
        pxList.push(sx);
        pyList.push(sy);
        cList.push(
          g * (sDark[0] + (sPale[0] - sDark[0]) * lit),
          g * (sDark[1] + (sPale[1] - sDark[1]) * lit),
          g * (sDark[2] + (sPale[2] - sDark[2]) * lit),
        );
      }
    }
  }

  for (const leaf of LEAVES) {
    const width = leaf[leaf.length - 1];
    const pts = leaf.slice(0, -1);
    const path = evenPath(pts, 0.75 / k);
    const nrm = pathNormals(path);
    const rows = path.length / 2;
    const cols = Math.max(8, Math.round((2 * width * k) / 0.6));

    for (let i = 0; i < rows; i++) {
      const s = i / (rows - 1);
      const half = width * Math.pow(clamp(Math.sin(Math.PI * Math.pow(s, 0.85)), 0, 1), 0.8);
      const area = (0.75 * 2 * half * k) / cols;
      const g = LEAF_LIGHT * area;
      const bx = path[i * 2];
      const by = path[i * 2 + 1];
      const nx = nrm[i * 2];
      const ny = nrm[i * 2 + 1];

      for (let j = 0; j < cols; j++) {
        const v = -1 + (2 * j) / (cols - 1);
        const av = Math.abs(v);
        const [sx, sy] = sway(bx + nx * half * v, by + ny * half * v, 2);
        const rib =
          Math.exp(-Math.pow(v / 0.07, 2)) +
          0.35 * Math.pow(Math.abs(Math.sin(Math.PI * (9 * s - 2.2 * av))), 14);
        const edge = Math.exp(-Math.pow(((1 - av) * half) / 1.4, 2));
        const lit = 0.12 + 0.22 * (v < 0 ? 1 : 0) + 0.45 * rib + 0.75 * edge;
        pxList.push(sx);
        pyList.push(sy);
        cList.push(
          g * (lDark[0] + (lPale[0] - lDark[0]) * lit),
          g * (lDark[1] + (lPale[1] - lDark[1]) * lit),
          g * (lDark[2] + (lPale[2] - lDark[2]) * lit),
        );
      }
    }
  }

  // Rising spiral filaments along stems
  const rng = new RNG(seed, 3);
  const rxList = [];
  const ryList = [];
  const rwList = [];
  for (let owner = 0; owner < paths.length; owner++) {
    const path = paths[owner];
    const nrm = pathNormals(path);
    const rows = path.length / 2;
    for (let r = 0; r < RISERS; r++) {
      const freq = rng.uniform(1.5, 3.5);
      const phase = rng.random();
      const spread = RISER_WIDTH * rng.uniform(0.3, 1.0);
      const amp = RISER_LIGHT * rng.uniform(0.2, 1.0) * 0.75 * 0.3;
      const risePhase = rng.random();
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1);
        const angle = TAU * (freq * u + phase);
        const off = spread * Math.sin(angle) * (0.6 + 0.8 * u);
        const [sx, sy] = sway(path[i * 2] + nrm[i * 2] * off, path[i * 2 + 1] + nrm[i * 2 + 1] * off, owner);
        const rise = Math.pow(0.5 + 0.5 * Math.cos(TAU * (2.5 * u + risePhase)), 8);
        const w = amp * (0.55 + 0.45 * Math.cos(angle)) * smoothstep(1.0, 0.96, u) * (0.7 + 2.4 * rise);
        rxList.push(sx);
        ryList.push(sy);
        rwList.push(w);
      }
    }
  }

  return {
    x: Float32Array.from(pxList),
    y: Float32Array.from(pyList),
    color: Float32Array.from(cList),
    riserX: Float32Array.from(rxList),
    riserY: Float32Array.from(ryList),
    riserW: Float32Array.from(rwList),
  };
}

function buildMist(cols, rows, sampleW, sampleH, k, pal) {
  const sPink = tone(pal.smokePink);
  const sGrey = tone(pal.smokeGrey);
  const hColor = tone(pal.haloColor);

  const tables21 = [21, 22, 23, 24].map(buildNoiseTable);
  const tables23 = [23, 24, 25, 26].map(buildNoiseTable);
  const tables25 = [25, 26, 27, 28].map(buildNoiseTable);
  const tables29 = [29, 30, 31, 32].map(buildNoiseTable);
  const tables31 = [31, 32, 33].map(buildNoiseTable);
  const tables37 = [37, 38, 39].map(buildNoiseTable);
  const tables43 = [43, 44, 45].map(buildNoiseTable);

  const cAng = Math.cos(SMOKE_ANGLE);
  const sAng = Math.sin(SMOKE_ANGLE);
  const reachInv = 1 / (2 * Math.pow(SMOKE_REACH * FRAME_WIDTH, 2));

  const out = new Float32Array(rows * cols * 3);
  for (let r = 0; r < rows; r++) {
    const sy = ((r + 0.5) * CELL_SAMPLES[1] - sampleH / 2) / k + CAMERA_CENTER[1];
    const w = sy / FRAME_WIDTH + 3;
    for (let c = 0; c < cols; c++) {
      const sx = ((c + 0.5) * CELL_SAMPLES[0] - sampleW / 2) / k + CAMERA_CENTER[0];
      const u = sx / FRAME_WIDTH + 3;

      const first = fbmScalar(u * 1.6, w * 1.6, 4, tables21);
      const second = fbmScalar(u * 1.6 + 5.2, w * 1.6 + 1.3, 4, tables23);
      const wide = fbmScalar(u * 1.5 + 1.4 * first, w * 1.1 + 1.2 * second, 4, tables25);
      const thin = fbmScalar(u * 2.2 + 1.6 * second, w * 1.2 - 0.8 * first + 2, 4, tables29);
      const along = fbmScalar(u * 2, w * 2, 3, tables31) - 0.5;
      const across = fbmScalar(u * 2 + 3.3, w * 2, 3, tables37) - 0.5;

      let aura = 0;
      for (let f = 0; f < FLOWERS.length; f++) {
        const [pos, sz] = FLOWERS[f];
        const dx = sx - pos[0] + 0.12 * sz;
        const dy = sy - pos[1] + 0.10 * sz;
        const far = Math.max(Math.sqrt(dx * dx + dy * dy) - 0.70 * sz, 0);
        aura += Math.exp(-(far * far) * reachInv);
      }
      aura = Math.min(aura, 1.25);

      const mixT = smoothstep(0.38, 0.62, fbmScalar(u * 1.8 + 9, w * 1.8, 3, tables43));
      const cr = sPink[0] + (sGrey[0] - sPink[0]) * mixT;
      const cg = sPink[1] + (sGrey[1] - sPink[1]) * mixT;
      const cb = sPink[2] + (sGrey[2] - sPink[2]) * mixT;

      const veil = 0.5 + 0.5 * Math.cos(TAU * SMOKE_LINES[0] * wide + 1.6 * (along * cAng + across * sAng) - SMOKE_ANGLE);
      const wisp = Math.pow(0.5 + 0.5 * Math.cos(TAU * SMOKE_LINES[1] * thin + 1.4 * (across * cAng - along * sAng) - 2 * SMOKE_ANGLE), 5);
      const strength = SMOKE_LIGHT * Math.pow(aura, 1.6) * (0.12 + 0.55 * veil * veil + 0.40 * wisp * veil);
      const halo = HALO_LIGHT * aura * aura;

      const idx = (r * cols + c) * 3;
      out[idx] = cr * strength + halo * hColor[0];
      out[idx + 1] = cg * strength + halo * hColor[1];
      out[idx + 2] = cb * strength + halo * hColor[2];
    }
  }
  return out;
}

function buildSparkles(seed) {
  const rng = new RNG(seed, 5);
  const list = [];
  for (let i = 0; i < SPARKLES; i++) {
    const owner = rng.integers(0, FLOWERS.length);
    const angle = rng.uniform(0, TAU);
    const farFrac = rng.uniform(0.35, 1.45);
    const [center, size] = FLOWERS[owner];
    const far = farFrac * size;
    const x = center[0] + far * Math.cos(angle);
    const y = center[1] + far * 0.9 * Math.sin(angle);
    const phase = rng.random();
    const light = Math.pow(0.5 + 0.5 * Math.cos(TAU * phase), 7);
    const starSize = rng.uniform(SPARKLE_SIZE[0], SPARKLE_SIZE[1]);
    list.push({ x, y, phase, light, size: starSize });
  }
  return list;
}

// Render complete Scene (pre-bloom, pre-ASCII) and return reusable buffers.
export function renderScene({ cols, rows, gridW, gridH, seed, silkAmount, paletteId, onProgress }) {
  const report = (stage, pct) => onProgress && onProgress(stage, pct);
  const pal = PALETTES[paletteId] || PALETTES.peony;
  const sampleW = cols * CELL_SAMPLES[0];
  const sampleH = rows * CELL_SAMPLES[1];
  const sceneW = sampleW;
  const sceneH = Math.round((sampleW * gridH) / gridW);
  const k = sceneW / (FRAME_WIDTH * VIEW_WIDTH);

  report('growing peony petals…', 0.08);
  const flowers = [];
  for (let i = 0; i < FLOWERS.length; i++) {
    flowers.push(buildFlower(i, k, seed, pal));
    report(`sculpting bloom ${i + 1} of ${FLOWERS.length}…`, 0.08 + ((i + 1) / FLOWERS.length) * 0.44);
  }

  report('spinning silk threads…', 0.58);
  const threads = buildThreads(k, seed);

  report('tracing stems & leaves…', 0.66);
  const greenery = buildGreenery(k, seed, pal);

  report('drifting fBM mist…', 0.72);
  const mistLow = buildMist(cols, rows, sceneW, sceneH, k, pal);
  const sparkles = buildSparkles(seed);

  // Compose scene image
  report('compositing light field…', 0.80);
  const pixCount = sceneW * sceneH;
  const image = new Float32Array(pixCount * 3);
  const kind = new Uint8Array(pixCount);

  // Repeat mist by CELL_SAMPLES
  const [csX, csY] = CELL_SAMPLES;
  for (let y = 0; y < sceneH; y++) {
    const mr = Math.min(rows - 1, Math.floor(y / csY));
    for (let x = 0; x < sceneW; x++) {
      const mc = Math.min(cols - 1, Math.floor(x / csX));
      const mIdx = (mr * cols + mc) * 3;
      const pIdx = (y * sceneW + x) * 3;
      image[pIdx] = mistLow[mIdx];
      image[pIdx + 1] = mistLow[mIdx + 1];
      image[pIdx + 2] = mistLow[mIdx + 2];
    }
  }

  const projectX = (arr) => {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = (arr[i] - CAMERA_CENTER[0]) * k + sceneW / 2;
    return out;
  };
  const projectY = (arr) => {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = (arr[i] - CAMERA_CENTER[1]) * k + sceneH / 2;
    return out;
  };

  // Greenery layer
  const greenRGB = new Float32Array(pixCount * 3);
  gatherRGB(projectX(greenery.x), projectY(greenery.y), greenery.color, sceneW, sceneH, greenRGB);
  for (let i = 0; i < pixCount; i++) {
    const idx = i * 3;
    const gr = greenRGB[idx];
    const gg = greenRGB[idx + 1];
    const gb = greenRGB[idx + 2];
    image[idx] += gr;
    image[idx + 1] += gg;
    image[idx + 2] += gb;
    if (Math.max(gr, gg, gb) > 0.05) kind[i] = STEM_M;
  }

  const glowLines = (pX, pY, pW, cX, cY, cW, extraX, extraY, extraW) => {
    const warm = new Float32Array(pixCount);
    const cold = new Float32Array(pixCount);
    gatherBilinear(projectX(pX), projectY(pY), pW, sceneW, sceneH, warm);
    gatherBilinear(projectX(cX), projectY(cY), cW, sceneW, sceneH, cold);
    if (extraX) {
      gatherBilinear(projectX(extraX), projectY(extraY), extraW, sceneW, sceneH, warm);
    }
    const pStops = pal.pinkThread.map(tone);
    const cStops = pal.coolThread.map(tone);
    for (let i = 0; i < pixCount; i++) {
      const wv = warm[i];
      const cv = cold[i];
      const lv = wv + cv;
      if (lv > 0) {
        const idx = i * 3;
        const dim = clamp(1 - 0.35 * lv, 0.35, 1);
        const wc = rampInterp(wv, pStops);
        const cc = rampInterp(cv, cStops);
        image[idx] = image[idx] * dim + wc[0] + cc[0];
        image[idx + 1] = image[idx + 1] * dim + wc[1] + cc[1];
        image[idx + 2] = image[idx + 2] * dim + wc[2] + cc[2];
        if (lv > 0.12) kind[i] = THREAD_M;
      }
    }
  };

  // Back threads + stem risers
  glowLines(
    threads.backPinkX, threads.backPinkY, threads.backPinkW,
    threads.backCoolX, threads.backCoolY, threads.backCoolW,
    greenery.riserX, greenery.riserY, greenery.riserW,
  );

  // Flowers with silk warp
  const rimCol = tone(pal.rimColor);
  for (let fi = 0; fi < flowers.length; fi++) {
    const fl = flowers[fi];
    const cx = fl.center[0] + fl.shift[0];
    const cy = fl.center[1] + fl.shift[1];
    const left = Math.max(0, Math.floor((cx - fl.reach - CAMERA_CENTER[0]) * k + sceneW / 2));
    const right = Math.min(sceneW, Math.floor((cx + fl.reach - CAMERA_CENTER[0]) * k + sceneW / 2) + 1);
    const top = Math.max(0, Math.floor((cy - fl.reach - CAMERA_CENTER[1]) * k + sceneH / 2));
    const bottom = Math.min(sceneH, Math.floor((cy + fl.reach - CAMERA_CENTER[1]) * k + sceneH / 2) + 1);

    const invSize = 1 / fl.size;
    const fSide = fl.side;
    const fMax = fSide - 1.01;
    const fDetail = fl.detail;
    const fReach = fl.reach;
    const fLayers = fl.layers;
    const fNear = fl.near;
    const fLean = fl.lean;
    const fSwirl = fl.swirl;
    const fGlow = fl.glow;

    for (let py = top; py < bottom; py++) {
      const y0 = (py + 0.5 - sceneH / 2) / k + CAMERA_CENTER[1] - cy;
      for (let px = left; px < right; px++) {
        const x0 = (px + 0.5 - sceneW / 2) / k + CAMERA_CENTER[0] - cx;
        const x = x0 + fLean * y0;
        const y = y0 - fLean * x0;
        const farRatio = Math.min(1.4, Math.sqrt(x * x + y * y) * invSize);
        const far2 = farRatio * farRatio;
        const dx = silkAmount * far2 * Math.sin(fSwirl + 3.1 * y * invSize + 1.2 * x * invSize);
        const dy = silkAmount * far2 * Math.sin(fSwirl + 2.8 * x * invSize - 1.4 * y * invSize + 1.9);

        const sx = clamp((x - dx + fReach) * fDetail - 0.5, 0, fMax);
        const sy = clamp((y - dy + fReach) * fDetail - 0.5, 0, fMax);
        const col = Math.floor(sx);
        const row = Math.floor(sy);
        const flat = row * fSide + col;
        if (!fNear[flat]) continue;

        const fx = sx - col;
        const fy = sy - row;
        const i00 = flat * 8;
        const i10 = i00 + 8;
        const i01 = (flat + fSide) * 8;
        const i11 = i01 + 8;

        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const d0 = fLayers[i00] * w00 + fLayers[i10] * w10 + fLayers[i01] * w01 + fLayers[i11] * w11;
        const d1 = fLayers[i00 + 1] * w00 + fLayers[i10 + 1] * w10 + fLayers[i01 + 1] * w01 + fLayers[i11 + 1] * w11;
        const d2 = fLayers[i00 + 2] * w00 + fLayers[i10 + 2] * w10 + fLayers[i01 + 2] * w01 + fLayers[i11 + 2] * w11;
        const alpha = fLayers[i00 + 3] * w00 + fLayers[i10 + 3] * w10 + fLayers[i01 + 3] * w01 + fLayers[i11 + 3] * w11;
        const d4 = fLayers[i00 + 4] * w00 + fLayers[i10 + 4] * w10 + fLayers[i01 + 4] * w01 + fLayers[i11 + 4] * w11;
        const d5 = fLayers[i00 + 5] * w00 + fLayers[i10 + 5] * w10 + fLayers[i01 + 5] * w01 + fLayers[i11 + 5] * w11;
        const d6 = fLayers[i00 + 6] * w00 + fLayers[i10 + 6] * w10 + fLayers[i01 + 6] * w01 + fLayers[i11 + 6] * w11;
        const d7 = fLayers[i00 + 7] * w00 + fLayers[i10 + 7] * w10 + fLayers[i01 + 7] * w01 + fLayers[i11 + 7] * w11;

        const far = d6 / Math.max(alpha, 1e-3);
        const rim = Math.max(d4 * (1 - 0.5 * RIM_FLOW) + 1.3 * RIM_FLOW * d5, 0.1 * d4);
        const bodyGain = 1 + fGlow * (0.5 + 1.6 * Math.exp(-Math.pow(far / 0.42, 2)));
        const linesAmt = RIM_LIGHT * rim + d7 * VEIL_LINES;
        const cover = 1 - alpha * 0.96;

        const tIdx = py * sceneW + px;
        const pIdx = tIdx * 3;
        image[pIdx] = image[pIdx] * cover + d0 * bodyGain + linesAmt * rimCol[0];
        image[pIdx + 1] = image[pIdx + 1] * cover + d1 * bodyGain + linesAmt * rimCol[1];
        image[pIdx + 2] = image[pIdx + 2] * cover + d2 * bodyGain + linesAmt * rimCol[2];
        if (alpha > 0.35) kind[tIdx] = PETAL_M;
      }
    }
  }

  // Front threads
  glowLines(
    threads.frontPinkX, threads.frontPinkY, threads.frontPinkW,
    threads.frontCoolX, threads.frontCoolY, threads.frontCoolW,
  );

  // Sparkles
  const spCol = tone(pal.sparkleColor);
  const projectedSparkles = [];
  for (let i = 0; i < sparkles.length; i++) {
    const sp = sparkles[i];
    const sx = (sp.x - CAMERA_CENTER[0]) * k + sceneW / 2;
    const sy = (sp.y - CAMERA_CENTER[1]) * k + sceneH / 2;
    const normX = sx / sceneW;
    const normY = sy / sceneH;
    projectedSparkles.push({ nx: normX, ny: normY, phase: sp.phase, size: sp.size, baseLight: sp.light });

    const light = SPARKLE_LIGHT * sp.light;
    if (light < 0.03) continue;
    const arm = sp.size * (0.45 + 0.55 * sp.light) * k;
    const reach = Math.ceil(1.5 * arm);
    const left = Math.max(0, Math.floor(sx) - reach);
    const right = Math.min(sceneW, Math.floor(sx) + reach + 1);
    const top = Math.max(0, Math.floor(sy) - reach);
    const bottom = Math.min(sceneH, Math.floor(sy) + reach + 1);
    const thin = Math.max(0.6, SPARKLE_WIDTH * k);
    const invThin2 = 1 / (thin * thin);
    const invArm2 = 1 / ((0.55 * arm) * (0.55 * arm));
    const invCore2 = 1 / ((2.8 * k) * (2.8 * k));

    for (let py = top; py < bottom; py++) {
      const dy = Math.abs(py + 0.5 - sy);
      const dy2 = dy * dy;
      for (let px = left; px < right; px++) {
        const dx = Math.abs(px + 0.5 - sx);
        const dx2 = dx * dx;
        const starVal =
          light *
          (Math.exp(-dy2 * invThin2 - dx2 * invArm2) +
            Math.exp(-dx2 * invThin2 - dy2 * invArm2) +
            0.9 * Math.exp(-(dx2 + dy2) * invCore2));
        const tIdx = py * sceneW + px;
        const pIdx = tIdx * 3;
        image[pIdx] += starVal * spCol[0];
        image[pIdx + 1] += starVal * spCol[1];
        image[pIdx + 2] += starVal * spCol[2];
        if (starVal > 0.35) kind[tIdx] = SPARK_M;
      }
    }
  }

  return {
    image,
    kind,
    sceneW,
    sceneH,
    sampleW,
    sampleH,
    cols,
    rows,
    gridW,
    gridH,
    sparkles: projectedSparkles,
    paletteId: pal.id,
  };
}

// Multi-scale separable box-blur bloom (exact match to Painter._bloom).
export function computeBloom(scene, bloomScaleMult = 1.0, refWidth = 1080) {
  const pal = PALETTES[scene.paletteId] || PALETTES.peony;
  const { image, sceneW, sceneH } = scene;
  const shrink = Math.max(1, Math.round((BLOOM_SCALE * sceneW) / refWidth));
  const smallH = Math.ceil(sceneH / shrink);
  const smallW = Math.ceil(sceneW / shrink);
  const small = new Float32Array(smallH * smallW * 3);
  const invShr2 = 1 / (shrink * shrink);

  for (let sr = 0; sr < smallH; sr++) {
    const y0 = sr * shrink;
    const y1 = Math.min(sceneH, y0 + shrink);
    for (let sc = 0; sc < smallW; sc++) {
      const x0 = sc * shrink;
      const x1 = Math.min(sceneW, x0 + shrink);
      let r = 0, g = 0, b = 0;
      for (let y = y0; y < y1; y++) {
        const rowBase = y * sceneW;
        for (let x = x0; x < x1; x++) {
          const pIdx = (rowBase + x) * 3;
          r += Math.min(image[pIdx], BLOOM_CEILING);
          g += Math.min(image[pIdx + 1], BLOOM_CEILING);
          b += Math.min(image[pIdx + 2], BLOOM_CEILING);
        }
      }
      r *= invShr2;
      g *= invShr2;
      b *= invShr2;
      const peak = Math.max(r, g, b);
      const t = clamp((peak - BLOOM_THRESHOLD) / (1 - BLOOM_THRESHOLD), 0, 1);
      const sIdx = (sr * smallW + sc) * 3;
      small[sIdx] = r * t;
      small[sIdx + 1] = g * t;
      small[sIdx + 2] = b * t;
    }
  }

  const acc = new Float32Array(small.length);
  const work = new Float32Array(small.length);
  const tmp = new Float32Array(small.length);
  for (let i = 0; i < BLOOM_RADII.length; i++) {
    const radius = Math.max(1, Math.round((BLOOM_RADII[i] * sceneW * BLOOM_SCALE) / (refWidth * shrink)));
    const gain = BLOOM_GAINS[i] * bloomScaleMult;
    work.set(small);
    softBlur(work, smallH, smallW, 3, radius, tmp);
    for (let j = 0; j < acc.length; j++) acc[j] += gain * work[j];
  }

  const tint = pal.bloomTint;
  for (let j = 0; j < acc.length; j += 3) {
    acc[j] = Math.max(acc[j] * tint[0] - 0.003, 0);
    acc[j + 1] = Math.max(acc[j + 1] * tint[1] - 0.003, 0);
    acc[j + 2] = Math.max(acc[j + 2] * tint[2] - 0.003, 0);
  }

  // Bilinear upsample back to (sceneW, sceneH)
  const glow = new Float32Array(sceneW * sceneH * 3);
  const rowLow = new Int32Array(sceneH);
  const rowPart = new Float32Array(sceneH);
  for (let y = 0; y < sceneH; y++) {
    const place = clamp((y + 0.5) / shrink - 0.5, 0, smallH - 1);
    const low = Math.min(Math.floor(place), smallH - 2);
    rowLow[y] = Math.max(0, low);
    rowPart[y] = place - rowLow[y];
  }
  const colLow = new Int32Array(sceneW);
  const colPart = new Float32Array(sceneW);
  for (let x = 0; x < sceneW; x++) {
    const place = clamp((x + 0.5) / shrink - 0.5, 0, smallW - 1);
    const low = Math.min(Math.floor(place), smallW - 2);
    colLow[x] = Math.max(0, low);
    colPart[x] = place - colLow[x];
  }

  for (let y = 0; y < sceneH; y++) {
    const ry = rowLow[y];
    const ry1 = Math.min(smallH - 1, ry + 1);
    const fy = rowPart[y];
    const fy0 = 1 - fy;
    const base0 = ry * smallW;
    const base1 = ry1 * smallW;
    const outRow = y * sceneW;
    for (let x = 0; x < sceneW; x++) {
      const cx = colLow[x];
      const cx1 = Math.min(smallW - 1, cx + 1);
      const fx = colPart[x];
      const fx0 = 1 - fx;
      const i00 = (base0 + cx) * 3;
      const i10 = (base0 + cx1) * 3;
      const i01 = (base1 + cx) * 3;
      const i11 = (base1 + cx1) * 3;
      const oIdx = (outRow + x) * 3;
      const w00 = fy0 * fx0;
      const w10 = fy0 * fx;
      const w01 = fy * fx0;
      const w11 = fy * fx;
      glow[oIdx] = acc[i00] * w00 + acc[i10] * w10 + acc[i01] * w01 + acc[i11] * w11;
      glow[oIdx + 1] = acc[i00 + 1] * w00 + acc[i10 + 1] * w10 + acc[i01 + 1] * w01 + acc[i11 + 1] * w11;
      glow[oIdx + 2] = acc[i00 + 2] * w00 + acc[i10 + 2] * w10 + acc[i01 + 2] * w01 + acc[i11 + 2] * w11;
    }
  }
  return glow;
}

function exposeScalar(r, g, b, brightness) {
  const cr = r * brightness;
  const cg = g * brightness;
  const cb = b * brightness;
  const peak = Math.max(cr, cg, cb, 1e-6);
  const shown = peak > 0.75 ? 1 - 0.25 * Math.exp(-(peak - 0.75) / 0.25) : peak;
  const scale = shown / peak;
  const sr = cr > 0.75 ? 1 - 0.25 * Math.exp(-(cr - 0.75) / 0.25) : cr;
  const sg = cg > 0.75 ? 1 - 0.25 * Math.exp(-(cg - 0.75) / 0.25) : cg;
  const sb = cb > 0.75 ? 1 - 0.25 * Math.exp(-(cb - 0.75) / 0.25) : cb;
  return [
    0.5 * (cr * scale + sr),
    0.5 * (cg * scale + sg),
    0.5 * (cb * scale + sb),
  ];
}

// Compute ASCII cell grid (char indices, material kinds, dual front/back RGB) + optional RGBA pixels.
export function computeAsciiGrid(scene, glow, params, atlasInfo) {
  const { cols, rows, sceneW, sceneH, sampleW, sampleH, image, kind } = scene;
  const [across, down] = CELL_SAMPLES;
  const blockSize = across * down;
  const glowTint = 0.15 * params.glow;
  const brightness = params.brightness;
  const sharpness = params.sharpness;
  const cellFill = params.cellFill;
  const useEdges = params.useEdges;
  const { chars, blankIdx, edgeCodes, edgeShapes } = atlasInfo;
  const charLookup = new Map();
  for (let i = 0; i < chars.length; i++) charLookup.set(chars[i], i);

  // Build material letter tables
  const wordCodes = [SMOKE_M, STEM_M, PETAL_M, THREAD_M, SPARK_M].map((m) => {
    const raw = (params.words[m] || '').length > 0 ? params.words[m] : ' ';
    const arr = new Int16Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      const idx = charLookup.get(raw[i]);
      arr[i] = idx !== undefined ? idx : blankIdx;
    }
    return arr;
  });

  // Resample combined image (image + glowTint * glow) to (sampleW, sampleH)
  const combined = new Float32Array(sampleW * sampleH * 3);
  const sameSize = sceneW === sampleW && sceneH === sampleH;
  if (sameSize) {
    for (let i = 0; i < combined.length; i++) combined[i] = image[i] + glowTint * glow[i];
  } else {
    for (let y = 0; y < sampleH; y++) {
      const sy = clamp(((y + 0.5) * sceneH) / sampleH - 0.5, 0, sceneH - 1);
      const y0 = Math.floor(sy);
      const y1 = Math.min(sceneH - 1, y0 + 1);
      const fy = sy - y0;
      for (let x = 0; x < sampleW; x++) {
        const sx = clamp(((x + 0.5) * sceneW) / sampleW - 0.5, 0, sceneW - 1);
        const x0 = Math.floor(sx);
        const x1 = Math.min(sceneW - 1, x0 + 1);
        const fx = sx - x0;
        const i00 = (y0 * sceneW + x0) * 3;
        const i10 = (y0 * sceneW + x1) * 3;
        const i01 = (y1 * sceneW + x0) * 3;
        const i11 = (y1 * sceneW + x1) * 3;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const oIdx = (y * sampleW + x) * 3;
        for (let c = 0; c < 3; c++) {
          const v00 = image[i00 + c] + glowTint * glow[i00 + c];
          const v10 = image[i10 + c] + glowTint * glow[i10 + c];
          const v01 = image[i01 + c] + glowTint * glow[i01 + c];
          const v11 = image[i11 + c] + glowTint * glow[i11 + c];
          combined[oIdx + c] = v00 * w00 + v10 * w10 + v01 * w01 + v11 * w11;
        }
      }
    }
  }

  // Extract cell mean colors and max material kinds
  const cellCount = rows * cols;
  const meanCol = new Float32Array(cellCount * 3);
  const cellKind = new Uint8Array(cellCount);
  const level = new Float32Array(cellCount);

  const rowMap = new Int32Array(sampleH);
  for (let y = 0; y < sampleH; y++) rowMap[y] = Math.min(sceneH - 1, Math.floor(((y + 0.5) * sceneH) / sampleH));
  const colMap = new Int32Array(sampleW);
  for (let x = 0; x < sampleW; x++) colMap[x] = Math.min(sceneW - 1, Math.floor(((x + 0.5) * sceneW) / sampleW));

  for (let r = 0; r < rows; r++) {
    const sy0 = r * down;
    for (let c = 0; c < cols; c++) {
      const sx0 = c * across;
      let mr = 0, mg = 0, mb = 0;
      let maxK = 0;
      for (let dy = 0; dy < down; dy++) {
        const y = sy0 + dy;
        const ky = rowMap[y] * sceneW;
        const rowBase = y * sampleW;
        for (let dx = 0; dx < across; dx++) {
          const x = sx0 + dx;
          const pIdx = (rowBase + x) * 3;
          mr += combined[pIdx];
          mg += combined[pIdx + 1];
          mb += combined[pIdx + 2];
          const kv = kind[ky + colMap[x]];
          if (kv > maxK) maxK = kv;
        }
      }
      const inv = 1 / blockSize;
      mr *= inv;
      mg *= inv;
      mb *= inv;
      const ci = r * cols + c;
      meanCol[ci * 3] = mr;
      meanCol[ci * 3 + 1] = mg;
      meanCol[ci * 3 + 2] = mb;
      cellKind[ci] = maxK;
      level[ci] = Math.max(mr * LUMA[0] + mg * LUMA[1] + mb * LUMA[2], 1e-4);
    }
  }

  // Unsharp-like local sharpness on cell grid
  const aroundTmp = new Float32Array(cellCount);
  const around = new Float32Array(cellCount);
  boxBlurCols(level, aroundTmp, rows, cols, 1, 1);
  boxBlurRows(aroundTmp, around, rows, cols, 1, 1);

  const charGrid = new Int16Array(cellCount);
  const isEdge = new Uint8Array(cellCount);
  const frontRGB = new Float32Array(cellCount * 3);
  const backRGB = new Float32Array(cellCount * 3);
  const blockLuma = new Float32Array(blockSize);
  const blockShare = new Float32Array(blockSize);
  const numEdgeChars = edgeCodes.length;

  let activeLetters = 0;

  for (let r = 0; r < rows; r++) {
    const sy0 = r * down;
    for (let c = 0; c < cols; c++) {
      const ci = r * cols + c;
      const cIdx = ci * 3;
      const mr = meanCol[cIdx];
      const mg = meanCol[cIdx + 1];
      const mb = meanCol[cIdx + 2];
      const kVal = cellKind[ci];
      const word = wordCodes[kVal];

      let ch = word[(c + 5 * r) % word.length];
      if (Math.max(mr, mg, mb) < DARKEST_LETTER) ch = blankIdx;

      const sharpBoost = clamp(1 + sharpness * (1 - around[ci] / level[ci]), 0.65, 1.5);
      const [fr, fg, fb] = exposeScalar(mr * sharpBoost, mg * sharpBoost, mb * sharpBoost, brightness);
      frontRGB[cIdx] = fr;
      frontRGB[cIdx + 1] = fg;
      frontRGB[cIdx + 2] = fb;
      backRGB[cIdx] = fr * cellFill;
      backRGB[cIdx + 1] = fg * cellFill;
      backRGB[cIdx + 2] = fb * cellFill;

      if (useEdges && numEdgeChars > 0) {
        const sx0 = c * across;
        let lo = Infinity;
        let hi = -Infinity;
        let p = 0;
        for (let dy = 0; dy < down; dy++) {
          const rowBase = (sy0 + dy) * sampleW;
          for (let dx = 0; dx < across; dx++) {
            const pIdx = (rowBase + sx0 + dx) * 3;
            const lm = combined[pIdx] * LUMA[0] + combined[pIdx + 1] * LUMA[1] + combined[pIdx + 2] * LUMA[2];
            blockLuma[p++] = lm;
            if (lm < lo) lo = lm;
            if (lm > hi) hi = lm;
          }
        }
        const diff = hi - lo;
        if (diff > Math.max(EDGE_CONTRAST, EDGE_SHARE * hi)) {
          let sumS = 0;
          for (let i = 0; i < blockSize; i++) {
            const sh = (blockLuma[i] - lo) / diff;
            blockShare[i] = sh;
            sumS += sh;
          }
          const meanS = sumS / blockSize;
          for (let i = 0; i < blockSize; i++) blockShare[i] -= meanS;

          if (kVal !== SPARK_M) {
            let bestScore = -Infinity;
            let bestCode = edgeCodes[0];
            for (let e = 0; e < numEdgeChars; e++) {
              let dot = 0;
              const base = e * blockSize;
              for (let i = 0; i < blockSize; i++) dot += blockShare[i] * edgeShapes[base + i];
              if (dot > bestScore) {
                bestScore = dot;
                bestCode = edgeCodes[e];
              }
            }
            ch = bestCode;
            isEdge[ci] = 1;
          }

          let brR = 0, brG = 0, brB = 0, brW = 0;
          let dkR = 0, dkG = 0, dkB = 0, dkW = 0;
          p = 0;
          for (let dy = 0; dy < down; dy++) {
            const rowBase = (sy0 + dy) * sampleW;
            for (let dx = 0; dx < across; dx++) {
              const pIdx = (rowBase + sx0 + dx) * 3;
              const sh = (blockLuma[p++] - lo) / diff;
              const wb = sh * sh;
              const wd = (1 - sh) * (1 - sh);
              brR += combined[pIdx] * wb;
              brG += combined[pIdx + 1] * wb;
              brB += combined[pIdx + 2] * wb;
              brW += wb;
              dkR += combined[pIdx] * wd;
              dkG += combined[pIdx + 1] * wd;
              dkB += combined[pIdx + 2] * wd;
              dkW += wd;
            }
          }
          const [efr, efg, efb] = exposeScalar((brR / brW) * EDGE_LIGHT, (brG / brW) * EDGE_LIGHT, (brB / brW) * EDGE_LIGHT, brightness);
          const dk0 = dkR / dkW;
          const dk1 = dkG / dkW;
          const dk2 = dkB / dkW;
          const [ebr, ebg, ebb] = exposeScalar(
            dk0 + (mr - dk0) * EDGE_FILL,
            dk1 + (mg - dk1) * EDGE_FILL,
            dk2 + (mb - dk2) * EDGE_FILL,
            brightness,
          );
          frontRGB[cIdx] = efr;
          frontRGB[cIdx + 1] = efg;
          frontRGB[cIdx + 2] = efb;
          backRGB[cIdx] = ebr * cellFill;
          backRGB[cIdx + 1] = ebg * cellFill;
          backRGB[cIdx + 2] = ebb * cellFill;
        }
      }

      charGrid[ci] = ch;
      if (ch !== blankIdx) activeLetters++;
    }
  }

  return { charGrid, cellKind, isEdge, frontRGB, backRGB, activeLetters };
}

// Composite ASCII character pixels + bloom glow (BLEND_RGB_MAX) into RGBA Uint8ClampedArray.
export function compositeAsciiPixels(scene, glow, grid, atlasInfo, targetW, targetH) {
  const { cols, rows, sceneW, sceneH } = scene;
  const { cellW, cellH, atlas } = atlasInfo;
  const { charGrid, frontRGB, backRGB } = grid;
  const gridW = cols * cellW;
  const gridH = rows * cellH;
  const out = new Uint8ClampedArray(targetW * targetH * 4);
  // Set alpha = 255
  for (let i = 3; i < out.length; i += 4) out[i] = 255;

  const drawH = Math.min(gridH, targetH);
  const drawW = Math.min(gridW, targetW);
  const xScale = sceneW / gridW;
  const yScale = sceneH / gridH;

  // Precompute column bilinear indices for glow sampling
  const gx0Arr = new Int32Array(drawW);
  const gx1Arr = new Int32Array(drawW);
  const gfxArr = new Float32Array(drawW);
  for (let x = 0; x < drawW; x++) {
    const sx = clamp((x + 0.5) * xScale - 0.5, 0, sceneW - 1);
    const x0 = Math.floor(sx);
    gx0Arr[x] = x0;
    gx1Arr[x] = Math.min(sceneW - 1, x0 + 1);
    gfxArr[x] = sx - x0;
  }

  for (let r = 0; r < rows; r++) {
    const yBase = r * cellH;
    if (yBase >= drawH) break;
    const maxPy = Math.min(cellH, drawH - yBase);
    for (let py = 0; py < maxPy; py++) {
      const y = yBase + py;
      const sy = clamp((y + 0.5) * yScale - 0.5, 0, sceneH - 1);
      const gy0 = Math.floor(sy);
      const gy1 = Math.min(sceneH - 1, gy0 + 1);
      const gfy = sy - gy0;
      const gfy0 = 1 - gfy;
      const gr0 = gy0 * sceneW;
      const gr1 = gy1 * sceneW;
      const outRow = y * targetW;

      for (let c = 0; c < cols; c++) {
        const ci = r * cols + c;
        const cIdx = ci * 3;
        const ch = charGrid[ci];
        const gBase = ch * cellW * cellH + py * cellW;
        const fr = frontRGB[cIdx];
        const fg = frontRGB[cIdx + 1];
        const fb = frontRGB[cIdx + 2];
        const br = backRGB[cIdx];
        const bg = backRGB[cIdx + 1];
        const bb = backRGB[cIdx + 2];
        const xBase = c * cellW;
        const maxPx = Math.min(cellW, drawW - xBase);

        for (let px = 0; px < maxPx; px++) {
          const x = xBase + px;
          const ink = atlas[gBase + px] / 255;
          const inv = 1 - ink;
          const lr = fr * ink + br * inv;
          const lg = fg * ink + bg * inv;
          const lb = fb * ink + bb * inv;

          const x0 = gx0Arr[x];
          const x1 = gx1Arr[x];
          const fx = gfxArr[x];
          const fx0 = 1 - fx;
          const i00 = (gr0 + x0) * 3;
          const i10 = (gr0 + x1) * 3;
          const i01 = (gr1 + x0) * 3;
          const i11 = (gr1 + x1) * 3;
          const w00 = gfy0 * fx0;
          const w10 = gfy0 * fx;
          const w01 = gfy * fx0;
          const w11 = gfy * fx;

          const glr = glow[i00] * w00 + glow[i10] * w10 + glow[i01] * w01 + glow[i11] * w11;
          const glg = glow[i00 + 1] * w00 + glow[i10 + 1] * w10 + glow[i01 + 1] * w01 + glow[i11 + 1] * w11;
          const glb = glow[i00 + 2] * w00 + glow[i10 + 2] * w10 + glow[i01 + 2] * w01 + glow[i11 + 2] * w11;

          const oIdx = (outRow + x) * 4;
          out[oIdx] = clamp(Math.max(glr, lr), 0, 1) * 255 + 0.5;
          out[oIdx + 1] = clamp(Math.max(glg, lg), 0, 1) * 255 + 0.5;
          out[oIdx + 2] = clamp(Math.max(glb, lb), 0, 1) * 255 + 0.5;
        }
      }
    }
  }

  return out;
}

// Render underlying pre-ASCII shaded scene + bloom (used for Shaded / Split view).
export function compositeShadedPixels(scene, glow, brightness, targetW, targetH) {
  const { sceneW, sceneH, image } = scene;
  const out = new Uint8ClampedArray(targetW * targetH * 4);
  for (let y = 0; y < targetH; y++) {
    const sy = clamp(((y + 0.5) * sceneH) / targetH - 0.5, 0, sceneH - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(sceneH - 1, y0 + 1);
    const fy = sy - y0;
    const fy0 = 1 - fy;
    const r0 = y0 * sceneW;
    const r1 = y1 * sceneW;
    const outRow = y * targetW;
    for (let x = 0; x < targetW; x++) {
      const sx = clamp(((x + 0.5) * sceneW) / targetW - 0.5, 0, sceneW - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(sceneW - 1, x0 + 1);
      const fx = sx - x0;
      const fx0 = 1 - fx;
      const i00 = (r0 + x0) * 3;
      const i10 = (r0 + x1) * 3;
      const i01 = (r1 + x0) * 3;
      const i11 = (r1 + x1) * 3;
      const w00 = fy0 * fx0;
      const w10 = fy0 * fx;
      const w01 = fy * fx0;
      const w11 = fy * fx;

      const sr = image[i00] * w00 + image[i10] * w10 + image[i01] * w01 + image[i11] * w11;
      const sg = image[i00 + 1] * w00 + image[i10 + 1] * w10 + image[i01 + 1] * w01 + image[i11 + 1] * w11;
      const sb = image[i00 + 2] * w00 + image[i10 + 2] * w10 + image[i01 + 2] * w01 + image[i11 + 2] * w11;
      const gr = glow[i00] * w00 + glow[i10] * w10 + glow[i01] * w01 + glow[i11] * w11;
      const gg = glow[i00 + 1] * w00 + glow[i10 + 1] * w10 + glow[i01 + 1] * w01 + glow[i11 + 1] * w11;
      const gb = glow[i00 + 2] * w00 + glow[i10 + 2] * w10 + glow[i01 + 2] * w01 + glow[i11 + 2] * w11;

      const [er, eg, eb] = exposeScalar(sr + 0.15 * gr, sg + 0.15 * gg, sb + 0.15 * gb, brightness * 0.92);
      const oIdx = (outRow + x) * 4;
      out[oIdx] = clamp(Math.max(gr * 0.72, er), 0, 1) * 255 + 0.5;
      out[oIdx + 1] = clamp(Math.max(gg * 0.72, eg), 0, 1) * 255 + 0.5;
      out[oIdx + 2] = clamp(Math.max(gb * 0.72, eb), 0, 1) * 255 + 0.5;
      out[oIdx + 3] = 255;
    }
  }
  return out;
}
