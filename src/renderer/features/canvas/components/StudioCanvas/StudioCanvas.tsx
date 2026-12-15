import React, { useState } from "react";
import {
  Hand,
  Maximize2,
  MousePointer2,
  Scissors,
  Spline,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ImageNode, NormalizedRect } from "@shared/types/vectorforge";
import { bezierPointsToSvgPathD } from "@features/vector/engine/svgSerializer";
import { useProjectStore } from "@stores/useProjectStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import styles from "./StudioCanvas.module.css";

export const StudioCanvas: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const snapshots = useProjectStore((s) => s.snapshots);
  const createChildRegion = useProjectStore((s) => s.createChildRegion);
  const triggerMagicWand = useProjectStore((s) => s.triggerMagicWand);
  const updateVectorDocument = useProjectStore((s) => s.updateVectorDocument);

  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const setSelectedImageNodeId = useWorkspaceStore((s) => s.setSelectedImageNodeId);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const setViewMode = useWorkspaceStore((s) => s.setViewMode);
  const activeTool = useWorkspaceStore((s) => s.activeTool);
  const setActiveTool = useWorkspaceStore((s) => s.setActiveTool);
  const scope = useWorkspaceStore((s) => s.scope);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  const [cropDrag, setCropDrag] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<{
    pathId: string;
    pointIdx: number;
    kind: "anchor" | "in" | "out";
  } | null>(null);

  if (!project) return null;

  const { imageNodes, vectorNodes, rootImageNodeId, rootWidth, rootHeight } = project;
  const rootImageNode = imageNodes[rootImageNodeId];
  const selectedImageNode = imageNodes[selectedImageNodeId] || rootImageNode;
  const selectedSnapshot = snapshots[selectedImageNode.id];
  const selectedVecNode = vectorNodes[selectedImageNode.vectorNodeId];
  const activeVecDoc = selectedVecNode?.document;

  const isCompositeOrSubtree = scope !== "single";
  const displayWidth = isCompositeOrSubtree
    ? rootWidth
    : Math.max(240, Math.round(rootWidth * selectedImageNode.bounds.width));
  const displayHeight = isCompositeOrSubtree
    ? rootHeight
    : Math.max(180, Math.round(rootHeight * selectedImageNode.bounds.height));

  const fitScale = Math.min(620 / displayWidth, 430 / displayHeight, 1.5);
  const stageW = Math.round(displayWidth * fitScale);
  const stageH = Math.round(displayHeight * fitScale);

  const collectSubtreeIds = (id: string, acc: string[] = []): string[] => {
    acc.push(id);
    const n = imageNodes[id];
    if (n) for (const cid of n.childrenIds) collectSubtreeIds(cid, acc);
    return acc;
  };

  const visibleCompositionNodes: ImageNode[] =
    scope === "composite"
      ? Object.values(imageNodes).filter((n) => n.visible && n.id !== rootImageNode.id)
      : scope === "subtree"
      ? collectSubtreeIds(selectedImageNode.id)
          .map((id) => imageNodes[id])
          .filter((n): n is ImageNode => Boolean(n && n.visible))
      : [selectedImageNode];

  const getStageCoords = (clientX: number, clientY: number) => {
    const el = document.getElementById("vf-canvas-stage");
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom };
  };

  const handleStageMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || (activeTool === "select" && e.altKey)) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      return;
    }

    const pt = getStageCoords(e.clientX, e.clientY);

    if (activeTool === "crop-region") {
      setCropDrag({ startX: pt.x, startY: pt.y, currX: pt.x, currY: pt.y });
      return;
    }

    if (activeTool === "magic-wand") {
      triggerMagicWand(
        selectedImageNode.id,
        Math.max(0, Math.min(1, pt.x / stageW)),
        Math.max(0, Math.min(1, pt.y / stageH))
      );
      return;
    }

    if (activeTool === "select") {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
      return;
    }

    const pt = getStageCoords(e.clientX, e.clientY);
    if (cropDrag) {
      setCropDrag({ ...cropDrag, currX: pt.x, currY: pt.y });
      return;
    }

    if (draggingHandle && activeVecDoc && selectedVecNode) {
      const docX = (pt.x / stageW) * activeVecDoc.width;
      const docY = (pt.y / stageH) * activeVecDoc.height;

      const nextPaths = activeVecDoc.paths.map((p) => {
        if (p.id !== draggingHandle.pathId) return p;
        const nextPts = p.points.map((bp, idx) => {
          if (idx !== draggingHandle.pointIdx) return bp;
          if (draggingHandle.kind === "anchor") {
            return { ...bp, x: Math.round(docX * 10) / 10, y: Math.round(docY * 10) / 10 };
          }
          if (draggingHandle.kind === "in") {
            return {
              ...bp,
              inHandle: { x: Math.round((docX - bp.x) * 10) / 10, y: Math.round((docY - bp.y) * 10) / 10 },
            };
          }
          return {
            ...bp,
            outHandle: { x: Math.round((docX - bp.x) * 10) / 10, y: Math.round((docY - bp.y) * 10) / 10 },
          };
        });
        return { ...p, points: nextPts };
      });

      updateVectorDocument(selectedVecNode.id, { ...activeVecDoc, paths: nextPaths });
    }
  };

  const handleStageMouseUp = () => {
    setIsPanning(false);
    setDraggingHandle(null);

    if (cropDrag) {
      const x1 = Math.max(0, Math.min(cropDrag.startX, cropDrag.currX));
      const y1 = Math.max(0, Math.min(cropDrag.startY, cropDrag.currY));
      const x2 = Math.min(stageW, Math.max(cropDrag.startX, cropDrag.currX));
      const y2 = Math.min(stageH, Math.max(cropDrag.startY, cropDrag.currY));
      const w = x2 - x1;
      const h = y2 - y1;

      if (w > 16 && h > 16) {
        const localRect: NormalizedRect = { x: x1 / stageW, y: y1 / stageH, width: w / stageW, height: h / stageH };
        const parentBounds = isCompositeOrSubtree ? { x: 0, y: 0, width: 1, height: 1 } : selectedImageNode.bounds;
        const rootRect: NormalizedRect = {
          x: Math.max(0, Math.min(0.95, parentBounds.x + localRect.x * parentBounds.width)),
          y: Math.max(0, Math.min(0.95, parentBounds.y + localRect.y * parentBounds.height)),
          width: Math.max(0.05, Math.min(1, localRect.width * parentBounds.width)),
          height: Math.max(0.05, Math.min(1, localRect.height * parentBounds.height)),
        };
        void createChildRegion(selectedImageNode.id, rootRect);
      }
      setCropDrag(null);
    }
  };

  const handleDeleteSelectedAnchor = () => {
    if (!activeVecDoc || !selectedVecNode || !selectedPathId || selectedPointIdx === null) return;
    const nextPaths = activeVecDoc.paths
      .map((p) => {
        if (p.id !== selectedPathId) return p;
        const filtered = p.points.filter((_, idx) => idx !== selectedPointIdx);
        if (filtered.length < (p.closed ? 3 : 2)) return null;
        return { ...p, points: filtered };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    setSelectedPointIdx(null);
    updateVectorDocument(selectedVecNode.id, {
      ...activeVecDoc,
      paths: nextPaths,
      totalAnchors: nextPaths.reduce((s, p) => s + p.points.length, 0),
    });
  };

  const rasterUrl = selectedSnapshot?.finalRaster?.dataUrl || selectedImageNode.sourceImageUrl;
  const cursorClass =
    activeTool === "crop-region" || activeTool === "magic-wand"
      ? styles.cursorCrosshair
      : isPanning
      ? styles.cursorGrabbing
      : activeTool === "select"
      ? styles.cursorGrab
      : "";

  return (
    <section className={styles.canvasSection}>
      <div className={styles.toolbar}>
        <div className={styles.toolGroup}>
          {(
            [
              { id: "select", label: "Pan / Select", icon: MousePointer2 },
              { id: "crop-region", label: "Subdivide Crop", icon: Scissors },
              { id: "bezier-edit", label: "Bezier Nodes", icon: Spline },
              { id: "magic-wand", label: "Magic Wand", icon: Wand2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTool(t.id)}
                className={`${styles.toolBtn} ${activeTool === t.id ? styles.toolBtnActive : ""}`}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}

          {activeTool === "bezier-edit" && selectedPointIdx !== null && (
            <button type="button" onClick={handleDeleteSelectedAnchor} className={styles.deleteAnchorBtn}>
              <Trash2 size={12} />
              <span>Delete Node</span>
            </button>
          )}
        </div>

        <div className={styles.modeGroup}>
          {(
            [
              { id: "raster", label: "Raster" },
              { id: "vector", label: "Vector" },
              { id: "overlay", label: "Overlay" },
              { id: "composite", label: "Composite" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`${styles.modeBtn} ${viewMode === m.id ? styles.modeBtnActive : ""}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className={styles.zoomGroup}>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100))}
            className={styles.zoomBtn}
            aria-label="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.15) * 100) / 100))}
            className={styles.zoomBtn}
            aria-label="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className={styles.zoomBtn}
            title="Reset view"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      <div
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
        className={`${styles.viewport} studio-grid-bg ${cursorClass}`}
      >
        <div
          id="vf-canvas-stage"
          onMouseDown={handleStageMouseDown}
          className={`${styles.stage} checkerboard-bg`}
          style={{
            width: stageW,
            height: stageH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          {(viewMode === "raster" || viewMode === "overlay" || viewMode === "composite") && (
            <img
              src={isCompositeOrSubtree ? rootImageNode.sourceImageUrl : rasterUrl}
              alt={selectedImageNode.name}
              draggable={false}
              className={styles.stageImg}
              style={{ opacity: viewMode === "overlay" ? 0.35 : viewMode === "composite" ? 0.25 : 1 }}
            />
          )}

          {(viewMode === "vector" || viewMode === "overlay" || viewMode === "composite") && (
            <>
              {isCompositeOrSubtree ? (
                visibleCompositionNodes.map((node) => {
                  const vec = vectorNodes[node.vectorNodeId];
                  if (!vec || !vec.document.paths.length) return null;
                  return (
                    <svg
                      key={vec.id}
                      viewBox={`0 0 ${vec.document.width} ${vec.document.height}`}
                      preserveAspectRatio="none"
                      className={styles.compositeSvg}
                      style={{
                        left: node.bounds.x * stageW,
                        top: node.bounds.y * stageH,
                        width: node.bounds.width * stageW,
                        height: node.bounds.height * stageH,
                        opacity: node.opacity,
                      }}
                    >
                      {vec.document.paths
                        .filter((p) => p.visible)
                        .map((p) => (
                          <path
                            key={p.id}
                            d={bezierPointsToSvgPathD(p.points, p.closed)}
                            fill={p.fill}
                            stroke={p.stroke}
                            strokeWidth={p.strokeWidth}
                            opacity={p.opacity}
                          />
                        ))}
                    </svg>
                  );
                })
              ) : (
                activeVecDoc && (
                  <svg viewBox={`0 0 ${activeVecDoc.width} ${activeVecDoc.height}`} preserveAspectRatio="none" className={styles.stageSvg}>
                    {activeVecDoc.paths
                      .filter((p) => p.visible)
                      .map((p) => {
                        const isPathSel = p.id === selectedPathId;
                        return (
                          <path
                            key={p.id}
                            d={bezierPointsToSvgPathD(p.points, p.closed)}
                            fill={p.fill}
                            stroke={
                              isPathSel && activeTool === "bezier-edit"
                                ? "#3B82F6"
                                : viewMode === "overlay"
                                ? "#34D399"
                                : p.stroke
                            }
                            strokeWidth={
                              isPathSel && activeTool === "bezier-edit"
                                ? 1.8
                                : viewMode === "overlay"
                                ? Math.max(1, p.strokeWidth)
                                : p.strokeWidth
                            }
                            opacity={viewMode === "overlay" ? 0.88 : p.opacity}
                            onClick={(e) => {
                              if (activeTool === "bezier-edit") {
                                e.stopPropagation();
                                setSelectedPathId(p.id);
                                setSelectedPointIdx(null);
                              }
                            }}
                            style={{ cursor: activeTool === "bezier-edit" ? "pointer" : "default" }}
                          />
                        );
                      })}

                    {activeTool === "bezier-edit" &&
                      activeVecDoc.paths
                        .filter((p) => p.id === selectedPathId)
                        .map((p) =>
                          p.points.map((bp, idx) => {
                            const isPtSel = idx === selectedPointIdx;
                            return (
                              <g key={bp.id}>
                                {isPtSel && bp.inHandle && (
                                  <>
                                    <line x1={bp.x} y1={bp.y} x2={bp.x + bp.inHandle.x} y2={bp.y + bp.inHandle.y} stroke="#60A5FA" strokeWidth={0.9} />
                                    <circle
                                      cx={bp.x + bp.inHandle.x}
                                      cy={bp.y + bp.inHandle.y}
                                      r={2.8}
                                      fill="#60A5FA"
                                      style={{ cursor: "move" }}
                                      onMouseDown={(e) => {
                                        e.stopPropagation();
                                        setDraggingHandle({ pathId: p.id, pointIdx: idx, kind: "in" });
                                      }}
                                    />
                                  </>
                                )}
                                {isPtSel && bp.outHandle && (
                                  <>
                                    <line x1={bp.x} y1={bp.y} x2={bp.x + bp.outHandle.x} y2={bp.y + bp.outHandle.y} stroke="#60A5FA" strokeWidth={0.9} />
                                    <circle
                                      cx={bp.x + bp.outHandle.x}
                                      cy={bp.y + bp.outHandle.y}
                                      r={2.8}
                                      fill="#60A5FA"
                                      style={{ cursor: "move" }}
                                      onMouseDown={(e) => {
                                        e.stopPropagation();
                                        setDraggingHandle({ pathId: p.id, pointIdx: idx, kind: "out" });
                                      }}
                                    />
                                  </>
                                )}
                                <rect
                                  x={bp.x - 3}
                                  y={bp.y - 3}
                                  width={6}
                                  height={6}
                                  fill={isPtSel ? "#F59E0B" : "#FFFFFF"}
                                  stroke="#1E293B"
                                  strokeWidth={1}
                                  style={{ cursor: "move" }}
                                  onMouseDown={(e) => {
                                    e.stopPropagation();
                                    setSelectedPointIdx(idx);
                                    setDraggingHandle({ pathId: p.id, pointIdx: idx, kind: "anchor" });
                                  }}
                                />
                              </g>
                            );
                          })
                        )}
                  </svg>
                )
              )}
            </>
          )}

          {selectedSnapshot?.finalMask && activeTool === "magic-wand" && (
            <img src={selectedSnapshot.finalMask.previewDataUrl} alt="Selection mask" className={styles.maskOverlay} />
          )}

          {isCompositeOrSubtree &&
            Object.values(imageNodes)
              .filter((n) => n.visible && n.id !== rootImageNode.id)
              .map((n) => {
                const isSel = n.id === selectedImageNode.id;
                return (
                  <div
                    key={n.id}
                    onClick={(e) => {
                      if (activeTool === "select") {
                        e.stopPropagation();
                        setSelectedImageNodeId(n.id);
                      }
                    }}
                    className={`${styles.regionBox} ${activeTool === "select" ? styles.regionBoxSelectable : ""} ${isSel ? styles.regionBoxSelected : ""}`}
                    style={{
                      left: `${n.bounds.x * 100}%`,
                      top: `${n.bounds.y * 100}%`,
                      width: `${n.bounds.width * 100}%`,
                      height: `${n.bounds.height * 100}%`,
                    }}
                  >
                    <span className={styles.regionLabel}>{n.name}</span>
                  </div>
                );
              })}

          {cropDrag && (
            <div
              className={styles.cropMarquee}
              style={{
                left: Math.min(cropDrag.startX, cropDrag.currX),
                top: Math.min(cropDrag.startY, cropDrag.currY),
                width: Math.abs(cropDrag.currX - cropDrag.startX),
                height: Math.abs(cropDrag.currY - cropDrag.startY),
              }}
            />
          )}
        </div>

        <div className={styles.hudRow}>
          <div className={`${styles.hudPill} ${styles.hudMono}`}>
            <span className={styles.hudName}>{selectedImageNode.name}</span>
            <span>·</span>
            <span>{displayWidth}×{displayHeight}px</span>
            {activeVecDoc && (
              <>
                <span>·</span>
                <span>{activeVecDoc.paths.length} paths</span>
                <span>·</span>
                <span>{activeVecDoc.totalAnchors} anchors</span>
              </>
            )}
          </div>
          <div className={styles.hudPill}>
            <Hand size={12} />
            <span>
              {activeTool === "crop-region"
                ? "Drag on canvas to create child region"
                : activeTool === "bezier-edit"
                ? "Click a vector path to edit Bezier anchors & handles"
                : activeTool === "magic-wand"
                ? "Click a color region to generate SelectionMask"
                : "Drag canvas to pan · Click bounding boxes to focus region"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
