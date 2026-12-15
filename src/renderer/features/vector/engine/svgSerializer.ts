import type { BezierPoint, VectorDocumentData } from "@shared/types/vectorforge";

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
