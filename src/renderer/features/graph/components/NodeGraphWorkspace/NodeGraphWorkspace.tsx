import React, { useRef, useState } from "react";
import { Copy, EyeOff, Play, Plus, Power, Trash2, X } from "lucide-react";
import type { DataType, GraphNode } from "@shared/types/vectorforge";
import { DATA_TYPE_COLORS } from "@shared/types/vectorforge";
import { canConnectPorts } from "@features/plugins/services/pluginRegistry";
import { useProjectStore } from "@stores/useProjectStore";
import { usePluginStore } from "@stores/usePluginStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { Button } from "@shared/components/Button/Button";
import styles from "./NodeGraphWorkspace.module.css";

const NODE_WIDTH = 178;

export const NodeGraphWorkspace: React.FC = () => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 16, y: 12 });
  const [panDrag, setPanDrag] = useState<{ startX: number; startY: number } | null>(null);
  const [nodeDrag, setNodeDrag] = useState<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);
  const [wireDrag, setWireDrag] = useState<{
    sourceNodeId: string;
    sourcePortId: string;
    dataType: DataType;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");

  const project = useProjectStore((s) => s.project);
  const snapshots = useProjectStore((s) => s.snapshots);
  const moveGraphNode = useProjectStore((s) => s.moveGraphNode);
  const addGraphNode = useProjectStore((s) => s.addGraphNode);
  const toggleDisableGraphNode = useProjectStore((s) => s.toggleDisableGraphNode);
  const duplicateGraphNode = useProjectStore((s) => s.duplicateGraphNode);
  const deleteGraphNode = useProjectStore((s) => s.deleteGraphNode);
  const connectEdge = useProjectStore((s) => s.connectEdge);
  const deleteEdge = useProjectStore((s) => s.deleteEdge);
  const runGraphForNode = useProjectStore((s) => s.runGraphForNode);

  const plugins = usePluginStore((s) => s.plugins);
  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const selectedGraphNodeId = useWorkspaceStore((s) => s.selectedGraphNodeId);
  const setSelectedGraphNodeId = useWorkspaceStore((s) => s.setSelectedGraphNodeId);

  if (!project) return null;

  const imageNode = project.imageNodes[selectedImageNodeId] || project.imageNodes[project.rootImageNodeId];
  const graph = imageNode.graph;
  const snapshot = snapshots[imageNode.id];

  const getPortCoords = (node: GraphNode, portIndex: number, isOutput: boolean) => ({
    x: node.position.x + (isOutput ? NODE_WIDTH : 0),
    y: node.position.y + 40 + portIndex * 20,
  });

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.target === canvasRef.current) {
      setPanDrag({ startX: e.clientX - pan.x, startY: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (panDrag) {
      setPan({ x: e.clientX - panDrag.startX, y: e.clientY - panDrag.startY });
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const gx = e.clientX - rect.left - pan.x;
    const gy = e.clientY - rect.top - pan.y;

    if (nodeDrag) {
      moveGraphNode(imageNode.id, nodeDrag.nodeId, Math.max(0, Math.round(gx - nodeDrag.offsetX)), Math.max(0, Math.round(gy - nodeDrag.offsetY)));
      return;
    }
    if (wireDrag) setWireDrag({ ...wireDrag, currX: gx, currY: gy });
  };

  const handleMouseUp = () => {
    setPanDrag(null);
    setNodeDrag(null);
    setWireDrag(null);
  };

  const enabledPlugins = Object.values(plugins).filter(
    (p) =>
      p.enabled &&
      p.compatible &&
      p.id !== "raster.input" &&
      (p.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
        p.category.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.title}>Processing Graph</span>
          <span className={styles.dim}>·</span>
          <span className={styles.dim}>{imageNode.name}</span>
          <span className={styles.dim}>·</span>
          <span className={styles.monoMetrics}>
            {graph.nodes.length} nodes · {graph.edges.length} edges
            {snapshot ? ` · ${snapshot.totalDurationMs}ms` : ""}
          </span>
        </div>

        <div className={styles.headerActions}>
          <Button variant="secondary" onClick={() => setShowAddMenu((v) => !v)}>
            <Plus size={13} />
            <span>Add Node</span>
          </Button>
          <Button variant="vector" onClick={() => void runGraphForNode(imageNode.id)}>
            <Play size={12} />
            <span>Execute Graph</span>
          </Button>

          {showAddMenu && (
            <div className={styles.addMenu}>
              <div className={styles.addMenuHeader}>
                <input
                  autoFocus
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter installed plugins…"
                  className={styles.searchInput}
                />
                <button type="button" onClick={() => setShowAddMenu(false)} className={styles.nodeActionBtn}>
                  <X size={14} />
                </button>
              </div>
              <div className={styles.addMenuList}>
                {enabledPlugins.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      addGraphNode(imageNode.id, pl.id);
                      setShowAddMenu(false);
                      setSearchFilter("");
                    }}
                    className={styles.addMenuItem}
                  >
                    <div className={styles.addMenuItemTop}>
                      <span>{pl.name}</span>
                      <span className={styles.monoMetrics}>{pl.category}</span>
                    </div>
                    <p className={styles.addMenuItemDesc}>{pl.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`${styles.graphViewport} studio-grid-bg`}
      >
        <div className={styles.graphLayer} style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
          <svg className={styles.wiresSvg}>
            {graph.edges.map((edge) => {
              const srcNode = graph.nodes.find((n) => n.id === edge.sourceNodeId);
              const dstNode = graph.nodes.find((n) => n.id === edge.targetNodeId);
              if (!srcNode || !dstNode) return null;
              const srcPlugin = plugins[srcNode.pluginId];
              const dstPlugin = plugins[dstNode.pluginId];
              const srcIdx = Math.max(0, srcPlugin?.outputs.findIndex((o) => o.id === edge.sourcePortId) ?? 0);
              const dstIdx = Math.max(0, dstPlugin?.inputs.findIndex((i) => i.id === edge.targetPortId) ?? 0);
              const p1 = getPortCoords(srcNode, srcIdx, true);
              const p2 = getPortCoords(dstNode, dstIdx, false);
              const dx = Math.max(40, Math.abs(p2.x - p1.x) * 0.5);
              const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
              const color = DATA_TYPE_COLORS[edge.dataType] || "#64748B";

              return (
                <g key={edge.id} className={styles.wireGroup} onClick={(e) => { e.stopPropagation(); deleteEdge(imageNode.id, edge.id); }}>
                  <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                  <path d={d} fill="none" stroke={color} strokeWidth={2} strokeOpacity={srcNode.disabled ? 0.35 : 0.85} />
                </g>
              );
            })}

            {wireDrag && (
              <path
                d={`M ${wireDrag.startX} ${wireDrag.startY} C ${wireDrag.startX + 60} ${wireDrag.startY}, ${wireDrag.currX - 60} ${wireDrag.currY}, ${wireDrag.currX} ${wireDrag.currY}`}
                fill="none"
                stroke={DATA_TYPE_COLORS[wireDrag.dataType]}
                strokeWidth={2}
                strokeDasharray="4 4"
              />
            )}
          </svg>

          {graph.nodes.map((node) => {
            const plugin = plugins[node.pluginId];
            const isSelected = node.id === selectedGraphNodeId;
            const res = snapshot?.nodeResults[node.id];
            const inputs = plugin?.inputs ?? [];
            const outputs = plugin?.outputs ?? [];
            const rows = Math.max(1, inputs.length, outputs.length);

            return (
              <div
                key={node.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedGraphNodeId(node.id);
                  const rect = canvasRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setNodeDrag({
                    nodeId: node.id,
                    offsetX: e.clientX - rect.left - pan.x - node.position.x,
                    offsetY: e.clientY - rect.top - pan.y - node.position.y,
                  });
                }}
                style={{ left: node.position.x, top: node.position.y, width: NODE_WIDTH }}
                className={`${styles.nodeCard} ${isSelected ? styles.nodeCardSelected : ""} ${node.disabled ? styles.nodeCardDisabled : ""}`}
              >
                <div className={styles.nodeTitleBar}>
                  <span className={styles.nodeTitle}>{node.label}</span>
                  <div className={styles.nodeActions}>
                    <button
                      type="button"
                      title={node.disabled ? "Enable node" : "Bypass / disable node"}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDisableGraphNode(imageNode.id, node.id);
                      }}
                      className={`${styles.nodeActionBtn} ${node.disabled ? styles.nodeActionBypass : ""}`}
                    >
                      {node.disabled ? <EyeOff size={12} /> : <Power size={12} />}
                    </button>
                    {node.pluginId !== "raster.input" && (
                      <>
                        <button
                          type="button"
                          title="Duplicate node"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateGraphNode(imageNode.id, node.id);
                          }}
                          className={styles.nodeActionBtn}
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          title="Delete node"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteGraphNode(imageNode.id, node.id);
                          }}
                          className={styles.nodeActionBtn}
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className={styles.portsBody} style={{ minHeight: rows * 20 + 12 }}>
                  {inputs.map((inp) => {
                    const compatibleHighlight =
                      wireDrag &&
                      wireDrag.sourceNodeId !== node.id &&
                      canConnectPorts(wireDrag.dataType, inp.dataType);

                    return (
                      <div key={inp.id} className={styles.portRowIn}>
                        <button
                          type="button"
                          title={`Input: ${inp.dataType}`}
                          onMouseUp={(e) => {
                            e.stopPropagation();
                            if (wireDrag && wireDrag.sourceNodeId !== node.id && canConnectPorts(wireDrag.dataType, inp.dataType)) {
                              connectEdge(imageNode.id, {
                                sourceNodeId: wireDrag.sourceNodeId,
                                sourcePortId: wireDrag.sourcePortId,
                                targetNodeId: node.id,
                                targetPortId: inp.id,
                                dataType: inp.dataType,
                              });
                            }
                            setWireDrag(null);
                          }}
                          className={`${styles.socketIn} ${compatibleHighlight ? styles.socketCompatible : ""}`}
                          style={{ backgroundColor: DATA_TYPE_COLORS[inp.dataType] }}
                        />
                        <span>{inp.name}</span>
                      </div>
                    );
                  })}

                  {outputs.map((out, idx) => (
                    <div
                      key={out.id}
                      className={styles.portRowOut}
                      style={{ marginTop: idx === 0 && inputs.length > 0 ? -inputs.length * 20 : 0 }}
                    >
                      <span>{out.name}</span>
                      <button
                        type="button"
                        title={`Output: ${out.dataType} (drag to connect)`}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          const coords = getPortCoords(node, idx, true);
                          setWireDrag({
                            sourceNodeId: node.id,
                            sourcePortId: out.id,
                            dataType: out.dataType,
                            startX: coords.x,
                            startY: coords.y,
                            currX: coords.x,
                            currY: coords.y,
                          });
                        }}
                        className={styles.socketOut}
                        style={{ backgroundColor: DATA_TYPE_COLORS[out.dataType] }}
                      />
                    </div>
                  ))}
                </div>

                <div className={styles.nodeFooter}>
                  <span>{plugin?.category ?? "Node"}</span>
                  {res?.error ? (
                    <span className={styles.nodeError} title={res.error}>Error</span>
                  ) : (
                    <span>{res ? `${res.durationMs}ms` : "Ready"}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
