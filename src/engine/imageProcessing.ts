import type {
  BezierPoint,
  NormalizedRect,
  Point2D,
  RasterPayload,
  SelectionMaskPayload,
  VectorDocumentData,
  VectorPathEntity,
  VectorisationMethod,
} from "../types/vectorforge";

const imageCache = new Map<string, HTMLImageElement>();

export async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  if (imageCache.has(src)) {
    const cached = imageCache.get(src)!;
    if (cached.complete && cached.naturalWidth > 0) return cached;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function extractRegionDataUrl(
  rootSrc: string,
  bounds: NormalizedRect,
  maxDim = 720
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(rootSrc);
  const sx = Math.max(0, Math.floor(bounds.x * img.naturalWidth));
  const sy = Math.max(0, Math.floor(bounds.y * img.naturalHeight));
  const sw = Math.max(8, Math.floor(bounds.width * img.naturalWidth));
  const sh = Math.max(8, Math.floor(bounds.height * img.naturalHeight));

  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const tw = Math.max(8, Math.round(sw * scale));
  const th = Math.max(8, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
  return {
    dataUrl: canvas.toDataURL("image/png"),
    width: tw,
    height: th,
  };
}

export async function dataUrlToImageData(dataUrl: string, maxDim = 480): Promise<ImageData> {
  const img = await loadHtmlImage(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(8, Math.round(img.naturalWidth * scale));
  const h = Math.max(8, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export function imageDataToDataUrl(imgData: ImageData): string {
  const canvas = document.createElement("canvas");
  canvas.width = imgData.width;
  canvas.height = imgData.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}

export function computeHistogram(imgData: ImageData): RasterPayload["histogram"] {
  const bins = 32;
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const luma = new Array<number>(bins).fill(0);
  const data = imgData.data;
  const step = Math.max(1, Math.floor(data.length / (4 * 4000)));
  for (let i = 0; i < data.length; i += 4 * step) {
    if (data[i + 3] < 16) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = 0.299 * rv + 0.587 * gv + 0.114 * bv;
    r[Math.min(bins - 1, (rv * bins) >> 8)]++;
    g[Math.min(bins - 1, (gv * bins) >> 8)]++;
    b[Math.min(bins - 1, (bv * bins) >> 8)]++;
    luma[Math.min(bins - 1, (lv * bins) >> 8)]++;
  }
  const maxVal = Math.max(1, ...r, ...g, ...b, ...luma);
  return {
    r: r.map((v) => v / maxVal),
    g: g.map((v) => v / maxVal),
    b: b.map((v) => v / maxVal),
    luma: luma.map((v) => v / maxVal),
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function applyContrastBrightness(
  src: ImageData,
  contrast: number,
  brightness: number
): ImageData {
  const out = new ImageData(src.width, src.height);
  const s = src.data;
  const d = out.data;
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const bOffset = brightness * 1.6;
  for (let i = 0; i < s.length; i += 4) {
    d[i] = clampByte(factor * (s[i] - 128) + 128 + bOffset);
    d[i + 1] = clampByte(factor * (s[i + 1] - 128) + 128 + bOffset);
    d[i + 2] = clampByte(factor * (s[i + 2] - 128) + 128 + bOffset);
    d[i + 3] = s[i + 3];
  }
  return out;
}

export function applyLevelsGamma(
  src: ImageData,
  blackPoint: number,
  whitePoint: number,
  gamma: number
): ImageData {
  const out = new ImageData(src.width, src.height);
  const s = src.data;
  const d = out.data;
  const span = Math.max(1, whitePoint - blackPoint);
  const invGamma = 1 / Math.max(0.2, gamma);
  for (let i = 0; i < s.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const norm = Math.max(0, Math.min(1, (s[i + c] - blackPoint) / span));
      d[i + c] = clampByte(Math.pow(norm, invGamma) * 255);
    }
    d[i + 3] = s[i + 3];
  }
  return out;
}

export function applyBoxBlur(src: ImageData, radius: number): ImageData {
  const r = Math.max(0, Math.min(6, Math.round(radius)));
  if (r === 0) return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const { width: w, height: h, data: s } = src;
  const tmp = new Uint8ClampedArray(s.length);
  const out = new ImageData(w, h);
  const d = out.data;
  const win = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let kx = -r; kx <= r; kx++) {
        const px = Math.max(0, Math.min(w - 1, x + kx));
        const idx = (y * w + px) * 4;
        sr += s[idx];
        sg += s[idx + 1];
        sb += s[idx + 2];
        sa += s[idx + 3];
      }
      const o = (y * w + x) * 4;
      tmp[o] = sr / win;
      tmp[o + 1] = sg / win;
      tmp[o + 2] = sb / win;
      tmp[o + 3] = sa / win;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let ky = -r; ky <= r; ky++) {
        const py = Math.max(0, Math.min(h - 1, y + ky));
        const idx = (py * w + x) * 4;
        sr += tmp[idx];
        sg += tmp[idx + 1];
        sb += tmp[idx + 2];
        sa += tmp[idx + 3];
      }
      const o = (y * w + x) * 4;
      d[o] = sr / win;
      d[o + 1] = sg / win;
      d[o + 2] = sb / win;
      d[o + 3] = sa / win;
    }
  }
  return out;
}

export function applySharpen(src: ImageData, amount: number): ImageData {
  if (amount <= 0) return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const blurred = applyBoxBlur(src, 1);
  const out = new ImageData(src.width, src.height);
  const s = src.data;
  const b = blurred.data;
  const d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    d[i] = clampByte(s[i] + amount * (s[i] - b[i]));
    d[i + 1] = clampByte(s[i + 1] + amount * (s[i + 1] - b[i + 1]));
    d[i + 2] = clampByte(s[i + 2] + amount * (s[i + 2] - b[i + 2]));
    d[i + 3] = s[i + 3];
  }
  return out;
}

export function applyDenoise(src: ImageData, strength: number): ImageData {
  if (strength <= 0) return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const { width: w, height: h, data: s } = src;
  const out = new ImageData(w, h);
  const d = out.data;
  const threshold = strength * 18;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const cr = s[idx], cg = s[idx + 1], cb = s[idx + 2];
      let sr = 0, sg = 0, sb = 0, count = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const px = Math.max(0, Math.min(w - 1, x + kx));
          const py = Math.max(0, Math.min(h - 1, y + ky));
          const nIdx = (py * w + px) * 4;
          const dist = Math.abs(s[nIdx] - cr) + Math.abs(s[nIdx + 1] - cg) + Math.abs(s[nIdx + 2] - cb);
          if (dist < threshold * 2.5) {
            sr += s[nIdx];
            sg += s[nIdx + 1];
            sb += s[nIdx + 2];
            count++;
          }
        }
      }
      d[idx] = count ? sr / count : cr;
      d[idx + 1] = count ? sg / count : cg;
      d[idx + 2] = count ? sb / count : cb;
      d[idx + 3] = s[idx + 3];
    }
  }
  return out;
}

export function applyThreshold(src: ImageData, threshold: number, invert: boolean): ImageData {
  const out = new ImageData(src.width, src.height);
  const s = src.data;
  const d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    const l = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
    const pass = invert ? l <= threshold : l >= threshold;
    const val = pass ? 255 : 0;
    d[i] = val;
    d[i + 1] = val;
    d[i + 2] = val;
    d[i + 3] = s[i + 3];
  }
  return out;
}

export function applyColorQuantization(src: ImageData, colorsCount: number): ImageData {
  const k = Math.max(2, Math.min(16, Math.round(colorsCount)));
  const s = src.data;
  // Deterministic median-cut / uniform sampling + k-means (4 iterations)
  const samples: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor(s.length / (4 * 1200)));
  for (let i = 0; i < s.length; i += 4 * step) {
    if (s[i + 3] > 20) samples.push([s[i], s[i + 1], s[i + 2]]);
  }
  if (samples.length === 0) return new ImageData(new Uint8ClampedArray(s), src.width, src.height);

  // Initialize centroids spread across luminance
  samples.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const centroids: Array<[number, number, number]> = [];
  for (let i = 0; i < k; i++) {
    const idx = Math.min(samples.length - 1, Math.floor(((i + 0.5) / k) * samples.length));
    centroids.push([...samples[idx]]);
  }

  for (let iter = 0; iter < 5; iter++) {
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (const p of samples) {
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = p[0] - centroids[c][0];
        const dg = p[1] - centroids[c][1];
        const db = p[2] - centroids[c][2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      }
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      sums[best][3] += 1;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c][3] > 0) {
        centroids[c][0] = sums[c][0] / sums[c][3];
        centroids[c][1] = sums[c][1] / sums[c][3];
        centroids[c][2] = sums[c][2] / sums[c][3];
      }
    }
  }

  const out = new ImageData(src.width, src.height);
  const d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    if (s[i + 3] < 16) {
      d[i + 3] = 0;
      continue;
    }
    let best = 0;
    let bestDist = Infinity;
    for (let c = 0; c < k; c++) {
      const dr = s[i] - centroids[c][0];
      const dg = s[i + 1] - centroids[c][1];
      const db = s[i + 2] - centroids[c][2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    d[i] = Math.round(centroids[best][0]);
    d[i + 1] = Math.round(centroids[best][1]);
    d[i + 2] = Math.round(centroids[best][2]);
    d[i + 3] = s[i + 3];
  }
  return out;
}

export function applySobelEdgeDetect(src: ImageData, sensitivity: number): ImageData {
  const { width: w, height: h, data: s } = src;
  const out = new ImageData(w, h);
  const d = out.data;
  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    luma[i] = 0.299 * s[p] + 0.587 * s[p + 1] + 0.114 * s[p + 2];
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -luma[(y - 1) * w + (x - 1)] +
        luma[(y - 1) * w + (x + 1)] -
        2 * luma[y * w + (x - 1)] +
        2 * luma[y * w + (x + 1)] -
        luma[(y + 1) * w + (x - 1)] +
        luma[(y + 1) * w + (x + 1)];
      const gy =
        -luma[(y - 1) * w + (x - 1)] -
        2 * luma[(y - 1) * w + x] -
        luma[(y - 1) * w + (x + 1)] +
        luma[(y + 1) * w + (x - 1)] +
        2 * luma[(y + 1) * w + x] +
        luma[(y + 1) * w + (x + 1)];
      const mag = clampByte(Math.sqrt(gx * gx + gy * gy) * sensitivity);
      const o = (y * w + x) * 4;
      d[o] = mag;
      d[o + 1] = mag;
      d[o + 2] = mag;
      d[o + 3] = 255;
    }
  }
  return out;
}

export function applyBackgroundRemoval(src: ImageData, tolerance: number): ImageData {
  const { width: w, height: h, data: s } = src;
  const out = new ImageData(new Uint8ClampedArray(s), w, h);
  const d = out.data;
  // Sample corner pixels to estimate background color
  const corners = [
    0,
    (w - 1) * 4,
    ((h - 1) * w) * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let br = 0, bg = 0, bb = 0;
  for (const idx of corners) {
    br += s[idx];
    bg += s[idx + 1];
    bb += s[idx + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;

  const tolSq = tolerance * tolerance * 3;
  for (let i = 0; i < d.length; i += 4) {
    const dr = d[i] - br;
    const dg = d[i + 1] - bg;
    const db = d[i + 2] - bb;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq < tolSq) {
      d[i + 3] = 0;
    } else if (distSq < tolSq * 1.4) {
      d[i + 3] = Math.round(d[i + 3] * ((distSq - tolSq) / (tolSq * 0.4)));
    }
  }
  return out;
}

export function createSelectionMaskFromMagicWand(
  src: ImageData,
  seedXNorm: number,
  seedYNorm: number,
  tolerance: number
): SelectionMaskPayload {
  const { width: w, height: h, data: s } = src;
  const sx = Math.max(0, Math.min(w - 1, Math.floor(seedXNorm * w)));
  const sy = Math.max(0, Math.min(h - 1, Math.floor(seedYNorm * h)));
  const seedIdx = (sy * w + sx) * 4;
  const sr = s[seedIdx], sg = s[seedIdx + 1], sb = s[seedIdx + 2];

  const mask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * w + sx;
  mask[sy * w + sx] = 1;

  const tolSq = tolerance * tolerance * 3;
  let minX = sx, maxX = sx, minY = sy, maxY = sy, count = 0;

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    count++;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;

    const neighbors = [
      cx > 0 ? cur - 1 : -1,
      cx < w - 1 ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy < h - 1 ? cur + w : -1,
    ];
    for (const nb of neighbors) {
      if (nb >= 0 && !mask[nb]) {
        const p = nb * 4;
        const dr = s[p] - sr;
        const dg = s[p + 1] - sg;
        const db = s[p + 2] - sb;
        if (dr * dr + dg * dg + db * db <= tolSq) {
          mask[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
  }

  const out = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (mask[i]) {
      out.data[p] = 245;
      out.data[p + 1] = 158;
      out.data[p + 2] = 11;
      out.data[p + 3] = 180;
    } else {
      out.data[p] = s[p];
      out.data[p + 1] = s[p + 1];
      out.data[p + 2] = s[p + 2];
      out.data[p + 3] = 45;
    }
  }

  return {
    width: w,
    height: h,
    coveragePercent: Math.round((count / (w * h)) * 1000) / 10,
    previewDataUrl: imageDataToDataUrl(out),
    bounds: {
      x: minX / w,
      y: minY / h,
      width: Math.max(0.03, (maxX - minX + 1) / w),
      height: Math.max(0.03, (maxY - minY + 1) / h),
    },
  };
}

// ======================================================
// VECTORISATION & BEZIER GEOMETRY KERNEL
// ======================================================

function pointLineDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function rdpSimplify(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const dist = pointLineDist(pts[i], pts[0], pts[end]);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(pts.slice(0, index + 1), epsilon);
    const right = rdpSimplify(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

function polygonArea(pts: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

export function fitBezierPoints(
  pts: Point2D[],
  closed: boolean,
  smoothTension: number,
  prefix: string
): BezierPoint[] {
  if (pts.length === 0) return [];
  if (smoothTension <= 0.02 || pts.length < 3) {
    return pts.map((p, idx) => ({
      id: `${prefix}-pt-${idx}`,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      inHandle: null,
      outHandle: null,
      isCorner: true,
    }));
  }

  return pts.map((p, idx) => {
    const prev = idx === 0 ? (closed ? pts[pts.length - 1] : p) : pts[idx - 1];
    const next = idx === pts.length - 1 ? (closed ? pts[0] : p) : pts[idx + 1];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const dPrev = Math.hypot(p.x - prev.x, p.y - prev.y);
    const dNext = Math.hypot(next.x - p.x, next.y - p.y);
    const ux = tx / len;
    const uy = ty / len;

    return {
      id: `${prefix}-pt-${idx}`,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      inHandle:
        idx === 0 && !closed
          ? null
          : {
              x: Math.round(-ux * dPrev * smoothTension * 0.45 * 10) / 10,
              y: Math.round(-uy * dPrev * smoothTension * 0.45 * 10) / 10,
            },
      outHandle:
        idx === pts.length - 1 && !closed
          ? null
          : {
              x: Math.round(ux * dNext * smoothTension * 0.45 * 10) / 10,
              y: Math.round(uy * dNext * smoothTension * 0.45 * 10) / 10,
            },
      isCorner: false,
    };
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

// Trace outer contours from a binary grid using directed boundary edge walking
function extractBinaryContours(grid: Uint8Array, w: number, h: number): Point2D[][] {
  const contours: Point2D[][] = [];
  // Track horizontal/vertical boundary segments between filled and empty pixels
  const visited = new Set<string>();
  const isFilled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && grid[y * w + x] === 1;

  const dirs = [
    { dx: 1, dy: 0 }, // 0: right
    { dx: 0, dy: 1 }, // 1: down
    { dx: -1, dy: 0 }, // 2: left
    { dx: 0, dy: -1 }, // 3: up
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Top edge of a filled cell where cell above is empty
      if (isFilled(x, y) && !isFilled(x, y - 1)) {
        const startKey = `${x},${y},0`;
        if (visited.has(startKey)) continue;

        const pts: Point2D[] = [];
        let cx = x;
        let cy = y;
        let dir = 0;
        let safety = 0;

        while (safety++ < w * h * 2) {
          const edgeKey = `${cx},${cy},${dir}`;
          if (visited.has(edgeKey)) break;
          visited.add(edgeKey);
          pts.push({ x: cx, y: cy });

          // Advance corner
          const nx = cx + dirs[dir].dx;
          const ny = cy + dirs[dir].dy;

          // Turn priority: keep filled on right (clockwise outer contour)
          const leftDir = (dir + 3) % 4;
          const straightDir = dir;
          const rightDir = (dir + 1) % 4;

          const checkRightFill = (vx: number, vy: number, d: number) => {
            if (d === 0) return isFilled(vx, vy);
            if (d === 1) return isFilled(vx - 1, vy);
            if (d === 2) return isFilled(vx - 1, vy - 1);
            return isFilled(vx, vy - 1);
          };

          if (checkRightFill(nx, ny, leftDir)) {
            dir = leftDir;
          } else if (checkRightFill(nx, ny, straightDir)) {
            dir = straightDir;
          } else {
            dir = rightDir;
          }
          cx = nx;
          cy = ny;
          if (cx === x && cy === y && dir === 0) break;
        }

        if (pts.length >= 4) {
          contours.push(pts);
        }
      }
    }
  }
  return contours;
}

// Fast skeletonization for centreline / blueprint tracing
function traceCentrelinePaths(
  src: ImageData,
  scaleFactor: number,
  colorHex: string,
  minLength: number
): VectorPathEntity[] {
  const { width: w, height: h, data: s } = src;
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (s[p + 3] < 40) continue;
    const l = 0.299 * s[p] + 0.587 * s[p + 1] + 0.114 * s[p + 2];
    if (l < 140) bin[i] = 1;
  }

  // 2 passes of morphological erosion-guided thinning
  const work = new Uint8Array(bin);
  for (let pass = 0; pass < 2; pass++) {
    const toRemove: number[] = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (!work[idx]) continue;
        const p2 = work[(y - 1) * w + x];
        const p3 = work[(y - 1) * w + (x + 1)];
        const p4 = work[y * w + (x + 1)];
        const p5 = work[(y + 1) * w + (x + 1)];
        const p6 = work[(y + 1) * w + x];
        const p7 = work[(y + 1) * w + (x - 1)];
        const p8 = work[y * w + (x - 1)];
        const p9 = work[(y - 1) * w + (x - 1)];
        const neighbors = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (neighbors >= 2 && neighbors <= 6) {
          const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          let trans = 0;
          for (let k = 0; k < 8; k++) {
            if (seq[k] === 0 && seq[k + 1] === 1) trans++;
          }
          if (trans === 1) toRemove.push(idx);
        }
      }
    }
    for (const idx of toRemove) work[idx] = 0;
  }

  // Chain skeleton pixels into polylines
  const used = new Uint8Array(w * h);
  const paths: VectorPathEntity[] = [];
  let pathCounter = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const start = y * w + x;
      if (!work[start] || used[start]) continue;

      const chain: Point2D[] = [];
      let cx = x, cy = y;
      while (true) {
        used[cy * w + cx] = 1;
        chain.push({ x: cx * scaleFactor, y: cy * scaleFactor });
        let foundNext = false;
        for (let ky = -1; ky <= 1 && !foundNext; ky++) {
          for (let kx = -1; kx <= 1 && !foundNext; kx++) {
            if (kx === 0 && ky === 0) continue;
            const nx = cx + kx, ny = cy + ky;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
              const ni = ny * w + nx;
              if (work[ni] && !used[ni]) {
                cx = nx;
                cy = ny;
                foundNext = true;
              }
            }
          }
        }
        if (!foundNext) break;
      }

      if (chain.length >= minLength) {
        const simplified = rdpSimplify(chain, 1.8 * scaleFactor);
        const pts = fitBezierPoints(simplified, false, 0.45, `cl-${pathCounter}`);
        paths.push({
          id: `path-cl-${pathCounter++}`,
          name: `Stroke ${pathCounter}`,
          points: pts,
          closed: false,
          fill: "none",
          stroke: colorHex,
          strokeWidth: 1.75,
          opacity: 1,
          area: simplified.length * 4,
          visible: true,
        });
      }
    }
  }

  return paths.slice(0, 140);
}

export function traceVectorDocument(
  src: ImageData,
  method: VectorisationMethod,
  detail: number,
  targetWidth: number,
  targetHeight: number
): VectorDocumentData {
  // Downsample to fast tracing grid (~160px max) then project to targetWidth x targetHeight
  const traceMax = Math.min(200, Math.max(96, Math.round(90 + detail * 10)));
  const scale = Math.min(1, traceMax / Math.max(src.width, src.height));
  const tw = Math.max(16, Math.round(src.width * scale));
  const th = Math.max(16, Math.round(src.height * scale));

  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d")!.putImageData(src, 0, 0);

  const small = document.createElement("canvas");
  small.width = tw;
  small.height = th;
  const sCtx = small.getContext("2d")!;
  sCtx.drawImage(c, 0, 0, tw, th);
  const gridImg = sCtx.getImageData(0, 0, tw, th);

  const sx = targetWidth / tw;
  const sy = targetHeight / th;

  if (method === "centreline" || method === "blueprint") {
    const edgeData = method === "blueprint" ? applySobelEdgeDetect(gridImg, 1.5) : gridImg;
    // Invert blueprint edges so dark trace catches bright edges
    if (method === "blueprint") {
      for (let i = 0; i < edgeData.data.length; i += 4) {
        edgeData.data[i] = 255 - edgeData.data[i];
        edgeData.data[i + 1] = 255 - edgeData.data[i + 1];
        edgeData.data[i + 2] = 255 - edgeData.data[i + 2];
      }
    }
    const strokeHex = method === "blueprint" ? "#60A5FA" : "#E2E8F0";
    const paths = traceCentrelinePaths(edgeData, (sx + sy) / 2, strokeHex, 5);
    const totalAnchors = paths.reduce((acc, p) => acc + p.points.length, 0);
    return {
      width: targetWidth,
      height: targetHeight,
      paths,
      method,
      totalAnchors,
      complexityScore: paths.length * 2 + totalAnchors,
    };
  }

  // Quantize to palette for Outline, Polygon, Map, AI-Assisted
  const paletteCount = method === "map" ? 7 : method === "polygon" ? 5 : 6;
  const quantized = applyColorQuantization(gridImg, paletteCount);
  const d = quantized.data;

  // Group pixels by exact quantized hex
  const colorCounts = new Map<string, { r: number; g: number; b: number; count: number }>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) continue;
    const hex = rgbToHex(d[i], d[i + 1], d[i + 2]);
    const entry = colorCounts.get(hex);
    if (entry) entry.count++;
    else colorCounts.set(hex, { r: d[i], g: d[i + 1], b: d[i + 2], count: 1 });
  }

  // Sort colors from largest background-like layer to smallest detail foreground
  const sortedColors = [...colorCounts.entries()].sort((a, b) => b[1].count - a[1].count);

  const tension = method === "polygon" ? 0 : method === "map" ? 0.35 : 0.52;
  const epsilon = Math.max(0.7, (11 - detail) * 0.25);
  const paths: VectorPathEntity[] = [];
  let pathIdx = 0;

  // Skip the single dominant brightest background color if it covers > 38% and is near-white/parchment
  for (let ci = 0; ci < sortedColors.length; ci++) {
    const [hex, info] = sortedColors[ci];
    const luma = 0.299 * info.r + 0.587 * info.g + 0.114 * info.b;
    const coverage = info.count / (tw * th);
    if (ci === 0 && coverage > 0.34 && luma > 205) {
      continue;
    }

    const mask = new Uint8Array(tw * th);
    for (let i = 0; i < tw * th; i++) {
      const p = i * 4;
      if (d[p + 3] >= 40 && rgbToHex(d[p], d[p + 1], d[p + 2]) === hex) {
        mask[i] = 1;
      }
    }

    const contours = extractBinaryContours(mask, tw, th);
    for (const rawPts of contours) {
      const scaledPts = rawPts.map((pt) => ({ x: pt.x * sx, y: pt.y * sy }));
      const area = polygonArea(scaledPts);
      if (area < 28) continue;
      const simplified = rdpSimplify(scaledPts, epsilon * Math.max(sx, sy));
      if (simplified.length < 3) continue;
      const bezierPts = fitBezierPoints(simplified, true, tension, `p-${pathIdx}`);
      paths.push({
        id: `path-${pathIdx}`,
        name: `Region ${pathIdx + 1} (${hex})`,
        points: bezierPts,
        closed: true,
        fill: hex,
        stroke: method === "outline" ? hex : "none",
        strokeWidth: method === "outline" ? 0.6 : 0,
        opacity: 1,
        area: Math.round(area),
        visible: true,
      });
      pathIdx++;
      if (paths.length >= 160) break;
    }
    if (paths.length >= 160) break;
  }

  // Sort larger background shapes behind smaller foreground details
  paths.sort((a, b) => b.area - a.area);
  const totalAnchors = paths.reduce((acc, p) => acc + p.points.length, 0);

  return {
    width: targetWidth,
    height: targetHeight,
    paths,
    method,
    totalAnchors,
    complexityScore: paths.length * 2 + totalAnchors,
  };
}

export function simplifyVectorDocument(doc: VectorDocumentData, tolerance: number): VectorDocumentData {
  const nextPaths = doc.paths
    .map((p) => {
      const raw: Point2D[] = p.points.map((pt) => ({ x: pt.x, y: pt.y }));
      const simplified = rdpSimplify(raw, Math.max(0.2, tolerance));
      if (simplified.length < (p.closed ? 3 : 2)) return null;
      const tension = p.points.some((pt) => !pt.isCorner) ? 0.45 : 0;
      const pts = fitBezierPoints(simplified, p.closed, tension, p.id);
      return { ...p, points: pts };
    })
    .filter((p): p is VectorPathEntity => p !== null);

  return {
    ...doc,
    paths: nextPaths,
    totalAnchors: nextPaths.reduce((acc, p) => acc + p.points.length, 0),
    complexityScore: nextPaths.length * 2 + nextPaths.reduce((acc, p) => acc + p.points.length, 0),
  };
}

export function smoothVectorDocument(
  doc: VectorDocumentData,
  iterations: number,
  tension: number
): VectorDocumentData {
  if (iterations <= 0) return doc;
  const nextPaths = doc.paths.map((p) => {
    let pts: Point2D[] = p.points.map((pt) => ({ x: pt.x, y: pt.y }));
    for (let it = 0; it < Math.min(3, iterations); it++) {
      if (pts.length >= 3 && pts.length < 180) {
        const next: Point2D[] = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          if (!p.closed && i === pts.length - 1) {
            next.push(a);
            break;
          }
          next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
          next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
        }
        pts = next;
      }
    }
    return {
      ...p,
      points: fitBezierPoints(pts, p.closed, tension, p.id),
    };
  });
  return {
    ...doc,
    paths: nextPaths,
    totalAnchors: nextPaths.reduce((acc, p) => acc + p.points.length, 0),
  };
}

export function cleanupVectorDocument(doc: VectorDocumentData, minArea: number): VectorDocumentData {
  const nextPaths = doc.paths.filter((p) => p.area >= minArea);
  return {
    ...doc,
    paths: nextPaths,
    totalAnchors: nextPaths.reduce((acc, p) => acc + p.points.length, 0),
    complexityScore: nextPaths.length * 2 + nextPaths.reduce((acc, p) => acc + p.points.length, 0),
  };
}

export function offsetVectorDocument(doc: VectorDocumentData, offsetPx: number): VectorDocumentData {
  if (Math.abs(offsetPx) < 0.1) return doc;
  const nextPaths = doc.paths.map((p) => {
    const cx = p.points.reduce((s, pt) => s + pt.x, 0) / Math.max(1, p.points.length);
    const cy = p.points.reduce((s, pt) => s + pt.y, 0) / Math.max(1, p.points.length);
    const nextPts = p.points.map((pt) => {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return {
        ...pt,
        x: Math.round((pt.x + (dx / len) * offsetPx) * 10) / 10,
        y: Math.round((pt.y + (dy / len) * offsetPx) * 10) / 10,
      };
    });
    return { ...p, points: nextPts };
  });
  return { ...doc, paths: nextPaths };
}

export function bezierPointsToSvgPathD(points: BezierPoint[], closed: boolean): string {
  if (points.length === 0) return "";
  const segs: string[] = [`M ${points[0].x} ${points[0].y}`];
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    if (curr.outHandle || next.inHandle) {
      const c1x = Math.round((curr.x + (curr.outHandle?.x ?? 0)) * 10) / 10;
      const c1y = Math.round((curr.y + (curr.outHandle?.y ?? 0)) * 10) / 10;
      const c2x = Math.round((next.x + (next.inHandle?.x ?? 0)) * 10) / 10;
      const c2y = Math.round((next.y + (next.inHandle?.y ?? 0)) * 10) / 10;
      segs.push(`C ${c1x} ${c1y}, ${c2x} ${c2y}, ${next.x} ${next.y}`);
    } else {
      segs.push(`L ${next.x} ${next.y}`);
    }
  }
  if (closed) segs.push("Z");
  return segs.join(" ");
}

export function serializeVectorDocumentToSvg(
  doc: VectorDocumentData,
  strokeOnly = false,
  title = "VectorForge Export"
): string {
  const pathEls = doc.paths
    .filter((p) => p.visible)
    .map((p) => {
      const d = bezierPointsToSvgPathD(p.points, p.closed);
      const fill = strokeOnly ? "none" : p.fill;
      const stroke = strokeOnly ? (p.fill !== "none" ? p.fill : p.stroke) : p.stroke;
      const sw = strokeOnly ? Math.max(0.75, p.strokeWidth || 0.75) : p.strokeWidth;
      return `  <path id="${p.id}" data-name="${p.name.replace(/"/g, "")}" d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" opacity="${p.opacity}" />`;
    })
    .join("\n");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.width} ${doc.height}" width="${doc.width}" height="${doc.height}">`,
    `  <title>${title}</title>`,
    pathEls,
    `</svg>`,
  ].join("\n");
}
