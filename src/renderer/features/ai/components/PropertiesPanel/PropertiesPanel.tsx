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
import type { NormalizedRect, VectorisationMethod } from "@shared/types/vectorforge";
import { useProjectStore } from "@stores/useProjectStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { usePluginStore } from "@stores/usePluginStore";
import { aiClient, type AIDetectedRegion, type AIWorkflowPlan } from "@features/ai/services/aiClient";
import { serializeVectorDocumentToSvg } from "@features/vector/engine/svgSerializer";
import { platformBridge } from "@shared/lib/platformBridge";
import { Button } from "@shared/components/Button/Button";
import styles from "./PropertiesPanel.module.css";

export const PropertiesPanel: React.FC = () => {
  const [tab, setTab] = useState<"params" | "vector" | "ai" | "history">("params");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [detectedRegions, setDetectedRegions] = useState<AIDetectedRegion[]>([]);
  const [detectSummary, setDetectSummary] = useState<string | null>(null);
  const [promptInput, setPromptInput] = useState("");
  const [workflowPlan, setWorkflowPlan] = useState<AIWorkflowPlan | null>(null);

  const project = useProjectStore((s) => s.project);
  const snapshots = useProjectStore((s) => s.snapshots);
  const updateGraphNodeParam = useProjectStore((s) => s.updateGraphNodeParam);
  const updateExportSettings = useProjectStore((s) => s.updateExportSettings);
  const togglePathVisibility = useProjectStore((s) => s.togglePathVisibility);
  const createChildRegion = useProjectStore((s) => s.createChildRegion);
  const applyAIWorkflowPlan = useProjectStore((s) => s.applyAIWorkflowPlan);

  const plugins = usePluginStore((s) => s.plugins);
  const selectedImageNodeId = useWorkspaceStore((s) => s.selectedImageNodeId);
  const selectedGraphNodeId = useWorkspaceStore((s) => s.selectedGraphNodeId);
  const notify = useWorkspaceStore((s) => s.notify);

  if (!project) return null;

  const selectedImageNode =
    project.imageNodes[selectedImageNodeId] || project.imageNodes[project.rootImageNodeId];
  const selectedVectorNode = project.vectorNodes[selectedImageNode.vectorNodeId];
  const selectedGraphNode =
    selectedImageNode.graph.nodes.find((n) => n.id === selectedGraphNodeId) || null;
  const activePlugin = selectedGraphNode ? plugins[selectedGraphNode.pluginId] : undefined;
  const snapshot = snapshots[selectedImageNode.id];
  const histogram = snapshot?.finalRaster?.histogram;
  const vecDoc = selectedVectorNode.document;

  const buildTreeSummary = (id = project.rootImageNodeId, depth = 0): string => {
    const n = project.imageNodes[id];
    if (!n) return "";
    const line = `${"  ".repeat(depth)}- ${n.name} (${Math.round(n.bounds.width * 100)}%x${Math.round(n.bounds.height * 100)}%)`;
    const children = n.childrenIds.map((c) => buildTreeSummary(c, depth + 1)).filter(Boolean);
    return [line, ...children].join("\n");
  };

  const handleDetectRegions = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const data = await aiClient.detectRegions({
        imageDataUrl: selectedImageNode.sourceImageUrl,
        parentName: selectedImageNode.name,
        existingChildren: selectedImageNode.childrenIds,
      });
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
      const data = await aiClient.promptWorkflow({
        prompt: q,
        imageDataUrl: selectedImageNode.sourceImageUrl,
        activeNodeName: selectedImageNode.name,
        treeSummary: buildTreeSummary(),
        currentGraphNodes: selectedImageNode.graph.nodes.map((n) => ({
          id: n.id,
          pluginId: n.pluginId,
          label: n.label,
        })),
      });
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
      const data = await aiClient.optimizeSvg({
        regionName: selectedImageNode.name,
        pathCount: vecDoc.paths.length,
        totalAnchors: vecDoc.totalAnchors,
        targetProfile: project.exportSettings.profile,
        sampleColors: [...new Set(vecDoc.paths.map((p) => p.fill))].slice(0, 8),
      });

      const simplifyNode = selectedImageNode.graph.nodes.find((n) => n.pluginId === "vector.simplify");
      if (simplifyNode && typeof data.simplifyTolerance === "number") {
        updateGraphNodeParam(selectedImageNode.id, simplifyNode.id, "tolerance", data.simplifyTolerance);
      }
      const quantNode = selectedImageNode.graph.nodes.find((n) => n.pluginId === "raster.quantize");
      if (quantNode && typeof data.recommendedColors === "number") {
        updateGraphNodeParam(selectedImageNode.id, quantNode.id, "colors", data.recommendedColors);
      }
      if (typeof data.strokeOnly === "boolean") {
        updateExportSettings({ strokeOnly: data.strokeOnly });
      }
      setWorkflowPlan({
        explanation: data.summary,
        targetProfile: project.exportSettings.profile,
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

  const handleExportRegionSvg = async () => {
    const svg = serializeVectorDocumentToSvg(
      vecDoc,
      project.exportSettings.strokeOnly,
      selectedImageNode.name
    );
    const fileName = `${selectedImageNode.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.svg`;
    const msg = await platformBridge.saveSvg(fileName, svg);
    notify(msg);
  };

  return (
    <aside className={styles.panel}>
      <div className={styles.tabs}>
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
              className={`${styles.tabBtn} ${tab === t.id ? styles.tabBtnActive : ""}`}
            >
              <Icon size={12} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.body}>
        {tab === "params" && (
          <>
            {selectedGraphNode && activePlugin ? (
              <>
                <div className={styles.sectionHeader}>
                  <div className={styles.titleRow}>
                    <h3 className={styles.sectionTitle}>{selectedGraphNode.label}</h3>
                    <span className={styles.monoDim}>v{activePlugin.version}</span>
                  </div>
                  <p className={styles.desc}>{activePlugin.description}</p>
                  <div className={styles.metaRow}>
                    <span>{activePlugin.category}</span>
                    <span>·</span>
                    <span>{activePlugin.author}</span>
                    <span>·</span>
                    <span>{activePlugin.runtime}</span>
                  </div>
                </div>

                {activePlugin.parameters.length === 0 ? (
                  <p className={styles.desc}>This node has no configurable parameters.</p>
                ) : (
                  <div className={styles.paramList}>
                    {activePlugin.parameters.map((param) => {
                      const val = selectedGraphNode.params[param.key] ?? param.defaultValue;
                      return (
                        <div key={param.key} className={styles.paramItem}>
                          <div className={styles.paramLabelRow}>
                            <label>{param.label}</label>
                            {param.type !== "boolean" && (
                              <span className={styles.paramValue}>{String(val)}</span>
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
                                updateGraphNodeParam(
                                  selectedImageNode.id,
                                  selectedGraphNode.id,
                                  param.key,
                                  Number(e.target.value)
                                )
                              }
                              className={styles.rangeInput}
                            />
                          )}

                          {param.type === "select" && (
                            <select
                              value={String(val)}
                              onChange={(e) =>
                                updateGraphNodeParam(
                                  selectedImageNode.id,
                                  selectedGraphNode.id,
                                  param.key,
                                  e.target.value
                                )
                              }
                              className={styles.selectInput}
                            >
                              {param.options?.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {param.type === "boolean" && (
                            <label className={styles.checkboxRow}>
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  updateGraphNodeParam(
                                    selectedImageNode.id,
                                    selectedGraphNode.id,
                                    param.key,
                                    e.target.checked
                                  )
                                }
                              />
                              <span>Enabled</span>
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className={styles.desc}>
                Select a node in the Processing Graph below to edit its parameters.
              </p>
            )}

            <div className={styles.dividerTop}>
              <div className={styles.titleRow}>
                <span className={styles.sectionTitle}>Region Histogram</span>
                <span className={styles.monoDim}>{snapshot?.totalDurationMs ?? 0}ms</span>
              </div>
              <div className={styles.histogramBox}>
                {histogram ? (
                  histogram.luma.map((v, idx) => (
                    <div
                      key={idx}
                      className={styles.histBar}
                      style={{ height: `${Math.max(4, Math.round(v * 100))}%` }}
                    />
                  ))
                ) : (
                  <span className={styles.desc}>Computing histogram…</span>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "vector" && (
          <>
            <div className={styles.paramItem}>
              <label className={styles.sectionTitle}>Vectorisation Method</label>
              <select
                value={vecDoc.method}
                onChange={(e) => {
                  const traceNode = selectedImageNode.graph.nodes.find(
                    (n) => n.pluginId === "vector.trace_svg"
                  );
                  if (traceNode) {
                    updateGraphNodeParam(
                      selectedImageNode.id,
                      traceNode.id,
                      "method",
                      e.target.value as VectorisationMethod
                    );
                  }
                }}
                className={styles.selectInput}
              >
                <option value="outline">Outline Tracing (Filled Contours)</option>
                <option value="centreline">Centreline Tracing (Single-Line)</option>
                <option value="polygon">Polygon Tracing (Sharp CAD)</option>
                <option value="blueprint">Blueprint Tracing (Sobel Hairline)</option>
                <option value="map">Map Tracing (Multi-Band Regions)</option>
              </select>
            </div>

            <div className={styles.paramItem}>
              <label className={styles.sectionTitle}>Export Target Profile</label>
              <div className={styles.profileGrid}>
                {(
                  ["Web", "Laser Cutting", "CNC", "Embroidery", "Game Assets", "General"] as const
                ).map((prof) => (
                  <button
                    key={prof}
                    type="button"
                    onClick={() =>
                      updateExportSettings({
                        profile: prof,
                        strokeOnly: prof === "Laser Cutting" || prof === "CNC",
                      })
                    }
                    className={`${styles.profileBtn} ${
                      project.exportSettings.profile === prof ? styles.profileBtnActive : ""
                    }`}
                  >
                    {prof}
                  </button>
                ))}
              </div>
              <label className={styles.checkboxRow} style={{ marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={project.exportSettings.strokeOnly}
                  onChange={(e) => updateExportSettings({ strokeOnly: e.target.checked })}
                />
                <span>Hairline Stroke-Only Output (Laser/CNC)</span>
              </label>
            </div>

            <div className={styles.dividerTop}>
              <div className={styles.titleRow}>
                <span className={styles.sectionTitle}>Linked Vector Paths</span>
                <span className={styles.monoDim}>
                  {vecDoc.paths.length} paths · {vecDoc.totalAnchors} pts
                </span>
              </div>
              <div className={styles.pathList}>
                {vecDoc.paths.slice(0, 40).map((p) => (
                  <div key={p.id} className={styles.pathRow}>
                    <div className={styles.pathNameGroup}>
                      <span
                        className={styles.colorSwatch}
                        style={{ backgroundColor: p.fill !== "none" ? p.fill : p.stroke }}
                      />
                      <span className={styles.truncate}>{p.name}</span>
                    </div>
                    <div className={styles.toolGroup}>
                      <span className={styles.monoDim}>{p.points.length}pt</span>
                      <button
                        type="button"
                        onClick={() => togglePathVisibility(selectedVectorNode.id, p.id)}
                        className={styles.linkBtn}
                      >
                        {p.visible ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                ))}
                {vecDoc.paths.length === 0 && (
                  <div className={styles.cardBox}>No vector paths generated yet.</div>
                )}
              </div>

              <Button variant="vector" size="md" fullWidth onClick={() => void handleExportRegionSvg()}>
                <Download size={14} />
                <span>Download Region SVG</span>
              </Button>
            </div>
          </>
        )}

        {tab === "ai" && (
          <>
            <div className={styles.paramItem}>
              <div className={styles.titleRow}>
                <h3 className={styles.sectionTitle}>AI Region Decomposition</h3>
                <Cpu size={14} />
              </div>
              <p className={styles.desc}>
                Analyze the selected raster region to detect semantic objects, name layers, and
                suggest vectorisation strategies.
              </p>
              <div className={styles.btnGrid}>
                <Button variant="primary" disabled={aiLoading} onClick={() => void handleDetectRegions()}>
                  {aiLoading ? <Loader2 size={13} className={styles.spin} /> : <Wand2 size={13} />}
                  <span>Detect Objects</span>
                </Button>
                <Button variant="secondary" disabled={aiLoading} onClick={() => void handleOptimizeSvg()}>
                  <Sparkles size={13} />
                  <span>Optimize SVG</span>
                </Button>
              </div>
            </div>

            <div className={styles.dividerTop}>
              <label className={styles.sectionTitle}>Workflow Command Prompt</label>
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder='e.g. "Prepare for laser cutting" or "Separate all characters into independent nodes"'
                className={styles.textarea}
              />
              <Button
                variant="primary"
                fullWidth
                disabled={aiLoading || !promptInput.trim()}
                onClick={() => void handleRunPromptWorkflow()}
              >
                {aiLoading ? "Analyzing Artwork…" : "Run AI Workflow"}
              </Button>

              <div className={styles.presetChips}>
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
                    onClick={() => void handleRunPromptWorkflow(preset)}
                    className={styles.presetBtn}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {aiError && <div className={styles.errorBox}>{aiError}</div>}

            {detectedRegions.length > 0 && (
              <div className={styles.dividerTop}>
                <div className={styles.titleRow}>
                  <span className={styles.sectionTitle}>
                    Proposed Regions ({detectedRegions.length})
                  </span>
                  <Button
                    variant="vector"
                    onClick={async () => {
                      const pb = selectedImageNode.bounds;
                      for (const r of detectedRegions) {
                        const mappedBounds: NormalizedRect = {
                          x: Math.max(0, Math.min(0.95, pb.x + r.x * pb.width)),
                          y: Math.max(0, Math.min(0.95, pb.y + r.y * pb.height)),
                          width: Math.max(0.05, Math.min(1, r.width * pb.width)),
                          height: Math.max(0.05, Math.min(1, r.height * pb.height)),
                        };
                        await createChildRegion(
                          selectedImageNode.id,
                          mappedBounds,
                          r.name,
                          r.suggestedVectorMethod
                        );
                      }
                      notify(`Added ${detectedRegions.length} AI-detected regions`);
                      setDetectedRegions([]);
                    }}
                  >
                    <Check size={12} />
                    <span>Add to Tree</span>
                  </Button>
                </div>
                {detectSummary && <p className={styles.desc}>{detectSummary}</p>}
                {detectedRegions.map((r, i) => (
                  <div key={i} className={styles.cardBox}>
                    <div className={styles.titleRow}>
                      <strong>{r.name}</strong>
                      <span className={styles.monoDim}>{r.suggestedVectorMethod}</span>
                    </div>
                    <p className={styles.desc}>{r.rationale}</p>
                  </div>
                ))}
              </div>
            )}

            {workflowPlan && (
              <div className={styles.dividerTop}>
                <div className={styles.titleRow}>
                  <span className={styles.sectionTitle}>AI Recommendation</span>
                  <span className={styles.monoDim}>{workflowPlan.targetProfile}</span>
                </div>
                <p className={styles.desc}>{workflowPlan.explanation}</p>
                {workflowPlan.exportGuidelines.length > 0 && (
                  <ul className={styles.bulletList}>
                    {workflowPlan.exportGuidelines.map((g, idx) => (
                      <li key={idx}>{g}</li>
                    ))}
                  </ul>
                )}
                {(workflowPlan.graphAdjustments.length > 0 ||
                  workflowPlan.suggestedRegions.length > 0) && (
                  <Button
                    variant="vector"
                    fullWidth
                    onClick={async () => {
                      await applyAIWorkflowPlan(selectedImageNode.id, workflowPlan);
                      setWorkflowPlan(null);
                    }}
                  >
                    Apply Graph & Region Updates
                  </Button>
                )}
              </div>
            )}
          </>
        )}

        {tab === "history" && (
          <>
            <div className={styles.paramItem}>
              <h3 className={styles.sectionTitle}>Region Metadata</h3>
              <div className={styles.cardBox}>
                <div>
                  <span className={styles.monoDim}>Node ID: </span>
                  <span className={styles.monoDim}>{selectedImageNode.id}</span>
                </div>
                <div className={styles.monoDim}>
                  Bounds: x:{Math.round(selectedImageNode.bounds.x * 100)}% y:
                  {Math.round(selectedImageNode.bounds.y * 100)}% w:
                  {Math.round(selectedImageNode.bounds.width * 100)}% h:
                  {Math.round(selectedImageNode.bounds.height * 100)}%
                </div>
                <div className={styles.desc}>
                  Tags: {selectedImageNode.metadata.tags.join(" · ") || "none"}
                </div>
              </div>
            </div>

            <div className={styles.paramItem}>
              <h3 className={styles.sectionTitle}>Operation History</h3>
              {selectedImageNode.history.map((h) => (
                <div key={h.id} className={styles.cardBox}>
                  <div className={styles.titleRow}>
                    <strong>{h.action}</strong>
                    <span className={styles.monoDim}>
                      <Clock size={10} style={{ marginRight: 3 }} />
                      {new Date(h.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className={styles.desc}>{h.detail}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
