import React, { useRef, useState } from "react";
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
import type {
  ActiveCanvasTool,
  CanvasViewMode,
  GraphExecutionSnapshot,
  ImageNode,
  NormalizedRect,
  VectorDocumentData,
  VectorNode,
} from "../types/vectorforge";
import { bezierPointsToSvgPathD } from "../engine/imageProcessing";
import type { CompositionScope } from "./ProjectExplorer";

interface StudioCanvasProps {
  rootImageNode: ImageNode;
  selectedImageNode: ImageNode;
  imageNodes: Record<string, ImageNode>;
  vectorNodes: Record<string, VectorNode>;
  snapshots: Record<string, GraphExecutionSnapshot>;
  viewMode: CanvasViewMode;
  activeTool: ActiveCanvasTool;
  scope: CompositionScope;
  rootWidth: number;
  rootHeight: number;
  onChangeViewMode: (mode: CanvasViewMode) => void;
  onChangeTool: (tool: ActiveCanvasTool) => void;
  onSelectImageNode: (id: string) => void;
  onCreateRegionFromRect: (parentId: string, normRect: NormalizedRect) => void;
  onMagicWandClick: (nodeId: string, normX: number, normY: number) => void;
  onUpdateVectorDocument: (vectorNodeId: string, doc: VectorDocumentData) => void;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  rootImageNode,
  selectedImageNode,
  imageNodes,
  vectorNodes,
  snapshots,
  viewMode,
  activeTool,
  scope,
  rootWidth,
  rootHeight,
  onChangeViewMode,
  onChangeTool,
  onSelectImageNode,
  onCreateRegionFromRect,
  onMagicWandClick,
  onUpdateVectorDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Marquee crop box state (in canvas artwork pixel space)
  const [cropDrag, setCropDrag] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  // Bezier editor state
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<{
    pathId: string;
    pointIdx: number;
    kind: "anchor" | "in" | "out";
  } | null>(null);

  // Compute display frame dimensions
  const isCompositeOrSubtree = scope !== "single";
  const displayWidth = isCompositeOrSubtree ? rootWidth : Math.max(240, Math.round(rootWidth * selectedImageNode.bounds.width));
  const displayHeight = isCompositeOrSubtree ? rootHeight : Math.max(180, Math.round(rootHeight * selectedImageNode.bounds.height));

  // Normalize aspect ratio cleanly inside viewport
  const fitScale = Math.min(620 / displayWidth, 430 / displayHeight, 1.5);
  const stageW = Math.round(displayWidth * fitScale);
  const stageH = Math.round(displayHeight * fitScale);

  const selectedSnapshot = snapshots[selectedImageNode.id];
  const selectedVecNode = vectorNodes[selectedImageNode.vectorNodeId];
  const activeVecDoc = selectedVecNode?.document;

  // Gather subtree IDs if scope === 'subtree'
  const collectSubtreeIds = (id: string, acc: string[] = []): string[] => {
    acc.push(id);
    const n = imageNodes[id];
    if (n) {
      for (const cid of n.childrenIds) collectSubtreeIds(cid, acc);
    }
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
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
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
      const nx = Math.max(0, Math.min(1, pt.x / stageW));
      const ny = Math.max(0, Math.min(1, pt.y / stageH));
      onMagicWandClick(selectedImageNode.id, nx, ny);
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
              inHandle: {
                x: Math.round((docX - bp.x) * 10) / 10,
                y: Math.round((docY - bp.y) * 10) / 10,
              },
            };
          }
          return {
            ...bp,
            outHandle: {
              x: Math.round((docX - bp.x) * 10) / 10,
              y: Math.round((docY - bp.y) * 10) / 10,
            },
          };
        });
        return { ...p, points: nextPts };
      });

      onUpdateVectorDocument(selectedVecNode.id, { ...activeVecDoc, paths: nextPaths });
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
        const localRect: NormalizedRect = {
          x: x1 / stageW,
          y: y1 / stageH,
          width: w / stageW,
          height: h / stageH,
        };
        // Project into root artwork coordinates
        const parentBounds = isCompositeOrSubtree
          ? { x: 0, y: 0, width: 1, height: 1 }
          : selectedImageNode.bounds;
        const rootRect: NormalizedRect = {
          x: Math.max(0, Math.min(0.95, parentBounds.x + localRect.x * parentBounds.width)),
          y: Math.max(0, Math.min(0.95, parentBounds.y + localRect.y * parentBounds.height)),
          width: Math.max(0.05, Math.min(1, localRect.width * parentBounds.width)),
          height: Math.max(0.05, Math.min(1, localRect.height * parentBounds.height)),
        };
        onCreateRegionFromRect(selectedImageNode.id, rootRect);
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
    onUpdateVectorDocument(selectedVecNode.id, {
      ...activeVecDoc,
      paths: nextPaths,
      totalAnchors: nextPaths.reduce((s, p) => s + p.points.length, 0),
    });
  };

  const rasterUrl =
    selectedSnapshot?.finalRaster?.dataUrl || selectedImageNode.sourceImageUrl;

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#0E1014]">
      {/* Canvas Mode & Tool Bar */}
      <div className="h-10 shrink-0 border-b border-[#252A34] bg-[#13161C] px-3 flex items-center justify-between gap-4">
        {/* Left: Tools */}
        <div className="flex items-center gap-1">
          {(
            [
              { id: "select", label: "Pan / Select", icon: MousePointer2 },
              { id: "crop-region", label: "Subdivide Crop", icon: Scissors },
              { id: "bezier-edit", label: "Bezier Nodes", icon: Spline },
              { id: "magic-wand", label: "Magic Wand", icon: Wand2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTool(t.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-[#1E232D] hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}

          {activeTool === "bezier-edit" && selectedPointIdx !== null && (
            <button
              type="button"
              onClick={handleDeleteSelectedAnchor}
              className="ml-2 inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete Node</span>
            </button>
          )}
        </div>

        {/* Center: 4 Canvas Modes */}
        <div className="flex items-center gap-0.5 bg-[#0B0D11] p-0.5 rounded border border-[#222732]">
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
              onClick={() => onChangeViewMode(m.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === m.id
                  ? "bg-[#232936] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Right: Zoom Controls */}
        <div className="flex items-center gap-1.5 text-xs text-slate-300">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100))}
            className="p-1 hover:bg-[#1E232D] rounded text-slate-400 hover:text-white cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-center font-mono tabular-nums text-[11px]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.15) * 100) / 100))}
            className="p-1 hover:bg-[#1E232D] rounded text-slate-400 hover:text-white cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1 hover:bg-[#1E232D] rounded text-slate-400 hover:text-white cursor-pointer"
            title="Reset view"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Viewport */}
      <div
        ref={containerRef}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
        className={`flex-1 relative overflow-hidden flex items-center justify-center studio-grid-bg select-none ${
          activeTool === "crop-region" || activeTool === "magic-wand"
            ? "cursor-crosshair"
            : isPanning
            ? "cursor-grabbing"
            : activeTool === "select"
            ? "cursor-grab"
            : "cursor-default"
        }`}
      >
        <div
          id="vf-canvas-stage"
          onMouseDown={handleStageMouseDown}
          className="relative checkerboard-bg border border-[#2C3342] shadow-2xl"
          style={{
            width: stageW,
            height: stageH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
        >
          {/* Mode: Raster or Overlay or Composite */}
          {(viewMode === "raster" || viewMode === "overlay" || viewMode === "composite") && (
            <img
              src={isCompositeOrSubtree ? rootImageNode.sourceImageUrl : rasterUrl}
              alt={selectedImageNode.name}
              draggable={false}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              style={{
                opacity: viewMode === "overlay" ? 0.35 : viewMode === "composite" ? 0.25 : 1,
              }}
            />
          )}

          {/* Mode: Vector, Overlay, or Composite */}
          {(viewMode === "vector" || viewMode === "overlay" || viewMode === "composite") && (
            <>
              {isCompositeOrSubtree ? (
                visibleCompositionNodes.map((node) => {
                  const vec = vectorNodes[node.vectorNodeId];
                  if (!vec || !vec.document.paths.length) return null;
                  const bx = node.bounds.x * stageW;
                  const by = node.bounds.y * stageH;
                  const bw = node.bounds.width * stageW;
                  const bh = node.bounds.height * stageH;
                  return (
                    <svg
                      key={vec.id}
                      viewBox={`0 0 ${vec.document.width} ${vec.document.height}`}
                      preserveAspectRatio="none"
                      className="absolute pointer-events-none"
                      style={{
                        left: bx,
                        top: by,
                        width: bw,
                        height: bh,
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
                  <svg
                    viewBox={`0 0 ${activeVecDoc.width} ${activeVecDoc.height}`}
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full"
                  >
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
                            className={activeTool === "bezier-edit" ? "cursor-pointer" : ""}
                          />
                        );
                      })}

                    {/* Interactive Bezier Anchors & Tangent Handles */}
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
                                    <line
                                      x1={bp.x}
                                      y1={bp.y}
                                      x2={bp.x + bp.inHandle.x}
                                      y2={bp.y + bp.inHandle.y}
                                      stroke="#60A5FA"
                                      strokeWidth={0.9}
                                    />
                                    <circle
                                      cx={bp.x + bp.inHandle.x}
                                      cy={bp.y + bp.inHandle.y}
                                      r={2.8}
                                      fill="#60A5FA"
                                      className="cursor-move"
                                      onMouseDown={(e) => {
                                        e.stopPropagation();
                                        setDraggingHandle({
                                          pathId: p.id,
                                          pointIdx: idx,
                                          kind: "in",
                                        });
                                      }}
                                    />
                                  </>
                                )}
                                {isPtSel && bp.outHandle && (
                                  <>
                                    <line
                                      x1={bp.x}
                                      y1={bp.y}
                                      x2={bp.x + bp.outHandle.x}
                                      y2={bp.y + bp.outHandle.y}
                                      stroke="#60A5FA"
                                      strokeWidth={0.9}
                                    />
                                    <circle
                                      cx={bp.x + bp.outHandle.x}
                                      cy={bp.y + bp.outHandle.y}
                                      r={2.8}
                                      fill="#60A5FA"
                                      className="cursor-move"
                                      onMouseDown={(e) => {
                                        e.stopPropagation();
                                        setDraggingHandle({
                                          pathId: p.id,
                                          pointIdx: idx,
                                          kind: "out",
                                        });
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
                                  className="cursor-move"
                                  onMouseDown={(e) => {
                                    e.stopPropagation();
                                    setSelectedPointIdx(idx);
                                    setDraggingHandle({
                                      pathId: p.id,
                                      pointIdx: idx,
                                      kind: "anchor",
                                    });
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

          {/* Selection Mask Overlay if Magic Wand ran */}
          {selectedSnapshot?.finalMask && activeTool === "magic-wand" && (
            <img
              src={selectedSnapshot.finalMask.previewDataUrl}
              alt="Selection mask"
              className="absolute inset-0 w-full h-full object-fill pointer-events-none opacity-75"
            />
          )}

          {/* Region Bounding Boxes in Composite / Subtree */}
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
                        onSelectImageNode(n.id);
                      }
                    }}
                    className={`absolute border transition-colors ${
                      isSel
                        ? "border-blue-400 bg-blue-500/10"
                        : "border-slate-400/40 hover:border-blue-300/70"
                    } ${activeTool === "select" ? "pointer-events-auto cursor-pointer" : "pointer-events-none"}`}
                    style={{
                      left: `${n.bounds.x * 100}%`,
                      top: `${n.bounds.y * 100}%`,
                      width: `${n.bounds.width * 100}%`,
                      height: `${n.bounds.height * 100}%`,
                    }}
                  >
                    <span className="inline-block px-1 py-0.5 text-[10px] font-medium bg-[#0F1115]/85 text-slate-200 border-b border-r border-[#2B3240]">
                      {n.name}
                    </span>
                  </div>
                );
              })}

          {/* Active Subdivide Marquee Rectangle */}
          {cropDrag && (
            <div
              className="absolute border border-dashed border-amber-400 bg-amber-400/10 pointer-events-none"
              style={{
                left: Math.min(cropDrag.startX, cropDrag.currX),
                top: Math.min(cropDrag.startY, cropDrag.currY),
                width: Math.abs(cropDrag.currX - cropDrag.startX),
                height: Math.abs(cropDrag.currY - cropDrag.startY),
              }}
            />
          )}
        </div>

        {/* Subtle Viewport Info Footer */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between pointer-events-none text-[11px] text-slate-400 font-mono tabular-nums">
          <div className="bg-[#13161C]/90 border border-[#252A34] px-2.5 py-1 rounded flex items-center gap-2">
            <span className="text-slate-200 font-sans font-medium">{selectedImageNode.name}</span>
            <span>·</span>
            <span>
              {displayWidth}×{displayHeight}px
            </span>
            {activeVecDoc && (
              <>
                <span>·</span>
                <span>{activeVecDoc.paths.length} paths</span>
                <span>·</span>
                <span>{activeVecDoc.totalAnchors} anchors</span>
              </>
            )}
          </div>
          <div className="bg-[#13161C]/90 border border-[#252A34] px-2.5 py-1 rounded font-sans text-slate-400 flex items-center gap-1.5">
            <Hand className="w-3 h-3" />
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
