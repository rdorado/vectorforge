import React, { useRef, useState } from "react";
import {
  Copy,
  EyeOff,
  Play,
  Plus,
  Power,
  Trash2,
  X,
} from "lucide-react";
import type {
  DataType,
  GraphEdge,
  GraphExecutionSnapshot,
  GraphNode,
  PluginManifest,
  ProcessingGraph,
} from "../types/vectorforge";
import { DATA_TYPE_COLORS } from "../types/vectorforge";
import { canConnectPorts } from "../engine/pluginRegistry";

interface NodeGraphWorkspaceProps {
  imageNodeName: string;
  graph: ProcessingGraph;
  plugins: Record<string, PluginManifest>;
  selectedGraphNodeId: string | null;
  snapshot?: GraphExecutionSnapshot;
  onSelectGraphNode: (nodeId: string) => void;
  onMoveGraphNode: (nodeId: string, x: number, y: number) => void;
  onAddGraphNode: (pluginId: string) => void;
  onToggleDisableGraphNode: (nodeId: string) => void;
  onDuplicateGraphNode: (nodeId: string) => void;
  onDeleteGraphNode: (nodeId: string) => void;
  onConnectEdge: (edge: Omit<GraphEdge, "id">) => void;
  onDeleteEdge: (edgeId: string) => void;
  onRunGraph: () => void;
}

const NODE_WIDTH = 178;

export const NodeGraphWorkspace: React.FC<NodeGraphWorkspaceProps> = ({
  imageNodeName,
  graph,
  plugins,
  selectedGraphNodeId,
  snapshot,
  onSelectGraphNode,
  onMoveGraphNode,
  onAddGraphNode,
  onToggleDisableGraphNode,
  onDuplicateGraphNode,
  onDeleteGraphNode,
  onConnectEdge,
  onDeleteEdge,
  onRunGraph,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 16, y: 12 });
  const [panDrag, setPanDrag] = useState<{ startX: number; startY: number } | null>(null);
  const [nodeDrag, setNodeDrag] = useState<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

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

  const getPortCoords = (node: GraphNode, portIndex: number, isOutput: boolean) => {
    const x = node.position.x + (isOutput ? NODE_WIDTH : 0);
    const y = node.position.y + 40 + portIndex * 20;
    return { x, y };
  };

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
      onMoveGraphNode(
        nodeDrag.nodeId,
        Math.max(0, Math.round(gx - nodeDrag.offsetX)),
        Math.max(0, Math.round(gy - nodeDrag.offsetY))
      );
      return;
    }

    if (wireDrag) {
      setWireDrag({ ...wireDrag, currX: gx, currY: gy });
    }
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
    <section className="h-[268px] shrink-0 border-t border-[#252A34] bg-[#101318] flex flex-col">
      {/* Graph Header */}
      <div className="h-9 shrink-0 border-b border-[#252A34] bg-[#13161C] px-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-display font-semibold text-slate-200">
            Processing Graph
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-slate-400">{imageNodeName}</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            {graph.nodes.length} nodes · {graph.edges.length} edges
            {snapshot ? ` · ${snapshot.totalDurationMs}ms` : ""}
          </span>
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1D222C] hover:bg-[#262D3B] border border-[#2D3545] text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-blue-400" />
            <span>Add Node</span>
          </button>

          <button
            type="button"
            onClick={onRunGraph}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            <span>Execute Graph</span>
          </button>

          {showAddMenu && (
            <div className="absolute right-0 bottom-9 w-72 max-h-64 bg-[#161A22] border border-[#2C3342] rounded shadow-2xl z-40 flex flex-col overflow-hidden">
              <div className="p-2 border-b border-[#252A34] flex items-center gap-1.5">
                <input
                  autoFocus
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter installed plugins…"
                  className="flex-1 bg-[#0B0D11] border border-[#2B3240] rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAddMenu(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#1F242E]">
                {enabledPlugins.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      onAddGraphNode(pl.id);
                      setShowAddMenu(false);
                      setSearchFilter("");
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#1E2430] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{pl.name}</span>
                      <span className="text-[10px] text-slate-500">{pl.category}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{pl.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Node Canvas */}
      <div
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className="flex-1 relative overflow-hidden studio-grid-bg select-none"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
        >
          {/* SVG Wires Layer */}
          <svg className="overflow-visible absolute top-0 left-0 w-full h-full pointer-events-none">
            {graph.edges.map((edge) => {
              const srcNode = graph.nodes.find((n) => n.id === edge.sourceNodeId);
              const dstNode = graph.nodes.find((n) => n.id === edge.targetNodeId);
              if (!srcNode || !dstNode) return null;
              const srcPlugin = plugins[srcNode.pluginId];
              const dstPlugin = plugins[dstNode.pluginId];
              const srcIdx = Math.max(
                0,
                srcPlugin?.outputs.findIndex((o) => o.id === edge.sourcePortId) ?? 0
              );
              const dstIdx = Math.max(
                0,
                dstPlugin?.inputs.findIndex((i) => i.id === edge.targetPortId) ?? 0
              );
              const p1 = getPortCoords(srcNode, srcIdx, true);
              const p2 = getPortCoords(dstNode, dstIdx, false);
              const dx = Math.max(40, Math.abs(p2.x - p1.x) * 0.5);
              const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
              const color = DATA_TYPE_COLORS[edge.dataType] || "#64748B";

              return (
                <g key={edge.id} className="pointer-events-auto group">
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteEdge(edge.id);
                    }}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeOpacity={srcNode.disabled ? 0.35 : 0.85}
                    className="group-hover:stroke-red-400 transition-colors pointer-events-none"
                  />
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

          {/* Nodes Layer */}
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
                  onSelectGraphNode(node.id);
                  const rect = canvasRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const gx = e.clientX - rect.left - pan.x;
                  const gy = e.clientY - rect.top - pan.y;
                  setNodeDrag({
                    nodeId: node.id,
                    offsetX: gx - node.position.x,
                    offsetY: gy - node.position.y,
                  });
                }}
                style={{
                  left: node.position.x,
                  top: node.position.y,
                  width: NODE_WIDTH,
                }}
                className={`absolute pointer-events-auto rounded border transition-colors shadow-lg ${
                  node.disabled ? "opacity-55" : ""
                } ${
                  isSelected
                    ? "bg-[#1C222D] border-blue-500"
                    : "bg-[#161A22] border-[#2A303D] hover:border-[#3D4659]"
                }`}
              >
                {/* Node Title Bar */}
                <div className="px-2.5 py-1.5 border-b border-[#252B37] flex items-center justify-between gap-1 cursor-grab">
                  <span className="text-[11px] font-semibold text-slate-100 truncate">
                    {node.label}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title={node.disabled ? "Enable node" : "Bypass / disable node"}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleDisableGraphNode(node.id);
                      }}
                      className={`p-0.5 rounded cursor-pointer ${
                        node.disabled
                          ? "text-amber-400 hover:text-amber-300"
                          : "text-slate-500 hover:text-slate-200"
                      }`}
                    >
                      {node.disabled ? (
                        <EyeOff className="w-3 h-3" />
                      ) : (
                        <Power className="w-3 h-3" />
                      )}
                    </button>
                    {node.pluginId !== "raster.input" && (
                      <>
                        <button
                          type="button"
                          title="Duplicate node"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateGraphNode(node.id);
                          }}
                          className="p-0.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete node"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteGraphNode(node.id);
                          }}
                          className="p-0.5 text-slate-500 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Ports Area */}
                <div
                  className="relative py-2 px-2.5 text-[10px]"
                  style={{ minHeight: rows * 20 + 12 }}
                >
                  {inputs.map((inp, idx) => {
                    const compatibleHighlight =
                      wireDrag &&
                      wireDrag.sourceNodeId !== node.id &&
                      canConnectPorts(wireDrag.dataType, inp.dataType);

                    return (
                      <div
                        key={inp.id}
                        className="flex items-center gap-1.5 h-5"
                      >
                        <button
                          type="button"
                          title={`Input: ${inp.dataType}`}
                          onMouseUp={(e) => {
                            e.stopPropagation();
                            if (
                              wireDrag &&
                              wireDrag.sourceNodeId !== node.id &&
                              canConnectPorts(wireDrag.dataType, inp.dataType)
                            ) {
                              onConnectEdge({
                                sourceNodeId: wireDrag.sourceNodeId,
                                sourcePortId: wireDrag.sourcePortId,
                                targetNodeId: node.id,
                                targetPortId: inp.id,
                                dataType: inp.dataType,
                              });
                            }
                            setWireDrag(null);
                          }}
                          className={`-ml-4 w-2.5 h-2.5 rounded-full border border-[#0F1115] transition-transform cursor-crosshair ${
                            compatibleHighlight ? "scale-150 ring-2 ring-white" : ""
                          }`}
                          style={{ backgroundColor: DATA_TYPE_COLORS[inp.dataType] }}
                        />
                        <span className="text-slate-400 truncate">{inp.name}</span>
                      </div>
                    );
                  })}

                  {outputs.map((out, idx) => (
                    <div
                      key={out.id}
                      className="flex items-center justify-end gap-1.5 h-5"
                      style={{
                        marginTop: idx === 0 && inputs.length > 0 ? -inputs.length * 20 : 0,
                      }}
                    >
                      <span className="text-slate-300 truncate">{out.name}</span>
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
                        className="-mr-4 w-2.5 h-2.5 rounded-full border border-[#0F1115] hover:scale-125 transition-transform cursor-crosshair"
                        style={{ backgroundColor: DATA_TYPE_COLORS[out.dataType] }}
                      />
                    </div>
                  ))}
                </div>

                {/* Footer Timing / Error */}
                <div className="px-2.5 py-1 border-t border-[#222834] flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                  <span>{plugin?.category ?? "Node"}</span>
                  {res?.error ? (
                    <span className="text-red-400 truncate max-w-[90px]" title={res.error}>
                      Error
                    </span>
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
