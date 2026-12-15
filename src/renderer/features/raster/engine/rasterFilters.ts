import type { NormalizedRect, RasterPayload, SelectionMaskPayload } from "@shared/types/vectorforge";

const imageCache = new Map<string, HTMLImageElement>();

export async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  if (imageCache.has(src)) {
    const cached = imageCache.get(src)!;
    if (cached.complete && cached.naturalWidth > 0) return cached;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.startsWith("http://") || src.startsWith("https://")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load image resource: ${src.slice(0, 96)}`));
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
  return { dataUrl: canvas.toDataURL("image/png"), width: tw, height: th };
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
  const samples: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor(s.length / (4 * 1200)));
  for (let i = 0; i < s.length; i += 4 * step) {
    if (s[i + 3] > 20) samples.push([s[i], s[i + 1], s[i + 2]]);
  }
  if (samples.length === 0) return new ImageData(new Uint8ClampedArray(s), src.width, src.height);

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
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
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
