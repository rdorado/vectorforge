import type {
  Point2D,
  VectorDocumentData,
  VectorPathEntity,
  VectorisationMethod,
} from "@shared/types/vectorforge";
import { applyColorQuantization, applySobelEdgeDetect } from "@features/raster/engine/rasterFilters";
import { fitBezierPoints, polygonArea, rdpSimplify } from "./bezierMath";

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function extractBinaryContours(grid: Uint8Array, w: number, h: number): Point2D[][] {
  const contours: Point2D[][] = [];
  const visited = new Set<string>();
  const isFilled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && grid[y * w + x] === 1;

  const dirs = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 },
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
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

          const nx = cx + dirs[dir].dx;
          const ny = cy + dirs[dir].dy;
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

  const paletteCount = method === "map" ? 7 : method === "polygon" ? 5 : 6;
  const quantized = applyColorQuantization(gridImg, paletteCount);
  const d = quantized.data;

  const colorCounts = new Map<string, { r: number; g: number; b: number; count: number }>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) continue;
    const hex = rgbToHex(d[i], d[i + 1], d[i + 2]);
    const entry = colorCounts.get(hex);
    if (entry) entry.count++;
    else colorCounts.set(hex, { r: d[i], g: d[i + 1], b: d[i + 2], count: 1 });
  }

  const sortedColors = [...colorCounts.entries()].sort((a, b) => b[1].count - a[1].count);
  const tension = method === "polygon" ? 0 : method === "map" ? 0.35 : 0.52;
  const epsilon = Math.max(0.7, (11 - detail) * 0.25);
  const paths: VectorPathEntity[] = [];
  let pathIdx = 0;

  for (let ci = 0; ci < sortedColors.length; ci++) {
    const [hex, info] = sortedColors[ci];
    const luma = 0.299 * info.r + 0.587 * info.g + 0.114 * info.b;
    const coverage = info.count / (tw * th);
    if (ci === 0 && coverage > 0.34 && luma > 205) continue;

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
      return { ...p, points: fitBezierPoints(simplified, p.closed, tension, p.id) };
    })
    .filter((p): p is VectorPathEntity => p !== null);

  const totalAnchors = nextPaths.reduce((acc, p) => acc + p.points.length, 0);
  return {
    ...doc,
    paths: nextPaths,
    totalAnchors,
    complexityScore: nextPaths.length * 2 + totalAnchors,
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
    return { ...p, points: fitBezierPoints(pts, p.closed, tension, p.id) };
  });
  return {
    ...doc,
    paths: nextPaths,
    totalAnchors: nextPaths.reduce((acc, p) => acc + p.points.length, 0),
  };
}

export function cleanupVectorDocument(doc: VectorDocumentData, minArea: number): VectorDocumentData {
  const nextPaths = doc.paths.filter((p) => p.area >= minArea);
  const totalAnchors = nextPaths.reduce((acc, p) => acc + p.points.length, 0);
  return {
    ...doc,
    paths: nextPaths,
    totalAnchors,
    complexityScore: nextPaths.length * 2 + totalAnchors,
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
