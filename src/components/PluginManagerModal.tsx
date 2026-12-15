import React, { useState } from "react";
import { CheckCircle2, Code2, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import type { DataType, PluginCategory, PluginManifest } from "../types/vectorforge";
import { CORE_SDK_VERSION, validatePluginCompatibility } from "../engine/pluginRegistry";

interface PluginManagerModalProps {
  plugins: Record<string, PluginManifest>;
  onClose: () => void;
  onTogglePlugin: (id: string) => void;
  onInstallPlugin: (manifest: PluginManifest) => void;
  onRemovePlugin: (id: string) => void;
}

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

export const PluginManagerModal: React.FC<PluginManagerModalProps> = ({
  plugins,
  onClose,
  onTogglePlugin,
  onInstallPlugin,
  onRemovePlugin,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [tab, setTab] = useState<"installed" | "sdk">("installed");

  // Custom Plugin SDK Builder State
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
    const id = `custom.${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")}`;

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

    onInstallPlugin(manifest);
    setTab("installed");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl max-h-[86vh] bg-[#13161C] border border-[#2A303D] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#252A34] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Plugin Manager & SDK Runtime
            </h2>
            <p className="text-xs text-slate-400">
              Core SDK v{CORE_SDK_VERSION} · Automatic discovery across JavaScript, Python, and WebAssembly nodes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#1E232E] text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 py-2.5 border-b border-[#252A34] flex items-center justify-between gap-4 bg-[#0F1115]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab("installed")}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                tab === "installed"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Installed Plugins ({Object.keys(plugins).length})
            </button>
            <button
              type="button"
              onClick={() => setTab("sdk")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                tab === "sdk"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Write & Install Custom JS Plugin</span>
            </button>
          </div>

          {tab === "installed" && (
            <div className="flex items-center gap-1 text-xs">
              {["All", "Raster", "Vector", "Selection", "AI", "Utility"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategoryFilter(c)}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    categoryFilter === c
                      ? "bg-[#222834] text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "installed" ? (
            <div className="divide-y divide-[#222732] border border-[#252A34] rounded bg-[#0E1014]">
              {pluginList.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 flex items-start justify-between gap-4 hover:bg-[#141820] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100">{p.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        v{p.version}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{p.category}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{p.runtime}</span>
                    </div>
                    <p className="text-xs text-slate-400">{p.description}</p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono">
                      <span>Author: {p.author}</span>
                      <span>
                        In: {p.inputs.map((i) => i.dataType).join(", ") || "None"}
                      </span>
                      <span>
                        Out: {p.outputs.map((o) => o.dataType).join(", ") || "None"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] ${
                        p.compatible ? "text-emerald-400" : "text-amber-400"
                      }`}
                    >
                      {p.compatible ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      <span>{p.compatible ? "Compatible" : "Incompatible"}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onTogglePlugin(p.id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                        p.enabled
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
                          : "bg-[#1A1E26] border-[#2C3340] text-slate-400"
                      }`}
                    >
                      {p.enabled ? "Enabled" : "Disabled"}
                    </button>

                    {p.runtime !== "builtin" && (
                      <button
                        type="button"
                        onClick={() => onRemovePlugin(p.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Remove plugin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form onSubmit={handleInstallCustom} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Plugin Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Author</label>
                  <input
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PluginCategory)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="Raster">Raster</option>
                    <option value="Vector">Vector</option>
                    <option value="Selection">Selection</option>
                    <option value="AI">AI</option>
                    <option value="Utility">Utility</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Input Port Type</label>
                  <select
                    value={inputType}
                    onChange={(e) => setInputType(e.target.value as DataType)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="RasterImage">RasterImage</option>
                    <option value="VectorDocument">VectorDocument</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Output Port Type</label>
                  <select
                    value={outputType}
                    onChange={(e) => setOutputType(e.target.value as DataType)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="RasterImage">RasterImage</option>
                    <option value="VectorDocument">VectorDocument</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Slider Param Key</label>
                  <input
                    value={paramKey}
                    onChange={(e) => setParamKey(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Slider Label</label>
                  <input
                    value={paramLabel}
                    onChange={(e) => setParamLabel(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-[#2B3240] rounded px-2.5 py-1.5 text-xs text-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  JavaScript SDK Entrypoint (zero-recompile hot load)
                </label>
                <textarea
                  rows={10}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-[#2B3240] rounded p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              {installError && (
                <div className="text-xs text-red-400">{installError}</div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Validate & Install Plugin</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
