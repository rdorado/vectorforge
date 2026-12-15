import type { BezierPoint, Point2D } from "@shared/types/vectorforge";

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

export function polygonArea(pts: Point2D[]): number {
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
