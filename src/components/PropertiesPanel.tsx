import React, { useState } from "react";
import {
  Check,
  Clock,
  Cpu,
  Download,
  History,
  Loader2,
  Sliders,
  Sparkles,
  Spline,
  Wand2,
} from "lucide-react";
import type {
  ExportSettings,
  ExportTargetProfile,
  GraphExecutionSnapshot,
  GraphNode,
  ImageNode,
  PluginManifest,
  VectorNode,
  VectorisationMethod,
} from "../types/vectorforge";

interface AIDetectedRegion {
  name: string;
  category: string;
  x: number;
  y: number;
  width: number;
  height: number;
  suggestedVectorMethod: VectorisationMethod;
  rationale: string;
}

interface AIWorkflowPlan {
  explanation: string;
  targetProfile: ExportTargetProfile;
  vectorMethod: VectorisationMethod;
  graphAdjustments: Array<{
    pluginId: string;
    action: "configure" | "add" | "disable";
    paramsJson: string;
    reason: string;
  }>;
  suggestedRegions: Array<{
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  exportGuidelines: string[];
}

interface PropertiesPanelProps {
  selectedImageNode: ImageNode;
  selectedVectorNode: VectorNode;
  selectedGraphNode: GraphNode | null;
  plugins: Record<string, PluginManifest>;
  snapshot?: GraphExecutionSnapshot;
  exportSettings: ExportSettings;
  treeSummary: string;
  onUpdateGraphNodeParam: (
    graphNodeId: string,
    key: string,
    value: number | string | boolean
  ) => void;
  onUpdateExportSettings: (patch: Partial<ExportSettings>) => void;
  onQuickVectorMethod: (method: VectorisationMethod) => void;
  onTogglePathVisibility: (pathId: string) => void;
  onApplyDetectedRegions: (regions: AIDetectedRegion[]) => void;
  onApplyAIWorkflowPlan: (plan: AIWorkflowPlan) => void;
  onExportRegionSvg: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  selectedImageNode,
  selectedVectorNode,
  selectedGraphNode,
  plugins,
  snapshot,
  exportSettings,
  treeSummary,
  onUpdateGraphNodeParam,
  onUpdateExportSettings,
  onQuickVectorMethod,
  onTogglePathVisibility,
  onApplyDetectedRegions,
  onApplyAIWorkflowPlan,
  onExportRegionSvg,
}) => {
  const [tab, setTab] = useState<"params" | "vector" | "ai" | "history">("params");

  // AI State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [detectedRegions, setDetectedRegions] = useState<AIDetectedRegion[]>([]);
  const [detectSummary, setDetectSummary] = useState<string | null>(null);
  const [promptInput, setPromptInput] = useState("");
  const [workflowPlan, setWorkflowPlan] = useState<AIWorkflowPlan | null>(null);

  const activePlugin = selectedGraphNode ? plugins[selectedGraphNode.pluginId] : undefined;
  const histogram = snapshot?.finalRaster?.histogram;
  const vecDoc = selectedVectorNode.document;

  const handleDetectRegions = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/detect-regions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: selectedImageNode.sourceImageUrl,
          parentName: selectedImageNode.name,
          existingChildren: selectedImageNode.childrenIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Region detection failed");
      setDetectedRegions(data.regions || []);
      setDetectSummary(data.strategySummary || null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to contact Gemini API");
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunPromptWorkflow = async (customPrompt?: string) => {
    const q = (customPrompt ?? promptInput).trim();
    if (!q) return;
    if (customPrompt) setPromptInput(customPrompt);
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/prompt-workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: q,
          imageDataUrl: selectedImageNode.sourceImageUrl,
          activeNodeName: selectedImageNode.name,
          treeSummary,
          currentGraphNodes: selectedImageNode.graph.nodes.map((n) => ({
            id: n.id,
            pluginId: n.pluginId,
            label: n.label,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI workflow execution failed");
      setWorkflowPlan(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI workflow request failed");
    } finally {
      setAiLoading(false);
    }
  };

  const handleOptimizeSvg = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/optimize-svg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          regionName: selectedImageNode.name,
          pathCount: vecDoc.paths.length,
          totalAnchors: vecDoc.totalAnchors,
          targetProfile: exportSettings.profile,
          sampleColors: [...new Set(vecDoc.paths.map((p) => p.fill))].slice(0, 8),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "SVG optimization failed");

      // Apply recommendations to existing graph nodes
      const simplifyNode = selectedImageNode.graph.nodes.find((n) => n.pluginId === "vector.simplify");
      if (simplifyNode && typeof data.simplifyTolerance === "number") {
        onUpdateGraphNodeParam(simplifyNode.id, "tolerance", data.simplifyTolerance);
      }
      const quantNode = selectedImageNode.graph.nodes.find((n) => n.pluginId === "raster.quantize");
      if (quantNode && typeof data.recommendedColors === "number") {
        onUpdateGraphNodeParam(quantNode.id, "colors", data.recommendedColors);
      }
      if (typeof data.strokeOnly === "boolean") {
        onUpdateExportSettings({ strokeOnly: data.strokeOnly });
      }
      setWorkflowPlan({
        explanation: data.summary,
        targetProfile: exportSettings.profile,
        vectorMethod: vecDoc.method,
        graphAdjustments: [],
        suggestedRegions: [],
        exportGuidelines: data.checklist || [],
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to optimize SVG");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <aside className="w-[320px] shrink-0 border-l border-[#252A34] bg-[#13161C] flex flex-col min-h-0">
      {/* Inspector Tabs */}
      <div className="p-2 border-b border-[#252A34] grid grid-cols-4 gap-1">
        {(
          [
            { id: "params", label: "Params", icon: Sliders },
            { id: "vector", label: "Vector", icon: Spline },
            { id: "ai", label: "AI Tools", icon: Sparkles },
            { id: "history", label: "History", icon: History },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? "bg-[#222834] text-white"
                  : "text-slate-400 hover:text-slate-200 hover:bg-[#191D26]"
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === "params" && (
          <>
            {/* Selected Graph Node Controls */}
            {selectedGraphNode && activePlugin ? (
              <div className="space-y-3">
                <div className="pb-2 border-b border-[#222732]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-100">
                      {selectedGraphNode.label}
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      v{activePlugin.version}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                    {activePlugin.description}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                    <span>{activePlugin.category}</span>
                    <span>·</span>
                    <span>{activePlugin.author}</span>
                    <span>·</span>
                    <span>{activePlugin.runtime}</span>
                  </div>
                </div>

                {activePlugin.parameters.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    This node has no configurable parameters.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activePlugin.parameters.map((param) => {
                      const val =
                        selectedGraphNode.params[param.key] ?? param.defaultValue;
                      return (
                        <div key={param.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <label className="text-slate-300">{param.label}</label>
                            {param.type !== "boolean" && (
                              <span className="font-mono tabular-nums text-[11px] text-blue-400">
                                {String(val)}
                              </span>
                            )}
                          </div>

                          {param.type === "slider" && (
                            <input
                              type="range"
                              min={param.min ?? 0}
                              max={param.max ?? 100}
                              step={param.step ?? 1}
                              value={Number(val)}
                              onChange={(e) =>
                                onUpdateGraphNodeParam(
                                  selectedGraphNode.id,
                                  param.key,
                                  Number(e.target.value)
                                )
                              }
                              className="w-full accent-blue-500 cursor-pointer"
                            />
                          )}

                          {param.type === "select" && (
                            <select
                              value={String(val)}
                              onChange={(e) =>
                                onUpdateGraphNodeParam(
                                  selectedGraphNode.id,
                                  param.key,
                                  e.target.value
                                )
                              }
                              className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                            >
                              {param.options?.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {param.type === "boolean" && (
                            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  onUpdateGraphNodeParam(
                                    selectedGraphNode.id,
                                    param.key,
                                    e.target.checked
                                  )
                                }
                                className="rounded accent-blue-500"
                              />
                              <span>Enabled</span>
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Select a node in the Processing Graph below to edit its parameters.
              </p>
            )}

            {/* Luminance & RGB Histogram */}
            <div className="pt-3 border-t border-[#222732] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Region Histogram</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {snapshot?.totalDurationMs ?? 0}ms
                </span>
              </div>
              <div className="h-20 bg-[#0B0D11] border border-[#222732] rounded p-1.5 flex items-end gap-[2px]">
                {histogram ? (
                  histogram.luma.map((v, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-slate-400/70 rounded-t-[1px]"
                      style={{ height: `${Math.max(4, Math.round(v * 100))}%` }}
                    />
                  ))
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-600">
                    Computing histogram…
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "vector" && (
          <div className="space-y-4">
            {/* Vectorisation Method */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-200">
                Vectorisation Method
              </label>
              <select
                value={vecDoc.method}
                onChange={(e) =>
                  onQuickVectorMethod(e.target.value as VectorisationMethod)
                }
                className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="outline">Outline Tracing (Filled Contours)</option>
                <option value="centreline">Centreline Tracing (Single-Line)</option>
                <option value="polygon">Polygon Tracing (Sharp CAD)</option>
                <option value="blueprint">Blueprint Tracing (Sobel Hairline)</option>
                <option value="map">Map Tracing (Multi-Band Regions)</option>
              </select>
            </div>

            {/* Export Target Profile */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-200">
                Export Target Profile
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    "Web",
                    "Laser Cutting",
                    "CNC",
                    "Embroidery",
                    "Game Assets",
                    "General",
                  ] as const
                ).map((prof) => (
                  <button
                    key={prof}
                    type="button"
                    onClick={() =>
                      onUpdateExportSettings({
                        profile: prof,
                        strokeOnly: prof === "Laser Cutting" || prof === "CNC",
                      })
                    }
                    className={`px-2 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      exportSettings.profile === prof
                        ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-200"
                        : "bg-[#0B0D11] border-[#252A34] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {prof}
                  </button>
                ))}
              </div>
              <label className="pt-1 flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSettings.strokeOnly}
                  onChange={(e) =>
                    onUpdateExportSettings({ strokeOnly: e.target.checked })
                  }
                  className="accent-emerald-500"
                />
                <span>Hairline Stroke-Only Output (Laser/CNC)</span>
              </label>
            </div>

            {/* Traced Paths Breakdown */}
            <div className="pt-2 border-t border-[#222732] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Linked Vector Paths</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  {vecDoc.paths.length} paths · {vecDoc.totalAnchors} pts
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto border border-[#222732] rounded bg-[#0B0D11] divide-y divide-[#1A1F28]">
                {vecDoc.paths.slice(0, 40).map((p) => (
                  <div
                    key={p.id}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm border border-white/20 shrink-0"
                        style={{
                          backgroundColor: p.fill !== "none" ? p.fill : p.stroke,
                        }}
                      />
                      <span className="truncate text-slate-300">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-[10px] text-slate-500">
                        {p.points.length}pt
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePathVisibility(p.id)}
                        className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        {p.visible ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                ))}
                {vecDoc.paths.length === 0 && (
                  <div className="p-3 text-xs text-slate-500 text-center">
                    No vector paths generated yet.
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onExportRegionSvg}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Region SVG</span>
              </button>
            </div>
          </div>
        )}

        {tab === "ai" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-100">
                  AI Region Decomposition
                </h3>
                <Cpu className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Analyze the selected raster region to detect semantic objects, name
                layers, and suggest vectorisation strategies.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleDetectRegions}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  {aiLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>Detect Objects</span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleOptimizeSvg}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded bg-[#1E232E] hover:bg-[#272E3C] border border-[#2E3646] disabled:opacity-50 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Optimize SVG</span>
                </button>
              </div>
            </div>

            {/* Prompt-driven AI Workflow */}
            <div className="pt-3 border-t border-[#222732] space-y-2">
              <label className="block text-xs font-medium text-slate-200">
                Workflow Command Prompt
              </label>
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder='e.g. "Prepare for laser cutting" or "Separate all characters into independent nodes"'
                className="w-full bg-[#0B0D11] border border-[#2B3240] rounded p-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                disabled={aiLoading || !promptInput.trim()}
                onClick={() => handleRunPromptWorkflow()}
                className="w-full py-1.5 px-3 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                {aiLoading ? "Analyzing Artwork…" : "Run AI Workflow"}
              </button>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  "Separate all characters into independent nodes",
                  "Prepare for laser cutting",
                  "Convert this logo into clean SVG",
                  "Reduce SVG complexity",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleRunPromptWorkflow(preset)}
                    className="text-left text-[11px] px-2 py-1 rounded bg-[#1A1F28] hover:bg-[#232A36] border border-[#28303E] text-slate-300 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {aiError && (
              <div className="p-2.5 rounded border border-red-500/40 bg-red-500/10 text-xs text-red-200">
                {aiError}
              </div>
            )}

            {/* Detected Regions Preview */}
            {detectedRegions.length > 0 && (
              <div className="pt-3 border-t border-[#222732] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Proposed Regions ({detectedRegions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyDetectedRegions(detectedRegions);
                      setDetectedRegions([]);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Add to Image Tree</span>
                  </button>
                </div>
                {detectSummary && (
                  <p className="text-[11px] text-slate-400">{detectSummary}</p>
                )}
                <div className="space-y-1.5">
                  {detectedRegions.map((r, i) => (
                    <div
                      key={i}
                      className="p-2 rounded bg-[#0B0D11] border border-[#222732] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-200">{r.name}</span>
                        <span className="text-[11px] font-mono text-emerald-400">
                          {r.suggestedVectorMethod}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">{r.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Workflow Plan */}
            {workflowPlan && (
              <div className="pt-3 border-t border-[#222732] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    AI Workflow Recommendation
                  </span>
                  <span className="text-[11px] font-mono text-blue-400">
                    {workflowPlan.targetProfile}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {workflowPlan.explanation}
                </p>
                {workflowPlan.exportGuidelines.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4">
                    {workflowPlan.exportGuidelines.map((g, idx) => (
                      <li key={idx}>{g}</li>
                    ))}
                  </ul>
                )}
                {(workflowPlan.graphAdjustments.length > 0 ||
                  workflowPlan.suggestedRegions.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyAIWorkflowPlan(workflowPlan);
                      setWorkflowPlan(null);
                    }}
                    className="w-full py-1.5 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Apply Graph & Region Updates
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "history" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-200">
                Region Metadata
              </h3>
              <div className="text-xs text-slate-400 space-y-1 bg-[#0B0D11] border border-[#222732] rounded p-2.5">
                <div>
                  <span className="text-slate-500">Node ID:</span>{" "}
                  <span className="font-mono text-slate-300">{selectedImageNode.id}</span>
                </div>
                <div>
                  <span className="text-slate-500">Bounds:</span>{" "}
                  <span className="font-mono tabular-nums text-slate-300">
                    x:{Math.round(selectedImageNode.bounds.x * 100)}% y:
                    {Math.round(selectedImageNode.bounds.y * 100)}% w:
                    {Math.round(selectedImageNode.bounds.width * 100)}% h:
                    {Math.round(selectedImageNode.bounds.height * 100)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Tags:</span>{" "}
                  <span className="text-slate-300">
                    {selectedImageNode.metadata.tags.join(" · ") || "none"}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Operation History
              </h3>
              <div className="space-y-1.5">
                {selectedImageNode.history.map((h) => (
                  <div
                    key={h.id}
                    className="p-2 rounded bg-[#0B0D11] border border-[#222732] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">{h.action}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(h.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{h.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
