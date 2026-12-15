import React, { useState } from "react";
import { CheckCircle2, Code2, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import type { DataType, PluginCategory, PluginManifest } from "@shared/types/vectorforge";
import { CORE_SDK_VERSION, validatePluginCompatibility } from "@features/plugins/services/pluginRegistry";
import { usePluginStore } from "@stores/usePluginStore";
import { useWorkspaceStore } from "@stores/useWorkspaceStore";
import { Button } from "@shared/components/Button/Button";
import styles from "./PluginManagerModal.module.css";

const DEFAULT_CUSTOM_JS = `// VectorForge JavaScript Plugin SDK v${CORE_SDK_VERSION}
function process({ image }, params) {
  const out = new ImageData(image.width, image.height);
  const s = image.data, d = out.data;
  const boost = Number(params.warmth ?? 24);
  for (let i = 0; i < s.length; i += 4) {
    d[i] = Math.min(255, s[i] + boost);
    d[i+1] = s[i+1];
    d[i+2] = Math.max(0, s[i+2] - boost * 0.5);
    d[i+3] = s[i+3];
  }
  return { image: out };
}`;

export const PluginManagerModal: React.FC = () => {
  const plugins = usePluginStore((s) => s.plugins);
  const togglePlugin = usePluginStore((s) => s.togglePlugin);
  const installPlugin = usePluginStore((s) => s.installPlugin);
  const removePlugin = usePluginStore((s) => s.removePlugin);

  const setShowPluginsModal = useWorkspaceStore((s) => s.setShowPluginsModal);
  const notify = useWorkspaceStore((s) => s.notify);

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [tab, setTab] = useState<"installed" | "sdk">("installed");

  const [name, setName] = useState("Warm Sepia Ink");
  const [author, setAuthor] = useState("Custom Developer");
  const [category, setCategory] = useState<PluginCategory>("Raster");
  const [inputType, setInputType] = useState<DataType>("RasterImage");
  const [outputType, setOutputType] = useState<DataType>("RasterImage");
  const [paramKey, setParamKey] = useState("warmth");
  const [paramLabel, setParamLabel] = useState("Warmth Offset");
  const [code, setCode] = useState(DEFAULT_CUSTOM_JS);
  const [installError, setInstallError] = useState<string | null>(null);

  const pluginList = Object.values(plugins).filter(
    (p) => categoryFilter === "All" || p.category === categoryFilter
  );

  const handleInstallCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setInstallError(null);
    const id = `custom.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;

    const manifest: PluginManifest = {
      id,
      name: name.trim(),
      description: `Custom JavaScript SDK node (${inputType} -> ${outputType})`,
      author: author.trim() || "Developer",
      category,
      version: "1.0.0",
      sdkVersion: CORE_SDK_VERSION,
      runtime: "javascript",
      inputs: [{ id: "image", name: inputType, dataType: inputType }],
      outputs: [{ id: "image", name: outputType, dataType: outputType }],
      parameters: [
        {
          key: paramKey || "warmth",
          label: paramLabel || "Warmth",
          type: "slider",
          defaultValue: 24,
          min: -60,
          max: 80,
          step: 2,
        },
      ],
      enabled: true,
      compatible: true,
      customCode: code,
    };

    const check = validatePluginCompatibility(manifest);
    if (!check.compatible) {
      setInstallError(check.reason || "Incompatible plugin manifest");
      return;
    }

    installPlugin(manifest);
    notify(`Installed plugin "${manifest.name}"`);
    setTab("installed");
  };

  return (
    <div className={styles.backdrop}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <div>
            <h2 className={styles.title}>Plugin Manager & SDK Runtime</h2>
            <p className={styles.subtitle}>
              Core SDK v{CORE_SDK_VERSION} · Automatic discovery across JavaScript, Python sidecar,
              and WebAssembly nodes
            </p>
          </div>
          <button type="button" onClick={() => setShowPluginsModal(false)} className={styles.closeBtn}>
            <X size={16} />
          </button>
        </div>

        <div className={styles.subHeader}>
          <div className={styles.tabGroup}>
            <button
              type="button"
              onClick={() => setTab("installed")}
              className={`${styles.tabBtn} ${tab === "installed" ? styles.tabBtnActive : ""}`}
            >
              Installed Plugins ({Object.keys(plugins).length})
            </button>
            <button
              type="button"
              onClick={() => setTab("sdk")}
              className={`${styles.tabBtn} ${tab === "sdk" ? styles.tabBtnActive : ""}`}
            >
              <Code2 size={14} />
              <span>Write & Install Custom JS Plugin</span>
            </button>
          </div>

          {tab === "installed" && (
            <div className={styles.tabGroup}>
              {["All", "Raster", "Vector", "Selection", "AI", "Utility"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategoryFilter(c)}
                  className={`${styles.filterBtn} ${categoryFilter === c ? styles.filterBtnActive : ""}`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.body}>
          {tab === "installed" ? (
            <div className={styles.list}>
              {pluginList.map((p) => (
                <div key={p.id} className={styles.item}>
                  <div className={styles.itemMain}>
                    <div className={styles.itemHeader}>
                      <span className={styles.itemName}>{p.name}</span>
                      <span className={styles.monoMeta}>v{p.version}</span>
                      <span className={styles.monoMeta}>·</span>
                      <span className={styles.monoMeta}>{p.category}</span>
                      <span className={styles.monoMeta}>·</span>
                      <span className={styles.monoMeta}>{p.runtime}</span>
                    </div>
                    <p className={styles.itemDesc}>{p.description}</p>
                    <div className={styles.monoMeta}>
                      Author: {p.author} · In: {p.inputs.map((i) => i.dataType).join(", ") || "None"} · Out:{" "}
                      {p.outputs.map((o) => o.dataType).join(", ") || "None"}
                    </div>
                  </div>

                  <div className={styles.itemActions}>
                    <span className={p.compatible ? styles.compatOk : styles.compatWarn}>
                      {p.compatible ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
                      <span>{p.compatible ? "Compatible" : "Incompatible"}</span>
                    </span>

                    <Button variant={p.enabled ? "vector" : "secondary"} onClick={() => togglePlugin(p.id)}>
                      {p.enabled ? "Enabled" : "Disabled"}
                    </Button>

                    {p.runtime !== "builtin" && (
                      <button
                        type="button"
                        onClick={() => {
                          removePlugin(p.id);
                          notify("Removed custom plugin");
                        }}
                        className={styles.closeBtn}
                        title="Remove plugin"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form onSubmit={handleInstallCustom} className={styles.form}>
              <div className={styles.grid3}>
                <div>
                  <label className={styles.fieldLabel}>Plugin Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} required className={styles.input} />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Author</label>
                  <input value={author} onChange={(e) => setAuthor(e.target.value)} className={styles.input} />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value as PluginCategory)} className={styles.input}>
                    <option value="Raster">Raster</option>
                    <option value="Vector">Vector</option>
                    <option value="Selection">Selection</option>
                    <option value="AI">AI</option>
                    <option value="Utility">Utility</option>
                  </select>
                </div>
              </div>

              <div className={styles.grid4}>
                <div>
                  <label className={styles.fieldLabel}>Input Port Type</label>
                  <select value={inputType} onChange={(e) => setInputType(e.target.value as DataType)} className={styles.input}>
                    <option value="RasterImage">RasterImage</option>
                    <option value="VectorDocument">VectorDocument</option>
                  </select>
                </div>
                <div>
                  <label className={styles.fieldLabel}>Output Port Type</label>
                  <select value={outputType} onChange={(e) => setOutputType(e.target.value as DataType)} className={styles.input}>
                    <option value="RasterImage">RasterImage</option>
                    <option value="VectorDocument">VectorDocument</option>
                  </select>
                </div>
                <div>
                  <label className={styles.fieldLabel}>Slider Param Key</label>
                  <input value={paramKey} onChange={(e) => setParamKey(e.target.value)} className={styles.input} />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Slider Label</label>
                  <input value={paramLabel} onChange={(e) => setParamLabel(e.target.value)} className={styles.input} />
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>JavaScript SDK Entrypoint (zero-recompile hot load)</label>
                <textarea rows={10} value={code} onChange={(e) => setCode(e.target.value)} className={styles.codeArea} />
              </div>

              {installError && <div className={styles.error}>{installError}</div>}

              <div className={styles.formFooter}>
                <Button type="submit" variant="primary" size="md">
                  <Plus size={14} />
                  <span>Validate & Install Plugin</span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
